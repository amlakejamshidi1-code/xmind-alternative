/** Serialization, validation and file detection for opened documents (.mindmap.json and .md). */

import { parseMarkdown } from './md-tree';
import type { MindMapDocument, MindMapNode, TaskState } from './model';

export const MINDMAP_FILE_FORMAT = 'mindmap-json';
export const MINDMAP_FILE_VERSION = 1;
export const MINDMAP_FILE_EXTENSION = '.mindmap.json';
export const MARKDOWN_FILE_EXTENSION = '.md';
export const MARKDOWN_FILE_EXTENSIONS: readonly string[] = ['.md', '.markdown'];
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
  | 'too-deep'
  | 'unsupported-type'
  | 'binary-content';

export type DocumentFileKind = 'mindmap' | 'markdown';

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

/** Characters that indicate binary (non-text) content: control codes other than tab/LF/CR. */
const BINARY_CONTROL_RE = /[\u0000-\u0008\u000E-\u001F]/;

/** Detect the document kind from a file name; returns null for unsupported types. */
export function detectDocumentFileKind(fileName: string): DocumentFileKind | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith(MINDMAP_FILE_EXTENSION) || lower.endsWith('.json')) return 'mindmap';
  if (MARKDOWN_FILE_EXTENSIONS.some((extension) => lower.endsWith(extension))) return 'markdown';
  return null;
}

/**
 * Derive the default root title from a file name: the base name without its
 * directory and extension (e.g. `notes/plan.md` -> `plan`).
 */
export function documentTitleFromFileName(fileName: string): string {
  const base = fileName.replace(/\\/g, '/').split('/').pop()?.trim() ?? '';
  if (base === '') return 'سند';
  const lower = base.toLowerCase();
  const extensions = [MINDMAP_FILE_EXTENSION, '.json', '.markdown', '.md'];
  for (const extension of extensions) {
    if (lower.endsWith(extension)) {
      const title = base.slice(0, base.length - extension.length).trim();
      return title === '' ? 'سند' : title;
    }
  }
  return base;
}

function assertTreeWithinLimits(root: MindMapNode): void {
  let count = 0;
  const visit = (node: MindMapNode, depth: number): void => {
    if (depth > MAX_NODE_DEPTH) {
      throw new MindMapFileError('too-deep', 'Mind map is nested too deeply.');
    }
    count += 1;
    if (count > MAX_NODE_COUNT) {
      throw new MindMapFileError('too-large', 'Mind map has too many nodes.');
    }
    for (const child of node.children) visit(child, depth + 1);
  };
  visit(root, 0);
}

/**
 * Parse an opened file into a mind map document, choosing the parser by file name:
 * - `.mindmap.json` / `.json` -> validated JSON document
 * - `.md` / `.markdown` -> Markdown outline; root = first H1, else the file name
 *
 * Throws {@link MindMapFileError} with a specific code for unsupported or invalid input.
 */
export function parseDocumentFile(fileName: string, source: string): MindMapDocument {
  const kind = detectDocumentFileKind(fileName);
  if (kind === null) {
    throw new MindMapFileError(
      'unsupported-type',
      'Unsupported file type. Open a .mindmap.json or .md file.',
    );
  }
  if (typeof source !== 'string' || source.length > MAX_FILE_CHARACTERS) {
    throw new MindMapFileError('too-large', 'File is too large to be a document.');
  }
  if (BINARY_CONTROL_RE.test(source)) {
    throw new MindMapFileError('binary-content', 'File is not valid text.');
  }
  if (kind === 'mindmap') return parseMindMapFile(source);

  const document = parseMarkdown(source, { fallbackTitle: documentTitleFromFileName(fileName) });
  assertTreeWithinLimits(document.root);
  return document;
}
