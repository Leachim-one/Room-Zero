import React, { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  Mic,
  Square,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Flag,
  Upload,
  RefreshCw,
  BookOpen,
  Headphones,
  Brain,
  Flame,
  Gauge,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';

/**
 * Simple Web Audio autocorrelation pitch contour extractor for visual tone comparison.
 */
function extractPitchContourFromBuffer(audioBuffer, frameCount = 48) {
  const channel = audioBuffer.getChannelData(0);
  const sampleRate = audioBuffer.sampleRate;
  const step = Math.max(1, Math.floor(channel.length / frameCount));
  const winSize = Math.min(2048, step);
  const pitches = [];

  for (let i = 0; i < frameCount; i += 1) {
    const start = i * step;
    let rms = 0;
    for (let j = 0; j < winSize && start + j < channel.length; j += 1) {
      const s = channel[start + j];
      rms += s * s;
    }
    rms = Math.sqrt(rms / Math.max(1, winSize));
    if (rms < 0.015) {
      pitches.push(null);
      continue;
    }

    const minLag = Math.floor(sampleRate / 420);
    const maxLag = Math.min(Math.floor(sampleRate / 75), winSize - 1);
    let bestLag = -1;
    let bestCorr = 0;
    for (let lag = minLag; lag <= maxLag; lag += 2) {
      let corr = 0;
      for (let j = 0; j < winSize - lag && start + j + lag < channel.length; j += 2) {
        corr += channel[start + j] * channel[start + j + lag];
      }
      if (corr > bestCorr) {
        bestCorr = corr;
        bestLag = lag;
      }
    }
    pitches.push(bestLag > 0 ? Math.round(sampleRate / bestLag) : null);
  }
  return pitches;
}

function PitchContourCanvas({ points }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(128,128,128,0.22)';
    ctx.lineWidth = 1;
    [0.25, 0.5, 0.75].forEach((frac) => {
      ctx.beginPath();
      ctx.moveTo(0, h * frac);
      ctx.lineTo(w, h * frac);
      ctx.stroke();
    });

    if (!points || !points.some(Boolean)) return;
    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    let started = false;
    points.forEach((hz, idx) => {
      if (!hz) {
        started = false;
        return;
      }
      const x = (idx / Math.max(1, points.length - 1)) * w;
      const clamped = Math.max(80, Math.min(360, hz));
      const y = h - ((clamped - 80) / 280) * (h - 14) - 7;
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.stroke();
  }, [points]);

  return (
    <canvas
      ref={canvasRef}
      width={360}
      height={84}
      className="w-full h-[84px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
    />
  );
}

export default function IgboStudioPanel() {
  const toast = useToast();
  const [subTab, setSubTab] = useState('shadow'); // 'shadow' | 'packs' | 'srs' | 'review'
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  // Shadowing state
  const [selectedPack, setSelectedPack] = useState('all');
  const [selectedLevel, setSelectedLevel] = useState('');
  const [shadowData, setShadowData] = useState({ sentence: null, remainingUnseen: 0, seenCount: 0 });
  const [speed, setSpeed] = useState(1.0);
  const [voiceInfo, setVoiceInfo] = useState(null);
  const [playingVoice, setPlayingVoice] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState(null);
  const [recordedBase64, setRecordedBase64] = useState(null);
  const [pitchPoints, setPitchPoints] = useState([]);
  const [pronunciationRes, setPronunciationRes] = useState(null);
  const [selfRating, setSelfRating] = useState(3);
  const [generating, setGenerating] = useState(false);

  // Vocab state
  const [vocabPack, setVocabPack] = useState('greetings');
  const [vocabSearch, setVocabSearch] = useState('');
  const [vocabItems, setVocabItems] = useState([]);
  const [srsDue, setSrsDue] = useState([]);
  const [unverifiedItems, setUnverifiedItems] = useState([]);

  // Report Mistake modal
  const [mistakeModal, setMistakeModal] = useState(null);
  const [mistakeNote, setMistakeNote] = useState('');
  const [fixedIgbo, setFixedIgbo] = useState('');
  const [fixedEnglish, setFixedEnglish] = useState('');

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const audioRef = useRef(null);

  const loadOverview = async () => {
    try {
      const res = await api.get('/igbo-studio/overview');
      setOverview(res.data?.data || null);
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  };

  const loadNextShadow = async (pack = selectedPack, level = selectedLevel) => {
    try {
      const params = { pack };
      if (level) params.level = level;
      const res = await api.get('/igbo-studio/shadow/next', { params });
      setShadowData(res.data?.data || { sentence: null, remainingUnseen: 0, seenCount: 0 });
      setVoiceInfo(null);
      setRecordedUrl(null);
      setRecordedBase64(null);
      setPitchPoints([]);
      setPronunciationRes(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load next shadowing sentence.');
    }
  };

  const loadVocab = async (pack = vocabPack, search = vocabSearch) => {
    try {
      const res = await api.get('/igbo-studio/vocab', { params: { pack, search, limit: 150 } });
      setVocabItems(res.data?.data || []);
    } catch {}
  };

  const loadSrsDue = async () => {
    try {
      const res = await api.get('/igbo-studio/vocab', { params: { pack: 'all', dueOnly: 'true', limit: 30 } });
      setSrsDue(res.data?.data || []);
    } catch {}
  };

  const loadUnverified = async () => {
    try {
      const res = await api.get('/igbo-studio/vocab', {
        params: { pack: 'all', reviewStatus: 'needs_native_review', limit: 100 },
      });
      setUnverifiedItems(res.data?.data || []);
    } catch {}
  };

  useEffect(() => {
    loadOverview();
    loadNextShadow('all', '');
    loadVocab('greetings', '');
  }, []);

  const handlePlayVoice = async (itemType, itemId, playSpeed = speed) => {
    setPlayingVoice(true);
    try {
      const res = await api.post('/igbo-studio/voice/synthesize', {
        itemType,
        itemId,
        speed: playSpeed,
      });
      const info = res.data?.data;
      setVoiceInfo(info);
      if (info?.audioUrl) {
        if (audioRef.current) {
          audioRef.current.src = info.audioUrl;
          audioRef.current.playbackRate = info.playbackRate || playSpeed;
          await audioRef.current.play().catch(() => {});
        }
      } else {
        toast.info(info?.honestNote || 'No native/Gemini audio yet — upload native audio or practice with tone marks.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Voice synthesis failed.');
    } finally {
      setPlayingVoice(false);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setRecordedUrl(URL.createObjectURL(blob));

        // Base64 for optional Gemini audio pronunciation check
        const reader = new FileReader();
        reader.onloadend = () => {
          const b64 = String(reader.result || '').split(',')[1] || null;
          setRecordedBase64(b64);
        };
        reader.readAsDataURL(blob);

        // Extract Web Audio pitch contour for honest visual tone feedback
        try {
          const arrayBuf = await blob.arrayBuffer();
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          const ctx = new AudioCtx();
          const decoded = await ctx.decodeAudioData(arrayBuf);
          setPitchPoints(extractPitchContourFromBuffer(decoded));
          await ctx.close();
        } catch {
          setPitchPoints([]);
        }
      };
      rec.start();
      mediaRecorderRef.current = rec;
      setIsRecording(true);
    } catch {
      toast.error('Microphone access denied or unavailable.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const handlePronunciationCheck = async () => {
    if (!shadowData.sentence) return;
    try {
      const res = await api.post('/igbo-studio/pronunciation/check', {
        targetIgbo: shadowData.sentence.igbo,
        targetEnglish: shadowData.sentence.english,
        audioBase64: recordedBase64,
        mimeType: 'audio/webm',
      });
      setPronunciationRes(res.data?.data || null);
    } catch {
      toast.error('Pronunciation check failed.');
    }
  };

  const handleCompleteShadow = async () => {
    if (!shadowData.sentence) return;
    try {
      const res = await api.post(`/igbo-studio/shadow/${shadowData.sentence._id}/attempt`, {
        selfRating,
        playbackSpeed: speed,
        pronunciationFeedback: pronunciationRes?.feedback || '',
      });
      const out = res.data?.data;
      if (out?.dailyTargetReached) {
        toast.success('Daily Igbo goal reached! Streak updated.');
      } else {
        toast.success('Shadowing attempt recorded. Loading a fresh unseen sentence.');
      }
      await Promise.all([loadOverview(), loadNextShadow()]);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save attempt.');
    }
  };

  const handleGenerateBatch = async () => {
    setGenerating(true);
    try {
      const res = await api.post('/igbo-studio/shadow/generate', {
        pack: selectedPack === 'all' ? 'greetings' : selectedPack,
        level: Number(selectedLevel) || 2,
        count: 25,
      });
      const d = res.data?.data;
      toast.success(
        `Added ${d?.createdCount || 0} unique sentences (${d?.droppedDuplicatesCount || 0} duplicates filtered). Tagged "Needs native review".`
      );
      await Promise.all([loadOverview(), loadNextShadow()]);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Batch generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleUploadNativeAudio = async (itemType, itemId, file) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('audio', file);
    fd.append('itemType', itemType);
    fd.append('itemId', itemId);
    try {
      await api.post('/igbo-studio/voice/upload-native', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Native speaker recording saved! It now overrides AI/fallback audio.');
      await loadNextShadow();
      await loadVocab();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Native audio upload failed.');
    }
  };

  const handleSubmitMistake = async (e) => {
    e.preventDefault();
    if (!mistakeModal) return;
    try {
      await api.post('/igbo-studio/mistakes/report', {
        itemType: mistakeModal.itemType,
        itemId: mistakeModal.item._id,
        note: mistakeNote,
        fixedIgbo: fixedIgbo.trim() || null,
        fixedEnglish: fixedEnglish.trim() || null,
      });
      toast.success('Correction recorded and propagated across the bank.');
      setMistakeModal(null);
      setMistakeNote('');
      setFixedIgbo('');
      setFixedEnglish('');
      await Promise.all([loadOverview(), loadNextShadow(), loadVocab()]);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not submit correction.');
    }
  };

  const handleSrsRate = async (itemId, rating) => {
    try {
      await api.post(`/igbo-studio/vocab/${itemId}/review`, { rating });
      setSrsDue((prev) => prev.filter((x) => x._id !== itemId));
      toast.success('SRS interval updated.');
    } catch {}
  };

  if (loading) {
    return (
      <div className="p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm text-[var(--text-secondary)]">
        Loading Igbo Studio &amp; 330+ tone-marked vocabulary bank...
      </div>
    );
  }

  const sentence = shadowData.sentence;

  return (
    <div className="space-y-4 max-w-full min-w-0" data-testid="igbo-studio-panel">
      <audio ref={audioRef} className="hidden" />

      {/* Header + Telemetry */}
      <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Igbo Studio — Tone-Marked Bank &amp; Shadowing
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {overview?.totalVocab || 330} tone-marked words across 11 packs • {overview?.totalShadow || 55} deduplicated shadowing sentences
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] font-semibold inline-flex items-center gap-1">
              <Flame className="w-3.5 h-3.5" />
              {overview?.dailyGoal?.streakDays || 0}d streak • {overview?.dailyGoal?.completedToday || 0}/{overview?.dailyGoal?.target || 10} today
            </span>
          </div>
        </div>

        {/* Voice Provider Honest Banner */}
        {overview?.voiceProvider && (
          <div className="p-2.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] flex items-start gap-2">
            <Volume2 className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
            <span>
              <strong className="text-[var(--text-primary)]">Voice Provider ({overview.voiceProvider.activeProvider}):</strong>{' '}
              {overview.voiceProvider.honestNote}
            </span>
          </div>
        )}

        {/* Sub-tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {[
            { id: 'shadow', label: 'Shadowing Studio', icon: Headphones },
            { id: 'packs', label: `Vocab Packs (${overview?.totalVocab || 330})`, icon: BookOpen },
            { id: 'srs', label: 'Tone SRS Drill', icon: Brain },
            { id: 'review', label: `Needs Review (${overview?.unverifiedCount || 0})`, icon: Flag },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSubTab(t.id);
                  if (t.id === 'srs') loadSrsDue();
                  if (t.id === 'review') loadUnverified();
                }}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                  subTab === t.id
                    ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                    : 'bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: SHADOWING STUDIO */}
      {subTab === 'shadow' && (
        <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedPack}
                onChange={(e) => {
                  setSelectedPack(e.target.value);
                  loadNextShadow(e.target.value, selectedLevel);
                }}
                className="min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
              >
                <option value="all">All Packs</option>
                {(overview?.packs || []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
              <select
                value={selectedLevel}
                onChange={(e) => {
                  setSelectedLevel(e.target.value);
                  loadNextShadow(selectedPack, e.target.value);
                }}
                className="min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
              >
                <option value="">All Levels (L1–L7)</option>
                {[1, 2, 3, 4, 5, 6, 7].map((lvl) => (
                  <option key={lvl} value={lvl}>
                    Level {lvl}
                  </option>
                ))}
              </select>
              <span className="text-xs text-[var(--text-tertiary)]">
                Unseen left: <strong>{shadowData.remainingUnseen}</strong> • Never-repeat history: <strong>{shadowData.seenCount}</strong>
              </span>
            </div>

            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateBatch}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {generating ? 'Generating...' : 'Generate +25 Unique Sentences'}
            </button>
          </div>

          {sentence ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-md bg-[var(--bg-surface)] text-[11px] font-semibold text-[var(--text-secondary)]">
                      L{sentence.level} • {sentence.pack}
                    </span>
                    {sentence.reviewStatus === 'needs_native_review' && (
                      <span className="px-2 py-0.5 rounded-md bg-[var(--warning-soft)] text-[var(--warning)] text-[11px] font-semibold inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> Unverified — verify with native speaker
                      </span>
                    )}
                    {sentence.nativeAudioFile && (
                      <span className="px-2 py-0.5 rounded-md bg-[var(--success-soft)] text-[var(--success)] text-[11px] font-semibold inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Native Audio Attached
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMistakeModal({ itemType: 'shadow', item: sentence });
                      setFixedIgbo(sentence.igbo);
                      setFixedEnglish(sentence.english);
                    }}
                    className="text-xs text-[var(--text-secondary)] hover:text-[var(--danger)] inline-flex items-center gap-1"
                  >
                    <Flag className="w-3.5 h-3.5" /> Report Mistake / Fix
                  </button>
                </div>

                <p className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)] leading-snug">
                  {sentence.igbo}
                </p>
                <p className="text-sm text-[var(--success)] font-medium">&ldquo;{sentence.english}&rdquo;</p>
              </div>

              {/* Playback Speed & Voice Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={playingVoice}
                  onClick={() => {
                    setSpeed(0.75);
                    handlePlayVoice('shadow', sentence._id, 0.75);
                  }}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5"
                >
                  <Gauge className="w-4 h-4 text-[var(--accent)]" />
                  Slow (0.75x)
                </button>
                <button
                  type="button"
                  disabled={playingVoice}
                  onClick={() => {
                    setSpeed(1.0);
                    handlePlayVoice('shadow', sentence._id, 1.0);
                  }}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Volume2 className="w-4 h-4" />
                  Normal (1.0x)
                </button>

                <label className="min-h-[42px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs font-medium text-[var(--text-secondary)] inline-flex items-center gap-1.5 cursor-pointer hover:text-[var(--text-primary)]">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Native Audio</span>
                  <input
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => handleUploadNativeAudio('shadow', sentence._id, e.target.files?.[0])}
                  />
                </label>
              </div>

              {voiceInfo?.honestNote && (
                <p className="text-xs text-[var(--text-secondary)]">{voiceInfo.honestNote}</p>
              )}

              {/* Record + Pitch Contour + Pronunciation Check */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">Record &amp; Compare</span>
                    {!isRecording ? (
                      <button
                        type="button"
                        onClick={startRecording}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Mic className="w-3.5 h-3.5" /> Record Attempt
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[var(--danger)] text-white text-xs font-semibold inline-flex items-center gap-1 animate-pulse"
                      >
                        <Square className="w-3.5 h-3.5" /> Stop
                      </button>
                    )}
                  </div>
                  {recordedUrl && <audio src={recordedUrl} controls className="w-full h-10" />}
                  <button
                    type="button"
                    onClick={handlePronunciationCheck}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-primary)]"
                  >
                    Did I say it right? (Tone &amp; Vowel Feedback)
                  </button>
                </div>

                <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-1.5">
                  <span className="text-xs font-semibold text-[var(--text-primary)] block">
                    Your Voice Pitch Contour (F0 Hz)
                  </span>
                  <PitchContourCanvas points={pitchPoints} />
                  <p className="text-[11px] text-[var(--text-tertiary)]">
                    Rising pitch marks high tones (á); drops mark low tones (à).
                  </p>
                </div>
              </div>

              {pronunciationRes && (
                <div className="p-3.5 rounded-xl border border-[var(--info-border)] bg-[var(--info-soft)] text-xs space-y-1.5">
                  <p className="font-semibold text-[var(--text-primary)]">{pronunciationRes.feedback}</p>
                  {pronunciationRes.tips?.map((tip, i) => (
                    <p key={i} className="text-[var(--text-secondary)]">• {tip}</p>
                  ))}
                  <p className="text-[11px] text-[var(--text-tertiary)] italic">{pronunciationRes.disclaimer}</p>
                </div>
              )}

              {/* Self-rating + Complete */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setSelfRating(r)}
                      className={`min-h-[38px] w-10 rounded-lg text-xs font-bold ${
                        selfRating === r
                          ? 'bg-[var(--accent)] text-[var(--text-on-accent)]'
                          : 'bg-[var(--bg-inset)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleCompleteShadow}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--success)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Mark Practiced &amp; Next Unseen
                </button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">No unseen sentence loaded. Tap Generate +25.</p>
          )}
        </div>
      )}

      {/* TAB 2: 330+ TONE-MARKED VOCAB PACKS */}
      {subTab === 'packs' && (
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={vocabPack}
              onChange={(e) => {
                setVocabPack(e.target.value);
                loadVocab(e.target.value, vocabSearch);
              }}
              className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
            >
              <option value="all">All 11 Packs ({overview?.totalVocab || 330})</option>
              {(overview?.packs || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} ({p.count})
                </option>
              ))}
            </select>
            <input
              type="text"
              value={vocabSearch}
              onChange={(e) => {
                setVocabSearch(e.target.value);
                loadVocab(vocabPack, e.target.value);
              }}
              placeholder="Search Igbo or English..."
              className="flex-1 min-w-[180px] min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[540px] overflow-y-auto pr-1">
            {vocabItems.map((item) => (
              <div
                key={item._id}
                className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-display text-base font-bold text-[var(--text-primary)]">{item.igbo}</p>
                    <p className="text-xs font-medium text-[var(--success)]">{item.english}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="Play slow 0.75x"
                      onClick={() => handlePlayVoice('vocab', item._id, 0.75)}
                      className="p-1.5 rounded-lg bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--accent)]"
                    >
                      <Gauge className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Play normal 1.0x"
                      onClick={() => handlePlayVoice('vocab', item._id, 1.0)}
                      className="p-1.5 rounded-lg bg-[var(--bg-surface)] text-[var(--accent)]"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {item.exampleIgbo && (
                  <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
                    {item.exampleIgbo} — <span className="italic">{item.exampleEnglish}</span>
                  </p>
                )}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] uppercase tracking-wider text-[var(--text-tertiary)]">
                    {item.reviewStatus === 'needs_native_review' ? 'Unverified' : item.pack.replace('_', ' ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMistakeModal({ itemType: 'vocab', item });
                      setFixedIgbo(item.igbo);
                      setFixedEnglish(item.english);
                    }}
                    className="text-[11px] text-[var(--text-tertiary)] hover:text-[var(--danger)]"
                  >
                    Report / Fix
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: TONE SRS DRILL */}
      {subTab === 'srs' && (
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Tone-Marked SRS Queue ({srsDue.length} loaded)</h3>
            <button
              type="button"
              onClick={loadSrsDue}
              className="text-xs text-[var(--accent)] inline-flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
          {srsDue[0] ? (
            <div className="p-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-3 text-center">
              <p className="text-xs uppercase text-[var(--text-tertiary)]">{srsDue[0].pack.replace('_', ' ')}</p>
              <p className="font-display text-3xl font-bold text-[var(--text-primary)]">{srsDue[0].igbo}</p>
              <p className="text-sm text-[var(--success)] font-medium">{srsDue[0].english}</p>
              {srsDue[0].exampleIgbo && (
                <p className="text-xs text-[var(--text-secondary)]">
                  {srsDue[0].exampleIgbo} ({srsDue[0].exampleEnglish})
                </p>
              )}
              <div className="flex items-center justify-center gap-2 pt-2 flex-wrap">
                {[
                  { val: 1, label: 'Again' },
                  { val: 3, label: 'Good' },
                  { val: 5, label: 'Mastered' },
                ].map((btn) => (
                  <button
                    key={btn.val}
                    type="button"
                    onClick={() => handleSrsRate(srsDue[0]._id, btn.val)}
                    className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold"
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">No cards due right now!</p>
          )}
        </div>
      )}

      {/* TAB 4: NEEDS NATIVE REVIEW QUEUE */}
      {subTab === 'review' && (
        <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          <p className="text-xs text-[var(--text-secondary)]">
            AI-generated items always start marked <strong>Unverified — verify with native speaker</strong>. Verify, correct, or upload native audio here.
          </p>
          {unverifiedItems.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">No unverified vocab items pending review.</p>
          ) : (
            <div className="space-y-2">
              {unverifiedItems.map((item) => (
                <div
                  key={item._id}
                  className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-semibold text-sm text-[var(--text-primary)]">{item.igbo}</p>
                    <p className="text-xs text-[var(--text-secondary)]">{item.english}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMistakeModal({ itemType: 'vocab', item });
                      setFixedIgbo(item.igbo);
                      setFixedEnglish(item.english);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold"
                  >
                    Verify / Edit
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MISTAKE / CORRECTION MODAL */}
      {mistakeModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitMistake}
            className="w-full max-w-md p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3"
          >
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Report Mistake &amp; Propagate Fix
            </h3>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Corrected Igbo (with tone marks)
                <input
                  type="text"
                  value={fixedIgbo}
                  onChange={(e) => setFixedIgbo(e.target.value)}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Corrected English
                <input
                  type="text"
                  value={fixedEnglish}
                  onChange={(e) => setFixedEnglish(e.target.value)}
                  className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Note (dialect / tone fix)
                <textarea
                  rows={2}
                  value={mistakeNote}
                  onChange={(e) => setMistakeNote(e.target.value)}
                  placeholder="Optional note..."
                  className="mt-1 w-full p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs text-[var(--text-primary)]"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMistakeModal(null)}
                className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--text-on-accent)] text-xs font-semibold"
              >
                Save &amp; Propagate
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
