import React, { useState, useRef } from 'react';
import {
  Mic,
  Square,
  ChevronRight,
  Sparkles,
  RotateCcw,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import api from '../../api/axios';
import { useToast } from '../../context/ToastContext';
import IgboSpeakButton from './IgboSpeakButton';

export default function IgboShadowingPanel({
  item,
  onNextItem,
  onAddToSrs,
  onSavedShadowing,
}) {
  const toast = useToast();
  const [isRecording, setIsRecording] = useState(false);
  const [micError, setMicError] = useState('');
  const [recordedBlob, setRecordedBlob] = useState(null);
  const [recordedUrl, setRecordedUrl] = useState(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [evaluatingAsr, setEvaluatingAsr] = useState(false);
  const [asrResult, setAsrResult] = useState(null);
  const [selfRating, setSelfRating] = useState(3);
  const [submitting, setSubmitting] = useState(false);

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  if (!item) return null;

  const startRecording = async () => {
    setMicError('');
    setAsrResult(null);
    if (!navigator?.mediaDevices?.getUserMedia) {
      setMicError('Microphone recording is not supported in this browser.');
      return;
    }
    try {
      chunksRef.current = [];
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setRecordedBlob(blob);
        setRecordedUrl(URL.createObjectURL(blob));
      };
      recorder.start(100);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = setInterval(() => setRecordingSeconds((s) => s + 1), 1000);
    } catch (err) {
      const msg =
        err?.name === 'NotAllowedError'
          ? 'Microphone permission was denied. Allow mic access in browser settings and retry.'
          : 'No working microphone found or permission blocked.';
      setMicError(msg);
      toast.error(msg);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach((t) => t.stop());
      setIsRecording(false);
      clearInterval(timerRef.current);
    }
  };

  const handleEvaluateAsr = async () => {
    if (!recordedBlob) {
      toast.error('Record your voice attempt first.');
      return;
    }
    setEvaluatingAsr(true);
    try {
      const formData = new FormData();
      formData.append('audio', recordedBlob, `shadow_${item._id}.webm`);
      formData.append('targetIgbo', item.igbo);
      formData.append('targetEnglish', item.english || '');
      formData.append('itemId', String(item._id || ''));
      formData.append('level', String(item.level || 1));

      const res = await api.post('/languages/igbo/shadowing/evaluate', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const data = res.data?.data;
      setAsrResult(data || null);
      if (data?.approximateScore) {
        const mapped = data.approximateScore >= 85 ? 5 : data.approximateScore >= 70 ? 4 : data.approximateScore >= 55 ? 3 : 2;
        setSelfRating(mapped);
      }
      onSavedShadowing?.();
    } catch (err) {
      toast.error(err.message || 'Igbo speech evaluation failed.');
    } finally {
      setEvaluatingAsr(false);
    }
  };

  const handleSaveProgress = async () => {
    setSubmitting(true);
    try {
      let uploadedAudioUrl = null;
      if (recordedBlob) {
        const formData = new FormData();
        formData.append('audio', recordedBlob, `shadow_${item._id}.webm`);
        const upRes = await api.post('/languages/igbo/shadowing/upload', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        uploadedAudioUrl = upRes.data?.data?.audioUrl || null;
      }

      await api.post('/languages/igbo/shadowing', {
        itemId: item._id,
        rating: selfRating,
        secondsSpoken: Math.max(3, recordingSeconds),
        audioUrl: uploadedAudioUrl,
      });

      toast.success(`Shadowing saved (Rating ${selfRating}/5).`);
      setRecordedBlob(null);
      setRecordedUrl(null);
      setAsrResult(null);
      setRecordingSeconds(0);
      onSavedShadowing?.();
    } catch (err) {
      toast.error(err.message || 'Could not save shadowing attempt.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="igbo-shadowing-panel"
      className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 shadow-[var(--shadow-sm)] space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-mono text-[var(--text-secondary)]">
              Shadowing · Level {item.level} ({item.type})
            </span>
            <button
              type="button"
              onClick={() => onAddToSrs?.(item)}
              className="min-h-[36px] px-2.5 py-1 rounded-[8px] text-xs font-semibold border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--accent)]"
            >
              + Personal SRS
            </button>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] mt-2">
            {item.igbo}
          </h2>
          <p className="text-sm sm:text-base font-medium text-[var(--success)] mt-1">
            &ldquo;{item.english}&rdquo;
          </p>
          {item.notes && (
            <p className="text-xs text-[var(--text-secondary)] mt-1">Note: {item.notes}</p>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setRecordedBlob(null);
            setRecordedUrl(null);
            setAsrResult(null);
            onNextItem?.();
          }}
          className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] flex items-center gap-1 shrink-0"
        >
          <span>Next</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {/* Step 1: Model Audio */}
        <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2.5">
          <span className="text-xs font-semibold text-[var(--text-secondary)] block">
            1. Listen to Model Igbo Audio
          </span>
          <IgboSpeakButton text={item.igbo} itemId={item._id} label="Play Model" />
          <p className="text-[11px] text-[var(--text-muted)]">
            Hear normal speed first, then 0.75x slow speed to catch high/low tones and sub-dots.
          </p>
        </div>

        {/* Step 2: Record & Check with Igbo ASR */}
        <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              2. Record &amp; Check Your Speech
            </span>
            {isRecording && (
              <span className="text-xs font-semibold text-[var(--danger)] animate-pulse">
                Recording ({recordingSeconds}s)...
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {!isRecording ? (
              <button
                type="button"
                data-testid="ig-shadow-record-btn"
                onClick={startRecording}
                className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <Mic className="w-4 h-4" />
                <span>Record Attempt</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="ig-shadow-stop-btn"
                onClick={stopRecording}
                className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--danger)] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 animate-pulse"
              >
                <Square className="w-4 h-4 fill-current" />
                <span>Stop</span>
              </button>
            )}

            {recordedBlob && !isRecording && (
              <button
                type="button"
                data-testid="ig-shadow-evaluate-btn"
                disabled={evaluatingAsr}
                onClick={handleEvaluateAsr}
                className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                <span>{evaluatingAsr ? 'Transcribing Igbo...' : 'Check My Igbo'}</span>
              </button>
            )}
          </div>

          {micError && (
            <div className="p-2.5 rounded-lg bg-[var(--warning-soft)] border border-[var(--warning-border)] text-[var(--warning)] text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{micError}</span>
            </div>
          )}

          {recordedUrl && <audio src={recordedUrl} controls className="w-full h-10" />}
        </div>
      </div>

      {/* Step 2b: Approximate Igbo ASR Evaluation Feedback */}
      {asrResult && (
        <div
          data-testid="ig-shadow-asr-feedback"
          className="p-4 rounded-[12px] border border-[var(--info-border)] bg-[var(--info-soft)] space-y-2.5 text-xs sm:text-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[var(--text-primary)]">
              Igbo Speech Check{' '}
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                Approximate Score: {asrResult.approximateScore ?? 0}%
              </span>
            </span>
            <button
              type="button"
              onClick={startRecording}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>

          {asrResult.transcript !== undefined && (
            <p className="text-xs text-[var(--text-secondary)]">
              ASR heard: <strong className="text-[var(--text-primary)] font-mono">{asrResult.transcript || '(silence / unclear)'}</strong>
            </p>
          )}

          <p className="text-[var(--text-primary)]">{asrResult.feedback || asrResult.error}</p>

          {Array.isArray(asrResult.wordResults) && asrResult.wordResults.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {asrResult.wordResults.map((w, idx) => (
                <span
                  key={idx}
                  className={`px-2 py-0.5 rounded-md text-xs font-mono border ${
                    w.status === 'exact' || w.status === 'close'
                      ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success)]'
                      : w.status === 'partial'
                      ? 'bg-[var(--warning-soft)] border-[var(--warning-border)] text-[var(--warning)]'
                      : 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]'
                  }`}
                >
                  {w.target} ({w.similarity ?? 0}%)
                </span>
              ))}
            </div>
          )}

          {asrResult.tips?.map((tip, i) => (
            <p key={i} className="text-xs text-[var(--text-secondary)]">• {tip}</p>
          ))}
          {asrResult.disclaimer && (
            <p className="text-[11px] text-[var(--text-tertiary)] italic">{asrResult.disclaimer}</p>
          )}
        </div>
      )}

      {/* Step 3: Self-Rating & Commit */}
      <div className="p-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-3">
        <span className="text-xs font-semibold text-[var(--text-secondary)] block">
          3. Tone &amp; Fluency Self-Rating (SM-2)
        </span>
        <div className="grid grid-cols-5 gap-2 text-xs">
          {[
            { val: 1, label: 'Struggling' },
            { val: 2, label: 'Approx.' },
            { val: 3, label: 'Good' },
            { val: 4, label: 'Confident' },
            { val: 5, label: 'Native' },
          ].map((rate) => (
            <button
              key={rate.val}
              type="button"
              onClick={() => setSelfRating(rate.val)}
              className={`min-h-[50px] p-2 rounded-[10px] border text-center transition-colors ${
                selfRating === rate.val
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--text-on-accent)] font-semibold'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              <span className="block font-mono font-bold text-sm">{rate.val}</span>
              <span className="text-xs block truncate">{rate.label}</span>
            </button>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={submitting}
            onClick={handleSaveProgress}
            className="min-h-[44px] py-2 px-5 rounded-[10px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--text-on-accent)] font-semibold text-sm flex items-center gap-2"
          >
            <span>Save Practice</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
