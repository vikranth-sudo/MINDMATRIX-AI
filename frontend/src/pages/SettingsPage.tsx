import React, { useState } from 'react';
import { Save, Shield, Sun, Moon, CheckCircle2, KeyRound, AlertCircle } from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { useThemeStore } from '../store/useThemeStore';
import { api } from '../services/api';

export const SettingsPage: React.FC = () => {
  const { user, updateProfile, fetchMe } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();
  const [fullName, setFullName] = useState(user?.profile?.full_name || '');
  const [saved, setSaved] = useState(false);

  // MFA enrollment state
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [manualKey, setManualKey] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [mfaError, setMfaError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfile({ fullName });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const handleStartMfa = async () => {
    setMfaError(null);
    const res = await api.post('/auth/mfa/setup');
    setQrDataUrl(res.data.data.qrDataUrl);
    setManualKey(res.data.data.manualKey);
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaError(null);
    try {
      const res = await api.post('/auth/mfa/verify-setup', { code: mfaCode });
      setRecoveryCodes(res.data.data.recoveryCodes || []);
      setQrDataUrl(null);
      setManualKey(null);
      setMfaCode('');
      await fetchMe();
    } catch (err: any) {
      setMfaError(err.response?.data?.error || 'Invalid verification code.');
    }
  };

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaError(null);
    try {
      await api.post('/auth/mfa/disable', { password: disablePassword, code: disableCode });
      setDisablePassword('');
      setDisableCode('');
      setRecoveryCodes([]);
      await fetchMe();
    } catch (err: any) {
      setMfaError(err.response?.data?.error || 'Failed to disable MFA.');
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold">Workspace Settings</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Manage your profile, Multi-Factor Authentication, and appearance.
        </p>
      </div>

      <form onSubmit={handleSave} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-6 space-y-4">
        <h2 className="text-sm font-semibold">Profile Information</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3.5 py-2 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Email Address</label>
            <input
              type="email"
              disabled
              value={user?.email || ''}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3.5 py-2 text-sm opacity-60"
            />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            <Save className="h-3.5 w-3.5" /> Save Changes
          </button>
          {saved && (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" /> Profile updated
            </span>
          )}
        </div>
      </form>

      {/* MFA Section */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-indigo-400" />
              Multi-Factor Authentication (TOTP)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Protect your account with an authenticator app and single-use recovery codes.
            </p>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              user?.mfaEnabled ? 'bg-emerald-500/15 text-emerald-400' : 'bg-slate-700 text-slate-300'
            }`}
          >
            {user?.mfaEnabled ? 'Enabled' : 'Disabled'}
          </span>
        </div>

        {mfaError && (
          <div className="flex items-center gap-2 rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-400">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{mfaError}</span>
          </div>
        )}

        {recoveryCodes.length > 0 && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2">
            <p className="text-xs font-semibold text-amber-300">
              Save these single-use backup recovery codes (shown once):
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs text-amber-200">
              {recoveryCodes.map((c) => (
                <div key={c} className="rounded bg-black/30 px-2 py-1 text-center">
                  {c}
                </div>
              ))}
            </div>
          </div>
        )}

        {!user?.mfaEnabled ? (
          qrDataUrl ? (
            <form onSubmit={handleVerifyMfa} className="space-y-3">
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <img src={qrDataUrl} alt="MFA QR Code" className="h-36 w-36 rounded-xl bg-white p-2" />
                <div className="space-y-2 text-xs text-slate-400">
                  <p>Scan this QR code with Google Authenticator, Authy, or 1Password.</p>
                  <p>
                    Manual key: <code className="rounded bg-black/30 px-1.5 py-0.5 text-slate-200">{manualKey}</code>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="Enter 6-digit code"
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3.5 py-2 text-xs outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  Verify & Enable
                </button>
              </div>
            </form>
          ) : (
            <button
              onClick={handleStartMfa}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Enable TOTP MFA
            </button>
          )
        ) : (
          <form onSubmit={handleDisableMfa} className="flex flex-wrap items-center gap-2">
            <input
              type="password"
              required
              value={disablePassword}
              onChange={(e) => setDisablePassword(e.target.value)}
              placeholder="Current password"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2 text-xs outline-none focus:border-indigo-500"
            />
            <input
              type="text"
              required
              value={disableCode}
              onChange={(e) => setDisableCode(e.target.value)}
              placeholder="6-digit TOTP code"
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2 text-xs outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-400 hover:bg-rose-500/20"
            >
              Disable MFA
            </button>
          </form>
        )}
      </div>

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-6 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold">Interface Theme</h2>
          <p className="text-xs text-slate-400 mt-0.5">Switch between dark obsidian and light workspace modes.</p>
        </div>
        <button
          onClick={toggleTheme}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold hover:border-indigo-500"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-indigo-400" />}
          {theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
        </button>
      </div>

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-6 space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Shield className="h-4 w-4 text-emerald-400" /> Zero-Trust Session & Credential Architecture
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          Authentication uses HttpOnly SameSite cookies with short-lived 15m access tokens, rotating refresh tokens, CSRF protection, Argon2id password hashing, and backend-only AI/DB credentials.
        </p>
      </div>
    </div>
  );
};
