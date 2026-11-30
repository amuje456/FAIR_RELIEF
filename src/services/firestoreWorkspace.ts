import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_SETTINGS,
  DEMO_ACTIVITY_LOGS,
  DEMO_ALLOCATIONS,
  DEMO_ALTERNATIVES,
  DEMO_AREAS,
  DEMO_DELIVERIES,
  DEMO_DISASTERS,
  DEMO_REQUESTS,
  DEMO_RESOURCES,
  DEMO_WAREHOUSES,
} from '../data/demoData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  ActivityLogEntry,
  AffectedArea,
  AllocationRecord,
  AlternativeMapping,
  AppSettings,
  DeliveryRecord,
  Disaster,
  ReliefRequest,
  ResourceItem,
  ResourceWarehouse,
  SavedScenario,
} from '../types/fairrelief';

export const WORKSPACE_ID = 'primary';
const RECORDS_PATH = `workspaces/${WORKSPACE_ID}/records`;

export type WorkspaceEntityType =
  | 'disaster'
  | 'area'
  | 'request'
  | 'resource'
  | 'warehouse'
  | 'allocation'
  | 'delivery'
  | 'activityLog'
  | 'alternative'
  | 'savedScenario'
  | 'settings';

export interface WorkspaceRecordEnvelope<T = Record<string, unknown>> {
  id: string;
  workspaceId: string;
  entityType: WorkspaceEntityType;
  ownerUid: string;
  payload: T;
}

export interface WorkspaceSettingsPayload extends AppSettings {
  activeDisasterId: string;
  acknowledgedIds: string[];
}

export interface WorkspaceSnapshotData {
  disasters: Disaster[];
  areas: AffectedArea[];
  requests: ReliefRequest[];
  resources: ResourceItem[];
  warehouses: ResourceWarehouse[];
  allocations: AllocationRecord[];
  deliveries: DeliveryRecord[];
  activityLogs: ActivityLogEntry[];
  alternatives: AlternativeMapping[];
  savedScenarios: SavedScenario[];
  settingsDoc: WorkspaceSettingsPayload | null;
  recordIds: Set<string>;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

export function sanitizeFirestoreId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return cleaned || `REC-${Date.now()}`;
}

export function subscribeWorkspaceRecords(
  onData: (snapshotData: WorkspaceSnapshotData) => void,
  onPermissionError?: (err: unknown) => void
): Unsubscribe {
  const recordsRef = collection(db, RECORDS_PATH);
  const q = query(recordsRef, where('workspaceId', '==', WORKSPACE_ID));

  return onSnapshot(
    q,
    (snap) => {
      const disasters: Disaster[] = [];
      const areas: AffectedArea[] = [];
      const requests: ReliefRequest[] = [];
      const resources: ResourceItem[] = [];
      const warehouses: ResourceWarehouse[] = [];
      const allocations: AllocationRecord[] = [];
      const deliveries: DeliveryRecord[] = [];
      const activityLogs: ActivityLogEntry[] = [];
      const alternatives: AlternativeMapping[] = [];
      const savedScenarios: SavedScenario[] = [];
      let settingsDoc: WorkspaceSettingsPayload | null = null;
      const recordIds = new Set<string>();

      snap.forEach((docSnap) => {
        const data = docSnap.data() as WorkspaceRecordEnvelope<Record<string, unknown>>;
        recordIds.add(docSnap.id);
        const p = data.payload ?? {};
        switch (data.entityType) {
          case 'disaster':
            disasters.push(p as unknown as Disaster);
            break;
          case 'area':
            areas.push(p as unknown as AffectedArea);
            break;
          case 'request':
            requests.push(p as unknown as ReliefRequest);
            break;
          case 'resource':
            resources.push(p as unknown as ResourceItem);
            break;
          case 'warehouse':
            warehouses.push(p as unknown as ResourceWarehouse);
            break;
          case 'allocation':
            allocations.push(p as unknown as AllocationRecord);
            break;
          case 'delivery':
            deliveries.push(p as unknown as DeliveryRecord);
            break;
          case 'activityLog':
            activityLogs.push(p as unknown as ActivityLogEntry);
            break;
          case 'alternative':
            alternatives.push(p as unknown as AlternativeMapping);
            break;
          case 'savedScenario':
            savedScenarios.push(p as unknown as SavedScenario);
            break;
          case 'settings':
            settingsDoc = p as unknown as WorkspaceSettingsPayload;
            break;
        }
      });

      activityLogs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      allocations.sort(
        (a, b) => new Date(b.allocatedAt).getTime() - new Date(a.allocatedAt).getTime()
      );
      deliveries.sort(
        (a, b) => new Date(b.deliveredAt).getTime() - new Date(a.deliveredAt).getTime()
      );
      savedScenarios.sort(
        (a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime()
      );

      onData({
        disasters,
        areas,
        requests,
        resources,
        warehouses,
        allocations,
        deliveries,
        activityLogs: activityLogs.slice(0, 100),
        alternatives,
        savedScenarios,
        settingsDoc,
        recordIds,
      });
    },
    (error) => {
      if (onPermissionError) {
        onPermissionError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, RECORDS_PATH);
      }
    }
  );
}

export interface BatchRecordMutation {
  id: string;
  entityType: WorkspaceEntityType;
  payload: unknown;
  isExisting?: boolean;
}

export async function commitWorkspaceMutations(
  uid: string,
  mutations: BatchRecordMutation[],
  existingRecordIds: Set<string>
): Promise<void> {
  if (mutations.length === 0) return;

  const chunkSize = 400;
  for (let i = 0; i < mutations.length; i += chunkSize) {
    const chunk = mutations.slice(i, i + chunkSize);
    const batch = writeBatch(db);

    for (const item of chunk) {
      const docId = sanitizeFirestoreId(item.id);
      const ref = doc(db, RECORDS_PATH, docId);
      const cleanPayload = stripUndefined(item.payload) as Record<string, unknown>;
      const exists = item.isExisting ?? existingRecordIds.has(docId);

      if (exists) {
        batch.update(ref, {
          payload: cleanPayload,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          id: docId,
          workspaceId: WORKSPACE_ID,
          entityType: item.entityType,
          ownerUid: uid,
          payload: cleanPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, RECORDS_PATH);
    }
  }
}

export async function upsertSingleWorkspaceRecord(
  uid: string,
  id: string,
  entityType: WorkspaceEntityType,
  payload: unknown,
  exists: boolean
): Promise<void> {
  const docId = sanitizeFirestoreId(id);
  const ref = doc(db, RECORDS_PATH, docId);
  const cleanPayload = stripUndefined(payload) as Record<string, unknown>;
  try {
    if (exists) {
      await updateDoc(ref, {
        payload: cleanPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: docId,
        workspaceId: WORKSPACE_ID,
        entityType,
        ownerUid: uid,
        payload: cleanPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, `${RECORDS_PATH}/${docId}`);
  }
}

export async function deleteSingleWorkspaceRecord(id: string): Promise<void> {
  const docId = sanitizeFirestoreId(id);
  const ref = doc(db, RECORDS_PATH, docId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${RECORDS_PATH}/${docId}`);
  }
}

export async function seedAuthenticatedWorkspace(
  uid: string,
  actorName: string,
  existingRecordIds: Set<string>
): Promise<void> {
  // Ensure root workspace metadata doc exists
  if (!existingRecordIds.has('SETTINGS-CONFIG')) {
    try {
      await setDoc(doc(db, 'workspaces', WORKSPACE_ID), {
        id: WORKSPACE_ID,
        workspaceId: WORKSPACE_ID,
        entityType: 'settings',
        ownerUid: uid,
        payload: { name: 'FAIRRELIEF Primary Operational Workspace' },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore if root workspace doc already exists (update restricted to Admin)
    }
  }

  const seedMutations: BatchRecordMutation[] = [
    ...DEMO_DISASTERS.map((d) => ({ id: d.id, entityType: 'disaster' as const, payload: d })),
    ...DEMO_AREAS.map((a) => ({ id: a.id, entityType: 'area' as const, payload: a })),
    ...DEMO_REQUESTS.map((r) => ({ id: r.id, entityType: 'request' as const, payload: r })),
    ...DEMO_RESOURCES.map((r) => ({ id: r.id, entityType: 'resource' as const, payload: r })),
    ...DEMO_WAREHOUSES.map((w) => ({ id: w.id, entityType: 'warehouse' as const, payload: w })),
    ...DEMO_ALLOCATIONS.map((a) => ({ id: a.id, entityType: 'allocation' as const, payload: a })),
    ...DEMO_DELIVERIES.map((d) => ({ id: d.id, entityType: 'delivery' as const, payload: d })),
    ...DEMO_ALTERNATIVES.map((a) => ({ id: a.id, entityType: 'alternative' as const, payload: a })),
    ...DEMO_ACTIVITY_LOGS.map((l) => ({ id: l.id, entityType: 'activityLog' as const, payload: l })),
    {
      id: `LOG-${Date.now()}-INIT`,
      entityType: 'activityLog',
      payload: {
        id: `LOG-${Date.now()}-INIT`,
        timestamp: new Date().toISOString(),
        action: 'Workspace Initialized',
        description: 'Initialized operational workspace from reference disaster baseline.',
        actor: actorName,
        category: 'system',
      } satisfies ActivityLogEntry,
    },
    {
      id: 'SETTINGS-CONFIG',
      entityType: 'settings',
      payload: {
        ...DEFAULT_SETTINGS,
        demoMode: false,
        activeDisasterId: 'DIS-001',
        acknowledgedIds: [],
      } satisfies WorkspaceSettingsPayload,
    },
  ];

  await commitWorkspaceMutations(uid, seedMutations, existingRecordIds);
}

export async function clearAuthenticatedWorkspaceRecords(
  uid: string,
  actorName: string
): Promise<void> {
  const recordsRef = collection(db, RECORDS_PATH);
  const q = query(recordsRef, where('workspaceId', '==', WORKSPACE_ID));
  let snap;
  try {
    snap = await getDocs(q);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, RECORDS_PATH);
  }

  const idsToDelete = snap.docs.map((d) => d.id);
  const chunkSize = 400;
  for (let i = 0; i < idsToDelete.length; i += chunkSize) {
    const batch = writeBatch(db);
    for (const id of idsToDelete.slice(i, i + chunkSize)) {
      batch.delete(doc(db, RECORDS_PATH, id));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, RECORDS_PATH);
    }
  }

  const resetMutations: BatchRecordMutation[] = [
    ...DEMO_WAREHOUSES.map((w) => ({
      id: w.id,
      entityType: 'warehouse' as const,
      payload: w,
      isExisting: false,
    })),
    ...DEMO_ALTERNATIVES.map((a) => ({
      id: a.id,
      entityType: 'alternative' as const,
      payload: { ...a, status: 'Suggested' },
      isExisting: false,
    })),
    {
      id: `LOG-${Date.now()}-CLEAR`,
      entityType: 'activityLog',
      isExisting: false,
      payload: {
        id: `LOG-${Date.now()}-CLEAR`,
        timestamp: new Date().toISOString(),
        action: 'Workspace Cleared',
        description: 'Administrator cleared operational records for fresh incident entry.',
        actor: actorName,
        category: 'system',
      } satisfies ActivityLogEntry,
    },
    {
      id: 'SETTINGS-CONFIG',
      entityType: 'settings',
      isExisting: false,
      payload: {
        ...DEFAULT_SETTINGS,
        demoMode: false,
        activeDisasterId: '',
        acknowledgedIds: [],
      } satisfies WorkspaceSettingsPayload,
    },
  ];

  await commitWorkspaceMutations(uid, resetMutations, new Set());
}
