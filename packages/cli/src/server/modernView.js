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

    /** CR-only and CRLF inputs break fence/table line parsing; normalize first. */
    function normalizeNewlines(value) {
      return String(value == null ? '' : value).replace(/\r\n?/g, '\n');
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

    var markedEngine = null;

    /**
     * marked 13+ renderer methods receive token objects. Use a dedicated
     * Marked instance so renderer state cannot leak between tests or turns.
     */
    function createMarkedEngine() {
      return new marked.Marked({
        gfm: true,
        breaks: true, // evaluated against the fixture corpus; may become false
        renderer: {
          // Raw HTML in model output is text, never markup (XSS guard).
          html: function (token) {
            return escapeHtml(token.text);
          },
          link: function (token) {
            var href = safeUrl(token.href);
            var text = this.parser.parseInline(token.tokens || []);
            if (!href) return text;
            var title = token.title ? ' title="' + escapeHtml(token.title) + '"' : '';
            // Never navigate the IDE tab away from the session.
            return (
              '<a href="' + escapeHtml(href) + '"' + title +
              ' target="_blank" rel="noopener noreferrer">' + text + '</a>'
            );
          },
          image: function (token) {
            var href = safeUrl(token.href);
            if (!href) return escapeHtml(token.text);
            var title = token.title ? ' title="' + escapeHtml(token.title) + '"' : '';
            return (
              '<img src="' + escapeHtml(href) + '" alt="' + escapeHtml(token.text) + '"' +
              title + ' loading="lazy">'
            );
          },
          table: function (token) {
            var html = marked.Renderer.prototype.table.call(this, token);
            return '<div class="md-table-scroll">' + html + '</div>';
          },
        },
      });
    }

    function getMarkedEngine() {
      if (!markedEngine) markedEngine = createMarkedEngine();
      return markedEngine;
    }

    function renderMarkdown(text) {
      var src = normalizeNewlines(text);
      if (typeof marked === 'undefined' || !marked || typeof marked.Marked !== 'function') {
        return escapeHtml(src);
      }
      try {
        return getMarkedEngine().parse(src);
      } catch {
        return escapeHtml(src);
      }
    }

    // -------------------------------------------------------------- tables

    // GFM table separator. Models sometimes emit one or two dashes; normalize
    // them to at least three before marked sees the table.
    var TABLE_SEPARATOR = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/;
    var TABLE_ROW = /\|/;
    var FENCE_OPEN = /^([ \t]{0,3})(`{3,}|~{3,})(.*)$/;

    function isTableSeparator(line) {
      return TABLE_SEPARATOR.test(line != null ? line : '');
    }

    function normalizeSeparatorDashes(line) {
      return String(line).replace(/-+/g, function (run) {
        return run.length < 3 ? '---' : run;
      });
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
        if (isTableSeparator(line)) line = normalizeSeparatorDashes(line);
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

    /** True when a fenced body is overwhelmingly table rows/headings. */
    /**
     * Some models flatten several GFM rows onto one line (often after a fence
     * is stripped). Recover rows joined by "| |" when the line clearly contains
     * a table separator or many cells.
     */
    function normalizeCollapsedTables(text) {
      return String(text == null ? '' : text)
        .split('\n')
        .map(function (line) {
          if (!/\|\s+\|/.test(line)) return line;
          var pipes = (line.match(/\|/g) || []).length;
          if (pipes < 6) return line;
          if (/-{2,}/.test(line) || pipes >= 8) {
            return line.replace(/\|\s+\|/g, '|\n|');
          }
          return line;
        })
        .join('\n');
    }

    function looksLikeTableBody(body) {
      if (!containsTable(body)) return false;
      var lines = String(body)
        .split('\n')
        .map(function (line) { return line.trim(); })
        .filter(Boolean);
      var nonTable = lines.filter(function (line) {
        return (
          !TABLE_ROW.test(line) &&
          !isTableSeparator(line) &&
          !/^#{1,6}\s/.test(line) &&
          !/:$/.test(line)
        );
      });
      return nonTable.length <= 1;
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
        var isMarkdownInfo =
          info === '' ||
          info === 'markdown' ||
          info === 'md' ||
          info === 'text' ||
          info === 'txt' ||
          info === 'plaintext' ||
          info === 'console' ||
          info === 'output' ||
          info === 'log';
        if ((isMarkdownInfo || looksLikeTableBody(body)) && containsTable(body)) {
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
        var clean = normalizeTables(
          normalizeCollapsedTables(sanitizeAnsi(normalizeNewlines(text))),
        );
        var extracted = extractMath(clean);
        var html = renderMarkdown(extracted.text);
        return injectMath(html, extracted.math);
      } catch {
        return escapeHtml(String(text == null ? '' : text));
      }
    }

    /** Finds the start of an unclosed fenced code block, or -1. */
    function findOpenFenceStart(text) {
      var lines = String(text == null ? '' : text).split('\n');
      var offset = 0;
      var open = null;
      for (var i = 0; i < lines.length; i += 1) {
        var line = lines[i];
        var m = /^[ \t]{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
        if (m) {
          var marker = m[1].charAt(0);
          if (!open) {
            open = { marker: marker, len: m[1].length, start: offset };
          } else if (marker === open.marker && m[1].length >= open.len && !m[2].trim()) {
            open = null;
          }
        }
        offset += line.length + 1;
      }
      return open ? open.start : -1;
    }

    /** Finds the start of unclosed display math ($$…$$), or -1. */
    function findOpenMathStart(text) {
      var lines = String(text == null ? '' : text).split('\n');
      var offset = 0;
      var fence = null;
      var mathStart = -1;
      for (var i = 0; i < lines.length; i += 1) {
        var line = lines[i];
        var m = /^[ \t]{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
        if (m) {
          var marker = m[1].charAt(0);
          if (!fence) fence = { marker: marker, len: m[1].length };
          else if (marker === fence.marker && m[1].length >= fence.len && !m[2].trim()) {
            fence = null;
          }
        } else if (!fence) {
          var count = (line.match(/\$\$/g) || []).length;
          for (var j = 0; j < count; j += 1) {
            mathStart = mathStart < 0 ? offset : -1;
          }
        }
        offset += line.length + 1;
      }
      return mathStart;
    }

    /**
     * Streaming renderer: renders complete prose/blocks but holds an open code
     * fence or display-math span as escaped text until it closes.
     */
    function renderStream(text) {
      var clean = sanitizeAnsi(normalizeNewlines(text));
      var boundary = clean.length;
      var fenceStart = findOpenFenceStart(clean);
      if (fenceStart >= 0) boundary = Math.min(boundary, fenceStart);
      var mathStart = findOpenMathStart(clean);
      if (mathStart >= 0) boundary = Math.min(boundary, mathStart);
      var stable = clean.slice(0, boundary);
      var tail = clean.slice(boundary);
      var html = render(stable);
      if (tail.trim()) {
        html += '<div class="md-stream-tail">' + escapeHtml(tail) + '</div>';
      }
      return html;
    }

    return {
      sanitizeAnsi: sanitizeAnsi,
      renderMarkdown: renderMarkdown,
      renderMath: renderMath,
      render: render,
      renderStream: renderStream,
      escapeHtml: escapeHtml,
    };
  },
);
