import React, { useMemo, useState } from 'react';
import { ArrowLeft, Edit2, Plus, Search } from 'lucide-react';
import { useFairRelief } from '../context/FairReliefContext';
import {
  computePopulationDensityPerSqKm,
  getAreaRequestSummary,
  hoursBetween,
} from '../engine/calculations';
import { DEMO_REFERENCE_TIME } from '../data/demoData';
import type { AffectedArea, SeverityLevel } from '../types/fairrelief';
import { EmptyState, Modal, SectionHeader, StatusLabel } from '../components/ui/Primitives';

export const AffectedAreasPage: React.FC = () => {
  const {
    activeDisasterId,
    activeDisaster,
    activeDisasterAreas,
    activeDisasterRequests,
    allocations,
    deliveries,
    areaPriorities,
    selectedAreaId,
    setSelectedAreaId,
    createArea,
    updateArea,
    setCurrentPage,
    settings,
    globalSearch,
    pushToast,
    can,
  } = useFairRelief();

  const canManageAreas = can('manage_areas');

  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [shortageFilter, setShortageFilter] = useState('All');
  const [coverageFilter, setCoverageFilter] = useState<'All' | 'Critical' | 'Partial' | 'Covered'>('All');
  const [assistanceFilter, setAssistanceFilter] = useState<'All' | 'ZeroAid' | 'Delayed' | 'Assisted'>('All');
  const [sortBy, setSortBy] = useState<'priority' | 'affected' | 'coverage'>('priority');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingArea, setEditingArea] = useState<AffectedArea | null>(null);
  const [formError, setFormError] = useState('');

  // Form state
  const [name, setName] = useState('');
  const [sectorCode, setSectorCode] = useState('');
  const [population, setPopulation] = useState(10000);
  const [affectedPopulation, setAffectedPopulation] = useState(4000);
  const [areaSqKm, setAreaSqKm] = useState(5);
  const [severity, setSeverity] = useState<SeverityLevel>('High');
  const [severityScore, setSeverityScore] = useState(75);
  const [vulnerabilityScore, setVulnerabilityScore] = useState(65);
  const [accessibilityDifficulty, setAccessibilityDifficulty] = useState(50);
  const [isolationLevel, setIsolationLevel] = useState<AffectedArea['isolationLevel']>('Moderate');
  const [medicalUrgency, setMedicalUrgency] = useState(60);
  const [waterShortage, setWaterShortage] = useState(70);
  const [foodShortage, setFoodShortage] = useState(60);
  const [shelterShortage, setShelterShortage] = useState(50);
  const [gridX, setGridX] = useState(45);
  const [gridY, setGridY] = useState(45);
  const [notes, setNotes] = useState('');

  const openCreateModal = () => {
    if (!activeDisasterId) {
      pushToast({
        type: 'warning',
        title: 'No Active Disaster Selected',
        description: 'Register or activate a disaster operation before adding affected areas.',
      });
      setCurrentPage('disasters');
      return;
    }
    setEditingArea(null);
    setName('');
    setSectorCode(`SEC-${activeDisasterAreas.length + 1}`);
    setPopulation(12000);
    setAffectedPopulation(4500);
    setAreaSqKm(5.5);
    setSeverity('High');
    setSeverityScore(75);
    setVulnerabilityScore(65);
    setAccessibilityDifficulty(50);
    setIsolationLevel('Moderate');
    setMedicalUrgency(65);
    setWaterShortage(70);
    setFoodShortage(60);
    setShelterShortage(50);
    setGridX(30 + ((activeDisasterAreas.length * 13) % 55));
    setGridY(25 + ((activeDisasterAreas.length * 17) % 55));
    setNotes('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (a: AffectedArea) => {
    setEditingArea(a);
    setName(a.name);
    setSectorCode(a.sectorCode);
    setPopulation(a.population);
    setAffectedPopulation(a.affectedPopulation);
    setAreaSqKm(a.areaSqKm ?? 5);
    setSeverity(a.severity);
    setSeverityScore(a.severityScore);
    setVulnerabilityScore(a.vulnerabilityScore);
    setAccessibilityDifficulty(a.accessibilityDifficulty);
    setIsolationLevel(a.isolationLevel);
    setMedicalUrgency(a.medicalUrgency);
    setWaterShortage(a.waterShortage);
    setFoodShortage(a.foodShortage);
    setShelterShortage(a.shelterShortage);
    setGridX(a.coordinates.x);
    setGridY(a.coordinates.y);
    setNotes(a.notes);
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Area name is required.');
      return;
    }
    if (population <= 0 || affectedPopulation < 0 || affectedPopulation > population) {
      setFormError('Affected population must be between 0 and total population.');
      return;
    }
    if (!Number.isFinite(areaSqKm) || areaSqKm <= 0) {
      setFormError('Footprint area (km²) must be greater than zero.');
      return;
    }

    const clampedX = Math.max(5, Math.min(95, Math.round(Number.isFinite(gridX) ? gridX : 50)));
    const clampedY = Math.max(5, Math.min(95, Math.round(Number.isFinite(gridY) ? gridY : 50)));

    const payload = {
      disasterId: activeDisasterId,
      name: name.trim(),
      sectorCode: sectorCode.trim() || 'SEC-NEW',
      coordinates: {
        lat: editingArea?.coordinates.lat ?? Number((18.5 + clampedY * 0.015).toFixed(2)),
        lng: editingArea?.coordinates.lng ?? Number((74.2 + clampedX * 0.015).toFixed(2)),
        x: clampedX,
        y: clampedY,
      },
      population: Number(population),
      affectedPopulation: Number(affectedPopulation),
      areaSqKm: Number(areaSqKm),
      severity,
      severityScore: Number(severityScore),
      vulnerabilityScore: Number(vulnerabilityScore),
      accessibilityDifficulty: Number(accessibilityDifficulty),
      isolationLevel,
      medicalUrgency: Number(medicalUrgency),
      waterShortage: Number(waterShortage),
      foodShortage: Number(foodShortage),
      shelterShortage: Number(shelterShortage),
      otherRequirementsNote: notes.trim(),
      lastAssistanceAt: editingArea ? editingArea.lastAssistanceAt : null,
      notes: notes.trim(),
    };

    if (editingArea) {
      updateArea(editingArea.id, payload);
      setModalOpen(false);
    } else {
      const res = createArea(payload);
      if (!res.ok) {
        setFormError(res.error ?? 'Could not save area.');
        return;
      }
      setModalOpen(false);
    }
  };

  const selectedArea = useMemo(
    () => activeDisasterAreas.find((a) => a.id === selectedAreaId) ?? null,
    [activeDisasterAreas, selectedAreaId]
  );

  const filteredAreas = useMemo(() => {
    const localQ = search.trim().toLowerCase();
    const globalQ = globalSearch.trim().toLowerCase();
    return activeDisasterAreas
      .map((area) => {
        const prio = areaPriorities.get(area.id);
        const summary = getAreaRequestSummary(area.id, activeDisasterRequests);
        return { area, prio, summary };
      })
      .filter(({ area, prio, summary }) => {
        const matchesQuery = (term: string) =>
          !term ||
          area.name.toLowerCase().includes(term) ||
          area.sectorCode.toLowerCase().includes(term) ||
          area.id.toLowerCase().includes(term);
        if (!matchesQuery(localQ) || !matchesQuery(globalQ)) {
          return false;
        }
        if (priorityFilter !== 'All' && prio?.category !== priorityFilter) return false;
        if (severityFilter !== 'All' && area.severity !== severityFilter) return false;
        if (shortageFilter === 'Water' && area.waterShortage < 70) return false;
        if (shortageFilter === 'Food' && area.foodShortage < 70) return false;
        if (shortageFilter === 'Medical' && area.medicalUrgency < 70) return false;
        if (shortageFilter === 'Shelter' && area.shelterShortage < 70) return false;

        if (coverageFilter === 'Critical' && summary.coveragePct >= 35) return false;
        if (coverageFilter === 'Partial' && (summary.coveragePct < 35 || summary.coveragePct >= 80)) {
          return false;
        }
        if (coverageFilter === 'Covered' && summary.coveragePct < 80) return false;

        const hoursSinceAid = hoursBetween(area.lastAssistanceAt, DEMO_REFERENCE_TIME);
        if (assistanceFilter === 'ZeroAid' && summary.totalDelivered > 0) return false;
        if (
          assistanceFilter === 'Delayed' &&
          (hoursSinceAid === null || hoursSinceAid < settings.neglectAlertHoursThreshold)
        ) {
          return false;
        }
        if (assistanceFilter === 'Assisted' && summary.totalDelivered === 0) return false;

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'affected') return b.area.affectedPopulation - a.area.affectedPopulation;
        if (sortBy === 'coverage') return a.summary.coveragePct - b.summary.coveragePct;
        return (b.prio?.score ?? 0) - (a.prio?.score ?? 0);
      });
  }, [
    activeDisasterAreas,
    activeDisasterRequests,
    areaPriorities,
    search,
    globalSearch,
    priorityFilter,
    severityFilter,
    shortageFilter,
    coverageFilter,
    assistanceFilter,
    settings.neglectAlertHoursThreshold,
    sortBy,
  ]);

  // --- Area Detail View ---
  if (selectedArea) {
    const prio = areaPriorities.get(selectedArea.id);
    const summary = getAreaRequestSummary(selectedArea.id, activeDisasterRequests);
    const areaReqs = activeDisasterRequests.filter((r) => r.areaId === selectedArea.id);
    const areaAllocs = allocations.filter((al) => al.areaId === selectedArea.id);
    const areaDels = deliveries.filter((d) => d.areaId === selectedArea.id);
    const hoursSinceAid = hoursBetween(selectedArea.lastAssistanceAt, DEMO_REFERENCE_TIME);

    const factorBars: Array<{ label: string; weight: string; value: number }> = prio
      ? [
          { label: 'Disaster Severity', weight: '20%', value: prio.factors.severity },
          { label: 'Resource Shortage', weight: '25%', value: prio.factors.shortage },
          { label: 'Medical Urgency', weight: '20%', value: prio.factors.medicalUrgency },
          { label: 'Population Impact', weight: '15%', value: prio.factors.populationImpact },
          { label: 'Vulnerability', weight: '10%', value: prio.factors.vulnerability },
          { label: 'Access Difficulty', weight: '5%', value: prio.factors.accessibilityDifficulty },
          { label: 'Assistance Delay', weight: '5%', value: prio.factors.assistanceDelay },
        ]
      : [];

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedAreaId(null)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to All Affected Areas
          </button>
          <div className="flex items-center gap-2">
            {canManageAreas && (
              <button
                type="button"
                onClick={() => openEditModal(selectedArea)}
                className="inline-flex items-center gap-1.5 rounded-md border border-line bg-elevated px-3 py-1.5 text-xs font-medium text-ink hover:bg-canvas"
              >
                <Edit2 className="h-3.5 w-3.5" />
                Edit Assessment
              </button>
            )}
            <button
              type="button"
              onClick={() => setCurrentPage('allocation')}
              className="rounded-md bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
            >
              Allocate Resources
            </button>
          </div>
        </div>

        {/* Overview Header */}
        <section className="rounded-lg border border-line bg-surface p-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span className="font-mono">{selectedArea.id}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{selectedArea.sectorCode}</span>
                <span aria-hidden="true">·</span>
                <StatusLabel status={selectedArea.severity} />
                <span aria-hidden="true">·</span>
                <span>Isolation: {selectedArea.isolationLevel}</span>
              </div>
              <h2 className="mt-1 text-xl font-semibold text-ink">{selectedArea.name}</h2>
              <p className="mt-1 text-xs text-muted">{selectedArea.notes}</p>
            </div>

            <div className="rounded-md border border-line bg-elevated/60 px-4 py-3 text-right shrink-0">
              <div className="text-[11px] text-muted">Calculated Priority Score</div>
              <div className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-ink">
                {prio?.score.toFixed(1) ?? '—'}
                <span className="text-xs font-normal text-muted"> / 100</span>
              </div>
              <div className="mt-1">
                <StatusLabel status={prio?.category ?? 'Moderate'} />
              </div>
            </div>
          </div>

          {prio && (
            <div className="rounded-md border border-line bg-canvas/70 px-4 py-2.5 text-xs text-muted">
              <span className="font-medium text-ink">Priority Rationale: </span>
              {prio.explanation}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 border-t border-line pt-4 sm:grid-cols-3 lg:grid-cols-6 text-xs">
            <div>
              <div className="text-muted">Affected / Density</div>
              <div className="mt-1 font-mono font-semibold tabular-nums text-ink">
                {selectedArea.affectedPopulation.toLocaleString()} /{' '}
                {selectedArea.population.toLocaleString()}
              </div>
              <div className="mt-0.5 text-[11px] font-mono text-sky-600 dark:text-sky-400 tabular-nums">
                {computePopulationDensityPerSqKm(selectedArea).toLocaleString()}/km²
                {selectedArea.areaSqKm ? ` (${selectedArea.areaSqKm} km²)` : ''}
              </div>
            </div>
            <div>
              <div className="text-muted">Pending Requests</div>
              <div className="mt-1 font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                {summary.pendingRequestCount} open
              </div>
              <div className="mt-0.5 text-[11px] font-mono text-muted tabular-nums">
                Req: {summary.totalRequested.toLocaleString()} units
              </div>
            </div>
            <div>
              <div className="text-muted">Allocated (Staged)</div>
              <div className="mt-1 font-mono font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                {summary.stagedUndispatched.toLocaleString()}
              </div>
              <div className="mt-0.5 text-[11px] text-muted">Awaiting dispatch</div>
            </div>
            <div>
              <div className="text-muted">In Transit</div>
              <div className="mt-1 font-mono font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                {summary.inTransit.toLocaleString()}
              </div>
              <div className="mt-0.5 text-[11px] text-muted">Simulated convoy</div>
            </div>
            <div>
              <div className="text-muted">Delivered</div>
              <div className="mt-1 font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                {summary.totalDelivered.toLocaleString()}
              </div>
              <div className="mt-0.5 text-[11px] font-mono text-red-600 dark:text-red-400 tabular-nums">
                Unmet: {summary.unmet.toLocaleString()} ({(100 - summary.coveragePct).toFixed(0)}%)
              </div>
            </div>
            <div>
              <div className="text-muted">Last Assistance</div>
              <div className="mt-1 font-mono font-semibold tabular-nums text-ink">
                {hoursSinceAid === null
                  ? 'Never Delivered'
                  : hoursSinceAid < 1
                  ? 'Last delivery <1h ago'
                  : `${Math.round(hoursSinceAid)}h ago`}
              </div>
            </div>
          </div>
        </section>

        {/* Priority Analysis + Resource Shortages */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-lg border border-line bg-surface p-5 space-y-4">
            <SectionHeader
              title="Priority Score Factor Breakdown"
              subtitle="Normalized 0–100 indicators weighted by operational policy."
            />
            <div className="space-y-3">
              {factorBars.map((f) => (
                <div key={f.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink">
                      {f.label} <span className="text-muted">({f.weight})</span>
                    </span>
                    <span className="font-mono tabular-nums text-ink">{f.value.toFixed(1)}</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-elevated overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        f.value >= 80
                          ? 'bg-red-500'
                          : f.value >= 60
                          ? 'bg-amber-500'
                          : 'bg-sky-400'
                      }`}
                      style={{ width: `${Math.min(100, f.value)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-lg border border-line bg-surface p-5 space-y-4">
            <SectionHeader
              title="Sector Shortage & Vulnerability Indicators"
              subtitle="Field-reported resource deficits and access constraints."
            />
            <div className="space-y-3">
              {[
                { label: 'Water Shortage', val: selectedArea.waterShortage },
                { label: 'Food Shortage', val: selectedArea.foodShortage },
                { label: 'Shelter Shortage', val: selectedArea.shelterShortage },
                { label: 'Medical Urgency', val: selectedArea.medicalUrgency },
                { label: 'Vulnerability Index', val: selectedArea.vulnerabilityScore },
                { label: 'Accessibility Difficulty', val: selectedArea.accessibilityDifficulty },
              ].map((item) => (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink">{item.label}</span>
                    <span className="font-mono tabular-nums text-muted">{item.val}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-elevated overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        item.val >= 80
                          ? 'bg-red-500'
                          : item.val >= 60
                          ? 'bg-amber-500'
                          : 'bg-indigo-400'
                      }`}
                      style={{ width: `${Math.min(100, item.val)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Requests & History */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-lg border border-line bg-surface p-5 space-y-3">
            <SectionHeader title={`Relief Requests (${areaReqs.length})`} />
            {areaReqs.length === 0 ? (
              <p className="text-xs text-muted py-4">No requests logged for this area.</p>
            ) : (
              <div className="divide-y divide-line">
                {areaReqs.map((r) => (
                  <div key={r.id} className="py-3 first:pt-0 last:pb-0 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-ink">
                        <span className="font-mono text-muted mr-1.5">{r.id}</span>
                        {r.resourceName}
                      </span>
                      <StatusLabel status={r.status} />
                    </div>
                    <div className="flex flex-wrap gap-3 font-mono text-[11px] tabular-nums text-muted">
                      <span>Req: {r.requestedQuantity}</span>
                      <span>Alloc: {r.allocatedQuantity}</span>
                      <span>Deliv: {r.deliveredQuantity}</span>
                      <span className="text-red-600 dark:text-red-400">
                        Gap: {Math.max(0, r.requestedQuantity - r.deliveredQuantity)} {r.unit}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-lg border border-line bg-surface p-5 space-y-3">
            <SectionHeader title="Allocation & Delivery History" />
            {areaAllocs.length === 0 && areaDels.length === 0 ? (
              <p className="text-xs text-muted py-4">
                No allocations or deliveries recorded for this area yet.
              </p>
            ) : (
              <div className="divide-y divide-line text-xs">
                {areaDels.map((d) => (
                  <div key={d.id} className="py-2.5 first:pt-0 flex items-start justify-between gap-2">
                    <div>
                      <div className="font-medium text-emerald-600 dark:text-emerald-400">
                        Delivered {d.quantity} {d.unit} · {d.resourceName}
                      </div>
                      <div className="text-[11px] text-muted">
                        Confirmed by {d.confirmedBy} — {d.notes || 'Field handover'}
                      </div>
                    </div>
                    <span className="font-mono text-[10px] text-muted whitespace-nowrap">
                      {new Date(d.deliveredAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
                {areaAllocs.map((a) => (
                  <div key={a.id} className="py-2.5 last:pb-0 flex items-start justify-between gap-2">
                    <div>
                      <div className="font-medium text-sky-600 dark:text-sky-400">
                        Allocated {a.quantity} {a.unit} · {a.resourceName}
                      </div>
                      <div className="text-[11px] text-muted">{a.reason}</div>
                    </div>
                    <span className="font-mono text-[10px] text-muted whitespace-nowrap">
                      {new Date(a.allocatedAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title={`Affected Areas — ${activeDisaster?.name ?? 'Active Disaster'}`}
        subtitle="Assess sector severity, vulnerability, isolation, and dynamic priority rankings."
        actions={
          canManageAreas ? (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Affected Area
            </button>
          ) : (
            <span className="rounded-md border border-line bg-elevated px-3 py-1.5 text-[11px] font-medium text-muted">
              Read-Only Access
            </span>
          )
        }
      />

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-line bg-surface p-3">
        <div className="relative min-w-[200px] flex-1 max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search area name or sector code..."
            aria-label="Search affected areas"
            className="w-full rounded-md border border-line bg-canvas py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-muted focus:border-sky-400 focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
        >
          <option value="All">All Priorities</option>
          <option value="Critical">Critical Priority</option>
          <option value="High">High Priority</option>
          <option value="Moderate">Moderate Priority</option>
          <option value="Low">Low Priority</option>
        </select>

        <select
          aria-label="Filter by severity"
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
        >
          <option value="All">All Severities</option>
          <option value="Critical">Critical Severity</option>
          <option value="High">High Severity</option>
          <option value="Moderate">Moderate Severity</option>
          <option value="Low">Low Severity</option>
        </select>

        <select
          aria-label="Filter by severe shortage"
          value={shortageFilter}
          onChange={(e) => setShortageFilter(e.target.value)}
          className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
        >
          <option value="All">Any Shortage</option>
          <option value="Water">Severe Water Shortage (&ge;70%)</option>
          <option value="Food">Severe Food Shortage (&ge;70%)</option>
          <option value="Medical">High Medical Urgency (&ge;70%)</option>
          <option value="Shelter">Severe Shelter Shortage (&ge;70%)</option>
        </select>

        <select
          aria-label="Filter by aid coverage"
          value={coverageFilter}
          onChange={(e) =>
            setCoverageFilter(e.target.value as 'All' | 'Critical' | 'Partial' | 'Covered')
          }
          className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
        >
          <option value="All">All Aid Coverage</option>
          <option value="Critical">&lt;35% Critical Coverage</option>
          <option value="Partial">35–79% Partial Coverage</option>
          <option value="Covered">&ge;80% Covered</option>
        </select>

        <select
          aria-label="Filter by assistance status"
          value={assistanceFilter}
          onChange={(e) =>
            setAssistanceFilter(e.target.value as 'All' | 'ZeroAid' | 'Delayed' | 'Assisted')
          }
          className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
        >
          <option value="All">All Assistance Status</option>
          <option value="ZeroAid">Zero Aid Delivered</option>
          <option value="Delayed">Delayed Assistance (&ge;{settings.neglectAlertHoursThreshold}h)</option>
          <option value="Assisted">Recently Assisted</option>
        </select>

        <select
          aria-label="Sort affected areas"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'priority' | 'affected' | 'coverage')}
          className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
        >
          <option value="priority">Sort: Priority Score</option>
          <option value="affected">Sort: Affected Population</option>
          <option value="coverage">Sort: Lowest Coverage</option>
        </select>
      </div>

      {filteredAreas.length === 0 ? (
        <EmptyState
          title="No affected areas match your criteria"
          description="Clear your active filters or wait for a Coordinator to register affected areas."
          actionLabel={canManageAreas ? 'Add Affected Area' : undefined}
          onAction={canManageAreas ? openCreateModal : undefined}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line text-muted">
                <th className="px-4 py-3 font-medium">Area / Sector</th>
                <th className="px-4 py-3 font-medium text-right">Priority</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium text-right">Affected Pop.</th>
                <th className="px-4 py-3 font-medium">Isolation</th>
                <th className="px-4 py-3 font-medium text-right">Medical</th>
                <th className="px-4 py-3 font-medium text-right">Delivered / Req</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredAreas.map(({ area, prio, summary }) => (
                <tr key={area.id} className="hover:bg-elevated/40">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setSelectedAreaId(area.id)}
                      className="font-medium text-ink hover:text-sky-600 dark:hover:text-sky-400 text-left"
                    >
                      {area.name}
                    </button>
                    <div className="text-[11px] text-muted">
                      {area.sectorCode} · {prio?.mostCriticalShortage}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                    {prio?.score.toFixed(1)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusLabel status={prio?.category ?? 'Moderate'} />
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-ink">
                    <div>{area.affectedPopulation.toLocaleString()}</div>
                    <div className="text-[10px] text-muted">
                      {computePopulationDensityPerSqKm(area).toLocaleString()}/km²
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted">{area.isolationLevel}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-ink">
                    {area.medicalUrgency}/100
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    <span className="text-ink">
                      {summary.totalDelivered.toLocaleString()} /{' '}
                      {summary.totalRequested.toLocaleString()}
                    </span>
                    <div className="text-[10px] text-muted">{summary.coveragePct}% covered</div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setSelectedAreaId(area.id)}
                        className="text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap"
                      >
                        Inspect
                      </button>
                      {canManageAreas && (
                        <button
                          type="button"
                          onClick={() => openEditModal(area)}
                          className="text-muted hover:text-ink whitespace-nowrap"
                        >
                          Edit
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Area Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingArea ? `Edit ${editingArea.name}` : 'Add Affected Area'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="area-name" className="block text-xs font-medium text-ink mb-1">
                Area Name *
              </label>
              <input
                id="area-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Lower Basin Village"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label htmlFor="area-sector" className="block text-xs font-medium text-ink mb-1">
                Sector Code
              </label>
              <input
                id="area-sector"
                type="text"
                value={sectorCode}
                onChange={(e) => setSectorCode(e.target.value)}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label htmlFor="area-pop" className="block text-xs font-medium text-ink mb-1">
                Total Population
              </label>
              <input
                id="area-pop"
                type="number"
                min={1}
                required
                value={population}
                onChange={(e) => setPopulation(Number(e.target.value))}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
              />
            </div>
            <div>
              <label htmlFor="area-aff" className="block text-xs font-medium text-ink mb-1">
                Affected Population
              </label>
              <input
                id="area-aff"
                type="number"
                min={0}
                required
                value={affectedPopulation}
                onChange={(e) => setAffectedPopulation(Number(e.target.value))}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
              />
            </div>
            <div>
              <label htmlFor="area-sqkm" className="block text-xs font-medium text-ink mb-1">
                Footprint Area (km²)
              </label>
              <input
                id="area-sqkm"
                type="number"
                min={0.1}
                step={0.1}
                required
                value={areaSqKm}
                onChange={(e) => setAreaSqKm(Number(e.target.value))}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
              />
            </div>
            <div>
              <label htmlFor="area-iso" className="block text-xs font-medium text-ink mb-1">
                Isolation Level
              </label>
              <select
                id="area-iso"
                value={isolationLevel}
                onChange={(e) =>
                  setIsolationLevel(e.target.value as AffectedArea['isolationLevel'])
                }
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              >
                <option value="Severe">Severe</option>
                <option value="High">High</option>
                <option value="Moderate">Moderate</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label htmlFor="area-sev-lvl" className="block text-xs font-medium text-ink mb-1">
                Severity
              </label>
              <select
                id="area-sev-lvl"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              >
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Moderate">Moderate</option>
                <option value="Low">Low</option>
              </select>
            </div>
            <div>
              <label htmlFor="area-sev-score" className="block text-xs font-medium text-ink mb-1">
                Severity (0-100)
              </label>
              <input
                id="area-sev-score"
                type="number"
                min={0}
                max={100}
                value={severityScore}
                onChange={(e) => setSeverityScore(Number(e.target.value))}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
              />
            </div>
            <div>
              <label htmlFor="area-vuln" className="block text-xs font-medium text-ink mb-1">
                Vulnerability (0-100)
              </label>
              <input
                id="area-vuln"
                type="number"
                min={0}
                max={100}
                value={vulnerabilityScore}
                onChange={(e) => setVulnerabilityScore(Number(e.target.value))}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
              />
            </div>
            <div>
              <label htmlFor="area-acc" className="block text-xs font-medium text-ink mb-1">
                Access Diff (0-100)
              </label>
              <input
                id="area-acc"
                type="number"
                min={0}
                max={100}
                value={accessibilityDifficulty}
                onChange={(e) => setAccessibilityDifficulty(Number(e.target.value))}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label htmlFor="area-med" className="block text-xs font-medium text-ink mb-1">
                Medical Urgency %
              </label>
              <input
                id="area-med"
                type="number"
                min={0}
                max={100}
                value={medicalUrgency}
                onChange={(e) => setMedicalUrgency(Number(e.target.value))}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
              />
            </div>
            <div>
              <label htmlFor="area-water" className="block text-xs font-medium text-ink mb-1">
                Water Shortage %
              </label>
              <input
                id="area-water"
                type="number"
                min={0}
                max={100}
                value={waterShortage}
                onChange={(e) => setWaterShortage(Number(e.target.value))}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
              />
            </div>
            <div>
              <label htmlFor="area-food" className="block text-xs font-medium text-ink mb-1">
                Food Shortage %
              </label>
              <input
                id="area-food"
                type="number"
                min={0}
                max={100}
                value={foodShortage}
                onChange={(e) => setFoodShortage(Number(e.target.value))}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
              />
            </div>
            <div>
              <label htmlFor="area-shelter" className="block text-xs font-medium text-ink mb-1">
                Shelter Shortage %
              </label>
              <input
                id="area-shelter"
                type="number"
                min={0}
                max={100}
                value={shelterShortage}
                onChange={(e) => setShelterShortage(Number(e.target.value))}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="area-grid-x" className="block text-xs font-medium text-ink mb-1">
                Tactical Map Grid X (5–95)
              </label>
              <input
                id="area-grid-x"
                type="number"
                min={5}
                max={95}
                value={gridX}
                onChange={(e) => setGridX(Number(e.target.value))}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
              />
            </div>
            <div>
              <label htmlFor="area-grid-y" className="block text-xs font-medium text-ink mb-1">
                Tactical Map Grid Y (5–95)
              </label>
              <input
                id="area-grid-y"
                type="number"
                min={5}
                max={95}
                value={gridY}
                onChange={(e) => setGridY(Number(e.target.value))}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
              />
            </div>
          </div>

          <div>
            <label htmlFor="area-notes" className="block text-xs font-medium text-ink mb-1">
              Field Notes & Access Conditions
            </label>
            <textarea
              id="area-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-line pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-md border border-line bg-elevated px-4 py-2 text-xs font-medium text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              {editingArea ? 'Update Area' : 'Add Area'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
