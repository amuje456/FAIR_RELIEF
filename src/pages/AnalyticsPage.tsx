import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useFairRelief } from '../context/FairReliefContext';
import {
  computeCategoryDemandAndSupply,
  getAreaRequestSummary,
  runStrategySimulation,
} from '../engine/calculations';
import { DEMO_REFERENCE_TIME } from '../data/demoData';
import type { AllocationStrategy, ResourceCategory } from '../types/fairrelief';
import {
  DemandSupplyChart,
  HorizontalProgressList,
  StrategyMetricsChart,
} from '../components/charts/Charts';
import { KpiCard, SectionHeader } from '../components/ui/Primitives';

export const AnalyticsPage: React.FC = () => {
  const {
    disasters,
    activeDisasterId,
    areas,
    requests,
    resources,
    activityLogs,
    settings,
    areaPriorities,
    openAreaDetail,
    pushToast,
  } = useFairRelief();

  const [reportDisasterId, setReportDisasterId] = useState(activeDisasterId);
  const [logFilter, setLogFilter] = useState('all');

  const scopedAreas = useMemo(
    () => areas.filter((a) => a.disasterId === reportDisasterId),
    [areas, reportDisasterId]
  );
  const scopedRequests = useMemo(
    () => requests.filter((r) => r.disasterId === reportDisasterId && r.status !== 'Rejected'),
    [requests, reportDisasterId]
  );

  const categoryData = useMemo(
    () => computeCategoryDemandAndSupply(reportDisasterId, scopedRequests, resources),
    [reportDisasterId, scopedRequests, resources]
  );

  const summaryMetrics = useMemo(() => {
    const totalRequested = scopedRequests.reduce((s, r) => s + r.requestedQuantity, 0);
    const totalAllocated = scopedRequests.reduce((s, r) => s + r.allocatedQuantity, 0);
    const totalDelivered = scopedRequests.reduce((s, r) => s + r.deliveredQuantity, 0);
    const fulfillmentRate =
      totalRequested > 0 ? ((totalDelivered / totalRequested) * 100).toFixed(1) : '100.0';
    const totalAvailable = resources.reduce((s, r) => s + r.quantityAvailable, 0);
    const utilizationRate =
      totalAvailable + totalAllocated > 0
        ? ((totalAllocated / (totalAvailable + totalAllocated)) * 100).toFixed(1)
        : '0.0';
    return {
      totalRequested,
      totalAllocated,
      totalDelivered,
      unmet: Math.max(0, totalRequested - totalDelivered),
      fulfillmentRate,
      utilizationRate,
    };
  }, [scopedRequests, resources]);

  const areaCoverageItems = useMemo(() => {
    return scopedAreas
      .map((area) => {
        const summary = getAreaRequestSummary(area.id, scopedRequests);
        const prio = areaPriorities.get(area.id);
        return {
          id: area.id,
          label: area.name,
          sublabel: `Priority ${prio?.score.toFixed(1) ?? '—'} · ${summary.totalDelivered.toLocaleString()} / ${summary.totalRequested.toLocaleString()} delivered`,
          valuePct: summary.coveragePct,
          valueText: `${summary.coveragePct.toFixed(0)}%`,
          tone:
            summary.coveragePct < 35
              ? ('critical' as const)
              : summary.coveragePct < 70
              ? ('warning' as const)
              : ('success' as const),
          onClick: () => openAreaDetail(area.id),
        };
      })
      .sort((a, b) => a.valuePct - b.valuePct);
  }, [scopedAreas, scopedRequests, areaPriorities, openAreaDetail]);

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
    for (const r of resources) stockByCat[r.category] += r.quantityAvailable;
    const list: AllocationStrategy[] = ['equal', 'population', 'urgency', 'fairrelief'];
    return list.map((s) =>
      runStrategySimulation(
        s,
        reportDisasterId,
        scopedAreas,
        scopedRequests,
        stockByCat,
        settings,
        DEMO_REFERENCE_TIME
      )
    );
  }, [reportDisasterId, scopedAreas, scopedRequests, resources, settings]);

  const filteredLogs = useMemo(() => {
    return activityLogs.filter(
      (l) => logFilter === 'all' || l.category === logFilter
    );
  }, [activityLogs, logFilter]);

  const handleExportCsv = () => {
    const headers = [
      'Area ID',
      'Area Name',
      'Sector Code',
      'Affected Population',
      'Severity',
      'Priority Score',
      'Requested Units',
      'Allocated Units',
      'Delivered Units',
      'Unmet Gap',
      'Coverage %',
    ];
    const rows = scopedAreas.map((area) => {
      const summary = getAreaRequestSummary(area.id, scopedRequests);
      const prio = areaPriorities.get(area.id);
      return [
        area.id,
        `"${area.name.replace(/"/g, '""')}"`,
        area.sectorCode,
        area.affectedPopulation,
        area.severity,
        prio?.score.toFixed(1) ?? '',
        summary.totalRequested,
        summary.totalAllocated,
        summary.totalDelivered,
        summary.unmet,
        summary.coveragePct.toFixed(1),
      ].join(',');
    });

    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fairrelief-report-${reportDisasterId.toLowerCase()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    pushToast({
      type: 'success',
      title: 'CSV Report Exported',
      description: `Downloaded area metrics for ${reportDisasterId}.`,
    });
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Analytics, Fairness Reports & Activity Audit"
        subtitle="Operational telemetry derived from centralized requests, allocations, deliveries, and inventory."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select disaster for report"
              value={reportDisasterId}
              onChange={(e) => setReportDisasterId(e.target.value)}
              className="rounded-md border border-line bg-surface px-3 py-2 text-xs text-ink"
            >
              {disasters.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        }
      />

      {/* Metrics Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Demand Fulfillment Rate"
          value={`${summaryMetrics.fulfillmentRate}%`}
          context={`${summaryMetrics.totalDelivered.toLocaleString()} delivered of ${summaryMetrics.totalRequested.toLocaleString()}`}
          icon={<span className="font-mono text-xs text-emerald-400">DEL</span>}
          tone="success"
        />
        <KpiCard
          label="Total Unmet Demand"
          value={summaryMetrics.unmet.toLocaleString()}
          context="Units pending allocation/delivery"
          icon={<span className="font-mono text-xs text-red-400">GAP</span>}
          tone="critical"
        />
        <KpiCard
          label="Allocated Units"
          value={summaryMetrics.totalAllocated.toLocaleString()}
          context="Assigned to area requests"
          icon={<span className="font-mono text-xs text-sky-400">ALC</span>}
          tone="accent"
        />
        <KpiCard
          label="Inventory Utilization"
          value={`${summaryMetrics.utilizationRate}%`}
          context="Allocated vs total stock pool"
          icon={<span className="font-mono text-xs text-indigo-400">UTL</span>}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="xl:col-span-7 rounded-lg border border-line bg-surface p-5">
          <SectionHeader
            title="Category Demand, Stock & Delivery"
            subtitle="Comparing requested demand against available warehouse stock and confirmed deliveries."
          />
          <div className="mt-4">
            <DemandSupplyChart data={categoryData} height={260} />
          </div>
        </section>

        <section className="xl:col-span-5 rounded-lg border border-line bg-surface p-5">
          <SectionHeader
            title="Area-Level Coverage Breakdown"
            subtitle="Sorted from lowest coverage to highest to surface underserved communities."
          />
          <div className="mt-4">
            <HorizontalProgressList items={areaCoverageItems} />
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="xl:col-span-5 rounded-lg border border-line bg-surface p-5">
          <SectionHeader
            title="Allocation Strategy Fairness Benchmark"
            subtitle="Projected impact of 4 distribution models on current stock."
          />
          <div className="mt-4">
            <StrategyMetricsChart results={strategyResults} />
          </div>
        </section>

        <section className="xl:col-span-7 rounded-lg border border-line bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-ink">Operational Activity Log</h2>
              <p className="text-xs text-muted">
                Audit trail of requests, allocations, deliveries, and stock adjustments.
              </p>
            </div>
            <select
              aria-label="Filter activity log"
              value={logFilter}
              onChange={(e) => setLogFilter(e.target.value)}
              className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
            >
              <option value="all">All Events</option>
              <option value="allocation">Allocations</option>
              <option value="delivery">Deliveries</option>
              <option value="request">Requests</option>
              <option value="inventory">Inventory</option>
              <option value="area">Areas</option>
              <option value="disaster">Disasters</option>
            </select>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-line">
            {filteredLogs.map((log) => (
              <div key={log.id} className="py-2.5 first:pt-0 last:pb-0 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-ink">
                    {log.action}
                    {log.areaName ? ` · ${log.areaName}` : ''}
                  </span>
                  <span className="font-mono text-[11px] text-muted whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleString()}
                  </span>
                </div>
                <div className="mt-0.5 text-muted">{log.description}</div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
