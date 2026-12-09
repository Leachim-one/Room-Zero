import React from 'react';

export function StickyActionBar({ children, aboveBottomNav = false, className = '', style }) {
  return (
    <div
      className={className}
      style={{
        position: 'sticky',
        bottom: aboveBottomNav
          ? 'calc(var(--bottom-nav-h, 64px) + var(--safe-bottom, 0px) + var(--kb-offset, 0px))'
          : 'calc(var(--safe-bottom, 0px) + var(--kb-offset, 0px))',
        zIndex: 'var(--z-sticky, 20)',
        background: 'var(--bg-surface)',
        borderTop: '1px solid var(--border-subtle)',
        padding: '10px 16px calc(10px + var(--safe-bottom, 0px))',
        boxShadow: 'var(--rz-elevation-1)',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        ...style,
      }}
    >
      {children}
    </div>
  );
}
