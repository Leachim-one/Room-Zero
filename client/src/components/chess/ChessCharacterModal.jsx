import React, { useState } from 'react';
import { ArrowLeft, Award, Crown, Shield, Star, Swords, Trophy, Sparkles } from 'lucide-react';
import {
  ALL_CHESS_MASTERS,
  CHESS_MASTER_CATEGORIES,
  getCharacterById,
  getMasterMeta,
} from '../../config/chessEngineConfig.js';
import MasterAvatarSvg from './MasterAvatarSvg.jsx';
import { ExpandableText } from '../mobile';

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
      <div className="space-y-4 max-w-6xl mx-auto w-full" data-testid={`character-page-${activeChar.id}`}>
        <button
          type="button"
          onClick={() => setActiveId(null)}
          className="min-h-[44px] inline-flex items-center gap-2 text-xs font-semibold px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-[var(--text-primary)] transition-colors"
        >
          <ArrowLeft size={15} /> Back to Masters Roster
        </button>

        <div className="p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
            <div className="flex items-center gap-4 min-w-0">
              <div className="rounded-2xl p-1 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shrink-0">
                <MasterAvatarSvg characterId={activeChar.id} size={96} />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-[var(--warning-soft)] text-[var(--warning)] border border-[var(--warning-border)]">
                    {activeChar.title}
                  </span>
                  <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]">
                    {activeChar.category || meta.category}
                  </span>
                  <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] font-display">
                    {activeChar.name}
                  </h2>
                  <span className="text-xs text-[var(--text-muted)] font-medium">({activeChar.federation})</span>
                </div>
                <div className="mt-1.5 text-xs text-[var(--text-secondary)]">
                  Rating: <strong className="font-mono tabular-nums text-[var(--text-primary)]">{activeChar.rating}</strong> ({activeChar.ratingScale}) • {meta.era}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-xs text-[var(--text-muted)]">Stars Earned:</span>
                <StarRow count={stats.bestStars || starCount} size={16} />
              </div>
              <button
                type="button"
                data-testid={`challenge-char-${activeChar.id}`}
                onClick={() => onChallengeCharacter?.(activeChar.id)}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Swords size={16} /> Challenge {activeChar.shortName}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
              <div className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                <Shield size={14} className="text-[var(--accent)]" /> Profile & Playing Style
              </div>
              <div className="text-sm font-bold text-[var(--text-primary)]">
                {activeChar.playingStyle}
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {activeChar.bio}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2.5">
              <div className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                <Award size={14} className="text-[var(--warning)]" /> Engine Calibration & Record
              </div>
              <div className="grid grid-cols-4 gap-2 text-center py-1">
                <div className="p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                  <div className="text-xs text-[var(--text-muted)]">Played</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[var(--text-primary)]">{stats.gamesPlayed || 0}</div>
                </div>
                <div className="p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                  <div className="text-xs text-[var(--success)]">Wins</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[var(--success)]">{stats.wins || 0}</div>
                </div>
                <div className="p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                  <div className="text-xs text-[var(--text-muted)]">Draws</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[var(--text-secondary)]">{stats.draws || 0}</div>
                </div>
                <div className="p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                  <div className="text-xs text-[var(--danger)]">Losses</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[var(--danger)]">{stats.losses || 0}</div>
                </div>
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                Engine mode: {activeChar.uciElo ? `Calibrated UCI ${activeChar.uciElo}` : `Unthrottled Skill Level ${activeChar.skillLevel}`} • Depth cap {activeChar.depthCap} • Full match intensity ({activeChar.calibratedPlayElo} calibrated target Elo).
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
              <div className="text-xs font-semibold text-[var(--text-secondary)]">
                Key Strengths
              </div>
              <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                {activeChar.strengths.map((s) => (
                  <li key={s} className="flex items-start gap-2">
                    <span className="text-[var(--accent)] font-bold">•</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
              <div className="text-xs font-semibold text-[var(--text-secondary)]">
                Characteristic Opening Structures
              </div>
              <ul className="space-y-1.5 text-xs font-mono text-[var(--text-primary)]">
                {activeChar.preferredOpenings.map((op) => (
                  <li key={op} className="px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    {op}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <p className="text-xs text-[var(--text-muted)] pt-1">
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
    <div className="space-y-4 max-w-6xl mx-auto w-full" data-testid="chess-masters-roster">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-[var(--text-primary)] flex flex-wrap items-center gap-2 font-display">
            <Trophy size={18} className="text-[var(--accent)] shrink-0" />
            <span>Grandmaster Characters Roster</span>
            <span className="text-xs px-2.5 py-0.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] font-semibold shrink-0 whitespace-nowrap tabular-nums">
              {ALL_CHESS_MASTERS.length} Masters
            </span>
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-1.5 leading-relaxed">
            Challenge world champions, modern professionals, historical legends, and rising prodigies. Win cleanly with 0 hints or takebacks for 3 stars.
          </p>
        </div>
        <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--warning-soft)] border border-[var(--warning-border)] text-[var(--warning)] text-xs font-semibold shrink-0 self-start sm:self-auto tabular-nums">
          <Star size={14} className="fill-current" />
          <span>{totalStars} Total Stars</span>
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin" role="tablist" aria-label="Filter masters by category">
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
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 border transition-colors flex items-center gap-2 ${
                isSelected
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-default)]'
              }`}
            >
              <span>{category}</span>
              <span className={`text-xs px-1.5 py-0.5 rounded-md tabular-nums ${isSelected ? 'bg-black/20 text-[var(--accent-fg)]' : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'}`}>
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
              className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col justify-between gap-3.5 hover:border-[var(--accent-border)] transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <div className="rounded-xl p-0.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shrink-0">
                    <MasterAvatarSvg characterId={gm.id} size={64} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[var(--warning-soft)] text-[var(--warning)] border border-[var(--warning-border)]">
                          {gm.title}
                        </span>
                        <span className="text-xs font-medium px-2 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                          {gm.federation}
                        </span>
                      </div>
                      <StarRow count={stars} size={13} />
                    </div>
                    <h4 className="font-bold text-sm text-[var(--text-primary)] mt-1 break-words leading-snug">
                      {gm.name}
                    </h4>
                    <div className="text-xs text-[var(--text-muted)] mt-0.5">
                      <span className="font-semibold font-mono tabular-nums text-[var(--text-primary)]">{gm.rating}</span>{' '}
                      <span>({gm.ratingScale})</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--accent)] font-semibold break-words leading-snug">
                    {gm.playingStyle}
                  </span>
                </div>

                <ExpandableText text={gm.bio} previewLength={110} style={{ fontSize: 12 }} />

                <div className="flex items-center justify-between text-xs text-[var(--text-muted)] pt-0.5 tabular-nums">
                  <span className="px-2 py-0.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium">
                    {categoryLabel}
                  </span>
                  <span>
                    Record: {stats.wins || 0}W / {stats.draws || 0}D / {stats.losses || 0}L
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2.5 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  data-testid={`open-char-${gm.id}`}
                  onClick={() => setActiveId(gm.id)}
                  className="flex-1 min-h-[48px] py-2 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-default)] text-xs font-semibold text-[var(--text-primary)] transition-colors"
                >
                  View Profile
                </button>
                <button
                  type="button"
                  data-testid={`quick-challenge-${gm.id}`}
                  onClick={() => onChallengeCharacter?.(gm.id)}
                  className="flex-1 min-h-[48px] py-2 px-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Swords size={14} /> Play
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5 pt-1">
        <Sparkles size={14} className="text-[var(--accent)] shrink-0" />
        <span>Original cartoon illustrations inspired by chess masters. Ratings reflect FIDE Classical Standard lists or historical peak ratings.</span>
      </p>
    </div>
  );
}
