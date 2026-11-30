import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_ID = 'gemini-4-hydrogen';

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseModelJson<T = Record<string, unknown>>(text: string | undefined): T {
  const trimmed = (text ?? '{}').trim();
  const unwrapped = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(unwrapped || '{}') as T;
}

function handleAiError(res: express.Response, err: unknown) {
  const message = err instanceof Error ? err.message : 'Unexpected Gemini API error.';
  let status = 500;
  let userMessage = 'Unable to complete AI analysis right now. Please try again.';

  if (message.includes('API_KEY_INVALID') || message.includes('400')) {
    status = 400;
    userMessage =
      'Gemini API request was rejected. Please verify the configured GEMINI_API_KEY in Settings > Secrets.';
  } else if (message.includes('PERMISSION_DENIED') || message.includes('403')) {
    status = 403;
    userMessage =
      'Gemini API permission denied. Please check your API key in Settings > Secrets.';
  } else if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    status = 429;
    userMessage =
      'Gemini API rate or quota limit reached. Please retry shortly or check quota settings.';
  } else if (message.includes('NOT_FOUND') || message.includes('404')) {
    status = 404;
    userMessage = 'Requested Gemini model is unavailable in this environment.';
  }

  res.status(status).json({ error: userMessage });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/ai/status', (_req, res) => {
    const configured = getGenAIClient() !== null;
    res.json({ configured, model: MODEL_ID });
  });

  app.post('/api/ai/analyze-report', async (req, res) => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets to enable AI situation analysis.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const { situationReport, operationalContext } = req.body ?? {};
    if (typeof situationReport !== 'string' || situationReport.trim().length < 10) {
      res.status(400).json({ error: 'Please provide a situation report of at least 10 characters.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: `Analyze the following field situation report and ground your observations against the supplied operational dataset. Do not invent live field facts not present in the report or context. If a field is unknown or missing in the report, state "Not specified in report".\n\nSITUATION REPORT:\n${situationReport.trim()}\n\nCURRENT OPERATIONAL CONTEXT (JSON):\n${JSON.stringify(operationalContext ?? {}, null, 2)}`,
        config: {
          systemInstruction:
            'You are an analytical disaster-response decision-support assistant for FAIRRELIEF. Extract structured operational details strictly from the provided text and context. Never fabricate casualties, coordinates, or inventory numbers. Flag human verification as mandatory.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              disasterType: { type: Type.STRING },
              location: { type: Type.STRING },
              severityIndicators: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              estimatedAffectedPopulation: { type: Type.STRING },
              resourceShortages: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              medicalConcerns: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              accessibilityIssues: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              urgentNeeds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              suggestedFollowUpActions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              missingInformation: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });

      const parsed = parseModelJson(response.text);
      res.json({ analysis: parsed, model: MODEL_ID });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  app.post('/api/ai/summarize', async (req, res) => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets to generate AI operational briefings.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const { operationalContext } = req.body ?? {};
    try {
      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: `Produce a concise, structured coordinator briefing from this exact operational snapshot:\n${JSON.stringify(operationalContext ?? {}, null, 2)}`,
        config: {
          systemInstruction:
            'You are the FAIRRELIEF Situation Briefing Assistant. Summarize the active disaster, top 3 highest-priority or underserved areas, critical stock deficits, and emerging equity concerns using ONLY the supplied JSON numbers. Keep the summary clear, factual, under 250 words, and note that figures are advisory and require human verification.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: { type: Type.STRING },
              topPriorityAreas: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              emergingConcerns: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              recommendedCoordinatorChecks: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });

      const parsed = parseModelJson(response.text);
      res.json({ summary: parsed, model: MODEL_ID });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  app.post('/api/ai/query', async (req, res) => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets to query the AI assistant.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const { question, operationalContext } = req.body ?? {};
    if (typeof question !== 'string' || question.trim().length < 2) {
      res.status(400).json({ error: 'Please enter a valid operational question.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: `QUESTION FROM COORDINATOR:\n${question.trim()}\n\nAPPLICATION OPERATIONAL DATASET (JSON):\n${JSON.stringify(operationalContext ?? {}, null, 2)}`,
        config: {
          systemInstruction:
            'You are FAIRRELIEF AI Situation Assistant. Answer the coordinator strictly using the supplied JSON operational dataset. Cite exact area names, priority scores, quantities, and request IDs from the dataset. If the dataset lacks data to answer part of the question, state clearly what is missing. Never fabricate external or real-time facts, and never autonomously authorize resource dispatches.',
        },
      });

      res.json({
        answer: response.text ?? 'No response generated.',
        model: MODEL_ID,
      });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  app.post('/api/ai/explain-allocation', async (req, res) => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets to generate AI explanations.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const { recommendation, areaFactors } = req.body ?? {};
    try {
      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: `Explain why this resource allocation recommendation was computed using ONLY these exact calculated values:\nRECOMMENDATION:\n${JSON.stringify(recommendation ?? {}, null, 2)}\nAREA PRIORITY BREAKDOWN:\n${JSON.stringify(areaFactors ?? {}, null, 2)}`,
        config: {
          systemInstruction:
            'Provide a concise 2-3 sentence coordinator-ready rationale explaining the priority score, equity factors, and stock constraint behind this recommendation. Only cite values present in the payload.',
        },
      });

      res.json({ explanation: response.text ?? '', model: MODEL_ID });
    } catch (err) {
      handleAiError(res, err);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FAIRRELIEF server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FAIRRELIEF server:', err);
  process.exit(1);
});
