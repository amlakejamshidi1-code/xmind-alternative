// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderMarkdown } from './index';

const payloads = [
  '<script>window.__xss = 1</script>',
  '<img src=x onerror="window.__xss = 1">',
  '<svg onload="window.__xss = 1"></svg>',
  '<iframe src="javascript:alert(1)"></iframe>',
  '<a href="javascript:alert(1)">click</a>',
  '<div style="position:fixed;inset:0">cover</div>',
  '[click](javascript:alert(1))',
  '[click](JaVaScRiPt:alert(1))',
  '[click](java&#115;cript:alert(1))',
  '[click](data:text/html,<script>alert(1)</script>)',
  '[click](vbscript:msgbox(1))',
  '[click](//evil.example)',
  '![image](javascript:alert(1))',
  '![image](https://evil.example/tracker.png)',
  '<https://example.com/" onmouseover="alert(1)>',
  '> <script>alert(1)</script>',
  '- <img src=x onerror=alert(1)>',
];

const allowedProtocols = new Set(['http:', 'https:', 'mailto:']);

describe('rendered markdown safety (DOM)', () => {
  it.each(payloads)('emits no active content for %s', (payload) => {
    const container = document.createElement('div');
    container.innerHTML = renderMarkdown(payload);

    expect(
      container.querySelectorAll('script, iframe, object, embed, img, svg, style, link, meta, form'),
    ).toHaveLength(0);

    for (const element of Array.from(container.querySelectorAll('*'))) {
      for (const attribute of Array.from(element.attributes)) {
        expect(attribute.name.startsWith('on'), `${element.tagName} ${attribute.name}`).toBe(false);
        expect(attribute.name, element.tagName).not.toBe('style');
      }
    }

    for (const anchor of Array.from(container.querySelectorAll('a[href]'))) {
      const href = anchor.getAttribute('href') ?? '';
      const protocol = new URL(href, 'https://base.invalid/').protocol;
      expect(allowedProtocols.has(protocol), href).toBe(true);
    }
  });

  it('keeps safe content and safe links intact', () => {
    const container = document.createElement('div');
    container.innerHTML = renderMarkdown(
      '## عنوان\n\n**متن** با [لینک](https://example.com)\n\n- [x] کار',
    );

    expect(container.querySelector('h2')?.textContent).toBe('عنوان');
    expect(container.querySelector('strong')?.textContent).toBe('متن');
    const anchor = container.querySelector('a');
    expect(anchor?.getAttribute('href')).toBe('https://example.com');
    expect(anchor?.getAttribute('rel')).toContain('noopener');
    expect(container.querySelectorAll('input[type="checkbox"]')).toHaveLength(1);
  });
});
