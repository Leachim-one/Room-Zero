import React, { useState } from 'react';

export function ExpandableText({ text = '', previewLength = 120, className = '', style }) {
  const [expanded, setExpanded] = useState(false);
  const str = String(text || '');
  const needsExpand = str.length > previewLength;
  const displayed = expanded || !needsExpand ? str : `${str.slice(0, previewLength).trimEnd()}...`;

  return (
    <div className={className} style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--text-secondary)', ...style }}>
      <span>{displayed}</span>
      {needsExpand && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((v) => !v);
          }}
          style={{
            marginLeft: 6,
            padding: '2px 4px',
            background: 'none',
            border: 'none',
            color: 'var(--accent-text)',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            textDecoration: 'underline',
          }}
        >
          {expanded ? 'Show less' : 'Read more'}
        </button>
      )}
    </div>
  );
}
