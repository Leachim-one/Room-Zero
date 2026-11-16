import React, { useMemo, useState } from 'react';
import Exercise2DStage from '../components/exercise/Exercise2DStage.jsx';
import { EXERCISE_REGISTRY } from '../config/exerciseRegistry.js';
import { MOVEMENT_SPECS_2D, getMovementSpec2D } from '../animation2d/specs/index.js';
import { PULL_AND_BICEPS_SPECS } from '../animation2d/specs/pullAndBicepsSpecs.js';
import { CORE_AND_CONDITIONING_SPECS } from '../animation2d/specs/coreAndConditioningSpecs.js';
import { GLUTES_AND_LEGS_SPECS } from '../animation2d/specs/glutesAndLegsSpecs.js';
import { PUSH_AND_SHOULDER_SPECS } from '../animation2d/specs/pushAndShoulderSpecs.js';
import { GOLDEN_SPECS_2D } from '../animation2d/specs/goldenSpecs.js';
import { validateMovementSpec, validateExercisePairDiscrimination } from '../animation2d/validators.js';
import {
  CANONICAL_PROP_SHOWCASE_LIST,
  PROP_DIMENSION_SPECS_CM,
  PROP_REFERENCE_SOURCES,
} from '../animation2d/props.js';
import { AnatomicalFigureSvg } from '../animation2d/anatomicalRig.jsx';

const STANDING_POSE_AT_SCALE = (() => {
  const base = MOVEMENT_SPECS_2D.bodyweight_squat?.solvePose(0);
  if (!base) return null;
  const shiftPt = (p) => (Array.isArray(p) ? [p[0] - 48, p[1]] : p);
  const shiftFoot = (f) => ({
    ankle: shiftPt(f.ankle),
    heel: shiftPt(f.heel),
    ball: shiftPt(f.ball),
    toe: shiftPt(f.toe),
  });
  return {
    ...base,
    hip: shiftPt(base.hip),
    shoulder: shiftPt(base.shoulder),
    neck: shiftPt(base.neck),
    head: shiftPt(base.head),
    spineLumbar: shiftPt(base.spineLumbar),
    spineThoracic: shiftPt(base.spineThoracic),
    nearHip: shiftPt(base.nearHip),
    nearKnee: shiftPt(base.nearKnee),
    farHip: shiftPt(base.farHip),
    farKnee: shiftPt(base.farKnee),
    nearShoulder: shiftPt(base.nearShoulder),
    nearElbow: shiftPt(base.nearElbow),
    nearWrist: shiftPt(base.nearWrist),
    nearPalm: shiftPt(base.nearPalm),
    farShoulder: shiftPt(base.farShoulder),
    farElbow: shiftPt(base.farElbow),
    farWrist: shiftPt(base.farWrist),
    farPalm: shiftPt(base.farPalm),
    nearFoot: shiftFoot(base.nearFoot),
    farFoot: shiftFoot(base.farFoot),
  };
})();

const TEN_FRAME_STRIP = [0.0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
const KEY_POSE_FRAMES = (peakT = 0.5) => [
  { label: 'START', t: 0.0 },
  { label: 'MID / PEAK', t: peakT },
  { label: 'END', t: 0.999 },
];

const BATCH_SETS = {
  all: null,
  golden: new Set(Object.keys(GOLDEN_SPECS_2D)),
  pull: new Set(Object.keys(PULL_AND_BICEPS_SPECS)),
  core: new Set(Object.keys(CORE_AND_CONDITIONING_SPECS)),
  legs: new Set(Object.keys(GLUTES_AND_LEGS_SPECS)),
  push: new Set(Object.keys(PUSH_AND_SHOULDER_SPECS)),
};

export default function AnimationQAPage() {
  const [batchFilter, setBatchFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  const allReports = useMemo(() => {
    const goldenIds = Object.keys(GOLDEN_SPECS_2D);
    const goldenSet = new Set(goldenIds);
    const orderedIds = [
      ...goldenIds.filter((id) => Boolean(EXERCISE_REGISTRY[id])),
      ...Object.keys(EXERCISE_REGISTRY).filter((id) => !goldenSet.has(id)),
    ];
    return orderedIds.map((id) => {
      const spec = getMovementSpec2D(id);
      return {
        id,
        spec,
        validation: validateMovementSpec(spec, 25),
      };
    });
  }, []);

  const reports = useMemo(() => {
    const allowedSet = BATCH_SETS[batchFilter] || null;
    const q = query.trim().toLowerCase();
    return allReports.filter(({ id, spec }) => {
      if (allowedSet && !allowedSet.has(id)) return false;
      if (q && !id.toLowerCase().includes(q) && !(spec?.label || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allReports, batchFilter, query]);

  const displayedReports = useMemo(() => {
    if (batchFilter === 'all' && !query.trim() && !showAll) {
      return reports.slice(0, 6);
    }
    return reports;
  }, [reports, batchFilter, query, showAll]);

  const pairReport = useMemo(() => {
    return validateExercisePairDiscrimination(
      MOVEMENT_SPECS_2D.pike_pushup,
      MOVEMENT_SPECS_2D.diamond_pushup
    );
  }, []);

  const passedCount = allReports.filter((r) => r.validation.valid).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-6 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-widest text-orange-400 font-bold">
            Body Forge R3 Full-Catalogue Biomechanical QA Gallery
          </span>
          <h1 className="text-2xl font-black text-white mt-0.5">
            2D Illustrated Human Rig &amp; Motion Validation ({allReports.length} Exercises)
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          <div
            data-testid="qa-passing-count"
            className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700"
          >
            Catalogue Specs Passing:{' '}
            <span className={passedCount === allReports.length ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
              {passedCount} / {allReports.length}
            </span>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700">
            Pike ({pairReport.maxPikeHipDeg}°) vs Diamond ({pairReport.minDiamondHipDeg}°):{' '}
            <span className={pairReport.valid ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
              {pairReport.valid ? 'DISTINCT' : 'OVERLAP'}
            </span>
          </div>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {[
          ['all', `All (${allReports.length})`],
          ['golden', 'R2 Golden (7)'],
          ['pull', 'Pull & Biceps (17)'],
          ['core', 'Core & Cond (5)'],
          ['legs', 'Glutes & Legs (16)'],
          ['push', 'Push & Shoulders (24)'],
          ['props', `Prop Library (${CANONICAL_PROP_SHOWCASE_LIST.length})`],
        ].map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            data-testid={`qa-filter-${k}`}
            onClick={() => setBatchFilter(k)}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-colors border ${
              batchFilter === k
                ? 'bg-orange-500 text-white border-orange-400'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
            }`}
          >
            {lbl}
          </button>
        ))}
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by id or name..."
          className="ml-auto px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-orange-500"
        />
      </div>

      {batchFilter === 'props' ? (
        <section
          data-testid="qa-prop-showcase"
          className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-white">
                TG2 Prop Library &amp; 1:1 Studio Scale Reference (175 cm Rig)
              </h2>
              <p className="text-xs font-mono text-slate-400">
                1 SVG unit = 1.09375 cm · Soft-grey illustration style · Real-world verified dimensions
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {CANONICAL_PROP_SHOWCASE_LIST.map((item) => {
              const dims = PROP_DIMENSION_SPECS_CM[item.id] || {};
              const srcs = PROP_REFERENCE_SOURCES[item.id] || [];
              return (
                <div
                  key={item.id}
                  data-prop-showcase-card={item.id}
                  className="rounded-xl border border-slate-700 bg-slate-950 overflow-hidden flex flex-col"
                >
                  <div className="aspect-[4/3] w-full bg-white">
                    {STANDING_POSE_AT_SCALE && (
                      <AnatomicalFigureSvg
                        spec={{
                          id: `prop_scale_${item.id}`,
                          label: `${item.label} scale comparison`,
                          props: [{ type: 'floor', x: 14, width: 332 }, item.propDesc],
                          primaryMuscles: [],
                          secondaryMuscles: [],
                        }}
                        evaluation={{ pose: STANDING_POSE_AT_SCALE, contractionIntensity: 0 }}
                        uid={`prop-${item.id}`}
                      />
                    )}
                  </div>
                  <div className="p-3 space-y-1.5 text-xs font-mono">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">{item.label}</span>
                      <span className="text-[10px] text-orange-400 bg-orange-500/10 px-1.5 py-0.5 rounded">
                        {item.id}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      {Object.entries(dims)
                        .map(([dk, dv]) => `${dk}: ${dv}`)
                        .join(' · ')}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">
                      Sources: {srcs.map((s) => s.label).join(' | ')}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
      <div className="space-y-6">
        {displayedReports.map(({ id, spec, validation }) => {
          const s = validation.summary || {};
          return (
            <section
              key={id}
              data-qa-card={id}
              className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-white">{spec.label}</h2>
                    <span className="text-xs font-mono text-slate-400 bg-slate-800 px-2 py-0.5 rounded">
                      {id}
                    </span>
                  </div>
                  <p className="text-xs font-mono text-slate-400 mt-1">
                    Muscles: {[...spec.primaryMuscles, ...spec.secondaryMuscles].join(', ')}
                  </p>
                </div>

                <span
                  className={`px-3 py-1 rounded-full text-xs font-mono font-bold border ${
                    validation.valid
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                  }`}
                >
                  {validation.valid ? 'VALIDATOR PASS' : `${validation.issues.length} ISSUE(S)`}
                </span>
              </div>

              {/* Live stage + Start / Mid / End Key Poses + 10-Frame Contact Sheet */}
              <div className="grid grid-cols-1 xl:grid-cols-6 gap-4 items-start">
                <div className="xl:col-span-2 w-full aspect-[4/3] overflow-hidden rounded-xl border border-slate-700">
                  <Exercise2DStage
                    exerciseId={id}
                    showControls={true}
                    className="w-full h-full"
                  />
                </div>

                <div className="xl:col-span-4 space-y-3" data-testid={`contact-sheet-${id}`}>
                  {/* Start, Mid/Peak & End Poses */}
                  <div className="grid grid-cols-3 gap-2">
                    {KEY_POSE_FRAMES(spec.peakT ?? 0.5).map((kf) => (
                      <div
                        key={kf.label}
                        className="flex flex-col rounded-xl overflow-hidden border border-slate-700 bg-slate-950"
                      >
                        <div className="aspect-[4/3] w-full">
                          <Exercise2DStage
                            exerciseId={id}
                            compact={true}
                            showControls={false}
                            forcedTNorm={kf.t}
                            className="w-full h-full"
                          />
                        </div>
                        <div className="px-2 py-1 text-[10px] font-mono font-bold text-slate-300 border-t border-slate-800 flex items-center justify-between">
                          <span>{kf.label}</span>
                          <span>t={kf.t === 0.999 ? '1.00' : kf.t.toFixed(2)}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* 10 Evenly Spaced Cycle Frames */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {TEN_FRAME_STRIP.map((t, frameIdx) => (
                      <div
                        key={t}
                        className="flex flex-col rounded-xl overflow-hidden border border-slate-800 bg-slate-950"
                      >
                        <div className="aspect-[4/3] w-full">
                          <Exercise2DStage
                            exerciseId={id}
                            compact={true}
                            showControls={false}
                            forcedTNorm={t}
                            className="w-full h-full"
                          />
                        </div>
                        <div className="px-2 py-1 text-[10px] font-mono text-slate-400 border-t border-slate-800 flex items-center justify-between">
                          <span>F{frameIdx + 1}</span>
                          <span>t={t.toFixed(1)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Quantitative Metrics Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-[11px] font-mono">
                <div className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                  <span className="text-slate-500 block">Bone Drift</span>
                  <span className="text-slate-200 font-bold">{s.maxBoneDrift} px</span>
                </div>
                <div className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                  <span className="text-slate-500 block">Floor Pen</span>
                  <span className="text-slate-200 font-bold">{s.maxFloorPenetration} px</span>
                </div>
                <div className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                  <span className="text-slate-500 block">Solid Pen</span>
                  <span className="text-slate-200 font-bold">{s.maxSolidPenetration} px</span>
                </div>
                <div className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                  <span className="text-slate-500 block">Hip ROM</span>
                  <span className="text-slate-200 font-bold">
                    {s.hipDegRange?.[0]}°–{s.hipDegRange?.[1]}°
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                  <span className="text-slate-500 block">Knee ROM</span>
                  <span className="text-slate-200 font-bold">
                    {s.kneeDegRange?.[0]}°–{s.kneeDegRange?.[1]}°
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                  <span className="text-slate-500 block">Elbow ROM</span>
                  <span className="text-slate-200 font-bold">
                    {s.elbowDegRange?.[0]}°–{s.elbowDegRange?.[1]}°
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                  <span className="text-slate-500 block">Loop Err</span>
                  <span className="text-slate-200 font-bold">{s.loopError} px</span>
                </div>
              </div>

              {validation.issues.length > 0 && (
                <div className="p-2.5 rounded-lg bg-rose-950/40 border border-rose-500/30 text-xs font-mono text-rose-300">
                  {validation.issues.join(' • ')}
                </div>
              )}
            </section>
          );
        })}

        {batchFilter === 'all' && !query.trim() && !showAll && reports.length > 6 && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              data-testid="qa-show-all-btn"
              onClick={() => setShowAll(true)}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-mono font-bold text-slate-200 transition-colors"
            >
              Show all {reports.length} exercises (currently showing first 6)
            </button>
          </div>
        )}
      </div>
      )}
    </div>
  );
}
