import React, { useMemo, useState } from 'react';
import { AlertTriangle, Clock, Search, ShieldAlert } from 'lucide-react';
import { useFairRelief } from '../context/FairReliefContext';
import { getAreaRequestSummary, hoursBetween } from '../engine/calculations';
import { DEMO_REFERENCE_TIME } from '../data/demoData';
import type { GapSeverity } from '../types/fairrelief';
import {
  EmptyState,
  KpiCard,
  SectionHeader,
  StatusLabel,
} from '../components/ui/Primitives';

export const ReliefGapsPage: React.FC = () => {
  const {
    activeDisasterAreas,
    activeDisasterRequests,
    areaPriorities,
    reliefGaps,
    openAreaDetail,
    setCurrentPage,
  } = useFairRelief();

  const [severityFilter, setSeverityFilter] = useState<'All' | GapSeverity>('All');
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

  const filteredGaps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reliefGaps.filter((g) => {
      if (severityFilter !== 'All' && g.gapSeverity !== severityFilter) return false;
      if (
        q &&
        !g.areaName.toLowerCase().includes(q) &&
        !g.resourceName.toLowerCase().includes(q) &&
        !(g.requestId ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [reliefGaps, severityFilter, search]);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Relief Gap & Neglect Detector"
        subtitle="Continuously identifies underserved communities, unfulfilled critical demand, and prolonged assistance delays."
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
                  <span className={summary.coveragePct < 35 ? 'text-red-400' : 'text-amber-400'}>
                    {summary.coveragePct.toFixed(1)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Last Aid:</span>
                  <span className={hoursSinceAid === null ? 'text-red-400' : 'text-ink'}>
                    {hoursSinceAid === null ? 'Never' : `${Math.round(hoursSinceAid)}h ago`}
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

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface p-3">
        <div className="relative min-w-[200px] flex-1 max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search area, resource, or request..."
            aria-label="Search relief gaps"
            className="w-full rounded-md border border-line bg-canvas py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-muted focus:border-sky-400 focus:outline-none"
          />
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
          description="All requests matching this filter have achieved 100% delivery coverage."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line text-muted">
                <th className="px-4 py-3 font-medium">Gap Severity</th>
                <th className="px-4 py-3 font-medium">Area (Priority)</th>
                <th className="px-4 py-3 font-medium">Resource</th>
                <th className="px-4 py-3 font-medium text-right">Req / Deliv</th>
                <th className="px-4 py-3 font-medium text-right">Remaining Gap</th>
                <th className="px-4 py-3 font-medium text-right">Coverage</th>
                <th className="px-4 py-3 font-medium">Detection Triggers</th>
                <th className="px-4 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredGaps.map((gap) => (
                <tr key={gap.id} className="hover:bg-elevated/40">
                  <td className="px-4 py-3 align-top">
                    <StatusLabel status={gap.gapSeverity} />
                  </td>
                  <td className="px-4 py-3 align-top">
                    <button
                      type="button"
                      onClick={() => openAreaDetail(gap.areaId)}
                      className="font-medium text-ink hover:text-sky-400 text-left"
                    >
                      {gap.areaName}
                    </button>
                    <div className="text-[11px] font-mono tabular-nums text-muted">
                      Priority {gap.priorityScore.toFixed(1)} ·{' '}
                      {gap.hoursSinceLastAid === null
                        ? 'No aid yet'
                        : `${Math.round(gap.hoursSinceLastAid)}h since aid`}
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <div className="text-ink">{gap.resourceName}</div>
                    <div className="text-[11px] font-mono text-muted">{gap.requestId}</div>
                  </td>
                  <td className="px-4 py-3 align-top text-right font-mono tabular-nums text-ink">
                    {gap.requestedQuantity.toLocaleString()} /{' '}
                    {gap.deliveredQuantity.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 align-top text-right font-mono font-semibold tabular-nums text-red-400">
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
                    <button
                      type="button"
                      onClick={() => openAreaDetail(gap.areaId)}
                      className="text-sky-400 hover:underline whitespace-nowrap"
                    >
                      Open Area
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
