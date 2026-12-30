import React, { useEffect, useState } from 'react';
import {
  Search,
  Trash2,
  Edit3,
  Eye,
  RefreshCw,
  X,
  FileText,
  Image as ImageIcon,
  Music,
  Video,
  Check,
} from 'lucide-react';
import { api } from '../services/api';
import { FileRecord } from '../types';
import { FileUploadDropzone } from '../components/FileUploadDropzone';
import { formatBytes, formatDate, getModalityBadge, getStatusBadge } from '../utils/format';

export const LibraryPage: React.FC = () => {
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [selectedFile, setSelectedFile] = useState<FileRecord | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const fetchFiles = async () => {
    try {
      const res = await api.get('/files', { params: { search: search || undefined, type: filterType } });
      setFiles(res.data.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFiles();
  }, [filterType]);

  // Poll processing files every 3 seconds
  useEffect(() => {
    const hasPending = files.some((f) => ['uploaded', 'queued', 'processing'].includes(f.processing_status));
    if (!hasPending) return;
    const timer = setInterval(fetchFiles, 3000);
    return () => clearInterval(timer);
  }, [files]);

  const handlePreview = async (fileId: string) => {
    const res = await api.get(`/files/${fileId}`);
    setSelectedFile(res.data.data);
  };

  const handleDelete = async (fileId: string) => {
    await api.delete(`/files/${fileId}`);
    setFiles((prev) => prev.filter((f) => f.id !== fileId));
    if (selectedFile?.id === fileId) setSelectedFile(null);
  };

  const handleRename = async (fileId: string) => {
    if (!renameValue.trim()) return;
    const res = await api.patch(`/files/${fileId}`, { fileName: renameValue.trim() });
    setFiles((prev) => prev.map((f) => (f.id === fileId ? res.data.data : f)));
    setRenamingId(null);
  };

  const renderIcon = (type: string) => {
    if (type === 'image') return <ImageIcon className="h-4 w-4 text-cyan-400" />;
    if (type === 'audio') return <Music className="h-4 w-4 text-violet-400" />;
    if (type === 'video') return <Video className="h-4 w-4 text-amber-400" />;
    return <FileText className="h-4 w-4 text-indigo-400" />;
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">My Multimodal Library</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Upload, inspect, rename, and manage documents, images, audio, and video assets.
          </p>
        </div>
        <button
          onClick={fetchFiles}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2 text-xs font-medium hover:border-indigo-500 transition"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      <FileUploadDropzone onUploadComplete={() => fetchFiles()} />

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex flex-wrap gap-1.5">
          {['all', 'document', 'image', 'audio', 'video', 'text'].map((t) => (
            <button
              key={t}
              onClick={() => setFilterType(t)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize transition ${
                filterType === t
                  ? 'bg-indigo-600 text-white'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-slate-500 dark:text-slate-400 hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchFiles();
          }}
          className="relative w-full sm:w-72"
        >
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by filename..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] py-2 pl-9 pr-4 text-xs outline-none focus:border-indigo-500"
          />
        </form>
      </div>

      {/* File Grid */}
      {loading ? (
        <div className="text-center py-12 text-sm text-slate-400">Loading library...</div>
      ) : files.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-12 text-center text-sm text-slate-400">
          No files match your filter. Upload multimodal files above to get started.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {files.map((file) => (
            <div
              key={file.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 flex flex-col justify-between gap-3 hover:border-indigo-500/40 transition"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800">
                      {renderIcon(file.file_type)}
                    </div>
                    <div className="min-w-0">
                      {renamingId === file.id ? (
                        <div className="flex items-center gap-1">
                          <input
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            className="w-full rounded-lg border border-indigo-500 bg-[var(--bg-primary)] px-2 py-1 text-xs outline-none"
                          />
                          <button onClick={() => handleRename(file.id)} className="p-1 text-emerald-400">
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <p className="text-sm font-semibold truncate" title={file.file_name}>
                          {file.file_name}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-400">
                        {formatBytes(file.file_size)} • {formatDate(file.created_at)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${getModalityBadge(file.file_type)}`}>
                    {file.file_type}
                  </span>
                  <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold capitalize ${getStatusBadge(file.processing_status)}`}>
                    {file.processing_status} {file.processing_status === 'processing' ? `(${file.processing_progress}%)` : ''}
                  </span>
                </div>

                {file.extracted_summary && (
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 line-clamp-3">
                    {file.extracted_summary}
                  </p>
                )}
                {file.error_message && (
                  <p className="mt-2 text-xs text-rose-400">{file.error_message}</p>
                )}
              </div>

              <div className="flex items-center justify-end gap-1.5 border-t border-[var(--border-subtle)] pt-3">
                <button
                  onClick={() => handlePreview(file.id)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-indigo-400 hover:bg-indigo-500/10"
                >
                  <Eye className="h-3.5 w-3.5" /> Inspect
                </button>
                <button
                  onClick={() => {
                    setRenamingId(file.id);
                    setRenameValue(file.file_name);
                  }}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                  title="Rename"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => handleDelete(file.id)}
                  className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/10"
                  title="Delete"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Inspection Modal */}
      {selectedFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h3 className="text-lg font-bold">{selectedFile.file_name}</h3>
                <p className="text-xs text-slate-400">
                  {selectedFile.mime_type} • {formatBytes(selectedFile.file_size)}
                </p>
              </div>
              <button onClick={() => setSelectedFile(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800">
                <X className="h-5 w-5" />
              </button>
            </div>

            {selectedFile.extracted_summary && (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-indigo-400 mb-1.5">AI Intelligence Summary</h4>
                <div className="rounded-xl bg-[var(--bg-primary)] p-4 text-xs whitespace-pre-wrap leading-relaxed">
                  {selectedFile.extracted_summary}
                </div>
              </div>
            )}

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-indigo-400 mb-2">
                Indexed Content Chunks ({selectedFile.chunks?.length || 0})
              </h4>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {selectedFile.chunks?.map((c) => (
                  <div key={c.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-3 text-xs">
                    <div className="flex items-center gap-2 text-[10px] text-slate-400 mb-1">
                      <span>Chunk #{c.chunk_index + 1}</span>
                      {c.page_number && <span>• Page {c.page_number}</span>}
                      {c.timestamp_start && (
                        <span>
                          • {c.timestamp_start} - {c.timestamp_end}
                        </span>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap text-slate-300">{c.content}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
