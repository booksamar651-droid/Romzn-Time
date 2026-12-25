import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Check,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { formatDateTime12h, formatTime12hFromDate } from '../lib/calendar';
import type { AdminSecurityState, BackupSnapshotMeta, PublicAppState } from '../types';

interface AdminSecurityTabProps {
  adminToken: string;
  focusSection?: 'overview' | 'change-password';
  onTokenInvalid: () => void;
  onPasswordChangedRelogin: (message: string) => void;
  onStateUpdated?: (next: PublicAppState) => void;
  onToast: (type: 'ok' | 'err', text: string) => void;
}

function checkPasswordRules(pw: string) {
  return {
    length: pw.length >= 8,
    upper: /[A-Z]/.test(pw),
    lower: /[a-z]/.test(pw),
    number: /[0-9]/.test(pw),
    special: /[^A-Za-z0-9]/.test(pw),
  };
}

function getStrengthMeta(pw: string): { score: number; label: string; colorClass: string; textClass: string } {
  if (!pw) return { score: 0, label: 'Enter password', colorClass: 'bg-[#191C1B]/10', textClass: 'text-[#565D5A]' };
  const r = checkPasswordRules(pw);
  const score = [r.length, r.upper, r.lower, r.number, r.special].filter(Boolean).length;
  if (score <= 2) return { score, label: 'Weak', colorClass: 'bg-[#9A3412]', textClass: 'text-[#9A3412]' };
  if (score === 3) return { score, label: 'Fair', colorClass: 'bg-[#C27803]', textClass: 'text-[#9A6B25]' };
  if (score === 4) return { score, label: 'Good', colorClass: 'bg-[#9A6B25]', textClass: 'text-[#9A6B25]' };
  return { score, label: 'Strong', colorClass: 'bg-[#0F5132]', textClass: 'text-[#0F5132]' };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const AdminSecurityTab: React.FC<AdminSecurityTabProps> = ({
  adminToken,
  focusSection = 'overview',
  onTokenInvalid,
  onPasswordChangedRelogin,
  onStateUpdated,
  onToast,
}) => {
  const [security, setSecurity] = useState<AdminSecurityState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Profile state
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');

  // Change password fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);

  // Recovery code regeneration & 15-min expiring OTP
  const [regenPassword, setRegenPassword] = useState('');
  const [newRecoveryCode, setNewRecoveryCode] = useState<string | null>(null);
  const [issuedOtp, setIssuedOtp] = useState<{ otp: string; expiresAt: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedOtp, setCopiedOtp] = useState(false);

  // Database backups state
  const [backups, setBackups] = useState<BackupSnapshotMeta[]>([]);
  const [backupReason, setBackupReason] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [confirmRestoreFile, setConfirmRestoreFile] = useState<string | null>(null);
  const [confirmDeleteFile, setConfirmDeleteFile] = useState<string | null>(null);

  const authHeaders = useCallback(
    (): HeadersInit => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    }),
    [adminToken]
  );

  const fetchSecurity = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/security', {
        headers: { Authorization: `Bearer ${adminToken}` },
        cache: 'no-store',
      });
      if (res.status === 401) {
        onTokenInvalid();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as AdminSecurityState;
      setSecurity(data);
      setUsername(data.profile.username);
      setEmail(data.profile.email);
    } finally {
      setLoading(false);
    }
  }, [adminToken, onTokenInvalid]);

  const fetchBackups = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/backups', {
        headers: { Authorization: `Bearer ${adminToken}` },
        cache: 'no-store',
      });
      if (res.status === 401) {
        onTokenInvalid();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { backups?: BackupSnapshotMeta[] };
      setBackups(Array.isArray(data.backups) ? data.backups : []);
    } catch {
      // ignore transient network error
    }
  }, [adminToken, onTokenInvalid]);

  useEffect(() => {
    void fetchSecurity();
    void fetchBackups();
  }, [fetchSecurity, fetchBackups]);

  const pwRules = checkPasswordRules(newPassword);
  const strength = getStrengthMeta(newPassword);
  const allRulesMet =
    pwRules.length && pwRules.upper && pwRules.lower && pwRules.number && pwRules.special;

  const handleIssueOtp = async () => {
    if (!regenPassword) {
      onToast('err', 'Enter your current password first to issue a 15-minute reset OTP.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/admin/security/issue-reset-otp', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ currentPassword: regenPassword }),
      });
      const data = (await res.json()) as {
        otp?: string;
        expiresAt?: string;
        security?: AdminSecurityState;
        error?: string;
      };
      if (!res.ok || !data.otp || !data.expiresAt) {
        onToast('err', data.error || 'Could not generate reset OTP.');
        return;
      }
      setRegenPassword('');
      setIssuedOtp({ otp: data.otp, expiresAt: data.expiresAt });
      if (data.security) setSecurity(data.security);
      onToast('ok', '15-minute single-use reset OTP issued.');
    } catch {
      onToast('err', 'Network error.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/admin/security/profile', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ username: username.trim(), email: email.trim() }),
      });
      if (res.status === 401) {
        onTokenInvalid();
        return;
      }
      const data = (await res.json()) as AdminSecurityState & { error?: string };
      if (!res.ok) {
        onToast('err', data.error || 'Could not update profile.');
        return;
      }
      setSecurity(data);
      onToast('ok', 'Admin username and recovery email updated.');
    } catch {
      onToast('err', 'Network error while updating profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (!allRulesMet) {
      setPwError('New password must satisfy all strong password requirements.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }
    if (currentPassword === newPassword) {
      setPwError('New password must be different from your current password.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmNewPassword,
        }),
      });
      if (res.status === 401) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        setPwError(errBody.error || 'Current password is incorrect.');
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        requiresRelogin?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setPwError(data.error || 'Could not change password.');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      onPasswordChangedRelogin(
        data.message ||
          'Password changed successfully. Please sign in again with your new password.'
      );
    } catch {
      setPwError('Network error while changing password.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerateRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regenPassword) return;
    setBusy(true);
    try {
      const res = await fetch('/api/admin/security/regenerate-recovery-code', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ currentPassword: regenPassword }),
      });
      const data = (await res.json()) as {
        recoveryCode?: string;
        security?: AdminSecurityState;
        error?: string;
      };
      if (!res.ok || !data.recoveryCode) {
        onToast('err', data.error || 'Could not regenerate recovery code.');
        return;
      }
      setRegenPassword('');
      setNewRecoveryCode(data.recoveryCode);
      if (data.security) setSecurity(data.security);
      onToast('ok', 'New recovery code generated. Save it safely offline.');
    } catch {
      onToast('err', 'Network error.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/security/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) return;
      const data = (await res.json()) as AdminSecurityState;
      setSecurity(data);
      onToast('ok', 'Active session revoked.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBackupBusy(true);
    try {
      const res = await fetch('/api/admin/backups', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          reason: backupReason.trim() || 'Manual backup',
        }),
      });
      if (res.status === 401) {
        onTokenInvalid();
        return;
      }
      const data = (await res.json()) as {
        created?: BackupSnapshotMeta;
        backups?: BackupSnapshotMeta[];
        error?: string;
      };
      if (!res.ok) {
        onToast('err', data.error || 'Could not create database backup.');
        return;
      }
      setBackupReason('');
      if (Array.isArray(data.backups)) setBackups(data.backups);
      void fetchSecurity();
      onToast('ok', 'Database snapshot created securely.');
    } catch {
      onToast('err', 'Network error while creating backup.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleDownloadBackup = async (filename: string) => {
    setBackupBusy(true);
    try {
      const res = await fetch(
        `/api/admin/backups/${encodeURIComponent(filename)}/download`,
        {
          headers: { Authorization: `Bearer ${adminToken}` },
          cache: 'no-store',
        }
      );
      if (res.status === 401) {
        onTokenInvalid();
        return;
      }
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        onToast('err', errBody.error || 'Could not download backup file.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast('ok', `Downloaded ${filename}.`);
    } catch {
      onToast('err', 'Network error while downloading backup.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestoreBackup = async (filename: string) => {
    setBackupBusy(true);
    try {
      const res = await fetch('/api/admin/backups/restore', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ filename }),
      });
      if (res.status === 401) {
        onTokenInvalid();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        state?: PublicAppState;
        backups?: BackupSnapshotMeta[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        onToast('err', data.error || 'Could not restore database snapshot.');
        return;
      }
      setConfirmRestoreFile(null);
      if (Array.isArray(data.backups)) setBackups(data.backups);
      if (data.state) onStateUpdated?.(data.state);
      void fetchSecurity();
      onToast('ok', 'Backup restored. Active admin credentials were preserved.');
    } catch {
      onToast('err', 'Network error while restoring backup.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleDeleteBackup = async (filename: string) => {
    setBackupBusy(true);
    try {
      const res = await fetch(`/api/admin/backups/${encodeURIComponent(filename)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (res.status === 401) {
        onTokenInvalid();
        return;
      }
      const data = (await res.json()) as { backups?: BackupSnapshotMeta[]; error?: string };
      if (!res.ok) {
        onToast('err', data.error || 'Could not delete backup.');
        return;
      }
      setConfirmDeleteFile(null);
      if (Array.isArray(data.backups)) setBackups(data.backups);
      void fetchSecurity();
      onToast('ok', 'Backup snapshot deleted.');
    } catch {
      onToast('err', 'Network error while deleting backup.');
    } finally {
      setBackupBusy(false);
    }
  };

  if (loading && !security) {
    return (
      <div className="space-y-4">
        <div className="h-44 animate-pulse rounded-xl bg-[#EFECE5]" />
        <div className="h-44 animate-pulse rounded-xl bg-[#EFECE5]" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Breadcrumb */}
      <div className="text-xs text-[#565D5A]">
        Settings <span className="mx-1.5 text-[#9A6B25]">/</span> Security Settings
        {focusSection === 'change-password' && (
          <>
            <span className="mx-1.5 text-[#9A6B25]">/</span>
            <span className="font-semibold text-[#0F5132]">Change Password</span>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Change Admin Password */}
        <section
          className={`${
            focusSection === 'change-password'
              ? 'lg:col-span-12 max-w-2xl border-[#0F5132]/30 ring-1 ring-[#0F5132]/15'
              : 'lg:col-span-7 border-[#191C1B]/10'
          } rounded-xl border bg-white p-6 sm:p-8 space-y-5`}
        >
          <div className="flex items-start gap-3 border-b border-[#191C1B]/8 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0F5132]/10 text-[#0F5132] shrink-0">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-xl font-medium text-[#191C1B]">
                Change Admin Password
              </h2>
              <p className="text-xs text-[#565D5A]">
                All passwords are hashed on the server using scrypt. Changing your password immediately signs out all active sessions.
              </p>
            </div>
          </div>

          {security?.profile.hasEnvPasscodeOverride && (
            <div className="flex items-start gap-2 rounded-lg border border-[#9A6B25]/30 bg-[#9A6B25]/8 p-3 text-xs text-[#9A6B25]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                An environment secret (<code>ADMIN_PASSCODE</code>) is currently set and overrides stored password login. Update it in Secrets to change the passcode.
              </span>
            </div>
          )}

          {pwError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[#9A3412]/25 bg-[#9A3412]/8 p-3 text-xs font-medium text-[#9A3412]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{pwError}</span>
            </div>
          )}

          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label htmlFor="sec-current-pw" className="block text-xs font-medium text-[#565D5A]">
                Current Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="sec-current-pw"
                  type={showCurrent ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  className="w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3.5 py-2.5 pr-11 text-sm"
                />
                <button
                  type="button"
                  aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                  onClick={() => setShowCurrent((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#565D5A] hover:text-[#191C1B] cursor-pointer"
                >
                  {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="sec-new-pw" className="block text-xs font-medium text-[#565D5A]">
                New Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="sec-new-pw"
                  type={showNew ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter strong new password"
                  className="w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3.5 py-2.5 pr-11 text-sm"
                />
                <button
                  type="button"
                  aria-label={showNew ? 'Hide new password' : 'Show new password'}
                  onClick={() => setShowNew((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#565D5A] hover:text-[#191C1B] cursor-pointer"
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {/* Visual Password Strength Meter */}
              <div className="mt-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#565D5A]">Password strength</span>
                  <span className={`font-semibold ${strength.textClass}`}>{strength.label}</span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {[1, 2, 3, 4, 5].map((seg) => (
                    <span
                      key={seg}
                      className={`h-1.5 rounded-full transition-colors ${
                        strength.score >= seg ? strength.colorClass : 'bg-[#191C1B]/10'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <ul className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] sm:grid-cols-3">
                {[
                  ['length', '8+ characters'],
                  ['upper', 'Uppercase (A-Z)'],
                  ['lower', 'Lowercase (a-z)'],
                  ['number', 'Number (0-9)'],
                  ['special', 'Special (!@#$...)'],
                ].map(([key, label]) => {
                  const ok = pwRules[key as keyof typeof pwRules];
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
                      {label}
                    </li>
                  );
                })}
              </ul>
            </div>

            <div>
              <label htmlFor="sec-confirm-pw" className="block text-xs font-medium text-[#565D5A]">
                Confirm New Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="sec-confirm-pw"
                  type={showConfirm ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3.5 py-2.5 pr-11 text-sm"
                />
                <button
                  type="button"
                  aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                  onClick={() => setShowConfirm((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#565D5A] hover:text-[#191C1B] cursor-pointer"
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || Boolean(security?.profile.hasEnvPasscodeOverride)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F5132] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0A3622] transition-colors cursor-pointer disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {busy ? 'Updating...' : 'Change Password'}
            </button>
          </form>
        </section>

        {/* Admin Profile & Recovery Code */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-xl border border-[#191C1B]/10 bg-white p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#0F5132]">
              <UserCheck className="h-4 w-4" aria-hidden="true" />
              <h2 className="font-display text-lg font-medium text-[#191C1B]">
                Admin Account Profile
              </h2>
            </div>
            <p className="text-xs text-[#565D5A]">
              Role: <strong className="text-[#191C1B]">Super Admin</strong>
              {security?.profile.passwordUpdatedAt && (
                <>
                  {' '}· Password updated{' '}
                  <span className="font-mono tabular-nums">
                    {new Date(security.profile.passwordUpdatedAt).toLocaleDateString()}
                  </span>
                </>
              )}
            </p>
            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#565D5A]">Username</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#565D5A]">
                  Registered Recovery Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-4 py-2 text-xs font-semibold text-[#191C1B] hover:bg-[#EFECE5] cursor-pointer disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                Save Profile
              </button>
            </form>
          </section>

          <section className="rounded-xl border border-[#9A6B25]/25 bg-white p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#9A6B25]">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <h2 className="font-display text-lg font-medium text-[#191C1B]">
                One-Time Recovery Code
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-[#565D5A]">
              Used with your registered email on the Forgot Password screen to securely regain access. Generating a new code invalidates the previous one.
            </p>
            {newRecoveryCode && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#9A6B25]/35 bg-[#F8F6F1] px-3 py-2.5">
                <code className="font-mono text-sm font-semibold tracking-wider text-[#0F5132] tabular-nums select-all">
                  {newRecoveryCode}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(newRecoveryCode);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-[#191C1B]/15 bg-white px-2.5 py-1 text-xs font-medium cursor-pointer"
                >
                  {copiedCode ? <Check className="h-3 w-3 text-[#0F5132]" /> : <Copy className="h-3 w-3" />}
                  {copiedCode ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}
            {issuedOtp && (
              <div className="space-y-1 rounded-lg border border-[#0F5132]/30 bg-[#0F5132]/5 px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <code className="font-mono text-base font-semibold tracking-[0.2em] text-[#0F5132] tabular-nums select-all">
                    {issuedOtp.otp}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(issuedOtp.otp);
                      setCopiedOtp(true);
                      setTimeout(() => setCopiedOtp(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-[#191C1B]/15 bg-white px-2.5 py-1 text-xs font-medium cursor-pointer"
                  >
                    {copiedOtp ? <Check className="h-3 w-3 text-[#0F5132]" /> : <Copy className="h-3 w-3" />}
                    {copiedOtp ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="text-[11px] text-[#565D5A] tabular-nums">
                  Single-use OTP expires at {formatTime12hFromDate(issuedOtp.expiresAt)}.
                </p>
              </div>
            )}
            <form onSubmit={handleRegenerateRecovery} className="space-y-2.5">
              <input
                type="password"
                required
                value={regenPassword}
                onChange={(e) => setRegenPassword(e.target.value)}
                placeholder="Confirm current password"
                className="w-full rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-xs"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#9A6B25] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#7d561d] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  Regenerate Recovery Code
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleIssueOtp()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#0F5132]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F5132] hover:bg-[#0F5132]/8 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  Issue 15-Min OTP
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>

      {/* Active Sessions */}
      <section className="rounded-xl border border-[#191C1B]/10 bg-white p-6 space-y-4">
        <h2 className="font-display text-lg font-medium text-[#191C1B]">Active Admin Sessions</h2>
        <div className="divide-y divide-[#191C1B]/8 border-t border-[#191C1B]/8">
          {(security?.sessions ?? []).map((sess) => (
            <div key={sess.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#191C1B]">
                  {sess.username}{' '}
                  <span className="text-xs font-normal text-[#565D5A]">
                    · {sess.role} {sess.isCurrent ? '· Current Session' : ''}
                  </span>
                </p>
                <p className="truncate text-xs text-[#565D5A] font-mono tabular-nums">
                  Active {formatDateTime12h(sess.lastActiveAt)} · {sess.userAgent.slice(0, 64)}
                </p>
              </div>
              {!sess.isCurrent && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRevokeSession(sess.id)}
                  className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#9A3412]/25 px-3 py-1.5 text-xs font-medium text-[#9A3412] hover:bg-[#9A3412]/8 cursor-pointer sm:self-auto"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Database Backup & Restore */}
      <section className="rounded-xl border border-[#191C1B]/10 bg-white p-6 space-y-5">
        <div className="flex flex-col gap-3 border-b border-[#191C1B]/8 pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0F5132]/10 text-[#0F5132] shrink-0">
              <Database className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-medium text-[#191C1B]">
                Database Backup & Restore
              </h2>
              <p className="text-xs text-[#565D5A]">
                Automatic safety snapshots run before major updates and restores. Snapshots exclude passwords and keys so restoring never locks you out.
              </p>
            </div>
          </div>
          <form onSubmit={handleCreateBackup} className="flex w-full gap-2 sm:w-auto">
            <input
              type="text"
              value={backupReason}
              maxLength={80}
              onChange={(e) => setBackupReason(e.target.value)}
              placeholder="Snapshot note (optional)"
              aria-label="Backup snapshot note"
              className="w-full min-w-0 rounded-lg border border-[#191C1B]/15 bg-[#F8F6F1] px-3 py-2 text-xs sm:w-48"
            />
            <button
              type="submit"
              disabled={backupBusy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5132] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0A3622] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
              {backupBusy ? 'Working...' : 'Create Backup'}
            </button>
          </form>
        </div>

        <div className="overflow-x-auto rounded-lg border border-[#191C1B]/10">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#191C1B]/10 bg-[#F8F6F1] text-[#565D5A]">
                <th className="px-3.5 py-2.5 font-medium">Created</th>
                <th className="px-3.5 py-2.5 font-medium">Reason</th>
                <th className="px-3.5 py-2.5 font-medium">By</th>
                <th className="px-3.5 py-2.5 font-medium">Size</th>
                <th className="px-3.5 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#191C1B]/8">
              {backups.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3.5 py-6 text-center text-[#565D5A]">
                    No database snapshots yet. Create a backup or update the timetable to generate one automatically.
                  </td>
                </tr>
              ) : (
                backups.map((snap) => {
                  const confirmingRestore = confirmRestoreFile === snap.filename;
                  const confirmingDelete = confirmDeleteFile === snap.filename;
                  return (
                    <tr key={snap.filename}>
                      <td className="px-3.5 py-2.5 font-mono text-[#565D5A] tabular-nums whitespace-nowrap">
                        {formatDateTime12h(snap.createdAt)}
                      </td>
                      <td className="px-3.5 py-2.5 text-[#191C1B] font-medium">
                        {snap.reason}
                      </td>
                      <td className="px-3.5 py-2.5 text-[#565D5A] whitespace-nowrap">
                        {snap.actor}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[#565D5A] tabular-nums whitespace-nowrap">
                        {formatBytes(snap.sizeBytes)}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={backupBusy}
                            onClick={() => void handleDownloadBackup(snap.filename)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#191C1B]/15 bg-[#F8F6F1] px-2.5 py-1 text-[11px] font-medium text-[#191C1B] hover:bg-[#EFECE5] cursor-pointer disabled:opacity-50"
                          >
                            <Download className="h-3 w-3" aria-hidden="true" />
                            Download
                          </button>
                          {confirmingRestore ? (
                            <span className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={backupBusy}
                                onClick={() => void handleRestoreBackup(snap.filename)}
                                className="rounded-md bg-[#9A6B25] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#7d561d] cursor-pointer disabled:opacity-50"
                              >
                                Confirm Restore
                              </button>
                              <button
                                type="button"
                                disabled={backupBusy}
                                onClick={() => setConfirmRestoreFile(null)}
                                className="rounded-md border border-[#191C1B]/15 px-2 py-1 text-[11px] text-[#565D5A] hover:bg-[#F8F6F1] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={backupBusy}
                              onClick={() => {
                                setConfirmDeleteFile(null);
                                setConfirmRestoreFile(snap.filename);
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-[#9A6B25]/35 bg-white px-2.5 py-1 text-[11px] font-medium text-[#9A6B25] hover:bg-[#9A6B25]/8 cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              Restore
                            </button>
                          )}
                          {confirmingDelete ? (
                            <span className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={backupBusy}
                                onClick={() => void handleDeleteBackup(snap.filename)}
                                className="rounded-md bg-[#9A3412] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#7c2a0f] cursor-pointer disabled:opacity-50"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                disabled={backupBusy}
                                onClick={() => setConfirmDeleteFile(null)}
                                className="rounded-md border border-[#191C1B]/15 px-2 py-1 text-[11px] text-[#565D5A] hover:bg-[#F8F6F1] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              aria-label={`Delete backup ${snap.filename}`}
                              disabled={backupBusy}
                              onClick={() => {
                                setConfirmRestoreFile(null);
                                setConfirmDeleteFile(snap.filename);
                              }}
                              className="inline-flex items-center justify-center rounded-md border border-[#9A3412]/25 p-1 text-[#9A3412] hover:bg-[#9A3412]/8 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Admin Activity Log */}
      <section className="rounded-xl border border-[#191C1B]/10 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2 text-[#0F5132]">
          <Activity className="h-4 w-4" aria-hidden="true" />
          <h2 className="font-display text-lg font-medium text-[#191C1B]">Admin Activity Log</h2>
        </div>
        <div className="overflow-x-auto rounded-lg border border-[#191C1B]/10">
          <table className="w-full min-w-[600px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#191C1B]/10 bg-[#F8F6F1] text-[#565D5A]">
                <th className="px-3.5 py-2.5 font-medium">Time</th>
                <th className="px-3.5 py-2.5 font-medium">Event</th>
                <th className="px-3.5 py-2.5 font-medium">Actor</th>
                <th className="px-3.5 py-2.5 font-medium">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#191C1B]/8">
              {(security?.activityLog ?? []).length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3.5 py-6 text-center text-[#565D5A]">
                    No admin activity recorded yet.
                  </td>
                </tr>
              ) : (
                (security?.activityLog ?? []).map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-3.5 py-2.5 font-mono text-[#565D5A] tabular-nums whitespace-nowrap">
                      {formatDateTime12h(entry.at)}
                    </td>
                    <td
                      className={`px-3.5 py-2.5 font-medium whitespace-nowrap ${
                        entry.severity === 'security'
                          ? 'text-[#0F5132]'
                          : entry.severity === 'warn'
                            ? 'text-[#9A3412]'
                            : 'text-[#191C1B]'
                      }`}
                    >
                      {entry.action.replaceAll('_', ' ')}
                    </td>
                    <td className="px-3.5 py-2.5 text-[#191C1B]">{entry.actor}</td>
                    <td className="px-3.5 py-2.5 text-[#565D5A]">{entry.detail}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
