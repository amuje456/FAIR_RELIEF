import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { useFairRelief } from '../context/FairReliefContext';
import type { ReliefRequest, RequestStatus, SeverityLevel } from '../types/fairrelief';
import { EmptyState, Modal, SectionHeader, StatusLabel } from '../components/ui/Primitives';

const STATUS_OPTIONS: RequestStatus[] = [
  'Pending',
  'Under Review',
  'Approved',
  'Partially Allocated',
  'Allocated',
  'In Transit',
  'Delivered',
  'Rejected',
];

export const RequestsPage: React.FC = () => {
  const {
    activeDisasterId,
    activeDisasterAreas,
    activeDisasterRequests,
    resources,
    areaPriorities,
    createRequest,
    updatePendingRequest,
    reviewRequest,
    confirmAllocations,
    dispatchRequest,
    confirmDelivery,
    openAreaDetail,
    pushToast,
  } = useFairRelief();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [urgencyFilter, setUrgencyFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'date' | 'urgency' | 'unmet'>('date');

  // Create / Edit Modal
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const [editingReq, setEditingReq] = useState<ReliefRequest | null>(null);
  const [areaId, setAreaId] = useState('');
  const [resourceId, setResourceId] = useState('');
  const [requestedQuantity, setRequestedQuantity] = useState(100);
  const [urgency, setUrgency] = useState<SeverityLevel>('High');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');

  // Quick Allocate Modal
  const [allocModalReq, setAllocModalReq] = useState<ReliefRequest | null>(null);
  const [allocQty, setAllocQty] = useState(0);
  const [allocError, setAllocError] = useState('');

  // Delivery Confirmation Modal
  const [deliveryModalReq, setDeliveryModalReq] = useState<ReliefRequest | null>(null);
  const [deliveryQty, setDeliveryQty] = useState(0);
  const [confirmedBy, setConfirmedBy] = useState('Field Logistics Officer');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [deliveryError, setDeliveryError] = useState('');

  const areaMap = useMemo(
    () => new Map(activeDisasterAreas.map((a) => [a.id, a])),
    [activeDisasterAreas]
  );

  const openCreateModal = () => {
    setEditingReq(null);
    setAreaId(activeDisasterAreas[0]?.id ?? '');
    setResourceId(resources[0]?.id ?? '');
    setRequestedQuantity(150);
    setUrgency('High');
    setDescription('');
    setFormError('');
    setReqModalOpen(true);
  };

  const openEditModal = (req: ReliefRequest) => {
    setEditingReq(req);
    setAreaId(req.areaId);
    setResourceId(req.resourceId);
    setRequestedQuantity(req.requestedQuantity);
    setUrgency(req.urgency);
    setDescription(req.description);
    setFormError('');
    setReqModalOpen(true);
  };

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resItem = resources.find((r) => r.id === resourceId);
    if (!areaId || !resItem) {
      setFormError('Please select a valid affected area and resource.');
      return;
    }
    if (requestedQuantity <= 0 || Number.isNaN(requestedQuantity)) {
      setFormError('Requested quantity must be greater than zero.');
      return;
    }
    if (!description.trim()) {
      setFormError('Please provide a brief field justification.');
      return;
    }

    if (editingReq) {
      const result = updatePendingRequest(editingReq.id, {
        resourceId: resItem.id,
        resourceName: resItem.name,
        category: resItem.category,
        unit: resItem.unit,
        requestedQuantity: Math.round(requestedQuantity),
        urgency,
        description: description.trim(),
      });
      if (!result.ok) {
        setFormError(result.error ?? 'Failed to update request.');
        return;
      }
      setReqModalOpen(false);
    } else {
      const result = createRequest({
        disasterId: activeDisasterId,
        areaId,
        resourceId: resItem.id,
        category: resItem.category,
        resourceName: resItem.name,
        requestedQuantity: Math.round(requestedQuantity),
        unit: resItem.unit,
        urgency,
        description: description.trim(),
      });
      if (!result.ok) {
        setFormError(result.error ?? 'Failed to create request.');
        return;
      }
      setReqModalOpen(false);
    }
  };

  const openQuickAlloc = (req: ReliefRequest) => {
    const resItem = resources.find((r) => r.id === req.resourceId);
    const maxNeed = Math.max(0, req.requestedQuantity - req.allocatedQuantity);
    const maxStock = resItem?.quantityAvailable ?? 0;
    setAllocModalReq(req);
    setAllocQty(Math.min(maxNeed, maxStock));
    setAllocError('');
  };

  const handleConfirmQuickAlloc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocModalReq) return;
    const prioScore = areaPriorities.get(allocModalReq.areaId)?.score ?? 50;
    const result = confirmAllocations(
      [
        {
          requestId: allocModalReq.id,
          resourceId: allocModalReq.resourceId,
          quantity: Math.round(allocQty),
          reason: `Direct coordinator allocation for ${areaMap.get(allocModalReq.areaId)?.name ?? allocModalReq.areaId}.`,
          priorityScore: prioScore,
        },
      ],
      'Manual'
    );
    if (!result.ok) {
      setAllocError(result.error ?? 'Allocation rejected.');
      return;
    }
    setAllocModalReq(null);
  };

  const openConfirmDelivery = (req: ReliefRequest) => {
    const deliverable = Math.max(0, req.allocatedQuantity - req.deliveredQuantity);
    setDeliveryModalReq(req);
    setDeliveryQty(deliverable);
    setConfirmedBy('Field Logistics Officer');
    setDeliveryNotes('');
    setDeliveryError('');
  };

  const handleDeliverySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliveryModalReq) return;
    const res = confirmDelivery(
      deliveryModalReq.id,
      Math.round(deliveryQty),
      confirmedBy,
      deliveryNotes
    );
    if (!res.ok) {
      setDeliveryError(res.error ?? 'Delivery could not be confirmed.');
      return;
    }
    setDeliveryModalReq(null);
  };

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    const urgRank: Record<SeverityLevel, number> = {
      Critical: 4,
      High: 3,
      Moderate: 2,
      Low: 1,
    };

    return activeDisasterRequests
      .filter((r) => {
        const areaName = areaMap.get(r.areaId)?.name ?? '';
        if (
          q &&
          !r.id.toLowerCase().includes(q) &&
          !r.resourceName.toLowerCase().includes(q) &&
          !areaName.toLowerCase().includes(q)
        ) {
          return false;
        }
        if (statusFilter !== 'All' && r.status !== statusFilter) return false;
        if (urgencyFilter !== 'All' && r.urgency !== urgencyFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'urgency') return urgRank[b.urgency] - urgRank[a.urgency];
        if (sortBy === 'unmet') {
          return (
            b.requestedQuantity -
            b.deliveredQuantity -
            (a.requestedQuantity - a.deliveredQuantity)
          );
        }
        return new Date(b.requestedAt).getTime() - new Date(a.requestedAt).getTime();
      });
  }, [activeDisasterRequests, areaMap, search, statusFilter, urgencyFilter, sortBy]);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Relief Request Management"
        subtitle="Review incoming field requests, approve quantities, allocate stock, dispatch convoys, and confirm deliveries."
        actions={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Request
          </button>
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
            placeholder="Search request ID, area, or resource..."
            aria-label="Search relief requests"
            className="w-full rounded-md border border-line bg-canvas py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-muted focus:border-sky-400 focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by request status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
        >
          <option value="All">All Statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by urgency"
          value={urgencyFilter}
          onChange={(e) => setUrgencyFilter(e.target.value)}
          className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
        >
          <option value="All">All Urgencies</option>
          <option value="Critical">Critical</option>
          <option value="High">High</option>
          <option value="Moderate">Moderate</option>
          <option value="Low">Low</option>
        </select>

        <select
          aria-label="Sort requests"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'date' | 'urgency' | 'unmet')}
          className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
        >
          <option value="date">Sort: Most Recent</option>
          <option value="urgency">Sort: Urgency</option>
          <option value="unmet">Sort: Largest Unmet Gap</option>
        </select>
      </div>

      {filteredRequests.length === 0 ? (
        <EmptyState
          title="No relief requests found"
          description="Create a relief request for an affected area or relax your status filters."
          actionLabel="Create Request"
          onAction={openCreateModal}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line text-muted">
                <th className="px-4 py-3 font-medium">Request</th>
                <th className="px-4 py-3 font-medium">Affected Area</th>
                <th className="px-4 py-3 font-medium">Resource</th>
                <th className="px-4 py-3 font-medium">Urgency</th>
                <th className="px-4 py-3 font-medium text-right">Req / Alloc / Deliv</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Workflow Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredRequests.map((req) => {
                const area = areaMap.get(req.areaId);
                const unallocatedNeed = Math.max(0, req.requestedQuantity - req.allocatedQuantity);
                const deliverable = Math.max(0, req.allocatedQuantity - req.deliveredQuantity);

                return (
                  <tr key={req.id} className="hover:bg-elevated/40">
                    <td className="px-4 py-3">
                      <div className="font-mono font-medium text-ink">{req.id}</div>
                      <div className="text-[11px] text-muted">
                        {new Date(req.requestedAt).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => openAreaDetail(req.areaId)}
                        className="font-medium text-ink hover:text-sky-400 text-left"
                      >
                        {area?.name ?? req.areaId}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-ink">{req.resourceName}</div>
                      <div className="text-[11px] text-muted">{req.category}</div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusLabel status={req.urgency} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-ink">
                      {req.requestedQuantity} / {req.allocatedQuantity} / {req.deliveredQuantity}
                      <div className="text-[10px] text-muted">{req.unit}</div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusLabel status={req.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        {(req.status === 'Pending' || req.status === 'Under Review') && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(req)}
                              className="text-muted hover:text-ink whitespace-nowrap"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => reviewRequest(req.id, 'Approved')}
                              className="text-emerald-400 hover:underline whitespace-nowrap"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => reviewRequest(req.id, 'Rejected')}
                              className="text-red-400 hover:underline whitespace-nowrap"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {req.status !== 'Rejected' &&
                          req.status !== 'Delivered' &&
                          unallocatedNeed > 0 && (
                            <button
                              type="button"
                              onClick={() => openQuickAlloc(req)}
                              className="text-sky-400 hover:underline whitespace-nowrap"
                            >
                              Allocate
                            </button>
                          )}
                        {(req.status === 'Allocated' || req.status === 'Partially Allocated') &&
                          deliverable > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const r = dispatchRequest(req.id);
                                if (!r.ok) pushToast({ type: 'error', title: r.error ?? 'Error' });
                              }}
                              className="text-indigo-400 hover:underline whitespace-nowrap"
                            >
                              Dispatch
                            </button>
                          )}
                        {deliverable > 0 && req.status !== 'Delivered' && (
                          <button
                            type="button"
                            onClick={() => openConfirmDelivery(req)}
                            className="text-emerald-400 hover:underline whitespace-nowrap"
                          >
                            Confirm Delivery
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Request Modal */}
      <Modal
        open={reqModalOpen}
        onClose={() => setReqModalOpen(false)}
        title={editingReq ? `Edit Request ${editingReq.id}` : 'Submit Relief Request'}
      >
        <form onSubmit={handleRequestSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-400">
              {formError}
            </div>
          )}

          <div>
            <label htmlFor="req-area" className="block text-xs font-medium text-ink mb-1">
              Affected Area *
            </label>
            <select
              id="req-area"
              disabled={Boolean(editingReq)}
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink disabled:opacity-60"
            >
              {activeDisasterAreas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.sectorCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="req-resource" className="block text-xs font-medium text-ink mb-1">
              Resource Item *
            </label>
            <select
              id="req-resource"
              value={resourceId}
              onChange={(e) => setResourceId(e.target.value)}
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
            >
              {resources.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.quantityAvailable.toLocaleString()} {r.unit} available)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="req-qty" className="block text-xs font-medium text-ink mb-1">
                Requested Quantity *
              </label>
              <input
                id="req-qty"
                type="number"
                min={1}
                required
                value={requestedQuantity}
                onChange={(e) => setRequestedQuantity(Number(e.target.value))}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
              />
            </div>
            <div>
              <label htmlFor="req-urg" className="block text-xs font-medium text-ink mb-1">
                Urgency Level
              </label>
              <select
                id="req-urg"
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as SeverityLevel)}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              >
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Moderate">Moderate</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="req-desc" className="block text-xs font-medium text-ink mb-1">
              Field Description / Justification *
            </label>
            <textarea
              id="req-desc"
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain local conditions, households served, and delivery access..."
              className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-line pt-4">
            <button
              type="button"
              onClick={() => setReqModalOpen(false)}
              className="rounded-md border border-line bg-elevated px-4 py-2 text-xs font-medium text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              {editingReq ? 'Update Request' : 'Submit Request'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Quick Allocate Modal */}
      <Modal
        open={Boolean(allocModalReq)}
        onClose={() => setAllocModalReq(null)}
        title={`Allocate Stock — ${allocModalReq?.id ?? ''}`}
        maxWidthClass="max-w-md"
      >
        {allocModalReq && (
          <form onSubmit={handleConfirmQuickAlloc} className="space-y-4">
            {allocError && (
              <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                {allocError}
              </div>
            )}
            <div className="text-xs text-muted space-y-1">
              <div>
                Area:{' '}
                <span className="font-medium text-ink">
                  {areaMap.get(allocModalReq.areaId)?.name}
                </span>
              </div>
              <div>
                Resource: <span className="font-medium text-ink">{allocModalReq.resourceName}</span>
              </div>
              <div className="font-mono tabular-nums">
                Remaining Unallocated Need:{' '}
                {Math.max(0, allocModalReq.requestedQuantity - allocModalReq.allocatedQuantity)}{' '}
                {allocModalReq.unit}
              </div>
              <div className="font-mono tabular-nums text-sky-400">
                Available Inventory:{' '}
                {resources.find((r) => r.id === allocModalReq.resourceId)?.quantityAvailable ?? 0}{' '}
                {allocModalReq.unit}
              </div>
            </div>

            <div>
              <label htmlFor="quick-alloc-qty" className="block text-xs font-medium text-ink mb-1">
                Quantity to Allocate *
              </label>
              <input
                id="quick-alloc-qty"
                type="number"
                min={1}
                value={allocQty}
                onChange={(e) => setAllocQty(Number(e.target.value))}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <button
                type="button"
                onClick={() => setAllocModalReq(null)}
                className="rounded-md border border-line bg-elevated px-4 py-2 text-xs font-medium text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
              >
                Confirm Allocation
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Confirm Delivery Modal */}
      <Modal
        open={Boolean(deliveryModalReq)}
        onClose={() => setDeliveryModalReq(null)}
        title={`Confirm Delivery — ${deliveryModalReq?.id ?? ''}`}
        maxWidthClass="max-w-md"
      >
        {deliveryModalReq && (
          <form onSubmit={handleDeliverySubmit} className="space-y-4">
            {deliveryError && (
              <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                {deliveryError}
              </div>
            )}
            <div className="text-xs text-muted space-y-1">
              <div>
                Receiving Area:{' '}
                <span className="font-medium text-ink">
                  {areaMap.get(deliveryModalReq.areaId)?.name}
                </span>
              </div>
              <div className="font-mono tabular-nums">
                Allocated Awaiting Delivery:{' '}
                {Math.max(0, deliveryModalReq.allocatedQuantity - deliveryModalReq.deliveredQuantity)}{' '}
                {deliveryModalReq.unit}
              </div>
            </div>

            <div>
              <label htmlFor="deliv-qty" className="block text-xs font-medium text-ink mb-1">
                Delivered Quantity *
              </label>
              <input
                id="deliv-qty"
                type="number"
                min={1}
                max={Math.max(
                  1,
                  deliveryModalReq.allocatedQuantity - deliveryModalReq.deliveredQuantity
                )}
                value={deliveryQty}
                onChange={(e) => setDeliveryQty(Number(e.target.value))}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink font-mono"
              />
            </div>

            <div>
              <label htmlFor="deliv-by" className="block text-xs font-medium text-ink mb-1">
                Confirmed By
              </label>
              <input
                id="deliv-by"
                type="text"
                value={confirmedBy}
                onChange={(e) => setConfirmedBy(e.target.value)}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              />
            </div>

            <div>
              <label htmlFor="deliv-notes" className="block text-xs font-medium text-ink mb-1">
                Handover Notes
              </label>
              <input
                id="deliv-notes"
                type="text"
                value={deliveryNotes}
                onChange={(e) => setDeliveryNotes(e.target.value)}
                placeholder="e.g., Signed at village shelter jetty"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-xs text-ink"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <button
                type="button"
                onClick={() => setDeliveryModalReq(null)}
                className="rounded-md border border-line bg-elevated px-4 py-2 text-xs font-medium text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                Record Delivery
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
