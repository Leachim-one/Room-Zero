import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/jetbrains-mono';
import './tokens.css';
import './designLayout.css';
import {
  Button,
  IconButton,
  PageHeader,
  Tabs,
  SegmentedControl,
  Card,
  ListRow,
  Chip,
  Banner,
  Input,
  Select,
  Textarea,
  Toast,
  EmptyState,
  ErrorState,
  Skeleton,
  Modal,
  BottomSheet,
} from './components/ui';
import { PressureMeter } from './components/PressureMeter';
import { AppShellPreview } from './components/AppShellPreview';
import { MICROCOPY_CHANGES } from './microcopyCatalog';
import {
  Dumbbell,
  BookOpen,
  Activity,
  Calendar,
  TrendingUp,
  Award,
  Flame,
  Heart,
  Search,
  Check,
  Plus,
  Trash2,
  Languages,
  Layers,
  Sun,
  Moon,
} from 'lucide-react';

const PALETTE_SWATCHES = {
  dark: [
    { token: '--bg-canvas', hex: '#121110', role: 'Canvas (Warm charcoal)', contrast: '—' },
    { token: '--bg-surface', hex: '#1A1917', role: 'Card / sheet surface', contrast: '—' },
    { token: '--bg-elevated', hex: '#23211E', role: 'Secondary controls & menus', contrast: '—' },
    { token: '--text-primary', hex: '#F5F2EB', role: 'Headings & primary text', contrast: '15.71:1 AA' },
    { token: '--text-secondary', hex: '#C2BBB0', role: 'Subtitles & supporting prose', contrast: '9.23:1 AA' },
    { token: '--text-muted', hex: '#9B9489', role: 'Captions & inactive tabs (min text)', contrast: '5.85:1 AA' },
    { token: '--border-strong', hex: '#7A736A', role: 'Input & control boundaries', contrast: '3.75:1 UI AA' },
    { token: '--accent', hex: '#F26B21', role: 'Primary button fill (ink #14110F)', contrast: '6.18:1 AA' },
    { token: '--accent-text', hex: '#FF8E4D', role: 'Links & active tab text', contrast: '7.72:1 AA' },
    { token: '--success-text', hex: '#86EFAC', role: 'Positive status text', contrast: '12.6:1 AA' },
    { token: '--warning-text', hex: '#FCD34D', role: 'Caution status text', contrast: '12.1:1 AA' },
    { token: '--danger-text', hex: '#FDA4AF', role: 'Error & destructive text', contrast: '9.1:1 AA' },
  ],
  light: [
    { token: '--bg-canvas', hex: '#F7F5F0', role: 'Canvas (Warm stone)', contrast: '—' },
    { token: '--bg-surface', hex: '#FFFFFF', role: 'Card / sheet surface', contrast: '—' },
    { token: '--bg-elevated', hex: '#EFECE6', role: 'Secondary controls & inset groups', contrast: '—' },
    { token: '--text-primary', hex: '#1C1A17', role: 'Headings & primary text', contrast: '17.36:1 AA' },
    { token: '--text-secondary', hex: '#4E4942', role: 'Subtitles & supporting prose', contrast: '8.91:1 AA' },
    { token: '--text-muted', hex: '#666058', role: 'Captions & inactive tabs (min text)', contrast: '6.18:1 AA' },
    { token: '--border-strong', hex: '#787168', role: 'Input & control boundaries', contrast: '4.70:1 UI AA' },
    { token: '--accent', hex: '#C2410C', role: 'Primary button fill (ink #FFFFFF)', contrast: '5.18:1 AA' },
    { token: '--accent-text', hex: '#B83D0B', role: 'Links & active tab text', contrast: '5.66:1 AA' },
    { token: '--success-text', hex: '#166534', role: 'Positive status text', contrast: '7.13:1 AA' },
    { token: '--warning-text', hex: '#92400E', role: 'Caution status text', contrast: '7.09:1 AA' },
    { token: '--danger-text', hex: '#991B1B', role: 'Error & destructive text', contrast: '8.41:1 AA' },
  ],
};

const TAB_DEMO_ITEMS = [
  { id: 'weekly', label: 'Weekly Split', icon: Calendar },
  { id: 'workout', label: 'Workout Chamber', icon: Dumbbell },
  { id: 'catalogue', label: 'Catalogue', icon: BookOpen },
  { id: 'cardio', label: 'Cardio', icon: Activity },
  { id: 'prs', label: 'PRs & Volume', icon: TrendingUp },
  { id: 'profile', label: 'Profile & Goals', icon: Award },
  { id: 'fuel', label: 'Fuel & Macros', icon: Flame },
  { id: 'wellbeing', label: 'Wellbeing', icon: Heart },
];

export default function DesignSystemShowcase() {
  const [searchParams] = useSearchParams();
  const initialTheme = searchParams.get('theme') === 'light' ? 'light' : 'dark';
  const [theme, setTheme] = useState(initialTheme);
  const [activeTab, setActiveTab] = useState('weekly');
  const [segVal, setSegVal] = useState('story');
  const [pressureSample, setPressureSample] = useState(112);
  const [modalOpen, setModalOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [inputVal, setInputVal] = useState('');
  const [showError, setShowError] = useState(false);

  const swatches = PALETTE_SWATCHES[theme];

  return (
    <AppShellPreview
      theme={theme}
      onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      activeNav="dashboard"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
        <PageHeader
          eyebrow="Phase D2 · Design System Proposal"
          title="Room Zero Visual Language"
          subtitle="Warm Studio Utility tokens, fluid typography, >= 44px touch targets, and WCAG 2.2 AA verified contrast in both dark and light themes."
          actions={
            <>
              <Button
                variant="secondary"
                leftIcon={theme === 'dark' ? Sun : Moon}
                onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              >
                {theme === 'dark' ? 'Preview Light Theme' : 'Preview Dark Theme'}
              </Button>
            </>
          }
        />

        {/* 1. Palette & Contrast Verification */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2>1. Colour Palette & WCAG 2.2 Contrast ({theme === 'dark' ? 'Dark Default' : 'Light'})</h2>
          <p className="rz-prose" style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>
            One primary orange brand accent derived from Room Zero. Warm graphite neutrals replace cold navy and pure black; calm semantic tokens appear strictly for state clarity.
          </p>
          <div className="rz-grid-cards">
            {swatches.map((s) => (
              <div
                key={s.token}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: 12,
                  borderRadius: 'var(--r-md)',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 'var(--r-sm)',
                    background: s.hex,
                    border: '1px solid var(--border-strong)',
                    flexShrink: 0,
                  }}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="rz-mono" style={{ fontSize: 13, fontWeight: 600 }}>{s.hex}</span>
                    {s.contrast !== '—' && <Chip tone="success">{s.contrast}</Chip>}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>{s.role}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 2. Fluid Typography */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2>2. Self-Hosted Typography & Fluid Scale</h2>
          <Card>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>H1 Display · Plus Jakarta Sans · clamp(26px, 32px)</div>
                <h1>Weekly calisthenics & cognitive rhythm</h1>
              </div>
              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>H2 Section · clamp(21px, 24px)</div>
                <h2>Story dictation in French</h2>
              </div>
              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>H3 Card / Subsection · clamp(18px, 20px)</div>
                <h3>Upper body strength progression</h3>
              </div>
              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Body · Inter Variable · 16px / line-height 1.5</div>
                <p className="rz-prose" style={{ margin: '4px 0 0' }}>
                  All Igbo diacritics (Ịị, Ọọ, Ụụ, Ṅṅ) and French accents (é, è, ê, à, ç, œ) render clearly at body weight, while form inputs remain at 16px so mobile browsers never auto-zoom.
                </p>
              </div>
              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12, display: 'flex', flexWrap: 'wrap', gap: 20 }}>
                <div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Secondary · 14px</div>
                  <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>Day 2 of 4 · Variables & strings</div>
                </div>
                <div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Caption Minimum Floor · 12px</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Rest timer ends in 42 seconds</div>
                </div>
                <div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Tabular Numbers & Clocks Only · JetBrains Mono</div>
                  <div className="rz-mono" style={{ fontSize: 18, fontWeight: 600 }}>22:45:08 · 03:18 /km</div>
                </div>
              </div>
            </div>
          </Card>
        </section>

        {/* 3. Shared PressureMeter */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2>3. Shared PressureMeter (Baseline = 100%, Zero Glow)</h2>
          <SegmentedControl
            ariaLabel="Test pressure values"
            value={String(pressureSample)}
            onChange={(v) => setPressureSample(Number(v))}
            options={[
              { id: '85', label: '85% Looser' },
              { id: '100', label: '100% Baseline' },
              { id: '112', label: '112% Tighter' },
              { id: '175', label: '175% Peak' },
            ]}
          />
          <div className="rz-grid-2">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Compact Variant (Drills, Languages, Writing)</span>
              <PressureMeter variant="compact" pressurePct={pressureSample} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Full Variant (Dashboard, Stats)</span>
              <PressureMeter variant="full" pressurePct={pressureSample} />
            </div>
          </div>
        </section>

        {/* 4. Navigation, Tabs, Buttons & Stacked Banners */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h2>4. Navigation & Action Components (&ge; 44×44 px Targets)</h2>

          <Card>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>Scrollable Tabs with Edge Fade & Overflow Menu</div>
            <Tabs
              items={TAB_DEMO_ITEMS}
              activeId={activeTab}
              onChange={setActiveTab}
              overflowMenu
              ariaLabel="Body Forge tabs demo"
            />
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 10 }}>
              Active tab: <strong>{activeTab}</strong> (never clips labels at the viewport edge)
            </div>
          </Card>

          <Card>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Button Hierarchy & Interactive States</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <Button variant="primary" leftIcon={Check}>Primary action</Button>
              <Button variant="secondary" leftIcon={Plus}>Secondary</Button>
              <Button variant="tertiary">Tertiary link</Button>
              <Button variant="destructive" leftIcon={Trash2}>Remove</Button>
              <Button variant="primary" loading>Saving…</Button>
              <Button variant="secondary" disabled>Disabled</Button>
              <IconButton label="Filter items" icon={Search} />
            </div>
            <div style={{ marginTop: 16 }}>
              <SegmentedControl
                ariaLabel="Dictation mode switcher demo"
                value={segVal}
                onChange={setSegVal}
                options={[
                  { id: 'story', label: 'Story' },
                  { id: 'sentence', label: 'Sentence' },
                ]}
              />
            </div>
          </Card>

          <Banner
            tone="warning"
            title="Road awareness in Lagos"
            description="Run facing oncoming traffic when sidewalks end, carry ID, and favour closed estates like Lekki Phase 1 before dusk. On mobile, this action stacks cleanly below the heading."
            action={<Button variant="secondary">Got it</Button>}
          />
        </section>

        {/* 5. Form Controls, List Rows, Sheets, Empty & Skeleton States */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h2>5. Forms, Lists & State Patterns</h2>
          <div className="rz-grid-2">
            <Card>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <Input
                  id="ds-search"
                  label="Search exercises"
                  leftIcon={Search}
                  placeholder="Search all 69 exercises…"
                  value={inputVal}
                  onChange={(e) => setInputVal(e.target.value)}
                  error={showError ? 'Please enter at least 2 characters.' : ''}
                />
                <Select id="ds-sort" label="Sort order" defaultValue="step">
                  <option value="step">Progression order</option>
                  <option value="name">Name (A–Z)</option>
                  <option value="tier">Difficulty tier</option>
                </Select>
                <Textarea id="ds-notes" label="Session reflection" rows={2} placeholder="Log how joints or pacing felt…" />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <Button variant="secondary" onClick={() => setShowError((v) => !v)}>
                    {showError ? 'Clear error' : 'Trigger validation error'}
                  </Button>
                  <Button variant="secondary" onClick={() => setModalOpen(true)}>Open Modal</Button>
                  <Button variant="secondary" onClick={() => setSheetOpen(true)}>Open Bottom Sheet</Button>
                </div>
              </div>
            </Card>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <Card>
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Grouping Without Nested Cards</div>
                <ListRow
                  icon={Layers}
                  title="Stage 1: JavaScript Variables & Strings"
                  subtitle="Day 2 of 4 · Next lesson ready"
                  trailing={<Chip tone="accent">Active</Chip>}
                  onClick={() => {}}
                />
                <ListRow
                  icon={Dumbbell}
                  title="Upper Body Push & Pull"
                  subtitle="6 exercises · ~28 min remaining"
                  trailing={<span className="rz-num" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>4/6 sets</span>}
                  onClick={() => {}}
                />
                <ListRow
                  icon={Languages}
                  title="Igbo Tonal Shadowing"
                  subtitle="12 phrases due for review today"
                  trailing={<Chip tone="success">Ready</Chip>}
                  onClick={() => {}}
                  style={{ borderBottom: 'none' }}
                />
              </Card>

              <Toast tone="success" message="Workout logged and weekly split updated." />
            </div>
          </div>

          <div className="rz-grid-cards">
            <EmptyState
              title="No missed words due"
              description="Words you miss in French spelling or writing queue here automatically for spaced review."
              actionLabel="Start practice round"
              onAction={() => {}}
            />
            <Card>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>Loading skeleton</div>
                <Skeleton width="60%" height={20} />
                <Skeleton width="100%" height={14} />
                <Skeleton width="85%" height={14} />
              </div>
            </Card>
            <ErrorState
              description="Couldn't reach the routing server. Check your connection or pin a start point directly."
              onRetry={() => {}}
            />
          </div>
        </section>

        {/* 6. Microcopy Simplification Table (Stacked cards on mobile <640px, table on >=640px) */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2>6. Proposed Microcopy Changes (For Approval)</h2>
          <div className="rz-mobile-only">
            {MICROCOPY_CHANGES.map((row) => (
              <Card key={`mob-${row.id}`} padding={14}>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent-text)', marginBottom: 6 }}>
                  {row.location}
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 4 }}>
                  <strong style={{ color: 'var(--text-secondary)' }}>Before:</strong> {row.before}
                </div>
                <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-primary)' }}>
                  <strong>After:</strong> {row.after}
                </div>
              </Card>
            ))}
          </div>
          <Card padding={0} className="rz-desktop-only-block">
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 14 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-strong)', background: 'var(--bg-elevated)' }}>
                  <th style={{ padding: '12px 14px', fontWeight: 600 }}>Area</th>
                  <th style={{ padding: '12px 14px', fontWeight: 600 }}>Current Text</th>
                  <th style={{ padding: '12px 14px', fontWeight: 600 }}>Proposed Text</th>
                </tr>
              </thead>
              <tbody>
                {MICROCOPY_CHANGES.map((row) => (
                  <tr key={row.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '12px 14px', color: 'var(--text-secondary)', fontWeight: 500 }}>
                      {row.location}
                    </td>
                    <td style={{ padding: '12px 14px', color: 'var(--text-muted)' }}>{row.before}</td>
                    <td style={{ padding: '12px 14px', color: 'var(--text-primary)', fontWeight: 500 }}>
                      {row.after}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </section>
      </div>

      <Modal
        open={modalOpen}
        title="Schedule event"
        subtitle="Creates a calendar reminder aligned to Lagos local time."
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => setModalOpen(false)}>Save event</Button>
          </>
        }
      >
        <Input id="modal-evt-title" label="Event title" defaultValue="Arrays & loops practice check" />
      </Modal>

      <BottomSheet
        open={sheetOpen}
        title="Route planner"
        subtitle="Choose a closed street loop distance in Lekki Phase 1."
        onClose={() => setSheetOpen(false)}
        footer={<Button variant="primary" fullWidth onClick={() => setSheetOpen(false)}>Apply route settings</Button>}
      >
        <SegmentedControl
          ariaLabel="Distance selector"
          value="3"
          onChange={() => {}}
          options={[
            { id: '1', label: '1 km' },
            { id: '3', label: '3 km' },
            { id: '5', label: '5 km' },
            { id: '10', label: '10 km' },
          ]}
        />
      </BottomSheet>
    </AppShellPreview>
  );
}
