import { describe, expect, it } from 'vitest';
import {
  addChild,
  ancestorRollup,
  applyTaskMarker,
  createDocument,
  cycleTaskState,
  extractTaskFromText,
  findNode,
  listTasks,
  normalizeDocumentTasks,
  plainTextSummary,
  rollupTasks,
  setTaskState,
} from './index';

function build() {
  let doc = createDocument('ریشه', { id: 'root' });
  doc = addChild(doc, 'root', 'الف', { id: 'a', task: 'todo' }).document;
  doc = addChild(doc, 'root', 'ب', { id: 'b', task: 'done' }).document;
  doc = addChild(doc, 'b', 'ب-۱', { id: 'b1', task: 'done' }).document;
  doc = addChild(doc, 'root', 'ج', { id: 'c' }).document;
  doc = addChild(doc, 'c', 'ج-۱', { id: 'c1', task: 'todo' }).document;
  doc = addChild(doc, 'c', 'ج-۲', { id: 'c2' }).document;
  return doc;
}

describe('task rollup', () => {
  it('counts done and total tasks across the whole subtree, node itself included', () => {
    const doc = build();
    expect(rollupTasks(doc.root)).toEqual({ done: 2, total: 4, percent: 50 });
  });

  it('computes rollups for any inner subtree', () => {
    const doc = build();
    const b = doc.root.children.find((child) => child.id === 'b')!;
    const c = doc.root.children.find((child) => child.id === 'c')!;
    expect(rollupTasks(b)).toEqual({ done: 2, total: 2, percent: 100 });
    expect(rollupTasks(c)).toEqual({ done: 0, total: 1, percent: 0 });
    expect(rollupTasks(c.children[1])).toEqual({ done: 0, total: 0, percent: 0 });
  });

  it('rounds percentages to the nearest integer', () => {
    let doc = createDocument('ریشه', { id: 'root' });
    doc = addChild(doc, 'root', '۱', { id: '1', task: 'done' }).document;
    doc = addChild(doc, 'root', '۲', { id: '2', task: 'todo' }).document;
    doc = addChild(doc, 'root', '۳', { id: '3', task: 'todo' }).document;
    expect(rollupTasks(doc.root)).toEqual({ done: 1, total: 3, percent: 33 });
    expect(rollupTasks(setTaskState(doc, '2', 'done').root)).toEqual({ done: 2, total: 3, percent: 67 });
  });

  it('returns zero percent when there are no tasks', () => {
    const doc = createDocument('ریشه', { id: 'root' });
    expect(rollupTasks(doc.root)).toEqual({ done: 0, total: 0, percent: 0 });
  });
});

describe('task state cycle', () => {
  it('cycles none -> todo -> done -> none', () => {
    expect(cycleTaskState('none')).toBe('todo');
    expect(cycleTaskState('todo')).toBe('done');
    expect(cycleTaskState('done')).toBe('none');
  });
});

describe('ancestor rollup badge', () => {
  it('is null when there are no tasks below the node', () => {
    const doc = build();
    const a = doc.root.children.find((child) => child.id === 'a')!;
    expect(ancestorRollup(a)).toBeNull();
    expect(ancestorRollup(doc.root.children.find((child) => child.id === 'c')!.children[1])).toBeNull();
  });

  it('counts the whole subtree only when a task lives strictly below the node', () => {
    const doc = build();
    expect(ancestorRollup(doc.root)).toEqual({ done: 2, total: 4, percent: 50 });
    const b = doc.root.children.find((child) => child.id === 'b')!;
    const c = doc.root.children.find((child) => child.id === 'c')!;
    expect(ancestorRollup(b)).toEqual({ done: 2, total: 2, percent: 100 });
    expect(ancestorRollup(c)).toEqual({ done: 0, total: 1, percent: 0 });
  });

  it('includes the node itself when it is a task and has tasks below it', () => {
    let doc = createDocument('ریشه', { id: 'root' });
    doc = addChild(doc, 'root', 'والد', { id: 'p', task: 'todo' }).document;
    doc = addChild(doc, 'p', 'فرزند', { id: 'ch', task: 'done' }).document;
    const parent = findNode(doc.root, 'p')!;
    expect(ancestorRollup(parent)).toEqual({ done: 1, total: 2, percent: 50 });
    expect(ancestorRollup(doc.root.children[0].children[0])).toBeNull();
  });
});

describe('task overview listing', () => {
  it('lists open tasks in document order with their ancestor path', () => {
    const doc = build();
    const open = listTasks(doc.root);
    expect(open.map((entry) => entry.id)).toEqual(['a', 'c1']);
    expect(open[0].ancestors.map((item) => item.id)).toEqual(['root']);
    expect(open[1].ancestors.map((item) => item.id)).toEqual(['root', 'c']);
    expect(open[1].text).toBe('ج-۱');
  });

  it('filters done tasks and all tasks', () => {
    const doc = build();
    expect(listTasks(doc.root, 'done').map((entry) => entry.id)).toEqual(['b', 'b1']);
    expect(listTasks(doc.root, 'all').map((entry) => entry.id)).toEqual(['a', 'b', 'b1', 'c1']);
  });

  it('skips nodes without a task and the node text keeps its markdown source', () => {
    let doc = createDocument('# ریشه', { id: 'root', task: 'done' });
    doc = addChild(doc, 'root', '**مهم**', { id: 'x', task: 'todo' }).document;
    const all = listTasks(doc.root, 'all');
    expect(all.map((entry) => entry.id)).toEqual(['root', 'x']);
    expect(all[1].text).toBe('**مهم**');
  });
});

describe('task markers in node text', () => {
  it('maps - [ ] and - [x] on the first line to task state and strips the marker', () => {
    expect(extractTaskFromText('- [ ] خرید نان')).toEqual({ task: 'todo', text: 'خرید نان' });
    expect(extractTaskFromText('- [x] خرید نان')).toEqual({ task: 'done', text: 'خرید نان' });
    expect(extractTaskFromText('- [X] کار')).toEqual({ task: 'done', text: 'کار' });
    expect(extractTaskFromText('* [ ] با ستاره')).toEqual({ task: 'todo', text: 'با ستاره' });
    expect(extractTaskFromText('1. [ ] با شماره')).toEqual({ task: 'todo', text: 'با شماره' });
    expect(extractTaskFromText('- [ ]')).toEqual({ task: 'todo', text: '' });
    expect(extractTaskFromText('  - [ ] با فاصله')).toEqual({ task: 'todo', text: 'با فاصله' });
  });

  it('keeps continuation lines after the stripped first line', () => {
    expect(extractTaskFromText('- [ ] خط اول\nخط دوم')).toEqual({
      task: 'todo',
      text: 'خط اول\nخط دوم',
    });
    expect(extractTaskFromText('- [x]\nخط دوم')).toEqual({ task: 'done', text: 'خط دوم' });
  });

  it('leaves text without a leading task marker unchanged', () => {
    expect(extractTaskFromText('خرید نان')).toEqual({ task: 'none', text: 'خرید نان' });
    expect(extractTaskFromText('متن - [ ] وسط خط')).toEqual({ task: 'none', text: 'متن - [ ] وسط خط' });
    expect(extractTaskFromText('- [ ]x بدون فاصله')).toEqual({ task: 'none', text: '- [ ]x بدون فاصله' });
    expect(extractTaskFromText('خط اول\n- [ ] خط دوم')).toEqual({ task: 'none', text: 'خط اول\n- [ ] خط دوم' });
    expect(extractTaskFromText('')).toEqual({ task: 'none', text: '' });
  });

  it('applyTaskMarker updates the task and text of the node', () => {
    let doc = createDocument('ریشه', { id: 'root' });
    doc = addChild(doc, 'root', '- [ ] کار مهم', { id: 'a' }).document;
    doc = addChild(doc, 'root', 'یادداشت', { id: 'b', task: 'todo' }).document;

    const applied = applyTaskMarker(doc, 'a');
    expect(findNode(applied.root, 'a')).toMatchObject({ task: 'todo', text: 'کار مهم' });
    expect(applyTaskMarker(applied, 'a')).toBe(applied);

    const done = applyTaskMarker(doc, 'b');
    expect(findNode(done.root, 'b')).toMatchObject({ task: 'todo', text: 'یادداشت' });
  });

  it('maps a done marker over an open task without removing the task', () => {
    let doc = createDocument('ریشه', { id: 'root', task: 'todo' });
    doc = { ...doc, root: { ...doc.root, text: '- [x] کار انجام شد' } };
    const applied = applyTaskMarker(doc, 'root');
    expect(applied.root.task).toBe('done');
    expect(applied.root.text).toBe('کار انجام شد');
  });

  it('normalizes markers across an opened document', () => {
    let doc = createDocument('- [ ] ریشه', { id: 'root' });
    doc = addChild(doc, 'root', '- [x] فرزند', { id: 'a' }).document;
    doc = addChild(doc, 'a', 'بدون نشانه', { id: 'b', task: 'todo' }).document;

    const normalized = normalizeDocumentTasks(doc);
    expect(normalized.root).toMatchObject({ task: 'todo', text: 'ریشه' });
    expect(findNode(normalized.root, 'a')).toMatchObject({ task: 'done', text: 'فرزند' });
    expect(findNode(normalized.root, 'b')).toMatchObject({ task: 'todo', text: 'بدون نشانه' });
    expect(normalizeDocumentTasks(normalized)).toBe(normalized);
  });
});

describe('plain text summary', () => {
  it('extracts the first non-empty line without markdown syntax', () => {
    expect(plainTextSummary('## عنوان **مهم**')).toBe('عنوان مهم');
    expect(plainTextSummary('\n\n- [ ] کار با `کد` و [پیوند](https://example.com)')).toBe('کار با کد و پیوند');
    expect(plainTextSummary('   ')).toBe('');
    expect(plainTextSummary('یک\nدو')).toBe('یک');
  });

  it('truncates long summaries with an ellipsis', () => {
    const summary = plainTextSummary('سلام دنیا', 6);
    expect(summary).toBe('سلام …');
    expect(Array.from(plainTextSummary('ب'.repeat(120))).length).toBe(90);
  });
});
