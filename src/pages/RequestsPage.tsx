import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Package,
  Plus,
  Search,
  TrendingUp,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useFairRelief } from '../context/FairReliefContext';
import type {
  PredictiveRequestUrgency,
  ReliefRequest,
  RequestStatus,
  SeverityLevel,
} from '../types/fairrelief';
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
    deliveries,
    areaPriorities,
    predictiveRequestMap,
    pendingPredictiveQueue,
    requestsTab,
    setRequestsTab,
    focusedRequestId,
    setFocusedRequestId,
    createRequest,
    updatePendingRequest,
    reviewRequest,
    confirmAllocations,
    dispatchRequest,
    confirmDelivery,
    openAreaDetail,
    pushToast,
    globalSearch,
    setCurrentPage,
    can,
  } = useFairRelief();

  const canSubmit = can('submit_requests');
  const canReview = can('review_approve_requests');
  const canAllocate = can('approve_allocations');
  const canDispatch = can('dispatch_and_deliver');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [urgencyFilter, setUrgencyFilter] = useState('All');
  const [pendingOnly, setPendingOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'predictive' | 'date' | 'urgency' | 'unmet'>('predictive');
  const [inspectPred, setInspectPred] = useState<{
    req: ReliefRequest;
    pred: PredictiveRequestUrgency;
  } | null>(null);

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
    if (!activeDisasterId || activeDisasterAreas.length === 0) {
      pushToast({
        type: 'warning',
        title: 'Add an Affected Area First',
        description: 'Register an affected area for the selected disaster before submitting relief requests.',
      });
      setCurrentPage(activeDisasterId ? 'areas' : 'disasters');
      return;
    }
    if (resources.length === 0) {
      pushToast({
        type: 'warning',
        title: 'Inventory Empty',
        description: 'Add at least one supply line in Resource Inventory before submitting a request.',
      });
      setCurrentPage('inventory');
      return;
    }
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

  const reqById = useMemo(
    () => new Map(activeDisasterRequests.map((r) => [r.id, r])),
    [activeDisasterRequests]
  );

  const filteredRequests = useMemo(() => {
    const localQ = search.trim().toLowerCase();
    const globalQ = globalSearch.trim().toLowerCase();
    const urgRank: Record<SeverityLevel, number> = {
      Critical: 4,
      High: 3,
      Moderate: 2,
      Low: 1,
    };

    return activeDisasterRequests
      .filter((r) => {
        const areaName = areaMap.get(r.areaId)?.name ?? '';
        const matches = (term: string) =>
          !term ||
          r.id.toLowerCase().includes(term) ||
          r.resourceName.toLowerCase().includes(term) ||
          areaName.toLowerCase().includes(term) ||
          r.category.toLowerCase().includes(term);
        if (!matches(localQ) || !matches(globalQ)) {
          return false;
        }
        if (pendingOnly) {
          const isPendingPipeline =
            r.status === 'Pending' ||
            r.status === 'Under Review' ||
            r.status === 'Approved' ||
            r.status === 'Partially Allocated';
          if (!isPendingPipeline || r.requestedQuantity - r.allocatedQuantity <= 0) {
            return false;
          }
        }
        if (statusFilter !== 'All' && r.status !== statusFilter) return false;
        if (urgencyFilter !== 'All' && r.urgency !== urgencyFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'predictive') {
          const scoreA = predictiveRequestMap.get(a.id)?.score ?? -1;
          const scoreB = predictiveRequestMap.get(b.id)?.score ?? -1;
          if (scoreB !== scoreA) return scoreB - scoreA;
        }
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
  }, [
    activeDisasterRequests,
    areaMap,
    search,
    globalSearch,
    pendingOnly,
    statusFilter,
    urgencyFilter,
    sortBy,
    predictiveRequestMap,
  ]);

  const trackingBuckets = useMemo(() => {
    const inTransit = activeDisasterRequests.filter(
      (r) => r.status === 'In Transit' && r.allocatedQuantity > r.deliveredQuantity
    );
    const staged = activeDisasterRequests.filter(
      (r) =>
        (r.status === 'Allocated' || r.status === 'Partially Allocated') &&
        r.allocatedQuantity > r.deliveredQuantity
    );
    const disasterDeliveries = deliveries
      .filter((d) => d.disasterId === activeDisasterId)
      .sort((a, b) => new Date(b.deliveredAt).getTime() - new Date(a.deliveredAt).getTime());
    return {
      inTransit,
      staged,
      disasterDeliveries,
      activeShipmentsCount: inTransit.length + staged.length,
    };
  }, [activeDisasterRequests, deliveries, activeDisasterId]);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Relief Request & Delivery Operations"
        subtitle="Review incoming field requests, approve quantities, allocate stock, dispatch simulated convoys, and confirm handover deliveries."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-md border border-line bg-surface p-1">
              <button
                type="button"
                onClick={() => setRequestsTab('queue')}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  requestsTab === 'queue'
                    ? 'bg-sky-600 text-white'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Requests Queue ({activeDisasterRequests.length})
              </button>
              <button
                type="button"
                onClick={() => setRequestsTab('tracking')}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  requestsTab === 'tracking'
                    ? 'bg-sky-600 text-white'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Shipment & Delivery Tracking ({trackingBuckets.activeShipmentsCount})</span>
              </button>
            </div>
            {canSubmit ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Request
              </button>
            ) : (
              <span className="rounded-md border border-line bg-elevated px-3 py-1.5 text-[11px] font-medium text-muted">
                Read-Only Queue
              </span>
            )}
          </div>
        }
      />

      {focusedRequestId && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/40 bg-sky-500/10 px-4 py-2.5 text-xs">
          <div className="text-ink">
            Focused on <span className="font-mono font-semibold">{focusedRequestId}</span>
            {reqById.get(focusedRequestId) && (
              <span className="text-muted">
                {' '}
                — {areaMap.get(reqById.get(focusedRequestId)!.areaId)?.name ?? ''} (
                {reqById.get(focusedRequestId)!.resourceName})
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setFocusedRequestId(null)}
            className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline font-medium"
          >
            <X className="h-3.5 w-3.5" />
            Clear Focus
          </button>
        </div>
      )}

      {requestsTab === 'tracking' ? (
        <div className="space-y-6">
          <div className="rounded-lg border border-line bg-surface px-4 py-3 text-xs text-muted flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-semibold text-ink">Simulated Logistics Status: </span>
              Transit and delivery confirmations are coordinator-verified state transitions without live GPS telemetry.
            </div>
            <div className="font-mono text-[11px] text-ink tabular-nums">
              {trackingBuckets.inTransit.length} In Transit · {trackingBuckets.staged.length} Staged ·{' '}
              {trackingBuckets.disasterDeliveries.length} Confirmed Handovers
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Active In-Transit Convoys */}
            <section className="rounded-lg border border-line bg-surface p-5 space-y-3">
              <SectionHeader
                title={`Active In-Transit Convoys (${trackingBuckets.inTransit.length})`}
                subtitle="Dispatched allocations awaiting final field handover confirmation."
              />
              {trackingBuckets.inTransit.length === 0 ? (
                <p className="py-6 text-xs text-muted">No shipments currently in transit.</p>
              ) : (
                <div className="divide-y divide-line">
                  {trackingBuckets.inTransit.map((req) => {
                    const remainingTransit = Math.max(0, req.allocatedQuantity - req.deliveredQuantity);
                    const isFocused = focusedRequestId === req.id;
                    return (
                      <div
                        key={req.id}
                        className={`py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3 text-xs ${
                          isFocused ? 'bg-sky-500/10 -mx-2 px-2 rounded' : ''
                        }`}
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-ink">{req.id}</span>
                            <StatusLabel status={req.status} />
                            <span className="text-[10px] font-mono text-sky-600 dark:text-sky-400">
                              SIMULATED CONVOY
                            </span>
                          </div>
                          <div className="font-medium text-ink">
                            {areaMap.get(req.areaId)?.name ?? req.areaId} · {req.resourceName}
                          </div>
                          <div className="font-mono text-[11px] text-muted tabular-nums">
                            {remainingTransit.toLocaleString()} {req.unit} in transit (Delivered{' '}
                            {req.deliveredQuantity.toLocaleString()} / {req.allocatedQuantity.toLocaleString()})
                          </div>
                        </div>
                        {canDispatch && (
                          <button
                            type="button"
                            onClick={() => openConfirmDelivery(req)}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 whitespace-nowrap"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Confirm Delivery
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Staged Undispatched Allocations */}
            <section className="rounded-lg border border-line bg-surface p-5 space-y-3">
              <SectionHeader
                title={`Staged Allocations Ready for Dispatch (${trackingBuckets.staged.length})`}
                subtitle="Allocated depot stock staged for convoy departure."
              />
              {trackingBuckets.staged.length === 0 ? (
                <p className="py-6 text-xs text-muted">
                  No staged undispatched allocations pending departure.
                </p>
              ) : (
                <div className="divide-y divide-line">
                  {trackingBuckets.staged.map((req) => {
                    const stagedQty = Math.max(0, req.allocatedQuantity - req.deliveredQuantity);
                    const isFocused = focusedRequestId === req.id;
                    return (
                      <div
                        key={req.id}
                        className={`py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3 text-xs ${
                          isFocused ? 'bg-sky-500/10 -mx-2 px-2 rounded' : ''
                        }`}
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-ink">{req.id}</span>
                            <StatusLabel status={req.status} />
                          </div>
                          <div className="font-medium text-ink">
                            {areaMap.get(req.areaId)?.name ?? req.areaId} · {req.resourceName}
                          </div>
                          <div className="font-mono text-[11px] text-muted tabular-nums">
                            {stagedQty.toLocaleString()} {req.unit} staged at depot
                          </div>
                        </div>
                        {canDispatch && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const r = dispatchRequest(req.id);
                                if (!r.ok) pushToast({ type: 'error', title: r.error ?? 'Error' });
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 whitespace-nowrap"
                            >
                              <Package className="h-3.5 w-3.5" />
                              Dispatch Convoy
                            </button>
                            <button
                              type="button"
                              onClick={() => openConfirmDelivery(req)}
                              className="rounded-md border border-line bg-elevated px-2.5 py-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:bg-canvas whitespace-nowrap"
                            >
                              Confirm Delivery
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Confirmed Delivery Ledger */}
          <section className="rounded-lg border border-line bg-surface p-5 space-y-3">
            <SectionHeader
              title={`Confirmed Delivery Ledger (${trackingBuckets.disasterDeliveries.length})`}
              subtitle="Audited field handover records for the active disaster operation."
            />
            {trackingBuckets.disasterDeliveries.length === 0 ? (
              <p className="py-6 text-xs text-muted">No confirmed deliveries recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-line text-muted">
                      <th className="py-2.5 pr-3 font-medium">Delivery ID</th>
                      <th className="py-2.5 px-3 font-medium">Request</th>
                      <th className="py-2.5 px-3 font-medium">Destination Area</th>
                      <th className="py-2.5 px-3 font-medium">Resource</th>
                      <th className="py-2.5 px-3 font-medium text-right">Delivered Qty</th>
                      <th className="py-2.5 px-3 font-medium">Confirmed By</th>
                      <th className="py-2.5 px-3 font-medium">Timestamp</th>
                      <th className="py-2.5 pl-3 font-medium">Handover Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {trackingBuckets.disasterDeliveries.map((del) => (
                      <tr key={del.id} className="hover:bg-elevated/40">
                        <td className="py-2.5 pr-3 font-mono font-medium text-emerald-600 dark:text-emerald-400">
                          {del.id}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-muted">{del.requestId}</td>
                        <td className="py-2.5 px-3">
                          <button
                            type="button"
                            onClick={() => openAreaDetail(del.areaId)}
                            className="font-medium text-ink hover:text-sky-600 dark:hover:text-sky-400 text-left"
                          >
                            {areaMap.get(del.areaId)?.name ?? del.areaId}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-ink">{del.resourceName}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-ink">
                          {del.quantity.toLocaleString()} {del.unit}
                        </td>
                        <td className="py-2.5 px-3 text-muted">{del.confirmedBy}</td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-muted whitespace-nowrap">
                          {new Date(del.deliveredAt).toLocaleString()}
                        </td>
                        <td className="py-2.5 pl-3 text-muted">{del.notes || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : (
        <>
      {/* Predictive Urgency Triage Queue (Top Pending Requests) */}
      {pendingPredictiveQueue.length > 0 && (
        <section
          aria-label="Predictive urgency triage queue"
          className="rounded-lg border border-line bg-surface p-4 space-y-3"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-ink">
                  Predictive Urgency Queue (Pending & Open Requests)
                </h3>
              </div>
              <p className="mt-0.5 text-xs text-muted">
                Ranked dynamically by real-time sector severity, population density (/km²), category shortage, and +24h escalation risk.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted font-mono tabular-nums">
              <span>{pendingPredictiveQueue.length} pending in queue</span>
              <span aria-hidden="true">·</span>
              <span className="text-red-600 dark:text-red-400 font-semibold">
                {pendingPredictiveQueue.filter((p) => p.predictedUrgency === 'Critical').length}{' '}
                immediate critical
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            {pendingPredictiveQueue.slice(0, 3).map((pred, idx) => {
              const req = reqById.get(pred.requestId);
              if (!req) return null;
              return (
                <article
                  key={pred.requestId}
                  className="flex flex-col justify-between gap-3 rounded-md border border-line bg-canvas/70 p-3.5"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-mono text-muted">
                          <span className="font-semibold text-ink whitespace-nowrap">#{idx + 1}</span>
                          <span aria-hidden="true">·</span>
                          <span className="whitespace-nowrap">{pred.requestId}</span>
                          <span aria-hidden="true">·</span>
                          <StatusLabel status={req.status} />
                        </div>
                        <div className="mt-0.5 truncate text-xs font-semibold text-ink">
                          {pred.areaName}
                        </div>
                        <div className="truncate text-[11px] text-muted">{req.resourceName}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-lg font-bold tabular-nums text-ink">
                          {pred.score.toFixed(1)}
                        </div>
                        <div className="text-[10px] font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                          +24h: {pred.projectedScore24h.toFixed(1)}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 border-t border-line pt-2 text-[11px]">
                      <div className="flex items-center gap-1 text-muted">
                        <Activity className="h-3 w-3 shrink-0 text-red-600 dark:text-red-400" />
                        <span>Sev {Math.round(pred.factors.realTimeSeverity)}/100</span>
                      </div>
                      <div className="flex items-center justify-end gap-1 font-mono text-muted tabular-nums">
                        <Users className="h-3 w-3 shrink-0 text-sky-600 dark:text-sky-400" />
                        <span>{pred.densityPerSqKm.toLocaleString()}/km²</span>
                      </div>
                      <div className="flex items-center gap-1 text-muted">
                        <Clock className="h-3 w-3 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span>{pred.recommendedDispatchWindow}</span>
                      </div>
                      <div className="text-right font-mono tabular-nums text-ink">
                        Need: {pred.unallocatedQuantity.toLocaleString()} {req.unit}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-line pt-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setInspectPred({ req, pred })}
                      className="text-sky-600 dark:text-sky-400 hover:underline font-medium"
                    >
                      Inspect Factors
                    </button>
                    {canAllocate && (
                      <button
                        type="button"
                        onClick={() => openQuickAlloc(req)}
                        className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                      >
                        <span>Allocate Now</span>
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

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

        <button
          type="button"
          aria-pressed={pendingOnly}
          onClick={() => setPendingOnly((v) => !v)}
          className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
            pendingOnly
              ? 'border-sky-500/60 bg-sky-500/15 text-sky-700 dark:text-sky-300'
              : 'border-line bg-canvas text-muted hover:text-ink'
          }`}
        >
          Pending Queue Only ({pendingPredictiveQueue.length})
        </button>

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
          onChange={(e) =>
            setSortBy(e.target.value as 'predictive' | 'date' | 'urgency' | 'unmet')
          }
          className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
        >
          <option value="predictive">Sort: Predictive Urgency</option>
          <option value="urgency">Sort: Declared Urgency</option>
          <option value="unmet">Sort: Largest Unmet Gap</option>
          <option value="date">Sort: Most Recent</option>
        </select>
      </div>

      {filteredRequests.length === 0 ? (
        <EmptyState
          title="No relief requests found"
          description="Create a relief request for an affected area or relax your status filters."
          actionLabel={canSubmit ? 'Create Request' : undefined}
          onAction={canSubmit ? openCreateModal : undefined}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line text-muted">
                <th className="px-4 py-3 font-medium">Request</th>
                <th className="px-4 py-3 font-medium">Affected Area & Density</th>
                <th className="px-4 py-3 font-medium">Resource</th>
                <th className="px-4 py-3 font-medium">Predictive Score</th>
                <th className="px-4 py-3 font-medium">Declared</th>
                <th className="px-4 py-3 font-medium text-right">Req / Alloc / Deliv</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Workflow Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredRequests.map((req) => {
                const area = areaMap.get(req.areaId);
                const pred = predictiveRequestMap.get(req.id);
                const unallocatedNeed = Math.max(0, req.requestedQuantity - req.allocatedQuantity);
                const deliverable = Math.max(0, req.allocatedQuantity - req.deliveredQuantity);
                const isFocused = focusedRequestId === req.id;

                return (
                  <tr
                    key={req.id}
                    className={isFocused ? 'bg-sky-500/10' : 'hover:bg-elevated/40'}
                  >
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
                        className="font-medium text-ink hover:text-sky-600 dark:hover:text-sky-400 text-left"
                      >
                        {area?.name ?? req.areaId}
                      </button>
                      {pred && (
                        <div className="text-[11px] font-mono text-muted tabular-nums">
                          {pred.densityPerSqKm.toLocaleString()}/km² · Sev{' '}
                          {Math.round(pred.factors.realTimeSeverity)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-ink">{req.resourceName}</div>
                      <div className="text-[11px] text-muted">{req.category}</div>
                    </td>
                    <td className="px-4 py-3">
                      {pred ? (
                        <button
                          type="button"
                          onClick={() => setInspectPred({ req, pred })}
                          className="text-left group whitespace-nowrap"
                          aria-label={`Inspect predictive urgency for ${req.id}`}
                        >
                          <div className="flex items-center gap-1.5 whitespace-nowrap">
                            <span
                              className={`font-mono font-bold tabular-nums group-hover:underline ${
                                pred.predictedUrgency === 'Critical'
                                  ? 'text-red-600 dark:text-red-400'
                                  : pred.predictedUrgency === 'High'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-sky-600 dark:text-sky-400'
                              }`}
                            >
                              {pred.score.toFixed(1)}
                            </span>
                            <span className="text-[10px] font-mono text-muted tabular-nums whitespace-nowrap">
                              (+{pred.escalationDelta24h.toFixed(1)} / 24h)
                            </span>
                          </div>
                          <div className="text-[11px] text-muted whitespace-nowrap">
                            {pred.recommendedDispatchWindow}
                            {pred.urgencyMismatch && (
                              <span className="ml-1.5 font-medium text-amber-600 dark:text-amber-400">
                                · Escalate
                              </span>
                            )}
                          </div>
                        </button>
                      ) : (
                        <span className="text-muted font-mono">—</span>
                      )}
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
                            {canSubmit && (
                              <button
                                type="button"
                                onClick={() => openEditModal(req)}
                                className="text-muted hover:text-ink whitespace-nowrap"
                              >
                                Edit
                              </button>
                            )}
                            {canReview && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => reviewRequest(req.id, 'Approved')}
                                  className="text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => reviewRequest(req.id, 'Rejected')}
                                  className="text-red-600 dark:text-red-400 hover:underline whitespace-nowrap"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                          </>
                        )}
                        {canAllocate &&
                          req.status !== 'Rejected' &&
                          req.status !== 'Delivered' &&
                          unallocatedNeed > 0 && (
                            <button
                              type="button"
                              onClick={() => openQuickAlloc(req)}
                              className="text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap"
                            >
                              Allocate
                            </button>
                          )}
                        {canDispatch &&
                          (req.status === 'Allocated' || req.status === 'Partially Allocated') &&
                          deliverable > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const r = dispatchRequest(req.id);
                                if (!r.ok) pushToast({ type: 'error', title: r.error ?? 'Error' });
                              }}
                              className="text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
                            >
                              Dispatch
                            </button>
                          )}
                        {canDispatch && deliverable > 0 && req.status !== 'Delivered' && (
                          <button
                            type="button"
                            onClick={() => openConfirmDelivery(req)}
                            className="text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap"
                          >
                            Confirm Delivery
                          </button>
                        )}
                        {!canSubmit && !canReview && !canAllocate && !canDispatch && (
                          <span className="text-[11px] text-muted">Read-only</span>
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
        </>
      )}

      {/* Create / Edit Request Modal */}
      <Modal
        open={reqModalOpen}
        onClose={() => setReqModalOpen(false)}
        title={editingReq ? `Edit Request ${editingReq.id}` : 'Submit Relief Request'}
      >
        <form onSubmit={handleRequestSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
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
              <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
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
              <div className="font-mono tabular-nums text-sky-600 dark:text-sky-400">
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
              <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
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

      {/* Predictive Urgency Breakdown Modal */}
      <Modal
        open={Boolean(inspectPred)}
        onClose={() => setInspectPred(null)}
        title={`Predictive Urgency Breakdown — ${inspectPred?.req.id ?? ''}`}
        subtitle="Deterministic urgency forecast weighted by real-time severity, population density, category deficit, wait trajectory, and access friction."
      >
        {inspectPred && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
              <div className="rounded-md border border-line bg-canvas p-3">
                <div className="text-muted">Predictive Score</div>
                <div className="mt-1 font-mono text-xl font-bold tabular-nums text-ink">
                  {inspectPred.pred.score.toFixed(1)}
                  <span className="text-xs font-normal text-muted"> / 100</span>
                </div>
                <div className="mt-1">
                  <StatusLabel status={inspectPred.pred.predictedUrgency} />
                </div>
              </div>
              <div className="rounded-md border border-line bg-canvas p-3">
                <div className="text-muted">+24h Forecast</div>
                <div className="mt-1 font-mono text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                  {inspectPred.pred.projectedScore24h.toFixed(1)}
                </div>
                <div className="mt-1 font-mono text-[11px] text-muted tabular-nums">
                  +{inspectPred.pred.escalationDelta24h.toFixed(1)} risk delta
                </div>
              </div>
              <div className="rounded-md border border-line bg-canvas p-3">
                <div className="text-muted">Pop. Density</div>
                <div className="mt-1 font-mono text-base font-semibold tabular-nums text-ink">
                  {inspectPred.pred.densityPerSqKm.toLocaleString()}/km²
                </div>
                <div className="mt-1 text-[11px] text-muted tabular-nums">
                  {inspectPred.pred.affectedRatioPct}% population affected
                </div>
              </div>
              <div className="rounded-md border border-line bg-canvas p-3">
                <div className="text-muted">Dispatch Window</div>
                <div className="mt-1 text-xs font-semibold text-sky-600 dark:text-sky-400 whitespace-nowrap">
                  {inspectPred.pred.recommendedDispatchWindow}
                </div>
                <div className="mt-1 font-mono text-[11px] text-muted tabular-nums">
                  Pending {Math.round(inspectPred.pred.hoursPending)}h
                </div>
              </div>
            </div>

            {inspectPred.pred.urgencyMismatch && (
              <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                Escalation Recommended: Declared urgency is{' '}
                <strong>{inspectPred.pred.declaredUrgency}</strong>, but real-time severity and
                population exposure warrant{' '}
                <strong>{inspectPred.pred.predictedUrgency}</strong> prioritization.
              </div>
            )}

            <div className="space-y-3 border-t border-line pt-4">
              {[
                {
                  label: 'Real-Time Sector & Disaster Severity',
                  weight: '32%',
                  val: inspectPred.pred.factors.realTimeSeverity,
                },
                {
                  label: 'Population Density & Exposure Ratio',
                  weight: '24%',
                  val: inspectPred.pred.factors.populationDensity,
                },
                {
                  label: `Category Shortage (${inspectPred.req.category})`,
                  weight: '20%',
                  val: inspectPred.pred.factors.categoryShortage,
                },
                {
                  label: 'Wait & Assistance Delay Trajectory',
                  weight: '16%',
                  val: inspectPred.pred.factors.waitTrajectory,
                },
                {
                  label: 'Access & Isolation Friction',
                  weight: '8%',
                  val: inspectPred.pred.factors.accessFriction,
                },
              ].map((factor) => (
                <div key={factor.label} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-ink">
                      {factor.label} <span className="text-muted">({factor.weight})</span>
                    </span>
                    <span className="font-mono font-medium tabular-nums text-ink">
                      {factor.val.toFixed(1)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-elevated overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        factor.val >= 80
                          ? 'bg-red-500'
                          : factor.val >= 60
                          ? 'bg-amber-500'
                          : 'bg-sky-500'
                      }`}
                      style={{ width: `${Math.min(100, factor.val)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-md border border-line bg-canvas/70 px-3.5 py-2.5 text-xs text-muted leading-relaxed">
              <span className="font-medium text-ink">Scoring Rationale: </span>
              {inspectPred.pred.rationale}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
              <button
                type="button"
                onClick={() => {
                  const targetArea = inspectPred.pred.areaId;
                  setInspectPred(null);
                  openAreaDetail(targetArea);
                }}
                className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
              >
                Open {inspectPred.pred.areaName} Dossier
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setInspectPred(null)}
                  className="rounded-md border border-line bg-elevated px-3.5 py-1.5 text-xs font-medium text-ink"
                >
                  Close
                </button>
                {canAllocate && inspectPred.pred.unallocatedQuantity > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const req = inspectPred.req;
                      setInspectPred(null);
                      openQuickAlloc(req);
                    }}
                    className="rounded-md bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
                  >
                    Allocate Stock
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
