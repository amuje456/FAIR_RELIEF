import React, { useMemo, useState } from 'react';
import { LayoutGrid, List, Plus, Search } from 'lucide-react';
import { useFairRelief } from '../context/FairReliefContext';
import type {
  Disaster,
  DisasterStatus,
  DisasterType,
  SeverityLevel,
} from '../types/fairrelief';
import { EmptyState, Modal, SectionHeader, StatusLabel } from '../components/ui/Primitives';

const DISASTER_TYPES: DisasterType[] = [
  'Flood',
  'Earthquake',
  'Cyclone',
  'Landslide',
  'Fire',
  'Other',
];

const SEVERITIES: SeverityLevel[] = ['Critical', 'High', 'Moderate', 'Low'];
const STATUSES: DisasterStatus[] = ['Active', 'Monitoring', 'Contained', 'Closed'];

export const DisastersPage: React.FC = () => {
  const {
    disasters,
    activeDisasterId,
    setActiveDisasterId,
    areas,
    createDisaster,
    updateDisaster,
    setDisasterStatus,
    setCurrentPage,
    globalSearch,
    can,
  } = useFairRelief();

  const canManageDisasters = can('manage_disasters');

  const [viewMode, setViewMode] = useState<'list' | 'card'>('list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'date' | 'severity' | 'affected'>('date');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Disaster | null>(null);
  const [formError, setFormError] = useState('');

  const [name, setName] = useState('');
  const [type, setType] = useState<DisasterType>('Flood');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<SeverityLevel>('High');
  const [status, setStatus] = useState<DisasterStatus>('Active');

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setType('Flood');
    setLocation('');
    setDescription('');
    setSeverity('High');
    setStatus('Active');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (d: Disaster) => {
    setEditing(d);
    setName(d.name);
    setType(d.type);
    setLocation(d.location);
    setDescription(d.description);
    setSeverity(d.severity);
    setStatus(d.status);
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !location.trim()) {
      setFormError('Operation name and location are required.');
      return;
    }
    if (editing) {
      updateDisaster(editing.id, {
        name: name.trim(),
        type,
        location: location.trim(),
        description: description.trim(),
        severity,
        status,
      });
      setModalOpen(false);
    } else {
      const res = createDisaster({
        name: name.trim(),
        type,
        location: location.trim(),
        description: description.trim() || 'Emergency disaster response operation.',
        startedAt: new Date().toISOString(),
        severity,
        status,
        coordinates: { lat: 19.1, lng: 74.8, x: 50, y: 50 },
      });
      if (!res.ok) {
        setFormError(res.error ?? 'Failed to create disaster.');
        return;
      }
      setModalOpen(false);
    }
  };

  const enrichedDisasters = useMemo(() => {
    const localQ = search.trim().toLowerCase();
    const globalQ = globalSearch.trim().toLowerCase();
    const sevRank: Record<SeverityLevel, number> = {
      Critical: 4,
      High: 3,
      Moderate: 2,
      Low: 1,
    };

    return disasters
      .map((d) => {
        const dAreas = areas.filter((a) => a.disasterId === d.id);
        const affectedPopulation = dAreas.reduce((s, a) => s + a.affectedPopulation, 0);
        return { disaster: d, areaCount: dAreas.length, affectedPopulation };
      })
      .filter(({ disaster }) => {
        if (statusFilter !== 'All' && disaster.status !== statusFilter) return false;
        if (typeFilter !== 'All' && disaster.type !== typeFilter) return false;
        const matches = (term: string) =>
          !term ||
          disaster.name.toLowerCase().includes(term) ||
          disaster.location.toLowerCase().includes(term) ||
          disaster.id.toLowerCase().includes(term);
        if (!matches(localQ) || !matches(globalQ)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'severity') {
          return sevRank[b.disaster.severity] - sevRank[a.disaster.severity];
        }
        if (sortBy === 'affected') {
          return b.affectedPopulation - a.affectedPopulation;
        }
        return (
          new Date(b.disaster.startedAt).getTime() - new Date(a.disaster.startedAt).getTime()
        );
      });
  }, [disasters, areas, search, globalSearch, statusFilter, typeFilter, sortBy]);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Disaster Operations"
        subtitle="Manage active emergencies, switch operational context, and register new response incidents."
        actions={
          canManageDisasters ? (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Create Disaster
            </button>
          ) : (
            <span className="rounded-md border border-line bg-elevated px-3 py-1.5 text-[11px] font-medium text-muted">
              Read-Only Access
            </span>
          )
        }
      />

      {/* Filter & View Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface p-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search disasters or locations..."
              aria-label="Search disasters"
              className="w-full rounded-md border border-line bg-canvas py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-muted focus:border-sky-400 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
          >
            <option value="All">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
          >
            <option value="All">All Types</option>
            {DISASTER_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort disasters"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'date' | 'severity' | 'affected')}
            className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
          >
            <option value="date">Sort: Most Recent</option>
            <option value="severity">Sort: Severity</option>
            <option value="affected">Sort: Affected Population</option>
          </select>
        </div>

        <div className="flex items-center gap-1 rounded-md border border-line bg-canvas p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-label="List view"
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium ${
              viewMode === 'list' ? 'bg-elevated text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            List
          </button>
          <button
            type="button"
            onClick={() => setViewMode('card')}
            aria-label="Card view"
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium ${
              viewMode === 'card' ? 'bg-elevated text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Cards
          </button>
        </div>
      </div>

      {enrichedDisasters.length === 0 ? (
        <EmptyState
          title="No matching disasters"
          description={
            canManageDisasters
              ? 'Adjust your filters or register a new disaster operation to begin tracking affected areas.'
              : 'No disaster operations match your filter, and your current role has read-only access.'
          }
          actionLabel={canManageDisasters ? 'Create Disaster' : undefined}
          onAction={canManageDisasters ? openCreateModal : undefined}
        />
      ) : viewMode === 'list' ? (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line text-muted">
                <th className="px-4 py-3 font-medium">ID</th>
                <th className="px-4 py-3 font-medium">Operation Name</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Severity</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Areas</th>
                <th className="px-4 py-3 font-medium text-right">Affected Pop.</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {enrichedDisasters.map(({ disaster, areaCount, affectedPopulation }) => {
                const isSelected = disaster.id === activeDisasterId;
                return (
                  <tr key={disaster.id} className="hover:bg-elevated/40">
                    <td className="px-4 py-3 font-mono text-muted">{disaster.id}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-ink">
                        {disaster.name}
                        {isSelected && (
                          <span className="ml-2 text-[11px] font-normal text-sky-600 dark:text-sky-400">
                            (Selected Context)
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-muted">{disaster.location}</div>
                    </td>
                    <td className="px-4 py-3 text-muted">{disaster.type}</td>
                    <td className="px-4 py-3">
                      <StatusLabel status={disaster.severity} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusLabel status={disaster.status} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-ink">
                      {areaCount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-ink">
                      {affectedPopulation.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {!isSelected && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveDisasterId(disaster.id);
                              setCurrentPage('overview');
                            }}
                            className="text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap"
                          >
                            Select
                          </button>
                        )}
                        {canManageDisasters && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(disaster)}
                              className="text-ink hover:text-sky-600 dark:hover:text-sky-400 whitespace-nowrap"
                            >
                              Edit
                            </button>
                            {disaster.status !== 'Closed' ? (
                              <button
                                type="button"
                                onClick={() => setDisasterStatus(disaster.id, 'Closed')}
                                className="text-muted hover:text-red-600 dark:hover:text-red-400 whitespace-nowrap"
                              >
                                Close
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setDisasterStatus(disaster.id, 'Active')}
                                className="text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap"
                              >
                                Reopen
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {enrichedDisasters.map(({ disaster, areaCount, affectedPopulation }) => {
            const isSelected = disaster.id === activeDisasterId;
            return (
              <div
                key={disaster.id}
                className={`rounded-lg border p-5 bg-surface space-y-4 ${
                  isSelected ? 'border-sky-500/50' : 'border-line'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-muted">
                      <span className="font-mono">{disaster.id}</span>
                      <span aria-hidden="true">·</span>
                      <span>{disaster.type}</span>
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-ink">{disaster.name}</h3>
                    <div className="text-xs text-muted">{disaster.location}</div>
                  </div>
                  <StatusLabel status={disaster.status} />
                </div>

                <p className="text-xs text-muted leading-relaxed line-clamp-2">
                  {disaster.description}
                </p>

                <div className="grid grid-cols-3 gap-2 border-t border-line pt-3 text-xs">
                  <div>
                    <div className="text-[11px] text-muted">Severity</div>
                    <div className="mt-0.5">
                      <StatusLabel status={disaster.severity} />
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted">Areas</div>
                    <div className="mt-0.5 font-mono tabular-nums font-medium text-ink">
                      {areaCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted">Affected</div>
                    <div className="mt-0.5 font-mono tabular-nums font-medium text-ink">
                      {affectedPopulation.toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-line pt-3 text-xs">
                  <div className="flex items-center gap-3">
                    {canManageDisasters && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(disaster)}
                          className="font-medium text-muted hover:text-ink"
                        >
                          Edit Details
                        </button>
                        {disaster.status !== 'Closed' ? (
                          <button
                            type="button"
                            onClick={() => setDisasterStatus(disaster.id, 'Closed')}
                            className="font-medium text-muted hover:text-red-600 dark:hover:text-red-400"
                          >
                            Close
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDisasterStatus(disaster.id, 'Active')}
                            className="font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                          >
                            Reopen
                          </button>
                        )}
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveDisasterId(disaster.id);
                      setCurrentPage('overview');
                    }}
                    className="font-medium text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    {isSelected ? 'Active Context' : 'Set Active Context'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.id}` : 'Create Disaster Operation'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
              {formError}
            </div>
          )}

          <div>
            <label htmlFor="dis-name" className="block text-xs font-medium text-ink mb-1">
              Operation Name *
            </label>
            <input
              id="dis-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Coastal Cyclone Surge Response"
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="dis-type" className="block text-xs font-medium text-ink mb-1">
                Disaster Type
              </label>
              <select
                id="dis-type"
                value={type}
                onChange={(e) => setType(e.target.value as DisasterType)}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              >
                {DISASTER_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dis-sev" className="block text-xs font-medium text-ink mb-1">
                Severity
              </label>
              <select
                id="dis-sev"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              >
                {SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="dis-status" className="block text-xs font-medium text-ink mb-1">
                Status
              </label>
              <select
                id="dis-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as DisasterStatus)}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="dis-loc" className="block text-xs font-medium text-ink mb-1">
              Location / Basin *
            </label>
            <input
              id="dis-loc"
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., Southern Delta District"
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="dis-desc" className="block text-xs font-medium text-ink mb-1">
              Operational Description
            </label>
            <textarea
              id="dis-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe impact scope, access constraints, and immediate command notes..."
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink focus:border-sky-400 focus:outline-none"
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
              {editing ? 'Save Changes' : 'Create Disaster'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
