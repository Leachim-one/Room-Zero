import React, { useState, useMemo, Children, isValidElement, cloneElement } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Copy,
  Check,
  AlertTriangle,
  Sparkles,
  Lightbulb,
  ArrowRightCircle,
  Trophy,
  Quote,
  CheckSquare,
  Square,
  BarChart3,
  Clock,
} from 'lucide-react';
import { formatNaira } from '../../utils/currencyFormat';

const RICH_TAGS = new Set(['callout', 'steps', 'progress', 'stats', 'timeline', 'chart']);

function sanitizeHref(href = '') {
  const s = String(href || '').trim();
  if (/^(https?:\/\/|mailto:|\/)/i.test(s)) return s;
  return '#';
}

function stripStreamingNoise(raw = '', isStreaming = false) {
  let clean = String(raw || '').replace(/<!--(?:MEMORY_FACT|TARGETED_FORM)[\s\S]*?(?:-->|$)/g, '');
  if (!isStreaming) return clean.trim();

  // While streaming, prevent half-written trailing markdown table row / separator flicker
  const lines = clean.split('\n');
  if (lines.length >= 2) {
    const last = lines[lines.length - 1];
    const prev = lines[lines.length - 2];
    if (/^\s*\|/.test(last) && !/\|\s*$/.test(last)) {
      lines.pop();
    } else if (/^\s*\|(?:-|:|\s|\|)*$/.test(last) && /^\s*\|/.test(prev) && !last.includes('-')) {
      lines.pop();
    }
  }
  return lines.join('\n').trimEnd();
}

/**
 * Splits markdown content into alternating prose markdown segments and structured rich blocks,
 * deferring rendering of incomplete rich fences while streaming.
 */
function parseSegments(rawContent = '', isStreaming = false) {
  const text = stripStreamingNoise(rawContent, isStreaming);
  if (!text) return [];

  const lines = text.split('\n');
  const segments = [];
  let mdBuffer = [];
  let inFence = false;
  let fenceTag = '';
  let isRichFence = false;
  let fenceLines = [];

  const flushMd = (deferPartialTable = false) => {
    if (!mdBuffer.length) return;
    let chunk = mdBuffer.join('\n');
    if (deferPartialTable && chunk.trim()) {
      chunk = stripStreamingNoise(chunk, true);
    }
    if (chunk.trim()) {
      segments.push({ type: 'markdown', content: chunk });
    }
    mdBuffer = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!inFence) {
      const openMatch = trimmed.match(/^```([a-zA-Z0-9_-]*)\s*$/);
      if (openMatch) {
        const tag = (openMatch[1] || '').toLowerCase();
        if (RICH_TAGS.has(tag)) {
          flushMd(false);
          inFence = true;
          fenceTag = tag;
          isRichFence = true;
          fenceLines = [];
          continue;
        }
        inFence = true;
        fenceTag = tag;
        isRichFence = false;
        mdBuffer.push(line);
        continue;
      }
      mdBuffer.push(line);
    } else if (isRichFence) {
      if (trimmed === '```') {
        segments.push({ type: 'rich', tag: fenceTag, raw: fenceLines.join('\n').trim() });
        inFence = false;
        fenceTag = '';
        isRichFence = false;
        fenceLines = [];
      } else {
        fenceLines.push(line);
      }
    } else {
      mdBuffer.push(line);
      if (trimmed === '```') {
        inFence = false;
        fenceTag = '';
      }
    }
  }

  if (inFence && isRichFence) {
    if (isStreaming) {
      segments.push({ type: 'rich_streaming', tag: fenceTag });
    } else {
      segments.push({ type: 'rich_malformed', tag: fenceTag, raw: fenceLines.join('\n').trim() });
    }
  } else if (inFence && !isRichFence) {
    // Auto-close standard code block preview cleanly while streaming so UI never jumps
    mdBuffer.push('```');
    flushMd(false);
  } else {
    flushMd(isStreaming);
  }

  return segments;
}

function tryParseJson(raw = '') {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

function CodeBlockWithCopy({ className = '', children }) {
  const [copied, setCopied] = useState(false);
  const langMatch = /language-([a-zA-Z0-9_-]+)/.exec(className || '');
  const lang = langMatch ? langMatch[1].toUpperCase() : 'CODE';
  const codeText = String(children || '').replace(/\n$/, '');

  const handleCopy = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(codeText).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="my-2.5 rounded-[12px] border border-[var(--border-subtle)] bg-[#141210] text-[#F4F1EA] overflow-hidden shadow-[var(--shadow-sm)]">
      <div className="px-3.5 py-2 bg-[#1D1B18] border-b border-white/10 flex items-center justify-between text-xs font-mono text-[#BDB5AA]">
        <span className="font-semibold text-[var(--accent)]">{lang}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 rounded-[8px] bg-white/10 hover:bg-white/15 text-[#F4F1EA] text-xs transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-[var(--success)]" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-xs leading-relaxed font-mono">
        <code>{codeText}</code>
      </pre>
    </div>
  );
}

function MalformedFallback({ tag, raw }) {
  return (
    <div
      data-testid={`rich-fallback-${tag}`}
      className="my-2 p-3 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-sans text-[var(--text-secondary)] whitespace-pre-wrap"
    >
      {raw || `[${tag} details unavailable]`}
    </div>
  );
}

function CalloutBlock({ data }) {
  if (!data || typeof data !== 'object' || (!data.body && !data.title)) return null;
  const kind = String(data.kind || 'tip').toLowerCase();
  const styles = {
    'next-step': {
      box: 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--text-primary)]',
      badge: 'text-[var(--success)]',
      Icon: ArrowRightCircle,
      defaultTitle: 'Next Step',
    },
    win: {
      box: 'border-[var(--info-border)] bg-[var(--info-soft)] text-[var(--text-primary)]',
      badge: 'text-[var(--info)]',
      Icon: Trophy,
      defaultTitle: 'Win',
    },
    warning: {
      box: 'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--text-primary)]',
      badge: 'text-[var(--danger)]',
      Icon: AlertTriangle,
      defaultTitle: 'Heads Up',
    },
    why: {
      box: 'border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--text-primary)]',
      badge: 'text-[var(--warning)]',
      Icon: Quote,
      defaultTitle: 'Your Why',
    },
    tip: {
      box: 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)]',
      badge: 'text-[var(--accent)]',
      Icon: Lightbulb,
      defaultTitle: 'Note',
    },
  }[kind] || {
    box: 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]',
    badge: 'text-[var(--accent)]',
    Icon: Sparkles,
    defaultTitle: 'Note',
  };

  const Icon = styles.Icon;
  return (
    <div data-testid="rich-block-callout" className={`my-2.5 p-3.5 rounded-[12px] border ${styles.box} space-y-1.5 font-sans`}>
      <div className={`text-xs font-semibold flex items-center gap-1.5 ${styles.badge}`}>
        <Icon className="w-4 h-4 shrink-0" />
        <span>{data.title || styles.defaultTitle}</span>
      </div>
      {data.body && <p className="text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)]">{data.body}</p>}
    </div>
  );
}

function StepsBlock({ data }) {
  const items = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : null;
  const [checked, setChecked] = useState(() =>
    (items || []).map((it) => Boolean(typeof it === 'object' && it?.done))
  );

  if (!items || items.length === 0) return null;

  const toggle = (idx) => {
    setChecked((prev) => prev.map((v, i) => (i === idx ? !v : v)));
  };

  return (
    <div
      data-testid="rich-block-steps"
      className="my-2.5 p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5"
    >
      {data?.title && (
        <div className="text-xs font-semibold text-[var(--accent)]">
          {data.title}
        </div>
      )}
      <div className="space-y-2">
        {items.map((item, idx) => {
          const isObj = item && typeof item === 'object';
          const label = isObj ? item.label || item.title || item.text : String(item);
          const detail = isObj ? item.detail : '';
          const isDone = Boolean(checked[idx]);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => toggle(idx)}
              data-testid={`rich-step-item-${idx}`}
              className={`w-full min-h-[44px] text-left flex items-start gap-2.5 p-2.5 rounded-[10px] border transition-colors ${
                isDone
                  ? 'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--text-tertiary)] line-through'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)] text-[var(--text-primary)]'
              }`}
            >
              <span className="mt-0.5 shrink-0 text-[var(--accent)]">
                {isDone ? (
                  <CheckSquare className="w-4 h-4 text-[var(--success)]" />
                ) : (
                  <Square className="w-4 h-4" />
                )}
              </span>
              <span className="flex-1 min-w-0 font-sans text-xs sm:text-sm">
                <span className="font-mono tabular-nums text-xs font-semibold text-[var(--accent)] mr-1.5">{idx + 1}.</span>
                <span className="font-medium">{label}</span>
                {detail && (
                  <span className="block text-xs text-[var(--text-secondary)] mt-0.5 no-underline">
                    {detail}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ProgressBlock({ data }) {
  const items = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : null;
  if (!items || items.length === 0) return null;

  return (
    <div
      data-testid="rich-block-progress"
      className="my-2.5 p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5"
    >
      {data?.title && (
        <div className="text-xs font-semibold text-[var(--success)]">
          {data.title}
        </div>
      )}
      {items.map((it, idx) => {
        const cur = Number(it.current || 0);
        const target = Math.max(1, Number(it.target || 100));
        const pct = Math.min(100, Math.max(0, Math.round((cur / target) * 100)));
        const isNaira = it.unit === '₦' || it.unit === 'NGN';
        return (
          <div key={idx} className="space-y-1">
            <div className="flex items-center justify-between text-xs font-sans gap-2">
              <span className="font-semibold text-[var(--text-primary)] truncate">{it.label}</span>
              <span className="font-mono tabular-nums text-xs font-semibold text-[var(--accent)] shrink-0">
                {isNaira ? `${formatNaira(cur)} / ${formatNaira(target)}` : `${cur} / ${target} ${it.unit || ''}`}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[var(--bg-inset)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
            {it.caption && <div className="text-xs font-sans text-[var(--text-secondary)]">{it.caption}</div>}
          </div>
        );
      })}
    </div>
  );
}

function StatsBlock({ data }) {
  const items = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : null;
  if (!items || items.length === 0) return null;

  return (
    <div data-testid="rich-block-stats" className="my-2.5 grid grid-cols-2 sm:grid-cols-3 gap-2">
      {items.map((s, idx) => (
        <div
          key={idx}
          className="p-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-0.5"
        >
          <div className="text-xs text-[var(--text-tertiary)] font-medium truncate">{s.label}</div>
          <div className="font-mono tabular-nums text-sm font-bold text-[var(--text-primary)] truncate">{s.value}</div>
          {s.hint && <div className="font-sans text-xs text-[var(--text-secondary)] truncate">{s.hint}</div>}
        </div>
      ))}
    </div>
  );
}

function TimelineBlock({ data }) {
  const items = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : null;
  if (!items || items.length === 0) return null;

  return (
    <div
      data-testid="rich-block-timeline"
      className="my-2.5 p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5"
    >
      {data?.title && (
        <div className="text-xs font-semibold text-[var(--accent)] flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>{data.title}</span>
        </div>
      )}
      <div className="space-y-2.5 pl-3 border-l-2 border-[var(--border-subtle)]">
        {items.map((it, idx) => {
          const st = String(it.status || 'upcoming').toLowerCase();
          const dotColor =
            st === 'done'
              ? 'bg-[var(--success)]'
              : st === 'current'
              ? 'bg-[var(--accent)] ring-4 ring-[var(--accent-soft)]'
              : 'bg-[var(--text-tertiary)]';
          return (
            <div key={idx} className="relative pl-3 font-sans text-xs">
              <span className={`w-2.5 h-2.5 rounded-full absolute -left-[19px] top-1 ${dotColor}`} />
              <div className="flex flex-wrap items-center gap-2">
                {it.when && (
                  <span className="font-mono tabular-nums text-xs font-semibold text-[var(--accent)]">
                    {it.when}
                  </span>
                )}
                <span className="font-semibold text-[var(--text-primary)]">{it.title}</span>
              </div>
              {it.detail && <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">{it.detail}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ChartBlock({ data }) {
  const pts = Array.isArray(data?.data) ? data.data : Array.isArray(data?.points) ? data.points : null;
  if (!pts || pts.length === 0) return null;

  const isLine = String(data?.type || 'bar').toLowerCase() === 'line';
  const unit = data?.unit || '';
  const values = pts.map((p) => Number(p.value || 0));
  const maxVal = Math.max(1, ...values);

  const w = 340;
  const h = 136;
  const padX = 20;
  const padTop = 20;
  const padBot = 28;
  const plotW = w - padX * 2;
  const plotH = h - padTop - padBot;

  const fmtVal = (v) => (unit === '₦' || unit === 'NGN' ? formatNaira(v) : `${v}${unit ? ` ${unit}` : ''}`);

  return (
    <div
      data-testid="rich-block-chart"
      className="my-2.5 p-3.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2"
    >
      <div className="text-xs font-semibold text-[var(--accent)] flex items-center gap-1.5">
        <BarChart3 className="w-4 h-4 shrink-0" />
        <span>{data?.title || 'Trend'}</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto overflow-visible select-none">
        <line x1={padX} y1={padTop + plotH} x2={w - padX} y2={padTop + plotH} stroke="var(--border-default)" strokeWidth="1" />
        {isLine ? (
          <>
            <polyline
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={pts
                .map((p, idx) => {
                  const x = pts.length === 1 ? w / 2 : padX + (idx / (pts.length - 1)) * plotW;
                  const y = padTop + plotH - (Number(p.value || 0) / maxVal) * plotH;
                  return `${x},${y}`;
                })
                .join(' ')}
            />
            {pts.map((p, idx) => {
              const x = pts.length === 1 ? w / 2 : padX + (idx / (pts.length - 1)) * plotW;
              const val = Number(p.value || 0);
              const y = padTop + plotH - (val / maxVal) * plotH;
              return (
                <g key={idx}>
                  <circle cx={x} cy={y} r="3.5" fill="var(--accent)" />
                  <text x={x} y={y - 7} textAnchor="middle" fill="var(--text-primary)" className="text-[11px] font-mono tabular-nums">
                    {fmtVal(val)}
                  </text>
                  <text x={x} y={h - 6} textAnchor="middle" fill="var(--text-secondary)" className="text-[11px] font-mono">
                    {String(p.label || '').slice(0, 8)}
                  </text>
                </g>
              );
            })}
          </>
        ) : (
          pts.map((p, idx) => {
            const slotW = plotW / pts.length;
            const barW = Math.min(34, Math.max(12, slotW * 0.56));
            const x = padX + idx * slotW + (slotW - barW) / 2;
            const val = Number(p.value || 0);
            const barH = Math.max(2, (val / maxVal) * plotH);
            const y = padTop + plotH - barH;
            return (
              <g key={idx}>
                <rect x={x} y={y} width={barW} height={barH} rx="4" fill="var(--accent)" />
                <text x={x + barW / 2} y={y - 5} textAnchor="middle" fill="var(--text-primary)" className="text-[11px] font-mono tabular-nums">
                  {fmtVal(val)}
                </text>
                <text x={x + barW / 2} y={h - 6} textAnchor="middle" fill="var(--text-secondary)" className="text-[11px] font-mono">
                  {String(p.label || '').slice(0, 9)}
                </text>
              </g>
            );
          })
        )}
      </svg>
    </div>
  );
}

function renderRichBlock(tag, raw) {
  const parsed = tryParseJson(raw);
  if (!parsed) return <MalformedFallback tag={tag} raw={raw} />;

  let el = null;
  if (tag === 'callout') el = <CalloutBlock data={parsed} />;
  else if (tag === 'steps') el = <StepsBlock data={parsed} />;
  else if (tag === 'progress') el = <ProgressBlock data={parsed} />;
  else if (tag === 'stats') el = <StatsBlock data={parsed} />;
  else if (tag === 'timeline') el = <TimelineBlock data={parsed} />;
  else if (tag === 'chart') el = <ChartBlock data={parsed} />;

  return el || <MalformedFallback tag={tag} raw={raw} />;
}

export default function CsMentorMessageRenderer({ content = '', isStreaming = false }) {
  const segments = useMemo(() => parseSegments(content, isStreaming), [content, isStreaming]);

  const markdownComponents = useMemo(
    () => ({
      h1: ({ children }) => (
        <h3 className="font-display text-base font-semibold text-[var(--text-primary)] mt-3 mb-1.5">{children}</h3>
      ),
      h2: ({ children }) => (
        <h4 className="font-display text-sm font-semibold text-[var(--text-primary)] mt-2.5 mb-1">
          {children}
        </h4>
      ),
      h3: ({ children }) => (
        <h5 className="text-xs sm:text-sm font-semibold text-[var(--accent)] mt-2 mb-1 font-sans">{children}</h5>
      ),
      p: ({ children }) => <p className="text-xs sm:text-sm leading-relaxed my-1.5 last:mb-0 first:mt-0">{children}</p>,
      strong: ({ children }) => <strong className="font-semibold text-[var(--text-primary)]">{children}</strong>,
      a: ({ href, children }) => (
        <a
          href={sanitizeHref(href)}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[var(--accent)] underline underline-offset-2 hover:opacity-80 break-words"
        >
          {children}
        </a>
      ),
      blockquote: ({ children }) => (
        <blockquote className="my-2 border-l-2 border-[var(--accent)] bg-[var(--accent-soft)] rounded-r-[10px] px-3 py-2 text-[var(--text-primary)]">
          {children}
        </blockquote>
      ),
      hr: () => <hr className="my-2.5 border-[var(--border-subtle)]" />,
      ul: ({ children }) => <ul className="my-2 space-y-1.5 pl-1">{children}</ul>,
      ol: ({ children }) => {
        let count = 0;
        const numbered = Children.map(children, (child) => {
          if (isValidElement(child)) {
            count += 1;
            return cloneElement(child, { 'data-ol-index': count });
          }
          return child;
        });
        return <ol className="my-2 space-y-1.5 pl-1">{numbered}</ol>;
      },
      li: ({ children, ...props }) => {
        const ordIndex = props['data-ol-index'];
        return (
          <li className="flex items-start gap-2 text-xs sm:text-sm leading-relaxed">
            {ordIndex ? (
              <span className="mt-0.5 w-5 h-5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-mono tabular-nums text-xs font-semibold flex items-center justify-center shrink-0">
                {ordIndex}
              </span>
            ) : (
              <span className="mt-[8px] w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0" />
            )}
            <div className="flex-1 min-w-0 [&>p]:my-0">{children}</div>
          </li>
        );
      },
      table: ({ children }) => (
        <div className="my-2.5 max-w-full overflow-x-auto rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)]">
          <table className="min-w-full text-left border-collapse text-xs font-sans">{children}</table>
        </div>
      ),
      thead: ({ children }) => (
        <thead className="bg-[var(--bg-inset)] font-semibold text-xs text-[var(--text-primary)]">
          {children}
        </thead>
      ),
      tbody: ({ children }) => <tbody className="divide-y divide-[var(--border-subtle)]">{children}</tbody>,
      tr: ({ children }) => <tr className="hover:bg-[var(--bg-elevated)]">{children}</tr>,
      th: ({ children }) => (
        <th className="px-3 py-2.5 font-semibold border-b border-[var(--border-subtle)] whitespace-nowrap">
          {children}
        </th>
      ),
      td: ({ children }) => <td className="px-3 py-2.5 align-top text-[var(--text-secondary)]">{children}</td>,
      code: ({ inline, className, children }) => {
        const isInline = inline !== false && !String(children || '').includes('\n') && !className;
        if (isInline) {
          return (
            <code className="px-1.5 py-0.5 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--accent)] font-mono text-xs">
              {children}
            </code>
          );
        }
        return <CodeBlockWithCopy className={className}>{children}</CodeBlockWithCopy>;
      },
      pre: ({ children }) => <>{children}</>,
    }),
    []
  );

  if (!segments.length) {
    return isStreaming ? <span className="text-xs text-[var(--text-secondary)]">Thinking...</span> : null;
  }

  return (
    <div data-testid="cs-mentor-rich-message" className="min-w-0 max-w-full space-y-2 break-words">
      {segments.map((seg, idx) => {
        if (seg.type === 'rich') {
          return <React.Fragment key={idx}>{renderRichBlock(seg.tag, seg.raw)}</React.Fragment>;
        }
        if (seg.type === 'rich_streaming') {
          return (
            <div
              key={idx}
              data-testid={`rich-streaming-${seg.tag}`}
              className="my-2 px-3 py-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--accent-soft)] text-xs font-mono text-[var(--accent)] animate-pulse flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Preparing {seg.tag} card...</span>
            </div>
          );
        }
        if (seg.type === 'rich_malformed') {
          return <MalformedFallback key={idx} tag={seg.tag} raw={seg.raw} />;
        }
        return (
          <ReactMarkdown key={idx} remarkPlugins={[remarkGfm]} components={markdownComponents}>
            {seg.content}
          </ReactMarkdown>
        );
      })}
    </div>
  );
}
