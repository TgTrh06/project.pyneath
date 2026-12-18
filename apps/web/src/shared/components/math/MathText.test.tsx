import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MathText, tokenizeMathText } from './MathText';

describe('MathText XSS-free KaTeX renderer', () => {
  it('tokenizes inline $...$, block $$...$$, and escaped \\$ safely', () => {
    const segments = tokenizeMathText('Chi phí \\$5 cho $f(x)=x^2$ và $$\\int_0^1 x\\,dx = \\frac{1}{2}$$');
    expect(segments).toEqual([
      { type: 'text', value: 'Chi phí $5 cho ' },
      { type: 'inline', value: 'f(x)=x^2' },
      { type: 'text', value: ' và ' },
      { type: 'block', value: '\\int_0^1 x\\,dx = \\frac{1}{2}' },
    ]);
  });

  it('renders KaTeX HTML + MathML while escaping raw HTML/script XSS payloads in text nodes', () => {
    const malicious = 'Thử XSS <script>alert(1)</script> <img src=x onerror=alert(2)> với $x^2 + 2x = 3$';
    const html = renderToStaticMarkup(<MathText text={malicious} />);

    expect(html).toContain('katex');
    expect(html).toContain('katex-mathml');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img ');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('blocks KaTeX \\href / \\url / \\htmlClass XSS vectors via trust: false', () => {
    const html = renderToStaticMarkup(
      <MathText text={'$\\href{javascript:alert(1)}{click} + \\htmlClass{evil}{x}$'} />,
    );

    expect(html).not.toContain('<a ');
    expect(html).not.toContain('href="javascript:');
    expect(html).not.toContain('class="evil"');
    expect(html).toContain('#cc0000');
  });
});
