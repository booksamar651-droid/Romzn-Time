import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import type { PublicAppState } from '../types';

interface AdminLoginPageProps {
  state: PublicAppState;
  flashMessage?: string | null;
  onClearFlash?: () => void;
  onAuthenticated: (token: string, username: string) => void;
  onBackToPublic: () => void;
}

type AuthMode = 'login' | 'setup' | 'forgot';

function evaluatePasswordStrength(pw: string) {
  return {
    length: pw.length >= 8,
    upper: /[A-Z]/.test(pw),
    lower: /[a-z]/.test(pw),
    number: /[0-9]/.test(pw),
    special: /[^A-Za-z0-9]/.test(pw),
  };
}

function isStrongPassword(pw: string): boolean {
  const s = evaluatePasswordStrength(pw);
  return s.length && s.upper && s.lower && s.number && s.special;
}

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({
  state,
  flashMessage,
  onClearFlash,
  onAuthenticated,
  onBackToPublic,
}) => {
  const setupRequired = state.adminStatus.setupRequired;
  const [mode, setMode] = useState<AuthMode>(setupRequired ? 'setup' : 'login');

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Setup fields
  const [setupUsername, setSetupUsername] = useState('admin');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(false);
  const [showSetupConfirm, setShowSetupConfirm] = useState(false);

  // Recovery code display after setup or reset
  const [issuedRecoveryCode, setIssuedRecoveryCode] = useState<string | null>(null);
  const [pendingTokenAfterSetup, setPendingTokenAfterSetup] = useState<{
    token: string;
    username: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Forgot password fields
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetNew, setShowResetNew] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const activeMode: AuthMode = setupRequired ? 'setup' : mode;
  const setupChecks = evaluatePasswordStrength(setupPassword);
  const resetChecks = evaluatePasswordStrength(resetNewPassword);

  const copyRecoveryCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    onClearFlash?.();
    setBusy(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      const data = (await res.json()) as {
        token?: string;
        admin?: { username?: string };
        error?: string;
      };
      if (!res.ok || !data.token) {
        setError(data.error || 'Invalid credentials.');
        return;
      }
      setPassword('');
      onAuthenticated(data.token, data.admin?.username || identifier.trim() || 'admin');
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!isStrongPassword(setupPassword)) {
      setError('Please satisfy all strong password requirements.');
      return;
    }
    if (setupPassword !== setupConfirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/admin/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: setupUsername.trim(),
          email: setupEmail.trim(),
          password: setupPassword,
          confirmPassword: setupConfirm,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        recoveryCode?: string;
        admin?: { username?: string };
        error?: string;
      };
      if (!res.ok || !data.token) {
        setError(data.error || 'Unable to complete admin setup.');
        return;
      }
      setSetupPassword('');
      setSetupConfirm('');
      if (data.recoveryCode) {
        setIssuedRecoveryCode(data.recoveryCode);
        setPendingTokenAfterSetup({
          token: data.token,
          username: data.admin?.username || setupUsername.trim(),
        });
      } else {
        onAuthenticated(data.token, data.admin?.username || setupUsername.trim());
      }
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!isStrongPassword(resetNewPassword)) {
      setError('Please satisfy all strong password requirements.');
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/admin/forgot-password/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: resetEmail.trim(),
          recoveryCode: resetCode.trim(),
          newPassword: resetNewPassword,
          confirmNewPassword: resetConfirmPassword,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        nextRecoveryCode?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || 'Could not reset password.');
        return;
      }
      setResetCode('');
      setResetNewPassword('');
      setResetConfirmPassword('');
      if (data.nextRecoveryCode) {
        setIssuedRecoveryCode(data.nextRecoveryCode);
        setPendingTokenAfterSetup(null);
      }
      setSuccessMsg(
        data.message || 'Password reset successful. Please sign in with your new password.'
      );
      setMode('login');
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const renderStrengthChecklist = (checks: ReturnType<typeof evaluatePasswordStrength>) => {
    const score = [checks.length, checks.upper, checks.lower, checks.number, checks.special].filter(Boolean).length;
    const label = score === 0 ? 'Enter password' : score <= 2 ? 'Weak' : score === 3 ? 'Fair' : score === 4 ? 'Good' : 'Strong';
    const barColor = score <= 2 ? 'bg-[#9A3412]' : score === 3 ? 'bg-[#C27803]' : score === 4 ? 'bg-[#9A6B25]' : 'bg-[#0F5132]';
    const textColor = score === 0 ? 'text-[#565D5A]' : score <= 2 ? 'text-[#9A3412]' : score <= 4 ? 'text-[#9A6B25]' : 'text-[#0F5132]';
    return (
      <div className="mt-2 space-y-2">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#565D5A]">Password strength</span>
            <span className={`font-semibold ${textColor}`}>{label}</span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {[1, 2, 3, 4, 5].map((seg) => (
              <span
                key={seg}
                className={`h-1.5 rounded-full transition-colors ${
                  score >= seg ? barColor : 'bg-[#191C1B]/10'
                }`}
              />
            ))}
          </div>
        </div>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
          {[
            ['length', '8+ characters'],
            ['upper', 'Uppercase (A-Z)'],
            ['lower', 'Lowercase (a-z)'],
            ['number', 'Number (0-9)'],
            ['special', 'Special (!@#$...)'],
          ].map(([key, itemLabel]) => {
            const ok = checks[key as keyof typeof checks];
            return (
              <li
                key={key}
                className={`inline-flex items-center gap-1.5 ${
                  ok ? 'text-[#0F5132] font-medium' : 'text-[#565D5A]'
                }`}
              >
                <span
                  className={`inline-block h-1.5 w-1.5 rounded-full ${
                    ok ? 'bg-[#0F5132]' : 'bg-[#191C1B]/20'
                  }`}
                  aria-hidden="true"
                />
                {itemLabel}
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  // One-time recovery code acknowledgement card after setup or password reset
  if (issuedRecoveryCode) {
    return (
      <div className="min-h-screen bg-[#F8F6F1] px-4 py-12 flex items-center justify-center">
        <div className="w-full max-w-md rounded-2xl border border-[#9A6B25]/30 bg-white p-8 shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#9A6B25]/12 text-[#9A6B25]">
            <KeyRound className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display mt-5 text-2xl font-medium text-[#191C1B]">
            Save Your One-Time Recovery Code
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#565D5A]">
            Store this code somewhere safe offline. It will not be shown again and is required if you ever need to reset a forgotten admin password.
          </p>

          <div className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-[#191C1B]/15 bg-[#F8F6F1] px-4 py-3.5">
            <code className="font-mono text-base font-semibold tracking-wider text-[#0F5132] tabular-nums select-all">
              {issuedRecoveryCode}
            </code>
            <button
              type="button"
              onClick={() => void copyRecoveryCode(issuedRecoveryCode)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#191C1B]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#191C1B] hover:bg-[#EFECE5] cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedCode ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#0F5132]" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = pendingTokenAfterSetup;
              setIssuedRecoveryCode(null);
              setPendingTokenAfterSetup(null);
              if (next) {
                onAuthenticated(next.token, next.username);
              }
            }}
            className="mt-6 w-full rounded-lg bg-[#0F5132] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0A3622] transition-colors cursor-pointer"
          >
            {pendingTokenAfterSetup ? 'I Saved It — Open Admin Dashboard' : 'I Saved It — Return to Sign In'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F6F1] text-[#191C1B] flex flex-col">
      {/* Minimal Dedicated Auth Header */}
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-5">
        <button
          type="button"
          onClick={onBackToPublic}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#565D5A] hover:text-[#191C1B] transition-colors cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Public Portal
        </button>
        <span className="font-display text-base font-semibold text-[#0F5132]">
          {state.pwaConfig.shortName}
        </span>
      </div>

      {/* Centered Card */}
      <div className="flex flex-1 items-center justify-center px-4 pb-16 pt-4">
        <div className="w-full max-w-md rounded-2xl border border-[#191C1B]/12 bg-white p-7 sm:p-9 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0F5132]/10 text-[#0F5132] shrink-0">
              {activeMode === 'forgot' ? (
                <KeyRound className="h-5 w-5" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9A6B25]">
                Authorized Access Only
              </p>
              <h1 className="font-display text-2xl font-medium text-[#191C1B] leading-tight">
                {activeMode === 'setup'
                  ? 'Initial Admin Setup'
                  : activeMode === 'forgot'
                    ? 'Reset Admin Password'
                    : 'Admin Sign In'}
              </h1>
            </div>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-[#565D5A]">
            {activeMode === 'setup'
              ? 'Create the Super Admin account for Jamia Islamia Ramadan Portal. Passwords are stored securely hashed with scrypt.'
              : activeMode === 'forgot'
                ? 'Verify your registered admin email and one-time recovery code to set a new strong password.'
                : 'Sign in with your administrator credentials to manage timetables, voice alerts, notices, and website settings.'}
          </p>

          {(flashMessage || successMsg) && (
            <div
              role="status"
              className="mt-5 flex items-start gap-2 rounded-lg border border-[#0F5132]/25 bg-[#0F5132]/8 px-3.5 py-2.5 text-xs font-medium text-[#0F5132]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{successMsg || flashMessage}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2 rounded-lg border border-[#9A3412]/25 bg-[#9A3412]/8 px-3.5 py-2.5 text-xs font-medium text-[#9A3412]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* SIGN IN FORM */}
          {activeMode === 'login' && (
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              {!state.adminStatus.hasEnvPasscode && (
                <div>
                  <label htmlFor="admin-identifier" className="block text-xs font-medium text-[#565D5A]">
                    Username or Email
                  </label>
                  <input
                    id="admin-identifier"
                    type="text"
                    required
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="admin or admin@example.com"
                    className="mt-1.5 w-full rounded-lg border border-[#191C1B]/20 bg-[#F8F6F1] px-3.5 py-2.5 text-sm text-[#191C1B] focus:border-[#0F5132] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label htmlFor="admin-password" className="block text-xs font-medium text-[#565D5A]">
                  {state.adminStatus.hasEnvPasscode ? 'Admin Passcode' : 'Password'}
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full rounded-lg border border-[#191C1B]/20 bg-[#F8F6F1] px-3.5 py-2.5 pr-11 text-sm text-[#191C1B] focus:border-[#0F5132] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#565D5A] hover:text-[#191C1B] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F5132] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0A3622] transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                {busy ? 'Verifying...' : 'Sign In to Admin Panel'}
              </button>

              {!state.adminStatus.hasEnvPasscode && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setSuccessMsg(null);
                      setMode('forgot');
                    }}
                    className="text-xs font-medium text-[#0F5132] hover:underline cursor-pointer"
                  >
                    Forgot password? Reset with recovery code
                  </button>
                </div>
              )}
            </form>
          )}

          {/* FIRST-RUN SETUP FORM */}
          {activeMode === 'setup' && (
            <form onSubmit={handleSetup} className="mt-6 space-y-4">
              <div>
                <label htmlFor="setup-username" className="block text-xs font-medium text-[#565D5A]">
                  Admin Username
                </label>
                <input
                  id="setup-username"
                  type="text"
                  required
                  minLength={3}
                  value={setupUsername}
                  onChange={(e) => setSetupUsername(e.target.value)}
                  placeholder="admin"
                  className="mt-1.5 w-full rounded-lg border border-[#191C1B]/20 bg-[#F8F6F1] px-3.5 py-2.5 text-sm text-[#191C1B] focus:border-[#0F5132] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="setup-email" className="block text-xs font-medium text-[#565D5A]">
                  Registered Recovery Email
                </label>
                <input
                  id="setup-email"
                  type="email"
                  required
                  value={setupEmail}
                  onChange={(e) => setSetupEmail(e.target.value)}
                  placeholder="admin@jamia-kharibari.org"
                  className="mt-1.5 w-full rounded-lg border border-[#191C1B]/20 bg-[#F8F6F1] px-3.5 py-2.5 text-sm text-[#191C1B] focus:border-[#0F5132] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="setup-password" className="block text-xs font-medium text-[#565D5A]">
                  New Strong Password
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="setup-password"
                    type={showSetupPassword ? 'text' : 'password'}
                    required
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full rounded-lg border border-[#191C1B]/20 bg-[#F8F6F1] px-3.5 py-2.5 pr-11 text-sm text-[#191C1B] focus:border-[#0F5132] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showSetupPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowSetupPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#565D5A] hover:text-[#191C1B] cursor-pointer"
                  >
                    {showSetupPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {renderStrengthChecklist(setupChecks)}
              </div>

              <div>
                <label htmlFor="setup-confirm" className="block text-xs font-medium text-[#565D5A]">
                  Confirm Password
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="setup-confirm"
                    type={showSetupConfirm ? 'text' : 'password'}
                    required
                    value={setupConfirm}
                    onChange={(e) => setSetupConfirm(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full rounded-lg border border-[#191C1B]/20 bg-[#F8F6F1] px-3.5 py-2.5 pr-11 text-sm text-[#191C1B] focus:border-[#0F5132] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showSetupConfirm ? 'Hide password' : 'Show password'}
                    onClick={() => setShowSetupConfirm((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#565D5A] hover:text-[#191C1B] cursor-pointer"
                  >
                    {showSetupConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-[#0F5132] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0A3622] transition-colors disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Creating Account...' : 'Create Admin Account'}
              </button>
            </form>
          )}

          {/* FORGOT PASSWORD / RECOVERY RESET FORM */}
          {activeMode === 'forgot' && (
            <form onSubmit={handleForgotReset} className="mt-6 space-y-4">
              <div>
                <label htmlFor="reset-email" className="block text-xs font-medium text-[#565D5A]">
                  Registered Admin Email
                </label>
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="Enter registered email"
                  className="mt-1.5 w-full rounded-lg border border-[#191C1B]/20 bg-[#F8F6F1] px-3.5 py-2.5 text-sm text-[#191C1B] focus:border-[#0F5132] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="reset-code" className="block text-xs font-medium text-[#565D5A]">
                  Recovery Code or 6-Digit Reset OTP
                </label>
                <input
                  id="reset-code"
                  type="text"
                  required
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value.toUpperCase())}
                  placeholder="XXXX-XXXX-XXXX-XXXX or 123456"
                  className="mt-1.5 w-full rounded-lg border border-[#191C1B]/20 bg-[#F8F6F1] px-3.5 py-2.5 font-mono text-sm tracking-wider text-[#191C1B] focus:border-[#0F5132] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="reset-new-pw" className="block text-xs font-medium text-[#565D5A]">
                  New Strong Password
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="reset-new-pw"
                    type={showResetNew ? 'text' : 'password'}
                    required
                    value={resetNewPassword}
                    onChange={(e) => setResetNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full rounded-lg border border-[#191C1B]/20 bg-[#F8F6F1] px-3.5 py-2.5 pr-11 text-sm text-[#191C1B] focus:border-[#0F5132] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showResetNew ? 'Hide password' : 'Show password'}
                    onClick={() => setShowResetNew((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#565D5A] hover:text-[#191C1B] cursor-pointer"
                  >
                    {showResetNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {renderStrengthChecklist(resetChecks)}
              </div>

              <div>
                <label htmlFor="reset-confirm-pw" className="block text-xs font-medium text-[#565D5A]">
                  Confirm New Password
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="reset-confirm-pw"
                    type={showResetConfirm ? 'text' : 'password'}
                    required
                    value={resetConfirmPassword}
                    onChange={(e) => setResetConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    className="w-full rounded-lg border border-[#191C1B]/20 bg-[#F8F6F1] px-3.5 py-2.5 pr-11 text-sm text-[#191C1B] focus:border-[#0F5132] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showResetConfirm ? 'Hide password' : 'Show password'}
                    onClick={() => setShowResetConfirm((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#565D5A] hover:text-[#191C1B] cursor-pointer"
                  >
                    {showResetConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-[#9A6B25] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#7d561d] transition-colors disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Resetting...' : 'Reset Password'}
              </button>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('login');
                  }}
                  className="text-xs font-medium text-[#565D5A] hover:text-[#191C1B] cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
