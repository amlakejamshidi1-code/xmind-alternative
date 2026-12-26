import { describe, expect, it } from 'vitest';
import { escapeHtml, renderInlineMarkdown, renderMarkdown, sanitizeUrl } from './index';

function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

describe('escapeHtml', () => {
  it('escapes all HTML-significant characters', () => {
    expect(escapeHtml(`<a href="x" title='y'>&</a>`)).toBe(
      '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;',
    );
  });
});

describe('renderMarkdown', () => {
  it('wraps output in an auto-direction container', () => {
    expect(renderMarkdown('')).toBe('<div class="md" dir="auto"></div>');
    expect(renderMarkdown('سلام')).toBe('<div class="md" dir="auto"><p dir="auto">سلام</p>\n</div>');
  });

  it('renders headings with auto direction and Persian text', () => {
    const html = renderMarkdown('## عنوان اصلی');
    expect(html).toContain('<h2 dir="auto">عنوان اصلی</h2>');
  });

  it('renders bold, italic, bold-italic and nested emphasis', () => {
    const html = renderInlineMarkdown('**پررنگ** و *مورب* و _تأکید_ و ***هر دو***');
    expect(html).toContain('<strong>پررنگ</strong>');
    expect(html).toContain('<em>مورب</em>');
    expect(html).toContain('<em>تأکید</em>');
    expect(html).toContain('<em><strong>هر دو</strong></em>');
    expect(renderInlineMarkdown('**پررنگ با *مورب* درونش**')).toBe(
      '<strong>پررنگ با <em>مورب</em> درونش</strong>',
    );
  });

  it('keeps underscores inside words literal', () => {
    expect(renderInlineMarkdown('my_file_name')).toBe('my_file_name');
  });

  it('renders inline code with escaped content', () => {
    const html = renderInlineMarkdown('مقدار `a < b && c` است');
    expect(html).toContain('<code>a &lt; b &amp;&amp; c</code>');
  });

  it('turns newlines inside a paragraph into line breaks', () => {
    expect(renderInlineMarkdown('خط اول\nخط دوم')).toBe('خط اول<br>خط دوم');
  });

  it('renders nested unordered and ordered lists', () => {
    const html = renderMarkdown('- یک\n- دو\n  - زیرشاخه');
    expect(html).toContain('<ul>');
    expect(html).toContain('<li>یک</li>');
    expect(html).toContain('<li>دو<ul>');
    expect(html).toContain('<li>زیرشاخه</li>');

    const ordered = renderMarkdown('1. اول\n2. دوم');
    expect(ordered).toContain('<ol>');
    expect(ordered).toContain('<li>اول</li>');
    expect(ordered).toContain('<li>دوم</li>');
  });

  it('renders task list items as disabled checkboxes', () => {
    const html = renderMarkdown('- [ ] کار باز\n- [x] کار تمام');
    expect(count(html, 'type="checkbox"')).toBe(2);
    expect(html).toContain('class="task-checkbox" checked disabled');
    expect(html).toContain('class="task-checkbox" disabled');
    expect(html).toContain('کار باز');
    expect(html).toContain('کار تمام');
  });
});

describe('links', () => {
  it('renders safe http(s) and mailto links as external anchors', () => {
    const html = renderInlineMarkdown('[سایت](https://example.com/a?b=1&c=2 "عنوان")');
    expect(html).toBe(
      '<a href="https://example.com/a?b=1&amp;c=2" title="عنوان" target="_blank" rel="noopener noreferrer nofollow">سایت</a>',
    );

    const mail = renderInlineMarkdown('[ایمیل](mailto:ali@example.com)');
    expect(mail).toContain('href="mailto:ali@example.com"');
    expect(mail).toContain('target="_blank"');
  });

  it('renders inline markdown inside link labels', () => {
    const html = renderInlineMarkdown('[**مهم**](https://example.com)');
    expect(html).toContain('><strong>مهم</strong></a>');
  });

  it('renders safe autolinks', () => {
    const html = renderInlineMarkdown('<https://example.com/x>');
    expect(html).toContain('href="https://example.com/x"');
    expect(html).toContain('>https://example.com/x</a>');
  });

  it('never creates anchors for unsafe or relative destinations', () => {
    const destinations = [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'java&#115;cript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
      '//evil.example/path',
      '/relative/path',
      '#anchor',
      'www.example.com',
    ];
    for (const destination of destinations) {
      const html = renderInlineMarkdown(`[برچسب](${destination})`);
      expect(html, destination).not.toContain('<a');
      expect(html, destination).not.toContain('href=');
    }
  });

  it('allows only absolute http, https and mailto URLs in sanitizeUrl', () => {
    expect(sanitizeUrl('https://example.com/a?b=1&c=2')).toBe('https://example.com/a?b=1&c=2');
    expect(sanitizeUrl('http://example.com')).toBe('http://example.com');
    expect(sanitizeUrl('mailto:ali@example.com')).toBe('mailto:ali@example.com');
    expect(sanitizeUrl('  https://example.com  ')).toBe('https://example.com');

    const blocked = [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      ' javascript:alert(1)',
      'java\tscript:alert(1)',
      'java\nscript:alert(1)',
      'java&#115;cript:alert(1)',
      '&#106;avascript:alert(1)',
      'javascript&colon;alert(1)',
      'data:text/html,hi',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
      '//evil.example',
      '/relative/path',
      '#anchor',
      'www.example.com',
      '',
      '   ',
      null,
      undefined,
    ];
    for (const url of blocked) {
      expect(sanitizeUrl(url), String(url)).toBeNull();
    }
  });

  it('escapes quotes inside link destinations instead of breaking out of attributes', () => {
    const html = renderInlineMarkdown('[x](https://example.com/"onmouseover="alert(1))');
    expect(html).not.toMatch(/<a[^>]*\sonmouseover=/i);
    expect(html).not.toContain('" onmouseover="');
  });
});

describe('raw HTML and images', () => {
  it('escapes raw block and inline HTML', () => {
    const block = renderMarkdown('<script>alert("x")</script>');
    expect(block).not.toContain('<script');
    expect(block).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');

    const inline = renderMarkdown('سلام <b>دنیا</b>');
    expect(inline).not.toContain('<b>');
    expect(inline).toContain('&lt;b&gt;دنیا&lt;/b&gt;');

    const img = renderMarkdown('<img src=x onerror="alert(1)">');
    expect(img).not.toContain('<img');
    expect(img).toContain('&lt;img');
  });

  it('does not turn markdown images into remote image tags', () => {
    const html = renderMarkdown('![تصویر](https://example.com/x.png)');
    expect(html).not.toContain('<img');
    expect(html).toContain('md-image-alt');
    expect(html).toContain('تصویر');
  });
});
