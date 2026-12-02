import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ZoomIn,
  X,
  Trash2,
  Camera,
  Package,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';
import { FAMILY_ACCENT_GRADIENTS, IMAGE_LABEL_META } from './scentUtils';

const CARD_PRIORITY = { out_of_carton: 0, in_carton: 1, other: 2 };

export default function ScentImageGallery({
  item,
  variant = 'card', // 'card' | 'detail'
  onOpenDetail,
  onDeleteImage,
  onMoveImage,
  onChangeLabel,
  onStartReplace,
  deletingImageId = null,
}) {
  const rawImages = Array.isArray(item?.images) ? item.images : [];

  const images = useMemo(() => {
    if (variant !== 'card') {
      return [...rawImages].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    }
    return [...rawImages].sort(
      (a, b) =>
        (CARD_PRIORITY[a.label] ?? 2) - (CARD_PRIORITY[b.label] ?? 2) ||
        (a.order ?? 0) - (b.order ?? 0)
    );
  }, [rawImages, variant]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const stageImgRef = useRef(null);

  useEffect(() => {
    if (activeIndex >= images.length) {
      setActiveIndex(0);
    }
  }, [images.length, activeIndex, item?.slug]);

  useEffect(() => {
    if (!lightboxOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setLightboxOpen(false);
      }
      if (e.key === 'ArrowRight' && images.length > 1) {
        setActiveIndex((prev) => (prev + 1) % images.length);
      }
      if (e.key === 'ArrowLeft' && images.length > 1) {
        setActiveIndex((prev) => (prev - 1 + images.length) % images.length);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [lightboxOpen, images.length]);

  const activeImage = images[activeIndex] || null;
  const labelMeta = activeImage ? IMAGE_LABEL_META[activeImage.label] || IMAGE_LABEL_META.other : null;
  const gradient = FAMILY_ACCENT_GRADIENTS[item?.family] || FAMILY_ACCENT_GRADIENTS.fresh_citrus;
  const initials = `${(item?.house || 'S').slice(0, 1)}${(item?.name || 'G').slice(0, 1)}`.toUpperCase();

  const stageHeightClass = variant === 'detail' ? 'h-64 sm:h-72' : 'h-44';

  const stageWebp =
    variant === 'detail'
      ? activeImage?.detailUrl || activeImage?.url || ''
      : activeImage?.cardUrl || activeImage?.url || '';
  const stageFallback = activeImage?.fallbackUrl || activeImage?.url || '';

  useEffect(() => {
    const imgEl = stageImgRef.current;
    if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
      setImgLoaded(true);
      setImgError(false);
    } else {
      setImgLoaded(false);
      setImgError(false);
    }
  }, [stageWebp, stageFallback]);

  const handleStageClick = () => {
    if (variant === 'card' && onOpenDetail) {
      onOpenDetail(item);
    } else if (variant === 'detail' && activeImage && !imgError) {
      setLightboxOpen(true);
    }
  };

  const handleStageKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleStageClick();
    } else if (variant === 'detail' && images.length > 1) {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % images.length);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 + images.length) % images.length);
      }
    }
  };

  return (
    <div className="space-y-2">
      {/* Main Image Stage (reserved aspect/height to avoid CLS) */}
      <div
        role="button"
        tabIndex={0}
        onClick={handleStageClick}
        onKeyDown={handleStageKeyDown}
        aria-label={
          variant === 'card'
            ? `Open details and photos for ${item?.house} ${item?.name}`
            : `Zoom image of ${item?.name}`
        }
        className={`group relative w-full ${stageHeightClass} rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-inset)] flex items-center justify-center cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--accent)]`}
      >
        <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${gradient}`} />

        {activeImage && !imgError ? (
          <>
            {!imgLoaded && (
              <div className="absolute inset-0 animate-pulse bg-[var(--bg-elevated)]" />
            )}
            <picture
              key={stageWebp || stageFallback}
              className="relative z-10 w-full h-full flex items-center justify-center"
            >
              {stageWebp && <source type="image/webp" srcSet={stageWebp} />}
              <img
                ref={stageImgRef}
                src={stageFallback}
                alt={`${item?.house} ${item?.name} (${labelMeta?.text || 'Photo'})`}
                loading="lazy"
                decoding="async"
                onLoad={() => setImgLoaded(true)}
                onError={() => setImgError(true)}
                className={`w-full h-full object-contain p-2 transition-transform duration-300 group-hover:scale-[1.03] ${
                  imgLoaded ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </picture>
            {labelMeta && (
              <span
                className={`absolute top-2 left-2 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border backdrop-blur-sm ${labelMeta.badgeClass}`}
              >
                <Package className="w-3 h-3" />
                {labelMeta.text}
              </span>
            )}
            {variant === 'detail' && (
              <span className="absolute bottom-2 right-2 z-20 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium bg-[var(--bg-surface)]/90 text-[var(--text-primary)] border border-[var(--border-subtle)] shadow-sm">
                <ZoomIn className="w-3.5 h-3.5" />
                Zoom
              </span>
            )}
          </>
        ) : (
          /* Styled bottle placeholder displaying house + perfume name cleanly */
          <div className="relative z-10 flex flex-col items-center justify-center text-center px-4 select-none max-w-full">
            <div className="relative flex flex-col items-center">
              <div className="w-6 h-3 rounded-t-sm bg-[var(--text-primary)]/20 border border-[var(--border-strong)]" />
              <div className="w-4 h-1.5 bg-[var(--border-strong)]" />
              <div className="w-20 h-20 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/90 shadow-sm flex flex-col items-center justify-center px-2">
                <span className="text-xs font-bold tracking-wider text-[var(--accent-text)]">
                  {initials}
                </span>
                <span className="text-[10px] font-medium text-[var(--text-primary)] line-clamp-2 leading-tight mt-0.5">
                  {item?.name}
                </span>
              </div>
            </div>
            <span className="mt-2 inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors">
              <Camera className="w-3 h-3" />
              {images.length === 0 ? 'No photo yet · Tap to add' : 'Preview unavailable'}
            </span>
          </div>
        )}
      </div>

      {/* Amazon-style Thumbnail Strip (In Carton / Out of Carton / Other) */}
      {images.length > 0 && (
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
          role="tablist"
          aria-label="Bottle photos"
        >
          {images.map((img, idx) => {
            const selected = idx === activeIndex;
            const meta = IMAGE_LABEL_META[img.label] || IMAGE_LABEL_META.other;
            const thumbWebp = img.thumbUrl || img.cardUrl || img.url;
            const thumbFallback = img.fallbackUrl || img.url;
            return (
              <div key={img.id || idx} className="relative shrink-0 group/thumb pt-1">
                <button
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  title={meta.text}
                  onMouseEnter={() => variant === 'card' && setActiveIndex(idx)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveIndex(idx);
                  }}
                  className={`relative w-12 h-12 rounded-lg overflow-hidden border transition-all bg-[var(--bg-inset)] flex items-center justify-center ${
                    selected
                      ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/30'
                      : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <picture className="w-full h-full">
                    {thumbWebp && <source type="image/webp" srcSet={thumbWebp} />}
                    <img
                      src={thumbFallback}
                      alt={`${item?.name} ${meta.text}`}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </picture>
                  <span className="absolute inset-x-0 bottom-0 bg-black/65 text-white text-[8px] leading-tight py-0.5 px-0.5 truncate text-center">
                    {meta.text === 'In Carton' ? 'Carton' : meta.text === 'Out of Carton' ? 'Bottle' : 'Other'}
                  </span>
                </button>
                {variant === 'detail' && onDeleteImage && (
                  <button
                    type="button"
                    disabled={deletingImageId === img.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteImage(img.id);
                    }}
                    aria-label={`Delete ${meta.text} photo`}
                    className="absolute -top-0.5 -right-1 w-5 h-5 rounded-full bg-[var(--danger)] text-white flex items-center justify-center shadow opacity-90 hover:opacity-100"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            );
          })}
          {variant === 'card' && images.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenDetail && onOpenDetail(item)}
              className="shrink-0 h-12 mt-1 px-2 rounded-lg border border-dashed border-[var(--border-subtle)] text-[10px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
            >
              + Photo
            </button>
          )}
        </div>
      )}

      {/* Detail Active Photo Controls (Label Edit, Reorder, Replace) & Attribution */}
      {variant === 'detail' && activeImage && (
        <div className="space-y-1.5 text-[11px]">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5">
            <div className="flex items-center gap-1.5">
              <span className="text-[var(--text-muted)]">Label:</span>
              <select
                value={activeImage.label}
                onChange={(e) => onChangeLabel?.(activeImage.id, e.target.value)}
                aria-label="Active photo label"
                className="px-1.5 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] text-[11px]"
              >
                <option value="out_of_carton">Out of Carton</option>
                <option value="in_carton">In Carton</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div className="flex items-center gap-1">
              {images.length > 1 && onMoveImage && (
                <>
                  <button
                    type="button"
                    disabled={activeIndex === 0}
                    onClick={() => {
                      onMoveImage(activeIndex, -1);
                      setActiveIndex((prev) => Math.max(0, prev - 1));
                    }}
                    title="Move photo left"
                    aria-label="Move photo left"
                    className="p-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] disabled:opacity-35 hover:border-[var(--accent)]"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={activeIndex >= images.length - 1}
                    onClick={() => {
                      onMoveImage(activeIndex, 1);
                      setActiveIndex((prev) => Math.min(images.length - 1, prev + 1));
                    }}
                    title="Move photo right"
                    aria-label="Move photo right"
                    className="p-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] disabled:opacity-35 hover:border-[var(--accent)]"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              {onStartReplace && (
                <button
                  type="button"
                  onClick={() => onStartReplace(activeImage)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent)]"
                >
                  <RefreshCw className="w-3 h-3" />
                  Replace
                </button>
              )}
            </div>
          </div>

          {(activeImage.sourceSite || activeImage.license || activeImage.attribution) && (
            <div className="text-[11px] text-[var(--text-muted)] px-0.5 flex flex-wrap items-center gap-1">
              <span>Image source:</span>
              {activeImage.sourceUrl ? (
                <a
                  href={activeImage.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[var(--accent-text)] hover:underline"
                >
                  {activeImage.sourceSite || activeImage.attribution || 'Source'}
                </a>
              ) : (
                <span>{activeImage.sourceSite || activeImage.attribution}</span>
              )}
              {activeImage.license && <span>· {activeImage.license}</span>}
              {activeImage.attribution && activeImage.attribution !== activeImage.sourceSite && (
                <span>· {activeImage.attribution}</span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Lightbox Zoom Overlay (Detail View) */}
      {lightboxOpen && activeImage && (
        <div
          className="fixed inset-0 z-[80] bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`${item?.house} ${item?.name} zoomed image`}
        >
          <div className="w-full max-w-3xl flex items-center justify-between text-white mb-3">
            <div className="flex items-center gap-2 text-sm">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span className="font-semibold">{item?.house} — {item?.name}</span>
              {labelMeta && (
                <span className="px-2 py-0.5 rounded-full text-xs bg-white/15">
                  {labelMeta.text}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white"
              aria-label="Close zoom view"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            className="relative max-w-3xl max-h-[75vh] w-full flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <picture className="max-h-[75vh] max-w-full flex items-center justify-center">
              {(activeImage.detailUrl || activeImage.url) && (
                <source type="image/webp" srcSet={activeImage.detailUrl || activeImage.url} />
              )}
              <img
                src={activeImage.fallbackUrl || activeImage.url}
                alt={`${item?.name} zoomed`}
                className="max-h-[75vh] max-w-full object-contain rounded-xl shadow-2xl"
              />
            </picture>
          </div>

          {images.length > 1 && (
            <div className="flex items-center gap-2 mt-4" onClick={(e) => e.stopPropagation()}>
              {images.map((img, i) => (
                <button
                  key={img.id || i}
                  type="button"
                  onClick={() => setActiveIndex(i)}
                  className={`w-14 h-14 rounded-lg overflow-hidden border-2 ${
                    i === activeIndex ? 'border-white' : 'border-transparent opacity-60 hover:opacity-100'
                  }`}
                >
                  <img
                    src={img.thumbUrl || img.fallbackUrl || img.url}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
