import React, { useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { useFairRelief } from '../context/FairReliefContext';
import { ConfirmDialog, SectionHeader } from '../components/ui/Primitives';

const BufferedNumberInput: React.FC<{
  id: string;
  min: number;
  max: number;
  value: number;
  disabled?: boolean;
  onCommit: (next: number) => void;
}> = ({ id, min, max, value, disabled = false, onCommit }) => {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  const commit = () => {
    if (disabled) return;
    const trimmed = draft.trim();
    const parsed = Number(trimmed);
    if (trimmed === '' || !Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    onCommit(parsed);
  };

  return (
    <input
      id={id}
      type="number"
      min={min}
      max={max}
      disabled={disabled}
      value={draft}
      onFocus={() => setFocused(true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        setFocused(false);
        commit();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        }
      }}
      className="w-full rounded-md border border-line bg-canvas px-3 py-2 font-mono text-ink disabled:opacity-50 disabled:cursor-not-allowed"
    />
  );
};

export const SettingsPage: React.FC = () => {
  const {
    settings,
    updateSettings,
    toggleDemoMode,
    resetDemoData,
    clearOperationalData,
    can,
  } = useFairRelief();

  const canManageSettings = can('manage_settings');

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  return (
    <div className="space-y-6 max-w-4xl">
      <SectionHeader
        title="Platform Settings & Governance"
        subtitle="Configure priority scoring thresholds, alert rules, appearance, and demonstration data controls."
      />

      {!canManageSettings && (
        <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-ink">
          <strong className="text-amber-600 dark:text-amber-400">
            Administrator Governance Locked:
          </strong>{' '}
          Your current role can change your personal interface theme below, while system priority
          thresholds, default strategy, and workspace resets require an{' '}
          <strong>Administrator</strong> account.
        </div>
      )}

      {/* Demo Mode & Data Controls */}
      <section className="rounded-lg border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-ink">Demo Mode & Dataset Controls</h3>
            <p className="text-xs text-muted">
              Operation Monsoon Shield is an isolated demonstration sandbox and never overwrites
              authenticated Firestore operational accounts.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={settings.demoMode}
              onChange={(e) => toggleDemoMode(e.target.checked)}
              className="h-4 w-4 accent-sky-500"
            />
            {settings.demoMode ? 'Demo Mode Active' : 'Switch to Isolated Demo Mode'}
          </label>
        </div>

        {canManageSettings && (
          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {settings.demoMode ? 'Restore Initial Demo Scenario' : 'Seed Reference Baseline'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-elevated px-4 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-canvas whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear All Operational Records
            </button>
          </div>
        )}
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
              disabled={!canManageSettings}
              value={settings.defaultStrategy}
              onChange={(e) =>
                updateSettings({
                  defaultStrategy: e.target.value as typeof settings.defaultStrategy,
                })
              }
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-ink disabled:opacity-50 disabled:cursor-not-allowed"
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
            Illustrative thresholds used across Priority Rankings, Gap Detection, and Alerts.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs">
          <div>
            <label htmlFor="set-crit" className="block font-medium text-ink mb-1">
              Critical Priority Min (0-100)
            </label>
            <BufferedNumberInput
              id="set-crit"
              min={50}
              max={95}
              disabled={!canManageSettings}
              value={settings.thresholds.criticalMin}
              onCommit={(v) =>
                updateSettings({
                  thresholds: {
                    ...settings.thresholds,
                    criticalMin: v,
                  },
                })
              }
            />
          </div>
          <div>
            <label htmlFor="set-high" className="block font-medium text-ink mb-1">
              High Priority Min (0-100)
            </label>
            <BufferedNumberInput
              id="set-high"
              min={30}
              max={85}
              disabled={!canManageSettings}
              value={settings.thresholds.highMin}
              onCommit={(v) =>
                updateSettings({
                  thresholds: {
                    ...settings.thresholds,
                    highMin: v,
                  },
                })
              }
            />
          </div>
          <div>
            <label htmlFor="set-mod" className="block font-medium text-ink mb-1">
              Moderate Priority Min (0-100)
            </label>
            <BufferedNumberInput
              id="set-mod"
              min={10}
              max={60}
              disabled={!canManageSettings}
              value={settings.thresholds.moderateMin}
              onCommit={(v) =>
                updateSettings({
                  thresholds: {
                    ...settings.thresholds,
                    moderateMin: v,
                  },
                })
              }
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs border-t border-line pt-4">
          <div>
            <label htmlFor="set-pend-hrs" className="block font-medium text-ink mb-1">
              Overdue Request Alert (Hours)
            </label>
            <BufferedNumberInput
              id="set-pend-hrs"
              min={1}
              max={168}
              disabled={!canManageSettings}
              value={settings.pendingAlertHoursThreshold}
              onCommit={(v) => updateSettings({ pendingAlertHoursThreshold: v })}
            />
          </div>
          <div>
            <label htmlFor="set-neg-hrs" className="block font-medium text-ink mb-1">
              Neglected Area Alert (Hours)
            </label>
            <BufferedNumberInput
              id="set-neg-hrs"
              min={1}
              max={168}
              disabled={!canManageSettings}
              value={settings.neglectAlertHoursThreshold}
              onCommit={(v) => updateSettings({ neglectAlertHoursThreshold: v })}
            />
          </div>
          <div>
            <label htmlFor="set-cov-pct" className="block font-medium text-ink mb-1">
              Low Coverage Flag (%)
            </label>
            <BufferedNumberInput
              id="set-cov-pct"
              min={5}
              max={90}
              disabled={!canManageSettings}
              value={settings.lowCoverageThresholdPct}
              onCommit={(v) => updateSettings({ lowCoverageThresholdPct: v })}
            />
          </div>
        </div>
      </section>

      {/* Safety, Ethics & Human Oversight Disclosure */}
      <section className="rounded-lg border border-line bg-surface p-5 space-y-2.5 text-xs text-muted">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <ShieldCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          <span>Decision-Support Governance & Operational Readiness</span>
        </div>
        <p className="leading-relaxed">
          FAIRRELIEF is a decision-support platform and does not replace certified emergency-management protocols or field commanders. All priority scores use configurable illustrative weights and require human oversight.
        </p>
        <p className="leading-relaxed">
          Authenticated workspaces enforce Firebase Authentication and Firestore Security Rules across Viewer / Analyst, Disaster Coordinator, and Administrator roles.
        </p>
      </section>

      <ConfirmDialog
        open={confirmResetOpen}
        title={
          settings.demoMode
            ? 'Restore Initial Demo Scenario'
            : 'Seed Reference Baseline'
        }
        message={
          settings.demoMode
            ? 'Restore all demo disasters, affected areas, requests, inventory, and logs back to the initial Operation Monsoon Shield baseline? Any unsaved demo edits will be overwritten.'
            : 'Replace the current authenticated workspace records with the reference Operation Monsoon Shield operational baseline? Existing Firestore workspace records will be overwritten.'
        }
        confirmLabel={
          settings.demoMode ? 'Restore Demo Data' : 'Seed Reference Baseline'
        }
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
