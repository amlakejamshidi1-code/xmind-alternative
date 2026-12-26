/** HTML templates for node cards rendered by maxGraph and the inline live preview. */

import {
  escapeHtml,
  renderMarkdown,
  type NodeKind,
  type TaskRollup,
  type TaskState,
} from '../core';

const PLACEHOLDERS: Readonly<Record<NodeKind, string>> = {
  root: 'موضوع اصلی را بنویسید…',
  branch: 'شاخهٔ جدید…',
  leaf: 'متن گره…',
};

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

/** Convert Latin digits in a number or string to Persian digits. */
export function toPersianDigits(value: number | string): string {
  return String(value).replace(/[0-9]/g, (digit) => PERSIAN_DIGITS[Number(digit)]);
}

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

/** Checkbox button shown on a card when the node is a task. */
export function buildTaskToggleHtml(id: string, task: TaskState): string {
  if (task === 'none') return '';
  const done = task === 'done';
  const label = done ? 'علامت‌زدن به‌عنوان انجام‌نشده' : 'علامت‌زدن به‌عنوان انجام‌شده';
  const icon = done
    ? '<circle cx="10" cy="10" r="8.25" fill="currentColor"/><path d="m6.2 10.3 2.5 2.5 4.9-5.2" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
    : '<circle cx="10" cy="10" r="8.25" stroke="currentColor" stroke-width="1.8"/>';
  return (
    `<button type="button" class="mm-task-toggle" data-task-toggle="${escapeHtml(id)}" role="checkbox" ` +
    `aria-checked="${done}" aria-label="${label}" title="${label}">` +
    `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" aria-hidden="true">${icon}</svg></button>`
  );
}

/** Progress pill shown on ancestor cards with the subtree task rollup. */
export function buildRollupHtml(rollup: TaskRollup): string {
  const percent = Math.max(0, Math.min(100, rollup.percent));
  const count = `${toPersianDigits(rollup.done)} از ${toPersianDigits(rollup.total)}`;
  const label = `پیشرفت کارها: ${count} انجام شده`;
  return (
    `<div class="mm-rollup" role="img" aria-label="${label}" title="${label}">` +
    `<span class="mm-rollup-track" aria-hidden="true"><span class="mm-rollup-fill" style="inline-size:${percent}%"></span></span>` +
    `<span class="mm-rollup-text">${count}</span></div>`
  );
}

/** Inner card markup shared by graph labels and off-screen measurement. */
export function buildCardInnerHtml(
  id: string,
  text: string,
  kind: NodeKind,
  task: TaskState = 'none',
  rollup: TaskRollup | null = null,
): string {
  const rollupHtml = rollup && rollup.total > 0 ? buildRollupHtml(rollup) : '';
  return (
    buildTaskToggleHtml(id, task) +
    `<div class="mm-node-body"><div class="mm-node-content">${buildCardContentHtml(text, kind)}</div>${rollupHtml}</div>`
  );
}

/** Complete card markup used as a maxGraph HTML vertex label. */
export function buildNodeLabelHtml(
  id: string,
  text: string,
  kind: NodeKind,
  selected: boolean,
  task: TaskState = 'none',
  rollup: TaskRollup | null = null,
): string {
  const classes = [
    'mm-node-card',
    `kind-${kind}`,
    selected ? 'is-selected' : '',
    task === 'done' ? 'is-done' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    `<div class="${classes}" dir="rtl" data-node-id="${escapeHtml(id)}" data-node-kind="${kind}" data-task="${task}">` +
    buildCardInnerHtml(id, text, kind, task, rollup) +
    '</div>'
  );
}
