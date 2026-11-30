import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, FlaskConical, Play, RotateCcw, Scale, Trash2 } from 'lucide-react';
import { useFairRelief } from '../context/FairReliefContext';
import { runStrategySimulation } from '../engine/calculations';
import { DEMO_REFERENCE_TIME } from '../data/demoData';
import type { AllocationStrategy, ResourceCategory } from '../types/fairrelief';
import { StrategyMetricsChart } from '../components/charts/Charts';
import { EmptyState, KpiCard, SectionHeader, StatusLabel } from '../components/ui/Primitives';

const SIM_CATEGORIES: ResourceCategory[] = [
  'Water',
  'Food',
  'Medical',
  'Shelter',
  'Clothing',
  'Hygiene',
  'Rescue',
];

export const SimulatorPage: React.FC = () => {
  const {
    disasters,
    activeDisasterId,
    areas,
    requests,
    resources,
    settings,
    savedScenarios,
    saveScenario,
    deleteScenario,
    pushToast,
    can,
  } = useFairRelief();

  const canSaveScenarios = can('save_simulations');

  const [simDisasterId, setSimDisasterId] = useState(activeDisasterId);
  const [selectedStrategy, setSelectedStrategy] = useState<AllocationStrategy>('fairrelief');
  const [scenarioName, setScenarioName] = useState('');
  const [isCustomStock, setIsCustomStock] = useState(false);
  const [demandMultiplier, setDemandMultiplier] = useState<number>(1);
  const [showComparePanel, setShowComparePanel] = useState<boolean>(true);
  const compareRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSimDisasterId(activeDisasterId);
  }, [activeDisasterId]);

  useEffect(() => {
    if (simDisasterId && !disasters.some((d) => d.id === simDisasterId)) {
      setSimDisasterId(disasters[0]?.id ?? '');
    }
  }, [disasters, simDisasterId]);

  // Baseline stock per category from centralized inventory (read-only)
  const baselineStock = useMemo(() => {
    const map: Record<ResourceCategory, number> = {
      Water: 0,
      Food: 0,
      Medical: 0,
      Shelter: 0,
      Clothing: 0,
      Hygiene: 0,
      Rescue: 0,
      Other: 0,
    };
    for (const r of resources) {
      map[r.category] += r.quantityAvailable;
    }
    return map;
  }, [resources]);

  // Draft controls vs committed simulation inputs
  const [draftStock, setDraftStock] = useState<Record<ResourceCategory, number>>(() => ({
    ...baselineStock,
  }));
  const [draftDemandMult, setDraftDemandMult] = useState<number>(1);

  const [stockOverrides, setStockOverrides] = useState<Record<ResourceCategory, number>>(() => ({
    ...baselineStock,
  }));

  useEffect(() => {
    if (!isCustomStock) {
      setDraftStock({ ...baselineStock });
      setStockOverrides({ ...baselineStock });
    }
  }, [baselineStock, isCustomStock]);

  const hasPendingChanges = useMemo(() => {
    if (Math.abs(draftDemandMult - demandMultiplier) > 0.001) return true;
    return SIM_CATEGORIES.some((c) => (draftStock[c] ?? 0) !== (stockOverrides[c] ?? 0));
  }, [draftDemandMult, demandMultiplier, draftStock, stockOverrides]);

  const handleRunSimulation = () => {
    setStockOverrides({ ...draftStock });
    setDemandMultiplier(draftDemandMult);
    pushToast({
      type: 'info',
      title: 'What-If Simulation Executed',
      description: `Sandboxed projection updated (${Math.round(draftDemandMult * 100)}% demand). Real inventory unchanged.`,
    });
  };

  const restoreDefaults = () => {
    setIsCustomStock(false);
    setDraftDemandMult(1);
    setDemandMultiplier(1);
    setDraftStock({ ...baselineStock });
    setStockOverrides({ ...baselineStock });
    pushToast({
      type: 'info',
      title: 'Simulation Reset',
      description: 'Restored live baseline stock and 100% demand.',
    });
  };

  const resetToConstrained = () => {
    const halfStock: Record<ResourceCategory, number> = {
      Water: Math.round(baselineStock.Water * 0.5),
      Food: Math.round(baselineStock.Food * 0.5),
      Medical: Math.round(baselineStock.Medical * 0.5),
      Shelter: Math.round(baselineStock.Shelter * 0.5),
      Clothing: Math.round(baselineStock.Clothing * 0.5),
      Hygiene: Math.round(baselineStock.Hygiene * 0.5),
      Rescue: Math.round(baselineStock.Rescue * 0.5),
      Other: 0,
    };
    setIsCustomStock(true);
    setDraftStock(halfStock);
    setStockOverrides(halfStock);
  };

  // Current Live Baseline (BEFORE) using live baselineStock and 1.0x demand
  const baselineResults = useMemo(() => {
    const strategies: AllocationStrategy[] = ['equal', 'population', 'urgency', 'fairrelief'];
    return strategies.map((strategy) =>
      runStrategySimulation(
        strategy,
        simDisasterId,
        areas,
        requests,
        baselineStock,
        settings,
        DEMO_REFERENCE_TIME,
        1
      )
    );
  }, [simDisasterId, areas, requests, baselineStock, settings]);

  // Simulated Outcome (AFTER) using sandboxed stockOverrides and demandMultiplier
  const allStrategyResults = useMemo(() => {
    const strategies: AllocationStrategy[] = ['equal', 'population', 'urgency', 'fairrelief'];
    return strategies.map((strategy) =>
      runStrategySimulation(
        strategy,
        simDisasterId,
        areas,
        requests,
        stockOverrides,
        settings,
        DEMO_REFERENCE_TIME,
        demandMultiplier
      )
    );
  }, [simDisasterId, areas, requests, stockOverrides, settings, demandMultiplier]);

  const baselineSim = useMemo(
    () => baselineResults.find((r) => r.strategy === selectedStrategy) ?? baselineResults[3],
    [baselineResults, selectedStrategy]
  );

  const activeSim = useMemo(
    () =>
      allStrategyResults.find((r) => r.strategy === selectedStrategy) ??
      allStrategyResults[3],
    [allStrategyResults, selectedStrategy]
  );

  const handleSaveScenario = (e: React.FormEvent) => {
    e.preventDefault();
    const label =
      scenarioName.trim() ||
      `${activeSim.label} (${Math.round(demandMultiplier * 100)}% demand · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;
    saveScenario({
      name: label,
      disasterId: simDisasterId,
      strategy: selectedStrategy,
      stockMultipliers: { ...stockOverrides },
      summary: {
        demandFulfillmentPct: activeSim.demandFulfillmentPct,
        lowestAreaCoveragePct: activeSim.lowestAreaCoveragePct,
        remainingCriticalGap: activeSim.remainingCriticalGap,
        areasCovered: activeSim.areasCovered,
      },
    });
    setScenarioName('');
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="What-If Impact Simulator"
        subtitle="Sandboxed simulation workspace: model supply shortages and demand surges without altering live inventory or requests."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRunSimulation}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              Run Simulation
            </button>
            <button
              type="button"
              onClick={() => {
                setShowComparePanel(true);
                compareRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-elevated px-3 py-1.5 text-xs font-medium text-ink hover:bg-canvas whitespace-nowrap"
            >
              <Scale className="h-3.5 w-3.5" />
              Compare Results
            </button>
            <button
              type="button"
              onClick={resetToConstrained}
              className="rounded-md border border-line bg-elevated px-3 py-1.5 text-xs font-medium text-ink hover:bg-canvas whitespace-nowrap"
            >
              50% Scarcity Preset
            </button>
            <button
              type="button"
              onClick={restoreDefaults}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-elevated px-3 py-1.5 text-xs font-medium text-ink hover:bg-canvas whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Simulation
            </button>
          </div>
        }
      />

      {/* Explicit Sandbox Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/40 bg-sky-500/10 px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2 text-ink">
          <FlaskConical className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
          <span className="font-mono font-semibold text-sky-600 dark:text-sky-400">
            SIMULATION — NO REAL INVENTORY MODIFIED
          </span>
          <span className="text-muted">
            · Active parameters: {Math.round(demandMultiplier * 100)}% demand pressure
            {isCustomStock ? ' · Custom stock overrides' : ' · Live baseline stock'}
          </span>
        </div>
        {hasPendingChanges && (
          <button
            type="button"
            onClick={handleRunSimulation}
            className="font-semibold text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap"
          >
            Unapplied parameter edits — Click Run Simulation
          </button>
        )}
      </div>

      {disasters.length === 0 ? (
        <EmptyState
          title="No disasters available for simulation"
          description="Register a disaster operation or restore the demonstration baseline in Settings to run what-if strategy comparisons."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left Controls (4 cols) */}
          <section className="xl:col-span-4 rounded-lg border border-line bg-surface p-5 space-y-5">
            <div className="space-y-3">
              <div>
                <label htmlFor="sim-disaster" className="block text-xs font-medium text-ink mb-1">
                  Target Disaster Scenario
                </label>
                <select
                  id="sim-disaster"
                  value={simDisasterId}
                  onChange={(e) => setSimDisasterId(e.target.value)}
                  className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
                >
                  {disasters.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs font-medium text-ink mb-1.5">
                  Primary Strategy Focus
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'equal', label: 'Equal' },
                      { id: 'population', label: 'Population' },
                      { id: 'urgency', label: 'Urgency' },
                      { id: 'fairrelief', label: 'FAIRRELIEF' },
                    ] as const
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedStrategy(s.id)}
                      className={`rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
                        selectedStrategy === s.id
                          ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-400'
                          : 'border-line bg-canvas text-muted hover:text-ink'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-line pt-3">
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="sim-demand-mult" className="font-medium text-ink">
                    Demand Surge Multiplier
                  </label>
                  <span className="font-mono font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                    {Math.round(draftDemandMult * 100)}%
                  </span>
                </div>
                <input
                  id="sim-demand-mult"
                  type="range"
                  min={0.5}
                  max={2}
                  step={0.05}
                  value={draftDemandMult}
                  onChange={(e) => setDraftDemandMult(Number(e.target.value))}
                  className="w-full accent-sky-400"
                />
                <div className="mt-1.5 flex items-center gap-1.5">
                  {[0.75, 1, 1.25, 1.5, 2].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDraftDemandMult(preset)}
                      className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                        Math.abs(draftDemandMult - preset) < 0.01
                          ? 'border-sky-500 bg-sky-500/15 text-ink'
                          : 'border-line bg-canvas text-muted hover:text-ink'
                      }`}
                    >
                      {Math.round(preset * 100)}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="border-t border-line pt-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-ink">Simulated Stock Levels</h3>
                <button
                  type="button"
                  onClick={handleRunSimulation}
                  className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                >
                  Apply & Run
                </button>
              </div>
              {SIM_CATEGORIES.map((cat) => {
                const base = Math.max(100, baselineStock[cat] * 2);
                const val = draftStock[cat] ?? 0;
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor={`slider-${cat}`} className="text-muted">
                        {cat} Stock
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={base * 2}
                        aria-label={`${cat} simulated quantity`}
                        value={val}
                        onChange={(e) => {
                          setIsCustomStock(true);
                          setDraftStock((prev) => ({
                            ...prev,
                            [cat]: Math.max(0, Math.round(Number(e.target.value) || 0)),
                          }));
                        }}
                        className="w-24 rounded border border-line bg-canvas px-2 py-0.5 text-right font-mono text-xs tabular-nums text-ink"
                      />
                    </div>
                    <input
                      id={`slider-${cat}`}
                      type="range"
                      min={0}
                      max={base}
                      value={Math.min(base, val)}
                      onChange={(e) => {
                        setIsCustomStock(true);
                        setDraftStock((prev) => ({
                          ...prev,
                          [cat]: Number(e.target.value),
                        }));
                      }}
                      className="w-full accent-sky-400"
                    />
                  </div>
                );
              })}
            </div>

            {/* Save Scenario */}
            {canSaveScenarios ? (
              <form onSubmit={handleSaveScenario} className="border-t border-line pt-4 space-y-2">
                <label htmlFor="scen-name" className="block text-xs font-medium text-ink">
                  Save Current Scenario Snapshot
                </label>
                <div className="flex gap-2">
                  <input
                    id="scen-name"
                    type="text"
                    value={scenarioName}
                    onChange={(e) => setScenarioName(e.target.value)}
                    placeholder="Scenario label..."
                    className="flex-1 rounded-md border border-line bg-canvas px-3 py-1.5 text-xs text-ink"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 whitespace-nowrap"
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    Save
                  </button>
                </div>
              </form>
            ) : (
              <div className="border-t border-line pt-4 text-[11px] text-muted">
                Read-only Viewer mode: you can run sandbox simulations freely, while saving snapshots to the workspace requires Coordinator or Administrator role.
              </div>
            )}
          </section>

          {/* Right Simulation Outputs (8 cols) */}
          <div className="xl:col-span-8 space-y-6">
            {/* Active Strategy KPI Strip */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <KpiCard
                label="Simulated Allocated"
                value={activeSim.totalResourcesAllocated.toLocaleString()}
                context={`of ${activeSim.totalResourcesAvailable.toLocaleString()} pool`}
                icon={<span className="font-mono text-xs text-sky-600 dark:text-sky-400">SIM</span>}
                tone="accent"
              />
              <KpiCard
                label="Demand Fulfilled"
                value={`${activeSim.demandFulfillmentPct.toFixed(1)}%`}
                context={`Critical: ${activeSim.criticalDemandFulfillmentPct.toFixed(1)}%`}
                icon={<span className="font-mono text-xs text-emerald-600 dark:text-emerald-400">COV</span>}
                tone="success"
              />
              <KpiCard
                label="Lowest Area Coverage"
                value={`${activeSim.lowestAreaCoveragePct.toFixed(1)}%`}
                context={`${activeSim.areasCovered}/${activeSim.totalEligibleAreas} areas covered`}
                icon={<span className="font-mono text-xs text-amber-600 dark:text-amber-400">MIN</span>}
                tone={activeSim.lowestAreaCoveragePct < 25 ? 'critical' : 'success'}
              />
              <KpiCard
                label="Est. People Assisted"
                value={activeSim.estimatedPeopleAssisted.toLocaleString()}
                context={`Crit gap: ${activeSim.remainingCriticalGap.toLocaleString()}`}
                icon={<span className="font-mono text-xs text-indigo-600 dark:text-indigo-400">POP</span>}
              />
            </div>

            {/* BEFORE (Current Live Baseline) vs AFTER (Simulated Outcome) */}
            {showComparePanel && (
              <section
                ref={compareRef}
                aria-label="Before vs After simulation comparison"
                className="rounded-lg border border-line bg-surface p-5"
              >
                <SectionHeader
                  title={`Before vs. After Impact Comparison (${activeSim.label})`}
                  subtitle="Compares current live baseline stock (100% demand) against your simulated sandbox parameters."
                />
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-line text-muted">
                        <th className="py-2 pr-3 font-medium">Outcome Indicator</th>
                        <th className="py-2 px-3 font-medium text-right">BEFORE (Live Baseline)</th>
                        <th className="py-2 px-3 font-medium text-right">AFTER (Simulated)</th>
                        <th className="py-2 pl-3 font-medium text-right">Net Delta</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line font-mono tabular-nums">
                      {[
                        {
                          label: 'Total Demand Target',
                          before: baselineSim.totalDemand,
                          after: activeSim.totalDemand,
                          suffix: ' units',
                          higherIsBetter: false,
                        },
                        {
                          label: 'Demand Fulfilled %',
                          before: baselineSim.demandFulfillmentPct,
                          after: activeSim.demandFulfillmentPct,
                          suffix: '%',
                          decimals: 1,
                          higherIsBetter: true,
                        },
                        {
                          label: 'Lowest Area Coverage %',
                          before: baselineSim.lowestAreaCoveragePct,
                          after: activeSim.lowestAreaCoveragePct,
                          suffix: '%',
                          decimals: 1,
                          higherIsBetter: true,
                        },
                        {
                          label: 'Remaining Critical Gap',
                          before: baselineSim.remainingCriticalGap,
                          after: activeSim.remainingCriticalGap,
                          suffix: ' units',
                          higherIsBetter: false,
                        },
                        {
                          label: 'Est. People Assisted',
                          before: baselineSim.estimatedPeopleAssisted,
                          after: activeSim.estimatedPeopleAssisted,
                          suffix: '',
                          higherIsBetter: true,
                        },
                      ].map((row) => {
                        const delta = Number((row.after - row.before).toFixed(row.decimals ?? 0));
                        const positiveGood = row.higherIsBetter ? delta > 0 : delta < 0;
                        const negativeBad = row.higherIsBetter ? delta < 0 : delta > 0;
                        const fmt = (v: number) =>
                          row.decimals !== undefined ? v.toFixed(row.decimals) : v.toLocaleString();
                        return (
                          <tr key={row.label}>
                            <td className="py-2 pr-3 font-sans text-ink">{row.label}</td>
                            <td className="py-2 px-3 text-right text-muted">
                              {fmt(row.before)}
                              {row.suffix}
                            </td>
                            <td className="py-2 px-3 text-right font-semibold text-ink">
                              {fmt(row.after)}
                              {row.suffix}
                            </td>
                            <td
                              className={`py-2 pl-3 text-right font-semibold ${
                                delta === 0
                                  ? 'text-muted'
                                  : positiveGood
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : negativeBad
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-ink'
                              }`}
                            >
                              {delta > 0 ? '+' : ''}
                              {fmt(delta)}
                              {row.suffix}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Side-by-side Strategy Comparison Table & Chart */}
            <div className="grid grid-cols-1 gap-6">
              <section className="rounded-lg border border-line bg-surface p-5">
                <SectionHeader title="Side-by-Side Strategy Outcomes" />
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-line text-muted">
                        <th className="py-2 pr-3 font-medium">Metric</th>
                        <th className="py-2 px-3 font-medium text-right">Equal</th>
                        <th className="py-2 px-3 font-medium text-right">Population</th>
                        <th className="py-2 px-3 font-medium text-right">Urgency</th>
                        <th className="py-2 pl-3 font-medium text-right text-sky-600 dark:text-sky-400">
                          FAIRRELIEF
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line font-mono tabular-nums">
                      <tr>
                        <td className="py-2 pr-3 font-sans text-ink">Total Demand Fulfilled</td>
                        {allStrategyResults.map((r) => (
                          <td key={r.strategy} className="py-2 px-3 text-right text-ink">
                            {r.demandFulfillmentPct.toFixed(1)}%
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-sans text-ink">Critical Fulfilled</td>
                        {allStrategyResults.map((r) => (
                          <td key={r.strategy} className="py-2 px-3 text-right text-ink">
                            {r.criticalDemandFulfillmentPct.toFixed(1)}%
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-sans text-ink">Areas Covered</td>
                        {allStrategyResults.map((r) => (
                          <td key={r.strategy} className="py-2 px-3 text-right text-ink">
                            {r.areasCovered}/{r.totalEligibleAreas}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-sans text-ink">Lowest Coverage</td>
                        {allStrategyResults.map((r) => (
                          <td key={r.strategy} className="py-2 px-3 text-right text-ink">
                            {r.lowestAreaCoveragePct.toFixed(1)}%
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 font-sans text-ink">Remaining Critical Gap</td>
                        {allStrategyResults.map((r) => (
                          <td
                            key={r.strategy}
                            className="py-2 px-3 text-right text-amber-600 dark:text-amber-400"
                          >
                            {r.remainingCriticalGap.toLocaleString()}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="rounded-lg border border-line bg-surface p-5">
                <SectionHeader title="Strategy Profile" />
                <div className="mt-3">
                  <StrategyMetricsChart results={allStrategyResults} />
                </div>
              </section>
            </div>

            {/* Area-by-Area Simulation Results */}
            <section className="rounded-lg border border-line bg-surface p-5">
              <SectionHeader
                title={`Projected Area Results (${activeSim.label})`}
                subtitle="Showing baseline deliveries plus simulated allocation under applied sandbox parameters."
              />
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-line text-muted">
                      <th className="py-2.5 pr-3 font-medium">Area</th>
                      <th className="py-2.5 px-3 font-medium text-right">Priority</th>
                      <th className="py-2.5 px-3 font-medium text-right">Total Demand</th>
                      <th className="py-2.5 px-3 font-medium text-right">Sim. Allocated</th>
                      <th className="py-2.5 px-3 font-medium text-right">Projected Coverage</th>
                      <th className="py-2.5 pl-3 font-medium text-right">Remaining Gap</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {activeSim.areaResults.map((ar) => (
                      <tr key={ar.areaId}>
                        <td className="py-2.5 pr-3">
                          <span className="font-medium text-ink">{ar.areaName}</span>
                          <span className="ml-2">
                            <StatusLabel status={ar.priorityCategory} />
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-ink">
                          {ar.priorityScore.toFixed(1)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-muted">
                          {ar.totalDemand.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-sky-600 dark:text-sky-400">
                          +{ar.simulatedAllocated.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-ink">
                          {ar.projectedCoveragePct.toFixed(1)}%
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                          {ar.remainingGap.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Saved Scenarios */}
            {savedScenarios.length > 0 && (
              <section className="rounded-lg border border-line bg-surface p-5">
                <SectionHeader title="Saved Simulation Scenarios" />
                <div className="mt-3 divide-y divide-line">
                  {savedScenarios.map((sc) => (
                    <div
                      key={sc.id}
                      className="py-2.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-medium text-ink">{sc.name}</div>
                        <div className="font-mono text-[11px] text-muted">
                          Fulfilled {sc.summary.demandFulfillmentPct}% · Lowest Area{' '}
                          {sc.summary.lowestAreaCoveragePct}% · Crit Gap{' '}
                          {sc.summary.remainingCriticalGap.toLocaleString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setSimDisasterId(sc.disasterId);
                            setSelectedStrategy(sc.strategy);
                            setIsCustomStock(true);
                            setDraftStock(sc.stockMultipliers);
                            setStockOverrides(sc.stockMultipliers);
                          }}
                          className="text-sky-600 dark:text-sky-400 hover:underline"
                        >
                          Load
                        </button>
                        {canSaveScenarios && (
                          <button
                            type="button"
                            onClick={() => deleteScenario(sc.id)}
                            aria-label={`Delete scenario ${sc.name}`}
                            className="text-muted hover:text-red-600 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
