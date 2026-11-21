import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  DEMO_ACTIVITY_LOGS,
  DEMO_ALLOCATIONS,
  DEMO_ALTERNATIVES,
  DEMO_AREAS,
  DEMO_DELIVERIES,
  DEMO_DISASTERS,
  DEMO_REFERENCE_TIME,
  DEMO_REQUESTS,
  DEMO_RESOURCES,
  DEMO_WAREHOUSES,
} from '../data/demoData';
import {
  calculateAreaPriority,
  detectReliefGaps,
  generateOperationalAlerts,
  validateInventoryDelta,
} from '../engine/calculations';
import type {
  ActivityLogEntry,
  AffectedArea,
  AllocationRecord,
  AllocationStrategy,
  AlternativeMapping,
  AppSettings,
  DeliveryRecord,
  Disaster,
  DisasterStatus,
  OperationalAlert,
  PageId,
  PriorityResult,
  ReliefGapItem,
  ReliefRequest,
  RequestStatus,
  ResourceItem,
  ResourceWarehouse,
  SavedScenario,
} from '../types/fairrelief';

const STORAGE_KEY = 'fairrelief_operational_state_v1';

export interface ToastMessage {
  id: string;
  type: 'success' | 'warning' | 'error' | 'info';
  title: string;
  description?: string;
}

interface PersistedState {
  disasters: Disaster[];
  activeDisasterId: string;
  areas: AffectedArea[];
  requests: ReliefRequest[];
  resources: ResourceItem[];
  warehouses: ResourceWarehouse[];
  allocations: AllocationRecord[];
  deliveries: DeliveryRecord[];
  activityLogs: ActivityLogEntry[];
  alternatives: AlternativeMapping[];
  savedScenarios: SavedScenario[];
  settings: AppSettings;
}

function buildInitialDemoState(): PersistedState {
  return {
    disasters: DEMO_DISASTERS,
    activeDisasterId: 'DIS-001',
    areas: DEMO_AREAS,
    requests: DEMO_REQUESTS,
    resources: DEMO_RESOURCES,
    warehouses: DEMO_WAREHOUSES,
    allocations: DEMO_ALLOCATIONS,
    deliveries: DEMO_DELIVERIES,
    activityLogs: DEMO_ACTIVITY_LOGS,
    alternatives: DEMO_ALTERNATIVES,
    savedScenarios: [],
    settings: DEFAULT_SETTINGS,
  };
}

function loadStateFromStorage(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildInitialDemoState();
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!parsed.disasters || !parsed.areas || !parsed.requests || !parsed.resources) {
      return buildInitialDemoState();
    }
    return {
      ...buildInitialDemoState(),
      ...parsed,
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
        thresholds: {
          ...DEFAULT_SETTINGS.thresholds,
          ...(parsed.settings?.thresholds ?? {}),
        },
        weights: {
          ...DEFAULT_SETTINGS.weights,
          ...(parsed.settings?.weights ?? {}),
        },
      },
    };
  } catch {
    return buildInitialDemoState();
  }
}

function nextId(prefix: string, existingIds: string[]): string {
  let maxNum = 0;
  for (const id of existingIds) {
    const match = id.match(/(\d+)$/);
    if (match) {
      maxNum = Math.max(maxNum, Number(match[1]));
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
}

export interface AllocationConfirmInput {
  requestId: string;
  resourceId: string;
  quantity: number;
  reason: string;
  priorityScore: number;
}

interface FairReliefContextValue {
  // Navigation & UI state
  currentPage: PageId;
  setCurrentPage: (page: PageId) => void;
  selectedAreaId: string | null;
  setSelectedAreaId: (areaId: string | null) => void;
  openAreaDetail: (areaId: string) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Core operational collections
  disasters: Disaster[];
  activeDisasterId: string;
  activeDisaster: Disaster | undefined;
  setActiveDisasterId: (id: string) => void;
  areas: AffectedArea[];
  activeDisasterAreas: AffectedArea[];
  requests: ReliefRequest[];
  activeDisasterRequests: ReliefRequest[];
  resources: ResourceItem[];
  warehouses: ResourceWarehouse[];
  allocations: AllocationRecord[];
  deliveries: DeliveryRecord[];
  activityLogs: ActivityLogEntry[];
  alternatives: AlternativeMapping[];
  savedScenarios: SavedScenario[];
  settings: AppSettings;

  // Derived intelligence for active disaster
  areaPriorities: Map<string, PriorityResult>;
  reliefGaps: ReliefGapItem[];
  operationalAlerts: OperationalAlert[];

  // Operational mutations
  createDisaster: (input: Omit<Disaster, 'id'>) => { ok: boolean; error?: string };
  updateDisaster: (id: string, patch: Partial<Disaster>) => void;
  setDisasterStatus: (id: string, status: DisasterStatus) => void;

  createArea: (input: Omit<AffectedArea, 'id'>) => { ok: boolean; error?: string };
  updateArea: (id: string, patch: Partial<AffectedArea>) => void;

  createRequest: (
    input: Omit<
      ReliefRequest,
      'id' | 'approvedQuantity' | 'allocatedQuantity' | 'deliveredQuantity' | 'status' | 'requestedAt'
    >
  ) => { ok: boolean; error?: string };
  updatePendingRequest: (
    id: string,
    patch: Partial<Pick<ReliefRequest, 'requestedQuantity' | 'urgency' | 'description' | 'resourceId' | 'resourceName' | 'category' | 'unit'>>
  ) => { ok: boolean; error?: string };
  reviewRequest: (id: string, decision: 'Under Review' | 'Approved' | 'Rejected', approvedQty?: number) => void;
  confirmAllocations: (
    items: AllocationConfirmInput[],
    strategyUsed: AllocationStrategy | 'Manual'
  ) => { ok: boolean; error?: string; count: number };
  dispatchRequest: (requestId: string) => { ok: boolean; error?: string };
  confirmDelivery: (
    requestId: string,
    quantity: number,
    confirmedBy: string,
    notes: string
  ) => { ok: boolean; error?: string };

  addResource: (
    input: Omit<ResourceItem, 'id' | 'quantityReserved' | 'quantityAllocated' | 'quantityDelivered' | 'lastUpdated'>
  ) => { ok: boolean; error?: string };
  updateResource: (id: string, patch: Partial<ResourceItem>) => void;
  adjustResourceStock: (id: string, delta: number, reason: string) => { ok: boolean; error?: string };

  updateAlternativeStatus: (id: string, status: 'Approved' | 'Rejected' | 'Suggested') => void;
  saveScenario: (scenario: Omit<SavedScenario, 'id' | 'savedAt'>) => void;
  deleteScenario: (id: string) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  toggleDemoMode: (enabled: boolean) => void;
  resetDemoData: () => void;
  clearOperationalData: () => void;
}

const FairReliefContext = createContext<FairReliefContextValue | null>(null);

export const FairReliefProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(() => loadStateFromStorage());
  const [currentPage, setCurrentPage] = useState<PageId>('overview');
  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Persist state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues silently
    }
  }, [state]);

  // Apply theme class to document root
  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.settings.theme]);

  const pushToast = (toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const appendLog = (
    prevLogs: ActivityLogEntry[],
    entry: Omit<ActivityLogEntry, 'id' | 'timestamp'>
  ): ActivityLogEntry[] => {
    const newEntry: ActivityLogEntry = {
      ...entry,
      id: `LOG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
    };
    return [newEntry, ...prevLogs].slice(0, 100);
  };

  const activeDisaster = useMemo(
    () => state.disasters.find((d) => d.id === state.activeDisasterId) ?? state.disasters[0],
    [state.disasters, state.activeDisasterId]
  );

  const activeDisasterAreas = useMemo(
    () => state.areas.filter((a) => a.disasterId === state.activeDisasterId),
    [state.areas, state.activeDisasterId]
  );

  const activeDisasterRequests = useMemo(
    () => state.requests.filter((r) => r.disasterId === state.activeDisasterId),
    [state.requests, state.activeDisasterId]
  );

  const areaPriorities = useMemo(() => {
    const map = new Map<string, PriorityResult>();
    for (const area of activeDisasterAreas) {
      const areaReqs = activeDisasterRequests.filter((r) => r.areaId === area.id);
      map.set(
        area.id,
        calculateAreaPriority(
          area,
          areaReqs,
          activeDisasterAreas,
          state.settings,
          DEMO_REFERENCE_TIME
        )
      );
    }
    return map;
  }, [activeDisasterAreas, activeDisasterRequests, state.settings]);

  const reliefGaps = useMemo(
    () =>
      detectReliefGaps(
        state.activeDisasterId,
        state.areas,
        state.requests,
        state.settings,
        DEMO_REFERENCE_TIME
      ),
    [state.activeDisasterId, state.areas, state.requests, state.settings]
  );

  const operationalAlerts = useMemo(
    () =>
      generateOperationalAlerts(
        state.activeDisasterId,
        state.areas,
        state.requests,
        state.resources,
        state.settings,
        DEMO_REFERENCE_TIME
      ),
    [state.activeDisasterId, state.areas, state.requests, state.resources, state.settings]
  );

  const openAreaDetail = (areaId: string) => {
    setSelectedAreaId(areaId);
    setCurrentPage('areas');
  };

  const setActiveDisasterId = (id: string) => {
    setState((prev) => ({ ...prev, activeDisasterId: id }));
    setSelectedAreaId(null);
  };

  // --- Disasters ---
  const createDisaster = (input: Omit<Disaster, 'id'>) => {
    if (!input.name.trim() || !input.location.trim()) {
      return { ok: false, error: 'Disaster name and location are required.' };
    }
    setState((prev) => {
      const id = nextId(
        'DIS',
        prev.disasters.map((d) => d.id)
      );
      const created: Disaster = { ...input, id };
      return {
        ...prev,
        disasters: [created, ...prev.disasters],
        activeDisasterId: created.status === 'Active' ? created.id : prev.activeDisasterId,
        activityLogs: appendLog(prev.activityLogs, {
          action: 'Disaster Created',
          disasterId: created.id,
          description: `Registered ${created.type} operation "${created.name}".`,
          actor: 'Coordinator Demo Lead',
          category: 'disaster',
        }),
      };
    });
    pushToast({ type: 'success', title: 'Disaster Operation Added', description: input.name });
    return { ok: true };
  };

  const updateDisaster = (id: string, patch: Partial<Disaster>) => {
    setState((prev) => ({
      ...prev,
      disasters: prev.disasters.map((d) => (d.id === id ? { ...d, ...patch } : d)),
      activityLogs: appendLog(prev.activityLogs, {
        action: 'Disaster Updated',
        disasterId: id,
        description: `Updated operational details for ${patch.name ?? id}.`,
        actor: 'Coordinator Demo Lead',
        category: 'disaster',
      }),
    }));
    pushToast({ type: 'success', title: 'Disaster Updated' });
  };

  const setDisasterStatus = (id: string, status: DisasterStatus) => {
    setState((prev) => {
      const target = prev.disasters.find((d) => d.id === id);
      return {
        ...prev,
        disasters: prev.disasters.map((d) => (d.id === id ? { ...d, status } : d)),
        activeDisasterId: status === 'Active' ? id : prev.activeDisasterId,
        activityLogs: appendLog(prev.activityLogs, {
          action: `Disaster Marked ${status}`,
          disasterId: id,
          description: `${target?.name ?? id} status changed to ${status}.`,
          actor: 'Coordinator Demo Lead',
          category: 'disaster',
        }),
      };
    });
    pushToast({ type: 'info', title: `Operation Status: ${status}` });
  };

  // --- Areas ---
  const createArea = (input: Omit<AffectedArea, 'id'>) => {
    if (!input.name.trim()) {
      return { ok: false, error: 'Area name is required.' };
    }
    if (input.population <= 0 || input.affectedPopulation < 0 || input.affectedPopulation > input.population) {
      return {
        ok: false,
        error: 'Affected population must be between 0 and total population.',
      };
    }
    setState((prev) => {
      const id = nextId(
        'AREA',
        prev.areas.map((a) => a.id)
      );
      const created: AffectedArea = { ...input, id };
      return {
        ...prev,
        areas: [created, ...prev.areas],
        activityLogs: appendLog(prev.activityLogs, {
          action: 'Affected Area Added',
          disasterId: created.disasterId,
          areaId: created.id,
          areaName: created.name,
          description: `Added affected area ${created.name} (${created.affectedPopulation.toLocaleString()} affected).`,
          actor: 'Coordinator Demo Lead',
          category: 'area',
        }),
      };
    });
    pushToast({ type: 'success', title: 'Affected Area Registered', description: input.name });
    return { ok: true };
  };

  const updateArea = (id: string, patch: Partial<AffectedArea>) => {
    setState((prev) => ({
      ...prev,
      areas: prev.areas.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      activityLogs: appendLog(prev.activityLogs, {
        action: 'Area Priority Updated',
        disasterId: patch.disasterId ?? prev.activeDisasterId,
        areaId: id,
        areaName: patch.name ?? prev.areas.find((a) => a.id === id)?.name,
        description: `Updated severity/shortage parameters for ${patch.name ?? id}.`,
        actor: 'Coordinator Demo Lead',
        category: 'area',
      }),
    }));
    pushToast({ type: 'success', title: 'Area Assessment Updated' });
  };

  // --- Requests ---
  const createRequest = (
    input: Omit<
      ReliefRequest,
      'id' | 'approvedQuantity' | 'allocatedQuantity' | 'deliveredQuantity' | 'status' | 'requestedAt'
    >
  ) => {
    if (!input.areaId || !input.resourceId || input.requestedQuantity <= 0) {
      return { ok: false, error: 'Select an affected area, resource, and positive quantity.' };
    }
    setState((prev) => {
      const id = nextId(
        'REQ',
        prev.requests.map((r) => r.id)
      );
      const areaName = prev.areas.find((a) => a.id === input.areaId)?.name ?? input.areaId;
      const created: ReliefRequest = {
        ...input,
        id,
        approvedQuantity: 0,
        allocatedQuantity: 0,
        deliveredQuantity: 0,
        requestedAt: new Date().toISOString(),
        status: 'Pending',
      };
      return {
        ...prev,
        requests: [created, ...prev.requests],
        activityLogs: appendLog(prev.activityLogs, {
          action: 'Request Submitted',
          disasterId: created.disasterId,
          areaId: created.areaId,
          areaName,
          resourceName: created.resourceName,
          description: `Submitted ${created.id} for ${created.requestedQuantity.toLocaleString()} ${created.unit} of ${created.resourceName}.`,
          actor: 'Field Coordinator',
          category: 'request',
        }),
      };
    });
    pushToast({ type: 'success', title: 'Relief Request Submitted' });
    return { ok: true };
  };

  const updatePendingRequest = (
    id: string,
    patch: Partial<
      Pick<
        ReliefRequest,
        'requestedQuantity' | 'urgency' | 'description' | 'resourceId' | 'resourceName' | 'category' | 'unit'
      >
    >
  ) => {
    const req = state.requests.find((r) => r.id === id);
    if (!req) return { ok: false, error: 'Request not found.' };
    if (req.status !== 'Pending' && req.status !== 'Under Review') {
      return { ok: false, error: 'Only Pending or Under Review requests can be edited.' };
    }
    if (patch.requestedQuantity !== undefined && patch.requestedQuantity <= 0) {
      return { ok: false, error: 'Requested quantity must be positive.' };
    }
    setState((prev) => ({
      ...prev,
      requests: prev.requests.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      activityLogs: appendLog(prev.activityLogs, {
        action: 'Request Updated',
        disasterId: req.disasterId,
        areaId: req.areaId,
        areaName: prev.areas.find((a) => a.id === req.areaId)?.name,
        resourceName: patch.resourceName ?? req.resourceName,
        description: `Updated pending request ${id}.`,
        actor: 'Coordinator Demo Lead',
        category: 'request',
      }),
    }));
    pushToast({ type: 'success', title: `Request ${id} Updated` });
    return { ok: true };
  };

  const reviewRequest = (
    id: string,
    decision: 'Under Review' | 'Approved' | 'Rejected',
    approvedQty?: number
  ) => {
    const target = state.requests.find((r) => r.id === id);
    if (!target) return;

    setState((prev) => {
      const areaName = prev.areas.find((a) => a.id === target.areaId)?.name ?? target.areaId;
      const nextApproved =
        decision === 'Approved'
          ? Math.max(
              target.allocatedQuantity,
              Math.min(target.requestedQuantity, approvedQty ?? target.requestedQuantity)
            )
          : decision === 'Rejected'
          ? 0
          : target.approvedQuantity;

      return {
        ...prev,
        requests: prev.requests.map((r) =>
          r.id === id ? { ...r, status: decision, approvedQuantity: nextApproved } : r
        ),
        activityLogs: appendLog(prev.activityLogs, {
          action: `Request ${decision}`,
          disasterId: target.disasterId,
          areaId: target.areaId,
          areaName,
          resourceName: target.resourceName,
          description: `${id} marked ${decision}${decision === 'Approved' ? ` (${nextApproved.toLocaleString()} ${target.unit})` : ''}.`,
          actor: 'Coordinator Demo Lead',
          category: 'request',
        }),
      };
    });
    pushToast({
      type: decision === 'Rejected' ? 'warning' : 'success',
      title: `Request ${id} ${decision}`,
    });
  };

  const confirmAllocations = (
    items: AllocationConfirmInput[],
    strategyUsed: AllocationStrategy | 'Manual'
  ) => {
    const positiveItems = items.filter((i) => i.quantity > 0);
    if (positiveItems.length === 0) {
      return { ok: false, error: 'No positive allocation quantities specified.', count: 0 };
    }

    // Validate against current stock & request caps before mutating state
    const stockCheck = new Map<string, number>();
    for (const res of state.resources) {
      stockCheck.set(res.id, res.quantityAvailable);
    }

    for (const item of positiveItems) {
      const req = state.requests.find((r) => r.id === item.requestId);
      if (!req || req.status === 'Rejected' || req.status === 'Delivered') {
        return { ok: false, error: `Request ${item.requestId} is not eligible for allocation.`, count: 0 };
      }
      const unallocatedNeed = Math.max(0, req.requestedQuantity - req.allocatedQuantity);
      if (item.quantity > unallocatedNeed) {
        return {
          ok: false,
          error: `Allocation (${item.quantity}) exceeds remaining unmet need (${unallocatedNeed}) for ${req.id}.`,
          count: 0,
        };
      }
      const remStock = stockCheck.get(item.resourceId) ?? 0;
      if (item.quantity > remStock) {
        return {
          ok: false,
          error: `Insufficient stock for ${req.resourceName}. Available: ${remStock}, requested: ${item.quantity}.`,
          count: 0,
        };
      }
      stockCheck.set(item.resourceId, remStock - item.quantity);
    }

    setState((prev) => {
      let nextResources = [...prev.resources];
      let nextRequests = [...prev.requests];
      let nextAllocations = [...prev.allocations];
      let nextLogs = [...prev.activityLogs];
      const nowIso = new Date().toISOString();

      for (const item of positiveItems) {
        const req = nextRequests.find((r) => r.id === item.requestId)!;
        const res = nextResources.find((r) => r.id === item.resourceId)!;
        const areaName = prev.areas.find((a) => a.id === req.areaId)?.name ?? req.areaId;

        nextResources = nextResources.map((r) =>
          r.id === res.id
            ? {
                ...r,
                quantityAvailable: r.quantityAvailable - item.quantity,
                quantityAllocated: r.quantityAllocated + item.quantity,
                lastUpdated: nowIso,
              }
            : r
        );

        const nextAllocatedQty = req.allocatedQuantity + item.quantity;
        const nextStatus: RequestStatus =
          nextAllocatedQty >= req.requestedQuantity ? 'Allocated' : 'Partially Allocated';

        nextRequests = nextRequests.map((r) =>
          r.id === req.id
            ? {
                ...r,
                approvedQuantity: Math.max(r.approvedQuantity, nextAllocatedQty),
                allocatedQuantity: nextAllocatedQty,
                status: nextStatus,
              }
            : r
        );

        const allocId = nextId(
          'ALLOC',
          nextAllocations.map((a) => a.id)
        );

        nextAllocations = [
          {
            id: allocId,
            disasterId: req.disasterId,
            areaId: req.areaId,
            requestId: req.id,
            resourceId: res.id,
            resourceName: res.name,
            category: res.category,
            quantity: item.quantity,
            unit: res.unit,
            strategyUsed,
            priorityScoreAtAllocation: item.priorityScore,
            reason: item.reason,
            allocatedAt: nowIso,
            allocatedBy: 'Coordinator Demo Lead',
          },
          ...nextAllocations,
        ];

        nextLogs = appendLog(nextLogs, {
          action: 'Resource Allocated',
          disasterId: req.disasterId,
          areaId: req.areaId,
          areaName,
          resourceName: res.name,
          description: `Allocated ${item.quantity.toLocaleString()} ${res.unit} of ${res.name} to ${areaName} (${req.id}).`,
          actor: 'Coordinator Demo Lead',
          category: 'allocation',
        });
      }

      return {
        ...prev,
        resources: nextResources,
        requests: nextRequests,
        allocations: nextAllocations,
        activityLogs: nextLogs,
      };
    });

    pushToast({
      type: 'success',
      title: `Confirmed ${positiveItems.length} Allocation${positiveItems.length > 1 ? 's' : ''}`,
      description: 'Inventory and relief request states updated.',
    });
    return { ok: true, count: positiveItems.length };
  };

  const dispatchRequest = (requestId: string) => {
    const req = state.requests.find((r) => r.id === requestId);
    if (!req) return { ok: false, error: 'Request not found.' };
    if (req.allocatedQuantity <= req.deliveredQuantity) {
      return { ok: false, error: 'Allocate resources before marking as In Transit.' };
    }
    setState((prev) => {
      const areaName = prev.areas.find((a) => a.id === req.areaId)?.name ?? req.areaId;
      return {
        ...prev,
        requests: prev.requests.map((r) =>
          r.id === requestId ? { ...r, status: 'In Transit' } : r
        ),
        activityLogs: appendLog(prev.activityLogs, {
          action: 'Convoy Dispatched',
          disasterId: req.disasterId,
          areaId: req.areaId,
          areaName,
          resourceName: req.resourceName,
          description: `Dispatched ${req.allocatedQuantity - req.deliveredQuantity} ${req.unit} for ${req.id} to ${areaName}.`,
          actor: 'Logistics Dispatch',
          category: 'delivery',
        }),
      };
    });
    pushToast({ type: 'info', title: `${requestId} Dispatched (In Transit)` });
    return { ok: true };
  };

  const confirmDelivery = (
    requestId: string,
    quantity: number,
    confirmedBy: string,
    notes: string
  ) => {
    const req = state.requests.find((r) => r.id === requestId);
    if (!req) return { ok: false, error: 'Request not found.' };
    const deliverable = Math.max(0, req.allocatedQuantity - req.deliveredQuantity);
    if (deliverable <= 0) {
      return {
        ok: false,
        error: 'Cannot confirm delivery before resources are allocated to this request.',
      };
    }
    if (quantity <= 0 || quantity > deliverable) {
      return {
        ok: false,
        error: `Delivery quantity must be between 1 and ${deliverable} (currently allocated undelivered units).`,
      };
    }

    const nowIso = new Date().toISOString();
    setState((prev) => {
      const areaName = prev.areas.find((a) => a.id === req.areaId)?.name ?? req.areaId;
      const nextDelivered = req.deliveredQuantity + quantity;
      const nextStatus: RequestStatus =
        nextDelivered >= req.requestedQuantity
          ? 'Delivered'
          : req.allocatedQuantity >= req.requestedQuantity
          ? 'In Transit'
          : 'Partially Allocated';

      const delId = nextId(
        'DEL',
        prev.deliveries.map((d) => d.id)
      );

      return {
        ...prev,
        requests: prev.requests.map((r) =>
          r.id === requestId ? { ...r, deliveredQuantity: nextDelivered, status: nextStatus } : r
        ),
        resources: prev.resources.map((res) =>
          res.id === req.resourceId
            ? {
                ...res,
                quantityDelivered: res.quantityDelivered + quantity,
                lastUpdated: nowIso,
              }
            : res
        ),
        areas: prev.areas.map((area) =>
          area.id === req.areaId ? { ...area, lastAssistanceAt: nowIso } : area
        ),
        deliveries: [
          {
            id: delId,
            disasterId: req.disasterId,
            areaId: req.areaId,
            requestId: req.id,
            resourceId: req.resourceId,
            resourceName: req.resourceName,
            quantity,
            unit: req.unit,
            deliveredAt: nowIso,
            confirmedBy: confirmedBy.trim() || 'Field Logistics Officer',
            notes: notes.trim(),
          },
          ...prev.deliveries,
        ],
        activityLogs: appendLog(prev.activityLogs, {
          action: 'Delivery Confirmed',
          disasterId: req.disasterId,
          areaId: req.areaId,
          areaName,
          resourceName: req.resourceName,
          description: `Confirmed delivery of ${quantity.toLocaleString()} ${req.unit} of ${req.resourceName} to ${areaName} (${req.id}).`,
          actor: confirmedBy.trim() || 'Field Logistics Officer',
          category: 'delivery',
        }),
      };
    });

    pushToast({
      type: 'success',
      title: `Delivery Confirmed (${requestId})`,
      description: `${quantity.toLocaleString()} units recorded as delivered.`,
    });
    return { ok: true };
  };

  // --- Inventory ---
  const addResource = (
    input: Omit<
      ResourceItem,
      'id' | 'quantityReserved' | 'quantityAllocated' | 'quantityDelivered' | 'lastUpdated'
    >
  ) => {
    if (!input.name.trim() || input.quantityAvailable < 0) {
      return { ok: false, error: 'Resource name and non-negative quantity are required.' };
    }
    setState((prev) => {
      const id = nextId(
        'RES',
        prev.resources.map((r) => r.id)
      );
      const created: ResourceItem = {
        ...input,
        id,
        quantityReserved: 0,
        quantityAllocated: 0,
        quantityDelivered: 0,
        lastUpdated: new Date().toISOString(),
      };
      return {
        ...prev,
        resources: [created, ...prev.resources],
        activityLogs: appendLog(prev.activityLogs, {
          action: 'Inventory Item Added',
          resourceName: created.name,
          description: `Added ${created.quantityAvailable.toLocaleString()} ${created.unit} of ${created.name} at ${created.warehouseName}.`,
          actor: 'Warehouse Manager',
          category: 'inventory',
        }),
      };
    });
    pushToast({ type: 'success', title: 'Resource Added to Inventory' });
    return { ok: true };
  };

  const updateResource = (id: string, patch: Partial<ResourceItem>) => {
    setState((prev) => ({
      ...prev,
      resources: prev.resources.map((r) =>
        r.id === id ? { ...r, ...patch, lastUpdated: new Date().toISOString() } : r
      ),
    }));
    pushToast({ type: 'success', title: 'Resource Updated' });
  };

  const adjustResourceStock = (id: string, delta: number, reason: string) => {
    const res = state.resources.find((r) => r.id === id);
    if (!res) return { ok: false, error: 'Resource not found.' };
    const check = validateInventoryDelta(res.quantityAvailable, delta);
    if (!check.valid) {
      return { ok: false, error: check.error };
    }
    setState((prev) => ({
      ...prev,
      resources: prev.resources.map((r) =>
        r.id === id
          ? { ...r, quantityAvailable: check.nextValue, lastUpdated: new Date().toISOString() }
          : r
      ),
      activityLogs: appendLog(prev.activityLogs, {
        action: delta >= 0 ? 'Stock Replenished' : 'Stock Removed',
        resourceName: res.name,
        description: `${delta >= 0 ? '+' : ''}${delta.toLocaleString()} ${res.unit} for ${res.name} (${reason || 'Manual adjustment'}). New available: ${check.nextValue.toLocaleString()}.`,
        actor: 'Warehouse Manager',
        category: 'inventory',
      }),
    }));
    pushToast({
      type: delta >= 0 ? 'success' : 'info',
      title: `Stock Adjusted: ${res.name}`,
      description: `Available stock is now ${check.nextValue.toLocaleString()} ${res.unit}.`,
    });
    return { ok: true };
  };

  // --- Alternatives, Scenarios, Settings, Demo Mode ---
  const updateAlternativeStatus = (
    id: string,
    status: 'Approved' | 'Rejected' | 'Suggested'
  ) => {
    setState((prev) => {
      const target = prev.alternatives.find((a) => a.id === id);
      return {
        ...prev,
        alternatives: prev.alternatives.map((a) => (a.id === id ? { ...a, status } : a)),
        activityLogs: appendLog(prev.activityLogs, {
          action: `Alternative ${status}`,
          resourceName: target?.alternativeResourceName,
          description: `${target?.alternativeResourceName ?? id} marked ${status} as substitute for ${target?.requestedResourceName ?? 'item'}.`,
          actor: 'Coordinator Demo Lead',
          category: 'system',
        }),
      };
    });
    pushToast({ type: 'info', title: `Alternative Mapping ${status}` });
  };

  const saveScenario = (scenario: Omit<SavedScenario, 'id' | 'savedAt'>) => {
    setState((prev) => ({
      ...prev,
      savedScenarios: [
        {
          ...scenario,
          id: `SCEN-${Date.now()}`,
          savedAt: new Date().toISOString(),
        },
        ...prev.savedScenarios,
      ],
    }));
    pushToast({ type: 'success', title: 'What-If Scenario Saved Locally' });
  };

  const deleteScenario = (id: string) => {
    setState((prev) => ({
      ...prev,
      savedScenarios: prev.savedScenarios.filter((s) => s.id !== id),
    }));
  };

  const updateSettings = (patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
        thresholds: {
          ...prev.settings.thresholds,
          ...(patch.thresholds ?? {}),
        },
        weights: {
          ...prev.settings.weights,
          ...(patch.weights ?? {}),
        },
      },
    }));
    pushToast({ type: 'success', title: 'Settings Saved' });
  };

  const toggleDemoMode = (enabled: boolean) => {
    if (enabled) {
      setState((prev) => ({
        ...buildInitialDemoState(),
        settings: { ...prev.settings, demoMode: true },
      }));
      pushToast({
        type: 'info',
        title: 'Demo Mode Enabled',
        description: 'Loaded Operation Monsoon Shield demonstration scenario.',
      });
    } else {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, demoMode: false },
      }));
      pushToast({
        type: 'info',
        title: 'Demo Mode Banner Disabled',
        description: 'Operating in custom workspace mode while retaining current records.',
      });
    }
  };

  const resetDemoData = () => {
    setState((prev) => ({
      ...buildInitialDemoState(),
      settings: { ...prev.settings, demoMode: true },
    }));
    setSelectedAreaId(null);
    pushToast({
      type: 'success',
      title: 'Demo Scenario Restored',
      description: 'All operational data reset to initial Operation Monsoon Shield baseline.',
    });
  };

  const clearOperationalData = () => {
    setState((prev) => ({
      disasters: [],
      activeDisasterId: '',
      areas: [],
      requests: [],
      resources: [],
      warehouses: DEMO_WAREHOUSES,
      allocations: [],
      deliveries: [],
      activityLogs: [
        {
          id: `LOG-${Date.now()}`,
          timestamp: new Date().toISOString(),
          action: 'Workspace Cleared',
          description: 'Cleared demonstration records for clean manual entry.',
          actor: 'Coordinator Demo Lead',
          category: 'system',
        },
      ],
      alternatives: DEMO_ALTERNATIVES.map((a) => ({ ...a, status: 'Suggested' })),
      savedScenarios: [],
      settings: { ...prev.settings, demoMode: false },
    }));
    setSelectedAreaId(null);
    pushToast({ type: 'warning', title: 'Workspace Cleared' });
  };

  return (
    <FairReliefContext.Provider
      value={{
        currentPage,
        setCurrentPage,
        selectedAreaId,
        setSelectedAreaId,
        openAreaDetail,
        globalSearch,
        setGlobalSearch,
        toasts,
        pushToast,
        dismissToast,
        disasters: state.disasters,
        activeDisasterId: state.activeDisasterId,
        activeDisaster,
        setActiveDisasterId,
        areas: state.areas,
        activeDisasterAreas,
        requests: state.requests,
        activeDisasterRequests,
        resources: state.resources,
        warehouses: state.warehouses,
        allocations: state.allocations,
        deliveries: state.deliveries,
        activityLogs: state.activityLogs,
        alternatives: state.alternatives,
        savedScenarios: state.savedScenarios,
        settings: state.settings,
        areaPriorities,
        reliefGaps,
        operationalAlerts,
        createDisaster,
        updateDisaster,
        setDisasterStatus,
        createArea,
        updateArea,
        createRequest,
        updatePendingRequest,
        reviewRequest,
        confirmAllocations,
        dispatchRequest,
        confirmDelivery,
        addResource,
        updateResource,
        adjustResourceStock,
        updateAlternativeStatus,
        saveScenario,
        deleteScenario,
        updateSettings,
        toggleDemoMode,
        resetDemoData,
        clearOperationalData,
      }}
    >
      {children}
    </FairReliefContext.Provider>
  );
};

export function useFairRelief(): FairReliefContextValue {
  const ctx = useContext(FairReliefContext);
  if (!ctx) {
    throw new Error('useFairRelief must be used inside FairReliefProvider');
  }
  return ctx;
}
