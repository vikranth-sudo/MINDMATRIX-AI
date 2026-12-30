import React from 'react';
import { FileText, Image, Music, Video, Sparkles } from 'lucide-react';

export const HelpPage: React.FC = () => (
  <div className="space-y-6 max-w-4xl mx-auto">
    <div>
      <h1 className="text-2xl font-bold">Help & Multimodal Guide</h1>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        How to get the most out of MINDMATRIX AI across every supported modality.
      </p>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5 space-y-2">
        <FileText className="h-5 w-5 text-indigo-400" />
        <h3 className="text-sm font-semibold">Documents & Scanned PDFs</h3>
        <p className="text-xs text-slate-400">
          Upload PDF, DOCX, or TXT files. Scanned PDFs automatically trigger multimodal OCR to extract text, tables, dates, and key concepts.
        </p>
      </div>
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5 space-y-2">
        <Image className="h-5 w-5 text-cyan-400" />
        <h3 className="text-sm font-semibold">Images, Diagrams & Charts</h3>
        <p className="text-xs text-slate-400">
          Upload PNG, JPG, or WEBP files. Gemini Vision explains architecture diagrams, reads screenshots, and interprets charts.
        </p>
      </div>
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5 space-y-2">
        <Music className="h-5 w-5 text-violet-400" />
        <h3 className="text-sm font-semibold">Audio Recordings</h3>
        <p className="text-xs text-slate-400">
          Upload MP3, WAV, or M4A meetings and voice notes for timestamped transcription, summaries, and action items.
        </p>
      </div>
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5 space-y-2">
        <Video className="h-5 w-5 text-amber-400" />
        <h3 className="text-sm font-semibold">Video Intelligence</h3>
        <p className="text-xs text-slate-400">
          Upload MP4, MOV, or WEBM demos. FFmpeg + Gemini extract scenes, spoken audio, and timestamped moments.
        </p>
      </div>
    </div>

    <div className="rounded-2xl border border-indigo-500/30 bg-indigo-500/10 p-5 space-y-2">
      <div className="flex items-center gap-2 text-sm font-semibold text-indigo-300">
        <Sparkles className="h-4 w-4" /> Recommended Cross-Modal Workflow
      </div>
      <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-300">
        <li>Upload your project PDF, architecture diagram image, meeting audio, and product demo video in <strong>My Library</strong>.</li>
        <li>Wait for each file status to reach <strong>completed</strong>.</li>
        <li>Open <strong>AI Workspace</strong>, select all four files, and ask: <em>"Compare the project requirements in the PDF with the team discussion in the audio and identify missing features in the video."</em></li>
        <li>Export a formatted PDF synthesis in <strong>AI Reports</strong>.</li>
      </ol>
    </div>
  </div>
);
