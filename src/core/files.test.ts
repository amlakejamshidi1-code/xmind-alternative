import { describe, expect, it } from 'vitest';
import englishProject from '../../samples/english-project.md?raw';
import meetingNotes from '../../samples/meeting-notes.md?raw';
import persianPlan from '../../samples/persian-plan.md?raw';
import {
  MAX_NODE_COUNT,
  MAX_NODE_DEPTH,
  MindMapFileError,
  createDocument,
  documentTitleFromFileName,
  parseDocumentFile,
  parseMarkdown,
  serializeMarkdown,
  serializeMindMap,
  type MindMapDocument,
  type MindMapNode,
} from './index';

interface PlainNode {
  text: string;
  task: string;
  children: PlainNode[];
}

function plain(node: MindMapNode): PlainNode {
  return { text: node.text, task: node.task, children: node.children.map(plain) };
}

function plainDoc(doc: MindMapDocument): PlainNode {
  return plain(doc.root);
}

function expectFileError(fn: () => unknown, code: string): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(MindMapFileError);
    expect((error as MindMapFileError).code).toBe(code);
    return;
  }
  throw new Error('Expected parse to throw');
}

const sampleFiles: ReadonlyArray<{ name: string; source: string }> = [
  { name: 'english-project.md', source: englishProject },
  { name: 'meeting-notes.md', source: meetingNotes },
  { name: 'persian-plan.md', source: persianPlan },
];

describe('documentTitleFromFileName', () => {
  it('strips directories and a single markdown or json extension', () => {
    expect(documentTitleFromFileName('plan.md')).toBe('plan');
    expect(documentTitleFromFileName('notes/آرشیو.markdown')).toBe('آرشیو');
    expect(documentTitleFromFileName('C:\\docs\\road map.MD')).toBe('road map');
    expect(documentTitleFromFileName('my.mindmap.json')).toBe('my');
    expect(documentTitleFromFileName('README')).toBe('README');
  });

  it('falls back to a default title when nothing is left', () => {
    expect(documentTitleFromFileName('.md')).toBe('سند');
    expect(documentTitleFromFileName('')).toBe('سند');
  });
});

describe('parseDocumentFile', () => {
  it('opens .md files as a mind map; root is the first H1 when present', () => {
    const opened = parseDocumentFile(
      'ignored-name.md',
      ['# عنوان اصلی', '', '## بخش', '- [ ] کار', '  - زیرکار'].join('\n'),
    );
    expect(plainDoc(opened)).toEqual({
      text: 'عنوان اصلی',
      task: 'none',
      children: [
        {
          text: 'بخش',
          task: 'none',
          children: [
            {
              text: 'کار',
              task: 'todo',
              children: [{ text: 'زیرکار', task: 'none', children: [] }],
            },
          ],
        },
      ],
    });
  });

  it('uses the file name as root when the Markdown has no H1', () => {
    const opened = parseDocumentFile('meeting-notes.md', ['## بخش', '- الف'].join('\n'));
    expect(plainDoc(opened)).toEqual({
      text: 'meeting-notes',
      task: 'none',
      children: [
        { text: 'بخش', task: 'none', children: [{ text: 'الف', task: 'none', children: [] }] },
      ],
    });
  });

  it('accepts .md and .markdown case-insensitively', () => {
    expect(parseDocumentFile('NOTES.MD', '- یک').root.text).toBe('NOTES');
    expect(parseDocumentFile('notes.MarkDown', '- یک').root.text).toBe('notes');
  });

  it('still opens .mindmap.json documents by extension', () => {
    const original = createDocument('ریشه', { id: 'root' });
    const opened = parseDocumentFile('map.mindmap.json', serializeMindMap(original));
    expect(plainDoc(opened)).toEqual(plainDoc(original));
  });

  it('rejects unsupported file types, including valid Markdown with another extension', () => {
    expectFileError(() => parseDocumentFile('notes.txt', '# عنوان'), 'unsupported-type');
    expectFileError(() => parseDocumentFile('page.html', '<h1>x</h1>'), 'unsupported-type');
    expectFileError(() => parseDocumentFile('no-extension', '# عنوان'), 'unsupported-type');
  });

  it('rejects binary content with a clear error', () => {
    expectFileError(() => parseDocumentFile('notes.md', 'متن\u0000دودویی'), 'binary-content');
    expectFileError(() => parseDocumentFile('map.mindmap.json', '{"a":1}\u0007'), 'binary-content');
  });

  it('reports invalid JSON inside .json / .mindmap.json files', () => {
    expectFileError(() => parseDocumentFile('map.mindmap.json', '{not json'), 'invalid-json');
    expectFileError(() => parseDocumentFile('map.json', '{"format":"other"}'), 'invalid-format');
  });

  it('enforces depth and node-count limits on Markdown input', () => {
    const deep = ['# ریشه'];
    for (let i = 1; i <= MAX_NODE_DEPTH + 1; i += 1) deep.push(`${'  '.repeat(i)}- سطح ${i}`);
    expectFileError(() => parseDocumentFile('deep.md', deep.join('\n')), 'too-deep');

    const wide = ['# ریشه'];
    for (let i = 0; i <= MAX_NODE_COUNT; i += 1) wide.push('- مورد');
    expectFileError(() => parseDocumentFile('wide.md', wide.join('\n')), 'too-large');
  });

  it('rejects oversized files before parsing', () => {
    expectFileError(() => parseDocumentFile('big.md', 'a'.repeat(20_000_001)), 'too-large');
  });
});

describe('sample .md files', () => {
  it('includes at least two sample files', () => {
    expect(sampleFiles.length).toBeGreaterThanOrEqual(2);
  });

  for (const { name, source } of sampleFiles) {
    it(`${name} opens as a mind map and export keeps the structure`, () => {
      const opened = parseDocumentFile(name, source);
      expect(opened.root.children.length).toBeGreaterThan(0);

      const exported = serializeMarkdown(opened);
      const reparsed = parseMarkdown(exported);
      expect(plainDoc(reparsed)).toEqual(plainDoc(opened));
      expect(serializeMarkdown(reparsed)).toBe(exported);

      // Export starts with the root as an H1 and keeps every top-level branch.
      expect(exported.startsWith('# ')).toBe(true);
      expect(exported.split('\n').filter((line) => /^- /.test(line))).toHaveLength(
        opened.root.children.length,
      );
    });
  }
});
