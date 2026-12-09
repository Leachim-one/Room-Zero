import React from 'react';

export function CardRowTable({
  columns = [],
  rows = [],
  onRowClick,
  emptyText = 'No records found.',
  getRowKey = (row, idx) => row?.id || row?._id || idx,
}) {
  if (!rows.length) {
    return (
      <div style={{ padding: 16, fontSize: 13, color: 'var(--text-muted)' }}>
        {emptyText}
      </div>
    );
  }

  return (
    <div>
      {/* Tablet & Desktop table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
              {columns.map((col) => (
                <th key={col.key} className="py-2.5 px-3 font-semibold">
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr
                key={getRowKey(row, idx)}
                onClick={onRowClick ? () => onRowClick(row, idx) : undefined}
                className={`border-b border-[var(--border-subtle)] text-sm ${
                  onRowClick ? 'cursor-pointer hover:bg-[var(--bg-elevated)]' : ''
                }`}
              >
                {columns.map((col) => (
                  <td key={col.key} className="py-3 px-3">
                    {col.render ? col.render(row) : row?.[col.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phone stacked cards */}
      <div className="flex flex-col gap-2 md:hidden">
        {rows.map((row, idx) => (
          <button
            key={getRowKey(row, idx)}
            type="button"
            disabled={!onRowClick}
            onClick={onRowClick ? () => onRowClick(row, idx) : undefined}
            className="text-left rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 flex flex-col gap-1.5 rz-touch-target"
            style={{ width: '100%' }}
          >
            {columns.map((col) => (
              <div
                key={col.key}
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <span style={{ fontSize: 12, color: 'var(--text-muted)', flexShrink: 0 }}>
                  {col.label}
                </span>
                <span
                  style={{
                    fontSize: 13,
                    color: 'var(--text-primary)',
                    textAlign: 'right',
                    wordBreak: 'break-word',
                  }}
                >
                  {col.render ? col.render(row) : row?.[col.key]}
                </span>
              </div>
            ))}
          </button>
        ))}
      </div>
    </div>
  );
}
