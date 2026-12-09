import React, { useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { haptics } from '../../platform';

export function PullToRefresh({ onRefresh, refreshing = false, children }) {
  const startYRef = useRef(null);
  const [pullDist, setPullDist] = useState(0);

  const onTouchStart = (e) => {
    if (typeof window !== 'undefined' && window.scrollY <= 2) {
      startYRef.current = e.touches?.[0]?.clientY ?? null;
    } else {
      startYRef.current = null;
    }
  };

  const onTouchMove = (e) => {
    if (startYRef.current === null || refreshing) return;
    const currentY = e.touches?.[0]?.clientY ?? startYRef.current;
    const delta = Math.max(0, currentY - startYRef.current);
    if (delta > 8) {
      setPullDist(Math.min(84, delta * 0.55));
    }
  };

  const onTouchEnd = () => {
    if (pullDist >= 56 && !refreshing && onRefresh) {
      haptics.impact('light');
      onRefresh();
    }
    startYRef.current = null;
    setPullDist(0);
  };

  return (
    <div onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
      {(pullDist > 12 || refreshing) && (
        <div
          aria-live="polite"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            padding: '8px 0',
            fontSize: 12,
            fontWeight: 600,
            color: 'var(--accent-text)',
          }}
        >
          <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
          <span>
            {refreshing ? 'Refreshing...' : pullDist >= 56 ? 'Release to refresh' : 'Pull to refresh'}
          </span>
        </div>
      )}
      {children}
    </div>
  );
}
