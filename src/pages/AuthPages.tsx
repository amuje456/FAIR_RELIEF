import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Play,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { validateEmailAddress, validateSignUpForm } from '../auth/permissions';

const AuthShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { navigateAuthScreen } = useAuth();
  return (
    <div className="min-h-screen bg-[#0B1120] text-[#F1F5F9] flex flex-col">
      {/* Subtle tactical grid background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-30"
        style={{
          backgroundImage:
            'radial-gradient(circle at 18% 12%, rgba(56, 189, 248, 0.14), transparent 42%), radial-gradient(circle at 82% 88%, rgba(45, 212, 191, 0.12), transparent 42%), linear-gradient(to right, rgba(38, 54, 77, 0.25) 1px, transparent 1px), linear-gradient(to bottom, rgba(38, 54, 77, 0.25) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 100% 100%, 48px 48px, 48px 48px',
        }}
      />

      {/* Top Auth Header */}
      <header className="relative z-10 border-b border-[#26364D] bg-[#0E1627]/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <button
            type="button"
            onClick={() => navigateAuthScreen('landing')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-sky-500/35 bg-sky-500/15 text-sky-400">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="font-display text-sm font-bold tracking-tight text-white">
                FAIRRELIEF
              </div>
              <div className="text-[11px] text-slate-400">
                Equitable Disaster Response Platform
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2 text-xs">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-[#26364D] bg-[#151F32] px-2.5 py-1 text-[11px] font-mono text-teal-300">
              <Activity className="h-3 w-3" aria-hidden="true" />
              HUMAN-SUPERVISED COMMAND
            </span>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-8">
        {children}
      </main>
    </div>
  );
};

export const AuthLoadingScreen: React.FC = () => (
  <div className="min-h-screen bg-[#0B1120] text-[#F1F5F9] flex items-center justify-center p-6">
    <div className="rounded-lg border border-[#26364D] bg-[#151F32] px-6 py-5 flex items-center gap-3.5 shadow-2xl">
      <div className="h-5 w-5 rounded-full border-2 border-sky-400 border-t-transparent animate-spin" />
      <div>
        <div className="font-display text-sm font-semibold text-white">FAIRRELIEF</div>
        <div className="text-xs text-slate-400">Verifying authenticated session...</div>
      </div>
    </div>
  </div>
);

export const LandingScreen: React.FC = () => {
  const { navigateAuthScreen, enterDemoMode } = useAuth();

  return (
    <AuthShell>
      <div className="mx-auto w-full max-w-5xl grid grid-cols-1 gap-8 lg:grid-cols-12 items-center">
        {/* Left Hero */}
        <section className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-md border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-mono text-sky-300">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            DISASTER LOGISTICS &amp; EQUITY DECISION SUPPORT
          </div>

          <div className="space-y-2.5">
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
              FAIRRELIEF
            </h1>
            <h2 className="font-display text-lg sm:text-xl font-semibold text-teal-300">
              Intelligent &amp; Equitable Disaster Resource Allocation
            </h2>
            <p className="text-sm font-medium italic text-sky-200">
              &ldquo;Every resource matters. Every life matters.&rdquo;
            </p>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
            A disaster-response decision-support platform designed to help coordinators
            prioritize affected communities, manage relief resources, identify shortages, and
            improve equitable distribution.
          </p>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => navigateAuthScreen('signin')}
              className="inline-flex items-center gap-2 rounded-md bg-sky-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-500 transition-colors"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Sign In
            </button>
            <button
              type="button"
              onClick={() => navigateAuthScreen('signup')}
              className="inline-flex items-center gap-2 rounded-md border border-[#26364D] bg-[#151F32] px-5 py-2.5 text-xs font-semibold text-white hover:border-sky-400/60 hover:bg-[#1B2940] transition-colors"
            >
              <UserPlus className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
              Create Account
            </button>
            <button
              type="button"
              onClick={() => enterDemoMode('overview')}
              className="inline-flex items-center gap-2 rounded-md border border-teal-500/40 bg-teal-500/10 px-5 py-2.5 text-xs font-semibold text-teal-200 hover:bg-teal-500/20 transition-colors"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Explore FAIRRELIEF Demo
            </button>
          </div>
        </section>

        {/* Right Command Preview Card */}
        <aside className="lg:col-span-5 rounded-lg border border-[#26364D] bg-[#151F32]/95 p-5 sm:p-6 space-y-4 shadow-2xl">
          <div className="flex items-center justify-between border-b border-[#26364D] pb-3">
            <div>
              <div className="text-[11px] font-mono text-sky-400">OPERATIONAL PIPELINE</div>
              <div className="text-sm font-semibold text-white">Human-in-the-Loop Command</div>
            </div>
            <ShieldCheck className="h-5 w-5 text-teal-400" aria-hidden="true" />
          </div>

          <div className="space-y-3 text-xs">
            {[
              {
                step: '01 · PRIORITIZE',
                text: 'Multi-factor scoring across severity, shortage, medical urgency, and isolation delay.',
              },
              {
                step: '02 · ALLOCATE & DETECT',
                text: 'Constraint-checked distribution plans plus 6-category gap & neglect alerts.',
              },
              {
                step: '03 · SIMULATE & TRACK',
                text: 'Sandboxed What-If stress tests, tactical grid map, and delivery handovers.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-md border border-[#26364D] bg-[#0E1627]/80 p-3 space-y-1"
              >
                <div className="font-mono text-[11px] font-semibold text-sky-400">
                  {item.step}
                </div>
                <p className="text-slate-300 leading-relaxed">{item.text}</p>
              </div>
            ))}
          </div>

          <div className="rounded-md border border-teal-500/25 bg-teal-500/10 px-3 py-2.5 text-[11px] text-teal-100 leading-relaxed">
            Demo Mode loads the isolated <strong className="text-white">Operation Monsoon Shield</strong>{' '}
            fictional baseline with zero account required and never touches authenticated records.
          </div>
        </aside>
      </div>
    </AuthShell>
  );
};

export const SignInScreen: React.FC = () => {
  const {
    signInWithEmail,
    signInWithGoogle,
    navigateAuthScreen,
    enterDemoMode,
    authRedirectMessage,
    clearAuthRedirectMessage,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    clearAuthRedirectMessage();
    if (!validateEmailAddress(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    setSubmitting(true);
    const res = await signInWithEmail(email, password, rememberMe);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Unable to sign in.');
    }
  };

  const handleGoogle = async () => {
    setError('');
    clearAuthRedirectMessage();
    setGoogleSubmitting(true);
    const res = await signInWithGoogle(rememberMe);
    setGoogleSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Google sign-in failed.');
    }
  };

  return (
    <AuthShell>
      <div className="w-full max-w-md rounded-lg border border-[#26364D] bg-[#151F32] p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="space-y-1">
          <div className="text-[11px] font-mono text-sky-400">SECURE ACCESS</div>
          <h1 className="font-display text-xl font-bold text-white">Sign In to FAIRRELIEF</h1>
          <p className="text-xs text-slate-400">
            Access authenticated disaster-response workspaces with role-based permissions.
          </p>
        </div>

        {(authRedirectMessage || error) && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-md border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
          >
            <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
            <span>{error || authRedirectMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="signin-email" className="block text-xs font-medium text-slate-200 mb-1">
              Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                id="signin-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="coordinator@agency.org"
                className="w-full rounded-md border border-[#26364D] bg-[#0B1120] py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="signin-password" className="block text-xs font-medium text-slate-200">
                Password
              </label>
              <button
                type="button"
                onClick={() => navigateAuthScreen('forgot-password')}
                className="text-[11px] font-medium text-sky-400 hover:underline"
              >
                Forgot Password?
              </button>
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                id="signin-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-md border border-[#26364D] bg-[#0B1120] py-2 pl-9 pr-10 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-3.5 w-3.5 accent-sky-500"
            />
            Remember me on this device
          </label>

          <button
            type="submit"
            disabled={submitting || googleSubmitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
          >
            <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
            {!submitting && <ArrowRight className="h-3.5 w-3.5" />}
          </button>
        </form>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-[#26364D]" />
          <span className="mx-3 text-[11px] text-slate-400">or</span>
          <div className="flex-grow border-t border-[#26364D]" />
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={submitting || googleSubmitting}
          className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-[#26364D] bg-[#0E1627] px-4 py-2 text-xs font-medium text-white hover:border-sky-400/60 hover:bg-[#1B2940] disabled:opacity-50"
        >
          <span>{googleSubmitting ? 'Connecting to Google...' : 'Continue with Google'}</span>
        </button>

        <div className="border-t border-[#26364D] pt-4 flex flex-col gap-2.5 text-xs">
          <div className="flex items-center justify-between text-slate-400">
            <span>Need an operator account?</span>
            <button
              type="button"
              onClick={() => navigateAuthScreen('signup')}
              className="font-semibold text-sky-400 hover:underline"
            >
              Create Account
            </button>
          </div>
          <button
            type="button"
            onClick={() => enterDemoMode('overview')}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-teal-500/35 bg-teal-500/10 px-3 py-2 text-xs font-medium text-teal-200 hover:bg-teal-500/20"
          >
            <Play className="h-3 w-3" />
            Return to Demo Mode
          </button>
        </div>
      </div>
    </AuthShell>
  );
};

export const SignUpScreen: React.FC = () => {
  const { signUpWithEmail, navigateAuthScreen, enterDemoMode } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [organization, setOrganization] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const check = validateSignUpForm({
      fullName,
      email,
      organization,
      password,
      confirmPassword,
      acceptedTerms,
    });
    if (!check.valid) {
      setError(check.error ?? 'Please check your registration details.');
      return;
    }
    setSubmitting(true);
    const res = await signUpWithEmail({
      fullName,
      email,
      organization,
      password,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Unable to create account.');
    }
  };

  return (
    <AuthShell>
      <div className="w-full max-w-md rounded-lg border border-[#26364D] bg-[#151F32] p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="space-y-1">
          <div className="text-[11px] font-mono text-teal-400">OPERATOR REGISTRATION</div>
          <h1 className="font-display text-xl font-bold text-white">Create FAIRRELIEF Account</h1>
          <p className="text-xs text-slate-400">
            New accounts start with read-only <strong className="text-slate-200">Viewer / Analyst</strong>{' '}
            access until elevated by an Administrator.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-md border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
          >
            <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          <div>
            <label htmlFor="signup-name" className="block text-xs font-medium text-slate-200 mb-1">
              Full Name *
            </label>
            <input
              id="signup-name"
              type="text"
              autoComplete="name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Asha Verma"
              className="w-full rounded-md border border-[#26364D] bg-[#0B1120] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="signup-email" className="block text-xs font-medium text-slate-200 mb-1">
              Email Address *
            </label>
            <input
              id="signup-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@organization.org"
              className="w-full rounded-md border border-[#26364D] bg-[#0B1120] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="signup-org" className="block text-xs font-medium text-slate-200 mb-1">
              Organization Name <span className="text-slate-500">(optional)</span>
            </label>
            <input
              id="signup-org"
              type="text"
              autoComplete="organization"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              placeholder="e.g., Coastal Relief Logistics Cell"
              className="w-full rounded-md border border-[#26364D] bg-[#0B1120] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="signup-password" className="block text-xs font-medium text-slate-200 mb-1">
              Password *
            </label>
            <div className="relative">
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 chars, include letters & numbers"
                className="w-full rounded-md border border-[#26364D] bg-[#0B1120] py-2 pl-3 pr-10 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="signup-confirm" className="block text-xs font-medium text-slate-200 mb-1">
              Confirm Password *
            </label>
            <div className="relative">
              <input
                id="signup-confirm"
                type={showConfirm ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full rounded-md border border-[#26364D] bg-[#0B1120] py-2 pl-3 pr-10 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                {showConfirm ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <label className="flex items-start gap-2 pt-1 text-[11px] text-slate-300 cursor-pointer leading-relaxed">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 accent-sky-500"
            />
            <span>
              I acknowledge FAIRRELIEF is an advisory decision-support platform requiring human
              operational verification and agree to standard privacy &amp; audit practices.
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>{submitting ? 'Creating Account...' : 'Create Account'}</span>
          </button>
        </form>

        <div className="border-t border-[#26364D] pt-4 flex items-center justify-between text-xs text-slate-400">
          <button
            type="button"
            onClick={() => navigateAuthScreen('signin')}
            className="font-semibold text-sky-400 hover:underline"
          >
            Sign In Instead
          </button>
          <button
            type="button"
            onClick={() => enterDemoMode('overview')}
            className="text-teal-300 hover:underline"
          >
            Explore Demo
          </button>
        </div>
      </div>
    </AuthShell>
  );
};

export const ForgotPasswordScreen: React.FC = () => {
  const { sendPasswordReset, navigateAuthScreen } = useAuth();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sentMessage, setSentMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSentMessage('');
    if (!validateEmailAddress(email)) {
      setError('Please enter a valid registered email address.');
      return;
    }
    setSubmitting(true);
    const res = await sendPasswordReset(email);
    setSubmitting(false);
    if (res.ok) {
      setSentMessage(
        `Password reset instructions have been dispatched to ${email.trim()} if an account exists for that address.`
      );
    } else {
      setError(res.error ?? 'Could not send password reset email.');
    }
  };

  return (
    <AuthShell>
      <div className="w-full max-w-md rounded-lg border border-[#26364D] bg-[#151F32] p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="space-y-1">
          <div className="text-[11px] font-mono text-sky-400">ACCOUNT RECOVERY</div>
          <h1 className="font-display text-xl font-bold text-white">Reset Your Password</h1>
          <p className="text-xs text-slate-400">
            Enter your registered email address and we will send a Firebase Authentication password
            reset link.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-md border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
          >
            <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {sentMessage && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>{sentMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="reset-email" className="block text-xs font-medium text-slate-200 mb-1">
              Registered Email Address
            </label>
            <input
              id="reset-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@agency.org"
              className="w-full rounded-md border border-[#26364D] bg-[#0B1120] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
          >
            {submitting ? 'Sending Reset Email...' : 'Send Reset Email'}
          </button>
        </form>

        <div className="border-t border-[#26364D] pt-4">
          <button
            type="button"
            onClick={() => navigateAuthScreen('signin')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign In
          </button>
        </div>
      </div>
    </AuthShell>
  );
};
