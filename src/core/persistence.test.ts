import { describe, expect, it } from 'vitest';
import {
  createDocument,
  addChild,
  MINDMAP_FILE_FORMAT,
  MindMapFileError,
  findNode,
  parseMindMapFile,
  serializeMindMap,
  type MindMapDocument,
} from './index';

function sampleDocument(): MindMapDocument {
  let doc = createDocument('# نقشهٔ من\n\n**هدف**: تمرین', { id: 'root' });
  doc = addChild(doc, 'root', '## برنامه‌ریزی', { id: 'plan' }).document;
  doc = addChild(doc, 'plan', 'کار اول', { id: 'task', task: 'todo' }).document;
  doc = addChild(doc, 'task', 'زیرکار انجام‌شده', { id: 'done', task: 'done' }).document;
  doc = addChild(doc, 'root', 'یادداشت با `کد` و <b>متن</b>', { id: 'note' }).document;
  return doc;
}

function expectCode(source: string, code: string): void {
  try {
    parseMindMapFile(source);
    throw new Error('Expected parseMindMapFile to throw');
  } catch (error) {
    expect(error).toBeInstanceOf(MindMapFileError);
    expect((error as MindMapFileError).code).toBe(code);
  }
}

function wrap(root: unknown, extra: Record<string, unknown> = {}): string {
  return JSON.stringify({ format: MINDMAP_FILE_FORMAT, version: 1, root, ...extra });
}

describe('mindmap.json persistence', () => {
  it('round-trips Persian text, markdown, nesting, ids, and task state', () => {
    const doc = sampleDocument();
    const json = serializeMindMap(doc);
    const parsed = parseMindMapFile(json);

    expect(parsed).toEqual(doc);
    expect(json.endsWith('\n')).toBe(true);
    expect(JSON.parse(json)).toMatchObject({ format: MINDMAP_FILE_FORMAT, version: 1 });
    expect(findNode(parsed.root, 'done')?.task).toBe('done');
    expect(findNode(parsed.root, 'task')?.text).toBe('کار اول');
  });

  it('accepts a UTF-8 BOM and ignores unknown extra fields', () => {
    const root = { id: 'r', text: 'سلام', task: 'none', children: [], color: 'red' };
    const parsed = parseMindMapFile(`\uFEFF${wrap(root, { generator: 'test' })}\n`);

    expect(parsed.root.id).toBe('r');
    expect((parsed.root as unknown as Record<string, unknown>).color).toBeUndefined();
  });

  it('rejects malformed or foreign files with specific codes', () => {
    expectCode('{not json', 'invalid-json');
    expectCode('[]', 'invalid-format');
    expectCode(JSON.stringify({ version: 1, root: null }), 'invalid-format');
    expectCode(wrap({ id: 'r', text: '', task: 'none', children: [] }, { version: 2 }), 'unsupported-version');
    expectCode('{}', 'invalid-format');
    expectCode(JSON.stringify({ format: MINDMAP_FILE_FORMAT, version: 1 }), 'invalid-root');
  });

  it('rejects invalid nodes, duplicate ids and invalid task states', () => {
    expectCode(wrap(null), 'invalid-node');
    expectCode(wrap({ id: '', text: '', task: 'none', children: [] }), 'invalid-node');
    expectCode(wrap({ id: 'r', text: 5, task: 'none', children: [] }), 'invalid-node');
    expectCode(wrap({ id: 'r', text: '', task: 'later', children: [] }), 'invalid-node');
    expectCode(wrap({ id: 'r', text: '', task: 'none', children: 'no' }), 'invalid-node');
    expectCode(
      wrap({
        id: 'r',
        text: '',
        task: 'none',
        children: [
          { id: 'same', text: '', task: 'none', children: [] },
          { id: 'same', text: '', task: 'none', children: [] },
        ],
      }),
      'duplicate-id',
    );
  });

  it('rejects excessively deep documents', () => {
    let node: Record<string, unknown> = { id: 'n400', text: '', task: 'none', children: [] };
    for (let i = 399; i >= 0; i -= 1) {
      node = { id: `n${i}`, text: '', task: 'none', children: [node] };
    }
    expectCode(wrap(node), 'too-deep');
  });
});
