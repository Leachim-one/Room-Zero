import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Settings, CheckCircle2 } from 'lucide-react';
import { PageHeader, Card, Chip } from '../../components/ui';

export function ModulePlaceholderPage({
  id,
  title,
  eyebrow,
  description,
  icon: Icon,
  phaseBadge,
  highlights = [],
  note = null,
}) {
  return (
    <div
      data-testid={`module-page-${id}`}
      className="max-w-4xl mx-auto space-y-6 animate-fade-in"
    >
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        subtitle={description}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {phaseBadge && <Chip tone="accent">{phaseBadge}</Chip>}
            <Link
              to="/settings"
              className="min-h-[44px] px-3.5 py-2 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors no-underline"
            >
              <Settings className="w-4 h-4 text-[var(--text-secondary)]" />
              <span>Module Settings</span>
            </Link>
          </div>
        }
      />

      <Card padding="lg" className="space-y-5">
        <div className="flex items-start gap-3.5">
          {Icon && (
            <div className="w-11 h-11 rounded-[12px] bg-[var(--accent-tint)] border border-[var(--accent-border)] text-[var(--accent-text)] flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" strokeWidth={1.8} />
            </div>
          )}
          <div className="space-y-1 min-w-0">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Module shell registered &amp; feature-flagged
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              This lazy-loaded module is active behind your Settings feature switch. Turning it off in Settings hides it from the navbar, redirects this route to Dashboard, and preserves all saved data.
            </p>
          </div>
        </div>

        {highlights.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {highlights.map((item) => (
              <div
                key={item}
                className="p-3.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-start gap-2.5 text-sm text-[var(--text-primary)]"
              >
                <CheckCircle2 className="w-4 h-4 text-[var(--accent-text)] shrink-0 mt-0.5" />
                <span className="leading-snug">{item}</span>
              </div>
            ))}
          </div>
        )}

        {note && (
          <div className="p-3.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-xs text-[var(--text-secondary)] leading-relaxed">
            {note}
          </div>
        )}

        <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/"
            className="min-h-[44px] px-4 py-2 rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-inset)] text-sm font-medium text-[var(--text-primary)] inline-flex items-center gap-2 transition-colors no-underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Dashboard</span>
          </Link>
          <span className="text-xs font-mono text-[var(--text-muted)]">
            Route lazily loaded · Flag active
          </span>
        </div>
      </Card>
    </div>
  );
}

export default ModulePlaceholderPage;
