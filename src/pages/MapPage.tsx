import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Layers,
  List,
  LocateFixed,
  MapPin,
  Route,
  Warehouse,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useFairRelief } from '../context/FairReliefContext';
import {
  computeSupplyCorridors,
  getAreaRequestSummary,
  hoursBetween,
} from '../engine/calculations';
import { DEMO_REFERENCE_TIME } from '../data/demoData';
import { EmptyState, SectionHeader, StatusLabel } from '../components/ui/Primitives';

const BASE_W = 800;
const BASE_H = 460;

function toSvgCoords(x: number, y: number): { cx: number; cy: number } {
  const clampedX = Math.max(0, Math.min(100, Number.isFinite(x) ? x : 50));
  const clampedY = Math.max(0, Math.min(100, Number.isFinite(y) ? y : 50));
  return {
    cx: (clampedX / 100) * 680 + 60,
    cy: (clampedY / 100) * 360 + 50,
  };
}

export const MapPage: React.FC = () => {
  const {
    activeDisaster,
    activeDisasterAreas,
    activeDisasterRequests,
    warehouses,
    resources,
    areaPriorities,
    globalSearch,
    openAreaDetail,
    setCurrentPage,
  } = useFairRelief();

  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'urgent' | 'underserved'>('all');
  const [showCorridors, setShowCorridors] = useState(true);
  const [showHalos, setShowHalos] = useState(true);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    dragging: boolean;
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
    moved: boolean;
  }>({
    dragging: false,
    startClientX: 0,
    startClientY: 0,
    startPanX: 0,
    startPanY: 0,
    moved: false,
  });

  const [hoveredNode, setHoveredNode] = useState<{
    kind: 'area' | 'warehouse';
    id: string;
    svgX: number;
    svgY: number;
  } | null>(null);

  const [selectedNode, setSelectedNode] = useState<{
    kind: 'area' | 'warehouse';
    id: string;
  } | null>(() =>
    activeDisasterAreas[0] ? { kind: 'area', id: activeDisasterAreas[0].id } : null
  );

  // Sync selection whenever disaster changes or current selected node is no longer present
  useEffect(() => {
    setSelectedNode((prev) => {
      if (prev?.kind === 'area' && activeDisasterAreas.some((a) => a.id === prev.id)) {
        return prev;
      }
      if (prev?.kind === 'warehouse' && warehouses.some((w) => w.id === prev.id)) {
        return prev;
      }
      if (activeDisasterAreas.length > 0) {
        const sorted = [...activeDisasterAreas].sort(
          (a, b) => (areaPriorities.get(b.id)?.score ?? 0) - (areaPriorities.get(a.id)?.score ?? 0)
        );
        return { kind: 'area', id: sorted[0].id };
      }
      if (warehouses.length > 0) {
        return { kind: 'warehouse', id: warehouses[0].id };
      }
      return null;
    });
    setHoveredNode(null);
  }, [activeDisaster?.id, activeDisasterAreas, warehouses, areaPriorities]);

  const searchQuery = globalSearch.trim().toLowerCase();

  const visibleAreas = useMemo(() => {
    return activeDisasterAreas.filter((area) => {
      const prio = areaPriorities.get(area.id);
      const summary = getAreaRequestSummary(area.id, activeDisasterRequests);
      if (priorityFilter === 'urgent') {
        if (prio?.category !== 'Critical' && prio?.category !== 'High') return false;
      } else if (priorityFilter === 'underserved') {
        const hrs = hoursBetween(area.lastAssistanceAt, DEMO_REFERENCE_TIME);
        if (area.lastAssistanceAt !== null && summary.coveragePct >= 40 && (hrs ?? 0) < 24) {
          return false;
        }
      }
      if (
        searchQuery &&
        !area.name.toLowerCase().includes(searchQuery) &&
        !area.sectorCode.toLowerCase().includes(searchQuery) &&
        !area.id.toLowerCase().includes(searchQuery)
      ) {
        return false;
      }
      return true;
    });
  }, [activeDisasterAreas, activeDisasterRequests, areaPriorities, priorityFilter, searchQuery]);

  const visibleWarehouses = useMemo(() => {
    if (!searchQuery) return warehouses;
    return warehouses.filter(
      (wh) =>
        wh.name.toLowerCase().includes(searchQuery) ||
        wh.id.toLowerCase().includes(searchQuery) ||
        wh.region.toLowerCase().includes(searchQuery)
    );
  }, [warehouses, searchQuery]);

  const corridors = useMemo(
    () =>
      computeSupplyCorridors(
        visibleAreas,
        activeDisasterRequests,
        resources,
        warehouses
      ),
    [visibleAreas, activeDisasterRequests, resources, warehouses]
  );

  const maxAffectedPop = useMemo(
    () => Math.max(1, ...activeDisasterAreas.map((a) => a.affectedPopulation)),
    [activeDisasterAreas]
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
        return '#0EA5E9';
      default:
        return '#22C55E';
    }
  };

  const resetViewport = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleZoom = (delta: number) => {
    setZoom((z) => {
      const next = Math.max(1, Math.min(2.4, Number((z + delta).toFixed(2))));
      if (next === 1) {
        setPan({ x: 0, y: 0 });
      }
      return next;
    });
  };

  const viewW = BASE_W / zoom;
  const viewH = BASE_H / zoom;
  const maxPanX = (BASE_W - viewW) / 2;
  const maxPanY = (BASE_H - viewH) / 2;
  const clampedPanX = Math.max(-maxPanX, Math.min(maxPanX, pan.x));
  const clampedPanY = Math.max(-maxPanY, Math.min(maxPanY, pan.y));
  const viewMinX = (BASE_W - viewW) / 2 + clampedPanX;
  const viewMinY = (BASE_H - viewH) / 2 + clampedPanY;

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (zoom <= 1) return;
    if ((e.target as HTMLElement).closest('[data-map-node="true"]')) return;
    dragStateRef.current = {
      dragging: true,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: clampedPanX,
      startPanY: clampedPanY,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragStateRef.current.dragging) return;
    const dx = ((e.clientX - dragStateRef.current.startClientX) / 800) * viewW;
    const dy = ((e.clientY - dragStateRef.current.startClientY) / 460) * viewH;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
      dragStateRef.current.moved = true;
    }
    setPan({
      x: Math.max(-maxPanX, Math.min(maxPanX, dragStateRef.current.startPanX - dx)),
      y: Math.max(-maxPanY, Math.min(maxPanY, dragStateRef.current.startPanY - dy)),
    });
  };

  const handlePointerUp = () => {
    dragStateRef.current.dragging = false;
  };

  const handleNodeKeyDown = (
    e: React.KeyboardEvent,
    kind: 'area' | 'warehouse',
    id: string
  ) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSelectedNode({ kind, id });
    }
  };

  const renderDisasterTerrainOverlay = () => {
    if (!activeDisaster) return null;
    const epi = toSvgCoords(activeDisaster.coordinates.x, activeDisaster.coordinates.y);
    const type = activeDisaster.type;

    return (
      <g pointerEvents="none">
        {type === 'Flood' && (
          <>
            <path
              d="M 40 330 Q 220 270 400 225 T 760 140"
              fill="none"
              stroke="rgba(14,165,233,0.16)"
              strokeWidth={24}
              strokeLinecap="round"
            />
            <path
              d="M 40 330 Q 220 270 400 225 T 760 140"
              fill="none"
              stroke="rgba(14,165,233,0.38)"
              strokeWidth={1.75}
              strokeDasharray="6 5"
            />
          </>
        )}
        {type === 'Earthquake' && (
          <>
            <path
              d="M 110 70 L 310 190 L 470 250 L 700 390"
              fill="none"
              stroke="rgba(245,158,11,0.28)"
              strokeWidth={2}
              strokeDasharray="8 5"
            />
            <circle
              cx={epi.cx}
              cy={epi.cy}
              r={95}
              fill="none"
              stroke="rgba(239,68,68,0.16)"
              strokeDasharray="3 5"
            />
          </>
        )}
        {type === 'Cyclone' && (
          <>
            <path
              d={`M 90 380 Q ${epi.cx - 40} ${epi.cy + 40} ${epi.cx} ${epi.cy} T 720 70`}
              fill="none"
              stroke="rgba(14,165,233,0.3)"
              strokeWidth={2}
              strokeDasharray="5 5"
            />
            <circle
              cx={epi.cx}
              cy={epi.cy}
              r={100}
              fill="rgba(14,165,233,0.04)"
              stroke="rgba(14,165,233,0.22)"
              strokeDasharray="4 4"
            />
          </>
        )}
        {(type === 'Fire' || type === 'Landslide' || type === 'Other') && (
          <ellipse
            cx={epi.cx}
            cy={epi.cy}
            rx={92}
            ry={62}
            fill="rgba(245,158,11,0.05)"
            stroke="rgba(245,158,11,0.26)"
            strokeDasharray="5 4"
          />
        )}

        {/* Incident epicenter perimeter */}
        <g transform={`translate(${epi.cx}, ${epi.cy})`}>
          <title>Incident Epicenter ({activeDisaster.type})</title>
          <circle
            r={54}
            fill="rgba(239,68,68,0.05)"
            stroke="rgba(239,68,68,0.32)"
            strokeDasharray="4 4"
          />
          <circle r={3.5} fill="rgba(239,68,68,0.65)" />
        </g>
      </g>
    );
  };

  const renderTooltip = () => {
    if (!hoveredNode) return null;
    if (hoveredNode.kind === 'area') {
      const area = visibleAreas.find((a) => a.id === hoveredNode.id);
      if (!area) return null;
      const prio = areaPriorities.get(area.id);
      const summary = getAreaRequestSummary(area.id, activeDisasterRequests);
      const boxX = Math.min(BASE_W - 195, Math.max(12, hoveredNode.svgX + 14));
      const boxY = Math.max(12, hoveredNode.svgY - 58);

      return (
        <g transform={`translate(${boxX}, ${boxY})`} pointerEvents="none">
          <rect
            width={184}
            height={54}
            rx={6}
            fill="var(--bg-surface)"
            stroke="var(--border-subtle)"
            strokeWidth={1}
          />
          <text x={10} y={17} className="fill-ink text-[11px] font-semibold">
            {area.name.length > 23 ? `${area.name.slice(0, 22)}…` : area.name}
          </text>
          <text x={10} y={32} className="fill-muted text-[10px] font-mono">
            Score {prio?.score.toFixed(1) ?? '—'} · Cov {summary.coveragePct.toFixed(0)}%
          </text>
          <text x={10} y={45} className="fill-muted text-[10px]">
            {area.isolationLevel} isolation · {area.affectedPopulation.toLocaleString()} aff.
          </text>
        </g>
      );
    }

    const wh = visibleWarehouses.find((w) => w.id === hoveredNode.id);
    if (!wh) return null;
    const whRes = resources.filter((r) => r.warehouseId === wh.id);
    const totalAvail = whRes.reduce((s, r) => s + r.quantityAvailable, 0);
    const boxX = Math.min(BASE_W - 195, Math.max(12, hoveredNode.svgX + 14));
    const boxY = Math.max(12, hoveredNode.svgY - 46);

    return (
      <g transform={`translate(${boxX}, ${boxY})`} pointerEvents="none">
        <rect
          width={184}
          height={42}
          rx={6}
          fill="var(--bg-surface)"
          stroke="var(--border-subtle)"
          strokeWidth={1}
        />
        <text x={10} y={17} className="fill-ink text-[11px] font-semibold">
          {wh.name.length > 23 ? `${wh.name.slice(0, 22)}…` : wh.name}
        </text>
        <text x={10} y={32} className="fill-muted text-[10px] font-mono">
          {whRes.length} lines · {totalAvail.toLocaleString()} units avail.
        </text>
      </g>
    );
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Geographic & Tactical Sector Map"
        subtitle={`Fictional demonstration coordinates for ${activeDisaster?.name ?? 'active operation'}. Does not depict live road or weather telemetry.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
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
          </div>
        }
      />

      {/* Filter & Layer Controls Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-muted mr-1 font-medium">Focus:</span>
          {(
            [
              { id: 'all', label: `All Sectors (${activeDisasterAreas.length})` },
              { id: 'urgent', label: 'Critical & High' },
              { id: 'underserved', label: 'Underserved / Low Aid' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setPriorityFilter(f.id)}
              className={`rounded px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                priorityFilter === f.id
                  ? 'bg-sky-600 text-white'
                  : 'bg-canvas text-muted hover:text-ink border border-line'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {viewMode === 'map' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCorridors((v) => !v)}
              aria-pressed={showCorridors}
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-medium whitespace-nowrap ${
                showCorridors
                  ? 'border-sky-500/40 bg-sky-500/12 text-sky-600 dark:text-sky-400'
                  : 'border-line bg-canvas text-muted hover:text-ink'
              }`}
            >
              <Route className="h-3.5 w-3.5" />
              Supply Corridors ({corridors.length})
            </button>
            <button
              type="button"
              onClick={() => setShowHalos((v) => !v)}
              aria-pressed={showHalos}
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-medium whitespace-nowrap ${
                showHalos
                  ? 'border-sky-500/40 bg-sky-500/12 text-sky-600 dark:text-sky-400'
                  : 'border-line bg-canvas text-muted hover:text-ink'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Impact Halos
            </button>

            <div className="flex items-center gap-1 border-l border-line pl-2">
              <button
                type="button"
                onClick={() => handleZoom(0.35)}
                disabled={zoom >= 2.4}
                aria-label="Zoom in tactical map"
                className="rounded border border-line bg-canvas p-1 text-ink hover:bg-elevated disabled:opacity-40"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <span className="w-10 text-center font-mono text-[11px] tabular-nums text-muted">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => handleZoom(-0.35)}
                disabled={zoom <= 1}
                aria-label="Zoom out tactical map"
                className="rounded border border-line bg-canvas p-1 text-ink hover:bg-elevated disabled:opacity-40"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={resetViewport}
                disabled={zoom === 1 && clampedPanX === 0 && clampedPanY === 0}
                aria-label="Reset map view"
                className="rounded border border-line bg-canvas p-1 text-ink hover:bg-elevated disabled:opacity-40"
              >
                <LocateFixed className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {viewMode === 'map' ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Interactive SVG Tactical Map (8 cols) */}
          <section className="xl:col-span-8 rounded-lg border border-line bg-surface p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
                  Critical
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                  High
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                  Moderate
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  Low
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-indigo-500" />
                  Depot
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full border border-dashed border-red-500" />
                  Epicenter
                </span>
                {showCorridors && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-4 bg-emerald-500 inline-block" />
                    Active Transit
                  </span>
                )}
              </div>
              <span className="font-mono text-[11px]">
                {zoom > 1 ? 'Drag to pan · Click or Tab markers' : 'Click or Tab markers to inspect'}
              </span>
            </div>

            <div className="relative overflow-hidden rounded-md border border-line bg-canvas">
              <svg
                viewBox={`${viewMinX} ${viewMinY} ${viewW} ${viewH}`}
                className={`w-full h-auto select-none ${zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}
                role="region"
                aria-label="Interactive tactical disaster sector map"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={() => {
                  handlePointerUp();
                  setHoveredNode(null);
                }}
              >
                {/* Coordinate grid lines & axis ticks */}
                {[0, 20, 40, 60, 80, 100].map((tick) => {
                  const p = toSvgCoords(tick, tick);
                  return (
                    <g key={`grid-${tick}`}>
                      <line
                        x1={p.cx}
                        y1={36}
                        x2={p.cx}
                        y2={424}
                        stroke="var(--border-subtle)"
                        strokeOpacity={0.5}
                        strokeWidth={1}
                      />
                      <line
                        x1={46}
                        y1={p.cy}
                        x2={754}
                        y2={p.cy}
                        stroke="var(--border-subtle)"
                        strokeOpacity={0.5}
                        strokeWidth={1}
                      />
                      <text
                        x={p.cx}
                        y={28}
                        textAnchor="middle"
                        className="fill-muted text-[9px] font-mono"
                      >
                        X:{tick}
                      </text>
                      <text
                        x={24}
                        y={p.cy + 3}
                        textAnchor="middle"
                        className="fill-muted text-[9px] font-mono"
                      >
                        Y:{tick}
                      </text>
                    </g>
                  );
                })}

                {/* Disaster-type terrain & epicenter overlay */}
                {renderDisasterTerrainOverlay()}

                {/* Supply Corridors (Warehouses -> Affected Areas) */}
                {showCorridors &&
                  corridors.map((c) => {
                    const wh = warehouses.find((w) => w.id === c.warehouseId);
                    const area = visibleAreas.find((a) => a.id === c.areaId);
                    if (!wh || !area) return null;
                    const from = toSvgCoords(wh.coordinates.x, wh.coordinates.y);
                    const to = toSvgCoords(area.coordinates.x, area.coordinates.y);
                    const isHighlighted =
                      (selectedNode?.kind === 'area' && selectedNode.id === area.id) ||
                      (selectedNode?.kind === 'warehouse' && selectedNode.id === wh.id);

                    const strokeColor =
                      c.status === 'Active Transit'
                        ? '#22C55E'
                        : c.status === 'Staged Allocation'
                        ? '#0EA5E9'
                        : '#94A3B8';

                    const dashArray =
                      c.status === 'Active Transit'
                        ? undefined
                        : c.status === 'Staged Allocation'
                        ? '5 4'
                        : '2 4';

                    return (
                      <g key={c.id} pointerEvents="none">
                        <line
                          x1={from.cx}
                          y1={from.cy}
                          x2={to.cx}
                          y2={to.cy}
                          stroke={strokeColor}
                          strokeWidth={isHighlighted ? 2.4 : 1.35}
                          strokeOpacity={isHighlighted ? 0.9 : 0.45}
                          strokeDasharray={dashArray}
                        />
                      </g>
                    );
                  })}

                {/* Warehouses */}
                {visibleWarehouses.map((wh) => {
                  const { cx, cy } = toSvgCoords(wh.coordinates.x, wh.coordinates.y);
                  const isSelected =
                    selectedNode?.kind === 'warehouse' && selectedNode.id === wh.id;
                  return (
                    <g
                      key={wh.id}
                      data-map-node="true"
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      aria-label={`Supply Depot ${wh.name} (${wh.capacityStatus})`}
                      transform={`translate(${cx}, ${cy})`}
                      onClick={() => setSelectedNode({ kind: 'warehouse', id: wh.id })}
                      onKeyDown={(e) => handleNodeKeyDown(e, 'warehouse', wh.id)}
                      onMouseEnter={() =>
                        setHoveredNode({ kind: 'warehouse', id: wh.id, svgX: cx, svgY: cy })
                      }
                      onMouseLeave={() => setHoveredNode(null)}
                      className="cursor-pointer focus:outline-none"
                    >
                      {isSelected && (
                        <rect
                          x={-16}
                          y={-16}
                          width={32}
                          height={32}
                          rx={6}
                          fill="none"
                          stroke="#6366F1"
                          strokeWidth={1.5}
                          strokeDasharray="3 2"
                        />
                      )}
                      <rect
                        x={-11}
                        y={-11}
                        width={22}
                        height={22}
                        rx={4}
                        fill="var(--bg-elevated)"
                        stroke={isSelected ? 'var(--text-primary)' : '#6366F1'}
                        strokeWidth={isSelected ? 2.5 : 1.5}
                      />
                      <text
                        y={4}
                        textAnchor="middle"
                        className="fill-indigo-600 dark:fill-indigo-300 text-[10px] font-mono font-bold"
                      >
                        W
                      </text>
                      <text
                        y={24}
                        textAnchor="middle"
                        style={{
                          paintOrder: 'stroke',
                          stroke: 'var(--bg-canvas)',
                          strokeWidth: 3.5,
                          strokeLinejoin: 'round',
                        }}
                        className="fill-ink text-[10px] font-medium"
                      >
                        {wh.id}
                      </text>
                    </g>
                  );
                })}

                {/* Affected Area Markers */}
                {visibleAreas.map((area) => {
                  const prio = areaPriorities.get(area.id);
                  const { cx, cy } = toSvgCoords(area.coordinates.x, area.coordinates.y);
                  const color = getMarkerColor(prio?.category);
                  const isSelected =
                    selectedNode?.kind === 'area' && selectedNode.id === area.id;
                  const haloRadius =
                    14 + Math.round((area.affectedPopulation / maxAffectedPop) * 20);

                  return (
                    <g
                      key={area.id}
                      data-map-node="true"
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      aria-label={`Affected area ${area.name}, Priority ${prio?.score.toFixed(0) ?? 'unknown'} out of 100 (${prio?.category ?? 'Moderate'})`}
                      transform={`translate(${cx}, ${cy})`}
                      onClick={() => setSelectedNode({ kind: 'area', id: area.id })}
                      onKeyDown={(e) => handleNodeKeyDown(e, 'area', area.id)}
                      onMouseEnter={() =>
                        setHoveredNode({ kind: 'area', id: area.id, svgX: cx, svgY: cy })
                      }
                      onMouseLeave={() => setHoveredNode(null)}
                      className="cursor-pointer focus:outline-none"
                    >
                      {showHalos && (
                        <circle
                          r={haloRadius}
                          fill={color}
                          fillOpacity={0.09}
                          stroke={color}
                          strokeOpacity={0.22}
                          strokeWidth={1}
                        />
                      )}
                      <circle
                        r={isSelected ? 15 : 11}
                        fill={color}
                        fillOpacity={0.22}
                        stroke={isSelected ? 'var(--text-primary)' : color}
                        strokeWidth={isSelected ? 2.5 : 1.5}
                      />
                      <circle r={4.5} fill={color} />
                      <text
                        y={-17}
                        textAnchor="middle"
                        style={{
                          paintOrder: 'stroke',
                          stroke: 'var(--bg-canvas)',
                          strokeWidth: 3.5,
                          strokeLinejoin: 'round',
                        }}
                        className="fill-ink text-[11px] font-semibold"
                      >
                        {area.name}
                      </text>
                      <text
                        y={23}
                        textAnchor="middle"
                        style={{
                          paintOrder: 'stroke',
                          stroke: 'var(--bg-canvas)',
                          strokeWidth: 3.5,
                          strokeLinejoin: 'round',
                        }}
                        className="fill-muted text-[10px] font-mono tabular-nums"
                      >
                        {prio?.score.toFixed(0)}/100
                      </text>
                    </g>
                  );
                })}

                {/* Highlighted Supply Corridor Unit Badges (rendered above markers for clarity) */}
                {showCorridors &&
                  corridors.map((c) => {
                    const wh = warehouses.find((w) => w.id === c.warehouseId);
                    const area = visibleAreas.find((a) => a.id === c.areaId);
                    if (!wh || !area) return null;
                    const isHighlighted =
                      (selectedNode?.kind === 'area' && selectedNode.id === area.id) ||
                      (selectedNode?.kind === 'warehouse' && selectedNode.id === wh.id);
                    if (!isHighlighted) return null;

                    const from = toSvgCoords(wh.coordinates.x, wh.coordinates.y);
                    const to = toSvgCoords(area.coordinates.x, area.coordinates.y);
                    const strokeColor =
                      c.status === 'Active Transit'
                        ? '#22C55E'
                        : c.status === 'Staged Allocation'
                        ? '#0EA5E9'
                        : '#94A3B8';
                    const bx = from.cx + (to.cx - from.cx) * 0.56;
                    const by = from.cy + (to.cy - from.cy) * 0.56;

                    return (
                      <g
                        key={`badge-${c.id}`}
                        transform={`translate(${bx}, ${by})`}
                        pointerEvents="none"
                      >
                        <rect
                          x={-26}
                          y={-8}
                          width={52}
                          height={15}
                          rx={4}
                          fill="var(--bg-surface)"
                          stroke={strokeColor}
                          strokeWidth={0.9}
                        />
                        <text
                          y={2.5}
                          textAnchor="middle"
                          className="fill-ink text-[9px] font-mono tabular-nums"
                        >
                          {c.allocatedUnits > 0
                            ? `${c.allocatedUnits} u`
                            : `${c.pendingUnits} req`}
                        </text>
                      </g>
                    );
                  })}

                {/* Empty overlay if zero sectors match */}
                {visibleAreas.length === 0 && (
                  <g transform="translate(400, 230)" pointerEvents="none">
                    <rect
                      x={-175}
                      y={-32}
                      width={350}
                      height={64}
                      rx={8}
                      fill="var(--bg-surface)"
                      stroke="var(--border-subtle)"
                    />
                    <text y={-4} textAnchor="middle" className="fill-ink text-xs font-semibold">
                      {activeDisasterAreas.length === 0
                        ? 'No affected sectors registered for this disaster'
                        : 'No sectors match current map filters'}
                    </text>
                    <text y={16} textAnchor="middle" className="fill-muted text-[11px]">
                      {activeDisasterAreas.length === 0
                        ? 'Add sectors in Affected Areas to plot them on the tactical grid.'
                        : 'Clear global search or adjust the priority focus filter above.'}
                    </text>
                  </g>
                )}

                {renderTooltip()}
              </svg>
            </div>
          </section>

          {/* Inspector Panel (4 cols) */}
          <section
            aria-label="Selected map feature details"
            className="xl:col-span-4 rounded-lg border border-line bg-surface p-5 space-y-4"
          >
            {selectedArea ? (
              (() => {
                const prio = areaPriorities.get(selectedArea.id);
                const summary = getAreaRequestSummary(selectedArea.id, activeDisasterRequests);
                const areaCorridors = corridors.filter((c) => c.areaId === selectedArea.id);
                const hrsSinceAid = hoursBetween(selectedArea.lastAssistanceAt, DEMO_REFERENCE_TIME);

                return (
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 text-xs text-muted">
                          <MapPin className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                          <span className="font-mono">{selectedArea.sectorCode}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">
                            Grid ({selectedArea.coordinates.x}, {selectedArea.coordinates.y})
                          </span>
                        </div>
                        <h3 className="mt-1 text-base font-semibold text-ink">
                          {selectedArea.name}
                        </h3>
                        <div className="text-[11px] font-mono text-muted">
                          {selectedArea.coordinates.lat.toFixed(2)},{' '}
                          {selectedArea.coordinates.lng.toFixed(2)} (Demo)
                        </div>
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
                        <span>Unmet Request Gap:</span>
                        <span className="font-mono text-red-600 dark:text-red-400">
                          {summary.unmet.toLocaleString()} units ({summary.requestCount} reqs)
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Primary Gap:</span>
                        <span className="text-ink">{prio?.mostCriticalShortage}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Isolation / Last Aid:</span>
                        <span className="text-ink">
                          {selectedArea.isolationLevel} ·{' '}
                          {hrsSinceAid === null ? 'Never' : `${Math.round(hrsSinceAid)}h ago`}
                        </span>
                      </div>
                    </div>

                    {areaCorridors.length > 0 && (
                      <div className="border-t border-line pt-3 space-y-1.5">
                        <div className="text-xs font-medium text-ink">
                          Linked Supply Corridors ({areaCorridors.length})
                        </div>
                        {areaCorridors.map((c) => (
                          <div
                            key={c.id}
                            className="flex items-center justify-between text-[11px] rounded bg-canvas/70 border border-line px-2.5 py-1.5"
                          >
                            <div className="min-w-0 pr-2">
                              <div className="font-medium text-ink truncate">{c.warehouseName}</div>
                              <div className="text-muted font-mono">
                                {c.status} · dist {c.distanceUnits}
                              </div>
                            </div>
                            <span className="font-mono tabular-nums text-sky-600 dark:text-sky-400 shrink-0">
                              {c.allocatedUnits > 0
                                ? `${c.allocatedUnits} staged`
                                : `${c.pendingUnits} needed`}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <p className="text-xs text-muted leading-relaxed border-t border-line pt-3">
                      {prio?.explanation}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openAreaDetail(selectedArea.id)}
                        className="flex-1 rounded-md bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500 whitespace-nowrap"
                      >
                        Open Area Dossier
                      </button>
                      <button
                        type="button"
                        onClick={() => setCurrentPage('allocation')}
                        className="rounded-md border border-line bg-elevated px-3 py-2 text-xs font-medium text-ink hover:bg-canvas whitespace-nowrap"
                      >
                        Allocate
                      </button>
                      <button
                        type="button"
                        onClick={() => setCurrentPage('requests')}
                        className="rounded-md border border-line bg-elevated px-3 py-2 text-xs font-medium text-ink hover:bg-canvas whitespace-nowrap"
                      >
                        Requests
                      </button>
                    </div>
                  </div>
                );
              })()
            ) : selectedWarehouse ? (
              (() => {
                const whCorridors = corridors.filter((c) => c.warehouseId === selectedWarehouse.id);
                return (
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 text-xs text-indigo-600 dark:text-indigo-400">
                          <Warehouse className="h-3.5 w-3.5" />
                          <span className="font-mono">{selectedWarehouse.id}</span>
                        </div>
                        <h3 className="mt-1 text-base font-semibold text-ink">
                          {selectedWarehouse.name}
                        </h3>
                        <div className="text-xs text-muted">
                          {selectedWarehouse.region} · Grid ({selectedWarehouse.coordinates.x},{' '}
                          {selectedWarehouse.coordinates.y})
                        </div>
                      </div>
                      <StatusLabel status={selectedWarehouse.capacityStatus} />
                    </div>

                    <div className="border-t border-line pt-3 space-y-2">
                      <div className="text-xs font-medium text-ink">Stocked Supplies</div>
                      {resources.filter((r) => r.warehouseId === selectedWarehouse.id).length === 0 ? (
                        <div className="text-xs text-muted">No inventory lines assigned to this depot.</div>
                      ) : (
                        resources
                          .filter((r) => r.warehouseId === selectedWarehouse.id)
                          .map((r) => {
                            const isLow = r.quantityAvailable <= r.lowStockThreshold;
                            return (
                              <div
                                key={r.id}
                                className="flex items-center justify-between text-xs border-b border-line/50 pb-1.5 last:border-none"
                              >
                                <span className="text-muted truncate pr-2">{r.name}</span>
                                <span
                                  className={`font-mono tabular-nums shrink-0 ${
                                    isLow ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-ink'
                                  }`}
                                >
                                  {r.quantityAvailable.toLocaleString()} {r.unit}
                                </span>
                              </div>
                            );
                          })
                      )}
                    </div>

                    {whCorridors.length > 0 && (
                      <div className="border-t border-line pt-3 space-y-1.5">
                        <div className="text-xs font-medium text-ink">
                          Active Sector Routes ({whCorridors.length})
                        </div>
                        {whCorridors.map((c) => (
                          <div
                            key={c.id}
                            className="flex items-center justify-between text-[11px] text-muted"
                          >
                            <span className="text-ink truncate pr-2">{c.areaName}</span>
                            <span className="font-mono shrink-0">{c.status}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setCurrentPage('inventory')}
                      className="w-full rounded-md border border-line bg-elevated px-3 py-2 text-xs font-medium text-ink hover:bg-canvas"
                    >
                      Manage Depot Inventory
                    </button>
                  </div>
                );
              })()
            ) : (
              <div className="py-12 text-center text-xs text-muted">
                Select any affected area or warehouse marker on the grid to inspect field intelligence.
              </div>
            )}
          </section>
        </div>
      ) : (
        /* Structured List Fallback View */
        visibleAreas.length === 0 && visibleWarehouses.length === 0 ? (
          <EmptyState
            title="No locations match your active search or filters"
            description="Clear the global search bar or switch back to All Sectors."
            actionLabel="Reset Map Filters"
            onAction={() => setPriorityFilter('all')}
          />
        ) : (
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
                {visibleAreas.map((area) => {
                  const prio = areaPriorities.get(area.id);
                  return (
                    <tr key={area.id} className="hover:bg-elevated/40">
                      <td className="px-4 py-3 font-medium text-ink">{area.name}</td>
                      <td className="px-4 py-3 text-muted">Affected Area ({area.sectorCode})</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-muted">
                        {area.coordinates.lat.toFixed(2)}, {area.coordinates.lng.toFixed(2)} · Grid ({area.coordinates.x}, {area.coordinates.y})
                      </td>
                      <td className="px-4 py-3">
                        <StatusLabel status={prio?.category ?? 'Moderate'} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedNode({ kind: 'area', id: area.id });
                              setViewMode('map');
                            }}
                            className="text-muted hover:text-ink"
                          >
                            Locate
                          </button>
                          <button
                            type="button"
                            onClick={() => openAreaDetail(area.id)}
                            className="text-sky-600 dark:text-sky-400 hover:underline"
                          >
                            Inspect Area
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {visibleWarehouses.map((wh) => (
                  <tr key={wh.id} className="hover:bg-elevated/40">
                    <td className="px-4 py-3 font-medium text-ink">{wh.name}</td>
                    <td className="px-4 py-3 text-indigo-600 dark:text-indigo-400">
                      Supply Warehouse ({wh.id})
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-muted">
                      {wh.coordinates.lat.toFixed(2)}, {wh.coordinates.lng.toFixed(2)} · Grid ({wh.coordinates.x}, {wh.coordinates.y})
                    </td>
                    <td className="px-4 py-3">
                      <StatusLabel status={wh.capacityStatus} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedNode({ kind: 'warehouse', id: wh.id });
                            setViewMode('map');
                          }}
                          className="text-muted hover:text-ink"
                        >
                          Locate
                        </button>
                        <button
                          type="button"
                          onClick={() => setCurrentPage('inventory')}
                          className="text-sky-600 dark:text-sky-400 hover:underline"
                        >
                          View Stock
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  );
};
