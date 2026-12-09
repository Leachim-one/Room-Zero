import React, { forwardRef, useEffect, useId, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  MoreHorizontal,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Info,
  Loader2,
  X,
} from 'lucide-react';

/**
 * Primary interactive button — enforces >= 44px touch height and calm studio hierarchy.
 * Rule: max one variant="primary" per view or card footer.
 */
export const Button = forwardRef(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    fullWidth = false,
    leftIcon: LeftIcon = null,
    rightIcon: RightIcon = null,
    icon: Icon = null,
    children,
    className = '',
    style,
    type = 'button',
    ...props
  },
  ref
) {
  const isDisabled = disabled || loading;
  const LeadingIcon = LeftIcon || Icon;

  const variants = {
    primary: {
      background: 'var(--accent)',
      color: 'var(--accent-ink)',
      border: '1px solid transparent',
      fontWeight: 600,
    },
    secondary: {
      background: 'var(--bg-elevated)',
      color: 'var(--text-primary)',
      border: '1px solid var(--border-strong)',
      fontWeight: 500,
    },
    tertiary: {
      background: 'transparent',
      color: 'var(--text-secondary)',
      border: '1px solid transparent',
      fontWeight: 500,
    },
    destructive: {
      background: 'var(--danger-tint)',
      color: 'var(--danger-text)',
      border: '1px solid var(--danger-border)',
      fontWeight: 600,
    },
  };

  const v = variants[variant] || variants.primary;
  const minHeight = size === 'lg' ? 48 : 44;
  const paddingX = size === 'sm' ? 12 : size === 'lg' ? 20 : 16;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        minHeight,
        minWidth: 44,
        padding: `10px ${paddingX}px`,
        width: fullWidth ? '100%' : undefined,
        borderRadius: 'var(--r-md)',
        fontFamily: 'var(--font-sans)',
        fontSize: 14,
        lineHeight: 1.25,
        cursor: isDisabled ? 'not-allowed' : 'pointer',
        opacity: isDisabled ? 0.52 : 1,
        transition: 'background-color 140ms ease, border-color 140ms ease, opacity 140ms ease',
        whiteSpace: 'nowrap',
        ...v,
        ...style,
      }}
      {...props}
    >
      {loading ? (
        <Loader2 size={16} strokeWidth={1.75} className="animate-spin shrink-0" />
      ) : LeadingIcon ? (
        <LeadingIcon size={16} strokeWidth={1.75} style={{ flexShrink: 0 }} />
      ) : null}
      <span>{children}</span>
      {!loading && RightIcon ? <RightIcon size={16} strokeWidth={1.75} style={{ flexShrink: 0 }} /> : null}
    </button>
  );
});

/** Square >=44x44 icon action button */
export const IconButton = forwardRef(function IconButton(
  {
    label,
    icon: Icon,
    variant = 'secondary',
    active = false,
    size = 44,
    children,
    className = '',
    style,
    ...props
  },
  ref
) {
  const isGhost = variant === 'tertiary';
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: Math.max(44, size),
        minHeight: Math.max(44, size),
        padding: 0,
        borderRadius: 'var(--r-md)',
        border: active
          ? '1px solid var(--accent-border)'
          : isGhost
          ? '1px solid transparent'
          : '1px solid var(--border-subtle)',
        background: active ? 'var(--accent-tint)' : isGhost ? 'transparent' : 'var(--bg-surface)',
        color: active ? 'var(--accent-text)' : 'var(--text-primary)',
        cursor: 'pointer',
        flexShrink: 0,
        ...style,
      }}
      {...props}
    >
      {Icon ? <Icon size={18} strokeWidth={1.75} /> : children}
    </button>
  );
});

/**
 * Stacked Mobile-Safe Page Header (prevents O2/O5 narrow-screen title squeezing).
 * Stacks optional back link ABOVE heading + wraps actions gracefully.
 */
export function PageHeader({
  eyebrow,
  title,
  subtitle,
  backLabel,
  onBack,
  backTestId,
  actions,
  metaRow,
  className = '',
  style,
}) {
  return (
    <header
      className={className}
      style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16, ...style }}
    >
      {backLabel && (
        <div>
          <button
            type="button"
            data-testid={backTestId}
            onClick={onBack}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              minHeight: 44,
              padding: '8px 12px 8px 8px',
              marginLeft: -8,
              borderRadius: 'var(--r-md)',
              border: 'none',
              background: 'transparent',
              color: 'var(--text-secondary)',
              fontSize: 14,
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            <ArrowLeft size={16} strokeWidth={1.75} />
            <span>{backLabel}</span>
          </button>
        </div>
      )}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div style={{ minWidth: 0, flex: '1 1 260px' }}>
          {eyebrow && (
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--accent-text)',
                marginBottom: 4,
              }}
            >
              {eyebrow}
            </div>
          )}
          <h1
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 'var(--text-h1)',
              fontWeight: 700,
              lineHeight: 1.18,
              color: 'var(--text-primary)',
              margin: 0,
            }}
          >
            {title}
          </h1>
          {subtitle && (
            <p
              className="rz-prose"
              style={{
                margin: '6px 0 0',
                fontSize: 14,
                color: 'var(--text-secondary)',
                lineHeight: 1.45,
              }}
            >
              {subtitle}
            </p>
          )}
          {metaRow && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              {metaRow}
            </div>
          )}
        </div>

        {actions && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}

/**
 * Scrollable, snap-aligned Tab Strip with dynamic canvas edge fades, active scroll-into-view,
 * optional sticky header pinning, and an automatic More bottom-sheet trigger when items > 4.
 */
export function Tabs({
  items,
  tabs,
  activeId,
  onChange,
  ariaLabel = 'Section tabs',
  overflowSheetTitle = 'All sections',
  moreTestId,
  sticky = false,
  className = '',
  style,
}) {
  const normalized = (tabs || items || []).map((t) => ({
    ...t,
    id: t.id ?? t.key,
  }));
  const scrollerRef = useRef(null);
  const btnRefs = useRef({});
  const [fadeLeft, setFadeLeft] = useState(false);
  const [fadeRight, setFadeRight] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  const updateFades = () => {
    const el = scrollerRef.current;
    if (!el) return;
    setFadeLeft(el.scrollLeft > 4);
    setFadeRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    updateFades();
    const el = scrollerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(updateFades);
    ro.observe(el);
    return () => ro.disconnect();
  }, [normalized.length]);

  useEffect(() => {
    const activeBtn = btnRefs.current[activeId];
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [activeId]);

  const showOverflowTrigger = normalized.length > 3;

  return (
    <div
      className={className}
      style={{
        position: sticky ? 'sticky' : 'relative',
        top: sticky ? 'calc(var(--header-h, 56px) + var(--safe-top, 0px))' : undefined,
        zIndex: sticky ? 'var(--z-sticky, 20)' : undefined,
        background: sticky ? 'var(--bg-canvas)' : undefined,
        paddingTop: sticky ? 4 : undefined,
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
        boxSizing: 'border-box',
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        ...style,
      }}
    >
      <div style={{ position: 'relative', flex: 1, minWidth: 0, maxWidth: '100%' }}>
        <div
          role="tablist"
          aria-label={ariaLabel}
          ref={scrollerRef}
          onScroll={updateFades}
          className="rz-tabs-scroller"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            overflowX: 'auto',
            scrollSnapType: 'x proximity',
            WebkitOverflowScrolling: 'touch',
            maxWidth: '100%',
            paddingBottom: 2,
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          {normalized.map((item, idx) => {
            const isActive = item.id === activeId;
            const Icon = item.icon;
            const handleTabKeyDown = (e) => {
              let nextIdx = -1;
              if (e.key === 'ArrowRight') nextIdx = (idx + 1) % normalized.length;
              else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + normalized.length) % normalized.length;
              else if (e.key === 'Home') nextIdx = 0;
              else if (e.key === 'End') nextIdx = normalized.length - 1;
              if (nextIdx !== -1) {
                e.preventDefault();
                const next = normalized[nextIdx];
                onChange?.(next.id, next);
                setTimeout(() => btnRefs.current[next.id]?.focus(), 20);
              }
            };
            return (
              <button
                key={item.id}
                ref={(node) => {
                  btnRefs.current[item.id] = node;
                }}
                type="button"
                role="tab"
                aria-selected={isActive}
                tabIndex={isActive ? 0 : -1}
                data-testid={item.testId}
                onClick={() => onChange?.(item.id, item)}
                onKeyDown={handleTabKeyDown}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  minHeight: 48,
                  minWidth: 48,
                  padding: '10px 14px',
                  border: 'none',
                  borderBottom: isActive ? '2px solid var(--accent)' : '2px solid transparent',
                  marginBottom: -1,
                  borderRadius: 'var(--r-sm) var(--r-sm) 0 0',
                  background: isActive ? 'var(--accent-tint)' : 'transparent',
                  color: isActive ? 'var(--text-primary)' : 'var(--text-muted)',
                  fontWeight: isActive ? 600 : 500,
                  fontSize: 14,
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  scrollSnapAlign: 'start',
                  cursor: 'pointer',
                }}
              >
                {Icon && (
                  <Icon
                    size={16}
                    strokeWidth={1.75}
                    style={{ color: isActive ? 'var(--accent-text)' : 'currentColor', flexShrink: 0 }}
                  />
                )}
                <span>{item.label}</span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className="rz-num"
                    style={{
                      minWidth: 20,
                      height: 20,
                      padding: '0 6px',
                      borderRadius: 'var(--r-full)',
                      background: 'var(--accent)',
                      color: 'var(--accent-ink)',
                      fontSize: 12,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {fadeLeft && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              bottom: 1,
              width: 24,
              pointerEvents: 'none',
              background: 'linear-gradient(to right, var(--bg-canvas), transparent)',
            }}
          />
        )}
        {fadeRight && (
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              right: 0,
              top: 0,
              bottom: 1,
              width: 24,
              pointerEvents: 'none',
              background: 'linear-gradient(to left, var(--bg-canvas), transparent)',
            }}
          />
        )}
      </div>

      {showOverflowTrigger && (
        <span className="md:hidden shrink-0 inline-flex">
          <IconButton
            label={overflowSheetTitle}
            icon={MoreHorizontal}
            variant="tertiary"
            data-testid={moreTestId}
            onClick={() => setSheetOpen(true)}
            style={{ borderBottom: '1px solid var(--border-subtle)', borderRadius: 'var(--r-sm) var(--r-sm) 0 0' }}
          />
        </span>
      )}

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={overflowSheetTitle}
      >
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {normalized.map((item) => {
            const isActive = item.id === activeId;
            return (
              <ListRow
                key={item.id}
                title={item.label}
                icon={item.icon}
                onClick={() => {
                  onChange?.(item.id, item);
                  setSheetOpen(false);
                }}
                trailing={
                  isActive ? <Chip tone="accent">Active</Chip> : null
                }
              />
            );
          })}
        </div>
      </BottomSheet>
    </div>
  );
}

/**
 * Wraps tabbed page content so mobile users can swipe left/right between sub-pages,
 * while ignoring gestures starting inside interactive boards, canvases, sliders, inputs,
 * or horizontally scrollable tables.
 */
export function SwipeableTabArea({
  items,
  tabs,
  activeId,
  onChange,
  children,
  className = '',
  style,
}) {
  const normalized = (tabs || items || []).map((t) => ({
    ...t,
    id: t.id ?? t.key,
  }));
  const touchStartRef = useRef(null);

  const shouldIgnoreSwipe = (target) => {
    if (!target || typeof target.closest !== 'function') return false;
    if (
      target.closest(
        '[data-no-tab-swipe], .chess-board-wrap, [data-boardid], canvas, input, textarea, select, [role="slider"]'
      )
    ) {
      return true;
    }
    let cur = target;
    while (cur && cur !== document.body) {
      if (cur.scrollWidth && cur.clientWidth && cur.scrollWidth > cur.clientWidth + 4) {
        const overflowX =
          typeof window !== 'undefined' ? window.getComputedStyle(cur).overflowX : '';
        if (overflowX === 'auto' || overflowX === 'scroll') return true;
      }
      cur = cur.parentElement;
    }
    return false;
  };

  const handleTouchStart = (e) => {
    if (e.touches?.length !== 1) return;
    if (shouldIgnoreSwipe(e.target)) {
      touchStartRef.current = null;
      return;
    }
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY, ts: Date.now() };
  };

  const handleTouchEnd = (e) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || !e.changedTouches?.length) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const dt = Date.now() - start.ts;
    if (dt > 700 || Math.abs(dx) < 56 || Math.abs(dx) <= Math.abs(dy) * 1.6) {
      return;
    }
    const curIdx = normalized.findIndex((item) => item.id === activeId);
    if (curIdx === -1) return;
    const nextIdx = dx < 0 ? curIdx + 1 : curIdx - 1;
    if (nextIdx >= 0 && nextIdx < normalized.length) {
      const next = normalized[nextIdx];
      onChange?.(next.id, next);
    }
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={className}
      style={{
        minWidth: 0,
        maxWidth: '100%',
        boxSizing: 'border-box',
        touchAction: 'pan-y',
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** Equal-weight SegmentedControl for 2–4 mutually exclusive modes */
export function SegmentedControl({
  options = [],
  value,
  onChange,
  ariaLabel = 'View selector',
  fullWidth = false,
  className = '',
  style,
}) {
  const maxLabelLen = options.reduce((m, o) => Math.max(m, String(o.label || '').length), 0);
  const threeFit = options.length === 3 && maxLabelLen <= 12;
  const fixedCols = options.length <= 2 || threeFit;
  const minTrack = options.length <= 2 ? 0 : maxLabelLen > 9 ? 140 : 76;

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={className}
      style={{
        display: 'grid',
        gridTemplateColumns: fixedCols
          ? `repeat(${Math.max(1, options.length)}, minmax(0, 1fr))`
          : `repeat(auto-fit, minmax(min(100%, ${minTrack}px), 1fr))`,
        gap: 4,
        padding: 4,
        width: fullWidth ? '100%' : '100%',
        maxWidth: '100%',
        background: 'var(--bg-inset)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--r-md)',
        ...style,
      }}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        const Icon = opt.icon;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            data-testid={opt.testId}
            onClick={() => onChange?.(opt.id)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: threeFit ? 4 : 6,
              minHeight: 44,
              minWidth: 44,
              padding: threeFit ? '8px 6px' : '8px 10px',
              border: 'none',
              borderRadius: 'var(--r-sm)',
              background: active ? 'var(--bg-surface)' : 'transparent',
              color: active ? 'var(--text-primary)' : 'var(--text-muted)',
              fontWeight: active ? 600 : 500,
              fontSize: threeFit ? 13.5 : 14,
              boxShadow: active ? 'var(--shadow-sm)' : 'none',
              whiteSpace: 'nowrap',
              cursor: 'pointer',
            }}
          >
            {Icon && <Icon size={16} strokeWidth={1.75} style={{ flexShrink: 0 }} />}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Restrained Surface Card */
export function Card({ children, padding = 16, elevated = false, as = 'section', className = '', style, ...props }) {
  const Tag = as;
  return (
    <Tag
      className={className}
      style={{
        background: elevated ? 'var(--bg-elevated)' : 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--r-lg)',
        padding,
        boxShadow: 'var(--shadow-sm)',
        ...style,
      }}
      {...props}
    >
      {children}
    </Tag>
  );
}

/** Hairline Divider-Separated List Row */
export function ListRow({
  title,
  subtitle,
  meta,
  leading,
  trailing,
  icon: Icon,
  onClick,
  divider = true,
  className = '',
  style,
  ...props
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={className}
      style={{
        width: '100%',
        minHeight: 48,
        padding: '12px 4px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        background: 'transparent',
        border: 'none',
        borderBottom: divider ? '1px solid var(--border-subtle)' : 'none',
        textAlign: 'left',
        color: 'var(--text-primary)',
        cursor: onClick ? 'pointer' : 'default',
        ...style,
      }}
      {...props}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
        {leading || (Icon ? (
          <Icon
            size={18}
            strokeWidth={1.75}
            style={{ color: 'var(--text-secondary)', flexShrink: 0 }}
          />
        ) : null)}
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 15, fontWeight: 500, color: 'var(--text-primary)', lineHeight: 1.35 }}>
            {title}
          </div>
          {subtitle && (
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2, lineHeight: 1.4 }}>
              {subtitle}
            </div>
          )}
          {meta && (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
              {meta}
            </div>
          )}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        {trailing}
        {onClick && <ChevronRight size={16} strokeWidth={1.75} style={{ color: 'var(--text-muted)' }} />}
      </div>
    </Tag>
  );
}

/** Restrained status or interactive filter Chip */
export function Chip({
  tone = 'neutral',
  interactive = false,
  active = false,
  onClick,
  children,
  className = '',
  style,
  ...props
}) {
  const tones = {
    neutral: { bg: 'var(--bg-elevated)', fg: 'var(--text-secondary)', bd: 'var(--border-subtle)' },
    accent: { bg: 'var(--accent-tint)', fg: 'var(--accent-text)', bd: 'var(--accent-border)' },
    success: { bg: 'var(--success-tint)', fg: 'var(--success-text)', bd: 'var(--success-border)' },
    warning: { bg: 'var(--warning-tint)', fg: 'var(--warning-text)', bd: 'var(--warning-border)' },
    danger: { bg: 'var(--danger-tint)', fg: 'var(--danger-text)', bd: 'var(--danger-border)' },
    info: { bg: 'var(--info-tint)', fg: 'var(--info-text)', bd: 'var(--info-border)' },
  };
  const t = active ? { bg: 'var(--accent)', fg: 'var(--accent-ink)', bd: 'transparent' } : tones[tone] || tones.neutral;

  if (interactive || onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={className}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          minHeight: 44,
          minWidth: 44,
          padding: '8px 14px',
          borderRadius: 'var(--r-full)',
          background: t.bg,
          color: t.fg,
          border: `1px solid ${t.bd}`,
          fontSize: 13,
          fontWeight: active ? 600 : 500,
          whiteSpace: 'nowrap',
          cursor: 'pointer',
          flexShrink: 0,
          ...style,
        }}
        {...props}
      >
        {children}
      </button>
    );
  }

  return (
    <span
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        minHeight: 28,
        padding: '4px 10px',
        borderRadius: 'var(--r-full)',
        background: t.bg,
        color: t.fg,
        border: `1px solid ${t.bd}`,
        fontSize: 12,
        fontWeight: 500,
        whiteSpace: 'nowrap',
        ...style,
      }}
      {...props}
    >
      {children}
    </span>
  );
}

/** Stacked-mobile Banner (prevents narrow-screen title squeezing) */
export function Banner({
  tone = 'info',
  title,
  description,
  children,
  action,
  onDismiss,
  className = '',
  style,
  ...props
}) {
  const map = {
    info: { icon: Info, bg: 'var(--info-tint)', fg: 'var(--info-text)', bd: 'var(--info-border)' },
    warning: { icon: AlertTriangle, bg: 'var(--warning-tint)', fg: 'var(--warning-text)', bd: 'var(--warning-border)' },
    danger: { icon: AlertCircle, bg: 'var(--danger-tint)', fg: 'var(--danger-text)', bd: 'var(--danger-border)' },
    success: { icon: CheckCircle2, bg: 'var(--success-tint)', fg: 'var(--success-text)', bd: 'var(--success-border)' },
  };
  const cfg = map[tone] || map.info;
  const Icon = cfg.icon;
  const body = children || description;

  return (
    <div
      role="status"
      className={className}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        padding: 16,
        borderRadius: 'var(--r-lg)',
        background: cfg.bg,
        border: `1px solid ${cfg.bd}`,
        ...style,
      }}
      {...props}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0, flex: 1 }}>
          <Icon size={18} strokeWidth={1.75} style={{ color: cfg.fg, marginTop: 2, flexShrink: 0 }} />
          <div style={{ minWidth: 0, flex: 1 }}>
            {title && (
              <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.35 }}>
                {title}
              </div>
            )}
            {body && (
              <div style={{ margin: title ? '4px 0 0' : 0, fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                {body}
              </div>
            )}
          </div>
        </div>
        {onDismiss && <IconButton label="Dismiss notice" icon={X} variant="tertiary" onClick={onDismiss} />}
      </div>
      {action && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {action}
        </div>
      )}
    </div>
  );
}

/** Form Input (>= 44px height, 16px text floor) */
export const Input = forwardRef(function Input(
  { label, hint, error, leftIcon: LeftIcon, style, id, className = '', ...props },
  ref
) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%' }}>
      {label && (
        <label htmlFor={id} style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-primary)' }}>
          {label}
        </label>
      )}
      <div style={{ position: 'relative', width: '100%' }}>
        {LeftIcon && (
          <LeftIcon
            size={18}
            strokeWidth={1.75}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
              pointerEvents: 'none',
            }}
          />
        )}
        <input
          ref={ref}
          id={id}
          aria-invalid={Boolean(error) || undefined}
          className={className}
          style={{
            width: '100%',
            minHeight: 44,
            padding: LeftIcon ? '10px 12px 10px 40px' : '10px 12px',
            borderRadius: 'var(--r-md)',
            border: `1px solid ${error ? 'var(--danger)' : 'var(--border-strong)'}`,
            background: 'var(--bg-surface)',
            color: 'var(--text-primary)',
            fontSize: 16,
            ...style,
          }}
          {...props}
        />
      </div>
      {error ? (
        <span style={{ fontSize: 13, color: 'var(--danger-text)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <AlertCircle size={14} /> {error}
        </span>
      ) : hint ? (
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{hint}</span>
      ) : null}
    </div>
  );
});

/** Form Select (>= 44px height, 16px text floor) */
export const Select = forwardRef(function Select(
  { label, error, children, id, style, className = '', ...props },
  ref
) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%' }}>
      {label && (
        <label htmlFor={id} style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-primary)' }}>
          {label}
        </label>
      )}
      <select
        ref={ref}
        id={id}
        aria-invalid={Boolean(error) || undefined}
        className={className}
        style={{
          width: '100%',
          minHeight: 44,
          padding: '10px 12px',
          borderRadius: 'var(--r-md)',
          border: `1px solid ${error ? 'var(--danger)' : 'var(--border-strong)'}`,
          background: 'var(--bg-surface)',
          color: 'var(--text-primary)',
          fontSize: 16,
          ...style,
        }}
        {...props}
      >
        {children}
      </select>
      {error && <span style={{ fontSize: 13, color: 'var(--danger-text)' }}>{error}</span>}
    </div>
  );
});

/** Form Textarea (16px text floor) */
export const Textarea = forwardRef(function Textarea(
  { label, hint, error, id, rows = 4, style, className = '', ...props },
  ref
) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%' }}>
      {label && (
        <label htmlFor={id} style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-primary)' }}>
          {label}
        </label>
      )}
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        aria-invalid={Boolean(error) || undefined}
        className={className}
        style={{
          width: '100%',
          minHeight: Math.max(96, rows * 28),
          padding: 12,
          borderRadius: 'var(--r-md)',
          border: `1px solid ${error ? 'var(--danger)' : 'var(--border-strong)'}`,
          background: 'var(--bg-surface)',
          color: 'var(--text-primary)',
          fontSize: 16,
          resize: 'vertical',
          ...style,
        }}
        {...props}
      />
      {error ? (
        <span style={{ fontSize: 13, color: 'var(--danger-text)' }}>{error}</span>
      ) : hint ? (
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{hint}</span>
      ) : null}
    </div>
  );
});

/** Accessible Switch with >= 44x44px hit box */
export function Switch({
  checked = false,
  onChange,
  disabled = false,
  label,
  description,
  testId,
  id: providedId,
}) {
  const autoId = useId();
  const labelId = providedId || autoId;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        minHeight: 48,
      }}
    >
      {(label || description) && (
        <div style={{ minWidth: 0, flex: 1 }}>
          {label && (
            <label
              htmlFor={labelId}
              style={{
                display: 'block',
                fontSize: 14,
                fontWeight: 500,
                color: 'var(--text-primary)',
                cursor: disabled ? 'not-allowed' : 'pointer',
              }}
            >
              {label}
            </label>
          )}
          {description && (
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
              {description}
            </div>
          )}
        </div>
      )}

      <button
        id={labelId}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        data-testid={testId}
        onClick={() => !disabled && onChange?.(!checked)}
        style={{
          position: 'relative',
          minWidth: 48,
          minHeight: 44,
          padding: 0,
          background: 'transparent',
          border: 'none',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.5 : 1,
          flexShrink: 0,
        }}
      >
        <span
          aria-hidden="true"
          style={{
            width: 44,
            height: 24,
            borderRadius: 'var(--r-full)',
            background: checked ? 'var(--accent)' : 'var(--bg-elevated)',
            border: `1px solid ${checked ? 'var(--accent)' : 'var(--border-strong)'}`,
            display: 'flex',
            alignItems: 'center',
            padding: 2,
            transition: 'background-color 150ms ease, border-color 150ms ease',
          }}
        >
          <span
            style={{
              width: 18,
              height: 18,
              borderRadius: 'var(--r-full)',
              background: checked ? 'var(--accent-ink)' : 'var(--text-secondary)',
              transform: checked ? 'translateX(20px)' : 'translateX(0)',
              transition: 'transform 150ms ease',
            }}
          />
        </span>
      </button>
    </div>
  );
}

/** Accessible Modal Dialog with Escape close & 44px Close Action */
export function Modal({ open, title, subtitle, onClose, children, footer, maxWidth = 480 }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 'var(--z-modal)',
        background: 'var(--bg-scrim)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth,
          maxHeight: '85dvh',
          overflowY: 'auto',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
          borderRadius: 'var(--r-lg)',
          padding: 20,
          boxShadow: 'var(--shadow-md)',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 'var(--text-h3)', fontWeight: 600, color: 'var(--text-primary)' }}>
              {title}
            </h3>
            {subtitle && (
              <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--text-secondary)' }}>
                {subtitle}
              </p>
            )}
          </div>
          <IconButton label="Close modal" icon={X} variant="tertiary" onClick={onClose} />
        </div>
        <div>{children}</div>
        {footer && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 8,
              flexWrap: 'wrap',
              paddingTop: 12,
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/** Accessible Bottom Sheet with Escape close & safe-area bottom inset */
export function BottomSheet({ open, title, subtitle, onClose, children, footer, testId }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      data-testid={testId}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 'var(--z-sheet)',
        background: 'var(--bg-scrim)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 640,
          maxHeight: '84dvh',
          overflowY: 'auto',
          background: 'var(--bg-surface)',
          borderTop: '1px solid var(--border-strong)',
          borderRadius: '16px 16px 0 0',
          padding: '12px 16px calc(20px + var(--safe-bottom))',
          boxShadow: 'var(--shadow-md)',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <div
          aria-hidden="true"
          style={{
            width: 36,
            height: 4,
            borderRadius: 2,
            background: 'var(--border-strong)',
            alignSelf: 'center',
          }}
        />
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 'var(--text-h3)', fontWeight: 600, color: 'var(--text-primary)' }}>
              {title}
            </h3>
            {subtitle && (
              <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--text-secondary)' }}>
                {subtitle}
              </p>
            )}
          </div>
          <IconButton label="Close sheet" icon={X} variant="tertiary" onClick={onClose} />
        </div>
        <div>{children}</div>
        {footer && (
          <div
            style={{
              display: 'flex',
              gap: 8,
              flexWrap: 'wrap',
              paddingTop: 12,
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
