import { describe, expect, it } from 'vitest';
import { addChild, createDocument, rollupTasks, setTaskState } from './index';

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
