import React from 'react';
import {
  Heart,
  ShoppingBag,
  ThumbsUp,
  Store,
  Eye,
  Star,
  Clock,
  Wind,
} from 'lucide-react';
import ScentImageGallery from './ScentImageGallery';
import { FAMILY_LABELS, TYPE_LABELS, formatNgn } from './scentUtils';

export default function ScentCard({
  item,
  budgetCeiling = null,
  onToggleWatchList,
  onOpenDetail,
  onLogPurchase,
  onIncrementCompliment,
  onToggleVenture,
  onRate,
}) {
  const shelf = item.shelf || null;
  const isWatched = Boolean(shelf);
  const isOwned = shelf?.status === 'owned';
  const variants = Array.isArray(item.matchingVariants) && item.matchingVariants.length
    ? item.matchingVariants
    : item.variants || [];

  const sortedVariants = [...variants].sort(
    (a, b) => (a.minNgn ?? a.priceNgn) - (b.minNgn ?? b.priceNgn)
  );

  const minDisplay = item.effectiveMinNgn ?? item.minNgn;
  const maxDisplay = item.effectiveMaxNgn ?? item.maxNgn;
  const priceText =
    minDisplay === maxDisplay
      ? formatNgn(minDisplay)
      : `${formatNgn(minDisplay)} – ${formatNgn(maxDisplay)}`;

  const notesSummary = [
    ...(item.notes?.top || []).slice(0, 2),
    ...(item.notes?.heart || []).slice(0, 1),
    ...(item.notes?.base || []).slice(0, 2),
  ].join(' · ');

  return (
    <article
      data-testid={`scent-card-${item.slug}`}
      className="flex flex-col h-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-sm hover:border-[var(--border-strong)] transition-all"
    >
      {/* Top Amazon-style Image Stage + Watch Heart Badge */}
      <div className="relative">
        <ScentImageGallery item={item} variant="card" onOpenDetail={onOpenDetail} />
        <button
          type="button"
          onClick={() => onToggleWatchList(item)}
          aria-pressed={isWatched}
          aria-label={isWatched ? `Remove ${item.name} from Watch List` : `Add ${item.name} to Watch List`}
          title={isWatched ? 'Remove from Watch List' : 'Add to Watch List'}
          className={`absolute top-2 right-2 z-20 w-8 h-8 rounded-full border flex items-center justify-center shadow-sm transition-colors ${
            isWatched
              ? 'bg-[var(--danger)] text-white border-[var(--danger)] hover:opacity-90'
              : 'bg-[var(--bg-surface)]/90 text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--danger)]'
          }`}
        >
          <Heart className={`w-4 h-4 ${isWatched ? 'fill-current' : ''}`} />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 flex flex-col mt-3 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                {item.house}
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-inset)] text-[var(--text-muted)] border border-[var(--border-subtle)]">
                {TYPE_LABELS[item.type] || item.type}
              </span>
              {item.isCustom && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent-tint)] text-[var(--accent-text)] font-medium">
                  Custom
                </span>
              )}
            </div>
            <h3
              onClick={() => onOpenDetail(item)}
              className="text-sm font-semibold text-[var(--text-primary)] leading-snug mt-0.5 line-clamp-1 cursor-pointer hover:text-[var(--accent-text)] transition-colors"
              title={`${item.house} ${item.name}`}
            >
              {item.name}
            </h3>
          </div>

          <button
            type="button"
            onClick={() => onOpenDetail(item)}
            className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-inset)] transition-colors"
            title="View photos, pairings, and edit prices"
          >
            <Eye className="w-3 h-3" />
            Details
          </button>
        </div>

        {/* Price + Estimate Tag */}
        <div className="flex items-baseline justify-between gap-2 flex-wrap">
          <span className="text-base font-bold tabular-nums text-[var(--text-primary)]">
            {priceText}
          </span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--bg-inset)] text-[var(--text-muted)] border border-[var(--border-subtle)]">
            {item.priceIsEstimate !== false ? 'Est. price · editable' : 'Your price'}
          </span>
        </div>

        {/* Multi-Size Variants (highlighting Small Bottles in budget) */}
        {sortedVariants.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {sortedVariants.slice(0, 3).map((v) => {
              const vPrice = v.priceNgn ?? v.minNgn;
              const isSmallFit =
                v.sizeBucket === 'small' &&
                (!budgetCeiling || (v.minNgn ?? vPrice) <= budgetCeiling);
              return (
                <span
                  key={v.id || `${v.sizeMl}-${vPrice}`}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border tabular-nums ${
                    isSmallFit
                      ? 'bg-[var(--success-tint)] text-[var(--success)] border-[var(--success)]/30'
                      : 'bg-[var(--bg-inset)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                  }`}
                >
                  <span>{v.sizeMl}ml</span>
                  <span className="opacity-60">·</span>
                  <span>{formatNgn(vPrice)}</span>
                </span>
              );
            })}
          </div>
        )}

        {/* Notes & Specs */}
        <div className="text-xs text-[var(--text-secondary)] line-clamp-1" title={notesSummary}>
          {notesSummary || FAMILY_LABELS[item.family] || item.family}
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] pt-0.5">
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {item.longevityHours}h
          </span>
          <span className="inline-flex items-center gap-1">
            <Wind className="w-3 h-3" />
            {item.projectionScore}/5 proj
          </span>
          <span className="truncate">{FAMILY_LABELS[item.family] || item.family}</span>
        </div>

        {/* Optional rating row when saved */}
        {isWatched && onRate && (
          <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[var(--border-subtle)]">
            <span className="text-[var(--text-muted)]">
              {isOwned ? 'Owned' : shelf.status === 'tested' ? 'Tested' : 'On Watch List'}
            </span>
            <div className="flex items-center gap-0.5" aria-label="Rate perfume">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => onRate(item, star)}
                  aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
                  className="p-0.5 text-[var(--text-muted)] hover:text-amber-500 transition-colors"
                >
                  <Star
                    className={`w-3.5 h-3.5 ${
                      (shelf?.rating || 0) >= star ? 'fill-amber-400 text-amber-400' : ''
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Fixed 2x2 Aligned 4-Button Action Footer (zero ragged wrapping on desktop/mobile) */}
      <div
        data-testid={`card-actions-${item.slug}`}
        className="grid grid-cols-2 gap-1.5 mt-3 pt-3 border-t border-[var(--border-subtle)]"
      >
        <button
          type="button"
          onClick={() => onToggleWatchList(item)}
          className={`h-8 px-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap truncate transition-colors ${
            isWatched
              ? 'bg-[var(--danger-tint)] text-[var(--danger)] border-[var(--danger)]/30 hover:bg-[var(--danger)] hover:text-white'
              : 'bg-[var(--bg-inset)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)] hover:text-[var(--accent-text)]'
          }`}
        >
          <Heart className={`w-3.5 h-3.5 shrink-0 ${isWatched ? 'fill-current' : ''}`} />
          <span className="truncate">{isWatched ? 'Remove Watch' : 'Watch List'}</span>
        </button>

        <button
          type="button"
          onClick={() => onLogPurchase(item)}
          className={`h-8 px-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap truncate transition-colors ${
            isOwned
              ? 'bg-[var(--success-tint)] text-[var(--success)] border-[var(--success)]/30'
              : 'bg-[var(--bg-inset)] text-[var(--text-primary)] border-[var(--border-subtle)] hover:border-[var(--accent)]'
          }`}
        >
          <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{isOwned ? 'Bought' : 'Log Purchase'}</span>
        </button>

        <button
          type="button"
          onClick={() => onIncrementCompliment(item)}
          className="h-8 px-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] inline-flex items-center justify-center gap-1.5 whitespace-nowrap truncate transition-colors"
        >
          <ThumbsUp className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">+1 ({shelf?.complimentsCount || 0})</span>
        </button>

        <button
          type="button"
          onClick={() => onToggleVenture(item)}
          className={`h-8 px-2 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap truncate transition-colors ${
            shelf?.couldSellInVenture
              ? 'bg-[var(--accent-tint)] text-[var(--accent-text)] border-[var(--accent)]/40'
              : 'bg-[var(--bg-inset)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Store className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Could Sell</span>
        </button>
      </div>
    </article>
  );
}
