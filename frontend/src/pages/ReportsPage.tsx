import React, { useEffect, useState } from 'react';
import { FileBarChart2, Download, Trash2, Save, Edit3, Plus, Loader2 } from 'lucide-react';
import { api, API_BASE_URL } from '../services/api';
import { AIReport, FileRecord, ReportType } from '../types';
import { formatDate, getModalityBadge } from '../utils/format';

const REPORT_TYPES: Array<{ value: ReportType; label: string }> = [
  { value: 'pdf_summary', label: 'PDF / Document Summary' },
  { value: 'project_report', label: 'Project Intelligence Report' },
  { value: 'meeting_summary', label: 'Meeting Summary' },
  { value: 'research_report', label: 'Research Report' },
  { value: 'comparison_report', label: 'Cross-Modal Comparison Report' },
  { value: 'study_notes', label: 'Study Notes' },
  { value: 'action_items', label: 'Action Item List' },
  { value: 'presentation_outline', label: 'Presentation Outline' },
];

export const ReportsPage: React.FC = () => {
  const [reports, setReports] = useState<AIReport[]>([]);
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [activeReport, setActiveReport] = useState<AIReport | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState('');

  // Generator form
  const [title, setTitle] = useState('');
  const [reportType, setReportType] = useState<ReportType>('project_report');
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  const [instructions, setInstructions] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    const [rRes, fRes] = await Promise.all([api.get('/reports'), api.get('/files')]);
    const loadedReports = rRes.data.data || [];
    setReports(loadedReports);
    setFiles((fRes.data.data || []).filter((f: FileRecord) => f.processing_status === 'completed'));
    if (loadedReports.length > 0 && !activeReport) {
      setActiveReport(loadedReports[0]);
      setEditContent(loadedReports[0].content);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (selectedFileIds.length === 0) {
      setError('Please select at least one processed file.');
      return;
    }
    setGenerating(true);
    try {
      const res = await api.post('/reports/generate', {
        title: title.trim() || `${reportType.replace(/_/g, ' ')} Report`,
        reportType,
        fileIds: selectedFileIds,
        instructions,
      });
      const created: AIReport = res.data.data;
      setReports((prev) => [created, ...prev]);
      setActiveReport(created);
      setEditContent(created.content);
      setIsEditing(false);
      setTitle('');
      setInstructions('');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to generate report.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!activeReport) return;
    const res = await api.patch(`/reports/${activeReport.id}`, { content: editContent });
    const updated = res.data.data;
    setActiveReport(updated);
    setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    setIsEditing(false);
  };

  const handleDelete = async (id: string) => {
    await api.delete(`/reports/${id}`);
    setReports((prev) => prev.filter((r) => r.id !== id));
    if (activeReport?.id === id) {
      setActiveReport(null);
    }
  };

  const handleDownloadPdf = async (report: AIReport) => {
    const res = await fetch(`${API_BASE_URL}/reports/${report.id}/pdf`, {
      credentials: 'include',
    });
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.title.replace(/[^a-z0-9-_]+/gi, '_')}.pdf`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold">AI Report Generator</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Synthesize multimodal sources into structured reports, edit inline, and export to PDF.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Generator Form & Saved Reports */}
        <div className="lg:col-span-5 space-y-5">
          <form
            onSubmit={handleGenerate}
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5 space-y-4"
          >
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Plus className="h-4 w-4 text-indigo-400" /> Generate New Report
            </h2>

            {error && <p className="text-xs text-rose-400 bg-rose-500/10 rounded-xl p-2.5">{error}</p>}

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Report Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Q4 Architecture & Meeting Synthesis"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3.5 py-2 text-xs outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Report Type</label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value as ReportType)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3.5 py-2 text-xs outline-none focus:border-indigo-500"
              >
                {REPORT_TYPES.map((rt) => (
                  <option key={rt.value} value={rt.value}>
                    {rt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Select Source Files ({selectedFileIds.length} selected)
              </label>
              <div className="max-h-36 overflow-y-auto space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-2">
                {files.length === 0 ? (
                  <p className="text-xs text-slate-500 p-2 text-center">Upload & process files in Library first.</p>
                ) : (
                  files.map((f) => (
                    <label key={f.id} className="flex items-center gap-2 text-xs cursor-pointer p-1 rounded hover:bg-slate-800/40">
                      <input
                        type="checkbox"
                        checked={selectedFileIds.includes(f.id)}
                        onChange={() =>
                          setSelectedFileIds((prev) =>
                            prev.includes(f.id) ? prev.filter((x) => x !== f.id) : [...prev, f.id]
                          )
                        }
                        className="accent-indigo-500"
                      />
                      <span className="truncate flex-1">{f.file_name}</span>
                      <span className={`rounded px-1.5 py-0.5 text-[9px] uppercase border ${getModalityBadge(f.file_type)}`}>
                        {f.file_type}
                      </span>
                    </label>
                  ))
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Custom Instructions (Optional)</label>
              <textarea
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Focus on security risks, budget discrepancies, or executive action items..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-3 text-xs outline-none focus:border-indigo-500 resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={generating}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 transition"
            >
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileBarChart2 className="h-4 w-4" />}
              {generating ? 'Synthesizing Report...' : 'Generate AI Report'}
            </button>
          </form>

          {/* Saved Reports List */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Generated Reports ({reports.length})</h2>
            <div className="max-h-72 overflow-y-auto space-y-2">
              {reports.map((r) => (
                <div
                  key={r.id}
                  onClick={() => {
                    setActiveReport(r);
                    setEditContent(r.content);
                    setIsEditing(false);
                  }}
                  className={`flex items-center justify-between rounded-xl border p-3 text-xs cursor-pointer transition ${
                    activeReport?.id === r.id
                      ? 'border-indigo-500 bg-indigo-500/10'
                      : 'border-[var(--border-subtle)] hover:border-slate-600'
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <p className="font-semibold truncate">{r.title}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5 capitalize">
                      {r.report_type.replace(/_/g, ' ')} • {formatDate(r.created_at)}
                    </p>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(r.id);
                    }}
                    className="text-rose-400 hover:text-rose-300 p-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Report Preview & Editor */}
        <div className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-6 flex flex-col min-h-[540px]">
          {activeReport ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4 mb-4">
                <div>
                  <h2 className="text-lg font-bold">{activeReport.title}</h2>
                  <p className="text-xs text-slate-400 capitalize">
                    {activeReport.report_type.replace(/_/g, ' ')} • {formatDate(activeReport.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {isEditing ? (
                    <button
                      onClick={handleSaveEdit}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      <Save className="h-3.5 w-3.5" /> Save
                    </button>
                  ) : (
                    <button
                      onClick={() => setIsEditing(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium hover:border-indigo-500"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </button>
                  )}
                  <button
                    onClick={() => handleDownloadPdf(activeReport)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    <Download className="h-3.5 w-3.5" /> Download PDF
                  </button>
                </div>
              </div>

              {isEditing ? (
                <textarea
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  className="flex-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-4 text-xs font-mono leading-relaxed outline-none focus:border-indigo-500 resize-none"
                />
              ) : (
                <div className="flex-1 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-slate-300 pr-2">
                  {activeReport.content}
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center text-slate-400">
              <FileBarChart2 className="h-10 w-10 mb-3 text-slate-600" />
              <p className="text-sm font-medium">No report selected</p>
              <p className="text-xs mt-1">Generate a new AI report on the left or select an existing one.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
