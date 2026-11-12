import React, { useState } from 'react';
import { Award, ChevronRight, Dumbbell, Flame, Sparkles, TrendingUp, X } from 'lucide-react';
import { MOVEMENT_LADDERS } from '../config/movementLaddersClient.js';

export function BodyForgeLevelBar({ ratingData = null, className = '' }) {
  const [showLadderModal, setShowLadderModal] = useState(false);

  // Default calibrated profile if data is loading
  const profile = ratingData || {
    overallLevel: 3,
    tier: 'Crucible Athlete',
    rating: 1240,
    totalXp: 860,
    progressPercent: 65,
    breakdown: {
      horizontal_push: { name: 'Horizontal Push', currentLevel: 4, exerciseName: 'Standard Push-Up' },
      vertical_push: { name: 'Vertical Push', currentLevel: 1, exerciseName: 'Floor Pike Push-Up' },
      horizontal_pull: { name: 'Horizontal Pull', currentLevel: 3, exerciseName: 'Table Inverted Row' },
      vertical_pull: { name: 'Vertical Pull', currentLevel: 1, exerciseName: 'Doorframe Row-to-Curl' },
      squat_single_leg: { name: 'Squat & Single Leg', currentLevel: 3, exerciseName: 'Bulgarian Split Squat' },
      hinge_glute: { name: 'Hinge & Posterior Chain', currentLevel: 2, exerciseName: 'Frog Pumps' },
      anterior_core: { name: 'Anterior Core', currentLevel: 4, exerciseName: 'Lying Leg Raise with Hip Lift' },
    },
  };

  return (
    <>
      <div
        data-testid="bodyforge-level-bar"
        onClick={() => setShowLadderModal(true)}
        className={`p-4 rounded-2xl border border-orange-500/20 bg-gradient-to-r from-orange-500/5 via-amber-500/5 to-transparent dark:from-orange-950/20 dark:via-amber-950/10 dark:to-slate-900/40 hover:border-orange-500/40 transition-all cursor-pointer shadow-sm group ${className}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Level & Rating Title */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-500 text-white flex items-center justify-center font-mono font-black text-lg shadow-sm group-hover:scale-105 transition-transform shrink-0">
              {profile.overallLevel}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Level {profile.overallLevel} · {profile.tier}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/30">
                  {profile.rating} BF Rating
                </span>
              </div>
              <div className="text-[11px] font-mono text-slate-500 flex items-center gap-2 mt-0.5">
                <span>{profile.totalXp} Total XP</span>
                <span>•</span>
                <span className="text-orange-600 dark:text-orange-400 font-semibold flex items-center gap-1">
                  View Movement Ladders <ChevronRight size={12} />
                </span>
              </div>
            </div>
          </div>

          {/* Progress Bar to Next Level */}
          <div className="w-full sm:w-48 flex flex-col justify-center">
            <div className="flex justify-between text-[10px] font-mono font-bold text-slate-500 mb-1">
              <span>Next Level</span>
              <span>{profile.progressPercent}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-orange-500 to-amber-500 transition-all duration-500 rounded-full"
                style={{ width: `${profile.progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Quick Pattern Breakdown Strip */}
        <div className="mt-3 pt-3 border-t border-slate-200/60 dark:border-slate-800/60 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {Object.entries(profile.breakdown || {}).map(([pId, data]) => (
            <div
              key={pId}
              className="p-1.5 rounded-lg bg-white/60 dark:bg-slate-900/60 border border-slate-200/50 dark:border-slate-800/50 flex flex-col"
            >
              <span className="text-[9px] font-mono uppercase text-slate-400 truncate">
                {data.name}
              </span>
              <span className="text-[11px] font-mono font-bold text-slate-800 dark:text-slate-200 truncate">
                Lvl {data.currentLevel}: {data.exerciseName.split(' ')[0]}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Movement Ladders Progression Roadmap Modal */}
      {showLadderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-fade-in font-mono">
          <div className="bg-white dark:bg-[#0c1322] border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-orange-500/10 text-orange-500 border border-orange-500/20">
                  <TrendingUp size={20} />
                </div>
                <div>
                  <h2 className="font-bold text-base text-slate-900 dark:text-white">
                    Adaptive Movement Ladders
                  </h2>
                  <p className="text-xs text-slate-500">
                    Double-progression calisthenics standards. Level up by hitting target reps at RPE ≤ 7.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLadderModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body: The 7 Ladders */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {Object.entries(MOVEMENT_LADDERS).map(([pId, ladder]) => {
                const currentPatternLevel = profile.breakdown?.[pId]?.currentLevel || 1;
                return (
                  <div
                    key={pId}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/30 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <span>{ladder.name}</span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
                            Current: Level {currentPatternLevel}
                          </span>
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">{ladder.description}</p>
                      </div>
                    </div>

                    {/* Rung Horizontal Stepper */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 pt-2">
                      {ladder.rungs.map((rung) => {
                        const isCurrent = rung.level === currentPatternLevel;
                        const isUnlocked = rung.level <= currentPatternLevel;
                        return (
                          <div
                            key={rung.level}
                            className={`p-3 rounded-xl border text-xs flex flex-col justify-between transition-all ${
                              isCurrent
                                ? 'bg-orange-500/10 border-orange-500 text-slate-900 dark:text-white shadow-xs ring-1 ring-orange-500/40'
                                : isUnlocked
                                ? 'bg-emerald-500/5 border-emerald-500/30 text-slate-700 dark:text-slate-300'
                                : 'bg-slate-100/50 dark:bg-slate-900/20 border-slate-200 dark:border-slate-800/80 text-slate-400 opacity-60'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-bold text-[10px] uppercase tracking-wider">
                                Lvl {rung.level}
                              </span>
                              {isCurrent && (
                                <span className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-orange-500 text-white">
                                  ACTIVE
                                </span>
                              )}
                              {!isCurrent && isUnlocked && (
                                <span className="text-emerald-500 text-[10px] font-bold">
                                  MASTERED ✓
                                </span>
                              )}
                            </div>
                            <div className="font-bold text-xs line-clamp-1 mb-2">{rung.name}</div>
                            <div className="text-[10px] text-slate-500 space-y-0.5 pt-1 border-t border-slate-200/50 dark:border-slate-800/50">
                              <div>Entry: {rung.entryReps ? `${rung.targetSets}×${rung.entryReps} reps` : `${rung.entryHoldSec}s hold`}</div>
                              <div className="text-orange-600 dark:text-orange-400 font-semibold">
                                Mastery: {rung.masteryReps ? `${rung.targetSets}×${rung.masteryReps} @ RPE ≤ 7` : `${rung.masteryHoldSec}s hold`}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setShowLadderModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-mono font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 transition-opacity"
              >
                Close Roadmap
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default BodyForgeLevelBar;
