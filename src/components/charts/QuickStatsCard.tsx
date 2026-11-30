import React, { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type {
  PageId,
  PredictiveRequestUrgency,
  QuickStatsSummary,
} from '../../types/fairrelief';

interface SegmentItem {
  key: string;
  label: string;
  count: number;
  color: string;
}

function buildSegmentedBarRects(segments: SegmentItem[], total: number, barWidth: number) {
  const nonZero = segments.filter((s) => s.count > 0);
  if (total <= 0 || nonZero.length === 0) return [];

  const gap = nonZero.length > 1 ? 2 : 0;
  const usableWidth = Math.max(10, barWidth - gap * (nonZero.length - 1));
  let cursor = 0;

  return nonZero.map((seg, idx) => {
    const rawW = (seg.count / total) * usableWidth;
    const width = idx === nonZero.length - 1 ? Math.max(4, barWidth - cursor) : Math.max(4, rawW);
    const x = cursor;
    cursor += width + gap;
    const pct = (seg.count / total) * 100;
    return {
      ...seg,
      x,
      width: Math.min(width, barWidth - x),
      pct,
    };
  });
}

export const QuickStatsCard: React.FC<{
  stats: QuickStatsSummary;
  activeDisasterName?: string;
  topPredictiveRequest?: PredictiveRequestUrgency | null;
  escalatedPendingCount?: number;
  onNavigate: (page: PageId) => void;
}> = ({ stats, activeDisasterName, topPredictiveRequest, escalatedPendingCount = 0, onNavigate }) => {
  const [hoveredDisasterSeg, setHoveredDisasterSeg] = useState<string | null>(null);
  const [hoveredRequestSeg, setHoveredRequestSeg] = useState<string | null>(null);
  const [hoveredGauge, setHoveredGauge] = useState<'allocated' | 'available' | null>(null);

  const disasterSegments = useMemo<SegmentItem[]>(
    () => [
      { key: 'active', label: 'Active', count: stats.disasters.active, color: '#22C55E' },
      { key: 'monitoring', label: 'Monitoring', count: stats.disasters.monitoring, color: '#38BDF8' },
      { key: 'contained', label: 'Contained', count: stats.disasters.contained, color: '#F59E0B' },
      { key: 'closed', label: 'Closed', count: stats.disasters.closed, color: '#64748B' },
    ],
    [stats.disasters]
  );

  const disasterRects = useMemo(
    () => buildSegmentedBarRects(disasterSegments, stats.disasters.total, 260),
    [disasterSegments, stats.disasters.total]
  );

  const requestSegments = useMemo<SegmentItem[]>(
    () => [
      {
        key: 'pending',
        label: 'Pending & Review',
        count: stats.requests.pendingReview,
        color: '#F59E0B',
      },
      {
        key: 'approved',
        label: 'Approved (Unallocated)',
        count: stats.requests.approvedUnallocated,
        color: '#FB923C',
      },
      {
        key: 'partial',
        label: 'Partially Allocated',
        count: stats.requests.partiallyAllocated,
        color: '#818CF8',
      },
      {
        key: 'inProgress',
        label: 'Allocated / In Transit',
        count: stats.requests.inProgress,
        color: '#38BDF8',
      },
      {
        key: 'delivered',
        label: 'Delivered',
        count: stats.requests.delivered,
        color: '#22C55E',
      },
      {
        key: 'rejected',
        label: 'Rejected',
        count: stats.requests.rejected,
        color: '#64748B',
      },
    ],
    [stats.requests]
  );

  const requestRects = useMemo(
    () => buildSegmentedBarRects(requestSegments, stats.requests.total, 260),
    [requestSegments, stats.requests.total]
  );

  const activeDisasterHover = disasterRects.find((r) => r.key === hoveredDisasterSeg);
  const activeRequestHover = requestRects.find((r) => r.key === hoveredRequestSeg);

  // Radial ring gauge geometry (active stock pool: Allocated vs Available)
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const utilizationClamped = Math.max(0, Math.min(100, stats.utilization.utilizationRatePct));
  const utilizedLength = (utilizationClamped / 100) * circumference;
  const remainingLength = Math.max(0, circumference - utilizedLength);

  return (
    <section
      aria-label="Quick Stats"
      className="rounded-lg border border-line bg-surface p-5"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-ink">Quick Stats</h2>
          <p className="mt-0.5 text-xs text-muted">
            Aggregated snapshot of disaster operations, request backlog, and centralized stock utilization.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted shrink-0">
          {activeDisasterName && <span className="truncate max-w-xs">{activeDisasterName}</span>}
          {activeDisasterName && <span aria-hidden="true">·</span>}
          <span className="font-mono tabular-nums">
            {stats.utilization.totalInventoryPool.toLocaleString()} total stock units
          </span>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 border-t border-line pt-5 lg:grid-cols-3 lg:gap-0 lg:divide-x lg:divide-line">
        {/* Metric 1: Active Disasters */}
        <div className="flex flex-col justify-between gap-4 lg:pr-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold tracking-wide text-muted">Active Disasters</h3>
              <button
                type="button"
                onClick={() => onNavigate('disasters')}
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
              >
                <span>View Disasters</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-2.5 flex items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-semibold tracking-tight text-ink font-mono tabular-nums">
                  {stats.disasters.active}
                </span>
                <span className="text-xs text-muted font-mono tabular-nums">
                  / {stats.disasters.total} tracked
                </span>
              </div>
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                {stats.disasters.activeRatePct.toFixed(1)}% active
              </span>
            </div>

            {/* SVG Segmented Proportional Bar */}
            <div className="mt-3.5">
              <svg
                viewBox="0 0 260 12"
                className="h-3 w-full overflow-visible"
                role="img"
                aria-label={`Active disasters distribution: ${stats.disasters.active} active, ${stats.disasters.monitoring} monitoring, ${stats.disasters.contained} contained, ${stats.disasters.closed} closed`}
              >
                <rect
                  x={0}
                  y={1}
                  width={260}
                  height={10}
                  rx={3}
                  fill="var(--bg-elevated)"
                />
                {disasterRects.map((seg) => (
                  <rect
                    key={seg.key}
                    x={seg.x}
                    y={1}
                    width={seg.width}
                    height={10}
                    rx={2.5}
                    fill={seg.color}
                    opacity={
                      hoveredDisasterSeg && hoveredDisasterSeg !== seg.key ? 0.45 : 1
                    }
                    className="cursor-pointer transition-opacity duration-150"
                    onMouseEnter={() => setHoveredDisasterSeg(seg.key)}
                    onMouseLeave={() => setHoveredDisasterSeg(null)}
                  >
                    <title>{`${seg.label}: ${seg.count} (${seg.pct.toFixed(1)}%)`}</title>
                  </rect>
                ))}
              </svg>
              <div className="mt-1.5 min-h-[16px] text-[11px] text-muted font-mono tabular-nums">
                {activeDisasterHover
                  ? `${activeDisasterHover.label}: ${activeDisasterHover.count} (${activeDisasterHover.pct.toFixed(1)}%)`
                  : `${stats.disasters.active + stats.disasters.monitoring} requiring active watch`}
              </div>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-line pt-3 text-xs">
            {disasterSegments.map((seg) => (
              <div key={seg.key} className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-muted">
                  <span
                    className="h-2 w-2 rounded-xs shrink-0"
                    style={{ backgroundColor: seg.color }}
                    aria-hidden="true"
                  />
                  <span>{seg.label}</span>
                </dt>
                <dd className="font-mono tabular-nums font-medium text-ink">{seg.count}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Metric 2: Pending Requests */}
        <div className="flex flex-col justify-between gap-4 border-t border-line pt-5 lg:border-t-0 lg:px-6 lg:pt-0">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold tracking-wide text-muted">Pending Requests</h3>
              <button
                type="button"
                onClick={() => onNavigate('requests')}
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
              >
                <span>Review Requests</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-2.5 flex items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-semibold tracking-tight text-ink font-mono tabular-nums">
                  {stats.requests.pendingTotal}
                </span>
                <span className="text-xs text-muted">awaiting allocation</span>
              </div>
              <span className="text-xs font-medium text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                {stats.requests.pendingSharePct.toFixed(1)}% of {stats.requests.total}
              </span>
            </div>

            {/* SVG Request Pipeline Stacked Bar */}
            <div className="mt-3.5">
              <svg
                viewBox="0 0 260 12"
                className="h-3 w-full overflow-visible"
                role="img"
                aria-label={`Request pipeline distribution: ${stats.requests.pendingReview} pending or under review, ${stats.requests.approvedUnallocated} approved unallocated, ${stats.requests.partiallyAllocated} partially allocated, ${stats.requests.inProgress} in transit, ${stats.requests.delivered} delivered`}
              >
                <rect
                  x={0}
                  y={1}
                  width={260}
                  height={10}
                  rx={3}
                  fill="var(--bg-elevated)"
                />
                {requestRects.map((seg) => (
                  <rect
                    key={seg.key}
                    x={seg.x}
                    y={1}
                    width={seg.width}
                    height={10}
                    rx={2.5}
                    fill={seg.color}
                    opacity={
                      hoveredRequestSeg && hoveredRequestSeg !== seg.key ? 0.45 : 1
                    }
                    className="cursor-pointer transition-opacity duration-150"
                    onMouseEnter={() => setHoveredRequestSeg(seg.key)}
                    onMouseLeave={() => setHoveredRequestSeg(null)}
                  >
                    <title>{`${seg.label}: ${seg.count} (${seg.pct.toFixed(1)}%)`}</title>
                  </rect>
                ))}
              </svg>
              <div className="mt-1.5 min-h-[16px] text-[11px] text-muted font-mono tabular-nums">
                {activeRequestHover
                  ? `${activeRequestHover.label}: ${activeRequestHover.count} (${activeRequestHover.pct.toFixed(1)}%)`
                  : `${stats.requests.fulfillmentPct.toFixed(1)}% requested units delivered`}
              </div>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-line pt-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="flex items-center gap-1.5 text-muted">
                <span className="h-2 w-2 rounded-xs bg-[#F59E0B] shrink-0" aria-hidden="true" />
                <span>Pending / Review</span>
              </dt>
              <dd className="font-mono tabular-nums font-medium text-ink">
                {stats.requests.pendingReview}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="flex items-center gap-1.5 text-muted">
                <span className="h-2 w-2 rounded-xs bg-[#FB923C] shrink-0" aria-hidden="true" />
                <span>Approved</span>
              </dt>
              <dd className="font-mono tabular-nums font-medium text-ink">
                {stats.requests.approvedUnallocated}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="flex items-center gap-1.5 text-muted">
                <span className="h-2 w-2 rounded-xs bg-[#818CF8] shrink-0" aria-hidden="true" />
                <span>Partial</span>
              </dt>
              <dd className="font-mono tabular-nums font-medium text-ink">
                {stats.requests.partiallyAllocated}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="flex items-center gap-1.5 text-muted">
                <span className="h-2 w-2 rounded-xs bg-[#38BDF8] shrink-0" aria-hidden="true" />
                <span>In Transit</span>
              </dt>
              <dd className="font-mono tabular-nums font-medium text-ink">
                {stats.requests.inProgress}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="flex items-center gap-1.5 text-muted">
                <span className="h-2 w-2 rounded-xs bg-[#22C55E] shrink-0" aria-hidden="true" />
                <span>Delivered</span>
              </dt>
              <dd className="font-mono tabular-nums font-medium text-ink">
                {stats.requests.delivered}
              </dd>
            </div>
            {stats.requests.rejected > 0 && (
              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-muted">
                  <span className="h-2 w-2 rounded-xs bg-[#64748B] shrink-0" aria-hidden="true" />
                  <span>Rejected</span>
                </dt>
                <dd className="font-mono tabular-nums font-medium text-ink">
                  {stats.requests.rejected}
                </dd>
              </div>
            )}
          </dl>

          {topPredictiveRequest && (
            <div className="rounded-md border border-line bg-canvas/70 px-3 py-2 text-[11px] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-medium text-ink">
                  Top Predictive: {topPredictiveRequest.areaName} ({topPredictiveRequest.requestId})
                </div>
                <div className="font-mono text-muted tabular-nums">
                  {topPredictiveRequest.score.toFixed(1)}/100 ·{' '}
                  {topPredictiveRequest.densityPerSqKm.toLocaleString()}/km² ·{' '}
                  {topPredictiveRequest.recommendedDispatchWindow}
                  {escalatedPendingCount > 0 ? ` · ${escalatedPendingCount} escalated` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('requests')}
                className="shrink-0 font-medium text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap"
              >
                Triage Queue
              </button>
            </div>
          )}
        </div>

        {/* Metric 3: Resource Utilization Rate */}
        <div className="flex flex-col justify-between gap-4 border-t border-line pt-5 lg:border-t-0 lg:pl-6 lg:pt-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold tracking-wide text-muted">
              Resource Utilization Rate
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
            >
              <span>Inspect Inventory</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-5">
            {/* SVG Radial Donut Gauge */}
            <div className="relative shrink-0">
              <svg
                viewBox="0 0 112 112"
                className="h-28 w-28"
                role="img"
                aria-label={`Resource utilization rate: ${stats.utilization.utilizationRatePct.toFixed(1)}% (${stats.utilization.allocated.toLocaleString()} allocated out of ${stats.utilization.activePool.toLocaleString()} active pool units)`}
              >
                <circle
                  cx={56}
                  cy={56}
                  r={radius}
                  fill="none"
                  stroke="var(--bg-elevated)"
                  strokeWidth={11}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredGauge('available')}
                  onMouseLeave={() => setHoveredGauge(null)}
                >
                  <title>{`Available Stock: ${stats.utilization.available.toLocaleString()} units`}</title>
                </circle>
                {utilizationClamped > 0 && (
                  <circle
                    cx={56}
                    cy={56}
                    r={radius}
                    fill="none"
                    stroke="#38BDF8"
                    strokeWidth={hoveredGauge === 'allocated' ? 12.5 : 11}
                    strokeLinecap="round"
                    strokeDasharray={`${utilizedLength} ${remainingLength}`}
                    transform="rotate(-90 56 56)"
                    className="cursor-pointer transition-all duration-150"
                    onMouseEnter={() => setHoveredGauge('allocated')}
                    onMouseLeave={() => setHoveredGauge(null)}
                  >
                    <title>{`Allocated Stock: ${stats.utilization.allocated.toLocaleString()} units (${stats.utilization.utilizationRatePct.toFixed(1)}%)`}</title>
                  </circle>
                )}
                <text
                  x={56}
                  y={53}
                  textAnchor="middle"
                  className="fill-ink font-mono text-[17px] font-semibold tabular-nums"
                >
                  {hoveredGauge === 'available'
                    ? `${(100 - stats.utilization.utilizationRatePct).toFixed(1)}%`
                    : `${stats.utilization.utilizationRatePct.toFixed(1)}%`}
                </text>
                <text
                  x={56}
                  y={69}
                  textAnchor="middle"
                  className="fill-muted text-[9.5px] font-medium"
                >
                  {hoveredGauge === 'available' ? 'Available' : 'Utilized'}
                </text>
              </svg>
            </div>

            <dl className="min-w-0 flex-1 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-muted">
                  <span className="h-2 w-2 rounded-xs bg-[#38BDF8] shrink-0" aria-hidden="true" />
                  <span>Allocated</span>
                </dt>
                <dd className="font-mono tabular-nums font-medium text-ink">
                  {stats.utilization.allocated.toLocaleString()}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-muted">
                  <span
                    className="h-2 w-2 rounded-xs border border-line bg-elevated shrink-0"
                    aria-hidden="true"
                  />
                  <span>Available</span>
                </dt>
                <dd className="font-mono tabular-nums font-medium text-ink">
                  {stats.utilization.available.toLocaleString()}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="flex items-center gap-1.5 text-muted">
                  <span className="h-2 w-2 rounded-xs bg-[#F59E0B] shrink-0" aria-hidden="true" />
                  <span>Reserved</span>
                </dt>
                <dd className="font-mono tabular-nums font-medium text-ink">
                  {stats.utilization.reserved.toLocaleString()}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
                <dt className="text-muted">Committed Share</dt>
                <dd className="font-mono tabular-nums font-semibold text-sky-600 dark:text-sky-400">
                  {stats.utilization.committedSharePct.toFixed(1)}%
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
};
