import React, { useEffect, useRef, useState } from 'react';
import { Send, Square, Sparkles, Terminal, Wrench, ChevronDown, ChevronUp, Pin, Brain, Compass } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { useNowActions } from '../../context/NowContext';
import { formatLocalTimeShort, DEFAULT_TIMEZONE } from '../../utils/liveClock';
import CsMentorMessageRenderer from './CsMentorMessageRenderer';
import CsInlineCards from './CsInlineCards';
import CsMemoryPanelModal from './CsMemoryPanelModal';
import CsCareerNavigatorModal from './CsCareerNavigatorModal';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

const BRANCH_FOCUS_LABELS = {
  fullstack_ai_core: 'Full-Stack + Applied AI',
  cloud_devops: 'Cloud & DevOps',
  appsec_security: 'Cybersecurity & AppSec',
  data_engineering: 'Data Engineering',
  ai_engineering: 'Applied AI Engineering',
  qa_automation: 'QA & Test Automation',
};

const STARTER_CHIPS = [
  'What time is it?',
  'What should I do today?',
  'Start a 25m JavaScript timer',
  'Show my plan',
  'Explain variables simply',
  'Will AI replace full-stack devs?',
];

export default function CsMentorChatHome({
  primaryThread = null,
  messages = [],
  setMessages,
  activeTimer = null,
  activePlan = null,
  careerFocus = 'fullstack_ai_core',
  planVersions = [],
  voicePreference = 'mentor',
  timezone = 'Africa/Lagos',
  draftPrompt = '',
  draftPromptKey = 0,
  onAcceptPlan,
  onRejectPlan,
  busyPlanId = null,
  onExplorePath = null,
  busyPathKey = null,
  onTimerAction,
  onStartTimer,
  onOpenLesson,
  onNudgeAction,
  onOpenStageTest,
  onOpenRevisions,
  onTimerSync,
  onChatCompleted,
}) {
  const toast = useToast();
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamStatus, setStreamStatus] = useState('');
  const [streamingContent, setStreamingContent] = useState('');
  const [streamingCards, setStreamingCards] = useState([]);
  const [streamingTools, setStreamingTools] = useState([]);
  const [pinnedExpanded, setPinnedExpanded] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [careerOpen, setCareerOpen] = useState(false);
  const abortRef = useRef(null);
  const feedRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    if (draftPrompt && draftPromptKey > 0) {
      setInput(draftPrompt);
      textareaRef.current?.focus();
    }
  }, [draftPrompt, draftPromptKey]);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [messages.length, streamingContent, streamingCards.length]);

  const formatMsgTime = (iso) =>
    formatLocalTimeShort(iso, { timezone: timezone || DEFAULT_TIMEZONE });

  const { getNowMs } = useNowActions();

  const stopStream = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  };

  const sendMessage = async (overrideText) => {
    if (streaming) return;
    const text = String(overrideText !== undefined ? overrideText : input).trim();
    if (!text) return;

    const nowMs = getNowMs();
    const tempUserId = `temp-u-${nowMs}`;
    setMessages((prev) => [
      ...prev,
      {
        _id: tempUserId,
        role: 'user',
        content: text,
        createdAt: new Date(nowMs).toISOString(),
      },
    ]);
    if (overrideText === undefined) setInput('');
    setStreaming(true);
    setStreamStatus('Thinking...');
    setStreamingContent('');
    setStreamingCards([]);
    setStreamingTools([]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const endpoint = primaryThread?._id
        ? `${API_BASE}/cs-mentor/threads/${primaryThread._id}/stream`
        : `${API_BASE}/cs-mentor/chat/stream`;

      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          threadId: primaryThread?._id || null,
          message: text,
          enableWebResearch: 'auto',
          extraContext: { view: 'mentor_home' },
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
            if (currentEvent === 'status') {
              setStreamStatus(payload.label || '');
            } else if (currentEvent === 'tool') {
              setStreamStatus(`Checking ${String(payload.toolName || 'tool').replace(/_/g, ' ')}...`);
              if (payload.toolName) {
                setStreamingTools((prev) => [...prev, payload]);
              }
            } else if (currentEvent === 'card' && payload.card) {
              setStreamingCards((prev) => [...prev, payload.card]);
            } else if (currentEvent === 'timer') {
              onTimerSync?.(payload.timer ?? null);
            } else if (currentEvent === 'delta') {
              accumulated += payload.delta || '';
              const cleanPreview = accumulated
                .replace(/<!--(?:MEMORY_FACT|TARGETED_FORM)[\s\S]*$/g, '')
                .trim();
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
              setStreamingContent('');
              setStreamingCards([]);
              setStreamingTools([]);
              onChatCompleted?.(payload);
            } else if (currentEvent === 'error') {
              toast.error(payload.message || 'Mentor stream error');
            }
          } catch (parseErr) {
            console.error('[CS SSE Parse Error]', currentEvent, parseErr?.message || parseErr);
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
        toast.error(err.message || 'Could not reach mentor');
      }
    } finally {
      setStreaming(false);
      setStreamStatus('');
      abortRef.current = null;
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handlePromptAdjust = (promptText) => {
    setInput(promptText);
    textareaRef.current?.focus();
  };

  return (
    <div
      data-testid="cs-mentor-chat-home"
      className="flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm overflow-hidden min-h-[420px] max-h-[calc(100dvh-260px)] sm:min-h-[540px] sm:max-h-[calc(100vh-230px)]"
    >
      {/* Subtle voice status bar */}
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          {voicePreference === 'drill_instructor' ? (
            <Terminal className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 text-sky-500 shrink-0" />
          )}
          <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
            {voicePreference === 'drill_instructor'
              ? 'Drill Instructor Mode'
              : 'Your CS Mentor'}
          </span>
          <span className="hidden sm:inline text-slate-500 dark:text-slate-400">
            · Ask anything, review ideas, manage timers & stages right here
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {streaming && streamStatus && (
            <span className="text-[11px] font-mono text-sky-600 dark:text-sky-400 shrink-0 animate-pulse">
              {streamStatus}
            </span>
          )}
          <button
            type="button"
            data-testid="cs-career-open-btn"
            onClick={() => setCareerOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-sky-400 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors"
            title="Focus/Skip rubric, M8 side-hustle scores & Assisted LinkedIn review"
          >
            <Compass className="w-3.5 h-3.5 text-emerald-500" />
            <span>Career & LinkedIn</span>
          </button>
          <button
            type="button"
            data-testid="cs-memory-open-btn"
            onClick={() => setMemoryOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-sky-400 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors"
            title="View & edit what the mentor remembers across web & Telegram"
          >
            <Brain className="w-3.5 h-3.5 text-sky-500" />
            <span>Memory</span>
          </button>
        </div>
      </div>

      {/* Collapsible Pinned Plan Card inside Chat */}
      {activePlan && (
        <div
          data-testid="cs-pinned-plan-bar"
          className="px-3.5 sm:px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-sky-50/50 dark:bg-slate-900/40 text-xs"
        >
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <Pin className="w-3 h-3 text-sky-500 shrink-0" />
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                Pinned Plan · v{activePlan.version || 1}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  activePlan.status === 'proposed'
                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {activePlan.status === 'proposed' ? 'Proposed — Review' : 'Active Plan'}
              </span>
              <span className="hidden sm:inline px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-[10px] text-slate-600 dark:text-slate-300">
                Focus: {BRANCH_FOCUS_LABELS[careerFocus] || careerFocus}
              </span>
            </div>
            <button
              type="button"
              data-testid="cs-pinned-plan-toggle"
              onClick={() => setPinnedExpanded((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline shrink-0"
            >
              {pinnedExpanded ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" /> Hide Plan
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" /> View Plan
                </>
              )}
            </button>
          </div>

          {pinnedExpanded && (
            <div
              data-testid="cs-pinned-plan-panel"
              className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/80 space-y-2"
            >
              <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-600 dark:text-slate-300">
                <span className="sm:hidden px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-[10px]">
                  Focus: {BRANCH_FOCUS_LABELS[careerFocus] || careerFocus}
                </span>
                {activePlan.dailyHours ? (
                  <span>
                    Target pace: <strong>{activePlan.dailyHours}h/day</strong>
                  </span>
                ) : null}
              </div>
              {activePlan.summary && (
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                  {activePlan.summary}
                </p>
              )}
              {Array.isArray(activePlan.stagesSnapshot) && activePlan.stagesSnapshot.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {activePlan.stagesSnapshot.slice(0, 4).map((st, idx) => (
                    <div
                      key={st.stageId || idx}
                      className="flex items-center justify-between gap-2 px-2 py-1 rounded-md bg-white dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 text-[11px] min-w-0"
                    >
                      <span className="truncate text-slate-800 dark:text-slate-200">
                        {idx + 1}. {st.title}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-500">
                        {st.plannedDays}d
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {activePlan.nextAction && (
                <div className="text-[11px] text-sky-700 dark:text-sky-300">
                  <strong>Next step:</strong> {activePlan.nextAction}
                </div>
              )}
              {activePlan.status === 'proposed' && activePlan._id && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={busyPlanId === String(activePlan._id)}
                    data-testid="cs-pinned-plan-accept-btn"
                    onClick={() => onAcceptPlan?.(String(activePlan._id))}
                    className="px-3 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-medium"
                  >
                    {busyPlanId === String(activePlan._id) ? 'Saving...' : 'Accept Plan'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handlePromptAdjust(
                        `Can we adjust Plan v${activePlan.version || 1}? Here's what I'd change: `
                      )
                    }
                    className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Adjust
                  </button>
                  {onRejectPlan && (
                    <button
                      type="button"
                      disabled={busyPlanId === String(activePlan._id)}
                      onClick={() => onRejectPlan(String(activePlan._id))}
                      className="px-2 py-1 text-slate-500 hover:text-slate-700 dark:text-slate-400"
                    >
                      Dismiss
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Conversation feed */}
      <div
        ref={feedRef}
        data-testid="cs-chat-feed"
        className="flex-1 overflow-y-auto overflow-x-hidden px-3.5 sm:px-5 py-4 space-y-4"
      >
        {messages.map((msg, i) => {
          const isUser = msg.role === 'user';
          const msgKey = msg._id || `msg-${i}`;
          const tools = Array.isArray(msg.toolCalls) ? msg.toolCalls : [];

          return (
            <div
              key={msgKey}
              data-testid={isUser ? 'cs-msg-user' : 'cs-msg-assistant'}
              className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[92%] sm:max-w-[82%] min-w-0 rounded-2xl px-4 py-3 text-sm ${
                  isUser
                    ? 'bg-sky-600 text-white rounded-br-sm'
                    : 'bg-slate-100/80 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 rounded-bl-sm'
                }`}
              >
                {!isUser && (
                  <div className="flex items-center justify-between gap-3 mb-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-semibold uppercase tracking-wide">
                      {msg.voiceUsed === 'drill_instructor' ? 'Drill Instructor' : 'Mentor'}
                    </span>
                    {msg.createdAt && (
                      <span className="font-mono">{formatMsgTime(msg.createdAt)}</span>
                    )}
                  </div>
                )}

                {isUser ? (
                  <div className="whitespace-pre-wrap break-words leading-relaxed">
                    {msg.content}
                  </div>
                ) : (
                  <>
                    <CsMentorMessageRenderer content={msg.content || ''} isStreaming={false} />
                    {tools.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {tools.slice(0, 4).map((t, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-[10px] font-mono text-slate-500 dark:text-slate-400"
                          >
                            <Wrench className="w-2.5 h-2.5 text-sky-500" />
                            {String(t.toolName || '').replace(/_/g, ' ')}
                          </span>
                        ))}
                      </div>
                    )}
                    <CsInlineCards
                      cards={msg.cards || []}
                      activeTimer={activeTimer}
                      planVersions={planVersions}
                      busyPlanId={busyPlanId}
                      busyPathKey={busyPathKey}
                      onAcceptPlan={onAcceptPlan}
                      onRejectPlan={onRejectPlan}
                      onPromptAdjust={handlePromptAdjust}
                      onExplorePath={onExplorePath}
                      onTimerAction={onTimerAction}
                      onOpenLesson={onOpenLesson}
                      onSendMessage={sendMessage}
                      onStartTimer={onStartTimer}
                      onNudgeAction={onNudgeAction}
                      onOpenStageTest={onOpenStageTest}
                      onOpenRevisions={onOpenRevisions}
                    />
                  </>
                )}
              </div>
            </div>
          );
        })}

        {/* Active streaming bubble */}
        {streaming && (
          <div className="flex justify-start" data-testid="cs-msg-streaming">
            <div className="max-w-[92%] sm:max-w-[82%] rounded-2xl rounded-bl-sm px-4 py-3 bg-slate-100/80 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100">
              {streamingTools.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {streamingTools.map((t, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/10 text-[10px] font-mono text-sky-700 dark:text-sky-300"
                    >
                      <Wrench className="w-2.5 h-2.5" />
                      {String(t.toolName || '').replace(/_/g, ' ')}
                    </span>
                  ))}
                </div>
              )}
              {streamingContent ? (
                <CsMentorMessageRenderer content={streamingContent} isStreaming />
              ) : (
                <span className="text-xs text-slate-500 dark:text-slate-400 animate-pulse">
                  {streamStatus || 'Thinking...'}
                </span>
              )}
              {streamingCards.length > 0 && (
                <CsInlineCards
                  cards={streamingCards}
                  activeTimer={activeTimer}
                  planVersions={planVersions}
                  busyPlanId={busyPlanId}
                  busyPathKey={busyPathKey}
                  onAcceptPlan={onAcceptPlan}
                  onRejectPlan={onRejectPlan}
                  onPromptAdjust={handlePromptAdjust}
                  onExplorePath={onExplorePath}
                  onTimerAction={onTimerAction}
                  onOpenLesson={onOpenLesson}
                  onSendMessage={sendMessage}
                  onStartTimer={onStartTimer}
                  onNudgeAction={onNudgeAction}
                  onOpenStageTest={onOpenStageTest}
                  onOpenRevisions={onOpenRevisions}
                />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Quick chips + Composer */}
      <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3 space-y-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {STARTER_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={streaming}
              onClick={() => sendMessage(chip)}
              className="shrink-0 px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0c1220] hover:border-sky-400 text-xs text-slate-700 dark:text-slate-200 transition-colors"
            >
              {chip}
            </button>
          ))}
          <button
            type="button"
            disabled={streaming}
            data-testid="cs-chip-friend-tip"
            onClick={() => handlePromptAdjust('My friend told me: ')}
            className="shrink-0 px-3 py-1.5 rounded-full border border-dashed border-sky-400/70 bg-sky-50/70 dark:bg-sky-950/30 hover:border-sky-500 text-xs text-sky-700 dark:text-sky-300 transition-colors"
          >
            Check a friend&apos;s tip
          </button>
        </div>

        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            data-testid="cs-chat-input"
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask your mentor, log an expense or mood note, check a friend's tip, or start a timer..."
            className="flex-1 min-h-[44px] max-h-32 resize-y px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-sky-500"
          />
          {streaming ? (
            <button
              type="button"
              onClick={stopStream}
              aria-label="Stop response"
              className="h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <Square className="w-3.5 h-3.5" /> Stop
            </button>
          ) : (
            <button
              type="button"
              data-testid="cs-chat-send"
              disabled={!input.trim()}
              onClick={() => sendMessage()}
              aria-label="Send message"
              className="h-[44px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Send</span>
            </button>
          )}
        </div>
      </div>
      <CsMemoryPanelModal isOpen={memoryOpen} onClose={() => setMemoryOpen(false)} />
      <CsCareerNavigatorModal isOpen={careerOpen} onClose={() => setCareerOpen(false)} />
    </div>
  );
}
