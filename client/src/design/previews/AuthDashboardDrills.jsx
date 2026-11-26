import React, { useState } from 'react';
import {
  Button,
  PageHeader,
  Card,
  ListRow,
  Chip,
  Input,
  SegmentedControl,
} from '../components/ui';
import { PressureMeter } from '../components/PressureMeter';
import { MOCK_DASHBOARD, MOCK_USER } from '../mockData';
import {
  Mail,
  Lock,
  ArrowRight,
  User,
  Globe,
  CheckCircle2,
  Circle,
  MessageSquare,
  Moon,
  Sun,
  Calendar,
  Flame,
  Zap,
  Languages,
  Dumbbell,
  Crown,
  Layers,
} from 'lucide-react';

const MODULE_ICONS = {
  cs: Layers,
  drills: Zap,
  languages: Languages,
  bodyweight: Dumbbell,
  chess: Crown,
  calendar: Calendar,
};

export function PreviewAuthLogin({ theme = 'dark', onToggleTheme, mode = 'login' }) {
  const isReg = mode === 'register';
  const [email, setEmail] = useState('oji.michael@roomzero.org');
  const [name, setName] = useState('Oji Michael');

  return (
    <div
      className="rz-ds-root"
      data-rz-theme={theme}
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '24px 16px',
        background: 'var(--bg-canvas)',
        position: 'relative',
      }}
    >
      <div style={{ position: 'absolute', top: 16, right: 16 }}>
        <button
          type="button"
          aria-label="Toggle theme"
          onClick={onToggleTheme}
          style={{
            minWidth: 44,
            minHeight: 44,
            borderRadius: 'var(--r-md)',
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface)',
            color: 'var(--text-primary)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          {theme === 'dark' ? <Sun size={18} strokeWidth={1.75} /> : <Moon size={18} strokeWidth={1.75} />}
        </button>
      </div>

      <div style={{ width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 10 }}>
          <div
            className="rz-mono"
            style={{
              width: 48,
              height: 48,
              borderRadius: 'var(--r-md)',
              background: 'var(--text-primary)',
              color: 'var(--bg-canvas)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 18,
              fontWeight: 700,
            }}
          >
            R0
          </div>
          <h1>{isReg ? 'Create your Room Zero account' : 'Sign in to Room Zero'}</h1>
          <p style={{ margin: 0, fontSize: 15, color: 'var(--text-secondary)' }}>
            {isReg
              ? 'Set up your personal training and study space.'
              : 'Sign in to continue your training schedule.'}
          </p>
        </div>

        <Card padding={24}>
          <form onSubmit={(e) => e.preventDefault()} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {isReg && (
              <Input
                id="auth-name"
                label="Full name"
                leftIcon={User}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            )}
            <Input
              id="auth-email"
              label="Email"
              type="email"
              leftIcon={Mail}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              id="auth-password"
              label="Password"
              type="password"
              leftIcon={Lock}
              defaultValue="••••••••••"
            />
            {isReg && (
              <Input
                id="auth-tz"
                label="Timezone"
                leftIcon={Globe}
                defaultValue="Africa/Lagos"
                hint="Used to schedule study blocks and quiet hours."
              />
            )}
            <Button type="submit" variant="primary" size="lg" fullWidth rightIcon={ArrowRight}>
              {isReg ? 'Create account' : 'Sign in'}
            </Button>
          </form>

          <div
            style={{
              marginTop: 18,
              paddingTop: 16,
              borderTop: '1px solid var(--border-subtle)',
              textAlign: 'center',
              fontSize: 14,
              color: 'var(--text-secondary)',
            }}
          >
            {isReg ? 'Already have an account? ' : 'New to Room Zero? '}
            <button
              type="button"
              style={{
                minHeight: 44,
                padding: '0 6px',
                border: 'none',
                background: 'transparent',
                color: 'var(--accent-text)',
                fontWeight: 600,
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              {isReg ? 'Sign in' : 'Create account'}
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}

export function PreviewDashboard() {
  const [explainOpen, setExplainOpen] = useState(false);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Calm editorial greeting & clear primary + secondary actions */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 16,
          paddingBottom: 20,
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <div style={{ minWidth: 0, flex: '1 1 280px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>
            <span className="rz-num" style={{ fontWeight: 600, color: 'var(--accent-text)' }}>Day {MOCK_USER.dayNumber}</span>
            <span>·</span>
            <span className="rz-mono">Thu, Nov 26 · 22:45 Lagos</span>
            <span>·</span>
            <span className="rz-num">{MOCK_USER.streakDays}-day streak</span>
          </div>
          <h1>Good evening, {MOCK_USER.name}.</h1>
          <p className="rz-prose" style={{ margin: '6px 0 0', fontSize: 15, color: 'var(--text-secondary)' }}>
            Two blocks finished today. French dictation and one Chess lesson remain before wind-down.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <Button variant="primary" leftIcon={MessageSquare}>Open CS Mentor</Button>
          <Button variant="secondary" leftIcon={Moon}>Close day</Button>
        </div>
      </div>

      {/* Crucible Pressure Index + Today Plan Rhythm */}
      <div className="rz-grid-2" style={{ alignItems: 'start' }}>
        <Card padding={20}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <h2 style={{ fontSize: 19 }}>Crucible Pressure Index</h2>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Multi-module weekly balance
                </div>
              </div>
              <Chip tone="success">{MOCK_DASHBOARD.pressureBandLabel}</Chip>
            </div>

            {/* Clean linear score readout + bar (no glowing semi-circular arc) */}
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                <span className="rz-num" style={{ fontSize: 32, fontWeight: 700, fontFamily: 'var(--font-display)' }}>
                  {MOCK_DASHBOARD.pressureScore}
                </span>
                <span className="rz-num" style={{ fontSize: 14, color: 'var(--text-muted)' }}>/ 100</span>
              </div>
              <button
                type="button"
                onClick={() => setExplainOpen((v) => !v)}
                style={{
                  minHeight: 44,
                  padding: '8px 10px',
                  borderRadius: 'var(--r-md)',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                {explainOpen ? 'Hide formula' : 'How it’s calculated'}
              </button>
            </div>

            {explainOpen && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 'var(--r-md)',
                  background: 'var(--bg-elevated)',
                  fontSize: 13,
                  color: 'var(--text-secondary)',
                }}
              >
                Weighted composite across active modules: CS (28%), Drills (16%), Languages (16%), Body Forge (16%), Chess (12%), and Calendar (12%). Sleep under 7 hours automatically softens recommendations.
              </div>
            )}

            <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>
              {MOCK_DASHBOARD.pressureSummary}
            </p>

            {/* Module Breakdown rows without rainbow gradients */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 4 }}>
              {MOCK_DASHBOARD.modules.map((mod) => {
                const Icon = MODULE_ICONS[mod.key] || Layers;
                return (
                  <div key={mod.key} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 500, color: 'var(--text-primary)' }}>
                        <Icon size={14} style={{ color: 'var(--text-muted)' }} />
                        <span>{mod.label}</span>
                        <span className="rz-num" style={{ fontSize: 12, color: 'var(--text-muted)' }}>({mod.weightPct}%)</span>
                      </span>
                      <span className="rz-num" style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                        {mod.score}/100
                      </span>
                    </div>
                    <div style={{ height: 5, width: '100%', borderRadius: 'var(--r-full)', background: 'var(--bg-elevated)' }}>
                      <div style={{ height: '100%', width: `${mod.score}%`, borderRadius: 'var(--r-full)', background: 'var(--accent)' }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ paddingTop: 4 }}>
              <PressureMeter variant="compact" pressurePct={MOCK_DASHBOARD.timePressurePct} />
            </div>
          </div>
        </Card>

        {/* Right column: Whitespace & ListRows instead of nested card boxes */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <Card padding={20}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <h2 style={{ fontSize: 19 }}>Today’s plan</h2>
              <span className="rz-num" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>2 of 4 done</span>
            </div>
            <div>
              {MOCK_DASHBOARD.checklist.map((item, idx) => (
                <ListRow
                  key={item.id}
                  icon={item.done ? CheckCircle2 : Circle}
                  title={item.title}
                  subtitle={`${item.module} · ${item.meta}`}
                  trailing={<Chip tone={item.done ? 'success' : 'neutral'}>{item.done ? 'Done' : 'Open'}</Chip>}
                  onClick={() => {}}
                  style={idx === MOCK_DASHBOARD.checklist.length - 1 ? { borderBottom: 'none' } : undefined}
                />
              ))}
            </div>
          </Card>

          <Card padding={20}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <h2 style={{ fontSize: 19 }}>Daily habits</h2>
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Before 22:00</span>
            </div>
            <ListRow icon={Flame} title="2.5L water intake" subtitle="2.0L logged today" trailing={<Chip tone="neutral">0.5L left</Chip>} />
            <ListRow icon={Calendar} title="Evening check-in & call" subtitle="Message Layo before sleep, read 1 chapter" style={{ borderBottom: 'none' }} />
          </Card>
        </div>
      </div>
    </div>
  );
}

export function PreviewDrills() {
  const [track, setTrack] = useState('maths');
  const [ans, setAns] = useState('238');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <PageHeader
        eyebrow="Cognitive Drills"
        title="Timed agility practice"
        subtitle="Short bursts adjusting speed smoothly to your accuracy and recovery."
      />

      <SegmentedControl
        ariaLabel="Drill track"
        value={track}
        onChange={setTrack}
        options={[
          { id: 'maths', label: 'Maths' },
          { id: 'memory', label: 'Memory' },
          { id: 'logic', label: 'Logic' },
          { id: 'speed', label: 'Speed' },
        ]}
      />

      <PressureMeter variant="compact" pressurePct={112} />

      <Card padding={24}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 460, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 14, color: 'var(--text-secondary)' }}>
            <span className="rz-num">Question 4 of 10 · Level 2</span>
            <span className="rz-mono" style={{ fontSize: 16, fontWeight: 700, color: 'var(--warning-text)' }}>
              00:11.4
            </span>
          </div>

          <div
            className="rz-mono"
            style={{
              padding: '28px 16px',
              borderRadius: 'var(--r-md)',
              background: 'var(--bg-elevated)',
              textAlign: 'center',
              fontSize: 32,
              fontWeight: 700,
              letterSpacing: '0.02em',
            }}
          >
            17 × 14 = ?
          </div>

          <Input
            id="drill-answer"
            label="Your answer"
            value={ans}
            onChange={(e) => setAns(e.target.value)}
            inputMode="numeric"
            placeholder="Type exact result…"
          />

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Button variant="primary" fullWidth>Submit answer</Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
