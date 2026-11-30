import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, RefreshCw, RotateCcw, Sparkles } from 'lucide-react';
import { useFairRelief } from '../context/FairReliefContext';
import {
  generateAllocationRecommendations,
  runStrategySimulation,
} from '../engine/calculations';
import { DEMO_REFERENCE_TIME } from '../data/demoData';
import { explainAllocationWithAi } from '../services/aiService';
import type {
  AllocationRecommendation,
  AllocationStrategy,
  ResourceCategory,
} from '../types/fairrelief';
import { StrategyMetricsChart } from '../components/charts/Charts';
import {
  ConfirmDialog,
  EmptyState,
  Modal,
  SectionHeader,
  StatusLabel,
} from '../components/ui/Primitives';

export const SmartAllocationPage: React.FC = () => {
  const {
    activeDisasterId,
    activeDisaster,
    activeDisasterAreas,
    activeDisasterRequests,
    resources,
    settings,
    areaPriorities,
    predictiveRequestMap,
    confirmAllocations,
    openAreaDetail,
    setCurrentPage,
    globalSearch,
    pushToast,
    can,
  } = useFairRelief();

  const canCommitAllocations = can('approve_allocations');

  const [activeTab, setActiveTab] = useState<'queue' | 'strategies'>('queue');
  const [recs, setRecs] = useState<AllocationRecommendation[]>([]);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [validationError, setValidationError] = useState('');

  // AI Explanation Modal
  const [aiExplainOpen, setAiExplainOpen] = useState(false);
  const [aiExplainLoading, setAiExplainLoading] = useState(false);
  const [aiExplainText, setAiExplainText] = useState('');
  const [aiExplainError, setAiExplainError] = useState('');
  const [aiExplainTitle, setAiExplainTitle] = useState('');

  const recomputeRecommendations = () => {
    const computed = generateAllocationRecommendations(
      activeDisasterId,
      activeDisasterAreas,
      activeDisasterRequests,
      resources,
      settings,
      DEMO_REFERENCE_TIME
    );
    setRecs(computed);
    setValidationError('');
  };

  useEffect(() => {
    recomputeRecommendations();
  }, [activeDisasterId, activeDisasterAreas, activeDisasterRequests, resources, settings]);

  // Sum adjusted quantities per resourceId to guard stock ceiling
  const plannedByResource = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of recs) {
      if (r.excluded) continue;
      map.set(r.resourceId, (map.get(r.resourceId) ?? 0) + r.adjustedQuantity);
    }
    return map;
  }, [recs]);

  const handleQtyChange = (key: string, nextVal: number) => {
    setValidationError('');
    setRecs((prev) =>
      prev.map((item) => {
        if (item.key !== key) return item;
        const clamped = Math.max(
          0,
          Math.min(item.unmetQuantity, item.availableInventory, Math.round(nextVal || 0))
        );
        return { ...item, adjustedQuantity: clamped };
      })
    );
  };

  const handleToggleExclude = (key: string) => {
    setValidationError('');
    setRecs((prev) =>
      prev.map((item) => (item.key === key ? { ...item, excluded: !item.excluded } : item))
    );
  };

  const visibleRecs = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return recs;
    return recs.filter(
      (r) =>
        r.areaName.toLowerCase().includes(q) ||
        r.resourceName.toLowerCase().includes(q) ||
        r.requestId.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
    );
  }, [recs, globalSearch]);

  const activeItemsToCommit = useMemo(
    () => recs.filter((r) => !r.excluded && r.adjustedQuantity > 0),
    [recs]
  );

  const totalUnitsPlanned = activeItemsToCommit.reduce((s, r) => s + r.adjustedQuantity, 0);

  const handleReviewConfirm = () => {
    if (activeItemsToCommit.length === 0) {
      setValidationError('Select at least one non-excluded recommendation with quantity > 0.');
      return;
    }
    for (const [resId, sumQty] of plannedByResource.entries()) {
      const stock = resources.find((r) => r.id === resId)?.quantityAvailable ?? 0;
      if (sumQty > stock) {
        const resName = resources.find((r) => r.id === resId)?.name ?? resId;
        setValidationError(
          `Planned allocation (${sumQty}) for ${resName} exceeds available inventory (${stock}). Reduce one or more rows.`
        );
        return;
      }
    }
    setConfirmOpen(true);
  };

  const handleCommitAllocations = () => {
    const result = confirmAllocations(
      activeItemsToCommit.map((item) => ({
        requestId: item.requestId,
        resourceId: item.resourceId,
        quantity: item.adjustedQuantity,
        reason: item.reason,
        priorityScore: item.priorityScore,
      })),
      'fairrelief'
    );
    setConfirmOpen(false);
    if (!result.ok) {
      setValidationError(result.error ?? 'Allocation confirmation failed.');
    }
  };

  const handleAskAiExplain = async (rec: AllocationRecommendation) => {
    setAiExplainTitle(`${rec.areaName} — ${rec.resourceName}`);
    setAiExplainText('');
    setAiExplainError('');
    setAiExplainOpen(true);
    setAiExplainLoading(true);
    try {
      const prio = areaPriorities.get(rec.areaId);
      const res = await explainAllocationWithAi(rec, prio);
      setAiExplainText(res.explanation);
    } catch (err) {
      setAiExplainError(
        err instanceof Error ? err.message : 'Unable to fetch AI allocation explanation.'
      );
    } finally {
      setAiExplainLoading(false);
    }
  };

  // Strategy Comparison using current live inventory by category
  const strategyResults = useMemo(() => {
    const stockByCat: Record<ResourceCategory, number> = {
      Water: 0,
      Food: 0,
      Medical: 0,
      Shelter: 0,
      Clothing: 0,
      Hygiene: 0,
      Rescue: 0,
      Other: 0,
    };
    for (const r of resources) {
      stockByCat[r.category] += r.quantityAvailable;
    }
    const strategies: AllocationStrategy[] = ['equal', 'population', 'urgency', 'fairrelief'];
    return strategies.map((s) =>
      runStrategySimulation(
        s,
        activeDisasterId,
        activeDisasterAreas,
        activeDisasterRequests,
        stockByCat,
        settings,
        DEMO_REFERENCE_TIME
      )
    );
  }, [activeDisasterId, activeDisasterAreas, activeDisasterRequests, resources, settings]);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Smart Allocation & Equity Engine"
        subtitle={`Explainable, constraint-checked resource distribution for ${activeDisaster?.name ?? 'active operation'}.`}
        actions={
          <div className="flex items-center gap-1 rounded-md border border-line bg-surface p-1">
            <button
              type="button"
              onClick={() => setActiveTab('queue')}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'queue'
                  ? 'bg-sky-600 text-white'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Allocation Recommendations
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('strategies')}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'strategies'
                  ? 'bg-sky-600 text-white'
                  : 'text-muted hover:text-ink'
              }`}
            >
              Equity Strategy Comparison
            </button>
          </div>
        }
      />

      {activeTab === 'queue' ? (
        <>
          {/* Oversight & Formula Strip */}
          <div className="rounded-lg border border-line bg-surface p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1 text-xs">
              <div className="font-medium text-ink">
                Priority Formula: Severity (20%) · Shortage (25%) · Medical (20%) · Population (15%) · Vulnerability (10%) · Access (5%) · Aid Delay (5%)
              </div>
              <div className="text-muted">
                Allocations are advisory proposals only. Quantities are capped by available stock and unmet demand and never commit automatically.
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  recomputeRecommendations();
                  pushToast({ type: 'info', title: 'Recommendations Recalculated' });
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-line bg-elevated px-3 py-2 text-xs font-medium text-ink hover:bg-canvas whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Recalculate
              </button>
              <button
                type="button"
                onClick={recomputeRecommendations}
                className="inline-flex items-center gap-1.5 rounded-md border border-line bg-elevated px-3 py-2 text-xs font-medium text-ink hover:bg-canvas whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Edits
              </button>
              {canCommitAllocations ? (
                <button
                  type="button"
                  onClick={handleReviewConfirm}
                  disabled={activeItemsToCommit.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-40 whitespace-nowrap"
                >
                  <Check className="h-3.5 w-3.5" />
                  Confirm Allocation ({activeItemsToCommit.length})
                </button>
              ) : (
                <span className="rounded-md border border-line bg-elevated px-3 py-2 text-[11px] font-medium text-muted whitespace-nowrap">
                  View-Only Plan (Coordinator/Admin commits)
                </span>
              )}
            </div>
          </div>

          {validationError && (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-600 dark:text-red-400">
              {validationError}
            </div>
          )}

          {visibleRecs.length === 0 ? (
            <EmptyState
              title={
                recs.length === 0
                  ? 'No unallocated relief requests'
                  : 'No allocation rows match global search'
              }
              description={
                recs.length === 0
                  ? 'All eligible requests for this disaster have been fully allocated or resolved.'
                  : 'Clear the header search query to view all pending recommendations.'
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-line bg-surface">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-muted">
                    <th className="px-3 py-3 font-medium">Include</th>
                    <th className="px-3 py-3 font-medium">Area & Priority</th>
                    <th className="px-3 py-3 font-medium">Resource</th>
                    <th className="px-3 py-3 font-medium text-right">Unmet / Req</th>
                    <th className="px-3 py-3 font-medium text-right">Avail. Stock</th>
                    <th className="px-3 py-3 font-medium text-right">Recommended</th>
                    <th className="px-3 py-3 font-medium text-right">Allocate Qty</th>
                    <th className="px-3 py-3 font-medium">Calculated Rationale</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {visibleRecs.map((rec) => {
                    const plannedTotal = plannedByResource.get(rec.resourceId) ?? 0;
                    const overStock = plannedTotal > rec.availableInventory;
                    const isExpanded = expandedKey === rec.key;
                    const prio = areaPriorities.get(rec.areaId);
                    const pred = predictiveRequestMap.get(rec.requestId);
                    const stockCeiling = Math.min(rec.unmetQuantity, rec.availableInventory);

                    return (
                      <React.Fragment key={rec.key}>
                        <tr
                          className={`${
                            rec.excluded ? 'opacity-45 bg-canvas/30' : 'hover:bg-elevated/40'
                          }`}
                        >
                          <td className="px-3 py-3 align-top">
                            <input
                              type="checkbox"
                              checked={!rec.excluded}
                              disabled={!canCommitAllocations}
                              onChange={() => handleToggleExclude(rec.key)}
                              aria-label={`Include ${rec.areaName} ${rec.resourceName}`}
                              className="h-4 w-4 rounded border-line bg-canvas accent-sky-500 disabled:opacity-50"
                            />
                          </td>
                          <td className="px-3 py-3 align-top">
                            <button
                              type="button"
                              onClick={() => openAreaDetail(rec.areaId)}
                              className="font-medium text-ink hover:text-sky-600 dark:hover:text-sky-400 text-left"
                            >
                              {rec.areaName}
                            </button>
                            <div className="mt-0.5 flex items-center gap-2">
                              <span className="font-mono text-[11px] tabular-nums text-sky-600 dark:text-sky-400">
                                {rec.priorityScore.toFixed(1)}/100
                              </span>
                              <StatusLabel status={rec.priorityCategory} />
                            </div>
                          </td>
                          <td className="px-3 py-3 align-top">
                            <div className="text-ink">{rec.resourceName}</div>
                            <div className="text-[11px] font-mono text-muted">
                              {rec.requestId} · {rec.category}
                            </div>
                            {pred && (
                              <div className="mt-0.5 text-[10px] font-mono text-amber-600 dark:text-amber-400 tabular-nums whitespace-nowrap">
                                Predictive {pred.score.toFixed(1)} · {pred.recommendedDispatchWindow}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 align-top text-right font-mono tabular-nums">
                            <div className="text-ink font-medium">{rec.unmetQuantity.toLocaleString()}</div>
                            <div className="text-[10px] text-muted">
                              of {rec.requestedQuantity.toLocaleString()}
                            </div>
                          </td>
                          <td className="px-3 py-3 align-top text-right font-mono tabular-nums">
                            <div className={overStock ? 'text-red-600 dark:text-red-400 font-semibold' : 'text-ink'}>
                              {rec.availableInventory.toLocaleString()}
                            </div>
                            <div className="text-[10px] text-muted">
                              Planned: {plannedTotal.toLocaleString()}
                            </div>
                          </td>
                          <td className="px-3 py-3 align-top text-right font-mono tabular-nums text-sky-600 dark:text-sky-400">
                            {rec.recommendedQuantity.toLocaleString()}
                          </td>
                          <td className="px-3 py-3 align-top text-right">
                            <input
                              type="number"
                              min={0}
                              max={stockCeiling}
                              disabled={!canCommitAllocations || rec.excluded}
                              aria-label={`Adjusted allocation quantity for ${rec.areaName} ${rec.resourceName}`}
                              value={rec.adjustedQuantity}
                              onChange={(e) => handleQtyChange(rec.key, Number(e.target.value))}
                              className="w-20 rounded border border-line bg-canvas px-2 py-1 text-right font-mono text-xs tabular-nums text-ink focus:border-sky-400 focus:outline-none disabled:opacity-50"
                            />
                          </td>
                          <td className="px-3 py-3 align-top max-w-xs">
                            <p className="text-[11px] text-muted leading-relaxed">{rec.reason}</p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-3">
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() => setExpandedKey(isExpanded ? null : rec.key)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline"
                              >
                                {isExpanded ? (
                                  <ChevronUp className="h-3 w-3" />
                                ) : (
                                  <ChevronDown className="h-3 w-3" />
                                )}
                                Why This Recommendation?
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAskAiExplain(rec)}
                                className="inline-flex items-center gap-1 text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline"
                              >
                                <Sparkles className="h-3 w-3" />
                                AI Explain
                              </button>
                              {rec.availableInventory < rec.unmetQuantity && (
                                <button
                                  type="button"
                                  onClick={() => setCurrentPage('alternatives')}
                                  className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 hover:underline"
                                >
                                  Find Substitute
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="bg-canvas/60">
                            <td colSpan={8} className="px-4 py-3">
                              <div className="rounded-md border border-line bg-surface p-3.5 space-y-2.5 text-[11px]">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-semibold text-ink">
                                    Deterministic Breakdown — {rec.areaName} ({rec.requestId})
                                  </span>
                                  <span className="font-mono text-muted tabular-nums">
                                    Cap Check: min(Unmet {rec.unmetQuantity.toLocaleString()}, Avail{' '}
                                    {rec.availableInventory.toLocaleString()}) ={' '}
                                    {stockCeiling.toLocaleString()} {rec.unit} max
                                  </span>
                                </div>
                                {prio && (
                                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7 font-mono tabular-nums">
                                    <div className="rounded border border-line bg-canvas px-2 py-1.5">
                                      <div className="text-[10px] text-muted">Severity (20%)</div>
                                      <div className="font-semibold text-ink">{prio.factors.severity.toFixed(1)}</div>
                                    </div>
                                    <div className="rounded border border-line bg-canvas px-2 py-1.5">
                                      <div className="text-[10px] text-muted">Shortage (25%)</div>
                                      <div className="font-semibold text-ink">{prio.factors.shortage.toFixed(1)}</div>
                                    </div>
                                    <div className="rounded border border-line bg-canvas px-2 py-1.5">
                                      <div className="text-[10px] text-muted">Medical (20%)</div>
                                      <div className="font-semibold text-ink">{prio.factors.medicalUrgency.toFixed(1)}</div>
                                    </div>
                                    <div className="rounded border border-line bg-canvas px-2 py-1.5">
                                      <div className="text-[10px] text-muted">Population (15%)</div>
                                      <div className="font-semibold text-ink">{prio.factors.populationImpact.toFixed(1)}</div>
                                    </div>
                                    <div className="rounded border border-line bg-canvas px-2 py-1.5">
                                      <div className="text-[10px] text-muted">Vulnerab. (10%)</div>
                                      <div className="font-semibold text-ink">{prio.factors.vulnerability.toFixed(1)}</div>
                                    </div>
                                    <div className="rounded border border-line bg-canvas px-2 py-1.5">
                                      <div className="text-[10px] text-muted">Access (5%)</div>
                                      <div className="font-semibold text-ink">{prio.factors.accessibilityDifficulty.toFixed(1)}</div>
                                    </div>
                                    <div className="rounded border border-line bg-canvas px-2 py-1.5">
                                      <div className="text-[10px] text-muted">Aid Delay (5%)</div>
                                      <div className="font-semibold text-ink">{prio.factors.assistanceDelay.toFixed(1)}</div>
                                    </div>
                                  </div>
                                )}
                                <div className="flex flex-wrap items-center justify-between gap-2 text-muted">
                                  <span>{prio?.explanation ?? rec.reason}</span>
                                  {pred && (
                                    <span className="font-mono text-sky-600 dark:text-sky-400">
                                      Density {pred.densityPerSqKm.toLocaleString()}/km² · +24h risk{' '}
                                      {pred.projectedScore24h.toFixed(1)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        /* Equity Strategy Comparison Tab */
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {strategyResults.map((res) => (
              <div
                key={res.strategy}
                className={`rounded-lg border p-4 bg-surface space-y-2.5 ${
                  res.strategy === 'fairrelief' ? 'border-sky-500/50' : 'border-line'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-ink">{res.label}</h3>
                  {res.strategy === 'fairrelief' && (
                    <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400">Recommended</span>
                  )}
                </div>
                <p className="text-xs text-muted leading-relaxed">{res.description}</p>
                <div className="grid grid-cols-2 gap-2 border-t border-line pt-2.5 text-xs">
                  <div>
                    <div className="text-[11px] text-muted">Lowest Coverage</div>
                    <div className="font-mono font-semibold tabular-nums text-ink">
                      {res.lowestAreaCoveragePct.toFixed(1)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted">Coverage Variance</div>
                    <div className="font-mono font-semibold tabular-nums text-ink">
                      {res.coverageVariance.toFixed(1)}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <section className="xl:col-span-7 rounded-lg border border-line bg-surface p-5">
              <SectionHeader
                title="Measurable Fairness & Fulfillment Comparison"
                subtitle="Evaluated on current available centralized inventory across active unmet demand."
              />
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-line text-muted">
                      <th className="py-2.5 pr-3 font-medium">Indicator</th>
                      {strategyResults.map((r) => (
                        <th key={r.strategy} className="py-2.5 px-2 font-medium text-right">
                          {r.strategy === 'fairrelief'
                            ? 'FAIRRELIEF'
                            : r.strategy.charAt(0).toUpperCase() + r.strategy.slice(1)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line font-mono tabular-nums">
                    <tr>
                      <td className="py-2.5 pr-3 font-sans text-ink">Total Demand Fulfilled</td>
                      {strategyResults.map((r) => (
                        <td key={r.strategy} className="py-2.5 px-2 text-right text-ink">
                          {r.demandFulfillmentPct.toFixed(1)}%
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-sans text-ink">Critical Demand Fulfilled</td>
                      {strategyResults.map((r) => (
                        <td key={r.strategy} className="py-2.5 px-2 text-right text-ink">
                          {r.criticalDemandFulfillmentPct.toFixed(1)}%
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-sans text-ink">Areas Receiving Aid</td>
                      {strategyResults.map((r) => (
                        <td key={r.strategy} className="py-2.5 px-2 text-right text-ink">
                          {r.areasCovered} / {r.totalEligibleAreas}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-sans text-ink">Lowest Area Coverage</td>
                      {strategyResults.map((r) => (
                        <td
                          key={r.strategy}
                          className={`py-2.5 px-2 text-right font-semibold ${
                            r.lowestAreaCoveragePct < 20
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {r.lowestAreaCoveragePct.toFixed(1)}%
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-sans text-ink">Coverage Variance (Lower = Fairer)</td>
                      {strategyResults.map((r) => (
                        <td key={r.strategy} className="py-2.5 px-2 text-right text-ink">
                          {r.coverageVariance.toFixed(1)}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-sans text-ink">Remaining Critical Gap</td>
                      {strategyResults.map((r) => (
                        <td key={r.strategy} className="py-2.5 px-2 text-right text-amber-600 dark:text-amber-400">
                          {r.remainingCriticalGap.toLocaleString()}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section className="xl:col-span-5 rounded-lg border border-line bg-surface p-5">
              <SectionHeader
                title="Visual Equity Profile"
                subtitle="Comparing total fulfillment against critical need and lowest-served community coverage."
              />
              <div className="mt-4">
                <StrategyMetricsChart results={strategyResults} />
              </div>
            </section>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Resource Allocation"
        message={`Commit ${activeItemsToCommit.length} allocation line(s) totaling ${totalUnitsPlanned.toLocaleString()} resource units? Inventory available stock and request statuses will update immediately.`}
        confirmLabel="Commit Allocations"
        onConfirm={handleCommitAllocations}
        onCancel={() => setConfirmOpen(false)}
      />

      <Modal
        open={aiExplainOpen}
        onClose={() => setAiExplainOpen(false)}
        title={`AI Allocation Rationale — ${aiExplainTitle}`}
        subtitle="AI-assisted interpretation of calculated priority factors (requires coordinator verification)."
      >
        {aiExplainLoading ? (
          <div className="py-8 text-center text-xs text-muted">
            Generating explanation from calculated priority breakdown...
          </div>
        ) : aiExplainError ? (
          <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200">
            {aiExplainError}
          </div>
        ) : (
          <div className="space-y-3 text-xs text-ink leading-relaxed">
            <p>{aiExplainText}</p>
            <div className="border-t border-line pt-2 text-[11px] text-muted">
              AI-assisted output based strictly on application calculation inputs. Human coordinator approval is required.
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
