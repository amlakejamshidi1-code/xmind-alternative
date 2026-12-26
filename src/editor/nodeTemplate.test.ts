import { describe, expect, it } from 'vitest';
import {
  buildCardInnerHtml,
  buildCardContentHtml,
  buildNodeLabelHtml,
  buildRollupHtml,
  buildTaskToggleHtml,
  toPersianDigits,
} from './nodeTemplate';

describe('node card templates', () => {
  it('removes newlines between block tags so maxGraph does not add extra <br> line boxes', () => {
    const html = buildCardContentHtml('# عنوان\n\nمتن **پررنگ**', 'root');
    expect(html).not.toMatch(/>\s*\n\s*</);
    expect(html).not.toContain('<br>');
    expect(html).toContain('<h1 dir="auto">عنوان</h1>');
    expect(html).toContain('<strong>پررنگ</strong>');
  });

  it('keeps line breaks inside fenced code blocks', () => {
    const html = buildCardContentHtml('```\nخط اول\nخط دوم\n```', 'leaf');
    expect(html).toContain('خط اول\nخط دوم');
  });

  it('renders headings, lists and escaped raw HTML', () => {
    const html = buildCardContentHtml('## عنوان\n\n- یک\n- دو\n\n<script>alert(1)</script>', 'branch');
    expect(html).toContain('<h2 dir="auto">عنوان</h2>');
    expect(html).toContain('<li>یک</li>');
    expect(html).toContain('<li>دو</li>');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('marks selected cards and uses placeholders for empty text', () => {
    const selected = buildNodeLabelHtml('n1', 'متن', 'branch', true);
    expect(selected).toContain('mm-node-card kind-branch is-selected');
    expect(selected).toContain('data-node-id="n1"');

    const unselected = buildNodeLabelHtml('n2', 'متن', 'leaf', false);
    expect(unselected).not.toContain('is-selected');

    expect(buildCardContentHtml('   ', 'leaf')).toContain('mm-placeholder');
  });
});

describe('task markup on node cards', () => {
  it('renders a checkbox button only for task nodes', () => {
    expect(buildNodeLabelHtml('n1', 'کار', 'leaf', false, 'none')).not.toContain('mm-task-toggle');
    expect(buildCardInnerHtml('n1', 'کار', 'leaf', 'none')).not.toContain('mm-task-toggle');

    const todo = buildNodeLabelHtml('n1', 'کار', 'leaf', false, 'todo');
    expect(todo).toContain('data-task="todo"');
    expect(todo).toContain('class="mm-task-toggle"');
    expect(todo).toContain('data-task-toggle="n1"');
    expect(todo).toContain('role="checkbox" aria-checked="false"');

    const done = buildNodeLabelHtml('n1', 'کار', 'leaf', true, 'done');
    expect(done).toContain('is-done');
    expect(done).toContain('data-task="done"');
    expect(done).toContain('aria-checked="true"');
  });

  it('escapes node ids in the toggle attribute', () => {
    const html = buildTaskToggleHtml('a"b<c', 'todo');
    expect(html).toContain('data-task-toggle="a&quot;b&lt;c"');
  });

  it('renders a progress pill with Persian digits only when a rollup exists', () => {
    const rollup = { done: 2, total: 5, percent: 40 };
    const html = buildNodeLabelHtml('root', 'ریشه', 'root', false, 'none', rollup);
    expect(html).toContain('class="mm-rollup"');
    expect(html).toContain('۲ از ۵');
    expect(html).toContain('inline-size:40%');
    expect(html).toContain('aria-label="پیشرفت کارها: ۲ از ۵ انجام شده"');

    expect(buildNodeLabelHtml('root', 'ریشه', 'root', false, 'none', null)).not.toContain('mm-rollup');
    expect(buildRollupHtml({ done: 0, total: 0, percent: 0 })).toBeDefined();
    expect(buildCardInnerHtml('r', 'ریشه', 'root', 'none', { done: 0, total: 0, percent: 0 })).not.toContain('mm-rollup');
  });

  it('converts digits to Persian', () => {
    expect(toPersianDigits(2049)).toBe('۲۰۴۹');
    expect(toPersianDigits('3 از 12')).toBe('۳ از ۱۲');
  });
});
