import { describe, expect, it } from 'vitest';
import {
  addChild,
  addSibling,
  containsNode,
  countNodes,
  createDocument,
  deleteSubtree,
  findNode,
  findParent,
  getAncestors,
  moveNode,
  reorderNode,
  setNodeText,
  setTaskState,
  type MindMapDocument,
} from './index';

/** root -> [a -> [a1, a2], b, c, d] */
function makeFixture(): MindMapDocument {
  let doc = createDocument('ریشه', { id: 'root' });
  doc = addChild(doc, 'root', 'الف', { id: 'a' }).document;
  doc = addChild(doc, 'root', 'ب', { id: 'b', task: 'todo' }).document;
  doc = addChild(doc, 'root', 'ج', { id: 'c' }).document;
  doc = addChild(doc, 'root', 'د', { id: 'd', task: 'done' }).document;
  doc = addChild(doc, 'a', 'الف-۱', { id: 'a1' }).document;
  doc = addChild(doc, 'a', 'الف-۲', { id: 'a2' }).document;
  return doc;
}

function ids(doc: MindMapDocument): string[] {
  return doc.root.children.map((child) => child.id);
}

function collectIds(doc: MindMapDocument): string[] {
  const out: string[] = [];
  const visit = (node: MindMapDocument['root']): void => {
    out.push(node.id);
    node.children.forEach(visit);
  };
  visit(doc.root);
  return out;
}

describe('document model', () => {
  it('creates a document with a root node', () => {
    const doc = createDocument('عنوان', { id: 'root', task: 'todo' });
    expect(doc.version).toBe(1);
    expect(doc.root).toEqual({ id: 'root', text: 'عنوان', task: 'todo', children: [] });
  });

  it('adds children without mutating the previous document', () => {
    const doc = createDocument('ریشه', { id: 'root' });
    const first = addChild(doc, 'root', 'فرزند', { id: 'child' });

    expect(first.node).toEqual({ id: 'child', text: 'فرزند', task: 'none', children: [] });
    expect(doc.root.children).toHaveLength(0);
    expect(first.document.root.children.map((child) => child.id)).toEqual(['child']);
    expect(first.document.root).not.toBe(doc.root);
  });

  it('rejects adding a child to an unknown parent or with a duplicate id', () => {
    const doc = makeFixture();
    expect(() => addChild(doc, 'missing', 'x')).toThrow(/Node not found/);
    expect(() => addChild(doc, 'root', 'x', { id: 'a' })).toThrow(/Duplicate node id/);
  });

  it('adds siblings before and after a node', () => {
    const doc = makeFixture();
    const before = addSibling(doc, 'b', 'before', 'قبل از ب', { id: 'before-b' });
    const after = addSibling(before.document, 'c', 'after', 'بعد از ج', { id: 'after-c' });

    expect(ids(after.document)).toEqual(['a', 'before-b', 'b', 'c', 'after-c', 'd']);
    expect(findParent(after.document.root, 'after-c')?.id).toBe('root');
  });

  it('defaults to adding a sibling after and supports nested siblings', () => {
    const doc = makeFixture();
    const result = addSibling(doc, 'a1', 'after', 'خواهر', { id: 'a3' });
    expect(findNode(result.document.root, 'a')?.children.map((child) => child.id)).toEqual([
      'a1',
      'a3',
      'a2',
    ]);
    expect(() => addSibling(doc, 'root', 'after', 'x')).toThrow(/root/);
    expect(() => addSibling(doc, 'missing', 'after', 'x')).toThrow(/Node not found/);
  });

  it('deletes a whole subtree and rejects deleting the root', () => {
    const doc = makeFixture();
    const next = deleteSubtree(doc, 'a');

    expect(ids(next)).toEqual(['b', 'c', 'd']);
    expect(findNode(next.root, 'a1')).toBeUndefined();
    expect(findNode(next.root, 'a2')).toBeUndefined();
    expect(collectIds(doc)).toEqual(['root', 'a', 'a1', 'a2', 'b', 'c', 'd']);
    expect(() => deleteSubtree(doc, 'root')).toThrow(/root/);
    expect(() => deleteSubtree(doc, 'missing')).toThrow(/Node not found/);
  });

  it('moves a subtree under another parent at a chosen index', () => {
    const doc = makeFixture();
    const moved = moveNode(doc, 'a', 'c', 0);
    const c = findNode(moved.root, 'c');

    expect(c?.children.map((child) => child.id)).toEqual(['a']);
    expect(findNode(moved.root, 'a')?.children.map((child) => child.id)).toEqual(['a1', 'a2']);
    expect(ids(moved)).toEqual(['b', 'c', 'd']);
  });

  it('appends to the end of the target parent when no index is given', () => {
    const doc = makeFixture();
    const moved = moveNode(doc, 'b', 'a');
    expect(findNode(moved.root, 'a')?.children.map((child) => child.id)).toEqual(['a1', 'a2', 'b']);
    expect(ids(moved)).toEqual(['a', 'c', 'd']);
  });

  it('interprets the index after removing the node from its old position', () => {
    const doc = makeFixture();
    const moved = moveNode(doc, 'a', 'root', 2);
    expect(ids(moved)).toEqual(['b', 'c', 'a', 'd']);
  });

  it('reorders nodes within their current parent', () => {
    const doc = makeFixture();
    const moved = reorderNode(doc, 'b', 2);
    expect(ids(moved)).toEqual(['a', 'c', 'b', 'd']);
    expect(reorderNode(moved, 'd', 0).root.children.map((child) => child.id)).toEqual([
      'd',
      'a',
      'c',
      'b',
    ]);
    expect(() => reorderNode(doc, 'root', 0)).toThrow(/root/);
    expect(() => reorderNode(doc, 'b', 4)).toThrow(RangeError);
    expect(() => reorderNode(doc, 'b', -1)).toThrow(RangeError);
  });

  it('rejects moving a node into itself or its descendants', () => {
    const doc = makeFixture();
    expect(() => moveNode(doc, 'a', 'a')).toThrow(/descendants/);
    expect(() => moveNode(doc, 'a', 'a1')).toThrow(/descendants/);
    expect(() => moveNode(doc, 'root', 'a')).toThrow(/root/);
    expect(() => moveNode(doc, 'missing', 'root')).toThrow(/Node not found/);
    expect(() => moveNode(doc, 'a', 'missing')).toThrow(/Node not found/);
    expect(() => moveNode(doc, 'a', 'root', 99)).toThrow(RangeError);
    expect(() => moveNode(doc, 'a', 'root', 1.5)).toThrow(RangeError);
  });

  it('finds nodes, parents, ancestors and subtree sizes', () => {
    const doc = makeFixture();
    expect(findNode(doc.root, 'a1')?.text).toBe('الف-۱');
    expect(findNode(doc.root, 'missing')).toBeUndefined();
    expect(findParent(doc.root, 'a1')?.id).toBe('a');
    expect(findParent(doc.root, 'root')).toBeUndefined();
    expect(getAncestors(doc.root, 'a1').map((node) => node.id)).toEqual(['root', 'a']);
    expect(getAncestors(doc.root, 'root')).toEqual([]);
    expect(getAncestors(doc.root, 'missing')).toEqual([]);
    expect(containsNode(doc.root, 'a2')).toBe(true);
    expect(containsNode(doc.root, 'missing')).toBe(false);
    expect(countNodes(doc.root)).toBe(7);
    expect(countNodes(findNode(doc.root, 'a')!)).toBe(3);
  });

  it('updates text and task state immutably and returns the same doc for no-ops', () => {
    const doc = makeFixture();
    const edited = setNodeText(doc, 'b', '**مهم**');
    expect(findNode(edited.root, 'b')?.text).toBe('**مهم**');
    expect(findNode(doc.root, 'b')?.text).toBe('ب');
    expect(setNodeText(doc, 'b', 'ب')).toBe(doc);

    const toggled = setTaskState(doc, 'b', 'done');
    expect(findNode(toggled.root, 'b')?.task).toBe('done');
    expect(findNode(doc.root, 'b')?.task).toBe('todo');
    expect(setTaskState(doc, 'b', 'todo')).toBe(doc);

    expect(() => setNodeText(doc, 'missing', 'x')).toThrow(/Node not found/);
    expect(() => setTaskState(doc, 'missing', 'done')).toThrow(/Node not found/);
  });
});
