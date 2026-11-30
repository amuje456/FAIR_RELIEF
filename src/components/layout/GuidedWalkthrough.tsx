import React, { useEffect } from 'react';
import { ChevronLeft, ChevronRight, Compass, X } from 'lucide-react';
import { useFairRelief } from '../../context/FairReliefContext';
import type { PageId } from '../../types/fairrelief';

interface TourStepConfig {
  id: string;
  title: string;
  stage: string;
  description: string;
  page: PageId;
  requestsTab?: 'queue' | 'tracking';
}

const TOUR_STEPS: TourStepConfig[] = [
  {
    id: 'overview',
    title: 'Operations Overview & Recommended Actions',
    stage: '1 · SITUATION BRIEF',
    description:
      'Review live KPIs, unmet demand, and ranked Recommended Actions. Every alert routes directly to the affected sector, request, or shipment.',
    page: 'overview',
  },
  {
    id: 'areas',
    title: 'Affected Areas & Priority Scoring',
    stage: '2 · PRIORITIZE',
    description:
      'Filter communities by aid coverage and assistance status. Open any area to inspect its 7-factor weighted priority score and delivery history.',
    page: 'areas',
  },
  {
    id: 'requests',
    title: 'Relief Requests & Predictive Urgency',
    stage: '3 · TRIAGE',
    description:
      'Review incoming field requests ranked by predictive urgency, edit pending requests, approve quantities, and trigger allocations.',
    page: 'requests',
    requestsTab: 'queue',
  },
  {
    id: 'inventory',
    title: 'Centralized Resource Inventory',
    stage: '4 · STOCK CONTROL',
    description:
      'Track total pool, available stock, in-transit allocations, and cumulative deliveries across 4-tier stock health statuses.',
    page: 'inventory',
  },
  {
    id: 'allocation',
    title: 'Smart Allocation Engine',
    stage: '5 · ALLOCATE',
    description:
      'Inspect transparent factor math per recommendation, adjust quantities manually within stock ceilings, and commit only on human confirmation.',
    page: 'allocation',
  },
  {
    id: 'gaps',
    title: '6-Category Relief Gap Detector',
    stage: '6 · DETECT',
    description:
      'Detect Resource, Coverage, Critical Need, Delivery, Delay, and Neglect gaps with category filters, sorting, and acknowledgement tracking.',
    page: 'gaps',
  },
  {
    id: 'strategies',
    title: 'Equity Strategy Comparison',
    stage: '7 · BENCHMARK',
    description:
      'Compare Equal, Population, Urgency, and FAIRRELIEF models side-by-side on coverage floor, variance, and critical gap closure.',
    page: 'allocation',
  },
  {
    id: 'simulator',
    title: 'Sandboxed What-If Simulator',
    stage: '8 · SIMULATE',
    description:
      'Test stock shortages and demand surge multipliers in a non-mutating sandbox with Before vs. After baseline comparisons.',
    page: 'simulator',
  },
  {
    id: 'tracking',
    title: 'Shipment & Delivery Tracking',
    stage: '9 · TRACK',
    description:
      'Monitor staged shipments, simulated In-Transit convoys, and confirmed handover logs without changing live operational history automatically.',
    page: 'requests',
    requestsTab: 'tracking',
  },
  {
    id: 'analytics',
    title: 'Analytics, Printable Briefs & Exports',
    stage: '10 · REPORT',
    description:
      'Export sector CSV metrics, download text summaries, print operations briefings, and audit chronological coordinator actions.',
    page: 'analytics',
  },
];

export const GuidedWalkthrough: React.FC = () => {
  const {
    tourOpen,
    tourStep,
    setTourStep,
    closeTour,
    setCurrentPage,
    setRequestsTab,
    setSelectedAreaId,
  } = useFairRelief();

  useEffect(() => {
    if (!tourOpen) return;
    const step = TOUR_STEPS[tourStep] ?? TOUR_STEPS[0];
    setSelectedAreaId(null);
    if (step.requestsTab) {
      setRequestsTab(step.requestsTab);
    }
    setCurrentPage(step.page);
  }, [tourOpen, tourStep, setCurrentPage, setRequestsTab, setSelectedAreaId]);

  useEffect(() => {
    if (!tourOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTour();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tourOpen, closeTour]);

  if (!tourOpen) return null;

  const current = TOUR_STEPS[tourStep] ?? TOUR_STEPS[0];
  const isFirst = tourStep === 0;
  const isLast = tourStep === TOUR_STEPS.length - 1;

  return (
    <aside
      aria-label="Guided platform walkthrough"
      className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-2xl rounded-lg border border-sky-500/40 bg-surface/95 p-4 shadow-2xl backdrop-blur-md print:hidden"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-sky-600 dark:text-sky-400">
            <span className="inline-flex items-center gap-1 font-semibold">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              GUIDED TOUR
            </span>
            <span aria-hidden="true">·</span>
            <span>{current.stage}</span>
            <span aria-hidden="true">·</span>
            <span className="text-muted">
              Step {tourStep + 1} of {TOUR_STEPS.length}
            </span>
          </div>
          <h3 className="text-sm font-semibold text-ink">{current.title}</h3>
          <p className="text-xs text-muted leading-relaxed">{current.description}</p>
        </div>
        <button
          type="button"
          onClick={closeTour}
          aria-label="Exit guided tour"
          className="rounded-md p-1 text-muted hover:bg-elevated hover:text-ink shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <div className="flex items-center gap-1">
          {TOUR_STEPS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setTourStep(idx)}
              aria-label={`Jump to tour step ${idx + 1}: ${s.title}`}
              className={`h-1.5 rounded-full transition-all ${
                idx === tourStep
                  ? 'w-5 bg-sky-500'
                  : idx < tourStep
                  ? 'w-2 bg-sky-500/40'
                  : 'w-2 bg-line'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={closeTour}
            className="rounded-md px-2.5 py-1.5 text-xs font-medium text-muted hover:text-ink"
          >
            Skip / Exit
          </button>
          <button
            type="button"
            disabled={isFirst}
            onClick={() => setTourStep(Math.max(0, tourStep - 1))}
            className="inline-flex items-center gap-1 rounded-md border border-line bg-elevated px-3 py-1.5 text-xs font-medium text-ink hover:bg-canvas disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Previous
          </button>
          <button
            type="button"
            onClick={() => {
              if (isLast) {
                closeTour();
              } else {
                setTourStep(tourStep + 1);
              }
            }}
            className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
          >
            <span>{isLast ? 'Finish Tour' : 'Next'}</span>
            {!isLast && <ChevronRight className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </aside>
  );
};
