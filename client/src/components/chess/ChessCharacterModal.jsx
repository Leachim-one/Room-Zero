import React, { useState } from 'react';
import { ArrowLeft, Award, Crown, Shield, Star, Swords, Trophy, Sparkles } from 'lucide-react';
import {
  ALL_CHESS_MASTERS,
  CHESS_MASTER_CATEGORIES,
  getCharacterById,
  getMasterMeta,
} from '../../config/chessEngineConfig.js';
import MasterAvatarSvg from './MasterAvatarSvg.jsx';

function StarRow({ count = 0, max = 3, size = 14 }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${count} of ${max} stars`}>
      {Array.from({ length: max }).map((_, idx) => (
        <Star
          key={idx}
          size={size}
          className={
            idx < count
              ? 'fill-amber-400 text-amber-400'
              : 'text-slate-300 dark:text-slate-700'
          }
        />
      ))}
    </span>
  );
}

/**
 * Expanded Masters Roster & Individual Master Pages (15 GMs across 4 tiers/categories)
 * Features Chess.com-style illustrated SVG portraits, category filters,
 * earned star counters, W/D/L head-to-head telemetry, and direct Challenge actions.
 */
export default function ChessCharactersView({
  profile,
  selectedCharacterId,
  onChallengeCharacter,
  initialCharacterId = null,
}) {
  const [activeId, setActiveId] = useState(initialCharacterId || selectedCharacterId || null);
  const [activeCategory, setActiveCategory] = useState('All');

  const botStars = profile?.profile?.botStars || {};
  const characterStats = profile?.profile?.characterStats || {};
  const totalStars = profile?.profile?.totalStars || 0;

  const activeChar = activeId ? getCharacterById(activeId) : null;

  if (activeChar) {
    const meta = getMasterMeta(activeChar.id);
    const starCount = Number(botStars[`char_${activeChar.id}`] || 0);
    const stats = characterStats[activeChar.id] || {
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      bestStars: starCount,
    };

    return (
      <div className="space-y-4 font-mono max-w-6xl mx-auto w-full" data-testid={`character-page-${activeChar.id}`}>
        <button
          type="button"
          onClick={() => setActiveId(null)}
          className="inline-flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors shadow-2xs"
        >
          <ArrowLeft size={14} /> Back to Masters Roster
        </button>

        <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
            <div className="flex items-center gap-4">
              <div className="rounded-3xl p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-sm shrink-0">
                <MasterAvatarSvg characterId={activeChar.id} size={96} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-black uppercase px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                    {activeChar.title}
                  </span>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
                    {activeChar.category || meta.category}
                  </span>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    {activeChar.name}
                  </h2>
                  <span className="text-[11px] text-slate-500 font-semibold">({activeChar.federation})</span>
                </div>
                <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  Rating: <strong className="text-slate-900 dark:text-slate-100">{activeChar.rating}</strong> ({activeChar.ratingScale}) • {meta.era}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-500">Stars Earned:</span>
                <StarRow count={stats.bestStars || starCount} size={16} />
              </div>
              <button
                type="button"
                data-testid={`challenge-char-${activeChar.id}`}
                onClick={() => onChallengeCharacter?.(activeChar.id)}
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                <Swords size={15} /> Challenge {activeChar.shortName}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2">
              <div className="text-[11px] uppercase tracking-wider font-bold text-slate-500 flex items-center gap-1.5">
                <Shield size={13} className="text-sky-500" /> Profile & Playing Style
              </div>
              <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {activeChar.playingStyle}
              </div>
              <p className="font-sans text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeChar.bio}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2.5">
              <div className="text-[11px] uppercase tracking-wider font-bold text-slate-500 flex items-center gap-1.5">
                <Award size={13} className="text-amber-500" /> Engine Calibration & Record
              </div>
              <div className="grid grid-cols-4 gap-2 text-center py-1">
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500">Played</div>
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100">{stats.gamesPlayed || 0}</div>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] text-emerald-500">Wins</div>
                  <div className="text-sm font-bold text-emerald-500">{stats.wins || 0}</div>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500">Draws</div>
                  <div className="text-sm font-bold text-slate-700 dark:text-slate-300">{stats.draws || 0}</div>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] text-rose-500">Losses</div>
                  <div className="text-sm font-bold text-rose-500">{stats.losses || 0}</div>
                </div>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Engine mode: {activeChar.uciElo ? `Calibrated UCI ${activeChar.uciElo}` : `Unthrottled Skill Level ${activeChar.skillLevel}`} • Depth cap {activeChar.depthCap} • Full match intensity ({activeChar.calibratedPlayElo} calibrated target Elo).
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 space-y-2">
              <div className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                Key Strengths
              </div>
              <ul className="space-y-1.5 text-xs font-sans text-slate-700 dark:text-slate-300">
                {activeChar.strengths.map((s) => (
                  <li key={s} className="flex items-start gap-2">
                    <span className="text-amber-500 font-bold">•</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 space-y-2">
              <div className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                Characteristic Opening Structures
              </div>
              <ul className="space-y-1.5 text-xs font-mono text-slate-700 dark:text-slate-300">
                {activeChar.preferredOpenings.map((op) => (
                  <li key={op} className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/70">
                    {op}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <p className="text-[11px] font-sans text-slate-400 dark:text-slate-500 pt-1">
            Original cartoon illustration inspired by chess grandmasters. Play profiles calibrate Stockfish parameters locally in your browser.
          </p>
        </div>
      </div>
    );
  }

  const filteredMasters =
    activeCategory === 'All'
      ? ALL_CHESS_MASTERS
      : ALL_CHESS_MASTERS.filter((gm) => (gm.category || getMasterMeta(gm.id).category) === activeCategory);

  return (
    <div className="space-y-4 font-mono max-w-6xl mx-auto w-full" data-testid="chess-masters-roster">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 shadow-sm">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Trophy size={18} className="text-amber-500" />
            Grandmaster Characters Roster
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold shrink-0 whitespace-nowrap">
              {ALL_CHESS_MASTERS.length} Masters
            </span>
          </h3>
          <p className="text-xs font-sans text-slate-500 dark:text-slate-400 mt-1">
            Challenge world champions, modern professionals, historical legends, and rising prodigies. Win cleanly with 0 hints or takebacks for 3 stars.
          </p>
        </div>
        <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 text-xs font-bold shrink-0">
          <Star size={14} className="fill-amber-400 text-amber-400" />
          <span>{totalStars} Total Stars</span>
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin" role="tablist" aria-label="Filter masters by category">
        {CHESS_MASTER_CATEGORIES.map((category) => {
          const count =
            category === 'All'
              ? ALL_CHESS_MASTERS.length
              : ALL_CHESS_MASTERS.filter((m) => (m.category || getMasterMeta(m.id).category) === category).length;
          const isSelected = activeCategory === category;
          const slug = category.toLowerCase().replace(/\s+/g, '-');
          return (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={isSelected}
              data-testid={`masters-filter-${slug}`}
              onClick={() => setActiveCategory(category)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 border transition-all flex items-center gap-1.5 ${
                isSelected
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-sky-500 dark:text-slate-950 dark:border-sky-400 shadow-xs'
                  : 'bg-white dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-sky-400/50'
              }`}
            >
              <span>{category}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${isSelected ? 'bg-white/20 dark:bg-slate-950/20' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Masters Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredMasters.map((gm) => {
          const meta = getMasterMeta(gm.id);
          const categoryLabel = gm.category || meta.category;
          const stars = Number(botStars[`char_${gm.id}`] || 0);
          const stats = characterStats[gm.id] || {};
          return (
            <div
              key={gm.id}
              data-testid={`character-card-${gm.id}`}
              className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 shadow-sm flex flex-col justify-between gap-3.5 hover:border-sky-500/40 transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <div className="rounded-2xl p-0.5 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shrink-0 shadow-2xs">
                    <MasterAvatarSvg characterId={gm.id} size={64} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                          {gm.title}
                        </span>
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {gm.federation}
                        </span>
                      </div>
                      <StarRow count={stars} size={13} />
                    </div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white mt-1 truncate">
                      {gm.name}
                    </h4>
                    <div className="text-xs text-slate-500 mt-0.5">
                      <span className="font-bold text-slate-800 dark:text-slate-100">{gm.rating}</span>{' '}
                      <span className="text-[10px]">({gm.ratingScale})</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-sky-600 dark:text-sky-400 font-semibold truncate">
                    {gm.playingStyle}
                  </span>
                </div>

                <p className="font-sans text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                  {gm.bio}
                </p>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/80 text-[10px] font-semibold">
                    {categoryLabel}
                  </span>
                  <span>
                    Record: {stats.wins || 0}W / {stats.draws || 0}D / {stats.losses || 0}L
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  data-testid={`open-char-${gm.id}`}
                  onClick={() => setActiveId(gm.id)}
                  className="flex-1 py-2 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors"
                >
                  View Profile
                </button>
                <button
                  type="button"
                  data-testid={`quick-challenge-${gm.id}`}
                  onClick={() => onChallengeCharacter?.(gm.id)}
                  className="flex-1 py-2 px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-xs"
                >
                  <Swords size={12} /> Play
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] font-sans text-slate-400 dark:text-slate-500 flex items-center gap-1.5 pt-1">
        <Sparkles size={12} className="text-sky-500 shrink-0" />
        <span>Original cartoon illustrations inspired by chess masters. Ratings reflect FIDE Classical Standard lists or historical peak ratings.</span>
      </p>
    </div>
  );
}
