/*! Mugil IDE Modern View renderer — MIT licensed, Mugil IDE contributors.
 *
 * Browser-first, dependency-free wiring around vendored marked + KaTeX:
 *   sanitizeAnsi()   — strips terminal escapes, turns OSC 8 hyperlinks into
 *                      markdown links (so citations become real anchors).
 *   renderMarkdown() — marked with a renderer that escapes raw HTML and
 *                      refuses javascript: URLs (model output is untrusted).
 *   renderMath()     — typesets $…$ / $$…$$ / \[…\] / \(…\) with KaTeX, or a
 *                      styled monospace fallback when the input cannot parse.
 *   render()         — sanitize → extract maths → markdown → re-insert maths.
 *
 * Exposed as window.MugilModernView in the browser and module.exports under
 * Node (Jest). Degrades to escaped plain text when marked/KaTeX are absent.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root && !root.MugilModernView) root.MugilModernView = api;
})(
  typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this,
  function () {
    'use strict';

    // ------------------------------------------------------------ escaping

    function escapeHtml(value) {
      return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    /** Only schemes that cannot execute script are allowed through. */
    function safeUrl(url) {
      var value = String(url == null ? '' : url).trim();
      return /^(https?:|mailto:|#|\/(?!\/))/i.test(value) ? value : null;
    }

    // --------------------------------------------------- ANSI / OSC cleanup

    // OSC 8 hyperlink: ESC ] 8 ; ; URL ST LABEL ESC ] 8 ; ; ST
    var OSC8 =
      /\u001b\]8;;([^\u001b\u0007]*)(?:\u001b\\|\u0007)([\s\S]*?)\u001b\]8;;(?:\u001b\\|\u0007)/g;
    // Any other OSC sequence (title, clipboard, …): drop it.
    var OSC_ANY = /\u001b\][^\u001b\u0007]*(?:\u001b\\|\u0007)/g;
    // CSI: SGR colours, cursor movement, erase, etc.
    var CSI = /\u001b\[[0-9;:?]*[ -/]*[@-~]/g;
    // Charset (ESC ( B) / DEC private (ESC # 8) / two-char (ESC =, ESC >)…
    var ESC_TWO = /\u001b[ -/]*[0-~]/g;
    var BARE_ESC = /\u001b/g;
    var BEL = /\u0007/g;
    // Legacy literal "\\x1b[" text the old renderer stripped defensively.
    var LEGACY_CSI = /\\x1b\[[0-9;?]*[a-zA-Z]/g;

    function markdownLink(label, url) {
      var href = safeUrl(url);
      var text = String(label == null ? '' : label)
        .replace(/\\/g, '\\\\')
        .replace(/\[/g, '\\[')
        .replace(/\]/g, '\\]');
      if (!href) return text;
      // Angle-bracket form keeps spaces/parens inside the URL intact.
      var target = /[\s()]/.test(href) ? '<' + href.replace(/[<>]/g, '') + '>' : href;
      return '[' + text + '](' + target + ')';
    }

    function sanitizeAnsi(text) {
      if (typeof text !== 'string') return '';
      var out = text;
      if (out.indexOf('\u001b') === -1 && out.indexOf('\\x1b[') === -1) {
        return out;
      }
      out = out.replace(OSC8, function (_match, url, label) {
        return markdownLink(label, url);
      });
      out = out.replace(OSC_ANY, '');
      out = out.replace(CSI, '');
      out = out.replace(ESC_TWO, '');
      out = out.replace(LEGACY_CSI, '');
      out = out.replace(BARE_ESC, '');
      out = out.replace(BEL, '');
      return out;
    }

    // ------------------------------------------------------------- markdown

    var renderer = null;

    function createRenderer() {
      var r = new marked.Renderer();
      var originalLink = r.link.bind(r);
      var originalImage = r.image.bind(r);
      // Raw HTML in model output is text, never markup (XSS guard).
      r.html = function (html) {
        return escapeHtml(html);
      };
      r.link = function (href, title, text) {
        if (!safeUrl(href)) return String(text == null ? '' : text);
        // Never navigate the IDE tab away from the session: links open in a
        // new tab with no opener. Insert after the existing attributes so the
        // normal `<a href="...">` shape is preserved.
        return originalLink(href, title, text).replace(
          /^(<a\b[^>]*)>/,
          '$1 target="_blank" rel="noopener noreferrer">',
        );
      };
      r.image = function (href, title, text) {
        return safeUrl(href) ? originalImage(href, title, text) : escapeHtml(text);
      };
      return r;
    }

    function renderMarkdown(text) {
      var src = String(text == null ? '' : text);
      if (typeof marked === 'undefined' || !marked || typeof marked.parse !== 'function') {
        return escapeHtml(src);
      }
      try {
        if (!renderer) renderer = createRenderer();
        return marked.parse(src, { renderer: renderer, gfm: true, breaks: true });
      } catch {
        return escapeHtml(src);
      }
    }

    // -------------------------------------------------------------- tables

    // GFM table separator, e.g. "|---|---|" / "--- | :---:".
    var TABLE_SEPARATOR = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/;
    var TABLE_ROW = /\|/;
    var FENCE_OPEN = /^([ \t]{0,3})(`{3,}|~{3,})(.*)$/;

    function isTableSeparator(line) {
      return TABLE_SEPARATOR.test(line != null ? line : '');
    }

    /**
     * GFM requires a blank line before a table that follows a paragraph or a
     * list item. Models frequently emit the table glued to the preceding text,
     * which made marked render literal pipes. Insert the missing separator.
     */
    function normalizeTableSpacing(text) {
      var lines = String(text == null ? '' : text).split('\n');
      var out = [];
      for (var i = 0; i < lines.length; i += 1) {
        var line = lines[i];
        if (
          i > 0 &&
          isTableSeparator(line) &&
          TABLE_ROW.test(lines[i - 1]) &&
          out.length >= 2 &&
          out[out.length - 1] !== '' &&
          out[out.length - 2] !== undefined &&
          out[out.length - 2].trim() !== '' &&
          !TABLE_ROW.test(out[out.length - 2])
        ) {
          out.splice(out.length - 1, 0, '');
        }
        out.push(line);
      }
      return out.join('\n');
    }

    function containsTable(text) {
      var lines = String(text == null ? '' : text).split('\n');
      for (var i = 0; i < lines.length; i += 1) {
        if (isTableSeparator(lines[i])) return true;
      }
      return false;
    }

    /**
     * Models sometimes wrap a table in a ``` / ```markdown fence. A fenced
     * block whose body is a table is unwrapped so it renders as a real table;
     * code fences with any other content are left untouched.
     */
    function normalizeTables(text) {
      var src = String(text == null ? '' : text);
      var lines = src.split('\n');
      var out = [];
      var segment = [];
      var i = 0;

      function flushSegment() {
        if (segment.length) {
          out.push(normalizeTableSpacing(segment.join('\n')));
          segment = [];
        }
      }

      while (i < lines.length) {
        var open = FENCE_OPEN.exec(lines[i]);
        if (!open) {
          segment.push(lines[i]);
          i += 1;
          continue;
        }
        var fenceChar = open[2].charAt(0);
        var fenceLen = open[2].length;
        var info = (open[3] || '').trim().split(/\s+/)[0].toLowerCase();
        var closeAt = -1;
        for (var j = i + 1; j < lines.length; j += 1) {
          var close = /^[ \t]{0,3}(`{3,}|~{3,})[ \t]*$/.exec(lines[j]);
          if (close && close[1].charAt(0) === fenceChar && close[1].length >= fenceLen) {
            closeAt = j;
            break;
          }
        }
        if (closeAt === -1) {
          // Unclosed fence (still streaming) — leave the remainder verbatim.
          segment.push(lines[i]);
          i += 1;
          continue;
        }
        var body = lines.slice(i + 1, closeAt).join('\n');
        var isMarkdownInfo = info === '' || info === 'markdown' || info === 'md';
        if (isMarkdownInfo && containsTable(body)) {
          flushSegment();
          out.push('');
          out.push(normalizeTableSpacing(body));
          out.push('');
        } else {
          segment.push(lines.slice(i, closeAt + 1).join('\n'));
        }
        i = closeAt + 1;
      }
      flushSegment();
      return out.join('\n');
    }

    // ---------------------------------------------------------------- maths

    var MATH_TOKEN = 'MUGILMATHTOKEN';
    var MATH_RE = new RegExp(MATH_TOKEN + '(\\d+)' + MATH_TOKEN, 'g');
    // Something that looks like a formula rather than a citation label.
    var MATH_SIGNAL = /[A-Za-z\\^_=+\-*/{}<>]/;

    /**
     * Replaces maths segments with inert word tokens so markdown cannot mangle
     * underscores/asterisks inside a formula. Returns the placeholder text and
     * the ordered list of formulas to typeset afterwards.
     */
    function extractMath(text) {
      var src = String(text == null ? '' : text);
      var math = [];

      function placeholder(tex, display) {
        math.push({ tex: tex, display: display });
        return MATH_TOKEN + (math.length - 1) + MATH_TOKEN;
      }

      // Display: $$…$$ then \[…\]. The guard stops escaped citation labels
      // (OSC 8 "[1]" becomes "\[1\]") from being mistaken for LaTeX.
      src = src.replace(/\$\$([\s\S]+?)\$\$/g, function (_m, tex) {
        return placeholder(tex, true);
      });
      src = src.replace(/\\\[([\s\S]+?)\\\]/g, function (match, tex) {
        if (!MATH_SIGNAL.test(tex)) return match;
        return placeholder(tex, true);
      });
      // Inline: \(…\)
      src = src.replace(/\\\(([\s\S]+?)\\\)/g, function (match, tex) {
        if (!MATH_SIGNAL.test(tex)) return match;
        return placeholder(tex, false);
      });
      // Inline: $…$ — no leading/trailing space and at least one letter or
      // backslash, so currency like "$5 and $10" stays text.
      src = src.replace(/\$([^\s$][^$\n]*?[^\s$]|[^\s$])\$/g, function (match, tex) {
        if (!/[A-Za-z\\]/.test(tex)) return match;
        return placeholder(tex, false);
      });

      return { text: src, math: math };
    }

    function typeset(tex, display) {
      var source = String(tex == null ? '' : tex);
      var html = '';
      if (typeof katex !== 'undefined' && katex && typeof katex.renderToString === 'function') {
        try {
          html = katex.renderToString(source, {
            throwOnError: false,
            displayMode: Boolean(display),
          });
        } catch {
          html = '';
        }
      }
      // KaTeX marks parse failures with .katex-error; use our own readable box.
      if (!html || html.indexOf('katex-error') !== -1) {
        return (
          '<span class="math-fallback" title="Unparseable LaTeX">' + escapeHtml(source) + '</span>'
        );
      }
      return html;
    }

    function injectMath(html, math) {
      return String(html == null ? '' : html).replace(MATH_RE, function (_m, index) {
        var entry = math[Number(index)];
        return entry ? typeset(entry.tex, entry.display) : '';
      });
    }

    /** Typesets maths in plain text (no markdown). Text is escaped. */
    function renderMath(text) {
      var extracted = extractMath(text);
      return injectMath(escapeHtml(extracted.text), extracted.math);
    }

    // --------------------------------------------------------------- render

    function render(text) {
      try {
        var clean = normalizeTables(sanitizeAnsi(text));
        var extracted = extractMath(clean);
        var html = renderMarkdown(extracted.text);
        return injectMath(html, extracted.math);
      } catch {
        return escapeHtml(String(text == null ? '' : text));
      }
    }

    return {
      sanitizeAnsi: sanitizeAnsi,
      renderMarkdown: renderMarkdown,
      renderMath: renderMath,
      render: render,
      escapeHtml: escapeHtml,
    };
  },
);
