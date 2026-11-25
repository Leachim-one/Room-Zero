import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Send,
  Plus,
  Trash2,
  Sparkles,
  ExternalLink,
  Globe,
  Brain,
  ChevronDown,
  MessageSquare,
  CheckCircle2,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import { useNowActions } from '../../context/NowContext';
import CsMentorMessageRenderer from './CsMentorMessageRenderer';

const API_BASE = api.defaults.baseURL || 'http://localhost:5000/api/v1';

export default function CsMentorDrawer({
  isOpen,
  onClose,
  currentContext = null, // { currentLevelTitle, currentTopic, activeTab }
}) {
  const toast = useToast();
  const { getNowMs } = useNowActions();
  const [threads, setThreads] = useState([]);
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [quickActions, setQuickActions] = useState([]);
  const [memoryFacts, setMemoryFacts] = useState([]);
  const [showMemory, setShowMemory] = useState(false);

  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamStatus, setStreamStatus] = useState('');
  const [streamingContent, setStreamingContent] = useState('');
  const [streamingSources, setStreamingSources] = useState([]);
  const [webResearchMode, setWebResearchMode] = useState('auto'); // 'auto' | 'always' | 'off'

  const [targetedAnswers, setTargetedAnswers] = useState({});
  const [submittingForm, setSubmittingForm] = useState(false);

  const messagesEndRef = useRef(null);
  const abortRef = useRef(null);

  const loadBootstrap = async () => {
    try {
      const [profRes, threadsRes] = await Promise.all([
        api.get('/cs-mentor/profile'),
        api.get('/cs-mentor/threads'),
      ]);
      const pData = profRes.data?.data;
      setQuickActions(pData?.quickActions || []);
      setMemoryFacts(pData?.profile?.memoryFacts || []);

      const tList = threadsRes.data?.data?.threads || [];
      setThreads(tList);
      if (tList.length > 0 && !activeThreadId) {
        setActiveThreadId(tList[0]._id);
      }
    } catch (err) {
      console.error('Failed loading mentor bootstrap:', err);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadBootstrap();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !activeThreadId || streaming) {
      if (!activeThreadId) setMessages([]);
      return;
    }
    api
      .get(`/cs-mentor/threads/${activeThreadId}/messages`)
      .then((res) => {
        setMessages((prev) => {
          const fetched = res.data?.data?.messages || [];
          const seen = new Set();
          return fetched.filter((m) => {
            if (!m?._id || seen.has(m._id)) return false;
            seen.add(m._id);
            return true;
          });
        });
      })
      .catch(() => {});
  }, [isOpen, activeThreadId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingContent]);

  const handleNewThread = async () => {
    try {
      const res = await api.post('/cs-mentor/threads', { title: 'New Mentor Session' });
      const created = res.data?.data?.thread;
      if (created) {
        setThreads((prev) => [created, ...prev]);
        setActiveThreadId(created._id);
        setMessages([]);
      }
    } catch (err) {
      toast.error(err.message || 'Could not create thread');
    }
  };

  const handleDeleteThread = async (tid) => {
    try {
      await api.delete(`/cs-mentor/threads/${tid}`);
      const next = threads.filter((t) => t._id !== tid);
      setThreads(next);
      if (activeThreadId === tid) {
        setActiveThreadId(next[0]?._id || null);
        setMessages([]);
      }
      toast.info('Conversation deleted');
    } catch (err) {
      toast.error(err.message || 'Delete failed');
    }
  };

  const handleDeleteMemory = async (memoryId) => {
    try {
      const res = await api.delete(`/cs-mentor/memory/${memoryId}`);
      setMemoryFacts(res.data?.data?.memoryFacts || []);
    } catch (err) {
      toast.error(err.message || 'Could not remove memory item');
    }
  };

  const sendMessage = async ({ text = '', quickActionId = null } = {}) => {
    if (streaming) return;
    const trimmed = String(text || '').trim();
    if (!trimmed && !quickActionId) return;

    const nowMs = getNowMs();
    const tempUserId = `temp-u-${nowMs}`;
    const qaObj = quickActions.find((q) => q.id === quickActionId);
    const visiblePrompt = trimmed || qaObj?.label || '';

    setMessages((prev) => [
      ...prev,
      { _id: tempUserId, role: 'user', content: visiblePrompt, createdAt: new Date(nowMs).toISOString() },
    ]);
    setInput('');
    setStreaming(true);
    setStreamStatus('');
    setStreamingContent('');
    setStreamingSources([]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const endpoint = activeThreadId
        ? `${API_BASE}/cs-mentor/threads/${activeThreadId}/stream`
        : `${API_BASE}/cs-mentor/chat/stream`;

      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          threadId: activeThreadId,
          message: trimmed,
          quickActionId,
          enableWebResearch: webResearchMode,
          extraContext: currentContext,
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`Mentor connection failed (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let currentEvent = 'message';
      let accumulated = '';

      const processLine = (rawLine) => {
        const line = rawLine.replace(/\r$/, '');
        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          const dataStr = line.slice(5).trim();
          if (!dataStr) return;
          try {
            const payload = JSON.parse(dataStr);
            if (currentEvent === 'thread' && payload.thread) {
              setActiveThreadId(payload.thread._id);
              setThreads((prev) => {
                const exists = prev.some((t) => t._id === payload.thread._id);
                return exists
                  ? prev.map((t) => (t._id === payload.thread._id ? payload.thread : t))
                  : [payload.thread, ...prev];
              });
            } else if (currentEvent === 'status') {
              setStreamStatus(payload.label || '');
            } else if (currentEvent === 'sources') {
              setStreamingSources(payload.sources || []);
            } else if (currentEvent === 'delta') {
              accumulated += payload.delta || '';
              // Hide incomplete HTML control comment suffix during live stream preview
              const cleanPreview = accumulated.replace(/<!--(?:MEMORY_FACT|TARGETED_FORM)[\s\S]*$/g, '').trim();
              setStreamingContent(cleanPreview);
            } else if (currentEvent === 'done') {
              setStreamStatus('');
              if (payload.assistantMessage) {
                setMessages((prev) => {
                  const next = [
                    ...prev.filter((m) => m._id !== tempUserId),
                    payload.userMessage,
                    payload.assistantMessage,
                  ].filter(Boolean);
                  const seen = new Set();
                  return next.filter((m) => {
                    if (!m?._id || seen.has(m._id)) return false;
                    seen.add(m._id);
                    return true;
                  });
                });
              }
              if (payload.extractedMemoryFacts?.length) {
                loadBootstrap();
              }
              setStreamingContent('');
              setStreamingSources([]);
            } else if (currentEvent === 'error') {
              toast.error(payload.message || 'Mentor stream error');
            }
          } catch {
            // ignore partial SSE JSON
          }
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';
        for (const chunk of parts) {
          chunk.split('\n').forEach(processLine);
        }
      }
      if (buffer.trim()) {
        buffer.split('\n').forEach(processLine);
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        toast.error(err.message || 'Mentor request failed');
      }
    } finally {
      setStreaming(false);
      setStreamStatus('');
      abortRef.current = null;
    }
  };

  const handleSubmitTargetedForm = async (form) => {
    if (!form) return;
    setSubmittingForm(true);
    try {
      await api.post('/cs-mentor/targeted-form', {
        formTitle: form.title,
        answers: targetedAnswers,
        isPrivate: false,
      });
      toast.success('Saved context for Mentor! Continuing guidance...');
      setTargetedAnswers({});
      await sendMessage({
        text: `I filled out "${form.title}": ${JSON.stringify(targetedAnswers)}. Continue based on this context.`,
      });
    } catch (err) {
      toast.error(err.message || 'Failed submitting form');
    } finally {
      setSubmittingForm(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      data-testid="cs-mentor-drawer"
      className="fixed inset-y-0 right-0 z-50 w-full sm:w-[480px] lg:w-[540px] bg-white dark:bg-[#0c1220] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col font-mono animate-fadeIn"
    >
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-xl bg-sky-500/10 text-sky-500 border border-sky-500/30 shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              CS AI Career Mentor
            </h2>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              Vision-Aware · Live Web Research · Cross-Session Memory
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="mentor-memory-toggle"
            onClick={() => setShowMemory((s) => !s)}
            className={`px-2 py-1.5 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition-colors ${
              showMemory
                ? 'border-indigo-500 bg-indigo-500/10 text-indigo-500'
                : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
            title="Inspect or edit what the Mentor remembers across sessions"
          >
            <Brain className="w-3.5 h-3.5" />
            <span>{memoryFacts.length}</span>
          </button>

          <button
            type="button"
            data-testid="mentor-new-thread-btn"
            onClick={handleNewThread}
            className="px-2.5 py-1.5 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-sky-600 dark:text-sky-400 text-[10px] font-bold flex items-center gap-1"
            title="Start a new thread"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>

          <button
            type="button"
            data-testid="close-mentor-drawer-btn"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Close Mentor Drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Thread Selector & Research Mode Strip */}
      <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-[11px] bg-white dark:bg-[#0c1220] shrink-0">
        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <select
            data-testid="mentor-thread-select"
            value={activeThreadId || ''}
            onChange={(e) => setActiveThreadId(e.target.value || null)}
            className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-sky-500"
          >
            {threads.length === 0 ? (
              <option value="">Start first session...</option>
            ) : (
              threads.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.title} ({t.messageCount || 0})
                </option>
              ))
            )}
          </select>
          {activeThreadId && (
            <button
              type="button"
              onClick={() => handleDeleteThread(activeThreadId)}
              className="p-1 text-slate-400 hover:text-rose-500"
              title="Delete thread"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          data-testid="mentor-research-mode-btn"
          onClick={() =>
            setWebResearchMode((m) => (m === 'auto' ? 'always' : m === 'always' ? 'off' : 'auto'))
          }
          className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 shrink-0 ${
            webResearchMode === 'always'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500'
              : webResearchMode === 'off'
              ? 'border-slate-300 dark:border-slate-700 text-slate-400'
              : 'border-sky-500/30 bg-sky-500/10 text-sky-500'
          }`}
          title="Live web research with source citations"
        >
          <Globe className="w-3 h-3" />
          <span>Web: {webResearchMode.toUpperCase()}</span>
        </button>
      </div>

      {/* Expandable Memory Inspector */}
      {showMemory && (
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-indigo-500/5 max-h-44 overflow-y-auto space-y-2 text-[11px] shrink-0">
          <div className="flex items-center justify-between text-indigo-600 dark:text-indigo-400 font-bold uppercase text-[10px]">
            <span>Saved Mentor Memory Across Sessions</span>
            <span className="text-slate-400 font-normal">Private entries excluded</span>
          </div>
          {memoryFacts.length === 0 ? (
            <p className="text-slate-400 font-sans">
              No saved memory facts yet. As you chat or answer targeted forms, key facts appear here.
            </p>
          ) : (
            memoryFacts.map((m) => (
              <div
                key={m._id}
                className="flex items-start justify-between gap-2 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-sans"
              >
                <div className="min-w-0">
                  <span className="font-mono text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-500 mr-1.5">
                    {m.category}
                  </span>
                  <span className="text-slate-700 dark:text-slate-200">{m.fact}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteMemory(m._id)}
                  className="text-slate-400 hover:text-rose-500 shrink-0"
                  title="Forget fact"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Quick Actions Bar (all 9 quick actions from Section 3.1) */}
      <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800/80 flex flex-wrap gap-1.5 max-h-24 overflow-y-auto shrink-0">
        {quickActions.map((qa) => (
          <button
            key={qa.id}
            type="button"
            data-testid={`mentor-quick-${qa.id}`}
            disabled={streaming}
            onClick={() => sendMessage({ quickActionId: qa.id })}
            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-sky-500 hover:text-sky-500 text-[10px] font-bold text-slate-600 dark:text-slate-300 transition-colors disabled:opacity-50"
          >
            {qa.label}
          </button>
        ))}
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 font-sans text-xs">
        {messages.length === 0 && !streaming && (
          <div className="p-4 rounded-2xl border border-sky-500/30 bg-sky-500/5 space-y-2">
            <p className="font-mono font-bold text-sky-600 dark:text-sky-400 text-xs">
              Founder Mentor Ready
            </p>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Your ambition and baseline profile are loaded. Ask anything about CS vs AI agents, curriculum audit, daily planning, building for global markets from Nigeria, or tap a quick action above.
            </p>
          </div>
        )}

        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg._id}
              data-testid={`mentor-msg-${msg.role}`}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} space-y-1.5`}
            >
              <div
                className={`max-w-[92%] min-w-0 rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                  isUser
                    ? 'bg-sky-600 text-white font-medium whitespace-pre-wrap'
                    : 'bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                }`}
              >
                {isUser ? msg.content : <CsMentorMessageRenderer content={msg.content} isStreaming={false} />}
              </div>

              {/* Cited Live Research Sources */}
              {!isUser && Array.isArray(msg.sources) && msg.sources.length > 0 && (
                <div className="flex flex-wrap gap-1.5 max-w-[92%]">
                  {msg.sources.map((src, sIdx) => (
                    <a
                      key={sIdx}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 hover:border-sky-500 text-[10px] font-mono text-sky-600 dark:text-sky-400 flex items-center gap-1"
                    >
                      <span className="truncate max-w-[190px]">{src.title || src.url}</span>
                      <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                    </a>
                  ))}
                </div>
              )}

              {/* Targeted Clarification Form emitted by Mentor */}
              {!isUser && msg.targetedForm && (
                <div className="w-full max-w-[92%] p-3.5 rounded-2xl border border-amber-500/30 bg-amber-500/5 space-y-2.5 font-mono">
                  <div className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                    {msg.targetedForm.title}
                  </div>
                  {msg.targetedForm.reason && (
                    <p className="text-[11px] font-sans text-slate-500">{msg.targetedForm.reason}</p>
                  )}
                  <div className="space-y-2">
                    {(msg.targetedForm.fields || []).map((f) => (
                      <div key={f.key} className="space-y-1">
                        <label className="text-[10px] text-slate-500 block">{f.label}</label>
                        {f.type === 'select' && Array.isArray(f.options) ? (
                          <select
                            value={targetedAnswers[f.key] || ''}
                            onChange={(e) =>
                              setTargetedAnswers((prev) => ({ ...prev, [f.key]: e.target.value }))
                            }
                            className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                          >
                            <option value="">Select...</option>
                            {f.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type={f.type === 'number' ? 'number' : 'text'}
                            value={targetedAnswers[f.key] || ''}
                            onChange={(e) =>
                              setTargetedAnswers((prev) => ({ ...prev, [f.key]: e.target.value }))
                            }
                            className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={submittingForm}
                    onClick={() => handleSubmitTargetedForm(msg.targetedForm)}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{submittingForm ? 'Saving...' : 'Submit Context'}</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {streaming && (
          <div className="flex flex-col items-start space-y-1.5">
            {streamStatus && (
              <span className="text-[10px] font-mono text-sky-500 animate-pulse">{streamStatus}</span>
            )}
            <div
              data-testid="mentor-streaming-bubble"
              className="max-w-[92%] min-w-0 rounded-2xl px-3.5 py-2.5 bg-slate-100 dark:bg-slate-900 border border-sky-500/30 text-slate-800 dark:text-slate-100 leading-relaxed"
            >
              <CsMentorMessageRenderer content={streamingContent} isStreaming={true} />
            </div>
            {streamingSources.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {streamingSources.map((s, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-0.5 rounded bg-sky-500/10 text-sky-500 text-[10px] font-mono"
                  >
                    Source: {s.title}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage({ text: input });
        }}
        className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 flex items-end gap-2 shrink-0"
      >
        <textarea
          rows={2}
          data-testid="mentor-chat-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              sendMessage({ text: input });
            }
          }}
          placeholder="Ask about direction, topics, code decisions, or today's plan..."
          className="flex-1 resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 text-xs font-sans text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
        />
        <button
          type="submit"
          data-testid="mentor-send-btn"
          disabled={streaming || !input.trim()}
          className="p-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-40 transition-colors shrink-0"
          aria-label="Send message to Mentor"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
