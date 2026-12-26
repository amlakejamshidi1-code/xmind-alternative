import { Marked, type RendererObject } from 'marked';

/** Escape text for safe use in HTML text nodes and quoted attribute values. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ALLOWED_PROTOCOLS = new Set(['http', 'https', 'mailto']);
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/g;
const PROBE_STRIP = /[\s\u0000-\u001f\u007f\u200b-\u200f\u2028\u2029\ufeff]+/g;

function codePointToString(code: number, fallback: string): string {
  if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return fallback;
  try {
    return String.fromCodePoint(code);
  } catch {
    return fallback;
  }
}

/** Decode enough HTML entities to catch obfuscated URL schemes like `java&#115;cript:`. */
function decodeEntitiesForProbe(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (match, hex: string) => codePointToString(parseInt(hex, 16), match))
    .replace(/&#(\d+);?/g, (match, dec: string) => codePointToString(parseInt(dec, 10), match))
    .replace(/&colon;/gi, ':')
    .replace(/&tab;/gi, '\t')
    .replace(/&newline;/gi, '\n')
    .replace(/&amp;/gi, '&');
}

/**
 * Allow only absolute http(s) and mailto links.
 * Returns a cleaned URL or `null` when the link must not become clickable.
 */
export function sanitizeUrl(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const trimmed = raw.replace(CONTROL_CHARS, '').trim();
  if (!trimmed) return null;

  const probe = decodeEntitiesForProbe(trimmed).replace(PROBE_STRIP, '');
  const match = /^([a-z][a-z0-9+.-]*):/i.exec(probe);
  if (!match) return null;

  const protocol = match[1].toLowerCase();
  return ALLOWED_PROTOCOLS.has(protocol) ? trimmed : null;
}

const renderer: RendererObject = {
  html({ text }) {
    // Raw HTML is never emitted; it is shown as escaped text instead.
    return escapeHtml(text);
  },

  heading({ tokens, depth }) {
    return `<h${depth} dir="auto">${this.parser.parseInline(tokens)}</h${depth}>\n`;
  },

  paragraph({ tokens }) {
    return `<p dir="auto">${this.parser.parseInline(tokens)}</p>\n`;
  },

  link(token) {
    const label = token.tokens?.length
      ? this.parser.parseInline(token.tokens)
      : escapeHtml(token.text ?? '');
    const href = sanitizeUrl(token.href);
    if (href === null) return label;

    const title = token.title ? ` title="${escapeHtml(token.title)}"` : '';
    return `<a href="${escapeHtml(href)}"${title} target="_blank" rel="noopener noreferrer nofollow">${label}</a>`;
  },

  image(token) {
    // Images are not embedded (no remote requests); keep the alt text as plain text.
    return `<span class="md-image-alt">${escapeHtml(token.text ?? '')}</span>`;
  },

  checkbox({ checked }) {
    return `<input type="checkbox" class="task-checkbox"${checked ? ' checked' : ''} disabled aria-hidden="true" /> `;
  },

  text(token) {
    if ('tokens' in token && token.tokens) {
      return this.parser.parseInline(token.tokens);
    }
    if ('escaped' in token && token.escaped) return token.text;
    return escapeHtml(token.text);
  },
};

/**
 * One-line plain-text summary of node markdown: the first non-empty line
 * with block/inline markup stripped, truncated with an ellipsis.
 */
export function plainTextSummary(source: string, maxLength = 90): string {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  let summary = '';
  for (const rawLine of lines) {
    const cleaned = rawLine
      .replace(/\s*```+\s*/g, '')
      .replace(/^\s{0,3}#{1,6}\s+/, '')
      .replace(/^\s*(?:[-*+]|\d{1,9}[.)])\s+(?:\[[ xX]\]\s+)?/, '')
      .replace(/^\s*>\s?/, '')
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/[*_~]+/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned !== '') {
      summary = cleaned;
      break;
    }
  }
  const chars = Array.from(summary);
  return chars.length > maxLength ? `${chars.slice(0, Math.max(1, maxLength - 1)).join('')}…` : summary;
}

const markdown = new Marked({
  gfm: true,
  breaks: true,
  renderer,
});

/**
 * Render node markdown (headings, lists, task items and inline formatting) to
 * safe HTML wrapped in an auto-direction container. Raw HTML is escaped and
 * only http(s)/mailto links become anchors.
 */
export function renderMarkdown(source: string): string {
  const html = markdown.parse(source) as string;
  return `<div class="md" dir="auto">${html}</div>`;
}

/** Render a single line (or fragment) of markdown without the block wrapper. */
export function renderInlineMarkdown(source: string): string {
  return markdown.parseInline(source) as string;
}
