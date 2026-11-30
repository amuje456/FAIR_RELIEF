import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  User,
} from 'lucide-react';
import { getRoleLabel, ROLE_CAPABILITIES } from '../auth/permissions';
import { useAuth } from '../context/AuthContext';
import { useFairRelief } from '../context/FairReliefContext';
import { SectionHeader } from '../components/ui/Primitives';

export const ProfilePage: React.FC = () => {
  const {
    userProfile,
    updateMyProfile,
    resendVerificationEmail,
    refreshAuthUser,
    signOutUser,
  } = useAuth();
  const { pushToast } = useFairRelief();

  const [fullName, setFullName] = useState(userProfile?.fullName ?? '');
  const [organization, setOrganization] = useState(userProfile?.organization ?? '');
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setFullName(userProfile?.fullName ?? '');
    setOrganization(userProfile?.organization ?? '');
  }, [userProfile?.fullName, userProfile?.organization]);

  if (!userProfile) return null;

  const caps = ROLE_CAPABILITIES[userProfile.role];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    const res = await updateMyProfile({ fullName, organization });
    setSaving(false);
    if (!res.ok) {
      setError(res.error ?? 'Failed to update profile.');
      return;
    }
    pushToast({ type: 'success', title: 'Profile Updated' });
  };

  const handleResendVerification = async () => {
    setVerifying(true);
    const res = await resendVerificationEmail();
    setVerifying(false);
    if (res.ok) {
      pushToast({
        type: 'info',
        title: 'Verification Email Sent',
        description: `Check ${userProfile.email} and click Refresh Status after confirming.`,
      });
    } else {
      pushToast({
        type: 'error',
        title: 'Verification Email Error',
        description: res.error ?? 'Could not send verification email.',
      });
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <SectionHeader
        title="My Account Profile"
        subtitle="Manage your FAIRRELIEF operator details, inspect your assigned role capabilities, and review session security."
        actions={
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="inline-flex items-center gap-1.5 rounded-md border border-line bg-elevated px-3.5 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-canvas"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Editable Profile Form */}
        <section className="lg:col-span-7 rounded-lg border border-line bg-surface p-5 space-y-4">
          <div className="flex items-center gap-3 border-b border-line pb-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-md border border-sky-500/30 bg-sky-500/15 text-sky-600 dark:text-sky-400">
              <User className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-ink truncate">{userProfile.fullName}</h2>
              <p className="text-xs text-muted truncate">{userProfile.email}</p>
            </div>
          </div>

          {error && (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-4 text-xs">
            <div>
              <label htmlFor="prof-name" className="block font-medium text-ink mb-1">
                Full Name
              </label>
              <input
                id="prof-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-ink focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="prof-email" className="block font-medium text-ink mb-1">
                Email Address
              </label>
              <input
                id="prof-email"
                type="email"
                disabled
                value={userProfile.email}
                className="w-full rounded-md border border-line bg-canvas/50 px-3 py-2 text-muted cursor-not-allowed"
              />
            </div>

            <div>
              <label htmlFor="prof-org" className="block font-medium text-ink mb-1">
                Organization
              </label>
              <input
                id="prof-org"
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="No organization provided"
                className="w-full rounded-md border border-line bg-canvas px-3 py-2 text-ink focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-md bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Profile Changes'}
              </button>
            </div>
          </form>
        </section>

        {/* Account Information & Verification */}
        <section
          id="account-details"
          className="lg:col-span-5 rounded-lg border border-line bg-surface p-5 space-y-4 text-xs"
        >
          <h2 className="text-sm font-semibold text-ink">Account Information</h2>
          <dl className="space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
              <dt className="text-muted">Assigned Role</dt>
              <dd className="font-mono font-semibold text-sky-600 dark:text-sky-400">
                {getRoleLabel(userProfile.role)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
              <dt className="text-muted">Account Status</dt>
              <dd className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                {userProfile.accountStatus}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
              <dt className="text-muted">Email Verification</dt>
              <dd className="inline-flex items-center gap-1 font-medium">
                {userProfile.emailVerified ? (
                  <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                    <MailCheck className="h-3.5 w-3.5" />
                    Verified
                  </span>
                ) : (
                  <span className="text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Pending
                  </span>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
              <dt className="text-muted">Auth Provider</dt>
              <dd className="font-mono text-ink">{userProfile.providerId}</dd>
            </div>
            <div className="space-y-1">
              <dt className="text-muted">User ID</dt>
              <dd className="font-mono text-[11px] text-ink break-all bg-canvas rounded border border-line px-2 py-1">
                {userProfile.uid}
              </dd>
            </div>
          </dl>

          {!userProfile.emailVerified && (
            <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 space-y-2">
              <div className="text-[11px] text-amber-700 dark:text-amber-200 leading-relaxed">
                Verify your email address to harden account security and bootstrap admin checks.
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleResendVerification()}
                  disabled={verifying}
                  className="rounded bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
                >
                  {verifying ? 'Sending...' : 'Send Verification Email'}
                </button>
                <button
                  type="button"
                  onClick={() => void refreshAuthUser()}
                  className="inline-flex items-center gap-1 rounded border border-line bg-elevated px-2.5 py-1 text-[11px] font-medium text-ink"
                >
                  <RefreshCw className="h-3 w-3" />
                  Refresh Status
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Role-Based Access Control Matrix */}
      <section className="rounded-lg border border-line bg-surface p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          <h2 className="text-sm font-semibold text-ink">
            Role Capabilities — {getRoleLabel(userProfile.role)}
          </h2>
        </div>
        <p className="text-xs text-muted">{caps.summary}</p>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
          <div className="rounded-md border border-line bg-canvas/70 p-4 space-y-2">
            <div className="font-semibold text-emerald-600 dark:text-emerald-400">
              Permitted Operations
            </div>
            <ul className="space-y-1.5 text-muted">
              {caps.allowed.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-md border border-line bg-canvas/70 p-4 space-y-2">
            <div className="font-semibold text-amber-600 dark:text-amber-400">
              Restricted Boundaries
            </div>
            <ul className="space-y-1.5 text-muted">
              {caps.restricted.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
};
