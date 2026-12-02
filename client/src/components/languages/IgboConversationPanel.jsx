import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare,
  Send,
  Mic,
  Square,
  Plus,
  Flag,
  HelpCircle,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import IgboSpeakButton from './IgboSpeakButton';
import { speak } from '../../services/igboSpeechService';

const IGBO_DIACRITICS = ['ị', 'ọ', 'ụ', 'ṅ', 'á', 'à', 'é', 'è', 'í', 'ì', 'ó', 'ò', 'ú', 'ù'];

export default function IgboConversationPanel({ level = 2, onSavedVocab }) {
  const toast = useToast();
  const [scenarios, setScenarios] = useState([]);
  const [threads, setThreads] = useState([]);
  const [activeThread, setActiveThread] = useState(null);
  const [selectedScenario, setSelectedScenario] = useState('greetings');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [revealedHints, setRevealedHints] = useState({});
  const [addedWords, setAddedWords] = useState({});
  const [isRecording, setIsRecording] = useState(false);

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);

  const loadConversations = async () => {
    try {
      const res = await api.get('/languages/igbo/conversations');
      const d = res.data?.data || {};
      setScenarios(d.scenarios || []);
      const list = d.conversations || [];
      setThreads(list);
      if (!activeThread && list.length > 0) {
        setActiveThread(list[0]);
      }
    } catch {
      // non-fatal
    }
  };

  useEffect(() => {
    loadConversations();
  }, []);

  const handleStartConversation = async (scenId = selectedScenario) => {
    try {
      const res = await api.post('/languages/igbo/conversations', {
        scenario: scenId,
        level: Math.min(5, Math.max(1, Number(level) || 2)),
      });
      const created = res.data?.data;
      if (created) {
        setThreads((prev) => [created, ...prev]);
        setActiveThread(created);
        setRevealedHints({});
        if (created.messages?.[0]?.igboText) {
          speak(created.messages[0].igboText, 'ig', { speed: 1.0 });
        }
      }
    } catch (err) {
      toast.error(err.message || 'Could not start Igbo conversation.');
    }
  };

  const handleSendText = async (e) => {
    e?.preventDefault?.();
    const text = input.trim();
    if (!text || !activeThread || sending) return;
    setSending(true);
    try {
      const res = await api.post(`/languages/igbo/conversations/${activeThread._id}/message`, {
        text,
        level,
      });
      const turnData = res.data?.data;
      if (turnData?.conversation) {
        setActiveThread(turnData.conversation);
        setThreads((prev) =>
          prev.map((t) => (t._id === turnData.conversation._id ? turnData.conversation : t))
        );
        setInput('');
        if (turnData.assistantTurn?.igboText) {
          speak(turnData.assistantTurn.igboText, 'ig', { speed: 1.0 });
        }
      }
    } catch (err) {
      toast.error(err.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const startVoiceTurn = async () => {
    if (!activeThread) return;
    try {
      chunksRef.current = [];
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setSending(true);
        try {
          const fd = new FormData();
          fd.append('audio', blob, 'conv_voice.webm');
          fd.append('level', String(level));
          const res = await api.post(`/languages/igbo/conversations/${activeThread._id}/message`, fd, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
          if (!res.data?.success) {
            toast.error(res.data?.message || 'Voice unclear — try speaking closer to mic.');
            return;
          }
          const turnData = res.data?.data;
          if (turnData?.conversation) {
            setActiveThread(turnData.conversation);
            setThreads((prev) =>
              prev.map((t) => (t._id === turnData.conversation._id ? turnData.conversation : t))
            );
            if (turnData.assistantTurn?.igboText) {
              speak(turnData.assistantTurn.igboText, 'ig', { speed: 1.0 });
            }
          }
        } catch (err) {
          toast.error(err.message || 'Voice turn failed.');
        } finally {
          setSending(false);
        }
      };
      recorder.start(100);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
    } catch {
      toast.error('Microphone permission denied or unavailable.');
    }
  };

  const stopVoiceTurn = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach((t) => t.stop());
      setIsRecording(false);
    }
  };

  const handleFlagReply = async (idx) => {
    if (!activeThread) return;
    try {
      const res = await api.post(
        `/languages/igbo/conversations/${activeThread._id}/messages/${idx}/flag`,
        { reason: 'Flagged by user during Igbo live conversation' }
      );
      if (res.data?.data) {
        setActiveThread(res.data.data);
        toast.success('Reply flagged for review.');
      }
    } catch (err) {
      toast.error(err.message || 'Failed to flag message.');
    }
  };

  const handleSaveStruggledWord = async (w) => {
    try {
      await api.post('/languages/igbo/items', {
        igbo: w.igbo,
        english: w.english,
        level: Math.min(3, Math.max(1, Number(level) || 2)),
        type: w.igbo.split(/\s+/).length <= 1 ? 'word' : 'phrase',
        notes: w.reason || 'Added from Live Igbo Conversation',
        source: 'ai',
        confidence: 'ai_estimated',
        addToSrs: true,
      });
      setAddedWords((prev) => ({ ...prev, [w.igbo]: true }));
      toast.success(`Added "${w.igbo}" to Vocabulary Bank & daily SRS!`);
      onSavedVocab?.();
    } catch (err) {
      toast.error(err.message || 'Could not add word.');
    }
  };

  return (
    <div
      data-testid="igbo-conversation-panel"
      className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-[var(--shadow-sm)] space-y-4"
    >
      {/* Top Bar: Scenario Picker & History */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
        <div>
          <h3 className="font-display text-base sm:text-lg font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[var(--accent)]" />
            <span>Live Igbo Conversation · Matched to L{level}</span>
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Type or speak in Igbo. Tutor replies in Igbo with audio, English hints, gentle corrections, and dictionary verification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedScenario}
            onChange={(e) => setSelectedScenario(e.target.value)}
            className="min-h-[40px] px-3 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
          >
            {(scenarios.length ? scenarios : [
              { id: 'greetings', label: 'Greetings & Courtesy' },
              { id: 'market', label: 'Market & Bargaining' },
              { id: 'family', label: 'Family & Home' },
              { id: 'food', label: 'Food & Kitchen' },
              { id: 'travel', label: 'Directions & Daily Routine' },
            ]).map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            data-testid="ig-conv-new-btn"
            onClick={() => handleStartConversation(selectedScenario)}
            className="min-h-[40px] px-3.5 py-1.5 rounded-[10px] bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Start Topic</span>
          </button>
        </div>
      </div>

      {/* Saved History Pills */}
      {threads.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          <span className="text-[var(--text-muted)] shrink-0 font-medium">History:</span>
          {threads.slice(0, 6).map((t) => (
            <button
              key={t._id}
              type="button"
              onClick={() => setActiveThread(t)}
              className={`shrink-0 px-2.5 py-1 rounded-lg border text-xs font-medium ${
                activeThread?._id === t._id
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)]'
              }`}
            >
              {t.title} ({t.messages?.length || 0})
            </button>
          ))}
        </div>
      )}

      {!activeThread ? (
        <div className="py-10 text-center space-y-3 rounded-[12px] border border-dashed border-[var(--border-default)]">
          <p className="text-sm text-[var(--text-secondary)]">
            Choose a scenario above and start speaking or typing in Igbo.
          </p>
          <button
            type="button"
            onClick={() => handleStartConversation(selectedScenario)}
            className="min-h-[44px] px-5 py-2 rounded-[10px] bg-[var(--accent)] text-[var(--text-on-accent)] text-sm font-semibold"
          >
            Begin Igbo Dialogue
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Messages */}
          <div className="space-y-3 max-h-[420px] overflow-y-auto p-3 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)]">
            {(activeThread.messages || []).map((m, idx) => {
              const isUser = m.role === 'user';
              const showHint = Boolean(revealedHints[idx]);
              const dictOk = (m.dictionaryCheck?.coveragePct ?? 100) >= 65;

              return (
                <div key={idx} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} gap-1.5`}>
                  <div
                    className={`max-w-[88%] p-3.5 rounded-2xl border space-y-2 ${
                      isUser
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--text-primary)]'
                        : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        {isUser ? `You (${m.inputMode || 'text'})` : 'Igbo Tutor'}
                      </span>
                      <IgboSpeakButton text={m.igboText} compact showSlow={!isUser} />
                    </div>

                    <p className="font-display text-base sm:text-lg font-semibold leading-snug">
                      {m.igboText}
                    </p>

                    {!isUser && m.englishMeaning && (
                      <div>
                        <button
                          type="button"
                          onClick={() => setRevealedHints((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                          <span>{showHint ? 'Hide English Hint' : 'English Hint'}</span>
                        </button>
                        {showHint && (
                          <p className="mt-1 text-xs text-[var(--text-secondary)] italic">
                            &ldquo;{m.englishMeaning}&rdquo;
                          </p>
                        )}
                      </div>
                    )}

                    {/* Gentle mistake correction + struggled words */}
                    {isUser && m.correction && (
                      <div className="p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                        <strong className="text-[var(--accent)]">Gentle tip:</strong> {m.correction}
                      </div>
                    )}

                    {isUser && m.struggledWords?.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {m.struggledWords.map((w) => (
                          <button
                            key={w.igbo}
                            type="button"
                            disabled={addedWords[w.igbo]}
                            onClick={() => handleSaveStruggledWord(w)}
                            className="px-2 py-1 rounded-lg border border-[var(--accent-border)] bg-[var(--bg-surface)] text-[11px] font-semibold text-[var(--accent)] disabled:opacity-60"
                          >
                            {addedWords[w.igbo] ? `✓ Saved "${w.igbo}"` : `+ Save "${w.igbo}" (${w.english})`}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* AI Dictionary Verification Safeguard + Flag Bad Reply */}
                    {!isUser && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)] text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            dictOk ? 'text-[var(--success)]' : 'text-[var(--warning)]'
                          }`}
                        >
                          {dictOk ? <ShieldCheck className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                          <span>{m.dictionaryCheck?.badgeLabel || 'AI Igbo'}</span>
                        </span>

                        <button
                          type="button"
                          disabled={m.flaggedBadReply}
                          onClick={() => handleFlagReply(idx)}
                          className={`inline-flex items-center gap-1 ${
                            m.flaggedBadReply
                              ? 'text-[var(--danger)] font-semibold'
                              : 'text-[var(--text-muted)] hover:text-[var(--danger)]'
                          }`}
                        >
                          <Flag className="w-3 h-3" />
                          <span>{m.flaggedBadReply ? 'Flagged' : 'Flag bad reply'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Diacritics Quick Bar + Input & Mic */}
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1">
              {IGBO_DIACRITICS.map((ch) => (
                <button
                  key={`conv-${ch}`}
                  type="button"
                  onClick={() => setInput((prev) => `${prev}${ch}`)}
                  className="px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs font-semibold text-[var(--text-primary)]"
                >
                  {ch}
                </button>
              ))}
            </div>

            <form onSubmit={handleSendText} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                data-testid="ig-conv-input"
                value={input}
                disabled={sending || isRecording}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Type your reply in Igbo (e.g. Ndēwō, àdị́ m̄ mmā)..."
                className="flex-1 min-w-[200px] min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-inset)] text-sm text-[var(--text-primary)]"
              />
              {!isRecording ? (
                <button
                  type="button"
                  disabled={sending}
                  onClick={startVoiceTurn}
                  title="Speak Igbo via microphone"
                  className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5"
                >
                  <Mic className="w-4 h-4 text-[var(--accent)]" />
                  <span>Speak</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopVoiceTurn}
                  className="min-h-[44px] px-3.5 py-2 rounded-[10px] bg-[var(--danger)] text-white text-xs font-semibold inline-flex items-center gap-1.5 animate-pulse"
                >
                  <Square className="w-4 h-4 fill-current" />
                  <span>Send Voice</span>
                </button>
              )}

              <button
                type="submit"
                data-testid="ig-conv-send-btn"
                disabled={sending || !input.trim()}
                className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <Send className="w-4 h-4" />
                <span>{sending ? 'Replying...' : 'Send'}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
