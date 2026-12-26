import { describe, expect, it } from 'vitest';
import {
  addChild,
  createDocument,
  parseMarkdown,
  serializeMarkdown,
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

function sequentialIds(prefix = 'n'): () => string {
  let counter = 0;
  return () => `${prefix}${(counter += 1)}`;
}

function collectIds(doc: MindMapDocument): string[] {
  const out: string[] = [];
  const visit = (node: MindMapNode): void => {
    out.push(node.id);
    node.children.forEach(visit);
  };
  visit(doc.root);
  return out;
}

const outline = [
  '# نقشهٔ من',
  '',
  'مقدمه',
  '',
  '## برنامه‌ریزی',
  '- [ ] کار اول',
  '  - [x] زیرکار',
  '- کار دوم',
  '  - زیر دو',
  '    - عمیق',
  '',
  '## اجرا',
  '- [x] انجام شد',
  '',
  '### جزئیات',
  '- یادداشت',
].join('\n');

describe('parseMarkdown', () => {
  it('parses headings, nested lists and task lists into a tree', () => {
    const doc = parseMarkdown(outline, { idFactory: sequentialIds() });

    expect(plainDoc(doc)).toEqual({
      text: 'نقشهٔ من\n\nمقدمه',
      task: 'none',
      children: [
        {
          text: 'برنامه‌ریزی',
          task: 'none',
          children: [
            {
              text: 'کار اول',
              task: 'todo',
              children: [{ text: 'زیرکار', task: 'done', children: [] }],
            },
            {
              text: 'کار دوم',
              task: 'none',
              children: [
                {
                  text: 'زیر دو',
                  task: 'none',
                  children: [{ text: 'عمیق', task: 'none', children: [] }],
                },
              ],
            },
          ],
        },
        {
          text: 'اجرا',
          task: 'none',
          children: [
            { text: 'انجام شد', task: 'done', children: [] },
            {
              text: 'جزئیات',
              task: 'none',
              children: [{ text: 'یادداشت', task: 'none', children: [] }],
            },
          ],
        },
      ],
    });
  });

  it('assigns unique ids and allows a custom id factory', () => {
    const doc = parseMarkdown(outline, { idFactory: sequentialIds('id-') });
    const ids = collectIds(doc);
    expect(ids).toHaveLength(11);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids[0]).toBe('id-1');
  });

  it('nests H2-H6 by heading level, with H3 under H2', () => {
    const doc = parseMarkdown(
      ['# ریشه', '## الف', '### الف-۱', '## ب', '### ب-۱', '#### ب-۱-۱', '## ج'].join('\n'),
      { idFactory: sequentialIds() },
    );

    expect(plainDoc(doc)).toEqual({
      text: 'ریشه',
      task: 'none',
      children: [
        {
          text: 'الف',
          task: 'none',
          children: [{ text: 'الف-۱', task: 'none', children: [] }],
        },
        {
          text: 'ب',
          task: 'none',
          children: [
            {
              text: 'ب-۱',
              task: 'none',
              children: [{ text: 'ب-۱-۱', task: 'none', children: [] }],
            },
          ],
        },
        { text: 'ج', task: 'none', children: [] },
      ],
    });
  });

  it('uses the first H1 as root and attaches earlier headings under it', () => {
    const doc = parseMarkdown(
      ['## پیش‌درآمد', '- الف', '', '# ریشه', '- ب'].join('\n'),
      { idFactory: sequentialIds() },
    );

    expect(plainDoc(doc)).toEqual({
      text: 'ریشه',
      task: 'none',
      children: [
        {
          text: 'پیش‌درآمد',
          task: 'none',
          children: [{ text: 'الف', task: 'none', children: [] }],
        },
        { text: 'ب', task: 'none', children: [] },
      ],
    });
  });

  it('creates a virtual root from fallbackTitle when there is no H1', () => {
    const withFallback = parseMarkdown(['## بخش', '- آیتم'].join('\n'), {
      fallbackTitle: 'سند بدون عنوان',
      idFactory: sequentialIds(),
    });
    expect(plainDoc(withFallback)).toEqual({
      text: 'سند بدون عنوان',
      task: 'none',
      children: [
        {
          text: 'بخش',
          task: 'none',
          children: [{ text: 'آیتم', task: 'none', children: [] }],
        },
      ],
    });

    const withoutFallback = parseMarkdown(['- یک', '  - دو'].join('\n'), {
      idFactory: sequentialIds(),
    });
    expect(plainDoc(withoutFallback)).toEqual({
      text: '',
      task: 'none',
      children: [
        {
          text: 'یک',
          task: 'none',
          children: [{ text: 'دو', task: 'none', children: [] }],
        },
      ],
    });
  });

  it('parses empty input into an empty root', () => {
    const doc = parseMarkdown('', { fallbackTitle: 'خالی', idFactory: sequentialIds() });
    expect(plainDoc(doc)).toEqual({ text: 'خالی', task: 'none', children: [] });
  });

  it('supports tasks on headings and closing hashes', () => {
    const doc = parseMarkdown(['# [x] ریشه', '## [ ] کار ##', '### [X] انجام', '# C#'].join('\n'), {
      idFactory: sequentialIds(),
    });

    expect(plainDoc(doc)).toEqual({
      text: 'ریشه',
      task: 'done',
      children: [
        {
          text: 'کار',
          task: 'todo',
          children: [{ text: 'انجام', task: 'done', children: [] }],
        },
        { text: 'C#', task: 'none', children: [] },
      ],
    });

    const emptyTask = parseMarkdown('# [ ]', { idFactory: sequentialIds() });
    expect(plainDoc(emptyTask)).toEqual({ text: '', task: 'todo', children: [] });
  });

  it('parses ordered lists and nested items with the same tree rules', () => {
    const doc = parseMarkdown(
      ['1. اول', '2. دوم', '   1) زیر', '      ادامهٔ زیر'].join('\n'),
      { idFactory: sequentialIds() },
    );
    expect(plainDoc(doc)).toEqual({
      text: '',
      task: 'none',
      children: [
        { text: 'اول', task: 'none', children: [] },
        {
          text: 'دوم',
          task: 'none',
          children: [
            {
              text: 'زیر\nادامهٔ زیر',
              task: 'none',
              children: [],
            },
          ],
        },
      ],
    });
  });

  it('handles CRLF line endings and tabs', () => {
    const doc = parseMarkdown('# ریشه\r\n\r\n- [ ] کار\r\n\t- زیر\r\n', {
      idFactory: sequentialIds(),
    });
    expect(plainDoc(doc)).toEqual({
      text: 'ریشه',
      task: 'none',
      children: [
        {
          text: 'کار',
          task: 'todo',
          children: [{ text: 'زیر', task: 'none', children: [] }],
        },
      ],
    });
  });

  it('keeps paragraph text attached to the preceding heading or list item', () => {
    const doc = parseMarkdown(
      ['# ریشه', '', 'پاراگراف اول', '', '## بخش', 'متن بخش', '', '- آیتم', '', '  ادامهٔ آیتم', '', 'پاراگراف بیرون'].join(
        '\n',
      ),
      { idFactory: sequentialIds() },
    );

    expect(plainDoc(doc)).toEqual({
      text: 'ریشه\n\nپاراگراف اول',
      task: 'none',
      children: [
        {
          text: 'بخش\nمتن بخش\n\nپاراگراف بیرون',
          task: 'none',
          children: [
            {
              text: 'آیتم\n\nادامهٔ آیتم',
              task: 'none',
              children: [],
            },
          ],
        },
      ],
    });
    // The paragraph after the list attaches to the heading, not to the last item.
    const section = doc.root.children[0];
    expect(section.children[0].text).toBe('آیتم\n\nادامهٔ آیتم');
  });

  it('ignores H1 lines inside fenced code blocks', () => {
    const doc = parseMarkdown(
      ['```md', '# not a heading', '```', '', '# ریشه', '', '- فرزند'].join('\n'),
      { idFactory: sequentialIds() },
    );

    expect(doc.root.text).toContain('ریشه');
    expect(doc.root.text).toContain('# not a heading');
    expect(doc.root.children.map((child) => child.text)).toEqual(['فرزند']);
  });

  it('unescapes a literal leading task marker and does not mark it as a task', () => {
    const doc = parseMarkdown(['# ریشه', '- \\[x] فقط متن'].join('\n'), {
      idFactory: sequentialIds(),
    });
    expect(doc.root.children[0]).toMatchObject({ text: '[x] فقط متن', task: 'none' });
  });
});

describe('serializeMarkdown', () => {
  it('writes the root as an H1, children as nested bullets and tasks as markers', () => {
    let doc = createDocument('ریشه', { id: 'root' });
    doc = addChild(doc, 'root', 'کار مهم', { id: 'a', task: 'todo' }).document;
    doc = addChild(doc, 'a', 'زیرکار', { id: 'a1', task: 'done' }).document;
    doc = addChild(doc, 'root', 'بدون تسک', { id: 'b' }).document;

    expect(serializeMarkdown(doc)).toBe(
      ['# ریشه', '- [ ] کار مهم', '  - [x] زیرکار', '- بدون تسک', ''].join('\n'),
    );
  });

  it('supports task state on the root and empty node text', () => {
    expect(serializeMarkdown(createDocument('ریشه', { id: 'r', task: 'done' }))).toBe('# [x] ریشه\n');
    expect(serializeMarkdown(createDocument('', { id: 'r' }))).toBe('#\n');
    expect(serializeMarkdown(createDocument('', { id: 'r', task: 'todo' }))).toBe('# [ ]\n');

    const withEmptyChild = addChild(createDocument('ریشه', { id: 'root' }), 'root', '', { id: 'c' }).document;
    expect(serializeMarkdown(withEmptyChild)).toBe('# ریشه\n-\n');
  });

  it('writes Persian text and inline markdown as-is', () => {
    const doc = addChild(
      createDocument('**عنوان**', { id: 'root' }),
      'root',
      'کار *مهم* با `کد`',
      { id: 'c', task: 'todo' },
    ).document;
    expect(serializeMarkdown(doc)).toBe('# **عنوان**\n- [ ] کار *مهم* با `کد`\n');
  });
});

describe('markdown round-trip', () => {
  function buildDocument(): MindMapDocument {
    let doc = createDocument('**ریشه**\nخط دوم', { id: 'root' });
    doc = addChild(doc, 'root', 'کار اول با `کد`', { id: 'a', task: 'todo' }).document;
    doc = addChild(doc, 'a', 'ادامه دارد\nخط دوم', { id: 'a1' }).document;
    doc = addChild(doc, 'a1', '[x] نه تسک، متن', { id: 'a1a', task: 'done' }).document;
    doc = addChild(doc, 'root', '[ ] نه تسک', { id: 'b', task: 'done' }).document;
    doc = addChild(doc, 'root', '', { id: 'c' }).document;
    doc = addChild(doc, 'c', 'زیر خالی', { id: 'c1', task: 'todo' }).document;
    doc = addChild(doc, 'root', '[x] فقط متن', { id: 'd' }).document;
    return doc;
  }

  it('parse(serialize(doc)) preserves structure, text and task state', () => {
    const doc = buildDocument();
    const markdown = serializeMarkdown(doc);
    const reparsed = parseMarkdown(markdown, { idFactory: sequentialIds('re-') });

    expect(plainDoc(reparsed)).toEqual(plainDoc(doc));
  });

  it('serialize(parse(md)) then parse again is stable', () => {
    const first = parseMarkdown(outline, { idFactory: sequentialIds('a-') });
    const markdown = serializeMarkdown(first);
    const second = parseMarkdown(markdown, { idFactory: sequentialIds('b-') });

    expect(plainDoc(second)).toEqual(plainDoc(first));
    expect(serializeMarkdown(second)).toBe(markdown);
  });

  it('round-trips empty text, task roots and literal task markers', () => {
    const docs = [
      createDocument('', { id: 'r' }),
      createDocument('', { id: 'r', task: 'todo' }),
      createDocument('ریشه', { id: 'r', task: 'done' }),
      addChild(createDocument('ریشه', { id: 'r' }), 'r', '[ ] متن', { id: 'c' }).document,
      addChild(createDocument('ریشه', { id: 'r' }), 'r', '[x] متن', { id: 'c' }).document,
      addChild(createDocument('ریشه', { id: 'r' }), 'r', '[ ] متن', { id: 'c', task: 'done' }).document,
    ];

    for (const doc of docs) {
      const reparsed = parseMarkdown(serializeMarkdown(doc), { idFactory: sequentialIds('x-') });
      expect(plainDoc(reparsed)).toEqual(plainDoc(doc));
    }
  });
});
