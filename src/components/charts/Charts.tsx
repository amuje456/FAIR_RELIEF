import React, { useState } from 'react';
import type { CategorySummary, StrategySimulationResult } from '../../types/fairrelief';

export const DemandSupplyChart: React.FC<{
  data: CategorySummary[];
  height?: number;
}> = ({ data, height = 250 }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-muted">
        No category demand or stock recorded for this disaster.
      </div>
    );
  }

  const maxValue = Math.max(
    10,
    ...data.flatMap((d) => [d.requested, d.available, d.delivered])
  );

  const width = 640;
  const padLeft = 48;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 36;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const groupW = plotW / data.length;
  const barW = Math.min(18, (groupW - 14) / 3);

  const yTicks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="w-full">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-indigo-400" />
            Requested Demand
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-sky-400" />
            Available Inventory
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-400" />
            Delivered
          </span>
        </div>
        {hoveredIdx !== null && data[hoveredIdx] && (
          <div className="font-mono tabular-nums text-ink">
            {data[hoveredIdx].category}: Req {data[hoveredIdx].requested.toLocaleString()} · Avail{' '}
            {data[hoveredIdx].available.toLocaleString()} · Deliv{' '}
            {data[hoveredIdx].delivered.toLocaleString()}
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        role="img"
        aria-label="Demand versus Available Inventory and Delivered Resources by Category"
      >
        {yTicks.map((t) => {
          const y = padTop + plotH * (1 - t);
          const labelVal = Math.round(maxValue * t);
          return (
            <g key={t}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="currentColor"
                className="text-line/70"
                strokeDasharray={t === 0 ? undefined : '3 3'}
              />
              <text
                x={padLeft - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-muted text-[10px] font-mono tabular-nums"
              >
                {labelVal >= 1000 ? `${(labelVal / 1000).toFixed(1)}k` : labelVal}
              </text>
            </g>
          );
        })}

        {data.map((d, idx) => {
          const cx = padLeft + idx * groupW + groupW / 2;
          const reqH = (d.requested / maxValue) * plotH;
          const availH = (d.available / maxValue) * plotH;
          const delivH = (d.delivered / maxValue) * plotH;

          const x1 = cx - barW * 1.5 - 2;
          const x2 = cx - barW * 0.5;
          const x3 = cx + barW * 0.5 + 2;

          return (
            <g
              key={d.category}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <rect
                x={padLeft + idx * groupW + 2}
                y={padTop}
                width={groupW - 4}
                height={plotH}
                fill={hoveredIdx === idx ? 'rgba(56,189,248,0.06)' : 'transparent'}
                rx={4}
              />
              <rect
                x={x1}
                y={padTop + plotH - reqH}
                width={barW}
                height={Math.max(2, reqH)}
                rx={2}
                fill="#818CF8"
              />
              <rect
                x={x2}
                y={padTop + plotH - availH}
                width={barW}
                height={Math.max(2, availH)}
                rx={2}
                fill="#38BDF8"
              />
              <rect
                x={x3}
                y={padTop + plotH - delivH}
                width={barW}
                height={Math.max(2, delivH)}
                rx={2}
                fill="#22C55E"
              />
              <text
                x={cx}
                y={height - 12}
                textAnchor="middle"
                className="fill-muted text-[11px] font-medium"
              >
                {d.category}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export const StrategyMetricsChart: React.FC<{
  results: StrategySimulationResult[];
}> = ({ results }) => {
  if (results.length === 0) return null;

  const metrics: Array<{
    key: string;
    label: string;
    getVal: (r: StrategySimulationResult) => number;
  }> = [
    {
      key: 'total',
      label: 'Demand Fulfilled %',
      getVal: (r) => r.demandFulfillmentPct,
    },
    {
      key: 'critical',
      label: 'Critical Fulfilled %',
      getVal: (r) => r.criticalDemandFulfillmentPct,
    },
    {
      key: 'lowest',
      label: 'Lowest Area Coverage %',
      getVal: (r) => r.lowestAreaCoveragePct,
    },
  ];

  const colors: Record<string, string> = {
    equal: 'bg-slate-400',
    population: 'bg-indigo-400',
    urgency: 'bg-amber-400',
    fairrelief: 'bg-sky-400',
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
        {results.map((r) => (
          <span key={r.strategy} className="inline-flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-xs ${colors[r.strategy]}`} />
            {r.label}
          </span>
        ))}
      </div>

      <div className="space-y-4">
        {metrics.map((m) => (
          <div key={m.key} className="space-y-1.5">
            <div className="text-xs font-medium text-ink">{m.label}</div>
            <div className="space-y-1.5">
              {results.map((r) => {
                const val = Math.min(100, Math.max(0, m.getVal(r)));
                return (
                  <div key={r.strategy} className="flex items-center gap-3">
                    <span className="w-36 truncate text-[11px] text-muted">{r.label}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-elevated">
                      <div
                        className={`h-full rounded-full ${colors[r.strategy]}`}
                        style={{ width: `${val}%` }}
                      />
                    </div>
                    <span className="w-12 text-right font-mono text-xs tabular-nums text-ink">
                      {val.toFixed(1)}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const HorizontalProgressList: React.FC<{
  items: Array<{
    id: string;
    label: string;
    sublabel?: string;
    valuePct: number;
    valueText: string;
    tone?: 'critical' | 'warning' | 'success' | 'accent';
    onClick?: () => void;
  }>;
}> = ({ items }) => {
  return (
    <div className="divide-y divide-line">
      {items.map((item) => {
        const barColor =
          item.tone === 'critical'
            ? 'bg-red-500'
            : item.tone === 'warning'
            ? 'bg-amber-500'
            : item.tone === 'success'
            ? 'bg-emerald-500'
            : 'bg-sky-400';

        return (
          <div key={item.id} className="py-2.5 first:pt-0 last:pb-0">
            <div className="flex items-center justify-between gap-2 text-xs">
              {item.onClick ? (
                <button
                  type="button"
                  onClick={item.onClick}
                  className="font-medium text-ink hover:text-sky-600 dark:hover:text-sky-400 text-left truncate"
                >
                  {item.label}
                </button>
              ) : (
                <span className="font-medium text-ink truncate">{item.label}</span>
              )}
              <span className="font-mono tabular-nums text-muted shrink-0">
                {item.valueText}
              </span>
            </div>
            {item.sublabel && (
              <div className="mt-0.5 text-[11px] text-muted truncate">{item.sublabel}</div>
            )}
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-elevated">
              <div
                className={`h-full rounded-full ${barColor}`}
                style={{ width: `${Math.max(2, Math.min(100, item.valuePct))}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
