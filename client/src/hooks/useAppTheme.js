import { useState, useEffect } from 'react';

/**
 * useAppTheme
 * React hook that actively observes changes to the 'dark' class on document.documentElement
 * using a MutationObserver, ensuring instant synchronization with Room Zero's ThemeToggle.
 */
export const useAppTheme = () => {
  const [theme, setTheme] = useState(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    }
    return 'dark';
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;

    // Check initial state
    const updateTheme = () => {
      const isDark = document.documentElement.classList.contains('dark');
      setTheme(isDark ? 'dark' : 'light');
    };
    updateTheme();

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.attributeName === 'class') {
          updateTheme();
          break;
        }
      }
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => observer.disconnect();
  }, []);

  return theme;
};

export default useAppTheme;
