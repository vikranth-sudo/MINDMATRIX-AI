import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Files,
  CheckCircle2,
  MessageSquare,
  HardDrive,
  Sparkles,
  ArrowRight,
  Activity as ActivityIcon,
  AlertTriangle,
  Send,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuthStore } from '../store/useAuthStore';
import { FileUploadDropzone } from '../components/FileUploadDropzone';
import { formatBytes, formatDate, getModalityBadge, getStatusBadge } from '../utils/format';
import { ActivityLog, Conversation, FileRecord } from '../types';

export const DashboardPage: React.FC = () => {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any>({});
  const [recentFiles, setRecentFiles] = useState<FileRecord[]>([]);
  const [recentConversations, setRecentConversations] = useState<Conversation[]>([]);
  const [recentActivities, setRecentActivities] = useState<ActivityLog[]>([]);
  const [systemStatus, setSystemStatus] = useState<{ geminiConnected: boolean; supabaseConnected: boolean }>({
    geminiConnected: true,
    supabaseConnected: true,
  });
  const [quickPrompt, setQuickPrompt] = useState('');

  const loadDashboard = async () => {
    try {
      const res = await api.get('/dashboard/overview');
      const d = res.data.data;
      setStats(d.stats || {});
      setRecentFiles(d.recentFiles || []);
      setRecentConversations(d.recentConversations || []);
      setRecentActivities(d.recentActivities || []);
      setSystemStatus(d.systemStatus || { geminiConnected: false, supabaseConnected: false });
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleQuickAsk = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPrompt.trim()) return;
    navigate(`/workspace?prompt=${encodeURIComponent(quickPrompt.trim())}`);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Welcome Banner */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-gradient-to-r from-indigo-600/15 via-violet-600/10 to-cyan-500/10 p-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Welcome back, {user?.profile?.full_name || 'Explorer'}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            One AI Workspace. Every Format. Connected Intelligence.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => navigate('/workspace')}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-indigo-600/25 hover:bg-indigo-500 transition"
          >
            <Sparkles className="h-4 w-4" />
            Open AI Workspace
          </button>
          <button
            onClick={() => navigate('/reports')}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-4 py-2.5 text-xs font-semibold hover:border-indigo-500/50 transition"
          >
            Generate Report
          </button>
        </div>
      </div>

      {/* Environment Status Notice if Demo/Fallback */}
      {(!systemStatus.geminiConnected || !systemStatus.supabaseConnected) && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
          <div>
            <p className="font-semibold text-amber-200">Environment Configuration Notice</p>
            <p className="mt-0.5 text-amber-300/90">
              {!systemStatus.geminiConnected && 'GEMINI_API_KEY is not set (running local extraction + Demo AI mode). '}
              {!systemStatus.supabaseConnected && 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set (using local JSON/disk persistence). '}
              Configure these in <code className="px-1 py-0.5 rounded bg-black/30">backend/.env</code> for full cloud production mode.
            </p>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Uploaded Files</span>
            <Files className="h-4 w-4 text-indigo-400" />
          </div>
          <p className="mt-2 text-2xl font-bold">{loading ? '—' : stats.totalFiles ?? 0}</p>
          <p className="mt-1 text-[11px] text-slate-400">Across docs, images, audio & video</p>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Processed Files</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold">{loading ? '—' : stats.processedFiles ?? 0}</p>
          <p className="mt-1 text-[11px] text-slate-400">
            {stats.processingFiles ? `${stats.processingFiles} currently processing` : 'Indexed & searchable'}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Conversations</span>
            <MessageSquare className="h-4 w-4 text-violet-400" />
          </div>
          <p className="mt-2 text-2xl font-bold">{loading ? '—' : stats.totalConversations ?? 0}</p>
          <p className="mt-1 text-[11px] text-slate-400">{stats.totalReports ?? 0} AI reports generated</p>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Storage Usage</span>
            <HardDrive className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="mt-2 text-2xl font-bold">{loading ? '—' : formatBytes(stats.totalStorageBytes || 0)}</p>
          <p className="mt-1 text-[11px] text-slate-400">Encrypted cloud / workspace storage</p>
        </div>
      </div>

      {/* Quick Upload + Quick AI Assistant */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Quick Multimodal Upload</h2>
            <button onClick={() => navigate('/library')} className="text-xs text-indigo-400 hover:underline">
              View Library
            </button>
          </div>
          <FileUploadDropzone compact onUploadComplete={() => setTimeout(loadDashboard, 800)} />
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5 flex flex-col justify-between space-y-4">
          <div>
            <h2 className="text-sm font-semibold">Quick Cross-Modal AI Assistant</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Ask a question across your PDFs, images, audio transcripts, and videos.
            </p>
          </div>

          <form onSubmit={handleQuickAsk} className="space-y-3">
            <textarea
              rows={3}
              value={quickPrompt}
              onChange={(e) => setQuickPrompt(e.target.value)}
              placeholder='e.g. "Compare the project requirements in the PDF with the team discussion in the audio..."'
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-3 text-sm outline-none focus:border-indigo-500 resize-none"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition"
              >
                <Send className="h-3.5 w-3.5" />
                Ask MINDMATRIX AI
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Recent Files, Conversations & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Recent Files</h2>
            <button onClick={() => navigate('/library')} className="text-xs text-indigo-400 hover:underline flex items-center gap-1">
              All <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <div className="space-y-2.5">
            {recentFiles.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No files uploaded yet.</p>
            ) : (
              recentFiles.map((f) => (
                <div key={f.id} className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] p-2.5 text-xs">
                  <div className="min-w-0 pr-2">
                    <p className="font-medium truncate">{f.file_name}</p>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span className={`rounded-md border px-1.5 py-0.5 text-[10px] uppercase ${getModalityBadge(f.file_type)}`}>
                        {f.file_type}
                      </span>
                      <span className={`rounded-md border px-1.5 py-0.5 text-[10px] ${getStatusBadge(f.processing_status)}`}>
                        {f.processing_status}
                      </span>
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">{formatBytes(f.file_size)}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Recent Conversations</h2>
            <button onClick={() => navigate('/workspace')} className="text-xs text-indigo-400 hover:underline flex items-center gap-1">
              Open <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <div className="space-y-2.5">
            {recentConversations.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No conversations yet.</p>
            ) : (
              recentConversations.map((c) => (
                <button
                  key={c.id}
                  onClick={() => navigate(`/workspace?c=${c.id}`)}
                  className="w-full text-left rounded-xl border border-[var(--border-subtle)] p-3 hover:border-indigo-500/50 transition"
                >
                  <p className="text-xs font-medium truncate">{c.title}</p>
                  <p className="mt-1 text-[11px] text-slate-400">{formatDate(c.updated_at)}</p>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Recent AI Activity</h2>
            <button onClick={() => navigate('/activity')} className="text-xs text-indigo-400 hover:underline flex items-center gap-1">
              Log <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <div className="space-y-2.5">
            {recentActivities.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No recent activity.</p>
            ) : (
              recentActivities.slice(0, 6).map((a) => (
                <div key={a.id} className="flex items-start gap-2.5 text-xs">
                  <ActivityIcon className="h-3.5 w-3.5 text-indigo-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-slate-700 dark:text-slate-300 line-clamp-2">{a.description}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">{formatDate(a.created_at)}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
