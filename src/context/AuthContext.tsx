import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  isFirebaseConfigured,
  mapFirebaseAuthError,
  OperationType,
} from '../firebase';
import { canPerform, getRoleLabel } from '../auth/permissions';
import type {
  AccountStatus,
  AppAccessMode,
  AuthenticatedUserProfile,
  PageId,
  UserRole,
} from '../types/fairrelief';

const DEMO_SESSION_KEY = 'fairrelief_demo_active_v1';

const VALID_PAGES: PageId[] = [
  'overview',
  'disasters',
  'areas',
  'requests',
  'inventory',
  'allocation',
  'gaps',
  'simulator',
  'alternatives',
  'map',
  'analytics',
  'assistant',
  'settings',
  'profile',
  'users',
];

export interface ManagedUserRow {
  uid: string;
  fullName: string;
  organization: string;
  role: UserRole;
  accountStatus: AccountStatus;
  assignedBy: string;
  updatedAt?: string;
}

export interface ParsedHashRoute {
  mode: AppAccessMode;
  page: PageId;
}

export function parseHashRoute(rawHash: string): ParsedHashRoute {
  const cleaned = rawHash.replace(/^#/, '').trim();
  if (!cleaned || cleaned === '/') {
    return { mode: 'landing', page: 'overview' };
  }
  if (cleaned === '/signin') {
    return { mode: 'signin', page: 'overview' };
  }
  if (cleaned === '/signup') {
    return { mode: 'signup', page: 'overview' };
  }
  if (cleaned === '/forgot-password') {
    return { mode: 'forgot-password', page: 'overview' };
  }
  if (cleaned.startsWith('/demo')) {
    const seg = cleaned.split('/')[2] as PageId | undefined;
    const page = seg && VALID_PAGES.includes(seg) && seg !== 'users' && seg !== 'profile' ? seg : 'overview';
    return { mode: 'demo', page };
  }
  if (cleaned.startsWith('/app')) {
    const seg = cleaned.split('/')[2] as PageId | undefined;
    const page = seg && VALID_PAGES.includes(seg) ? seg : 'overview';
    return { mode: 'authenticated', page };
  }
  return { mode: 'landing', page: 'overview' };
}

function formatFirestoreTime(val: unknown): string | undefined {
  if (!val) return undefined;
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    try {
      return (val as Timestamp).toDate().toISOString();
    } catch {
      return undefined;
    }
  }
  return undefined;
}

async function ensureUserProfileDocs(
  user: User,
  overrides?: { fullName?: string; organization?: string }
): Promise<void> {
  const uid = user.uid;
  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'info');
  const roleRef = doc(db, 'userRoles', uid);
  const adminRef = doc(db, 'admins', uid);

  const isVerifiedBootstrapAdmin =
    Boolean(user.emailVerified) &&
    (user.email ?? '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

  const initialRole: UserRole = isVerifiedBootstrapAdmin ? 'ADMINISTRATOR' : 'VIEWER';
  const resolvedName =
    overrides?.fullName?.trim() ||
    user.displayName?.trim() ||
    (user.email ? user.email.split('@')[0] : 'FAIRRELIEF User');
  const resolvedOrg = overrides?.organization?.trim() || '';
  const providerId = user.providerData?.[0]?.providerId || 'password';

  let existingUserSnap;
  let existingRoleSnap;
  let existingPrivateSnap;
  try {
    [existingUserSnap, existingRoleSnap, existingPrivateSnap] = await Promise.all([
      getDoc(userRef),
      getDoc(roleRef),
      getDoc(privateRef),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  if (!existingUserSnap.exists()) {
    try {
      await setDoc(userRef, {
        uid,
        fullName: resolvedName.slice(0, 120),
        organization: resolvedOrg.slice(0, 140),
        role: initialRole,
        accountStatus: 'Active',
        workspaceId: 'primary',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${uid}`);
    }
  }

  if (!existingRoleSnap.exists()) {
    try {
      await setDoc(roleRef, {
        uid,
        role: initialRole,
        fullName: resolvedName.slice(0, 120),
        organization: resolvedOrg.slice(0, 140),
        accountStatus: 'Active',
        workspaceId: 'primary',
        assignedBy: isVerifiedBootstrapAdmin ? 'system-bootstrap' : 'self-registration',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `userRoles/${uid}`);
    }
  }

  if (isVerifiedBootstrapAdmin) {
    try {
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          uid,
          grantedBy: 'system-bootstrap',
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `admins/${uid}`);
    }
  }

  if (!existingPrivateSnap.exists()) {
    try {
      await setDoc(privateRef, {
        uid,
        email: (user.email ?? 'unknown@user.local').slice(0, 254),
        emailVerified: Boolean(user.emailVerified),
        providerId: providerId.slice(0, 64),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${uid}/private/info`);
    }
  } else {
    const prev = existingPrivateSnap.data();
    if (
      prev?.email !== (user.email ?? '') ||
      prev?.emailVerified !== Boolean(user.emailVerified)
    ) {
      try {
        await updateDoc(privateRef, {
          email: (user.email ?? 'unknown@user.local').slice(0, 254),
          emailVerified: Boolean(user.emailVerified),
          providerId: providerId.slice(0, 64),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/info`);
      }
    }
  }
}

interface AuthContextValue {
  authLoading: boolean;
  firebaseUser: User | null;
  userProfile: AuthenticatedUserProfile | null;
  appMode: AppAccessMode;
  requestedRoutePage: PageId;
  authRedirectMessage: string;
  clearAuthRedirectMessage: () => void;
  navigateAuthScreen: (screen: 'landing' | 'signin' | 'signup' | 'forgot-password') => void;
  enterDemoMode: (page?: PageId) => void;
  exitDemoMode: (target?: 'landing' | 'signin') => void;
  syncActivePageHash: (page: PageId) => void;
  signInWithEmail: (
    email: string,
    password: string,
    rememberMe: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  signUpWithEmail: (input: {
    fullName: string;
    email: string;
    organization: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  signInWithGoogle: (rememberMe: boolean) => Promise<{ ok: boolean; error?: string }>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  resendVerificationEmail: () => Promise<{ ok: boolean; error?: string }>;
  refreshAuthUser: () => Promise<void>;
  updateMyProfile: (input: {
    fullName: string;
    organization: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  signOutUser: () => Promise<void>;
  managedUsers: ManagedUserRow[];
  adminUpdateUserRole: (
    targetUid: string,
    nextRole: UserRole,
    nextStatus: AccountStatus
  ) => Promise<{ ok: boolean; error?: string }>;
  roleDisplayLabel: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialParsed = parseHashRoute(
    typeof window !== 'undefined' ? window.location.hash : ''
  );

  const [authLoading, setAuthLoading] = useState(true);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<AuthenticatedUserProfile | null>(null);
  const [appMode, setAppMode] = useState<AppAccessMode>(() => {
    if (initialParsed.mode === 'demo') return 'demo';
    if (
      typeof window !== 'undefined' &&
      initialParsed.mode === 'landing' &&
      sessionStorage.getItem(DEMO_SESSION_KEY) === '1'
    ) {
      return 'demo';
    }
    return initialParsed.mode === 'authenticated' ? 'signin' : initialParsed.mode;
  });
  const [requestedRoutePage, setRequestedRoutePage] = useState<PageId>(initialParsed.page);
  const [authRedirectMessage, setAuthRedirectMessage] = useState('');
  const [managedUsers, setManagedUsers] = useState<ManagedUserRow[]>([]);

  const setHashSilently = useCallback((hash: string) => {
    if (typeof window === 'undefined') return;
    if (window.location.hash !== hash) {
      window.history.replaceState(null, '', hash);
    }
  }, []);

  // Firebase Auth listener + initial route guard
  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthLoading(false);
      return;
    }

    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      const parsed = parseHashRoute(window.location.hash);

      if (user) {
        try {
          sessionStorage.removeItem(DEMO_SESSION_KEY);
        } catch {
          // Ignore storage restrictions
        }
        setAuthRedirectMessage('');
        try {
          await ensureUserProfileDocs(user);
        } catch (err) {
          console.error('Failed ensuring user profile documents:', err);
        }

        if (parsed.mode === 'authenticated') {
          setRequestedRoutePage(parsed.page);
          setHashSilently(`#/app/${parsed.page}`);
        } else {
          setRequestedRoutePage('overview');
          setHashSilently('#/app/overview');
        }
        setAppMode('authenticated');
        setAuthLoading(false);
      } else {
        setUserProfile(null);
        setManagedUsers([]);

        const demoFlag = (() => {
          try {
            return sessionStorage.getItem(DEMO_SESSION_KEY) === '1';
          } catch {
            return false;
          }
        })();

        if (parsed.mode === 'authenticated') {
          setAuthRedirectMessage(
            'Sign in is required to access protected operational workspaces. You may also explore the isolated Demo Mode.'
          );
          setAppMode('signin');
          setRequestedRoutePage('overview');
          setHashSilently('#/signin');
        } else if (parsed.mode === 'demo' || (parsed.mode === 'landing' && demoFlag)) {
          setAppMode('demo');
          setRequestedRoutePage(parsed.page);
          setHashSilently(`#/demo/${parsed.page}`);
        } else {
          setAppMode(parsed.mode);
          setRequestedRoutePage('overview');
        }
        setAuthLoading(false);
      }
    });

    return () => unsub();
  }, [setHashSilently]);

  // Intercept manual URL hash edits when logged out or accessing restricted admin route
  useEffect(() => {
    const onHashChange = () => {
      if (authLoading) return;
      const parsed = parseHashRoute(window.location.hash);

      if (!firebaseUser) {
        if (parsed.mode === 'authenticated') {
          setAuthRedirectMessage(
            'Protected route blocked: please sign in or launch Demo Mode to access FAIRRELIEF.'
          );
          setAppMode('signin');
          setHashSilently('#/signin');
          return;
        }
        if (parsed.mode === 'demo') {
          try {
            sessionStorage.setItem(DEMO_SESSION_KEY, '1');
          } catch {
            // Ignore
          }
          setAppMode('demo');
          setRequestedRoutePage(parsed.page);
          return;
        }
        try {
          sessionStorage.removeItem(DEMO_SESSION_KEY);
        } catch {
          // Ignore
        }
        setAppMode(parsed.mode);
        return;
      }

      // Authenticated user route checks
      if (
        parsed.mode === 'landing' ||
        parsed.mode === 'signin' ||
        parsed.mode === 'signup' ||
        parsed.mode === 'forgot-password'
      ) {
        setAppMode('authenticated');
        setRequestedRoutePage('overview');
        setHashSilently('#/app/overview');
        return;
      }
      if (parsed.mode === 'demo') {
        setAppMode('demo');
        setRequestedRoutePage(parsed.page);
        return;
      }
      setAppMode('authenticated');
      if (parsed.page === 'users' && userProfile && userProfile.role !== 'ADMINISTRATOR') {
        setRequestedRoutePage('overview');
        setHashSilently('#/app/overview');
      } else {
        setRequestedRoutePage(parsed.page);
      }
    };

    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [authLoading, firebaseUser, userProfile, setHashSilently]);

  // Subscribe to authenticated user's Firestore profile, private PII, and authoritative role
  useEffect(() => {
    if (!firebaseUser) {
      setUserProfile(null);
      return;
    }

    const uid = firebaseUser.uid;
    let publicDoc: Record<string, unknown> | null = null;
    let privateDoc: Record<string, unknown> | null = null;
    let roleDoc: Record<string, unknown> | null = null;

    const rebuildProfile = () => {
      const isVerifiedBootstrapAdmin =
        Boolean(firebaseUser.emailVerified) &&
        (firebaseUser.email ?? '').toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

      const fallbackRole: UserRole = isVerifiedBootstrapAdmin ? 'ADMINISTRATOR' : 'VIEWER';
      const resolvedRole =
        (roleDoc?.role as UserRole | undefined) ??
        (publicDoc?.role as UserRole | undefined) ??
        fallbackRole;

      setUserProfile({
        uid,
        fullName:
          (publicDoc?.fullName as string | undefined) ||
          firebaseUser.displayName ||
          firebaseUser.email?.split('@')[0] ||
          'FAIRRELIEF User',
        email:
          (privateDoc?.email as string | undefined) ||
          firebaseUser.email ||
          'No email on record',
        emailVerified: Boolean(firebaseUser.emailVerified),
        organization: (publicDoc?.organization as string | undefined) || '',
        role: resolvedRole,
        accountStatus:
          (roleDoc?.accountStatus as AccountStatus | undefined) ??
          (publicDoc?.accountStatus as AccountStatus | undefined) ??
          'Active',
        providerId:
          (privateDoc?.providerId as string | undefined) ||
          firebaseUser.providerData?.[0]?.providerId ||
          'password',
        createdAt: formatFirestoreTime(publicDoc?.createdAt),
        updatedAt: formatFirestoreTime(publicDoc?.updatedAt),
      });
    };

    rebuildProfile();

    const unsubUser = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        publicDoc = snap.exists() ? snap.data() : null;
        rebuildProfile();
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }
    );

    const unsubPrivate = onSnapshot(
      doc(db, 'users', uid, 'private', 'info'),
      (snap) => {
        privateDoc = snap.exists() ? snap.data() : null;
        rebuildProfile();
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `users/${uid}/private/info`);
      }
    );

    const unsubRole = onSnapshot(
      doc(db, 'userRoles', uid),
      (snap) => {
        roleDoc = snap.exists() ? snap.data() : null;
        rebuildProfile();
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `userRoles/${uid}`);
      }
    );

    return () => {
      unsubUser();
      unsubPrivate();
      unsubRole();
    };
  }, [firebaseUser]);

  // Subscribe to workspace user roles ONLY for Administrators
  useEffect(() => {
    if (!firebaseUser || userProfile?.role !== 'ADMINISTRATOR') {
      setManagedUsers([]);
      return;
    }

    const q = query(collection(db, 'userRoles'), where('workspaceId', '==', 'primary'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: ManagedUserRow[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            uid: String(d.uid ?? docSnap.id),
            fullName: String(d.fullName ?? 'Unnamed User'),
            organization: String(d.organization ?? ''),
            role: (d.role as UserRole) ?? 'VIEWER',
            accountStatus: (d.accountStatus as AccountStatus) ?? 'Active',
            assignedBy: String(d.assignedBy ?? 'system'),
            updatedAt: formatFirestoreTime(d.updatedAt),
          });
        });
        list.sort((a, b) => a.fullName.localeCompare(b.fullName));
        setManagedUsers(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'userRoles');
      }
    );

    return () => unsub();
  }, [firebaseUser, userProfile?.role]);

  const navigateAuthScreen = useCallback(
    (screen: 'landing' | 'signin' | 'signup' | 'forgot-password') => {
      setAuthRedirectMessage('');
      setAppMode(screen);
      setHashSilently(screen === 'landing' ? '#/' : `#/${screen}`);
    },
    [setHashSilently]
  );

  const enterDemoMode = useCallback(
    (page: PageId = 'overview') => {
      const safePage: PageId = page === 'users' || page === 'profile' ? 'overview' : page;
      try {
        sessionStorage.setItem(DEMO_SESSION_KEY, '1');
      } catch {
        // Ignore
      }
      setAuthRedirectMessage('');
      setAppMode('demo');
      setRequestedRoutePage(safePage);
      setHashSilently(`#/demo/${safePage}`);
    },
    [setHashSilently]
  );

  const exitDemoMode = useCallback(
    (target: 'landing' | 'signin' = 'landing') => {
      try {
        sessionStorage.removeItem(DEMO_SESSION_KEY);
      } catch {
        // Ignore
      }
      setAppMode(target);
      setHashSilently(target === 'landing' ? '#/' : `#/${target}`);
    },
    [setHashSilently]
  );

  const syncActivePageHash = useCallback(
    (page: PageId) => {
      if (appMode === 'authenticated') {
        setHashSilently(`#/app/${page}`);
      } else if (appMode === 'demo') {
        const safePage = page === 'users' || page === 'profile' ? 'overview' : page;
        setHashSilently(`#/demo/${safePage}`);
      }
    },
    [appMode, setHashSilently]
  );

  const signInWithEmail = async (email: string, password: string, rememberMe: boolean) => {
    try {
      await setPersistence(
        auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence
      );
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await ensureUserProfileDocs(cred.user);
      setAuthRedirectMessage('');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapFirebaseAuthError(err) };
    }
  };

  const signUpWithEmail = async (input: {
    fullName: string;
    email: string;
    organization: string;
    password: string;
  }) => {
    try {
      await setPersistence(auth, browserLocalPersistence);
      const cred = await createUserWithEmailAndPassword(
        auth,
        input.email.trim(),
        input.password
      );
      await updateProfile(cred.user, { displayName: input.fullName.trim() });
      await ensureUserProfileDocs(cred.user, {
        fullName: input.fullName.trim(),
        organization: input.organization.trim(),
      });
      sendEmailVerification(cred.user).catch(() => undefined);
      setAuthRedirectMessage('');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapFirebaseAuthError(err) };
    }
  };

  const signInWithGoogle = async (rememberMe: boolean) => {
    try {
      await setPersistence(
        auth,
        rememberMe ? browserLocalPersistence : browserSessionPersistence
      );
      const cred = await signInWithPopup(auth, googleProvider);
      await ensureUserProfileDocs(cred.user);
      setAuthRedirectMessage('');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapFirebaseAuthError(err) };
    }
  };

  const sendPasswordReset = async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapFirebaseAuthError(err) };
    }
  };

  const resendVerificationEmail = async () => {
    if (!auth.currentUser) {
      return { ok: false, error: 'You must be signed in to verify your email address.' };
    }
    try {
      await sendEmailVerification(auth.currentUser);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapFirebaseAuthError(err) };
    }
  };

  const refreshAuthUser = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    if (auth.currentUser.emailVerified) {
      await ensureUserProfileDocs(auth.currentUser);
    }
    setFirebaseUser({ ...auth.currentUser } as User);
  };

  const updateMyProfile = async (input: { fullName: string; organization: string }) => {
    if (!auth.currentUser || !userProfile) {
      return { ok: false, error: 'Not authenticated.' };
    }
    const cleanName = input.fullName.trim().slice(0, 120);
    const cleanOrg = input.organization.trim().slice(0, 140);
    if (cleanName.length < 2) {
      return { ok: false, error: 'Full name must be at least 2 characters.' };
    }

    try {
      await updateProfile(auth.currentUser, { displayName: cleanName });
      await updateDoc(doc(db, 'users', userProfile.uid), {
        fullName: cleanName,
        organization: cleanOrg,
        updatedAt: serverTimestamp(),
      });
      if (userProfile.role === 'ADMINISTRATOR') {
        await updateDoc(doc(db, 'userRoles', userProfile.uid), {
          fullName: cleanName,
          organization: cleanOrg,
          updatedAt: serverTimestamp(),
        });
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapFirebaseAuthError(err) };
    }
  };

  const signOutUser = async () => {
    try {
      sessionStorage.removeItem(DEMO_SESSION_KEY);
    } catch {
      // Ignore
    }
    await signOut(auth);
    setUserProfile(null);
    setManagedUsers([]);
    setAppMode('landing');
    setRequestedRoutePage('overview');
    setHashSilently('#/');
  };

  const adminUpdateUserRole = async (
    targetUid: string,
    nextRole: UserRole,
    nextStatus: AccountStatus
  ) => {
    if (!userProfile || !canPerform(userProfile.role, 'authenticated', 'manage_users')) {
      return { ok: false, error: 'Administrator privileges are required to modify user roles.' };
    }
    const target = managedUsers.find((u) => u.uid === targetUid);
    if (!target) {
      return { ok: false, error: 'Target user role record not found.' };
    }

    const activeAdmins = managedUsers.filter(
      (u) => u.role === 'ADMINISTRATOR' && u.accountStatus === 'Active'
    ).length;

    if (
      targetUid === userProfile.uid &&
      activeAdmins <= 1 &&
      (nextRole !== 'ADMINISTRATOR' || nextStatus !== 'Active')
    ) {
      return {
        ok: false,
        error: 'Cannot demote or suspend the sole active Administrator account.',
      };
    }

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'userRoles', targetUid), {
        role: nextRole,
        fullName: target.fullName,
        organization: target.organization,
        accountStatus: nextStatus,
        assignedBy: userProfile.uid,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', targetUid), {
        role: nextRole,
        accountStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });

      const adminMarkerRef = doc(db, 'admins', targetUid);
      if (nextRole === 'ADMINISTRATOR' && nextStatus === 'Active') {
        batch.set(adminMarkerRef, {
          uid: targetUid,
          grantedBy: userProfile.uid,
          createdAt: serverTimestamp(),
        });
      } else if (targetUid !== userProfile.uid) {
        batch.delete(adminMarkerRef);
      }

      await batch.commit();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapFirebaseAuthError(err) };
    }
  };

  const roleDisplayLabel =
    appMode === 'demo'
      ? 'Demo Coordinator'
      : userProfile
      ? getRoleLabel(userProfile.role)
      : 'Guest';

  return (
    <AuthContext.Provider
      value={{
        authLoading,
        firebaseUser,
        userProfile,
        appMode,
        requestedRoutePage,
        authRedirectMessage,
        clearAuthRedirectMessage: () => setAuthRedirectMessage(''),
        navigateAuthScreen,
        enterDemoMode,
        exitDemoMode,
        syncActivePageHash,
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        sendPasswordReset,
        resendVerificationEmail,
        refreshAuthUser,
        updateMyProfile,
        signOutUser,
        managedUsers,
        adminUpdateUserRole,
        roleDisplayLabel,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
