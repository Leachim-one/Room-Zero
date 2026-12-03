import React from 'react';
import DOMPurify from 'dompurify';

/**
 * Safely parses and renders a string allowing only <code>, <strong>, <em> (and <b>/<i> aliases).
 * Uses DOMPurify in browser and never uses dangerouslySetInnerHTML.
 */
export const parseSafeHtml = (input) => {
  if (!input || typeof input !== 'string') return input || '';

  const preCleaned =
    typeof window !== 'undefined' && typeof DOMPurify?.sanitize === 'function'
      ? DOMPurify.sanitize(input, {
          ALLOWED_TAGS: ['code', 'strong', 'b', 'em', 'i'],
          ALLOWED_ATTR: [],
        })
      : input;

  // 1. Strip any disallowed tags defensively (SSR/Node fallback)
  let sanitized = preCleaned
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '');

  // Strip all tags that are NOT <code>, </code>, <strong>, </strong>, <b>, </b>, <em>, </em>, <i>, </i>
  sanitized = sanitized.replace(/<\/?(?!code\b|strong\b|b\b|em\b|i\b)[a-z0-9_-]+[^>]*>/gi, '');

  // Normalize <b> -> <strong> and <i> -> <em>
  sanitized = sanitized
    .replace(/<b\b[^>]*>/gi, '<strong>')
    .replace(/<\/b>/gi, '</strong>')
    .replace(/<i\b[^>]*>/gi, '<em>')
    .replace(/<\/i>/gi, '</em>');

  // Also remove any attributes inside code/strong/em (e.g., <code style="..."> -> <code>)
  sanitized = sanitized
    .replace(/<code[^>]*>/gi, '<code>')
    .replace(/<strong[^>]*>/gi, '<strong>')
    .replace(/<em[^>]*>/gi, '<em>');

  // Tokenize by allowed tags
  const tokenRegex = /(<\/?(?:code|strong|em)>)/g;
  const parts = sanitized.split(tokenRegex);

  const elements = [];
  const stack = [{ tag: 'root', children: [] }];

  parts.forEach((part, index) => {
    if (!part) return;

    if (part === '<code>' || part === '<strong>' || part === '<em>') {
      const tag = part.slice(1, -1);
      const node = { tag, children: [] };
      stack[stack.length - 1].children.push(node);
      stack.push(node);
    } else if (part === '</code>' || part === '</strong>' || part === '</em>') {
      const tag = part.slice(2, -1);
      if (stack.length > 1 && stack[stack.length - 1].tag === tag) {
        stack.pop();
      }
    } else {
      // Decode common HTML entities safely
      const decodedText = part
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'");

      stack[stack.length - 1].children.push(decodedText);
    }
  });

  const renderNode = (node, key) => {
    if (typeof node === 'string') return node;
    const Tag = node.tag;
    const children = node.children.map((child, i) => renderNode(child, `${key}-${i}`));
    if (Tag === 'code') {
      return (
        <code
          key={key}
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-sky-600 dark:text-sky-400 font-mono text-[11px]"
        >
          {children}
        </code>
      );
    }
    if (Tag === 'strong') {
      return (
        <strong key={key} className="font-bold text-slate-900 dark:text-white">
          {children}
        </strong>
      );
    }
    if (Tag === 'em') {
      return (
        <em key={key} className="italic text-slate-700 dark:text-slate-300">
          {children}
        </em>
      );
    }
    return <React.Fragment key={key}>{children}</React.Fragment>;
  };

  return stack[0].children.map((child, idx) => renderNode(child, idx));
};

export const SafeHtml = ({ content, className = '' }) => {
  return <span className={className}>{parseSafeHtml(content)}</span>;
};

export default SafeHtml;
