import { findNode, setNodeText, setTaskState } from './document';
import type { MindMapDocument, MindMapNode, NodeId, TaskState } from './model';

export interface TaskRollup {
  /** Completed tasks in the subtree. */
  readonly done: number;
  /** All tasks in the subtree. */
  readonly total: number;
  /** `done / total` as a rounded percentage; 0 when there are no tasks. */
  readonly percent: number;
}

export interface TaskEntryPathItem {
  readonly id: NodeId;
  readonly text: string;
}

/** A task node together with the ancestor path used by the task overview. */
export interface TaskEntry {
  readonly id: NodeId;
  readonly text: string;
  readonly task: 'todo' | 'done';
  /** Ancestors from the root down to (not including) this node. */
  readonly ancestors: readonly TaskEntryPathItem[];
}

export type TaskFilter = 'open' | 'done' | 'all';

/**
 * Count tasks in the subtree rooted at `node` (the node itself included).
 * Nodes with task state `none` are ignored.
 */
export function rollupTasks(node: MindMapNode): TaskRollup {
  let done = 0;
  let total = 0;

  const visit = (current: MindMapNode): void => {
    if (current.task !== 'none') {
      total += 1;
      if (current.task === 'done') done += 1;
    }
    for (const child of current.children) visit(child);
  };

  visit(node);
  return {
    done,
    total,
    percent: total === 0 ? 0 : Math.round((done / total) * 100),
  };
}

/**
 * Progress badge shown on ancestor nodes: the rollup of the whole subtree
 * (including the node itself when it is a task) when at least one task lives
 * strictly below the node, otherwise `null`.
 */
export function ancestorRollup(node: MindMapNode): TaskRollup | null {
  let hasDescendantTask = false;
  let done = 0;
  let total = 0;

  const visit = (current: MindMapNode, isRoot: boolean): void => {
    if (current.task !== 'none') {
      total += 1;
      if (current.task === 'done') done += 1;
      if (!isRoot) hasDescendantTask = true;
    }
    for (const child of current.children) visit(child, false);
  };

  visit(node, true);
  if (!hasDescendantTask) return null;
  return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}

/** Task state cycle used by the keyboard shortcut and toolbar button. */
export function cycleTaskState(state: TaskState): TaskState {
  if (state === 'none') return 'todo';
  if (state === 'todo') return 'done';
  return 'none';
}

/**
 * List task nodes in document order (pre-order), with their ancestor path.
 * `filter` defaults to `open` (`todo` only).
 */
export function listTasks(root: MindMapNode, filter: TaskFilter = 'open'): TaskEntry[] {
  const entries: TaskEntry[] = [];

  const visit = (
    node: MindMapNode,
    ancestors: readonly TaskEntryPathItem[],
  ): void => {
    if (
      node.task !== 'none' &&
      (filter === 'all' || (filter === 'open' ? node.task === 'todo' : node.task === 'done'))
    ) {
      entries.push({
        id: node.id,
        text: node.text,
        task: node.task,
        ancestors,
      });
    }
    if (node.children.length === 0) return;
    const nextPath = [...ancestors, { id: node.id, text: node.text }];
    for (const child of node.children) visit(child, nextPath);
  };

  visit(root, []);
  return entries;
}

const LEADING_TASK_MARKER_RE = /^[ \t]{0,3}(?:[-*+]|\d{1,9}[.)])[ \t]+\[([ xX])\](?=[ \t]|$)[ \t]?/;

export interface ExtractedTask {
  /** `none` when the text has no leading task marker. */
  readonly task: TaskState;
  /** Text with the leading task marker removed. */
  readonly text: string;
}

/**
 * Map a leading Markdown task item marker (`- [ ]` / `- [x]`) on the first
 * line of node text to a task state, removing the marker from the text.
 * Text without a leading marker is returned unchanged with `task: 'none'`.
 */
export function extractTaskFromText(text: string): ExtractedTask {
  const normalized = text.replace(/\r\n?/g, '\n');
  const newline = normalized.indexOf('\n');
  const firstLine = newline === -1 ? normalized : normalized.slice(0, newline);
  const rest = newline === -1 ? '' : normalized.slice(newline + 1);

  const match = LEADING_TASK_MARKER_RE.exec(firstLine);
  if (!match) return { task: 'none', text };

  const task: TaskState = match[1].toLowerCase() === 'x' ? 'done' : 'todo';
  const remainder = firstLine.slice(match[0].length).replace(/^[ \t]+/, '');
  let stripped: string;
  if (newline === -1) stripped = remainder;
  else stripped = remainder === '' ? rest : `${remainder}\n${rest}`;
  return { task, text: stripped };
}

/**
 * Apply a leading `- [ ]` / `- [x]` marker in the node text to the node's
 * task state and strip the marker. Returns the same document when the text has
 * no leading task marker.
 */
export function applyTaskMarker(doc: MindMapDocument, nodeId: NodeId): MindMapDocument {
  const node = findNode(doc.root, nodeId);
  if (!node) throw new Error(`Node not found: ${nodeId}`);
  const extracted = extractTaskFromText(node.text);
  if (extracted.task === 'none') return doc;
  const withTask = setTaskState(doc, nodeId, extracted.task);
  return setNodeText(withTask, nodeId, extracted.text);
}

function normalizeNode(node: MindMapNode): MindMapNode {
  const extracted = extractTaskFromText(node.text);
  const children = node.children.map(normalizeNode);
  const childrenChanged = children.some((child, index) => child !== node.children[index]);
  if (extracted.task === 'none') {
    return childrenChanged ? { ...node, children } : node;
  }
  return { ...node, task: extracted.task, text: extracted.text, children };
}

/** Apply leading task markers to every node (for opened documents). */
export function normalizeDocumentTasks(doc: MindMapDocument): MindMapDocument {
  const root = normalizeNode(doc.root);
  return root === doc.root ? doc : { ...doc, root };
}
