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
    pill: 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/30',
    stroke: '#ea580c',
  },
  vertical_push: {
    pill: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30',
    stroke: '#d97706',
  },
  horizontal_pull: {
    pill: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30',
    stroke: '#0284c7',
  },
  vertical_pull: {
    pill: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30',
    stroke: '#4f46e5',
  },
  squat_single_leg: {
    pill: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
    stroke: '#059669',
  },
  hinge_glute: {
    pill: 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/30',
    stroke: '#0d9488',
  },
  anterior_core: {
    pill: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30',
    stroke: '#e11d48',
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
        cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/40',
        cardCls:
          'border-emerald-500/50 bg-emerald-500/5 hover:border-emerald-400 text-slate-900 dark:text-white',
      };
    case 'active':
      return {
        label: 'Current Rung',
        cls: 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/40',
        cardCls:
          'border-orange-500 bg-orange-500/10 ring-2 ring-orange-500/20 text-slate-900 dark:text-white',
      };
    case 'ready':
      return {
        label: 'Available',
        cls: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/40',
        cardCls:
          'border-cyan-500/50 bg-cyan-500/5 hover:border-cyan-400 text-slate-900 dark:text-white',
      };
    default:
      return {
        label: 'Locked',
        cls: 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-300 dark:border-slate-700',
        cardCls:
          'border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/70 text-slate-500 dark:text-slate-400 hover:border-slate-400 dark:hover:border-slate-600',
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
        className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 animate-pulse"
      >
        <div className="h-6 w-64 rounded bg-slate-200 dark:bg-slate-800 mb-4" />
        <div className="h-48 w-full rounded-2xl bg-slate-100 dark:bg-slate-800/60" />
      </div>
    );
  }

  return (
    <div id="skill-tree-page" data-testid="skill-tree-page" className="space-y-6">
      {/* Top Bar: Back + Identity + Sub-tabs */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <button
              type="button"
              data-testid="skill-tree-back-btn"
              onClick={onBack}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Body Forge
            </button>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                  Skill Tree &amp; Movement Ladders
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-orange-500/10 border border-orange-500/30 text-orange-600 dark:text-orange-400 text-[11px] font-bold">
                  Level {ratingData.overallLevel} • {ratingData.tier}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Rating {ratingData.rating} • {ratingData.totalXp || 0} Total XP • Verified sessions unlock higher leverage variations ({ratingData.totalVerifiedSessions || 0} logged).
              </p>
            </div>
          </div>

          {/* Sub-View Switcher */}
          <div
            role="tablist"
            aria-label="Skill Tree views"
            className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'ladders'}
              data-testid="skill-tree-view-ladders"
              onClick={() => setViewAndPattern('ladders')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                activeTab === 'ladders'
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Dumbbell className="w-3.5 h-3.5" />
              7 Pattern Ladders
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'tree'}
              data-testid="skill-tree-view-tree"
              onClick={() => setViewAndPattern('tree')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                activeTab === 'tree'
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              Skill Tree (DAG)
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'ledger'}
              data-testid="skill-tree-view-ledger"
              onClick={() => setViewAndPattern('ledger')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                activeTab === 'ledger'
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              XP Ledger ({recentEvents.length})
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'calibrate'}
              data-testid="skill-tree-view-calibrate"
              onClick={() => setViewAndPattern('calibrate')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                activeTab === 'calibrate'
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              Placement Check
            </button>
          </div>
        </div>

        {/* Pattern Filter Pills for Ladders & Tree */}
        {(activeTab === 'ladders' || activeTab === 'tree') && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setViewAndPattern(activeTab, 'all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all ${
                patternFilter === 'all'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
              }`}
            >
              All 7 Patterns
            </button>
            {patterns.map((p) => (
              <button
                key={p.patternId}
                type="button"
                onClick={() => setViewAndPattern(activeTab, p.patternId)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all ${
                  patternFilter === p.patternId
                    ? PATTERN_ACCENT[p.patternId]?.pill ||
                      'bg-orange-500/10 text-orange-600 border-orange-500/40'
                    : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:border-slate-300'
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
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                      {pattern.name}
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                        PATTERN_ACCENT[pattern.patternId]?.pill || ''
                      }`}
                    >
                      Rung {pattern.currentLevel} of {pattern.maxLevel}
                    </span>
                    {pattern.deloadActive && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                        Deload Buffer Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {pattern.description}
                  </p>
                </div>

                <div className="flex items-center gap-3 text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                  <span>
                    Exposures: <strong className="text-slate-900 dark:text-white">{pattern.verifiedExposuresOnRung || 0}/{pattern.requiredExposures || 4}</strong>
                  </span>
                  <span>
                    Weeks: <strong className="text-slate-900 dark:text-white">{pattern.weeksOnRung || 0}/{pattern.requiredWeeks || 2}</strong>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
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
                      className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-2 ${
                        badge.cardCls
                      } ${isSelected ? 'ring-2 ring-orange-500 shadow-md' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                          L{node.level} • {node.tier}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>

                      <div className="font-bold text-xs leading-snug flex items-center gap-1.5">
                        {node.status === 'mastered' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                        {node.status === 'active' && <Flame className="w-3.5 h-3.5 text-orange-500 shrink-0" />}
                        {node.status === 'ready' && <Unlock className="w-3.5 h-3.5 text-cyan-500 shrink-0" />}
                        {node.status === 'locked' && <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                        <span className="truncate">{node.name}</span>
                      </div>

                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        Mastery: {node.targetSets || 3}x{node.masteryTarget}{node.isIsometric ? 's' : ''}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* VIEW 2: Interactive Pan/Zoom DAG Canvas */}
      {activeTab === 'tree' && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-orange-500" />
              <span>Drag to pan • Ctrl+Wheel or buttons to zoom • Click any node to inspect prerequisites</span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="tree-zoom-out"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                title="Zoom out (-)"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs font-mono font-bold text-slate-600 dark:text-slate-300 min-w-[48px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                data-testid="tree-zoom-in"
                onClick={() => setZoom((z) => Math.min(1.85, Number((z + 0.15).toFixed(2))))}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                title="Zoom in (+)"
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
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                title="Reset pan & zoom (0)"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
          </div>

          <div
            data-testid="skill-tree-dag-canvas"
            tabIndex={0}
            aria-label="Interactive Skill Tree DAG"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            onWheel={handleCanvasWheel}
            onKeyDown={handleCanvasKeyDown}
            className={`relative w-full h-[500px] sm:h-[600px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden select-none focus:outline-none focus:ring-2 focus:ring-orange-500/40 ${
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
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                    {p.name}
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    Rung L{p.currentLevel}/{p.maxLevel}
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
                      stroke={edge.isUnmet ? '#64748b' : edge.accent}
                      strokeOpacity={edge.isUnmet ? 0.35 : 0.78}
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
                      className={`absolute rounded-xl border p-2.5 text-left transition-all flex flex-col justify-between shadow-sm ${
                        badge.cardCls
                      } ${isSelected ? 'ring-2 ring-orange-500 shadow-lg' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-mono text-slate-400">
                          L{node.level} • {node.tier}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>
                      <div className="font-bold text-xs leading-tight truncate flex items-center gap-1">
                        {node.status === 'locked' ? (
                          <Lock className="w-3 h-3 shrink-0 text-slate-400" />
                        ) : node.status === 'mastered' ? (
                          <CheckCircle2 className="w-3 h-3 shrink-0 text-emerald-500" />
                        ) : (
                          <Flame className="w-3 h-3 shrink-0 text-orange-500" />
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

      {/* Selected Node Inspector (shown on Ladders & Tree whenever a node is selected) */}
      {(activeTab === 'ladders' || activeTab === 'tree') && selectedNode && (
        <div
          data-testid="skill-node-inspector"
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono text-slate-400 uppercase tracking-wider">
                {selectedNode.patternName} • Level {selectedNode.level} ({selectedNode.tier})
              </span>
              <span
                className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                  getStatusBadge(selectedNode.status).cls
                }`}
              >
                {getStatusBadge(selectedNode.status).label}
              </span>
            </div>
            <h4 className="text-base font-black text-slate-900 dark:text-white">
              {selectedNode.name}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Entry target: {selectedNode.targetSets || 3}x{selectedNode.entryTarget}
              {selectedNode.isIsometric ? 's' : ''} • Mastery target: {selectedNode.targetSets || 3}x
              {selectedNode.masteryTarget}
              {selectedNode.isIsometric ? 's' : ''} at RPE &le; {selectedNode.masteryRpe || 8}
            </p>

            {selectedNode.status === 'locked' && (
              <div
                data-testid="locked-node-prerequisites"
                className="mt-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 space-y-1"
              >
                <div className="font-bold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-500" />
                  Missing Prerequisites to Unlock:
                </div>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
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
                        : preKey || 'Required foundation rung';
                    return (
                      <button
                        key={preKey || `pre-${idx}`}
                        type="button"
                        onClick={() => preKey && setSelectedNodeKey(preKey)}
                        className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-amber-500/30 text-[11px] font-semibold hover:border-orange-500 transition-colors"
                      >
                        {displayLabel}
                      </button>
                    );
                  })}
                  {(!selectedNode.unmetPrerequisites?.length &&
                    !selectedNode.prerequisites?.length) && (
                    <span>Advance previous rung (2+ weeks &amp; 4+ verified exposures).</span>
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
              className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs flex items-center gap-1.5 self-start md:self-center shrink-0 hover:opacity-90 transition-opacity"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Exercise Form Guide
            </button>
          )}
        </div>
      )}

      {/* VIEW 3: XP & Mastery Ledger */}
      {activeTab === 'ledger' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <History className="w-4 h-4 text-orange-500" />
              Verified Progression &amp; XP Ledger
            </h3>
            <span className="text-xs font-mono text-slate-400">
              Weekly Volume Cap: +{ratingData.weeklyVolumeCapPct || 10}%/wk
            </span>
          </div>

          {recentEvents.length === 0 ? (
            <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400">
              No verified progression events recorded yet. Complete verified sets in the Workout Chamber or calibrate placement.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {recentEvents.map((ev, idx) => (
                <div
                  key={ev._id || idx}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs bg-white dark:bg-slate-900/50"
                >
                  <div className="space-y-0.5">
                    <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <span>{ev.exerciseName || ev.exerciseKey}</span>
                      <span className="px-2 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400 text-[10px] font-bold">
                        {ev.eventType}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {ev.reason} {ev.date ? `• ${ev.date}` : ''}
                    </div>
                  </div>
                  <div className="font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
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
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-sm max-w-2xl">
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Compass className="w-5 h-5 text-orange-500" />
              Combine Placement Check (Baseline Calibration)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {calibration?.summary ||
                'Calibrates your starting rung honestly from clean controlled benchmark reps — never skipping safety prerequisites.'}
            </p>
          </div>

          <form onSubmit={handleCalibrateSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                  Clean Push-Ups Max
                </label>
                <input
                  type="number"
                  name="pushupsMax"
                  min="0"
                  max="100"
                  value={pushupsMax}
                  onChange={(e) => setPushupsMax(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-bold"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                  Clean Squats Max
                </label>
                <input
                  type="number"
                  name="squatsMax"
                  min="0"
                  max="200"
                  value={squatsMax}
                  onChange={(e) => setSquatsMax(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-bold"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                  Plank Hold (sec)
                </label>
                <input
                  type="number"
                  name="plankSec"
                  min="0"
                  max="600"
                  value={plankSec}
                  onChange={(e) => setPlankSec(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-bold"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={calibrating}
              className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-xs shadow-sm transition-colors disabled:opacity-50"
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
