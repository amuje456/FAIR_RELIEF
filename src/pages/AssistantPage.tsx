import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, FileText, Send, Sparkles } from 'lucide-react';
import { useFairRelief } from '../context/FairReliefContext';
import { getAreaRequestSummary } from '../engine/calculations';
import {
  analyzeSituationReport,
  fetchAiStatus,
  generateOperationalSummary,
  querySituationAssistant,
  type AnalyzedSituationReport,
  type OperationalSummaryResponse,
} from '../services/aiService';
import { SectionHeader } from '../components/ui/Primitives';

const SAMPLE_FIELD_REPORT = `FIELD DISPATCH REPORT — 06:45 LOCAL
Sector: Eastern Delta & Satpura Foothills
Heavy upstream dam release overnight caused flash water level rise of 1.8 meters across Kaveri Delta East and adjacent lowland hamlets.
Estimated 9,800 residents remain isolated by flooded approach roads; wooden footbridge to Satpura Ridge Hamlet washed out by mudslide.
Urgent shortages reported: potable drinking water jerrycans, sterile trauma dressing kits for waterborne skin infections, and weatherproof family tarpaulins.
Clinic nurse reports 14 elderly dialysis patients awaiting evacuation or medical supply drop. No road convoy has reached Satpura Ridge in 48 hours.`;

const PRESET_QUERIES = [
  'Which areas have the most critical water shortages?',
  'Which communities have received the least assistance?',
  'What resources are running low in centralized inventory?',
  'Which requests have been pending the longest?',
  'What are the three most urgent areas and why?',
];

export const AssistantPage: React.FC = () => {
  const {
    activeDisaster,
    activeDisasterAreas,
    activeDisasterRequests,
    resources,
    areaPriorities,
    reliefGaps,
  } = useFairRelief();

  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [reportText, setReportText] = useState(SAMPLE_FIELD_REPORT);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState('');
  const [reportResult, setReportResult] = useState<AnalyzedSituationReport | null>(null);

  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState('');
  const [summaryResult, setSummaryResult] = useState<OperationalSummaryResponse | null>(null);

  const [question, setQuestion] = useState('');
  const [queryLoading, setQueryLoading] = useState(false);
  const [queryError, setQueryError] = useState('');
  const [qaHistory, setQaHistory] = useState<Array<{ q: string; a: string }>>([]);

  useEffect(() => {
    fetchAiStatus()
      .then((s) => setAiConfigured(s.configured))
      .catch(() => setAiConfigured(false));
  }, []);

  const operationalContext = useMemo(
    () => ({
      activeDisaster: activeDisaster
        ? {
            id: activeDisaster.id,
            name: activeDisaster.name,
            type: activeDisaster.type,
            location: activeDisaster.location,
            severity: activeDisaster.severity,
            status: activeDisaster.status,
          }
        : null,
      areas: activeDisasterAreas.map((a) => {
        const prio = areaPriorities.get(a.id);
        const summary = getAreaRequestSummary(a.id, activeDisasterRequests);
        return {
          id: a.id,
          name: a.name,
          affectedPopulation: a.affectedPopulation,
          severity: a.severity,
          isolationLevel: a.isolationLevel,
          waterShortage: a.waterShortage,
          foodShortage: a.foodShortage,
          medicalUrgency: a.medicalUrgency,
          shelterShortage: a.shelterShortage,
          lastAssistanceAt: a.lastAssistanceAt,
          priorityScore: prio?.score,
          priorityCategory: prio?.category,
          totalRequested: summary.totalRequested,
          totalAllocated: summary.totalAllocated,
          totalDelivered: summary.totalDelivered,
          coveragePct: summary.coveragePct,
        };
      }),
      requests: activeDisasterRequests.map((r) => ({
        id: r.id,
        areaId: r.areaId,
        resourceName: r.resourceName,
        category: r.category,
        requestedQuantity: r.requestedQuantity,
        allocatedQuantity: r.allocatedQuantity,
        deliveredQuantity: r.deliveredQuantity,
        unit: r.unit,
        urgency: r.urgency,
        status: r.status,
        requestedAt: r.requestedAt,
      })),
      inventory: resources.map((res) => ({
        id: res.id,
        name: res.name,
        category: res.category,
        quantityAvailable: res.quantityAvailable,
        lowStockThreshold: res.lowStockThreshold,
        unit: res.unit,
        warehouseName: res.warehouseName,
      })),
      topReliefGaps: reliefGaps.slice(0, 8),
    }),
    [
      activeDisaster,
      activeDisasterAreas,
      activeDisasterRequests,
      resources,
      areaPriorities,
      reliefGaps,
    ]
  );

  const handleAnalyzeReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportError('');
    setReportLoading(true);
    try {
      const res = await analyzeSituationReport(reportText, operationalContext);
      setReportResult(res.analysis);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Report analysis failed.');
    } finally {
      setReportLoading(false);
    }
  };

  const handleGenerateSummary = async () => {
    setSummaryError('');
    setSummaryLoading(true);
    try {
      const res = await generateOperationalSummary(operationalContext);
      setSummaryResult(res.summary);
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : 'Summary generation failed.');
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleAskQuestion = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed) return;
    setQueryError('');
    setQueryLoading(true);
    try {
      const res = await querySituationAssistant(trimmed, operationalContext);
      setQaHistory((prev) => [{ q: trimmed, a: res.answer }, ...prev]);
      setQuestion('');
    } catch (err) {
      setQueryError(err instanceof Error ? err.message : 'Query failed.');
    } finally {
      setQueryLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="AI Situation Assistant & Report Analyzer"
        subtitle="Gemini-powered extraction, operational briefing, and grounded Q&A strictly constrained to supplied application data."
      />

      {/* Governance & Setup Notice */}
      <div className="rounded-lg border border-line bg-surface p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs">
        <div className="flex items-start gap-2.5 text-muted">
          <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <span className="font-medium text-ink">Human Oversight Policy: </span>
            All AI-generated insights are advisory only, visibly labeled as AI-assisted, and cannot autonomously authorize resource dispatches or alter operational stock.
          </div>
        </div>
        <div className="font-mono text-[11px] shrink-0">
          {aiConfigured === null ? (
            <span className="text-muted">Checking Gemini configuration...</span>
          ) : aiConfigured ? (
            <span className="text-emerald-400">Gemini Server Connected</span>
          ) : (
            <span className="text-amber-400">GEMINI_API_KEY Not Configured</span>
          )}
        </div>
      </div>

      {aiConfigured === false && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200 space-y-1">
          <div className="font-semibold">AI Service Setup Notice</div>
          <p className="text-amber-200/90 leading-relaxed">
            No server-side <code className="font-mono">GEMINI_API_KEY</code> is currently configured in environment secrets. Add your key in <strong>Settings &gt; Secrets</strong> to activate live report extraction and Q&amp;A. All deterministic allocation, gap detection, and simulator tools remain fully operational.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Report Analyzer (6 cols) */}
        <section className="xl:col-span-6 rounded-lg border border-line bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink">Situation Report Extractor</h2>
              <p className="text-xs text-muted">
                Paste incoming field updates to extract structured shortages, medical flags, and access issues.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReportText(SAMPLE_FIELD_REPORT)}
              className="text-xs text-sky-400 hover:underline whitespace-nowrap"
            >
              Load Sample Report
            </button>
          </div>

          <form onSubmit={handleAnalyzeReport} className="space-y-3">
            <textarea
              rows={6}
              value={reportText}
              onChange={(e) => setReportText(e.target.value)}
              aria-label="Field situation report text"
              placeholder="Paste field situation report here..."
              className="w-full rounded-md border border-line bg-canvas p-3 text-xs text-ink leading-relaxed focus:border-sky-400 focus:outline-none"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-muted">
                Extracted fields require human verification before creating requests.
              </span>
              <button
                type="submit"
                disabled={reportLoading}
                className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50 whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5" />
                {reportLoading ? 'Analyzing...' : 'Analyze Report'}
              </button>
            </div>
          </form>

          {reportError && (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400">
              {reportError}
            </div>
          )}

          {reportResult && (
            <div className="space-y-3 border-t border-line pt-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sky-400">
                  AI-Assisted Extraction (Verify Before Action)
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 rounded-md border border-line bg-canvas/60 p-3">
                <div>
                  <span className="text-muted">Disaster Type: </span>
                  <span className="text-ink font-medium">{reportResult.disasterType}</span>
                </div>
                <div>
                  <span className="text-muted">Location: </span>
                  <span className="text-ink font-medium">{reportResult.location}</span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-muted">Estimated Affected: </span>
                  <span className="text-ink font-medium">
                    {reportResult.estimatedAffectedPopulation}
                  </span>
                </div>
              </div>

              {(
                [
                  { label: 'Resource Shortages', items: reportResult.resourceShortages },
                  { label: 'Medical Concerns', items: reportResult.medicalConcerns },
                  { label: 'Accessibility Issues', items: reportResult.accessibilityIssues },
                  { label: 'Suggested Follow-Up Actions', items: reportResult.suggestedFollowUpActions },
                  { label: 'Missing / Unverified Data', items: reportResult.missingInformation },
                ] as const
              ).map(
                (group) =>
                  group.items &&
                  group.items.length > 0 && (
                    <div key={group.label}>
                      <div className="font-medium text-ink">{group.label}</div>
                      <ul className="mt-1 space-y-0.5 text-muted">
                        {group.items.map((item, i) => (
                          <li key={i}>· {item}</li>
                        ))}
                      </ul>
                    </div>
                  )
              )}
            </div>
          )}
        </section>

        {/* Right: Operational Summary & Grounded Q&A (6 cols) */}
        <div className="xl:col-span-6 space-y-6">
          {/* Executive Briefing */}
          <section className="rounded-lg border border-line bg-surface p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-ink">Operational Situation Briefing</h2>
                <p className="text-xs text-muted">
                  Synthesizes active areas, gaps, and emerging concerns from live data.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerateSummary}
                disabled={summaryLoading}
                className="inline-flex items-center gap-1.5 rounded-md border border-line bg-elevated px-3.5 py-2 text-xs font-medium text-ink hover:bg-canvas disabled:opacity-50 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                {summaryLoading ? 'Generating...' : 'Generate Briefing'}
              </button>
            </div>

            {summaryError && (
              <div className="rounded-md border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400">
                {summaryError}
              </div>
            )}

            {summaryResult && (
              <div className="space-y-3 border-t border-line pt-3 text-xs">
                <div className="font-medium text-sky-400">
                  AI-Assisted Operational Briefing (Advisory Only)
                </div>
                <p className="text-ink leading-relaxed">{summaryResult.executiveSummary}</p>
                {summaryResult.emergingConcerns?.length > 0 && (
                  <div>
                    <div className="font-medium text-amber-400">Emerging Concerns</div>
                    <ul className="mt-1 space-y-0.5 text-muted">
                      {summaryResult.emergingConcerns.map((c, idx) => (
                        <li key={idx}>· {c}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Natural Language Operational Q&A */}
          <section className="rounded-lg border border-line bg-surface p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-ink">Ask Operational Data Assistant</h2>
              <p className="text-xs text-muted">
                Ask questions grounded strictly in FAIRRELIEF areas, requests, and inventory.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PRESET_QUERIES.map((pq) => (
                <button
                  key={pq}
                  type="button"
                  onClick={() => handleAskQuestion(pq)}
                  disabled={queryLoading}
                  className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[11px] text-muted hover:text-ink hover:border-sky-500/40 text-left"
                >
                  {pq}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAskQuestion(question);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about shortages, neglected areas, or low stock..."
                aria-label="Ask operational question"
                className="flex-1 rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-sky-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={queryLoading || !question.trim()}
                className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-40 whitespace-nowrap"
              >
                <Send className="h-3.5 w-3.5" />
                {queryLoading ? 'Querying...' : 'Ask'}
              </button>
            </form>

            {queryError && (
              <div className="rounded-md border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400">
                {queryError}
              </div>
            )}

            {qaHistory.length > 0 && (
              <div className="space-y-3 border-t border-line pt-3 max-h-80 overflow-y-auto">
                {qaHistory.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-md border border-line bg-canvas/60 p-3 space-y-1.5 text-xs"
                  >
                    <div className="font-medium text-ink">Q: {item.q}</div>
                    <div className="text-[11px] font-medium text-sky-400">
                      AI-Assisted Response (Human Verification Required)
                    </div>
                    <div className="text-muted whitespace-pre-wrap leading-relaxed">{item.a}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
