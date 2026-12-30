import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Sparkles, Clock, Filter, FileText } from 'lucide-react';
import { api } from '../services/api';
import { ContentChunk, Modality } from '../types';
import { getModalityBadge } from '../utils/format';

const MODALITIES: Modality[] = ['document', 'image', 'audio', 'video', 'text'];

export const SearchPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [selectedModalities, setSelectedModalities] = useState<Modality[]>([]);
  const [results, setResults] = useState<ContentChunk[]>([]);
  const [searchMode, setSearchMode] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('mm_search_history') || '[]');
    } catch {
      return [];
    }
  });

  const runSearch = async (qOverride?: string) => {
    const q = (qOverride ?? query).trim();
    if (!q) return;
    setLoading(true);
    try {
      const res = await api.post('/ai/search', {
        query: q,
        modalities: selectedModalities.length ? selectedModalities : undefined,
        limit: 20,
      });
      setResults(res.data.data.results || []);
      setSearchMode(res.data.data.searchMode);

      const nextHistory = [q, ...history.filter((h) => h !== q)].slice(0, 6);
      setHistory(nextHistory);
      localStorage.setItem('mm_search_history', JSON.stringify(nextHistory));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const initialQ = searchParams.get('q');
    if (initialQ) {
      setQuery(initialQ);
      runSearch(initialQ);
    }
  }, [searchParams]);

  const toggleModality = (m: Modality) => {
    setSelectedModalities((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold">Multimodal Semantic Search</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Search across document text, image OCR & diagrams, audio transcripts, and video scenes using natural language.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          runSearch();
        }}
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='e.g. "Find the discussion about the project budget" or "Find the video segment explaining the dashboard"'
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 transition"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? 'Searching...' : 'Search'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400 flex items-center gap-1 mr-1">
            <Filter className="h-3.5 w-3.5" /> Filter Modalities:
          </span>
          {MODALITIES.map((m) => (
            <button
              type="button"
              key={m}
              onClick={() => toggleModality(m)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize border transition ${
                selectedModalities.includes(m)
                  ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300'
                  : 'border-[var(--border-subtle)] text-slate-400 hover:text-white'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        {history.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] text-slate-500 flex items-center gap-1">
              <Clock className="h-3 w-3" /> Recent:
            </span>
            {history.map((h, i) => (
              <button
                type="button"
                key={i}
                onClick={() => {
                  setQuery(h);
                  runSearch(h);
                }}
                className="rounded-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] px-2.5 py-0.5 text-[11px] text-slate-400 hover:text-white"
              >
                {h}
              </button>
            ))}
          </div>
        )}
      </form>

      {searchMode && (
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>
            Found <strong className="text-white">{results.length}</strong> matching chunk(s)
          </span>
          <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-indigo-400">
            Engine: {searchMode === 'semantic_vector' ? 'Gemini Vector Similarity (pgvector)' : 'Keyword / BM25 Fallback'}
          </span>
        </div>
      )}

      <div className="space-y-3">
        {results.map((r) => (
          <div key={r.id} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-indigo-400" />
                <span className="text-sm font-semibold">{r.file_name || 'Source File'}</span>
                <span className={`rounded-md border px-2 py-0.5 text-[10px] uppercase ${getModalityBadge(r.modality)}`}>
                  {r.modality}
                </span>
                {r.page_number && <span className="text-xs text-slate-400">Page {r.page_number}</span>}
                {r.timestamp_start && (
                  <span className="text-xs text-slate-400">
                    {r.timestamp_start} {r.timestamp_end ? `- ${r.timestamp_end}` : ''}
                  </span>
                )}
              </div>
              {r.similarity !== undefined && (
                <span className="text-xs font-mono text-emerald-400">
                  Match: {Math.round(r.similarity * 100)}%
                </span>
              )}
            </div>
            <p className="text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">{r.content}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
