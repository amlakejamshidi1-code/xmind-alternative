/** Immutable tree operations on a mind map document. */

import {
  createNode,
  createNodeId,
  type MindMapDocument,
  type MindMapNode,
  type NodeId,
  type TaskState,
} from './model';

export interface AddNodeResult {
  readonly document: MindMapDocument;
  readonly node: MindMapNode;
}

export interface AddNodeOptions {
  id?: NodeId;
  task?: TaskState;
}

export type SiblingPosition = 'before' | 'after';

/** True when `id` exists anywhere in the subtree rooted at `node`. */
export function containsNode(node: MindMapNode, id: NodeId): boolean {
  if (node.id === id) return true;
  return node.children.some((child) => containsNode(child, id));
}

/** Find a node anywhere in the subtree, or `undefined`. */
export function findNode(node: MindMapNode, id: NodeId): MindMapNode | undefined {
  if (node.id === id) return node;
  for (const child of node.children) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return undefined;
}

/** Find the parent of a node. Returns `undefined` for the root or a missing id. */
export function findParent(node: MindMapNode, id: NodeId): MindMapNode | undefined {
  for (const child of node.children) {
    if (child.id === id) return node;
    const found = findParent(child, id);
    if (found) return found;
  }
  return undefined;
}

/**
 * Return the path from the root down to (but not including) `id`.
 * Returns `[]` for the root and for an unknown id.
 */
export function getAncestors(root: MindMapNode, id: NodeId): readonly MindMapNode[] {
  const search = (node: MindMapNode, path: MindMapNode[]): MindMapNode[] | undefined => {
    if (node.id === id) return path;
    for (const child of node.children) {
      const found = search(child, [...path, node]);
      if (found) return found;
    }
    return undefined;
  };
  return search(root, []) ?? [];
}

/** Number of nodes in a subtree (including the given node). */
export function countNodes(node: MindMapNode): number {
  let total = 1;
  for (const child of node.children) total += countNodes(child);
  return total;
}

/** Replace the node with `id` by the result of `update`, sharing untouched branches. */
function mapNode(
  node: MindMapNode,
  id: NodeId,
  update: (node: MindMapNode) => MindMapNode,
): MindMapNode | undefined {
  if (node.id === id) return update(node);

  let changed = false;
  const children = node.children.map((child) => {
    const next = mapNode(child, id, update);
    if (next !== undefined) {
      changed = true;
      return next;
    }
    return child;
  });

  return changed ? { ...node, children } : undefined;
}

function replaceNode(doc: MindMapDocument, id: NodeId, update: (node: MindMapNode) => MindMapNode): MindMapDocument {
  const nextRoot = mapNode(doc.root, id, update);
  if (nextRoot === undefined) throw new Error(`Node not found: ${id}`);
  return { ...doc, root: nextRoot };
}

function makeUniqueNode(root: MindMapNode, text: string, options: AddNodeOptions): MindMapNode {
  const id = options.id ?? createNodeId();
  if (containsNode(root, id)) throw new Error(`Duplicate node id: ${id}`);
  return createNode(text, { id, task: options.task ?? 'none' });
}

/**
 * Append a new last child to `parentId`.
 * Throws when the parent does not exist or the id is already in use.
 */
export function addChild(
  doc: MindMapDocument,
  parentId: NodeId,
  text = '',
  options: AddNodeOptions = {},
): AddNodeResult {
  const parent = findNode(doc.root, parentId);
  if (!parent) throw new Error(`Node not found: ${parentId}`);

  const node = makeUniqueNode(doc.root, text, options);
  const next = replaceNode(doc, parentId, (current) => ({
    ...current,
    children: [...current.children, node],
  }));
  return { document: next, node };
}

/**
 * Insert a sibling next to `siblingId`. The root cannot have siblings.
 * Throws when the sibling does not exist or the id is already in use.
 */
export function addSibling(
  doc: MindMapDocument,
  siblingId: NodeId,
  position: SiblingPosition = 'after',
  text = '',
  options: AddNodeOptions = {},
): AddNodeResult {
  if (doc.root.id === siblingId) throw new Error('Cannot add a sibling to the root node');
  const parent = findParent(doc.root, siblingId);
  if (!parent) throw new Error(`Node not found: ${siblingId}`);

  const node = makeUniqueNode(doc.root, text, options);
  const targetIndex = parent.children.findIndex((child) => child.id === siblingId);
  const insertAt = position === 'before' ? targetIndex : targetIndex + 1;

  const next = replaceNode(doc, parent.id, (current) => {
    const children = [...current.children];
    children.splice(insertAt, 0, node);
    return { ...current, children };
  });
  return { document: next, node };
}

/** Delete a node and its whole subtree. The root cannot be deleted. */
export function deleteSubtree(doc: MindMapDocument, nodeId: NodeId): MindMapDocument {
  if (doc.root.id === nodeId) throw new Error('Cannot delete the root node');
  const parent = findParent(doc.root, nodeId);
  if (!parent) throw new Error(`Node not found: ${nodeId}`);

  return replaceNode(doc, parent.id, (current) => ({
    ...current,
    children: current.children.filter((child) => child.id !== nodeId),
  }));
}

/**
 * Move `nodeId` (with its subtree) under `targetParentId`.
 *
 * `index` is the final position among the target parent's children after the
 * node has been removed from its old position. Omit it to append at the end.
 * Moving a node into itself or one of its descendants is rejected.
 */
export function moveNode(
  doc: MindMapDocument,
  nodeId: NodeId,
  targetParentId: NodeId,
  index?: number,
): MindMapDocument {
  if (doc.root.id === nodeId) throw new Error('Cannot move the root node');
  const node = findNode(doc.root, nodeId);
  if (!node) throw new Error(`Node not found: ${nodeId}`);

  const target = findNode(doc.root, targetParentId);
  if (!target) throw new Error(`Node not found: ${targetParentId}`);
  if (targetParentId === nodeId || containsNode(node, targetParentId)) {
    throw new Error('Cannot move a node into itself or one of its descendants');
  }

  const withoutNode = deleteSubtree(doc, nodeId);
  const targetAfterRemoval = findNode(withoutNode.root, targetParentId);
  if (!targetAfterRemoval) throw new Error(`Node not found: ${targetParentId}`);

  const insertAt = index ?? targetAfterRemoval.children.length;
  if (!Number.isInteger(insertAt) || insertAt < 0 || insertAt > targetAfterRemoval.children.length) {
    throw new RangeError(`Invalid child index: ${index}`);
  }

  const nextRoot = mapNode(withoutNode.root, targetParentId, (current) => {
    const children = [...current.children];
    children.splice(insertAt, 0, node);
    return { ...current, children };
  });
  if (!nextRoot) throw new Error(`Node not found: ${targetParentId}`);
  return { ...doc, root: nextRoot };
}

/** Move a node to a new index among its current siblings. */
export function reorderNode(doc: MindMapDocument, nodeId: NodeId, newIndex: number): MindMapDocument {
  if (doc.root.id === nodeId) throw new Error('Cannot reorder the root node');
  const parent = findParent(doc.root, nodeId);
  if (!parent) throw new Error(`Node not found: ${nodeId}`);
  return moveNode(doc, nodeId, parent.id, newIndex);
}

/** Replace the markdown text of a node. */
export function setNodeText(doc: MindMapDocument, nodeId: NodeId, text: string): MindMapDocument {
  const node = findNode(doc.root, nodeId);
  if (!node) throw new Error(`Node not found: ${nodeId}`);
  if (node.text === text) return doc;
  return replaceNode(doc, nodeId, (current) => ({ ...current, text }));
}

/** Replace the task state of a node. */
export function setTaskState(doc: MindMapDocument, nodeId: NodeId, task: TaskState): MindMapDocument {
  const node = findNode(doc.root, nodeId);
  if (!node) throw new Error(`Node not found: ${nodeId}`);
  if (node.task === task) return doc;
  return replaceNode(doc, nodeId, (current) => ({ ...current, task }));
}
