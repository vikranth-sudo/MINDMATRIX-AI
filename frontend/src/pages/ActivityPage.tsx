import React, { useEffect, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { ActivityLog } from '../types';
import { formatDate } from '../utils/format';

export const ActivityPage: React.FC = () => {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const res = await api.get('/dashboard/activity?limit=50');
      setLogs(res.data.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Recent AI Activity</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Audit trail of uploads, processing pipelines, searches, chats, and reports.
          </p>
        </div>
        <button
          onClick={loadLogs}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2 text-xs font-medium hover:border-indigo-500"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] divide-y divide-[var(--border-subtle)]">
        {loading ? (
          <p className="p-8 text-center text-sm text-slate-400">Loading activity...</p>
        ) : logs.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-400">No activity recorded yet.</p>
        ) : (
          logs.map((log) => (
            <div key={log.id} className="flex items-start justify-between gap-4 p-4 text-sm">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
                  <Activity className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-medium text-slate-200">{log.description}</p>
                  <span className="inline-block mt-1 rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-mono text-slate-400">
                    {log.action_type}
                  </span>
                </div>
              </div>
              <span className="text-xs text-slate-400 shrink-0">{formatDate(log.created_at)}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
