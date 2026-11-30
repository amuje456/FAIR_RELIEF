import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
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
  clamp,
  computeRecommendedActions,
  detectReliefGaps,
  generateOperationalAlerts,
  normalizeSettingsThresholds,
  scorePendingRequests,
  validateInventoryDelta,
} from '../engine/calculations';
import { canPerform, getRoleLabel, isRouteAllowed, type PermissionAction } from '../auth/permissions';
import { useAuth } from './AuthContext';
import {
  clearAuthenticatedWorkspaceRecords,
  commitWorkspaceMutations,
  deleteSingleWorkspaceRecord,
  seedAuthenticatedWorkspace,
  subscribeWorkspaceRecords,
  type BatchRecordMutation,
  type WorkspaceSettingsPayload,
} from '../services/firestoreWorkspace';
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
  PredictiveRequestUrgency,
  PriorityResult,
  RecommendedActionItem,
  ReliefGapItem,
  ReliefRequest,
  RequestStatus,
  ResourceItem,
  ResourceWarehouse,
  SavedScenario,
} from '../types/fairrelief';

const DEMO_STORAGE_KEY = 'fairrelief_demo_state_v1';
const THEME_STORAGE_KEY = 'fairrelief_ui_theme_v1';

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
  acknowledgedIds: string[];
  settings: AppSettings;
}

function loadThemePreference(): 'dark' | 'light' {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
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
    acknowledgedIds: [],
    settings: { ...DEFAULT_SETTINGS, demoMode: true, theme: loadThemePreference() },
  };
}

function buildEmptyAuthState(): PersistedState {
  return {
    disasters: [],
    activeDisasterId: '',
    areas: [],
    requests: [],
    resources: [],
    warehouses: DEMO_WAREHOUSES,
    allocations: [],
    deliveries: [],
    activityLogs: [],
    alternatives: DEMO_ALTERNATIVES.map((a) => ({ ...a, status: 'Suggested' })),
    savedScenarios: [],
    acknowledgedIds: [],
    settings: { ...DEFAULT_SETTINGS, demoMode: false, theme: loadThemePreference() },
  };
}

function loadDemoStateFromStorage(): PersistedState {
  try {
    const raw =
      localStorage.getItem(DEMO_STORAGE_KEY) ??
      localStorage.getItem('fairrelief_operational_state_v1');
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
        demoMode: true,
        theme: loadThemePreference(),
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
  focusedRequestId: string | null;
  setFocusedRequestId: (requestId: string | null) => void;
  requestsTab: 'queue' | 'tracking';
  setRequestsTab: (tab: 'queue' | 'tracking') => void;
  openRequestDetail: (requestId: string) => void;
  openDeliveryTracking: (requestId?: string) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Permissions & Workspace Sync status
  can: (action: PermissionAction) => boolean;
  workspaceLoading: boolean;
  workspaceInitialized: boolean;
  initializeAuthenticatedWorkspace: () => Promise<{ ok: boolean; error?: string }>;

  // Guided Tour state
  tourOpen: boolean;
  tourStep: number;
  startTour: () => void;
  setTourStep: (step: number) => void;
  closeTour: () => void;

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
  acknowledgedIds: string[];
  settings: AppSettings;

  // Derived intelligence for active disaster
  areaPriorities: Map<string, PriorityResult>;
  predictiveRequestMap: Map<string, PredictiveRequestUrgency>;
  pendingPredictiveQueue: PredictiveRequestUrgency[];
  reliefGaps: ReliefGapItem[];
  operationalAlerts: OperationalAlert[];
  recommendedActions: RecommendedActionItem[];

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
    patch: Partial<
      Pick<
        ReliefRequest,
        'requestedQuantity' | 'urgency' | 'description' | 'resourceId' | 'resourceName' | 'category' | 'unit'
      >
    >
  ) => { ok: boolean; error?: string };
  reviewRequest: (
    id: string,
    decision: 'Under Review' | 'Approved' | 'Rejected',
    approvedQty?: number
  ) => void;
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
    input: Omit<
      ResourceItem,
      'id' | 'quantityReserved' | 'quantityAllocated' | 'quantityDelivered' | 'lastUpdated'
    >
  ) => { ok: boolean; error?: string };
  updateResource: (id: string, patch: Partial<ResourceItem>) => void;
  adjustResourceStock: (id: string, delta: number, reason: string) => { ok: boolean; error?: string };
  deleteResource: (id: string) => { ok: boolean; error?: string };

  toggleAcknowledgeItem: (id: string) => void;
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
  const {
    appMode,
    firebaseUser,
    userProfile,
    requestedRoutePage,
    syncActivePageHash,
    enterDemoMode,
  } = useAuth();

  const [demoState, setDemoState] = useState<PersistedState>(() => loadDemoStateFromStorage());
  const [authState, setAuthState] = useState<PersistedState>(() => buildEmptyAuthState());
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceInitialized, setWorkspaceInitialized] = useState(false);
  const recordIdsRef = useRef<Set<string>>(new Set());

  const [uiTheme, setUiTheme] = useState<'dark' | 'light'>(() => loadThemePreference());
  const [currentPage, setCurrentPageState] = useState<PageId>('overview');
  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);
  const [focusedRequestId, setFocusedRequestId] = useState<string | null>(null);
  const [requestsTab, setRequestsTab] = useState<'queue' | 'tracking'>('queue');
  const [globalSearch, setGlobalSearch] = useState('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);

  const isAuthMode = appMode === 'authenticated' && Boolean(firebaseUser);
  const state = isAuthMode ? authState : demoState;

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const can = useCallback(
    (action: PermissionAction) =>
      canPerform(userProfile?.role, appMode, action, userProfile?.accountStatus ?? 'Active'),
    [userProfile?.role, userProfile?.accountStatus, appMode]
  );

  const requirePermission = useCallback(
    (action: PermissionAction, label: string): { ok: boolean; error?: string } => {
      if (can(action)) return { ok: true };
      const msg = `Permission denied: your role (${
        userProfile ? getRoleLabel(userProfile.role) : 'Guest'
      }) cannot ${label}.`;
      pushToast({
        type: 'error',
        title: 'Action Restricted by RBAC',
        description: msg,
      });
      return { ok: false, error: msg };
    },
    [can, userProfile, pushToast]
  );

  const actorLabel = useMemo(() => {
    if (!isAuthMode) return 'Demo Coordinator';
    if (!userProfile) return 'Authenticated User';
    return `${userProfile.fullName} (${getRoleLabel(userProfile.role)})`;
  }, [isAuthMode, userProfile]);

  // Persist isolated Demo Mode state ONLY to localStorage (never touches authenticated data)
  useEffect(() => {
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(demoState));
    } catch {
      // Ignore storage quota issues
    }
  }, [demoState]);

  // Persist theme locally and apply class to document root
  useEffect(() => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, uiTheme);
    } catch {
      // Ignore
    }
    const root = document.documentElement;
    if (uiTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [uiTheme]);

  // Sync current page with AuthContext route guard
  useEffect(() => {
    if (appMode === 'authenticated' || appMode === 'demo') {
      if (isRouteAllowed(requestedRoutePage, userProfile?.role, appMode)) {
        setCurrentPageState(requestedRoutePage);
      } else {
        setCurrentPageState('overview');
      }
    }
  }, [requestedRoutePage, appMode, userProfile?.role]);

  const setCurrentPage = useCallback(
    (page: PageId) => {
      if (!isRouteAllowed(page, userProfile?.role, appMode)) {
        pushToast({
          type: 'error',
          title: 'Access Restricted',
          description: 'Your current role or mode does not permit opening that page.',
        });
        return;
      }
      setCurrentPageState(page);
      syncActivePageHash(page);
    },
    [userProfile?.role, appMode, pushToast, syncActivePageHash]
  );

  // Subscribe to Firestore operational workspace ONLY when authenticated
  useEffect(() => {
    if (!isAuthMode || !firebaseUser) {
      setWorkspaceLoading(false);
      setWorkspaceInitialized(false);
      setAuthState(buildEmptyAuthState());
      recordIdsRef.current = new Set();
      return;
    }

    setWorkspaceLoading(true);
    const unsub = subscribeWorkspaceRecords(
      (snap) => {
        recordIdsRef.current = snap.recordIds;
        const hasRecords = snap.recordIds.size > 0;
        setWorkspaceInitialized(hasRecords);
        setWorkspaceLoading(false);

        setAuthState((prev) => {
          const nextSettings: AppSettings = snap.settingsDoc
            ? {
                ...DEFAULT_SETTINGS,
                ...snap.settingsDoc,
                demoMode: false,
                theme: uiTheme,
                thresholds: {
                  ...DEFAULT_SETTINGS.thresholds,
                  ...(snap.settingsDoc.thresholds ?? {}),
                },
                weights: {
                  ...DEFAULT_SETTINGS.weights,
                  ...(snap.settingsDoc.weights ?? {}),
                },
              }
            : { ...prev.settings, demoMode: false, theme: uiTheme };

          const candidateActiveDisasterId =
            snap.settingsDoc?.activeDisasterId &&
            snap.disasters.some((d) => d.id === snap.settingsDoc?.activeDisasterId)
              ? snap.settingsDoc.activeDisasterId
              : prev.activeDisasterId && snap.disasters.some((d) => d.id === prev.activeDisasterId)
              ? prev.activeDisasterId
              : snap.disasters[0]?.id ?? '';

          return {
            disasters: snap.disasters,
            activeDisasterId: candidateActiveDisasterId,
            areas: snap.areas,
            requests: snap.requests,
            resources: snap.resources,
            warehouses: snap.warehouses.length > 0 ? snap.warehouses : DEMO_WAREHOUSES,
            allocations: snap.allocations,
            deliveries: snap.deliveries,
            activityLogs: snap.activityLogs,
            alternatives:
              snap.alternatives.length > 0
                ? snap.alternatives
                : DEMO_ALTERNATIVES.map((a) => ({ ...a, status: 'Suggested' })),
            savedScenarios: snap.savedScenarios,
            acknowledgedIds: snap.settingsDoc?.acknowledgedIds ?? prev.acknowledgedIds,
            settings: nextSettings,
          };
        });
      },
      (err) => {
        setWorkspaceLoading(false);
        console.error('Workspace subscription error:', err);
      }
    );

    return () => unsub();
  }, [isAuthMode, firebaseUser, uiTheme]);

  const syncBatch = useCallback(
    (mutations: BatchRecordMutation[]) => {
      if (!isAuthMode || !firebaseUser) return;
      void commitWorkspaceMutations(firebaseUser.uid, mutations, recordIdsRef.current).catch(
        (err) => {
          pushToast({
            type: 'error',
            title: 'Cloud Sync Failed',
            description:
              err instanceof Error ? err.message : 'Unable to save operational changes to Firestore.',
          });
        }
      );
    },
    [isAuthMode, firebaseUser, pushToast]
  );

  const initializeAuthenticatedWorkspace = useCallback(async () => {
    const check = requirePermission('manage_disasters', 'initialize operational baseline data');
    if (!check.ok || !firebaseUser) {
      return { ok: false, error: check.error ?? 'Not authenticated.' };
    }
    try {
      await seedAuthenticatedWorkspace(firebaseUser.uid, actorLabel, recordIdsRef.current);
      pushToast({
        type: 'success',
        title: 'Authenticated Workspace Initialized',
        description: 'Operational baseline records synced securely to Firestore.',
      });
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to initialize Firestore workspace.';
      pushToast({ type: 'error', title: 'Initialization Failed', description: msg });
      return { ok: false, error: msg };
    }
  }, [requirePermission, firebaseUser, actorLabel, pushToast]);

  const setActiveState = useCallback(
    (updater: (prev: PersistedState) => PersistedState) => {
      if (isAuthMode) {
        setAuthState(updater);
      } else {
        setDemoState(updater);
      }
    },
    [isAuthMode]
  );

  const appendLog = (
    prevLogs: ActivityLogEntry[],
    entry: Omit<ActivityLogEntry, 'id' | 'timestamp'>
  ): { nextLogs: ActivityLogEntry[]; createdLog: ActivityLogEntry } => {
    const newEntry: ActivityLogEntry = {
      ...entry,
      id: `LOG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
    };
    return { nextLogs: [newEntry, ...prevLogs].slice(0, 100), createdLog: newEntry };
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

  const scoredActiveRequests = useMemo(
    () =>
      scorePendingRequests(
        state.activeDisasterId,
        state.areas,
        state.requests,
        activeDisaster,
        state.settings,
        DEMO_REFERENCE_TIME
      ),
    [state.activeDisasterId, state.areas, state.requests, activeDisaster, state.settings]
  );

  const predictiveRequestMap = useMemo(() => {
    const map = new Map<string, PredictiveRequestUrgency>();
    for (const item of scoredActiveRequests) {
      map.set(item.requestId, item);
    }
    return map;
  }, [scoredActiveRequests]);

  const pendingPredictiveQueue = useMemo(() => {
    const reqById = new Map(activeDisasterRequests.map((r) => [r.id, r]));
    return scoredActiveRequests.filter((item) => {
      const req = reqById.get(item.requestId);
      return (
        req &&
        (req.status === 'Pending' ||
          req.status === 'Under Review' ||
          req.status === 'Approved' ||
          req.status === 'Partially Allocated') &&
        item.unallocatedQuantity > 0
      );
    });
  }, [scoredActiveRequests, activeDisasterRequests]);

  const reliefGaps = useMemo(
    () =>
      detectReliefGaps(
        state.activeDisasterId,
        state.areas,
        state.requests,
        state.settings,
        DEMO_REFERENCE_TIME,
        state.resources
      ),
    [state.activeDisasterId, state.areas, state.requests, state.settings, state.resources]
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

  const recommendedActions = useMemo(
    () =>
      computeRecommendedActions(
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

  const openRequestDetail = (requestId: string) => {
    setFocusedRequestId(requestId);
    setRequestsTab('queue');
    setCurrentPage('requests');
  };

  const openDeliveryTracking = (requestId?: string) => {
    setFocusedRequestId(requestId ?? null);
    setRequestsTab('tracking');
    setCurrentPage('requests');
  };

  const startTour = () => {
    setTourStep(0);
    setTourOpen(true);
    setCurrentPage('overview');
  };

  const closeTour = () => {
    setTourOpen(false);
  };

  const setActiveDisasterId = (id: string) => {
    setActiveState((prev) => ({ ...prev, activeDisasterId: id }));
    setSelectedAreaId(null);
    setFocusedRequestId(null);
  };

  // --- Disasters ---
  const createDisaster = (input: Omit<Disaster, 'id'>) => {
    const perm = requirePermission('manage_disasters', 'create disaster operations');
    if (!perm.ok) return perm;

    if (!input.name.trim() || !input.location.trim()) {
      return { ok: false, error: 'Disaster name and location are required.' };
    }
    const id = nextId(
      'DIS',
      state.disasters.map((d) => d.id)
    );
    const created: Disaster = { ...input, id };
    const { nextLogs, createdLog } = appendLog(state.activityLogs, {
      action: 'Disaster Created',
      disasterId: created.id,
      description: `Registered ${created.type} operation "${created.name}".`,
      actor: actorLabel,
      category: 'disaster',
    });

    setActiveState((prev) => ({
      ...prev,
      disasters: [created, ...prev.disasters],
      activeDisasterId: created.status === 'Active' ? created.id : prev.activeDisasterId || created.id,
      activityLogs: nextLogs,
    }));

    syncBatch([
      { id: created.id, entityType: 'disaster', payload: created, isExisting: false },
      { id: createdLog.id, entityType: 'activityLog', payload: createdLog, isExisting: false },
    ]);

    pushToast({ type: 'success', title: 'Disaster Operation Added', description: input.name });
    return { ok: true };
  };

  const updateDisaster = (id: string, patch: Partial<Disaster>) => {
    if (!requirePermission('manage_disasters', 'edit disaster operations').ok) return;
    const target = state.disasters.find((d) => d.id === id);
    if (!target) return;
    const updated: Disaster = { ...target, ...patch };
    const { nextLogs, createdLog } = appendLog(state.activityLogs, {
      action: 'Disaster Updated',
      disasterId: id,
      description: `Updated operational details for ${patch.name ?? id}.`,
      actor: actorLabel,
      category: 'disaster',
    });

    setActiveState((prev) => {
      const nextDisasters = prev.disasters.map((d) => (d.id === id ? updated : d));
      const shouldActivate =
        patch.status === 'Active' &&
        (!prev.activeDisasterId || !nextDisasters.some((d) => d.id === prev.activeDisasterId));
      return {
        ...prev,
        disasters: nextDisasters,
        activeDisasterId: shouldActivate ? id : prev.activeDisasterId,
        activityLogs: nextLogs,
      };
    });

    syncBatch([
      { id: updated.id, entityType: 'disaster', payload: updated },
      { id: createdLog.id, entityType: 'activityLog', payload: createdLog, isExisting: false },
    ]);
    pushToast({ type: 'success', title: 'Disaster Updated' });
  };

  const setDisasterStatus = (id: string, status: DisasterStatus) => {
    const actionNeeded: PermissionAction =
      status === 'Closed' ? 'manage_disasters' : 'manage_disasters';
    if (!requirePermission(actionNeeded, 'change disaster operation status').ok) return;
    const target = state.disasters.find((d) => d.id === id);
    if (!target) return;
    const updated: Disaster = { ...target, status };
    const { nextLogs, createdLog } = appendLog(state.activityLogs, {
      action: `Disaster Marked ${status}`,
      disasterId: id,
      description: `${target.name} status changed to ${status}.`,
      actor: actorLabel,
      category: 'disaster',
    });

    setActiveState((prev) => ({
      ...prev,
      disasters: prev.disasters.map((d) => (d.id === id ? updated : d)),
      activeDisasterId: status === 'Active' ? id : prev.activeDisasterId,
      activityLogs: nextLogs,
    }));

    syncBatch([
      { id: updated.id, entityType: 'disaster', payload: updated },
      { id: createdLog.id, entityType: 'activityLog', payload: createdLog, isExisting: false },
    ]);
    pushToast({ type: 'info', title: `Operation Status: ${status}` });
  };

  // --- Areas ---
  const createArea = (input: Omit<AffectedArea, 'id'>) => {
    const perm = requirePermission('manage_areas', 'register affected areas');
    if (!perm.ok) return perm;

    if (!input.disasterId || !state.disasters.some((d) => d.id === input.disasterId)) {
      return { ok: false, error: 'Create or select an active disaster before adding an area.' };
    }
    if (!input.name.trim()) {
      return { ok: false, error: 'Area name is required.' };
    }
    if (
      !Number.isFinite(input.population) ||
      !Number.isFinite(input.affectedPopulation) ||
      input.population <= 0 ||
      input.affectedPopulation < 0 ||
      input.affectedPopulation > input.population
    ) {
      return {
        ok: false,
        error: 'Affected population must be between 0 and total population.',
      };
    }

    const id = nextId(
      'AREA',
      state.areas.map((a) => a.id)
    );
    const created: AffectedArea = { ...input, id };
    const { nextLogs, createdLog } = appendLog(state.activityLogs, {
      action: 'Affected Area Added',
      disasterId: created.disasterId,
      areaId: created.id,
      areaName: created.name,
      description: `Added affected area ${created.name} (${created.affectedPopulation.toLocaleString()} affected).`,
      actor: actorLabel,
      category: 'area',
    });

    setActiveState((prev) => ({
      ...prev,
      areas: [created, ...prev.areas],
      activityLogs: nextLogs,
    }));

    syncBatch([
      { id: created.id, entityType: 'area', payload: created, isExisting: false },
      { id: createdLog.id, entityType: 'activityLog', payload: createdLog, isExisting: false },
    ]);
    pushToast({ type: 'success', title: 'Affected Area Registered', description: input.name });
    return { ok: true };
  };

  const updateArea = (id: string, patch: Partial<AffectedArea>) => {
    if (!requirePermission('manage_areas', 'update area assessments').ok) return;
    const target = state.areas.find((a) => a.id === id);
    if (!target) return;
    const updated: AffectedArea = { ...target, ...patch };
    const { nextLogs, createdLog } = appendLog(state.activityLogs, {
      action: 'Area Priority Updated',
      disasterId: updated.disasterId,
      areaId: id,
      areaName: updated.name,
      description: `Updated severity/shortage parameters for ${updated.name}.`,
      actor: actorLabel,
      category: 'area',
    });

    setActiveState((prev) => ({
      ...prev,
      areas: prev.areas.map((a) => (a.id === id ? updated : a)),
      activityLogs: nextLogs,
    }));

    syncBatch([
      { id: updated.id, entityType: 'area', payload: updated },
      { id: createdLog.id, entityType: 'activityLog', payload: createdLog, isExisting: false },
    ]);
    pushToast({ type: 'success', title: 'Area Assessment Updated' });
  };

  // --- Requests ---
  const createRequest = (
    input: Omit<
      ReliefRequest,
      'id' | 'approvedQuantity' | 'allocatedQuantity' | 'deliveredQuantity' | 'status' | 'requestedAt'
    >
  ) => {
    const perm = requirePermission('submit_requests', 'submit relief requests');
    if (!perm.ok) return perm;

    if (!input.disasterId || !state.disasters.some((d) => d.id === input.disasterId)) {
      return { ok: false, error: 'Create or select an active disaster before submitting requests.' };
    }
    if (
      !input.areaId ||
      !input.resourceId ||
      !Number.isFinite(input.requestedQuantity) ||
      input.requestedQuantity <= 0
    ) {
      return { ok: false, error: 'Select an affected area, resource, and positive quantity.' };
    }

    const id = nextId(
      'REQ',
      state.requests.map((r) => r.id)
    );
    const areaName = state.areas.find((a) => a.id === input.areaId)?.name ?? input.areaId;
    const created: ReliefRequest = {
      ...input,
      id,
      approvedQuantity: 0,
      allocatedQuantity: 0,
      deliveredQuantity: 0,
      requestedAt: new Date().toISOString(),
      status: 'Pending',
    };
    const { nextLogs, createdLog } = appendLog(state.activityLogs, {
      action: 'Request Submitted',
      disasterId: created.disasterId,
      areaId: created.areaId,
      areaName,
      resourceName: created.resourceName,
      description: `Submitted ${created.id} for ${created.requestedQuantity.toLocaleString()} ${created.unit} of ${created.resourceName}.`,
      actor: actorLabel,
      category: 'request',
    });

    setActiveState((prev) => ({
      ...prev,
      requests: [created, ...prev.requests],
      activityLogs: nextLogs,
    }));

    syncBatch([
      { id: created.id, entityType: 'request', payload: created, isExisting: false },
      { id: createdLog.id, entityType: 'activityLog', payload: createdLog, isExisting: false },
    ]);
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
    const perm = requirePermission('submit_requests', 'edit pending relief requests');
    if (!perm.ok) return perm;

    const req = state.requests.find((r) => r.id === id);
    if (!req) return { ok: false, error: 'Request not found.' };
    if (req.status !== 'Pending' && req.status !== 'Under Review') {
      return { ok: false, error: 'Only Pending or Under Review requests can be edited.' };
    }
    if (patch.requestedQuantity !== undefined && patch.requestedQuantity <= 0) {
      return { ok: false, error: 'Requested quantity must be positive.' };
    }

    const updated: ReliefRequest = { ...req, ...patch };
    const { nextLogs, createdLog } = appendLog(state.activityLogs, {
      action: 'Request Updated',
      disasterId: req.disasterId,
      areaId: req.areaId,
      areaName: state.areas.find((a) => a.id === req.areaId)?.name,
      resourceName: patch.resourceName ?? req.resourceName,
      description: `Updated pending request ${id}.`,
      actor: actorLabel,
      category: 'request',
    });

    setActiveState((prev) => ({
      ...prev,
      requests: prev.requests.map((r) => (r.id === id ? updated : r)),
      activityLogs: nextLogs,
    }));

    syncBatch([
      { id: updated.id, entityType: 'request', payload: updated },
      { id: createdLog.id, entityType: 'activityLog', payload: createdLog, isExisting: false },
    ]);
    pushToast({ type: 'success', title: `Request ${id} Updated` });
    return { ok: true };
  };

  const reviewRequest = (
    id: string,
    decision: 'Under Review' | 'Approved' | 'Rejected',
    approvedQty?: number
  ) => {
    if (!requirePermission('review_approve_requests', 'approve or reject relief requests').ok) {
      return;
    }
    const target = state.requests.find((r) => r.id === id);
    if (!target) return;

    const areaName = state.areas.find((a) => a.id === target.areaId)?.name ?? target.areaId;
    const nextApproved =
      decision === 'Approved'
        ? Math.max(
            target.allocatedQuantity,
            Math.min(target.requestedQuantity, approvedQty ?? target.requestedQuantity)
          )
        : decision === 'Rejected'
        ? 0
        : target.approvedQuantity;
    const updated: ReliefRequest = { ...target, status: decision, approvedQuantity: nextApproved };

    const { nextLogs, createdLog } = appendLog(state.activityLogs, {
      action: `Request ${decision}`,
      disasterId: target.disasterId,
      areaId: target.areaId,
      areaName,
      resourceName: target.resourceName,
      description: `${id} marked ${decision}${decision === 'Approved' ? ` (${nextApproved.toLocaleString()} ${target.unit})` : ''}.`,
      actor: actorLabel,
      category: 'request',
    });

    setActiveState((prev) => ({
      ...prev,
      requests: prev.requests.map((r) => (r.id === id ? updated : r)),
      activityLogs: nextLogs,
    }));

    syncBatch([
      { id: updated.id, entityType: 'request', payload: updated },
      { id: createdLog.id, entityType: 'activityLog', payload: createdLog, isExisting: false },
    ]);
    pushToast({
      type: decision === 'Rejected' ? 'warning' : 'success',
      title: `Request ${id} ${decision}`,
    });
  };

  const confirmAllocations = (
    items: AllocationConfirmInput[],
    strategyUsed: AllocationStrategy | 'Manual'
  ) => {
    const perm = requirePermission('approve_allocations', 'confirm resource allocations');
    if (!perm.ok) return { ...perm, count: 0 };

    const positiveItems = items.filter(
      (i) => Number.isFinite(i.quantity) && Math.round(i.quantity) > 0
    );
    if (positiveItems.length === 0) {
      return { ok: false, error: 'No positive allocation quantities specified.', count: 0 };
    }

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

    let nextResources = [...state.resources];
    let nextRequests = [...state.requests];
    let nextAllocations = [...state.allocations];
    let nextLogs = [...state.activityLogs];
    const nowIso = new Date().toISOString();
    const mutations: BatchRecordMutation[] = [];

    for (const item of positiveItems) {
      const req = nextRequests.find((r) => r.id === item.requestId)!;
      const res = nextResources.find((r) => r.id === item.resourceId)!;
      const areaName = state.areas.find((a) => a.id === req.areaId)?.name ?? req.areaId;

      const updatedRes: ResourceItem = {
        ...res,
        quantityAvailable: res.quantityAvailable - item.quantity,
        quantityAllocated: res.quantityAllocated + item.quantity,
        lastUpdated: nowIso,
      };
      nextResources = nextResources.map((r) => (r.id === res.id ? updatedRes : r));
      mutations.push({ id: updatedRes.id, entityType: 'resource', payload: updatedRes });

      const nextAllocatedQty = req.allocatedQuantity + item.quantity;
      const nextStatus: RequestStatus =
        nextAllocatedQty >= req.requestedQuantity ? 'Allocated' : 'Partially Allocated';
      const updatedReq: ReliefRequest = {
        ...req,
        approvedQuantity: Math.max(req.approvedQuantity, nextAllocatedQty),
        allocatedQuantity: nextAllocatedQty,
        status: nextStatus,
      };
      nextRequests = nextRequests.map((r) => (r.id === req.id ? updatedReq : r));
      mutations.push({ id: updatedReq.id, entityType: 'request', payload: updatedReq });

      const allocId = nextId(
        'ALLOC',
        nextAllocations.map((a) => a.id)
      );
      const newAlloc: AllocationRecord = {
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
        allocatedBy: actorLabel,
      };
      nextAllocations = [newAlloc, ...nextAllocations];
      mutations.push({ id: newAlloc.id, entityType: 'allocation', payload: newAlloc, isExisting: false });

      const logRes = appendLog(nextLogs, {
        action: 'Resource Allocated',
        disasterId: req.disasterId,
        areaId: req.areaId,
        areaName,
        resourceName: res.name,
        description: `Allocated ${item.quantity.toLocaleString()} ${res.unit} of ${res.name} to ${areaName} (${req.id}).`,
        actor: actorLabel,
        category: 'allocation',
      });
      nextLogs = logRes.nextLogs;
      mutations.push({
        id: logRes.createdLog.id,
        entityType: 'activityLog',
        payload: logRes.createdLog,
        isExisting: false,
      });
    }

    setActiveState((prev) => ({
      ...prev,
      resources: nextResources,
      requests: nextRequests,
      allocations: nextAllocations,
      activityLogs: nextLogs,
    }));

    syncBatch(mutations);

    pushToast({
      type: 'success',
      title: `Confirmed ${positiveItems.length} Allocation${positiveItems.length > 1 ? 's' : ''}`,
      description: 'Inventory and relief request states updated.',
    });
    return { ok: true, count: positiveItems.length };
  };

  const dispatchRequest = (requestId: string) => {
    const perm = requirePermission('dispatch_and_deliver', 'dispatch relief convoys');
    if (!perm.ok) return perm;

    const req = state.requests.find((r) => r.id === requestId);
    if (!req) return { ok: false, error: 'Request not found.' };
    if (req.allocatedQuantity <= req.deliveredQuantity) {
      return { ok: false, error: 'Allocate resources before marking as In Transit.' };
    }
    const areaName = state.areas.find((a) => a.id === req.areaId)?.name ?? req.areaId;
    const updatedReq: ReliefRequest = { ...req, status: 'In Transit' };
    const { nextLogs, createdLog } = appendLog(state.activityLogs, {
      action: 'Convoy Dispatched',
      disasterId: req.disasterId,
      areaId: req.areaId,
      areaName,
      resourceName: req.resourceName,
      description: `Dispatched ${req.allocatedQuantity - req.deliveredQuantity} ${req.unit} for ${req.id} to ${areaName}.`,
      actor: actorLabel,
      category: 'delivery',
    });

    setActiveState((prev) => ({
      ...prev,
      requests: prev.requests.map((r) => (r.id === requestId ? updatedReq : r)),
      activityLogs: nextLogs,
    }));

    syncBatch([
      { id: updatedReq.id, entityType: 'request', payload: updatedReq },
      { id: createdLog.id, entityType: 'activityLog', payload: createdLog, isExisting: false },
    ]);
    pushToast({ type: 'info', title: `${requestId} Dispatched (In Transit)` });
    return { ok: true };
  };

  const confirmDelivery = (
    requestId: string,
    quantity: number,
    confirmedBy: string,
    notes: string
  ) => {
    const perm = requirePermission('dispatch_and_deliver', 'confirm deliveries');
    if (!perm.ok) return perm;

    const req = state.requests.find((r) => r.id === requestId);
    if (!req) return { ok: false, error: 'Request not found.' };
    const deliverable = Math.max(0, req.allocatedQuantity - req.deliveredQuantity);
    if (deliverable <= 0) {
      return {
        ok: false,
        error: 'Cannot confirm delivery before resources are allocated to this request.',
      };
    }
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > deliverable) {
      return {
        ok: false,
        error: `Delivery quantity must be between 1 and ${deliverable} (currently allocated undelivered units).`,
      };
    }

    const nowIso = new Date().toISOString();
    const areaName = state.areas.find((a) => a.id === req.areaId)?.name ?? req.areaId;
    const nextDelivered = req.deliveredQuantity + quantity;
    const nextStatus: RequestStatus =
      nextDelivered >= req.requestedQuantity
        ? 'Delivered'
        : req.allocatedQuantity >= req.requestedQuantity
        ? 'In Transit'
        : 'Partially Allocated';

    const delId = nextId(
      'DEL',
      state.deliveries.map((d) => d.id)
    );
    const updatedReq: ReliefRequest = {
      ...req,
      deliveredQuantity: nextDelivered,
      status: nextStatus,
    };
    const targetRes = state.resources.find((res) => res.id === req.resourceId);
    const updatedRes = targetRes
      ? {
          ...targetRes,
          quantityDelivered: targetRes.quantityDelivered + quantity,
          lastUpdated: nowIso,
        }
      : null;
    const targetArea = state.areas.find((a) => a.id === req.areaId);
    const updatedArea = targetArea ? { ...targetArea, lastAssistanceAt: nowIso } : null;

    const newDelivery: DeliveryRecord = {
      id: delId,
      disasterId: req.disasterId,
      areaId: req.areaId,
      requestId: req.id,
      resourceId: req.resourceId,
      resourceName: req.resourceName,
      quantity,
      unit: req.unit,
      deliveredAt: nowIso,
      confirmedBy: confirmedBy.trim() || actorLabel,
      notes: notes.trim(),
    };

    const { nextLogs, createdLog } = appendLog(state.activityLogs, {
      action: 'Delivery Confirmed',
      disasterId: req.disasterId,
      areaId: req.areaId,
      areaName,
      resourceName: req.resourceName,
      description: `Confirmed delivery of ${quantity.toLocaleString()} ${req.unit} of ${req.resourceName} to ${areaName} (${req.id}).`,
      actor: confirmedBy.trim() || actorLabel,
      category: 'delivery',
    });

    setActiveState((prev) => ({
      ...prev,
      requests: prev.requests.map((r) => (r.id === requestId ? updatedReq : r)),
      resources: updatedRes
        ? prev.resources.map((res) => (res.id === req.resourceId ? updatedRes : res))
        : prev.resources,
      areas: updatedArea
        ? prev.areas.map((area) => (area.id === req.areaId ? updatedArea : area))
        : prev.areas,
      deliveries: [newDelivery, ...prev.deliveries],
      activityLogs: nextLogs,
    }));

    const mutations: BatchRecordMutation[] = [
      { id: updatedReq.id, entityType: 'request', payload: updatedReq },
      { id: newDelivery.id, entityType: 'delivery', payload: newDelivery, isExisting: false },
      { id: createdLog.id, entityType: 'activityLog', payload: createdLog, isExisting: false },
    ];
    if (updatedRes) {
      mutations.push({ id: updatedRes.id, entityType: 'resource', payload: updatedRes });
    }
    if (updatedArea) {
      mutations.push({ id: updatedArea.id, entityType: 'area', payload: updatedArea });
    }
    syncBatch(mutations);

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
    const perm = requirePermission('manage_inventory', 'add inventory items');
    if (!perm.ok) return perm;

    if (!input.name.trim() || input.quantityAvailable < 0) {
      return { ok: false, error: 'Resource name and non-negative quantity are required.' };
    }
    const id = nextId(
      'RES',
      state.resources.map((r) => r.id)
    );
    const created: ResourceItem = {
      ...input,
      id,
      quantityReserved: 0,
      quantityAllocated: 0,
      quantityDelivered: 0,
      lastUpdated: new Date().toISOString(),
    };
    const { nextLogs, createdLog } = appendLog(state.activityLogs, {
      action: 'Inventory Item Added',
      resourceName: created.name,
      description: `Added ${created.quantityAvailable.toLocaleString()} ${created.unit} of ${created.name} at ${created.warehouseName}.`,
      actor: actorLabel,
      category: 'inventory',
    });

    setActiveState((prev) => ({
      ...prev,
      resources: [created, ...prev.resources],
      activityLogs: nextLogs,
    }));

    syncBatch([
      { id: created.id, entityType: 'resource', payload: created, isExisting: false },
      { id: createdLog.id, entityType: 'activityLog', payload: createdLog, isExisting: false },
    ]);
    pushToast({ type: 'success', title: 'Resource Added to Inventory' });
    return { ok: true };
  };

  const updateResource = (id: string, patch: Partial<ResourceItem>) => {
    if (!requirePermission('manage_inventory', 'edit inventory items').ok) return;
    const target = state.resources.find((r) => r.id === id);
    if (!target) return;
    const updated: ResourceItem = { ...target, ...patch, lastUpdated: new Date().toISOString() };

    setActiveState((prev) => ({
      ...prev,
      resources: prev.resources.map((r) => (r.id === id ? updated : r)),
    }));
    syncBatch([{ id: updated.id, entityType: 'resource', payload: updated }]);
    pushToast({ type: 'success', title: 'Resource Updated' });
  };

  const adjustResourceStock = (id: string, delta: number, reason: string) => {
    const perm = requirePermission('manage_inventory', 'adjust resource stock');
    if (!perm.ok) return perm;

    const res = state.resources.find((r) => r.id === id);
    if (!res) return { ok: false, error: 'Resource not found.' };
    if (!Number.isFinite(delta) || delta === 0) {
      return { ok: false, error: 'Quantity adjustment must be a non-zero number.' };
    }
    const check = validateInventoryDelta(res.quantityAvailable, delta);
    if (!check.valid) {
      return { ok: false, error: check.error };
    }

    const updated: ResourceItem = {
      ...res,
      quantityAvailable: check.nextValue,
      lastUpdated: new Date().toISOString(),
    };
    const { nextLogs, createdLog } = appendLog(state.activityLogs, {
      action: delta >= 0 ? 'Stock Replenished' : 'Stock Removed',
      resourceName: res.name,
      description: `${delta >= 0 ? '+' : ''}${delta.toLocaleString()} ${res.unit} for ${res.name} (${reason || 'Manual adjustment'}). New available: ${check.nextValue.toLocaleString()}.`,
      actor: actorLabel,
      category: 'inventory',
    });

    setActiveState((prev) => ({
      ...prev,
      resources: prev.resources.map((r) => (r.id === id ? updated : r)),
      activityLogs: nextLogs,
    }));

    syncBatch([
      { id: updated.id, entityType: 'resource', payload: updated },
      { id: createdLog.id, entityType: 'activityLog', payload: createdLog, isExisting: false },
    ]);
    pushToast({
      type: delta >= 0 ? 'success' : 'info',
      title: `Stock Adjusted: ${res.name}`,
      description: `Available stock is now ${check.nextValue.toLocaleString()} ${res.unit}.`,
    });
    return { ok: true };
  };

  const deleteResource = (id: string) => {
    const perm = requirePermission('delete_inventory', 'delete inventory records');
    if (!perm.ok) return perm;

    const res = state.resources.find((r) => r.id === id);
    if (!res) return { ok: false, error: 'Resource not found.' };

    const openLinkedRequest = state.requests.find(
      (r) =>
        r.resourceId === id &&
        r.status !== 'Rejected' &&
        r.status !== 'Delivered' &&
        (r.allocatedQuantity > r.deliveredQuantity || r.status === 'Pending' || r.status === 'Approved')
    );
    if (openLinkedRequest) {
      return {
        ok: false,
        error: `Cannot delete ${res.name} while active request ${openLinkedRequest.id} references it. Resolve or reject linked requests first.`,
      };
    }

    const { nextLogs, createdLog } = appendLog(state.activityLogs, {
      action: 'Inventory Item Removed',
      resourceName: res.name,
      description: `Removed ${res.name} (${res.id}) from ${res.warehouseName}.`,
      actor: actorLabel,
      category: 'inventory',
    });

    setActiveState((prev) => ({
      ...prev,
      resources: prev.resources.filter((r) => r.id !== id),
      activityLogs: nextLogs,
    }));

    if (isAuthMode) {
      void deleteSingleWorkspaceRecord(id).catch((err) => {
        pushToast({
          type: 'error',
          title: 'Delete Failed',
          description: err instanceof Error ? err.message : 'Unable to delete inventory record.',
        });
      });
      syncBatch([{ id: createdLog.id, entityType: 'activityLog', payload: createdLog, isExisting: false }]);
    }

    pushToast({
      type: 'warning',
      title: `Resource Removed: ${res.name}`,
      description: 'Removed from centralized inventory.',
    });
    return { ok: true };
  };

  const toggleAcknowledgeItem = (id: string) => {
    const exists = state.acknowledgedIds.includes(id);
    const nextAck = exists
      ? state.acknowledgedIds.filter((x) => x !== id)
      : [...state.acknowledgedIds, id];

    setActiveState((prev) => ({ ...prev, acknowledgedIds: nextAck }));
    if (isAuthMode && can('manage_settings')) {
      const payload: WorkspaceSettingsPayload = {
        ...state.settings,
        demoMode: false,
        activeDisasterId: state.activeDisasterId,
        acknowledgedIds: nextAck,
      };
      syncBatch([{ id: 'SETTINGS-CONFIG', entityType: 'settings', payload }]);
    }
  };

  // --- Alternatives, Scenarios, Settings, Demo Mode ---
  const updateAlternativeStatus = (
    id: string,
    status: 'Approved' | 'Rejected' | 'Suggested'
  ) => {
    if (!requirePermission('manage_alternatives', 'approve or reject resource substitutes').ok) {
      return;
    }
    const target = state.alternatives.find((a) => a.id === id);
    if (!target) return;
    const updated: AlternativeMapping = { ...target, status };
    const { nextLogs, createdLog } = appendLog(state.activityLogs, {
      action: `Alternative ${status}`,
      resourceName: target.alternativeResourceName,
      description: `${target.alternativeResourceName} marked ${status} as substitute for ${target.requestedResourceName}.`,
      actor: actorLabel,
      category: 'system',
    });

    setActiveState((prev) => ({
      ...prev,
      alternatives: prev.alternatives.map((a) => (a.id === id ? updated : a)),
      activityLogs: nextLogs,
    }));

    syncBatch([
      { id: updated.id, entityType: 'alternative', payload: updated },
      { id: createdLog.id, entityType: 'activityLog', payload: createdLog, isExisting: false },
    ]);
    pushToast({ type: 'info', title: `Alternative Mapping ${status}` });
  };

  const saveScenario = (scenario: Omit<SavedScenario, 'id' | 'savedAt'>) => {
    if (!requirePermission('save_simulations', 'save simulation snapshots').ok) return;
    const created: SavedScenario = {
      ...scenario,
      id: `SCEN-${Date.now()}`,
      savedAt: new Date().toISOString(),
    };
    setActiveState((prev) => ({
      ...prev,
      savedScenarios: [created, ...prev.savedScenarios],
    }));
    syncBatch([{ id: created.id, entityType: 'savedScenario', payload: created, isExisting: false }]);
    pushToast({ type: 'success', title: 'What-If Scenario Saved' });
  };

  const deleteScenario = (id: string) => {
    if (!requirePermission('save_simulations', 'delete saved scenarios').ok) return;
    setActiveState((prev) => ({
      ...prev,
      savedScenarios: prev.savedScenarios.filter((s) => s.id !== id),
    }));
    if (isAuthMode) {
      void deleteSingleWorkspaceRecord(id).catch(() => undefined);
    }
  };

  const updateSettings = (patch: Partial<AppSettings>) => {
    // Allow personal UI theme toggle for all logged-in/demo users without modifying governance rules
    const keys = Object.keys(patch);
    const isThemeOnly = keys.length === 1 && keys[0] === 'theme' && patch.theme !== undefined;
    if (isThemeOnly && patch.theme) {
      setUiTheme(patch.theme);
      setDemoState((prev) => ({ ...prev, settings: { ...prev.settings, theme: patch.theme! } }));
      setAuthState((prev) => ({ ...prev, settings: { ...prev.settings, theme: patch.theme! } }));
      pushToast({ type: 'success', title: 'Theme Preference Updated' });
      return;
    }

    if (!requirePermission('manage_settings', 'modify system governance settings').ok) {
      return;
    }

    if (patch.theme) {
      setUiTheme(patch.theme);
    }

    const mergedThresholds = normalizeSettingsThresholds(
      {
        ...state.settings.thresholds,
        ...(patch.thresholds ?? {}),
      },
      state.settings.thresholds
    );
    const pendingAlertHoursThreshold = Number.isFinite(patch.pendingAlertHoursThreshold)
      ? clamp(Math.round(patch.pendingAlertHoursThreshold!), 1, 168)
      : state.settings.pendingAlertHoursThreshold;
    const neglectAlertHoursThreshold = Number.isFinite(patch.neglectAlertHoursThreshold)
      ? clamp(Math.round(patch.neglectAlertHoursThreshold!), 1, 168)
      : state.settings.neglectAlertHoursThreshold;
    const lowCoverageThresholdPct = Number.isFinite(patch.lowCoverageThresholdPct)
      ? clamp(Math.round(patch.lowCoverageThresholdPct!), 5, 90)
      : state.settings.lowCoverageThresholdPct;

    const nextSettings: AppSettings = {
      ...state.settings,
      ...patch,
      demoMode: isAuthMode ? false : state.settings.demoMode,
      pendingAlertHoursThreshold,
      neglectAlertHoursThreshold,
      lowCoverageThresholdPct,
      thresholds: mergedThresholds,
      weights: {
        ...state.settings.weights,
        ...(patch.weights ?? {}),
      },
    };

    setActiveState((prev) => ({ ...prev, settings: nextSettings }));

    if (isAuthMode) {
      const payload: WorkspaceSettingsPayload = {
        ...nextSettings,
        demoMode: false,
        activeDisasterId: state.activeDisasterId,
        acknowledgedIds: state.acknowledgedIds,
      };
      syncBatch([{ id: 'SETTINGS-CONFIG', entityType: 'settings', payload }]);
    }

    pushToast({ type: 'success', title: 'Settings Saved' });
  };

  const toggleDemoMode = (enabled: boolean) => {
    if (isAuthMode) {
      if (enabled) {
        enterDemoMode('overview');
        pushToast({
          type: 'info',
          title: 'Entered Isolated Demo Sandbox',
          description: 'Authenticated operational data remains untouched.',
        });
      }
      return;
    }

    if (enabled) {
      setDemoState(buildInitialDemoState());
      pushToast({
        type: 'info',
        title: 'Demo Mode Enabled',
        description: 'Loaded Operation Monsoon Shield demonstration scenario.',
      });
    } else {
      setDemoState((prev) => ({
        ...prev,
        settings: { ...prev.settings, demoMode: false },
      }));
    }
  };

  const resetDemoData = () => {
    if (isAuthMode) {
      if (!requirePermission('manage_settings', 'reseed operational workspace').ok || !firebaseUser) {
        return;
      }
      void seedAuthenticatedWorkspace(firebaseUser.uid, actorLabel, recordIdsRef.current).then(() => {
        pushToast({
          type: 'success',
          title: 'Reference Baseline Restored',
          description: 'Operational workspace reset to reference scenario.',
        });
      });
      return;
    }

    setDemoState(buildInitialDemoState());
    setSelectedAreaId(null);
    pushToast({
      type: 'success',
      title: 'Demo Scenario Restored',
      description: 'All isolated demo data reset to initial Operation Monsoon Shield baseline.',
    });
  };

  const clearOperationalData = () => {
    if (isAuthMode) {
      if (!requirePermission('manage_settings', 'clear operational workspace records').ok || !firebaseUser) {
        return;
      }
      void clearAuthenticatedWorkspaceRecords(firebaseUser.uid, actorLabel).then(() => {
        setSelectedAreaId(null);
        setFocusedRequestId(null);
        pushToast({ type: 'warning', title: 'Authenticated Workspace Cleared' });
      });
      return;
    }

    setDemoState((prev) => ({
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
          action: 'Demo Workspace Cleared',
          description: 'Cleared demo records for clean manual entry.',
          actor: 'Demo Coordinator',
          category: 'system',
        },
      ],
      alternatives: DEMO_ALTERNATIVES.map((a) => ({ ...a, status: 'Suggested' })),
      savedScenarios: [],
      acknowledgedIds: [],
      settings: { ...prev.settings, demoMode: true },
    }));
    setSelectedAreaId(null);
    setFocusedRequestId(null);
    pushToast({ type: 'warning', title: 'Demo Workspace Cleared' });
  };

  return (
    <FairReliefContext.Provider
      value={{
        currentPage,
        setCurrentPage,
        selectedAreaId,
        setSelectedAreaId,
        openAreaDetail,
        focusedRequestId,
        setFocusedRequestId,
        requestsTab,
        setRequestsTab,
        openRequestDetail,
        openDeliveryTracking,
        globalSearch,
        setGlobalSearch,
        toasts,
        pushToast,
        dismissToast,
        can,
        workspaceLoading,
        workspaceInitialized,
        initializeAuthenticatedWorkspace,
        tourOpen,
        tourStep,
        startTour,
        setTourStep,
        closeTour,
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
        acknowledgedIds: state.acknowledgedIds,
        settings: { ...state.settings, theme: uiTheme },
        areaPriorities,
        predictiveRequestMap,
        pendingPredictiveQueue,
        reliefGaps,
        operationalAlerts,
        recommendedActions,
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
        deleteResource,
        toggleAcknowledgeItem,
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
