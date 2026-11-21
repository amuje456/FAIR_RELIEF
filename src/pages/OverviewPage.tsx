import React, { useMemo } from 'react';
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  ClipboardList,
  Package,
  Truck,
  Users,
} from 'lucide-react';
import { useFairRelief } from '../context/FairReliefContext';
import {
  computeCategoryDemandAndSupply,
  getAreaRequestSummary,
} from '../engine/calculations';
import { DemandSupplyChart } from '../components/charts/Charts';
import { KpiCard, SectionHeader, StatusLabel } from '../components/ui/Primitives';

export const OverviewPage: React.FC = () => {
  const {
    disasters,
    activeDisaster,
    activeDisasterId,
    activeDisasterAreas,
    activeDisasterRequests,
    resources,
    areaPriorities,
    operationalAlerts,
    activityLogs,
    globalSearch,
    setCurrentPage,
    openAreaDetail,
  } = useFairRelief();

  const kpis = useMemo(() => {
    const activeDisastersCount = disasters.filter((d) => d.status === 'Active').length;
    const totalAffected = activeDisasterAreas.reduce((s, a) => s + a.affectedPopulation, 0);
    const criticalAreasCount = activeDisasterAreas.filter(
      (a) => areaPriorities.get(a.id)?.category === 'Critical'
    ).length;
    const pendingRequestsCount = activeDisasterRequests.filter(
      (r) => r.status === 'Pending' || r.status === 'Under Review' || r.status === 'Approved'
    ).length;
    const totalAvailable = resources.reduce((s, r) => s + r.quantityAvailable, 0);
    const totalDistributed = resources.reduce((s, r) => s + r.quantityDelivered, 0);

    return {
      activeDisastersCount,
      totalAffected,
      criticalAreasCount,
      pendingRequestsCount,
      totalAvailable,
      totalDistributed,
    };
  }, [disasters, activeDisasterAreas, activeDisasterRequests, resources, areaPriorities]);

  const rankedAreas = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return activeDisasterAreas
      .filter((a) => !q || a.name.toLowerCase().includes(q) || a.sectorCode.toLowerCase().includes(q))
      .map((area) => {
        const prio = areaPriorities.get(area.id);
        const summary = getAreaRequestSummary(area.id, activeDisasterRequests);
        return { area, prio, summary };
      })
      .sort((a, b) => (b.prio?.score ?? 0) - (a.prio?.score ?? 0));
  }, [activeDisasterAreas, activeDisasterRequests, areaPriorities, globalSearch]);

  const categoryData = useMemo(
    () => computeCategoryDemandAndSupply(activeDisasterId, activeDisasterRequests, resources),
    [activeDisasterId, activeDisasterRequests, resources]
  );

  const inventoryBreakdown = useMemo(() => {
    const available = resources.reduce((s, r) => s + r.quantityAvailable, 0);
    const reserved = resources.reduce((s, r) => s + r.quantityReserved, 0);
    const allocated = resources.reduce((s, r) => s + r.quantityAllocated, 0);
    const delivered = resources.reduce((s, r) => s + r.quantityDelivered, 0);
    const totalPool = Math.max(1, available + reserved + allocated);
    return { available, reserved, allocated, delivered, totalPool };
  }, [resources]);

  const recentLogs = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return activityLogs
      .filter(
        (l) =>
          !q ||
          l.description.toLowerCase().includes(q) ||
          (l.areaName ?? '').toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [activityLogs, globalSearch]);

  return (
    <div className="space-y-6">
      {/* Situation Overview Header Strip */}
      {activeDisaster && (
        <section
          aria-label="Active disaster situation overview"
          className="rounded-lg border border-line bg-surface p-5"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted">
                <StatusLabel status={activeDisaster.status} />
                <span aria-hidden="true">·</span>
                <StatusLabel status={activeDisaster.severity} />
                <span aria-hidden="true">·</span>
                <span>{activeDisaster.type}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  Started {new Date(activeDisaster.startedAt).toLocaleDateString()}
                </span>
              </div>
              <h2 className="text-lg font-semibold text-ink">{activeDisaster.name}</h2>
              <p className="text-xs text-muted max-w-3xl leading-relaxed">
                {activeDisaster.location} — {activeDisaster.description}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setCurrentPage('gaps')}
                className="rounded-md border border-line bg-elevated px-3.5 py-2 text-xs font-medium text-ink hover:bg-canvas whitespace-nowrap"
              >
                Inspect Relief Gaps
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage('allocation')}
                className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 whitespace-nowrap"
              >
                <span>Open Smart Allocation</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 6 KPI Cards */}
      <section aria-label="Key operational metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label="Active Disasters"
          value={kpis.activeDisastersCount}
          context={`${disasters.length} total tracked`}
          icon={<Activity className="h-4 w-4" />}
          tone="accent"
          onClick={() => setCurrentPage('disasters')}
        />
        <KpiCard
          label="People Affected"
          value={kpis.totalAffected.toLocaleString()}
          context={`Across ${activeDisasterAreas.length} sectors`}
          icon={<Users className="h-4 w-4" />}
          onClick={() => setCurrentPage('areas')}
        />
        <KpiCard
          label="Critical Areas"
          value={kpis.criticalAreasCount}
          context="Priority score >= 80"
          icon={<AlertOctagon className="h-4 w-4" />}
          tone={kpis.criticalAreasCount > 0 ? 'critical' : 'success'}
          onClick={() => setCurrentPage('areas')}
        />
        <KpiCard
          label="Open Requests"
          value={kpis.pendingRequestsCount}
          context={`${activeDisasterRequests.length} total requests`}
          icon={<ClipboardList className="h-4 w-4" />}
          tone="warning"
          onClick={() => setCurrentPage('requests')}
        />
        <KpiCard
          label="Available Stock"
          value={kpis.totalAvailable.toLocaleString()}
          context="Ready across depots"
          icon={<Package className="h-4 w-4" />}
          tone="accent"
          onClick={() => setCurrentPage('inventory')}
        />
        <KpiCard
          label="Delivered Units"
          value={kpis.totalDistributed.toLocaleString()}
          context="Confirmed deliveries"
          icon={<Truck className="h-4 w-4" />}
          tone="success"
          onClick={() => setCurrentPage('analytics')}
        />
      </section>

      {/* Main Analytics + Priority Areas Split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Priority Areas Table (8 cols) */}
        <section className="xl:col-span-8 rounded-lg border border-line bg-surface p-5">
          <SectionHeader
            title="Priority Affected Areas"
            subtitle="Ranked dynamically by normalized severity, shortage, medical urgency, and neglect delay."
            actions={
              <button
                type="button"
                onClick={() => setCurrentPage('areas')}
                className="text-xs font-medium text-sky-400 hover:underline whitespace-nowrap"
              >
                Manage All Areas
              </button>
            }
          />
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="pb-2.5 pr-3 font-medium">Area</th>
                  <th className="pb-2.5 px-3 font-medium text-right">Priority</th>
                  <th className="pb-2.5 px-3 font-medium">Severity</th>
                  <th className="pb-2.5 px-3 font-medium text-right">Affected</th>
                  <th className="pb-2.5 px-3 font-medium">Primary Shortage</th>
                  <th className="pb-2.5 px-3 font-medium text-right">Aid Coverage</th>
                  <th className="pb-2.5 pl-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rankedAreas.map(({ area, prio, summary }) => (
                  <tr
                    key={area.id}
                    className="hover:bg-elevated/50 transition-colors"
                  >
                    <td className="py-3 pr-3">
                      <button
                        type="button"
                        onClick={() => openAreaDetail(area.id)}
                        className="font-medium text-ink hover:text-sky-400 text-left"
                      >
                        {area.name}
                      </button>
                      <div className="text-[11px] text-muted">{area.sectorCode}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-ink">
                      {prio?.score.toFixed(1) ?? '—'}
                    </td>
                    <td className="py-3 px-3">
                      <StatusLabel status={area.severity} />
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-ink">
                      {area.affectedPopulation.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-muted">
                      {prio?.mostCriticalShortage ?? '—'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      <span
                        className={
                          summary.coveragePct < 35
                            ? 'text-red-400 font-semibold'
                            : summary.coveragePct < 70
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                        }
                      >
                        {summary.coveragePct.toFixed(0)}%
                      </span>
                    </td>
                    <td className="py-3 pl-3">
                      <StatusLabel status={prio?.category ?? 'Moderate'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Critical Alerts Panel (4 cols) */}
        <section className="xl:col-span-4 rounded-lg border border-line bg-surface p-5 flex flex-col">
          <SectionHeader
            title="Critical Alerts"
            subtitle="Rule-based detection from current shortages & delays."
            actions={
              <button
                type="button"
                onClick={() => setCurrentPage('gaps')}
                className="text-xs font-medium text-sky-400 hover:underline whitespace-nowrap"
              >
                Gap Detector
              </button>
            }
          />
          <div className="mt-4 divide-y divide-line flex-1">
            {operationalAlerts.length === 0 ? (
              <p className="py-6 text-xs text-muted">No critical alerts currently active.</p>
            ) : (
              operationalAlerts.slice(0, 5).map((alert) => (
                <div key={alert.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <StatusLabel status={alert.severity} />
                    <button
                      type="button"
                      onClick={() =>
                        alert.areaId
                          ? openAreaDetail(alert.areaId)
                          : setCurrentPage(alert.targetPage)
                      }
                      className="text-[11px] font-medium text-sky-400 hover:underline"
                    >
                      Review
                    </button>
                  </div>
                  <div className="text-xs font-medium text-ink">{alert.title}</div>
                  <p className="text-[11px] text-muted leading-relaxed">{alert.description}</p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Bottom Row: Demand vs Supply Chart + Inventory Status + Recent Activity */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="xl:col-span-7 rounded-lg border border-line bg-surface p-5">
          <SectionHeader
            title="Demand vs. Available Inventory"
            subtitle="Category-level comparison of total requests, warehouse availability, and confirmed deliveries."
          />
          <div className="mt-4">
            <DemandSupplyChart data={categoryData} />
          </div>
        </section>

        <section className="xl:col-span-5 rounded-lg border border-line bg-surface p-5 space-y-6">
          <div>
            <SectionHeader
              title="Centralized Resource Status"
              actions={
                <button
                  type="button"
                  onClick={() => setCurrentPage('inventory')}
                  className="text-xs font-medium text-sky-400 hover:underline whitespace-nowrap"
                >
                  Inventory
                </button>
              }
            />
            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-md bg-elevated/60 p-3 border border-line">
                <div className="text-muted">Available Stock</div>
                <div className="mt-1 font-mono text-base font-semibold tabular-nums text-sky-400">
                  {inventoryBreakdown.available.toLocaleString()}
                </div>
              </div>
              <div className="rounded-md bg-elevated/60 p-3 border border-line">
                <div className="text-muted">Allocated Units</div>
                <div className="mt-1 font-mono text-base font-semibold tabular-nums text-indigo-400">
                  {inventoryBreakdown.allocated.toLocaleString()}
                </div>
              </div>
              <div className="rounded-md bg-elevated/60 p-3 border border-line">
                <div className="text-muted">Delivered Units</div>
                <div className="mt-1 font-mono text-base font-semibold tabular-nums text-emerald-400">
                  {inventoryBreakdown.delivered.toLocaleString()}
                </div>
              </div>
              <div className="rounded-md bg-elevated/60 p-3 border border-line">
                <div className="text-muted">Reserved Buffer</div>
                <div className="mt-1 font-mono text-base font-semibold tabular-nums text-amber-400">
                  {inventoryBreakdown.reserved.toLocaleString()}
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-line pt-4">
            <h3 className="text-sm font-semibold text-ink">Recent Activity</h3>
            <div className="mt-3 divide-y divide-line">
              {recentLogs.map((log) => (
                <div key={log.id} className="py-2 first:pt-0 last:pb-0 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <span className="font-medium text-ink">{log.action}</span>
                    <span className="text-muted"> — {log.description}</span>
                  </div>
                  <span className="font-mono text-[10px] text-muted whitespace-nowrap shrink-0">
                    {new Date(log.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
