import React, { useState } from 'react';
import {
  Button,
  IconButton,
  PageHeader,
  SegmentedControl,
  Card,
  ListRow,
  Chip,
  Banner,
  BottomSheet,
} from '../components/ui';
import { MOCK_CARDIO } from '../mockData';
import {
  Crosshair,
  Compass,
  Plus,
  Minus,
  Maximize2,
  Minimize2,
  Play,
  Pause,
  Square,
  Navigation,
  RefreshCw,
} from 'lucide-react';

/**
 * Clean non-overlapping Cardio & GPS Vector Map Preview (fixes O4 and O5):
 * - Single compact top GPS status strip ABOVE map (zero floating overlap with distance/scrubber/attribution)
 * - Route polyline bounded comfortably inside overlay-safe margins so right controls never cover S/F marker
 * - Bottom Sheet / docked route card holds mode, distance, scrubber, and Start Run CTA
 * - Attribution rests unobstructed at bottom-right
 * - Stacked Road Awareness banner never squeezes title onto 5 lines
 */
export function PreviewCardio({ modeState = 'idle' }) {
  // modeState: 'idle' | 'locking-gps' | 'running' | 'fullscreen'
  const [routeMode, setRouteMode] = useState('loop');
  const [distKm, setDistKm] = useState('3');
  const [scrubPct, setScrubPct] = useState(38);
  const [safetyVisible, setSafetyVisible] = useState(modeState === 'idle');
  const [sheetExpanded, setSheetExpanded] = useState(false);

  const isLocking = modeState === 'locking-gps';
  const isRunning = modeState === 'running';
  const isFull = modeState === 'fullscreen';

  const statusTone = isLocking ? 'var(--warning-tint)' : 'var(--bg-surface)';
  const statusBorder = isLocking ? 'var(--warning-border)' : 'var(--border-subtle)';
  const statusDot = isLocking ? 'var(--warning)' : 'var(--success)';

  const renderVectorCanvas = (mapHeight) => (
    <div
      style={{
        borderRadius: isFull ? 0 : 'var(--r-lg)',
        border: isFull ? 'none' : '1px solid var(--border-subtle)',
        overflow: 'hidden',
        background: 'var(--bg-surface)',
      }}
    >
      {/* Dedicated Top GPS Status Strip — strictly separate from map overlays & attribution (O4 fix!) */}
      <div
        data-testid="cardio-clean-status-strip"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '10px 14px',
          background: statusTone,
          borderBottom: `1px solid ${statusBorder}`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <span style={{ width: 8, height: 8, borderRadius: 99, background: statusDot, flexShrink: 0 }} />
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
            {isLocking
              ? `Locking GPS · ${MOCK_CARDIO.gpsAccuracyLocking}`
              : isRunning
              ? `Tracking live · ±${MOCK_CARDIO.gpsAccuracyLocked}`
              : `GPS locked · ±${MOCK_CARDIO.gpsAccuracyLocked}`}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {isLocking && (
            <Button variant="secondary" size="sm" leftIcon={RefreshCw}>
              Retry GPS
            </Button>
          )}
          {isFull && (
            <Button variant="secondary" size="sm" leftIcon={Minimize2}>
              Exit full screen
            </Button>
          )}
        </div>
      </div>

      {/* Coarse / Approximate Signal helper stays in its own clean non-overlapping row */}
      {isLocking && (
        <div
          data-testid="cardio-clean-coarse-note"
          style={{
            padding: '8px 14px',
            background: 'var(--warning-tint)',
            borderBottom: '1px solid var(--warning-border)',
            fontSize: 13,
            color: 'var(--warning-text)',
          }}
        >
          Signal is approximate — move outdoors or tap the map to pin your exact start point.
        </div>
      )}

      {/* Map Canvas: Right controls sit in reserved 68px gutter; route sits comfortably inside padded bounds */}
      <div style={{ position: 'relative', width: '100%', height: mapHeight, background: 'var(--bg-inset)' }}>
        <svg viewBox="0 0 360 360" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" aria-label="Lekki Phase 1 pedestrian street map">
          {/* Calm muted vector blocks & street grid */}
          <rect width="360" height="360" fill="var(--bg-inset)" />
          <path d="M0 95 H360 M0 175 H360 M0 255 H360 M70 0 V360 M155 0 V360 M245 0 V360" stroke="var(--border-subtle)" strokeWidth="2.5" />
          <path d="M0 175 H300" stroke="var(--border-strong)" strokeWidth="5" opacity="0.45" />
          <path d="M155 20 V340" stroke="var(--border-strong)" strokeWidth="4.5" opacity="0.45" />

          {/* Padded route polyline cleanly clear of right-hand controls (x <= 255) & bottom attribution */}
          <path
            d="M 76 232 L 94 128 L 176 92 L 242 152 L 222 238 L 138 258 Z"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {isRunning && (
            <path
              d="M 76 232 L 94 128 L 176 92"
              fill="none"
              stroke="var(--success)"
              strokeWidth="5.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* Clean Start / Finish pin kept inside left-padded region */}
          <circle cx="76" cy="232" r="11" fill="var(--accent)" stroke="var(--bg-surface)" strokeWidth="2.5" />
          <text x="76" y="236" textAnchor="middle" fill="var(--accent-ink)" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">
            S/F
          </text>

          {/* Offset Km pointers (clear of polyline) */}
          <rect x="150" y="64" width="38" height="20" rx="10" fill="var(--bg-surface)" stroke="var(--accent)" strokeWidth="1.5" />
          <text x="169" y="77" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontWeight="600" fontFamily="sans-serif">
            1 km
          </text>

          <rect x="196" y="246" width="38" height="20" rx="10" fill="var(--bg-surface)" stroke="var(--accent)" strokeWidth="1.5" />
          <text x="215" y="259" textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontWeight="600" fontFamily="sans-serif">
            2 km
          </text>

          {/* GPS User Position Puck */}
          {isLocking && <circle cx="76" cy="232" r="24" fill="var(--warning)" opacity="0.18" />}
          <circle cx={isRunning ? '176' : '76'} cy={isRunning ? '92' : '232'} r="6" fill="var(--info)" stroke="var(--bg-surface)" strokeWidth="2" />
        </svg>

        {/* Padded Right Controls (>=44x44px hit areas, zero route occlusion) */}
        <div
          data-testid="cardio-map-controls"
          style={{
            position: 'absolute',
            top: 12,
            right: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            zIndex: 'var(--z-map-ui)',
          }}
        >
          <IconButton label="Recenter map" icon={Crosshair} />
          <IconButton label="Reset north" icon={Compass} />
          <IconButton label="Zoom in" icon={Plus} />
          <IconButton label="Zoom out" icon={Minus} />
          {!isFull && <IconButton label="Full screen map" icon={Maximize2} />}
        </div>

        {/* Always-visible unobstructed attribution pill */}
        <div
          data-testid="cardio-clean-attribution"
          style={{
            position: 'absolute',
            bottom: 8,
            right: 12,
            padding: '4px 8px',
            borderRadius: 'var(--r-sm)',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            fontSize: 12,
            color: 'var(--text-secondary)',
            zIndex: 'var(--z-map-ui)',
          }}
        >
          © OpenFreeMap · OSM
        </div>
      </div>
    </div>
  );

  if (isFull) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--bg-canvas)',
        }}
      >
        <div style={{ flex: 1 }}>{renderVectorCanvas('calc(100dvh - 150px)')}</div>
        <div
          style={{
            padding: '12px 16px calc(12px + var(--safe-bottom))',
            background: 'var(--bg-surface)',
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', gap: 16 }}>
            <div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Distance</div>
              <div className="rz-mono" style={{ fontSize: 20, fontWeight: 700 }}>{MOCK_CARDIO.coveredKm} km</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Pace</div>
              <div className="rz-mono" style={{ fontSize: 20, fontWeight: 700 }}>{MOCK_CARDIO.paceText}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Time</div>
              <div className="rz-mono" style={{ fontSize: 20, fontWeight: 700 }}>{MOCK_CARDIO.elapsedText}</div>
            </div>
          </div>
          <Button variant="secondary" leftIcon={Pause}>Pause</Button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHeader
        eyebrow="Outdoor Cardio"
        title="Road work & route planner"
        subtitle={MOCK_CARDIO.locationLabel}
        actions={
          <Button variant="secondary" size="sm" onClick={() => setSafetyVisible((v) => !v)}>
            {safetyVisible ? 'Hide safety tips' : 'Road awareness'}
          </Button>
        }
      />

      {/* Stacked Road Awareness Card (fixes O5 5-line title wrap & // uppercase jargon) */}
      {safetyVisible && (
        <Banner
          tone="warning"
          title="Road awareness in Lagos"
          description="Run facing oncoming traffic when sidewalks end, carry ID, and prefer quiet closed circuits like Lekki Phase 1 before dusk."
          action={
            <Button variant="secondary" onClick={() => setSafetyVisible(false)}>
              Got it
            </Button>
          }
        />
      )}

      <div className="rz-split-map" style={{ display: 'grid', gap: 16 }}>
        {renderVectorCanvas(340)}

        {/* Docked Route / Live Telemetry Panel (replaces cluttered map HUDs!) */}
        <Card padding={16}>
          {isRunning ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Chip tone="success">Live run active</Chip>
                <span className="rz-num" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Goal 3.00 km</span>
              </div>
              <div className="rz-grid-4">
                <Card elevated padding={12}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Distance</div>
                  <div className="rz-mono" style={{ fontSize: 22, fontWeight: 700 }}>{MOCK_CARDIO.coveredKm} km</div>
                </Card>
                <Card elevated padding={12}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Moving time</div>
                  <div className="rz-mono" style={{ fontSize: 22, fontWeight: 700 }}>{MOCK_CARDIO.elapsedText}</div>
                </Card>
                <Card elevated padding={12}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Pace</div>
                  <div className="rz-mono" style={{ fontSize: 20, fontWeight: 700 }}>{MOCK_CARDIO.paceText}</div>
                </Card>
                <Card elevated padding={12}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Last split</div>
                  <div className="rz-mono" style={{ fontSize: 20, fontWeight: 700 }}>5:21 /km</div>
                </Card>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <Button variant="secondary" leftIcon={Pause}>Pause</Button>
                <Button variant="destructive" leftIcon={Square}>Finish</Button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                <div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Active route</div>
                  <h2 style={{ fontSize: 20 }}>{MOCK_CARDIO.routeName}</h2>
                </div>
                <div className="rz-num" style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 18, fontWeight: 700 }}>{MOCK_CARDIO.distanceKm}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>~{MOCK_CARDIO.estMinutes} min</div>
                </div>
              </div>

              {/* Dedicated non-overlapping route scrub slider */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  <span>Preview distance along route</span>
                  <span className="rz-mono">{((3.02 * scrubPct) / 100).toFixed(2)} / 3.02 km</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={scrubPct}
                  onChange={(e) => setScrubPct(Number(e.target.value))}
                  aria-label="Inspect distance along route"
                  style={{ width: '100%', minHeight: 44 }}
                />
              </div>

              <SegmentedControl
                ariaLabel="Route mode"
                value={routeMode}
                onChange={setRouteMode}
                options={[
                  { id: 'loop', label: 'Loop' },
                  { id: 'outback', label: 'Out & back' },
                  { id: 'free', label: 'Free run' },
                ]}
              />

              <SegmentedControl
                ariaLabel="Target distance"
                value={distKm}
                onChange={setDistKm}
                options={[
                  { id: '1', label: '1 km' },
                  { id: '3', label: '3 km' },
                  { id: '5', label: '5 km' },
                  { id: '10', label: '10 km' },
                ]}
              />

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <Button variant="primary" fullWidth leftIcon={Play}>
                  Start run
                </Button>
                <Button variant="secondary" fullWidth leftIcon={Navigation} onClick={() => setSheetExpanded(true)}>
                  Saved routes & run history
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>

      <BottomSheet
        open={sheetExpanded}
        title="Saved routes & recent runs"
        onClose={() => setSheetExpanded(false)}
      >
        <div>
          {MOCK_CARDIO.history.map((h, i) => (
            <ListRow
              key={h.date}
              title={`${h.route} · ${h.dist}`}
              subtitle={`${h.date} · ${h.time}`}
              trailing={<span className="rz-mono" style={{ fontSize: 13 }}>{h.pace}</span>}
              style={i === MOCK_CARDIO.history.length - 1 ? { borderBottom: 'none' } : undefined}
            />
          ))}
        </div>
      </BottomSheet>
    </div>
  );
}
