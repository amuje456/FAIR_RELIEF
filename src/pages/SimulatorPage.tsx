import React, { useMemo, useState } from 'react';
import { Bookmark, RotateCcw, Trash2 } from 'lucide-react';
import { useFairRelief } from '../context/FairReliefContext';
import {
  RESOURCE_CATEGORIES,
  runStrategySimulation,
} from '../engine/calculations';
import { DEMO_REFERENCE_TIME } from '../data/demoData';
import type { AllocationStrategy, ResourceCategory } from '../types/fairrelief';
import { StrategyMetricsChart } from '../components/charts/Charts';
import { KpiCard, SectionHeader, StatusLabel } from '../components/ui/Primitives';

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
  } = useFairRelief();

  const [simDisasterId, setSimDisasterId] = useState(activeDisasterId);
  const [selectedStrategy, setSelectedStrategy] = useState<AllocationStrategy>('fairrelief');
  const [scenarioName, setScenarioName] = useState('');

  // Baseline stock per category from centralized inventory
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

  const [stockOverrides, setStockOverrides] = useState<Record<ResourceCategory, number>>(() => ({
    ...baselineStock,
  }));

  const restoreDefaults = () => {
    setStockOverrides({ ...baselineStock });
  };

  const resetToConstrained = () => {
    setStockOverrides({
      Water: Math.round(baselineStock.Water * 0.5),
      Food: Math.round(baselineStock.Food * 0.5),
      Medical: Math.round(baselineStock.Medical * 0.5),
      Shelter: Math.round(baselineStock.Shelter * 0.5),
      Clothing: Math.round(baselineStock.Clothing * 0.5),
      Hygiene: Math.round(baselineStock.Hygiene * 0.5),
      Rescue: Math.round(baselineStock.Rescue * 0.5),
      Other: 0,
    });
  };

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
        DEMO_REFERENCE_TIME
      )
    );
  }, [simDisasterId, areas, requests, stockOverrides, settings]);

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
      `${activeSim.label} (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;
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
        subtitle="Sandboxed simulation workspace: test stock levels and allocation strategies without modifying operational records."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={resetToConstrained}
              className="rounded-md border border-line bg-elevated px-3 py-1.5 text-xs font-medium text-ink hover:bg-canvas whitespace-nowrap"
            >
              Simulate 50% Scarcity
            </button>
            <button
              type="button"
              onClick={restoreDefaults}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-elevated px-3 py-1.5 text-xs font-medium text-ink hover:bg-canvas whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore Live Stock
            </button>
          </div>
        }
      />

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
                        ? 'border-sky-500 bg-sky-500/15 text-sky-400'
                        : 'border-line bg-canvas text-muted hover:text-ink'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="border-t border-line pt-4 space-y-3.5">
            <h3 className="text-xs font-semibold text-ink">Simulated Stock Levels</h3>
            {SIM_CATEGORIES.map((cat) => {
              const base = Math.max(100, baselineStock[cat] * 2);
              const val = stockOverrides[cat] ?? 0;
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
                      onChange={(e) =>
                        setStockOverrides((prev) => ({
                          ...prev,
                          [cat]: Math.max(0, Math.round(Number(e.target.value) || 0)),
                        }))
                      }
                      className="w-24 rounded border border-line bg-canvas px-2 py-0.5 text-right font-mono text-xs tabular-nums text-ink"
                    />
                  </div>
                  <input
                    id={`slider-${cat}`}
                    type="range"
                    min={0}
                    max={base}
                    value={Math.min(base, val)}
                    onChange={(e) =>
                      setStockOverrides((prev) => ({
                        ...prev,
                        [cat]: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-sky-400"
                  />
                </div>
              );
            })}
          </div>

          {/* Save Scenario */}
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
        </section>

        {/* Right Simulation Outputs (8 cols) */}
        <div className="xl:col-span-8 space-y-6">
          {/* Active Strategy KPI Strip */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <KpiCard
              label="Simulated Allocated"
              value={activeSim.totalResourcesAllocated.toLocaleString()}
              context={`of ${activeSim.totalResourcesAvailable.toLocaleString()} pool`}
              icon={<span className="font-mono text-xs text-sky-400">SIM</span>}
              tone="accent"
            />
            <KpiCard
              label="Demand Fulfilled"
              value={`${activeSim.demandFulfillmentPct.toFixed(1)}%`}
              context={`Critical: ${activeSim.criticalDemandFulfillmentPct.toFixed(1)}%`}
              icon={<span className="font-mono text-xs text-emerald-400">COV</span>}
              tone="success"
            />
            <KpiCard
              label="Lowest Area Coverage"
              value={`${activeSim.lowestAreaCoveragePct.toFixed(1)}%`}
              context={`${activeSim.areasCovered}/${activeSim.totalEligibleAreas} areas covered`}
              icon={<span className="font-mono text-xs text-amber-400">MIN</span>}
              tone={activeSim.lowestAreaCoveragePct < 25 ? 'critical' : 'success'}
            />
            <KpiCard
              label="Est. People Assisted"
              value={activeSim.estimatedPeopleAssisted.toLocaleString()}
              context={`Crit gap: ${activeSim.remainingCriticalGap.toLocaleString()}`}
              icon={<span className="font-mono text-xs text-indigo-400">POP</span>}
            />
          </div>

          {/* Side-by-side Strategy Comparison Table & Chart */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="lg:col-span-7 rounded-lg border border-line bg-surface p-5">
              <SectionHeader title="Side-by-Side Strategy Outcomes" />
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-line text-muted">
                      <th className="py-2 pr-2 font-medium">Metric</th>
                      <th className="py-2 px-2 font-medium text-right">Equal</th>
                      <th className="py-2 px-2 font-medium text-right">Population</th>
                      <th className="py-2 px-2 font-medium text-right">Urgency</th>
                      <th className="py-2 pl-2 font-medium text-right text-sky-400">FAIRRELIEF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line font-mono tabular-nums">
                    <tr>
                      <td className="py-2 pr-2 font-sans text-ink">Total Demand Fulfilled</td>
                      {allStrategyResults.map((r) => (
                        <td key={r.strategy} className="py-2 px-2 text-right text-ink">
                          {r.demandFulfillmentPct.toFixed(1)}%
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 pr-2 font-sans text-ink">Critical Fulfilled</td>
                      {allStrategyResults.map((r) => (
                        <td key={r.strategy} className="py-2 px-2 text-right text-ink">
                          {r.criticalDemandFulfillmentPct.toFixed(1)}%
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 pr-2 font-sans text-ink">Areas Covered</td>
                      {allStrategyResults.map((r) => (
                        <td key={r.strategy} className="py-2 px-2 text-right text-ink">
                          {r.areasCovered}/{r.totalEligibleAreas}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 pr-2 font-sans text-ink">Lowest Coverage</td>
                      {allStrategyResults.map((r) => (
                        <td key={r.strategy} className="py-2 px-2 text-right text-ink">
                          {r.lowestAreaCoveragePct.toFixed(1)}%
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-2 pr-2 font-sans text-ink">Remaining Critical Gap</td>
                      {allStrategyResults.map((r) => (
                        <td key={r.strategy} className="py-2 px-2 text-right text-amber-400">
                          {r.remainingCriticalGap.toLocaleString()}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section className="lg:col-span-5 rounded-lg border border-line bg-surface p-5">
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
              subtitle="Showing baseline deliveries plus simulated allocation under current stock sliders."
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
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-sky-400">
                        +{ar.simulatedAllocated.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-ink">
                        {ar.projectedCoveragePct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-amber-400">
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
                          setStockOverrides(sc.stockMultipliers);
                        }}
                        className="text-sky-400 hover:underline"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteScenario(sc.id)}
                        aria-label={`Delete scenario ${sc.name}`}
                        className="text-muted hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
