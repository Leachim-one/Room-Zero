import React, { useEffect, useState } from 'react';
import { keyboard } from '../../platform';

export function KeyboardAvoidingContainer({ children, className = '', style }) {
  const [kbHeight, setKbHeight] = useState(0);

  useEffect(() => {
    const cleanup = keyboard.addKeyboardListeners({
      onShow: (h) => {
        const px = Math.max(0, Number(h) || 0);
        setKbHeight(px);
        if (typeof document !== 'undefined') {
          document.documentElement.style.setProperty('--kb-offset', `${px}px`);
        }
      },
      onHide: () => {
        setKbHeight(0);
        if (typeof document !== 'undefined') {
          document.documentElement.style.setProperty('--kb-offset', '0px');
        }
      },
    });
    return () => {
      cleanup();
      if (typeof document !== 'undefined') {
        document.documentElement.style.setProperty('--kb-offset', '0px');
      }
    };
  }, []);

  return (
    <div
      className={className}
      style={{
        paddingBottom: kbHeight > 0 ? kbHeight : undefined,
        ...style,
      }}
    >
      {children}
    </div>
  );
}
