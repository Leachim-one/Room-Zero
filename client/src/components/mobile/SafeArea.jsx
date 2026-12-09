import React from 'react';

export function SafeArea({ children, top = false, bottom = true, horizontal = true, className = '', style }) {
  return (
    <div
      className={className}
      style={{
        paddingTop: top ? 'var(--safe-top, 0px)' : undefined,
        paddingBottom: bottom ? 'var(--safe-bottom, 0px)' : undefined,
        paddingLeft: horizontal ? 'max(16px, var(--safe-left, 0px))' : undefined,
        paddingRight: horizontal ? 'max(16px, var(--safe-right, 0px))' : undefined,
        ...style,
      }}
    >
      {children}
    </div>
  );
}
