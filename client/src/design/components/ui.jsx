import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  ChevronDown,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Info,
  Loader2,
  X,
  Inbox,
  RefreshCw,
} from 'lucide-react';

/**
 * Primary interactive button — enforces >= 44px touch height and calm studio hierarchy.
 * Rule: max one variant="primary" per view/card footer.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = false,
  leftIcon: LeftIcon = null,
  rightIcon: RightIcon = null,
  children,
  style,
  type = 'button',
  ...props
}) {
  const isDisabled = disabled || loading;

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
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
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
        transition: 'background-color 140ms ease, border-color 140ms ease, transform 90ms ease',
        whiteSpace: 'nowrap',
        ...v,
        ...style,
      }}
      {...props}
    >
      {loading ? (
        <Loader2 size={16} strokeWidth={1.75} style={{ animation: 'spin 1s linear infinite', flexShrink: 0 }} />
      ) : LeftIcon ? (
        <LeftIcon size={16} strokeWidth={1.75} style={{ flexShrink: 0 }} />
      ) : null}
      <span>{children}</span>
      {!loading && RightIcon ? <RightIcon size={16} strokeWidth={1.75} style={{ flexShrink: 0 }} /> : null}
    </button>
  );
}

/** Square >=44x44 icon action button */
export function IconButton({ label, icon: Icon, variant = 'secondary', size = 44, children, style, ...props }) {
  const isGhost = variant === 'tertiary';
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: Math.max(44, size),
        minHeight: Math.max(44, size),
        padding: 0,
        borderRadius: 'var(--r-md)',
        border: isGhost ? '1px solid transparent' : '1px solid var(--border-strong)',
        background: isGhost ? 'transparent' : 'var(--bg-surface)',
        color: 'var(--text-primary)',
        cursor: 'pointer',
        flexShrink: 0,
        ...style,
      }}
      {...props}
    >
      {Icon ? <Icon size={18} strokeWidth={1.75} /> : children}
    </button>
  );
}

/**
 * Stacked Mobile-Safe Page Header (fixes O2 & O5 squeezing):
 * Back navigation is stacked above the title row so narrow mobile titles always get full width.
 */
export function PageHeader({
  eyebrow,
  title,
  subtitle,
  backLabel,
  onBack,
  actions,
  metaRow,
}) {
  return (
    <header style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}>
      {backLabel && (
        <div>
          <button
            type="button"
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
          <h1>{title}</h1>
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
 * Scrollable Tab Strip with edge fade affordances & auto-scroll active item (fixes O1 & O8).
 * Never truncates tab labels; shows subtle gradient fade when more items lie off-screen.
 */
export function Tabs({ items = [], activeId, onChange, ariaLabel = 'Section tabs', overflowMenu = false }) {
  const scrollerRef = useRef(null);
  const btnRefs = useRef({});
  const [fadeLeft, setFadeLeft] = useState(false);
  const [fadeRight, setFadeRight] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const primaryItems = overflowMenu && items.length > 5 ? items.slice(0, 4) : items;
  const extraItems = overflowMenu && items.length > 5 ? items.slice(4) : [];

  const updateFades = () => {
    const el = scrollerRef.current;
    if (!el) return;
    setFadeLeft(el.scrollLeft > 4);
    setFadeRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    updateFades();
    const el = scrollerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateFades);
    ro.observe(el);
    return () => ro.disconnect();
  }, [items.length]);

  useEffect(() => {
    const activeBtn = btnRefs.current[activeId];
    if (activeBtn && scrollerRef.current) {
      activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
  }, [activeId]);

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <div
        role="tablist"
        aria-label={ariaLabel}
        ref={scrollerRef}
        onScroll={updateFades}
        className="rz-tabs-scroller"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          overflowX: 'auto',
          paddingBottom: 2,
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        {primaryItems.map((item) => {
          const isActive = item.id === activeId;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              ref={(node) => { btnRefs.current[item.id] = node; }}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange?.(item.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                minHeight: 44,
                minWidth: 44,
                padding: '10px 14px',
                border: 'none',
                borderBottom: isActive ? '2px solid var(--accent)' : '2px solid transparent',
                marginBottom: -1,
                borderRadius: 'var(--r-sm) var(--r-sm) 0 0',
                background: 'transparent',
                color: isActive ? 'var(--text-primary)' : 'var(--text-muted)',
                fontWeight: isActive ? 600 : 500,
                fontSize: 14,
                whiteSpace: 'nowrap',
                flexShrink: 0,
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

        {extraItems.length > 0 && (
          <button
            type="button"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              minHeight: 44,
              padding: '10px 12px',
              border: 'none',
              borderBottom: extraItems.some((e) => e.id === activeId)
                ? '2px solid var(--accent)'
                : '2px solid transparent',
              marginBottom: -1,
              background: 'transparent',
              color: extraItems.some((e) => e.id === activeId) ? 'var(--text-primary)' : 'var(--text-muted)',
              fontSize: 14,
              fontWeight: 500,
              whiteSpace: 'nowrap',
              flexShrink: 0,
              cursor: 'pointer',
            }}
          >
            <span>More</span>
            <ChevronDown size={15} />
          </button>
        )}
      </div>

      {fadeLeft && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 1,
            width: 28,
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
            width: 28,
            pointerEvents: 'none',
            background: 'linear-gradient(to left, var(--bg-canvas), transparent)',
          }}
        />
      )}

      {menuOpen && extraItems.length > 0 && (
        <div
          style={{
            position: 'absolute',
            right: 0,
            top: 'calc(100% + 4px)',
            zIndex: 'var(--z-sheet)',
            minWidth: 180,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--r-md)',
            padding: 6,
            boxShadow: 'var(--shadow-md)',
          }}
        >
          {extraItems.map((item) => {
            const active = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onChange?.(item.id);
                  setMenuOpen(false);
                }}
                style={{
                  width: '100%',
                  minHeight: 44,
                  padding: '8px 12px',
                  border: 'none',
                  borderRadius: 'var(--r-sm)',
                  background: active ? 'var(--accent-tint)' : 'transparent',
                  color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                  textAlign: 'left',
                  fontSize: 14,
                  fontWeight: active ? 600 : 500,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                {item.icon && <item.icon size={16} strokeWidth={1.75} />}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Equal-weight SegmentedControl for 2–4 mutually exclusive modes */
export function SegmentedControl({ options = [], value, onChange, ariaLabel = 'View selector', fullWidth = false }) {
  const maxLabelLen = options.reduce((m, o) => Math.max(m, String(o.label || '').length), 0);
  const threeFit = options.length === 3 && maxLabelLen <= 12;
  const fixedCols = options.length <= 2 || threeFit;
  const minTrack = options.length <= 2 ? 0 : maxLabelLen > 9 ? 140 : 76;

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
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

/** Tactile Surface Card — used selectively (not wrapping every minor list item) */
export function Card({ children, padding = 16, elevated = false, style, ...props }) {
  return (
    <section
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
    </section>
  );
}

/** Divider-separated row for grouping lists without card-in-card clutter */
export function ListRow({ title, subtitle, trailing, icon: Icon, onClick, style }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      style={{
        width: '100%',
        minHeight: 52,
        padding: '12px 4px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        background: 'transparent',
        border: 'none',
        borderBottom: '1px solid var(--border-subtle)',
        textAlign: 'left',
        color: 'var(--text-primary)',
        cursor: onClick ? 'pointer' : 'default',
        ...style,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
        {Icon && (
          <Icon
            size={18}
            strokeWidth={1.75}
            style={{ color: 'var(--text-secondary)', flexShrink: 0 }}
          />
        )}
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 15, fontWeight: 500, color: 'var(--text-primary)', lineHeight: 1.35 }}>
            {title}
          </div>
          {subtitle && (
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2, lineHeight: 1.4 }}>
              {subtitle}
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

/** Restrained status or filter chip (>=44px height when clickable button) */
export function Chip({ tone = 'neutral', interactive = false, active = false, onClick, children, style }) {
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
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          minHeight: 44,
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
      >
        {children}
      </button>
    );
  }

  return (
    <span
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
    >
      {children}
    </span>
  );
}

/** Stacked-mobile Banner (fixes O5 title-squeeze bugs permanently) */
export function Banner({ tone = 'info', title, description, action, onDismiss }) {
  const map = {
    info: { icon: Info, bg: 'var(--info-tint)', fg: 'var(--info-text)', bd: 'var(--info-border)' },
    warning: { icon: AlertTriangle, bg: 'var(--warning-tint)', fg: 'var(--warning-text)', bd: 'var(--warning-border)' },
    danger: { icon: AlertCircle, bg: 'var(--danger-tint)', fg: 'var(--danger-text)', bd: 'var(--danger-border)' },
    success: { icon: CheckCircle2, bg: 'var(--success-tint)', fg: 'var(--success-text)', bd: 'var(--success-border)' },
  };
  const cfg = map[tone] || map.info;
  const Icon = cfg.icon;

  return (
    <div
      role="status"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        padding: 16,
        borderRadius: 'var(--r-lg)',
        background: cfg.bg,
        border: `1px solid ${cfg.bd}`,
      }}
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
            {description && (
              <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                {description}
              </p>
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

/** Form Field Controls (16px font floor, >= 44px height, WCAG >= 3:1 border contrast) */
export function Input({ label, hint, error, leftIcon: LeftIcon, style, id, ...props }) {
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
          id={id}
          aria-invalid={Boolean(error) || undefined}
          style={{
            width: '100%',
            minHeight: 44,
            padding: LeftIcon ? '10px 12px 10px 40px' : '10px 12px',
            borderRadius: 'var(--r-md)',
            border: `1px solid ${error ? 'var(--danger)' : 'var(--border-strong)'}`,
            background: 'var(--bg-surface)',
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
}

export function Select({ label, error, children, id, style, ...props }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%' }}>
      {label && (
        <label htmlFor={id} style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-primary)' }}>
          {label}
        </label>
      )}
      <select
        id={id}
        aria-invalid={Boolean(error) || undefined}
        style={{
          width: '100%',
          minHeight: 44,
          padding: '10px 12px',
          borderRadius: 'var(--r-md)',
          border: `1px solid ${error ? 'var(--danger)' : 'var(--border-strong)'}`,
          background: 'var(--bg-surface)',
          ...style,
        }}
        {...props}
      >
        {children}
      </select>
      {error && <span style={{ fontSize: 13, color: 'var(--danger-text)' }}>{error}</span>}
    </div>
  );
}

export function Textarea({ label, hint, error, id, rows = 4, style, ...props }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%' }}>
      {label && (
        <label htmlFor={id} style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-primary)' }}>
          {label}
        </label>
      )}
      <textarea
        id={id}
        rows={rows}
        aria-invalid={Boolean(error) || undefined}
        style={{
          width: '100%',
          minHeight: Math.max(96, rows * 28),
          padding: 12,
          borderRadius: 'var(--r-md)',
          border: `1px solid ${error ? 'var(--danger)' : 'var(--border-strong)'}`,
          background: 'var(--bg-surface)',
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
}

export function Toast({ tone = 'success', message, onDismiss }) {
  const map = {
    success: { icon: CheckCircle2, fg: 'var(--success-text)' },
    warning: { icon: AlertTriangle, fg: 'var(--warning-text)' },
    danger: { icon: AlertCircle, fg: 'var(--danger-text)' },
    info: { icon: Info, fg: 'var(--info-text)' },
  };
  const { icon: Icon, fg } = map[tone] || map.info;
  return (
    <div
      role="status"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '10px 14px',
        borderRadius: 'var(--r-md)',
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-strong)',
        boxShadow: 'var(--shadow-md)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Icon size={18} strokeWidth={1.75} style={{ color: fg, flexShrink: 0 }} />
        <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-primary)' }}>{message}</span>
      </div>
      {onDismiss && <IconButton label="Close toast" icon={X} variant="tertiary" onClick={onDismiss} />}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, actionLabel, onAction }) {
  return (
    <div
      style={{
        padding: '32px 20px',
        borderRadius: 'var(--r-lg)',
        border: '1px solid var(--border-subtle)',
        background: 'var(--bg-surface)',
        textAlign: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 10,
      }}
    >
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: 'var(--r-md)',
          background: 'var(--bg-elevated)',
          color: 'var(--text-secondary)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon size={20} strokeWidth={1.75} />
      </div>
      <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-primary)' }}>{title}</div>
      {description && (
        <p style={{ margin: 0, maxWidth: '42ch', fontSize: 14, color: 'var(--text-secondary)' }}>
          {description}
        </p>
      )}
      {actionLabel && onAction && (
        <div style={{ marginTop: 6 }}>
          <Button variant="secondary" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

export function ErrorState({ title = "Couldn't load this right now", description, onRetry }) {
  return (
    <Banner
      tone="danger"
      title={title}
      description={description}
      action={
        onRetry ? (
          <Button variant="secondary" leftIcon={RefreshCw} onClick={onRetry}>
            Try again
          </Button>
        ) : null
      }
    />
  );
}

export function Skeleton({ width = '100%', height = 16, radius = 'var(--r-sm)' }) {
  return (
    <div
      aria-hidden="true"
      className="rz-skeleton-pulse"
      style={{
        width,
        height,
        borderRadius: radius,
        background: 'var(--bg-elevated)',
      }}
    />
  );
}

export function Modal({ open, title, subtitle, onClose, children, footer }) {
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
          maxWidth: 480,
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
          <div>
            <h3>{title}</h3>
            {subtitle && <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--text-secondary)' }}>{subtitle}</p>}
          </div>
          <IconButton label="Close modal" icon={X} variant="tertiary" onClick={onClose} />
        </div>
        <div>{children}</div>
        {footer && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap', paddingTop: 8, borderTop: '1px solid var(--border-subtle)' }}>
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function BottomSheet({ open, title, subtitle, onClose, children, footer }) {
  if (!open) return null;
  return (
    <div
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
        <div style={{ width: 36, height: 4, borderRadius: 2, background: 'var(--border-strong)', alignSelf: 'center' }} />
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h3>{title}</h3>
            {subtitle && <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--text-secondary)' }}>{subtitle}</p>}
          </div>
          <IconButton label="Close sheet" icon={X} variant="tertiary" onClick={onClose} />
        </div>
        <div>{children}</div>
        {footer && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 8, borderTop: '1px solid var(--border-subtle)' }}>
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
