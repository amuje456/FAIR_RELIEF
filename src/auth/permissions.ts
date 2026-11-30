import type { AccountStatus, AppAccessMode, PageId, UserRole } from '../types/fairrelief';

export type PermissionAction =
  | 'view_dashboard'
  | 'view_reports'
  | 'manage_disasters'
  | 'delete_disaster'
  | 'manage_areas'
  | 'submit_requests'
  | 'review_approve_requests'
  | 'allocate_resources'
  | 'approve_allocations'
  | 'dispatch_and_deliver'
  | 'manage_inventory'
  | 'delete_inventory'
  | 'manage_alternatives'
  | 'save_simulations'
  | 'manage_settings'
  | 'manage_users';

const ROLE_PERMISSIONS: Record<UserRole, Set<PermissionAction>> = {
  ADMINISTRATOR: new Set<PermissionAction>([
    'view_dashboard',
    'view_reports',
    'manage_disasters',
    'delete_disaster',
    'manage_areas',
    'submit_requests',
    'review_approve_requests',
    'allocate_resources',
    'approve_allocations',
    'dispatch_and_deliver',
    'manage_inventory',
    'delete_inventory',
    'manage_alternatives',
    'save_simulations',
    'manage_settings',
    'manage_users',
  ]),
  COORDINATOR: new Set<PermissionAction>([
    'view_dashboard',
    'view_reports',
    'manage_disasters',
    'manage_areas',
    'submit_requests',
    'review_approve_requests',
    'allocate_resources',
    'approve_allocations',
    'dispatch_and_deliver',
    'manage_inventory',
    'manage_alternatives',
    'save_simulations',
  ]),
  VIEWER: new Set<PermissionAction>(['view_dashboard', 'view_reports']),
};

const DEMO_ALLOWED_PERMISSIONS = new Set<PermissionAction>([
  'view_dashboard',
  'view_reports',
  'manage_disasters',
  'manage_areas',
  'submit_requests',
  'review_approve_requests',
  'allocate_resources',
  'approve_allocations',
  'dispatch_and_deliver',
  'manage_inventory',
  'delete_inventory',
  'manage_alternatives',
  'save_simulations',
  'manage_settings',
]);

export function canPerform(
  role: UserRole | null | undefined,
  mode: AppAccessMode,
  action: PermissionAction,
  accountStatus: AccountStatus = 'Active'
): boolean {
  if (mode === 'demo') {
    return DEMO_ALLOWED_PERMISSIONS.has(action);
  }
  if (mode !== 'authenticated' || !role || accountStatus !== 'Active') {
    return false;
  }
  return ROLE_PERMISSIONS[role]?.has(action) ?? false;
}

export function isRouteAllowed(
  page: PageId,
  role: UserRole | null | undefined,
  mode: AppAccessMode
): boolean {
  if (mode === 'demo') {
    return page !== 'users' && page !== 'profile';
  }
  if (mode !== 'authenticated' || !role) {
    return false;
  }
  if (page === 'users') {
    return role === 'ADMINISTRATOR';
  }
  return true;
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'ADMINISTRATOR':
      return 'Administrator';
    case 'COORDINATOR':
      return 'Disaster Coordinator';
    case 'VIEWER':
      return 'Viewer / Analyst';
  }
}

export const ROLE_CAPABILITIES: Record<
  UserRole,
  { summary: string; allowed: string[]; restricted: string[] }
> = {
  ADMINISTRATOR: {
    summary: 'Full operational command, governance thresholds, and user role administration.',
    allowed: [
      'Manage all disasters, affected areas, inventory, and allocations',
      'Approve requests, dispatch convoys, and confirm field deliveries',
      'Modify priority thresholds, reset workspace data, and manage user roles',
    ],
    restricted: ['Cannot demote or remove the last active Administrator account'],
  },
  COORDINATOR: {
    summary: 'Frontline disaster operations, triage, resource allocation, and dispatch tracking.',
    allowed: [
      'Register and update disasters and affected sector assessments',
      'Approve relief requests, commit smart allocations, and track deliveries',
      'Adjust stock levels, approve substitute items, and save simulations',
    ],
    restricted: [
      'Cannot modify system governance thresholds or wipe workspace data',
      'Cannot delete inventory lines or assign user roles',
    ],
  },
  VIEWER: {
    summary: 'Read-only analytical access across operational dashboards, maps, and exports.',
    allowed: [
      'Inspect Overview KPIs, Affected Areas, Inventory, and Relief Gaps',
      'Explore Smart Allocation rankings, Tactical Map, and What-If Simulator',
      'Export CSV, download operational summaries, and query AI briefing assistant',
    ],
    restricted: [
      'Cannot submit/approve requests, allocate stock, or dispatch deliveries',
      'Cannot modify inventory, disaster records, system settings, or user roles',
    ],
  },
};

export interface SignUpValidationInput {
  fullName: string;
  email: string;
  organization: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
}

export function validateEmailAddress(email: string): boolean {
  const trimmed = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed) && trimmed.length <= 254;
}

export function validatePasswordStrength(password: string): {
  valid: boolean;
  reason?: string;
} {
  if (password.length < 8) {
    return { valid: false, reason: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return { valid: false, reason: 'Password must include at least one letter and one number.' };
  }
  return { valid: true };
}

export function validateSignUpForm(input: SignUpValidationInput): {
  valid: boolean;
  error?: string;
} {
  if (input.fullName.trim().length < 2) {
    return { valid: false, error: 'Please enter your full name (at least 2 characters).' };
  }
  if (input.fullName.trim().length > 120) {
    return { valid: false, error: 'Full name must be 120 characters or fewer.' };
  }
  if (!validateEmailAddress(input.email)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  if (input.organization.trim().length > 140) {
    return { valid: false, error: 'Organization name must be 140 characters or fewer.' };
  }
  const pwCheck = validatePasswordStrength(input.password);
  if (!pwCheck.valid) {
    return { valid: false, error: pwCheck.reason };
  }
  if (input.password !== input.confirmPassword) {
    return { valid: false, error: 'Passwords do not match.' };
  }
  if (!input.acceptedTerms) {
    return {
      valid: false,
      error: 'Please acknowledge the operational governance & privacy notice to register.',
    };
  }
  return { valid: true };
}
