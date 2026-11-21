export interface AiStatusResponse {
  configured: boolean;
  model: string;
}

export interface AnalyzedSituationReport {
  disasterType: string;
  location: string;
  severityIndicators: string[];
  estimatedAffectedPopulation: string;
  resourceShortages: string[];
  medicalConcerns: string[];
  accessibilityIssues: string[];
  urgentNeeds: string[];
  suggestedFollowUpActions: string[];
  missingInformation: string[];
}

export interface OperationalSummaryResponse {
  executiveSummary: string;
  topPriorityAreas: string[];
  emergingConcerns: string[];
  recommendedCoordinatorChecks: string[];
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.error || `Request failed with status ${res.status}`);
  }
  return payload as T;
}

export async function fetchAiStatus(): Promise<AiStatusResponse> {
  const res = await fetch('/api/ai/status');
  if (!res.ok) {
    return { configured: false, model: 'gemini-4-hydrogen' };
  }
  return (await res.json()) as AiStatusResponse;
}

export async function analyzeSituationReport(
  situationReport: string,
  operationalContext: unknown
): Promise<{ analysis: AnalyzedSituationReport; model: string }> {
  return postJson('/api/ai/analyze-report', { situationReport, operationalContext });
}

export async function generateOperationalSummary(
  operationalContext: unknown
): Promise<{ summary: OperationalSummaryResponse; model: string }> {
  return postJson('/api/ai/summarize', { operationalContext });
}

export async function querySituationAssistant(
  question: string,
  operationalContext: unknown
): Promise<{ answer: string; model: string }> {
  return postJson('/api/ai/query', { question, operationalContext });
}

export async function explainAllocationWithAi(
  recommendation: unknown,
  areaFactors: unknown
): Promise<{ explanation: string; model: string }> {
  return postJson('/api/ai/explain-allocation', { recommendation, areaFactors });
}
