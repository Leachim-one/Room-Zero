import React, { useState } from 'react';
import {
  Button,
  PageHeader,
  Tabs,
  SegmentedControl,
  Card,
  ListRow,
  Chip,
  Banner,
  Input,
  Select,
  Modal,
} from '../components/ui';
import { MOCK_EXERCISES } from '../mockData';
import {
  Calendar,
  Dumbbell,
  BookOpen,
  Activity,
  TrendingUp,
  Award,
  Flame,
  Heart,
  Search,
  Volume2,
  SkipForward,
  CheckCircle2,
  GitBranch,
  History,
  Compass,
  Plus,
  Minus,
} from 'lucide-react';

const BF_TABS = [
  { id: 'weekly', label: 'Weekly Split', icon: Calendar },
  { id: 'workout', label: 'Workout Chamber', icon: Dumbbell },
  { id: 'catalogue', label: 'Catalogue', icon: BookOpen },
  { id: 'cardio', label: 'Cardio', icon: Activity },
  { id: 'prs', label: 'PRs & Volume', icon: TrendingUp },
  { id: 'profile', label: 'Profile & Goals', icon: Award },
  { id: 'fuel', label: 'Fuel & Macros', icon: Flame },
  { id: 'wellbeing', label: 'Wellbeing', icon: Heart },
];

/** Neutral-toned SVG anatomical exercise frame (replaces stark white box on dark cards in O3) */
function AnatomicalThumb({ pose = 'wall_pushup', height = 132 }) {
  return (
    <div
      style={{
        width: '100%',
        height,
        borderRadius: 'var(--r-md)',
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-subtle)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <svg viewBox="0 0 240 120" width="100%" height="100%" aria-hidden="true">
        {/* Floor / Wall subtle reference */}
        <line x1="20" y1="102" x2="220" y2="102" stroke="var(--border-strong)" strokeWidth="2" />
        {pose === 'wall_pushup' ? (
          <>
            <line x1="184" y1="18" x2="184" y2="102" stroke="var(--border-strong)" strokeWidth="3" />
            <circle cx="136" cy="34" r="9" fill="var(--text-secondary)" />
            <line x1="136" y1="44" x2="112" y2="74" stroke="var(--text-primary)" strokeWidth="6" strokeLinecap="round" />
            <line x1="112" y1="74" x2="96" y2="100" stroke="var(--text-secondary)" strokeWidth="5" strokeLinecap="round" />
            <line x1="132" y1="48" x2="182" y2="54" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" />
          </>
        ) : pose === 'squat' ? (
          <>
            <rect x="44" y="76" width="38" height="26" rx="4" fill="var(--border-strong)" />
            <circle cx="142" cy="26" r="9" fill="var(--text-secondary)" />
            <line x1="142" y1="36" x2="132" y2="66" stroke="var(--text-primary)" strokeWidth="6" strokeLinecap="round" />
            <line x1="132" y1="66" x2="152" y2="100" stroke="var(--accent)" strokeWidth="5.5" strokeLinecap="round" />
            <line x1="132" y1="66" x2="66" y2="76" stroke="var(--text-secondary)" strokeWidth="5" strokeLinecap="round" />
          </>
        ) : pose === 'row' ? (
          <>
            <line x1="78" y1="42" x2="178" y2="42" stroke="var(--border-strong)" strokeWidth="4" />
            <circle cx="88" cy="60" r="9" fill="var(--text-secondary)" />
            <line x1="96" y1="64" x2="146" y2="84" stroke="var(--accent)" strokeWidth="6" strokeLinecap="round" />
            <line x1="146" y1="84" x2="188" y2="100" stroke="var(--text-secondary)" strokeWidth="5" strokeLinecap="round" />
            <line x1="108" y1="66" x2="116" y2="44" stroke="var(--text-primary)" strokeWidth="4.5" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="164" cy="56" r="9" fill="var(--text-secondary)" />
            <line x1="156" y1="62" x2="98" y2="86" stroke="var(--text-primary)" strokeWidth="6" strokeLinecap="round" />
            <line x1="98" y1="86" x2="54" y2="98" stroke="var(--text-secondary)" strokeWidth="5" strokeLinecap="round" />
            <line x1="152" y1="64" x2="164" y2="100" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" />
          </>
        )}
      </svg>
    </div>
  );
}

export function PreviewBodyForge({
  tab = 'weekly',
  workoutState = 'active', // 'setup' | 'active' | 'rest' | 'summary'
  skillView = 'ladders', // 'ladders' | 'tree'
  openCheckIn = false,
}) {
  const [activeTab, setActiveTab] = useState(tab);
  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState('all');
  const [checkInModalOpen, setCheckInModalOpen] = useState(openCheckIn);
  const [reps, setReps] = useState(10);

  if (tab === 'skills') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Stacked PageHeader fixes O2 squeezing on narrow screens & removes DAG/Ledger jargon */}
        <PageHeader
          backLabel="Back to Body Forge"
          onBack={() => {}}
          title="Movement progressions"
          subtitle="Level 1 · Novice · 860 rating · Verified workouts unlock the next leverage rung."
          metaRow={<Chip tone="accent">0 verified sessions</Chip>}
        />

        <Tabs
          ariaLabel="Skill progression views"
          activeId={skillView}
          onChange={() => {}}
          items={[
            { id: 'ladders', label: 'Pattern ladders', icon: Dumbbell },
            { id: 'tree', label: 'Skill tree', icon: GitBranch },
            { id: 'ledger', label: 'XP history (0)', icon: History },
            { id: 'calibrate', label: 'Placement check', icon: Compass },
          ]}
        />

        {skillView === 'ladders' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="rz-tabs-scroller" style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
              {['All patterns', 'Horizontal Push (1/8)', 'Vertical Push (1/5)', 'Horizontal Pull (1/4)', 'Squat & Single-Leg'].map((lbl, idx) => (
                <Chip key={lbl} interactive active={idx === 0} onClick={() => {}}>
                  {lbl}
                </Chip>
              ))}
            </div>

            <Card padding={16}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <h2 style={{ fontSize: 18 }}>Horizontal Push</h2>
                <Chip tone="accent">Rung 1 of 8</Chip>
              </div>
              <p style={{ margin: '0 0 12px', fontSize: 14, color: 'var(--text-secondary)' }}>
                Pectoral, anterior deltoid, and triceps pressing mechanics.
              </p>
              <ListRow title="1. Wall Push-Up" subtitle="Current rung · Target 3 × 15 reps" trailing={<Chip tone="accent">Active</Chip>} />
              <ListRow title="2. Incline Push-Up" subtitle="Unlocks after Wall Push-Up" trailing={<Chip tone="neutral">Next</Chip>} />
              <ListRow title="3. Knee Push-Up" subtitle="Locked until Rung 2 mastered" style={{ borderBottom: 'none' }} />
            </Card>
          </div>
        ) : (
          <Card padding={16}>
            <h2 style={{ fontSize: 18, marginBottom: 8 }}>Progression map</h2>
            <p style={{ margin: '0 0 14px', fontSize: 14, color: 'var(--text-secondary)' }}>
              Tap any rung to see prerequisite strength milestones and form standards.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <Card elevated padding={14}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>Rung 1 · Wall Push-Up</strong>
                  <Chip tone="accent">Current</Chip>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>3 × 15 reps mastery target</div>
              </Card>
              <div style={{ alignSelf: 'center', width: 2, height: 18, background: 'var(--border-strong)' }} />
              <Card padding={14}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Rung 2 · Incline Push-Up</span>
                  <Chip tone="neutral">Locked</Chip>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>Requires Rung 1 complete</div>
              </Card>
            </div>
          </Card>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <PageHeader
        eyebrow="Body Forge"
        title="Calisthenics & Conditioning"
        subtitle="Bodyweight progressions calibrated cleanly around recovery and your weekly schedule."
        actions={
          <>
            <Button variant="primary" leftIcon={Heart} onClick={() => setCheckInModalOpen(true)}>
              Daily check-in
            </Button>
            <Button variant="secondary">Need an easier day?</Button>
          </>
        }
      />

      {/* Scrollable Tabs with edge fades + More overflow (fixes O1 cut-off tab strip) */}
      <Tabs items={BF_TABS} activeId={activeTab} onChange={setActiveTab} overflowMenu ariaLabel="Body Forge sections" />

      {/* ── WEEKLY SPLIT ── */}
      {activeTab === 'weekly' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card padding={16}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>Level 1 · Novice</div>
                <h2 style={{ fontSize: 20, marginTop: 2 }}>Today: Upper Body Push & Pull</h2>
              </div>
              <Button variant="primary">Start guided workout</Button>
            </div>
            <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 14, color: 'var(--text-secondary)' }}>Movement progressions & ladders</span>
              <Button variant="secondary" size="sm">Open skill tree</Button>
            </div>
          </Card>

          <Card padding={16}>
            <h3 style={{ fontSize: 17, marginBottom: 4 }}>Weekly schedule</h3>
            <ListRow title="Monday · Upper Push & Core" subtitle="6 exercises · Completed" trailing={<Chip tone="success">Done</Chip>} />
            <ListRow title="Thursday · Upper Pull & Shoulders" subtitle="6 exercises · ~30 min" trailing={<Chip tone="accent">Today</Chip>} />
            <ListRow title="Saturday · Legs & Conditioning" subtitle="Bulgarian Split Squat + 3 km run" trailing={<Chip tone="neutral">Planned</Chip>} style={{ borderBottom: 'none' }} />
          </Card>

          <Banner
            tone="info"
            title="Form & recovery notes"
            description="Keep ribs stacked on push-ups and stop 1–2 reps shy of form breakdown."
            action={<Button variant="secondary">View movement guide</Button>}
          />
        </div>
      )}

      {/* ── WORKOUT CHAMBER STATES (Preserves hands-free flow) ── */}
      {activeTab === 'workout' && (
        <Card padding={20}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 520, margin: '0 auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Chip tone={workoutState === 'rest' ? 'warning' : workoutState === 'summary' ? 'success' : 'accent'}>
                {workoutState === 'setup'
                  ? 'Ready to begin'
                  : workoutState === 'rest'
                  ? 'Rest timer'
                  : workoutState === 'summary'
                  ? 'Workout summary'
                  : 'Hands-free · Active set'}
              </Chip>
              <Button variant="tertiary" size="sm" leftIcon={Volume2}>Voice on</Button>
            </div>

            {workoutState === 'summary' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <h2 style={{ fontSize: 22 }}>Workout logged</h2>
                <p style={{ margin: 0, fontSize: 15, color: 'var(--text-secondary)' }}>
                  18 working sets completed in 28:14. Recovery load remains balanced.
                </p>
                <div className="rz-grid-4">
                  <Card elevated padding={12}><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Duration</div><strong className="rz-mono">28:14</strong></Card>
                  <Card elevated padding={12}><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Total reps</div><strong className="rz-num">146</strong></Card>
                </div>
                <Button variant="primary" fullWidth>Back to Weekly Split</Button>
              </div>
            ) : (
              <>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Exercise 2 of 6 · Set 2 of 3</div>
                  <h2 style={{ fontSize: 22, marginTop: 4 }}>Incline Push-Up (Bench)</h2>
                </div>

                <AnatomicalThumb pose="incline_pushup" height={170} />

                {workoutState === 'rest' ? (
                  <div style={{ textAlign: 'center', padding: 16, borderRadius: 'var(--r-md)', background: 'var(--bg-elevated)' }}>
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Next set starts in</div>
                    <div className="rz-mono" style={{ fontSize: 36, fontWeight: 700, marginTop: 4 }}>00:48</div>
                  </div>
                ) : workoutState === 'setup' ? (
                  <div style={{ padding: 14, borderRadius: 'var(--r-md)', background: 'var(--bg-elevated)', fontSize: 14, color: 'var(--text-secondary)' }}>
                    Hands-free audio cues will announce each rep cadence (2-1-2-0) and transition into 60s rest automatically.
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
                    <Button variant="secondary" leftIcon={Minus} aria-label="Decrease reps" onClick={() => setReps((r) => Math.max(1, r - 1))} />
                    <div style={{ textAlign: 'center', minWidth: 80 }}>
                      <div className="rz-mono" style={{ fontSize: 30, fontWeight: 700 }}>{reps}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>target reps</div>
                    </div>
                    <Button variant="secondary" leftIcon={Plus} aria-label="Increase reps" onClick={() => setReps((r) => r + 1)} />
                  </div>
                )}

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {workoutState === 'rest' ? (
                    <Button variant="primary" fullWidth leftIcon={SkipForward}>Skip rest</Button>
                  ) : workoutState === 'setup' ? (
                    <Button variant="primary" fullWidth>Start hands-free session</Button>
                  ) : (
                    <Button variant="primary" fullWidth leftIcon={CheckCircle2}>Log set</Button>
                  )}
                </div>
              </>
            )}
          </div>
        </Card>
      )}

      {/* ── CATALOGUE GRID (Fixes O3: untruncated placeholder, equal filter selects, warm preview thumbs) ── */}
      {activeTab === 'catalogue' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card padding={16}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <h2 style={{ fontSize: 20 }}>Exercise movement catalogue</h2>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>69 bodyweight movements</div>
              </div>

              {/* Clean grid row so search + 3 selects fill cleanly without truncation (O3!) */}
              <div className="rz-grid-filter-controls">
                <Input
                  id="cat-search"
                  aria-label="Search all 69 exercises"
                  leftIcon={Search}
                  placeholder="Search all 69 exercises…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <Select aria-label="Sort exercises" defaultValue="step">
                  <option value="step">Sort: Step order</option>
                  <option value="name">Sort: Name (A–Z)</option>
                  <option value="tier">Sort: Tier</option>
                </Select>
                <Select aria-label="Group exercises" defaultValue="flat">
                  <option value="flat">Group: Flat grid</option>
                  <option value="muscle">Group: Muscle</option>
                  <option value="tier">Group: Tier</option>
                </Select>
                <Select aria-label="Items per page" defaultValue="12">
                  <option value="12">12 per page</option>
                  <option value="24">24 per page</option>
                  <option value="0">Show all</option>
                </Select>
              </div>

              <div className="rz-tabs-scroller" style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
                {['all', 'chest', 'shoulders', 'back', 'legs', 'core'].map((m) => (
                  <Chip key={m} interactive active={muscleFilter === m} onClick={() => setMuscleFilter(m)}>
                    {m === 'all' ? 'All muscles' : m[0].toUpperCase() + m.slice(1)}
                  </Chip>
                ))}
              </div>
            </div>
          </Card>

          <div className="rz-grid-cards">
            {MOCK_EXERCISES.map((ex) => (
              <Card key={ex.key} padding={16}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <AnatomicalThumb pose={ex.pose} height={140} />
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <Chip tone="neutral">{ex.muscle}</Chip>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{ex.tempo}</span>
                    </div>
                    <h3 style={{ fontSize: 17, marginTop: 8 }}>{ex.name}</h3>
                    <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      {ex.summary}
                    </p>
                  </div>
                  <Button variant="secondary" fullWidth>Inspect movement</Button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* ── CATALOGUE EXERCISE DETAIL ── */}
      {activeTab === 'catalogue-detail' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <PageHeader backLabel="Back to catalogue" onBack={() => {}} title={MOCK_EXERCISES[0].name} subtitle={MOCK_EXERCISES[0].tier} />
          <AnatomicalThumb pose={MOCK_EXERCISES[0].pose} height={210} />
          <Card padding={16}>
            <h3 style={{ fontSize: 17, marginBottom: 10 }}>Execution steps</h3>
            {MOCK_EXERCISES[0].steps.map((s, idx) => (
              <ListRow key={idx} title={`${idx + 1}. ${s}`} style={idx === MOCK_EXERCISES[0].steps.length - 1 ? { borderBottom: 'none' } : undefined} />
            ))}
          </Card>
        </div>
      )}

      {/* ── PRs & VOLUME ── */}
      {activeTab === 'prs' && (
        <Card padding={16}>
          <h2 style={{ fontSize: 19, marginBottom: 8 }}>Personal records & weekly volume</h2>
          <ListRow title="Incline Push-Up" subtitle="Best single set" trailing={<span className="rz-num" style={{ fontWeight: 700 }}>14 reps</span>} />
          <ListRow title="Table Inverted Row" subtitle="Best single set" trailing={<span className="rz-num" style={{ fontWeight: 700 }}>10 reps</span>} />
          <ListRow title="Hollow Body Hold" subtitle="Best clean hold" trailing={<span className="rz-num" style={{ fontWeight: 700 }}>34 sec</span>} style={{ borderBottom: 'none' }} />
        </Card>
      )}

      {/* ── PROFILE & GOALS ── */}
      {activeTab === 'profile' && (
        <Card padding={16}>
          <h2 style={{ fontSize: 19, marginBottom: 12 }}>Athlete profile & goals</h2>
          <div className="rz-grid-2">
            <Input id="prof-weight" label="Current weight (kg)" defaultValue="72.4" />
            <Select id="prof-goal" label="Primary focus" defaultValue="strength">
              <option value="strength">Lean strength & calisthenics mastery</option>
              <option value="endurance">Road work & recovery</option>
            </Select>
          </div>
          <div style={{ marginTop: 14 }}>
            <Button variant="primary">Save profile</Button>
          </div>
        </Card>
      )}

      {/* ── FUEL & MACROS ── */}
      {activeTab === 'fuel' && (
        <Card padding={16}>
          <h2 style={{ fontSize: 19, marginBottom: 8 }}>Daily nutrition & Nigerian staples</h2>
          <ListRow title="Target protein" subtitle="118 g logged of 145 g daily goal" trailing={<Chip tone="success">81%</Chip>} />
          <ListRow title="Ofada rice + grilled fish + Efo" subtitle="High protein · Minimal frying" trailing={<Chip tone="success">Grade A</Chip>} />
          <ListRow title="Water intake" subtitle="2.0 L of 2.5 L target" trailing={<Chip tone="neutral">+250 ml</Chip>} style={{ borderBottom: 'none' }} />
        </Card>
      )}

      {/* ── WELLBEING & CHECK-IN MODAL ── */}
      {activeTab === 'wellbeing' && (
        <Card padding={16}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <h2 style={{ fontSize: 19 }}>Wellbeing & recovery</h2>
            <Button variant="primary" size="sm" onClick={() => setCheckInModalOpen(true)}>Update check-in</Button>
          </div>
          <ListRow title="Sleep duration" subtitle="Last night" trailing={<span className="rz-num" style={{ fontWeight: 600 }}>7.5 hrs</span>} />
          <ListRow title="Energy rating" subtitle="Morning self-check" trailing={<span className="rz-num" style={{ fontWeight: 600 }}>4 / 5</span>} />
          <ListRow title="Muscle soreness" subtitle="Joints and shoulders clear" trailing={<Chip tone="success">3 / 10</Chip>} style={{ borderBottom: 'none' }} />
        </Card>
      )}

      <Modal
        open={checkInModalOpen}
        title="Daily check-in"
        subtitle="Volume adjusts downward automatically when sleep is below 7 hours or soreness is elevated."
        onClose={() => setCheckInModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCheckInModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => setCheckInModalOpen(false)}>Save check-in</Button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Input id="ci-sleep" label="Hours slept last night" defaultValue="7.5" />
          <Select id="ci-energy" label="Energy today" defaultValue="4">
            <option value="5">5 — Fresh & ready</option>
            <option value="4">4 — Steady</option>
            <option value="3">3 — Mildly tired</option>
            <option value="2">2 — Low energy (ease volume)</option>
          </Select>
        </div>
      </Modal>
    </div>
  );
}
