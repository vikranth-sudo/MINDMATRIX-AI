import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Send,
  Trash2,
  Copy,
  RotateCcw,
  Check,
  FileCheck2,
  Sparkles,
  BookOpen,
  MessageSquare,
} from 'lucide-react';
import { api, streamChatRequest } from '../services/api';
import { Conversation, FileRecord, Message, SourceCitation } from '../types';
import { getModalityBadge } from '../utils/format';

const SUGGESTED_PROMPTS = [
  'Compare the project requirements in the PDF with the team discussion in the audio and identify missing features in the video.',
  'Summarize all key decisions, action items, and deadlines across my selected files.',
  'Identify any inconsistencies or contradictions between the architecture diagram and the written spec.',
  'Extract all technical entities, metrics, and dates from the selected documents.',
];

export const WorkspacePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(searchParams.get('c'));
  const [messages, setMessages] = useState<Message[]>([]);
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  const [input, setInput] = useState(searchParams.get('prompt') || '');
  const [streaming, setStreaming] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadInitial = async () => {
    const [cRes, fRes] = await Promise.all([api.get('/conversations'), api.get('/files')]);
    setConversations(cRes.data.data || []);
    setFiles((fRes.data.data || []).filter((f: FileRecord) => f.processing_status === 'completed'));
  };

  useEffect(() => {
    loadInitial();
  }, []);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    api.get(`/conversations/${activeConvId}`).then((res) => {
      const conv = res.data.data;
      setMessages(conv.messages || []);
      if (conv.selected_file_ids?.length) {
        setSelectedFileIds(conv.selected_file_ids);
      }
    });
  }, [activeConvId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const toggleFile = (id: string) => {
    setSelectedFileIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleNewConversation = () => {
    setActiveConvId(null);
    setMessages([]);
  };

  const handleDeleteConversation = async (id: string) => {
    await api.delete(`/conversations/${id}`);
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeConvId === id) {
      setActiveConvId(null);
      setMessages([]);
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || streaming) return;
    if (!textOverride) setInput('');

    const tempUserMsg: Message = {
      id: `temp-u-${Date.now()}`,
      conversation_id: activeConvId || 'new',
      role: 'user',
      content: text,
      source_metadata: [],
      created_at: new Date().toISOString(),
    };
    const tempAiId = `temp-a-${Date.now()}`;
    const tempAiMsg: Message = {
      id: tempAiId,
      conversation_id: activeConvId || 'new',
      role: 'assistant',
      content: '',
      source_metadata: [],
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, tempUserMsg, tempAiMsg]);
    setStreaming(true);

    let resolvedConvId = activeConvId;

    await streamChatRequest(
      { conversationId: activeConvId, message: text, fileIds: selectedFileIds },
      {
        onMeta: (meta) => {
          resolvedConvId = meta.conversationId;
          if (!activeConvId) {
            setActiveConvId(meta.conversationId);
          }
          setMessages((prev) =>
            prev.map((m) => (m.id === tempAiId ? { ...m, source_metadata: meta.sources || [] } : m))
          );
        },
        onDelta: (delta) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === tempAiId ? { ...m, content: m.content + delta } : m))
          );
        },
        onDone: (data) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === tempAiId ? data.message : m))
          );
          if (resolvedConvId) {
            api.get('/conversations').then((r) => setConversations(r.data.data || []));
          }
          setStreaming(false);
        },
        onError: (errMsg) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === tempAiId ? { ...m, content: `Error: ${errMsg}` } : m))
          );
          setStreaming(false);
        },
      }
    );
  };

  const handleCopy = (id: string, content: string) => {
    navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="flex flex-col lg:flex-row gap-4 h-[calc(100vh-8rem)] max-w-7xl mx-auto">
      {/* Left: Conversations & Multi-File Context */}
      <div className="w-full lg:w-72 shrink-0 flex flex-col gap-4 overflow-hidden">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3 flex flex-col max-h-[45%]">
          <button
            onClick={handleNewConversation}
            className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition mb-3"
          >
            <Plus className="h-3.5 w-3.5" /> New Intelligence Session
          </button>
          <div className="overflow-y-auto space-y-1 pr-1">
            {conversations.map((c) => (
              <div
                key={c.id}
                className={`group flex items-center justify-between rounded-xl px-3 py-2 text-xs cursor-pointer transition ${
                  activeConvId === c.id
                    ? 'bg-indigo-500/15 text-indigo-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-800/40'
                }`}
                onClick={() => setActiveConvId(c.id)}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{c.title}</span>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteConversation(c.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 text-rose-400 hover:text-rose-300 p-0.5"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Multi-file attachment selector */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3 flex-1 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <FileCheck2 className="h-3.5 w-3.5 text-indigo-400" />
              Context Sources ({selectedFileIds.length || 'Auto'})
            </span>
            {selectedFileIds.length > 0 && (
              <button onClick={() => setSelectedFileIds([])} className="text-[11px] text-indigo-400 hover:underline">
                Clear
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-400 mb-2">
            Select specific files or leave empty for automatic semantic retrieval.
          </p>
          <div className="overflow-y-auto space-y-1.5 pr-1">
            {files.length === 0 ? (
              <p className="text-xs text-slate-500 py-3 text-center">No processed files available.</p>
            ) : (
              files.map((f) => {
                const checked = selectedFileIds.includes(f.id);
                return (
                  <label
                    key={f.id}
                    className={`flex items-center gap-2 rounded-xl border p-2 text-xs cursor-pointer transition ${
                      checked
                        ? 'border-indigo-500/60 bg-indigo-500/10'
                        : 'border-[var(--border-subtle)] hover:border-slate-600'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleFile(f.id)}
                      className="rounded accent-indigo-500"
                    />
                    <span className="truncate flex-1">{f.file_name}</span>
                    <span className={`rounded px-1.5 py-0.5 text-[9px] uppercase border ${getModalityBadge(f.file_type)}`}>
                      {f.file_type}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Main Chat Panel */}
      <div className="flex-1 flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-4 lg:p-6 space-y-5">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-2xl mx-auto space-y-5">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400">
                <Sparkles className="h-7 w-7" />
              </div>
              <div>
                <h2 className="text-xl font-bold">Cross-Modal AI Knowledge Assistant</h2>
                <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                  Ask questions that connect PDFs, diagrams, audio recordings, and videos with grounded citations.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full text-left">
                {SUGGESTED_PROMPTS.map((p, i) => (
                  <button
                    key={i}
                    onClick={() => sendMessage(p)}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] p-3 text-xs text-slate-400 hover:border-indigo-500/60 hover:text-white transition"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[88%] rounded-2xl p-4 text-sm ${
                    msg.role === 'user'
                      ? 'bg-indigo-600 text-white'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-primary)]'
                  }`}
                >
                  <div className="whitespace-pre-wrap leading-relaxed">{msg.content || (streaming ? 'Thinking...' : '')}</div>

                  {msg.role === 'assistant' && msg.source_metadata?.length > 0 && (
                    <div className="mt-4 border-t border-[var(--border-subtle)] pt-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400 flex items-center gap-1.5 mb-2">
                        <BookOpen className="h-3 w-3" /> Grounded Source References
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.source_metadata.slice(0, 6).map((s: SourceCitation, idx: number) => (
                          <span
                            key={idx}
                            title={s.excerpt}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 py-1 text-[11px]"
                          >
                            <span className="font-medium">{s.fileName}</span>
                            {s.pageNumber && <span className="text-slate-400">p.{s.pageNumber}</span>}
                            {s.timestampStart && <span className="text-slate-400">{s.timestampStart}</span>}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {msg.role === 'assistant' && msg.content && (
                    <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-400">
                      <button
                        onClick={() => handleCopy(msg.id, msg.content)}
                        className="inline-flex items-center gap-1 hover:text-white transition"
                      >
                        {copiedId === msg.id ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                        {copiedId === msg.id ? 'Copied' : 'Copy'}
                      </button>
                      <button
                        onClick={() => {
                          const lastUser = [...messages].reverse().find((m) => m.role === 'user');
                          if (lastUser) sendMessage(lastUser.content);
                        }}
                        className="inline-flex items-center gap-1 hover:text-white transition"
                      >
                        <RotateCcw className="h-3 w-3" /> Regenerate
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="border-t border-[var(--border-subtle)] p-3.5 flex items-end gap-2.5 bg-[var(--bg-secondary)]"
        >
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder="Ask across your uploaded PDFs, images, audio & video..."
            className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-4 py-2.5 text-sm outline-none focus:border-indigo-500 resize-none"
          />
          <button
            type="submit"
            disabled={streaming || !input.trim()}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 transition"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">{streaming ? 'Synthesizing...' : 'Send'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
