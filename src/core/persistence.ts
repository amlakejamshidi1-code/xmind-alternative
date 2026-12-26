/** Serialization and validation for the app's .mindmap.json document format. */

import type { MindMapDocument, MindMapNode, TaskState } from './model';

export const MINDMAP_FILE_FORMAT = 'mindmap-json';
export const MINDMAP_FILE_VERSION = 1;
export const MINDMAP_FILE_EXTENSION = '.mindmap.json';
export const MAX_FILE_CHARACTERS = 20_000_000;
export const MAX_NODE_COUNT = 50_000;
export const MAX_NODE_DEPTH = 200;

export type MindMapFileErrorCode =
  | 'invalid-json'
  | 'invalid-format'
  | 'unsupported-version'
  | 'invalid-root'
  | 'invalid-node'
  | 'duplicate-id'
  | 'too-large'
  | 'too-deep';

/** Error raised when a file is not a valid mind map document. */
export class MindMapFileError extends Error {
  readonly code: MindMapFileErrorCode;

  constructor(code: MindMapFileErrorCode, message: string) {
    super(message);
    this.name = 'MindMapFileError';
    this.code = code;
  }
}

interface FileShape {
  format: string;
  version: number;
  root: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Serialize a document to the pretty-printed .mindmap.json format. */
export function serializeMindMap(document: MindMapDocument): string {
  const payload: FileShape = {
    format: MINDMAP_FILE_FORMAT,
    version: MINDMAP_FILE_VERSION,
    root: document.root,
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

/**
 * Parse and validate a .mindmap.json file.
 * Throws {@link MindMapFileError} with a specific code for invalid input.
 */
export function parseMindMapFile(source: string): MindMapDocument {
  if (typeof source !== 'string' || source.length > MAX_FILE_CHARACTERS) {
    throw new MindMapFileError('too-large', 'File is too large to be a mind map document.');
  }

  let raw: unknown;
  try {
    raw = JSON.parse(source.replace(/^\uFEFF/, ''));
  } catch {
    throw new MindMapFileError('invalid-json', 'File is not valid JSON.');
  }

  if (!isRecord(raw)) {
    throw new MindMapFileError('invalid-format', 'File must contain a JSON object.');
  }
  if (raw.format !== MINDMAP_FILE_FORMAT) {
    throw new MindMapFileError('invalid-format', 'File is not a mindmap-json document.');
  }
  if (raw.version !== MINDMAP_FILE_VERSION) {
    throw new MindMapFileError('unsupported-version', 'Unsupported mind map document version.');
  }
  if (!('root' in raw)) {
    throw new MindMapFileError('invalid-root', 'Document has no root node.');
  }

  const seenIds = new Set<string>();
  let nodeCount = 0;

  const readNode = (value: unknown, depth: number): MindMapNode => {
    if (depth > MAX_NODE_DEPTH) {
      throw new MindMapFileError('too-deep', 'Mind map is nested too deeply.');
    }
    nodeCount += 1;
    if (nodeCount > MAX_NODE_COUNT) {
      throw new MindMapFileError('too-large', 'Mind map has too many nodes.');
    }
    if (!isRecord(value)) {
      throw new MindMapFileError('invalid-node', 'A node must be an object.');
    }
    if (typeof value.id !== 'string' || value.id.trim() === '') {
      throw new MindMapFileError('invalid-node', 'A node id must be a non-empty string.');
    }
    if (seenIds.has(value.id)) {
      throw new MindMapFileError('duplicate-id', `Duplicate node id: ${value.id}`);
    }
    seenIds.add(value.id);

    if (typeof value.text !== 'string') {
      throw new MindMapFileError('invalid-node', 'Node text must be a string.');
    }
    const task = value.task;
    if (task !== 'none' && task !== 'todo' && task !== 'done') {
      throw new MindMapFileError('invalid-node', 'Node task must be none, todo, or done.');
    }
    if (!Array.isArray(value.children)) {
      throw new MindMapFileError('invalid-node', 'Node children must be an array.');
    }

    const children = value.children.map((child) => readNode(child, depth + 1));
    return { id: value.id, text: value.text, task: task as TaskState, children };
  };

  const root = readNode(raw.root, 0);
  return { version: 1, root };
}
