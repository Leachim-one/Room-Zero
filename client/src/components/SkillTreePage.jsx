import React, { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Compass,
  Dumbbell,
  ExternalLink,
  Flame,
  GitBranch,
  History,
  Info,
  Lock,
  Maximize2,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Unlock,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import { MOVEMENT_LADDERS as CLIENT_LADDERS } from '../config/movementLaddersClient';

const PATTERN_ACCENT = {
  horizontal_push: {
    pill: 'bg-[var(--accent-tint)] text-[var(--accent-text)] border-[var(--accent-border)]',
    stroke: '#C2410C',
  },
  vertical_push: {
    pill: 'bg-[var(--warning-tint)] text-[var(--warning-text)] border-[var(--warning-border)]',
    stroke: '#B45309',
  },
  horizontal_pull: {
    pill: 'bg-[var(--info-tint)] text-[var(--info-text)] border-[var(--info-border)]',
    stroke: '#1D4ED8',
  },
  vertical_pull: {
    pill: 'bg-[var(--info-tint)] text-[var(--info-text)] border-[var(--info-border)]',
    stroke: '#2563EB',
  },
  squat_single_leg: {
    pill: 'bg-[var(--success-tint)] text-[var(--success-text)] border-[var(--success-border)]',
    stroke: '#15803D',
  },
  hinge_glute: {
    pill: 'bg-[var(--success-tint)] text-[var(--success-text)] border-[var(--success-border)]',
    stroke: '#0F766E',
  },
  anterior_core: {
    pill: 'bg-[var(--danger-tint)] text-[var(--danger-text)] border-[var(--danger-border)]',
    stroke: '#B91C1C',
  },
};

function buildFallbackPatterns() {
  return Object.entries(CLIENT_LADDERS).map(([patternId, ladder]) => ({
    patternId,
    name: ladder.name,
    description: ladder.description || `${ladder.name} progressive leverage ladder`,
    currentLevel: 1,
    maxLevel: ladder.rungs.length,
    exerciseKey: ladder.rungs[0]?.exerciseKey,
    exerciseName: ladder.rungs[0]?.name,
    verifiedExposuresOnRung: 0,
    requiredExposures: 4,
    weeksOnRung: 0,
    requiredWeeks: 2,
    deloadActive: false,
    nodes: ladder.rungs.map((r, idx) => ({
      level: r.level,
      tier: r.tier,
      exerciseKey: r.exerciseKey,
      name: r.name,
      isIsometric: Boolean(r.isIsometric),
      isEliteTarget: Boolean(r.isEliteTarget),
      targetSets: r.targetSets || 3,
      entryTarget: r.isIsometric ? r.entryHoldSec : r.entryReps,
      masteryTarget: r.isIsometric ? r.masteryHoldSec : r.masteryReps,
      prerequisites: idx > 0 ? [ladder.rungs[idx - 1].exerciseKey] : [],
      unmetPrerequisites: idx > 0 ? [ladder.rungs[idx - 1].exerciseKey] : [],
      status: idx === 0 ? 'active' : 'locked',
    })),
  }));
}

function getStatusBadge(status) {
  switch (status) {
    case 'mastered':
      return {
        label: 'Mastered',
        cls: 'bg-[var(--success-tint)] text-[var(--success-text)] border-[var(--success-border)]',
        cardCls:
          'border-[var(--success-border)] bg-[var(--success-tint)] hover:border-[var(--success)] text-[var(--text-primary)]',
      };
    case 'active':
      return {
        label: 'Current rung',
        cls: 'bg-[var(--accent-tint)] text-[var(--accent-text)] border-[var(--accent-border)]',
        cardCls:
          'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--text-primary)]',
      };
    case 'ready':
      return {
        label: 'Available',
        cls: 'bg-[var(--info-tint)] text-[var(--info-text)] border-[var(--info-border)]',
        cardCls:
          'border-[var(--info-border)] bg-[var(--info-tint)] hover:border-[var(--info)] text-[var(--text-primary)]',
      };
    default:
      return {
        label: 'Locked',
        cls: 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
        cardCls:
          'border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--text-muted)]',
      };
  }
}

export function SkillTreePage({
  progressionData,
  isLoading,
  onCalibrate,
  onInspectExercise,
  onBack,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTabParam = searchParams.get('view') || 'ladders';
  const activeTab = ['ladders', 'tree', 'ledger', 'calibrate'].includes(activeTabParam)
    ? activeTabParam
    : 'ladders';
  const patternFilter = searchParams.get('pattern') || 'all';

  const setViewAndPattern = (nextView, nextPattern = patternFilter) => {
    const next = new URLSearchParams(searchParams);
    if (nextView) next.set('view', nextView);
    if (nextPattern && nextPattern !== 'all') {
      next.set('pattern', nextPattern);
    } else {
      next.delete('pattern');
    }
    setSearchParams(next, { replace: true });
  };

  // Interactive Tree Pan/Zoom state
  const [zoom, setZoom] = useState(0.88);
  const [pan, setPan] = useState({ x: 16, y: 12 });
  const [isDragging, setIsDragging] = useState(false);
  const dragOriginRef = useRef(null);
  const [selectedNodeKey, setSelectedNodeKey] = useState(null);

  // Placement calibration state
  const [pushupsMax, setPushupsMax] = useState(12);
  const [squatsMax, setSquatsMax] = useState(20);
  const [plankSec, setPlankSec] = useState(45);
  const [calibrating, setCalibrating] = useState(false);

  const ratingData = progressionData?.ratingData || {
    overallLevel: 1,
    tier: 'Novice Initiate',
    rating: 860,
    totalXp: 0,
    nextTierRating: 1000,
    progressPercent: 0,
    totalVerifiedSessions: 0,
    weeklyVolumeCapPct: 10,
  };

  const patterns = useMemo(() => {
    if (Array.isArray(progressionData?.patterns) && progressionData.patterns.length > 0) {
      return progressionData.patterns;
    }
    return buildFallbackPatterns();
  }, [progressionData]);

  const recentEvents = progressionData?.recentEvents || [];
  const calibration = progressionData?.calibration || {};

  // Build quick node lookup across all 7 patterns
  const nodeLookup = useMemo(() => {
    const map = new Map();
    patterns.forEach((p, rowIdx) => {
      (p.nodes || []).forEach((n, colIdx) => {
        map.set(n.exerciseKey, {
          ...n,
          patternId: p.patternId,
          patternName: p.name,
          rowIdx,
          colIdx,
        });
      });
    });
    return map;
  }, [patterns]);

  const visiblePatterns = useMemo(() => {
    if (patternFilter === 'all') return patterns;
    return patterns.filter((p) => p.patternId === patternFilter);
  }, [patterns, patternFilter]);

  const selectedNode = useMemo(() => {
    if (selectedNodeKey && nodeLookup.has(selectedNodeKey)) {
      return nodeLookup.get(selectedNodeKey);
    }
    const firstActive = visiblePatterns[0]?.nodes?.find((n) => n.status === 'active');
    return firstActive ? nodeLookup.get(firstActive.exerciseKey) : null;
  }, [selectedNodeKey, nodeLookup, visiblePatterns]);

  // SVG DAG geometry
  const LANE_HEIGHT = 114;
  const NODE_WIDTH = 172;
  const NODE_HEIGHT = 76;
  const COL_STEP = 208;
  const LEFT_OFFSET = 190;
  const TOP_OFFSET = 28;

  const maxCols = useMemo(
    () => Math.max(8, ...visiblePatterns.map((p) => (p.nodes || []).length)),
    [visiblePatterns]
  );
  const canvasWidth = LEFT_OFFSET + maxCols * COL_STEP + 60;
  const canvasHeight = TOP_OFFSET * 2 + visiblePatterns.length * LANE_HEIGHT;

  const dagPositions = useMemo(() => {
    const pos = new Map();
    visiblePatterns.forEach((p, rIdx) => {
      (p.nodes || []).forEach((node, cIdx) => {
        pos.set(node.exerciseKey, {
          x: LEFT_OFFSET + cIdx * COL_STEP,
          y: TOP_OFFSET + rIdx * LANE_HEIGHT + 16,
          patternId: p.patternId,
        });
      });
    });
    return pos;
  }, [visiblePatterns]);

  const dagEdges = useMemo(() => {
    const edges = [];
    visiblePatterns.forEach((p) => {
      const nodes = p.nodes || [];
      nodes.forEach((node, idx) => {
        const targetPos = dagPositions.get(node.exerciseKey);
        if (!targetPos) return;
        const explicitPrereqs =
          Array.isArray(node.prerequisites) && node.prerequisites.length > 0
            ? node.prerequisites
            : idx > 0
            ? [nodes[idx - 1].exerciseKey]
            : [];

        explicitPrereqs.forEach((rawPrereq) => {
          const prereqKey =
            typeof rawPrereq === 'string' ? rawPrereq : rawPrereq?.exerciseKey;
          if (!prereqKey) return;
          const srcPos = dagPositions.get(prereqKey);
          if (!srcPos) return;
          const isUnmet = (node.unmetPrerequisites || []).some(
            (u) => (typeof u === 'string' ? u : u?.exerciseKey) === prereqKey
          );
          edges.push({
            id: `${prereqKey}->${node.exerciseKey}`,
            srcPos,
            targetPos,
            isUnmet,
            crossPattern: srcPos.patternId !== targetPos.patternId,
            accent: PATTERN_ACCENT[p.patternId]?.stroke || '#ea580c',
          });
        });
      });
    });
    return edges;
  }, [visiblePatterns, dagPositions]);

  // Drag / Pan / Keyboard Handlers
  const handlePointerDown = (e) => {
    if (e.target.closest('button[data-node-card], button')) return;
    setIsDragging(true);
    dragOriginRef.current = {
      startX: e.clientX - pan.x,
      startY: e.clientY - pan.y,
    };
  };

  const handlePointerMove = (e) => {
    if (!isDragging || !dragOriginRef.current) return;
    setPan({
      x: e.clientX - dragOriginRef.current.startX,
      y: e.clientY - dragOriginRef.current.startY,
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragOriginRef.current = null;
  };

  const handleCanvasWheel = (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    setZoom((z) => Math.max(0.5, Math.min(1.85, Number((z + delta).toFixed(2)))));
  };

  const handleCanvasKeyDown = (e) => {
    const step = 36;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setPan((p) => ({ ...p, x: p.x + step }));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setPan((p) => ({ ...p, x: p.x - step }));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setPan((p) => ({ ...p, y: p.y + step }));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setPan((p) => ({ ...p, y: p.y - step }));
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      setZoom((z) => Math.min(1.85, Number((z + 0.15).toFixed(2))));
    } else if (e.key === '-') {
      e.preventDefault();
      setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))));
    } else if (e.key === '0') {
      e.preventDefault();
      setZoom(0.88);
      setPan({ x: 16, y: 12 });
    }
  };

  const handleCalibrateSubmit = async (e) => {
    e.preventDefault();
    if (!onCalibrate) return;
    setCalibrating(true);
    try {
      await onCalibrate({
        pushupsMax: Number(pushupsMax) || 0,
        squatsMax: Number(squatsMax) || 0,
        plankSec: Number(plankSec) || 0,
      });
    } finally {
      setCalibrating(false);
    }
  };

  if (isLoading && !progressionData) {
    return (
      <div
        id="skill-tree-page"
        data-testid="skill-tree-page"
        className="rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 animate-pulse"
      >
        <div className="h-6 w-64 rounded bg-[var(--bg-elevated)] mb-4" />
        <div className="h-48 w-full rounded-[var(--r-lg)] bg-[var(--bg-elevated)]" />
      </div>
    );
  }

  return (
    <div id="skill-tree-page" data-testid="skill-tree-page" className="space-y-6">
      {/* Top Bar: Stacked Back Button + Full-Width Header + Scrollable Sub-tabs (O2 fix) */}
      <div className="rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6 shadow-[var(--shadow-sm)] space-y-4">
        <div className="space-y-3">
          <button
            type="button"
            data-testid="skill-tree-back-btn"
            onClick={onBack}
            className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-canvas)] text-sm font-semibold text-[var(--text-primary)] transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Back to Body Forge</span>
          </button>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold font-display text-[var(--text-primary)] tracking-tight leading-snug">
                Movement ladders &amp; skill tree
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-tint)] border border-[var(--accent-border)] text-[var(--accent-text)] text-xs font-semibold">
                Level {ratingData.overallLevel} · {ratingData.tier}
              </span>
            </div>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Rating{' '}
              <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                {ratingData.rating}
              </span>{' '}
              ·{' '}
              <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                {ratingData.totalXp || 0}
              </span>{' '}
              total XP · Verified sessions unlock harder variations (
              <span className="font-mono tabular-nums">{ratingData.totalVerifiedSessions || 0}</span>{' '}
              logged).
            </p>
          </div>
        </div>

        {/* Sub-View Switcher (Scrollable 44px strip on mobile) */}
        <div
          role="tablist"
          aria-label="Skill Tree views"
          className="flex items-center gap-1.5 p-1.5 rounded-[var(--r-lg)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] overflow-x-auto rz-tabs-scroller"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ladders'}
            data-testid="skill-tree-view-ladders"
            onClick={() => setViewAndPattern('ladders')}
            className={`min-h-[44px] shrink-0 px-3.5 py-2 rounded-[var(--r-md)] text-sm font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === 'ladders'
                ? 'bg-[var(--accent)] text-[var(--text-on-accent)] shadow-[var(--shadow-sm)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <Dumbbell className="w-4 h-4 shrink-0" />
            <span>
              Pattern ladders<span className="sr-only"> (7 Pattern Ladders)</span>
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'tree'}
            data-testid="skill-tree-view-tree"
            onClick={() => setViewAndPattern('tree')}
            className={`min-h-[44px] shrink-0 px-3.5 py-2 rounded-[var(--r-md)] text-sm font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === 'tree'
                ? 'bg-[var(--accent)] text-[var(--text-on-accent)] shadow-[var(--shadow-sm)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <GitBranch className="w-4 h-4 shrink-0" />
            <span>Skill tree</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ledger'}
            data-testid="skill-tree-view-ledger"
            onClick={() => setViewAndPattern('ledger')}
            className={`min-h-[44px] shrink-0 px-3.5 py-2 rounded-[var(--r-md)] text-sm font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === 'ledger'
                ? 'bg-[var(--accent)] text-[var(--text-on-accent)] shadow-[var(--shadow-sm)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <History className="w-4 h-4 shrink-0" />
            <span>XP history ({recentEvents.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'calibrate'}
            data-testid="skill-tree-view-calibrate"
            onClick={() => setViewAndPattern('calibrate')}
            className={`min-h-[44px] shrink-0 px-3.5 py-2 rounded-[var(--r-md)] text-sm font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === 'calibrate'
                ? 'bg-[var(--accent)] text-[var(--text-on-accent)] shadow-[var(--shadow-sm)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <Compass className="w-4 h-4 shrink-0" />
            <span>Placement Check</span>
          </button>
        </div>

        {/* Pattern Filter Pills for Ladders & Tree */}
        {(activeTab === 'ladders' || activeTab === 'tree') && (
          <div className="flex items-center gap-2 pt-3 border-t border-[var(--border-subtle)] overflow-x-auto rz-tabs-scroller">
            <button
              type="button"
              onClick={() => setViewAndPattern(activeTab, 'all')}
              className={`min-h-[44px] shrink-0 px-3.5 py-2 rounded-[var(--r-md)] text-xs font-semibold border whitespace-nowrap transition-colors ${
                patternFilter === 'all'
                  ? 'bg-[var(--accent)] text-[var(--text-on-accent)] border-[var(--accent)]'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
              }`}
            >
              All patterns
            </button>
            {patterns.map((p) => (
              <button
                key={p.patternId}
                type="button"
                onClick={() => setViewAndPattern(activeTab, p.patternId)}
                className={`min-h-[44px] shrink-0 px-3.5 py-2 rounded-[var(--r-md)] text-xs font-semibold border whitespace-nowrap transition-colors ${
                  patternFilter === p.patternId
                    ? PATTERN_ACCENT[p.patternId]?.pill ||
                      'bg-[var(--accent-tint)] text-[var(--accent-text)] border-[var(--accent-border)]'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                {p.name} (L{p.currentLevel}/{p.maxLevel})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* VIEW 1: 7 Pattern Ladders */}
      {activeTab === 'ladders' && (
        <div className="space-y-4">
          {visiblePatterns.map((pattern) => (
            <div
              key={pattern.patternId}
              className="rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 shadow-[var(--shadow-sm)]"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold font-display text-base text-[var(--text-primary)]">
                      {pattern.name}
                    </h2>
                    <span
                      className={`px-2.5 py-0.5 rounded-[var(--r-sm)] border text-xs font-semibold ${
                        PATTERN_ACCENT[pattern.patternId]?.pill || ''
                      }`}
                    >
                      Step {pattern.currentLevel} of {pattern.maxLevel}
                    </span>
                    {pattern.deloadActive && (
                      <span className="px-2.5 py-0.5 rounded-[var(--r-sm)] bg-[var(--warning-tint)] border border-[var(--warning-border)] text-[var(--warning-text)] text-xs font-semibold">
                        Deload active
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-[var(--text-secondary)] mt-1">
                    {pattern.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                  <span>
                    Exposures:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {pattern.verifiedExposuresOnRung || 0}/{pattern.requiredExposures || 4}
                    </strong>
                  </span>
                  <span>
                    Weeks:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {pattern.weeksOnRung || 0}/{pattern.requiredWeeks || 2}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {(pattern.nodes || []).map((node) => {
                  const badge = getStatusBadge(node.status);
                  const isSelected = selectedNode?.exerciseKey === node.exerciseKey;
                  return (
                    <button
                      key={node.exerciseKey}
                      type="button"
                      data-node-card="true"
                      data-testid={`ladder-node-${node.exerciseKey}`}
                      onClick={() => setSelectedNodeKey(node.exerciseKey)}
                      className={`min-h-[84px] p-3.5 rounded-[var(--r-md)] border text-left transition-colors flex flex-col justify-between gap-2 ${
                        badge.cardCls
                      } ${isSelected ? 'ring-2 ring-[var(--focus-ring)] shadow-[var(--shadow-sm)]' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono text-[var(--text-muted)] capitalize">
                          L{node.level} · {node.tier}
                        </span>
                        <span className={`px-2 py-0.5 rounded-[var(--r-sm)] text-xs font-semibold border ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>

                      <div className="font-semibold text-sm leading-snug flex items-center gap-1.5 text-[var(--text-primary)]">
                        {node.status === 'mastered' && <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0" />}
                        {node.status === 'active' && <Flame className="w-4 h-4 text-[var(--accent)] shrink-0" />}
                        {node.status === 'ready' && <Unlock className="w-4 h-4 text-[var(--info)] shrink-0" />}
                        {node.status === 'locked' && <Lock className="w-4 h-4 text-[var(--text-muted)] shrink-0" />}
                        <span className="truncate">{node.name}</span>
                      </div>

                      <div className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                        Goal: {node.targetSets || 3}×{node.masteryTarget}{node.isIsometric ? 's' : ''}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* VIEW 2: Interactive Pan/Zoom Skill Tree Canvas */}
      {activeTab === 'tree' && (
        <div className="rounded-[var(--r-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3 shadow-[var(--shadow-sm)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-sm text-[var(--text-secondary)] flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
              <span>Drag to pan, pinch/Ctrl+scroll or buttons to zoom, tap any step to inspect.</span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="tree-zoom-out"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                title="Zoom out (-)"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs font-mono tabular-nums font-semibold text-[var(--text-primary)] min-w-[48px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                data-testid="tree-zoom-in"
                onClick={() => setZoom((z) => Math.min(1.85, Number((z + 0.15).toFixed(2))))}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                title="Zoom in (+)"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                data-testid="tree-zoom-reset"
                onClick={() => {
                  setZoom(0.88);
                  setPan({ x: 16, y: 12 });
                }}
                className="min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-canvas)] text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5"
                title="Reset pan & zoom (0)"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          <div
            data-testid="skill-tree-dag-canvas"
            tabIndex={0}
            aria-label="Interactive skill tree map"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            onWheel={handleCanvasWheel}
            onKeyDown={handleCanvasKeyDown}
            className={`relative w-full h-[480px] sm:h-[600px] rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-inset)] overflow-hidden select-none focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)] ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            <div
              data-testid="skill-tree-dag-stage"
              style={{
                width: `${canvasWidth}px`,
                height: `${canvasHeight}px`,
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: '0 0',
              }}
              className="relative"
            >
              {/* Pattern Lane Headers + Divider Lines */}
              {visiblePatterns.map((p, idx) => (
                <div
                  key={p.patternId}
                  style={{
                    top: `${TOP_OFFSET + idx * LANE_HEIGHT + 24}px`,
                    left: '16px',
                    width: `${LEFT_OFFSET - 32}px`,
                  }}
                  className="absolute space-y-1 pointer-events-none"
                >
                  <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                    {p.name}
                  </div>
                  <div className="text-xs font-mono text-[var(--text-secondary)]">
                    Step L{p.currentLevel}/{p.maxLevel}
                  </div>
                </div>
              ))}

              {/* SVG Prerequisite Edges */}
              <svg
                width={canvasWidth}
                height={canvasHeight}
                className="absolute inset-0 pointer-events-none"
              >
                {dagEdges.map((edge) => {
                  const x1 = edge.srcPos.x + NODE_WIDTH;
                  const y1 = edge.srcPos.y + NODE_HEIGHT / 2;
                  const x2 = edge.targetPos.x;
                  const y2 = edge.targetPos.y + NODE_HEIGHT / 2;
                  const midX = (x1 + x2) / 2;
                  const d = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
                  return (
                    <path
                      key={edge.id}
                      d={d}
                      fill="none"
                      stroke={edge.isUnmet ? '#787168' : edge.accent}
                      strokeOpacity={edge.isUnmet ? 0.42 : 0.8}
                      strokeWidth={edge.crossPattern ? 2.2 : 2}
                      strokeDasharray={edge.isUnmet ? '5 4' : undefined}
                    />
                  );
                })}
              </svg>

              {/* Node Cards */}
              {visiblePatterns.map((p) =>
                (p.nodes || []).map((node) => {
                  const pos = dagPositions.get(node.exerciseKey);
                  if (!pos) return null;
                  const badge = getStatusBadge(node.status);
                  const isSelected = selectedNode?.exerciseKey === node.exerciseKey;
                  return (
                    <button
                      key={node.exerciseKey}
                      type="button"
                      data-node-card="true"
                      data-testid={`dag-node-${node.exerciseKey}`}
                      onClick={() => setSelectedNodeKey(node.exerciseKey)}
                      style={{
                        left: `${pos.x}px`,
                        top: `${pos.y}px`,
                        width: `${NODE_WIDTH}px`,
                        height: `${NODE_HEIGHT}px`,
                      }}
                      className={`absolute rounded-[var(--r-md)] border p-2.5 text-left transition-colors flex flex-col justify-between shadow-[var(--shadow-sm)] ${
                        badge.cardCls
                      } ${isSelected ? 'ring-2 ring-[var(--focus-ring)] shadow-[var(--shadow-md)]' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-mono text-[var(--text-muted)] truncate">
                          L{node.level} · {node.tier}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded-[var(--r-sm)] border text-xs font-semibold shrink-0 ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>
                      <div className="font-semibold text-xs leading-tight truncate flex items-center gap-1 text-[var(--text-primary)]">
                        {node.status === 'locked' ? (
                          <Lock className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                        ) : node.status === 'mastered' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[var(--success)]" />
                        ) : (
                          <Flame className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
                        )}
                        <span className="truncate">{node.name}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Selected Node Inspector */}
      {(activeTab === 'ladders' || activeTab === 'tree') && selectedNode && (
        <div
          data-testid="skill-node-inspector"
          className="rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)] flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono text-[var(--text-secondary)]">
                {selectedNode.patternName} · Level {selectedNode.level} ({selectedNode.tier})
              </span>
              <span
                className={`px-2 py-0.5 rounded-[var(--r-sm)] border text-xs font-semibold ${
                  getStatusBadge(selectedNode.status).cls
                }`}
              >
                {getStatusBadge(selectedNode.status).label}
              </span>
            </div>
            <h3 className="text-base font-bold font-display text-[var(--text-primary)]">
              {selectedNode.name}
            </h3>
            <p className="text-sm text-[var(--text-secondary)]">
              Start goal:{' '}
              <span className="font-mono tabular-nums font-medium text-[var(--text-primary)]">
                {selectedNode.targetSets || 3}×{selectedNode.entryTarget}
                {selectedNode.isIsometric ? 's' : ''}
              </span>{' '}
              · Mastery goal:{' '}
              <span className="font-mono tabular-nums font-medium text-[var(--text-primary)]">
                {selectedNode.targetSets || 3}×{selectedNode.masteryTarget}
                {selectedNode.isIsometric ? 's' : ''}
              </span>{' '}
              at effort ≤ {selectedNode.masteryRpe || 8}
            </p>

            {selectedNode.status === 'locked' && (
              <div
                data-testid="locked-node-prerequisites"
                className="mt-2 p-3.5 rounded-[var(--r-md)] bg-[var(--warning-tint)] border border-[var(--warning-border)] text-xs text-[var(--warning-text)] space-y-2"
              >
                <div className="font-semibold flex items-center gap-1.5">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>Required before unlocking:</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(selectedNode.unmetPrerequisites?.length > 0
                    ? selectedNode.unmetPrerequisites
                    : selectedNode.prerequisites || []
                  ).map((rawPre, idx) => {
                    const preKey =
                      typeof rawPre === 'string' ? rawPre : rawPre?.exerciseKey || '';
                    const preNode = preKey ? nodeLookup.get(preKey) : null;
                    const displayLabel =
                      typeof rawPre === 'object' && rawPre?.label
                        ? rawPre.label
                        : preNode
                        ? `${preNode.name} (L${preNode.level})`
                        : preKey || 'Required earlier step';
                    return (
                      <button
                        key={preKey || `pre-${idx}`}
                        type="button"
                        onClick={() => preKey && setSelectedNodeKey(preKey)}
                        className="min-h-[44px] px-3 py-1.5 rounded-[var(--r-md)] bg-[var(--bg-surface)] border border-[var(--warning-border)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-border)] transition-colors"
                      >
                        {displayLabel}
                      </button>
                    );
                  })}
                  {(!selectedNode.unmetPrerequisites?.length &&
                    !selectedNode.prerequisites?.length) && (
                    <span>Complete previous step (2+ weeks and 4+ logged sessions).</span>
                  )}
                </div>
              </div>
            )}
          </div>

          {onInspectExercise && (
            <button
              type="button"
              data-testid="inspect-node-exercise-btn"
              onClick={() => onInspectExercise(selectedNode.exerciseKey)}
              className="min-h-[44px] px-4 py-2.5 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-sm flex items-center gap-1.5 self-start md:self-center shrink-0 transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Open exercise guide</span>
            </button>
          )}
        </div>
      )}

      {/* VIEW 3: XP & Progression History */}
      {activeTab === 'ledger' && (
        <div className="rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 shadow-[var(--shadow-sm)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold font-display text-base text-[var(--text-primary)] flex items-center gap-2">
              <History className="w-4 h-4 text-[var(--accent-text)]" />
              <span>XP history</span>
            </h2>
            <span className="text-xs font-mono text-[var(--text-muted)]">
              Weekly volume cap: +{ratingData.weeklyVolumeCapPct || 10}%/wk
            </span>
          </div>

          {recentEvents.length === 0 ? (
            <div className="p-8 text-center rounded-[var(--r-md)] border border-dashed border-[var(--border-strong)] text-sm text-[var(--text-secondary)]">
              No XP entries recorded yet. Log sets in Workout Chamber or complete a Placement Check.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-[var(--r-md)] overflow-hidden">
              {recentEvents.map((ev, idx) => (
                <div
                  key={ev._id || idx}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm bg-[var(--bg-surface)]"
                >
                  <div className="space-y-1">
                    <div className="font-semibold text-[var(--text-primary)] flex flex-wrap items-center gap-2">
                      <span>{ev.exerciseName || ev.exerciseKey}</span>
                      <span className="px-2 py-0.5 rounded-[var(--r-sm)] bg-[var(--accent-tint)] text-[var(--accent-text)] border border-[var(--accent-border)] text-xs font-semibold">
                        {ev.eventType}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      {ev.reason} {ev.date ? `· ${ev.date}` : ''}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums font-bold text-[var(--success-text)] shrink-0">
                    +{ev.earnedXp || 0} XP
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW 4: Honest Placement Calibration */}
      {activeTab === 'calibrate' && (
        <div className="rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-5 shadow-[var(--shadow-sm)] max-w-2xl">
          <div>
            <h2 className="font-bold font-display text-lg text-[var(--text-primary)] flex items-center gap-2">
              <Compass className="w-5 h-5 text-[var(--accent-text)]" />
              <span>Placement Check</span>
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">
              {calibration?.summary ||
                'Sets your starting step honestly from clean benchmark reps without skipping joint-prep steps.'}
            </p>
          </div>

          <form onSubmit={handleCalibrateSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-sm font-medium text-[var(--text-secondary)] block mb-1.5">
                  Clean push-ups max
                </label>
                <input
                  type="number"
                  name="pushupsMax"
                  min="0"
                  max="100"
                  value={pushupsMax}
                  onChange={(e) => setPushupsMax(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-base font-mono font-bold text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label className="text-sm font-medium text-[var(--text-secondary)] block mb-1.5">
                  Clean squats max
                </label>
                <input
                  type="number"
                  name="squatsMax"
                  min="0"
                  max="200"
                  value={squatsMax}
                  onChange={(e) => setSquatsMax(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-base font-mono font-bold text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label className="text-sm font-medium text-[var(--text-secondary)] block mb-1.5">
                  Plank hold (sec)
                </label>
                <input
                  type="number"
                  name="plankSec"
                  min="0"
                  max="600"
                  value={plankSec}
                  onChange={(e) => setPlankSec(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-base font-mono font-bold text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={calibrating}
              className="min-h-[44px] px-5 py-2.5 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] font-semibold text-sm shadow-[var(--shadow-sm)] transition-colors disabled:opacity-50"
            >
              {calibrating ? 'Calibrating...' : 'Calibrate Placement'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export default SkillTreePage;
