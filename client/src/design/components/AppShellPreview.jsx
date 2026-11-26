import React, { useState } from 'react';
import {
  Activity,
  Layers,
  Zap,
  Languages,
  Dumbbell,
  Crown,
  Calendar,
  Settings,
  Sun,
  Moon,
  LogOut,
  MoreHorizontal,
} from 'lucide-react';
import { BottomSheet, ListRow } from './ui';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', mobileLabel: 'Today', icon: Activity },
  { id: 'cs', label: 'CS Track', mobileLabel: 'CS', icon: Layers, badge: 2 },
  { id: 'drills', label: 'Drills', mobileLabel: 'Drills', icon: Zap },
  { id: 'languages', label: 'Languages', mobileLabel: 'Lang', icon: Languages },
  { id: 'bodyweight', label: 'Body Forge', mobileLabel: 'Body', icon: Dumbbell },
  { id: 'chess', label: 'Chess Lab', mobileLabel: 'Chess', icon: Crown },
  { id: 'calendar', label: 'Calendar', mobileLabel: 'Cal', icon: Calendar },
];

const MOBILE_PRIMARY_IDS = ['dashboard', 'cs', 'languages', 'bodyweight'];
const MOBILE_MORE_ITEMS = [
  { id: 'drills', label: 'Drills & Mental Maths', subtitle: 'Timed cognitive agility sessions', icon: Zap },
  { id: 'chess', label: 'Chess Lab', subtitle: 'Play, puzzles, and interactive lessons', icon: Crown },
  { id: 'calendar', label: 'Calendar', subtitle: 'Schedule and training history', icon: Calendar },
  { id: 'settings', label: 'Settings', subtitle: 'Feature toggles, Telegram, and voice', icon: Settings },
];

/**
 * Isolated Preview AppShell (fixes O10):
 * - Preserves existing "R0" logo mark & lucide-react icons
 * - Desktop >=768px: all 7 modules fit comfortably in one unclipped top row
 * - Mobile <768px: 5 spacious primary bottom tabs (Today, CS, Languages, Body, More -> sheet with Drills, Chess, Calendar, Settings)
 */
export function AppShellPreview({
  theme = 'dark',
  onToggleTheme,
  activeNav = 'dashboard',
  userName = 'Oji Michael',
  chessGameLock = false,
  stickyBottomBar = false,
  onSelectNav,
  children,
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const mobilePrimaryItems = NAV_ITEMS.filter((i) => MOBILE_PRIMARY_IDS.includes(i.id));
  const isMoreActive = MOBILE_MORE_ITEMS.some((m) => m.id === activeNav);

  return (
    <div
      className={`rz-ds-root rz-shell ${chessGameLock ? 'rz-shell-chess-lock' : ''}`}
      data-rz-theme={theme}
    >
      <header className="rz-topbar">
        <div className="rz-topbar-inner">
          <div style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
            <button
              type="button"
              onClick={() => onSelectNav?.('dashboard')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 10,
                minHeight: 44,
                padding: '4px 6px 4px 2px',
                border: 'none',
                background: 'transparent',
                color: 'var(--text-primary)',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <span
                className="rz-mono"
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 'var(--r-sm)',
                  background: 'var(--text-primary)',
                  color: 'var(--bg-canvas)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 14,
                  fontWeight: 700,
                }}
              >
                R0
              </span>
              <span
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 16,
                  fontWeight: 700,
                  letterSpacing: '-0.02em',
                  whiteSpace: 'nowrap',
                }}
              >
                Room Zero
              </span>
            </button>

            <nav aria-label="Main workspace navigation" className="rz-desktop-nav rz-tabs-scroller">
              {NAV_ITEMS.map((item) => {
                const active = item.id === activeNav;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => onSelectNav?.(item.id)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      minHeight: 44,
                      padding: '8px 10px',
                      borderRadius: 'var(--r-md)',
                      border: 'none',
                      background: active ? 'var(--bg-elevated)' : 'transparent',
                      color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                      fontSize: 13.5,
                      fontWeight: active ? 600 : 500,
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      cursor: 'pointer',
                    }}
                  >
                    <span>{item.label}</span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span
                        className="rz-num"
                        style={{
                          minWidth: 18,
                          height: 18,
                          padding: '0 5px',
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
            </nav>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <div
              className="rz-desktop-user"
              style={{
                alignItems: 'center',
                gap: 8,
                padding: '6px 10px',
                borderRadius: 'var(--r-md)',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                fontSize: 13,
                color: 'var(--text-secondary)',
                marginRight: 2,
              }}
            >
              <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{userName}</span>
              <span style={{ color: 'var(--text-muted)' }}>·</span>
              <span>Lagos</span>
            </div>

            <button
              type="button"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              onClick={onToggleTheme}
              style={{
                minWidth: 44,
                minHeight: 44,
                borderRadius: 'var(--r-md)',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface)',
                color: 'var(--text-primary)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              {theme === 'dark' ? <Sun size={18} strokeWidth={1.75} /> : <Moon size={18} strokeWidth={1.75} />}
            </button>

            <button
              type="button"
              aria-label="Settings"
              onClick={() => onSelectNav?.('settings')}
              style={{
                minWidth: 44,
                minHeight: 44,
                borderRadius: 'var(--r-md)',
                border: activeNav === 'settings' ? '1px solid var(--accent-border)' : '1px solid var(--border-subtle)',
                background: activeNav === 'settings' ? 'var(--accent-tint)' : 'var(--bg-surface)',
                color: activeNav === 'settings' ? 'var(--accent-text)' : 'var(--text-primary)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <Settings size={18} strokeWidth={1.75} />
            </button>

            <button
              type="button"
              aria-label="Sign out"
              className="rz-only-desktop"
              style={{
                minWidth: 44,
                minHeight: 44,
                borderRadius: 'var(--r-md)',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface)',
                color: 'var(--text-secondary)',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <LogOut size={18} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </header>

      <main
        className={
          chessGameLock
            ? 'rz-main-chess-lock'
            : `rz-main ${stickyBottomBar ? 'rz-main-sticky-pad' : ''}`
        }
      >
        {children}
      </main>

      <nav aria-label="Bottom mobile navigation" className="rz-bottom-nav" data-testid="ds-mobile-bottom-nav">
        {mobilePrimaryItems.map((item) => {
          const active = item.id === activeNav;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelectNav?.(item.id)}
              style={{
                flex: '1 1 0',
                minWidth: 44,
                minHeight: 52,
                padding: '6px 4px',
                border: 'none',
                background: 'transparent',
                color: active ? 'var(--accent-text)' : 'var(--text-muted)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                cursor: 'pointer',
              }}
            >
              <div style={{ position: 'relative', display: 'inline-flex' }}>
                <Icon size={20} strokeWidth={active ? 2.1 : 1.75} />
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    aria-label={`${item.badge} unread`}
                    style={{
                      position: 'absolute',
                      top: -2,
                      right: -6,
                      width: 8,
                      height: 8,
                      borderRadius: 'var(--r-full)',
                      background: 'var(--accent)',
                    }}
                  />
                )}
              </div>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: active ? 600 : 500,
                  lineHeight: 1.15,
                  whiteSpace: 'nowrap',
                }}
              >
                {item.mobileLabel}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen(true)}
          style={{
            flex: '1 1 0',
            minWidth: 44,
            minHeight: 52,
            padding: '6px 4px',
            border: 'none',
            background: 'transparent',
            color: isMoreActive || moreOpen ? 'var(--accent-text)' : 'var(--text-muted)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            cursor: 'pointer',
          }}
        >
          <MoreHorizontal size={20} strokeWidth={isMoreActive ? 2.1 : 1.75} />
          <span
            style={{
              fontSize: 12,
              fontWeight: isMoreActive ? 600 : 500,
              lineHeight: 1.15,
              whiteSpace: 'nowrap',
            }}
          >
            More
          </span>
        </button>
      </nav>

      <BottomSheet
        open={moreOpen}
        title="More sections"
        subtitle="Additional modules and tools"
        onClose={() => setMoreOpen(false)}
      >
        <div>
          {MOBILE_MORE_ITEMS.map((item, idx) => (
            <ListRow
              key={item.id}
              icon={item.icon}
              title={item.label}
              subtitle={item.subtitle}
              onClick={() => {
                setMoreOpen(false);
                onSelectNav?.(item.id);
              }}
              style={idx === MOBILE_MORE_ITEMS.length - 1 ? { borderBottom: 'none' } : undefined}
            />
          ))}
        </div>
      </BottomSheet>
    </div>
  );
}
