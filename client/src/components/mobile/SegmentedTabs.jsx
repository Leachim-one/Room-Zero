import React, { useEffect, useState } from 'react';
import { Tabs } from '../ui';

/**
 * Unified scrollable tab strip with automatic bottom-sheet "..." overflow and persistent active tab.
 */
export function SegmentedTabs({
  tabs = [],
  activeId,
  onChange,
  storageKey = '',
  ariaLabel = 'Section tabs',
  overflowSheetTitle = 'All sections',
  sticky = false,
  className = '',
  style,
}) {
  const [storedId, setStoredId] = useState(() => {
    if (!storageKey || typeof localStorage === 'undefined') return '';
    return localStorage.getItem(`rz_tab_${storageKey}`) || '';
  });

  useEffect(() => {
    if (!storageKey || !storedId) return;
    if (tabs.some((t) => (t.id ?? t.key) === storedId) && activeId !== storedId) {
      onChange?.(storedId);
    }
    // Restore only on initial mount when a stored tab exists
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChange = (id, item) => {
    setStoredId(id);
    if (storageKey && typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(`rz_tab_${storageKey}`, String(id));
      } catch {
        // ignore storage quota
      }
    }
    onChange?.(id, item);
  };

  return (
    <Tabs
      tabs={tabs}
      activeId={activeId}
      onChange={handleChange}
      ariaLabel={ariaLabel}
      overflowSheetTitle={overflowSheetTitle}
      sticky={sticky}
      className={className}
      style={style}
    />
  );
}
