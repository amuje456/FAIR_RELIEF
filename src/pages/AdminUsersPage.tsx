import React, { useState } from 'react';
import { ShieldCheck, Users } from 'lucide-react';
import { getRoleLabel } from '../auth/permissions';
import { useAuth, type ManagedUserRow } from '../context/AuthContext';
import { useFairRelief } from '../context/FairReliefContext';
import type { AccountStatus, UserRole } from '../types/fairrelief';
import { ConfirmDialog, EmptyState, SectionHeader, StatusLabel } from '../components/ui/Primitives';

export const AdminUsersPage: React.FC = () => {
  const { userProfile, managedUsers, adminUpdateUserRole } = useAuth();
  const { pushToast } = useFairRelief();

  const [pendingChange, setPendingChange] = useState<{
    user: ManagedUserRow;
    nextRole: UserRole;
    nextStatus: AccountStatus;
  } | null>(null);
  const [updating, setUpdating] = useState(false);

  if (userProfile?.role !== 'ADMINISTRATOR') {
    return (
      <EmptyState
        title="Administrator Access Required"
        description="User and role governance is restricted to authenticated Administrator accounts."
      />
    );
  }

  const handleConfirm = async () => {
    if (!pendingChange) return;
    setUpdating(true);
    const res = await adminUpdateUserRole(
      pendingChange.user.uid,
      pendingChange.nextRole,
      pendingChange.nextStatus
    );
    setUpdating(false);
    setPendingChange(null);
    if (res.ok) {
      pushToast({
        type: 'success',
        title: 'User Role Updated',
        description: `${pendingChange.user.fullName} is now ${getRoleLabel(pendingChange.nextRole)} (${pendingChange.nextStatus}).`,
      });
    } else {
      pushToast({
        type: 'error',
        title: 'Role Update Rejected',
        description: res.error ?? 'Insufficient permissions or security rule violation.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="User & Role Governance"
        subtitle="Assign operational permissions across registered FAIRRELIEF accounts. Public registration always starts as Viewer / Analyst."
      />

      <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-xs text-ink flex items-start gap-2.5">
        <ShieldCheck className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Role changes write atomically to Firestore <code className="font-mono">userRoles</code>,{' '}
          <code className="font-mono">users</code>, and <code className="font-mono">admins</code>{' '}
          collections and are enforced by Firestore Security Rules. Note: AI Studio Starter Tier
          projects do not run Admin SDK custom claims on the server, so database rules enforce RBAC
          against these trusted role documents.
        </p>
      </div>

      {managedUsers.length === 0 ? (
        <EmptyState
          title="No registered workspace users found"
          description="Registered operator profiles will appear here once accounts sign in."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line text-muted">
                <th className="px-4 py-3 font-medium">Operator</th>
                <th className="px-4 py-3 font-medium">Organization</th>
                <th className="px-4 py-3 font-medium">Current Role</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Assign Role</th>
                <th className="px-4 py-3 font-medium">Account Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {managedUsers.map((u) => {
                const isSelf = u.uid === userProfile.uid;
                return (
                  <tr key={u.uid} className="hover:bg-elevated/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-medium text-ink">
                        <Users className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                        <span>{u.fullName}</span>
                        {isSelf && (
                          <span className="font-mono text-[10px] text-sky-600 dark:text-sky-400">
                            (You)
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-muted">{u.uid}</div>
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {u.organization || <span className="italic">Not specified</span>}
                    </td>
                    <td className="px-4 py-3 font-medium text-ink">{getRoleLabel(u.role)}</td>
                    <td className="px-4 py-3">
                      <StatusLabel
                        status={u.accountStatus === 'Active' ? 'Adequate' : 'Rejected'}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Assign role for ${u.fullName}`}
                        value={u.role}
                        disabled={updating}
                        onChange={(e) =>
                          setPendingChange({
                            user: u,
                            nextRole: e.target.value as UserRole,
                            nextStatus: u.accountStatus,
                          })
                        }
                        className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
                      >
                        <option value="VIEWER">Viewer / Analyst</option>
                        <option value="COORDINATOR">Disaster Coordinator</option>
                        <option value="ADMINISTRATOR">Administrator</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Account status for ${u.fullName}`}
                        value={u.accountStatus}
                        disabled={updating}
                        onChange={(e) =>
                          setPendingChange({
                            user: u,
                            nextRole: u.role,
                            nextStatus: e.target.value as AccountStatus,
                          })
                        }
                        className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
                      >
                        <option value="Active">Active</option>
                        <option value="Suspended">Suspended</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingChange)}
        title="Confirm Role or Access Change"
        message={
          pendingChange
            ? `Update ${pendingChange.user.fullName} to ${getRoleLabel(pendingChange.nextRole)} (${pendingChange.nextStatus})? Changes take effect immediately across Firestore rules.`
            : ''
        }
        confirmLabel={updating ? 'Updating...' : 'Confirm Change'}
        onConfirm={() => void handleConfirm()}
        onCancel={() => setPendingChange(null)}
      />
    </div>
  );
};
