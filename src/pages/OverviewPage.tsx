import React, { useMemo } from 'react';
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  Database,
  Package,
  Play,
  ShieldCheck,
  Truck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFairRelief } from '../context/FairReliefContext';
import {
  computeCategoryDemandAndSupply,
  computeQuickStats,
  getAreaRequestSummary,
  hoursBetween,
} from '../engine/calculations';
import { DEMO_REFERENCE_TIME } from '../data/demoData';
import type { RecommendedActionItem } from '../types/fairrelief';
import { DemandSupplyChart } from '../components/charts/Charts';
import { QuickStatsCard } from '../components/charts/QuickStatsCard';
import { KpiCard, SectionHeader, StatusLabel } from '../components/ui/Primitives';

export const OverviewPage: React.FC = () => {
  const { appMode, enterDemoMode, roleDisplayLabel } = useAuth();
  const {
    disasters,
    activeDisaster,
    activeDisasterId,
    activeDisasterAreas,
    activeDisasterRequests,
    resources,
    areaPriorities,
    pendingPredictiveQueue,
    recommendedActions,
    acknowledgedIds,
    toggleAcknowledgeItem,
    settings,
    activityLogs,
    globalSearch,
    setCurrentPage,
    openAreaDetail,
    openRequestDetail,
    openDeliveryTracking,
    can,
    workspaceLoading,
    workspaceInitialized,
    initializeAuthenticatedWorkspace,
  } = useFairRelief();

  const [initializingWorkspace, setInitializingWorkspace] = React.useState(false);

  const kpis = useMemo(() => {
    const activeDisastersCount = disasters.filter((d) => d.status === 'Active').length;
    const totalAffected = activeDisasterAreas.reduce((s, a) => s + a.affectedPopulation, 0);
    const criticalAreasCount = activeDisasterAreas.filter(
      (a) => areaPriorities.get(a.id)?.category === 'Critical'
    ).length;
    const reviewRequestsCount = activeDisasterRequests.filter(
      (r) => r.status === 'Pending' || r.status === 'Under Review'
    ).length;
    const approvedUnallocatedCount = activeDisasterRequests.filter(
      (r) => r.status === 'Approved'
    ).length;
    const pendingRequestsCount = reviewRequestsCount + approvedUnallocatedCount;
    const totalAvailable = resources.reduce((s, r) => s + r.quantityAvailable, 0);
    const totalDistributed = resources.reduce((s, r) => s + r.quantityDelivered, 0);
    const unmetDemand = activeDisasterRequests
      .filter((r) => r.status !== 'Rejected')
      .reduce((s, r) => s + Math.max(0, r.requestedQuantity - r.deliveredQuantity), 0);
    const delayedCount = activeDisasterRequests.filter((r) => {
      if (r.status === 'Delivered' || r.status === 'Rejected') return false;
      const hrs = hoursBetween(r.requestedAt, DEMO_REFERENCE_TIME) ?? 0;
      return hrs >= settings.pendingAlertHoursThreshold;
    }).length;
    const inTransitCount = activeDisasterRequests.filter((r) => r.status === 'In Transit').length;

    return {
      activeDisastersCount,
      totalAffected,
      criticalAreasCount,
      reviewRequestsCount,
      approvedUnallocatedCount,
      pendingRequestsCount,
      totalAvailable,
      totalDistributed,
      unmetDemand,
      delayedCount,
      inTransitCount,
    };
  }, [disasters, activeDisasterAreas, activeDisasterRequests, resources, areaPriorities, settings.pendingAlertHoursThreshold]);

  const handleExecuteAction = (action: RecommendedActionItem) => {
    if (action.actionLabel === 'View Area' && action.areaId) {
      openAreaDetail(action.areaId);
      return;
    }
    if (action.actionLabel === 'View Request' && action.requestId) {
      openRequestDetail(action.requestId);
      return;
    }
    if (action.actionLabel === 'Track Delivery') {
      openDeliveryTracking(action.requestId);
      return;
    }
    setCurrentPage(action.targetPage);
  };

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

  const quickStats = useMemo(
    () => computeQuickStats(disasters, activeDisasterRequests, resources),
    [disasters, activeDisasterRequests, resources]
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
      {/* Authenticated Empty Workspace Setup Banner */}
      {appMode === 'authenticated' &&
        !workspaceLoading &&
        !workspaceInitialized &&
        disasters.length === 0 && (
          <section
            aria-label="Authenticated workspace initialization"
            className="rounded-lg border border-sky-500/40 bg-sky-500/10 p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
          >
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-mono text-sky-600 dark:text-sky-400">
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
                <span>AUTHENTICATED WORKSPACE READY · ROLE: {roleDisplayLabel.toUpperCase()}</span>
              </div>
              <h2 className="text-base font-semibold text-ink">
                No Cloud Operational Records Seeded Yet
              </h2>
              <p className="text-xs text-muted max-w-2xl leading-relaxed">
                {can('manage_disasters')
                  ? 'Authenticated workspaces start clean and isolated from Demo Mode. Initialize an operational baseline in Firestore or create your first disaster operation manually.'
                  : 'This authenticated workspace is currently empty. A Disaster Coordinator or Administrator must initialize operational records before live operations appear, or you can explore the isolated Demo Mode.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {can('manage_disasters') ? (
                <>
                  <button
                    type="button"
                    disabled={initializingWorkspace}
                    onClick={async () => {
                      setInitializingWorkspace(true);
                      await initializeAuthenticatedWorkspace();
                      setInitializingWorkspace(false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50 whitespace-nowrap"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {initializingWorkspace ? 'Initializing...' : 'Initialize Operational Baseline'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentPage('disasters')}
                    className="rounded-md border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-elevated whitespace-nowrap"
                  >
                    Create Disaster Manually
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => enterDemoMode('overview')}
                  className="inline-flex items-center gap-1.5 rounded-md bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-500 whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5" />
                  Explore Isolated Demo Mode
                </button>
              )}
            </div>
          </section>
        )}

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
          context={`${kpis.reviewRequestsCount} review · ${kpis.approvedUnallocatedCount} approved`}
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
          onClick={() => openDeliveryTracking()}
        />
      </section>

      {/* Unmet Demand & Delivery Delay Signal Bar */}
      <section
        aria-label="Unmet demand and delivery delay summary"
        className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs"
      >
        <button
          type="button"
          onClick={() => setCurrentPage('gaps')}
          className="flex items-center justify-between rounded-lg border border-line bg-surface px-4 py-3 text-left hover:bg-elevated transition-colors"
        >
          <div>
            <div className="text-muted">Unmet Demand</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-red-600 dark:text-red-400">
              {kpis.unmetDemand.toLocaleString()} units
            </div>
          </div>
          <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400">Inspect Gaps &rarr;</span>
        </button>

        <button
          type="button"
          onClick={() => setCurrentPage('gaps')}
          className="flex items-center justify-between rounded-lg border border-line bg-surface px-4 py-3 text-left hover:bg-elevated transition-colors"
        >
          <div>
            <div className="text-muted">Delivery Delays (&ge;{settings.pendingAlertHoursThreshold}h)</div>
            <div className="mt-0.5 flex items-center gap-1.5 font-mono text-base font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span>{kpis.delayedCount} delayed</span>
            </div>
          </div>
          <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400">Review Delays &rarr;</span>
        </button>

        <button
          type="button"
          onClick={() => openDeliveryTracking()}
          className="flex items-center justify-between rounded-lg border border-line bg-surface px-4 py-3 text-left hover:bg-elevated transition-colors"
        >
          <div>
            <div className="text-muted">Active In-Transit Convoys</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-sky-600 dark:text-sky-400">
              {kpis.inTransitCount} active shipment{kpis.inTransitCount === 1 ? '' : 's'}
            </div>
          </div>
          <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400">Track Shipments &rarr;</span>
        </button>
      </section>

      {/* Aggregated Quick Stats Visualization Card */}
      <QuickStatsCard
        stats={quickStats}
        activeDisasterName={activeDisaster?.name}
        topPredictiveRequest={pendingPredictiveQueue[0] ?? null}
        escalatedPendingCount={pendingPredictiveQueue.filter((p) => p.urgencyMismatch).length}
        onNavigate={setCurrentPage}
      />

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
                className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap"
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
                        className="font-medium text-ink hover:text-sky-600 dark:hover:text-sky-400 text-left"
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
                            ? 'text-red-600 dark:text-red-400 font-semibold'
                            : summary.coveragePct < 70
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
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

        {/* Recommended Actions Center (4 cols) */}
        <section className="xl:col-span-4 rounded-lg border border-line bg-surface p-5 flex flex-col">
          <SectionHeader
            title="Recommended Actions"
            subtitle="Deduplicated coordinator queue ranked Critical → High → Moderate → Low."
            actions={
              <button
                type="button"
                onClick={() => setCurrentPage('gaps')}
                className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap"
              >
                Gap Detector
              </button>
            }
          />
          <div className="mt-4 divide-y divide-line flex-1">
            {recommendedActions.length === 0 ? (
              <p className="py-6 text-xs text-muted">No recommended actions currently triggered.</p>
            ) : (
              recommendedActions.slice(0, 6).map((item) => {
                const acknowledged = acknowledgedIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    className={`py-3 first:pt-0 last:pb-0 space-y-1.5 ${
                      acknowledged ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <StatusLabel status={item.severity} />
                        <span className="truncate rounded bg-elevated px-1.5 py-0.5 text-[10px] font-medium text-muted">
                          {item.categoryLabel}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleAcknowledgeItem(item.id)}
                        aria-label={`${acknowledged ? 'Reopen' : 'Acknowledge'} ${item.title}`}
                        className={`inline-flex items-center gap-1 text-[10px] font-medium whitespace-nowrap ${
                          acknowledged
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-muted hover:text-ink'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        {acknowledged ? 'Reviewed' : 'Acknowledge'}
                      </button>
                    </div>
                    <div className="text-xs font-medium text-ink">{item.title}</div>
                    <p className="text-[11px] text-muted leading-relaxed">{item.description}</p>
                    <div className="pt-0.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleExecuteAction(item)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                      >
                        <span>{item.actionLabel}</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                      {item.areaName && (
                        <span className="text-[10px] text-muted truncate">{item.areaName}</span>
                      )}
                    </div>
                  </div>
                );
              })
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
                  className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap"
                >
                  Inventory
                </button>
              }
            />
            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-md bg-elevated/60 p-3 border border-line">
                <div className="text-muted">Available Stock</div>
                <div className="mt-1 font-mono text-base font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                  {inventoryBreakdown.available.toLocaleString()}
                </div>
              </div>
              <div className="rounded-md bg-elevated/60 p-3 border border-line">
                <div className="text-muted">Allocated Units</div>
                <div className="mt-1 font-mono text-base font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                  {inventoryBreakdown.allocated.toLocaleString()}
                </div>
              </div>
              <div className="rounded-md bg-elevated/60 p-3 border border-line">
                <div className="text-muted">Delivered Units</div>
                <div className="mt-1 font-mono text-base font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {inventoryBreakdown.delivered.toLocaleString()}
                </div>
              </div>
              <div className="rounded-md bg-elevated/60 p-3 border border-line">
                <div className="text-muted">Reserved Buffer</div>
                <div className="mt-1 font-mono text-base font-semibold tabular-nums text-amber-600 dark:text-amber-400">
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
