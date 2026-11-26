import React, { useState } from 'react';
import {
  Button,
  IconButton,
  Tabs,
  SegmentedControl,
  Card,
  ListRow,
  Chip,
  Input,
  BottomSheet,
} from '../components/ui';
import { MOCK_CS } from '../mockData';
import {
  MessageSquare,
  Map,
  Hammer,
  Briefcase,
  Settings,
  Clock,
  Play,
  ArrowRight,
  Send,
  CheckCircle2,
  Lock,
  ExternalLink,
} from 'lucide-react';

const CS_TABS = [
  { id: 'mentor', label: 'Mentor', icon: MessageSquare, badge: 2 },
  { id: 'roadmap', label: 'Roadmap', icon: Map },
  { id: 'build', label: 'Build', icon: Hammer },
  { id: 'opportunities', label: 'Opportunities', icon: Briefcase },
];

export function PreviewCsTrack({ view = 'mentor', openPrefs = false }) {
  const [activeView, setActiveView] = useState(view);
  const [prefsOpen, setPrefsOpen] = useState(openPrefs);
  const [pace, setPace] = useState('2.5h');
  const [draft, setDraft] = useState('');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Clean unclipped CS top bar (fixes O8 clipped "Opportunities") */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Tabs items={CS_TABS} activeId={activeView} onChange={setActiveView} ariaLabel="CS Track sections" />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <span
            className="rz-mono rz-only-desktop"
            style={{
              alignItems: 'center',
              gap: 6,
              padding: '8px 10px',
              borderRadius: 'var(--r-md)',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              fontSize: 13,
              color: 'var(--text-secondary)',
            }}
          >
            <Clock size={14} /> {MOCK_CS.clockText}
          </span>
          <IconButton label="Mentor preferences" icon={Settings} onClick={() => setPrefsOpen(true)} />
        </div>
      </div>

      {/* Compact Stage Header — full-width wrapping title & Next line, zero ellipses (fixes O8!) */}
      <Card padding={16}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <Chip tone="accent">Stage {MOCK_CS.stage.order}</Chip>
              <span className="rz-num" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                Day {MOCK_CS.stage.daysElapsed} of {MOCK_CS.stage.plannedDays}
              </span>
            </div>
            <span className="rz-mono" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              {MOCK_CS.clockText}
            </span>
          </div>

          <h2 style={{ fontSize: 18, lineHeight: 1.3 }}>
            {MOCK_CS.stage.title}
          </h2>

          <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
            <strong style={{ color: 'var(--text-primary)' }}>Next:</strong> {MOCK_CS.stage.nextAction}
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 2 }}>
            <Button variant="primary" leftIcon={Play}>Start 25m timer</Button>
            <Button variant="secondary" rightIcon={ArrowRight}>Open first exercise</Button>
          </div>
        </div>
      </Card>

      {activeView === 'mentor' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Card padding={16}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {MOCK_CS.messages.map((m, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: m.role === 'user' ? 'flex-end' : 'flex-start',
                    gap: 4,
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      color: 'var(--text-muted)',
                    }}
                  >
                    {m.role === 'user' ? 'Oji Michael' : 'CS Mentor'} · {m.time}
                  </div>
                  <div
                    style={{
                      maxWidth: '90%',
                      padding: '12px 14px',
                      borderRadius: 'var(--r-lg)',
                      background: m.role === 'user' ? 'var(--accent-tint)' : 'var(--bg-elevated)',
                      border: `1px solid ${m.role === 'user' ? 'var(--accent-border)' : 'var(--border-subtle)'}`,
                      color: 'var(--text-primary)',
                      fontSize: 15,
                      lineHeight: 1.5,
                    }}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <div className="rz-sticky-action-bar" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <div style={{ flex: 1 }}>
              <Input
                id="cs-chat-input"
                aria-label="Message your CS mentor"
                placeholder="Ask mentor or start timer…"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
            </div>
            <IconButton label="Send message" icon={Send} style={{ background: 'var(--accent)', color: 'var(--accent-ink)', borderColor: 'transparent' }} />
          </div>
        </div>
      )}

      {activeView === 'roadmap' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {MOCK_CS.roadmapGroups.map((g) => (
            <Card key={g.id} padding={16}>
              <h3 style={{ fontSize: 17, marginBottom: 8 }}>{g.title}</h3>
              {g.stages.map((st, idx) => (
                <ListRow
                  key={st.order}
                  icon={st.status === 'completed' ? CheckCircle2 : st.status === 'active' ? Play : Lock}
                  title={`Stage ${st.order}: ${st.title}`}
                  subtitle={st.days}
                  trailing={
                    <Chip tone={st.status === 'completed' ? 'success' : st.status === 'active' ? 'accent' : 'neutral'}>
                      {st.status === 'completed' ? 'Done' : st.status === 'active' ? 'Active' : 'Locked'}
                    </Chip>
                  }
                  onClick={() => {}}
                  style={idx === g.stages.length - 1 ? { borderBottom: 'none' } : undefined}
                />
              ))}
            </Card>
          ))}
        </div>
      )}

      {activeView === 'build' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card padding={16}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ fontSize: 17 }}>Engineering Quality Rubric</h3>
              <span className="rz-num" style={{ fontSize: 15, fontWeight: 700, color: 'var(--accent-text)' }}>56 / 70 pts</span>
            </div>
            {MOCK_CS.buildRubric.map((r, idx) => (
              <ListRow
                key={r.criterion}
                title={r.criterion}
                trailing={
                  <Chip tone={r.status === 'pass' ? 'success' : 'warning'}>
                    {r.score}/{r.max}
                  </Chip>
                }
                style={idx === MOCK_CS.buildRubric.length - 1 ? { borderBottom: 'none' } : undefined}
              />
            ))}
          </Card>

          <Card padding={16}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h3 style={{ fontSize: 17 }}>Submit a project or repository</h3>
              <Input id="build-repo" label="GitHub repository URL" placeholder="https://github.com/username/project" />
              <Button variant="primary" leftIcon={ExternalLink}>Run repository check</Button>
            </div>
          </Card>
        </div>
      )}

      {activeView === 'opportunities' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <SegmentedControl
            ariaLabel="Opportunities sections"
            value="finder"
            onChange={() => {}}
            options={[
              { id: 'finder', label: 'Leads' },
              { id: 'audits', label: 'Audits' },
              { id: 'pricing', label: 'Rates' },
              { id: 'drafts', label: 'Drafts' },
            ]}
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {MOCK_CS.opportunities.map((opp) => (
              <Card key={opp.name} padding={16}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 600 }}>{opp.name}</div>
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {opp.city} · {opp.category}
                    </div>
                  </div>
                  <Chip tone="accent">{opp.verdict}</Chip>
                </div>
                <p style={{ margin: '10px 0 8px', fontSize: 14, color: 'var(--text-secondary)' }}>
                  Finding: {opp.websiteStatus}
                </p>
                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>
                  Estimate: {opp.quoteNgn}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      <BottomSheet
        open={prefsOpen}
        title="Study preferences"
        subtitle="Calibrate daily study hours around your internship schedule."
        onClose={() => setPrefsOpen(false)}
        footer={<Button variant="primary" fullWidth onClick={() => setPrefsOpen(false)}>Save schedule</Button>}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 8 }}>Daily study budget</div>
            <SegmentedControl
              ariaLabel="Daily study hours"
              value={pace}
              onChange={setPace}
              options={[
                { id: '1.5h', label: '1.5h' },
                { id: '2.5h', label: '2.5h' },
                { id: '3.5h', label: '3.5h' },
                { id: '4h', label: '4h+' },
              ]}
            />
          </div>
          <ListRow title="Internship days" subtitle="Mon · Wed · Fri (09:00–14:00)" trailing={<Chip tone="neutral">Protected</Chip>} style={{ borderBottom: 'none' }} />
        </div>
      </BottomSheet>
    </div>
  );
}
