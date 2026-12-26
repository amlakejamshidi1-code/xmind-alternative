import { describe, expect, it } from 'vitest';
import { buildCardContentHtml, buildNodeLabelHtml } from './nodeTemplate';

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
