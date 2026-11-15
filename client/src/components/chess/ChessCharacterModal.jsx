import React, { useState } from 'react';
import { ArrowLeft, Award, Crown, Shield, Star, Swords, Trophy } from 'lucide-react';
import { CHESS_CHARACTERS, getCharacterById } from '../../config/chessEngineConfig.js';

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
 * Grandmaster Roster & Individual Character Pages
 * Displays Magnus Carlsen, Hikaru Nakamura, and Fabiano Caruana with neutral factual
 * bios, verified FIDE Classical ratings + scale, playing styles, earned stars,
 * and direct Challenge actions.
 */
export default function ChessCharactersView({
  profile,
  selectedCharacterId,
  onChallengeCharacter,
  initialCharacterId = null,
}) {
  const [activeId, setActiveId] = useState(initialCharacterId || selectedCharacterId || null);

  const botStars = profile?.profile?.botStars || {};
  const characterStats = profile?.profile?.characterStats || {};
  const totalStars = profile?.profile?.totalStars || 0;

  const activeChar = activeId ? getCharacterById(activeId) : null;

  if (activeChar) {
    const starCount = Number(botStars[`char_${activeChar.id}`] || 0);
    const stats = characterStats[activeChar.id] || {
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      bestStars: starCount,
    };

    return (
      <div className="space-y-4 font-mono" data-testid={`character-page-${activeChar.id}`}>
        <button
          type="button"
          onClick={() => setActiveId(null)}
          className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors"
        >
          <ArrowLeft size={14} /> Back to Masters Roster
        </button>

        <div className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-amber-500/15 text-amber-500 border border-amber-500/30 flex items-center justify-center shrink-0">
                <Crown size={24} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-black uppercase px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                    {activeChar.title}
                  </span>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    {activeChar.name}
                  </h2>
                  <span className="text-[11px] text-slate-500 font-semibold">({activeChar.federation})</span>
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Rating: <strong className="text-slate-800 dark:text-slate-100">{activeChar.rating}</strong> ({activeChar.ratingScale})
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:items-end gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-500">Stars Earned:</span>
                <StarRow count={stats.bestStars || starCount} size={16} />
              </div>
              <button
                type="button"
                data-testid={`challenge-char-${activeChar.id}`}
                onClick={() => onChallengeCharacter?.(activeChar.id)}
                className="btn btn-primary px-4 py-2 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5"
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

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-2">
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
                Engine mode: Unthrottled Skill Level 20 • Depth cap {activeChar.depthCap} • Full match intensity ({activeChar.calibratedPlayElo} calibrated target Elo).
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
                  <li key={op} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800/70">
                    {op}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 font-mono" data-testid="chess-masters-roster">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Trophy size={18} className="text-amber-500" />
            Grandmaster Characters Roster
          </h3>
          <p className="text-xs font-sans text-slate-500 dark:text-slate-400 mt-0.5">
            Ratings use official FIDE Classical Standard lists above the 400–2750 bot ladder. Beat bots or masters cleanly (0 hints/takebacks) for 3 stars.
          </p>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-bold shrink-0">
          <Star size={14} className="fill-amber-400 text-amber-400" />
          <span>{totalStars} Total Stars</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {CHESS_CHARACTERS.map((gm) => {
          const stars = Number(botStars[`char_${gm.id}`] || 0);
          const stats = characterStats[gm.id] || {};
          return (
            <div
              key={gm.id}
              data-testid={`character-card-${gm.id}`}
              className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 shadow-sm flex flex-col justify-between gap-4 hover:border-amber-500/40 transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                        {gm.title}
                      </span>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                        {gm.name}
                      </h4>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      <span className="font-bold text-slate-800 dark:text-slate-200">{gm.rating}</span>{' '}
                      <span className="text-[10px]">({gm.ratingScale})</span>
                    </div>
                  </div>
                  <StarRow count={stars} size={13} />
                </div>

                <div className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                  {gm.playingStyle}
                </div>

                <p className="font-sans text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                  {gm.bio}
                </p>

                <div className="text-[11px] text-slate-500">
                  Record: {stats.wins || 0}W / {stats.draws || 0}D / {stats.losses || 0}L
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  data-testid={`open-char-${gm.id}`}
                  onClick={() => setActiveId(gm.id)}
                  className="flex-1 py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors"
                >
                  View Profile
                </button>
                <button
                  type="button"
                  data-testid={`quick-challenge-${gm.id}`}
                  onClick={() => onChallengeCharacter?.(gm.id)}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-bold flex items-center justify-center gap-1 hover:opacity-90 transition-opacity"
                >
                  <Swords size={12} /> Play
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
