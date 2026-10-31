import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import {
  CheckCircle2,
  Circle,
  Clock,
  Briefcase,
  AlertCircle,
  ChevronRight,
  Sparkles,
  Layers,
  Award,
  ChevronDown,
  Terminal,
  BookOpen,
} from 'lucide-react';

export const CSPage = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedLevelId, setSelectedLevelId] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [celebration, setCelebration] = useState(null);
  const [expandedProjects, setExpandedProjects] = useState({});
  const [seeding, setSeeding] = useState(false);

  const handleSeedNow = async () => {
    try {
      setSeeding(true);
      await api.post('/curriculum/seed');
      await fetchCurriculum();
    } catch (err) {
      alert(err.message || 'Failed to seed curriculum');
    } finally {
      setSeeding(false);
    }
  };

  const fetchCurriculum = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get('/curriculum/current');
      setData(res.data.data);
      if (!selectedLevelId) {
        setSelectedLevelId(res.data.data.currentLevel.levelId);
      }
    } catch (err) {
      setError(err.message || 'Failed to load curriculum track.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCurriculum();
  }, []);

  const handleToggle = async (itemId, itemType, levelId) => {
    if (togglingId) return;

    const isCurrentlyCompleted = Boolean(data.completedItemMap[itemId]);
    const nextCompleted = !isCurrentlyCompleted;

    // Optimistic update
    const prevData = { ...data };
    setData((prev) => {
      const updatedMap = { ...prev.completedItemMap };
      if (nextCompleted) {
        updatedMap[itemId] = {
          completed: true,
          completedAt: new Date().toISOString(),
          levelId,
        };
      } else {
        delete updatedMap[itemId];
      }
      return { ...prev, completedItemMap: updatedMap };
    });

    try {
      setTogglingId(itemId);
      const res = await api.patch(`/progress/${itemId}`, {
        completed: nextCompleted,
        itemType,
        levelId,
      });

      if (res.data?.data?.levelCompleted) {
        setCelebration({
          levelId,
          nextLevelId: res.data.data.nextLevelId,
        });
        await fetchCurriculum();
      }
    } catch (err) {
      // Revert on error
      setData(prevData);
      alert(err.message || 'Failed to update progress');
    } finally {
      setTogglingId(null);
    }
  };

  const toggleProjectExpand = (projectId) => {
    setExpandedProjects((prev) => ({
      ...prev,
      [projectId]: !prev[projectId],
    }));
  };

  if (loading && !data) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 border-2 border-slate-300 dark:border-slate-700 border-t-slate-900 dark:border-t-slate-100 rounded-full animate-spin"></div>
        <span className="text-xs font-mono uppercase tracking-widest text-slate-500">
          Loading CS Rebuild Curriculum...
        </span>
      </div>
    );
  }

  if (error || !data || !data.levelsOverview?.length) {
    return (
      <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm font-mono text-center max-w-lg mx-auto my-12 space-y-4 animate-fadeIn">
        <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center mx-auto">
          <BookOpen className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
          Curriculum Ready to Seed
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          The CS Rebuild track is ready to initialize. Click below to load the curriculum into your database.
        </p>
        <button
          type="button"
          onClick={handleSeedNow}
          disabled={seeding}
          className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-mono text-xs font-bold uppercase tracking-wider disabled:opacity-50 transition-all flex items-center justify-center gap-2 mx-auto shadow-sm"
        >
          {seeding ? (
            <>
              <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>Seeding Curriculum...</span>
            </>
          ) : (
            <span>Seed Curriculum Now</span>
          )}
        </button>
      </div>
    );
  }

  const { levelsOverview, completedItemMap, quota } = data;
  const currentViewLevel =
    levelsOverview.find((lvl) => lvl.levelId === selectedLevelId) ||
    levelsOverview[0];

  // Calculate completion percentage for currently selected level
  const totalItems = currentViewLevel.totalTopics + currentViewLevel.totalProjects;
  const completedItems = currentViewLevel.completedTopics + currentViewLevel.completedProjects;
  const pct = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0;

  // Active level data from currentLevel
  const activeLevelDoc =
    data.currentLevel.levelId === currentViewLevel.levelId
      ? data.currentLevel
      : null;

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Top Header & Quota Pulse */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-slate-500 mb-1">
            <Layers className="w-3.5 h-3.5 text-sky-500" />
            <span>Track 01 // Computer Science & Systems</span>
          </div>
          <h1 className="text-2xl font-bold font-mono tracking-tight">
            Software Engineering Rebuild
          </h1>
          <p className="text-xs text-slate-500 font-mono mt-0.5">
            Core Path: l0 → l8 → l1 → l2 → l3 → l8b → l5 → l6 → l9 → l13 → Level Up
          </p>
        </div>

        {/* CS Daily Quota Widget */}
        <div className="flex items-center gap-3 font-mono text-xs">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] shadow-sm flex items-center gap-4">
            <div>
              <span className="text-[10px] text-slate-400 block uppercase tracking-wider">
                Daily Quota
              </span>
              <span className="text-base font-bold text-slate-900 dark:text-white">
                {quota.topicsDoneToday} / {quota.dailyQuota}
              </span>
              <span className="text-[10px] text-slate-400 ml-1">topics</span>
            </div>
            <div className="h-8 w-px bg-slate-200 dark:border-slate-800"></div>
            <div>
              <span className="text-[10px] text-slate-400 block uppercase tracking-wider">
                Quota Streak
              </span>
              <span className="text-base font-bold text-amber-500">
                {quota.csStreak} / 3
              </span>
              <span className="text-[10px] text-slate-400 ml-1">days</span>
            </div>
          </div>
        </div>
      </div>

      {/* Celebration Modal / Notification */}
      {celebration && (
        <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-mono text-xs flex items-center justify-between shadow-sm animate-pulse">
          <div className="flex items-center gap-3">
            <Award className="w-5 h-5 text-emerald-500 shrink-0" />
            <div>
              <p className="font-bold uppercase tracking-wider">
                Level Complete: {celebration.levelId.toUpperCase()}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                All topics and projects cleared. Advancing to{' '}
                <span className="font-bold text-emerald-400">
                  {celebration.nextLevelId?.toUpperCase() || 'Next Sector'}
                </span>
                .
              </p>
            </div>
          </div>
          <button
            onClick={() => setCelebration(null)}
            className="px-3 py-1 rounded bg-emerald-600 text-white font-semibold text-[11px] uppercase tracking-wider hover:bg-emerald-700"
          >
            Acknowledge
          </button>
        </div>
      )}

      {/* Level Roadmap Navigation Bar */}
      <div className="space-y-2">
        <span className="font-mono text-xs uppercase tracking-wider text-slate-400 block">
          Curriculum Level Sequence
        </span>
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin">
          {levelsOverview.map((lvl) => {
            const isSelected = lvl.levelId === currentViewLevel.levelId;
            return (
              <button
                key={lvl.levelId}
                onClick={() => setSelectedLevelId(lvl.levelId)}
                className={`px-3 py-2 rounded-lg font-mono text-xs shrink-0 flex items-center gap-2 border transition-all ${
                  isSelected
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-slate-100 dark:text-slate-950 font-bold'
                    : lvl.isCompleted
                    ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400 hover:border-emerald-500/50'
                    : lvl.isCurrent
                    ? 'border-amber-500/40 bg-amber-500/5 text-amber-600 dark:text-amber-400 hover:border-amber-500/60'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>{lvl.levelId.toUpperCase()}</span>
                {lvl.isCompleted && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Active Level Dossier */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c1220] p-6 shadow-sm space-y-6">
        {/* Header Details */}
        <div className="space-y-3 border-b border-slate-100 dark:border-slate-800 pb-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="px-2.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold uppercase">
                {currentViewLevel.phase}
              </span>
              <span className="text-slate-400">•</span>
              <span className="text-slate-500">Order #{currentViewLevel.order}</span>
              <span className="text-slate-400">•</span>
              <span className="flex items-center gap-1 text-slate-500">
                <Clock className="w-3 h-3" />
                {currentViewLevel.hours} hrs
              </span>
            </div>

            <div className="flex items-center gap-3 font-mono text-xs">
              <span className="text-slate-400">Progress:</span>
              <span className="font-bold">{pct}%</span>
              <div className="w-24 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${pct}%` }}
                ></div>
              </div>
            </div>
          </div>

          <h2 className="text-2xl font-bold font-mono tracking-tight">
            {currentViewLevel.levelId.toUpperCase()}: {currentViewLevel.title}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 font-mono">
            {currentViewLevel.tagline}
          </p>

          {/* Employer Tip Box */}
          {activeLevelDoc?.employTip && (
            <div className="mt-4 p-3.5 rounded-lg border border-sky-200 dark:border-sky-900/60 bg-sky-50 dark:bg-sky-950/20 text-sky-800 dark:text-sky-300 font-mono text-xs flex items-start gap-3">
              <Briefcase className="w-4 h-4 mt-0.5 shrink-0 text-sky-500" />
              <div>
                <span className="font-bold uppercase tracking-wider block mb-0.5">
                  Industry / Employment Tip
                </span>
                <p className="leading-relaxed text-[11px]">{activeLevelDoc.employTip}</p>
              </div>
            </div>
          )}
        </div>

        {/* Topics Checklist */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-mono text-sm font-semibold uppercase tracking-wider flex items-center gap-2">
              <Terminal className="w-4 h-4 text-slate-400" />
              <span>Core Topics ({currentViewLevel.completedTopics} / {currentViewLevel.totalTopics})</span>
            </h3>
            <span className="text-[11px] font-mono text-slate-400">
              Check off upon mastery
            </span>
          </div>

          <div className="space-y-2.5">
            {(activeLevelDoc?.topics || []).map((topic, idx) => {
              const isChecked = Boolean(completedItemMap[topic.id]);
              const isBusy = togglingId === topic.id;

              return (
                <div
                  key={topic.id || idx}
                  onClick={() => handleToggle(topic.id, 'topic', currentViewLevel.levelId)}
                  className={`p-3.5 rounded-lg border transition-all cursor-pointer flex items-start gap-3.5 select-none ${
                    isChecked
                      ? 'border-emerald-500/40 bg-emerald-500/5 dark:bg-emerald-950/10'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900/40'
                  }`}
                >
                  <button
                    type="button"
                    disabled={isBusy}
                    className="mt-0.5 shrink-0 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {isChecked ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-400" />
                    )}
                  </button>

                  <div className="flex-1">
                    <p
                      className={`text-xs font-mono leading-relaxed ${
                        isChecked
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {topic.text}
                    </p>

                    {topic.tags && topic.tags.length > 0 && (
                      <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                        {topic.tags.map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Projects Section */}
        <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <h3 className="font-mono text-sm font-semibold uppercase tracking-wider flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-500" />
              <span>
                Required Engineering Projects ({currentViewLevel.completedProjects} / {currentViewLevel.totalProjects})
              </span>
            </h3>
          </div>

          <div className="space-y-3">
            {(activeLevelDoc?.projects || []).map((project, idx) => {
              const isChecked = Boolean(completedItemMap[project.id]);
              const isExpanded = Boolean(expandedProjects[project.id]);

              return (
                <div
                  key={project.id || idx}
                  className={`rounded-xl border transition-all ${
                    isChecked
                      ? 'border-emerald-500/40 bg-emerald-500/5 dark:bg-emerald-950/10'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40'
                  }`}
                >
                  <div className="p-4 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 flex-1">
                      <button
                        type="button"
                        onClick={() => handleToggle(project.id, 'project', currentViewLevel.levelId)}
                        className="mt-0.5 shrink-0"
                      >
                        {isChecked ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                        ) : (
                          <Circle className="w-5 h-5 text-slate-400" />
                        )}
                      </button>

                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400">
                            {project.tier}
                          </span>
                          <h4 className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                            {project.name}
                          </h4>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 font-mono leading-relaxed">
                          {project.brief}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleProjectExpand(project.id)}
                      className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <ChevronDown
                        className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                      />
                    </button>
                  </div>

                  {/* Expandable Project Specs */}
                  {isExpanded && (
                    <div className="p-4 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-950/30 space-y-3 font-mono text-xs">
                      {project.reqs && project.reqs.length > 0 && (
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                            Core Requirements:
                          </span>
                          <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-300 text-[11px]">
                            {project.reqs.map((req, rIdx) => (
                              <li key={rIdx}>{req}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {project.hints && project.hints.length > 0 && (
                        <div>
                          <span className="text-[10px] uppercase font-bold text-sky-500 block mb-1">
                            Architectural Hints:
                          </span>
                          <ul className="list-disc list-inside space-y-1 text-slate-500 dark:text-slate-400 text-[11px]">
                            {project.hints.map((hint, hIdx) => (
                              <li key={hIdx}>{hint}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {project.stretch && project.stretch.length > 0 && (
                        <div>
                          <span className="text-[10px] uppercase font-bold text-violet-500 block mb-1">
                            Stretch Goals:
                          </span>
                          <ul className="list-disc list-inside space-y-1 text-slate-500 dark:text-slate-400 text-[11px]">
                            {project.stretch.map((str, sIdx) => (
                              <li key={sIdx}>{str}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
