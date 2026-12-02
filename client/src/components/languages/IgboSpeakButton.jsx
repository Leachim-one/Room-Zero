import React, { useState, useEffect, useRef } from 'react';
import { Volume2, Loader2, AlertCircle, Gauge } from 'lucide-react';
import { speak, stopSpeaking } from '../../services/igboSpeechService';

/**
 * Visible Play (1.0x) + Slow (0.75x) pronunciation controls with loading & honest unavailable states.
 */
export default function IgboSpeakButton({
  text,
  itemId = null,
  compact = false,
  showSlow = true,
  className = '',
  label = 'Listen',
}) {
  const [status, setStatus] = useState('idle'); // idle | loading | playing | error
  const [activeSpeed, setActiveSpeed] = useState(1.0);
  const [errorMsg, setErrorMsg] = useState('');
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handlePlay = async (speed = 1.0) => {
    if (!text || !String(text).trim()) return;
    if (status === 'playing' && activeSpeed === speed) {
      stopSpeaking();
      if (mountedRef.current) setStatus('idle');
      return;
    }

    setActiveSpeed(speed);
    setErrorMsg('');
    const res = await speak(text, 'ig', {
      speed,
      itemId,
      onStateChange: (st) => {
        if (!mountedRef.current) return;
        setStatus(st.status || 'idle');
        if (st.error) setErrorMsg(st.error);
      },
    });

    if (mountedRef.current) {
      if (!res.ok) {
        setStatus('error');
        setErrorMsg(res.error || 'Audio unavailable');
      } else {
        setStatus('idle');
      }
    }
  };

  const isLoading = status === 'loading';
  const isPlayingNormal = status === 'playing' && activeSpeed >= 0.9;
  const isPlayingSlow = status === 'playing' && activeSpeed < 0.9;

  return (
    <div className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      <button
        type="button"
        data-testid="igbo-speak-play"
        disabled={isLoading || !text}
        onClick={() => handlePlay(1.0)}
        title={`Pronounce in Igbo: ${text || ''}`}
        aria-label={`Play Igbo audio for ${text || 'phrase'}`}
        className={`inline-flex items-center justify-center gap-1.5 rounded-[10px] border font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-50 ${
          compact ? 'min-h-[38px] px-2.5 py-1 text-xs' : 'min-h-[44px] px-3 py-1.5 text-xs'
        } ${
          isPlayingNormal
            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--text-on-accent)]'
            : 'border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--accent)] hover:border-[var(--accent)]'
        }`}
      >
        {isLoading && activeSpeed >= 0.9 ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        ) : (
          <Volume2 className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{compact ? 'Play' : isPlayingNormal ? 'Stop' : label}</span>
      </button>

      {showSlow && (
        <button
          type="button"
          data-testid="igbo-speak-slow"
          disabled={isLoading || !text}
          onClick={() => handlePlay(0.75)}
          title="Play Igbo audio slowly at 0.75x (preserves tones)"
          aria-label={`Play Igbo audio slowly at 0.75x for ${text || 'phrase'}`}
          className={`inline-flex items-center justify-center gap-1 rounded-[10px] border font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-50 ${
            compact ? 'min-h-[38px] px-2 py-1 text-xs' : 'min-h-[44px] px-2.5 py-1.5 text-xs'
          } ${
            isPlayingSlow
              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--text-on-accent)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
          }`}
        >
          {isLoading && activeSpeed < 0.9 ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : (
            <Gauge className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>0.75x</span>
        </button>
      )}

      {status === 'error' && (
        <span
          data-testid="igbo-audio-unavailable"
          title={errorMsg}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-[8px] bg-[var(--warning-soft)] text-[var(--warning)] border border-[var(--warning-border)] text-[11px] font-medium"
        >
          <AlertCircle className="w-3 h-3 shrink-0" />
          <span>Audio unavailable</span>
        </span>
      )}
    </div>
  );
}
