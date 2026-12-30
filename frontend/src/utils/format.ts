import { Modality } from '../types';

export function formatBytes(bytes: number): string {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function formatDate(iso: string): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getModalityBadge(modality: Modality): string {
  switch (modality) {
    case 'document':
      return 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30';
    case 'image':
      return 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30';
    case 'audio':
      return 'bg-violet-500/15 text-violet-400 border-violet-500/30';
    case 'video':
      return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
    case 'text':
      return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
    default:
      return 'bg-slate-500/15 text-slate-400 border-slate-500/30';
  }
}

export function getStatusBadge(status: string): string {
  switch (status) {
    case 'completed':
      return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
    case 'processing':
    case 'queued':
    case 'uploaded':
      return 'bg-blue-500/15 text-blue-400 border-blue-500/30';
    case 'failed':
      return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
    default:
      return 'bg-slate-500/15 text-slate-400 border-slate-500/30';
  }
}
