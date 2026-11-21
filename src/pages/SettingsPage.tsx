import React, { useState } from 'react';
import { RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { useFairRelief } from '../context/FairReliefContext';
import { ConfirmDialog, SectionHeader } from '../components/ui/Primitives';

export const SettingsPage: React.FC = () => {
  const {
    settings,
    updateSettings,
    toggleDemoMode,
    resetDemoData,
    clearOperationalData,
  } = useFairRelief();

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  return (
    <div className="space-y-6 max-w-4xl">
      <SectionHeader
        title="Platform Settings & Governance"
        subtitle="Configure priority scoring thresholds, alert rules, appearance, and demonstration data controls."
      />

      {/* Demo Mode & Data Controls */}
      <section className="rounded-lg border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-ink">Demo Mode & Dataset Controls</h3>
            <p className="text-xs text-muted">
              Operation Monsoon Shield is a fictional dataset designed for demonstration and evaluation.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={settings.demoMode}
              onChange={(e) => toggleDemoMode(e.target.checked)}
              className="h-4 w-4 accent-sky-500"
            />
            Demo Mode Active
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Restore Initial Demo Scenario
          </button>
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-line bg-elevated px-4 py-2 text-xs font-medium text-red-400 hover:bg-canvas whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear All Operational Records
          </button>
        </div>
      </section>

      {/* Appearance & Default Strategy */}
      <section className="rounded-lg border border-line bg-surface p-5 space-y-4">
        <h3 className="text-sm font-semibold text-ink">Appearance & Strategy Preferences</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
          <div>
            <label htmlFor="set-theme" className="block font-medium text-ink mb-1">
              Interface Theme
            </label>
            <select
              id="set-theme"
              value={settings.theme}
              onChange={(e) =>
                updateSettings({ theme: e.target.value as 'dark' | 'light' })
              }
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-ink"
            >
              <option value="dark">Command Center Dark (Recommended)</option>
              <option value="light">High-Contrast Daylight</option>
            </select>
          </div>
          <div>
            <label htmlFor="set-strat" className="block font-medium text-ink mb-1">
              Default Allocation Strategy
            </label>
            <select
              id="set-strat"
              value={settings.defaultStrategy}
              onChange={(e) =>
                updateSettings({
                  defaultStrategy: e.target.value as typeof settings.defaultStrategy,
                })
              }
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-ink"
            >
              <option value="fairrelief">FAIRRELIEF Equity Strategy</option>
              <option value="urgency">Urgency-Based</option>
              <option value="population">Population-Based</option>
              <option value="equal">Equal Distribution</option>
            </select>
          </div>
        </div>
      </section>

      {/* Priority & Neglect Thresholds */}
      <section className="rounded-lg border border-line bg-surface p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-ink">
            Priority Classification & Relief Gap Thresholds
          </h3>
          <p className="text-xs text-muted">
            Illustrative prototype thresholds used across Priority Rankings, Gap Detection, and Alerts.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs">
          <div>
            <label htmlFor="set-crit" className="block font-medium text-ink mb-1">
              Critical Priority Min (0-100)
            </label>
            <input
              id="set-crit"
              type="number"
              min={50}
              max={95}
              value={settings.thresholds.criticalMin}
              onChange={(e) =>
                updateSettings({
                  thresholds: {
                    ...settings.thresholds,
                    criticalMin: Number(e.target.value),
                  },
                })
              }
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-ink"
            />
          </div>
          <div>
            <label htmlFor="set-high" className="block font-medium text-ink mb-1">
              High Priority Min (0-100)
            </label>
            <input
              id="set-high"
              type="number"
              min={30}
              max={85}
              value={settings.thresholds.highMin}
              onChange={(e) =>
                updateSettings({
                  thresholds: {
                    ...settings.thresholds,
                    highMin: Number(e.target.value),
                  },
                })
              }
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-ink"
            />
          </div>
          <div>
            <label htmlFor="set-mod" className="block font-medium text-ink mb-1">
              Moderate Priority Min (0-100)
            </label>
            <input
              id="set-mod"
              type="number"
              min={10}
              max={60}
              value={settings.thresholds.moderateMin}
              onChange={(e) =>
                updateSettings({
                  thresholds: {
                    ...settings.thresholds,
                    moderateMin: Number(e.target.value),
                  },
                })
              }
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-ink"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs border-t border-line pt-4">
          <div>
            <label htmlFor="set-pend-hrs" className="block font-medium text-ink mb-1">
              Overdue Request Alert (Hours)
            </label>
            <input
              id="set-pend-hrs"
              type="number"
              min={1}
              max={168}
              value={settings.pendingAlertHoursThreshold}
              onChange={(e) =>
                updateSettings({ pendingAlertHoursThreshold: Number(e.target.value) })
              }
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-ink"
            />
          </div>
          <div>
            <label htmlFor="set-neg-hrs" className="block font-medium text-ink mb-1">
              Neglected Area Alert (Hours)
            </label>
            <input
              id="set-neg-hrs"
              type="number"
              min={1}
              max={168}
              value={settings.neglectAlertHoursThreshold}
              onChange={(e) =>
                updateSettings({ neglectAlertHoursThreshold: Number(e.target.value) })
              }
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-ink"
            />
          </div>
          <div>
            <label htmlFor="set-cov-pct" className="block font-medium text-ink mb-1">
              Low Coverage Flag (%)
            </label>
            <input
              id="set-cov-pct"
              type="number"
              min={5}
              max={90}
              value={settings.lowCoverageThresholdPct}
              onChange={(e) =>
                updateSettings({ lowCoverageThresholdPct: Number(e.target.value) })
              }
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-ink"
            />
          </div>
        </div>
      </section>

      {/* Safety, Ethics & Human Oversight Disclosure */}
      <section className="rounded-lg border border-line bg-surface p-5 space-y-2.5 text-xs text-muted">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <ShieldCheck className="h-4 w-4 text-sky-400" />
          <span>Decision-Support Governance & Operational Readiness</span>
        </div>
        <p className="leading-relaxed">
          FAIRRELIEF is an engineering decision-support prototype and does not replace certified emergency-management protocols or field commanders. All priority scores use illustrative weights and have not been clinically or operationally validated.
        </p>
        <p className="leading-relaxed">
          Real-world deployment would require verified field telemetry, role-based access control, cryptographic audit trails, domain expert calibration, and integration with municipal emergency dispatch authorities.
        </p>
      </section>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Restore Initial Demo Scenario"
        message="Restore all disasters, affected areas, requests, inventory, and logs back to the initial Operation Monsoon Shield baseline? Any unsaved edits will be overwritten."
        confirmLabel="Restore Demo Data"
        onConfirm={() => {
          resetDemoData();
          setConfirmResetOpen(false);
        }}
        onCancel={() => setConfirmResetOpen(false)}
      />

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear All Operational Records"
        message="Remove all seeded disasters, areas, requests, and inventory items so you can enter records from scratch?"
        confirmLabel="Clear All Data"
        tone="danger"
        onConfirm={() => {
          clearOperationalData();
          setConfirmClearOpen(false);
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
};
