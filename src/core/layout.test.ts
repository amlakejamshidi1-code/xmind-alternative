import { describe, expect, it } from 'vitest';
import {
  addChild,
  createDocument,
  estimateNodeCardSize,
  layoutMindMap,
  type MindMapDocument,
  type NodeSize,
} from './index';

function makeTree(): MindMapDocument {
  let doc = createDocument('ریشه', { id: 'root' });
  doc = addChild(doc, 'root', 'الف', { id: 'a' }).document;
  doc = addChild(doc, 'root', 'ب', { id: 'b' }).document;
  doc = addChild(doc, 'root', 'ج', { id: 'c' }).document;
  doc = addChild(doc, 'b', 'ب-۱', { id: 'b1' }).document;
  return doc;
}

const sizes = new Map<string, NodeSize>([
  ['root', { width: 100, height: 60 }],
  ['a', { width: 80, height: 40 }],
  ['b', { width: 80, height: 80 }],
  ['c', { width: 70, height: 30 }],
  ['b1', { width: 60, height: 30 }],
]);

describe('layoutMindMap', () => {
  it('places the root on the right and generations to the left (RTL)', () => {
    const layout = layoutMindMap(makeTree(), sizes, { horizontalGap: 20, verticalGap: 10 });

    expect([...layout.nodes.keys()]).toEqual(['root', 'a', 'b', 'b1', 'c']);
    expect(layout.nodes.get('root')).toMatchObject({ x: 180, y: 55, kind: 'root', depth: 0 });
    expect(layout.nodes.get('a')).toMatchObject({ x: 80, y: 0, kind: 'leaf', depth: 1 });
    expect(layout.nodes.get('b')).toMatchObject({ x: 80, y: 50, kind: 'branch', depth: 1 });
    expect(layout.nodes.get('b1')).toMatchObject({ x: 0, y: 75, kind: 'leaf', depth: 2 });
    expect(layout.nodes.get('c')).toMatchObject({ x: 90, y: 140, kind: 'leaf', depth: 1 });
  });

  it('normalizes bounds to start at the origin and keeps siblings in order', () => {
    const layout = layoutMindMap(makeTree(), sizes, { horizontalGap: 20, verticalGap: 10 });

    expect(layout.bounds).toEqual({ x: 0, y: 0, width: 280, height: 170 });
    const a = layout.nodes.get('a')!;
    const b = layout.nodes.get('b')!;
    const c = layout.nodes.get('c')!;
    expect(a.y).toBeLessThan(b.y);
    expect(b.y).toBeLessThan(c.y);

    const root = layout.nodes.get('root')!;
    expect(root.x).toBeGreaterThan(a.x);
    expect(b.x).toBeGreaterThan(layout.nodes.get('b1')!.x);
    for (const rect of layout.nodes.values()) {
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(layout.bounds.width);
      expect(rect.y + rect.height).toBeLessThanOrEqual(layout.bounds.height);
    }
  });

  it('never overlaps cards in a larger mixed tree', () => {
    let doc = createDocument('مرکز', { id: 'root' });
    for (let i = 0; i < 5; i += 1) {
      doc = addChild(doc, 'root', `شاخهٔ ${i}`, { id: `b${i}` }).document;
      for (let j = 0; j < i; j += 1) {
        doc = addChild(doc, `b${i}`, `زیرشاخهٔ ${i}-${j}`, { id: `b${i}-${j}` }).document;
      }
    }
    const layout = layoutMindMap(doc);
    const rects = [...layout.nodes.values()];
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        const first = rects[i];
        const second = rects[j];
        const separated =
          first.x + first.width <= second.x ||
          second.x + second.width <= first.x ||
          first.y + first.height <= second.y ||
          second.y + second.height <= first.y;
        expect(separated, `${first.kind} overlaps ${second.kind}`).toBe(true);
      }
    }
  });

  it('handles a single root and falls back to deterministic estimates', () => {
    const layout = layoutMindMap(createDocument('فقط ریشه', { id: 'root' }));

    expect(layout.nodes.size).toBe(1);
    const root = layout.nodes.get('root')!;
    expect(root).toMatchObject({ x: 0, y: 0, kind: 'root', depth: 0 });
    expect(root.width).toBeGreaterThanOrEqual(190);
    expect(layout.bounds).toEqual({ x: 0, y: 0, width: root.width, height: root.height });
  });

  it('estimates larger cards for longer markdown text without exceeding limits', () => {
    const short = estimateNodeCardSize('سلام', 'leaf');
    const long = estimateNodeCardSize('## عنوان\n\nیک متن بسیار طولانی فارسی برای آزمودن اندازهٔ کارت '.repeat(4), 'leaf');
    const huge = estimateNodeCardSize('x'.repeat(2000), 'root');

    expect(long.height).toBeGreaterThan(short.height);
    expect(long.width).toBeLessThanOrEqual(232);
    expect(huge.width).toBe(300);
    const layout = layoutMindMap(createDocument('x'.repeat(2000), { id: 'root' }));
    expect(layout.nodes.get('root')!.height).toBe(huge.height);
  });
});
