import React, { useEffect, useRef, useState } from 'react';
import { Send, Square, Sparkles, Terminal, Wrench, ChevronDown, ChevronUp, Pin, Brain, Compass } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { useNowActions } from '../../context/NowContext';
import { resolveApiBaseUrl } from '../../api/axios';
import { secureStorage } from '../../platform';
import { KeyboardAvoidingContainer } from '../mobile';
import { formatLocalTimeShort, DEFAULT_TIMEZONE } from '../../utils/liveClock';
import CsMentorMessageRenderer from './CsMentorMessageRenderer';
import CsInlineCards from './CsInlineCards';
import CsMemoryPanelModal from './CsMemoryPanelModal';
import CsCareerNavigatorModal from './CsCareerNavigatorModal';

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
      const apiBase = resolveApiBaseUrl();
      const tokens = await secureStorage.getAuthTokens().catch(() => null);
      const endpoint = primaryThread?._id
        ? `${apiBase}/cs-mentor/threads/${primaryThread._id}/stream`
        : `${apiBase}/cs-mentor/chat/stream`;

      const headers = { 'Content-Type': 'application/json' };
      if (tokens?.accessToken) headers.Authorization = `Bearer ${tokens.accessToken}`;

      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers,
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
      className="flex flex-col rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] overflow-hidden min-h-[440px] max-h-[calc(100dvh-250px)] sm:min-h-[540px] sm:max-h-[calc(100dvh-220px)]"
    >
      {/* Voice & quick tools status bar */}
      <div className="px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          {voicePreference === 'drill_instructor' ? (
            <Terminal className="w-4 h-4 text-[var(--warning)] shrink-0" />
          ) : (
            <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" />
          )}
          <span className="font-semibold text-[var(--text-primary)] truncate">
            {voicePreference === 'drill_instructor'
              ? 'Drill Instructor Mode'
              : 'Your CS Mentor'}
          </span>
          <span className="hidden md:inline text-[var(--text-secondary)]">
            · Ask anything, review ideas, manage timers & stages right here
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {streaming && streamStatus && (
            <span className="text-xs font-mono text-[var(--accent)] shrink-0 animate-pulse">
              {streamStatus}
            </span>
          )}
          <button
            type="button"
            data-testid="cs-career-open-btn"
            onClick={() => setCareerOpen(true)}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] transition-colors"
            title="Focus/Skip rubric, M8 side-hustle scores & Assisted LinkedIn review"
          >
            <Compass className="w-4 h-4 text-[var(--success)] shrink-0" />
            <span>Career & LinkedIn</span>
          </button>
          <button
            type="button"
            data-testid="cs-memory-open-btn"
            onClick={() => setMemoryOpen(true)}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] transition-colors"
            title="View & edit what the mentor remembers across web & Telegram"
          >
            <Brain className="w-4 h-4 text-[var(--info)] shrink-0" />
            <span>Memory</span>
          </button>
        </div>
      </div>

      {/* Collapsible Pinned Plan Card inside Chat */}
      {activePlan && (
        <div
          data-testid="cs-pinned-plan-bar"
          className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs"
        >
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <Pin className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                Pinned Plan · v{activePlan.version || 1}
              </span>
              <span
                className={`px-2 py-0.5 rounded-[6px] border border-[var(--border-subtle)] text-xs font-medium ${
                  activePlan.status === 'proposed'
                    ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
                    : 'bg-[var(--success-soft)] text-[var(--success)]'
                }`}
              >
                {activePlan.status === 'proposed' ? 'Proposed — Review' : 'Active Plan'}
              </span>
              <span className="hidden sm:inline px-2 py-0.5 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                Focus: {BRANCH_FOCUS_LABELS[careerFocus] || careerFocus}
              </span>
            </div>
            <button
              type="button"
              data-testid="cs-pinned-plan-toggle"
              onClick={() => setPinnedExpanded((v) => !v)}
              className="inline-flex items-center gap-1 min-h-[44px] px-2.5 rounded-[8px] text-xs font-semibold text-[var(--accent)] hover:underline shrink-0"
            >
              {pinnedExpanded ? (
                <>
                  <ChevronUp className="w-4 h-4" /> Hide Plan
                </>
              ) : (
                <>
                  <ChevronDown className="w-4 h-4" /> View Plan
                </>
              )}
            </button>
          </div>

          {pinnedExpanded && (
            <div
              data-testid="cs-pinned-plan-panel"
              className="mt-2 pt-3 border-t border-[var(--border-subtle)] space-y-2.5"
            >
              <div className="flex items-center gap-2 flex-wrap text-xs text-[var(--text-secondary)]">
                <span className="sm:hidden px-2 py-0.5 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs">
                  Focus: {BRANCH_FOCUS_LABELS[careerFocus] || careerFocus}
                </span>
                {activePlan.dailyHours ? (
                  <span>
                    Target pace: <strong className="text-[var(--text-primary)] tabular-nums">{activePlan.dailyHours}h/day</strong>
                  </span>
                ) : null}
              </div>
              {activePlan.summary && (
                <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed">
                  {activePlan.summary}
                </p>
              )}
              {Array.isArray(activePlan.stagesSnapshot) && activePlan.stagesSnapshot.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {activePlan.stagesSnapshot.slice(0, 4).map((st, idx) => (
                    <div
                      key={st.stageId || idx}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs min-w-0"
                    >
                      <span className="truncate text-[var(--text-primary)]">
                        {idx + 1}. {st.title}
                      </span>
                      <span className="shrink-0 font-mono tabular-nums text-xs text-[var(--text-tertiary)]">
                        {st.plannedDays}d
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {activePlan.nextAction && (
                <div className="text-xs text-[var(--accent)]">
                  <strong>Next step:</strong> {activePlan.nextAction}
                </div>
              )}
              {activePlan.status === 'proposed' && activePlan._id && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busyPlanId === String(activePlan._id)}
                    data-testid="cs-pinned-plan-accept-btn"
                    onClick={() => onAcceptPlan?.(String(activePlan._id))}
                    className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] text-xs font-semibold transition-colors"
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
                    className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)] text-xs font-medium transition-colors"
                  >
                    Adjust
                  </button>
                  {onRejectPlan && (
                    <button
                      type="button"
                      disabled={busyPlanId === String(activePlan._id)}
                      onClick={() => onRejectPlan(String(activePlan._id))}
                      className="min-h-[44px] px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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
                className={`max-w-[92%] sm:max-w-[82%] min-w-0 rounded-[14px] px-4 py-3 text-sm ${
                  isUser
                    ? 'bg-[var(--accent)] text-[var(--text-on-accent)] rounded-br-[4px]'
                    : 'bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[var(--text-primary)] rounded-bl-[4px]'
                }`}
              >
                {!isUser && (
                  <div className="flex items-center justify-between gap-3 mb-1.5 text-xs text-[var(--text-secondary)]">
                    <span className="font-semibold">
                      {msg.voiceUsed === 'drill_instructor' ? 'Drill Instructor' : 'Mentor'}
                    </span>
                    {msg.createdAt && (
                      <span className="font-mono tabular-nums">{formatMsgTime(msg.createdAt)}</span>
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
                      <div className="flex flex-wrap gap-1.5 mt-2.5">
                        {tools.slice(0, 4).map((t, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-secondary)]"
                          >
                            <Wrench className="w-3 h-3 text-[var(--accent)] shrink-0" />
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
            <div className="max-w-[92%] sm:max-w-[82%] rounded-[14px] rounded-bl-[4px] px-4 py-3 bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]">
              {streamingTools.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {streamingTools.map((t, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[var(--info-soft)] text-xs font-mono text-[var(--info)]"
                    >
                      <Wrench className="w-3 h-3 shrink-0" />
                      {String(t.toolName || '').replace(/_/g, ' ')}
                    </span>
                  ))}
                </div>
              )}
              {streamingContent ? (
                <CsMentorMessageRenderer content={streamingContent} isStreaming />
              ) : (
                <span className="text-xs text-[var(--text-secondary)] animate-pulse">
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
      <KeyboardAvoidingContainer>
        <div
          data-testid="cs-chat-composer"
          className="border-t border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 space-y-2.5"
        >
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {STARTER_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={streaming}
                onClick={() => sendMessage(chip)}
                className="shrink-0 min-h-[44px] px-3.5 py-2 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] transition-colors"
              >
                {chip}
              </button>
            ))}
            <button
              type="button"
              disabled={streaming}
              data-testid="cs-chip-friend-tip"
              onClick={() => handlePromptAdjust('My friend told me: ')}
              className="shrink-0 min-h-[44px] px-3.5 py-2 rounded-full border border-dashed border-[var(--accent)] bg-[var(--accent-soft)] hover:opacity-90 text-xs font-medium text-[var(--accent)] transition-opacity"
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
              placeholder="Ask mentor or start timer..."
              className="flex-1 min-h-[48px] max-h-32 resize-y px-3.5 py-2.5 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-base text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
            />
            {streaming ? (
              <button
                type="button"
                onClick={stopStream}
                aria-label="Stop response"
                className="min-h-[48px] min-w-[48px] px-4 rounded-[10px] bg-[var(--danger)] text-[var(--accent-fg)] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <Square className="w-4 h-4 shrink-0" /> Stop
              </button>
            ) : (
              <button
                type="button"
                data-testid="cs-chat-send"
                disabled={!input.trim()}
                onClick={() => sendMessage()}
                aria-label="Send message"
                className="min-h-[48px] min-w-[48px] px-4 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-45 text-[var(--text-on-accent)] text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Send</span>
              </button>
            )}
          </div>
        </div>
      </KeyboardAvoidingContainer>
      <CsMemoryPanelModal isOpen={memoryOpen} onClose={() => setMemoryOpen(false)} />
      <CsCareerNavigatorModal isOpen={careerOpen} onClose={() => setCareerOpen(false)} />
    </div>
  );
}
