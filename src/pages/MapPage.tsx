import React, { useMemo, useState } from 'react';
import { Compass, List, MapPin, Warehouse } from 'lucide-react';
import { useFairRelief } from '../context/FairReliefContext';
import { getAreaRequestSummary } from '../engine/calculations';
import { SectionHeader, StatusLabel } from '../components/ui/Primitives';

export const MapPage: React.FC = () => {
  const {
    activeDisaster,
    activeDisasterAreas,
    activeDisasterRequests,
    warehouses,
    resources,
    areaPriorities,
    openAreaDetail,
    setCurrentPage,
  } = useFairRelief();

  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [selectedNode, setSelectedNode] = useState<{
    kind: 'area' | 'warehouse';
    id: string;
  } | null>(() =>
    activeDisasterAreas[0] ? { kind: 'area', id: activeDisasterAreas[0].id } : null
  );

  const selectedArea = useMemo(
    () =>
      selectedNode?.kind === 'area'
        ? activeDisasterAreas.find((a) => a.id === selectedNode.id) ?? null
        : null,
    [selectedNode, activeDisasterAreas]
  );

  const selectedWarehouse = useMemo(
    () =>
      selectedNode?.kind === 'warehouse'
        ? warehouses.find((w) => w.id === selectedNode.id) ?? null
        : null,
    [selectedNode, warehouses]
  );

  const getMarkerColor = (category?: string) => {
    switch (category) {
      case 'Critical':
        return '#EF4444';
      case 'High':
        return '#F59E0B';
      case 'Moderate':
        return '#38BDF8';
      default:
        return '#22C55E';
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Geographic & Tactical Sector Map"
        subtitle={`Fictional demonstration coordinates for ${activeDisaster?.name ?? 'active operation'}. Does not depict live road or weather telemetry.`}
        actions={
          <div className="flex items-center gap-1 rounded-md border border-line bg-surface p-1">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                viewMode === 'map' ? 'bg-sky-600 text-white' : 'text-muted hover:text-ink'
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              Tactical Grid Map
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                viewMode === 'list' ? 'bg-sky-600 text-white' : 'text-muted hover:text-ink'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              List Fallback View
            </button>
          </div>
        }
      />

      {viewMode === 'map' ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Interactive SVG Tactical Map (8 cols) */}
          <section className="xl:col-span-8 rounded-lg border border-line bg-surface p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
                  Critical Priority
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                  High Priority
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
                  Moderate Priority
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  Low Priority
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-indigo-400" />
                  Supply Depot
                </span>
              </div>
              <span className="font-mono text-[11px]">Demo Coordinate Grid (Click markers)</span>
            </div>

            <div className="relative overflow-hidden rounded-md border border-line bg-canvas">
              <svg
                viewBox="0 0 800 460"
                className="w-full h-auto"
                role="img"
                aria-label="Interactive tactical disaster sector map"
              >
                {/* Coordinate grid lines */}
                {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <line
                    key={`vx-${i}`}
                    x1={i * 100}
                    y1={0}
                    x2={i * 100}
                    y2={460}
                    stroke="rgba(148,163,184,0.1)"
                    strokeWidth={1}
                  />
                ))}
                {[1, 2, 3, 4].map((i) => (
                  <line
                    key={`hy-${i}`}
                    x1={0}
                    y1={i * 92}
                    x2={800}
                    y2={i * 92}
                    stroke="rgba(148,163,184,0.1)"
                    strokeWidth={1}
                  />
                ))}

                {/* Stylized River / Basin Contour for Demo Operation */}
                <path
                  d="M 40 310 Q 220 260 390 220 T 760 150"
                  fill="none"
                  stroke="rgba(56,189,248,0.18)"
                  strokeWidth={22}
                  strokeLinecap="round"
                />
                <path
                  d="M 40 310 Q 220 260 390 220 T 760 150"
                  fill="none"
                  stroke="rgba(56,189,248,0.35)"
                  strokeWidth={2}
                  strokeDasharray="6 6"
                />

                {/* Disaster Epicenter Ring */}
                {activeDisaster && (
                  <g
                    transform={`translate(${(activeDisaster.coordinates.x / 100) * 720 + 40}, ${
                      (activeDisaster.coordinates.y / 100) * 380 + 40
                    })`}
                  >
                    <circle
                      r={54}
                      fill="rgba(239,68,68,0.05)"
                      stroke="rgba(239,68,68,0.28)"
                      strokeDasharray="4 4"
                    />
                    <text
                      y={68}
                      textAnchor="middle"
                      className="fill-red-400/80 text-[10px] font-mono"
                    >
                      Incident Perimeter ({activeDisaster.type})
                    </text>
                  </g>
                )}

                {/* Warehouses */}
                {warehouses.map((wh) => {
                  const cx = (wh.coordinates.x / 100) * 720 + 40;
                  const cy = (wh.coordinates.y / 100) * 380 + 40;
                  const isSelected =
                    selectedNode?.kind === 'warehouse' && selectedNode.id === wh.id;
                  return (
                    <g
                      key={wh.id}
                      transform={`translate(${cx}, ${cy})`}
                      onClick={() => setSelectedNode({ kind: 'warehouse', id: wh.id })}
                      className="cursor-pointer"
                    >
                      <rect
                        x={-11}
                        y={-11}
                        width={22}
                        height={22}
                        rx={4}
                        fill="#1B2940"
                        stroke={isSelected ? '#FFFFFF' : '#818CF8'}
                        strokeWidth={isSelected ? 2.5 : 1.5}
                      />
                      <text
                        y={4}
                        textAnchor="middle"
                        className="fill-indigo-300 text-[10px] font-mono font-bold"
                      >
                        W
                      </text>
                      <text
                        y={24}
                        textAnchor="middle"
                        className="fill-slate-300 text-[10px] font-medium"
                      >
                        {wh.id}
                      </text>
                    </g>
                  );
                })}

                {/* Affected Area Markers */}
                {activeDisasterAreas.map((area) => {
                  const prio = areaPriorities.get(area.id);
                  const cx = (area.coordinates.x / 100) * 720 + 40;
                  const cy = (area.coordinates.y / 100) * 380 + 40;
                  const color = getMarkerColor(prio?.category);
                  const isSelected =
                    selectedNode?.kind === 'area' && selectedNode.id === area.id;

                  return (
                    <g
                      key={area.id}
                      transform={`translate(${cx}, ${cy})`}
                      onClick={() => setSelectedNode({ kind: 'area', id: area.id })}
                      className="cursor-pointer"
                    >
                      <circle
                        r={isSelected ? 15 : 11}
                        fill={color}
                        fillOpacity={0.22}
                        stroke={color}
                        strokeWidth={isSelected ? 2.5 : 1.5}
                      />
                      <circle r={4.5} fill={color} />
                      <text
                        y={-16}
                        textAnchor="middle"
                        className="fill-slate-100 text-[11px] font-medium"
                      >
                        {area.name}
                      </text>
                      <text
                        y={22}
                        textAnchor="middle"
                        className="fill-slate-400 text-[10px] font-mono tabular-nums"
                      >
                        {prio?.score.toFixed(0)}/100
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </section>

          {/* Inspector Panel (4 cols) */}
          <section className="xl:col-span-4 rounded-lg border border-line bg-surface p-5 space-y-4">
            {selectedArea ? (
              (() => {
                const prio = areaPriorities.get(selectedArea.id);
                const summary = getAreaRequestSummary(selectedArea.id, activeDisasterRequests);
                return (
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 text-xs text-muted">
                          <MapPin className="h-3.5 w-3.5 text-sky-400" />
                          <span className="font-mono">{selectedArea.sectorCode}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">
                            {selectedArea.coordinates.lat.toFixed(2)},{' '}
                            {selectedArea.coordinates.lng.toFixed(2)} (Demo)
                          </span>
                        </div>
                        <h3 className="mt-1 text-base font-semibold text-ink">
                          {selectedArea.name}
                        </h3>
                      </div>
                      <StatusLabel status={prio?.category ?? 'Moderate'} />
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="rounded-md bg-canvas/70 border border-line p-3">
                        <div className="text-muted">Priority Score</div>
                        <div className="mt-1 font-mono text-lg font-bold tabular-nums text-ink">
                          {prio?.score.toFixed(1)}
                        </div>
                      </div>
                      <div className="rounded-md bg-canvas/70 border border-line p-3">
                        <div className="text-muted">Aid Coverage</div>
                        <div className="mt-1 font-mono text-lg font-bold tabular-nums text-ink">
                          {summary.coveragePct.toFixed(0)}%
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs text-muted">
                      <div className="flex justify-between">
                        <span>Affected Population:</span>
                        <span className="font-mono text-ink">
                          {selectedArea.affectedPopulation.toLocaleString()}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Primary Gap:</span>
                        <span className="text-ink">{prio?.mostCriticalShortage}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Isolation Level:</span>
                        <span className="text-ink">{selectedArea.isolationLevel}</span>
                      </div>
                    </div>

                    <p className="text-xs text-muted leading-relaxed border-t border-line pt-3">
                      {prio?.explanation}
                    </p>

                    <div className="flex items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => openAreaDetail(selectedArea.id)}
                        className="flex-1 rounded-md bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500"
                      >
                        Open Area Dossier
                      </button>
                      <button
                        type="button"
                        onClick={() => setCurrentPage('allocation')}
                        className="rounded-md border border-line bg-elevated px-3 py-2 text-xs font-medium text-ink hover:bg-canvas"
                      >
                        Allocate
                      </button>
                    </div>
                  </div>
                );
              })()
            ) : selectedWarehouse ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs text-indigo-400">
                      <Warehouse className="h-3.5 w-3.5" />
                      <span className="font-mono">{selectedWarehouse.id}</span>
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-ink">
                      {selectedWarehouse.name}
                    </h3>
                    <div className="text-xs text-muted">{selectedWarehouse.region}</div>
                  </div>
                  <StatusLabel status={selectedWarehouse.capacityStatus} />
                </div>

                <div className="border-t border-line pt-3 space-y-2">
                  <div className="text-xs font-medium text-ink">Stocked Supplies</div>
                  {resources
                    .filter((r) => r.warehouseId === selectedWarehouse.id)
                    .map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between text-xs border-b border-line/50 pb-1.5 last:border-none"
                      >
                        <span className="text-muted truncate pr-2">{r.name}</span>
                        <span className="font-mono tabular-nums text-ink shrink-0">
                          {r.quantityAvailable.toLocaleString()} {r.unit}
                        </span>
                      </div>
                    ))}
                </div>

                <button
                  type="button"
                  onClick={() => setCurrentPage('inventory')}
                  className="w-full rounded-md border border-line bg-elevated px-3 py-2 text-xs font-medium text-ink hover:bg-canvas"
                >
                  Manage Depot Inventory
                </button>
              </div>
            ) : (
              <div className="py-12 text-center text-xs text-muted">
                Select any affected area or warehouse marker on the grid to inspect field intelligence.
              </div>
            )}
          </section>
        </div>
      ) : (
        /* Structured List Fallback View */
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line text-muted">
                <th className="px-4 py-3 font-medium">Location</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Demo Coordinates</th>
                <th className="px-4 py-3 font-medium">Priority / Status</th>
                <th className="px-4 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {activeDisasterAreas.map((area) => {
                const prio = areaPriorities.get(area.id);
                return (
                  <tr key={area.id} className="hover:bg-elevated/40">
                    <td className="px-4 py-3 font-medium text-ink">{area.name}</td>
                    <td className="px-4 py-3 text-muted">Affected Area ({area.sectorCode})</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-muted">
                      {area.coordinates.lat.toFixed(2)}, {area.coordinates.lng.toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusLabel status={prio?.category ?? 'Moderate'} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openAreaDetail(area.id)}
                        className="text-sky-400 hover:underline"
                      >
                        Inspect Area
                      </button>
                    </td>
                  </tr>
                );
              })}
              {warehouses.map((wh) => (
                <tr key={wh.id} className="hover:bg-elevated/40">
                  <td className="px-4 py-3 font-medium text-ink">{wh.name}</td>
                  <td className="px-4 py-3 text-indigo-400">Supply Warehouse ({wh.id})</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-muted">
                    {wh.coordinates.lat.toFixed(2)}, {wh.coordinates.lng.toFixed(2)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusLabel status={wh.capacityStatus} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setCurrentPage('inventory')}
                      className="text-sky-400 hover:underline"
                    >
                      View Stock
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
