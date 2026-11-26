import React, { useState } from 'react';
import {
  Button,
  IconButton,
  PageHeader,
  Tabs,
  SegmentedControl,
  Card,
  ListRow,
  Chip,
  Input,
  Modal,
  BottomSheet,
  EmptyState,
  ErrorState,
  Skeleton,
} from '../components/ui';
import { MOCK_CALENDAR } from '../mockData';
import {
  Crown,
  BookOpen,
  Target,
  Users,
  TrendingUp,
  History,
  AlertTriangle,
  User,
  RotateCcw,
  Flag,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  CheckCircle2,
  Eye,
  Award,
  Bell,
  Volume2,
} from 'lucide-react';

const CHESS_TABS = [
  { id: 'play', label: 'Play', icon: Crown },
  { id: 'puzzles', label: 'Puzzles', icon: Target },
  { id: 'learn', label: 'Learn', icon: BookOpen },
  { id: 'masters', label: 'Masters', icon: Users },
  { id: 'style', label: 'My Style', icon: TrendingUp },
  { id: 'history', label: 'History', icon: History },
  { id: 'leaks', label: 'Leaks', icon: AlertTriangle },
  { id: 'profile', label: 'Profile', icon: User },
];

const CHESS_PIECES_UNICODE = {
  '0,0': '♜', '0,1': '♞', '0,2': '♝', '0,3': '♛', '0,4': '♚', '0,5': '♝', '0,6': '♞', '0,7': '♜',
  '1,0': '♟', '1,1': '♟', '1,2': '♟', '1,3': '♟', '1,5': '♟', '1,6': '♟', '1,7': '♟',
  '3,4': '♟', '4,4': '♙', '5,5': '♘',
  '6,0': '♙', '6,1': '♙', '6,2': '♙', '6,3': '♙', '6,5': '♙', '6,6': '♙', '6,7': '♙',
  '7,0': '♖', '7,1': '♘', '7,2': '♗', '7,3': '♕', '7,4': '♔', '7,5': '♗', '7,7': '♖',
};

function StaticBoard({ sizePx = 320 }) {
  const ranks = [8, 7, 6, 5, 4, 3, 2, 1];
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  return (
    <div
      aria-label="Chess board"
      style={{
        width: '100%',
        maxWidth: sizePx,
        aspectRatio: '1 / 1',
        display: 'grid',
        gridTemplateColumns: 'repeat(8, 1fr)',
        border: '1px solid var(--border-strong)',
        borderRadius: 'var(--r-md)',
        overflow: 'hidden',
        margin: '0 auto',
      }}
    >
      {ranks.map((_, rIdx) =>
        files.map((__, cIdx) => {
          const isDarkSq = (rIdx + cIdx) % 2 === 1;
          const piece = CHESS_PIECES_UNICODE[`${rIdx},${cIdx}`];
          const isHighlight = (rIdx === 6 && cIdx === 4) || (rIdx === 4 && cIdx === 4);
          return (
            <div
              key={`${rIdx}-${cIdx}`}
              style={{
                background: isHighlight
                  ? '#B68A45'
                  : isDarkSq
                  ? '#7D6145'
                  : '#EAE0CE',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: sizePx > 340 ? 28 : 24,
                lineHeight: 1,
                color: '#1A1511',
                userSelect: 'none',
              }}
            >
              {piece || ''}
            </div>
          );
        })
      )}
    </div>
  );
}

/** Fixes Chess Dark Mode contrast inversion & keeps fit-to-page board behavior */
export function PreviewChess({ view = 'play' }) {
  const [activeView, setActiveView] = useState(view);
  const [learnStep, setLearnStep] = useState('watch');

  if (activeView === 'play') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, height: '100%', minHeight: 0, justifyContent: 'space-between' }}>
        <Tabs items={CHESS_TABS} activeId={activeView} onChange={setActiveView} overflowMenu ariaLabel="Chess Lab views" />

        {/* Fit-to-page match layout: opponent strip + board + player strip + controls */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, justifyContent: 'center', minHeight: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', maxWidth: 420, width: '100%', margin: '0 auto', padding: '6px 10px', borderRadius: 'var(--r-md)', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>Stockfish · Lv 2 (~850)</div>
            <span className="rz-mono" style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-secondary)' }}>09:42</span>
          </div>

          <StaticBoard sizePx={340} />

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', maxWidth: 420, width: '100%', margin: '0 auto', padding: '6px 10px', borderRadius: 'var(--r-md)', background: 'var(--bg-surface)', border: '1px solid var(--accent-border)' }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>Oji Michael (642 Rapid)</div>
            <span className="rz-mono" style={{ fontSize: 15, fontWeight: 700, color: 'var(--accent-text)' }}>09:51</span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Button variant="secondary" size="sm" leftIcon={RotateCcw}>Flip</Button>
            <Button variant="secondary" size="sm" leftIcon={ChevronLeft}>Takeback</Button>
            <Button variant="destructive" size="sm" leftIcon={Flag}>Resign</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader eyebrow="Chess Lab" title="Chess study & analysis" />
      <Tabs items={CHESS_TABS} activeId={activeView} onChange={setActiveView} overflowMenu ariaLabel="Chess Lab views" />

      {activeView === 'learn' && (
        <Card padding={16}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ fontSize: 19 }}>Boden’s Mate</h2>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Module 3 · Criss-crossing bishop checkmate</div>
              </div>
              <Chip tone="accent">1 / 2 challenges</Chip>
            </div>
            {/* Protected 4-Step Loop Structure Preserved */}
            <SegmentedControl
              ariaLabel="Lesson step"
              value={learnStep}
              onChange={setLearnStep}
              options={[
                { id: 'watch', label: '1. Watch', icon: Eye },
                { id: 'read', label: '2. Read', icon: BookOpen },
                { id: 'do', label: '3. Do', icon: Target },
                { id: 'review', label: '4. Review', icon: Award },
              ]}
            />
            <StaticBoard sizePx={290} />
            <Button variant="primary" fullWidth>Continue to Read</Button>
          </div>
        </Card>
      )}

      {activeView === 'puzzles' && (
        <Card padding={16}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: 19 }}>Tactical Puzzle · Fork & Skewer</h2>
              <Chip tone="neutral">Rating 940</Chip>
            </div>
            <StaticBoard sizePx={290} />
            <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>White to move — find the winning knight check.</div>
            <Button variant="secondary">Show hint</Button>
          </div>
        </Card>
      )}

      {activeView === 'masters' && (
        <div className="rz-grid-cards">
          {[
            { name: 'Paul Morphy', rating: '1900 bot', style: 'Rapid development & open files' },
            { name: 'José Capablanca', rating: '2050 bot', style: 'Crystal-clear endgame technique' },
            { name: 'Mikhail Tal', rating: '2150 bot', style: 'Speculative king-side sacrifices' },
          ].map((m) => (
            <Card key={m.name} padding={16}>
              <h3 style={{ fontSize: 17 }}>{m.name}</h3>
              <div style={{ fontSize: 13, color: 'var(--accent-text)', marginTop: 2 }}>{m.rating}</div>
              <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '8px 0 12px' }}>{m.style}</p>
              <Button variant="secondary" fullWidth>Play match</Button>
            </Card>
          ))}
        </div>
      )}

      {activeView === 'style' && (
        <Card padding={16}>
          <h2 style={{ fontSize: 19, marginBottom: 8 }}>Playing style DNA</h2>
          <ListRow title="Opening choice (White)" subtitle="Italian Game · 64% score" trailing={<Chip tone="success">Strong</Chip>} />
          <ListRow title="Tactical sharpness" subtitle="Clean in 2-move combinations" trailing={<span className="rz-num">72 / 100</span>} />
          <ListRow title="Endgame conversion" subtitle="Rook endings need calculation work" trailing={<Chip tone="warning">Focus</Chip>} style={{ borderBottom: 'none' }} />
        </Card>
      )}

      {activeView === 'history' && (
        <Card padding={16}>
          <h2 style={{ fontSize: 19, marginBottom: 8 }}>Recent games</h2>
          <ListRow title="Won vs Stockfish Lv 2 (10+0)" subtitle="32 moves · Nov 25" trailing={<Chip tone="success">+14 ELO</Chip>} />
          <ListRow title="Drew vs Stockfish Lv 3 (10+0)" subtitle="48 moves · Nov 22" trailing={<Chip tone="neutral">+2 ELO</Chip>} style={{ borderBottom: 'none' }} />
        </Card>
      )}

      {activeView === 'leaks' && (
        <Card padding={16}>
          <h2 style={{ fontSize: 19, marginBottom: 8 }}>Top tactical leaks to fix</h2>
          <ListRow title="Back-rank mates missed in time trouble" subtitle="Appeared in 3 recent games" trailing={<Button variant="secondary" size="sm">Drill</Button>} />
          <ListRow title="Hanging f7 / f2 bishop pins" subtitle="Early opening development oversight" trailing={<Button variant="secondary" size="sm">Review</Button>} style={{ borderBottom: 'none' }} />
        </Card>
      )}

      {activeView === 'profile' && (
        <Card padding={16}>
          <h2 style={{ fontSize: 19, marginBottom: 10 }}>Chess Lab profile</h2>
          <div className="rz-grid-4">
            <Card elevated padding={12}><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Rapid</div><strong className="rz-num" style={{ fontSize: 20 }}>642</strong></Card>
            <Card elevated padding={12}><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Lessons</div><strong className="rz-num" style={{ fontSize: 20 }}>14 / 43</strong></Card>
            <Card elevated padding={12}><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Puzzles</div><strong className="rz-num" style={{ fontSize: 20 }}>48 solved</strong></Card>
            <Card elevated padding={12}><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Stars</div><strong className="rz-num" style={{ fontSize: 20 }}>19</strong></Card>
          </div>
        </Card>
      )}
    </div>
  );
}

export function PreviewCalendar({ openEditor = false }) {
  const [modalOpen, setModalOpen] = useState(openEditor);
  const [viewMode, setViewMode] = useState('month');
  const days = Array.from({ length: 30 }, (_, i) => i + 1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHeader
        eyebrow="Training log & schedule"
        title="Calendar"
        subtitle="Africa/Lagos · Consolidated study blocks, runs, and reminders."
        actions={<Button variant="primary" leftIcon={Plus} onClick={() => setModalOpen(true)}>New event</Button>}
      />

      <div className="rz-grid-4">
        <Card padding={14}><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Current streak</div><strong className="rz-num" style={{ fontSize: 22 }}>{MOCK_CALENDAR.streak} days</strong></Card>
        <Card padding={14}><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Best streak</div><strong className="rz-num" style={{ fontSize: 22 }}>{MOCK_CALENDAR.bestStreak} days</strong></Card>
        <Card padding={14}><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Active days</div><strong className="rz-num" style={{ fontSize: 22 }}>{MOCK_CALENDAR.activeDays}</strong></Card>
        <Card padding={14}><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Events</div><strong className="rz-num" style={{ fontSize: 22 }}>{MOCK_CALENDAR.totalEvents}</strong></Card>
      </div>

      <SegmentedControl
        ariaLabel="Calendar view"
        value={viewMode}
        onChange={setViewMode}
        options={[
          { id: 'month', label: 'Month' },
          { id: 'week', label: 'Week' },
          { id: 'year', label: '52 Weeks' },
        ]}
      />

      <Input
        id="cal-search"
        label="Find CS topics or milestones"
        leftIcon={Search}
        placeholder="Search CS topics or milestones…"
      />

      <Card style={{ padding: '14px 6px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, padding: '0 8px' }}>
          <h2 style={{ fontSize: 18 }}>{MOCK_CALENDAR.monthLabel}</h2>
          <div style={{ display: 'flex', gap: 6 }}>
            <IconButton label="Previous month" icon={ChevronLeft} />
            <IconButton label="Next month" icon={ChevronRight} />
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 2, textAlign: 'center' }}>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
            <div key={i} style={{ fontSize: 12, color: 'var(--text-muted)', paddingBottom: 4 }}>{d}</div>
          ))}
          {days.map((d) => {
            const isSelected = d === 26;
            const hasActivity = [2, 5, 9, 14, 18, 22, 23, 25, 26].includes(d);
            return (
              <button
                key={d}
                type="button"
                style={{
                  width: '100%',
                  minHeight: 44,
                  borderRadius: 'var(--r-sm)',
                  border: isSelected ? '1px solid var(--accent-border)' : '1px solid transparent',
                  background: isSelected ? 'var(--accent-tint)' : 'var(--bg-elevated)',
                  color: isSelected ? 'var(--accent-text)' : 'var(--text-primary)',
                  fontSize: 13,
                  fontWeight: isSelected ? 700 : 500,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 3,
                  cursor: 'pointer',
                }}
              >
                <span className="rz-num">{d}</span>
                {hasActivity && <span style={{ width: 5, height: 5, borderRadius: 99, background: 'var(--accent)' }} />}
              </button>
            );
          })}
        </div>
      </Card>

      <Card padding={16}>
        <h3 style={{ fontSize: 17, marginBottom: 6 }}>{MOCK_CALENDAR.selectedDayLabel}</h3>
        {MOCK_CALENDAR.events.map((ev, i) => (
          <ListRow
            key={ev.id}
            title={ev.title}
            subtitle={`${ev.module} · ${ev.duration}`}
            trailing={<span className="rz-mono" style={{ fontSize: 13 }}>{ev.time}</span>}
            style={i === MOCK_CALENDAR.events.length - 1 ? { borderBottom: 'none' } : undefined}
          />
        ))}
      </Card>

      <Modal
        open={modalOpen}
        title="New calendar event"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => setModalOpen(false)}>Save event</Button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Input id="ce-title" label="Event title" defaultValue="Arrays & loops timed practice" />
          <Input id="ce-time" label="Start time (Lagos)" defaultValue="20:00" />
        </div>
      </Modal>
    </div>
  );
}

export function PreviewSettings({ section = 'features' }) {
  const [toggles, setToggles] = useState({
    drills: true,
    languages: true,
    bodyweight: true,
    cardio: true,
    chess: true,
    opportunities: true,
  });

  const renderSwitch = (key, label) => (
    <button
      type="button"
      role="switch"
      aria-label={`Toggle ${label}`}
      aria-checked={toggles[key]}
      onClick={() => setToggles((p) => ({ ...p, [key]: !p[key] }))}
      style={{
        minWidth: 52,
        minHeight: 44,
        padding: 4,
        background: 'transparent',
        border: 'none',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
      }}
    >
      <span
        style={{
          width: 44,
          height: 26,
          borderRadius: 99,
          background: toggles[key] ? 'var(--accent)' : 'var(--bg-elevated)',
          border: '1px solid var(--border-strong)',
          display: 'inline-flex',
          alignItems: 'center',
          padding: 3,
          justifyContent: toggles[key] ? 'flex-end' : 'flex-start',
        }}
      >
        <span style={{ width: 18, height: 18, borderRadius: 99, background: toggles[key] ? 'var(--accent-ink)' : 'var(--text-primary)' }} />
      </span>
    </button>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHeader
        eyebrow="Preferences"
        title="Settings"
        subtitle="Manage optional modules, Telegram coaching routines, and voice quality."
      />

      <Tabs
        ariaLabel="Settings sections"
        activeId={section}
        onChange={() => {}}
        items={[
          { id: 'features', label: 'Modules & Features' },
          { id: 'telegram', label: 'Telegram & Alerts', icon: Bell },
          { id: 'voicelab', label: 'Voice Lab', icon: Volume2 },
        ]}
      />

      {section === 'features' && (
        <Card padding={16}>
          <div style={{ marginBottom: 10 }}>
            <h2 style={{ fontSize: 18 }}>Optional modules</h2>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
              Hide modules temporarily without deleting your history. Core Dashboard, CS Mentor, and Calendar remain active.
            </p>
          </div>
          <ListRow title="Drills & Mental Maths" subtitle="Timed cognitive practice" trailing={renderSwitch('drills', 'Drills')} />
          <ListRow title="Languages" subtitle="Igbo Studio, French & English" trailing={renderSwitch('languages', 'Languages')} />
          <ListRow title="Body Forge" subtitle="Weekly split, workout chamber, catalogue" trailing={renderSwitch('bodyweight', 'Body Forge')} />
          <ListRow title="Cardio GPS" subtitle="Lekki route mapping & live run tracking" trailing={renderSwitch('cardio', 'Cardio')} />
          <ListRow title="Chess Lab" subtitle="Play, puzzles, and interactive lessons" trailing={renderSwitch('chess', 'Chess')} />
          <ListRow title="CS Opportunities" subtitle="Cotonou & Lagos SME leads and audits" trailing={renderSwitch('opportunities', 'CS Opportunities')} style={{ borderBottom: 'none' }} />
        </Card>
      )}

      {section === 'telegram' && (
        <Card padding={16}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <h2 style={{ fontSize: 18 }}>Telegram & notification routines</h2>
            <Chip tone="success">Connected</Chip>
          </div>
          <ListRow title="Recipient greeting" subtitle="Uses your full name (Oji Michael)" trailing={<CheckCircle2 size={18} style={{ color: 'var(--success-text)' }} />} />
          <ListRow title="Quiet hours (7h+ sleep floor)" subtitle="22:00 – 07:00 Africa/Lagos" trailing={<span className="rz-mono" style={{ fontSize: 13 }}>Protected</span>} />
          <ListRow title="Evening wind-down summary" subtitle="21:30 · Done/pending recap + manhwa & call reminder" trailing={<Chip tone="accent">Active</Chip>} style={{ borderBottom: 'none' }} />
        </Card>
      )}

      {section === 'voicelab' && (
        <Card padding={16}>
          <h2 style={{ fontSize: 18, marginBottom: 8 }}>Human Voice Lab</h2>
          <ListRow title="Voice engine" subtitle="Groq Orpheus English + Natural browser fallback" trailing={<Chip tone="success">Orpheus</Chip>} />
          <ListRow title="Coaching persona" subtitle="Warm clear cadence (Daniel / Autumn)" trailing={<Button variant="secondary" size="sm">Preview</Button>} style={{ borderBottom: 'none' }} />
        </Card>
      )}
    </div>
  );
}

export function PreviewSystemStates({ pattern = 'states' }) {
  const [showModal, setShowModal] = useState(pattern === 'patterns');
  const [showSheet, setShowSheet] = useState(false);

  if (pattern === 'patterns') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <PageHeader eyebrow="Overlay Patterns" title="Modals & Bottom Sheets" subtitle="Standardized 44px close hit areas, safe-area padding, and crisp contrast." />
        <Card padding={16}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={() => setShowModal(true)}>Open modal dialog</Button>
            <Button variant="secondary" onClick={() => setShowSheet(true)}>Open bottom sheet</Button>
          </div>
        </Card>
        <Modal
          open={showModal}
          title="Confirm reset scope"
          subtitle="Choose carefully before resetting training data."
          onClose={() => setShowModal(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setShowModal(false)}>Keep data</Button>
              <Button variant="destructive" onClick={() => setShowModal(false)}>Reset module</Button>
            </>
          }
        >
          <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>
            Resetting Body Forge removes workout history and progression rungs while preserving your Feature Toggles.
          </p>
        </Modal>
        <BottomSheet
          open={showSheet}
          title="Select exercise alternative"
          onClose={() => setShowSheet(false)}
        >
          <ListRow title="Wall Push-Up" subtitle="Easier leverage · minimal wrist load" onClick={() => setShowSheet(false)} />
          <ListRow title="Incline Push-Up" subtitle="Balanced chest & core pattern" onClick={() => setShowSheet(false)} style={{ borderBottom: 'none' }} />
        </BottomSheet>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader eyebrow="System Feedback" title="Empty, Loading & Error States" />
      <EmptyState
        title="No runs logged yet"
        description="Start a guided loop or free run in Cardio to inspect splits, routes, and pace trends."
        actionLabel="Plan first route"
        onAction={() => {}}
      />
      <Card padding={16}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 14, fontWeight: 600 }}>Loading content</div>
          <Skeleton width="45%" height={20} />
          <Skeleton width="100%" height={14} />
          <Skeleton width="78%" height={14} />
        </div>
      </Card>
      <ErrorState
        description="We couldn't reach the CS Mentor server right now. Your unsent draft is still safe."
        onRetry={() => {}}
      />
    </div>
  );
}
