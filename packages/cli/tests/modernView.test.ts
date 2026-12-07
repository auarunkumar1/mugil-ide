import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

/**
 * modernView.js is a plain browser-script module (outside the tsc build, like
 * diffWorker.js). Load it the way a browser <script> would: evaluate the file
 * with `window` / `marked` / `katex` in scope, then read the attached API.
 */
interface ModernViewApi {
  sanitizeAnsi(text: string): string;
  renderMarkdown(text: string): string;
  renderMath(text: string): string;
  render(text: string): string;
  renderStream(text: string): string;
  escapeHtml(text: string): string;
}

const require = createRequire(import.meta.url);
// marked 18's package entry is ESM; load the exact UMD artifact the browser
// receives by evaluating it, so the test runs on Node 20 point releases too.
const markedUmdPath = join(dirname(require.resolve('marked/package.json')), 'lib/marked.umd.js');
const markedModule: { exports: Record<string, unknown> } = { exports: {} };
new Function('module', 'exports', readFileSync(markedUmdPath, 'utf8'))(
  markedModule,
  markedModule.exports,
);
const markedLib = markedModule.exports;
const katexLib = require('katex');
const source = readFileSync(new URL('../src/server/modernView.js', import.meta.url), 'utf8');
const win: Record<string, unknown> = {};
const MugilModernView: ModernViewApi = new Function(
  'window',
  'module',
  'marked',
  'katex',
  `${source}\nreturn window.MugilModernView;`,
)(win, undefined, markedLib, katexLib);

describe('modernView sanitizeAnsi', () => {
  it('strips SGR colour codes', () => {
    expect(MugilModernView.sanitizeAnsi('\u001b[31mred\u001b[0m text')).toBe('red text');
  });

  it('converts OSC 8 hyperlinks to markdown links', () => {
    const input = 'See \u001b]8;;https://example.com/paper\u001b\\Citation\u001b]8;;\u001b\\ now.';
    expect(MugilModernView.sanitizeAnsi(input)).toBe(
      'See [Citation](https://example.com/paper) now.',
    );
  });

  it('leaves zero []8;; garbage for a citation with two OSC 8 wrappers', () => {
    const input =
      'Nobel \u001b]8;;https://nobelprize.org/a\u001b\\prize\u001b]8;;\u001b\\ for ' +
      '\u001b]8;;https://doi.org/10.1/x\u001b\\work\u001b]8;;\u001b\\.';
    const out = MugilModernView.sanitizeAnsi(input);
    expect(out).not.toContain('[]8;;');
    expect(out).toContain('[prize](https://nobelprize.org/a)');
    expect(out).toContain('[work](https://doi.org/10.1/x)');
  });

  it('drops cursor and erase CSI sequences', () => {
    expect(MugilModernView.sanitizeAnsi('\u001b[2J\u001b[1;1Hhello')).toBe('hello');
  });

  it('leaves plain text untouched', () => {
    expect(MugilModernView.sanitizeAnsi('plain text — 42%')).toBe('plain text — 42%');
  });
});

describe('modernView render', () => {
  it('renders basic markdown: headings, bold, lists, code', () => {
    const html = MugilModernView.render(
      '# Findings\n\nSome **bold** text.\n\n- one\n- two\n\n1. first\n2. second\n\n`inline`\n\n```js\nconst x = 1;\n```',
    );
    expect(html).toContain('<h1>Findings</h1>');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<ul>');
    expect(html).toContain('<ol>');
    expect(html).toContain('<pre><code');
    expect(html).toContain('<code>inline</code>');
  });

  it('escapes raw model HTML instead of creating elements', () => {
    const html = MugilModernView.render('<script>alert(1)</script>');
    expect(html).not.toMatch(/<script/i);
    expect(html).toContain('&lt;script&gt;');
  });

  it('refuses javascript: links', () => {
    const html = MugilModernView.render('[click](javascript:alert(1))');
    expect(html).not.toMatch(/javascript:/i);
    expect(html).toContain('click');
  });

  it('typesets display LaTeX with KaTeX', () => {
    const html = MugilModernView.render('Let \\[ n=\\frac{1}{2} \\] hold.');
    expect(html).toContain('class="katex"');
  });

  it('falls back to a styled box for unparseable LaTeX without throwing', () => {
    expect(() => MugilModernView.render('bad $\\frac{1$ math')).not.toThrow();
    expect(MugilModernView.render('bad $\\frac{1$ math')).toContain('math-fallback');
  });

  it('opens rendered links in a new tab so the IDE session is never replaced', () => {
    const html = MugilModernView.renderMarkdown('[localhost](http://127.0.0.1:8099/)');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('href="http://127.0.0.1:8099/"');
  });

  it('renders OSC 8 citations as real anchors', () => {
    const html = MugilModernView.render(
      'Read \u001b]8;;https://example.com/paper\u001b\\this paper\u001b]8;;\u001b\\.',
    );
    expect(html).toMatch(/<a href="https:\/\/example\.com\/paper"/);
    expect(html).not.toContain('[]8;;');
  });

  it('keeps bracketed citation labels as links, not LaTeX', () => {
    const html = MugilModernView.render(
      'Claim \u001b]8;;https://example.com/paper\u001b\\[1]\u001b]8;;\u001b\\.',
    );
    expect(html).toMatch(/<a href="https:\/\/example\.com\/paper"[^>]*>\[1\]<\/a>/);
    expect(html).not.toContain('class="katex"');
  });

  it('does not mistake currency for inline maths', () => {
    const html = MugilModernView.render('It costs $5 and $10 total.');
    expect(html).not.toContain('class="katex"');
    expect(html).not.toContain('math-fallback');
  });

  it('renders GFM tables inside the scroll wrapper', () => {
    const html = MugilModernView.render('| Law | Statement |\n|---|---|\n| First | Inertia |');
    expect(html).toContain('<div class="md-table-scroll"><table>');
    expect(html).toContain('<th>Law</th>');
    expect(html).toContain('<td>Inertia</td>');
  });

  it('renders safe images and rejects unsafe image destinations', () => {
    const html = MugilModernView.render('![alt](https://example.com/x.png)');
    expect(html).toContain('<img src="https://example.com/x.png"');
    expect(html).toContain('alt="alt"');
    const unsafe = MugilModernView.render('![x](javascript:alert(1))');
    expect(unsafe).not.toContain('<img');
  });

  it('opens bare GFM autolinks in a new tab', () => {
    const html = MugilModernView.render('Visit https://example.com now.');
    expect(html).toContain('<a href="https://example.com"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it('keeps bold link text intact', () => {
    const html = MugilModernView.render('[**bold**](https://example.com)');
    expect(html).toMatch(/<a href="https:\/\/example\.com"[^>]*><strong>bold<\/strong><\/a>/);
  });

  it('holds an open code fence as an escaped streaming tail', () => {
    const html = MugilModernView.renderStream('Intro\n\n```js\nconst x = 1;');
    expect(html).toContain('Intro');
    expect(html).toContain('md-stream-tail');
    expect(html).not.toContain('<pre><code');
  });

  it('renders a code fence once it closes', () => {
    const html = MugilModernView.renderStream('```js\nconst x = 1;\n```');
    expect(html).toContain('<pre><code');
    expect(html).not.toContain('md-stream-tail');
  });

  it('holds unclosed display math as a streaming tail', () => {
    const html = MugilModernView.renderStream('Cost $$x +');
    expect(html).toContain('md-stream-tail');
    expect(html).not.toContain('class="katex"');
  });

  it('renders a table glued to a list item (missing blank line)', () => {
    const html = MugilModernView.render(
      "1. Newton's laws\n| Law | Statement |\n|---|---|\n| First | Inertia |",
    );
    expect(html).toContain('<table>');
    expect(html).toContain('<th>Law</th>');
  });

  it('unwraps a table inside a markdown code fence', () => {
    const html = MugilModernView.render(
      '```markdown\n| Law | Statement |\n|---|---|\n| First | Inertia |\n```',
    );
    expect(html).toContain('<table>');
    expect(html).not.toContain('<pre>');
  });

  it('unwraps tables from text/console/output fences', () => {
    for (const lang of ['text', 'txt', 'plaintext', 'console', 'output', 'log']) {
      const html = MugilModernView.render(
        '```' + lang + '\n| Law | Statement |\n|---|---|\n| First | Inertia |\n```',
      );
      expect(html).toContain('<table>');
      expect(html).not.toContain('<pre>');
    }
  });

  it('unwraps a fenced block containing headings and multiple tables', () => {
    const html = MugilModernView.render(
      [
        '```text',
        'Production dependencies',
        '| Library | Version |',
        '|---|---|',
        '| marked | 18.4.0 |',
        'Dev dependencies',
        '| Library | Version |',
        '|---|---|',
        '| typescript | 5.9.3 |',
        '```',
      ].join('\n'),
    );
    expect(html).toContain('<table>');
    expect(html).not.toContain('<pre>');
    expect(html).toContain('Production dependencies');
  });

  it('recovers table rows collapsed onto one line', () => {
    const html = MugilModernView.render(
      '| Law | Statement | Example | | --- | --- | --- | | First | Inertia | Rest | | Second | F=ma | Motion |',
    );
    expect(html).toContain('<table>');
    expect(html).toContain('<th>Law</th>');
    expect(html).toContain('<td>Second</td>');
    expect(html).not.toContain('| Law | Statement |');
  });

  it('normalizes short table separators and unknown fenced languages', () => {
    const short = MugilModernView.render('| Law | Statement |\n|-|-|\n| First | Inertia |');
    expect(short).toContain('<table>');
    const fenced = MugilModernView.render(
      '```json\n| Law | Statement |\n|---|---|\n| First | Inertia |\n```',
    );
    expect(fenced).toContain('<table>');
    expect(fenced).not.toContain('<pre>');
  });

  it('renders CRLF and CR-only tables instead of collapsing rows', () => {
    for (const eol of ['\r\n', '\r']) {
      const html = MugilModernView.render(
        ['| Law | Statement |', '|---|---|', '| First | Inertia |'].join(eol),
      );
      expect(html).toContain('<table>');
      expect(html).not.toContain('| Law | Statement |');
    }
  });

  it('unwraps CRLF fenced text tables', () => {
    const html = MugilModernView.render(
      ['```text', '| Law | Statement |', '|---|---|', '| First | Inertia |', '```'].join('\r\n'),
    );
    expect(html).toContain('<table>');
    expect(html).not.toContain('<pre>');
  });

  it('keeps genuine code fences untouched', () => {
    const html = MugilModernView.render('```js\nconst a = 1; // a | b\n```');
    expect(html).toContain('<pre><code');
    expect(html).not.toContain('<table>');
  });
});

describe('Web UI vendor wiring', () => {
  it('loads the Modern View vendor assets and the single-line header menu', async () => {
    const { getWebUiHtml } = await import('../src/server/html.js');
    const html = getWebUiHtml();
    expect(html).toContain('/vendor/web/katex.min.css');
    expect(html).toContain('/vendor/web/marked.min.js');
    expect(html).toContain('/vendor/web/katex.min.js');
    expect(html).toContain('/vendor/web/modernView.js');
    expect(html).toContain('id="cat-compliance"');
    expect(html).toContain('id="header-menu-dropdown"');
    expect(html).toContain('id="metrics-pill"');
    expect(html).toContain('id="menu-theme-list"');
    expect(html).toContain('id="zoom-label"');
    // The old separate dropdowns/ribbon buttons are gone.
    expect(html).not.toContain('id="header-tools-dropdown"');
    expect(html).not.toContain('id="header-theme-dropdown"');
  });
});
