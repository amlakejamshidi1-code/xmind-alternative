/** Core data types and constructors for a mind map document. */

export type NodeId = string;

/**
 * Task state attached to any node.
 * - `none`: the node is not a task
 * - `todo`: the node is an open task
 * - `done`: the node is a completed task
 */
export type TaskState = 'none' | 'todo' | 'done';

export interface MindMapNode {
  readonly id: NodeId;
  /** Markdown source shown inside the node. */
  readonly text: string;
  readonly task: TaskState;
  readonly children: readonly MindMapNode[];
}

export interface MindMapDocument {
  readonly version: 1;
  readonly root: MindMapNode;
}

export type IdFactory = () => NodeId;

export interface NodeInit {
  id?: NodeId;
  task?: TaskState;
  children?: readonly MindMapNode[];
}

let fallbackCounter = 0;

/** Generate a unique node id. Uses `crypto.randomUUID` when available. */
export function createNodeId(): NodeId {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID();
  }
  fallbackCounter += 1;
  return `node-${Date.now().toString(36)}-${fallbackCounter.toString(36)}`;
}

/** Create a node with sensible defaults. */
export function createNode(text = '', init: NodeInit = {}): MindMapNode {
  return {
    id: init.id ?? createNodeId(),
    text,
    task: init.task ?? 'none',
    children: init.children ? [...init.children] : [],
  };
}

/** Create a new document with a single root node. */
export function createDocument(rootText = '', init: NodeInit = {}): MindMapDocument {
  return { version: 1, root: createNode(rootText, init) };
}
