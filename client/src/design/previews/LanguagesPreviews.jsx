import React, { useState } from 'react';
import {
  Button,
  PageHeader,
  Tabs,
  SegmentedControl,
  Card,
  ListRow,
  Chip,
  Input,
  Textarea,
} from '../components/ui';
import { PressureMeter } from '../components/PressureMeter';
import { FRENCH_ACCENTS, MOCK_LANGUAGES } from '../mockData';
import {
  BookOpen,
  Mic,
  Volume2,
  Clock,
  Square,
  ChevronDown,
  ChevronUp,
  Check,
  RotateCw,
  Search,
  CheckCircle2,
  AlertCircle,
  Pause,
} from 'lucide-react';

const LANG_TABS = [
  { id: 'ig', label: 'Asụsụ Ịgbò' },
  { id: 'fr', label: 'Français' },
  { id: 'en', label: 'English' },
];

const FR_MODES = [
  { id: 'spelling', label: 'Spelling' },
  { id: 'dictation', label: 'Dictation' },
  { id: 'write', label: 'Write' },
  { id: 'catalogue', label: 'Dictionary' },
];

const IG_MODES = [
  { id: 'shadowing', label: 'Shadowing' },
  { id: 'drills', label: 'Drills' },
  { id: 'bank', label: 'Word bank' },
  { id: 'srs', label: 'Review' },
];

export function PreviewLanguages({
  initialLang = 'fr',
  initialFrMode = 'dictation',
  initialDictSub = 'story',
  showMissedOnly = false,
}) {
  const [lang, setLang] = useState(initialLang);
  const [frMode, setFrMode] = useState(initialFrMode);
  const [igMode, setIgMode] = useState('shadowing');
  const [dictSub, setDictSub] = useState(initialDictSub);
  const [dictLevel, setDictLevel] = useState(2);
  const [playbackState, setPlaybackState] = useState('playing'); // 'idle' | 'playing' | 'slow'
  const [meaningExpanded, setMeaningExpanded] = useState(false); // default collapsed while listening
  const [dictText, setDictText] = useState(
    initialDictSub === 'story' ? MOCK_LANGUAGES.frenchStory.typedDraft : MOCK_LANGUAGES.frenchSentence.typedDraft
  );
  const [writeText, setWriteText] = useState(MOCK_LANGUAGES.writePrompt.draft);

  const isFrenchDictation = lang === 'fr' && frMode === 'dictation' && !showMissedOnly;
  const isFrenchWrite = lang === 'fr' && frMode === 'write' && !showMissedOnly;
  const activeDictData = dictSub === 'story' ? MOCK_LANGUAGES.frenchStory : MOCK_LANGUAGES.frenchSentence;

  const appendChar = (targetSetter, ch) => {
    targetSetter((prev) => `${prev}${ch}`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader
        title="Languages"
        subtitle="Igbo speaking, French writing & listening, and English vocabulary review."
        metaRow={
          !showMissedOnly && (
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Saved locally for offline practice
            </span>
          )
        }
      />

      {/* Shared compact PressureMeter placed cleanly without crowding offline status (fixes O7) */}
      {(lang === 'fr' || lang === 'en') && !isFrenchDictation && (
        <PressureMeter variant="compact" pressurePct={100} />
      )}

      {/* Clean Language & Mode Controls (zero uneven 2+2 emoji wrapping, fixes O7) */}
      {!showMissedOnly && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <SegmentedControl
            ariaLabel="Choose language"
            value={lang}
            onChange={setLang}
            fullWidth
            options={LANG_TABS}
          />

          {lang === 'fr' && (
            <Tabs
              ariaLabel="French practice mode"
              activeId={frMode}
              onChange={setFrMode}
              items={FR_MODES}
            />
          )}

          {lang === 'ig' && (
            <Tabs
              ariaLabel="Igbo practice mode"
              activeId={igMode}
              onChange={setIgMode}
              items={IG_MODES}
            />
          )}

          {lang === 'en' && (
            <Tabs
              ariaLabel="English practice mode"
              activeId="spelling"
              onChange={() => {}}
              items={[
                { id: 'spelling', label: 'Spelling & Review' },
                { id: 'catalogue', label: 'Dictionary' },
              ]}
            />
          )}
        </div>
      )}

      {/* ── SPECIAL CARE MOBILE VIEW: FRENCH DICTATION (STORY & SENTENCE) ── */}
      {isFrenchDictation && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Compact player bar: Story / Sentence + New on row 1, balanced 5-col L1–L5 row below */}
          <Card padding={14}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 8, alignItems: 'center' }}>
                <SegmentedControl
                  ariaLabel="Dictation format"
                  value={dictSub}
                  onChange={(v) => {
                    setDictSub(v);
                    setDictText(
                      v === 'story' ? MOCK_LANGUAGES.frenchStory.typedDraft : MOCK_LANGUAGES.frenchSentence.typedDraft
                    );
                  }}
                  options={[
                    { id: 'story', label: 'Story', icon: BookOpen },
                    { id: 'sentence', label: 'Sentence', icon: Mic },
                  ]}
                />
                <Button variant="secondary" size="sm" leftIcon={RotateCw}>
                  New
                </Button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(44px, 1fr))', gap: 6 }}>
                {[1, 2, 3, 4, 5].map((lvl) => {
                  const active = dictLevel === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setDictLevel(lvl)}
                      style={{
                        minWidth: 44,
                        minHeight: 44,
                        borderRadius: 'var(--r-md)',
                        border: active ? '1px solid transparent' : '1px solid var(--border-subtle)',
                        background: active ? 'var(--accent)' : 'var(--bg-elevated)',
                        color: active ? 'var(--accent-ink)' : 'var(--text-primary)',
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      L{lvl}
                    </button>
                  );
                })}
              </div>
            </div>
          </Card>

          {/* Unified Audio Card: equal Play, Slow, Stop buttons + visible playback state (fixes O6) */}
          <Card padding={16}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontSize: 15, fontWeight: 600 }}>
                  {dictSub === 'story' ? MOCK_LANGUAGES.frenchStory.title : 'Sentence practice'}
                </span>
                <span className="rz-mono" style={{ fontSize: 12, color: 'var(--accent-text)', fontWeight: 600 }}>
                  {playbackState === 'playing'
                    ? 'Playing 1.0× · 0:08 / 0:22'
                    : playbackState === 'slow'
                    ? 'Playing 0.75× · 0:06 / 0:29'
                    : 'Paused · Ready'}
                </span>
              </div>

              <div style={{ height: 4, width: '100%', borderRadius: 'var(--r-full)', background: 'var(--bg-elevated)' }}>
                <div
                  style={{
                    height: '100%',
                    width: playbackState === 'idle' ? '0%' : '36%',
                    borderRadius: 'var(--r-full)',
                    background: 'var(--accent)',
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
                <Button
                  variant={playbackState === 'playing' ? 'primary' : 'secondary'}
                  size="sm"
                  leftIcon={playbackState === 'playing' ? Pause : Volume2}
                  onClick={() => setPlaybackState(playbackState === 'playing' ? 'idle' : 'playing')}
                  style={{ paddingInline: 8 }}
                >
                  Play 1×
                </Button>
                <Button
                  variant={playbackState === 'slow' ? 'primary' : 'secondary'}
                  size="sm"
                  leftIcon={Clock}
                  onClick={() => setPlaybackState(playbackState === 'slow' ? 'idle' : 'slow')}
                  style={{ paddingInline: 8 }}
                >
                  Slow 0.75×
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={Square}
                  onClick={() => setPlaybackState('idle')}
                  style={{ paddingInline: 8 }}
                >
                  Stop
                </Button>
              </div>
            </div>
          </Card>

          {/* Collapsible English Meaning Card (content preserved, default collapsed during listening) */}
          <Card padding={14}>
            <button
              type="button"
              aria-expanded={meaningExpanded}
              onClick={() => setMeaningExpanded((v) => !v)}
              style={{
                width: '100%',
                minHeight: 44,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                background: 'transparent',
                border: 'none',
                padding: '4px 2px',
                color: 'var(--text-primary)',
                fontSize: 15,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <span>English meaning</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>
                <span>{meaningExpanded ? 'Hide' : 'Show'}</span>
                {meaningExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </span>
            </button>
            {meaningExpanded && (
              <p style={{ margin: '10px 0 2px', fontSize: 15, lineHeight: 1.5, color: 'var(--text-secondary)' }}>
                {activeDictData.english}
              </p>
            )}
          </Card>

          {/* Large 16px Textarea + Even 6x2 Grid of 44px Accent Keys (fixes O6 10+2 wrap) */}
          <Card padding={16}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <Textarea
                id="fr-dictation-box"
                label="Your transcription"
                rows={dictSub === 'story' ? 4 : 3}
                value={dictText}
                onChange={(e) => setDictText(e.target.value)}
                placeholder="Write what you hear in French with accents…"
              />

              <div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                  Insert French accent
                </div>
                <div className="rz-grid-accents" data-testid="fr-accent-grid">
                  {FRENCH_ACCENTS.map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => appendChar(setDictText, ch)}
                      style={{
                        minWidth: 44,
                        minHeight: 44,
                        borderRadius: 'var(--r-sm)',
                        border: '1px solid var(--border-strong)',
                        background: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                        fontSize: 16,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </Card>

          {/* Sticky primary action cleanly spaced above bottom nav */}
          <div className="rz-sticky-action-bar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <span className="rz-num" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {dictText.trim().split(/\s+/).filter(Boolean).length} words
            </span>
            <Button variant="primary" leftIcon={Check}>
              Check dictation
            </Button>
          </div>
        </div>
      )}

      {/* ── IGBO STUDIO ── */}
      {lang === 'ig' && !showMissedOnly && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card padding={18}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Chip tone="accent">{MOCK_LANGUAGES.igboPhrases[0].level}</Chip>
                <span className="rz-num" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>12 phrases due</span>
              </div>
              <div style={{ fontSize: 22, fontWeight: 700, fontFamily: 'var(--font-display)', lineHeight: 1.35 }}>
                {MOCK_LANGUAGES.igboPhrases[0].igbo}
              </div>
              <div style={{ fontSize: 15, color: 'var(--text-secondary)' }}>
                {MOCK_LANGUAGES.igboPhrases[0].english}
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: 10, borderRadius: 'var(--r-md)', background: 'var(--bg-elevated)' }}>
                Note: {MOCK_LANGUAGES.igboPhrases[0].note}
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <Button variant="secondary" leftIcon={Volume2}>Listen</Button>
                <Button variant="primary" leftIcon={Mic}>Record shadow</Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* ── FRENCH WRITING STUDIO ── */}
      {isFrenchWrite && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card padding={16}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <h2 style={{ fontSize: 20 }}>{MOCK_LANGUAGES.writePrompt.title}</h2>
              <Chip tone="neutral">{MOCK_LANGUAGES.writePrompt.tense}</Chip>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 14, color: 'var(--text-secondary)' }}>
              Include all 3 target words naturally in your paragraph ({MOCK_LANGUAGES.writePrompt.minWords}+ words).
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
              {MOCK_LANGUAGES.writePrompt.targetWords.map((tw) => (
                <div
                  key={tw.word}
                  style={{
                    padding: 12,
                    borderRadius: 'var(--r-md)',
                    background: tw.detected ? 'var(--success-tint)' : 'var(--bg-elevated)',
                    border: `1px solid ${tw.detected ? 'var(--success-border)' : 'var(--border-subtle)'}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, fontWeight: 600 }}>
                    <span>{tw.word}</span>
                    {tw.detected ? <CheckCircle2 size={16} style={{ color: 'var(--success-text)' }} /> : <AlertCircle size={16} style={{ color: 'var(--text-muted)' }} />}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>{tw.meaning}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card padding={16}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <Textarea id="fr-write-area" label="Your paragraph" rows={5} value={writeText} onChange={(e) => setWriteText(e.target.value)} />
              <div className="rz-grid-accents">
                {FRENCH_ACCENTS.map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => appendChar(setWriteText, ch)}
                    style={{
                      minWidth: 44,
                      minHeight: 44,
                      borderRadius: 'var(--r-sm)',
                      border: '1px solid var(--border-strong)',
                      background: 'var(--bg-elevated)',
                      color: 'var(--text-primary)',
                      fontSize: 16,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {ch}
                  </button>
                ))}
              </div>
              <Button variant="primary" fullWidth>Submit for grading</Button>
            </div>
          </Card>
        </div>
      )}

      {/* ── FRENCH & ENGLISH SPELLING / SRS / CATALOGUE / MISSED WORDS ── */}
      {((lang === 'fr' && frMode === 'spelling') || lang === 'en') && !showMissedOnly && (
        <Card padding={20}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 460 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                {lang === 'en' ? 'English Spelling · Word 3 of 10' : 'French Spelling · Word 3 of 10'}
              </span>
              <span className="rz-mono" style={{ fontSize: 15, fontWeight: 700 }}>00:14</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Button variant="secondary" leftIcon={Volume2}>Play word</Button>
              <span style={{ fontSize: 14, color: 'var(--text-secondary)' }}>Listen and type exact spelling</span>
            </div>
            <Input
              id="spell-input"
              label="Spelling"
              placeholder={lang === 'en' ? 'Type the English word…' : 'Tapez le mot en français…'}
              defaultValue={lang === 'en' ? 'consistency' : 'régularité'}
            />
            <Button variant="primary" fullWidth>Check spelling</Button>
          </div>
        </Card>
      )}

      {lang === 'fr' && frMode === 'catalogue' && !showMissedOnly && (
        <Card padding={16}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Input id="dict-search" label="Dictionary" leftIcon={Search} placeholder="Search words, meanings, or examples…" />
            {MOCK_LANGUAGES.dictionaryWords.map((w, idx) => (
              <ListRow
                key={w.word}
                title={`${w.word} (${w.pos})`}
                subtitle={`${w.meaning} — “${w.example}”`}
                trailing={<Chip tone="neutral">{w.level}</Chip>}
                style={idx === MOCK_LANGUAGES.dictionaryWords.length - 1 ? { borderBottom: 'none' } : undefined}
              />
            ))}
          </div>
        </Card>
      )}

      {showMissedOnly && (
        <Card padding={16}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: 19 }}>Missed words review</h2>
              <Chip tone="warning">2 due now</Chip>
            </div>
            {MOCK_LANGUAGES.missedWords.map((m, idx) => (
              <ListRow
                key={m.word}
                title={m.word}
                subtitle={`${m.pos} · ${m.meaning}`}
                trailing={<Chip tone="neutral">{m.due}</Chip>}
                onClick={() => {}}
                style={idx === MOCK_LANGUAGES.missedWords.length - 1 ? { borderBottom: 'none' } : undefined}
              />
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
