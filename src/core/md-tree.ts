import {
  createNodeId,
  type IdFactory,
  type MindMapDocument,
  type MindMapNode,
  type NodeId,
  type TaskState,
} from './model';

export interface ParseMarkdownOptions {
  /** Text of the virtual root used when the file has no H1 heading. */
  fallbackTitle?: string;
  /** Custom id generator (useful for deterministic tests). */
  idFactory?: IdFactory;
}

const HEADING_RE = /^( {0,3})(#{1,6})(?=[ \t]|$)(?:[ \t]+(.*))?$/;
const LIST_RE = /^( *)([-*+]|\d{1,9}[.)])(?:[ \t]+(.*))?$/;
const TASK_PREFIX_RE = /^\[([ xX])\](?=[ \t]|$)/;
const ESCAPED_TASK_PREFIX_RE = /^\\\[([ xX])\](?=[ \t]|$)/;
const CLOSING_HASHES_RE = /[ \t]+#+[ \t]*$/;

interface LineMeta {
  readonly heading: { readonly level: number; readonly content: string } | null;
  readonly list: { readonly indent: number; readonly content: string } | null;
}

function parseLineMeta(line: string): LineMeta {
  const headingMatch = HEADING_RE.exec(line);
  if (headingMatch) {
    const content = (headingMatch[3] ?? '').trim().replace(CLOSING_HASHES_RE, '').trim();
    return { heading: { level: headingMatch[2].length, content }, list: null };
  }

  const listMatch = LIST_RE.exec(line);
  if (listMatch) {
    return {
      heading: null,
      list: { indent: listMatch[1].length, content: (listMatch[3] ?? '').replace(/[ \t]+$/, '') },
    };
  }

  return { heading: null, list: null };
}

/** Split a task marker from heading/list content; also unescape a literal leading task marker. */
function splitTask(content: string): { task: TaskState; text: string } {
  const taskMatch = TASK_PREFIX_RE.exec(content);
  if (taskMatch) {
    const rest = content.slice(taskMatch[0].length).replace(/^[ \t]+/, '');
    return { task: taskMatch[1].toLowerCase() === 'x' ? 'done' : 'todo', text: rest };
  }
  if (ESCAPED_TASK_PREFIX_RE.test(content)) {
    return { task: 'none', text: content.slice(1) };
  }
  return { task: 'none', text: content };
}

function taskPrefix(task: TaskState): string {
  if (task === 'todo') return '[ ] ';
  if (task === 'done') return '[x] ';
  return '';
}

/** Keep a literal leading `[ ]` in non-task text from turning into a task on re-parse. */
function escapeLeadingTask(text: string, task: TaskState): string {
  if (task === 'none' && TASK_PREFIX_RE.test(text)) return `\\${text}`;
  return text;
}

interface Fence {
  readonly char: string;
  readonly length: number;
}

function openFence(line: string): Fence | null {
  const match = /^ {0,3}(`{3,}|~{3,})/.exec(line);
  if (!match) return null;
  const marker = match[1];
  return { char: marker[0], length: marker.length };
}

function isClosingFence(line: string, fence: Fence): boolean {
  const match = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line);
  return match !== null && match[1][0] === fence.char && match[1].length >= fence.length;
}

function leadingSpaces(line: string): number {
  let count = 0;
  while (count < line.length && line[count] === ' ') count += 1;
  return count;
}

function removeLeadingSpaces(line: string, max: number): string {
  const remove = Math.min(leadingSpaces(line), max);
  return line.slice(remove).replace(/[ \t]+$/, '');
}

function findFirstH1(lines: readonly string[]): number {
  let fence: Fence | null = null;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (fence) {
      if (isClosingFence(line, fence)) fence = null;
      continue;
    }
    const opened = openFence(line);
    if (opened) {
      fence = opened;
      continue;
    }
    const meta = parseLineMeta(line);
    if (meta.heading && meta.heading.level === 1 && !line.startsWith(' ')) return i;
  }
  return -1;
}

interface MutableNode {
  id: NodeId;
  text: string;
  task: TaskState;
  children: MutableNode[];
}

interface HeadingEntry {
  readonly level: number;
  readonly node: MutableNode;
}

interface ListEntry {
  readonly indent: number;
  readonly node: MutableNode;
}

function toNode(node: MutableNode): MindMapNode {
  return { id: node.id, text: node.text, task: node.task, children: node.children.map(toNode) };
}

function appendContinuation(
  state: { pendingBlank: boolean },
  node: MutableNode,
  line: string,
): void {
  let separator = '\n';
  if (node.text === '') separator = '';
  else if (state.pendingBlank) separator = '\n\n';
  node.text += separator + line;
  state.pendingBlank = false;
}

/**
 * Parse a Markdown outline into a mind map document.
 *
 * Rules:
 * - the first H1 is the root; without an H1 a root is created from `fallbackTitle`
 * - H2-H6 become nested nodes by heading level
 * - list items become children of the current heading and nest by indentation
 * - `[ ]` / `[x]` at the start of a heading or list item sets the task state
 * - paragraphs, code fences and continuation lines attach to the nearest preceding node text
 */
export function parseMarkdown(markdown: string, options: ParseMarkdownOptions = {}): MindMapDocument {
  const idFactory = options.idFactory ?? createNodeId;
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n').map((line) => line.replace(/\t/g, '    '));
  const firstH1 = findFirstH1(lines);

  let root: MutableNode;
  if (firstH1 >= 0) {
    const meta = parseLineMeta(lines[firstH1]);
    const parsed = splitTask(meta.heading?.content ?? '');
    root = { id: idFactory(), text: parsed.text, task: parsed.task, children: [] };
  } else {
    root = { id: idFactory(), text: options.fallbackTitle ?? '', task: 'none', children: [] };
  }

  const headingPath: HeadingEntry[] =
    firstH1 >= 0 && parseLineMeta(lines[firstH1]).heading
      ? [{ level: 1, node: root }]
      : [];
  const listStack: ListEntry[] = [];
  const state = { pendingBlank: false };
  let current: MutableNode = root;

  const headingParent = (): MutableNode => headingPath[headingPath.length - 1]?.node ?? root;
  const currentIsListItem = (): boolean => listStack.length > 0 && listStack[listStack.length - 1].node === current;

  const appendBlockTo = (target: MutableNode, blockLines: readonly string[]): void => {
    if (blockLines.length === 0) return;
    appendContinuation(state, target, blockLines[0]);
    for (let k = 1; k < blockLines.length; k += 1) target.text += `\n${blockLines[k]}`;
  };

  for (let i = 0; i < lines.length; i += 1) {
    if (i === firstH1) {
      headingPath.length = 0;
      headingPath.push({ level: 1, node: root });
      listStack.length = 0;
      current = root;
      state.pendingBlank = false;
      continue;
    }

    const line = lines[i];
    if (line.trim() === '') {
      state.pendingBlank = true;
      continue;
    }

    const opened = openFence(line);
    if (opened) {
      const fence: Fence = opened;
      const indent = leadingSpaces(line);
      let target = current;
      let attachToItem = currentIsListItem();
      if (attachToItem && state.pendingBlank && indent <= listStack[listStack.length - 1].indent) {
        listStack.length = 0;
        attachToItem = false;
        target = headingParent();
      }
      const stripMax = attachToItem ? listStack[listStack.length - 1].indent + 2 : indent;
      const block = [line.trim()];
      for (let j = i + 1; j < lines.length; j += 1) {
        const contentLine = lines[j];
        const closing = isClosingFence(contentLine, fence);
        block.push(removeLeadingSpaces(contentLine, stripMax));
        i = j;
        if (closing) break;
      }
      appendBlockTo(target, block);
      current = target;
      continue;
    }

    const meta = parseLineMeta(line);

    if (meta.heading) {
      listStack.length = 0;
      const parsed = splitTask(meta.heading.content);
      const node: MutableNode = { id: idFactory(), text: parsed.text, task: parsed.task, children: [] };

      while (headingPath.length > 0 && headingPath[headingPath.length - 1].level >= meta.heading.level) {
        headingPath.pop();
      }
      const parent = headingPath[headingPath.length - 1]?.node ?? root;
      parent.children.push(node);
      headingPath.push({ level: meta.heading.level, node });
      current = node;
      state.pendingBlank = false;
      continue;
    }

    if (meta.list) {
      const indent = meta.list.indent;
      while (listStack.length > 0 && listStack[listStack.length - 1].indent >= indent) listStack.pop();

      let parent: MutableNode;
      if (listStack.length > 0) {
        parent = listStack[listStack.length - 1].node;
      } else {
        parent = headingParent();
      }

      const parsed = splitTask(meta.list.content);
      const node: MutableNode = { id: idFactory(), text: parsed.text, task: parsed.task, children: [] };
      parent.children.push(node);
      listStack.push({ indent, node });
      current = node;
      state.pendingBlank = false;
      continue;
    }

    // Plain text, paragraph or lazy continuation line.
    let target = current;
    if (currentIsListItem()) {
      const top = listStack[listStack.length - 1];
      const indent = leadingSpaces(line);
      if (state.pendingBlank && indent <= top.indent) {
        // A paragraph after a blank line and outside the list belongs to the heading (or root).
        listStack.length = 0;
        target = headingParent();
      }
    }

    appendContinuation(state, target, line.trim());
    current = target;
  }

  return { version: 1, root: toNode(root) };
}

function serializeNode(node: MindMapNode, depth: number, lines: string[]): void {
  const contentLines = node.text.replace(/\r\n?/g, '\n').split('\n');
  const firstLine = escapeLeadingTask(contentLines[0] ?? '', node.task);
  const indent = '  '.repeat(depth);
  const trimmed = `${indent}- ${taskPrefix(node.task)}${firstLine}`.replace(/[ \t]+$/, '');
  lines.push(trimmed);

  const continuationIndent = `${indent}  `;
  for (let k = 1; k < contentLines.length; k += 1) {
    lines.push(`${continuationIndent}${contentLines[k]}`.replace(/[ \t]+$/, ''));
  }
  for (const child of node.children) serializeNode(child, depth + 1, lines);
}

/**
 * Serialize a document as a Markdown outline: the root as an H1, every other
 * node as a nested bullet, and task state as `[ ]` / `[x]` markers.
 * The output parses back to the same tree for single-paragraph node text.
 */
export function serializeMarkdown(doc: MindMapDocument): string {
  const root = doc.root;
  const rootLines = root.text.replace(/\r\n?/g, '\n').split('\n');
  const firstLine = escapeLeadingTask(rootLines[0] ?? '', root.task);
  const heading = `# ${taskPrefix(root.task)}${firstLine}`.replace(/[ \t]+$/, '');
  const lines: string[] = [heading === '#' ? '#' : heading];

  for (let k = 1; k < rootLines.length; k += 1) lines.push(rootLines[k]);
  for (const child of root.children) serializeNode(child, 0, lines);

  return `${lines.join('\n')}\n`;
}
