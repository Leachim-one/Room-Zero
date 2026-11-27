import React, { useState, useEffect } from 'react';
import {
  Volume2,
  Play,
  Sparkles,
  CheckCircle2,
  Sliders,
  ShieldCheck,
  Headphones,
} from 'lucide-react';
import api from '../../api/axios';
import voiceAudioService, {
  FREE_VOICE_ENGINES,
  VOICE_PERSONA_PROFILES,
  classifyVoiceQualityTier,
} from '../../services/voiceAudioService';

export default function VoiceLabCard({ voiceSpeed = 1.0, onChangeVoiceSpeed }) {
  const initial = voiceAudioService.getSettings();
  const [selectedEngine, setSelectedEngine] = useState(initial.voiceEngine || 'browser_natural');
  const [selectedPersona, setSelectedPersona] = useState(initial.voicePersona || 'workout_guide');
  const [selectedVoiceURI, setSelectedVoiceURI] = useState(initial.selectedVoiceURI || '');
  const [voices, setVoices] = useState([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [previewStatus, setPreviewStatus] = useState('');
  const [showBlindAb, setShowBlindAb] = useState(false);
  const [abWinner, setAbWinner] = useState('');

  useEffect(() => {
    const syncVoices = () => {
      const list = voiceAudioService.getAvailableVoices('en');
      setVoices(list);
      const currentSettings = voiceAudioService.getSettings();
      if (currentSettings.selectedVoiceURI) {
        setSelectedVoiceURI(currentSettings.selectedVoiceURI);
      } else {
        const best = voiceAudioService.getBestHumanVoice('en');
        if (best) {
          setSelectedVoiceURI(best.voiceURI);
        }
      }
    };
    syncVoices();
    const prevCallback = voiceAudioService.onVoicesChanged;
    voiceAudioService.onVoicesChanged = (list) => {
      syncVoices();
      if (typeof prevCallback === 'function') prevCallback(list);
    };
    return () => {
      voiceAudioService.onVoicesChanged = prevCallback;
    };
  }, [selectedPersona]);

  const activeVoiceObj =
    voices.find((v) => v.voiceURI === selectedVoiceURI) ||
    voiceAudioService.getBestHumanVoice('en') ||
    null;
  const activeVoiceTier = activeVoiceObj
    ? classifyVoiceQualityTier(activeVoiceObj, 'en')
    : { badgeLabel: 'Neural Natural Auto-Rank', isLegacyRobotic: false, score: 195 };

  const handleSelectEngine = (engineId) => {
    setSelectedEngine(engineId);
    voiceAudioService.updateSettings({ voiceEngine: engineId });
    const eng = FREE_VOICE_ENGINES.find((e) => e.id === engineId);
    setPreviewStatus(`Active engine switched to ${eng?.name || engineId}`);
  };

  const handleSelectPersona = (personaId) => {
    setSelectedPersona(personaId);
    voiceAudioService.updateSettings({ voicePersona: personaId });
    const ranked = voiceAudioService.getAvailableVoices('en');
    setVoices(ranked);
    const best = voiceAudioService.getBestHumanVoice('en');
    if (best && !initial.allowLegacyRoboticVoice) {
      setSelectedVoiceURI(best.voiceURI);
      voiceAudioService.setVoice(best);
    }
    const p = VOICE_PERSONA_PROFILES[personaId];
    setPreviewStatus(`Coaching persona set to ${p?.label || personaId}`);
  };

  const handleVoiceDropdownChange = (uri) => {
    setSelectedVoiceURI(uri);
    const match = voices.find((v) => v.voiceURI === uri);
    if (match) {
      voiceAudioService.setVoice(match);
      const tier = classifyVoiceQualityTier(match, 'en');
      setPreviewStatus(`Selected voice: ${match.name} (${tier.badgeLabel})`);
    } else {
      voiceAudioService.updateSettings({ selectedVoiceURI: '', allowLegacyRoboticVoice: false });
      setPreviewStatus('Auto-ranking highest Natural / Neural voice');
    }
  };

  const handlePreviewVoice = async () => {
    const persona =
      VOICE_PERSONA_PROFILES[selectedPersona] || VOICE_PERSONA_PROFILES.workout_guide;
    setIsSpeaking(true);
    setPreviewStatus(`Synthesizing via ${selectedEngine} (${persona.label})...`);
    const res = await voiceAudioService.speakWithEngine(persona.sampleText, {
      engine: selectedEngine,
      persona: selectedPersona,
      voiceOverride: activeVoiceObj,
      apiClient: api,
      onEnd: () => setIsSpeaking(false),
    });
    setIsSpeaking(false);
    setPreviewStatus(
      `Played "${persona.label}" via ${res.provider}${res.voice ? ` (${res.voice})` : ''}`
    );
  };

  const handlePlayBlindCandidate = (slot) => {
    const sample =
      'First exercise: Diamond Push-Ups. Three sets of twelve reps. Control the lowering phase and breathe steadily.';
    setIsSpeaking(true);
    if (slot === 'A') {
      const bestNatural =
        voices.find((v) => !classifyVoiceQualityTier(v, 'en').isLegacyRobotic) || activeVoiceObj;
      voiceAudioService.speak(sample, {
        state: 'VOICE_LAB_AB',
        source: 'candidate_a_natural',
        voiceOverride: bestNatural,
        onEnd: () => setIsSpeaking(false),
      });
      setPreviewStatus('Auditioning Blind Candidate A...');
    } else {
      const legacyVoice =
        voices.find((v) => classifyVoiceQualityTier(v, 'en').isLegacyRobotic) ||
        voices[voices.length - 1] ||
        activeVoiceObj;
      voiceAudioService.speak(sample, {
        state: 'VOICE_LAB_AB',
        source: 'candidate_b_legacy',
        voiceOverride: legacyVoice,
        onEnd: () => setIsSpeaking(false),
      });
      setPreviewStatus('Auditioning Blind Candidate B...');
    }
  };

  const handlePickAbWinner = (slot) => {
    if (slot === 'A') {
      setAbWinner('Candidate A selected: Natural / Neural Human Voice Engine locked in.');
      handleSelectEngine('browser_natural');
      const bestNatural = voices.find((v) => !classifyVoiceQualityTier(v, 'en').isLegacyRobotic);
      if (bestNatural) {
        setSelectedVoiceURI(bestNatural.voiceURI);
        voiceAudioService.setVoice(bestNatural);
      }
    } else {
      setAbWinner(
        'Candidate B revealed as Legacy SAPI (Microsoft David). Kept Kokoro Warm Prosody smoothing active.'
      );
      handleSelectEngine('kokoro_wasm');
    }
  };

  return (
    <div
      data-testid="voice-lab-card"
      className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)] flex items-center justify-center shrink-0">
            <Headphones className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-[var(--text-primary)] font-display">
                Human Voice Lab &amp; Neural TTS Engine
              </h2>
              <span
                data-testid="voice-lab-active-voice-badge"
                className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-[var(--success-soft)] text-[var(--success)] border border-[var(--success-border)]"
              >
                {activeVoiceObj ? `${activeVoiceObj.name} • ${activeVoiceTier.badgeLabel}` : activeVoiceTier.badgeLabel}
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
              Free human-sounding voice synthesis for Workout Chamber, Mentor, Drill Instructor &amp; Languages (Microsoft David deprioritized).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="voice-lab-preview-btn"
            disabled={isSpeaking}
            onClick={handlePreviewVoice}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <Play className="w-3.5 h-3.5" />
            {isSpeaking ? 'Speaking...' : 'Preview Human Voice'}
          </button>
          <button
            type="button"
            data-testid="voice-lab-ab-toggle"
            onClick={() => setShowBlindAb((prev) => !prev)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-default)] text-[var(--text-primary)] text-xs font-semibold transition-colors"
          >
            {showBlindAb ? 'Hide Blind A/B' : 'Blind A/B Test'}
          </button>
        </div>
      </div>

      {/* 1. Free Human-Sounding Engine Candidates */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {FREE_VOICE_ENGINES.map((eng) => {
          const isSelected = selectedEngine === eng.id;
          return (
            <button
              key={eng.id}
              type="button"
              data-testid={`voice-engine-option-${eng.id}`}
              onClick={() => handleSelectEngine(eng.id)}
              className={`min-h-[44px] p-3.5 rounded-xl border text-left transition-colors space-y-1.5 ${
                isSelected
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-default)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  {eng.name}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                    isSelected
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)]'
                  }`}
                >
                  {isSelected ? 'ACTIVE' : eng.badge}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                {eng.description}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--success)] shrink-0" />
                <span>{eng.license}</span>
                <span>•</span>
                <span>{eng.offline ? '100% Offline Ready' : 'Server Cached + Offline Fallback'}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* 2. Coaching Persona & Ranked System Voice Picker */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
        <div className="space-y-2">
          <label className="text-xs font-semibold text-[var(--text-secondary)] block">
            Coaching Voice Persona
          </label>
          <div className="grid grid-cols-2 gap-2">
            {Object.values(VOICE_PERSONA_PROFILES).map((p) => {
              const active = selectedPersona === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  data-testid={`voice-persona-${p.id}`}
                  onClick={() => handleSelectPersona(p.id)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="voice-lab-voice-select"
            className="text-xs font-semibold text-[var(--text-secondary)] block"
          >
            Ranked Browser / OS Voice Model (Natural First)
          </label>
          <select
            id="voice-lab-voice-select"
            data-testid="voice-lab-voice-select"
            value={selectedVoiceURI}
            onChange={(e) => handleVoiceDropdownChange(e.target.value)}
            className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <option value="">Auto-Select Top Human Natural Voice (Recommended)</option>
            {voices.map((v) => {
              const tier = classifyVoiceQualityTier(v, 'en');
              return (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang}) — [{tier.badgeLabel}]
                </option>
              );
            })}
          </select>
          <p className="text-xs text-[var(--text-muted)]">
            Synced with Workout Chamber &amp; Languages at {Number(voiceSpeed || 1.0).toFixed(2)}x speed.
          </p>
        </div>
      </div>

      {/* 3. Blind A/B Human Voice Comparison Drawer */}
      {showBlindAb && (
        <div
          data-testid="voice-lab-ab-panel"
          className="p-4 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent)]">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Blind A/B Evaluation — Audition &amp; Pick the Most Human Voice</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  Candidate A
                </div>
                <div className="text-xs text-[var(--text-muted)]">Golden Script Coaching Sample</div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="voice-lab-ab-play-a"
                  onClick={() => handlePlayBlindCandidate('A')}
                  className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-default)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" /> Play A
                </button>
                <button
                  type="button"
                  data-testid="voice-lab-ab-pick-a"
                  onClick={() => handlePickAbWinner('A')}
                  className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--success)] hover:opacity-90 text-[var(--accent-fg)] text-xs font-semibold"
                >
                  Pick A
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  Candidate B
                </div>
                <div className="text-xs text-[var(--text-muted)]">Golden Script Coaching Sample</div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="voice-lab-ab-play-b"
                  onClick={() => handlePlayBlindCandidate('B')}
                  className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-default)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" /> Play B
                </button>
                <button
                  type="button"
                  data-testid="voice-lab-ab-pick-b"
                  onClick={() => handlePickAbWinner('B')}
                  className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold"
                >
                  Pick B
                </button>
              </div>
            </div>
          </div>

          {abWinner && (
            <div
              data-testid="voice-lab-ab-winner"
              className="text-xs font-semibold text-[var(--success)] flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{abWinner}</span>
            </div>
          )}
        </div>
      )}

      {previewStatus && (
        <div
          data-testid="voice-lab-preview-status"
          className="text-xs text-[var(--accent)] flex items-center gap-1.5"
        >
          <Volume2 className="w-4 h-4 shrink-0" />
          <span>{previewStatus}</span>
        </div>
      )}
    </div>
  );
}
