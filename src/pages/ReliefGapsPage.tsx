import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useFairRelief } from '../context/FairReliefContext';
import { getAreaRequestSummary, hoursBetween } from '../engine/calculations';
import { DEMO_REFERENCE_TIME } from '../data/demoData';
import type { GapCategory, GapSeverity, ReliefGapItem } from '../types/fairrelief';
import {
  EmptyState,
  KpiCard,
  SectionHeader,
  StatusLabel,
} from '../components/ui/Primitives';

const GAP_CATEGORIES: GapCategory[] = [
  'Resource Gap',
  'Coverage Gap',
  'Critical Need Gap',
  'Delivery Gap',
  'Delay Gap',
  'Neglect Gap',
];

const SEVERITY_ORDER: Record<GapSeverity, number> = {
  Critical: 4,
  High: 3,
  Moderate: 2,
  Low: 1,
};

export const ReliefGapsPage: React.FC = () => {
  const {
    activeDisasterAreas,
    activeDisasterRequests,
    areaPriorities,
    reliefGaps,
    acknowledgedIds,
    toggleAcknowledgeItem,
    openAreaDetail,
    openRequestDetail,
    openDeliveryTracking,
    setCurrentPage,
    globalSearch,
  } = useFairRelief();

  const [severityFilter, setSeverityFilter] = useState<'All' | GapSeverity>('All');
  const [categoryFilter, setCategoryFilter] = useState<'All' | GapCategory>('All');
  const [sortBy, setSortBy] = useState<'severity' | 'priority' | 'delay' | 'gap'>('severity');
  const [search, setSearch] = useState('');

  const metrics = useMemo(() => {
    const criticalGaps = reliefGaps.filter((g) => g.gapSeverity === 'Critical');
    const totalUnmetUnits = reliefGaps.reduce((s, g) => s + g.remainingGap, 0);
    const oldestPendingHours =
      reliefGaps.length > 0 ? Math.max(...reliefGaps.map((g) => g.hoursPending)) : 0;

    // Underserved area ranking
    const underservedAreas = activeDisasterAreas
      .map((area) => {
        const prio = areaPriorities.get(area.id);
        const summary = getAreaRequestSummary(area.id, activeDisasterRequests);
        const hoursSinceAid = hoursBetween(area.lastAssistanceAt, DEMO_REFERENCE_TIME);
        const neglectScore =
          (prio?.score ?? 50) * (1 - summary.coveragePct / 120) +
          (hoursSinceAid === null ? 30 : Math.min(25, hoursSinceAid / 2));
        return { area, prio, summary, hoursSinceAid, neglectScore };
      })
      .filter((x) => x.summary.unmet > 0 || x.hoursSinceAid === null)
      .sort((a, b) => b.neglectScore - a.neglectScore);

    return {
      criticalCount: criticalGaps.length,
      totalUnmetUnits,
      oldestPendingHours,
      mostUnderserved: underservedAreas[0]?.area.name ?? 'None',
      underservedAreas,
    };
  }, [reliefGaps, activeDisasterAreas, activeDisasterRequests, areaPriorities]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<GapCategory, number>();
    for (const c of GAP_CATEGORIES) counts.set(c, 0);
    for (const g of reliefGaps) {
      counts.set(g.gapCategory, (counts.get(g.gapCategory) ?? 0) + 1);
      for (const sec of g.secondaryCategories) {
        if (sec !== g.gapCategory) {
          counts.set(sec, (counts.get(sec) ?? 0) + 1);
        }
      }
    }
    return counts;
  }, [reliefGaps]);

  const filteredGaps = useMemo(() => {
    const localQ = search.trim().toLowerCase();
    const globalQ = globalSearch.trim().toLowerCase();
    return reliefGaps
      .filter((g) => {
        if (severityFilter !== 'All' && g.gapSeverity !== severityFilter) return false;
        if (
          categoryFilter !== 'All' &&
          g.gapCategory !== categoryFilter &&
          !g.secondaryCategories.includes(categoryFilter)
        ) {
          return false;
        }
        const matches = (term: string) =>
          !term ||
          g.areaName.toLowerCase().includes(term) ||
          g.resourceName.toLowerCase().includes(term) ||
          g.category.toLowerCase().includes(term) ||
          g.gapCategory.toLowerCase().includes(term) ||
          (g.requestId ?? '').toLowerCase().includes(term);
        if (!matches(localQ) || !matches(globalQ)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'priority') return b.priorityScore - a.priorityScore;
        if (sortBy === 'delay') return b.hoursPending - a.hoursPending;
        if (sortBy === 'gap') return b.remainingGap - a.remainingGap;
        const sevDiff = SEVERITY_ORDER[b.gapSeverity] - SEVERITY_ORDER[a.gapSeverity];
        if (sevDiff !== 0) return sevDiff;
        return b.priorityScore - a.priorityScore;
      });
  }, [reliefGaps, severityFilter, categoryFilter, sortBy, search, globalSearch]);

  const handleGapAction = (gap: ReliefGapItem) => {
    if (gap.targetPage === 'requests' && gap.gapCategory === 'Delivery Gap') {
      openDeliveryTracking(gap.requestId);
      return;
    }
    if (gap.targetPage === 'requests' && gap.requestId) {
      openRequestDetail(gap.requestId);
      return;
    }
    if (gap.targetPage === 'areas') {
      openAreaDetail(gap.areaId);
      return;
    }
    setCurrentPage(gap.targetPage);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Relief Gap & Neglect Detector"
        subtitle="Detects all 6 operational gap classes: Resource, Coverage, Critical Need, Delivery, Delay, and Neglect gaps."
        actions={
          <button
            type="button"
            onClick={() => setCurrentPage('allocation')}
            className="rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 whitespace-nowrap"
          >
            Resolve in Smart Allocation
          </button>
        }
      />

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Critical Gaps Detected"
          value={metrics.criticalCount}
          context="Severe shortage or zero aid"
          icon={<ShieldAlert className="h-4 w-4" />}
          tone={metrics.criticalCount > 0 ? 'critical' : 'success'}
        />
        <KpiCard
          label="Total Unmet Demand"
          value={metrics.totalUnmetUnits.toLocaleString()}
          context="Units awaiting delivery"
          icon={<AlertTriangle className="h-4 w-4" />}
          tone="warning"
        />
        <KpiCard
          label="Most Underserved Area"
          value={metrics.mostUnderserved}
          context="Highest neglect-weighted gap"
          icon={<AlertTriangle className="h-4 w-4" />}
          tone="critical"
        />
        <KpiCard
          label="Oldest Unfulfilled Request"
          value={`${Math.round(metrics.oldestPendingHours)}h`}
          context="Since request submission"
          icon={<Clock className="h-4 w-4" />}
          tone="warning"
        />
      </div>

      {/* 6-Category Signal Strip */}
      <section
        aria-label="Gap categories breakdown"
        className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6 text-xs"
      >
        {GAP_CATEGORIES.map((cat) => {
          const count = categoryCounts.get(cat) ?? 0;
          const active = categoryFilter === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(active ? 'All' : cat)}
              className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                active
                  ? 'border-sky-500 bg-sky-500/12 text-ink'
                  : 'border-line bg-surface text-muted hover:bg-elevated'
              }`}
            >
              <div className="truncate text-[11px] font-medium">{cat}</div>
              <div className="mt-1 font-mono text-base font-semibold tabular-nums text-ink">
                {count}
              </div>
            </button>
          );
        })}
      </section>

      {/* Underserved Area Ranking */}
      <section className="rounded-lg border border-line bg-surface p-5">
        <SectionHeader
          title="Underserved Community Ranking"
          subtitle="Ranked by composite priority score, unmet coverage deficit, and hours since last confirmed delivery."
        />
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {metrics.underservedAreas.slice(0, 4).map(({ area, prio, summary, hoursSinceAid }, idx) => (
            <button
              key={area.id}
              type="button"
              onClick={() => openAreaDetail(area.id)}
              className="rounded-md border border-line bg-canvas/70 p-4 text-left hover:bg-elevated transition-colors"
            >
              <div className="flex items-center justify-between text-xs text-muted">
                <span className="font-mono">Rank #{idx + 1}</span>
                <StatusLabel status={prio?.category ?? 'Moderate'} />
              </div>
              <div className="mt-1.5 text-sm font-semibold text-ink">{area.name}</div>
              <div className="mt-2 space-y-1 text-xs font-mono tabular-nums text-muted">
                <div className="flex justify-between">
                  <span>Coverage:</span>
                  <span
                    className={
                      summary.coveragePct < 35
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }
                  >
                    {summary.coveragePct.toFixed(1)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Last Aid:</span>
                  <span className={hoursSinceAid === null ? 'text-red-600 dark:text-red-400' : 'text-ink'}>
                    {hoursSinceAid === null
                      ? 'Never'
                      : hoursSinceAid < 1
                      ? '<1h ago'
                      : `${Math.round(hoursSinceAid)}h ago`}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Unmet Gap:</span>
                  <span className="text-ink">{summary.unmet.toLocaleString()} units</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Filters & Sort */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface p-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search area, resource, or gap..."
              aria-label="Search relief gaps"
              className="w-full rounded-md border border-line bg-canvas py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-muted focus:border-sky-400 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by gap category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'All' | GapCategory)}
            className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
          >
            <option value="All">All 6 Gap Categories</option>
            {GAP_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort relief gaps"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'severity' | 'priority' | 'delay' | 'gap')}
            className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
          >
            <option value="severity">Sort: Severity</option>
            <option value="priority">Sort: Area Priority Score</option>
            <option value="delay">Sort: Delay Duration</option>
            <option value="gap">Sort: Remaining Gap</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-md border border-line bg-canvas p-1">
          {(['All', 'Critical', 'High', 'Moderate', 'Low'] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setSeverityFilter(lvl)}
              className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                severityFilter === lvl ? 'bg-elevated text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      {filteredGaps.length === 0 ? (
        <EmptyState
          title="No relief gaps match your filters"
          description="Relax your active severity/category filters or inspect another disaster operation."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line text-muted">
                <th className="px-4 py-3 font-medium">Severity & Class</th>
                <th className="px-4 py-3 font-medium">Area (Priority)</th>
                <th className="px-4 py-3 font-medium">Resource & Stock</th>
                <th className="px-4 py-3 font-medium text-right">Alloc / Transit / Deliv</th>
                <th className="px-4 py-3 font-medium text-right">Remaining Gap</th>
                <th className="px-4 py-3 font-medium text-right">Coverage</th>
                <th className="px-4 py-3 font-medium">Detection Triggers</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredGaps.map((gap) => {
                const ackKey = `gap:${gap.id}`;
                const reviewed = acknowledgedIds.includes(ackKey);
                return (
                  <tr
                    key={gap.id}
                    className={reviewed ? 'opacity-60 bg-canvas/20' : 'hover:bg-elevated/40'}
                  >
                    <td className="px-4 py-3 align-top space-y-1">
                      <StatusLabel status={gap.gapSeverity} />
                      <div className="inline-block rounded bg-elevated px-1.5 py-0.5 text-[10px] font-medium text-ink">
                        {gap.gapCategory}
                      </div>
                      {gap.secondaryCategories.length > 0 && (
                        <div className="text-[10px] text-muted">
                          +{gap.secondaryCategories.join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top">
                      <button
                        type="button"
                        onClick={() => openAreaDetail(gap.areaId)}
                        className="font-medium text-ink hover:text-sky-600 dark:hover:text-sky-400 text-left"
                      >
                        {gap.areaName}
                      </button>
                      <div className="text-[11px] font-mono tabular-nums text-muted">
                        Priority {gap.priorityScore.toFixed(1)} ·{' '}
                        {gap.hoursSinceLastAid === null
                          ? 'No aid yet'
                          : gap.hoursSinceLastAid < 1
                          ? '<1h since aid'
                          : `${Math.round(gap.hoursSinceLastAid)}h since aid`}
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="text-ink">{gap.resourceName}</div>
                      <div className="text-[11px] font-mono text-muted">
                        {gap.requestId ?? gap.category} · Avail: {gap.availableInventory.toLocaleString()}
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top text-right font-mono tabular-nums text-ink">
                      <div>
                        {gap.allocatedQuantity.toLocaleString()} /{' '}
                        {gap.dispatchedQuantity.toLocaleString()} /{' '}
                        {gap.deliveredQuantity.toLocaleString()}
                      </div>
                      <div className="text-[10px] text-muted">
                        of {gap.requestedQuantity.toLocaleString()} req
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top text-right font-mono font-semibold tabular-nums text-red-600 dark:text-red-400">
                      {gap.remainingGap.toLocaleString()} {gap.unit}
                    </td>
                    <td className="px-4 py-3 align-top text-right font-mono tabular-nums text-ink">
                      {gap.coveragePct.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 align-top max-w-xs">
                      <ul className="space-y-0.5 text-[11px] text-muted">
                        {gap.reasons.map((reason, idx) => (
                          <li key={idx}>· {reason}</li>
                        ))}
                      </ul>
                    </td>
                    <td className="px-4 py-3 align-top text-right">
                      <div className="inline-flex flex-col items-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleGapAction(gap)}
                          className="inline-flex items-center gap-1 font-medium text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap"
                        >
                          <span>{gap.recommendedAction}</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleAcknowledgeItem(ackKey)}
                          className={`inline-flex items-center gap-1 text-[10px] font-medium whitespace-nowrap ${
                            reviewed
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-muted hover:text-ink'
                          }`}
                        >
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          {reviewed ? 'Reviewed' : 'Mark Reviewed'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
