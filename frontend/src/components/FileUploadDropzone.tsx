import React, { useRef, useState } from 'react';
import { UploadCloud, FileText, Image, Music, Video, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { api } from '../services/api';
import { FileRecord } from '../types';

interface Props {
  onUploadComplete?: (files: FileRecord[]) => void;
  compact?: boolean;
}

const ACCEPTED_EXTS = '.pdf,.docx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp,.mp3,.wav,.m4a,.mp4,.mov,.webm';

export const FileUploadDropzone: React.FC<Props> = ({ onUploadComplete, compact = false }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    setSuccessMsg(null);
    setUploading(true);
    setProgress(0);

    const formData = new FormData();
    Array.from(fileList).forEach((f) => formData.append('files', f));

    try {
      const res = await api.post('/files/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            setProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        },
      });
      const uploaded: FileRecord[] = res.data.data || [];
      setSuccessMsg(`${uploaded.length} file(s) uploaded and queued for AI processing.`);
      onUploadComplete?.(uploaded);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Upload failed. Check file format and size (max 50MB).');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="w-full">
      <div
        onClick={() => !uploading && inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`relative cursor-pointer rounded-2xl border-2 border-dashed transition-all ${
          isDragging
            ? 'border-indigo-500 bg-indigo-500/10'
            : 'border-slate-300 dark:border-slate-700/80 hover:border-indigo-500/60 bg-slate-50/50 dark:bg-slate-900/40'
        } ${compact ? 'p-5' : 'p-8'}`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPTED_EXTS}
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />

        <div className="flex flex-col items-center text-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-500 dark:text-indigo-400">
            {uploading ? <Loader2 className="h-6 w-6 animate-spin" /> : <UploadCloud className="h-6 w-6" />}
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {uploading ? `Uploading... ${progress}%` : 'Drop multimodal files here or click to browse'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              PDF, DOCX, TXT • PNG, JPG, WEBP • MP3, WAV, M4A • MP4, MOV, WEBM (Max 50MB)
            </p>
          </div>

          {!compact && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/70 dark:bg-slate-800 px-2.5 py-1">
                <FileText className="h-3 w-3 text-indigo-400" /> Docs & OCR
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/70 dark:bg-slate-800 px-2.5 py-1">
                <Image className="h-3 w-3 text-cyan-400" /> Vision
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/70 dark:bg-slate-800 px-2.5 py-1">
                <Music className="h-3 w-3 text-violet-400" /> Audio
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/70 dark:bg-slate-800 px-2.5 py-1">
                <Video className="h-3 w-3 text-amber-400" /> Video
              </span>
            </div>
          )}
        </div>

        {uploading && (
          <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </div>

      {error && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-400">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
    </div>
  );
};
