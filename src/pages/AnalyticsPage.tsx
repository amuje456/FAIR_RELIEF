import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileText, Printer } from 'lucide-react';
import { useFairRelief } from '../context/FairReliefContext';
import {
  computeCategoryDemandAndSupply,
  computeQuickStats,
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
import { EmptyState, KpiCard, SectionHeader } from '../components/ui/Primitives';

function escapeCsvCell(val: string | number): string {
  const s = String(val);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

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
    globalSearch,
  } = useFairRelief();

  const [reportDisasterId, setReportDisasterId] = useState(activeDisasterId);
  const [logFilter, setLogFilter] = useState('all');

  useEffect(() => {
    setReportDisasterId(activeDisasterId);
  }, [activeDisasterId]);

  useEffect(() => {
    if (reportDisasterId && !disasters.some((d) => d.id === reportDisasterId)) {
      setReportDisasterId(disasters[0]?.id ?? '');
    }
  }, [disasters, reportDisasterId]);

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
    const quick = computeQuickStats(disasters, scopedRequests, resources);
    const utilizationRate = quick.utilization.utilizationRatePct.toFixed(1);
    return {
      totalRequested,
      totalAllocated,
      totalDelivered,
      unmet: Math.max(0, totalRequested - totalDelivered),
      fulfillmentRate,
      utilizationRate,
    };
  }, [disasters, scopedRequests, resources]);

  const areaCoverageItems = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return scopedAreas
      .filter((area) => !q || area.name.toLowerCase().includes(q) || area.sectorCode.toLowerCase().includes(q))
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
  }, [scopedAreas, scopedRequests, areaPriorities, openAreaDetail, globalSearch]);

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
    const q = globalSearch.trim().toLowerCase();
    return activityLogs.filter(
      (l) =>
        (logFilter === 'all' || l.category === logFilter) &&
        (!q ||
          l.description.toLowerCase().includes(q) ||
          l.action.toLowerCase().includes(q) ||
          (l.areaName ?? '').toLowerCase().includes(q))
    );
  }, [activityLogs, logFilter, globalSearch]);

  const handleExportCsv = () => {
    if (scopedAreas.length === 0) {
      pushToast({
        type: 'warning',
        title: 'No Area Data to Export',
        description: 'Select a disaster with registered affected areas before exporting CSV.',
      });
      return;
    }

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
        escapeCsvCell(area.id),
        escapeCsvCell(area.name),
        escapeCsvCell(area.sectorCode),
        area.affectedPopulation,
        escapeCsvCell(area.severity),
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
    link.download = `fairrelief-report-${(reportDisasterId || 'operation').toLowerCase()}.csv`;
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

  const handleDownloadSummaryTxt = () => {
    if (scopedAreas.length === 0) {
      pushToast({
        type: 'warning',
        title: 'No Area Data to Export',
        description: 'Select a disaster with registered affected areas before downloading a summary.',
      });
      return;
    }

    const disasterObj = disasters.find((d) => d.id === reportDisasterId);
    const lines: string[] = [
      'FAIRRELIEF — OPERATIONS SUMMARY REPORT',
      '======================================',
      `Operation: ${disasterObj?.name ?? reportDisasterId} (${disasterObj?.status ?? 'Unknown'})`,
      `Location:  ${disasterObj?.location ?? 'N/A'}`,
      `Generated: ${new Date().toISOString()}`,
      '',
      'KEY METRICS',
      `  Demand Fulfillment Rate: ${summaryMetrics.fulfillmentRate}%`,
      `  Total Requested:         ${summaryMetrics.totalRequested.toLocaleString()} units`,
      `  Total Allocated:         ${summaryMetrics.totalAllocated.toLocaleString()} units`,
      `  Total Delivered:         ${summaryMetrics.totalDelivered.toLocaleString()} units`,
      `  Remaining Unmet Gap:     ${summaryMetrics.unmet.toLocaleString()} units`,
      `  Inventory Utilization:   ${summaryMetrics.utilizationRate}%`,
      '',
      'AREA COVERAGE BREAKDOWN',
    ];

    for (const area of scopedAreas) {
      const sum = getAreaRequestSummary(area.id, scopedRequests);
      const prio = areaPriorities.get(area.id);
      lines.push(
        `  - ${area.name} (${area.sectorCode}) | Priority ${prio?.score.toFixed(1) ?? 'N/A'} (${area.severity}) | Coverage ${sum.coveragePct.toFixed(1)}% | Delivered ${sum.totalDelivered}/${sum.totalRequested} | Unmet ${sum.unmet}`
      );
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fairrelief-summary-${(reportDisasterId || 'operation').toLowerCase()}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    pushToast({
      type: 'success',
      title: 'Text Summary Downloaded',
      description: `Saved operations summary for ${disasterObj?.name ?? reportDisasterId}.`,
    });
  };

  const handlePrintReport = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Analytics, Fairness Reports & Activity Audit"
        subtitle="Operational telemetry derived from centralized requests, allocations, deliveries, and inventory."
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <select
              aria-label="Select disaster for report"
              value={reportDisasterId}
              disabled={disasters.length === 0}
              onChange={(e) => setReportDisasterId(e.target.value)}
              className="rounded-md border border-line bg-surface px-3 py-2 text-xs text-ink disabled:opacity-60"
            >
              {disasters.length === 0 ? (
                <option value="">No tracked disasters</option>
              ) : (
                disasters.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))
              )}
            </select>
            <button
              type="button"
              onClick={handlePrintReport}
              disabled={scopedAreas.length === 0}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-elevated px-3.5 py-2 text-xs font-medium text-ink hover:bg-canvas disabled:opacity-40 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Summary
            </button>
            <button
              type="button"
              onClick={handleDownloadSummaryTxt}
              disabled={scopedAreas.length === 0}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-elevated px-3.5 py-2 text-xs font-medium text-ink hover:bg-canvas disabled:opacity-40 whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5" />
              Download Summary (.txt)
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={scopedAreas.length === 0}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-40 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        }
      />

      {scopedAreas.length === 0 ? (
        <EmptyState
          title="No analytics available for selected disaster"
          description="Register affected areas and relief requests for this disaster operation—or select an active disaster with field data—to generate reports and exports."
        />
      ) : (
        <>

      {/* Metrics Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Demand Fulfillment Rate"
          value={`${summaryMetrics.fulfillmentRate}%`}
          context={`${summaryMetrics.totalDelivered.toLocaleString()} delivered of ${summaryMetrics.totalRequested.toLocaleString()}`}
          icon={<span className="font-mono text-xs text-emerald-600 dark:text-emerald-400">DEL</span>}
          tone="success"
        />
        <KpiCard
          label="Total Unmet Demand"
          value={summaryMetrics.unmet.toLocaleString()}
          context="Units pending allocation/delivery"
          icon={<span className="font-mono text-xs text-red-600 dark:text-red-400">GAP</span>}
          tone="critical"
        />
        <KpiCard
          label="Allocated Units"
          value={summaryMetrics.totalAllocated.toLocaleString()}
          context="Assigned to area requests"
          icon={<span className="font-mono text-xs text-sky-600 dark:text-sky-400">ALC</span>}
          tone="accent"
        />
        <KpiCard
          label="Inventory Utilization"
          value={`${summaryMetrics.utilizationRate}%`}
          context="Allocated vs centralized active pool"
          icon={<span className="font-mono text-xs text-indigo-600 dark:text-indigo-400">UTL</span>}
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
        </>
      )}
    </div>
  );
};
