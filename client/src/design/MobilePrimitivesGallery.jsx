import React, { useState } from 'react';
import {
  AnswerPad,
  BottomSheet,
  Button,
  Card,
  CardRowTable,
  EmptyState,
  ErrorState,
  ExpandableText,
  ListRow,
  ProgressBar,
  PullToRefresh,
  SafeArea,
  SegmentedTabs,
  Skeleton,
  StatusBadge,
  Stepper,
  StickyActionBar,
} from '../components/mobile';

const SAMPLE_TABS = [
  { id: 'play', label: 'Play' },
  { id: 'masters', label: 'Masters' },
  { id: 'puzzles', label: 'Puzzles' },
  { id: 'learn', label: 'Learn (43)' },
  { id: 'style', label: 'My Style' },
  { id: 'history', label: 'History' },
  { id: 'leaks', label: 'Your Leaks' },
];

export default function MobilePrimitivesGallery() {
  const [tab, setTab] = useState('play');
  const [reps, setReps] = useState(12);
  const [padVal, setPadVal] = useState('42');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [themeDark, setThemeDark] = useState(true);

  const toggleTheme = () => {
    const next = !themeDark;
    setThemeDark(next);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', next);
    }
  };

  return (
    <SafeArea top bottom style={{ maxWidth: 680, margin: '0 auto', paddingBottom: 88 }}>
      <PullToRefresh onRefresh={() => {}}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, paddingTop: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div>
              <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: 'var(--text-primary)' }}>
                Mobile Primitives Gallery
              </h1>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
                Shared Studio & Mobile Standard v2
              </p>
            </div>
            <Button variant="secondary" onClick={toggleTheme} data-testid="gallery-theme-toggle">
              {themeDark ? 'Light Mode' : 'Dark Mode'}
            </Button>
          </div>

          <Card>
            <SegmentedTabs
              tabs={SAMPLE_TABS}
              activeId={tab}
              onChange={setTab}
              storageKey="gallery_demo"
            />
            <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <StatusBadge label="Balanced (45/100)" tone="success" />
              <StatusBadge label="Plateau" tone="warning" />
              <StatusBadge label="Offline Queue (2)" tone="info" />
            </div>
          </Card>

          <Card>
            <Stepper label="Reps Completed" value={reps} onChange={setReps} unit="reps" />
            <div style={{ marginTop: 12 }}>
              <ProgressBar label="Weekly Volume Quota" value={72} max={100} />
            </div>
          </Card>

          <Card>
            <ExpandableText
              text="Wall Push-Up progression note: Keep elbows tucked around 35 degrees and maintain scapular depression through the full eccentric phase without shrugging shoulders."
              previewLength={80}
            />
          </Card>

          <Card>
            <CardRowTable
              columns={[
                { key: 'result', label: 'Result' },
                { key: 'opponent', label: 'Opponent' },
                { key: 'elo', label: 'Elo' },
              ]}
              rows={[
                { id: '1', result: 'Loss', opponent: 'White Rook Bot', elo: '400' },
                { id: '2', result: 'Draw', opponent: 'Club Tactician', elo: '620' },
              ]}
            />
          </Card>

          <Card>
            <AnswerPad
              mode="numeric"
              value={padVal}
              onChange={setPadVal}
              onSubmit={() => {}}
            />
          </Card>

          <Card>
            <ListRow
              title="Open Sample Bottom Sheet"
              subtitle="Drag handle, backdrop close, safe-area inset"
              onClick={() => setSheetOpen(true)}
            />
          </Card>

          <Skeleton lines={2} />
          <ErrorState title="Network unreachable" message="Tap Retry to sync queued items." onRetry={() => {}} />
          <EmptyState title="No items yet" description="Create your first entry to see live telemetry." />
        </div>
      </PullToRefresh>

      <StickyActionBar>
        <Button fullWidth onClick={() => setSheetOpen(true)}>
          Open Bottom Sheet
        </Button>
      </StickyActionBar>

      <BottomSheet open={sheetOpen} title="Bottom Sheet Primitive" onClose={() => setSheetOpen(false)}>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>
          Safe-area padded sheet ready for filters, forms, and confirmation flows.
        </p>
      </BottomSheet>
    </SafeArea>
  );
}
