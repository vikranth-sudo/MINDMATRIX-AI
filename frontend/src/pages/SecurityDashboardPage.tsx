import React, { useEffect, useState } from 'react';
import { ShieldCheck, AlertTriangle, XCircle, HelpCircle, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { formatDate } from '../utils/format';

interface SecurityFeature {
  id: number;
  name: string;
  status: 'PASS' | 'FAIL' | 'PARTIAL' | 'NOT TESTED';
  details: string;
  testResult?: string;
  remediation?: string | null;
}

export const SecurityDashboardPage: React.FC = () => {
  const [summary, setSummary] = useState<any>(null);
  const [features, setFeatures] = useState<SecurityFeature[]>([]);
  const [loading, setLoading] = useState(true);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await api.get('/security/status');
      setSummary(res.data.data.summary);
      setFeatures(res.data.data.features || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const badgeClass = (status: SecurityFeature['status']) => {
    switch (status) {
      case 'PASS':
        return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
      case 'PARTIAL':
        return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
      case 'FAIL':
        return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
      default:
        return 'bg-slate-500/15 text-slate-400 border-slate-500/30';
    }
  };

  const StatusIcon = ({ status }: { status: SecurityFeature['status'] }) => {
    if (status === 'PASS') return <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />;
    if (status === 'PARTIAL') return <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />;
    if (status === 'FAIL') return <XCircle className="h-4 w-4 text-rose-400 shrink-0" />;
    return <HelpCircle className="h-4 w-4 text-slate-400 shrink-0" />;
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Enterprise Security Dashboard</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Live verification status across all 20 application security controls.
          </p>
        </div>
        <button
          onClick={loadStatus}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2 text-xs font-medium hover:border-indigo-500"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh Audit Status
        </button>
      </div>

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4">
            <p className="text-xs text-slate-400">Total Controls</p>
            <p className="mt-1 text-2xl font-bold">{summary.total}</p>
          </div>
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <p className="text-xs text-emerald-300">PASS</p>
            <p className="mt-1 text-2xl font-bold text-emerald-400">{summary.pass}</p>
          </div>
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
            <p className="text-xs text-amber-300">PARTIAL</p>
            <p className="mt-1 text-2xl font-bold text-amber-400">{summary.partial}</p>
          </div>
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4">
            <p className="text-xs text-rose-300">FAIL</p>
            <p className="mt-1 text-2xl font-bold text-rose-400">{summary.fail}</p>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4">
            <p className="text-xs text-slate-400">Last Verified</p>
            <p className="mt-1 text-xs font-semibold">{formatDate(summary.lastVerifiedAt)}</p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="text-center py-12 text-sm text-slate-400">Running live security checks...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {features.map((f) => (
            <div
              key={f.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <StatusIcon status={f.status} />
                  <h2 className="text-sm font-semibold">
                    {String(f.id).padStart(2, '0')}. {f.name}
                  </h2>
                </div>
                <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${badgeClass(f.status)}`}>
                  {f.status}
                </span>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">{f.details}</p>

              {f.testResult && (
                <p className="text-[11px] text-indigo-400 font-mono bg-[var(--bg-primary)] rounded-lg px-2.5 py-1.5">
                  Verification: {f.testResult}
                </p>
              )}

              {f.remediation && (
                <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1.5">
                  Remediation: {f.remediation}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
