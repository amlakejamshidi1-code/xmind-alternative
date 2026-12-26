/** Balanced right-to-left tree layout for a mind map document. */

import type { MindMapDocument, MindMapNode, NodeId } from './model';

export type NodeKind = 'root' | 'branch' | 'leaf';

export interface NodeSize {
  readonly width: number;
  readonly height: number;
}

export interface NodeLayout extends NodeSize {
  /** Left edge in world coordinates. */
  readonly x: number;
  /** Top edge in world coordinates. */
  readonly y: number;
  readonly depth: number;
  readonly kind: NodeKind;
}

export interface LayoutBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface MindMapLayout {
  readonly nodes: ReadonlyMap<NodeId, NodeLayout>;
  readonly bounds: LayoutBounds;
}

export interface LayoutOptions {
  /** Horizontal distance between a parent and its children. Defaults to 68. */
  readonly horizontalGap?: number;
  /** Vertical distance between sibling subtrees. Defaults to 18. */
  readonly verticalGap?: number;
}

export const NODE_CARD_LIMITS: Readonly<Record<NodeKind, { minWidth: number; maxWidth: number }>> = {
  root: { minWidth: 190, maxWidth: 300 },
  branch: { minWidth: 128, maxWidth: 248 },
  leaf: { minWidth: 112, maxWidth: 232 },
};

export const DEFAULT_HORIZONTAL_GAP = 68;
export const DEFAULT_VERTICAL_GAP = 18;

/** Structural role of a node: root, a node with children, or a leaf. */
export function getNodeKind(node: MindMapNode, depth: number): NodeKind {
  if (depth === 0) return 'root';
  return node.children.length > 0 ? 'branch' : 'leaf';
}

interface TextLine {
  readonly text: string;
  readonly heading: boolean;
}

function plainLines(source: string): TextLine[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  return lines.map((rawLine) => {
    const heading = /^\s{0,3}#{1,6}\s+/.test(rawLine);
    const text = rawLine
      .replace(/^\s{0,3}#{1,6}\s+/, '')
      .replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, '')
      .replace(/^\s*>\s?/, '')
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[*_`~]/g, '')
      .trimEnd();
    return { text, heading };
  });
}

/**
 * Deterministic card-size estimate used when DOM measurements are unavailable.
 * The editor refines these sizes by measuring rendered cards in the browser.
 */
export function estimateNodeCardSize(text: string, kind: NodeKind): NodeSize {
  const limits = NODE_CARD_LIMITS[kind];
  const lines = plainLines(text);
  const longest = lines.reduce((max, line) => Math.max(max, line.text.length), 0);
  const width = Math.min(
    limits.maxWidth,
    Math.max(limits.minWidth, Math.ceil(longest * 7.5 + (kind === 'root' ? 46 : 36))),
  );

  const horizontalPadding = kind === 'root' ? 44 : 34;
  const verticalPadding = kind === 'root' ? 38 : 28;
  const usableWidth = Math.max(40, width - horizontalPadding);
  let height = verticalPadding;
  for (const line of lines) {
    const charsPerLine = Math.max(1, Math.floor(usableWidth / (line.heading ? 9.2 : 7.5)));
    const wrapped = Math.max(1, Math.ceil(line.text.length / charsPerLine));
    height += wrapped * (line.heading ? 29 : 24) + (line.heading ? 5 : 0);
  }

  return { width, height: Math.max(kind === 'root' ? 68 : 50, Math.ceil(height)) };
}

function validSize(size: NodeSize | undefined): size is NodeSize {
  return (
    size !== undefined &&
    Number.isFinite(size.width) &&
    Number.isFinite(size.height) &&
    size.width > 0 &&
    size.height > 0
  );
}

/**
 * Lay out a mind map with the root on the right and every generation extending
 * to the left. Each subtree gets a vertical band; a parent is centered in its
 * band, which keeps branches balanced. Positions are normalized so the top-left
 * corner of the layout bounds is (0, 0).
 */
export function layoutMindMap(
  document: MindMapDocument,
  sizes?: ReadonlyMap<NodeId, NodeSize>,
  options: LayoutOptions = {},
): MindMapLayout {
  const horizontalGap = options.horizontalGap ?? DEFAULT_HORIZONTAL_GAP;
  const verticalGap = options.verticalGap ?? DEFAULT_VERTICAL_GAP;

  const resolvedSizes = new Map<NodeId, NodeSize>();
  const bandHeights = new Map<NodeId, number>();

  const measureBand = (node: MindMapNode, depth: number): number => {
    const kind = getNodeKind(node, depth);
    const provided = sizes?.get(node.id);
    const size = validSize(provided)
      ? { width: Math.ceil(provided.width), height: Math.ceil(provided.height) }
      : estimateNodeCardSize(node.text, kind);
    resolvedSizes.set(node.id, size);

    if (node.children.length === 0) {
      bandHeights.set(node.id, size.height);
      return size.height;
    }

    let childrenHeight = 0;
    node.children.forEach((child, index) => {
      childrenHeight += measureBand(child, depth + 1);
      if (index > 0) childrenHeight += verticalGap;
    });
    const band = Math.max(size.height, childrenHeight);
    bandHeights.set(node.id, band);
    return band;
  };

  measureBand(document.root, 0);

  const relative = new Map<NodeId, NodeLayout>();
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  const place = (node: MindMapNode, top: number, right: number, depth: number, kind: NodeKind): void => {
    const size = resolvedSizes.get(node.id)!;
    const band = bandHeights.get(node.id)!;
    const x = right - size.width;
    const y = top + (band - size.height) / 2;

    relative.set(node.id, { x, y, width: size.width, height: size.height, depth, kind });
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + size.width);
    maxY = Math.max(maxY, y + size.height);

    if (node.children.length === 0) return;

    let childrenHeight = 0;
    node.children.forEach((child, index) => {
      childrenHeight += bandHeights.get(child.id)!;
      if (index > 0) childrenHeight += verticalGap;
    });

    let childTop = top + (band - childrenHeight) / 2;
    for (const child of node.children) {
      place(child, childTop, x - horizontalGap, depth + 1, getNodeKind(child, depth + 1));
      childTop += bandHeights.get(child.id)! + verticalGap;
    }
  };

  place(document.root, 0, 0, 0, 'root');

  const nodes = new Map<NodeId, NodeLayout>();
  for (const [id, rect] of relative) {
    nodes.set(id, { ...rect, x: rect.x - minX, y: rect.y - minY });
  }

  return {
    nodes,
    bounds: { x: 0, y: 0, width: maxX - minX, height: maxY - minY },
  };
}
