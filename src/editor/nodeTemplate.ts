/** HTML templates for node cards rendered by maxGraph and the inline live preview. */

import { escapeHtml, renderMarkdown, type NodeKind } from '../core';

const PLACEHOLDERS: Readonly<Record<NodeKind, string>> = {
  root: 'موضوع اصلی را بنویسید…',
  branch: 'شاخهٔ جدید…',
  leaf: 'متن گره…',
};

/** Rendered markdown (or a placeholder) that goes inside a node card. */
export function buildCardContentHtml(text: string, kind: NodeKind): string {
  if (text.trim() === '') {
    return `<span class="mm-placeholder">${PLACEHOLDERS[kind]}</span>`;
  }
  // maxGraph turns every newline in an HTML label into a <br>. Strip newlines
  // outside <pre> blocks so measured cards and graph labels match, keep code
  // line breaks, and drop the trailing code newline that would become a blank
  // line only in the graph label.
  return renderMarkdown(text).replace(
    /<pre(?:\s[^>]*)?>[\s\S]*?<\/pre>|[\r\n]+/g,
    (segment) =>
      segment.startsWith('<pre') ? segment.replace(/\r?\n(?=<\/code><\/pre>)/, '') : '',
  );
}

/** Complete card markup used as a maxGraph HTML vertex label. */
export function buildNodeLabelHtml(
  id: string,
  text: string,
  kind: NodeKind,
  selected: boolean,
): string {
  const classes = ['mm-node-card', `kind-${kind}`, selected ? 'is-selected' : ''].filter(Boolean).join(' ');
  return (
    `<div class="${classes}" dir="rtl" data-node-id="${escapeHtml(id)}" data-node-kind="${kind}">` +
    `<div class="mm-node-content">${buildCardContentHtml(text, kind)}</div></div>`
  );
}
