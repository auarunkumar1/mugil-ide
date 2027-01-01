import { VERSION } from '@mugil-ide/core';

export function getWebUiHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover, interactive-widget=resizes-content">
    <meta name="theme-color" content="#0a0e14" />
    <link rel="icon" type="image/x-icon" href="/favicon.ico" />
    <link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png" />
    <link rel="apple-touch-icon" sizes="192x192" href="/icons/icon-192.png" />
  <title>Mugil IDE v${VERSION}</title>
  <link rel="stylesheet" href="/vendor/xterm/xterm.css" />
  <script src="/vendor/xterm/xterm.js"></script>
  <script src="/vendor/xterm/addon-fit.js"></script>
  <script src="/vendor/xterm/addon-web-links.js"></script>
  <link rel="stylesheet" href="/vendor/web/katex.min.css" />
  <script src="/vendor/web/marked.min.js?v=marked18"></script>
  <script src="/vendor/web/katex.min.js"></script>
  <script src="/vendor/web/modernView.js?v=marked18-tables2"></script>
  <style>
    :root,
    [data-theme="mugil-teal"] {
      color-scheme: dark;
      --bg: #0a0e14;
      --panel-bg: #111925;
      --card-bg: #16202e;
      --border: #243244;
      --text: #e9eff7;
      --text-dim: #93a1b5;
      --accent: #5eead4;
      --accent-ink: #042f2e;
      --accent-warm: #fbbf24;
      --accent-warm-soft: rgba(251, 191, 36, 0.14);
      --accent-warm-border: rgba(251, 191, 36, 0.34);
      --green: #34d399;
      --magenta: #a78bfa;
      --yellow: #fbbf24;
      --red: #f87171;
      --diff-add: #34d39922;
      --diff-add-text: #34d399;
      --diff-del: #f8717122;
      --diff-del-text: #fca5a5;
      --font-scale: 1;
    }
    [data-theme="mugil-teal"] .header {
      border-bottom: 1px solid var(--border);
      box-shadow: inset 0 -1px 0 rgba(251, 191, 36, 0.28);
    }
    [data-theme="mugil-teal"] .logo-badge {
      background: linear-gradient(135deg, rgba(94, 234, 212, 0.16), rgba(251, 191, 36, 0.12));
      border-color: rgba(251, 191, 36, 0.36);
    }
    [data-theme="mugil-teal"] .shimmer-logo {
      background: linear-gradient(90deg, #5eead4, #86f7e8, #fbbf24, #2dd4bf, #5eead4);
      background-size: 260% 100%;
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
    }
    [data-theme="mugil-teal"] #header-engine-btn {
      border-color: rgba(251, 191, 36, 0.38) !important;
      background: linear-gradient(135deg, rgba(94, 234, 212, 0.09), rgba(251, 191, 36, 0.08)) !important;
    }
    [data-theme="mugil-teal"] .modal-title-bar {
      border-bottom: 1px solid var(--accent-warm-border);
      box-shadow: inset 3px 0 0 var(--accent-warm);
    }
    [data-theme="mugil-teal"] .modal-item-card.active {
      border-color: var(--accent-warm);
      box-shadow: 0 0 0 1px var(--accent-warm-border);
    }
    [data-theme="mugil-teal"] .tab-btn.active,
    [data-theme="mugil-teal"] .view-toggle-btn.active {
      border-bottom-color: var(--accent-warm) !important;
      color: var(--accent) !important;
    }
    [data-theme="mugil-teal"] .btn-primary {
      background: var(--accent);
      border-color: var(--accent);
      color: var(--accent-ink);
      box-shadow: 0 0 0 1px rgba(251, 191, 36, 0.28);
    }
    [data-theme="mugil-teal"] .btn-primary:hover {
      background: #2dd4bf;
      border-color: var(--accent-warm);
    }
    [data-theme="mugil-teal"] .search-input:focus,
    [data-theme="mugil-teal"] textarea:focus,
    [data-theme="mugil-teal"] select:focus {
      border-color: var(--accent-warm) !important;
      box-shadow: 0 0 0 2px var(--accent-warm-soft);
      outline: none;
    }
    [data-theme="mugil-teal"] .chip.active,
    [data-theme="mugil-teal"] .turn-chip.active {
      background: var(--accent-warm-soft) !important;
      border-color: var(--accent-warm-border) !important;
      color: var(--accent-warm) !important;
    }
    /* Theme Palettes */
    [data-theme="github-dark"] {
      color-scheme: dark;
      --bg: #0d1117;
      --panel-bg: #161b22;
      --card-bg: #21262d;
      --border: #30363d;
      --text: #e6edf3;
      --text-dim: #8b949e;
      --accent: #58a6ff;
      --accent-ink: #0b1220;
      --green: #3fb950;
      --magenta: #bc8cff;
      --yellow: #d29922;
      --red: #ff7b72;
      --diff-add: #1f6feb22;
      --diff-add-text: #56d364;
      --diff-del: #da363322;
      --diff-del-text: #ffa198;
    }
    [data-theme="nord"] {
      --bg: #2e3440;
      --panel-bg: #3b4252;
      --card-bg: #434c5e;
      --border: #4c566a;
      --text: #eceff4;
      --text-dim: #d8dee9;
      --accent: #88c0d0;
      --green: #a3be8c;
      --magenta: #b48ead;
      --yellow: #ebcb8b;
      --red: #bf616a;
      --diff-add: #a3be8c25;
      --diff-add-text: #a3be8c;
      --diff-del: #bf616a25;
      --diff-del-text: #bf616a;
    }
    [data-theme="oled"] {
      --bg: #000000;
      --panel-bg: #0a0a0a;
      --card-bg: #141414;
      --border: #262626;
      --text: #ffffff;
      --text-dim: #888888;
      --accent: #38bdf8;
      --green: #22c55e;
      --magenta: #c084fc;
      --yellow: #eab308;
      --red: #ef4444;
      --diff-add: #22c55e25;
      --diff-add-text: #4ade80;
      --diff-del: #ef444425;
      --diff-del-text: #f87171;
    }
    [data-theme="dracula"] {
      --bg: #282a36;
      --panel-bg: #21222c;
      --card-bg: #343746;
      --border: #44475a;
      --text: #f8f8f2;
      --text-dim: #6272a4;
      --accent: #bd93f9;
      --green: #50fa7b;
      --magenta: #ff79c6;
      --yellow: #f1fa8c;
      --red: #ff5555;
      --diff-add: #50fa7b25;
      --diff-add-text: #50fa7b;
      --diff-del: #ff555525;
      --diff-del-text: #ff5555;
    }
    [data-theme="cyberpunk"] {
      --bg: #0f051d;
      --panel-bg: #180936;
      --card-bg: #261447;
      --border: #441e7a;
      --text: #f3e8ff;
      --text-dim: #a78bfa;
      --accent: #ff007f;
      --green: #05ffa1;
      --magenta: #d946ef;
      --yellow: #facc15;
      --red: #ff3366;
      --diff-add: #05ffa125;
      --diff-add-text: #05ffa1;
      --diff-del: #ff336625;
      --diff-del-text: #ff3366;
    }
    [data-theme="day"] {
      color-scheme: light;
      --bg: #f6f8fa;
      --panel-bg: #ffffff;
      --card-bg: #f1f3f5;
      --border: #d0d7de;
      --text: #1f2328;
      --text-dim: #656d76;
      --accent: #0969da;
      --green: #1a7f37;
      --magenta: #8250df;
      --yellow: #9a6700;
      --red: #cf222e;
      --diff-add: #dafbe1;
      --diff-add-text: #1a7f37;
      --diff-del: #ffebe9;
      --diff-del-text: #cf222e;
    }
    [data-theme="day"] * {
      scrollbar-color: #d0d7de #f6f8fa;
    }
    [data-theme="day"] ::-webkit-scrollbar-track {
      background: #f6f8fa;
    }
    [data-theme="day"] ::-webkit-scrollbar-thumb {
      background: #d0d7de;
      border-color: #f6f8fa;
    }
    [data-theme="day"] ::-webkit-scrollbar-thumb:hover {
      background: #afb8c1;
    }
    [data-theme="day"] ::-webkit-scrollbar-corner {
      background: #f6f8fa;
    }
    [data-theme="day"] select {
      color-scheme: light;
      background-color: #ffffff !important;
      color: #1f2328 !important;
      border-color: #d0d7de !important;
    }
    [data-theme="day"] select option {
      background-color: #ffffff !important;
      color: #1f2328 !important;
    }
    [data-theme="day"] input,
    [data-theme="day"] textarea {
      color-scheme: light;
      background-color: #ffffff !important;
      color: #1f2328 !important;
      border-color: #d0d7de !important;
    }
    [data-theme="day"] .menu-dropdown-content,
    [data-theme="day"] .modal-dialog {
      background: #ffffff !important;
      color: #1f2328 !important;
      border-color: #d0d7de !important;
      box-shadow: 0 12px 32px rgba(140, 149, 159, 0.25) !important;
    }
    [data-theme="day"] .menu-item-btn {
      color: #1f2328 !important;
    }
    [data-theme="day"] .menu-item-btn:hover {
      background: #f1f3f5 !important;
    }
    [data-theme="day"] .btn {
      background: #f6f8fa;
      color: #1f2328;
      border-color: #d0d7de;
    }
    [data-theme="day"] .btn:hover {
      background: #eaeef2;
    }
    [data-theme="day"] .btn-primary {
      background: #1f883d !important;
      color: #ffffff !important;
      border-color: #1a7f37 !important;
    }
    [data-theme="day"] .chat-bubble-assistant {
      background: #ffffff !important;
      border-color: #d0d7de !important;
      color: #1f2328 !important;
    }
    [data-theme="day"] .chat-bubble-user {
      background: #ddf4ff !important;
      border-color: #54aeff !important;
      color: #0969da !important;
    }
    [data-theme="day"] .chat-bubble-content {
      color: #1f2328 !important;
    }
    [data-theme="day"] #workspace,
    [data-theme="day"] #files-pane,
    [data-theme="day"] #code-pane,
    [data-theme="day"] #diff-pane,
    [data-theme="day"] #graph-pane,
    [data-theme="day"] #browser-pane,
    [data-theme="day"] #chat-pane {
      background: #f6f8fa !important;
    }
    [data-theme="day"] #terminal-container,
    [data-theme="day"] .terminal-view {
      background: #ffffff !important;
    }
    [data-theme="day"] .view-mode-toggle-bar {
      background: #ffffff !important;
      border-bottom-color: #d0d7de !important;
    }
    [data-theme="day"] .view-toggle-btn {
      background: #f6f8fa;
      color: #656d76;
      border-color: #d0d7de;
    }
    [data-theme="day"] .view-toggle-btn.active {
      background: #ffffff;
      color: #0969da;
      border-color: #0969da;
    }
    [data-theme="day"] .turn-chips {
      background: #ffffff !important;
      border-bottom-color: #d0d7de !important;
    }
    [data-theme="day"] .turn-chip {
      background: #f1f3f5 !important;
      border-color: #d0d7de !important;
      color: #1f2328 !important;
    }
    [data-theme="day"] .turn-chip:hover {
      background: #eaeef2 !important;
      border-color: #0969da !important;
      color: #0969da !important;
    }
    [data-theme="day"] .search-box {
      background: #ffffff !important;
      border-bottom-color: #d0d7de !important;
    }
    [data-theme="day"] .search-input {
      background: #f6f8fa !important;
      border-color: #d0d7de !important;
      color: #1f2328 !important;
    }
    [data-theme="day"] .file-tree {
      background: #ffffff !important;
      color: #1f2328 !important;
    }
    [data-theme="day"] .tree-node {
      color: #1f2328 !important;
    }
    [data-theme="day"] .tree-node:hover {
      background: #eaeef2 !important;
    }
    [data-theme="day"] .tree-node.selected {
      background: #ddf4ff !important;
      color: #0969da !important;
    }
    [data-theme="day"] .code-viewer-container {
      background: #f6f8fa !important;
    }
    [data-theme="day"] .code-header {
      background: #ffffff !important;
      border-bottom-color: #d0d7de !important;
      color: #1f2328 !important;
    }
    [data-theme="day"] .code-content {
      background: #ffffff !important;
      color: #1f2328 !important;
    }
    [data-theme="day"] .graph-stats-bar {
      background: #ffffff !important;
      border-bottom-color: #d0d7de !important;
      color: #656d76 !important;
    }
    [data-theme="day"] .graph-stat-pill {
      background: #f1f3f5 !important;
      border-color: #d0d7de !important;
      color: #1f2328 !important;
    }
    [data-theme="day"] .symbol-card {
      background: #ffffff !important;
      border-color: #d0d7de !important;
    }
    [data-theme="day"] .symbol-header strong {
      color: #1f2328 !important;
    }
    [data-theme="day"] .modal-tabs {
      background: #f6f8fa !important;
      border-bottom-color: #d0d7de !important;
    }
    [data-theme="day"] .modal-tab-btn {
      color: #656d76 !important;
    }
    [data-theme="day"] .modal-tab-btn.active {
      background: #ffffff !important;
      color: #0969da !important;
      border-color: #d0d7de !important;
    }
    [data-theme="day"] .modal-item-card {
      background: #ffffff !important;
      border-color: #d0d7de !important;
    }
    [data-theme="day"] .modal-item-card:hover {
      background: #f1f3f5 !important;
    }
    [data-theme="day"] .modal-item-card.active {
      background: #dafbe1 !important;
      border-color: #1a7f37 !important;
    }
    [data-theme="day"] .provider-row {
      background: #ffffff !important;
      border-color: #d0d7de !important;
    }
    [data-theme="day"] .input-field {
      background: #ffffff !important;
      border-color: #d0d7de !important;
      color: #1f2328 !important;
    }
    [data-theme="day"] .welcome-topo-card {
      background: #ffffff !important;
      border-color: #d0d7de !important;
    }
    [data-theme="day"] .welcome-topo-card:hover {
      background: #f1f3f5 !important;
    }
    [data-theme="day"] .welcome-topo-card.active {
      background: #ddf4ff !important;
      border-color: #0969da !important;
    }
    [data-theme="day"] .engine-topo-btn {
      background: #f6f8fa !important;
      border-color: #d0d7de !important;
      color: #1f2328 !important;
    }
    [data-theme="day"] .engine-topo-btn:hover {
      background: #eaeef2 !important;
    }
    [data-theme="day"] .engine-topo-btn.active {
      background: #ddf4ff !important;
      border-color: #0969da !important;
      color: #0969da !important;
    }
    [data-theme="day"] #header-engine-explainer {
      background: #f1f3f5 !important;
      border-color: #d0d7de !important;
      color: #1f2328 !important;
    }
    [data-theme="day"] #header-local-model-select,
    [data-theme="day"] #header-cloud-model-select {
      background: #ffffff !important;
      border-color: #d0d7de !important;
      color: #1f2328 !important;
    }
    [data-theme="day"] pre,
    [data-theme="day"] code {
      background-color: #f1f3f5 !important;
      color: #1f2328 !important;
      border-color: #d0d7de !important;
    }
    [data-theme="day"] .thinking-container {
      background: #f1f3f5 !important;
      border-color: #d0d7de !important;
    }
    [data-theme="day"] .thinking-header {
      background: #eaeef2 !important;
      color: #1f2328 !important;
    }
    [data-theme="day"] .thinking-body {
      background: #f6f8fa !important;
      color: #1f2328 !important;
    }
    [data-theme="day"] .status-bar {
      background: #ffffff !important;
      border-top-color: #d0d7de !important;
      color: #656d76 !important;
    }
    [data-theme="day"] .quick-input-container {
      background: #ffffff !important;
      border-top-color: #d0d7de !important;
    }
    [data-theme="day"] .quick-input {
      background: #ffffff !important;
      color: #1f2328 !important;
      border-color: #d0d7de !important;
    }
    [data-theme="day"] [style*="background:#11151c"],
    [data-theme="day"] [style*="background:#161b22"],
    [data-theme="day"] [style*="background:#0d1117"],
    [data-theme="day"] [style*="background:#21262d"],
    [data-theme="day"] [style*="background:#1e1e1e"],
    [data-theme="day"] [style*="background:#1c2128"],
    [data-theme="day"] [style*="background:#010409"],
    [data-theme="day"] [style*="background: #11151c"],
    [data-theme="day"] [style*="background: #161b22"],
    [data-theme="day"] [style*="background: #0d1117"],
    [data-theme="day"] [style*="background: #21262d"],
    [data-theme="day"] [style*="background: #1e1e1e"],
    [data-theme="day"] [style*="background: #1c2128"],
    [data-theme="day"] [style*="background: #010409"] {
      background: #f1f3f5 !important;
      color: #1f2328 !important;
      border-color: #d0d7de !important;
    }

    [data-theme="crt"] {
      color-scheme: dark;
      --bg: #070d07;
      --panel-bg: #030803;
      --card-bg: #0a130a;
      --border: #143514;
      --text: #33ff33;
      --text-dim: #1ea81e;
      --accent: #00ff66;
      --green: #33ff33;
      --magenta: #ffb000;
      --yellow: #ffd700;
      --red: #ff3333;
      --diff-add: #00ff6625;
      --diff-add-text: #33ff33;
      --diff-del: #ff333325;
      --diff-del-text: #ff5555;
    }
    [data-theme="crt"] #workspace,
    [data-theme="crt"] .xterm,
    [data-theme="crt"] .chat-bubble-content {
      text-shadow: 0 0 5px rgba(51, 255, 51, 0.45);
    }
    [data-theme="crt"] #terminal-pane,
    [data-theme="crt"] #agent-view {
      position: relative;
    }
    [data-theme="crt"] #terminal-pane::after,
    [data-theme="crt"] #agent-view::after {
      content: " ";
      display: block;
      position: absolute;
      top: 0; left: 0; bottom: 0; right: 0;
      background: linear-gradient(rgba(18, 16, 16, 0) 50%, rgba(0, 0, 0, 0.28) 50%);
      z-index: 10;
      background-size: 100% 4px;
      pointer-events: none;
      opacity: 0.65;
    }
    [data-theme="crt"] .btn {
      border-color: #1ea81e;
      color: #33ff33;
    }
    [data-theme="crt"] .btn-primary {
      background: rgba(0, 255, 102, 0.15) !important;
      border-color: #00ff66 !important;
      color: #00ff66 !important;
      box-shadow: 0 0 8px rgba(0, 255, 102, 0.3);
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      scrollbar-width: thin;
      scrollbar-color: var(--border) var(--bg);
    }
    ::-webkit-scrollbar {
      width: 8px;
      height: 8px;
    }
    ::-webkit-scrollbar-track {
      background: var(--bg);
    }
    ::-webkit-scrollbar-thumb {
      background: var(--border);
      border-radius: 4px;
      border: 1px solid var(--bg);
    }
    ::-webkit-scrollbar-thumb:hover {
      background: var(--text-dim);
    }
    ::-webkit-scrollbar-corner {
      background: var(--bg);
    }
    select {
      color-scheme: dark;
      background-color: var(--card-bg, #161b22) !important;
      color: var(--text, #c9d1d9) !important;
      border: 1px solid var(--border, #30363d) !important;
    }
    select option {
      background-color: var(--card-bg, #161b22) !important;
      color: var(--text, #c9d1d9) !important;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: calc(13px * var(--font-scale));
      background: var(--bg);
      color: var(--text);
      height: 100vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    header {
      background: color-mix(in srgb, var(--panel-bg) 92%, transparent);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--border);
      padding: 5px 14px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-height: 44px;
      height: auto;
      flex-shrink: 0;
      z-index: 10;
    }
    .logo-container {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: bold;
      font-size: calc(15px * var(--font-scale));
      color: var(--accent);
      user-select: none;
      white-space: nowrap;
      flex-shrink: 1;
      min-width: 0;
      overflow: hidden;
    }
    .logo-container > span:first-child {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .logo-badge,
    .version-badge,
    .update-badge,
    #logo-model-sub {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .shimmer-logo {
      background: linear-gradient(
        90deg,
        #ff3b30,
        #ff9500,
        #ffcc00,
        #34c759,
        #00c7be,
        #30b0c7,
        #32ade6,
        #007aff,
        #5856d6,
        #af52de,
        #ff2d55,
        #ff3b30
      );
      background-size: 300% 100%;
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
      animation: rgbShimmer 5s linear infinite;
      font-weight: 800;
      letter-spacing: 0.5px;
      display: inline-block;
    }
    @keyframes rgbShimmer {
      0% { background-position: 0% 50%; }
      50% { background-position: 100% 50%; }
      100% { background-position: 0% 50%; }
    }
    .logo-badge {
      background: #1f6feb33;
      color: var(--accent);
      padding: 2px 6px;
      border-radius: 4px;
      font-size: calc(11px * var(--font-scale));
      font-weight: 700;
      border: 1px solid #1f6feb66;
    }
    .version-badge {
      color: var(--text-dim);
      font-size: calc(10.5px * var(--font-scale));
      font-weight: 600;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      text-decoration: none;
      padding: 1px 5px;
      border-radius: 4px;
      border: 1px solid transparent;
      transition: color 0.2s, border-color 0.2s;
    }
    .version-badge:hover {
      color: var(--accent);
      border-color: var(--border);
    }
    .update-badge {
      display: none;
      align-items: center;
      color: var(--accent);
      background: color-mix(in srgb, var(--accent) 14%, transparent);
      border: 1px solid color-mix(in srgb, var(--accent) 42%, transparent);
      font-size: calc(10px * var(--font-scale));
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 10px;
      text-decoration: none;
      white-space: nowrap;
    }
    .update-badge:hover {
      background: color-mix(in srgb, var(--accent) 24%, transparent);
    }
    .controls {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
      margin-left: auto;
    }
    @media (max-width: 990px) {
      #session-spent,
      #session-ledger,
      .metric-pill-merged .metric-sep {
        display: none !important;
      }
    }
    .btn {
      background: var(--card-bg);
      border: 1px solid var(--border);
      color: var(--text);
      padding: 5px 11px;
      border-radius: 4px;
      font-size: calc(12px * var(--font-scale));
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 4px;
      transition: background 0.2s;
    }
    .btn:hover { background: #30363d; }
    .btn-primary { background: #1f6feb; border-color: #388bfd; color: #fff; font-weight: 600; }
    .btn-primary:hover { background: #388bfd; }
    .btn-undo { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 42%, transparent); }
    .btn-undo:hover { background: color-mix(in srgb, var(--accent) 16%, transparent); }
    .metric-pill {
      background: #23863622;
      color: var(--green);
      border: 1px solid #23863666;
      padding: 3px 8px;
      border-radius: 12px;
      font-size: calc(11.5px * var(--font-scale));
      font-weight: 600;
      white-space: nowrap;
    }
    /* One compact pill: savings · spend · last-turn ledger (popover details). */
    .metric-pill.metric-pill-merged {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      max-width: 420px;
      overflow: hidden;
    }
    .metric-pill.metric-pill-merged .metric-sep {
      opacity: 0.45;
      font-weight: 400;
    }
    .metric-pill.metric-pill-merged #session-ledger {
      color: var(--text-dim);
      font-weight: 500;
      font-size: calc(10.5px * var(--font-scale));
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 190px;
    }

    /* Modern View: markdown + KaTeX, themed through existing CSS variables. */
    .md-body {
      white-space: normal;
    }
    .md-body > *:first-child { margin-top: 0; }
    .md-body > *:last-child { margin-bottom: 0; }
    .md-body h1, .md-body h2, .md-body h3, .md-body h4 {
      color: var(--text);
      line-height: 1.3;
      margin: 0.7em 0 0.35em 0;
      font-weight: 700;
    }
    .md-body h1 { font-size: calc(16px * var(--font-scale)); }
    .md-body h2 { font-size: calc(15px * var(--font-scale)); }
    .md-body h3 { font-size: calc(13.5px * var(--font-scale)); }
    .md-body p { margin: 0.45em 0; }
    .md-body strong { color: var(--text); font-weight: 700; }
    .md-body em { color: var(--text); }
    .md-body a { color: var(--accent); text-decoration: none; }
    .md-body a:hover { text-decoration: underline; }
    .md-body ul, .md-body ol { margin: 0.45em 0; padding-left: 1.4em; }
    .md-body li { margin: 0.18em 0; }
    .md-body blockquote {
      margin: 0.5em 0;
      padding: 2px 10px;
      border-left: 3px solid var(--border);
      color: var(--text-dim);
    }
    .md-body code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.9em;
      background: var(--panel-bg);
      border: 1px solid var(--border);
      border-radius: 4px;
      padding: 1px 4px;
    }
    .md-body pre {
      margin: 0.55em 0;
      padding: 8px 10px;
      background: var(--panel-bg);
      border: 1px solid var(--border);
      border-radius: 6px;
      max-width: 100%;
      overflow-x: auto;
      overflow-y: hidden;
      -webkit-overflow-scrolling: touch;
    }
    .md-body pre code {
      background: none;
      border: none;
      padding: 0;
      white-space: pre;
      font-size: calc(11.5px * var(--font-scale));
    }
    .md-body img {
      max-width: 100%;
      height: auto;
      border-radius: 6px;
    }
    .md-stream-tail {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      color: var(--text-dim);
      opacity: 0.9;
    }
    .md-body hr { border: none; border-top: 1px solid var(--border); margin: 0.8em 0; }
    .md-table-scroll {
      max-width: 100%;
      margin: 0.6em 0;
      overflow-x: auto;
      overflow-y: hidden;
      -webkit-overflow-scrolling: touch;
    }
    .md-table-scroll table {
      display: table;
      width: max-content;
      min-width: 100%;
      border-collapse: collapse;
      margin: 0;
    }
    .md-body th, .md-body td {
      border: 1px solid var(--border);
      padding: 4px 9px;
      text-align: left;
      vertical-align: top;
      word-break: normal;
    }
    .md-body thead th {
      background: var(--panel-bg);
      color: var(--text);
      font-weight: 700;
    }
    .md-body tbody tr:nth-child(even) {
      background: color-mix(in srgb, var(--panel-bg) 55%, transparent);
    }
    .md-body .katex { color: inherit; }
    .md-body .katex-display {
      margin: 0.55em 0;
      overflow-x: auto;
      overflow-y: hidden;
      padding: 2px 0;
    }
    .md-body .math-fallback {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      background: var(--panel-bg);
      border: 1px solid var(--border);
      padding: 2px 6px;
      border-radius: 4px;
      color: var(--accent);
      word-break: break-word;
    }

    /* Header Collapsible Menu Dropdown */
    .menu-dropdown {
      position: relative;
      display: inline-block;
    }
    .menu-dropdown-content {
      display: none;
      position: absolute;
      right: 0;
      top: calc(100% + 4px);
      background: var(--panel-bg);
      border: 1px solid var(--border);
      border-radius: 8px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
      min-width: 220px;
      max-height: calc(100vh - 60px);
      max-height: calc(100dvh - 60px);
      overflow-y: auto;
      overflow-x: hidden;
      overscroll-behavior: contain;
      scrollbar-width: thin;
      z-index: 1000;
      padding: 6px;
      flex-direction: column;
      gap: 2px;
    }
    .menu-dropdown-content.show {
      display: flex;
    }
    .menu-dropdown-content > *,
    #menu-theme-list > * {
      flex-shrink: 0;
    }
    .menu-item-btn {
      width: 100%;
      flex-shrink: 0;
      text-align: left;
      background: transparent;
      border: none;
      color: var(--text);
      padding: 8px 12px;
      border-radius: 6px;
      font-size: 12.5px;
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      transition: background 0.15s;
    }
    .menu-item-btn:hover {
      background: var(--card-bg);
    }

    .welcome-topo-card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 8px 10px;
      display: flex;
      align-items: center;
      gap: 10px;
      cursor: pointer;
      transition: all 0.15s ease;
      width: 100%;
      text-align: left;
    }
    .welcome-topo-card:hover {
      border-color: var(--accent);
      background: var(--panel-bg);
    }
    .welcome-topo-card.active {
      border-color: var(--accent);
      background: rgba(88, 166, 255, 0.12);
      box-shadow: 0 0 0 1px var(--accent);
    }
    .engine-topo-btn {
      padding: 6px 8px;
      font-size: 11px;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 1px solid var(--border);
      background: var(--card-bg, #161b22);
      border-radius: 5px;
      cursor: pointer;
      color: var(--text);
      transition: all 0.15s;
    }
    .engine-topo-btn:hover {
      border-color: var(--accent);
      background: rgba(88, 166, 255, 0.08);
    }
    .engine-topo-btn.active {
      border-color: var(--accent);
      background: rgba(88, 166, 255, 0.18);
      color: var(--accent);
      font-weight: 600;
    }
    .menu-divider {
      height: 1px;
      background: var(--border);
      margin: 4px 0;
    }

    /* Three-Pane Collapsible Layout & Resizers */
    #workspace {
      flex: 1;
      display: flex;
      flex-direction: row;
      overflow: hidden;
      position: relative;
    }
    .pane {
      display: flex;
      flex-direction: column;
      height: 100%;
      overflow: hidden;
      position: relative;
      min-width: 0;
      transition: flex 0.15s ease, width 0.15s ease;
    }
    /* Left Pane: Files & CodeGraph */
    #files-pane {
      width: 236px;
      flex: 0 0 236px;
      border-right: 1px solid var(--border);
      background: var(--panel-bg);
    }
    #files-pane.collapsed {
      display: none !important;
    }
    /* Center Main Pane: AI Assistant & Terminal */
    #chat-pane {
      flex: 1 1 0;
      min-width: 0;
      background: var(--bg);
    }
    /* Right Pane: Diff & File Viewer */
    #diff-pane {
      width: 380px;
      flex: 0 0 380px;
      border-left: 1px solid var(--border);
      background: var(--panel-bg);
    }
    #diff-pane.collapsed {
      display: none !important;
    }
    .pane-resizer {
      width: 6px;
      margin-left: -3px;
      margin-right: -3px;
      background: transparent;
      cursor: col-resize;
      z-index: 25;
      position: relative;
      user-select: none;
      transition: background 0.15s ease;
    }
    .pane-resizer:hover, .pane-resizer.active {
      background: var(--accent);
    }
    .pane-toggle-btn {
      padding: 2px 8px !important;
      font-size: 11px !important;
      font-weight: 500;
      transition: all 0.15s ease;
    }
    .pane-toggle-btn.active {
      background: color-mix(in srgb, var(--accent) 18%, transparent) !important;
      border-color: var(--accent) !important;
      color: var(--accent) !important;
      font-weight: 600;
    }

    /* Compact segmented Modern/Raw toggle tucked inside pane header */
    .view-mode-seg {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 2px;
      border-radius: 7px;
      background: color-mix(in srgb, var(--bg) 75%, transparent);
      border: 1px solid var(--border);
    }
    .view-toggle-btn {
      background: transparent;
      border: 1px solid transparent;
      color: var(--text-dim);
      font-size: calc(10.5px * var(--font-scale));
      padding: 2px 7px;
      border-radius: 5px;
      cursor: pointer;
      font-weight: 500;
      transition: all 0.15s ease;
      white-space: nowrap;
    }
    .view-toggle-btn:hover {
      color: var(--text);
      background: color-mix(in srgb, var(--card-bg) 70%, transparent);
    }
    .view-toggle-btn.active {
      background: var(--card-bg);
      color: var(--accent);
      border-color: color-mix(in srgb, var(--accent) 30%, var(--border));
      font-weight: 600;
    }
    .chat-context-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      max-width: 170px;
      padding: 3px 9px;
      border-radius: 999px;
      font-size: calc(11px * var(--font-scale));
      font-weight: 550;
      color: var(--text-dim);
      background: color-mix(in srgb, var(--card-bg) 75%, transparent);
      border: 1px solid var(--border);
      cursor: pointer;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;
    }
    .chat-context-chip:hover {
      color: var(--text);
      border-color: var(--accent);
    }
    .chat-context-chip.chat-only {
      color: var(--accent);
      border-color: color-mix(in srgb, var(--accent) 42%, var(--border));
      background: color-mix(in srgb, var(--accent) 10%, transparent);
    }
    .pane-toggle-btn.chat-disabled {
      opacity: 0.48;
    }

    /* Modern Stream / Chat & Thinking Container */
    #modern-agent-view {
      position: absolute;
      top: 0; left: 0; right: 0; bottom: 0;
      display: flex;
      flex-direction: column;
      overflow-y: auto;
      padding: 14px 20px 24px;
      background: var(--bg);
    }
    #modern-agent-view.hidden-view {
      display: none !important;
    }
    .modern-empty-state {
      margin: auto;
      width: 100%;
      max-width: 560px;
      padding: 24px 16px;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 10px;
    }
    .modern-empty-mark {
      width: 40px;
      height: 40px;
      border-radius: 12px;
      display: grid;
      place-items: center;
      background: linear-gradient(145deg, color-mix(in srgb, var(--accent) 20%, transparent), color-mix(in srgb, var(--card-bg) 80%, transparent));
      border: 1px solid color-mix(in srgb, var(--accent) 30%, var(--border));
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
    }
    .modern-empty-mark svg {
      width: 22px;
      height: 22px;
    }
    .modern-empty-title {
      margin: 2px 0 0;
      font-size: calc(20px * var(--font-scale));
      font-weight: 680;
      letter-spacing: -0.02em;
      color: var(--text);
    }
    .modern-empty-sub {
      margin: 0;
      font-size: calc(12.5px * var(--font-scale));
      color: var(--text-dim);
      max-width: 440px;
      line-height: 1.45;
    }
    .modern-empty-suggestions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 7px;
      margin-top: 6px;
    }
    .modern-suggest-chip {
      padding: 6px 12px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--card-bg) 75%, transparent);
      border: 1px solid var(--border);
      color: var(--text-dim);
      font-size: calc(11.5px * var(--font-scale));
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .modern-suggest-chip:hover {
      color: var(--text);
      border-color: var(--accent);
      background: color-mix(in srgb, var(--accent) 10%, var(--card-bg));
    }
    .thinking-container {
      margin: 6px 12px;
      background: color-mix(in srgb, var(--card-bg) 60%, transparent);
      border: 1px solid color-mix(in srgb, var(--accent) 35%, var(--border));
      border-radius: 8px;
      overflow: hidden;
      transition: all 0.2s ease;
    }
    .thinking-header {
      padding: 6px 12px;
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      user-select: none;
      background: color-mix(in srgb, var(--panel-bg) 70%, transparent);
      font-size: calc(11.5px * var(--font-scale));
      color: var(--text-dim);
    }
    .thinking-header:hover {
      background: var(--card-bg);
      color: var(--text);
    }
    .thinking-pulse {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      animation: brainPulse 2s infinite ease-in-out;
    }
    @keyframes brainPulse {
      0%, 100% { transform: scale(1); opacity: 0.8; }
      50% { transform: scale(1.2); opacity: 1; }
    }
    .thinking-title {
      font-weight: 600;
      color: var(--accent);
      flex: 1;
    }
    .thinking-badge {
      background: color-mix(in srgb, var(--accent) 15%, transparent);
      color: var(--accent);
      border: 1px solid color-mix(in srgb, var(--accent) 30%, transparent);
      padding: 1px 6px;
      border-radius: 10px;
      font-size: 10px;
      font-family: ui-monospace, monospace;
    }
    .thinking-chevron {
      transition: transform 0.2s ease;
      font-size: 10px;
    }
    .thinking-chevron.collapsed {
      transform: rotate(-90deg);
    }
    .thinking-body {
      padding: 8px 12px;
      font-family: ui-monospace, SFMono-Regular, "Fira Code", monospace;
      font-size: calc(11.5px * var(--font-scale));
      line-height: 1.5;
      color: var(--text-dim);
      border-top: 1px solid color-mix(in srgb, var(--border) 60%, transparent);
      max-height: 220px;
      overflow-y: auto;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .thinking-body.collapsed {
      display: none;
    }

    #modern-chat-stream {
      display: flex;
      flex-direction: column;
      gap: 14px;
      width: 100%;
      max-width: min(980px, 100%);
      margin: 0 auto;
      padding: 2px 0 8px;
      min-width: 0;
    }
    .chat-bubble {
      margin: 0;
      padding: 10px 14px;
      border-radius: 12px;
      font-size: calc(14px * var(--font-scale));
      line-height: 1.62;
      min-width: 0;
    }
    .chat-bubble.user {
      align-self: flex-end;
      max-width: min(82%, 720px);
      background: color-mix(in srgb, var(--card-bg) 95%, transparent);
      border: 1px solid color-mix(in srgb, var(--accent) 26%, var(--border));
      border-left: 3px solid var(--accent);
      border-radius: 14px 14px 4px 14px;
      padding: 9px 14px;
    }
    .chat-bubble.assistant {
      width: 100%;
      max-width: 100%;
      background: transparent;
      border: 1px solid transparent;
      border-radius: 10px;
      padding: 4px 2px;
      margin: 0;
    }
    @media (min-width: 769px) and (max-width: 990px) {
      .chat-bubble {
        font-size: calc(13.5px * var(--font-scale));
        padding: 8px 12px;
      }
      #modern-chat-stream { gap: 10px; }
    }
    .chat-bubble-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 6px;
      font-size: 11px;
      color: var(--text-dim);
      font-weight: 600;
    }
    .chat-bubble-content {
      white-space: normal;
      overflow-wrap: anywhere;
      word-break: normal;
      min-width: 0;
    }
    .chat-bubble.user .chat-bubble-content {
      white-space: pre-wrap;
    }
    .tool-card {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      margin: 3px 12px;
      border-radius: 6px;
      background: color-mix(in srgb, var(--card-bg) 90%, transparent);
      border: 1px solid var(--border);
      font-family: ui-monospace, monospace;
      font-size: calc(11px * var(--font-scale));
    }
    .tool-card.running {
      border-color: var(--accent);
      color: var(--accent);
    }
    .tool-card.done {
      border-color: var(--green);
      color: var(--green);
    }
    .tool-call-card {
      margin: 4px 12px;
      border: 1px solid color-mix(in srgb, var(--border) 80%, transparent);
      border-radius: 6px;
      background: color-mix(in srgb, var(--panel-bg) 72%, transparent);
      color: var(--text-dim);
      font-size: calc(11px * var(--font-scale));
      overflow: hidden;
    }
    .tool-call-card > summary {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 4px 9px;
      cursor: pointer;
      list-style: none;
      user-select: none;
      font-family: ui-monospace, monospace;
    }
    .tool-call-card > summary::-webkit-details-marker { display: none; }
    .tool-call-card > summary::before {
      content: '▸';
      flex-shrink: 0;
      transition: transform 0.15s;
    }
    .tool-call-card[open] > summary::before { transform: rotate(90deg); }
    .tool-call-card .tool-status { flex-shrink: 0; }
    .tool-call-card .tool-status.ok { color: var(--green); }
    .tool-call-card .tool-status.error { color: #f85149; }
    .tool-call-card .tool-name { color: var(--text); font-weight: 600; flex-shrink: 0; }
    .tool-call-card .tool-args {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .tool-call-card .tool-body {
      border-top: 1px solid color-mix(in srgb, var(--border) 60%, transparent);
      padding: 6px 9px;
    }
    .tool-call-card .tool-result {
      margin: 0;
      max-height: 220px;
      overflow: auto;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      color: var(--text-dim);
    }
    .tool-call-card.error { border-color: color-mix(in srgb, #f85149 45%, var(--border)); }
    .scroll-bottom-pill {
      position: absolute;
      bottom: 14px;
      right: 20px;
      background: var(--card-bg);
      border: 1px solid var(--accent);
      color: var(--accent);
      padding: 4px 12px;
      border-radius: 16px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      box-shadow: 0 4px 14px rgba(0,0,0,0.5);
      display: none;
      align-items: center;
      gap: 4px;
      z-index: 30;
      transition: all 0.2s;
    }
    .scroll-bottom-pill:hover {
      background: var(--accent);
      color: #fff;
    }

    /* Mobile Responsive Dock & Media Queries */
    #mobile-dock {
      display: none;
      background: var(--panel-bg);
      border-top: 1px solid var(--border);
      height: 48px;
      flex-shrink: 0;
      align-items: center;
      justify-content: space-around;
      padding: 0 4px;
      z-index: 100;
    }
    .mobile-dock-btn {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      background: transparent;
      border: none;
      color: var(--text-dim);
      font-size: 10px;
      cursor: pointer;
      padding: 4px 0;
      border-radius: 4px;
      transition: all 0.15s;
    }
    .mobile-dock-btn.active {
      color: var(--accent);
      font-weight: 700;
      background: color-mix(in srgb, var(--accent) 12%, transparent);
    }

    @media (max-width: 768px) {
      /* Mobile Root & Body Lock */
      html, body {
        height: 100% !important;
        height: 100dvh !important;
        overflow: hidden !important;
        position: fixed !important;
        width: 100% !important;
      }

      /* Compact 1-Line Header (42px) */
      header {
        height: 42px !important;
        min-height: 42px !important;
        max-height: 42px !important;
        padding: 0 10px !important;
        flex-direction: row !important;
        align-items: center !important;
        justify-content: space-between !important;
        flex-shrink: 0 !important;
        overflow: visible !important;
        position: relative !important;
        z-index: 1500 !important;
      }
      header > div:first-child {
        width: 100% !important;
        gap: 6px !important;
        display: flex !important;
        justify-content: space-between !important;
        align-items: center !important;
        overflow: visible !important;
      }
      .logo-container {
        font-size: 13.5px !important;
        font-weight: 700 !important;
        white-space: nowrap !important;
        overflow: hidden !important;
        text-overflow: ellipsis !important;
        flex: 1 !important;
        min-width: 0 !important;
        gap: 4px !important;
      }
      .logo-badge, .version-badge, .update-badge, #logo-model-sub,
      #session-ledger, #kill-server-btn {
        display: none !important;
      }
      /* Keep the savings figure reachable on phones; the popover becomes a
         fixed sheet so the breakdown is still available. */
      #metrics-pill {
        max-width: 124px;
      }
      #metrics-pill #token-savings {
        overflow: hidden;
        text-overflow: ellipsis;
      }
      #savings-popover {
        position: fixed !important;
        left: 8px !important;
        right: 8px !important;
        top: 52px !important;
        width: auto !important;
        max-height: calc(100vh - 72px);
        overflow-y: auto;
      }
      #header-engine-btn {
        max-width: 46vw !important;
        overflow: hidden !important;
      }
      #header-engine-model {
        max-width: 96px !important;
        display: inline-block !important;
        overflow: hidden !important;
        text-overflow: ellipsis !important;
      }
      @media (max-width: 560px) {
        #header-engine-model,
        #header-engine-sep {
          display: none !important;
        }
      }
      .menu-dropdown-content {
        max-height: calc(100vh - 56px);
        overflow-y: auto;
      }
      #header-engine-dropdown {
        min-width: 0 !important;
        width: min(340px, calc(100vw - 16px)) !important;
      }
      .controls {
        gap: 6px !important;
        flex-shrink: 0 !important;
        display: flex !important;
        align-items: center !important;
        position: relative !important;
        overflow: visible !important;
      }
      .controls .btn {
        padding: 4px 9px !important;
        font-size: 11.5px !important;
        height: 30px !important;
        display: inline-flex !important;
        align-items: center !important;
        gap: 4px !important;
        cursor: pointer !important;
        user-select: none !important;
        -webkit-tap-highlight-color: transparent !important;
      }

      /* Header Dropdown Menus on Mobile */
      .menu-dropdown {
        position: relative !important;
      }
      .menu-dropdown-content {
        position: fixed !important;
        top: 46px !important;
        right: 8px !important;
        left: auto !important;
        max-width: calc(100vw - 16px) !important;
        min-width: 240px !important;
        max-height: calc(100dvh - 60px) !important;
        overflow-y: auto !important;
        -webkit-overflow-scrolling: touch !important;
        z-index: 5000 !important;
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.75) !important;
        border: 1px solid var(--border) !important;
        background: var(--card-bg, #161b22) !important;
        border-radius: 8px !important;
        padding: 6px !important;
      }
      .menu-dropdown-content.show {
        display: flex !important;
        flex-direction: column !important;
      }
      .menu-item-btn {
        padding: 9px 12px !important;
        font-size: 12px !important;
        border-radius: 6px !important;
        display: flex !important;
        align-items: center !important;
        gap: 8px !important;
        cursor: pointer !important;
        color: var(--text) !important;
        background: transparent !important;
        border: none !important;
        width: 100% !important;
        text-align: left !important;
        -webkit-tap-highlight-color: transparent !important;
      }
      .menu-item-btn:active {
        background: rgba(255, 255, 255, 0.1) !important;
      }
      .menu-divider {
        height: 1px !important;
        background: var(--border) !important;
        margin: 4px 0 !important;
      }

      /* Workspace Layout: Absolute Full-Screen Pane Architecture */
      #workspace {
        flex: 1 1 0 !important;
        height: auto !important;
        min-height: 0 !important;
        width: 100% !important;
        position: relative !important;
        overflow: hidden !important;
      }
      .pane-resizer {
        display: none !important;
      }
      #files-pane, #chat-pane, #diff-pane {
        position: absolute !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        bottom: 0 !important;
        width: 100% !important;
        height: 100% !important;
        min-width: 100% !important;
        max-width: 100% !important;
        flex: none !important;
        border: none !important;
      }
      .pane.mobile-hidden {
        display: none !important;
      }

      /* Chat Pane Header: Compact Clean Status Bar */
      #chat-pane .pane-header {
        height: 36px !important;
        min-height: 36px !important;
        padding: 0 10px !important;
        display: flex !important;
        justify-content: space-between !important;
        align-items: center !important;
        flex-shrink: 0 !important;
      }
      #chat-pane .pane-tabs,
      #toggle-files-btn,
      #toggle-diff-btn,
      .view-mode-toggle-bar {
        display: none !important;
      }
      .mobile-chat-title {
        display: block !important;
        font-size: 12px !important;
        font-weight: 600 !important;
        color: var(--accent) !important;
      }
      .desktop-label {
        display: none !important;
      }
      .mobile-label {
        display: inline !important;
      }

      /* Turn Chips on Mobile */
      #turn-chips {
        padding: 2px 8px !important;
        min-height: 26px !important;
        max-height: 26px !important;
        font-size: 10.5px !important;
        border-bottom: 1px solid var(--border) !important;
        flex-shrink: 0 !important;
        overflow-x: auto !important;
      }
      .turn-chip {
        padding: 1px 7px !important;
        font-size: 10px !important;
      }

      /* Modern Stream & Chat Bubbles on Mobile */
      #modern-agent-view {
        padding: 6px 0 !important;
        -webkit-overflow-scrolling: touch !important;
      }
      .chat-bubble {
        margin: 4px 8px !important;
        padding: 8px 12px !important;
        font-size: calc(14px * var(--font-scale)) !important;
        border-radius: 8px !important;
        max-width: none !important;
      }
      .thinking-container {
        margin: 4px 8px !important;
        border-radius: 8px !important;
      }
      .thinking-header {
        padding: 6px 10px !important;
        font-size: 11px !important;
      }
      .thinking-body {
        padding: 6px 10px !important;
        font-size: 11px !important;
        max-height: 180px !important;
      }
      .tool-card {
        margin: 2px 8px !important;
        padding: 3px 8px !important;
        font-size: 11px !important;
      }
      .tool-call-card {
        margin: 4px 8px !important;
        font-size: calc(11px * var(--font-scale)) !important;
      }

      /* Mobile composer: auto-growing full-width field + touch action bar */
      .quick-input-container {
        padding: 8px 10px max(8px, env(safe-area-inset-bottom)) !important;
        gap: 6px !important;
        flex-shrink: 0 !important;
        background: var(--panel-bg) !important;
        border-top: 1px solid var(--border) !important;
      }
      .quick-input {
        min-height: 44px !important;
        max-height: 35dvh !important;
        padding: 10px 12px !important;
        font-size: 16px !important; /* >=16px prevents iOS focus zoom */
        line-height: 1.4 !important;
        border-radius: 10px !important;
      }
      .composer-hint {
        display: none !important;
      }
      .composer-bar {
        gap: 8px !important;
      }
      .composer-icon-btn {
        width: 44px !important;
        height: 44px !important;
      }
      .composer-send-btn {
        margin-left: auto !important;
        min-height: 44px !important;
        min-width: 44px !important;
        padding: 0 16px !important;
        font-size: 14px !important;
      }
      /* Keep the mobile header on one line: efficiency lives in the Menu. */
      #efficiency-btn {
        display: none !important;
      }
      /* Hide Desktop Status Bar on Mobile */
      .status-bar {
        display: none !important;
      }

      /* Sleek Bottom Dock Navigation */
      #mobile-dock {
        display: flex !important;
        height: 52px !important;
        min-height: 52px !important;
        padding: 0 4px !important;
        padding-bottom: max(4px, env(safe-area-inset-bottom)) !important;
        background: var(--panel-bg) !important;
        border-top: 1px solid var(--border) !important;
        flex-shrink: 0 !important;
        z-index: 100 !important;
      }
      .mobile-dock-btn {
        flex: 1 !important;
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 2px !important;
        background: transparent !important;
        border: none !important;
        color: var(--text-dim) !important;
        font-size: 10px !important;
        cursor: pointer !important;
        padding: 4px 0 !important;
        border-radius: 6px !important;
      }
      .mobile-dock-btn.active {
        color: var(--accent) !important;
        font-weight: 700 !important;
        background: color-mix(in srgb, var(--accent) 14%, transparent) !important;
      }
      .mobile-dock-btn span:first-child {
        font-size: 16px !important;
      }

      /* Modals on Mobile */
      .modal-overlay {
        z-index: 6000 !important;
      }
      .modal-dialog {
        width: 95vw !important;
        max-width: 95vw !important;
        max-height: 85vh !important;
        border-radius: 12px !important;
      }
      .modal-title-bar {
        padding: 10px 14px !important;
        font-size: 13px !important;
      }
      .modal-body {
        padding: 12px !important;
      }
    }

    @media (min-width: 769px) {
      .pane.mobile-hidden {
        display: flex !important;
      }
    }
    .pane-header {
      background: color-mix(in srgb, var(--panel-bg) 94%, transparent);
      border-bottom: 1px solid var(--border);
      padding: 0 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      height: 36px;
      gap: 8px;
    }
    .pane-tabs {
      display: flex;
      gap: 4px;
    }
    .tab-btn {
      background: transparent;
      border: 1px solid transparent;
      color: var(--text-dim);
      padding: 5px 12px;
      font-size: calc(12.5px * var(--font-scale));
      font-weight: 500;
      cursor: pointer;
      border-radius: 4px;
      transition: all 0.2s;
    }
    .tab-btn.active {
      background: var(--card-bg);
      color: var(--text);
      border-color: var(--border);
      font-weight: 600;
    }
    .turn-chips {
      display: none;
      gap: 6px;
      overflow-x: auto;
      padding: 4px 12px;
      background: var(--panel-bg);
      border-bottom: 1px solid var(--border);
      font-size: calc(11px * var(--font-scale));
      align-items: center;
    }
    .turn-chips.visible {
      display: flex;
    }
    .turn-chip {
      background: var(--card-bg);
      border: 1px solid var(--border);
      padding: 2px 9px;
      border-radius: 12px;
      white-space: nowrap;
      cursor: pointer;
      color: var(--text-dim);
    }
    .turn-chip:hover {
      border-color: var(--accent);
      color: var(--text);
    }

    /* Terminal Container */
    #terminal-container {
      flex: 1;
      position: relative;
      background: var(--bg);
      overflow: hidden;
    }
    .terminal-view {
      position: absolute;
      top: 0; left: 0; right: 0; bottom: 0;
      padding: 4px 6px;
      display: none;
    }
    .terminal-view.active { display: block; }
    .xterm { height: 100%; }

    /* Browser pane (agent CDP screenshot mirror) */
    #browser-view {
      display: none;
      flex-direction: column;
      padding: 0;
      background: var(--bg);
    }
    #browser-view.active { display: flex; }
    .browser-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      padding: 6px 10px;
      background: var(--panel-bg);
      border-bottom: 1px solid var(--border);
    }
    .browser-toolbar-meta {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .browser-toolbar-actions { display: flex; gap: 4px; }
    .browser-badge {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.04em;
      padding: 2px 7px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--card-bg) 70%, transparent);
      border: 1px solid var(--border);
      color: var(--text-dim);
    }
    .browser-badge.live {
      color: var(--green);
      border-color: color-mix(in srgb, var(--green) 45%, var(--border));
    }
    .browser-badge.error {
      color: #f85149;
      border-color: color-mix(in srgb, #f85149 45%, var(--border));
    }
    #browser-status-text {
      font-size: 11px;
      color: var(--text-dim);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .browser-page-row {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      padding: 4px 10px;
      border-bottom: 1px solid var(--border);
      background: color-mix(in srgb, var(--panel-bg) 65%, transparent);
    }
    #browser-page-title {
      font-size: 11.5px;
      font-weight: 600;
      color: var(--text);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 40%;
    }
    #browser-page-url {
      flex: 1;
      min-width: 0;
      font-size: 10.5px;
      color: var(--text);
      font-family: ui-monospace, monospace;
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 4px;
      padding: 3px 7px;
    }
    #browser-page-url:focus {
      outline: none;
      border-color: var(--accent);
    }
    #browser-frame-wrap {
      position: relative;
      flex: 1;
      min-height: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: auto;
      background: #0b0f14;
    }
    #browser-frame-img {
      display: none;
      max-width: 100%;
      max-height: 100%;
      width: auto;
      height: auto;
      object-fit: contain;
    }
    #browser-empty-state {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 20px;
      text-align: center;
      color: var(--text-dim);
      font-size: 11.5px;
      line-height: 1.5;
    }
    #browser-empty-state code {
      color: var(--cyan);
      background: color-mix(in srgb, var(--card-bg) 80%, transparent);
      border: 1px solid var(--border);
      border-radius: 4px;
      padding: 1px 5px;
    }
    .browser-footer {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      padding: 3px 10px;
      font-size: 10px;
      color: var(--text-dim);
      border-top: 1px solid var(--border);
      background: var(--panel-bg);
    }

    /* Prompt composer: clean floating card aligned with chat measure */
    .quick-input-container {
      background: color-mix(in srgb, var(--bg) 96%, var(--panel-bg));
      border-top: 1px solid color-mix(in srgb, var(--border) 70%, transparent);
      padding: 8px 20px max(10px, env(safe-area-inset-bottom));
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
    .quick-input-inner {
      width: 100%;
      max-width: min(980px, 100%);
      background: var(--panel-bg);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 8px 10px 7px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      box-shadow: 0 4px 18px rgba(0, 0, 0, 0.18);
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .quick-input-inner:focus-within {
      border-color: color-mix(in srgb, var(--accent) 65%, var(--border));
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 16%, transparent), 0 6px 22px rgba(0, 0, 0, 0.22);
    }
    .quick-input {
      width: 100%;
      min-width: 0;
      background: transparent;
      border: none;
      color: var(--text);
      padding: 2px 4px;
      border-radius: 6px;
      font-size: calc(13.5px * var(--font-scale));
      font-family: inherit;
      line-height: 1.48;
      min-height: 36px;
      max-height: min(220px, 35dvh);
      resize: none;
      overflow-y: auto;
      outline: none;
      box-sizing: border-box;
    }
    .quick-input:focus {
      outline: none;
      box-shadow: none;
    }
    .composer-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .composer-hint {
      flex: 1 1 auto;
      min-width: 0;
      font-size: 11px;
      color: var(--text-dim);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .composer-icon-btn,
    .composer-send-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-height: 38px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--card-bg);
      color: var(--text);
      font-family: inherit;
      font-size: calc(12px * var(--font-scale));
      cursor: pointer;
      flex-shrink: 0;
      -webkit-tap-highlight-color: transparent;
    }
    .composer-icon-btn {
      width: 40px;
      height: 40px;
      padding: 0;
    }
    .composer-send-btn {
      padding: 0 16px;
      min-height: 40px;
      font-weight: 700;
      background: var(--accent);
      border-color: var(--accent);
      color: var(--accent-ink, #042f2e);
      letter-spacing: 0.01em;
    }
    .composer-icon-btn svg,
    .composer-send-btn svg {
      width: 18px;
      height: 18px;
      display: block;
    }
    .composer-stop-btn {
      background: #3d1418;
      border-color: #f8514988;
      color: #ff7b72;
    }
    .composer-icon-btn:hover,
    .composer-send-btn:hover { filter: brightness(1.08); }
    .composer-icon-btn:focus-visible,
    .composer-send-btn:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 1px;
    }
    .attachment-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      max-height: 120px;
      overflow-y: auto;
    }
    .attachment-chips:empty { display: none; }
    .attachment-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      max-width: 100%;
      padding: 4px 7px;
      border: 1px solid var(--border);
      border-radius: 7px;
      background: var(--bg-card);
      color: var(--text);
      font-size: 11px;
      line-height: 1.2;
    }
    .attachment-chip.error {
      border-color: #f8514988;
      color: #ff7b72;
    }
    .attachment-chip img {
      width: 26px;
      height: 26px;
      object-fit: cover;
      border-radius: 4px;
      flex: 0 0 auto;
    }
    .attachment-chip-name {
      max-width: 170px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-weight: 600;
    }
    .attachment-chip-status {
      color: var(--text-dim);
      font-size: 10px;
      white-space: nowrap;
    }
    .attachment-chip-remove {
      border: none;
      background: transparent;
      color: var(--text-dim);
      cursor: pointer;
      padding: 0 1px;
      font-size: 14px;
      line-height: 1;
    }
    .attachment-chip-remove:hover { color: #ff7b72; }
    #attach-btn {
      padding: 0;
    }
    .quick-input-container.drag-over {
      outline: 2px dashed var(--accent);
      outline-offset: -3px;
    }
    @media (max-width: 520px) {
      .attachment-chip-name { max-width: 110px; }
      .attachment-chip-status { display: none; }
    }
    .btn-stop {
      background: #3d1418;
      border-color: #f8514988;
      color: #ff7b72;
      font-weight: 600;
      white-space: nowrap;
    }
    .btn-stop:hover { background: #f8514933; border-color: #f85149; }
    .btn-kill {
      background: #3d1418;
      border-color: #f8514988;
      color: #ff7b72;
      font-weight: 600;
      white-space: nowrap;
    }
    .btn-kill:hover { background: #f8514933; border-color: #f85149; }
    .btn-kill:disabled { opacity: 0.6; cursor: not-allowed; }
    .kill-warning {
      color: var(--yellow);
      font-size: calc(12px * var(--font-scale));
      line-height: 1.5;
    }

    /* Right Pane Views */
    .right-view {
      flex: 1;
      display: none;
      flex-direction: column;
      height: 100%;
      min-height: 0;
      overflow: hidden;
    }
    .right-view.active { display: flex; }

    /* Search Boxes */
    .search-box {
      padding: 8px 12px;
      border-bottom: 1px solid var(--border);
      background: var(--panel-bg);
      flex-shrink: 0;
    }
    .search-input {
      width: 100%;
      background: var(--bg);
      border: 1px solid var(--border);
      color: var(--text);
      padding: 6px 10px;
      border-radius: 4px;
      font-size: calc(12.5px * var(--font-scale));
      outline: none;
    }
    .search-input:focus { border-color: var(--accent); }

    /* File Explorer */
    .file-explorer-container {
      flex: 1;
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
      overflow: hidden;
    }
    .file-tree {
      flex: 1;
      overflow-y: auto;
      overflow-x: hidden;
      min-height: 0;
      padding: 6px 12px;
      font-family: monospace;
      font-size: calc(12.5px * var(--font-scale));
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .tree-node {
      padding: 4px 6px;
      border-radius: 4px;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 6px;
      user-select: none;
      flex-shrink: 0;
    }
    .tree-node:hover { background: var(--card-bg); }
    .tree-node.selected { background: #1f6feb33; color: var(--accent); }

    /* Code & Diff Viewer */
    .code-viewer-container {
      flex: 1;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      height: 100%;
      min-height: 0;
      background: var(--bg);
    }
    .code-header {
      padding: 6px 12px;
      background: var(--panel-bg);
      border-bottom: 1px solid var(--border);
      font-size: calc(12.5px * var(--font-scale));
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-shrink: 0;
    }
    .code-content {
      flex: 1;
      overflow: auto;
      min-height: 0;
      padding: 12px;
      font-family: "Consolas", "Fira Code", monospace;
      font-size: calc(13px * var(--font-scale));
      line-height: 1.55;
      white-space: pre;
      color: var(--text);
    }

    /* CodeGraph Tab */
    .graph-stats-bar {
      padding: 8px 12px;
      background: var(--panel-bg);
      border-bottom: 1px solid var(--border);
      display: flex;
      gap: 12px;
      font-size: calc(11.5px * var(--font-scale));
      color: var(--text-dim);
      flex-wrap: wrap;
      flex-shrink: 0;
    }
    .graph-stat-pill {
      background: var(--card-bg);
      padding: 2px 6px;
      border-radius: 4px;
      border: 1px solid var(--border);
    }
    .graph-symbols-list {
      flex: 1;
      overflow-y: auto;
      overflow-x: hidden;
      min-height: 0;
      padding: 8px 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .symbol-card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 8px 10px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      transition: border-color 0.2s;
    }
    .symbol-card:hover { border-color: var(--accent); }
    .symbol-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .symbol-kind {
      font-size: calc(10.5px * var(--font-scale));
      font-weight: 700;
      text-transform: uppercase;
      padding: 1px 5px;
      border-radius: 3px;
      background: #1f6feb33;
      color: var(--accent);
    }
    .symbol-sig {
      font-family: monospace;
      font-size: calc(12.5px * var(--font-scale));
      color: var(--green);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .symbol-loc {
      font-size: calc(11.5px * var(--font-scale));
      color: var(--text-dim);
    }

    /* Modals (Model Picker & Account Login) */
    .modal-overlay {
      display: none;
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0, 0, 0, 0.7);
      backdrop-filter: blur(2px);
      z-index: 1000;
      align-items: center;
      justify-content: center;
    }
    #account-modal, #welcome-modal, #model-modal, #gguf-manager-modal {
      z-index: 2000;
    }
    #question-modal, #approval-modal {
      z-index: 3000;
    }
    #kill-server-modal {
      z-index: 3500;
    }
    .modal-overlay.open { display: flex; }
    .modal-dialog {
      background: var(--panel-bg);
      border: 1px solid var(--border);
      border-radius: 8px;
      width: 680px;
      max-width: 92vw;
      max-height: 85vh;
      box-shadow: 0 12px 32px rgba(0,0,0,0.8);
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .modal-title-bar {
      padding: 12px 16px;
      border-bottom: 1px solid var(--border);
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 14px;
      font-weight: 600;
    }
    .modal-tabs {
      display: flex;
      background: var(--panel-bg);
      border-bottom: 1px solid var(--border);
      padding: 6px 12px;
      gap: 6px;
    }
    .modal-tab-btn {
      background: transparent;
      border: 1px solid transparent;
      color: var(--text-dim);
      padding: 4px 12px;
      font-size: 12px;
      border-radius: 4px;
      cursor: pointer;
    }
    .modal-tab-btn.active {
      background: var(--card-bg);
      color: var(--text);
      border-color: var(--border);
      font-weight: 600;
    }
    .modal-body {
      padding: 16px;
      overflow-y: auto;
      max-height: 60vh;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .modal-item-card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 10px 12px;
      cursor: pointer;
      display: flex;
      justify-content: space-between;
      align-items: center;
      transition: all 0.2s;
    }
    .modal-item-card:hover {
      border-color: var(--accent);
      background: var(--panel-bg);
    }
    .modal-item-card.active {
      border-color: var(--green);
      background: #23863611;
    }
    .provider-row {
      display: flex;
      flex-direction: column;
      gap: 6px;
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 12px;
    }
    .input-field {
      width: 100%;
      background: var(--bg);
      border: 1px solid var(--border);
      color: var(--text);
      padding: 6px 10px;
      border-radius: 4px;
      font-size: 12px;
      outline: none;
    }
    .input-field:focus { border-color: var(--accent); }

    /* Status Bar */
    .status-bar {
      background: var(--panel-bg);
      border-top: 1px solid var(--border);
      padding: 2px 14px;
      font-size: 10.5px;
      color: var(--text-dim);
      display: flex;
      justify-content: space-between;
      align-items: center;
      height: 24px;
      font-variant-numeric: tabular-nums;
    }
    .status-left {
      display: flex;
      gap: 16px;
      align-items: center;
    }
    .dot {
      display: inline-block;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--green);
      margin-right: 4px;
    }
    .busy-indicator {
      color: var(--accent);
      font-weight: 600;
      animation: busyPulse 1.2s ease-in-out infinite;
    }
    @keyframes busyPulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.45; }
    }
    @media (prefers-reduced-motion: reduce) {
      .busy-indicator { animation: none; }
    }

    /* ── v0.9.0: theme-aware roles, workflow activity, CRT colourways ── */
    :root,
    [data-theme="mugil-teal"] {
      --role-user: #60a5fa;
      --role-coder: #5eead4;
      --role-critic: #a78bfa;
      --role-single: #5eead4;
      --role-waiting: #2dd4bf;
      --activity-accent: var(--role-single);
    }
    [data-theme="github-dark"] { --role-user: #79c0ff; --role-coder: #2dd4bf; --role-critic: #d2a8ff; --role-single: #58a6ff; --role-waiting: #d29922; --accent-ink: #0b1220; }
    [data-theme="nord"] { --role-user: #88c0d0; --role-coder: #a3be8c; --role-critic: #b48ead; --role-single: #88c0d0; --role-waiting: #ebcb8b; --accent-ink: #2e3440; }
    [data-theme="oled"] { --role-user: #60a5fa; --role-coder: #2dd4bf; --role-critic: #c084fc; --role-single: #38bdf8; --role-waiting: #eab308; --accent-ink: #041521; }
    [data-theme="dracula"] { --role-user: #8be9fd; --role-coder: #50fa7b; --role-critic: #ff79c6; --role-single: #bd93f9; --role-waiting: #f1fa8c; --accent-ink: #1e1f29; }
    [data-theme="cyberpunk"] { --role-user: #38bdf8; --role-coder: #05ffa1; --role-critic: #f0abfc; --role-single: #ff007f; --role-waiting: #facc15; --accent-ink: #ffffff; }
    [data-theme="day"] { --role-user: #0550ae; --role-coder: #0f766e; --role-critic: #7e22ce; --role-single: #0969da; --role-waiting: #9a6700; --accent-ink: #ffffff; }
    [data-theme="crt"], [data-theme="crt-green"] { --role-user: #7df9ff; --role-coder: #33ff33; --role-critic: #ffd166; --role-single: #33ff33; --role-waiting: #ffd166; }
    [data-theme="crt-amber"] { --role-user: #7dd3fc; --role-coder: #ffb000; --role-critic: #ff8fab; --role-single: #ffb000; --role-waiting: #ffe066; }
    [data-theme="crt-cyan"] { --role-user: #fde68a; --role-coder: #67e8f9; --role-critic: #c4b5fd; --role-single: #67e8f9; --role-waiting: #fde68a; }
    [data-theme="crt-white"] { --role-user: #e5e7eb; --role-coder: #ffffff; --role-critic: #c4c4c4; --role-single: #f5f5f5; --role-waiting: #f5f5f5; }

    .chat-bubble.user {
      border-left: 3px solid var(--role-user) !important;
      background: color-mix(in srgb, var(--role-user) 9%, var(--panel-bg)) !important;
    }
    .chat-bubble.user .chat-bubble-header { color: var(--role-user); }
    .chat-bubble.assistant.role-coder {
      border-left: 3px solid var(--role-coder);
      background: color-mix(in srgb, var(--role-coder) 7%, var(--panel-bg));
    }
    .chat-bubble.assistant.role-critic {
      border-left: 3px solid var(--role-critic);
      background: color-mix(in srgb, var(--role-critic) 7%, var(--panel-bg));
    }
    .chat-bubble.assistant:not(.role-coder):not(.role-critic) {
      border-left: 3px solid var(--role-single);
    }
    .chat-bubble.role-coder .chat-bubble-header { color: var(--role-coder); }
    .chat-bubble.role-critic .chat-bubble-header { color: var(--role-critic); }
    .chat-bubble.user .chat-bubble-header { color: var(--role-user); }
    .chat-bubble-header { gap: 8px; flex-wrap: wrap; }
    .chat-bubble-header .role-badge {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 1px 7px; border-radius: 999px; font-size: 10px; font-weight: 700;
      border: 1px solid currentColor; background: color-mix(in srgb, currentColor 12%, transparent);
    }
    .chat-bubble-header .model-chip { font-size: 10px; color: var(--text-dim); font-family: ui-monospace, monospace; overflow-wrap: anywhere; }
    .tool-call-card.role-coder { border-left: 3px solid var(--role-coder); }
    .tool-call-card.role-critic { border-left: 3px solid var(--role-critic); }
    [data-theme="crt-white"] .chat-bubble.assistant.role-critic { border-left-style: dashed; }
    [data-theme="crt-white"] .chat-bubble.assistant.role-coder { border-left-style: double; border-left-width: 5px; }
    [data-theme="crt-white"] .chat-bubble.user { outline: 1px dashed color-mix(in srgb, var(--role-user) 45%, transparent); outline-offset: -4px; }

    /* Active chat tab picks up the role currently working in the single pane. */
    #chat-pane[data-workflow-role="coder"] .pane-tabs .tab-btn.active { border-bottom-color: var(--role-coder); color: var(--role-coder); }
    #chat-pane[data-workflow-role="critic"] .pane-tabs .tab-btn.active { border-bottom-color: var(--role-critic); color: var(--role-critic); }
    #chat-pane[data-workflow-role="user"] .pane-tabs .tab-btn.active { border-bottom-color: var(--role-user); color: var(--role-user); }
    #chat-pane[data-workflow-role="coder"] .turn-chip.active, #chat-pane[data-workflow-role="coder"] .view-toggle-btn.active { border-color: var(--role-coder); color: var(--role-coder); }
    #chat-pane[data-workflow-role="critic"] .view-toggle-btn.active { border-color: var(--role-critic); color: var(--role-critic); }

    /* Prominent, pinned agent activity bar (not the tiny status-bar line). */
    .agent-activity-bar {
      display: none;
      align-items: center;
      gap: 12px;
      margin: 0 8px 6px;
      padding: 9px 12px;
      border: 1px solid color-mix(in srgb, var(--activity-accent) 55%, var(--border));
      border-left: 4px solid var(--activity-accent);
      border-radius: 10px;
      background: color-mix(in srgb, var(--activity-accent) 12%, var(--panel-bg));
      color: var(--text);
      box-shadow: 0 4px 18px color-mix(in srgb, var(--activity-accent) 18%, transparent);
      z-index: 6;
      flex: 0 0 auto;
    }
    .agent-activity-bar.visible { display: flex; }
    .agent-activity-bar[data-role="user"] { --activity-accent: var(--role-user); }
    .agent-activity-bar[data-role="coder"] { --activity-accent: var(--role-coder); }
    .agent-activity-bar[data-role="critic"] { --activity-accent: var(--role-critic); }
    .agent-activity-bar[data-role="single"] { --activity-accent: var(--role-single); }
    .agent-activity-bar[data-state="waiting"], .agent-activity-bar[data-state="paused"] { --activity-accent: var(--role-waiting); box-shadow: none; }
    .agent-activity-bar[data-state="error"] { --activity-accent: var(--red); box-shadow: none; }
    .activity-marker {
      width: 12px; height: 12px; border-radius: 50%; flex: 0 0 auto;
      background: var(--activity-accent);
      box-shadow: 0 0 0 4px color-mix(in srgb, var(--activity-accent) 22%, transparent);
      animation: activityPulse 1.25s ease-in-out infinite;
    }
    .agent-activity-bar[data-state="waiting"] .activity-marker,
    .agent-activity-bar[data-state="paused"] .activity-marker,
    .agent-activity-bar[data-state="error"] .activity-marker { animation: none; border-radius: 3px; transform: rotate(45deg); }
    @keyframes activityPulse { 0%,100% { transform: scale(0.82); opacity: 0.65; } 50% { transform: scale(1.08); opacity: 1; } }
    .activity-copy { min-width: 0; flex: 1 1 auto; display: flex; flex-direction: column; gap: 1px; }
    .activity-headline { font-size: 13px; font-weight: 800; letter-spacing: 0.01em; color: var(--activity-accent); }
    .activity-detail { font-size: 11px; color: var(--text-dim); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .activity-meta { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; font-size: 11px; }
    .activity-cycle { padding: 2px 8px; border: 1px solid color-mix(in srgb, var(--activity-accent) 50%, var(--border)); border-radius: 999px; color: var(--text); white-space: nowrap; }
    .activity-elapsed { font-family: ui-monospace, monospace; color: var(--text-dim); min-width: 34px; text-align: right; }
    .activity-stop { padding: 5px 11px; font-size: 11px; }

    /* Coder + Critic decision panel, shown only when paused at the review limit or unclear verdict. */
    #workflow-decision-panel {
      display: none; flex: 0 0 auto; margin: 0 8px 6px; padding: 12px 14px;
      border: 1px solid color-mix(in srgb, var(--role-waiting) 55%, var(--border));
      border-left: 4px solid var(--role-waiting); border-radius: 10px;
      background: color-mix(in srgb, var(--role-waiting) 10%, var(--panel-bg));
    }
    #workflow-decision-panel.visible { display: block; }
    .decision-title { font-weight: 800; font-size: 13px; color: var(--role-waiting); margin-bottom: 4px; }
    .decision-summary { font-size: 12px; color: var(--text); white-space: pre-wrap; line-height: 1.45; max-height: 120px; overflow: auto; margin-bottom: 8px; }
    .decision-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .decision-controls label { font-size: 11px; color: var(--text-dim); display: flex; align-items: center; gap: 6px; }
    .decision-controls input[type="range"] { width: 110px; accent-color: var(--role-waiting); }
    .decision-hint { font-size: 10.5px; color: var(--text-dim); margin-top: 6px; }
    .workflow-result-card {
      margin: 4px auto; max-width: 1100px; padding: 9px 12px; border-radius: 8px;
      border: 1px solid var(--border); border-left: 4px solid var(--role-single);
      background: color-mix(in srgb, var(--role-single) 8%, var(--panel-bg));
      font-size: 12px; color: var(--text);
    }
    .workflow-result-card.unresolved { border-left-color: var(--role-waiting); background: color-mix(in srgb, var(--role-waiting) 9%, var(--panel-bg)); }
    .workflow-result-card.failed { border-left-color: var(--red); }
    .workflow-result-title { font-weight: 800; margin-bottom: 2px; }
    .workflow-result-body { white-space: pre-wrap; color: var(--text-dim); line-height: 1.45; max-height: 140px; overflow: auto; }

    /* Setup modal workflow cards */
    .setup-workflow-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .workflow-choice { cursor: pointer; border: 1px solid var(--border); border-radius: 8px; padding: 9px 10px; background: color-mix(in srgb, var(--card-bg) 70%, transparent); }
    .workflow-choice.active { border-color: var(--accent); box-shadow: 0 0 0 1px color-mix(in srgb, var(--accent) 40%, transparent); }
    .workflow-choice strong { display: block; font-size: 12px; color: var(--text); }
    .workflow-choice span { display: block; font-size: 10.5px; color: var(--text-dim); margin-top: 2px; }
    #setup-dual-options { margin-top: 10px; padding-top: 10px; border-top: 1px dashed var(--border); }
    #setup-dual-options select { width: 100%; background: var(--bg); border: 1px solid var(--border); color: var(--text); padding: 6px 8px; border-radius: 6px; font-size: 12px; font-family: inherit; }
    .dual-select-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .dual-select-row label { font-size: 11px; color: var(--text-dim); display: block; margin-bottom: 3px; }
    .role-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 4px; }

    /* CRT colourways share one structural effect layer and take hue from tokens. */
    [data-theme="crt-green"] { color-scheme: dark; --bg:#070d07; --panel-bg:#030803; --card-bg:#0a130a; --border:#143514; --text:#33ff33; --text-dim:#1ea81e; --accent:#00ff66; --green:#33ff33; --magenta:#ffb000; --yellow:#ffd700; --red:#ff3333; --diff-add:#00ff6625; --diff-add-text:#33ff33; --diff-del:#ff333325; --diff-del-text:#ff5555; --crt-glow:51,255,51; }
    [data-theme="crt-amber"] { color-scheme: dark; --bg:#0d0903; --panel-bg:#080502; --card-bg:#171005; --border:#4a320b; --text:#ffb000; --text-dim:#d18f00; --accent:#ffd166; --green:#ffc857; --magenta:#ff8fab; --yellow:#ffe066; --red:#ff6b6b; --diff-add:#ffb00026; --diff-add-text:#ffc857; --diff-del:#ff6b6b26; --diff-del-text:#ff8f8f; --crt-glow:255,176,0; }
    [data-theme="crt-cyan"] { color-scheme: dark; --bg:#03101a; --panel-bg:#020a10; --card-bg:#071a26; --border:#12445a; --text:#67e8f9; --text-dim:#3bb6cc; --accent:#a5f3fc; --green:#67e8f9; --magenta:#c4b5fd; --yellow:#fde68a; --red:#fb7185; --diff-add:#67e8f926; --diff-add-text:#a5f3fc; --diff-del:#fb718526; --diff-del-text:#fda4af; --crt-glow:103,232,249; }
    [data-theme="crt-white"] { color-scheme: dark; --bg:#0b0b0b; --panel-bg:#050505; --card-bg:#151515; --border:#3f3f3f; --text:#f5f5f5; --text-dim:#b8b8b8; --accent:#ffffff; --green:#f5f5f5; --magenta:#d4d4d4; --yellow:#ffffff; --red:#ffb3b3; --diff-add:#ffffff20; --diff-add-text:#ffffff; --diff-del:#ffffff12; --diff-del-text:#d4d4d4; --crt-glow:245,245,245; }
    [data-theme^="crt-"] #workspace, [data-theme^="crt-"] .xterm, [data-theme^="crt-"] .chat-bubble-content {
      text-shadow: 0 0 5px rgba(var(--crt-glow), 0.4);
    }
    [data-theme^="crt-"] #terminal-pane, [data-theme^="crt-"] #agent-view { position: relative; }
    [data-theme^="crt-"] #terminal-pane::after, [data-theme^="crt-"] #agent-view::after {
      content: " "; display: block; position: absolute; inset: 0; pointer-events: none; opacity: 0.5; z-index: 10;
      background: linear-gradient(rgba(var(--crt-glow), 0) 50%, rgba(0, 0, 0, 0.24) 50%); background-size: 100% 4px;
    }
    [data-theme^="crt-"] .btn { border-color: color-mix(in srgb, var(--text-dim) 75%, var(--border)); color: var(--text); }
    [data-theme^="crt-"] .btn-primary { background: color-mix(in srgb, var(--accent) 15%, transparent) !important; border-color: var(--accent) !important; color: var(--accent) !important; box-shadow: 0 0 8px color-mix(in srgb, var(--accent) 30%, transparent); }
    [data-theme^="crt-"] .chat-bubble-header, [data-theme^="crt-"] .activity-headline { text-shadow: 0 0 6px currentColor; }
    @media (prefers-reduced-motion: reduce) {
      .activity-marker { animation: none !important; }
    }
    @media (prefers-contrast: more), (forced-colors: active) {
      .chat-bubble { border: 1px solid CanvasText !important; border-left-width: 5px !important; }
      .agent-activity-bar { border: 2px solid CanvasText; box-shadow: none; }
      .role-dot { forced-color-adjust: none; }
    }
    @media (max-width: 640px) {
      .activity-headline { font-size: 12.5px; }
      .activity-detail { max-width: 48vw; }
      .activity-cycle { display: none; }
      .agent-activity-bar { gap: 8px; padding: 8px 9px; margin: 0 4px 4px; }
      .activity-stop { padding: 5px 8px; }
      .setup-workflow-grid, .dual-select-row { grid-template-columns: 1fr; }
      #workflow-decision-panel { margin: 0 4px 4px; padding: 10px; }
    }
    /* Token-efficiency panel cards */
    @media (max-width: 1280px) {
      #efficiency-btn .eff-btn-label { display: none; }
      #efficiency-btn { padding: 4px 8px; }
    }
    .eff-card { background: var(--panel-bg); border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px; }
    .eff-label { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-dim); }
    .eff-value { font-size: 14px; font-weight: 700; color: var(--text); margin: 2px 0; font-variant-numeric: tabular-nums; }
    .eff-sub { font-size: 10.5px; color: var(--text-dim); line-height: 1.35; }
  </style>
</head>
<body>
  <header>
    <div style="display:flex; justify-content:space-between; align-items:center; width:100%; gap:10px;">
      <div class="logo-container" style="min-width:0; flex-shrink:1;">
        <span aria-label="MUGIL IDE" style="display:inline-flex; align-items:center; gap:7px;"><svg width="19" height="19" viewBox="0 0 100 100" aria-hidden="true" style="flex-shrink:0; border-radius:5px;"><defs><linearGradient id="hdrTop" x1="16%" y1="26%" x2="84%" y2="38%"><stop offset="0%" stop-color="#2DD4BF"/><stop offset="45%" stop-color="#86F7E8"/><stop offset="100%" stop-color="#5EEAD4"/></linearGradient><linearGradient id="hdrMid" x1="15%" y1="50%" x2="85%" y2="54%"><stop offset="0%" stop-color="#5EEAD4"/><stop offset="55%" stop-color="#2DD4BF"/><stop offset="100%" stop-color="#14B8A6"/></linearGradient><linearGradient id="hdrBot" x1="15%" y1="68%" x2="85%" y2="72%"><stop offset="0%" stop-color="#14B8A6"/><stop offset="55%" stop-color="#0E8FA3"/><stop offset="100%" stop-color="#0B637A"/></linearGradient></defs><rect width="100" height="100" rx="23" fill="#0A0E14"/><g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="8"><path d="M 21 36 C 32 36, 38 23, 51 23 C 64 23, 66 36, 78 33" stroke="url(#hdrTop)"/><path d="M 18 52 C 29 43, 39 43, 50 51.5 C 61 60, 71 59.5, 82 50" stroke="url(#hdrMid)"/><path d="M 18 68 C 29 59, 39 59, 50 67.5 C 61 76, 71 75.5, 82 66" stroke="url(#hdrBot)"/></g></svg><span class="shimmer-logo">MUGIL</span></span>
        <a class="version-badge" id="app-version" href="https://github.com/auarunkumar1/mugil-ide/releases/tag/v${VERSION}" target="_blank" rel="noopener noreferrer" title="Mugil IDE version ${VERSION} — view release notes" style="flex-shrink:0;">v${VERSION}</a>
        <a class="update-badge" id="version-update" href="#" target="_blank" rel="noopener noreferrer" title="" aria-label="Update available">⬆ update</a>
        <span id="logo-model-sub" style="font-size:11px; color:var(--text-dim); font-weight:normal; margin-left:4px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:200px;" title="Active model"><b id="sub-active-model" style="color:var(--accent); font-weight:600;">Detecting...</b></span>
      </div>

    <div class="controls">
      <!-- Direct ribbon metrics: one compact pill (savings · spend · ledger) -->
      <div style="position:relative; display:inline-block;">
        <span class="metric-pill metric-pill-merged" id="metrics-pill" onclick="toggleSavingsPopover(event)" style="cursor:pointer;" title="Token savings & session spend — click for the breakdown">
          <span id="token-savings">Savings: ~0%</span>
          <span class="metric-sep">·</span>
          <span id="session-spent" style="color:var(--green);">Est. Spent: $0.0000</span>
          <span class="metric-sep" id="session-ledger-sep" style="display:none;">·</span>
          <span id="session-ledger" style="display:none;" title="Last turn token and billing ledger"></span>
        </span>
        <div id="savings-popover" style="display:none; position:absolute; top:calc(100% + 6px); right:0; width:300px; background:var(--card-bg, #161b22); border:1px solid var(--border, #30363d); border-radius:6px; padding:10px 12px; box-shadow:0 8px 24px rgba(0,0,0,0.5); z-index:1000; font-size:11px; line-height:1.5;">
          <div style="font-weight:600; color:var(--text, #c9d1d9); margin-bottom:6px; display:flex; justify-content:space-between; align-items:center;">
            <span>Token Savings Breakdown</span>
            <span id="savings-popover-total" style="color:var(--green, #3fb950); font-weight:bold;">0 tok</span>
          </div>
          <div style="display:flex; flex-direction:column; gap:5px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span>🦴 <b>Caveman</b> (Prompt & History):</span>
              <span id="sp-caveman" style="color:var(--accent, #58a6ff); font-family:monospace;">0 tok</span>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span>⚡ <b>YAGNI</b> (AST Skeletons & Code):</span>
              <span id="sp-yagni" style="color:var(--accent, #58a6ff); font-family:monospace;">0 tok</span>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span>💾 <b>Smart Cache</b> (Exact & Semantic):</span>
              <span id="sp-cache" style="color:var(--accent, #58a6ff); font-family:monospace;">0 tok</span>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span>🔌 <b>MCP & Tools</b> (RTK & Truncation):</span>
              <span id="sp-mcp" style="color:var(--accent, #58a6ff); font-family:monospace;">0 tok</span>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span>✂️ <b>Tool Pruning</b> (Schema Reduction):</span>
              <span id="sp-toolpruning" style="color:var(--accent, #58a6ff); font-family:monospace;">0 tok</span>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span>🧭 <b>Hybrid Recon</b> (Local CodeGraph):</span>
              <span id="sp-hybridrecon" style="color:var(--accent, #58a6ff); font-family:monospace;">0 tok</span>
            </div>
          </div>
          <div style="margin-top:8px; padding-top:6px; border-top:1px solid var(--border, #30363d); display:flex; flex-direction:column; gap:4px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span>💰 <b>Est. Spent</b> (session):</span>
              <span id="popover-spent" style="color:var(--green, #3fb950); font-family:monospace;">$0.0000</span>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span>🔢 <b>Tokens Used</b> (session):</span>
              <span id="popover-used" style="color:var(--accent, #58a6ff); font-family:monospace;">0 tok</span>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <span>📒 <b>Last Turn</b>:</span>
              <span id="popover-ledger" style="color:var(--text-dim, #8b949e); font-family:monospace; font-size:10px; text-align:right; word-break:break-word;">—</span>
            </div>
          </div>
          <div style="margin-top:8px; padding-top:6px; border-top:1px solid var(--border, #30363d); color:var(--text-dim, #8b949e); font-size:10px;">
            Real compressed: <span id="sp-real" style="color:var(--text, #c9d1d9);">0 tok</span> · Overall efficiency: <span id="sp-rate" style="color:var(--green, #3fb950); font-weight:bold;">~0%</span>
          </div>
        </div>
      </div>

      <button class="btn" id="efficiency-btn" onclick="openEfficiencyModal()" title="Token efficiency: prompt cache, read ledger, token memo, compaction checkpoint" aria-label="Open token efficiency panel" style="white-space:nowrap;"><span aria-hidden="true">⚡</span><span class="eff-btn-label"> Efficiency</span></button>

      <!-- Unified AI Engine & Topology Controller -->
      <div class="menu-dropdown" id="header-engine-dropdown-wrap">
        <button class="btn" onclick="toggleEngineDropdown(event)" id="header-engine-btn" title="AI Engine & Topology: Configure Local, Cloud, and Hybrid Execution" style="font-size:11.5px; padding:4px 10px; display:flex; align-items:center; gap:6px; white-space:nowrap; border-color:rgba(88,166,255,0.3); background:rgba(88,166,255,0.06);">
          <span id="header-engine-icon" style="font-size:13px;">⚡</span>
          <span id="header-engine-topo" style="font-weight:600;">Auto</span>
          <span id="header-engine-sep" style="color:var(--border); margin:0 1px;">|</span>
          <span id="header-engine-model" style="color:var(--accent); max-width:200px; overflow:hidden; text-overflow:ellipsis;">Detecting...</span>
          <span style="font-size:9px; opacity:0.7;">▾</span>
        </button>
        <div class="menu-dropdown-content" id="header-engine-dropdown" style="min-width:320px; padding:12px; flex-direction:column; gap:10px;">
          <!-- Section 1: Mode / Topology -->
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:11px; font-weight:600; color:var(--text-dim); text-transform:uppercase; letter-spacing:0.5px;">Operational Mode</span>
            <span id="header-engine-mode-status" style="font-size:10.5px; color:var(--accent); font-weight:600;">⚡ Adaptive Auto</span>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
            <button class="btn engine-topo-btn active" id="etopo-auto" onclick="setExecutionTopology('auto');">
              <span>⚡ Auto</span>
            </button>
            <button class="btn engine-topo-btn" id="etopo-hybrid-orchestrated" onclick="setExecutionTopology('hybrid-orchestrated');">
              <span>🔄 Hybrid</span>
            </button>
            <button class="btn engine-topo-btn" id="etopo-local-only" onclick="setExecutionTopology('local-only');">
              <span>💻 Local Only</span>
            </button>
            <button class="btn engine-topo-btn" id="etopo-cloud-only" onclick="setExecutionTopology('cloud-only');">
              <span>☁️ Cloud Only</span>
            </button>
          </div>

          <!-- Topology dynamic explanation pill -->
          <div id="header-engine-explainer" style="font-size:10.5px; color:var(--text-dim); background:#0d1117; border:1px solid var(--border); border-radius:6px; padding:6px 8px; line-height:1.4;">
            Local model handles discovery, tasks & tools; cloud synthesizes heavy code when keys are configured.
          </div>

          <div style="border-top:1px solid var(--border); margin:2px 0;"></div>

          <!-- Section 2: Active Engines & Models -->
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:11px; font-weight:600; color:var(--text-dim); text-transform:uppercase; letter-spacing:0.5px;">Configured Engines</span>
            <button class="btn" style="padding:2px 6px; font-size:10.5px;" onclick="closeEngineDropdown(); openModelModal();">Manage All ↗</button>
          </div>

          <!-- Local Engine row with Direct Selector -->
          <div style="display:flex; flex-direction:column; gap:6px; background:#11151c; border:1px solid var(--border); border-radius:6px; padding:8px 10px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div style="display:flex; align-items:center; gap:6px;">
                <span id="engine-local-status-dot" style="width:8px; height:8px; border-radius:50%; background:var(--green); display:inline-block;"></span>
                <span style="font-size:11px; font-weight:600; color:var(--text);">Local Model (100% Offline)</span>
              </div>
              <div style="display:flex; gap:4px;">
                <button class="btn btn-primary" style="padding:2px 6px; font-size:10px;" onclick="closeEngineDropdown(); openGgufManagerModal();">⚙️ Manage</button>
                <button class="btn" style="padding:2px 6px; font-size:10px;" onclick="closeEngineDropdown(); openGgufPicker('header');">📁 Pick .gguf</button>
                <button class="btn" style="padding:2px 6px; font-size:10px;" onclick="closeEngineDropdown(); openModelModal(); switchModelModalTab('local');">Browse ↗</button>
              </div>
            </div>
            <select id="header-local-model-select" onchange="onHeaderLocalModelChange(this.value)" style="width:100%; background:#161b22; border:1px solid var(--border); color:var(--text); font-size:11px; padding:4px 6px; border-radius:4px;">
              <option value="">Scanning local models...</option>
            </select>
          </div>

          <!-- Cloud Engine row with Direct Selector -->
          <div style="display:flex; flex-direction:column; gap:6px; background:#11151c; border:1px solid var(--border); border-radius:6px; padding:8px 10px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div style="display:flex; align-items:center; gap:6px;">
                <span id="engine-cloud-status-dot" style="width:8px; height:8px; border-radius:50%; background:var(--accent); display:inline-block;"></span>
                <span style="font-size:11px; font-weight:600; color:var(--text);">Cloud API (Online)</span>
              </div>
              <button class="btn" style="padding:2px 6px; font-size:10px;" onclick="closeEngineDropdown(); openAccountModal();">Keys ↗</button>
            </div>
            <select id="header-cloud-model-select" onchange="onHeaderCloudModelChange(this.value)" style="width:100%; background:#161b22; border:1px solid var(--border); color:var(--text); font-size:11px; padding:4px 6px; border-radius:4px;">
              <option value="">Scanning cloud models...</option>
            </select>
          </div>
        </div>
        <select id="topology-select" style="display:none;" onchange="setExecutionTopology(this.value)">
          <option value="auto">Mode: ⚡ Auto</option>
          <option value="hybrid-orchestrated">Mode: 🔄 Hybrid Orchestrated</option>
          <option value="local-only">Mode: 💻 Local-Only (llama.cpp)</option>
          <option value="cloud-only">Mode: ☁️ Cloud-Only (Status Quo)</option>
        </select>
      </div>

      <!-- Stop the backend process entirely (closes the terminal session too) -->
      <button class="btn btn-kill" id="kill-server-btn" onclick="openKillServerModal()" title="Stop the Mugil IDE server process">
        <span aria-hidden="true">⚠</span> Kill Server
      </button>

      <!-- Collapsible Menu: most ribbon actions live here to keep one clean line -->
      <div class="menu-dropdown">
        <button class="btn" onclick="toggleMenuDropdown(event)" id="header-menu-btn" title="Tools & Options Menu">
          <span>☰ Menu</span> ▾
        </button>
        <div class="menu-dropdown-content" id="header-menu-dropdown">
          <button class="menu-item-btn" onclick="closeMenuDropdown(); openModelModal();">
            <span>🤖 Switch Model</span> (<span id="header-active-model" style="color:var(--accent);">Detecting...</span>)
          </button>
          <button class="menu-item-btn" id="menu-update-item" style="display:none; color:var(--accent);" onclick="closeMenuDropdown(); if (this.dataset.url) window.open(this.dataset.url, '_blank', 'noopener');">
            ⬆ Update available
          </button>
          <div class="menu-divider"></div>
          <button class="menu-item-btn" id="header-btn-image-gen" onclick="closeMenuDropdown(); openImageGenModal();">
            <span>🖼️ Generate Image</span>
          </button>
          <button class="menu-item-btn" id="stream-session-btn" onclick="closeMenuDropdown(); openRemoteStreamModal();">
            <span>📱 Stream Session (QR Code)</span>
          </button>
          <button class="menu-item-btn" id="menu-efficiency-btn" onclick="closeMenuDropdown(); openEfficiencyModal();">
            <span>⚡ Token Efficiency &amp; Cache</span>
          </button>
          <button class="menu-item-btn" id="header-btn-manage-gguf" onclick="closeMenuDropdown(); openGgufManagerModal();">
            <span>📦 Local GGUF Models</span>
          </button>
          <div class="menu-divider"></div>
          <button class="menu-item-btn" onclick="toggleMenuThemeSection();" title="Choose a UI theme">
            <span>🎨 Theme: <b id="menu-theme-name" style="color:var(--accent);">Mugil Teal</b> ▸</span>
          </button>
          <div id="menu-theme-list" style="display:none; flex-direction:column; gap:2px; padding:2px 0 2px 10px;">
            <button class="menu-item-btn" onclick="closeMenuDropdown(); setTheme('mugil-teal');">
              <span style="width:10px;height:10px;border-radius:50%;background:#5eead4;box-shadow:0 0 5px rgba(94,234,212,0.55);display:inline-block;"></span> Mugil Teal (Default)
            </button>
            <button class="menu-item-btn" onclick="closeMenuDropdown(); setTheme('github-dark');">
              <span style="width:10px;height:10px;border-radius:50%;background:#58a6ff;display:inline-block;"></span> GitHub Dark
            </button>
            <button class="menu-item-btn" onclick="closeMenuDropdown(); setTheme('day');">
              <span style="width:10px;height:10px;border-radius:50%;background:#ffffff;border:1px solid #d0d7de;display:inline-block;"></span> ☀️ Day / White (Light)
            </button>
            <button class="menu-item-btn" onclick="closeMenuDropdown(); setTheme('crt');">
              <span style="width:10px;height:10px;border-radius:50%;background:#33ff33;box-shadow:0 0 4px #33ff33;display:inline-block;"></span> 📺 CRT — Phosphor Green
            </button>
            <button class="menu-item-btn" onclick="closeMenuDropdown(); setTheme('crt-amber');">
              <span style="width:10px;height:10px;border-radius:50%;background:#ffb000;box-shadow:0 0 4px #ffb000;display:inline-block;"></span> 📺 CRT — Amber
            </button>
            <button class="menu-item-btn" onclick="closeMenuDropdown(); setTheme('crt-cyan');">
              <span style="width:10px;height:10px;border-radius:50%;background:#67e8f9;box-shadow:0 0 4px #67e8f9;display:inline-block;"></span> 📺 CRT — Ice Cyan
            </button>
            <button class="menu-item-btn" onclick="closeMenuDropdown(); setTheme('crt-white');">
              <span style="width:10px;height:10px;border-radius:50%;background:#f5f5f5;box-shadow:0 0 4px #f5f5f5;display:inline-block;"></span> 📺 CRT — Monochrome White
            </button>
            <button class="menu-item-btn" onclick="closeMenuDropdown(); setTheme('nord');">
              <span style="width:10px;height:10px;border-radius:50%;background:#88c0d0;display:inline-block;"></span> Nordic (Nord)
            </button>
            <button class="menu-item-btn" onclick="closeMenuDropdown(); setTheme('oled');">
              <span style="width:10px;height:10px;border-radius:50%;background:#000000;border:1px solid #333;display:inline-block;"></span> OLED Dark (True Black)
            </button>
            <button class="menu-item-btn" onclick="closeMenuDropdown(); setTheme('dracula');">
              <span style="width:10px;height:10px;border-radius:50%;background:#bd93f9;display:inline-block;"></span> Dracula
            </button>
            <button class="menu-item-btn" onclick="closeMenuDropdown(); setTheme('cyberpunk');">
              <span style="width:10px;height:10px;border-radius:50%;background:#ff007f;display:inline-block;"></span> Cyberpunk Neon
            </button>
          </div>
          <div class="menu-zoom-row" style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding:5px 8px;">
            <span style="font-size:11px; color:var(--text-dim);">🔍 Zoom</span>
            <div style="display:flex; align-items:center; gap:4px;">
              <button class="btn" style="padding:2px 8px; font-size:11px;" onclick="changeZoom(-0.1)" title="Zoom Out (Ctrl -)">A−</button>
              <span id="zoom-label" style="font-size:11px; color:var(--text-dim); min-width:38px; text-align:center; user-select:none;">100%</span>
              <button class="btn" style="padding:2px 8px; font-size:11px;" onclick="changeZoom(0.1)" title="Zoom In (Ctrl +)">A+</button>
            </div>
          </div>
          <div class="menu-divider"></div>
          <button class="menu-item-btn" id="turbo-toggle" onclick="closeMenuDropdown(); toggleTurboMode();">
            <span id="turbo-icon">⚡</span> <span id="turbo-label">Turbo Mode: Off</span>
          </button>
          <button class="menu-item-btn" id="debugger-toggle" onclick="closeMenuDropdown(); toggleStepDebugger();">
            <span id="debugger-icon">🐛</span> <span id="debugger-label">Step Debugger: Off</span>
          </button>
          <button class="menu-item-btn" id="mode-toggle" onclick="closeMenuDropdown(); toggleMode();">
            <span id="mode-icon">⚡</span> <span>Agent Mode: <b id="mode-label">Act</b></span>
          </button>
          <div class="menu-divider"></div>
          <button class="menu-item-btn" onclick="closeMenuDropdown(); openSessionSetupModal();">
            <span>🚀 Session Setup</span>
          </button>
          <button class="menu-item-btn" onclick="closeMenuDropdown(); openWelcomeModal();">
            <span>📦 Built-in Local AI (llama.cpp)</span>
          </button>
          <button class="menu-item-btn" onclick="closeMenuDropdown(); openExtensionsModal();">
            <span>🧩 Pluggable Extensions & Skills</span>
          </button>
          <button class="menu-item-btn" onclick="closeMenuDropdown(); openAccountModal();">
            <span>🔑 Accounts & API Keys</span>
          </button>
          <button class="menu-item-btn" onclick="closeMenuDropdown(); openWorkspaceModal();">
            <span>📂 Switch Project Folder</span>
          </button>
          <button class="menu-item-btn" id="menu-chat-mode-btn" onclick="closeMenuDropdown(); toggleChatOnlyMode();">
            <span id="menu-chat-mode-label">💬 No-Project Chat Mode: Off</span>
          </button>
          <button class="menu-item-btn" onclick="closeMenuDropdown(); openModulesModal();">
            <span>⚡ Token Modules & Rules</span>
          </button>
          <button class="menu-item-btn" onclick="closeMenuDropdown(); openCreditsModal();">
            <span>📜 Open Source Credits & Attributions</span>
          </button>
          <div class="menu-divider"></div>
          <button class="menu-item-btn" onclick="closeMenuDropdown(); triggerUndo();" style="color:var(--accent);">
            <span>↩ Undo Last Edit</span>
          </button>
          <button class="menu-item-btn" onclick="closeMenuDropdown(); sendAgentCmd('/stats');">
            <span>📊 Session Stats</span>
          </button>
          <button class="menu-item-btn" onclick="closeMenuDropdown(); sendAgentCmd('/clear');">
            <span>🧹 Clear Screen</span>
          </button>
          <button class="menu-item-btn" onclick="closeMenuDropdown(); toggleAgentViewMode();">
            <span>🖥️ Switch Modern / Raw View</span>
          </button>
          <div class="menu-divider"></div>
          <button class="menu-item-btn" onclick="closeMenuDropdown(); openKillServerModal();" style="color:var(--red);" title="Stop the Mugil IDE server process">
            <span aria-hidden="true">⚠</span> Kill Server
          </button>
          <div style="font-size:10px; color:var(--text-dim); padding:6px 10px; border-top:1px solid var(--border);">Mugil IDE v${VERSION}</div>
        </div>
      </div>
    </div>
    </div>
  </header>

  <div id="workspace">
    <!-- PANE 1: File Explorer & CodeGraph (Collapsible Left Pane — collapsed by default) -->
    <div id="files-pane" class="pane collapsed mobile-hidden">
      <div class="pane-header">
        <div class="pane-tabs">
          <button id="tab-files" class="tab-btn active" onclick="switchRightTab('files')">📁 Files</button>
          <button id="tab-graph" class="tab-btn" onclick="switchRightTab('graph')">🌳 Graph</button>
        </div>
        <div style="display:flex; gap:4px; align-items:center;">
          <button class="btn" style="padding:2px 6px; font-size:10px;" onclick="refreshRightPane()" title="Refresh files">↻</button>
          <button class="btn" onclick="toggleFilesPane(false)" title="Collapse File Panel" style="padding:2px 6px; font-size:11px;">✕</button>
        </div>
      </div>

      <!-- View 1: File Explorer -->
      <div id="view-files" class="right-view active">
        <div class="file-explorer-container">
          <div style="padding:6px 10px; background:#11151c; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center;">
            <div style="font-size:11px; color:var(--text-dim); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:180px;" id="explorer-root-label" title="Current Workspace Root">Root: .</div>
            <button class="btn" style="padding:2px 7px; font-size:10.5px;" onclick="openWorkspaceModal()" title="Change Project Workspace Folder">📂 Switch</button>
          </div>
          <div class="search-box">
            <input type="text" class="search-input" id="file-search" placeholder="Search workspace files..." oninput="filterFiles(this.value)" />
          </div>
          <div class="file-tree" id="file-tree-list">
            <div style="color:var(--text-dim); padding:8px;">Loading workspace files...</div>
          </div>
        </div>
      </div>

      <!-- View 2: CodeGraph -->
      <div id="view-graph" class="right-view">
        <div class="graph-stats-bar" id="graph-stats-bar">
          <span class="graph-stat-pill">Files: <b id="g-files">-</b></span>
          <span class="graph-stat-pill">Symbols: <b id="g-symbols">-</b></span>
          <span class="graph-stat-pill">Imports: <b id="g-imports">-</b></span>
          <span class="graph-stat-pill">Calls: <b id="g-calls">-</b></span>
        </div>
        <div class="search-box">
          <input type="text" class="search-input" id="graph-search" placeholder="Search functions, classes in codebase..." oninput="searchGraph(this.value)" />
        </div>
        <div class="graph-symbols-list" id="graph-symbols-list">
          <div style="color:var(--text-dim); padding:8px;">Analyzing codebase knowledge graph...</div>
        </div>
      </div>
    </div>

    <div id="resizer-files" class="pane-resizer" style="display:none;" title="Drag to resize File panel"></div>

    <!-- PANE 2: Chat, Conversations & Terminal (Center Main Pane) -->
    <div id="chat-pane" class="pane">
      <div class="pane-header">
        <div class="pane-tabs">
          <button id="tab-agent" class="tab-btn active" onclick="switchLeftTab('agent')">Assistant</button>
          <button id="tab-pty" class="tab-btn" onclick="switchLeftTab('pty')">Terminal</button>
          <button id="tab-browser" class="tab-btn" onclick="switchLeftTab('browser')">Browser</button>
        </div>
        <div class="mobile-chat-title" style="display:none; font-weight:600; font-size:12.5px; color:var(--text);">
          <span>Mugil AI</span>
        </div>
        <div style="display:flex; gap:5px; align-items:center; min-width:0;">
          <button class="chat-context-chip" id="chat-context-chip" onclick="openWorkspaceModal()" title="Switch project folder or toggle no-project chat">📁 <span id="chat-context-label">Project</span></button>
          <div class="view-mode-seg" role="group" aria-label="View mode">
            <button id="view-toggle-modern" class="view-toggle-btn active" onclick="switchAgentViewMode('modern')" title="Modern chat view">Modern</button>
            <button id="view-toggle-terminal" class="view-toggle-btn" onclick="switchAgentViewMode('terminal')" title="Raw terminal view">Raw</button>
          </div>
          <button class="btn pane-toggle-btn" id="toggle-files-btn" onclick="onPaneToggleClick('files')" title="Toggle Files Panel">Files</button>
          <button class="btn pane-toggle-btn" id="toggle-diff-btn" onclick="onPaneToggleClick('diff')" title="Toggle Diff Viewer">Diff (<span id="diff-count">0</span>)</button>
          <button class="btn" style="padding:2px 7px; font-size:11px;" onclick="openSessionSetupModal()" title="Choose single-model chat or Coder + Critic, models and review cycles">🧭 <span class="desktop-label">Workflow</span></button>
          <button class="btn" style="padding:2px 7px; font-size:11px;" onclick="sendAgentCmd('/reset')" title="Start a fresh chat"><span class="desktop-label">New chat</span><span class="mobile-label" style="display:none;">↺ Clear</span></button>
          <span id="modern-renderer-badge" title="Modern View renderer build" style="display:none;">marked 18</span>
        </div>
      </div>

      <div class="turn-chips" id="turn-chips"></div>

      <!-- Prominent agent activity indicator: pinned above the single conversation stream -->
      <div id="agent-activity-bar" class="agent-activity-bar" data-state="idle" data-role="single" role="status" aria-live="polite" aria-atomic="true">
        <span class="activity-marker" aria-hidden="true"></span>
        <div class="activity-copy">
          <span class="activity-headline" id="activity-headline">Model working</span>
          <span class="activity-detail" id="activity-detail">Starting…</span>
        </div>
        <div class="activity-meta">
          <span class="activity-cycle" id="activity-cycle" style="display:none;"></span>
          <span class="activity-elapsed" id="activity-elapsed">0s</span>
          <button type="button" class="btn activity-stop" id="activity-stop-btn" onclick="stopAgentTurn()" title="Stop the active turn or workflow">■ Stop</button>
        </div>
      </div>

      <div id="terminal-container">
        <!-- Modern Rich View: Thinking Container + Structured Chat Stream -->
        <div id="modern-agent-view">
          <div class="thinking-container" id="thinking-container" style="display:none;">
            <div class="thinking-header" onclick="toggleThinking()">
              <span class="thinking-pulse">🧠</span>
              <span class="thinking-title">Thinking Process</span>
              <span class="thinking-badge" id="thinking-badge">0s</span>
              <span class="thinking-chevron" id="thinking-chevron">▾</span>
            </div>
            <div class="thinking-body" id="thinking-body"></div>
          </div>
          <div id="modern-chat-stream">
            <div class="modern-empty-state" id="modern-empty-state">
              <div class="modern-empty-mark" aria-hidden="true">
                <svg viewBox="0 0 100 100" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="8"><path d="M 21 36 C 32 36, 38 23, 51 23 C 64 23, 66 36, 78 33" stroke="#5EEAD4"/><path d="M 18 52 C 29 43, 39 43, 50 51.5 C 61 60, 71 59.5, 82 50" stroke="#2DD4BF"/><path d="M 18 68 C 29 59, 39 59, 50 67.5 C 61 76, 71 75.5, 82 66" stroke="#0E8FA3"/></svg>
              </div>
              <h2 class="modern-empty-title" id="modern-empty-title">Ready to build</h2>
              <p class="modern-empty-sub" id="modern-empty-sub">Ask a question, inspect code, or make edits right from here.</p>
              <div class="modern-empty-suggestions" id="modern-empty-suggestions"></div>
            </div>
          </div>
          <div class="scroll-bottom-pill" id="scroll-bottom-pill" onclick="scrollModernToBottom()">↓ New Output</div>
        </div>
        <div id="agent-view" class="terminal-view" style="display:none;"></div>
        <div id="pty-view" class="terminal-view"></div>

        <!-- Browser pane: mirrors the agent's CDP browser after each action. -->
        <div id="browser-view" class="terminal-view">
          <div class="browser-toolbar">
            <div class="browser-toolbar-meta">
              <span id="browser-mode-badge" class="browser-badge">OFFLINE</span>
              <span id="browser-status-text">No browser session</span>
            </div>
            <div class="browser-toolbar-actions">
              <button class="btn" onclick="refreshBrowserFrame()" title="Capture the current page again">↻ Refresh</button>
              <button class="btn" onclick="openBrowserExternally()" title="Open this URL in a normal browser tab">↗ Open</button>
              <button class="btn" onclick="closeBrowserSession()" title="Close the automation browser">✕ Close</button>
            </div>
          </div>
          <div class="browser-page-row">
            <span id="browser-page-title">No page</span>
            <input id="browser-page-url" type="text" placeholder="http://localhost:3000" title="Enter a URL to preview in the browser pane" onkeydown="if(event.key==='Enter'){event.preventDefault();openBrowserUrl();}" />
            <button class="btn" onclick="openBrowserUrl()" title="Open this URL in the browser pane">Go</button>
          </div>
          <div id="browser-frame-wrap">
            <div id="browser-empty-state">
              <span id="browser-empty-title">No browser session yet.</span>
              <span>Ask the agent to open a page, e.g. <code>browser open http://localhost:3000</code>.</span>
            </div>
            <img id="browser-frame-img" alt="Live screenshot of the agent's browser page" />
          </div>
          <div class="browser-footer">
            <span id="browser-diag">JS 0 · Console 0 · Net 0</span>
            <span id="browser-last-action"></span>
          </div>
        </div>
      </div>

      <!-- Coder + Critic decision panel: appears only when the workflow pauses for the user -->
      <div id="workflow-decision-panel" role="region" aria-label="Coder and Critic decision">
        <div class="decision-title" id="decision-title">Your decision needed</div>
        <div class="decision-summary" id="decision-summary"></div>
        <div class="decision-controls">
          <button type="button" class="btn btn-primary" id="decision-continue-btn" onclick="continueDualWorkflow()">▶ Continue for one cycle</button>
          <label>Review cycles <input type="range" id="decision-cycle-slider" min="1" max="8" step="1" value="3" oninput="onDecisionCycleSlider(this.value)" /><span id="decision-cycle-value">3</span></label>
          <button type="button" class="btn" onclick="acceptDualWorkflow()">Accept coder’s result</button>
          <button type="button" class="btn" onclick="stopDualWorkflow()">■ Stop</button>
        </div>
        <div class="decision-hint">Continuing grants another coder revision and critic review. Accepting finishes without another model call and keeps unresolved objections listed in the transcript.</div>
      </div>

      <!-- Prompt composer: floating rounded card aligned with chat measure -->
      <div class="quick-input-container" id="quick-input-container">
        <div class="quick-input-inner">
          <div class="attachment-chips" id="attachment-chips" aria-live="polite"></div>
          <textarea class="quick-input" id="chat-input" rows="1" enterkeyhint="send" aria-label="Prompt" placeholder="Ask Mugil…  (/ for commands, @ for files)" onkeydown="handleQuickInput(event)" oninput="autoGrowComposer(this)"></textarea>
          <div class="composer-bar">
            <button type="button" class="composer-icon-btn" id="attach-btn" onclick="document.getElementById('chat-file-input').click()" title="Attach images or text documents" aria-label="Attach files">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.44 11.05l-8.49 8.49a5.5 5.5 0 0 1-7.78-7.78l8.49-8.49a3.5 3.5 0 0 1 4.95 4.95l-8.49 8.49a1.5 1.5 0 0 1-2.12-2.12l7.78-7.78"/></svg>
            </button>
            <input type="file" id="chat-file-input" multiple accept="image/png,image/jpeg,image/webp,image/gif,.pdf,.docx,.txt,.md,.markdown,.csv,.json,.log,.ndjson" style="display:none" onchange="handleAttachmentFiles(this.files); this.value='';" />
            <span class="composer-hint" title="PDF/DOCX text extracted server-side · images need vision">Enter send · Shift+Enter newline</span>
            <button type="button" class="composer-send-btn" id="send-btn" onclick="submitQuickInput()" title="Send (Enter)" aria-label="Send prompt">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></svg><span class="composer-btn-label">Send</span>
            </button>
            <button type="button" class="composer-send-btn composer-stop-btn" id="stop-btn" onclick="stopAgentTurn()" title="Stop the running turn (Esc)" style="display:none;" aria-label="Stop the running turn">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg><span class="composer-btn-label">Stop</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <div id="resizer-diff" class="pane-resizer" style="display:none;" title="Drag to resize Diff/Viewer panel"></div>

    <!-- PANE 3: File Viewer & Diff Viewer (Collapsible Right Pane — collapsed by default) -->
    <div id="diff-pane" class="pane collapsed mobile-hidden">
      <div class="pane-header">
        <div class="pane-tabs">
          <button id="tab-viewer" class="tab-btn" onclick="switchRightTab('viewer')">📄 File Viewer</button>
          <button id="tab-diff" class="tab-btn active" onclick="switchRightTab('diff')">🔍 Diff Viewer (<span id="diff-count-badge">0</span>)</button>
        </div>
        <div style="display:flex; gap:4px; align-items:center;">
          <button class="btn" style="padding:2px 6px; font-size:10px;" onclick="refreshRightPane()">↻ Refresh</button>
          <button class="btn" onclick="toggleDiffPane(false)" title="Collapse Diff Panel" style="padding:2px 6px; font-size:11px;">✕</button>
        </div>
      </div>

      <!-- View 1: Code / File Viewer -->
      <div id="view-viewer" class="right-view">
        <div class="code-viewer-container">
          <div class="code-header">
            <strong id="current-view-file">Select a file from Explorer</strong>
            <button class="btn" onclick="copyViewerContent()">Copy</button>
          </div>
          <div class="code-content" id="viewer-content">// File content will appear here when selected in the File Explorer</div>
        </div>
      </div>

      <!-- View 2: Diff Viewer -->
      <div id="view-diff" class="right-view active">
        <div class="code-viewer-container">
          <div class="code-header">
            <strong id="diff-file-title">No Modified Files</strong>
            <button class="btn btn-undo" onclick="triggerUndo()">Revert Last Edit</button>
          </div>
          <div class="code-content" id="diff-content">// Tool edit modifications and file diffs will appear here in real-time</div>
        </div>
      </div>
    </div>
  </div>

  <div class="status-bar">
    <div class="status-left">
      <span><span class="dot" id="status-dot"></span><span id="connection-status">Connecting…</span></span>
      <span id="status-busy" class="busy-indicator" style="display:none;">● Working…</span>
      <span id="status-model">Model: auto</span>
      <span id="status-tokens">Used: 0 tok</span>
      <span id="status-ledger" style="color:var(--text-dim);"></span>
      <span id="status-spent" style="color:var(--green);">Est. Spent: $0.0000</span>
      <span id="status-workspace" onclick="openWorkspaceModal()" style="cursor:pointer; text-decoration:underline;" title="Click to view or switch workspace directory">Workspace: Active</span>
    </div>
    <div>
      <span>Left: Chat & Autonomous Tools · Right: File Tree, Diffs & CodeGraph</span>
    </div>
  </div>

  <!-- Mobile Bottom Navigation Dock (Shown on screens < 768px) -->
  <nav id="mobile-dock">
    <button class="mobile-dock-btn active" id="dock-agent" onclick="switchMobileView('agent')">
      <span>🤖</span><span>Agent</span>
    </button>
    <button class="mobile-dock-btn" id="dock-pty" onclick="switchMobileView('pty')">
      <span>💻</span><span>Terminal</span>
    </button>
    <button class="mobile-dock-btn" id="dock-browser" onclick="switchMobileView('browser')">
      <span>🌐</span><span>Browser</span>
    </button>
    <button class="mobile-dock-btn" id="dock-files" onclick="switchMobileView('files')">
      <span>📁</span><span>Files</span>
    </button>
    <button class="mobile-dock-btn" id="dock-diff" onclick="switchMobileView('diff')">
      <span>🔍</span><span>Diffs</span>
    </button>
    <button class="mobile-dock-btn" id="dock-more" onclick="openRemoteStreamModal()">
      <span>📱</span><span>Stream</span>
    </button>
  </nav>

  <!-- Network Device Session Streaming Modal (QR Code & Secret Link) -->
  <div class="modal-overlay" id="remote-stream-modal">
    <div class="modal-dialog" style="max-width:480px; text-align:center;">
      <div class="modal-title-bar">
        <span>📱 Stream Session to Network Device</span>
        <button class="btn" onclick="closeRemoteStreamModal()">✕</button>
      </div>
      <div class="modal-body" style="padding:16px;">
        <p style="font-size:12px; color:var(--text-dim); margin-bottom:12px; line-height:1.4;">
          Scan the QR code with your phone or tablet on the same Wi-Fi / network to stream thinking processes and continue this session on the go.
        </p>
        <div style="font-size:11px; color:#58a6ff; background:rgba(56,139,253,0.1); border:1px solid rgba(56,139,253,0.25); border-radius:6px; padding:6px 10px; margin-bottom:12px; text-align:left; line-height:1.4;">
          📶 <b>Wi-Fi Check:</b> Ensure your mobile device is connected to the same local Wi-Fi router (not cellular data).
        </div>
        <div id="remote-firewall-panel" style="font-size:11.5px; text-align:left; border:1px solid var(--border); border-radius:8px; padding:9px 10px; margin-bottom:10px; background:var(--panel-bg);">
          <div id="remote-firewall-status" style="line-height:1.4;">Checking whether network devices can reach this server…</div>
          <div id="remote-firewall-actions" style="display:none; margin-top:7px; flex-wrap:wrap; gap:6px;">
            <button type="button" class="btn btn-primary" id="remote-firewall-allow" onclick="changeRemoteFirewall('allow')">🛡 Allow on Private networks…</button>
            <button type="button" class="btn" id="remote-firewall-remove" onclick="changeRemoteFirewall('remove')">Remove rule…</button>
          </div>
          <div id="remote-firewall-note" style="display:none; margin-top:6px; color:var(--text-dim); font-size:10.5px; line-height:1.4;"></div>
        </div>
        <div id="qr-code-display" style="display:flex; justify-content:center; align-items:center; margin:12px auto; padding:12px; background:#ffffff; border-radius:12px; width:220px; height:220px; box-shadow:0 8px 24px rgba(0,0,0,0.3);">
          <div style="color:#000;">Loading QR Code...</div>
        </div>
        <div style="margin:14px 0; text-align:left;">
          <label style="font-size:11px; color:var(--text-dim); display:block; margin-bottom:4px;">Secret Session Link:</label>
          <div style="display:flex; gap:6px;">
            <input type="text" id="remote-stream-link" readonly style="flex:1; background:var(--panel-bg); border:1px solid var(--border); color:var(--text); padding:6px 10px; border-radius:6px; font-size:11px; font-family:ui-monospace, monospace;" />
            <button class="btn btn-primary" onclick="copyRemoteStreamLink()">📋 Copy</button>
          </div>
        </div>
        <div style="display:flex; align-items:center; justify-content:space-between; margin-top:14px; padding-top:10px; border-top:1px solid var(--border); font-size:11.5px;">
          <span id="remote-device-status"><span class="dot" style="background:var(--green);"></span> Stream Ready</span>
          <span id="remote-clients-count" style="color:var(--text-dim);">1 client connected</span>
        </div>
      </div>
    </div>
  </div>

  <!-- Token efficiency panel (T3–T5): cache, read ledger, token memo, checkpoint viewer -->
  <div class="modal-overlay" id="efficiency-modal" role="dialog" aria-modal="true" aria-labelledby="efficiency-title">
    <div class="modal-dialog" style="max-width:640px;">
      <div class="modal-title-bar">
        <span id="efficiency-title">⚡ Token Efficiency &amp; Cache</span>
        <button class="btn" onclick="closeEfficiencyModal()" aria-label="Close">✕</button>
      </div>
      <div class="modal-body" style="padding:14px; display:flex; flex-direction:column; gap:10px;">
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:8px;">
          <div class="eff-card"><div class="eff-label">Provider prompt cache (last turn)</div><div class="eff-value" id="eff-cache-hit">—</div><div class="eff-sub" id="eff-cache-write">cache write: 0 tok</div></div>
          <div class="eff-card"><div class="eff-label">Read ledger — tokens not re-sent</div><div class="eff-value" id="eff-read-avoided">0 tok</div><div class="eff-sub" id="eff-read-counts">stubs 0 · partial 0 · changed 0 · full 0</div></div>
          <div class="eff-card"><div class="eff-label">Token-count memo</div><div class="eff-value" id="eff-token-memo">0 hits / 0 calls</div><div class="eff-sub">tiktoken encode cache</div></div>
          <div class="eff-card"><div class="eff-label">Response cache</div><div class="eff-value" id="eff-response-cache">0% hit</div><div class="eff-sub">exact · partial · semantic (Q&amp;A only)</div></div>
        </div>
        <div>
          <div class="eff-label" style="margin-bottom:4px;">Latest compaction checkpoint</div>
          <div class="eff-sub" id="eff-checkpoint-meta" style="margin-bottom:6px;">No compaction checkpoint yet in this session.</div>
          <pre id="eff-checkpoint-text" style="margin:0; padding:10px; max-height:220px; overflow:auto; background:var(--bg); border:1px solid var(--border); border-radius:8px; font-size:11px; line-height:1.45; white-space:pre-wrap; word-break:break-word; font-family:ui-monospace, SFMono-Regular, Consolas, monospace;"></pre>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
          <button class="btn" onclick="clearMugilCache('response')">Clear response cache</button>
          <button class="btn" onclick="clearMugilCache('index')">Clear outline cache</button>
          <button class="btn" onclick="clearMugilCache('all')">Clear all caches</button>
          <button class="btn" onclick="refreshEfficiencyPanel()">Refresh</button>
          <span id="eff-clear-status" style="font-size:11px; color:var(--text-dim);"></span>
        </div>
      </div>
    </div>
  </div>

  <!-- Dedicated GGUF Model Manager Modal (Local Models, Catalog Downloads, Deletion) -->
  <div class="modal-overlay" id="gguf-manager-modal">
    <div class="modal-dialog" style="max-width:740px; max-height:88vh; display:flex; flex-direction:column;">
      <div class="modal-title-bar">
        <div style="display:flex; align-items:center; gap:8px;">
          <span>📦 Local GGUF Model Manager (llama.cpp)</span>
          <span id="gmm-engine-badge" style="font-size:10.5px; padding:2px 8px; border-radius:12px; font-weight:600; background:rgba(63,185,80,0.15); color:var(--green); border:1px solid rgba(63,185,80,0.3);">● Ready</span>
        </div>
        <button class="btn" onclick="closeGgufManagerModal()">✕</button>
      </div>

      <!-- Scrollable modal body -->
      <div class="modal-body" style="padding:16px 20px; overflow-y:auto; display:flex; flex-direction:column; gap:16px;">
        
        <!-- Hardware & Laptop Advisory -->
        <div style="background:#11151c; border:1px solid var(--border); border-radius:8px; padding:12px 14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <div style="display:flex; align-items:center; gap:8px;">
              <span style="font-size:18px;">💻</span>
              <div>
                <div style="font-size:12.5px; font-weight:600; color:var(--text);">Hardware Detection</div>
                <div id="gmm-hw-info" style="font-size:11px; color:var(--text-dim);">Scanning CPU & Memory...</div>
              </div>
            </div>
            <div style="display:flex; gap:6px;">
              <button class="btn" id="gmm-server-toggle-btn" onclick="toggleLlamaServerState()" style="font-size:11px; padding:3px 8px;">🔄 Server Control</button>
              <button class="btn btn-primary" onclick="openGgufPicker(&apos;gmm-manager&apos;);" style="font-size:11px; padding:3px 8px;">📁 Import Local .gguf</button>
            </div>
          </div>
          <!-- Laptop Speed Tip -->
          <div style="margin-top:10px; background:rgba(88,166,255,0.08); border:1px solid rgba(88,166,255,0.25); border-radius:6px; padding:8px 10px; font-size:11.5px; line-height:1.45; color:var(--text);">
            <strong style="color:var(--accent);">⚡ Laptop Performance Recommendation:</strong> 
            7B models (~4.7 GB) run at 2–5 tok/s on laptop CPUs and can trigger generation timeouts on long turns.
            We strongly recommend <b>1.5B or 3B models</b> (<b>15–30 tok/s</b>, ~1 GB download), which are specially trained for fast tool calls, file scouting, and coding on laptops!
          </div>
        </div>

        <!-- Download in Progress Card (hidden until active download) -->
        <div id="gmm-download-banner" style="display:none; background:rgba(63,185,80,0.08); border:1px solid rgba(63,185,80,0.3); border-radius:8px; padding:12px 14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <strong id="gmm-dl-title" style="font-size:12px; color:var(--green);">⬇️ Downloading Model Weights...</strong>
            <span id="gmm-dl-percent" style="font-size:11px; font-weight:bold; color:var(--green);">0%</span>
          </div>
          <div style="height:8px; background:var(--card-bg); border-radius:4px; overflow:hidden; border:1px solid var(--border); margin-bottom:6px;">
            <div id="gmm-dl-fill" style="width:0%; height:100%; background:linear-gradient(90deg, #238636, #2ea043); transition:width 0.3s ease;"></div>
          </div>
          <div style="display:flex; justify-content:space-between; font-size:10.5px; color:var(--text-dim);">
            <span id="gmm-dl-status">Connecting to model repository...</span>
            <span id="gmm-dl-bytes"></span>
          </div>
        </div>

        <!-- Section 1: Installed GGUF Models on Disk -->
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <div>
              <strong style="font-size:13px; color:var(--text);">💾 Installed GGUF Models (<span id="gmm-installed-count">0</span>)</strong>
              <div style="font-size:11px; color:var(--text-dim);">Weights stored in <code style="font-size:10px;">~/.config/mugil-ide/models/</code></div>
            </div>
            <button class="btn" onclick="refreshGgufManagerData()" style="font-size:10.5px; padding:3px 8px;">🔄 Refresh</button>
          </div>
          <div id="gmm-installed-list" style="display:flex; flex-direction:column; gap:8px;">
            <div style="color:var(--text-dim); text-align:center; padding:16px;">Scanning installed models...</div>
          </div>
        </div>

        <!-- Section 2: Catalog of Recommended Models -->
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <div>
              <strong style="font-size:13px; color:var(--text);">⬇️ Recommended Models for Download</strong>
              <div style="font-size:11px; color:var(--text-dim);">One-click download with automated verification & local quantization</div>
            </div>
          </div>

          <!-- Group A: Laptop Friendly -->
          <div style="font-size:11px; font-weight:600; color:var(--green); text-transform:uppercase; letter-spacing:0.5px; margin:8px 0 6px 0;">
            ⚡ Fast & Laptop Optimized (CPU 15–35 tok/s)
          </div>
          <div id="gmm-catalog-laptop-list" style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:12px;">
            <!-- Rendered dynamically -->
          </div>

          <!-- Group B: Workstation / Heavy -->
          <div style="font-size:11px; font-weight:600; color:var(--accent); text-transform:uppercase; letter-spacing:0.5px; margin:8px 0 6px 0;">
            🚀 Workstation & Discrete GPU (4–7+ GB)
          </div>
          <div id="gmm-catalog-gpu-list" style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <!-- Rendered dynamically -->
          </div>
        </div>

        <!-- Section 3: Custom Download by URL -->
        <div style="background:#11151c; border:1px solid var(--border); border-radius:8px; padding:12px 14px;">
          <strong style="font-size:12px; color:var(--text); display:block; margin-bottom:4px;">🌐 Download Custom GGUF from URL</strong>
          <div style="font-size:11px; color:var(--text-dim); margin-bottom:8px;">
            Paste any direct Hugging Face resolve URL or HTTPS .gguf link to download it directly into your local library.
          </div>
          <div style="display:flex; gap:6px;">
            <input type="text" id="gmm-custom-url" placeholder="https://huggingface.co/.../resolve/main/model.gguf" style="flex:1; background:var(--panel-bg); border:1px solid var(--border); color:var(--text); padding:6px 10px; border-radius:6px; font-size:11px;" />
            <button class="btn btn-primary" onclick="downloadCustomGgufUrl()" style="white-space:nowrap; padding:6px 12px; font-size:11px;">⬇ Download</button>
          </div>
        </div>

      </div>
    </div>
  </div>

  <!-- Model Selector Modal with Unmixed Local & Cloud Tabs -->
  <div class="modal-overlay" id="model-modal">
    <div class="modal-dialog">
      <div class="modal-title-bar">
        <span>Select Available Model</span>
        <div style="display:flex; align-items:center; gap:8px;">
          <button class="btn btn-primary" onclick="closeModelModal(); openGgufManagerModal();" style="font-size:11px; padding:3px 9px;">⬇️ Download Models ↗</button>
          <button class="btn" onclick="closeModelModal()">✕</button>
        </div>
      </div>
      <div class="modal-tabs">
        <button class="modal-tab-btn active" id="mtab-local" onclick="switchModelModalTab('local')">🟢 Local Models (<span id="local-count">0</span>)</button>
        <button class="modal-tab-btn" id="mtab-cloud" onclick="switchModelModalTab('cloud')">☁ Configured Cloud (<span id="cloud-count">0</span>)</button>
        <button class="modal-tab-btn" id="mtab-all" onclick="switchModelModalTab('all')">All Models (<span id="all-count">0</span>)</button>
      </div>
      <div class="search-box" style="background:var(--panel-bg);">
        <input type="text" class="search-input" id="model-search" placeholder="Filter models by name or provider..." oninput="filterModels(this.value)" />
      </div>
      <div class="modal-body" id="model-list-container">
        <div style="color:var(--text-dim); text-align:center; padding:20px;">Scanning available models...</div>
      </div>
    </div>
  </div>

  <!-- Account & API Keys Modal -->
  <div class="modal-overlay" id="account-modal">
    <div class="modal-dialog">
      <div class="modal-title-bar">
        <span>🔑 API Key Manager & Provider Accounts</span>
        <button class="btn" onclick="closeAccountModal()">✕</button>
      </div>
      <div class="modal-body" id="provider-list-container">
        <div style="color:var(--text-dim); text-align:center; padding:20px;">Loading provider accounts...</div>
      </div>
    </div>
  </div>

  <!-- First-Launch Onboarding: Welcome & AI Setup Modal -->
  <div class="modal-overlay" id="welcome-modal">
    <div class="modal-dialog" style="max-width:620px;">
      <div class="modal-title-bar">
        <span>✨ Welcome to Mugil IDE — Quick AI Setup</span>
        <button class="btn" onclick="closeWelcomeModal()">✕</button>
      </div>
      <div class="modal-body" style="padding:16px 20px; display:flex; flex-direction:column; gap:14px;">
        <div style="font-size:13px; color:var(--text); line-height:1.5;">
          Configure your operational mode and connect your AI provider or local offline engine:
        </div>

        <!-- Step 1: Choose Operational Mode / Topology -->
        <div style="background:#11151c; border:1px solid var(--border); border-radius:8px; padding:12px 14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <strong style="color:var(--text); font-size:12.5px;">1️⃣ Select Operational Mode (Topology)</strong>
            <span style="font-size:11px; color:var(--accent); font-weight:600;">Switchable anytime</span>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <div class="welcome-topo-card active" id="welcome-topo-auto" onclick="setExecutionTopology('auto')">
              <span style="font-size:20px;">⚡</span>
              <div>
                <div style="font-size:12px; font-weight:600; color:var(--text);">Auto (Recommended)</div>
                <div style="font-size:10.5px; color:var(--text-dim);">Smart routing: local scouting + cloud synthesis</div>
              </div>
            </div>
            <div class="welcome-topo-card" id="welcome-topo-hybrid-orchestrated" onclick="setExecutionTopology('hybrid-orchestrated')">
              <span style="font-size:20px;">🔄</span>
              <div>
                <div style="font-size:12px; font-weight:600; color:var(--text);">Hybrid Orchestrated</div>
                <div style="font-size:10.5px; color:var(--text-dim);">Dual-model: local SLM + cloud LLM coder</div>
              </div>
            </div>
            <div class="welcome-topo-card" id="welcome-topo-local-only" onclick="setExecutionTopology('local-only')">
              <span style="font-size:20px;">💻</span>
              <div>
                <div style="font-size:12px; font-weight:600; color:var(--text);">Local Only</div>
                <div style="font-size:10.5px; color:var(--text-dim);">100% offline & free on your hardware ($0)</div>
              </div>
            </div>
            <div class="welcome-topo-card" id="welcome-topo-cloud-only" onclick="setExecutionTopology('cloud-only')">
              <span style="font-size:20px;">☁️</span>
              <div>
                <div style="font-size:12px; font-weight:600; color:var(--text);">Cloud Only</div>
                <div style="font-size:10.5px; color:var(--text-dim);">Direct cloud API execution (Status Quo)</div>
              </div>
            </div>
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong style="color:var(--text); font-size:12.5px;">2️⃣ Connect Engines According to Selected Mode</strong>
          <span style="font-size:11px; color:var(--text-dim);">Cloud key, local model, or both</span>
        </div>

        <!-- Option 1: Cloud API Key -->
        <div style="background:#11151c; border:1px solid var(--border); border-radius:8px; padding:12px 14px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong style="color:var(--accent); font-size:13px;">☁ Cloud AI (Recommended)</strong>
            <span style="font-size:11px; color:var(--text-dim);">Fastest setup · 200+ models</span>
          </div>
          <div style="font-size:11.5px; color:var(--text-dim); margin-top:4px;">
            Works with <b>OpenRouter</b>, <b>OpenAI</b>, <b>Anthropic</b>, or <b>OpenCode</b>.
          </div>
          <div style="display:flex; gap:8px; margin-top:10px;">
            <select id="welcome-provider-select" style="background:#161b22; border:1px solid var(--border); color:var(--text); padding:6px 10px; border-radius:6px; font-size:12px;">
              <option value="custom|CUSTOM_API_KEY">Custom (OpenAI-compatible Base URL)</option>
              <option value="openrouter|OPENROUTER_API_KEY">OpenRouter (Rec)</option>
              <option value="openai|OPENAI_API_KEY">OpenAI</option>
              <option value="anthropic|ANTHROPIC_API_KEY">Anthropic</option>
              <option value="opencode|OPENCODE_API_KEY">🌐 OpenCode (Go / Zen)</option>
            </select>
            <input type="password" id="welcome-key-input" class="input-field" placeholder="Paste your API key here (sk-...)" style="flex:1;" />
            <button class="btn btn-primary" onclick="saveWelcomeCloudKey()">Save Key</button>
          </div>
          <div style="display:flex; gap:8px; margin-top:8px; flex-wrap:wrap;">
            <input type="text" id="welcome-base-input" class="input-field" placeholder="Base URL (optional for built-ins, required for Custom - e.g. https://api.deepseek.com/v1)" style="flex:1 1 260px;" autocomplete="off" spellcheck="false" />
            <input type="text" id="welcome-model-input" class="input-field" placeholder="Model ID for Custom (optional, e.g. deepseek-chat)" style="flex:1 1 200px;" autocomplete="off" spellcheck="false" />
          </div>
          <div style="font-size:10.5px; color:var(--text-dim); margin-top:6px;">
            Don't have a key? <a href="https://openrouter.ai/keys" target="_blank" style="color:var(--accent); text-decoration:underline;">Get OpenRouter Key ↗</a>
          </div>
          <div style="font-size:10.5px; color:var(--text-dim); margin-top:4px;">
            Any OpenAI-compatible API? Pick <b>Custom</b>, enter its Base URL (and optional model ID), or manage every provider Base URL in <a href="javascript:void(0)" onclick="closeWelcomeModal(); openAccountModal();" style="color:var(--accent); text-decoration:underline;">Accounts &amp; Keys</a>.
          </div>
        </div>

        <!-- Option 2: Local AI -->
        <div style="background:#11151c; border:1px solid var(--border); border-radius:8px; padding:12px 14px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong style="color:var(--green); font-size:13px;">🟢 Local AI (100% Offline & Free)</strong>
            <span style="font-size:11px; color:var(--green); font-weight:600;">No API key needed</span>
          </div>

          <!-- Section 2A: Discovered / Installed GGUF Models on Disk -->
          <div id="welcome-installed-container" style="display:none; background:rgba(46,160,67,0.08); border:1px solid rgba(46,160,67,0.3); border-radius:6px; padding:10px; margin-top:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
              <strong style="font-size:12px; color:var(--green);">📦 Installed / Downloaded Models Detected:</strong>
              <span id="welcome-installed-count" style="font-size:10.5px; color:var(--green); font-weight:600;">Ready on disk</span>
            </div>
            <div style="display:flex; gap:6px;">
              <select id="welcome-installed-select" style="flex:1; background:var(--bg-elevated); color:var(--text); border:1px solid var(--border); border-radius:4px; padding:5px 8px; font-size:11.5px;">
              </select>
              <button class="btn btn-primary" id="welcome-installed-btn" style="padding:4px 12px; font-size:11px;" onclick="useWelcomeInstalledModel()">▶ Use Model</button>
            </div>
          </div>

          <!-- Section 2B: Browse custom .gguf model from disk -->
          <div style="margin-top:8px;">
            <button class="btn" style="width:100%; justify-content:center; padding:7px 10px; font-size:11.5px; border-color:rgba(88,166,255,0.4);" onclick="openGgufPicker('welcome')">
              📁 Select / Browse Custom .gguf Model from Disk ↗
            </button>
          </div>

          <!-- Section 2C: Built-in llama.cpp (download catalog model) -->
          <div style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.08); border-radius:6px; padding:10px; margin-top:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <strong style="font-size:12px; color:var(--text-dim);">⬇ Or download recommended model:</strong>
              <span id="welcome-hw-badge" style="font-size:10.5px; color:var(--text-dim);">Scanning hardware...</span>
            </div>
            <div style="display:flex; gap:6px; margin-top:8px;">
              <select id="welcome-llamacpp-select" style="flex:1; background:var(--bg-elevated); color:var(--text); border:1px solid var(--border); border-radius:4px; padding:4px 6px; font-size:11px;">
                <option value="qwen2.5-coder-1.5b-q4km">Qwen2.5 Coder 1.5B (0.98 GB · Recommended for laptops)</option>
                <option value="qwen2.5-coder-7b-q4km">Qwen2.5 Coder 7B (4.36 GB · Balanced)</option>
                <option value="qwen3-coder-30b-a3b-q4km">Qwen3 Coder 30B MoE (17.28 GB · Workstations)</option>
              </select>
              <button class="btn btn-primary" id="welcome-llamacpp-btn" style="padding:4px 10px; font-size:11px;" onclick="handleWelcomeLlamaAction()">Download & Start</button>
            </div>
            <div id="welcome-llamacpp-progress" style="display:none; margin-top:8px;">
              <div style="display:flex; justify-content:space-between; font-size:11px; margin-bottom:4px;">
                <span id="welcome-llamacpp-phase" style="color:var(--text-dim);">Preparing...</span>
                <span id="welcome-llamacpp-bytes" style="color:var(--accent); font-weight:600;">0%</span>
              </div>
              <div style="background:var(--bg-elevated); height:6px; border-radius:3px; overflow:hidden;">
                <div id="welcome-llamacpp-fill" style="width:0%; height:100%; background:var(--green); transition:width 0.2s;"></div>
              </div>
              <div id="welcome-llamacpp-status" style="display:none; font-size:10.5px; color:var(--text-dim); margin-top:4px;"></div>
            </div>
          </div>

          <div style="font-size:11.5px; color:var(--text-dim); margin-top:10px;">
            Or connect to a running local model server (Ollama or LM Studio):
          </div>
          <div style="display:flex; gap:8px; margin-top:6px;">
            <button class="btn" style="flex:1; justify-content:center; padding:8px 12px;" onclick="testAndSaveLocalAi('ollama', 'http://localhost:11434/v1')">
              🦙 Connect Ollama (localhost:11434)
            </button>
            <button class="btn" style="flex:1; justify-content:center; padding:8px 12px;" onclick="testAndSaveLocalAi('lmstudio', 'http://localhost:1234/v1')">
              🧪 Connect LM Studio (localhost:1234)
            </button>
          </div>
          <div id="welcome-local-status" style="font-size:11px; margin-top:6px; display:none;"></div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px;">
          <button class="btn" onclick="openAccountModal(); closeWelcomeModal();" style="font-size:11px;">⚙ All Provider Settings</button>
          <button class="btn" onclick="closeWelcomeModal()" style="font-size:11px; color:var(--text-dim);">Skip for now (Mock mode)</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Kill Server Confirmation Modal -->
  <div class="modal-overlay" id="kill-server-modal" role="dialog" aria-modal="true" aria-labelledby="kill-server-title">
    <div class="modal-dialog" style="max-width:480px;">
      <div class="modal-title-bar">
        <span id="kill-server-title">⚠ Kill Server</span>
        <button class="btn" onclick="closeKillServerModal()" title="Cancel" aria-label="Cancel">✕</button>
      </div>
      <div class="modal-body" style="padding:16px 20px; gap:14px;">
        <div style="font-size:28px; text-align:center; color:var(--yellow);" aria-hidden="true">⚠</div>
        <div class="kill-warning" style="text-align:center;">
          This <b>stops the Mugil IDE server and its local model server (llama.cpp)</b>.
        </div>
        <ul style="color:var(--text-dim); font-size:12px; line-height:1.6; margin:0; padding-left:18px;">
          <li>The browser UI and WebSocket connection will disconnect.</li>
          <li>The shell terminal and any running agent turn are terminated.</li>
          <li>Unsaved session state is written before shutdown where possible.</li>
        </ul>
        <div style="display:flex; gap:8px; justify-content:flex-end; margin-top:4px;">
          <button class="btn" id="kill-server-cancel" onclick="closeKillServerModal()">Cancel</button>
          <button class="btn btn-kill" id="kill-server-confirm" onclick="confirmKillServer()">⚠ Kill Server</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Shown once the shutdown response comes back -->
  <div id="server-stopped-overlay" style="display:none; position:fixed; inset:0; background:rgba(0,0,0,0.9); z-index:4000; align-items:center; justify-content:center; flex-direction:column; gap:12px; text-align:center; padding:24px;">
    <div style="font-size:36px;" aria-hidden="true">⏻</div>
    <div style="font-size:16px; font-weight:600; color:var(--text);">Server stopped</div>
    <div style="font-size:12.5px; color:var(--text-dim); max-width:420px; line-height:1.6;">
      The Mugil IDE backend and the local llama.cpp server have exited. You can close this tab. Start it again with <code style="color:var(--accent);">mugil-ide</code>.
    </div>
  </div>

  <!-- Mid-task Question Modal (agent question tool) -->
  <div class="modal-overlay" id="question-modal">
    <div class="modal-dialog" style="max-width:560px;">
      <div class="modal-title-bar">
        <span id="question-modal-header">Agent Question</span>
        <button class="btn" onclick="dismissQuestion()">✕</button>
      </div>
      <div class="modal-body">
        <div id="question-modal-text" style="font-size:14px; color:var(--text); margin-bottom:4px;"></div>
        <div id="question-modal-options" style="display:flex; flex-direction:column; gap:8px; margin-top:8px;"></div>
      </div>
    </div>
  </div>

  <!-- Tool Permission Approval Modal (ask-gated calls) -->
  <div class="modal-overlay" id="approval-modal">
    <div class="modal-dialog" style="max-width:560px;">
      <div class="modal-title-bar">
        <span id="approval-modal-header">🔒 Permission Required</span>
        <button class="btn" onclick="denyApproval()">✕</button>
      </div>
      <div class="modal-body">
        <div style="font-size:13px; color:var(--text); margin-bottom:8px;">The agent wants to <b id="approval-tool"></b>:</div>
        <pre id="approval-args" style="background:#0d1117; border:1px solid var(--border); border-radius:6px; padding:10px; font-size:12px; color:var(--text-dim); max-height:220px; overflow:auto; white-space:pre-wrap; word-break:break-word; margin:0 0 12px 0;"></pre>
        <div style="display:flex; gap:8px; justify-content:flex-end;">
          <button class="btn" onclick="denyApproval()">✕ Deny</button>
          <button class="btn btn-primary" onclick="allowApproval()">✓ Allow</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Interactive Step Debugger Modal -->
  <div class="modal-overlay" id="step-debugger-modal" style="z-index:10005;">
    <div class="modal-dialog" style="max-width:620px;">
      <div class="modal-title-bar">
        <span>🐛 Interactive Step Debugger</span>
        <button class="btn" onclick="sendStepDebuggerAction('abort')">✕</button>
      </div>
      <div class="modal-body" style="padding:16px 20px; display:flex; flex-direction:column; gap:12px;">
        <div style="font-size:12px; color:var(--text-dim);">
          Execution paused at tool breakpoint. Inspect arguments, modify parameters, skip, or continue.
        </div>
        <div style="display:flex; align-items:center; justify-content:space-between; background:#161b22; padding:8px 12px; border-radius:6px; border:1px solid var(--border);">
          <div>
            <span style="font-size:11px; color:var(--text-dim); text-transform:uppercase;">Tool:</span>
            <code id="debugger-tool-name" style="font-weight:bold; color:var(--accent); font-size:13px; margin-left:6px;">tool_name</code>
          </div>
          <span id="debugger-timestamp" style="font-size:11px; color:var(--text-dim);">just now</span>
        </div>
        <div>
          <label style="font-size:11.5px; font-weight:600; color:var(--text-dim); margin-bottom:4px; display:block;">Arguments (JSON — editable):</label>
          <textarea id="debugger-args-textarea" style="width:100%; height:160px; font-family:Consolas, monospace; font-size:12px; background:#0d1117; color:var(--text); border:1px solid var(--border); border-radius:6px; padding:8px; box-sizing:border-box; resize:vertical;"></textarea>
        </div>
        <div style="display:flex; gap:8px; justify-content:flex-end; margin-top:8px;">
          <button type="button" class="btn btn-kill" onclick="sendStepDebuggerAction('abort')">⏹ Abort Turn</button>
          <button type="button" class="btn" onclick="sendStepDebuggerAction('skip')">⏭ Skip Tool</button>
          <button type="button" class="btn" onclick="sendStepDebuggerAction('edit')">✏ Edit & Run</button>
          <button type="button" class="btn btn-primary" onclick="sendStepDebuggerAction('approve')">▶ Continue</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Pre-Session Configuration & Economics Modal -->
  <div class="modal-overlay" id="session-setup-modal">
    <div class="modal-dialog" style="max-width:680px; max-height:90vh; display:flex; flex-direction:column;">
      <div class="modal-title-bar">
        <span>🚀 Session Setup & Token Economics</span>
        <button class="btn" onclick="closeSessionSetupModal()">✕</button>
      </div>
      <div class="modal-body" style="padding:16px 20px; display:flex; flex-direction:column; gap:16px; overflow-y:auto;">
        <!-- Operational Mode / Topology Selector inside Setup -->
        <div style="background:#11151c; border:1px solid var(--border); border-radius:6px; padding:12px 14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <label style="font-size:12px; font-weight:600; color:var(--text); margin-bottom:0;">⚡ Operational Topology / Mode:</label>
            <span id="setup-topology-status" style="font-size:11px; color:var(--accent); font-weight:600;">⚡ Adaptive Auto</span>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <div class="welcome-topo-card active" id="setup-topo-auto" onclick="setExecutionTopology('auto')">
              <span style="font-size:18px;">⚡</span>
              <div>
                <div style="font-size:12px; font-weight:600; color:var(--text);">Auto (Recommended)</div>
                <div style="font-size:10px; color:var(--text-dim);">Smart routing: local scouting + cloud synthesis</div>
              </div>
            </div>
            <div class="welcome-topo-card" id="setup-topo-hybrid-orchestrated" onclick="setExecutionTopology('hybrid-orchestrated')">
              <span style="font-size:18px;">🔄</span>
              <div>
                <div style="font-size:12px; font-weight:600; color:var(--text);">Hybrid Orchestrated</div>
                <div style="font-size:10px; color:var(--text-dim);">Dual-model: local SLM + cloud synthesis</div>
              </div>
            </div>
            <div class="welcome-topo-card" id="setup-topo-local-only" onclick="setExecutionTopology('local-only')">
              <span style="font-size:18px;">💻</span>
              <div>
                <div style="font-size:12px; font-weight:600; color:var(--text);">Local Only</div>
                <div style="font-size:10px; color:var(--text-dim);">100% offline & free on your hardware ($0)</div>
              </div>
            </div>
            <div class="welcome-topo-card" id="setup-topo-cloud-only" onclick="setExecutionTopology('cloud-only')">
              <span style="font-size:18px;">☁️</span>
              <div>
                <div style="font-size:12px; font-weight:600; color:var(--text);">Cloud Only</div>
                <div style="font-size:10px; color:var(--text-dim);">Direct online cloud API execution (Status Quo)</div>
              </div>
            </div>
          </div>
          <div id="setup-topology-explainer" style="font-size:10.5px; color:var(--text-dim); margin-top:8px; line-height:1.4;">
            Local model handles discovery, tasks & tools; cloud synthesizes heavy code when keys are configured.
          </div>
        </div>

        <!-- Workflow: one model, or Coder + Critic in the same single conversation stream -->
        <div style="background:#11151c; border:1px solid var(--border); border-radius:6px; padding:12px 14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <label style="font-size:12px; font-weight:600; color:var(--text); margin-bottom:0;">🧭 Conversation Workflow:</label>
            <span id="setup-workflow-status" style="font-size:11px; color:var(--text-dim);">Single model chat</span>
          </div>
          <div class="setup-workflow-grid" role="radiogroup" aria-label="Conversation workflow">
            <div class="workflow-choice active" id="setup-workflow-single" role="radio" aria-checked="true" tabindex="0" onclick="setSetupWorkflowMode('single')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();setSetupWorkflowMode('single');}">
              <strong>💬 Single model chat</strong>
              <span>One model answers in the usual conversation.</span>
            </div>
            <div class="workflow-choice" id="setup-workflow-dual" role="radio" aria-checked="false" tabindex="0" onclick="setSetupWorkflowMode('dual')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();setSetupWorkflowMode('dual');}">
              <strong><span class="role-dot" style="background:var(--role-coder);"></span>Coder <span style="color:var(--text-dim);">+</span> <span class="role-dot" style="background:var(--role-critic);"></span>Critic</strong>
              <span>One shared transcript. Critic plans/reviews read-only; Coder writes code and docs.</span>
            </div>
          </div>
          <div id="setup-dual-options" style="display:none;">
            <div class="dual-select-row">
              <div>
                <label for="setup-coder-model-select"><span class="role-dot" style="background:var(--role-coder);"></span>Coder model (writes code & docs)</label>
                <select id="setup-coder-model-select"></select>
              </div>
              <div>
                <label for="setup-critic-model-select"><span class="role-dot" style="background:var(--role-critic);"></span>Critic model (plans / reviews, read-only)</label>
                <select id="setup-critic-model-select"></select>
              </div>
            </div>
            <div class="dual-select-row" style="margin-top:8px;">
              <div>
                <label for="setup-critic-duties-select">Critic duties</label>
                <select id="setup-critic-duties-select">
                  <option value="both">Plan first, then review</option>
                  <option value="review">Review only</option>
                  <option value="plan">Plan only (no review loop)</option>
                </select>
              </div>
              <div>
                <label for="setup-workflow-cycles">Review cycles: <b id="setup-workflow-cycles-value">3</b></label>
                <input type="range" id="setup-workflow-cycles" min="1" max="5" step="1" value="3" oninput="onSetupWorkflowCycles(this.value)" style="width:100%; accent-color:var(--role-critic);" />
              </div>
            </div>
            <div style="font-size:10.5px; color:var(--text-dim); margin-top:6px;">A cycle is one Coder attempt followed by one Critic review. At the limit the workflow pauses — no extra call is made until you choose Continue, Accept, or Stop. Both roles see attached images; pick vision-capable models for screenshots.</div>
            <div id="setup-workflow-warning" style="display:none; margin-top:6px; font-size:10.5px; color:var(--role-waiting);"></div>
          </div>
        </div>

        <!-- Section: Local Offline AI Model Selector -->
        <div style="background:#11151c; border:1px solid var(--border); border-radius:6px; padding:12px 14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <div style="display:flex; align-items:center; gap:6px;">
              <span style="font-size:14px;">💻</span>
              <label style="font-size:12px; font-weight:600; color:var(--text); margin-bottom:0;" for="setup-local-model-select">Local AI Engine (100% Offline · $0 API tokens):</label>
            </div>
            <div style="display:flex; gap:6px;">
              <button type="button" class="btn btn-primary" onclick="openGgufPicker('setup');" style="font-size:10.5px; padding:2px 8px;">📁 Browse Custom GGUF...</button>
              <button type="button" class="btn" onclick="openWelcomeModal();" style="font-size:10.5px; padding:2px 8px; color:var(--green);">📦 Download / Manage ↗</button>
            </div>
          </div>
          <select id="setup-local-model-select" onchange="onSetupLocalModelChange()" style="width:100%; background:#0d1117; border:1px solid var(--border); color:var(--text); padding:7px 10px; border-radius:6px; font-size:12.5px; font-family:inherit;">
            <option value="">Scanning installed local models...</option>
          </select>
          <div id="setup-local-model-badge" style="margin-top:6px; font-size:11px; color:var(--text-dim); display:flex; gap:14px; align-items:center; flex-wrap:wrap;">
            <span id="setup-local-status" style="color:var(--green); font-weight:600;">🟢 Local Model</span>
            <span id="setup-local-details" style="color:var(--text-dim);">Ready on disk</span>
          </div>
        </div>

        <!-- Section: Cloud Online AI Model Selector -->
        <div style="background:#11151c; border:1px solid var(--border); border-radius:6px; padding:12px 14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <div style="display:flex; align-items:center; gap:6px;">
              <span style="font-size:14px;">☁️</span>
              <label style="font-size:12px; font-weight:600; color:var(--text); margin-bottom:0;" for="setup-cloud-model-select">Cloud AI Model (Online API):</label>
            </div>
            <div style="display:flex; gap:6px;">
              <button type="button" class="btn" onclick="loadModels(true);" style="font-size:10.5px; padding:2px 8px;" title="Re-fetch provider model lists and live pricing">↻ Refresh lists & prices</button>
              <button type="button" class="btn" onclick="openAccountModal();" style="font-size:10.5px; padding:2px 8px; color:var(--accent);">🔑 Manage API Keys</button>
            </div>
          </div>
          <select id="setup-cloud-model-select" onchange="onSetupCloudModelChange()" style="width:100%; background:#0d1117; border:1px solid var(--border); color:var(--text); padding:7px 10px; border-radius:6px; font-size:12.5px; font-family:inherit;">
            <option value="">Loading cloud models...</option>
          </select>
          <select id="setup-model-select" style="display:none;"></select>
          <div id="setup-cloud-model-badge" style="margin-top:6px; font-size:11px; color:var(--text-dim); display:flex; gap:14px; align-items:center; flex-wrap:wrap;">
            <span id="setup-cloud-provider" style="color:var(--accent);">Provider: Cloud</span>
            <span id="setup-cloud-context" style="color:var(--text-dim);">Context: 128k</span>
            <span id="setup-cloud-pricing" style="color:var(--green); font-weight:600;">Pricing: Detecting...</span>
          </div>
          <div id="setup-no-keys-banner" style="display:none; margin-top:8px; padding:8px 12px; background:#f851491a; border:1px solid #f8514966; border-radius:6px; font-size:11.5px; color:#ff7b72;">
            ⚠ No cloud API keys configured. Cloud turns will run in mock mode.
            <a href="javascript:void(0)" onclick="openAccountModal();" style="color:var(--accent); font-weight:600; text-decoration:underline; margin-left:6px;">Configure API Keys ↗</a>
          </div>
        </div>

        <!-- Project Workspace Folder Selector inside Setup -->
        <div style="background:#11151c; border:1px solid var(--border); border-radius:6px; padding:12px 14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <label style="font-size:12px; font-weight:600; color:var(--text);">📂 Project Workspace Folder:</label>
            <span style="font-size:10.5px; color:var(--text-dim); font-family:monospace;" id="setup-workspace-current-badge">.</span>
          </div>
          <div style="display:flex; gap:8px; margin-bottom:10px;">
            <button type="button" class="btn btn-primary" id="setup-tab-existing" onclick="switchSetupWorkspaceTab('existing')" style="font-size:11px; padding:4px 10px;">Open Existing Folder</button>
            <button type="button" class="btn" id="setup-tab-create" onclick="switchSetupWorkspaceTab('create')" style="font-size:11px; padding:4px 10px;">✨ Create New Project</button>
          </div>
          <div id="setup-ws-existing-pane">
            <div style="display:flex; gap:8px;">
              <input type="text" id="setup-workspace-input" placeholder="e.g. C:\\projects\\myapp or /home/user/code" style="flex:1; background:#0d1117; border:1px solid var(--border); color:var(--text); padding:6px 10px; border-radius:6px; font-size:12px; font-family:monospace;" />
              <button type="button" class="btn" onclick="openDirPicker('setup-workspace-input')" style="font-size:11.5px; padding:6px 12px; white-space:nowrap;">📁 Browse...</button>
              <button type="button" class="btn btn-primary" onclick="applySetupWorkspaceFolder(false)" style="font-size:11.5px; padding:6px 12px; white-space:nowrap;">Open Folder</button>
            </div>
            <div style="font-size:10.5px; color:var(--text-dim); margin-top:4px;">Enter the path or click <b>Browse...</b> to navigate your computer's folders.</div>
          </div>
          <div id="setup-ws-create-pane" style="display:none;">
            <div style="display:flex; gap:8px;">
              <input type="text" id="setup-workspace-create-input" placeholder="e.g. C:\\projects\\my-new-app or ./new-project" style="flex:1; background:#0d1117; border:1px solid var(--border); color:var(--text); padding:6px 10px; border-radius:6px; font-size:12px; font-family:monospace;" />
              <button type="button" class="btn" onclick="openDirPicker('setup-workspace-create-input')" style="font-size:11.5px; padding:6px 12px; white-space:nowrap;">📁 Browse Parent...</button>
              <button type="button" class="btn btn-primary" onclick="applySetupWorkspaceFolder(true)" style="font-size:11.5px; padding:6px 12px; white-space:nowrap;">Create & Open</button>
            </div>
            <div style="font-size:10.5px; color:#58a6ff; margin-top:4px;">✨ Browse to choose location or type new project path. Creates folder automatically.</div>
          </div>
          <div id="setup-workspace-msg" style="display:none; font-size:11px; margin-top:6px;"></div>
        </div>

        <!-- Context, token and tool-call policy banner -->
        <div style="background:#0d1117; border:1px solid var(--border); border-radius:8px; padding:12px 14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:4px; margin-bottom:4px;">
            <span style="font-size:12px; font-weight:600; color:var(--text);">⚙️ Context, Token & Tool-Call Policy:</span>
            <span style="font-size:11px; font-weight:700; color:var(--green);">NO ARTIFICIAL CAPS · Auto-Compact Active</span>
          </div>
          <div style="font-size:10.5px; color:#58a6ff; margin-top:2px;">• <b>Behavior:</b> Fixed turn, output-token, history-budget, and tool-iteration caps are removed. The active model's context window is the real limit.</div>
          <div style="font-size:10px; color:var(--text-dim); margin-top:2px;">• <b>Auto Compaction:</b> Older turns and tool-loop chains compact automatically as they approach that window.</div>
        </div>

        <!-- Estimated Pricing per 1M tokens -->
        <div style="background:#0d1117; border:1px solid var(--border); border-radius:6px; padding:12px 14px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:12px; color:var(--text-dim); font-weight:600;">📊 Model Token Pricing:</span>
            <span id="setup-estimated-cost" style="font-size:14px; font-weight:700; color:var(--green);">$0.00 / 1M</span>
          </div>
          <div id="setup-pricing-detail" style="font-size:11px; color:var(--text-dim); margin-top:4px;">
            Pricing per 1M tokens: $0.00 In · $0.00 Out
          </div>
        </div>

        <!-- Thinking / Reasoning Effort Selector -->
        <div id="setup-thinking-container" style="background:#11151c; border:1px solid var(--border); border-radius:6px; padding:12px 14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <label style="font-size:12px; font-weight:600; color:var(--text);">🧠 Reasoning / Thinking Effort:</label>
            <span id="setup-thinking-support-badge" style="font-size:10.5px; color:var(--cyan);">Supported</span>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" id="thinking-btn-off" class="btn thinking-btn" onclick="setThinkingLevel('off')" style="font-size:11.5px; padding:5px 12px; border-radius:6px;">Off</button>
            <button type="button" id="thinking-btn-low" class="btn thinking-btn" onclick="setThinkingLevel('low')" style="font-size:11.5px; padding:5px 12px; border-radius:6px;" title="~1k tokens / quick reasoning">Low</button>
            <button type="button" id="thinking-btn-medium" class="btn thinking-btn btn-primary" onclick="setThinkingLevel('medium')" style="font-size:11.5px; padding:5px 12px; border-radius:6px;" title="~4k tokens / balanced coding (default)">Medium (Rec)</button>
            <button type="button" id="thinking-btn-high" class="btn thinking-btn" onclick="setThinkingLevel('high')" style="font-size:11.5px; padding:5px 12px; border-radius:6px;" title="~16k+ tokens / deep audits & complex logic">High</button>
          </div>
          <div style="font-size:10.5px; color:#58a6ff; margin-top:6px;">• <b>Def:</b> Controls how deeply the AI thinks before writing code or running tools.</div>
          <div style="font-size:10px; color:var(--text-dim); margin-top:1px;">• <b>Technical:</b> Sets reasoning_effort (OpenAI/OpenRouter) or budget_tokens (Anthropic).</div>
        </div>

        <!-- Webfetch Online Access Toggle -->
        <div style="background:#11151c; border:1px solid var(--border); border-radius:6px; padding:12px 14px;">
          <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-weight:600; font-size:13px; color:var(--text); user-select:none;">
            <input type="checkbox" id="setup-webfetch-checkbox" checked style="cursor:pointer;" />
            <span>🌐 Web Access (webfetch tool for live docs & web pages)</span>
          </label>
          <div style="font-size:10.5px; color:#58a6ff; margin-top:4px;">• <b>Def:</b> Allows the AI to fetch remote documentation, APIs, and web pages online.</div>
          <div style="font-size:10px; color:var(--text-dim); margin-top:1px;">• <b>Technical:</b> Exposes webfetch tool in the agent tool registry; uncheck to enforce offline air-gap mode.</div>
        </div>

        <!-- Turbo Mode & Caution -->
        <div style="background:#11151c; border:1px solid var(--border); border-radius:6px; padding:12px 14px;">
          <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-weight:600; font-size:13px; color:var(--text); user-select:none;">
            <input type="checkbox" id="setup-turbo-checkbox" onchange="onTurboCheckboxChange()" style="cursor:pointer;" />
            <span>⚡ Turbo Mode (Autonomous Execution)</span>
          </label>
          <div id="setup-turbo-caution" style="display:none; background:#2a1705; border:1px solid #d29922; border-radius:6px; padding:10px 12px; margin-top:10px; font-size:11.5px; color:#f0883e; line-height:1.45;">
            ⚠ <b>CAUTION:</b> Turbo Mode allows execution without user confirmation prompts.
            File modifications, writes, deletions, and shell terminal commands will execute immediately without pausing for approval.
            Enable only in trusted workspaces with a clean git status or backed up code.
          </div>
        </div>

        <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:4px;">
          <button class="btn" onclick="closeSessionSetupModal()">Cancel</button>
          <button class="btn btn-primary" style="padding:6px 20px; font-size:13px;" onclick="applySessionSetup()">🚀 Start Session</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Token Saving Modules & Superpowers Modal -->
  <div class="modal-overlay" id="modules-modal">
    <div class="modal-dialog" style="max-width:720px;">
      <div class="modal-title-bar">
        <span>⚡ Token-Saving Modules & Superpowers</span>
        <button class="btn" onclick="closeModulesModal()">✕</button>
      </div>
      <div style="padding:12px 16px; background:var(--panel-bg); border-bottom:1px solid var(--border);">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <div style="font-weight:600; font-size:12.5px; color:var(--text);">No Artificial Context, Token or Tool-Call Caps</div>
          <span style="font-size:11px; color:var(--green); font-weight:600;">✓ Auto Context Compaction Active</span>
        </div>
        <div style="font-size:11px; color:var(--text-dim); margin-top:4px;">
          App-level turn, token, and tool-iteration caps are removed. Older history and long tool-loop chains compact automatically to stay within the active model's context window.
        </div>
      </div>
      <div style="padding:10px 16px; background:var(--panel-bg); border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center;">
        <span style="font-size:12px; color:var(--text-dim);">Independent modular rules, token compression & AI clean-pass layers</span>
        <button class="btn btn-primary" id="btn-update-modules" onclick="triggerUpdateModules()">🔄 Check & Update Rules</button>
      </div>
      <div class="modal-body" id="modules-list-container" style="max-height:480px; overflow-y:auto;">
        <div style="color:var(--text-dim); text-align:center; padding:20px;">Loading modules...</div>
      </div>
    </div>
  </div>

  <!-- Pluggable Extensions & Skills Registry Modal -->
  <div class="modal-overlay" id="extensions-modal">
    <div class="modal-dialog" style="max-width:680px; max-height:85vh; display:flex; flex-direction:column;">
      <div class="modal-title-bar">
        <span>🧩 Pluggable Extensions & Skill Registry</span>
        <button class="btn" onclick="closeExtensionsModal()">✕</button>
      </div>
      <div class="modal-body" style="padding:16px 20px; display:flex; flex-direction:column; gap:14px; overflow-y:auto;">
        <div style="font-size:12px; color:var(--text-dim); line-height:1.4;">
          Visual registry for agent skills, Model Context Protocol (MCP) servers, and custom tool extensions.
        </div>
        <div class="modal-tabs">
          <button class="modal-tab-btn active" id="exttab-skills" onclick="switchExtTab('skills')">Agent Skills</button>
          <button class="modal-tab-btn" id="exttab-gallery" onclick="switchExtTab('gallery')">Skills Gallery</button>
          <button class="modal-tab-btn" id="exttab-mcp" onclick="switchExtTab('mcp')">Connected MCP Servers (0)</button>
        </div>
        <div id="ext-skills-pane" style="display:flex; flex-direction:column; gap:10px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <span style="font-size:11px; color:var(--text-dim);">
              Skills are discovered from <code>.mugil/skills</code>, <code>.agents/skills</code>, <code>.claude/skills</code>, your global <code>~/.config/mugil-ide/skills</code>, and built-ins.
            </span>
            <div style="display:flex; gap:6px;">
              <button class="btn" onclick="openSkillInstallModal()" style="font-size:11px; padding:4px 10px; white-space:nowrap;">📥 Install Custom</button>
              <button class="btn btn-primary" onclick="openSkillCreate()" style="font-size:11px; padding:4px 10px; white-space:nowrap;">✨ New Skill</button>
            </div>
          </div>
          <div id="skill-list" style="display:flex; flex-direction:column; gap:10px;">
            <div style="color:var(--text-dim); font-size:11.5px; padding:12px;">Loading skills…</div>
          </div>
          <div id="skill-viewer" style="display:none; border:1px solid var(--border); border-radius:6px; background:#0d1117;">
            <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 12px; border-bottom:1px solid var(--border);">
              <strong id="skill-viewer-title" style="font-size:12px;">Skill</strong>
              <button class="btn" onclick="closeSkillViewer()" style="padding:2px 8px;">✕</button>
            </div>
            <pre id="skill-viewer-body" style="margin:0; padding:12px; font-size:11px; line-height:1.5; max-height:340px; overflow:auto; white-space:pre-wrap;"></pre>
          </div>
        </div>
        <div id="ext-gallery-pane" style="display:none; flex-direction:column; gap:10px;">
          <div style="display:flex; gap:8px; align-items:center;">
            <input type="text" id="gallery-search" placeholder="Search curated gallery skills by name, tag, or description..." oninput="filterGallery()" style="flex:1; background:#0d1117; border:1px solid var(--border); color:var(--text); padding:6px 10px; border-radius:6px; font-size:11.5px;" />
          </div>
          <div id="gallery-categories" style="display:flex; gap:5px; flex-wrap:wrap;">
            <button class="btn active-cat" id="cat-all" onclick="switchGalleryCategory('all')" style="font-size:10px; padding:2px 8px; border-radius:12px;">All</button>
            <button class="btn" id="cat-architecture" onclick="switchGalleryCategory('Architecture')" style="font-size:10px; padding:2px 8px; border-radius:12px;">Architecture</button>
            <button class="btn" id="cat-testing" onclick="switchGalleryCategory('Testing')" style="font-size:10px; padding:2px 8px; border-radius:12px;">Testing</button>
            <button class="btn" id="cat-security" onclick="switchGalleryCategory('Security')" style="font-size:10px; padding:2px 8px; border-radius:12px;">Security</button>
            <button class="btn" id="cat-refactoring" onclick="switchGalleryCategory('Refactoring')" style="font-size:10px; padding:2px 8px; border-radius:12px;">Refactoring</button>
            <button class="btn" id="cat-devops" onclick="switchGalleryCategory('DevOps')" style="font-size:10px; padding:2px 8px; border-radius:12px;">DevOps</button>
            <button class="btn" id="cat-git" onclick="switchGalleryCategory('Git & Workflow')" style="font-size:10px; padding:2px 8px; border-radius:12px;">Git & Workflow</button>
            <button class="btn" id="cat-performance" onclick="switchGalleryCategory('Performance')" style="font-size:10px; padding:2px 8px; border-radius:12px;">Performance</button>
            <button class="btn" id="cat-business" onclick="switchGalleryCategory('Business Logic')" style="font-size:10px; padding:2px 8px; border-radius:12px;">Business Logic</button>
            <button class="btn" id="cat-compliance" onclick="switchGalleryCategory('Compliance')" style="font-size:10px; padding:2px 8px; border-radius:12px;">Compliance</button>
          </div>
          <div id="gallery-list" style="display:flex; flex-direction:column; gap:10px; max-height:50vh; overflow-y:auto;">
            <div style="color:var(--text-dim); font-size:11.5px; padding:12px;">Loading gallery…</div>
          </div>
        </div>
        <div id="ext-mcp-pane" style="display:none; flex-direction:column; gap:10px;">
          <div style="font-size:11.5px; color:var(--text-dim); padding:16px; text-align:center; border:1px dashed var(--border); border-radius:6px;">
            Configure external MCP servers in <code>MUGIL_IDE_MCP_SERVERS</code> or <code>MUGIL_IDE_MCP_CONFIG</code>.<br>
            Lazy schema gateway pruning is active, saving 2,000–5,000 tokens per turn.
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Skill Creator Modal -->
  <div class="modal-overlay" id="skill-create-modal">
    <div class="modal-dialog" style="max-width:520px;">
      <div class="modal-title-bar">
        <span>✨ New Agent Skill</span>
        <button class="btn" onclick="closeSkillCreate()">✕</button>
      </div>
      <div class="modal-body" style="padding:16px 20px; display:flex; flex-direction:column; gap:12px;">
        <div>
          <label for="skill-create-name" style="font-size:12px; font-weight:600; display:block; margin-bottom:4px;">Skill Name</label>
          <input type="text" id="skill-create-name" placeholder="e.g. security-auditor" style="width:100%; background:#0d1117; border:1px solid var(--border); color:var(--text); padding:7px 10px; border-radius:6px; font-size:12px;" />
          <div style="font-size:10.5px; color:var(--text-dim); margin-top:4px;">Lowercase letters, digits, <code>.</code>, <code>_</code>, <code>-</code></div>
        </div>
        <div>
          <label for="skill-create-desc" style="font-size:12px; font-weight:600; display:block; margin-bottom:4px;">Description</label>
          <input type="text" id="skill-create-desc" placeholder="One line the model sees in its system prompt" style="width:100%; background:#0d1117; border:1px solid var(--border); color:var(--text); padding:7px 10px; border-radius:6px; font-size:12px;" />
        </div>
        <div>
          <label for="skill-create-triggers" style="font-size:12px; font-weight:600; display:block; margin-bottom:4px;">Auto-trigger phrases</label>
          <input type="text" id="skill-create-triggers" placeholder="security audit, pentest (comma separated)" style="width:100%; background:#0d1117; border:1px solid var(--border); color:var(--text); padding:7px 10px; border-radius:6px; font-size:12px;" />
        </div>
        <div>
          <label for="skill-create-source" style="font-size:12px; font-weight:600; display:block; margin-bottom:4px;">Where to create it</label>
          <select id="skill-create-source" style="width:100%; background:#0d1117; border:1px solid var(--border); color:var(--text); padding:7px 10px; border-radius:6px; font-size:12px;">
            <option value="workspace">This workspace (.mugil/skills)</option>
            <option value="global">Global — all projects (~/.config/mugil-ide/skills)</option>
          </select>
        </div>
        <div id="skill-create-error" style="display:none; color:var(--red); font-size:11.5px;"></div>
        <div style="display:flex; justify-content:flex-end; gap:8px;">
          <button class="btn" onclick="closeSkillCreate()">Cancel</button>
          <button class="btn btn-primary" onclick="submitSkillCreate()">Create Skill</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Install Custom Skill Modal -->
  <div class="modal-overlay" id="skill-install-modal">
    <div class="modal-dialog" style="max-width:540px;">
      <div class="modal-title-bar">
        <span>📥 Install Custom Skill</span>
        <button class="btn" onclick="closeSkillInstallModal()">✕</button>
      </div>
      <div class="modal-body" style="padding:16px 20px; display:flex; flex-direction:column; gap:12px;">
        <div style="font-size:11.5px; color:var(--text-dim); line-height:1.4;">
          Install an agent skill from a GitHub repository, subfolder URL, direct raw <code>SKILL.md</code> link, or local directory.
        </div>
        <div>
          <label for="skill-install-source" style="font-size:12px; font-weight:600; display:block; margin-bottom:4px;">Skill Source URL or Local Path</label>
          <input type="text" id="skill-install-source" placeholder="e.g. https://github.com/org/repo/tree/main/skills/my-skill" style="width:100%; background:#0d1117; border:1px solid var(--border); color:var(--text); padding:7px 10px; border-radius:6px; font-size:12px; font-family:monospace;" />
        </div>
        <div>
          <label for="skill-install-name" style="font-size:12px; font-weight:600; display:block; margin-bottom:4px;">Custom Skill Name (Optional)</label>
          <input type="text" id="skill-install-name" placeholder="Leave empty to infer from repository / SKILL.md" style="width:100%; background:#0d1117; border:1px solid var(--border); color:var(--text); padding:7px 10px; border-radius:6px; font-size:12px;" />
        </div>
        <div>
          <label for="skill-install-target" style="font-size:12px; font-weight:600; display:block; margin-bottom:4px;">Installation Target</label>
          <select id="skill-install-target" style="width:100%; background:#0d1117; border:1px solid var(--border); color:var(--text); padding:7px 10px; border-radius:6px; font-size:12px;">
            <option value="workspace">Workspace (.mugil/skills — this project only)</option>
            <option value="global">Global (~/.config/mugil-ide/skills — available everywhere)</option>
          </select>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <input type="checkbox" id="skill-install-force" />
          <label for="skill-install-force" style="font-size:11.5px; color:var(--text);">Overwrite if already installed</label>
        </div>
        <div id="skill-install-error" style="display:none; color:var(--red); font-size:11px; padding:6px 10px; background:#f8514915; border-radius:6px; border:1px solid #f8514933;"></div>
        <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:8px;">
          <button class="btn" onclick="closeSkillInstallModal()">Cancel</button>
          <button class="btn btn-primary" id="skill-install-submit-btn" onclick="submitCustomSkillInstall()">📥 Install Skill</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Open Source Credits & Attributions Modal -->
  <div class="modal-overlay" id="credits-modal">
    <div class="modal-dialog" style="max-width:760px; max-height:85vh; display:flex; flex-direction:column;">
      <div class="modal-title-bar">
        <span>📜 Open Source Credits & Attributions</span>
        <button class="btn" onclick="closeCreditsModal()">✕</button>
      </div>
      <div class="modal-body" style="padding:16px 20px; display:flex; flex-direction:column; gap:12px; overflow-y:auto;">
        <div style="font-size:12px; color:var(--text-dim); line-height:1.4;">
          Mugil IDE stands on the shoulders of the open-source community. All agent skills, core engine modules, and foundational libraries are credited below with their authors, upstream repositories, and licenses.
        </div>
        <div style="display:flex; gap:8px; align-items:center;">
          <input type="text" id="credits-search" placeholder="Search credits by name, author, license, or keyword..." oninput="filterCredits()" style="flex:1; background:#0d1117; border:1px solid var(--border); color:var(--text); padding:6px 10px; border-radius:6px; font-size:11.5px;" />
        </div>
        <div class="modal-tabs">
          <button class="modal-tab-btn active" id="credtab-skills" onclick="switchCreditsTab('skills')">Agent Skills</button>
          <button class="modal-tab-btn" id="credtab-modules" onclick="switchCreditsTab('modules')">Core Engine Modules</button>
          <button class="modal-tab-btn" id="credtab-libraries" onclick="switchCreditsTab('libraries')">Libraries & Infrastructure</button>
        </div>
        <div id="credits-container" style="display:flex; flex-direction:column; gap:10px; max-height:55vh; overflow-y:auto;">
          <div style="color:var(--text-dim); font-size:11.5px; padding:12px;">Loading credits…</div>
        </div>
      </div>
    </div>
  </div>

  <!-- Workspace Project Selector Modal -->
  <div class="modal-overlay" id="workspace-modal">
    <div class="modal-dialog" style="max-width:560px;">
      <div class="modal-title-bar">
        <span>📂 Project Workspace Selector</span>
        <button class="btn" onclick="closeWorkspaceModal()">✕</button>
      </div>
      <div class="modal-body" style="padding:16px 20px; display:flex; flex-direction:column; gap:14px;">
        <div>
          <label style="font-size:12px; font-weight:600; color:var(--text); margin-bottom:4px; display:block;">Active Project Directory:</label>
          <div id="current-workspace-display" style="font-size:12px; font-family:monospace; color:var(--accent); background:#0d1117; padding:8px 10px; border-radius:6px; border:1px solid var(--border); word-break:break-all;">Loading...</div>
        </div>

        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="modal-ws-tab-existing" onclick="switchModalWorkspaceTab('existing')" style="font-size:11.5px; padding:4px 12px;">Open Existing Folder</button>
          <button type="button" class="btn" id="modal-ws-tab-create" onclick="switchModalWorkspaceTab('create')" style="font-size:11.5px; padding:4px 12px;">✨ Create New Project</button>
          <button type="button" class="btn" id="modal-ws-tab-chat" onclick="switchModalWorkspaceTab('chat')" style="font-size:11.5px; padding:4px 12px;">💬 No-Project Chat</button>
        </div>

        <div id="modal-ws-existing-pane">
          <label for="workspace-path-input" style="font-size:12px; font-weight:600; color:var(--text); margin-bottom:4px; display:block;">Switch to Folder Path:</label>
          <div style="display:flex; gap:8px;">
            <input type="text" id="workspace-path-input" placeholder="e.g. C:\\projects\\myapp or /home/user/mycode" style="flex:1; background:#0d1117; border:1px solid var(--border); color:var(--text); padding:7px 10px; border-radius:6px; font-size:12px; font-family:monospace;" />
            <button type="button" class="btn" onclick="openDirPicker('workspace-path-input')" style="font-size:11.5px; padding:6px 12px; white-space:nowrap;">📁 Browse...</button>
          </div>
          <div style="font-size:10.5px; color:var(--text-dim); margin-top:4px;">Enter an absolute or relative directory path or click <b>Browse...</b> to navigate.</div>
        </div>

        <div id="modal-ws-create-pane" style="display:none;">
          <label for="workspace-create-input" style="font-size:12px; font-weight:600; color:var(--text); margin-bottom:4px; display:block;">New Project Location / Path:</label>
          <div style="display:flex; gap:8px;">
            <input type="text" id="workspace-create-input" placeholder="e.g. C:\\projects\\my-new-app or ./new-project" style="flex:1; background:#0d1117; border:1px solid var(--border); color:var(--text); padding:7px 10px; border-radius:6px; font-size:12px; font-family:monospace;" />
            <button type="button" class="btn" onclick="openDirPicker('workspace-create-input')" style="font-size:11.5px; padding:6px 12px; white-space:nowrap;">📁 Browse Parent...</button>
          </div>
          <div style="font-size:10.5px; color:#58a6ff; margin-top:4px;">Creates the folder recursively if it does not exist and immediately opens it as your workspace.</div>
        </div>

        <div id="modal-ws-chat-pane" style="display:none; background:color-mix(in srgb, var(--accent) 7%, var(--card-bg)); border:1px solid color-mix(in srgb, var(--accent) 30%, var(--border)); border-radius:8px; padding:12px 14px;">
          <div style="font-size:12.5px; font-weight:600; color:var(--text); margin-bottom:4px;">💬 General Chat (No Project Folder)</div>
          <div style="font-size:11.5px; color:var(--text-dim); line-height:1.5;">Chat without attaching a workspace. File, shell, repo-map, and MCP tools stay disabled — web search, fetch, and image generation remain available. History is saved separately from your projects.</div>
        </div>

        <div id="workspace-error-msg" style="display:none; color:var(--red); font-size:11.5px;"></div>
        <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:6px;">
          <button class="btn" onclick="closeWorkspaceModal()">Cancel</button>
          <button class="btn btn-primary" id="btn-submit-workspace" onclick="submitChangeWorkspace()">✓ Switch Project</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Directory Browser Modal -->
  <div class="modal-overlay" id="dirpicker-modal" style="z-index:10000;">
    <div class="modal-dialog" style="max-width:580px; max-height:85vh; display:flex; flex-direction:column;">
      <div class="modal-title-bar">
        <span>📁 Select Folder</span>
        <button class="btn" onclick="closeDirPicker()">✕</button>
      </div>
      <div class="modal-body" style="padding:14px 18px; display:flex; flex-direction:column; gap:12px; overflow-y:auto;">
        <!-- Shortcuts -->
        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
          <span style="font-size:11px; color:var(--text-dim); font-weight:600;">Shortcuts:</span>
          <div id="dirpicker-shortcuts" style="display:flex; gap:6px; flex-wrap:wrap;"></div>
        </div>

        <!-- Current Path Navigation Bar -->
        <div style="display:flex; gap:8px; align-items:center;">
          <button class="btn" id="dirpicker-up-btn" onclick="dirPickerGoUp()" title="Go up to parent folder" style="padding:5px 10px; font-size:12px;">⬆ Up</button>
          <div id="dirpicker-current-path" style="flex:1; font-family:monospace; font-size:11.5px; background:#0d1117; padding:6px 10px; border-radius:6px; border:1px solid var(--border); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--accent);"></div>
          <button class="btn" onclick="refreshDirPicker()" title="Refresh directory" style="padding:5px 10px; font-size:12px;">🔄</button>
        </div>

        <!-- Directory Subfolders List -->
        <div style="display:flex; justify-content:space-between; align-items:center; font-size:10.5px; color:var(--text-dim); margin-top:2px; margin-bottom:-4px;">
          <span>Folders</span>
          <span>Tip: Single click to select, double click or 'Open →' to open</span>
        </div>
        <div id="dirpicker-folder-list" style="max-height:280px; min-height:180px; overflow-y:auto; background:#0d1117; border:1px solid var(--border); border-radius:6px; padding:6px; display:flex; flex-direction:column; gap:2px;">
          <div style="color:var(--text-dim); text-align:center; padding:20px; font-size:12px;">Loading folders...</div>
        </div>

        <!-- New Folder Inside Current Location -->
        <div style="background:#11151c; border:1px solid var(--border); border-radius:6px; padding:10px 12px;">
          <label style="font-size:11.5px; font-weight:600; color:var(--text); margin-bottom:4px; display:block;">Or Create New Subfolder Here:</label>
          <div style="display:flex; gap:6px;">
            <input type="text" id="dirpicker-newfolder-name" placeholder="subfolder-name" style="flex:1; background:#0d1117; border:1px solid var(--border); color:var(--text); padding:5px 8px; border-radius:4px; font-size:12px; font-family:monospace;" />
            <button type="button" class="btn" onclick="dirPickerAppendSubfolder()" style="font-size:11px; padding:5px 10px; white-space:nowrap;">+ Use Subfolder</button>
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px;">
          <span style="font-size:11px; color:var(--text-dim);" id="dirpicker-selected-summary"></span>
          <div style="display:flex; gap:8px;">
            <button class="btn" onclick="closeDirPicker()">Cancel</button>
            <button class="btn btn-primary" onclick="confirmDirPicker()">✓ Select This Folder</button>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- GGUF Model Browser & Picker Modal -->
  <div class="modal-overlay" id="ggufpicker-modal" style="z-index:10001;">
    <div class="modal-dialog" style="max-width:620px; max-height:85vh; display:flex; flex-direction:column;">
      <div class="modal-title-bar">
        <span>📦 Select Local GGUF Model File</span>
        <button class="btn" onclick="closeGgufPicker()">✕</button>
      </div>
      <div class="modal-body" style="padding:14px 18px; display:flex; flex-direction:column; gap:12px; overflow-y:auto;">
        <div style="font-size:12px; color:var(--text-dim); line-height:1.4;">
          Browse your filesystem to select any user-downloaded <code style="color:var(--green);">.gguf</code> model file. It will be loaded and started with the built-in offline engine.
        </div>
        <!-- Shortcuts -->
        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
          <span style="font-size:11px; color:var(--text-dim); font-weight:600;">Shortcuts:</span>
          <div id="ggufpicker-shortcuts" style="display:flex; gap:6px; flex-wrap:wrap;"></div>
        </div>

        <!-- Current Path Navigation Bar -->
        <div style="display:flex; gap:8px; align-items:center;">
          <button class="btn" id="ggufpicker-up-btn" onclick="ggufPickerGoUp()" title="Go up to parent folder" style="padding:5px 10px; font-size:12px;">⬆ Up</button>
          <div id="ggufpicker-current-path" style="flex:1; font-family:monospace; font-size:11.5px; background:#0d1117; padding:6px 10px; border-radius:6px; border:1px solid var(--border); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--accent);"></div>
          <button class="btn" onclick="refreshGgufPicker()" title="Refresh directory" style="padding:5px 10px; font-size:12px;">🔄</button>
        </div>

        <!-- Directory & GGUF Models List -->
        <div style="display:flex; justify-content:space-between; align-items:center; font-size:10.5px; color:var(--text-dim); margin-top:2px; margin-bottom:-4px;">
          <span>Folders & .gguf Models</span>
          <span>Click a .gguf file to select</span>
        </div>
        <div id="ggufpicker-items-list" style="max-height:280px; min-height:180px; overflow-y:auto; background:#0d1117; border:1px solid var(--border); border-radius:6px; padding:6px; display:flex; flex-direction:column; gap:3px;">
          <div style="color:var(--text-dim); text-align:center; padding:20px; font-size:12px;">Scanning folders and models...</div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px;">
          <span style="font-size:11px; color:var(--green); font-weight:600;" id="ggufpicker-selected-summary">No .gguf model selected yet</span>
          <div style="display:flex; gap:8px;">
            <button class="btn" onclick="closeGgufPicker()">Cancel</button>
            <button class="btn btn-primary" id="ggufpicker-confirm-btn" onclick="confirmGgufPicker()" disabled>✓ Load & Use Model</button>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Image Generation Modal -->
  <div class="modal-overlay" id="image-gen-modal">
    <div class="modal-dialog" style="max-width:620px; max-height:90vh; display:flex; flex-direction:column;">
      <div class="modal-title-bar">
        <span>🖼️ Generate Image & Visual Asset</span>
        <button class="btn" onclick="closeImageGenModal()">✕</button>
      </div>
      <div class="modal-body" style="padding:16px 20px; display:flex; flex-direction:column; gap:14px; overflow-y:auto;">
        <div style="font-size:12px; color:var(--text-dim); line-height:1.5;">
          Uses your <b>explicitly selected provider and model</b> for image generation — automatic fallback to default models or other providers is disabled. Saved assets can be reverted with <code>/undo</code>.
        </div>
        <div>
          <label style="font-size:12px; font-weight:600; display:block; margin-bottom:4px;">Prompt Description *</label>
          <textarea id="imagegen-prompt" rows="3" class="search-input" style="width:100%; resize:vertical; padding:8px 10px; font-family:inherit; font-size:13px;" placeholder="e.g. Modern geometric logo for a fast AI terminal, gradient neon blue and purple"></textarea>
        </div>
        <div style="display:flex; gap:12px; flex-wrap:wrap;">
          <div style="flex:1; min-width:210px;">
            <label style="font-size:12px; font-weight:600; display:block; margin-bottom:4px;">Provider *</label>
            <select id="imagegen-provider" class="search-input" style="width:100%; padding:6px 8px; font-size:12px;" onchange="onImageGenProviderChange()">
              <option value="">Select a provider...</option>
            </select>
            <div id="imagegen-provider-note" style="font-size:11px; color:var(--text-dim); margin-top:4px;"></div>
          </div>
          <div style="flex:1; min-width:210px;">
            <label style="font-size:12px; font-weight:600; display:block; margin-bottom:4px;">Model *</label>
            <select id="imagegen-model" class="search-input" style="width:100%; padding:6px 8px; font-size:12px;" onchange="onImageGenModelChange()">
              <option value="">Select a provider first...</option>
            </select>
            <input type="text" id="imagegen-custom-model" class="search-input" style="display:none; width:100%; margin-top:6px; padding:6px 10px; font-family:monospace; font-size:12px;" placeholder="Exact model ID (e.g. tencent/hy-image-v3.5-preview)" />
          </div>
        </div>
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
          <span id="imagegen-saved-label" style="font-size:11px; color:var(--text-dim);">No saved image model selected.</span>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn" id="imagegen-use-active-btn" style="font-size:11px; padding:3px 8px;" onclick="useActiveChatModelForImageGen()">Use active chat model ID</button>
            <button type="button" class="btn" style="font-size:11px; padding:3px 8px;" onclick="saveImageGenPreference()">Save Selection</button>
          </div>
        </div>
        <div style="display:flex; gap:12px;">
          <div style="flex:1;">
            <label style="font-size:12px; font-weight:600; display:block; margin-bottom:4px;">Output Path (workspace relative)</label>
            <input type="text" id="imagegen-path" class="search-input" style="width:100%; padding:6px 10px; font-family:monospace; font-size:12px;" value="assets/generated.png" placeholder="e.g. assets/hero.png or icons/logo.svg" />
          </div>
          <div style="width:160px;">
            <label style="font-size:12px; font-weight:600; display:block; margin-bottom:4px;">Dimensions</label>
            <select id="imagegen-size" class="search-input" style="width:100%; padding:6px 8px; font-size:12px;">
              <option value="1024x1024">1024x1024 (Square)</option>
              <option value="1792x1024">1792x1024 (Landscape)</option>
              <option value="1024x1792">1024x1792 (Portrait)</option>
              <option value="512x512">512x512 (Compact)</option>
              <option value="1280x720">1280x720 (HD)</option>
            </select>
          </div>
        </div>
        <div>
          <label style="font-size:12px; font-weight:600; display:block; margin-bottom:4px;">Visual Style Guide</label>
          <select id="imagegen-style" class="search-input" style="width:100%; padding:6px 8px; font-size:12px;">
            <option value="">None / Custom from prompt</option>
            <option value="vector icon, clean SVG style">Vector Icon</option>
            <option value="photorealistic, 8k resolution, cinematic lighting">Photorealistic</option>
            <option value="flat illustration, modern minimal design">Flat Illustration</option>
            <option value="pixel art, 16-bit retro style">Pixel Art</option>
            <option value="cyberpunk, futuristic neon lighting">Cyberpunk</option>
            <option value="minimalist line art">Minimalist Line Art</option>
          </select>
        </div>
        <div id="imagegen-catalog-advice" style="display:none; border:1px solid var(--border); border-radius:6px; background:var(--bg-card); padding:10px 12px; font-size:11.5px; line-height:1.45;"></div>
        <label id="imagegen-confirm-wrap" style="display:none; align-items:flex-start; gap:8px; padding:10px 12px; border:1px solid var(--yellow, #d29922); border-radius:6px; background:rgba(210, 153, 34, 0.12); font-size:12px; cursor:pointer;">
          <input type="checkbox" id="imagegen-confirm-checkbox" style="margin-top:2px;" />
          <span id="imagegen-confirm-text">I confirm the selected model is capable of image generation.</span>
        </label>
        <div id="imagegen-status" style="display:none; padding:10px 12px; border-radius:6px; font-size:12px;"></div>
        <div id="imagegen-preview" style="display:none; text-align:center; padding:12px; border:1px solid var(--border); border-radius:6px; background:var(--bg-card);">
          <img id="imagegen-preview-img" src="" alt="Generated Preview" style="max-width:100%; max-height:220px; object-fit:contain; border-radius:4px; display:block; margin:0 auto 10px;" />
          <div style="display:flex; justify-content:center; gap:12px; font-size:12px;">
            <button class="btn" id="imagegen-open-viewer-btn" onclick="openGeneratedInViewer()">📂 Open in File Viewer</button>
            <a id="imagegen-download-link" href="#" download class="btn" style="text-decoration:none;">⬇ Download Asset</a>
          </div>
        </div>
        <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:6px;">
          <button class="btn" onclick="closeImageGenModal()">Close</button>
          <button class="btn btn-primary" id="imagegen-submit-btn" onclick="triggerImageGeneration()">✨ Generate Image</button>
        </div>
      </div>
    </div>
  </div>

  <script>
    // Session Authentication & Token Persistence for Remote / Mobile Devices
    const urlParams = new URLSearchParams(window.location.search);
    const tokenFromUrl = urlParams.get('token');
    if (tokenFromUrl) {
      try { sessionStorage.setItem('mugil_token', tokenFromUrl); } catch (_) {}
      try { localStorage.setItem('mugil_token', tokenFromUrl); } catch (_) {}
    }
    let activeSessionToken = tokenFromUrl;
    if (!activeSessionToken) {
      try { activeSessionToken = sessionStorage.getItem('mugil_token') || localStorage.getItem('mugil_token') || ''; } catch (_) {}
    }

    // Intercept fetch to automatically attach x-mugil-token header for resilience
    const _origFetch = window.fetch;
    window.fetch = function(input, init) {
      if (!activeSessionToken) return _origFetch(input, init);
      const opts = init ? { ...init } : {};
      opts.headers = new Headers(opts.headers || (input instanceof Request ? input.headers : {}));
      if (!opts.headers.has('x-mugil-token')) {
        opts.headers.set('x-mugil-token', activeSessionToken);
      }
      return _origFetch(input, opts);
    };

    // Themes Engine
    const THEMES = {
      'mugil-teal': {
        name: 'Mugil Teal',
        xterm: {
          background: '#0a0e14',
          foreground: '#e9eff7',
          cursor: '#5eead4',
          black: '#16202e',
          red: '#f87171',
          green: '#34d399',
          yellow: '#fbbf24',
          blue: '#60a5fa',
          magenta: '#a78bfa',
          cyan: '#5eead4',
          white: '#cbd5e1',
        }
      },
      'github-dark': {
        name: 'GitHub Dark',
        xterm: {
          background: '#0d1117',
          foreground: '#e6edf3',
          cursor: '#58a6ff',
          black: '#484f58',
          red: '#ff7b72',
          green: '#3fb950',
          yellow: '#d29922',
          blue: '#58a6ff',
          magenta: '#bc8cff',
          cyan: '#39c5cf',
          white: '#b1bac4',
        }
      },
      'nord': {
        name: 'Nordic (Nord)',
        xterm: {
          background: '#2e3440',
          foreground: '#eceff4',
          cursor: '#88c0d0',
          black: '#3b4252',
          red: '#bf616a',
          green: '#a3be8c',
          yellow: '#ebcb8b',
          blue: '#81a1c1',
          magenta: '#b48ead',
          cyan: '#88c0d0',
          white: '#e5e9f0',
        }
      },
      'oled': {
        name: 'OLED Dark',
        xterm: {
          background: '#000000',
          foreground: '#ffffff',
          cursor: '#38bdf8',
          black: '#1f1f1f',
          red: '#ef4444',
          green: '#22c55e',
          yellow: '#eab308',
          blue: '#38bdf8',
          magenta: '#c084fc',
          cyan: '#06b6d4',
          white: '#e5e5e5',
        }
      },
      'dracula': {
        name: 'Dracula',
        xterm: {
          background: '#282a36',
          foreground: '#f8f8f2',
          cursor: '#bd93f9',
          black: '#21222c',
          red: '#ff5555',
          green: '#50fa7b',
          yellow: '#f1fa8c',
          blue: '#bd93f9',
          magenta: '#ff79c6',
          cyan: '#8be9fd',
          white: '#f8f8f2',
        }
      },
      'cyberpunk': {
        name: 'Cyberpunk Neon',
        xterm: {
          background: '#0f051d',
          foreground: '#f3e8ff',
          cursor: '#ff007f',
          black: '#180936',
          red: '#ff3366',
          green: '#05ffa1',
          yellow: '#facc15',
          blue: '#00f0ff',
          magenta: '#ff007f',
          cyan: '#00f0ff',
          white: '#ffffff',
        }
      },
      'day': {
        name: 'Day / White (Light)',
        xterm: {
          background: '#ffffff',
          foreground: '#1f2328',
          cursor: '#0969da',
          black: '#24292f',
          red: '#cf222e',
          green: '#1a7f37',
          yellow: '#9a6700',
          blue: '#0969da',
          magenta: '#8250df',
          cyan: '#1b7c83',
          white: '#ffffff',
        }
      },
      'crt': {
        name: 'CRT — Phosphor Green',
        xterm: {
          background: '#070d07', foreground: '#33ff33', cursor: '#33ff33', black: '#001a00', red: '#ff3333', green: '#33ff33', yellow: '#ffd700', blue: '#00ffcc', magenta: '#ffb000', cyan: '#33ffff', white: '#e6ffe6',
        }
      },
      'crt-amber': {
        name: 'CRT — Amber',
        xterm: {
          background: '#0d0903', foreground: '#ffb000', cursor: '#ffb000', black: '#1a1002', red: '#ff6b6b', green: '#ffc857', yellow: '#ffe066', blue: '#8bd3dd', magenta: '#ff8fab', cyan: '#ffd166', white: '#fff1cc',
        }
      },
      'crt-cyan': {
        name: 'CRT — Ice Cyan',
        xterm: {
          background: '#03101a', foreground: '#67e8f9', cursor: '#67e8f9', black: '#020a10', red: '#fb7185', green: '#67e8f9', yellow: '#fde68a', blue: '#93c5fd', magenta: '#c4b5fd', cyan: '#a5f3fc', white: '#ecfeff',
        }
      },
      'crt-white': {
        name: 'CRT — Monochrome White',
        xterm: {
          background: '#0b0b0b', foreground: '#f5f5f5', cursor: '#ffffff', black: '#1a1a1a', red: '#ffb3b3', green: '#f5f5f5', yellow: '#ffffff', blue: '#d4d4d4', magenta: '#e5e5e5', cyan: '#fafafa', white: '#ffffff',
        }
      }
    };

    let currentTheme = localStorage.getItem('mugil_ide_theme') || 'mugil-teal';
    if (THEMES[currentTheme]) {
      document.documentElement.setAttribute('data-theme', currentTheme);
    }

    function setTheme(name) {
      if (!THEMES[name]) return;
      currentTheme = name;
      localStorage.setItem('mugil_ide_theme', name);
      document.documentElement.setAttribute('data-theme', name);
      const palette = THEMES[name].xterm;
      const cursorColor = name === 'day' ? '#0969da' : (name === 'mugil-teal' ? '#5eead4' : (name.startsWith('crt') ? palette.foreground : '#3fb950'));
      if (agentTerm && agentTerm.options) agentTerm.options.theme = { ...palette };
      if (ptyTerm && ptyTerm.options) ptyTerm.options.theme = { ...palette, cursor: cursorColor };
      const themeLabel = document.getElementById('menu-theme-name');
      if (themeLabel) themeLabel.textContent = THEMES[name].name;
      closeMenuDropdown();
    }

    function clampDropdownHeight(dd) {
      if (!dd || !dd.classList.contains('show')) return;
      const rect = dd.getBoundingClientRect();
      const avail = Math.max(160, Math.floor(window.innerHeight - rect.top - 12));
      dd.style.maxHeight = avail + 'px';
      dd.style.overflowY = 'auto';
    }

    function toggleEngineDropdown(e) {
      if (e) e.stopPropagation();
      closeMenuDropdown();
      const dd = document.getElementById('header-engine-dropdown');
      if (dd) {
        dd.classList.toggle('show');
        clampDropdownHeight(dd);
      }
    }

    function closeEngineDropdown() {
      const dd = document.getElementById('header-engine-dropdown');
      if (dd) dd.classList.remove('show');
    }

    // Modern View / Thinking Stream State
    let agentViewMode = 'modern';
    let isThinking = false;
    let thinkingStartTime = 0;
    let thinkingTimer = null;
    let currentAssistantBubble = null;
    let pendingAttachments = [];
    let attachmentUid = 0;
    const MAX_PENDING_ATTACHMENTS = 10;
    const MAX_ATTACHMENT_FILE_BYTES = 25 * 1024 * 1024;
    const ATTACHMENT_IMAGE_MAX_EDGE = 1600;
    const ATTACHMENT_IMAGE_MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
    const ATTACHMENT_DOC_MIME = { txt: 'text/plain', md: 'text/markdown', markdown: 'text/markdown', csv: 'text/csv', json: 'application/json', log: 'text/plain', ndjson: 'application/x-ndjson', pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
    let currentToolCard = null;
    let currentIsLocalEngine = false;
    let workflowState = null;
    let workflowPausedLocally = false;
    let currentActivityText = '';
    let agentTurnStartedAt = 0;
    let activityTimer = null;
    let wsConnected = false;
    let approvalWaiting = false;
    let questionWaiting = false;
    let setupWorkflowMode = 'single';
    let lastWorkflowNoticeKey = '';

    /** Menu fallback for the Modern/Raw toggle (hidden on mobile). */
    function toggleAgentViewMode() {
      switchAgentViewMode(agentViewMode === 'modern' ? 'terminal' : 'modern');
    }

    function switchAgentViewMode(mode) {
      agentViewMode = mode;
      const modernBtn = document.getElementById('view-toggle-modern');
      const terminalBtn = document.getElementById('view-toggle-terminal');
      const modernView = document.getElementById('modern-agent-view');
      const terminalView = document.getElementById('agent-view');
      if (!modernBtn || !terminalBtn || !modernView || !terminalView) return;

      if (mode === 'modern') {
        modernBtn.classList.add('active');
        terminalBtn.classList.remove('active');
        modernView.classList.remove('hidden-view');
        terminalView.style.display = 'none';
        scrollModernToBottom();
      } else {
        modernBtn.classList.remove('active');
        terminalBtn.classList.add('active');
        modernView.classList.add('hidden-view');
        terminalView.style.display = 'block';
        initAgentTerm();
        if (agentFit) agentFit.fit();
      }
    }

    function toggleThinking() {
      const body = document.getElementById('thinking-body');
      const chevron = document.getElementById('thinking-chevron');
      if (!body || !chevron) return;
      body.classList.toggle('collapsed');
      chevron.classList.toggle('collapsed');
    }

    function isModernNearBottom() {
      const modernView = document.getElementById('modern-agent-view');
      if (!modernView) return true;
      return modernView.scrollHeight - modernView.scrollTop - modernView.clientHeight <= 80;
    }

    function updateScrollBottomPill() {
      const modernView = document.getElementById('modern-agent-view');
      const pill = document.getElementById('scroll-bottom-pill');
      if (!modernView || !pill) return;
      pill.style.display = isModernNearBottom() ? 'none' : 'block';
    }

    function scrollModernToBottom() {
      const modernView = document.getElementById('modern-agent-view');
      const pill = document.getElementById('scroll-bottom-pill');
      if (modernView) {
        modernView.scrollTop = modernView.scrollHeight;
      }
      if (pill) pill.style.display = 'none';
    }

    function escapeHtml(str) {
      return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function formatAttachmentBytes(bytes) {
      if (!Number.isFinite(bytes) || bytes < 0) return '';
      if (bytes < 1024) return bytes + ' B';
      if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
      return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    }

    function attachmentKindForFile(file) {
      const name = String(file.name || 'file');
      const ext = (name.split('.').pop() || '').toLowerCase();
      if (ATTACHMENT_IMAGE_MIME[ext]) return { kind: 'image', mime: ATTACHMENT_IMAGE_MIME[ext] };
      const type = String(file.type || '').toLowerCase();
      if (type === 'image/png' || type === 'image/jpeg' || type === 'image/webp' || type === 'image/gif') {
        return { kind: 'image', mime: type };
      }
      if (ATTACHMENT_DOC_MIME[ext]) return { kind: 'document', mime: ATTACHMENT_DOC_MIME[ext] };
      if (type === 'text/plain' || type === 'text/markdown' || type === 'text/csv' || type === 'application/json') {
        return { kind: 'document', mime: type };
      }
      return null;
    }

    function readFileAsDataUrl(file) {
      return new Promise(function (resolve, reject) {
        const reader = new FileReader();
        reader.onload = function () { resolve(String(reader.result || '')); };
        reader.onerror = function () { reject(reader.error || new Error('Could not read file')); };
        reader.readAsDataURL(file);
      });
    }

    function loadAttachmentImage(dataUrl) {
      return new Promise(function (resolve, reject) {
        const img = new Image();
        img.onload = function () { resolve(img); };
        img.onerror = function () { reject(new Error('Could not decode image')); };
        img.src = dataUrl;
      });
    }

    async function prepareAttachment(file) {
      const detected = attachmentKindForFile(file);
      if (!detected) throw new Error('Unsupported file type');
      if (file.size > MAX_ATTACHMENT_FILE_BYTES) {
        throw new Error('File is larger than ' + formatAttachmentBytes(MAX_ATTACHMENT_FILE_BYTES));
      }
      const dataUrl = await readFileAsDataUrl(file);
      const comma = dataUrl.indexOf(',');
      const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : '';
      if (detected.kind === 'document' || detected.mime === 'image/gif') {
        return {
          name: file.name,
          mime: detected.mime,
          size: file.size,
          kind: detected.kind,
          dataBase64: base64,
          previewUrl: detected.kind === 'image' ? dataUrl : '',
        };
      }

      const img = await loadAttachmentImage(dataUrl);
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      const scale = Math.min(1, ATTACHMENT_IMAGE_MAX_EDGE / Math.max(width, height));
      if (scale === 1 && file.size <= 2 * 1024 * 1024) {
        return {
          name: file.name,
          mime: detected.mime,
          size: file.size,
          kind: 'image',
          dataBase64: base64,
          previewUrl: dataUrl,
        };
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Could not prepare image');
      // Clipboard screenshots/UI captures are usually PNG: keep them lossless so
      // small text stays readable. Photos stay JPEG to control upload size.
      const preserveLossless = detected.mime === 'image/png';
      if (!preserveLossless) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const resized = preserveLossless ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.86);
      return {
        name: file.name,
        mime: preserveLossless ? 'image/png' : 'image/jpeg',
        size: Math.round((resized.length - resized.indexOf(',') - 1) * 0.75),
        kind: 'image',
        dataBase64: resized.slice(resized.indexOf(',') + 1),
        previewUrl: resized,
      };
    }

    function renderAttachmentChips() {
      const wrap = document.getElementById('attachment-chips');
      if (!wrap) return;
      wrap.innerHTML = '';
      pendingAttachments.forEach(function (att, index) {
        const chip = document.createElement('div');
        chip.className = 'attachment-chip' + (att.status === 'error' ? ' error' : '');
        if (att.previewUrl) {
          const img = document.createElement('img');
          img.src = att.previewUrl;
          img.alt = '';
          chip.appendChild(img);
        }
        const name = document.createElement('span');
        name.className = 'attachment-chip-name';
        name.textContent = att.name;
        name.title = att.name;
        chip.appendChild(name);
        const status = document.createElement('span');
        status.className = 'attachment-chip-status';
        if (att.status === 'preparing') status.textContent = 'preparing…';
        else if (att.status === 'uploading') status.textContent = 'uploading…';
        else if (att.status === 'error') status.textContent = att.error || 'failed';
        else status.textContent = formatAttachmentBytes(att.size);
        chip.appendChild(status);
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'attachment-chip-remove';
        remove.textContent = '×';
        remove.title = 'Remove attachment';
        remove.onclick = function () { removePendingAttachment(index); };
        chip.appendChild(remove);
        wrap.appendChild(chip);
      });
    }

    async function uploadAttachment(att) {
      att.status = 'uploading';
      att.error = '';
      renderAttachmentChips();
      try {
        const res = await fetch('/api/attachments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: att.name, mime: att.mime, dataBase64: att.dataBase64 }),
        });
        let data = null;
        try { data = await res.json(); } catch (err) { data = null; }
        if (!res.ok) throw new Error((data && data.error) || ('Upload failed (' + res.status + ')'));
        if (!data || !data.attachment) throw new Error('Upload returned no attachment');
        att.id = data.attachment.id;
        att.path = data.attachment.path;
        att.mime = data.attachment.mime;
        att.size = data.attachment.size;
        att.kind = data.attachment.kind;
        att.name = data.attachment.name || att.name;
        att.workspace = data.attachment.workspace || '';
        att.dataBase64 = '';
        att.status = 'ready';
      } catch (err) {
        att.status = 'error';
        att.error = err && err.message ? err.message : String(err);
      }
      renderAttachmentChips();
    }

    function handleAttachmentFiles(fileList) {
      const files = Array.prototype.slice.call(fileList || []);
      if (files.length === 0) return;
      const slots = MAX_PENDING_ATTACHMENTS - pendingAttachments.length;
      if (slots <= 0) {
        alert('You can attach up to ' + MAX_PENDING_ATTACHMENTS + ' files per prompt.');
        return;
      }
      if (files.length > slots) {
        alert('Only ' + slots + ' more attachment(s) can be added.');
      }
      files.slice(0, slots).forEach(function (file) {
        const att = {
          uid: ++attachmentUid,
          name: file.name || 'file',
          size: file.size || 0,
          kind: '',
          mime: '',
          status: 'preparing',
          error: '',
        };
        pendingAttachments.push(att);
        renderAttachmentChips();
        prepareAttachment(file).then(function (prepared) {
          if (pendingAttachments.indexOf(att) < 0) return;
          Object.assign(att, prepared);
          att.status = 'uploading';
          renderAttachmentChips();
          return uploadAttachment(att);
        }).catch(function (err) {
          if (pendingAttachments.indexOf(att) < 0) return;
          att.status = 'error';
          att.error = err && err.message ? err.message : String(err);
          renderAttachmentChips();
        });
      });
    }

    function removePendingAttachment(index) {
      if (index < 0 || index >= pendingAttachments.length) return;
      pendingAttachments.splice(index, 1);
      renderAttachmentChips();
    }

    function clearPendingAttachments() {
      pendingAttachments = [];
      renderAttachmentChips();
    }

    let isChatOnly = false;
    const PANE_STATE_KEY = 'mugil-pane-state-v2';

    function loadPaneState() {
      try {
        const raw = JSON.parse(localStorage.getItem(PANE_STATE_KEY) || '{}');
        return {
          filesOpen: raw.filesOpen === true,
          diffOpen: raw.diffOpen === true,
        };
      } catch (e) {
        return { filesOpen: false, diffOpen: false };
      }
    }

    function savePaneState() {
      try {
        const f = document.getElementById('files-pane');
        const d = document.getElementById('diff-pane');
        localStorage.setItem(PANE_STATE_KEY, JSON.stringify({
          filesOpen: Boolean(f && !f.classList.contains('collapsed')),
          diffOpen: Boolean(d && !d.classList.contains('collapsed')),
        }));
      } catch (e) { /* ignore */ }
    }

    function onPaneToggleClick(which) {
      if (isChatOnly) {
        openWorkspaceModal();
        return;
      }
      if (which === 'files') toggleFilesPane();
      else toggleDiffPane();
    }

    function renderModernEmptyState() {
      const stream = document.getElementById('modern-chat-stream');
      if (!stream) return;
      const existing = document.getElementById('modern-empty-state');
      if (existing) existing.remove();
      const wrap = document.createElement('div');
      wrap.className = 'modern-empty-state';
      wrap.id = 'modern-empty-state';
      const title = isChatOnly ? 'Ask anything' : 'Ready to build';
      const sub = isChatOnly
        ? 'General chat mode — no project folder attached. Your conversation is saved separately.'
        : 'Ask a question, inspect code, or make edits right from here.';
      const prompts = isChatOnly
        ? [
            'Explain a tricky concept simply',
            'Help me draft a clean technical spec',
            'Review a snippet I paste next',
            'Brainstorm architecture trade-offs',
          ]
        : [
            'Give me a quick tour of this project',
            'Find and fix the top bug here',
            'Summarize recent changes and risks',
            'Help plan my next feature',
          ];
      wrap.innerHTML =
        '<div class="modern-empty-mark" aria-hidden="true">' +
        '<svg viewBox="0 0 100 100" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="8">' +
        '<path d="M 21 36 C 32 36, 38 23, 51 23 C 64 23, 66 36, 78 33" stroke="#5EEAD4"/>' +
        '<path d="M 18 52 C 29 43, 39 43, 50 51.5 C 61 60, 71 59.5, 82 50" stroke="#2DD4BF"/>' +
        '<path d="M 18 68 C 29 59, 39 59, 50 67.5 C 61 76, 71 75.5, 82 66" stroke="#0E8FA3"/>' +
        '</svg></div>' +
        '<h2 class="modern-empty-title" id="modern-empty-title">' + escapeHtml(title) + '</h2>' +
        '<p class="modern-empty-sub" id="modern-empty-sub">' + escapeHtml(sub) + '</p>' +
        '<div class="modern-empty-suggestions" id="modern-empty-suggestions"></div>';
      const sug = wrap.querySelector('#modern-empty-suggestions');
      prompts.forEach(function (text) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'modern-suggest-chip';
        b.textContent = text;
        b.onclick = function () {
          const inp = document.getElementById('chat-input');
          if (!inp) return;
          inp.value = text;
          autoGrowComposer(inp);
          inp.focus();
        };
        sug.appendChild(b);
      });
      stream.appendChild(wrap);
    }

    function hideModernEmptyState() {
      const el = document.getElementById('modern-empty-state');
      if (el) el.remove();
    }

    function applyChatOnlyUi(enabled) {
      isChatOnly = Boolean(enabled);
      const chip = document.getElementById('chat-context-chip');
      const label = document.getElementById('chat-context-label');
      const menuLabel = document.getElementById('menu-chat-mode-label');
      const input = document.getElementById('chat-input');
      const statusWs = document.getElementById('status-workspace');
      const filesBtn = document.getElementById('toggle-files-btn');
      const diffBtn = document.getElementById('toggle-diff-btn');
      if (chip) chip.classList.toggle('chat-only', isChatOnly);
      if (isChatOnly) {
        if (chip && chip.firstChild) chip.firstChild.nodeValue = '💬 ';
        if (label) label.textContent = 'No project';
        if (menuLabel) menuLabel.textContent = '💬 No-Project Chat Mode: On';
        if (input) input.placeholder = 'Ask Mugil anything… (no project attached)';
        if (statusWs) {
          statusWs.textContent = 'Mode: Chat (no project)';
          statusWs.title = 'Click to open a project folder';
        }
        if (filesBtn) filesBtn.classList.add('chat-disabled');
        if (diffBtn) diffBtn.classList.add('chat-disabled');
        toggleFilesPane(false, true);
        toggleDiffPane(false, true);
      } else {
        const parts = (currentWorkspaceRoot || '').split(/[\\\\/]/).filter(Boolean);
        const base = parts[parts.length - 1] || 'Project';
        if (chip && chip.firstChild) chip.firstChild.nodeValue = '📁 ';
        if (label) label.textContent = base;
        if (menuLabel) menuLabel.textContent = '💬 No-Project Chat Mode: Off';
        if (input) input.placeholder = 'Ask Mugil…  (/ for commands, @ for files)';
        if (statusWs) {
          statusWs.textContent = 'Workspace: ' + base;
          statusWs.title = currentWorkspaceRoot || 'Click to view or switch workspace directory';
        }
        if (filesBtn) filesBtn.classList.remove('chat-disabled');
        if (diffBtn) diffBtn.classList.remove('chat-disabled');
      }
      if (document.getElementById('modern-empty-state')) {
        renderModernEmptyState();
      }
    }

    async function setChatOnlyMode(enabled) {
      const next = Boolean(enabled);
      try {
        const res = await fetch('/api/chat-mode', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enabled: next }),
        });
        const data = await res.json().catch(function () { return {}; });
        if (!res.ok) {
          alert(data.error || 'Could not switch chat mode');
          return false;
        }
        applyChatOnlyUi(next);
        resetModernWorkspaceView();
        if (!next) refreshFiles();
        return true;
      } catch (e) {
        return false;
      }
    }

    function toggleChatOnlyMode() {
      void setChatOnlyMode(!isChatOnly);
    }

    function resetModernWorkspaceView() {
      const stream = document.getElementById('modern-chat-stream');
      if (stream) stream.innerHTML = '';
      currentAssistantBubble = null;
      currentToolCard = null;
      sessionTurns = [];
      isThinking = false;
      thinkingStartTime = 0;
      if (thinkingTimer) {
        clearInterval(thinkingTimer);
        thinkingTimer = null;
      }
      const thinkingContainer = document.getElementById('thinking-container');
      if (thinkingContainer) thinkingContainer.style.display = 'none';
      const thinkingBody = document.getElementById('thinking-body');
      if (thinkingBody) thinkingBody.textContent = '';
      const thinkingBadge = document.getElementById('thinking-badge');
      if (thinkingBadge) thinkingBadge.textContent = '0s';
      const chips = document.getElementById('turn-chips');
      if (chips) {
        chips.innerHTML = '';
        chips.classList.remove('visible');
      }
      clearPendingAttachments();
      rawAgentBuffer = '';
      if (typeof agentTerm !== 'undefined' && agentTerm) agentTerm.clear();
      renderModernEmptyState();
      scrollModernToBottom();
    }

    async function waitForAttachmentUploads() {
      while (pendingAttachments.some(function (att) {
        return att.status === 'preparing' || att.status === 'uploading';
      })) {
        await new Promise(function (resolve) { setTimeout(resolve, 80); });
      }
    }

    (function initAttachmentInputs() {
      const zone = document.getElementById('quick-input-container');
      if (zone) {
        ['dragenter', 'dragover'].forEach(function (eventName) {
          zone.addEventListener(eventName, function (event) {
            if (event.dataTransfer && Array.prototype.indexOf.call(event.dataTransfer.types || [], 'Files') >= 0) {
              event.preventDefault();
              zone.classList.add('drag-over');
            }
          });
        });
        ['dragleave', 'dragend'].forEach(function (eventName) {
          zone.addEventListener(eventName, function () { zone.classList.remove('drag-over'); });
        });
        zone.addEventListener('drop', function (event) {
          if (event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files.length > 0) {
            event.preventDefault();
            zone.classList.remove('drag-over');
            handleAttachmentFiles(event.dataTransfer.files);
          }
        });
      }
      const input = document.getElementById('chat-input');
      if (input) {
        input.addEventListener('paste', function (event) {
          const cb = event.clipboardData;
          if (!cb) return;
          const files = [];
          if (cb.files && cb.files.length > 0) {
            for (let i = 0; i < cb.files.length; i++) files.push(cb.files[i]);
          } else if (cb.items && cb.items.length > 0) {
            for (let i = 0; i < cb.items.length; i++) {
              const item = cb.items[i];
              if (item && item.kind === 'file') {
                const f = item.getAsFile();
                if (f) files.push(f);
              }
            }
          }
          if (files.length > 0) {
            event.preventDefault();
            const named = files.map(function (f, idx) {
              if (f.name && f.name !== 'image.png' && f.name !== 'image.jpg' && f.name !== 'image.jpeg') return f;
              const ext = (f.type === 'image/jpeg') ? 'jpg' : (f.type === 'image/webp' ? 'webp' : (f.type === 'image/gif' ? 'gif' : 'png'));
              const stamp = new Date().toISOString().replace(/[:.]/g, '-');
              try { return new File([f], 'clipboard-' + stamp + '-' + (idx + 1) + '.' + ext, { type: f.type || 'image/png' }); } catch (e) { return f; }
            });
            handleAttachmentFiles(named);
          }
        });
      }
    })();

    function currentRoleMeta() {
      const st = workflowState;
      if (st && st.enabled && st.role && (st.status === 'running' || st.status === 'awaiting_decision')) {
        const isCoder = st.role === 'coder';
        return {
          role: st.role,
          label: isCoder ? 'Coder' : 'Critic',
          icon: isCoder ? '🛠' : '🧐',
          cls: isCoder ? 'role-coder' : 'role-critic',
          model: st.model || activeModelId || '',
        };
      }
      return { role: 'assistant', label: 'Assistant', icon: '🤖', cls: '', model: activeModelId || '' };
    }

    function setChatWorkflowRole(role) {
      const pane = document.getElementById('chat-pane');
      if (!pane) return;
      if (role) pane.setAttribute('data-workflow-role', role);
      else pane.removeAttribute('data-workflow-role');
    }

    function formatActivityElapsed(startedAt) {
      if (!startedAt) return '0s';
      const sec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
      if (sec < 60) return sec + 's';
      const mins = Math.floor(sec / 60);
      return mins + 'm ' + String(sec % 60).padStart(2, '0') + 's';
    }

    function updateActivityElapsed() {
      const bar = document.getElementById('agent-activity-bar');
      const el = document.getElementById('activity-elapsed');
      if (!bar || !el) return;
      el.textContent = formatActivityElapsed(bar._startedAt || 0);
    }

    function updateAgentActivity() {
      const bar = document.getElementById('agent-activity-bar');
      if (!bar) return;
      let visible = false;
      let stateName = 'running';
      let role = 'single';
      let headline = '';
      let detail = '';
      let cycle = '';
      let startedAt = 0;
      let showStop = true;
      const st = workflowState;
      const workflowRunning = Boolean(st && st.enabled && st.status === 'running');
      const workflowPaused = Boolean(st && st.enabled && st.status === 'awaiting_decision');
      if (!wsConnected && (agentBusy || workflowRunning)) {
        visible = true; stateName = 'error'; headline = 'Reconnecting…';
        detail = 'Connection lost. The activity state will be restored when Mugil IDE reconnects.';
        showStop = false;
      } else if (approvalWaiting) {
        visible = true; stateName = 'waiting'; role = 'user'; headline = 'Waiting for your approval';
        detail = 'A tool call needs your permission before the agent can continue.';
        showStop = false;
      } else if (questionWaiting) {
        visible = true; stateName = 'waiting'; role = 'user'; headline = 'Waiting for your answer';
        detail = 'The agent asked a question and needs your choice to continue.';
        showStop = false;
      } else if (workflowRunning) {
        visible = true; role = st.role || 'single';
        stateName = 'running';
        if (st.role === 'coder') headline = 'Coder working';
        else if (st.phase === 'planning') headline = 'Critic planning';
        else headline = 'Critic reviewing';
        detail = (st.model || '') + ' · ' + (currentActivityText || st.message || 'Working');
        cycle = 'Cycle ' + st.cycle + ' of ' + st.maxCycles;
        startedAt = st.roleStartedAt || st.startedAt || 0;
      } else if (workflowPaused) {
        visible = true; role = st.role || 'critic'; stateName = 'paused';
        headline = 'Waiting for your decision';
        detail = st.message || 'Review limit reached. Continue, accept, or stop.';
        cycle = 'Cycle ' + st.cycle + ' of ' + st.maxCycles;
        showStop = false;
      } else if (agentBusy) {
        visible = true; role = 'single'; stateName = 'running';
        headline = 'Model working';
        detail = (activeModelId || 'Model') + ' · ' + (currentActivityText || 'Thinking');
        startedAt = agentTurnStartedAt || Date.now();
      }
      bar.classList.toggle('visible', visible);
      bar.dataset.state = stateName;
      bar.dataset.role = role;
      bar._startedAt = startedAt;
      const head = document.getElementById('activity-headline');
      const det = document.getElementById('activity-detail');
      const cyc = document.getElementById('activity-cycle');
      const stop = document.getElementById('activity-stop-btn');
      if (head) head.textContent = headline;
      if (det) det.textContent = detail;
      if (cyc) { cyc.textContent = cycle; cyc.style.display = cycle ? '' : 'none'; }
      if (stop) stop.style.display = showStop && visible ? '' : 'none';
      if (visible) {
        updateActivityElapsed();
        if (!activityTimer) activityTimer = setInterval(updateActivityElapsed, 1000);
      } else if (activityTimer) {
        clearInterval(activityTimer);
        activityTimer = null;
      }
    }

    function updateDecisionPanel() {
      const panel = document.getElementById('workflow-decision-panel');
      if (!panel) return;
      const st = workflowState;
      const show = Boolean(st && st.enabled && st.status === 'awaiting_decision');
      panel.classList.toggle('visible', show);
      if (!show) return;
      const title = document.getElementById('decision-title');
      const summary = document.getElementById('decision-summary');
      const slider = document.getElementById('decision-cycle-slider');
      const sliderValue = document.getElementById('decision-cycle-value');
      const btn = document.getElementById('decision-continue-btn');
      if (title) {
        title.textContent = st.verdict === 'unclear'
          ? 'Critic verdict was unclear — your call is needed'
          : 'Review limit reached — your call is needed';
      }
      if (summary) {
        summary.textContent = st.unresolved || st.message || 'The workflow paused before making another model call.';
        summary.scrollTop = 0;
      }
      const maxCycles = (st.config && st.config.maxCycles) || st.maxCycles || 3;
      if (slider) {
        slider.max = String(Math.max(8, maxCycles, (st.cycle || 0) + 1));
        slider.value = String(maxCycles);
      }
      if (sliderValue) sliderValue.textContent = String(maxCycles);
      if (btn) btn.textContent = '▶ Continue for one cycle (next: ' + ((st.cycle || 0) + 1) + ')';
    }

    function onDecisionCycleSlider(value) {
      const v = Math.max(1, Math.min(20, parseInt(value, 10) || 3));
      const el = document.getElementById('decision-cycle-value');
      if (el) el.textContent = String(v);
      if (!workflowState || !workflowState.enabled) return;
      const cfg = Object.assign({}, workflowState.config || {}, { enabled: true, maxCycles: v });
      sendWorkflowConfig(cfg);
    }

    function continueDualWorkflow() {
      if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'workflow_continue' }));
      currentActivityText = '';
      agentTurnStartedAt = Date.now();
      setAgentBusy(true);
    }

    function acceptDualWorkflow() {
      if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'workflow_accept' }));
    }

    function stopDualWorkflow() {
      if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'workflow_stop' }));
    }

    function sendWorkflowConfig(cfg) {
      if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'set_workflow', config: cfg }));
    }

    function appendWorkflowResultCard(state) {
      const stream = document.getElementById('modern-chat-stream');
      if (!stream) return;
      const key = [state.status, state.cycle, state.verdict || '', state.startedAt || '', state.message || ''].join('|');
      if (key === lastWorkflowNoticeKey) return;
      lastWorkflowNoticeKey = key;
      const card = document.createElement('div');
      const unresolved = Boolean(state.unresolved);
      card.className = 'workflow-result-card' + (state.status === 'failed' ? ' failed' : (unresolved || state.status === 'stopped' ? ' unresolved' : ''));
      card.setAttribute('role', 'status');
      const title = document.createElement('div');
      title.className = 'workflow-result-title';
      if (state.status === 'failed') title.textContent = '⚠ Coder + Critic failed';
      else if (state.status === 'stopped') title.textContent = '■ Coder + Critic stopped';
      else if (state.verdict === 'pass') title.textContent = '✅ Critic approved · cycle ' + (state.cycle || 1) + ' of ' + (state.maxCycles || 1);
      else if (unresolved) title.textContent = '⚠ Finished with unresolved critic objections · cycle ' + (state.cycle || 1);
      else title.textContent = '✅ Coder + Critic finished';
      const body = document.createElement('div');
      body.className = 'workflow-result-body';
      body.textContent = (state.message || '') + (unresolved ? '\\n\\nUnresolved:\\n' + state.unresolved : '');
      card.append(title, body);
      const stick = isModernNearBottom();
      stream.appendChild(card);
      if (stick) scrollModernToBottom();
      else updateScrollBottomPill();
    }

    function applyWorkflowState(state) {
      workflowState = state && state.enabled ? state : (state || null);
      if (state && state.enabled && (state.status === 'completed' || state.status === 'stopped' || state.status === 'failed')) {
        appendWorkflowResultCard(state);
      }
      const runningOrPaused = Boolean(state && state.enabled && (state.status === 'running' || state.status === 'awaiting_decision'));
      setChatWorkflowRole(runningOrPaused && state.role ? state.role : null);
      if (state && state.enabled && state.status === 'running') {
        agentTurnStartedAt = state.startedAt || Date.now();
        currentActivityText = '';
      }
      if (state && state.enabled && (state.status === 'completed' || state.status === 'stopped' || state.status === 'failed')) {
        currentActivityText = '';
      }
      updateAgentActivity();
      updateDecisionPanel();
    }

    function appendAssistantText(text) {
      const modernChat = document.getElementById('modern-chat-stream');
      if (!modernChat) return;
      hideModernEmptyState();

      if (!currentAssistantBubble) {
        const role = currentRoleMeta();
        currentAssistantBubble = document.createElement('div');
        currentAssistantBubble.className = 'chat-bubble assistant ' + role.cls;
        currentAssistantBubble.setAttribute('data-role', role.role);
        currentAssistantBubble._rawMarkdown = '';
        const isLoc = currentIsLocalEngine;
        const engineBadge = isLoc
          ? '<span class="role-badge" style="color:var(--green);">💻 Local</span>'
          : '<span class="role-badge" style="color:var(--accent);">☁️ Cloud</span>';
        currentAssistantBubble.innerHTML = '<div class="chat-bubble-header"><div><span class="role-badge">' + role.icon + ' ' + escapeHtml(role.label) + '</span>' + engineBadge + '</div><span class="model-chip">' + escapeHtml(role.model || activeModelId || '') + '</span></div><div class="chat-bubble-content md-body"></div>';
        modernChat.appendChild(currentAssistantBubble);
        currentActivityText = 'Writing response';
        updateAgentActivity();
      }
      // Accumulate synchronously; render on the next animation frame (throttled
      // for long answers) so streamed chunks never re-parse the whole message
      // once per token (T5).
      currentAssistantBubble._rawMarkdown += text;
      queueAssistantRender(currentAssistantBubble);
    }

    let pendingAssistantRender = null;
    let lastAssistantRenderAt = 0;
    function renderAssistantBubbleNow(bubble) {
      if (!bubble || !bubble.isConnected) return;
      const contentEl = bubble.querySelector('.chat-bubble-content');
      if (!contentEl) return;
      const raw = bubble._rawMarkdown || '';
      if (typeof MugilModernView !== 'undefined') {
        contentEl.innerHTML = MugilModernView.renderStream
          ? MugilModernView.renderStream(raw)
          : MugilModernView.render(raw);
      } else {
        // Fail open: plain escaped text when the vendored renderer is absent.
        contentEl.textContent = raw;
      }
      lastAssistantRenderAt = Date.now();
      if (isModernNearBottom()) scrollModernToBottom();
      else updateScrollBottomPill();
    }
    function queueAssistantRender(bubble) {
      if (pendingAssistantRender && pendingAssistantRender.bubble === bubble) return;
      if (pendingAssistantRender && pendingAssistantRender.timer) clearTimeout(pendingAssistantRender.timer);
      const rawLen = (bubble._rawMarkdown || '').length;
      const minInterval = document.hidden ? 250 : rawLen > 12000 ? 110 : rawLen > 4000 ? 55 : 16;
      const wait = Math.max(0, minInterval - (Date.now() - lastAssistantRenderAt));
      const entry = { bubble: bubble, timer: null };
      pendingAssistantRender = entry;
      const run = function () {
        if (pendingAssistantRender === entry) pendingAssistantRender = null;
        renderAssistantBubbleNow(bubble);
      };
      if (wait <= 16 && typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(run);
      } else {
        entry.timer = setTimeout(run, wait || 16);
      }
    }
    function cancelPendingAssistantRender(bubble) {
      if (!pendingAssistantRender) return;
      if (bubble && pendingAssistantRender.bubble !== bubble) return;
      if (pendingAssistantRender.timer) clearTimeout(pendingAssistantRender.timer);
      pendingAssistantRender = null;
    }
    /** Renders any frame-queued assistant text immediately (tests / final flushes). */
    function flushAssistantRender() {
      if (!pendingAssistantRender) return;
      const entry = pendingAssistantRender;
      if (entry.timer) clearTimeout(entry.timer);
      pendingAssistantRender = null;
      renderAssistantBubbleNow(entry.bubble);
    }

    function parseToolCall(text) {
      const match = /^⚡\\s*Tool Call:\\s*([A-Za-z0-9_.:-]+)\\s*(?:\\((.*)\\))?$/s.exec(
        String(text == null ? '' : text).replace(/\\r/g, '').trim(),
      );
      if (!match) return null;
      return { name: match[1], args: String(match[2] || '').trim() };
    }

    function parseToolResult(text) {
      const match = /^([✓✗])\\s*Tool (?:Result|Error):\\s*([\\s\\S]*)$/.exec(
        String(text == null ? '' : text).replace(/\\r/g, '').trim(),
      );
      if (!match) return null;
      return { ok: match[1] === '✓', result: match[2].trim() };
    }

    function renderToolCall(tool) {
      const modernChat = document.getElementById('modern-chat-stream');
      if (!modernChat) return;
      hideModernEmptyState();
      const stick = isModernNearBottom();
      currentAssistantBubble = null;

      const role = currentRoleMeta();
      currentActivityText = 'Running tool ' + (tool.name || 'tool');
      updateAgentActivity();
      const card = document.createElement('details');
      card.className = 'tool-call-card ' + role.cls;
      card.setAttribute('data-role', role.role);
      const summary = document.createElement('summary');
      const status = document.createElement('span');
      status.className = 'tool-status';
      status.textContent = '⚡';
      const name = document.createElement('span');
      name.className = 'tool-name';
      name.textContent = tool.name;
      const args = document.createElement('span');
      args.className = 'tool-args';
      args.textContent = tool.args ? '(' + tool.args + ')' : '';
      args.title = tool.args || '';
      summary.append(status, name, args);

      const body = document.createElement('div');
      body.className = 'tool-body';
      const result = document.createElement('pre');
      result.className = 'tool-result';
      result.textContent = 'Waiting for result…';
      body.append(result);
      card.append(summary, body);
      modernChat.appendChild(card);
      currentToolCard = { card, status, result };

      if (stick) scrollModernToBottom();
      else updateScrollBottomPill();
    }

    function updateToolResult(res) {
      if (!currentToolCard) renderToolCall({ name: 'tool', args: '' });
      if (!currentToolCard) return;
      const { card, status, result } = currentToolCard;
      status.textContent = res.ok ? '✓' : '✗';
      status.classList.toggle('ok', res.ok);
      status.classList.toggle('error', !res.ok);
      card.classList.toggle('error', !res.ok);
      result.textContent = res.result || (res.ok ? 'done' : 'failed');
    }

    function renderFinalAssistantResponse(turn) {
      if (!turn || typeof turn.response !== 'string' || !turn.response.trim()) return;
      if (typeof MugilModernView === 'undefined') return;
      const stream = document.getElementById('modern-chat-stream');
      if (!stream) return;

      let bubble = currentAssistantBubble;
      if (!bubble || !bubble.isConnected || !bubble.classList.contains('assistant')) {
        currentAssistantBubble = null;
        appendAssistantText('');
        bubble = currentAssistantBubble;
      }
      if (!bubble) return;

      cancelPendingAssistantRender(bubble);
      const stick = isModernNearBottom();
      // The verdict marker drives the workflow state machine; keep it out of the visible answer.
      const displayResponse = String(turn.response).replace(/^\\s*REVIEW_VERDICT\\s*:\\s*(PASS|CHANGES[_ ]REQUIRED)\\s*$/gim, '').trim();
      bubble._rawMarkdown = displayResponse;
      let content = bubble.querySelector('.chat-bubble-content');
      if (!content) {
        content = document.createElement('div');
        content.className = 'chat-bubble-content md-body';
        bubble.appendChild(content);
      }
      content.innerHTML = MugilModernView.render(displayResponse);
      currentAssistantBubble = null;
      if (stick) scrollModernToBottom();
      else updateScrollBottomPill();
    }

    function renderModernStreamChunk(rawChunk) {
      if (!rawChunk) return;
      const clean = (typeof MugilModernView !== 'undefined' ? MugilModernView.sanitizeAnsi(rawChunk) : rawChunk).replace(/\\x1b\\[[0-9;]*[a-zA-Z]/g, '');
      const modernChat = document.getElementById('modern-chat-stream');
      const thinkingContainer = document.getElementById('thinking-container');
      const thinkingBody = document.getElementById('thinking-body');
      const thinkingBadge = document.getElementById('thinking-badge');
      if (!modernChat) return;
      const stick = isModernNearBottom();

      // Detect <think> tag
      if (clean.includes('<think>')) {
        isThinking = true;
        currentActivityText = 'Thinking';
        updateAgentActivity();
        thinkingStartTime = Date.now();
        if (thinkingContainer) thinkingContainer.style.display = 'block';
        if (thinkingBody) thinkingBody.textContent = '';
        if (thinkingBadge) thinkingBadge.textContent = '0.0s';
        if (thinkingTimer) clearInterval(thinkingTimer);
        thinkingTimer = setInterval(() => {
          if (isThinking && thinkingBadge) {
            thinkingBadge.textContent = ((Date.now() - thinkingStartTime) / 1000).toFixed(1) + 's';
          }
        }, 100);
      }

      if (isThinking) {
        if (clean.includes('</think>')) {
          const parts = clean.split('</think>');
          if (thinkingBody) thinkingBody.textContent += parts[0].replace('<think>', '');
          isThinking = false;
          if (thinkingTimer) {
            clearInterval(thinkingTimer);
            thinkingTimer = null;
          }
          if (thinkingBadge) {
            thinkingBadge.textContent = 'Thought for ' + ((Date.now() - thinkingStartTime) / 1000).toFixed(1) + 's';
          }
          if (parts[1] && parts[1].trim()) {
            appendAssistantText(parts[1].trim());
          }
        } else {
          if (thinkingBody) thinkingBody.textContent += clean.replace('<think>', '');
        }
        if (stick) scrollModernToBottom();
        else updateScrollBottomPill();
        return;
      }

      // Tool calls/results are rendered as collapsed grey cards, not chat text.
      const toolCall = parseToolCall(clean);
      if (toolCall) {
        renderToolCall(toolCall);
        return;
      }
      const toolResult = parseToolResult(clean);
      if (toolResult) {
        updateToolResult(toolResult);
        return;
      }

      // Check if user input echo
      if (clean.startsWith('👤') || clean.startsWith('User:') || clean.startsWith('> ') || (clean.includes('Turn #') && clean.includes('User'))) {
        hideModernEmptyState();
        const bubble = document.createElement('div');
        bubble.className = 'chat-bubble user';
        bubble.innerHTML = '<div class="chat-bubble-header"><span class="role-badge">👤 You</span></div><div class="chat-bubble-content">' + escapeHtml(clean) + '</div>';
        modernChat.appendChild(bubble);
        currentAssistantBubble = null;
        if (stick) scrollModernToBottom();
        else updateScrollBottomPill();
        return;
      }

      if (clean.trim()) {
        appendAssistantText(clean);
      }
    }

    // Remote Device Stream Modal Handlers
    async function openRemoteStreamModal() {
      const modal = document.getElementById('remote-stream-modal');
      if (!modal) return;
      modal.classList.add('open');
      const qrDisplay = document.getElementById('qr-code-display');
      const linkInput = document.getElementById('remote-stream-link');
      const countEl = document.getElementById('remote-clients-count');
      try {
        const res = await fetch('/api/session/remote-stream');
        if (res.ok) {
          const data = await res.json();
          if (data.qrSvg && qrDisplay) {
            qrDisplay.innerHTML = data.qrSvg;
          }
          const link = data.primaryNetworkUrl || data.localUrl;
          if (linkInput) linkInput.value = link;
          if (countEl) countEl.textContent = (data.connectedClients || 1) + ' client(s) connected';
          renderRemoteFirewall(data.firewall, data.hostLocal);
        } else {
          const fwText = document.getElementById('remote-firewall-status');
          if (fwText) fwText.textContent = 'Could not check firewall state.';
        }
      } catch (err) {
        if (qrDisplay) qrDisplay.innerHTML = '<span style="color:#ff7b72;font-size:11px;">Failed to load QR code</span>';
      }
    }

    let lastFirewallInfo = null;
    function renderRemoteFirewall(fw, hostLocal) {
      lastFirewallInfo = fw || null;
      const statusEl = document.getElementById('remote-firewall-status');
      const actions = document.getElementById('remote-firewall-actions');
      const allowBtn = document.getElementById('remote-firewall-allow');
      const removeBtn = document.getElementById('remote-firewall-remove');
      const note = document.getElementById('remote-firewall-note');
      if (!statusEl || !actions || !note) return;
      if (!fw) {
        statusEl.textContent = 'Firewall state unavailable.';
        actions.style.display = 'none';
        note.style.display = 'none';
        return;
      }
      let color = 'var(--text)';
      let prefix = '🛡 ';
      if (fw.ready === true) { color = 'var(--green)'; prefix = '✅ '; }
      else if (fw.ready === false) { color = 'var(--role-waiting)'; prefix = '⚠ '; }
      statusEl.style.color = color;
      statusEl.textContent = prefix + fw.summary;
      const localHost = Boolean(hostLocal);
      const showButtons = localHost && fw.canChange && fw.remoteBound !== false;
      actions.style.display = showButtons ? 'flex' : 'none';
      if (allowBtn) allowBtn.style.display = fw.rulePresent === true ? 'none' : '';
      if (removeBtn) removeBtn.style.display = fw.rulePresent === true ? '' : 'none';
      const notes = [];
      if (!localHost) notes.push('This page is open on another device. Ask the person at the host computer to open Stream Session and allow access there.');
      if (fw.canChange && localHost && fw.rulePresent !== true) notes.push('Windows will ask for administrator approval. Scope: TCP for this Mugil executable only, Private networks only, local subnet only — works across random session ports. Mugil never enables Public access.');
      if (fw.publicConnections && fw.publicConnections.length > 0) notes.push('Public network detected (' + fw.publicConnections.join(', ') + '). Switch it to Private in Windows Settings if this is your home Wi-Fi.');
      if (fw.manualCommand && (!fw.canChange || !localHost)) notes.push('Manual alternative: ' + fw.manualCommand);
      if (fw.remoteBound === false) notes.push('Network binding is disabled. Restart without --no-remote (and without --no-remote-like host restrictions) to expose the session.');
      note.textContent = notes.join(' ');
      note.style.display = notes.length ? 'block' : 'none';
    }

    async function changeRemoteFirewall(action) {
      const statusEl = document.getElementById('remote-firewall-status');
      const allowBtn = document.getElementById('remote-firewall-allow');
      const removeBtn = document.getElementById('remote-firewall-remove');
      if (statusEl) { statusEl.style.color = 'var(--text)'; statusEl.textContent = action === 'allow' ? 'Waiting for Windows administrator approval…' : 'Waiting for Windows administrator approval to remove the rule…'; }
      if (allowBtn) allowBtn.disabled = true;
      if (removeBtn) removeBtn.disabled = true;
      try {
        const res = await fetch('/api/network/firewall', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Mugil-Host-Action': '1' },
          body: JSON.stringify({ action: action }),
        });
        const data = await res.json().catch(function () { return {}; });
        if (data.firewall) renderRemoteFirewall(data.firewall, true);
        if (!res.ok || data.ok === false) {
          const msg = data.error || (data.cancelled ? 'Windows permission request was cancelled.' : 'Firewall change failed.');
          const note = document.getElementById('remote-firewall-note');
          if (statusEl) { statusEl.style.color = 'var(--role-waiting)'; statusEl.textContent = '⚠ ' + msg; }
          if (note && data.firewall) { note.textContent = data.firewall.summary + ' ' + (data.firewall.manualCommand ? 'Manual alternative: ' + data.firewall.manualCommand : ''); note.style.display = 'block'; }
        }
        const modal = document.getElementById('remote-stream-modal');
        if (modal && modal.classList.contains('open')) {
          // Refresh QR/link: when access just became ready, show the LAN URL.
          const linkRes = await fetch('/api/session/remote-stream');
          if (linkRes.ok) {
            const d = await linkRes.json();
            const linkInput = document.getElementById('remote-stream-link');
            if (linkInput) linkInput.value = d.primaryNetworkUrl || d.localUrl;
            if (d.firewall) renderRemoteFirewall(d.firewall, d.hostLocal);
          }
        }
      } catch (err) {
        if (statusEl) { statusEl.style.color = 'var(--red)'; statusEl.textContent = '⚠ ' + (err && err.message ? err.message : String(err)); }
      } finally {
        if (allowBtn) allowBtn.disabled = false;
        if (removeBtn) removeBtn.disabled = false;
      }
    }

    function closeRemoteStreamModal() {
      const modal = document.getElementById('remote-stream-modal');
      if (modal) modal.classList.remove('open');
    }

    function copyRemoteStreamLink() {
      const input = document.getElementById('remote-stream-link');
      if (!input || !input.value) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(input.value).then(() => {
          alert('Secret streaming link copied to clipboard!');
        }).catch(() => {
          input.select();
          document.execCommand('copy');
          alert('Secret streaming link copied to clipboard!');
        });
      } else {
        input.select();
        document.execCommand('copy');
        alert('Secret streaming link copied to clipboard!');
      }
    }

    // Mobile Dock View Switcher (Single Full-Screen Pane, No Vertical Stacking)
    function switchMobileView(view) {
      document.querySelectorAll('.mobile-dock-btn').forEach(btn => btn.classList.remove('active'));
      const activeBtn = document.getElementById('dock-' + view);
      if (activeBtn) activeBtn.classList.add('active');

      const filesPane = document.getElementById('files-pane');
      const chatPane = document.getElementById('chat-pane');
      const diffPane = document.getElementById('diff-pane');
      if (!filesPane || !chatPane || !diffPane) return;

      if (view === 'agent') {
        chatPane.classList.remove('mobile-hidden');
        filesPane.classList.add('mobile-hidden');
        diffPane.classList.add('mobile-hidden');
        switchLeftTab('agent');
        switchAgentViewMode('modern');
      } else if (view === 'pty') {
        chatPane.classList.remove('mobile-hidden');
        filesPane.classList.add('mobile-hidden');
        diffPane.classList.add('mobile-hidden');
        switchLeftTab('pty');
      } else if (view === 'browser') {
        chatPane.classList.remove('mobile-hidden');
        filesPane.classList.add('mobile-hidden');
        diffPane.classList.add('mobile-hidden');
        switchLeftTab('browser');
      } else if (view === 'files') {
        filesPane.classList.remove('mobile-hidden');
        filesPane.classList.remove('collapsed');
        chatPane.classList.add('mobile-hidden');
        diffPane.classList.add('mobile-hidden');
        switchRightTab('files');
      } else if (view === 'diff') {
        diffPane.classList.remove('mobile-hidden');
        diffPane.classList.remove('collapsed');
        chatPane.classList.add('mobile-hidden');
        filesPane.classList.add('mobile-hidden');
        switchRightTab('diff');
      }
      notifyResize();
      syncBrowserSubscription();
    }

    // Toggle Panes on Desktop/Tablet
    function toggleFilesPane(forceOpen, skipPersist) {
      const pane = document.getElementById('files-pane');
      const resizer = document.getElementById('resizer-files');
      const btn = document.getElementById('toggle-files-btn');
      if (!pane) return;
      const willCollapse = forceOpen === true ? false : (forceOpen === false ? true : !pane.classList.contains('collapsed'));
      pane.classList.toggle('collapsed', willCollapse);
      if (resizer) resizer.style.display = willCollapse ? 'none' : '';
      if (btn) btn.classList.toggle('active', !willCollapse);
      if (!skipPersist) savePaneState();
      notifyResize();
    }

    function toggleDiffPane(forceOpen, skipPersist) {
      const pane = document.getElementById('diff-pane');
      const resizer = document.getElementById('resizer-diff');
      const btn = document.getElementById('toggle-diff-btn');
      if (!pane) return;
      const willCollapse = forceOpen === true ? false : (forceOpen === false ? true : !pane.classList.contains('collapsed'));
      pane.classList.toggle('collapsed', willCollapse);
      if (resizer) resizer.style.display = willCollapse ? 'none' : '';
      if (btn) btn.classList.toggle('active', !willCollapse);
      if (!skipPersist) savePaneState();
      notifyResize();
    }

    // Split Panes Resizers (Files and Diff panels)
    function initResizer() {
      const resizerFiles = document.getElementById('resizer-files');
      const resizerDiff = document.getElementById('resizer-diff');
      const filesPane = document.getElementById('files-pane');
      const diffPane = document.getElementById('diff-pane');
      const workspace = document.getElementById('workspace');
      if (!workspace) return;

      if (resizerFiles && filesPane) {
        let isResizingFiles = false;
        resizerFiles.addEventListener('mousedown', (e) => {
          e.preventDefault();
          isResizingFiles = true;
          resizerFiles.classList.add('active');
          document.body.style.cursor = 'col-resize';
          document.body.style.userSelect = 'none';
        });

        window.addEventListener('mousemove', (e) => {
          if (!isResizingFiles) return;
          const rect = workspace.getBoundingClientRect();
          const newW = e.clientX - rect.left;
          if (newW >= 160 && newW <= rect.width * 0.45) {
            filesPane.style.width = newW + 'px';
            filesPane.style.flex = '0 0 ' + newW + 'px';
            notifyResize();
          }
        });

        window.addEventListener('mouseup', () => {
          if (isResizingFiles) {
            isResizingFiles = false;
            resizerFiles.classList.remove('active');
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
            notifyResize();
          }
        });
      }

      if (resizerDiff && diffPane) {
        let isResizingDiff = false;
        resizerDiff.addEventListener('mousedown', (e) => {
          e.preventDefault();
          isResizingDiff = true;
          resizerDiff.classList.add('active');
          document.body.style.cursor = 'col-resize';
          document.body.style.userSelect = 'none';
        });

        window.addEventListener('mousemove', (e) => {
          if (!isResizingDiff) return;
          const rect = workspace.getBoundingClientRect();
          const newW = rect.right - e.clientX;
          if (newW >= 200 && newW <= rect.width * 0.55) {
            diffPane.style.width = newW + 'px';
            diffPane.style.flex = '0 0 ' + newW + 'px';
            notifyResize();
          }
        });

        window.addEventListener('mouseup', () => {
          if (isResizingDiff) {
            isResizingDiff = false;
            resizerDiff.classList.remove('active');
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
            notifyResize();
          }
        });
      }

      // Check mobile viewport on load: start with Files and Diff panes hidden
      if (window.innerWidth <= 768) {
        if (filesPane) filesPane.classList.add('mobile-hidden');
        if (diffPane) diffPane.classList.add('mobile-hidden');
      }
    }

    let lastGeneratedFileUrl = "";
    let lastGeneratedFilePath = "";
    let imageGenCatalog = { providers: [], advertisedImageModels: [], selected: { provider: "", model: "" }, activeChatModel: "", activeChatProvider: "" };

    function setImageGenStatus(text, kind) {
      const statusEl = document.getElementById("imagegen-status");
      if (!statusEl) return;
      statusEl.style.display = "block";
      statusEl.style.whiteSpace = "pre-wrap";
      if (kind === "error") {
        statusEl.style.background = "rgba(248, 81, 73, 0.15)";
        statusEl.style.color = "var(--red, #f85149)";
      } else if (kind === "success") {
        statusEl.style.background = "rgba(46, 160, 67, 0.15)";
        statusEl.style.color = "var(--green, #3fb950)";
      } else if (kind === "warn") {
        statusEl.style.background = "rgba(210, 153, 34, 0.15)";
        statusEl.style.color = "var(--yellow, #d29922)";
      } else {
        statusEl.style.background = "rgba(88, 166, 255, 0.15)";
        statusEl.style.color = "var(--accent, #58a6ff)";
      }
      statusEl.textContent = text;
    }

    function getSelectedImageGenModel() {
      const modelSelectVal = document.getElementById("imagegen-model")?.value || "";
      if (modelSelectVal === "__custom__") {
        return (document.getElementById("imagegen-custom-model")?.value || "").trim();
      }
      return modelSelectVal.trim();
    }

    function updateImageGenSavedLabel() {
      const el = document.getElementById("imagegen-saved-label");
      if (!el) return;
      const sel = imageGenCatalog.selected || {};
      if (sel.provider && sel.model) {
        el.textContent = "Saved: " + sel.provider + " · " + sel.model;
      } else if (sel.provider === "mock") {
        el.textContent = "Saved: mock · mock-svg";
      } else {
        el.textContent = "No saved image model — select a provider and model below.";
      }
    }

    function findImageGenProvider(id) {
      return (imageGenCatalog.providers || []).find(p => p.id === id) || null;
    }

    function isModelVerifiedInCatalog(prov, modelId) {
      if (!prov || !modelId) return false;
      if (prov.id === "mock") return true;
      return (prov.imageModels || []).some(m => m.id === modelId);
    }

    function updateImageGenCatalogAdvice() {
      const adviceEl = document.getElementById("imagegen-catalog-advice");
      const confirmWrap = document.getElementById("imagegen-confirm-wrap");
      const confirmText = document.getElementById("imagegen-confirm-text");
      const confirmBox = document.getElementById("imagegen-confirm-checkbox");
      const provId = (document.getElementById("imagegen-provider")?.value || "").trim();
      const modelId = getSelectedImageGenModel();
      const prov = findImageGenProvider(provId);

      if (adviceEl) {
        adviceEl.innerHTML = "";
        const globalAdv = imageGenCatalog.advertisedImageModels || [];
        if (!prov) {
          if (globalAdv.length > 0) {
            adviceEl.style.display = "block";
            const heading = document.createElement("div");
            heading.style.cssText = "font-weight:600; color:var(--accent); margin-bottom:6px;";
            heading.textContent = "Image-generation capable models already advertised by your API catalog (" + globalAdv.length + "):";
            adviceEl.appendChild(heading);
            const chipWrap = document.createElement("div");
            chipWrap.style.cssText = "display:flex; flex-wrap:wrap; gap:6px;";
            globalAdv.slice(0, 16).forEach(m => {
              const btn = document.createElement("button");
              btn.type = "button";
              btn.className = "btn";
              btn.style.cssText = "font-size:11px; padding:2px 8px;";
              btn.textContent = m.provider + " · " + m.id + (m.isMoe ? " [MoE]" : "");
              btn.onclick = () => selectImageGenProviderAndModel(m.provider, m.id);
              chipWrap.appendChild(btn);
            });
            adviceEl.appendChild(chipWrap);
          } else {
            adviceEl.style.display = "none";
          }
        } else if (prov.id === "mock") {
          adviceEl.style.display = "none";
        } else {
          const imgModels = prov.imageModels || [];
          adviceEl.style.display = "block";
          if (imgModels.length > 0) {
            const heading = document.createElement("div");
            heading.style.cssText = "font-weight:600; color:var(--accent); margin-bottom:6px;";
            heading.textContent = prov.name + " catalog lists " + imgModels.length + " image-generation capable model(s):";
            adviceEl.appendChild(heading);
            const chipWrap = document.createElement("div");
            chipWrap.style.cssText = "display:flex; flex-wrap:wrap; gap:6px;";
            imgModels.slice(0, 16).forEach(m => {
              const btn = document.createElement("button");
              btn.type = "button";
              btn.className = "btn";
              btn.style.cssText = "font-size:11px; padding:2px 8px;";
              btn.textContent = m.id + (m.isMoe ? " [MoE]" : "");
              if (m.id === modelId) btn.classList.add("btn-primary");
              btn.onclick = () => selectImageGenProviderAndModel(prov.id, m.id);
              chipWrap.appendChild(btn);
            });
            adviceEl.appendChild(chipWrap);
          } else {
            const msg = document.createElement("div");
            msg.style.color = "var(--yellow, #d29922)";
            if (!prov.catalogChecked && prov.catalogError) {
              msg.textContent = "Could not inspect " + prov.name + "'s live model catalog (" + prov.catalogError + "). Please ensure your selected model is capable of image generation before running.";
            } else {
              msg.textContent = prov.name + "'s catalog does not advertise image-generation capabilities. Please ensure your selected model is capable of image generation before running.";
            }
            adviceEl.appendChild(msg);
          }
        }
      }

      if (confirmWrap && confirmText && confirmBox) {
        if (!prov || prov.id === "mock" || !modelId) {
          confirmWrap.style.display = "none";
          confirmBox.checked = false;
        } else if (isModelVerifiedInCatalog(prov, modelId)) {
          confirmWrap.style.display = "none";
          confirmBox.checked = false;
        } else {
          confirmWrap.style.display = "flex";
          const imgModels = prov.imageModels || [];
          confirmText.textContent = imgModels.length > 0
            ? '"' + modelId + '" is not marked image-generation capable in ' + prov.name + "'s catalog. I confirm it supports image generation."
            : 'I confirm "' + modelId + '" is capable of image generation on ' + prov.name + '.';
        }
      }
    }

    function renderImageGenProviders() {
      const provSelect = document.getElementById("imagegen-provider");
      if (!provSelect) return;
      const list = imageGenCatalog.providers || [];
      let current = provSelect.value || imageGenCatalog.selected?.provider || "";
      if (!current) {
        const withImg = list.find(p => p.id !== "mock" && p.configured && (p.imageModels || []).length > 0);
        const activeProv = list.find(p => p.id === (imageGenCatalog.activeChatProvider || "").toLowerCase() && p.configured);
        const withAny = list.find(p => p.id !== "mock" && p.configured && (p.allModels || []).length > 0);
        current = (withImg || activeProv || withAny)?.id || "";
      }
      provSelect.innerHTML = "";
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "Select a provider...";
      provSelect.appendChild(placeholder);
      list.forEach(p => {
        const opt = document.createElement("option");
        opt.value = p.id;
        const imgCount = (p.imageModels || []).length;
        const allCount = (p.allModels || []).length;
        const statusTag = p.id === "mock"
          ? " [Offline]"
          : p.id === "pollinations"
            ? " [Free]"
            : p.configured
              ? (imgCount > 0 ? " [" + imgCount + " image model(s)]" : allCount > 0 ? " [" + allCount + " model(s)]" : " [Ready]")
              : " [Key needed]";
        opt.textContent = p.name + statusTag;
        provSelect.appendChild(opt);
      });
      provSelect.value = list.some(p => p.id === current) ? current : "";
      onImageGenProviderChange(imageGenCatalog.selected?.model || "", true);
    }

    async function refreshImageGenProviderCatalog(provId) {
      if (!provId || provId === "mock") return;
      try {
        const res = await fetch("/api/image-models?provider=" + encodeURIComponent(provId));
        if (!res.ok) return;
        const data = await res.json();
        const updated = (data.providers || []).find(p => p.id === provId);
        if (!updated) return;
        const idx = (imageGenCatalog.providers || []).findIndex(p => p.id === provId);
        if (idx >= 0) imageGenCatalog.providers[idx] = updated;
        else imageGenCatalog.providers.push(updated);
        const currentModel = getSelectedImageGenModel();
        onImageGenProviderChange(currentModel, true);
      } catch (_) {
        // non-blocking
      }
    }

    function onImageGenProviderChange(preferredModel, skipRefresh) {
      const provSelect = document.getElementById("imagegen-provider");
      const modelSelect = document.getElementById("imagegen-model");
      const customInput = document.getElementById("imagegen-custom-model");
      const noteEl = document.getElementById("imagegen-provider-note");
      if (!provSelect || !modelSelect) return;
      const provId = (provSelect.value || "").trim();
      const prov = findImageGenProvider(provId);
      if (noteEl) {
        if (!prov) {
          noteEl.textContent = "No default fallback — pick a provider explicitly.";
        } else if (prov.id === "mock") {
          noteEl.textContent = "Generates a local offline vector SVG.";
        } else if (prov.id === "pollinations") {
          noteEl.textContent = "Free keyless endpoint — live model list queried from Pollinations.";
        } else if (prov.configured) {
          noteEl.textContent = (prov.imageModels || []).length > 0
            ? (prov.imageModels || []).length + " image-gen capable model(s) listed by live catalog."
            : "API key configured. Live catalog did not flag image-gen models.";
        } else {
          noteEl.textContent = "Missing " + (prov.requiresKey || "API key") + " — add it in Accounts & Keys.";
        }
      }
      modelSelect.innerHTML = "";
      if (!prov) {
        const opt = document.createElement("option");
        opt.value = "";
        opt.textContent = "Select a provider first...";
        modelSelect.appendChild(opt);
        if (customInput) {
          customInput.value = "";
          customInput.style.display = "none";
        }
        updateImageGenCatalogAdvice();
        return;
      }
      if (prov.id !== "mock") {
        const pickOpt = document.createElement("option");
        pickOpt.value = "";
        pickOpt.textContent = "Select a model...";
        modelSelect.appendChild(pickOpt);
      }
      const imgModels = prov.imageModels || [];
      const imgIds = new Set(imgModels.map(m => m.id));
      const otherModels = (prov.allModels || []).filter(m => !imgIds.has(m.id));
      if (imgModels.length > 0) {
        const grp = document.createElement("optgroup");
        grp.label = prov.id === "mock" ? "Offline" : "Image-generation capable (catalog)";
        imgModels.forEach(m => {
          const opt = document.createElement("option");
          opt.value = m.id;
          opt.textContent = (m.name || m.id) + (m.isMoe ? " [MoE]" : "");
          grp.appendChild(opt);
        });
        modelSelect.appendChild(grp);
      }
      if (otherModels.length > 0) {
        const grp = document.createElement("optgroup");
        grp.label = "Other provider models (confirm image gen)";
        otherModels.slice(0, 100).forEach(m => {
          const opt = document.createElement("option");
          opt.value = m.id;
          opt.textContent = m.name || m.id;
          grp.appendChild(opt);
        });
        modelSelect.appendChild(grp);
      }
      if (prov.id !== "mock") {
        const customOpt = document.createElement("option");
        customOpt.value = "__custom__";
        customOpt.textContent = "Custom model ID...";
        modelSelect.appendChild(customOpt);
      }
      const allKnownIds = new Set([...imgModels, ...otherModels].map(m => m.id));
      const targetModel = typeof preferredModel === "string" ? preferredModel.trim() : "";
      if (targetModel) {
        if (allKnownIds.has(targetModel)) {
          modelSelect.value = targetModel;
          if (customInput) { customInput.value = ""; customInput.style.display = "none"; }
        } else if (prov.id !== "mock") {
          modelSelect.value = "__custom__";
          if (customInput) { customInput.value = targetModel; customInput.style.display = "block"; }
        }
      } else if (prov.id === "mock" && imgModels[0]) {
        modelSelect.value = imgModels[0].id;
        if (customInput) { customInput.value = ""; customInput.style.display = "none"; }
      } else {
        modelSelect.value = "";
        if (customInput) { customInput.value = ""; customInput.style.display = "none"; }
      }
      updateImageGenCatalogAdvice();
      if (!skipRefresh && prov.configured && !prov.catalogChecked) {
        void refreshImageGenProviderCatalog(prov.id);
      }
    }

    function onImageGenModelChange() {
      const modelSelect = document.getElementById("imagegen-model");
      const customInput = document.getElementById("imagegen-custom-model");
      if (!modelSelect || !customInput) return;
      if (modelSelect.value === "__custom__") {
        customInput.style.display = "block";
        customInput.focus();
      } else {
        customInput.style.display = "none";
      }
      const confirmBox = document.getElementById("imagegen-confirm-checkbox");
      if (confirmBox) confirmBox.checked = false;
      updateImageGenCatalogAdvice();
    }

    function selectImageGenProviderAndModel(providerId, modelId) {
      const provSelect = document.getElementById("imagegen-provider");
      if (!provSelect) return;
      provSelect.value = providerId;
      onImageGenProviderChange(modelId, true);
      setImageGenStatus("Selected " + providerId + " · " + modelId + ". Click Save Selection or Generate Image.", "info");
    }

    function useActiveChatModelForImageGen() {
      const chatModel = (imageGenCatalog.activeChatModel || activeModelId || "").trim();
      const chatProv = (imageGenCatalog.activeChatProvider || "").trim().toLowerCase();
      if (!chatModel) {
        setImageGenStatus("No active chat model is currently selected.", "warn");
        return;
      }
      const matchProv = findImageGenProvider(chatProv);
      const provSelect = document.getElementById("imagegen-provider");
      if (matchProv && provSelect) {
        provSelect.value = matchProv.id;
        onImageGenProviderChange(chatModel, true);
        setImageGenStatus("Prefilled active chat model: " + matchProv.id + " · " + chatModel + ".", "info");
      } else {
        const modelSelect = document.getElementById("imagegen-model");
        const customInput = document.getElementById("imagegen-custom-model");
        if (provSelect && !provSelect.value) {
          setImageGenStatus('Active chat provider "' + (chatProv || 'unknown') + '" is not an image provider. Pick a provider first, then paste model ID: ' + chatModel, "warn");
          return;
        }
        if (modelSelect) modelSelect.value = "__custom__";
        if (customInput) {
          customInput.style.display = "block";
          customInput.value = chatModel;
        }
        updateImageGenCatalogAdvice();
        setImageGenStatus("Prefilled model ID: " + chatModel + ".", "info");
      }
    }

    async function loadImageGenCatalog() {
      try {
        const res = await fetch("/api/image-models");
        if (!res.ok) throw new Error("Failed to load image model catalog");
        const data = await res.json();
        imageGenCatalog = data;
        renderImageGenProviders();
        updateImageGenSavedLabel();
      } catch (err) {
        setImageGenStatus("Error loading image model list: " + err.message, "error");
      }
    }

    async function saveImageGenPreference() {
      const providerVal = (document.getElementById("imagegen-provider")?.value || "").trim();
      const modelVal = getSelectedImageGenModel();
      if (!providerVal || (providerVal !== "mock" && !modelVal)) {
        setImageGenStatus("Select both a provider and a model before saving.", "error");
        return;
      }
      try {
        const res = await fetch("/api/image-config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ provider: providerVal, model: modelVal || "mock-svg" }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || "Failed to save selection");
        imageGenCatalog.selected = data.selected;
        updateImageGenSavedLabel();
        setImageGenStatus("✓ Saved image generation model: " + data.selected.provider + " · " + data.selected.model, "success");
      } catch (err) {
        setImageGenStatus("Error: " + err.message, "error");
      }
    }

    function openImageGenModal() {
      document.getElementById("image-gen-modal").classList.add("open");
      const customInput = document.getElementById("imagegen-custom-model");
      if (customInput) {
        customInput.oninput = () => {
          const confirmBox = document.getElementById("imagegen-confirm-checkbox");
          if (confirmBox) confirmBox.checked = false;
          updateImageGenCatalogAdvice();
        };
      }
      void loadImageGenCatalog();
      const input = document.getElementById("imagegen-prompt");
      if (input) setTimeout(() => input.focus(), 50);
    }

    function closeImageGenModal() {
      document.getElementById("image-gen-modal").classList.remove("open");
    }

    async function triggerImageGeneration() {
      const prompt = document.getElementById("imagegen-prompt").value.trim();
      const pathVal = document.getElementById("imagegen-path").value.trim();
      const sizeVal = document.getElementById("imagegen-size").value;
      const styleVal = document.getElementById("imagegen-style").value;
      const providerVal = (document.getElementById("imagegen-provider")?.value || "").trim();
      const modelVal = getSelectedImageGenModel();
      const prov = findImageGenProvider(providerVal);
      const verified = isModelVerifiedInCatalog(prov, modelVal);
      const confirmed = Boolean(document.getElementById("imagegen-confirm-checkbox")?.checked);
      const submitBtn = document.getElementById("imagegen-submit-btn");
      const previewEl = document.getElementById("imagegen-preview");
      const previewImg = document.getElementById("imagegen-preview-img");

      if (!prompt) {
        setImageGenStatus("Please enter a prompt description.", "error");
        return;
      }
      if (!providerVal || (providerVal !== "mock" && !modelVal)) {
        setImageGenStatus("Please select both a provider and a model. Automatic default fallback is disabled.", "error");
        return;
      }
      if (providerVal !== "mock" && !verified && !confirmed) {
        updateImageGenCatalogAdvice();
        setImageGenStatus('Please check the confirmation box above to confirm "' + modelVal + '" supports image generation, or pick one of the catalog-advised models.', "warn");
        return;
      }

      setImageGenStatus("⏳ Generating image with " + providerVal + " · " + (modelVal || "mock-svg") + "...", "info");
      submitBtn.disabled = true;
      previewEl.style.display = "none";

      try {
        const res = await fetch("/api/generate-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt,
            path: pathVal || undefined,
            size: sizeVal,
            style: styleVal || undefined,
            provider: providerVal,
            model: modelVal || (providerVal === "mock" ? "mock-svg" : undefined),
            persist: true,
            confirmed: verified || confirmed,
          }),
        });
        const data = await res.json();
        if (res.status === 409 && data.needsConfirmation) {
          if (prov && Array.isArray(data.advisedModels)) {
            prov.imageModels = data.advisedModels;
          }
          updateImageGenCatalogAdvice();
          setImageGenStatus(data.error || "Please confirm this model supports image generation.", "warn");
          return;
        }
        if (!res.ok || !data.ok) {
          throw new Error(data.error || "Failed to generate image");
        }

        const result = data.result;
        imageGenCatalog.selected = { provider: providerVal, model: modelVal || "mock-svg" };
        updateImageGenSavedLabel();
        lastGeneratedFileUrl = data.fileUrl;
        lastGeneratedFilePath = result.path;

        const usedModel = result.model ? " · " + result.model : "";
        let msg = "✓ Generated successfully via " + result.provider + usedModel + " (" + result.width + "x" + result.height + ", " + result.format + ", " + result.sizeBytes + " bytes)";
        if (data.undoNote) msg += "\\n(" + data.undoNote + ")";
        setImageGenStatus(msg, "success");

        previewImg.src = data.fileUrl + "&t=" + Date.now();
        document.getElementById("imagegen-download-link").href = data.fileUrl;
        document.getElementById("imagegen-download-link").download = result.path.split("/").pop();
        previewEl.style.display = "block";

        if (typeof loadFiles === "function") loadFiles();
      } catch (err) {
        setImageGenStatus("Error: " + err.message, "error");
      } finally {
        submitBtn.disabled = false;
      }
    }

    function openGeneratedInViewer() {
      if (lastGeneratedFilePath) {
        closeImageGenModal();
        openFile(lastGeneratedFilePath);
      }
    }

    let currentThinkingLevel = "medium";

    function highlightThinkingButtons(lvl) {
      currentThinkingLevel = lvl || "medium";
      ["off", "low", "medium", "high"].forEach(k => {
        const btn = document.getElementById("thinking-btn-" + k);
        if (!btn) return;
        if (k === currentThinkingLevel) btn.classList.add("btn-primary");
        else btn.classList.remove("btn-primary");
      });
    }

    function setThinkingLevel(lvl) {
      highlightThinkingButtons(lvl);
    }

    function checkModelThinkingSupport(modelId) {
      const m = (allAvailableModels || []).find(x => x.id === modelId);
      const badge = document.getElementById("setup-thinking-support-badge");
      const container = document.getElementById("setup-thinking-container");
      const isSupported = m ? Boolean(m.supportsThinking) : false;
      if (badge) {
        badge.textContent = isSupported ? "Supported by Model" : "Standard (Non-Thinking)";
        badge.style.color = isSupported ? "var(--cyan)" : "var(--text-dim)";
      }
    }
    let currentTurboMode = false;
    let activeLeftTab = 'agent';
    let activeRightTab = 'files';
    let activeModelTab = 'local';
    let lastBrowserState = null;
    let lastBrowserFrame = null;
    let browserSessionSeen = false;
    let agentTerm, ptyTerm;
    let agentFit, ptyFit;
    let rawAgentBuffer = '';
    const RAW_AGENT_BUFFER_MAX = 256 * 1024;
    function bufferRawAgentData(data) {
      rawAgentBuffer = (rawAgentBuffer + data).slice(-RAW_AGENT_BUFFER_MAX);
    }
    let ws;
    let availableLocalModels = [];
    let availableCloudModels = [];
    let allAvailableModels = [];
    let activeModelId = '';
    let workspaceFiles = [];
    let sessionTurns = [];
    let modifiedFiles = [];
    let currentSelectedPath = '';

    function getProviderBadgeInfo(provider, providerLabel) {
      const p = (provider || '').toLowerCase();
      // The API-supplied providerLabel is authoritative. Fixed names below are
      // only offline/legacy fallbacks when a provider did not return one.
      const label = String(providerLabel || '').trim();
      const iconForProvider = {
        openrouter: '🪐', openai: '🟩', anthropic: '🟧', vercel: '▲', cloudflare: '🟠',
        together: '🤝', llamacpp: '💻', ollama: '🦙', lmstudio: '🧪', local: '💻',
      };
      if (p === 'opencode') {
        const logo = label.toLowerCase().includes('zen') ? '⚡' : '🌐';
        if (label) return { logo: logo, name: label, short: label };
        return { logo: '🌐', name: 'OpenCode', short: 'OpenCode' };
      }
      if (Object.prototype.hasOwnProperty.call(iconForProvider, p)) {
        if (label) return { logo: iconForProvider[p], name: label, short: label };
      }
      if (label) return { logo: iconForProvider[p] || '☁️', name: label, short: label };
      const fallbacks = {
        openrouter: 'OpenRouter', openai: 'OpenAI', anthropic: 'Anthropic', vercel: 'Vercel AI',
        cloudflare: 'Cloudflare', together: 'Together AI', llamacpp: 'llama.cpp', ollama: 'Ollama',
        lmstudio: 'LM Studio', local: 'Local AI',
      };
      return { logo: iconForProvider[p] || '☁️', name: fallbacks[p] || provider || 'Cloud', short: fallbacks[p] || provider || 'Cloud' };
    }

    function updateHeaderModelDisplay(modelId, provider) {
      if (!modelId) return;
      activeModelId = modelId;
      const m = (allAvailableModels || []).find(x => x.id === modelId)
        || (availableCloudModels || []).find(x => x.id === modelId)
        || (availableLocalModels || []).find(x => x.id === modelId);
      const prov = getProviderBadgeInfo((m && m.provider) || provider, m && m.providerLabel);
      const displayModel = m && m.name ? m.name : modelId;
      
      const engModelEl = document.getElementById('header-engine-model');
      if (engModelEl) {
        engModelEl.textContent = prov.logo + ' ' + displayModel;
        engModelEl.title = prov.name + ': ' + modelId;
      }
      const headActiveEl = document.getElementById('header-active-model');
      if (headActiveEl) {
        headActiveEl.textContent = prov.logo + ' [' + prov.name + '] ' + displayModel;
      }
      const subEl = document.getElementById('sub-active-model');
      if (subEl) subEl.textContent = modelId;
    }

    // --- UI Font Scaling & Zoom ---
    let currentZoom = parseFloat(localStorage.getItem('mugil_ui_zoom') || '1.0');
    if (isNaN(currentZoom) || currentZoom < 0.7 || currentZoom > 2.0) currentZoom = 1.0;

    function applyZoom(zoom) {
      currentZoom = Math.min(1.8, Math.max(0.8, Math.round(zoom * 100) / 100));
      localStorage.setItem('mugil_ui_zoom', currentZoom.toString());
      document.documentElement.style.setProperty('--font-scale', currentZoom.toString());
      const zoomLabel = document.getElementById('zoom-label');
      if (zoomLabel) zoomLabel.textContent = Math.round(currentZoom * 100) + '%';
      const termFont = Math.round(14 * currentZoom);
      if (agentTerm) {
        agentTerm.options.fontSize = termFont;
        if (agentFit) agentFit.fit();
      }
      if (ptyTerm) {
        ptyTerm.options.fontSize = termFont;
        if (ptyFit) ptyFit.fit();
      }
      notifyResize();
    }

    function changeZoom(delta) {
      applyZoom(currentZoom + delta);
    }

    // Apply saved zoom immediately on load
    document.documentElement.style.setProperty('--font-scale', currentZoom.toString());
    window.addEventListener('DOMContentLoaded', () => {
      const zoomLabel = document.getElementById('zoom-label');
      if (zoomLabel) zoomLabel.textContent = Math.round(currentZoom * 100) + '%';
    });

    // Keyboard shortcuts for zooming (Ctrl + / Ctrl - / Ctrl 0)
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        changeZoom(0.1);
      } else if ((e.ctrlKey || e.metaKey) && (e.key === '-' || e.key === '_')) {
        e.preventDefault();
        changeZoom(-0.1);
      } else if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault();
        applyZoom(1.0);
      }
    });

    function initAgentTerm() {
      if (agentTerm) return;
      const termFontSize = Math.round(14 * currentZoom);
      const themeConfig = THEMES[currentTheme] || THEMES['mugil-teal'];
      const activePalette = themeConfig.xterm;
      agentTerm = new Terminal({
        cursorBlink: false,
        disableStdin: true,
        fontSize: termFontSize,
        fontFamily: 'Consolas, "Fira Code", "Courier New", monospace',
        theme: {
          cursor: 'transparent',
          ...activePalette
        }
      });
      agentFit = new FitAddon.FitAddon();
      agentTerm.loadAddon(agentFit);
      if (window.WebLinksAddon && window.WebLinksAddon.WebLinksAddon) {
        agentTerm.loadAddon(new window.WebLinksAddon.WebLinksAddon());
      }
      agentTerm.open(document.getElementById('agent-view'));
      agentFit.fit();

      // Forward Ctrl+C from agentTerm to cancel active turns
      agentTerm.attachCustomKeyEventHandler(e => {
        if (e.ctrlKey && e.key === 'c' && e.type === 'keydown') {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'agent_input', data: '\x03' }));
          }
          return false;
        }
        return true;
      });

      document.getElementById('agent-view').addEventListener('click', () => {
        if (!window.getSelection().toString()) {
          const chatInput = document.getElementById('chat-input');
          if (chatInput) chatInput.focus();
        }
      });

      agentTerm.onData(data => {
        // Output-only view: only forward Ctrl+C cancel signal
        if (data === '\x03' && ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'agent_input', data }));
        }
      });

      if (rawAgentBuffer) {
        const replay = rawAgentBuffer;
        rawAgentBuffer = '';
        agentTerm.write(replay);
        agentTerm.scrollToBottom();
      }
    }

    function initTerminals() {
      const termFontSize = Math.round(14 * currentZoom);
      const themeConfig = THEMES[currentTheme] || THEMES['mugil-teal'];
      const activePalette = themeConfig.xterm;

      ptyTerm = new Terminal({
        cursorBlink: true,
        fontSize: termFontSize,
        fontFamily: 'Consolas, "Fira Code", "Courier New", monospace',
        theme: {
          cursor: activePalette.green || '#3fb950',
          ...activePalette
        }
      });
      ptyFit = new FitAddon.FitAddon();
      ptyTerm.loadAddon(ptyFit);
      if (window.WebLinksAddon && window.WebLinksAddon.WebLinksAddon) {
        ptyTerm.loadAddon(new window.WebLinksAddon.WebLinksAddon());
      }
      ptyTerm.open(document.getElementById('pty-view'));

      ptyTerm.onData(data => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'pty_input', data }));
        }
      });

      window.addEventListener('resize', () => {
        if (activeLeftTab === 'agent') {
          if (agentViewMode === 'terminal' && agentFit) agentFit.fit();
        } else if (activeLeftTab === 'pty' && ptyFit) {
          ptyFit.fit();
        }
        notifyResize();
      });
    }

    function revealBrowserPane() {
      if (activeLeftTab === 'browser') return;
      if (window.innerWidth <= 768) switchMobileView('browser');
      else switchLeftTab('browser');
    }

    function applyBrowserState(state) {
      if (!state || typeof state !== 'object') return;
      const firstActivity = !browserSessionSeen && (state.busy || state.active);
      if (state.busy || state.active) browserSessionSeen = true;
      if (!state.active && !state.busy) browserSessionSeen = false;
      lastBrowserState = state;
      const badge = document.getElementById('browser-mode-badge');
      const status = document.getElementById('browser-status-text');
      const title = document.getElementById('browser-page-title');
      const url = document.getElementById('browser-page-url');
      const diag = document.getElementById('browser-diag');
      const action = document.getElementById('browser-last-action');
      const img = document.getElementById('browser-frame-img');
      const empty = document.getElementById('browser-empty-state');
      const emptyTitle = document.getElementById('browser-empty-title');
      const active = Boolean(state.active);
      const busy = Boolean(state.busy);
      if (badge) {
        badge.classList.remove('error');
        if (state.lastError) {
          badge.textContent = 'ERROR';
          badge.classList.remove('live');
          badge.classList.add('error');
        } else {
          badge.textContent = busy
            ? (active ? 'WORKING' : 'STARTING')
            : (active ? (state.headless ? 'HEADLESS' : 'HEADED') : 'OFFLINE');
          badge.classList.toggle('live', active && !busy);
        }
      }
      if (status) {
        if (state.lastError) status.textContent = String(state.lastError).replace(/^Error:\\s*/i, '');
        else if (busy) status.textContent = (state.lastAction || 'Working') + '…';
        else status.textContent = active ? 'Live session' : 'No browser session';
      }
      if (title) title.textContent = state.title || (active ? 'Untitled page' : 'No page');
      if (url) {
        if (document.activeElement !== url) url.value = state.url || '';
        url.title = state.url || '';
      }
      if (diag) {
        const d = state.diagnostics || {};
        diag.textContent = 'JS ' + (d.exceptions || 0) + ' · Console ' + (d.consoleErrors || 0) + ' · Net ' + (d.networkErrors || 0);
      }
      if (action) action.textContent = state.lastAction ? 'Last action: ' + state.lastAction : '';
      if (emptyTitle) {
        emptyTitle.textContent = active
          ? (busy ? 'Capturing browser frame…' : 'Waiting for the page frame…')
          : 'No browser session yet.';
      }
      if (!active) {
        lastBrowserFrame = null;
        if (img) {
          img.removeAttribute('src');
          img.style.display = 'none';
        }
        if (empty) empty.style.display = 'flex';
      }
      // Reveal the pane the first time a browser session starts, so the user
      // sees what the agent is doing instead of a silent background browser.
      if (firstActivity) revealBrowserPane();
    }

    function applyBrowserFrame(frame) {
      if (!frame || typeof frame.dataUrl !== 'string' || !frame.dataUrl.startsWith('data:image/jpeg;base64,')) return;
      const firstFrame = !browserSessionSeen;
      browserSessionSeen = true;
      lastBrowserFrame = frame;
      const img = document.getElementById('browser-frame-img');
      const empty = document.getElementById('browser-empty-state');
      if (img) {
        img.src = frame.dataUrl;
        img.style.display = 'block';
      }
      if (empty) empty.style.display = 'none';
      if (!lastBrowserState || !lastBrowserState.url) {
        const title = document.getElementById('browser-page-title');
        const url = document.getElementById('browser-page-url');
        if (title && frame.title) title.textContent = frame.title;
        if (url && frame.url) {
          if (document.activeElement !== url) url.value = frame.url;
          url.title = frame.url;
        }
      }
      const emptyTitle = document.getElementById('browser-empty-title');
      if (emptyTitle) emptyTitle.textContent = frame.title || 'Browser page';
      if (firstFrame) revealBrowserPane();
    }

    function normalizeBrowserUrl(raw) {
      const value = String(raw || '').trim();
      if (!value) return '';
      return /^https?:\\/\\//i.test(value) ? value : 'http://' + value;
    }

    function openBrowserUrl() {
      const input = document.getElementById('browser-page-url');
      const target = normalizeBrowserUrl(input ? input.value : '');
      if (!target || !ws || ws.readyState !== WebSocket.OPEN) return;
      ws.send(JSON.stringify({ type: 'browser_open', url: target }));
    }

    function refreshBrowserFrame() {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'browser_refresh' }));
      }
    }

    function closeBrowserSession() {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'browser_close' }));
      }
    }

    function openBrowserExternally() {
      const input = document.getElementById('browser-page-url');
      const raw =
        (lastBrowserState && lastBrowserState.url) ||
        (lastBrowserFrame && lastBrowserFrame.url) ||
        (input ? input.value : '');
      const target = normalizeBrowserUrl(raw);
      if (!target) return;
      try {
        const u = new URL(target);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
        window.open(u.toString(), '_blank', 'noopener,noreferrer');
      } catch (e) {
        // ignore malformed URLs
      }
    }

    function switchLeftTab(tab) {
      activeLeftTab = tab;
      document.getElementById('tab-agent').classList.toggle('active', tab === 'agent');
      document.getElementById('tab-pty').classList.toggle('active', tab === 'pty');
      const browserTab = document.getElementById('tab-browser');
      if (browserTab) browserTab.classList.toggle('active', tab === 'browser');
      const toggleBar = document.querySelector('.view-mode-toggle-bar');
      if (toggleBar) toggleBar.style.display = tab === 'agent' ? 'flex' : 'none';

      const modernView = document.getElementById('modern-agent-view');
      const agentView = document.getElementById('agent-view');
      const ptyView = document.getElementById('pty-view');
      const browserView = document.getElementById('browser-view');

      if (tab === 'agent') {
        if (ptyView) {
          ptyView.classList.remove('active');
          ptyView.style.display = 'none';
        }
        if (browserView) {
          browserView.classList.remove('active');
          browserView.style.display = 'none';
        }
        if (agentViewMode === 'modern') {
          if (modernView) modernView.classList.remove('hidden-view');
          if (agentView) {
            agentView.classList.remove('active');
            agentView.style.display = 'none';
          }
          scrollModernToBottom();
        } else {
          if (modernView) modernView.classList.add('hidden-view');
          if (agentView) {
            agentView.classList.add('active');
            agentView.style.display = 'block';
          }
          initAgentTerm();
          if (agentFit) agentFit.fit();
        }
        const chatInput = document.getElementById('chat-input');
        if (chatInput) chatInput.focus();
      } else if (tab === 'browser') {
        if (modernView) modernView.classList.add('hidden-view');
        if (agentView) {
          agentView.classList.remove('active');
          agentView.style.display = 'none';
        }
        if (ptyView) {
          ptyView.classList.remove('active');
          ptyView.style.display = 'none';
        }
        if (browserView) {
          browserView.classList.add('active');
          browserView.style.display = 'flex';
        }
      } else {
        if (modernView) modernView.classList.add('hidden-view');
        if (agentView) {
          agentView.classList.remove('active');
          agentView.style.display = 'none';
        }
        if (browserView) {
          browserView.classList.remove('active');
          browserView.style.display = 'none';
        }
        if (ptyView) {
          ptyView.classList.add('active');
          ptyView.style.display = 'block';
        }
        if (ptyFit) ptyFit.fit();
        if (ptyTerm) ptyTerm.focus();
      }

      setTimeout(() => {
        if (tab === 'agent') {
          if (agentViewMode === 'terminal' && agentFit) agentFit.fit();
        } else if (tab === 'pty') {
          if (ptyFit) ptyFit.fit();
          if (ptyTerm) ptyTerm.focus();
        }
        notifyResize();
      }, 40);
      syncBrowserSubscription();
    }

    function switchRightTab(tab) {
      activeRightTab = tab;
      const tabFiles = document.getElementById('tab-files');
      const tabViewer = document.getElementById('tab-viewer');
      const tabDiff = document.getElementById('tab-diff');
      const tabGraph = document.getElementById('tab-graph');

      if (tabFiles) tabFiles.classList.toggle('active', tab === 'files');
      if (tabViewer) tabViewer.classList.toggle('active', tab === 'viewer');
      if (tabDiff) tabDiff.classList.toggle('active', tab === 'diff');
      if (tabGraph) tabGraph.classList.toggle('active', tab === 'graph');

      const vFiles = document.getElementById('view-files');
      const vViewer = document.getElementById('view-viewer');
      const vDiff = document.getElementById('view-diff');
      const vGraph = document.getElementById('view-graph');

      if (vFiles) vFiles.classList.toggle('active', tab === 'files');
      if (vViewer) vViewer.classList.toggle('active', tab === 'viewer');
      if (vDiff) vDiff.classList.toggle('active', tab === 'diff');
      if (vGraph) vGraph.classList.toggle('active', tab === 'graph');

      if (window.innerWidth <= 768) {
        if (tab === 'files' || tab === 'graph') {
          switchMobileView('files');
        } else if (tab === 'viewer' || tab === 'diff') {
          switchMobileView('diff');
        }
      } else {
        if (tab === 'files' || tab === 'graph') {
          toggleFilesPane(true);
          if (tab === 'graph') loadGraph();
        } else if (tab === 'viewer' || tab === 'diff') {
          toggleDiffPane(true);
          if (tab === 'diff') loadDiffs();
        }
      }
    }

    function notifyResize() {
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      if (activeLeftTab === 'agent' && agentTerm) {
        ws.send(JSON.stringify({ type: 'resize_agent', cols: agentTerm.cols, rows: agentTerm.rows }));
      } else if (activeLeftTab === 'pty' && ptyTerm) {
        ws.send(JSON.stringify({ type: 'resize_pty', cols: ptyTerm.cols, rows: ptyTerm.rows }));
      }
    }

    function sendAgentCmd(cmd, attachments) {
      if (ws && ws.readyState === WebSocket.OPEN) {
        // NOTE: this line lives inside a TS template literal, so escape
        // sequences are evaluated once before the browser sees them. Two
        // backslashes here ship a real carriage return (good); one backslash
        // ships a literal backslash-r and the submit never fires.
        const payload = { type: 'agent_input', data: cmd + '\\r' };
        if (attachments && attachments.length > 0) payload.attachments = attachments;
        ws.send(JSON.stringify(payload));
      }
    }

    // Auto-grow the prompt textarea: 44px minimum, grows with content, caps at
    // 35% of the viewport (max 220px), then scrolls internally. Runs on input and
    // after every clear so a sent prompt resets to one line (no fixed height).
    function autoGrowComposer(el) {
      if (!el) return;
      var maxHeight = Math.max(120, Math.min(220, Math.round(window.innerHeight * 0.35)));
      el.style.height = 'auto';
      var next = Math.min(el.scrollHeight, maxHeight);
      el.style.height = Math.max(44, next) + 'px';
      el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
    }
    (function initComposerAutoGrow() {
      var el = document.getElementById('chat-input');
      if (el) autoGrowComposer(el);
    })();

    function handleQuickInput(e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        submitQuickInput();
      }
    }

    // A turn is "busy" between submit and the server's next status/turn_complete
    // frame. The server is the source of truth (status.busy, sent on turn start,
    // cancel and completion); the optimistic set below only covers the gap
    // before the first frame lands so Stop is clickable immediately.
    let agentBusy = false;
    // After Stop, wait briefly for the engine's abort to unwind. If a provider
    // stream ignores the abort, recycle the WebSocket into a fresh agent
    // session so the next prompt is never rejected as "still processing".
    let stopSettlePending = false;
    let stopSettleTimer = null;
    let fastReconnectOnce = false;
    function clearStopSettle() {
      stopSettlePending = false;
      if (stopSettleTimer) {
        clearTimeout(stopSettleTimer);
        stopSettleTimer = null;
      }
    }
    function setAgentBusy(busy) {
      const wasBusy = agentBusy;
      agentBusy = Boolean(busy);
      if (agentBusy && !wasBusy) {
        agentTurnStartedAt = Date.now();
        currentActivityText = '';
      }
      if (!agentBusy) {
        currentActivityText = '';
        agentTurnStartedAt = 0;
      }
      const btn = document.getElementById('stop-btn');
      const sendBtn = document.getElementById('send-btn');
      if (btn) btn.style.display = agentBusy ? '' : 'none';
      if (sendBtn) sendBtn.style.display = agentBusy ? 'none' : '';
      const busyEl = document.getElementById('status-busy');
      if (busyEl) busyEl.style.display = agentBusy ? '' : 'none';
      const dot = document.getElementById('status-dot');
      if (dot && ws && ws.readyState === WebSocket.OPEN) {
        dot.style.background = agentBusy ? 'var(--accent)' : 'var(--green)';
      }
      updateAgentActivity();
    }
    function stopAgentTurn() {
      const wasWorkflow =
        workflowState && workflowState.enabled && workflowState.status === 'running';
      if (ws && ws.readyState === WebSocket.OPEN) {
        if (wasWorkflow) {
          ws.send(JSON.stringify({ type: 'workflow_stop' }));
        } else {
          ws.send(JSON.stringify({ type: 'cancel_turn' }));
        }
      }
      setAgentBusy(false);
      if (wasWorkflow || !ws || ws.readyState !== WebSocket.OPEN) return;
      clearStopSettle();
      stopSettlePending = true;
      const settleSocket = ws;
      stopSettleTimer = setTimeout(() => {
        stopSettleTimer = null;
        if (!stopSettlePending) return;
        stopSettlePending = false;
        if (ws !== settleSocket) return;
        // Abort never unwound: recycle the socket -> fresh AgentRepl session.
        fastReconnectOnce = true;
        try {
          if (ws) ws.close();
        } catch (e) { /* ignore */ }
        const statusEl = document.getElementById('connection-status');
        if (statusEl) statusEl.textContent = 'Reconnecting…';
      }, 800);
    }

    // --- Kill Server (stops the backend process, not just the turn) ---
    let serverShutdown = false;
    function openKillServerModal() {
      document.getElementById('kill-server-modal').classList.add('open');
      // Default focus to Cancel: the destructive action must be deliberate.
      document.getElementById('kill-server-cancel')?.focus();
    }
    function closeKillServerModal() {
      document.getElementById('kill-server-modal').classList.remove('open');
    }
    async function confirmKillServer() {
      const btn = document.getElementById('kill-server-confirm');
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Stopping…';
      }
      // Stop reconnecting before the socket drops so the UI never flashes
      // "Disconnected (Reconnecting...)" after an intentional shutdown.
      serverShutdown = true;
      /** True when the socket has dropped, i.e. the backend really is gone. */
      const socketDropped = () =>
        new Promise((resolve) => {
          if (!ws || ws.readyState === WebSocket.CLOSED) return resolve(true);
          const timer = setTimeout(() => resolve(ws.readyState === WebSocket.CLOSED), 2000);
          ws.addEventListener(
            'close',
            () => {
              clearTimeout(timer);
              resolve(true);
            },
            { once: true },
          );
        });
      try {
        const res = await fetch('/api/shutdown', { method: 'POST' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
      } catch (err) {
        // A lost reply usually means the process exited before it could answer;
        // that is success, not failure. Only report an error if we are still
        // connected afterwards.
        if (!(await socketDropped())) {
          serverShutdown = false;
          if (btn) {
            btn.disabled = false;
            btn.textContent = '⚠ Kill Server';
          }
          alert('Could not stop the server: ' + err.message);
          return;
        }
      }
      closeKillServerModal();
      const stopped = document.getElementById('server-stopped-overlay');
      if (stopped) stopped.style.display = 'flex';
      if (ws) ws.close();
    }
    // Client-side pre-flight linter: catch obvious credentials before they even
    // leave the browser, and tell the user they will be masked. The server is
    // still the enforcement point (loopback traffic is plaintext WebSocket), so
    // this is a warning, not the guarantee.
    // NOTE: this block lives inside a TS template literal, so every regex
    // backslash must be doubled or the browser receives a broken pattern.
    async function submitQuickInput() {
      const input = document.getElementById('chat-input');
      let val = input.value.trim();
      if (pendingAttachments.length > 0) {
        await waitForAttachmentUploads();
      }
      const failedAttachments = pendingAttachments.filter(function (att) {
        return att.status === 'error';
      });
      if (failedAttachments.length > 0) {
        alert('Remove the failed attachment(s) before sending.');
        return;
      }
      const readyAttachments = pendingAttachments.filter(function (att) {
        return att.status === 'ready' && att.id && att.path;
      });
      if (!val && readyAttachments.length > 0) {
        val = 'Describe the attached file(s).';
      }
      if (!val) return;
      if (stopSettlePending) {
        const statusEl = document.getElementById('connection-status');
        if (statusEl) statusEl.textContent = 'Stopping previous turn…';
        return;
      }
      const readyImages = readyAttachments.filter(function (att) { return att.kind === 'image'; });
      if (readyImages.length > 0 && workflowState && workflowState.enabled && workflowState.config) {
        const cfg = workflowState.config;
        const coderMeta = (allAvailableModels || []).find(function (m) { return m.id === cfg.coderModel; });
        const criticMeta = (allAvailableModels || []).find(function (m) { return m.id === cfg.criticModel; });
        const coderNoVision = coderMeta && coderMeta.supportsImages === false;
        const criticNoVision = criticMeta && criticMeta.supportsImages === false && cfg.criticDuties !== 'plan';
        if (coderNoVision || criticNoVision) {
          const who = [coderNoVision ? 'Coder' : '', criticNoVision ? 'Critic' : ''].filter(Boolean).join(' and ');
          if (!confirm(who + ' is not marked as accepting images. Image turns may fail or ignore the image for that role. Continue anyway?')) return;
        }
      }
      if (val === '/models' || val === '/model') {
        openModelModal();
        input.value = '';
        autoGrowComposer(input);
        return;
      }
      const isSlash = val.startsWith('/');
      if (isSlash && readyAttachments.length > 0) {
        alert('Attachments can be sent with a prompt, not a slash command.');
        return;
      }
      sendAgentCmd(
        val,
        readyAttachments.map(function (att) {
          return {
            id: att.id,
            name: att.name,
            mime: att.mime,
            size: att.size,
            kind: att.kind,
            path: att.path,
            workspace: att.workspace,
          };
        }),
      );
      input.value = '';
      autoGrowComposer(input);
      clearPendingAttachments();
      if (!isSlash) {
        setAgentBusy(true);
        setChatWorkflowRole('user');
      }
      switchLeftTab('agent');
    }

    // --- Token efficiency panel (T3–T5) ---
    let lastEfficiency = null;
    function renderEfficiencyPanel(eff) {
      if (eff) lastEfficiency = eff;
      const data = lastEfficiency;
      if (!data) return;
      const setText = function (id, text) {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
      };
      const usage = data.usage || {};
      const ledgerStats = data.readLedger || {};
      const tokenCache = data.tokenCache || {};
      const responseCache = data.responseCache || {};
      setText('eff-cache-hit', usage.promptTokens
        ? (usage.cacheHitRatio || 0) + '% (' + (usage.cachedTokens || 0).toLocaleString() + ' / ' + (usage.promptTokens || 0).toLocaleString() + ' tok)'
        : '—');
      setText('eff-cache-write', 'cache write: ' + (usage.cacheWriteTokens || 0).toLocaleString() + ' tok');
      setText('eff-read-avoided', (ledgerStats.tokensAvoided || 0).toLocaleString() + ' tok');
      setText('eff-read-counts', 'stubs ' + (ledgerStats.stubs || 0) + ' · partial ' + (ledgerStats.partialReads || 0) + ' · changed ' + (ledgerStats.changedReads || 0) + ' · full ' + (ledgerStats.fullReads || 0));
      setText('eff-token-memo', (tokenCache.hits || 0).toLocaleString() + ' hits / ' + (tokenCache.calls || 0).toLocaleString() + ' calls (' + (tokenCache.hitRatePct || 0) + '%)');
      setText('eff-response-cache', (responseCache.hitRatePct || 0) + '% hit');
      const rcEl = document.getElementById('eff-response-cache');
      if (rcEl) rcEl.title = (responseCache.hits || 0) + ' hits · ' + (responseCache.lookups || 0) + ' lookups · ' + (responseCache.stores || 0) + ' stored · ' + (responseCache.misses || 0) + ' misses';
      const cp = data.lastCheckpoint;
      setText('eff-checkpoint-meta', cp
        ? ('Compacted ' + cp.removedCount + ' older item(s), saved ' + cp.savedTokens + ' tok · ' + new Date(cp.at).toLocaleTimeString())
        : 'No compaction checkpoint yet in this session.');
      const cpText = document.getElementById('eff-checkpoint-text');
      if (cpText) cpText.textContent = cp && cp.text ? cp.text : 'Checkpoints appear here when context compaction runs (anchored summary with task, decisions, file manifest and evidence).';
    }
    async function refreshEfficiencyPanel() {
      try {
        const res = await fetch('/api/efficiency');
        if (res.ok) {
          const data = await res.json();
          if (data && data.efficiency) renderEfficiencyPanel(data.efficiency);
        }
      } catch (err) { /* ignore */ }
    }
    function openEfficiencyModal() {
      const modal = document.getElementById('efficiency-modal');
      if (modal) modal.classList.add('open');
      renderEfficiencyPanel();
      void refreshEfficiencyPanel();
    }
    function closeEfficiencyModal() {
      const modal = document.getElementById('efficiency-modal');
      if (modal) modal.classList.remove('open');
    }
    async function clearMugilCache(scope) {
      const label = scope === 'all' ? 'all caches' : (scope === 'index' ? 'the outline cache' : 'the response cache');
      if (!confirm('Clear ' + label + '?')) return;
      const statusEl = document.getElementById('eff-clear-status');
      try {
        const res = await fetch('/api/cache/clear', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scope: scope }),
        });
        const data = await res.json().catch(function () { return {}; });
        if (data && data.efficiency) renderEfficiencyPanel(data.efficiency);
        if (statusEl) statusEl.textContent = res.ok ? ('Cleared ' + label + '.') : (data.error || 'Clear failed.');
      } catch (err) {
        if (statusEl) statusEl.textContent = 'Clear failed: ' + (err && err.message ? err.message : String(err));
      }
    }

    // --- Static-asset service worker (repeat-load cache only) ---
    // Deliberately NO install prompt / install button: an installed PWA would
    // still need the local Mugil server running, so distribution stays with the
    // Bun-compiled binaries published on the official GitHub releases page.
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('/sw.js').catch(function () {});
      });
    }

    // --- Browser pane frame subscription (T5: frames only while visible) ---
    let browserSubscribed = false;
    function isBrowserViewVisible() {
      if (activeLeftTab !== 'browser') return false;
      if (document.hidden) return false;
      const chatPane = document.getElementById('chat-pane');
      if (chatPane && chatPane.classList.contains('mobile-hidden')) return false;
      return true;
    }
    function syncBrowserSubscription(force) {
      const visible = isBrowserViewVisible();
      if (!force && visible === browserSubscribed) return;
      browserSubscribed = visible;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'browser_subscribe', visible: visible }));
      }
    }
    document.addEventListener('visibilitychange', function () { syncBrowserSubscription(); });

    function connectWs() {
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsTokenQuery = activeSessionToken ? '?token=' + encodeURIComponent(activeSessionToken) : '';
      const wsUrl = \`\${protocol}//\${location.host}/ws\${wsTokenQuery}\`;
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        wsConnected = true;
        clearStopSettle();
        document.getElementById('status-dot').style.background = 'var(--green)';
        document.getElementById('connection-status').textContent = 'Connected';
        notifyResize();
        const savedTopo = localStorage.getItem('mugil_topology') || 'auto';
        ws.send(JSON.stringify({ type: 'set_topology', topology: savedTopo }));
        // Opt into batched plain-text streaming (T5); control chunks still go out immediately.
        ws.send(JSON.stringify({ type: 'stream_coalesce', enabled: true }));
        try {
          const savedWorkflow = JSON.parse(localStorage.getItem('mugil_workflow_config') || 'null');
          if (savedWorkflow && savedWorkflow.enabled) sendWorkflowConfig(savedWorkflow);
        } catch (e) { /* ignore malformed preference */ }
        browserSubscribed = false;
        syncBrowserSubscription(true);
        updateAgentActivity();
      };

      ws.onclose = () => {
        wsConnected = false;
        browserSubscribed = false;
        document.getElementById('status-dot').style.background = 'var(--red)';
        if (serverShutdown) {
          setAgentBusy(false);
          document.getElementById('connection-status').textContent = 'Server stopped';
          return;
        }
        // Keep the activity bar in its reconnecting state instead of
        // pretending work stopped just because this browser lost the socket.
        updateAgentActivity();
        document.getElementById('connection-status').textContent = 'Disconnected (Reconnecting...)';
        const reconnectDelay = fastReconnectOnce ? 80 : 2000;
        fastReconnectOnce = false;
        setTimeout(connectWs, reconnectDelay);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'agent_data') {
            if (agentTerm) {
              agentTerm.write(msg.data);
              agentTerm.scrollToBottom();
            } else {
              bufferRawAgentData(msg.data);
            }
            if (msg.channel !== 'banner') {
              renderModernStreamChunk(msg.data);
            }
          } else if (msg.type === 'agent_event') {
            // Structured live events: the abort that arrives after the engine
            // unwinds confirms Stop completed normally (no socket recycle).
            if (msg.event && msg.event.type === 'turn_error' && msg.event.aborted) {
              clearStopSettle();
              setAgentBusy(false);
            }
          } else if (msg.type === 'chat_mode_changed') {
            applyChatOnlyUi(Boolean(msg.chatOnly));
            resetModernWorkspaceView();
            if (!msg.chatOnly) refreshFiles();
          } else if (msg.type === 'workspace_changed') {
            if (msg.root) {
              resetModernWorkspaceView();
              currentWorkspaceRoot = msg.root;
              if (msg.chatOnly === false) applyChatOnlyUi(false);
              const wsBadge = document.getElementById('setup-workspace-current-badge');
              if (wsBadge) wsBadge.textContent = msg.root;
              const curDisplay = document.getElementById('current-workspace-display');
              if (curDisplay) curDisplay.textContent = msg.root;
              refreshFiles();
              if (typeof activeRightTab !== 'undefined' && activeRightTab === 'graph') {
                try { loadGraph(); } catch (e) { /* ignore */ }
              }
            }
          } else if (msg.type === 'pty_data') {
            ptyTerm.write(msg.data);
            ptyTerm.scrollToBottom();
          } else if (msg.type === 'browser_state') {
            applyBrowserState(msg.state);
          } else if (msg.type === 'browser_frame') {
            applyBrowserFrame(msg.frame);
          } else if (msg.type === 'llamacpp_progress') {
            const fill = document.getElementById('welcome-llamacpp-fill');
            const prog = document.getElementById('welcome-llamacpp-progress');
            const phase = document.getElementById('welcome-llamacpp-phase');
            const bytes = document.getElementById('welcome-llamacpp-bytes');
            const status = document.getElementById('welcome-llamacpp-status');
            const btn = document.getElementById('welcome-llamacpp-btn');

            // GGUF Manager Modal elements
            const gmmBanner = document.getElementById('gmm-download-banner');
            const gmmFill = document.getElementById('gmm-dl-fill');
            const gmmPercent = document.getElementById('gmm-dl-percent');
            const gmmStatus = document.getElementById('gmm-dl-status');
            const gmmBytes = document.getElementById('gmm-dl-bytes');
            const gmmTitle = document.getElementById('gmm-dl-title');

            if (gmmBanner) gmmBanner.style.display = 'block';
            if (gmmTitle && msg.fileName) gmmTitle.textContent = '⬇️ Downloading ' + msg.fileName + '...';
            if (gmmFill && typeof msg.percent === 'number') {
              gmmFill.style.width = Math.min(100, Math.max(0, msg.percent)) + '%';
            }
            if (gmmPercent && typeof msg.percent === 'number') {
              gmmPercent.textContent = msg.percent + '%';
            }
            if (gmmStatus) {
              gmmStatus.textContent = msg.status === 'verifying' ? 'Verifying SHA-256 checksum...' : (msg.status || 'Downloading...');
            }
            if (gmmBytes && msg.received && msg.total) {
              const recGb = (msg.received / (1024 * 1024 * 1024)).toFixed(2);
              const totGb = (msg.total / (1024 * 1024 * 1024)).toFixed(2);
              gmmBytes.textContent = recGb + ' / ' + totGb + ' GB';
            }

            if (prog) prog.style.display = 'block';
            if (fill && typeof msg.percent === 'number') {
              fill.style.width = Math.min(100, Math.max(0, msg.percent)) + '%';
            }
            if (msg.phase === 'binary') {
              if (phase) phase.textContent = 'Downloading llama-server binary...';
              if (bytes && typeof msg.percent === 'number') bytes.textContent = msg.percent + '%';
            } else if (msg.phase === 'download') {
              if (phase) phase.textContent = msg.status === 'verifying' ? 'Verifying SHA-256 checksum...' : 'Downloading model weights...';
              if (bytes) {
                if (msg.received && msg.total) {
                  const recGb = (msg.received / (1024 * 1024 * 1024)).toFixed(2);
                  const totGb = (msg.total / (1024 * 1024 * 1024)).toFixed(2);
                  bytes.textContent = recGb + ' / ' + totGb + ' GB (' + (msg.percent ?? 0) + '%)';
                } else if (typeof msg.percent === 'number') {
                  bytes.textContent = msg.percent + '%';
                }
              }
              if (btn && typeof msg.percent === 'number') {
                btn.textContent = msg.status === 'verifying' ? 'Verifying...' : ('Downloading ' + msg.percent + '%');
              }
              if (status && msg.status && msg.status !== 'downloading' && msg.status !== 'complete') {
                status.style.display = 'block';
                status.style.color = msg.status.includes('interrupted') || msg.status.includes('stalled') || msg.status.includes('Resuming') ? 'var(--yellow)' : 'var(--text-dim)';
                status.textContent = msg.status;
              }
            }
          } else if (msg.type === 'workflow_state') {
            applyWorkflowState(msg.state);
            if (msg.state && msg.state.enabled && msg.state.status === 'running') {
              setAgentBusy(true);
            } else if (msg.state && msg.state.enabled && msg.state.status !== 'running') {
              setAgentBusy(false);
            }
          } else if (msg.type === 'turn_complete') {
            if (!(workflowState && workflowState.enabled && workflowState.status === 'running')) {
              setAgentBusy(false);
            }
            if (isThinking) {
              isThinking = false;
              if (thinkingTimer) {
                clearInterval(thinkingTimer);
                thinkingTimer = null;
              }
              const badge = document.getElementById('thinking-badge');
              if (badge) badge.textContent = 'Thought complete (' + Math.max(1, Math.round((Date.now() - thinkingStartTime) / 1000)) + 's)';
            }
            if (msg.turn && msg.turn.isLocal !== undefined) {
              currentIsLocalEngine = Boolean(msg.turn.isLocal);
            }
            renderFinalAssistantResponse(msg.turn);
            currentAssistantBubble = null;
            addTurnChip(msg.turn);
            refreshFiles();
          } else if (msg.type === 'dismiss_prompts') {
            // The turn was cancelled server-side; drop any prompt it was waiting on.
            if (pendingQuestionId != null) {
              pendingQuestionId = null;
              document.getElementById('question-modal').classList.remove('open');
            }
            if (pendingApprovalId != null) {
              pendingApprovalId = null;
              document.getElementById('approval-modal').classList.remove('open');
            }
            if (activeBreakpointId != null) {
              activeBreakpointId = null;
              document.getElementById('step-debugger-modal').classList.remove('open');
            }
            approvalWaiting = false;
            questionWaiting = false;
            updateAgentActivity();
          } else if (msg.type === 'tool_breakpoint') {
            showStepDebugger(msg);
          } else if (msg.type === 'question') {
            showQuestion(msg);
          } else if (msg.type === 'approval') {
            showApproval(msg);
          } else if (msg.type === 'status') {
            if (msg.efficiency) renderEfficiencyPanel(msg.efficiency);
            if (msg.busy !== undefined) setAgentBusy(msg.busy);
            if (typeof msg.chatOnly === 'boolean' && msg.chatOnly !== isChatOnly) {
              applyChatOnlyUi(msg.chatOnly);
            }
            if (msg.topology) {
              updateTopologyUi(msg.topology);
            }
            if (msg.turboMode !== undefined) {
              updateTurboUI(msg.turboMode);
            }
            if (msg.stepDebuggerEnabled !== undefined) {
              updateDebuggerUI(msg.stepDebuggerEnabled);
            }
            if (msg.activeModel) {
              updateHeaderModelDisplay(msg.activeModel, msg.provider);
              const isLoc = Boolean(msg.isLocal);
              currentIsLocalEngine = isLoc;
              const locDot = document.getElementById('engine-local-status-dot');
              const cldDot = document.getElementById('engine-cloud-status-dot');
              if (isLoc) {
                if (locDot) locDot.style.background = 'var(--green)';
                if (cldDot) cldDot.style.background = '#484f58';
                const hl = document.getElementById('header-local-model-select');
                if (hl && hl.value !== msg.activeModel) hl.value = msg.activeModel;
              } else {
                if (cldDot) cldDot.style.background = 'var(--accent)';
                if (locDot) locDot.style.background = '#484f58';
                const hc = document.getElementById('header-cloud-model-select');
                if (hc && hc.value !== msg.activeModel) hc.value = msg.activeModel;
              }
              const modeLabel = msg.mode === 'plan' ? 'plan' : 'act';
              document.getElementById('status-model').textContent = 'Model: ' + msg.activeModel + ' · Mode: ' + modeLabel;
              updateModeUI(msg.mode);
            }
            if (msg.stats) {
              document.getElementById('status-tokens').textContent = 'Used: ' + msg.stats.totalTokens + ' tok';
              const popoverUsed = document.getElementById('popover-used');
              if (popoverUsed) popoverUsed.textContent = msg.stats.totalTokens + ' tok';
              const cost = typeof msg.stats.estimatedCost === 'number' ? msg.stats.estimatedCost : 0;
              const unknownCosts = Number(msg.stats.unknownCostRequests || 0);
              const costNote = unknownCosts > 0 ? ' + ' + unknownCosts + ' turn(s) with unknown pricing' : '';
              const costText = 'Est. Spent: $' + cost.toFixed(4) + costNote;
              const headerSpent = document.getElementById('session-spent');
              if (headerSpent) headerSpent.textContent = costText;
              const popoverSpent = document.getElementById('popover-spent');
              if (popoverSpent) popoverSpent.textContent = '$' + cost.toFixed(4) + costNote;
              const statusSpent = document.getElementById('status-spent');
              if (statusSpent) statusSpent.textContent = costText;

              const ledgerEl = document.getElementById('session-ledger');
              const statusLedger = document.getElementById('status-ledger');
              if (msg.lastUsage) {
                const u = msg.lastUsage;
                const parts = [];
                parts.push('in:' + (u.promptTokens || 0));
                parts.push('out:' + (u.completionTokens || 0));
                if (u.reasoningTokens) parts.push('reason:' + u.reasoningTokens);
                if (u.cachedTokens) parts.push('cached:' + u.cachedTokens);
                if (u.cacheWriteTokens) parts.push('cache-w:' + u.cacheWriteTokens);
                if (u.billingSource) parts.push('billing:' + u.billingSource);
                if (u.allowance && (u.billingSource === 'go' || u.billingSource === 'go-plus' || u.billingSource === 'free')) {
                  parts.push(u.allowance.total
                    ? 'allowance:' + u.allowance.used + '/' + u.allowance.total
                    : 'allowance:$' + Number(u.allowance.used || 0).toFixed(6));
                } else if (typeof u.cost === 'number') {
                  parts.push('$' + u.cost.toFixed(4));
                }
                const ledgerText = parts.join(' · ');
                if (ledgerEl) {
                  ledgerEl.textContent = ledgerText;
                  ledgerEl.style.display = '';
                }
                const ledgerSep = document.getElementById('session-ledger-sep');
                if (ledgerSep) ledgerSep.style.display = '';
                const popoverLedger = document.getElementById('popover-ledger');
                if (popoverLedger) popoverLedger.textContent = ledgerText;
                if (statusLedger) statusLedger.textContent = ledgerText;
              } else {
                if (ledgerEl) ledgerEl.style.display = 'none';
                const ledgerSep = document.getElementById('session-ledger-sep');
                if (ledgerSep) ledgerSep.style.display = 'none';
                const popoverLedger = document.getElementById('popover-ledger');
                if (popoverLedger) popoverLedger.textContent = '—';
                if (statusLedger) statusLedger.textContent = '';
              }

              const saved = Number(msg.stats.tokensSaved) || 0;
              const kept = Number(msg.stats.compressibleTokens) || 0;
              const optSaved = Number(msg.stats.optimisticTokensSaved) || saved;
              const optPct = typeof msg.stats.optimisticSavingsPct === 'number'
                ? msg.stats.optimisticSavingsPct
                : (optSaved + kept > 0 ? Math.round((optSaved / (optSaved + kept)) * 100) : 0);
              const pct = typeof msg.stats.savingsPct === 'number'
                ? msg.stats.savingsPct
                : (saved + kept > 0 ? Math.round((saved / (saved + kept)) * 100) : 0);

              const bd = msg.stats.savingsBreakdown || { caveman: 0, yagni: 0, cache: 0, mcp: 0, toolPruning: 0, hybridRecon: 0 };
              const formatK = (n) => n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n);

              const savingsPill = document.getElementById('token-savings');
              if (savingsPill) {
                savingsPill.textContent = 'Savings: ~' + optPct + '% (~' + formatK(optSaved) + ' tok)';
                savingsPill.title = 'Optimistic savings: ~' + optSaved.toLocaleString() + ' tok (~' + optPct + '% reduction) across Caveman, YAGNI, Cache, MCP, Tool Pruning, and Hybrid Recon. Click for breakdown.';
              }

              const popTotal = document.getElementById('savings-popover-total');
              if (popTotal) popTotal.textContent = '~' + optSaved.toLocaleString() + ' tok';
              const spCaveman = document.getElementById('sp-caveman');
              if (spCaveman) spCaveman.textContent = (bd.caveman || 0).toLocaleString() + ' tok';
              const spYagni = document.getElementById('sp-yagni');
              if (spYagni) spYagni.textContent = (bd.yagni || 0).toLocaleString() + ' tok';
              const spCache = document.getElementById('sp-cache');
              if (spCache) spCache.textContent = (bd.cache || 0).toLocaleString() + ' tok';
              const spMcp = document.getElementById('sp-mcp');
              if (spMcp) spMcp.textContent = (bd.mcp || 0).toLocaleString() + ' tok';
              const spToolPruning = document.getElementById('sp-toolpruning');
              if (spToolPruning) spToolPruning.textContent = (bd.toolPruning || 0).toLocaleString() + ' tok';
              const spHybridRecon = document.getElementById('sp-hybridrecon');
              if (spHybridRecon) spHybridRecon.textContent = (bd.hybridRecon || 0).toLocaleString() + ' tok';
              const spReal = document.getElementById('sp-real');
              if (spReal) spReal.textContent = saved.toLocaleString() + ' tok';
              const spRate = document.getElementById('sp-rate');
              if (spRate) spRate.textContent = '~' + optPct + '%';
              if (msg.stats.filesModified) {
                modifiedFiles = msg.stats.filesModified;
                const dcEl = document.getElementById('diff-count');
                if (dcEl) dcEl.textContent = modifiedFiles.length;
                const dcbEl = document.getElementById('diff-count-badge');
                if (dcbEl) dcbEl.textContent = modifiedFiles.length;
                if (modifiedFiles.length > 0) renderDiffSummary(modifiedFiles);
              }
            }
          }
        } catch (e) {
          if (agentTerm) {
            agentTerm.write(event.data);
            agentTerm.scrollToBottom();
          } else {
            bufferRawAgentData(event.data);
          }
          renderModernStreamChunk(event.data);
        }
      };
    }

    function toggleMenuDropdown(e) {
      if (e) e.stopPropagation();
      closeEngineDropdown();
      const dd = document.getElementById('header-menu-dropdown');
      if (dd) {
        dd.classList.toggle('show');
        clampDropdownHeight(dd);
      }
    }

    function toggleMenuThemeSection() {
      const list = document.getElementById('menu-theme-list');
      if (!list) return;
      list.style.display = list.style.display === 'none' || !list.style.display ? 'flex' : 'none';
      clampDropdownHeight(document.getElementById('header-menu-dropdown'));
    }

    window.addEventListener('resize', () => {
      clampDropdownHeight(document.getElementById('header-menu-dropdown'));
      clampDropdownHeight(document.getElementById('header-engine-dropdown'));
    });

    function closeMenuDropdown() {
      const dd = document.getElementById('header-menu-dropdown');
      if (dd) dd.classList.remove('show');
    }

    function toggleSavingsPopover(e) {
      if (e) e.stopPropagation();
      const pop = document.getElementById('savings-popover');
      if (pop) pop.style.display = pop.style.display === 'none' ? 'block' : 'none';
    }

    function closeAllDropdowns(e) {
      const dd = document.getElementById('header-menu-dropdown');
      const btn = document.getElementById('header-menu-btn');
      if (dd && dd.classList.contains('show')) {
        if (!dd.contains(e.target) && e.target !== btn && !btn.contains(e.target)) {
          dd.classList.remove('show');
        }
      }
      const edd = document.getElementById('header-engine-dropdown');
      const ebtn = document.getElementById('header-engine-btn');
      if (edd && edd.classList.contains('show')) {
        if (!edd.contains(e.target) && e.target !== ebtn && !ebtn.contains(e.target)) {
          edd.classList.remove('show');
        }
      }
      const spPop = document.getElementById('savings-popover');
      const spPill = document.getElementById('metrics-pill');
      if (spPop && spPop.style.display === 'block') {
        if (!spPop.contains(e.target) && e.target !== spPill && !spPill.contains(e.target)) {
          spPop.style.display = 'none';
        }
      }
    }

    document.addEventListener('click', closeAllDropdowns);
    document.addEventListener('pointerdown', (e) => {
      const dd = document.getElementById('header-menu-dropdown');
      const edd = document.getElementById('header-engine-dropdown');
      const spPop = document.getElementById('savings-popover');
      const hasOpen = (dd && dd.classList.contains('show')) ||
                      (edd && edd.classList.contains('show')) ||
                      (spPop && spPop.style.display === 'block');
      if (hasOpen) {
        closeAllDropdowns(e);
      }
    });

    // --- Plan/Act mode toggle ---
    let currentMode = 'act';

    function toggleMode() {
      currentMode = currentMode === 'act' ? 'plan' : 'act';
      ws.send(JSON.stringify({ type: 'set_mode', mode: currentMode }));
      updateModeUI(currentMode);
    }

    function updateModeUI(mode) {
      currentMode = mode;
      const icon = document.getElementById('mode-icon');
      const label = document.getElementById('mode-label');
      if (mode === 'plan') {
        icon.textContent = '🔒';
        label.textContent = 'Plan';
        label.style.color = 'var(--warning, #f0ad4e)';
      } else {
        icon.textContent = '⚡';
        label.textContent = 'Act';
        label.style.color = 'var(--accent, #58a6ff)';
      }
    }

    // --- Mid-task question picker (server -> browser -> server) ---
    let pendingQuestionId = null;

    function showQuestion(q) {
      pendingQuestionId = q.id;
      document.getElementById('question-modal-header').textContent = q.header || 'Agent Question';
      document.getElementById('question-modal-text').textContent = q.question || '';
      const container = document.getElementById('question-modal-options');
      container.innerHTML = '';
      (q.options || []).forEach((opt, idx) => {
        const btn = document.createElement('button');
        btn.className = 'modal-item-card';
        btn.style.cssText = 'text-align:left; width:100%; font-size:13px; color:var(--text); border-radius:6px;';
        btn.textContent = '[' + (idx + 1) + '] ' + opt;
        btn.onclick = () => answerQuestion(opt);
        container.appendChild(btn);
      });
      document.getElementById('question-modal').classList.add('open');
      questionWaiting = true;
      updateAgentActivity();
    }

    function sendQuestionAnswer(id, answer) {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'question_answer', id, answer }));
      }
    }

    function answerQuestion(answer) {
      if (pendingQuestionId == null) return;
      const id = pendingQuestionId;
      pendingQuestionId = null;
      questionWaiting = false;
      document.getElementById('question-modal').classList.remove('open');
      sendQuestionAnswer(id, answer);
      updateAgentActivity();
    }

    function dismissQuestion() {
      if (pendingQuestionId == null) return;
      const id = pendingQuestionId;
      pendingQuestionId = null;
      questionWaiting = false;
      document.getElementById('question-modal').classList.remove('open');
      sendQuestionAnswer(id, '(dismissed)');
      updateAgentActivity();
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const qm = document.getElementById('question-modal');
        const am = document.getElementById('approval-modal');
        const km = document.getElementById('kill-server-modal');
        const modalOpen = (qm && qm.classList.contains('open')) || (am && am.classList.contains('open')) || (km && km.classList.contains('open'));
        if (qm && qm.classList.contains('open')) dismissQuestion();
        if (am && am.classList.contains('open')) denyApproval();
        if (km && km.classList.contains('open')) closeKillServerModal();
        // Esc also stops the running turn — but never while a prompt/approval
        // modal owns the key, since there Esc means "dismiss".
        if (!modalOpen && agentBusy) stopAgentTurn();
      }
    });

    // --- Tool permission approval modal (ask-gated calls) ---
    let pendingApprovalId = null;

    function showApproval(msg) {
      pendingApprovalId = msg.id;
      document.getElementById('approval-tool').textContent = msg.tool || 'run a tool';
      document.getElementById('approval-args').textContent = msg.args || '{}';
      document.getElementById('approval-modal').classList.add('open');
      approvalWaiting = true;
      currentActivityText = 'Waiting for approval: ' + (msg.tool || 'tool');
      updateAgentActivity();
    }

    function sendApprovalAnswer(id, granted) {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'approval_answer', id, granted }));
      }
    }

    function allowApproval() {
      if (pendingApprovalId == null) return;
      const id = pendingApprovalId;
      pendingApprovalId = null;
      approvalWaiting = false;
      document.getElementById('approval-modal').classList.remove('open');
      sendApprovalAnswer(id, true);
      updateAgentActivity();
    }

    function denyApproval() {
      if (pendingApprovalId == null) return;
      const id = pendingApprovalId;
      pendingApprovalId = null;
      approvalWaiting = false;
      document.getElementById('approval-modal').classList.remove('open');
      sendApprovalAnswer(id, false);
      updateAgentActivity();
    }

    function addTurnChip(turn) {
      sessionTurns.push(turn);
      const container = document.getElementById('turn-chips');
      const chip = document.createElement('span');
      chip.className = 'turn-chip';
      const isLoc = turn.isLocal ?? false;
      const icon = isLoc ? '💻' : '☁️';
      const inWorkflow = Boolean(workflowState && workflowState.enabled && workflowState.role && (workflowState.status === 'running' || workflowState.status === 'awaiting_decision'));
      if (inWorkflow) {
        const roleLabel = workflowState.role === 'coder' ? 'Coder' : 'Critic';
        const phase = workflowState.phase === 'planning' ? 'plan' : (workflowState.phase === 'reviewing' ? 'review' : 'work');
        chip.textContent = icon + ' #' + turn.id + ' ' + roleLabel + ' ' + phase + (workflowState.cycle ? ' · cycle ' + workflowState.cycle : '');
        chip.title = roleLabel + ' (' + (turn.model || workflowState.model || '') + ') — internal workflow prompt omitted';
      } else {
        chip.textContent = icon + ' #' + turn.id + ' ' + (turn.prompt.length > 20 ? turn.prompt.slice(0, 20) + '…' : turn.prompt);
        chip.title = (isLoc ? '💻 Local Engine' : '☁️ Online Cloud') + ' (' + (turn.model || '') + ')';
      }
      chip.onclick = () => {
        switchRightTab('diff');
        document.getElementById('diff-file-title').textContent = 'Turn #' + turn.id + ' Summary (' + (isLoc ? '💻 Local' : '☁️ Online') + ')';
        document.getElementById('diff-content').textContent = \`Prompt: \${turn.prompt}\n\nExecution Engine: \${isLoc ? '💻 Local Offline' : '☁️ Online Cloud'} (\${turn.provider || 'default'})\nModel: \${turn.model}\nTopology: \${turn.topology || 'auto'}\nTokens: \${turn.tokens.total} (saved: \${turn.tokens.saved})\nTools Called: \${turn.toolsCalled.length}\nModified Files: \${turn.filesModified.join(', ') || 'none'}\n\nResponse:\n\${turn.response}\`;
      };
      container.appendChild(chip);
      if (sessionTurns.length >= 2) container.classList.add('visible');
    }

    async function refreshRightPane() {
      if (activeRightTab === 'files') refreshFiles();
      else if (activeRightTab === 'graph') loadGraph();
    }

    let currentWorkspaceRoot = '';
    let currentWorkspaceModalTab = 'existing';
    let currentSetupWorkspaceTab = 'existing';

    // --- Directory Browser State & Functions ---
    let dirPickerTargetInputId = '';
    let dirPickerCurrentPath = '';
    let dirPickerParentPath = null;
    let dirPickerSelectedPath = null;

    async function openDirPicker(targetInputId) {
      dirPickerTargetInputId = targetInputId;
      dirPickerSelectedPath = null;
      const targetInput = document.getElementById(targetInputId);
      const initialPath = targetInput && targetInput.value.trim() ? targetInput.value.trim() : (currentWorkspaceRoot || '');
      const modal = document.getElementById('dirpicker-modal');
      if (modal) modal.classList.add('open');
      await navigateDirPicker(initialPath);
    }

    function closeDirPicker() {
      const modal = document.getElementById('dirpicker-modal');
      if (modal) modal.classList.remove('open');
    }

    async function navigateDirPicker(targetPath) {
      dirPickerSelectedPath = null;
      const pathEl = document.getElementById('dirpicker-current-path');
      const listEl = document.getElementById('dirpicker-folder-list');
      const upBtn = document.getElementById('dirpicker-up-btn');
      const shortcutsEl = document.getElementById('dirpicker-shortcuts');
      const summaryEl = document.getElementById('dirpicker-selected-summary');
      if (listEl) listEl.innerHTML = '<div style="color:var(--text-dim); text-align:center; padding:20px; font-size:12px;">Scanning folders...</div>';

      try {
        const url = '/api/fs/browse' + (targetPath ? '?path=' + encodeURIComponent(targetPath) : '');
        const res = await fetch(url);
        if (!res.ok) throw new Error('Failed to load folder');
        const data = await res.json();
        dirPickerCurrentPath = data.current;
        dirPickerParentPath = data.parent;
        dirPickerSelectedPath = null;

        if (pathEl) {
          pathEl.textContent = data.current;
          pathEl.title = data.current;
        }
        if (upBtn) {
          upBtn.disabled = !data.parent;
          upBtn.style.opacity = data.parent ? '1' : '0.4';
        }
        if (summaryEl) {
          summaryEl.textContent = 'Selected: ' + data.current;
        }

        // Render Shortcuts
        if (shortcutsEl && data.shortcuts) {
          shortcutsEl.innerHTML = '';
          data.shortcuts.forEach(s => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn';
            btn.style.fontSize = '10.5px';
            btn.style.padding = '2px 8px';
            btn.textContent = s.label;
            btn.onclick = () => navigateDirPicker(s.path);
            shortcutsEl.appendChild(btn);
          });
        }

        // Render Folder List
        if (listEl) {
          listEl.innerHTML = '';
          // Deselect folder item when clicking background of list container
          listEl.onclick = (e) => {
            if (e.target === listEl) {
              dirPickerSelectedPath = null;
              const allRows = listEl.querySelectorAll('.dirpicker-folder-row');
              allRows.forEach(r => {
                r.style.background = 'transparent';
                r.style.borderColor = 'transparent';
                r.dataset.selected = 'false';
              });
              if (summaryEl) summaryEl.textContent = 'Selected: ' + dirPickerCurrentPath;
            }
          };

          if (!data.dirs || data.dirs.length === 0) {
            listEl.innerHTML = '<div style="color:var(--text-dim); text-align:center; padding:16px; font-size:11.5px;">(No subdirectories here)</div>';
          } else {
            data.dirs.forEach(d => {
              const row = document.createElement('div');
              row.className = 'dirpicker-folder-row';
              row.style.display = 'flex';
              row.style.alignItems = 'center';
              row.style.justifyContent = 'space-between';
              row.style.padding = '5px 8px';
              row.style.borderRadius = '4px';
              row.style.cursor = 'pointer';
              row.style.fontSize = '12px';
              row.style.color = 'var(--text)';
              row.style.border = '1px solid transparent';
              row.style.transition = 'background 0.1s, border-color 0.1s';
              row.title = 'Single click to select, double click to open';

              row.onmouseenter = () => {
                if (row.dataset.selected !== 'true') {
                  row.style.background = '#161b22';
                }
              };
              row.onmouseleave = () => {
                if (row.dataset.selected !== 'true') {
                  row.style.background = 'transparent';
                }
              };

              const nameSpan = document.createElement('span');
              nameSpan.innerHTML = '📁 ' + escapeHtml(d.name);
              nameSpan.style.overflow = 'hidden';
              nameSpan.style.textOverflow = 'ellipsis';
              nameSpan.style.whiteSpace = 'nowrap';
              row.appendChild(nameSpan);

              const openBtn = document.createElement('button');
              openBtn.type = 'button';
              openBtn.className = 'btn';
              openBtn.style.fontSize = '10px';
              openBtn.style.padding = '2px 6px';
              openBtn.title = 'Open this folder (or double-click)';
              openBtn.textContent = 'Open →';
              openBtn.onclick = (e) => {
                e.stopPropagation();
                navigateDirPicker(d.path);
              };
              row.appendChild(openBtn);

              // Single click selects the folder item
              row.onclick = () => {
                dirPickerSelectedPath = d.path;
                const allRows = listEl.querySelectorAll('.dirpicker-folder-row');
                allRows.forEach(r => {
                  r.style.background = 'transparent';
                  r.style.borderColor = 'transparent';
                  r.dataset.selected = 'false';
                });
                row.style.background = 'rgba(88, 166, 255, 0.15)';
                row.style.borderColor = 'var(--accent, #58a6ff)';
                row.dataset.selected = 'true';
                if (summaryEl) summaryEl.textContent = 'Selected: ' + d.path;
              };

              // Double click opens / navigates into the folder
              row.ondblclick = () => {
                navigateDirPicker(d.path);
              };

              listEl.appendChild(row);
            });
          }
        }
      } catch (err) {
        if (listEl) listEl.innerHTML = '<div style="color:var(--red); text-align:center; padding:16px; font-size:12px;">Failed to read folder: ' + escapeHtml(err.message) + '</div>';
      }
    }

    function dirPickerGoUp() {
      if (dirPickerParentPath) {
        navigateDirPicker(dirPickerParentPath);
      }
    }

    function refreshDirPicker() {
      navigateDirPicker(dirPickerCurrentPath);
    }

    function dirPickerAppendSubfolder() {
      const nameInp = document.getElementById('dirpicker-newfolder-name');
      const subName = nameInp ? nameInp.value.trim() : '';
      if (!subName) return;
      const base = dirPickerSelectedPath || dirPickerCurrentPath;
      const sep = base.indexOf('/') >= 0 ? '/' : String.fromCharCode(92);
      const full = base.endsWith(sep) ? base + subName : base + sep + subName;
      const targetInput = document.getElementById(dirPickerTargetInputId);
      if (targetInput) targetInput.value = full;
      if (nameInp) nameInp.value = '';
      closeDirPicker();
    }

    function confirmDirPicker() {
      const chosen = dirPickerSelectedPath || dirPickerCurrentPath;
      const targetInput = document.getElementById(dirPickerTargetInputId);
      if (targetInput && chosen) {
        targetInput.value = chosen;
      }
      closeDirPicker();
    }

    // GGUF Model Browser & File Picker
    let ggufPickerTargetContext = 'setup';
    let ggufPickerCurrentPath = '';
    let ggufPickerParentPath = null;
    let ggufPickerSelectedFile = null;

    async function openGgufPicker(context) {
      ggufPickerTargetContext = context || 'setup';
      ggufPickerSelectedFile = null;
      const modal = document.getElementById('ggufpicker-modal');
      if (modal) modal.classList.add('open');
      const sum = document.getElementById('ggufpicker-selected-summary');
      if (sum) {
        sum.textContent = 'No .gguf model selected yet';
        sum.style.color = 'var(--text-dim)';
      }
      const confirmBtn = document.getElementById('ggufpicker-confirm-btn');
      if (confirmBtn) {
        confirmBtn.disabled = true;
        confirmBtn.textContent = '✓ Load & Use Model';
      }
      await navigateGgufPicker('');
    }

    function closeGgufPicker() {
      const modal = document.getElementById('ggufpicker-modal');
      if (modal) modal.classList.remove('open');
    }

    async function navigateGgufPicker(targetPath) {
      ggufPickerSelectedFile = null;
      const pathEl = document.getElementById('ggufpicker-current-path');
      const listEl = document.getElementById('ggufpicker-items-list');
      const upBtn = document.getElementById('ggufpicker-up-btn');
      const shortcutsEl = document.getElementById('ggufpicker-shortcuts');
      const summaryEl = document.getElementById('ggufpicker-selected-summary');
      const confirmBtn = document.getElementById('ggufpicker-confirm-btn');
      if (confirmBtn) confirmBtn.disabled = true;
      if (listEl) listEl.innerHTML = '<div style="color:var(--text-dim); text-align:center; padding:20px; font-size:12px;">Scanning folders and models...</div>';

      try {
        const url = '/api/fs/browse?filter=gguf' + (targetPath ? '&path=' + encodeURIComponent(targetPath) : '');
        const res = await fetch(url);
        if (!res.ok) throw new Error('Failed to load folder');
        const data = await res.json();
        ggufPickerCurrentPath = data.current;
        ggufPickerParentPath = data.parent;

        if (pathEl) {
          pathEl.textContent = data.current;
          pathEl.title = data.current;
        }

        if (upBtn) {
          upBtn.disabled = !data.parent;
          upBtn.style.opacity = data.parent ? '1' : '0.4';
          upBtn.style.cursor = data.parent ? 'pointer' : 'default';
        }

        // Render Shortcuts
        if (shortcutsEl && data.shortcuts) {
          shortcutsEl.innerHTML = '';
          data.shortcuts.forEach((sc) => {
            const btn = document.createElement('button');
            btn.className = 'btn';
            btn.style.padding = '2px 8px';
            btn.style.fontSize = '10.5px';
            btn.textContent = sc.label;
            if (sc.path === data.current) {
              btn.style.borderColor = 'var(--accent)';
              btn.style.color = 'var(--accent)';
            }
            btn.onclick = () => navigateGgufPicker(sc.path);
            shortcutsEl.appendChild(btn);
          });
        }

        // Render List: Folders + GGUF Files
        if (listEl) {
          listEl.innerHTML = '';
          const hasDirs = data.dirs && data.dirs.length > 0;
          const hasFiles = data.files && data.files.length > 0;

          if (!hasDirs && !hasFiles) {
            listEl.innerHTML = '<div style="color:var(--text-dim); text-align:center; padding:20px; font-size:11.5px;">No folders or .gguf models found in this location.</div>';
            return;
          }

          // 1. Folders
          if (hasDirs) {
            data.dirs.forEach((d) => {
              const row = document.createElement('div');
              row.className = 'ggufpicker-folder-row';
              row.style.display = 'flex';
              row.style.alignItems = 'center';
              row.style.justifyContent = 'space-between';
              row.style.padding = '5px 8px';
              row.style.borderRadius = '4px';
              row.style.cursor = 'pointer';
              row.style.fontSize = '12px';
              row.style.color = 'var(--text)';
              row.style.border = '1px solid transparent';
              row.style.transition = 'background 0.1s';

              const left = document.createElement('div');
              left.style.display = 'flex';
              left.style.alignItems = 'center';
              left.style.gap = '8px';
              left.style.overflow = 'hidden';
              left.style.textOverflow = 'ellipsis';
              left.style.whiteSpace = 'nowrap';
              left.innerHTML = '<span style="font-size:14px;">📁</span> <span>' + escapeHtml(d.name) + '</span>';
              row.appendChild(left);

              const openBtn = document.createElement('button');
              openBtn.className = 'btn';
              openBtn.style.padding = '2px 6px';
              openBtn.style.fontSize = '10px';
              openBtn.textContent = 'Open →';
              openBtn.onclick = (e) => {
                e.stopPropagation();
                navigateGgufPicker(d.path);
              };
              row.appendChild(openBtn);

              row.onclick = () => navigateGgufPicker(d.path);
              listEl.appendChild(row);
            });
          }

          // 2. GGUF Files
          if (hasFiles) {
            data.files.forEach((f) => {
              const row = document.createElement('div');
              row.className = 'ggufpicker-file-row';
              row.style.display = 'flex';
              row.style.alignItems = 'center';
              row.style.justifyContent = 'space-between';
              row.style.padding = '6px 8px';
              row.style.borderRadius = '4px';
              row.style.cursor = 'pointer';
              row.style.fontSize = '12px';
              row.style.background = 'rgba(46,160,67,0.06)';
              row.style.border = '1px solid rgba(46,160,67,0.25)';
              row.style.transition = 'all 0.1s';

              const left = document.createElement('div');
              left.style.display = 'flex';
              left.style.alignItems = 'center';
              left.style.gap = '8px';
              left.style.overflow = 'hidden';
              left.style.textOverflow = 'ellipsis';
              left.style.whiteSpace = 'nowrap';
              const sizeGb = f.sizeBytes ? (f.sizeBytes / 1e9).toFixed(2) + ' GB' : '';
              left.innerHTML = '<span style="font-size:14px;">📦</span> <strong style="color:var(--text);">' + escapeHtml(f.name) + '</strong> <span style="font-size:10.5px; color:var(--green); font-weight:600;">(' + sizeGb + ')</span>';
              row.appendChild(left);

              const badge = document.createElement('span');
              badge.style.fontSize = '10px';
              badge.style.padding = '1px 6px';
              badge.style.borderRadius = '3px';
              badge.style.background = 'rgba(46,160,67,0.2)';
              badge.style.color = 'var(--green)';
              badge.style.fontWeight = 'bold';
              badge.textContent = 'GGUF';
              row.appendChild(badge);

              row.onclick = () => {
                ggufPickerSelectedFile = f;
                const allRows = listEl.querySelectorAll('.ggufpicker-file-row');
                allRows.forEach(r => {
                  r.style.background = 'rgba(46,160,67,0.06)';
                  r.style.borderColor = 'rgba(46,160,67,0.25)';
                });
                row.style.background = 'rgba(46,160,67,0.25)';
                row.style.borderColor = 'var(--green)';
                if (summaryEl) {
                  summaryEl.textContent = 'Selected: ' + f.name + ' (' + sizeGb + ')';
                  summaryEl.style.color = 'var(--green)';
                }
                if (confirmBtn) confirmBtn.disabled = false;
              };

              row.ondblclick = () => {
                ggufPickerSelectedFile = f;
                confirmGgufPicker();
              };

              listEl.appendChild(row);
            });
          }
        }
      } catch (err) {
        if (listEl) {
          listEl.innerHTML = '<div style="color:var(--red); text-align:center; padding:16px; font-size:11.5px;">Error loading folder: ' + escapeHtml(err.message) + '</div>';
        }
      }
    }

    function ggufPickerGoUp() {
      if (ggufPickerParentPath) {
        navigateGgufPicker(ggufPickerParentPath);
      }
    }

    function refreshGgufPicker() {
      navigateGgufPicker(ggufPickerCurrentPath);
    }

    async function confirmGgufPicker() {
      if (!ggufPickerSelectedFile) return;
      const f = ggufPickerSelectedFile;
      const confirmBtn = document.getElementById('ggufpicker-confirm-btn');
      if (confirmBtn) {
        confirmBtn.disabled = true;
        confirmBtn.textContent = 'Starting server...';
      }
      try {
        await fetch('/api/llamacpp/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: f.path }),
        }).catch(() => ({}));

        const startRes = await fetch('/api/llamacpp/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: f.path, file: f.name }),
        });

        if (!startRes.ok) {
          const errData = await startRes.json().catch(() => ({}));
          throw new Error(errData.error || ('HTTP ' + startRes.status + ' during model startup'));
        }

        await selectModel(f.name, 'llamacpp');
        await loadModels();
        populateSetupModels();
        closeGgufPicker();

        const setupLocal = document.getElementById('setup-local-model-select');
        if (setupLocal) {
          setupLocal.value = f.name;
          onSetupLocalModelChange();
        }

        const headLocal = document.getElementById('header-local-model-select');
        if (headLocal) {
          headLocal.value = f.name;
        }

        alert('✓ Local model loaded successfully: ' + f.name);
      } catch (e) {
        alert('Failed to load GGUF model: ' + e.message);
        if (confirmBtn) {
          confirmBtn.disabled = false;
          confirmBtn.textContent = '✓ Load & Use Model';
        }
      }
    }

    function switchModalWorkspaceTab(tab) {
      currentWorkspaceModalTab = tab;
      const btnEx = document.getElementById('modal-ws-tab-existing');
      const btnCr = document.getElementById('modal-ws-tab-create');
      const btnCh = document.getElementById('modal-ws-tab-chat');
      const paneEx = document.getElementById('modal-ws-existing-pane');
      const paneCr = document.getElementById('modal-ws-create-pane');
      const paneCh = document.getElementById('modal-ws-chat-pane');
      const btnSubmit = document.getElementById('btn-submit-workspace');
      const err = document.getElementById('workspace-error-msg');
      if (err) { err.style.display = 'none'; err.textContent = ''; }

      [btnEx, btnCr, btnCh].forEach(b => b && b.classList.remove('btn-primary'));
      if (paneEx) paneEx.style.display = 'none';
      if (paneCr) paneCr.style.display = 'none';
      if (paneCh) paneCh.style.display = 'none';

      if (tab === 'existing') {
        if (btnEx) btnEx.classList.add('btn-primary');
        if (paneEx) paneEx.style.display = 'block';
        if (btnSubmit) btnSubmit.textContent = '✓ Switch Project';
        const inp = document.getElementById('workspace-path-input');
        if (inp) setTimeout(() => inp.focus(), 50);
      } else if (tab === 'chat') {
        if (btnCh) btnCh.classList.add('btn-primary');
        if (paneCh) paneCh.style.display = 'block';
        if (btnSubmit) btnSubmit.textContent = '💬 Start Chat Without Project';
      } else {
        if (btnCr) btnCr.classList.add('btn-primary');
        if (paneCr) paneCr.style.display = 'block';
        if (btnSubmit) btnSubmit.textContent = '✨ Create & Open Project';
        const inp = document.getElementById('workspace-create-input');
        if (inp) setTimeout(() => inp.focus(), 50);
      }
    }

    function switchSetupWorkspaceTab(tab) {
      currentSetupWorkspaceTab = tab;
      const btnEx = document.getElementById('setup-tab-existing');
      const btnCr = document.getElementById('setup-tab-create');
      const paneEx = document.getElementById('setup-ws-existing-pane');
      const paneCr = document.getElementById('setup-ws-create-pane');
      const msg = document.getElementById('setup-workspace-msg');
      if (msg) { msg.style.display = 'none'; msg.textContent = ''; }

      if (tab === 'existing') {
        if (btnEx) btnEx.classList.add('btn-primary');
        if (btnCr) btnCr.classList.remove('btn-primary');
        if (paneEx) paneEx.style.display = 'block';
        if (paneCr) paneCr.style.display = 'none';
        const inp = document.getElementById('setup-workspace-input');
        if (inp) setTimeout(() => inp.focus(), 50);
      } else {
        if (btnEx) btnEx.classList.remove('btn-primary');
        if (btnCr) btnCr.classList.add('btn-primary');
        if (paneEx) paneEx.style.display = 'none';
        if (paneCr) paneCr.style.display = 'block';
        const inp = document.getElementById('setup-workspace-create-input');
        if (inp) setTimeout(() => inp.focus(), 50);
      }
    }

    function openWorkspaceModal() {
      const modal = document.getElementById('workspace-modal');
      const cur = document.getElementById('current-workspace-display');
      const err = document.getElementById('workspace-error-msg');
      if (cur) cur.textContent = currentWorkspaceRoot || 'Detecting...';
      if (err) { err.style.display = 'none'; err.textContent = ''; }
      const inpEx = document.getElementById('workspace-path-input');
      const inpCr = document.getElementById('workspace-create-input');
      if (inpEx) inpEx.value = '';
      if (inpCr) inpCr.value = '';
      switchModalWorkspaceTab('existing');
      if (modal) modal.classList.add('open');
    }

    function closeWorkspaceModal() {
      const modal = document.getElementById('workspace-modal');
      if (modal) modal.classList.remove('open');
    }

    async function submitChangeWorkspace() {
      if (currentWorkspaceModalTab === 'chat') {
        const ok = await setChatOnlyMode(true);
        if (ok) closeWorkspaceModal();
        return;
      }
      const isCreate = currentWorkspaceModalTab === 'create';
      const inp = isCreate
        ? document.getElementById('workspace-create-input')
        : document.getElementById('workspace-path-input');
      const err = document.getElementById('workspace-error-msg');
      const p = inp ? inp.value.trim() : '';
      if (!p) {
        if (err) {
          err.textContent = isCreate ? 'Please enter a path for the new project.' : 'Please enter a directory path.';
          err.style.display = 'block';
        }
        return;
      }
      try {
        const res = await fetch('/api/workspace', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: p, create: isCreate }),
        });
        const data = await res.json();
        if (res.ok && data.root) {
          currentWorkspaceRoot = data.root;
          applyChatOnlyUi(false);
          closeWorkspaceModal();
          await refreshFiles();
          if (activeRightTab === 'graph') loadGraph();
        } else {
          if (err) { err.textContent = data.error || 'Failed to switch workspace.'; err.style.display = 'block'; }
        }
      } catch (e) {
        if (err) { err.textContent = 'Error: ' + e.message; err.style.display = 'block'; }
      }
    }

    async function refreshFiles() {
      try {
        const res = await fetch('/api/files');
        if (res.ok) {
          const data = await res.json();
          workspaceFiles = data.files || [];
          if (data.root) {
            currentWorkspaceRoot = data.root;
            const rootLabel = document.getElementById('explorer-root-label');
            const parts = data.root.split(/[\\\\/]/);
            const base = parts[parts.length - 1] || data.root;
            if (rootLabel) {
              rootLabel.textContent = '📂 ' + base;
              rootLabel.title = data.root;
            }
            const statusWs = document.getElementById('status-workspace');
            if (statusWs && !isChatOnly) {
              statusWs.textContent = 'Workspace: ' + base;
              statusWs.title = data.root;
            }
            if (!isChatOnly) {
              const ctxLabel = document.getElementById('chat-context-label');
              if (ctxLabel) ctxLabel.textContent = base;
            }
          }
          renderFileTree(workspaceFiles);
        }
      } catch (err) {
        console.error('Failed to load files:', err);
      }
    }

    function renderFileTree(files) {
      const container = document.getElementById('file-tree-list');
      container.innerHTML = '';
      if (files.length === 0) {
        container.innerHTML = '<div style="color:var(--text-dim); padding:8px;">No files found.</div>';
        return;
      }
      files.forEach(f => {
        const item = document.createElement('div');
        item.className = 'tree-node' + (currentSelectedPath === f.path ? ' selected' : '');
        const isModified = modifiedFiles.includes(f.path);
        const ext = f.path.split('.').pop().toLowerCase();
        const isImg = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'bmp'].includes(ext);
        const isAud = ['mp3', 'wav', 'ogg'].includes(ext);
        const isVid = ['mp4', 'webm'].includes(ext);
        const icon = f.isDir ? '📁' : isImg ? '🖼️' : isAud ? '🎵' : isVid ? '🎬' : isModified ? '📝' : '📄';
        const modBadge = isModified ? ' <span style="color:var(--green); font-size:10px;">[modified]</span>' : '';
        item.innerHTML = \`<span>\${icon} \${escapeHtml(f.path)}\${modBadge}</span>\`;
        if (!f.isDir) {
          item.onclick = () => openFile(f.path);
        }
        container.appendChild(item);
      });
    }

    function filterFiles(query) {
      if (!query) {
        renderFileTree(workspaceFiles);
        return;
      }
      const q = query.toLowerCase();
      const filtered = workspaceFiles.filter(f => f.path.toLowerCase().includes(q));
      renderFileTree(filtered);
    }

    async function openFile(filePath) {
      currentSelectedPath = filePath;
      renderFileTree(workspaceFiles);
      switchRightTab('viewer');
      document.getElementById('current-view-file').textContent = filePath;
      const contentEl = document.getElementById('viewer-content');
      contentEl.style.whiteSpace = 'normal';
      contentEl.innerHTML = '<div style="color:var(--text-dim); padding:16px;">Loading file...</div>';
      try {
        const ext = filePath.split('.').pop().toLowerCase();
        const fileUrl = '/api/file?path=' + encodeURIComponent(filePath);
        if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'bmp'].includes(ext)) {
          contentEl.innerHTML = \`
            <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; padding:24px; min-height:300px; text-align:center;">
              <div style="margin-bottom:16px; border:1px solid var(--border); border-radius:8px; padding:12px; background:var(--bg-card); box-shadow:0 8px 24px rgba(0,0,0,0.3); max-width:100%; max-height:75vh; overflow:auto;">
                <img src="\${fileUrl}" alt="\${escapeHtml(filePath)}" style="max-width:100%; max-height:70vh; object-fit:contain; border-radius:4px; display:block;" />
              </div>
              <div style="display:flex; gap:16px; font-size:12px;">
                <a href="\${fileUrl}" target="_blank" style="color:var(--accent); text-decoration:none;">↗ Open in New Tab</a>
                <a href="\${fileUrl}" download="\${escapeHtml(filePath.split('/').pop())}" style="color:var(--accent); text-decoration:none;">⬇ Download Asset</a>
              </div>
            </div>\`;
          return;
        }
        if (['mp3', 'wav', 'ogg'].includes(ext)) {
          contentEl.innerHTML = \`
            <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; padding:32px; text-align:center;">
              <audio controls src="\${fileUrl}" style="width:100%; max-width:400px; margin-bottom:16px;"></audio>
              <a href="\${fileUrl}" download style="color:var(--accent); font-size:12px; text-decoration:none;">⬇ Download Audio</a>
            </div>\`;
          return;
        }
        if (['mp4', 'webm'].includes(ext)) {
          contentEl.innerHTML = \`
            <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; padding:24px; text-align:center;">
              <video controls src="\${fileUrl}" style="max-width:100%; max-height:70vh; border-radius:8px; margin-bottom:16px;"></video>
              <a href="\${fileUrl}" download style="color:var(--accent); font-size:12px; text-decoration:none;">⬇ Download Video</a>
            </div>\`;
          return;
        }

        contentEl.style.whiteSpace = 'pre';
        const res = await fetch(fileUrl);
        if (res.ok) {
          const text = await res.text();
          contentEl.textContent = text;
        } else {
          contentEl.textContent = 'Error loading file: ' + res.statusText;
        }
      } catch (err) {
        contentEl.style.whiteSpace = 'pre';
        contentEl.textContent = 'Error loading file: ' + err.message;
      }
    }

    async function loadDiffs() {
      const diffContent = document.getElementById('diff-content');
      try {
        const res = await fetch('/api/diffs');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        const diffs = data.diffs || [];
        const dcEl2 = document.getElementById('diff-count');
        if (dcEl2) dcEl2.textContent = diffs.length;
        const dcbEl2 = document.getElementById('diff-count-badge');
        if (dcbEl2) dcbEl2.textContent = diffs.length;
        document.getElementById('diff-file-title').textContent = diffs.length > 0
          ? 'Modified Files (' + diffs.length + ')'
          : 'No Modified Files';

        if (diffs.length === 0) {
          diffContent.innerHTML = '<div style="color:var(--text-dim); padding:16px;">No files modified in current session yet.<br>Edits made by autonomous tools (<code>write_file</code>, <code>edit_file</code>, <code>apply_patch</code>) will show real-time diffs here.</div>';
          return;
        }

        diffContent.innerHTML = '';
        diffs.forEach((d) => {
          const card = document.createElement('div');
          card.style.cssText = 'border:1px solid var(--border); border-radius:6px; margin-bottom:16px; overflow:hidden; background:var(--card-bg);';

          const actionColor = d.action === 'created' ? 'var(--green)' : d.action === 'deleted' ? 'var(--red)' : 'var(--accent)';
          const header = document.createElement('div');
          header.style.cssText = 'display:flex; justify-content:space-between; align-items:center; padding:8px 12px; background:var(--panel-bg); border-bottom:1px solid var(--border);';
          const titleDiv = document.createElement('div');
          titleDiv.innerHTML = '<strong style="color:var(--text)">📄 ' + escapeHtml(d.rel) + '</strong> <span style="font-size:10px; padding:1px 6px; border-radius:3px; font-weight:bold; background:#1f6feb33; color:' + actionColor + '; text-transform:uppercase;">' + escapeHtml(d.action) + '</span>';
          header.appendChild(titleDiv);
          const openBtn = document.createElement('button');
          openBtn.className = 'btn';
          openBtn.style.cssText = 'padding:2px 8px; font-size:11px;';
          openBtn.textContent = 'View Full File';
          openBtn.onclick = () => openFile(d.rel);
          header.appendChild(openBtn);
          card.appendChild(header);

          const pre = document.createElement('pre');
          pre.style.cssText = 'margin:0; padding:8px 0; font-family:Consolas, monospace; font-size:11.5px; line-height:1.45; overflow-x:auto; background:var(--bg); color:var(--text);';

          if (d.binary) {
            const row = document.createElement('div');
            row.style.cssText = 'padding:8px 12px; color:var(--text-dim);';
            row.textContent = 'Binary file changed — use the File Viewer to review it.';
            pre.appendChild(row);
          } else if (d.skipped) {
            // Oversized edit — the server skips the O(N·M) patch computation so
            // the request can't block. Point the user at the file viewer instead.
            const row = document.createElement('div');
            row.style.cssText = 'padding:8px 12px; color:var(--yellow);';
            row.textContent = 'File too large to diff — use the File Viewer to review changes.';
            pre.appendChild(row);
          } else {
            const lines = (d.patch || '').split(String.fromCharCode(10)).map(l => l.replace(String.fromCharCode(13), ''));
            lines.forEach((line, lineIdx) => {
              const row = document.createElement('div');
              row.style.cssText = 'padding:1px 12px; white-space:pre;';
              if (line.startsWith('+++') || line.startsWith('---')) {
                row.style.color = 'var(--text-dim)';
                row.style.fontWeight = 'bold';
              } else if (line.startsWith('+')) {
                row.style.background = 'var(--diff-add)';
                row.style.color = 'var(--diff-add-text)';
              } else if (line.startsWith('-')) {
                row.style.background = 'var(--diff-del)';
                row.style.color = 'var(--diff-del-text)';
              } else if (line.startsWith('@@')) {
                // A hunk payload is the header PLUS its body lines — the server
                // parses it back into a patch, so the header alone is useless.
                const hunkLines = [line];
                for (let k = lineIdx + 1; k < lines.length && !lines[k].startsWith('@@'); k++) hunkLines.push(lines[k]);
                const hunkPayload = hunkLines.join(String.fromCharCode(10));
                const hunkBar = document.createElement('div');
                hunkBar.style.cssText = 'display:flex; justify-content:space-between; align-items:center; padding:3px 12px; background:#1f6feb15; border-top:1px solid #1f6feb33; border-bottom:1px solid #1f6feb33;';
                const headerText = document.createElement('span');
                headerText.style.cssText = 'color:var(--accent); font-weight:600; font-size:11px;';
                headerText.textContent = line;
                hunkBar.appendChild(headerText);

                const actions = document.createElement('div');
                actions.style.cssText = 'display:flex; gap:6px;';
                const acceptBtn = document.createElement('button');
                acceptBtn.className = 'btn';
                acceptBtn.style.cssText = 'padding:1px 6px; font-size:10px; color:var(--green);';
                acceptBtn.textContent = '✓ Accept Hunk';
                acceptBtn.onclick = (e) => { e.stopPropagation(); applyHunk(d.rel, hunkPayload, false); };

                const revertBtn = document.createElement('button');
                revertBtn.className = 'btn';
                revertBtn.style.cssText = 'padding:1px 6px; font-size:10px; color:var(--red);';
                revertBtn.textContent = '↺ Revert Hunk';
                revertBtn.onclick = (e) => { e.stopPropagation(); applyHunk(d.rel, hunkPayload, true); };

                actions.appendChild(acceptBtn);
                actions.appendChild(revertBtn);
                hunkBar.appendChild(actions);
                pre.appendChild(hunkBar);
                return;
              } else {
                row.style.color = 'var(--text-dim)';
              }
              row.textContent = line;
              pre.appendChild(row);
            });
          }

          card.appendChild(pre);
          diffContent.appendChild(card);
        });
      } catch (err) {
        diffContent.innerHTML = '<div style="color:var(--red); padding:16px;">Failed to load diffs: ' + escapeHtml(err.message) + '</div>';
      }
    }

    function renderDiffSummary(files) {
      loadDiffs();
    }

    async function triggerUndo() {
      try {
        const res = await fetch('/api/undo', { method: 'POST' });
        if (res.ok) {
          const data = await res.json();
          if (data.result) {
            sendAgentCmd('/undo');
            refreshFiles();
          }
        }
      } catch (e) {
        console.error('Undo failed:', e);
      }
    }

    function copyViewerContent() {
      const text = document.getElementById('viewer-content').textContent;
      navigator.clipboard.writeText(text);
    }

    // CodeGraph Logic
    async function loadGraph() {
      try {
        const res = await fetch('/api/graph');
        if (res.ok) {
          const data = await res.json();
          document.getElementById('g-files').textContent = data.stats.files;
          document.getElementById('g-symbols').textContent = data.stats.symbols;
          document.getElementById('g-imports').textContent = data.stats.importEdges;
          document.getElementById('g-calls').textContent = data.stats.callEdges;
          renderGraphSymbols(data.symbols);
        }
      } catch (err) {
        console.error('Failed to load graph:', err);
      }
    }

    function renderGraphSymbols(symbols) {
      const container = document.getElementById('graph-symbols-list');
      container.innerHTML = '';
      if (!symbols || symbols.length === 0) {
        container.innerHTML = '<div style="color:var(--text-dim); padding:8px;">No symbols found in graph.</div>';
        return;
      }
      symbols.slice(0, 40).forEach(sym => {
        const card = document.createElement('div');
        card.className = 'symbol-card';
        card.innerHTML = \`
          <div class="symbol-header">
            <span class="symbol-kind">\${escapeHtml(sym.kind)}</span>
            <button class="btn btn-inject-sym" style="padding:1px 6px; font-size:10px;">Inject in Chat ⚡</button>
          </div>
          <div class="symbol-sig" title="\${escapeHtml(sym.signature)}">\${escapeHtml(sym.signature)}</div>
          <div class="symbol-loc">📄 \${escapeHtml(sym.file)}:line \${Number(sym.line) || 1}</div>
        \`;
        const btn = card.querySelector('.btn-inject-sym');
        if (btn) {
          btn.addEventListener('click', () => injectSymbolContext(sym.name));
        }
        container.appendChild(card);
      });
    }

    async function searchGraph(query) {
      if (!query) {
        loadGraph();
        return;
      }
      try {
        const res = await fetch('/api/graph/query?q=' + encodeURIComponent(query));
        if (res.ok) {
          const data = await res.json();
          const symbols = data.results.map(r => r.symbol);
          renderGraphSymbols(symbols);
        }
      } catch (err) {
        console.error('Graph search failed:', err);
      }
    }

    function injectSymbolContext(symName) {
      sendAgentCmd('/graph ' + symName);
      switchLeftTab('agent');
    }

    // Model Modal & Selector with Local vs Cloud separation
    async function openModelModal() {
      document.getElementById('model-modal').classList.add('open');
      document.getElementById('model-search').value = '';
      await loadModels();
      setTimeout(() => document.getElementById('model-search').focus(), 50);
    }
    function closeModelModal() {
      document.getElementById('model-modal').classList.remove('open');
    }

    function switchModelModalTab(tab) {
      activeModelTab = tab;
      document.getElementById('mtab-local').classList.toggle('active', tab === 'local');
      document.getElementById('mtab-cloud').classList.toggle('active', tab === 'cloud');
      document.getElementById('mtab-all').classList.toggle('active', tab === 'all');
      filterModels(document.getElementById('model-search').value);
    }

    let lastModelsFetchedAt = '';
    async function loadModels(forceRefresh) {
      try {
        const res = await fetch('/api/models' + (forceRefresh === true ? '?refresh=1' : ''));
        if (res.ok) {
          const data = await res.json();
          availableLocalModels = data.localModels || [];
          availableCloudModels = data.cloudModels || [];
          allAvailableModels = data.models || [];
          lastModelsFetchedAt = data.fetchedAt || new Date().toISOString();
          try { populateSetupModels(); restoreSetupWorkflowUi(); } catch (e) { /* setup modal not ready */ }
          document.getElementById('local-count').textContent = availableLocalModels.length;
          document.getElementById('cloud-count').textContent = availableCloudModels.length;
          const allCountEl = document.getElementById('all-count');
          if (allCountEl) allCountEl.textContent = allAvailableModels.length;

          if (data.activeModel) {
            activeModelId = data.activeModel;
            updateHeaderModelDisplay(data.activeModel, data.activeProvider);
            const statusModelEl = document.getElementById('status-model');
            if (statusModelEl) statusModelEl.textContent = 'Model: ' + activeModelId;
          }

          // Default tab: if cloud models exist and active is cloud/openrouter, open cloud; else if local exists open local; else cloud
          const isLocalActive = ['ollama', 'lmstudio', 'local'].includes(data.activeProvider);
          if (activeModelTab === 'all') {
            switchModelModalTab('all');
          } else if (availableCloudModels.length > 0 && !isLocalActive) {
            switchModelModalTab('cloud');
          } else if (availableLocalModels.length > 0) {
            switchModelModalTab('local');
          } else {
            switchModelModalTab('cloud');
          }
        }
      } catch (err) {
        console.error('Failed to load models:', err);
      }
    }

    function renderModelCards(models) {
      const container = document.getElementById('model-list-container');
      container.innerHTML = '';
      if (models.length === 0) {
        const msg = activeModelTab === 'local'
          ? '<div style="text-align:center; padding:20px 14px;">'
            + '<div style="background:var(--card-bg); border:1px solid var(--border); border-radius:8px; padding:16px; max-width:440px; margin:0 auto; text-align:left;">'
            + '<div style="display:flex; justify-content:space-between; align-items:center;">'
            + '<strong style="font-size:13px; color:var(--accent);">📦 Built-in Local Model (llama.cpp)</strong>'
            + '<span style="font-size:10.5px; color:var(--green); font-weight:600;">100% Offline & Free</span>'
            + '</div>'
            + '<p style="font-size:11.5px; color:var(--text-dim); margin:8px 0 12px 0; line-height:1.4;">'
            + 'No Ollama or LM Studio needed. Mugil IDE detects your laptop hardware and suggests the optimal quantized model automatically.'
            + '</p>'
            + '<button class="btn btn-primary" style="width:100%; justify-content:center; padding:8px 12px;" onclick="closeModelModal(); openWelcomeModal();">'
            + '⚡ Setup Suggested Local Model ↗'
            + '</button>'
            + '</div>'
            + '<div style="font-size:11px; color:var(--text-dim); margin-top:16px;">'
            + 'Already running Ollama or LM Studio?'
            + '<button class="btn" style="display:inline-flex; margin-left:6px; padding:3px 8px; font-size:10.5px;" onclick="closeModelModal(); openAccountModal();">Configure Port ↗</button>'
            + '</div>'
            + '</div>'
          : activeModelTab === 'cloud'
            ? '<div style="color:var(--text-dim); text-align:center; padding:24px;">No configured cloud models found.<br><br><button class="btn btn-primary" onclick="openAccountModal()">Add API Key in Accounts ↗</button></div>'
            : '<div style="color:var(--text-dim); text-align:center; padding:24px;">No active local or cloud models found.<br><br><button class="btn btn-primary" onclick="openAccountModal()">Configure in Accounts & Keys ↗</button></div>';
        container.innerHTML = msg;
        return;
      }

      if (activeModelTab === 'local') {
        const topBar = document.createElement('div');
        topBar.style.cssText = 'background:var(--card-bg); border:1px solid var(--border); border-radius:6px; padding:10px 12px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;';
        topBar.innerHTML = '<div style="display:flex; justify-content:space-between; align-items:center; width:100%; flex-wrap:wrap; gap:8px;">'
          + '<div>'
          + '<div style="font-weight:600; font-size:12.5px; color:var(--green);">💻 Local GGUF Engine (llama.cpp)</div>'
          + '<div style="font-size:11px; color:var(--text-dim);">100% offline models with zero API costs</div>'
          + '</div>'
          + '<div style="display:flex; gap:6px;">'
          + '<button class="btn btn-primary" onclick="closeModelModal(); openGgufManagerModal();" style="font-size:11px; padding:4px 10px;">⚙️ Manage & Download GGUFs ↗</button>'
          + '<button class="btn" onclick="closeModelModal(); openGgufPicker(&apos;model-modal&apos;);" style="font-size:11px; padding:4px 10px;">📁 Import .gguf</button>'
          + '<button class="btn" onclick="loadModels();" style="font-size:11px; padding:4px 8px;">🔄 Rescan</button>'
          + '</div>'
          + '</div>';
        container.appendChild(topBar);
      }

      models.forEach(function(m) {
        const card = document.createElement('div');
        const needsKey = m.configured === false;
        const isActive = !needsKey && m.id === activeModelId;
        card.className = 'modal-item-card' + (isActive ? ' active' : '');
        if (needsKey) { card.style.opacity = '0.72'; card.title = 'Needs an API key for ' + (m.providerLabel || m.provider || 'this provider'); }
        const keyBadge = needsKey ? '<span style="color:var(--role-waiting); font-size:10px; font-weight:bold;">[Needs API key]</span>' : '';
        const toolsBadge = m.supportsTools ? '<span style="color:var(--accent); font-size:10px; font-weight:bold;">[Tools]</span>' : '';
        const thinkBadge = m.supportsThinking ? '<span style="color:var(--magenta); font-size:10px; font-weight:bold;">[Thinking]</span>' : '';
        const sizeBadge = m.sizeBytes ? '<span style="color:var(--green); font-size:10px; font-weight:bold;">[' + (m.sizeBytes / 1e9).toFixed(2) + ' GB]</span>' : '';
        const prov = getProviderBadgeInfo(m.provider, m.providerLabel);
        const providerBadge = '<span style="display:inline-flex; align-items:center; gap:3px; background:rgba(255,255,255,0.06); border:1px solid var(--border); border-radius:4px; padding:1px 6px; font-size:10px; font-weight:600; color:' + (m.isLocal ? 'var(--green)' : 'var(--accent)') + ';">'
          + prov.logo + ' ' + escapeHtml(prov.name)
          + '</span>';
        const activeBadge = isActive
          ? '<span style="color:var(--green); font-weight:bold; font-size:11px;">● Active</span>'
          : (needsKey ? '<button class="btn" style="padding:2px 8px; font-size:10px; color:var(--role-waiting);">🔑 Add API key</button>' : '<button class="btn btn-primary" style="padding:2px 8px; font-size:10px;">Select & Run</button>');
        const isLocalGguf = m.provider === 'llamacpp' || (m.isLocal && m.id && m.id.endsWith('.gguf'));
        const sizeStr = m.sizeBytes ? (m.sizeBytes / 1e9).toFixed(2) + ' GB' : '';
        const delBtnHtml = isLocalGguf
          ? '<button class="btn" style="padding:2px 8px; font-size:10px; margin-left:6px; color:var(--red); border-color:rgba(207,34,46,0.35); background:transparent;" title="Permanently delete this model file from disk" onclick="event.stopPropagation(); deleteGgufModelPrompt(&apos;' + escapeHtml(m.id) + '&apos;, &apos;' + sizeStr + '&apos;);">🗑 Delete</button>'
          : '';
        
        card.onclick = function() {
          if (needsKey) {
            alert('"' + m.id + '" needs an API key for ' + (m.providerLabel || m.provider) + '. Add it in Accounts & Keys, or choose a local/configured model.');
            closeModelModal();
            openAccountModal();
            return;
          }
          selectModel(m.id, m.provider);
        };
        card.innerHTML = '<div>'
          + '<div style="display:flex; align-items:center; gap:8px;">'
          + '<span style="font-weight:600; font-size:13px; color:var(--text);">' + escapeHtml(m.name || m.id) + '</span>'
          + providerBadge
          + '</div>'
          + '<div style="font-size:11px; color:var(--text-dim); margin-top:3px;">'
          + keyBadge + ' ' + sizeBadge + ' · ' + escapeHtml(modelPricingView(m).text) + ' · Tier: <span style="text-transform:capitalize;">' + escapeHtml(m.tier || 'standard') + '</span> · ' + toolsBadge + ' ' + thinkBadge
          + '</div>'
          + '</div>'
          + '<div style="display:flex; align-items:center;">'
          + activeBadge
          + delBtnHtml
          + '</div>';
        container.appendChild(card);
      });
    }

    function filterModels(query) {
      const q = (query || '').toLowerCase();
      let sourceList = allAvailableModels;
      if (activeModelTab === 'local') sourceList = availableLocalModels;
      else if (activeModelTab === 'cloud') sourceList = availableCloudModels;

      const filtered = sourceList.filter(m =>
        m.id.toLowerCase().includes(q) ||
        (m.name && m.name.toLowerCase().includes(q)) ||
        (m.provider && m.provider.toLowerCase().includes(q)) ||
        (m.providerLabel && m.providerLabel.toLowerCase().includes(q))
      );
      renderModelCards(filtered);
    }

    async function selectModel(modelId, provider) {
      try {
        await fetch('/api/model', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: modelId, provider })
        });
        activeModelId = modelId;
        updateHeaderModelDisplay(modelId, provider);
        document.getElementById('status-model').textContent = 'Model: ' + modelId;
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'set_model', model: modelId, provider }));
        }
        closeModelModal();
      } catch (err) {
        console.error('Failed to select model:', err);
      }
    }

    function openWelcomeModal() {
      document.getElementById('welcome-modal').classList.add('open');
      const st = document.getElementById('welcome-local-status');
      if (st) st.style.display = 'none';
    }
    function closeWelcomeModal() {
      document.getElementById('welcome-modal').classList.remove('open');
      checkConfiguredProviders();
      populateSetupModels();
      if (!sessionStorage.getItem('mugil_session_configured')) {
        openSessionSetupModal();
      }
    }

    async function saveWelcomeCloudKey() {
      const select = document.getElementById('welcome-provider-select');
      const input = document.getElementById('welcome-key-input');
      const baseInput = document.getElementById('welcome-base-input');
      const modelInput = document.getElementById('welcome-model-input');
      const keyVal = input ? input.value.trim() : '';
      const baseVal = baseInput ? baseInput.value.trim() : '';
      const modelVal = modelInput ? modelInput.value.trim() : '';
      const [provider, keyVar] = (select.value || 'openrouter|OPENROUTER_API_KEY').split('|');
      const baseVarByProvider = {
        custom: 'CUSTOM_BASE_URL',
        openrouter: 'OPENROUTER_BASE_URL',
        openai: 'OPENAI_BASE_URL',
        anthropic: 'ANTHROPIC_BASE_URL',
        opencode: 'OPENCODE_BASE_URL',
      };
      const baseVar = baseVarByProvider[provider] || '';
      if (provider === 'custom' && !baseVal) {
        alert('Enter the Base URL for your custom provider (for example https://api.deepseek.com/v1).');
        return;
      }
      if (provider !== 'custom' && !keyVal && !baseVal) {
        alert('Please paste an API key');
        return;
      }
      const payload = { provider };
      if (keyVal) { payload.keyVar = keyVar; payload.value = keyVal; }
      if (baseVal && baseVar) { payload.baseVar = baseVar; payload.baseUrl = baseVal; }
      if (modelVal) payload.model = modelVal;
      try {
        const res = await fetch('/api/keys', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          alert('Saved ' + provider + ' provider successfully!');
          closeWelcomeModal();
          await loadModels();
          populateSetupModels();
          checkConfiguredProviders();
        } else {
          const err = await res.json();
          alert('Failed to save provider: ' + (err.error || res.statusText));
        }
      } catch (e) {
        alert('Error saving provider: ' + e.message);
      }
    }

    async function testAndSaveLocalAi(provider, defaultUrl) {
      const st = document.getElementById('welcome-local-status');
      if (st) {
        st.style.display = 'block';
        st.style.color = 'var(--text-dim)';
        st.textContent = 'Probing ' + provider + ' at ' + defaultUrl + '...';
      }
      const baseVar = provider === 'ollama' ? 'OLLAMA_BASE_URL' : 'LMSTUDIO_BASE_URL';
      try {
        const res = await fetch('/api/keys', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ provider, baseVar, baseUrl: defaultUrl }),
        });
        if (res.ok) {
          if (st) {
            st.style.color = 'var(--green)';
            st.textContent = '✓ Connected to ' + provider + '! Updating models...';
          }
          await loadModels();
          populateSetupModels();
          setTimeout(() => closeWelcomeModal(), 900);
        } else {
          const err = await res.json();
          if (st) {
            st.style.color = 'var(--red)';
            st.textContent = '⚠ ' + (err.error || 'Failed to connect');
          }
        }
      } catch (e) {
        if (st) {
          st.style.color = 'var(--red)';
          st.textContent = '⚠ Connection failed: ' + e.message;
        }
      }
    }

    const TOPOLOGY_LABELS = {
      'auto': '⚡ Auto',
      'hybrid-orchestrated': '🔄 Hybrid',
      'local-only': '💻 Local',
      'cloud-only': '☁️ Cloud',
    };

    const TOPOLOGY_EXPLAINERS = {
      'auto': 'Local model handles discovery, tasks & tools ($0); cloud synthesizes heavy code when keys are configured.',
      'hybrid-orchestrated': 'Dual-model pipeline: local SLM plans & scours code, cloud LLM synthesizes and audits (up to 90% savings).',
      'local-only': '100% offline & free on your machine: no API keys or cloud tokens used.',
      'cloud-only': 'Direct cloud API execution (Status Quo) for all turns and tools.',
    };

    function updateTopologyUi(val) {
      if (!val) val = 'auto';
      const normVal = val === 'hybrid' ? 'hybrid-orchestrated' : val === 'local' ? 'local-only' : val === 'cloud' ? 'cloud-only' : val;

      const iconEl = document.getElementById('header-engine-icon');
      const topoEl = document.getElementById('header-engine-topo');
      const statusEl = document.getElementById('header-engine-mode-status');
      const explainerEl = document.getElementById('header-engine-explainer');
      const setupStatusEl = document.getElementById('setup-topology-status');
      const setupExplainerEl = document.getElementById('setup-topology-explainer');

      const icons = { 'auto': '⚡', 'hybrid-orchestrated': '🔄', 'local-only': '💻', 'cloud-only': '☁️' };
      const names = { 'auto': 'Auto', 'hybrid-orchestrated': 'Hybrid', 'local-only': 'Local', 'cloud-only': 'Cloud' };
      const longNames = {
        'auto': '⚡ Adaptive Auto',
        'hybrid-orchestrated': '🔄 Hybrid Orchestrated',
        'local-only': '💻 100% Local Offline',
        'cloud-only': '☁️ Cloud Only (Status Quo)',
      };

      if (iconEl) iconEl.textContent = icons[normVal] || '⚡';
      if (topoEl) topoEl.textContent = names[normVal] || 'Auto';
      if (statusEl) statusEl.textContent = longNames[normVal] || '⚡ Adaptive Auto';
      if (explainerEl) explainerEl.textContent = TOPOLOGY_EXPLAINERS[normVal] || '';
      if (setupStatusEl) setupStatusEl.textContent = longNames[normVal] || '⚡ Adaptive Auto';
      if (setupExplainerEl) setupExplainerEl.textContent = TOPOLOGY_EXPLAINERS[normVal] || '';

      ['auto', 'hybrid-orchestrated', 'local-only', 'cloud-only'].forEach(function(m) {
        const btn = document.getElementById('etopo-' + m);
        if (btn) {
          if (m === normVal) btn.classList.add('active');
          else btn.classList.remove('active');
        }
        const wCard = document.getElementById('welcome-topo-' + m);
        if (wCard) {
          if (m === normVal) wCard.classList.add('active');
          else wCard.classList.remove('active');
        }
        const sCard = document.getElementById('setup-topo-' + m);
        if (sCard) {
          if (m === normVal) sCard.classList.add('active');
          else sCard.classList.remove('active');
        }
      });

      const select = document.getElementById('topology-select');
      if (select) select.value = normVal;
    }

    function initExecutionTopology() {
      const saved = localStorage.getItem('mugil_topology') || 'auto';
      updateTopologyUi(saved);
    }

    function setExecutionTopology(val) {
      localStorage.setItem('mugil_topology', val);
      updateTopologyUi(val);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'set_topology', topology: val }));
      }
    }

    async function loadLlamaHardwareInfo() {
      try {
        const res = await fetch('/api/llamacpp/status');
        if (res.ok) {
          const data = await res.json();
          const badge = document.getElementById('welcome-hw-badge');
          if (badge && data.hardware) {
            badge.textContent = data.hardware.totalRamGb + ' GB RAM · ' + data.hardware.cpuCores + ' cores · ' + String(data.hardware.gpu).toUpperCase();
          }
          if (data.recommended && data.recommended.length > 0) {
            const select = document.getElementById('welcome-llamacpp-select');
            if (select) {
              select.innerHTML = data.recommended.map(function(m) {
                const isDownloaded = data.models && data.models.some(function(inst) {
                  return inst.file.toLowerCase().includes(m.id.toLowerCase()) || m.id.toLowerCase().includes(inst.file.toLowerCase().replace('.gguf', ''));
                });
                const dlBadge = isDownloaded ? ' · ✓ Downloaded' : '';
                return '<option value="' + m.id + '">' + (m.label || m.name || m.id) + ' (' + (m.sizeBytes / 1e9).toFixed(1) + ' GB' + dlBadge + ')</option>';
              }).join('');
            }
          }
          if (data.models && data.models.length > 0) {
            const btn = document.getElementById('welcome-llamacpp-btn');
            if (btn && data.status?.state !== 'running') {
              btn.textContent = '▶ Start Local Engine';
              btn.disabled = false;
            }
          }
          if (data.status?.state === 'running') {
            const btn = document.getElementById('welcome-llamacpp-btn');
            if (btn) {
              btn.textContent = '✓ Running';
              btn.disabled = true;
            }
          }
        }
      } catch {
        /* ignore */
      }
    }

    async function handleWelcomeLlamaAction() {
      const btn = document.getElementById('welcome-llamacpp-btn');
      const select = document.getElementById('welcome-llamacpp-select');
      const prog = document.getElementById('welcome-llamacpp-progress');
      const fill = document.getElementById('welcome-llamacpp-fill');
      const phase = document.getElementById('welcome-llamacpp-phase');
      const bytes = document.getElementById('welcome-llamacpp-bytes');
      const status = document.getElementById('welcome-llamacpp-status');
      if (!btn || !select) return;

      const catalogId = select.value;
      btn.disabled = true;
      btn.textContent = 'Setting up...';
      if (prog) prog.style.display = 'block';
      if (fill) fill.style.width = '0%';
      if (phase) phase.textContent = 'Checking llama-server binary...';
      if (bytes) bytes.textContent = '';
      if (status) { status.style.display = 'none'; status.textContent = ''; }

      try {
        // Step 1: Ensure binary
        if (phase) phase.textContent = 'Installing llama-server binary...';
        const binRes = await fetch('/api/llamacpp/install-binary', { method: 'POST' });
        if (!binRes.ok) {
          const errData = await binRes.json().catch(() => ({}));
          throw new Error(errData.error || ('HTTP ' + binRes.status + ' during binary install'));
        }

        // Step 2: Download weights (with resume support)
        if (fill) fill.style.width = '0%';
        if (phase) phase.textContent = 'Downloading model weights...';
        if (bytes) bytes.textContent = '';
        if (status) { status.style.display = 'none'; status.textContent = ''; }
        btn.textContent = 'Downloading...';
        const dlRes = await fetch('/api/llamacpp/download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ catalogId }),
        });
        if (!dlRes.ok) {
          const errData = await dlRes.json().catch(() => ({}));
          throw new Error(errData.error || ('HTTP ' + dlRes.status + ' during model download'));
        }

        // Step 3: Start server
        if (fill) fill.style.width = '100%';
        if (phase) phase.textContent = 'Starting llama.cpp server...';
        if (bytes) bytes.textContent = 'Loading weights...';
        btn.textContent = 'Starting...';
        const startRes = await fetch('/api/llamacpp/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ catalogId }),
        });

        if (startRes.ok) {
          btn.textContent = '✓ Ready';
          if (phase) phase.textContent = 'Local model ready!';
          if (bytes) bytes.textContent = '100%';
          const startData = await startRes.json().catch(() => ({}));
          const targetModel = startData.model || catalogId;
          await selectModel(targetModel, 'llamacpp');
          await loadModels();
          populateSetupModels();
          setTimeout(() => closeWelcomeModal(), 900);
        } else {
          const err = await startRes.json().catch(() => ({}));
          const errMsg = err.error || 'Unknown error';
          if (status) {
            status.style.display = 'block';
            status.style.color = 'var(--red)';
            status.textContent = errMsg;
          }
          alert('Failed to start llama.cpp: ' + errMsg);
          btn.disabled = false;
          btn.textContent = 'Start';
        }
      } catch (e) {
        if (status) {
          status.style.display = 'block';
          status.style.color = 'var(--red)';
          status.textContent = 'Setup failed: ' + e.message;
        }
        alert('Setup failed: ' + e.message);
        btn.disabled = false;
        btn.textContent = 'Retry Setup';
      }
    }

    // Local GGUF Model Manager Modal & Operations
    async function openGgufManagerModal() {
      closeModelModal();
      closeWelcomeModal();
      closeAccountModal();
      const modal = document.getElementById('gguf-manager-modal');
      if (modal) modal.classList.add('open');
      await refreshGgufManagerData();
    }

    function closeGgufManagerModal() {
      const modal = document.getElementById('gguf-manager-modal');
      if (modal) modal.classList.remove('open');
      loadModels();
      populateSetupModels();
    }

    async function refreshGgufManagerData() {
      try {
        const res = await fetch('/api/llamacpp/status');
        if (res.ok) {
          const data = await res.json();
          // Hardware probe
          const hw = data.hardware;
          const hwEl = document.getElementById('gmm-hw-info');
          if (hwEl) {
            hwEl.textContent = hw
              ? (hw.totalRamGb + ' GB RAM · ' + hw.cpuCores + ' CPU cores · GPU: ' + String(hw.gpu).toUpperCase() + (hw.vramGb ? ' (' + hw.vramGb + ' GB VRAM)' : ''))
              : 'Hardware probe ready';
          }
          // Server state & toggle button
          const isRunning = data.status && data.status.state === 'running';
          const badge = document.getElementById('gmm-engine-badge');
          if (badge) {
            badge.textContent = isRunning ? ('● Running (Port ' + (data.status.port || 8080) + ')') : '○ Stopped';
            badge.style.color = isRunning ? 'var(--green)' : 'var(--text-dim)';
            badge.style.borderColor = isRunning ? 'rgba(63,185,80,0.4)' : 'var(--border)';
            badge.style.background = isRunning ? 'rgba(63,185,80,0.15)' : 'transparent';
          }
          const sbtn = document.getElementById('gmm-server-toggle-btn');
          if (sbtn) {
            sbtn.textContent = isRunning ? '■ Stop Engine' : '▶ Start Engine';
            sbtn.style.color = isRunning ? 'var(--red)' : 'var(--green)';
          }

          renderGgufInstalledList(data);
          renderGgufCatalogList(data);
        }
      } catch (err) {
        console.error('Failed to load GGUF status:', err);
      }
    }

    function renderGgufInstalledList(data) {
      const container = document.getElementById('gmm-installed-list');
      const countEl = document.getElementById('gmm-installed-count');
      if (!container) return;

      const models = data.models || [];
      if (countEl) countEl.textContent = String(models.length);

      if (models.length === 0) {
        container.innerHTML = '<div style="text-align:center; padding:18px; color:var(--text-dim); background:var(--card-bg); border-radius:6px; border:1px dashed var(--border); font-size:12px;">'
          + 'No .gguf model files installed yet. Download a recommended laptop model below, or import an existing file.'
          + '</div>';
        return;
      }

      container.innerHTML = '';
      models.forEach(function(m) {
        const sizeGb = (m.sizeBytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
        const isLoaded = data.status && data.status.state === 'running' && data.status.modelPath && data.status.modelPath.endsWith(m.file);

        const card = document.createElement('div');
        card.style.cssText = 'background:var(--card-bg); border:1px solid ' + (isLoaded ? 'var(--green)' : 'var(--border)') + '; border-radius:6px; padding:10px 14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;';
        
        const left = document.createElement('div');
        left.innerHTML = '<div style="font-weight:600; font-size:12.5px; color:var(--text); word-break:break-all;">' + escapeHtml(m.file) + '</div>'
          + '<div style="font-size:11px; color:var(--text-dim); margin-top:3px; display:flex; align-items:center; gap:8px;">'
          + '<span style="color:var(--accent); font-weight:600;">' + sizeGb + '</span>'
          + '<span>·</span>'
          + (isLoaded
              ? '<span style="color:var(--green); font-weight:600; display:flex; align-items:center; gap:4px;"><span style="width:7px; height:7px; border-radius:50%; background:var(--green); display:inline-block;"></span> Currently Running & Loaded</span>'
              : '<span style="color:var(--text-dim);">○ Available on Disk</span>')
          + '</div>';

        const right = document.createElement('div');
        right.style.cssText = 'display:flex; align-items:center; gap:6px;';

        if (isLoaded) {
          right.innerHTML = '<span style="font-size:11px; color:var(--green); font-weight:600; padding:3px 8px; border:1px solid var(--green); border-radius:4px;">✓ Loaded</span>';
        } else {
          const actBtn = document.createElement('button');
          actBtn.className = 'btn btn-primary';
          actBtn.style.cssText = 'font-size:11px; padding:4px 10px;';
          actBtn.textContent = '▶ Load & Activate';
          actBtn.onclick = function() { loadAndActivateGgufModel(m.file); };
          right.appendChild(actBtn);
        }

        const delBtn = document.createElement('button');
        delBtn.className = 'btn';
        delBtn.style.cssText = 'font-size:11px; padding:4px 8px; color:var(--red); border-color:rgba(207,34,46,0.3);';
        delBtn.innerHTML = '🗑 Delete';
        delBtn.title = 'Permanently delete this GGUF file to reclaim disk space';
        delBtn.onclick = function() { deleteGgufModelPrompt(m.file, sizeGb); };
        right.appendChild(delBtn);

        card.appendChild(left);
        card.appendChild(right);
        container.appendChild(card);
      });
    }

    function renderGgufCatalogList(data) {
      const laptopContainer = document.getElementById('gmm-catalog-laptop-list');
      const gpuContainer = document.getElementById('gmm-catalog-gpu-list');
      if (!laptopContainer || !gpuContainer) return;

      const catalog = data.catalog || [];
      const installed = data.models || [];

      laptopContainer.innerHTML = '';
      gpuContainer.innerHTML = '';

      catalog.forEach(function(m) {
        const sizeGb = (m.sizeBytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
        const isDownloaded = installed.some(function(inst) {
          return inst.file === m.hfFile || inst.file.toLowerCase().includes(m.id.toLowerCase());
        });

        const isLaptopFriendly = m.paramsB <= 3;
        const targetContainer = isLaptopFriendly ? laptopContainer : gpuContainer;

        const card = document.createElement('div');
        card.style.cssText = 'background:var(--card-bg); border:1px solid var(--border); border-radius:6px; padding:10px 12px; display:flex; flex-direction:column; justify-content:space-between; gap:8px;';

        const speedBadge = m.paramsB <= 1.5
          ? '<span style="color:var(--green); font-size:10px; font-weight:600;">⚡ Ultra Fast CPU (25–35 tok/s)</span>'
          : m.paramsB <= 3
            ? '<span style="color:var(--green); font-size:10px; font-weight:600;">⚡ Fast Laptop Sweet Spot (15–20 tok/s)</span>'
            : '<span style="color:var(--accent); font-size:10px; font-weight:600;">🚀 Heavy · High RAM/GPU (2–5 tok/s on CPU)</span>';

        let actionHtml = '';
        if (isDownloaded) {
          actionHtml = '<div style="display:flex; justify-content:space-between; align-items:center;">'
            + '<span style="color:var(--green); font-size:11px; font-weight:600;">✓ Installed</span>'
            + '<div style="display:flex; gap:4px;">'
            + '<button class="btn btn-primary" onclick="loadAndActivateGgufModel(&apos;' + escapeHtml(m.hfFile) + '&apos;)" style="padding:2px 8px; font-size:10.5px;">Load ↗</button>'
            + '<button class="btn" style="padding:2px 6px; font-size:10.5px; color:var(--red); border-color:rgba(207,34,46,0.3);" title="Delete model file" onclick="deleteGgufModelPrompt(&apos;' + escapeHtml(m.hfFile) + '&apos;, &apos;' + sizeGb + '&apos;)">🗑</button>'
            + '</div>'
            + '</div>';
        } else {
          actionHtml = '<button class="btn" id="btn-dl-' + m.id + '" onclick="startDownloadCatalogModel(&apos;' + m.id + '&apos;)" style="width:100%; justify-content:center; padding:4px 8px; font-size:11px; color:var(--accent); border-color:rgba(88,166,255,0.4);">'
            + '⬇ Download (' + sizeGb + ')'
            + '</button>';
        }

        card.innerHTML = '<div>'
          + '<div style="display:flex; justify-content:space-between; align-items:flex-start;">'
          + '<strong style="font-size:12px; color:var(--text);">' + escapeHtml(m.label || m.id) + '</strong>'
          + '<span style="font-size:10.5px; color:var(--accent); font-weight:600;">' + sizeGb + '</span>'
          + '</div>'
          + '<div style="margin:4px 0 2px 0;">' + speedBadge + '</div>'
          + '<div style="font-size:10.5px; color:var(--text-dim);">' + (m.supportsTools ? '✓ Tool calling' : 'No tools') + ' · ' + (m.contextWindow / 1000).toFixed(0) + 'k ctx · ' + m.quant + '</div>'
          + '</div>'
          + '<div>' + actionHtml + '</div>';

        targetContainer.appendChild(card);
      });
    }

    async function deleteGgufModelPrompt(file, sizeStr) {
      if (!confirm('Are you sure you want to permanently delete: ' + file + ' (' + sizeStr + ')?\\n\\nThis will free disk space immediately.')) {
        return;
      }
      try {
        const res = await fetch('/api/llamacpp/models', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ file: file }),
        });
        if (res.ok) {
          await refreshGgufManagerData();
          await loadModels();
          populateSetupModels();
        } else {
          const err = await res.json().catch(function() { return {}; });
          alert('Failed to delete model: ' + (err.error || 'Unknown error'));
        }
      } catch (e) {
        alert('Failed to delete model: ' + e.message);
      }
    }

    async function startDownloadCatalogModel(catalogId) {
      const btn = document.getElementById('btn-dl-' + catalogId);
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Starting download...';
      }
      const banner = document.getElementById('gmm-download-banner');
      if (banner) banner.style.display = 'block';

      try {
        const res = await fetch('/api/llamacpp/download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ catalogId: catalogId }),
        });
        if (res.ok) {
          const result = await res.json();
          alert('✓ Model download completed: ' + result.file);
          await refreshGgufManagerData();
          await loadModels();
          populateSetupModels();
          if (confirm('Model downloaded successfully! Would you like to load and activate it now?')) {
            await loadAndActivateGgufModel(result.file);
          }
        } else {
          const err = await res.json().catch(function() { return {}; });
          alert('Download failed: ' + (err.error || 'Server error'));
        }
      } catch (e) {
        alert('Download failed: ' + e.message);
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'Retry Download';
        }
      }
    }

    async function downloadCustomGgufUrl() {
      const input = document.getElementById('gmm-custom-url');
      if (!input || !input.value.trim()) {
        alert('Please enter a valid HTTP or HTTPS download URL for the .gguf file.');
        return;
      }
      const url = input.value.trim();
      const banner = document.getElementById('gmm-download-banner');
      if (banner) banner.style.display = 'block';

      try {
        const res = await fetch('/api/llamacpp/download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: url }),
        });
        if (res.ok) {
          const result = await res.json();
          alert('✓ Custom model downloaded successfully: ' + result.file);
          input.value = '';
          await refreshGgufManagerData();
          await loadModels();
          populateSetupModels();
          if (confirm('Model downloaded! Would you like to load and activate it now?')) {
            await loadAndActivateGgufModel(result.file);
          }
        } else {
          const err = await res.json().catch(function() { return {}; });
          alert('Download failed: ' + (err.error || 'Server error'));
        }
      } catch (e) {
        alert('Download failed: ' + e.message);
      }
    }

    async function loadAndActivateGgufModel(file) {
      try {
        const res = await fetch('/api/llamacpp/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ file: file }),
        });
        if (res.ok) {
          const data = await res.json();
          const targetModel = data.model || file;
          await selectModel(targetModel, 'llamacpp');
          await refreshGgufManagerData();
          await loadModels();
          populateSetupModels();
        } else {
          const err = await res.json().catch(function() { return {}; });
          alert('Failed to start llama-server with ' + file + ': ' + (err.error || 'Error'));
        }
      } catch (e) {
        alert('Failed to start model: ' + e.message);
      }
    }

    async function toggleLlamaServerState() {
      try {
        const statusRes = await fetch('/api/llamacpp/status');
        if (!statusRes.ok) return;
        const statusData = await statusRes.json();
        const isRunning = statusData.status && statusData.status.state === 'running';

        if (isRunning) {
          await fetch('/api/llamacpp/stop', { method: 'POST' });
        } else {
          const models = statusData.models || [];
          if (models.length === 0) {
            alert('No .gguf models installed yet to start server. Download a model below first.');
            return;
          }
          await fetch('/api/llamacpp/start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ file: models[0].file }),
          });
        }
        await refreshGgufManagerData();
        await loadModels();
      } catch (e) {
        alert('Failed to toggle server state: ' + e.message);
      }
    }

    // Account & Keys Modal
    async function openAccountModal() {
      closeModelModal();
      document.getElementById('account-modal').classList.add('open');
      const container = document.getElementById('provider-list-container');
      container.innerHTML = '<div style="color:var(--text-dim); text-align:center; padding:20px;">Loading provider accounts...</div>';
      try {
        const res = await fetch('/api/keys');
        if (res.ok) {
          const data = await res.json();
          renderProviders(data);
        }
      } catch (err) {
        container.innerHTML = '<div style="color:var(--red); padding:12px;">Failed to load accounts.</div>';
      }
    }
    function closeAccountModal() {
      document.getElementById('account-modal').classList.remove('open');
      checkConfiguredProviders();
      populateSetupModels();
    }

    function renderProviders(data) {
      const providers = data.providers || (Array.isArray(data) ? data : []);
      const activeProvider = data.activeProvider || '';
      const unusedCount = data.unusedCount !== undefined ? data.unusedCount : providers.filter(p => p.isUnused).length;
      const configuredCount = providers.filter(p => p.isConfigured).length;

      const container = document.getElementById('provider-list-container');
      container.innerHTML = '';

      // API Key Manager Header Status & Bulk Actions
      const headerBar = document.createElement('div');
      headerBar.className = 'api-key-manager-header';
      headerBar.style = 'display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; padding:10px 14px; background:rgba(255,255,255,0.03); border:1px solid var(--border); border-radius:6px;';
      headerBar.innerHTML = \`
        <div>
          <div style="font-size:12px; font-weight:600; color:var(--text); display:flex; align-items:center; gap:6px;">
            <span>Active Provider:</span>
            <span style="color:var(--accent); text-transform:uppercase; font-size:11px; padding:1px 6px; background:rgba(59,130,246,0.15); border:1px solid rgba(59,130,246,0.3); border-radius:4px;">\${escapeHtml(activeProvider || 'openrouter')}</span>
          </div>
          <div style="font-size:11px; color:var(--text-dim); margin-top:3px;">
            \${unusedCount > 0
              ? \`<span style="color:var(--amber, #f59e0b); font-weight:500;">🟡 \${unusedCount} unused key(s) configured (inactive)</span>\`
              : \`<span style="color:var(--green, #22c55e);">🟢 All configured keys are in active use</span>\`}
            · <span>\${configuredCount} configured</span>
          </div>
        </div>
        <div style="display:flex; gap:6px;">
          \${unusedCount > 0 ? \`
            <button class="btn" onclick="deleteUnusedKeys()" style="font-size:11px; padding:4px 10px; background:rgba(245,158,11,0.15); border:1px solid var(--amber, #f59e0b); color:var(--amber, #f59e0b); font-weight:500;" title="Delete keys for all providers except active">
              🗑️ Delete Unused (\${unusedCount})
            </button>
          \` : ''}
        </div>
      \`;
      container.appendChild(headerBar);

      // Providers List
      providers.forEach(p => {
        const row = document.createElement('div');
        row.className = 'provider-row';
        const isConn = p.isConfigured;
        const isActive = p.isActive;
        const isUnused = p.isUnused;

        let statusBadge = '';
        if (isActive) {
          statusBadge = '<span style="font-size:10px; padding:2px 6px; background:rgba(34,197,94,0.15); border:1px solid var(--green, #22c55e); color:var(--green, #22c55e); border-radius:10px; font-weight:600;">ACTIVE</span>';
        } else if (isUnused) {
          statusBadge = '<span style="font-size:10px; padding:2px 6px; background:rgba(245,158,11,0.15); border:1px solid var(--amber, #f59e0b); color:var(--amber, #f59e0b); border-radius:10px; font-weight:600;">UNUSED</span>';
        }

        const statusPill = isConn
          ? \`<span style="color:var(--green); font-size:11px; font-weight:500;">Connected (\${escapeHtml(p.maskedKey ? (p.baseUrl ? p.maskedKey + ' · ' + p.baseUrl : p.maskedKey) : (p.baseUrl || 'configured'))})</span>\`
          : \`<span style="color:var(--text-dim); font-size:11px;">⚪ Not Configured</span>\`;

        row.innerHTML = \`
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <div>
              <div style="display:flex; align-items:center; gap:6px;">
                <strong style="font-size:13px;">\${escapeHtml(p.label)}</strong>
                \${statusBadge}
              </div>
              <div style="font-size:11px; color:var(--text-dim); margin-top:2px;">\${statusPill}</div>
            </div>
            <div style="display:flex; align-items:center; gap:6px;">
              \${isConn && !isActive ? \`
                <button class="btn" onclick="makeActiveProvider('\${p.id}')" style="font-size:11px; padding:3px 8px;" title="Set \${escapeHtml(p.id)} as the active AI provider">
                  Switch To
                </button>
              \` : ''}
              \${isConn ? \`
                <button class="btn" onclick="deleteProviderKey('\${p.id}', '\${escapeHtml(p.label)}')" style="font-size:11px; padding:3px 8px; color:var(--red, #ef4444); border-color:rgba(239,68,68,0.3);" title="Delete this provider API key">
                  🗑️ Delete
                </button>
              \` : ''}
              \${p.url && !p.custom ? \`<a href="\${p.url}" target="_blank" style="color:var(--accent); font-size:11px; text-decoration:none; margin-left:4px;">Get Key ↗</a>\` : ''}
            </div>
          </div>
          <div style="display:flex; gap:6px; margin-top:6px; flex-wrap:wrap; align-items:center;">
            \${p.keyVar && p.baseVar !== p.keyVar ? \`
              <input type="password" class="input-field" id="key-input-\${p.id}" placeholder="\${p.id === 'custom' ? 'API key (optional for local endpoints)' : 'Enter new ' + p.keyVar}" value="" autocomplete="off" style="flex:1 1 160px;" />
            \` : ''}
            \${p.baseVar ? \`
              <input type="text" class="input-field" id="base-input-\${p.id}" placeholder="Base URL\${p.defaultBaseUrl ? ' (default: ' + escapeHtml(p.defaultBaseUrl) + ')' : ''}" value="\${escapeHtml(p.baseUrl || '')}" autocomplete="off" spellcheck="false" style="flex:1 1 220px;" />
            \` : ''}
            \${p.id === 'custom' ? \`
              <input type="text" class="input-field" id="model-input-\${p.id}" placeholder="Model ID (optional, e.g. deepseek-chat)" value="" autocomplete="off" spellcheck="false" style="flex:1 1 200px;" />
            \` : ''}
            <button class="btn btn-primary" onclick="saveProviderKey('\${p.id}', '\${p.keyVar}', '\${p.baseVar || ''}')">Save</button>
          </div>
          \${p.id === 'custom' ? '<div style="font-size:10.5px; color:var(--text-dim); margin-top:4px;">Any OpenAI-compatible endpoint: DeepSeek, Groq, xAI, Mistral, Fireworks, a proxy, or a local server. Base URL is required; API key is optional for local endpoints. Model ID is optional when the endpoint serves /models.</div>' : ''}
        \`;
        container.appendChild(row);
      });

      // Bottom management toolbar
      if (configuredCount > 0) {
        const bottomBar = document.createElement('div');
        bottomBar.style = 'display:flex; justify-content:space-between; align-items:center; margin-top:14px; padding-top:10px; border-top:1px solid var(--border);';
        bottomBar.innerHTML = \`
          <div style="font-size:11px; color:var(--text-dim);">
            Keys stored securely in user environment (mode 0600)
          </div>
          <div style="display:flex; gap:6px;">
            \${unusedCount > 0 ? \`
              <button class="btn" onclick="deleteUnusedKeys()" style="font-size:11px; padding:4px 10px; color:var(--amber, #f59e0b); border-color:rgba(245,158,11,0.4);">
                Clear Unused Keys (\${unusedCount})
              </button>
            \` : ''}
            <button class="btn" onclick="deleteAllKeys()" style="font-size:11px; padding:4px 10px; color:var(--red, #ef4444); border-color:rgba(239,68,68,0.3);">
              Clear All Keys
            </button>
          </div>
        \`;
        container.appendChild(bottomBar);
      }
    }

    async function makeActiveProvider(providerId) {
      try {
        const res = await fetch('/api/keys', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ provider: providerId }),
        });
        if (res.ok) {
          openAccountModal();
          loadModels();
          checkConfiguredProviders();
          populateSetupModels();
        }
      } catch (err) {
        alert('Failed to switch provider: ' + err.message);
      }
    }

    async function deleteProviderKey(providerId, label) {
      if (!confirm('Are you sure you want to delete the API key and settings for ' + label + '?')) return;
      try {
        const res = await fetch('/api/keys', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ provider: providerId }),
        });
        if (res.ok) {
          openAccountModal();
          loadModels();
          checkConfiguredProviders();
          populateSetupModels();
        } else {
          const err = await res.json().catch(() => ({}));
          alert('Failed to delete key: ' + (err.error || res.statusText));
        }
      } catch (err) {
        alert('Failed to delete key: ' + err.message);
      }
    }

    async function deleteUnusedKeys() {
      if (!confirm('Delete all unused provider API keys? Only the active provider key will be retained.')) return;
      try {
        const res = await fetch('/api/keys', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ unusedOnly: true }),
        });
        if (res.ok) {
          const data = await res.json();
          alert('Successfully removed ' + (data.removed ? data.removed.length : 0) + ' unused key(s).');
          openAccountModal();
          loadModels();
          checkConfiguredProviders();
          populateSetupModels();
        } else {
          const err = await res.json().catch(() => ({}));
          alert('Failed to delete unused keys: ' + (err.error || res.statusText));
        }
      } catch (err) {
        alert('Failed to delete unused keys: ' + err.message);
      }
    }

    async function deleteAllKeys() {
      if (!confirm('Are you sure you want to delete ALL saved API keys? You will need to reconfigure a provider to use cloud models.')) return;
      try {
        const res = await fetch('/api/keys', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ all: true }),
        });
        if (res.ok) {
          alert('All provider keys removed.');
          openAccountModal();
          loadModels();
          checkConfiguredProviders();
          populateSetupModels();
        } else {
          const err = await res.json().catch(() => ({}));
          alert('Failed to delete keys: ' + (err.error || res.statusText));
        }
      } catch (err) {
        alert('Failed to delete keys: ' + err.message);
      }
    }

    async function saveProviderKey(providerId, keyVar, baseVar) {
      const keyEl = document.getElementById('key-input-' + providerId);
      const baseEl = document.getElementById('base-input-' + providerId);
      const modelEl = document.getElementById('model-input-' + providerId);
      const keyVal = keyEl ? keyEl.value.trim() : '';
      const baseVal = baseEl ? baseEl.value.trim() : '';
      const modelVal = modelEl ? modelEl.value.trim() : '';
      const payload = { provider: providerId };
      if (keyVal) { payload.keyVar = keyVar; payload.value = keyVal; }
      if (baseVal) { payload.baseVar = baseVar; payload.baseUrl = baseVal; }
      if (modelVal) payload.model = modelVal;
      if (providerId === 'custom' && !baseVal) {
        alert('Enter the Base URL for your custom provider (for example https://api.deepseek.com/v1).');
        return;
      }
      if (!keyVal && !baseVal && !modelVal) {
        alert('Enter an API key, Base URL, or model ID to save.');
        return;
      }
      try {
        const res = await fetch('/api/keys', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(function () { return {}; });
        if (!res.ok) {
          alert('Failed to save provider: ' + (data.error || res.statusText));
          return;
        }
        alert('Saved successfully!');
        openAccountModal();
        loadModels();
        checkConfiguredProviders();
        populateSetupModels();
      } catch (err) {
        alert('Failed to save key: ' + err.message);
      }
    }

    function escapeHtml(str) {
      return (str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    // Token-Saving Modules & Superpowers Modal
    async function openModulesModal() {
      document.getElementById('modules-modal').classList.add('open');
      await Promise.all([loadModules(), loadConfigLimits()]);
    }
    function closeModulesModal() {
      document.getElementById('modules-modal').classList.remove('open');
    }

    async function loadConfigLimits() {
      try {
        const res = await fetch('/api/config');
        if (res.ok) {
          const cfg = await res.json();
          if (cfg.turboMode !== undefined) {
            updateTurboUI(cfg.turboMode);
          }
          if (cfg.webfetchEnabled !== undefined) {
            const wfCb = document.getElementById('setup-webfetch-checkbox');
            if (wfCb) wfCb.checked = Boolean(cfg.webfetchEnabled);
          }
        }
      } catch (e) {}
    }

    function setupWorkflowModelList() {
      // Only configured/local models are listed. No synthetic "current model"
      // fallback: an unconfigured provider must never appear selectable.
      return (allAvailableModels || []).filter((m) => m.configured !== false);
    }

    function populateSetupWorkflowModels() {
      const coderSel = document.getElementById('setup-coder-model-select');
      const criticSel = document.getElementById('setup-critic-model-select');
      if (!coderSel || !criticSel) return;
      const prevCoder = coderSel.value;
      const prevCritic = criticSel.value;
      const list = setupWorkflowModelList();
      const isUsable = (id) => list.some((m) => m.id === id);
      const build = (sel) => {
        sel.innerHTML = '';
        if (list.length === 0) {
          const empty = document.createElement('option');
          empty.value = '';
          empty.disabled = true;
          empty.selected = true;
          empty.textContent = lastModelsFetchedAt
            ? 'No configured models — add an API key or a local model'
            : 'Loading configured models…';
          sel.appendChild(empty);
          return;
        }
        list.forEach((m) => {
          const opt = document.createElement('option');
          opt.value = m.id;
          const pv = modelPricingView(m);
          const price = pv.local ? '$0 local' : (pv.known ? pv.text.replace(' per 1M', '') : 'price unknown');
          const vision = m.supportsImages ? ' · images' : '';
          opt.textContent = '[' + (m.providerLabel || m.provider || 'provider') + '] ' + (m.name || m.id) + ' · ' + price + vision;
          sel.appendChild(opt);
        });
      };
      build(coderSel);
      build(criticSel);
      if (list.length === 0) {
        coderSel.value = '';
        criticSel.value = '';
        return;
      }
      coderSel.value = (prevCoder && isUsable(prevCoder)) ? prevCoder : (isUsable(activeModelId) ? activeModelId : list[0].id);
      if (prevCritic && isUsable(prevCritic)) criticSel.value = prevCritic;
      if (!criticSel.value) {
        const distinct = list.find((m) => m.id !== coderSel.value);
        criticSel.value = distinct ? distinct.id : coderSel.value;
      }
    }

    function setSetupWorkflowMode(mode) {
      setupWorkflowMode = mode === 'dual' ? 'dual' : 'single';
      const single = document.getElementById('setup-workflow-single');
      const dual = document.getElementById('setup-workflow-dual');
      if (single) { single.classList.toggle('active', setupWorkflowMode === 'single'); single.setAttribute('aria-checked', String(setupWorkflowMode === 'single')); }
      if (dual) { dual.classList.toggle('active', setupWorkflowMode === 'dual'); dual.setAttribute('aria-checked', String(setupWorkflowMode === 'dual')); }
      const opts = document.getElementById('setup-dual-options');
      if (opts) opts.style.display = setupWorkflowMode === 'dual' ? 'block' : 'none';
      const status = document.getElementById('setup-workflow-status');
      if (status) status.textContent = setupWorkflowMode === 'dual' ? 'Coder + Critic · single transcript' : 'Single model chat';
      if (setupWorkflowMode === 'dual') { populateSetupWorkflowModels(); updateSetupWorkflowWarning(); }
    }

    function onSetupWorkflowCycles(value) {
      const v = Math.max(1, Math.min(5, parseInt(value, 10) || 3));
      const label = document.getElementById('setup-workflow-cycles-value');
      if (label) label.textContent = String(v);
    }

    function updateSetupWorkflowWarning() {
      const warn = document.getElementById('setup-workflow-warning');
      const coderSel = document.getElementById('setup-coder-model-select');
      const criticSel = document.getElementById('setup-critic-model-select');
      if (!warn || !coderSel || !criticSel) return;
      const coder = (allAvailableModels || []).find((m) => m.id === coderSel.value);
      const critic = (allAvailableModels || []).find((m) => m.id === criticSel.value);
      const notes = [];
      if (coderSel.value && coderSel.value === criticSel.value) notes.push('Coder and Critic use the same model — independence is reduced, though the Critic still has read-only tools.');
      if (coderSel.value && criticSel.value && (!coder || !critic)) notes.push('Choose both models. If the model list is still loading, use Refresh after it completes.');
      if (!coderSel.value || !criticSel.value) {
        notes.push(lastModelsFetchedAt
          ? 'No configured models are available. Add an API key in Accounts & Keys, or download/import a local model, then reopen this dialog.'
          : 'Loading configured models…');
      }
      warn.textContent = notes.join(' ');
      warn.style.display = notes.length ? 'block' : 'none';
    }

    function restoreSetupWorkflowUi() {
      let cfg = null;
      try { cfg = JSON.parse(localStorage.getItem('mugil_workflow_config') || 'null'); } catch (e) { cfg = null; }
      setSetupWorkflowMode(cfg && cfg.enabled ? 'dual' : 'single');
      if (cfg && cfg.enabled) {
        populateSetupWorkflowModels();
        const coderSel = document.getElementById('setup-coder-model-select');
        const criticSel = document.getElementById('setup-critic-model-select');
        const duties = document.getElementById('setup-critic-duties-select');
        const cycles = document.getElementById('setup-workflow-cycles');
        if (coderSel && cfg.coderModel) coderSel.value = cfg.coderModel;
        if (criticSel && cfg.criticModel) criticSel.value = cfg.criticModel;
        if (duties && cfg.criticDuties) duties.value = cfg.criticDuties;
        const max = Math.max(1, Math.min(5, parseInt(cfg.maxCycles, 10) || 3));
        if (cycles) cycles.value = String(max);
        onSetupWorkflowCycles(max);
        updateSetupWorkflowWarning();
      }
    }

    function openSessionSetupModal() {
      populateSetupModels();
      restoreSetupWorkflowUi();

      const wsBadge = document.getElementById('setup-workspace-current-badge');
      if (wsBadge) wsBadge.textContent = currentWorkspaceRoot || '.';
      const wsInp = document.getElementById('setup-workspace-input');
      if (wsInp) wsInp.value = currentWorkspaceRoot || '';
      const wsCrInp = document.getElementById('setup-workspace-create-input');
      if (wsCrInp) wsCrInp.value = '';
      switchSetupWorkspaceTab('existing');
      const wsMsg = document.getElementById('setup-workspace-msg');
      if (wsMsg) { wsMsg.style.display = 'none'; wsMsg.textContent = ''; }

      const turboCb = document.getElementById('setup-turbo-checkbox');
      if (turboCb) turboCb.checked = currentTurboMode;
      onTurboCheckboxChange();
      updateCostEstimate();
      document.getElementById('session-setup-modal').classList.add('open');
    }

    async function applySetupWorkspaceFolder(isCreate = false) {
      const inp = isCreate
        ? document.getElementById('setup-workspace-create-input')
        : document.getElementById('setup-workspace-input');
      const msg = document.getElementById('setup-workspace-msg');
      const p = inp ? inp.value.trim() : '';
      if (!p) {
        if (msg) {
          msg.style.color = 'var(--red)';
          msg.textContent = isCreate ? '⚠ Please enter a path for the new project.' : '⚠ Please enter a folder path.';
          msg.style.display = 'block';
        }
        return;
      }
      try {
        const res = await fetch('/api/workspace', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: p, create: isCreate }),
        });
        const data = await res.json();
        if (res.ok && data.root) {
          currentWorkspaceRoot = data.root;
          const wsBadge = document.getElementById('setup-workspace-current-badge');
          if (wsBadge) wsBadge.textContent = data.root;
          if (msg) {
            msg.style.color = 'var(--green)';
            msg.textContent = (data.created ? '✓ Created & opened new project: ' : '✓ Workspace updated to: ') + data.root;
            msg.style.display = 'block';
          }
          await refreshFiles();
        } else {
          if (msg) {
            msg.style.color = 'var(--red)';
            msg.textContent = '⚠ ' + (data.error || 'Failed to switch folder');
            msg.style.display = 'block';
          }
        }
      } catch (e) {
        if (msg) {
          msg.style.color = 'var(--red)';
          msg.textContent = '⚠ ' + e.message;
          msg.style.display = 'block';
        }
      }
    }

    function closeSessionSetupModal() {
      document.getElementById('session-setup-modal').classList.remove('open');
    }

    function populateSetupModels() {
      // 1. Populate Local Models select (Setup modal & Header dropdown)
      const localSelect = document.getElementById('setup-local-model-select');
      const headerLocalSelect = document.getElementById('header-local-model-select');
      const localList = (availableLocalModels && availableLocalModels.length > 0) ? availableLocalModels : [];

      [localSelect, headerLocalSelect].forEach((sel) => {
        if (!sel) return;
        sel.innerHTML = '';
        if (localList.length === 0) {
          const opt = document.createElement('option');
          opt.value = '';
          opt.textContent = 'No local models downloaded yet';
          sel.appendChild(opt);
        } else {
          localList.forEach((m) => {
            const opt = document.createElement('option');
            opt.value = m.id;
            const prov = getProviderBadgeInfo(m.provider, m.providerLabel);
            const sizeGb = m.sizeBytes ? ' (' + (m.sizeBytes / 1e9).toFixed(1) + ' GB)' : '';
            opt.textContent = prov.logo + ' [' + prov.name + '] ' + (m.name || m.id) + sizeGb + ' · Free $0';
            if (m.id === activeModelId || (activeModelId && activeModelId.includes(m.id))) {
              opt.selected = true;
            }
            sel.appendChild(opt);
          });
        }
        const browseOpt = document.createElement('option');
        browseOpt.value = '__browse__';
        browseOpt.textContent = '📁 Browse custom .gguf file from disk...';
        sel.appendChild(browseOpt);
      });

      // 1B. Populate Welcome modal installed models
      const welcomeInstSelect = document.getElementById('welcome-installed-select');
      const welcomeInstContainer = document.getElementById('welcome-installed-container');
      const welcomeInstCount = document.getElementById('welcome-installed-count');
      if (welcomeInstSelect && welcomeInstContainer) {
        if (localList.length > 0) {
          welcomeInstContainer.style.display = 'block';
          if (welcomeInstCount) welcomeInstCount.textContent = localList.length + ' model' + (localList.length > 1 ? 's' : '') + ' ready';
          welcomeInstSelect.innerHTML = '';
          localList.forEach((m) => {
            const opt = document.createElement('option');
            opt.value = m.id;
            const sizeGb = m.sizeBytes ? ' (' + (m.sizeBytes / 1e9).toFixed(1) + ' GB)' : '';
            opt.textContent = (m.name || m.id) + sizeGb;
            if (m.id === activeModelId || (activeModelId && activeModelId.includes(m.id))) {
              opt.selected = true;
            }
            welcomeInstSelect.appendChild(opt);
          });
        } else {
          welcomeInstContainer.style.display = 'none';
        }
      }

      // 2. Populate Cloud Models select (Setup modal & Header dropdown)
      const cloudSelect = document.getElementById('setup-cloud-model-select');
      const headerCloudSelect = document.getElementById('header-cloud-model-select');
      // Only providers with configured credentials are listed. If none exist,
      // show a disabled explanation rather than a synthetic openrouter/auto.
      const cloudList = (availableCloudModels || []).filter((m) => m.configured !== false);

      [cloudSelect, headerCloudSelect].forEach((sel) => {
        if (!sel) return;
        sel.innerHTML = '';
        if (cloudList.length === 0) {
          const empty = document.createElement('option');
          empty.value = '';
          empty.disabled = true;
          empty.selected = true;
          empty.textContent = lastModelsFetchedAt ? 'No configured cloud models — add an API key' : 'Loading configured cloud models…';
          sel.appendChild(empty);
          return;
        }
        cloudList.forEach((m) => {
          const opt = document.createElement('option');
          opt.value = m.id;
          const prov = getProviderBadgeInfo(m.provider, m.providerLabel);
          const pv = modelPricingView(m);
          const costStr = pv.local ? ' · $0 local' : (pv.known ? ' (' + pv.text + ')' : ' (price unknown)');
          opt.textContent = prov.logo + ' [' + prov.name + '] ' + m.id + costStr;
          if (m.id === activeModelId) opt.selected = true;
          sel.appendChild(opt);
        });
        const chosen = sel.options[sel.selectedIndex];
        if (!sel.value || (chosen && chosen.disabled)) sel.value = cloudList[0].id;
      });

      // 3. Fallback compatibility for setup-model-select
      const setupModelSelect = document.getElementById('setup-model-select');
      if (setupModelSelect) {
        setupModelSelect.innerHTML = '';
        const allList = (allAvailableModels && allAvailableModels.length > 0) ? allAvailableModels : [...localList, ...cloudList];
        allList.forEach((m) => {
          const opt = document.createElement('option');
          opt.value = m.id;
          const prov = getProviderBadgeInfo(m.provider, m.providerLabel);
          opt.textContent = prov.logo + ' [' + prov.name + '] ' + (m.name || m.id);
          if (m.id === activeModelId) opt.selected = true;
          setupModelSelect.appendChild(opt);
        });
      }

      populateSetupWorkflowModels();
      updateSetupWorkflowWarning();
      onSetupLocalModelChange();
      onSetupCloudModelChange();
    }

    async function onSetupLocalModelChange() {
      const select = document.getElementById('setup-local-model-select');
      if (!select || !select.value) return;
      if (select.value === '__browse__') {
        openGgufPicker('setup');
        return;
      }
      const chosenId = select.value;
      const m = (availableLocalModels || []).find((x) => x.id === chosenId);
      const statEl = document.getElementById('setup-local-status');
      const detailEl = document.getElementById('setup-local-details');
      if (statEl) statEl.textContent = '🟢 Ready on disk (100% Offline · $0 tokens)';
      if (detailEl && m) {
        detailEl.textContent = (m.name || m.id) + (m.sizeBytes ? ' · ' + (m.sizeBytes / 1e9).toFixed(1) + ' GB GGUF' : '');
      }
      const headerLocal = document.getElementById('header-local-model-select');
      if (headerLocal && headerLocal.value !== chosenId) headerLocal.value = chosenId;
    }

    async function onHeaderLocalModelChange(val) {
      if (!val) return;
      if (val === '__browse__') {
        openGgufPicker('header');
        return;
      }
      await selectModel(val, 'llamacpp');
      const setupLocal = document.getElementById('setup-local-model-select');
      if (setupLocal) setupLocal.value = val;
      onSetupLocalModelChange();
    }

    async function useWelcomeInstalledModel() {
      const select = document.getElementById('welcome-installed-select');
      const btn = document.getElementById('welcome-installed-btn');
      if (!select || !select.value) return;
      const modelId = select.value;
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Starting...';
      }
      try {
        await selectModel(modelId, 'llamacpp');
        const startRes = await fetch('/api/llamacpp/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ file: modelId }),
        });
        if (startRes.ok) {
          if (btn) btn.textContent = '✓ Ready';
          await loadModels();
          populateSetupModels();
          setTimeout(() => closeWelcomeModal(), 600);
        } else {
          const err = await startRes.json().catch(() => ({}));
          alert('Failed to start model: ' + (err.error || 'Unknown error'));
          if (btn) {
            btn.disabled = false;
            btn.textContent = '▶ Use Model';
          }
        }
      } catch (e) {
        alert('Failed to activate model: ' + e.message);
        if (btn) {
          btn.disabled = false;
          btn.textContent = '▶ Use Model';
        }
      }
    }

    async function onSetupCloudModelChange() {
      const select = document.getElementById('setup-cloud-model-select');
      if (!select || !select.value) return;
      const chosenId = select.value;
      const m = (availableCloudModels || []).find((x) => x.id === chosenId);
      const provEl = document.getElementById('setup-cloud-provider');
      const ctxEl = document.getElementById('setup-cloud-context');
      const priceEl = document.getElementById('setup-cloud-pricing');
      if (m) {
        if (provEl) provEl.textContent = 'Provider: ' + (m.providerLabel || m.provider || 'Cloud');
        if (ctxEl) ctxEl.textContent = 'Context: ' + ((m.contextWindow || 128000) / 1000).toFixed(0) + 'k tokens';
        if (priceEl) {
          const pv = modelPricingView(m);
          priceEl.textContent = pv.text;
          priceEl.title = pv.detail;
        }
      }
      const headerCloud = document.getElementById('header-cloud-model-select');
      if (headerCloud && headerCloud.value !== chosenId) headerCloud.value = chosenId;
      updateCostEstimate();
    }

    async function onHeaderCloudModelChange(val) {
      if (!val) return;
      const m = (availableCloudModels || []).find((x) => x.id === val);
      await selectModel(val, m ? m.provider : 'openrouter');
      const setupCloud = document.getElementById('setup-cloud-model-select');
      if (setupCloud) setupCloud.value = val;
      onSetupCloudModelChange();
    }

    function onSetupModelChange() {
      onSetupLocalModelChange();
      onSetupCloudModelChange();
    }

    function onTurboCheckboxChange() {
      const cb = document.getElementById('setup-turbo-checkbox');
      const caution = document.getElementById('setup-turbo-caution');
      if (caution) {
        caution.style.display = (cb && cb.checked) ? 'block' : 'none';
      }
    }

    function modelPricingView(m) {
      if (!m) return { known: false, local: false, text: 'Unknown pricing', detail: 'Select a model to see its price.' };
      if (m.isLocal || (m.pricing && m.pricing.source === 'local')) {
        return { known: true, local: true, text: 'Local · $0', detail: 'Runs on this machine; no API token charge.' };
      }
      const p = m.pricing;
      if (p && (p.input !== undefined || p.output !== undefined)) {
        const src = p.source === 'provider_api' ? 'live provider list' : (p.source === 'catalog' ? 'reviewed catalog' : (p.source === 'override' ? 'user override' : p.source));
        const when = p.observedAt ? ' · fetched ' + new Date(p.observedAt).toLocaleString() : '';
        const inp = p.input !== undefined ? '$' + Number(p.input).toFixed(2) : 'unknown';
        const out = p.output !== undefined ? '$' + Number(p.output).toFixed(2) : 'unknown';
        return { known: true, local: false, text: inp + ' in / ' + out + ' out per 1M', detail: 'USD per 1M tokens · Source: ' + src + when + (p.note ? ' · ' + p.note : '') };
      }
      if (!p && (m.costPerMTokIn > 0 || m.costPerMTokOut > 0)) {
        return { known: true, local: false, text: '$' + Number(m.costPerMTokIn).toFixed(2) + ' in / $' + Number(m.costPerMTokOut).toFixed(2) + ' out per 1M', detail: 'USD per 1M tokens · legacy catalog rate; provenance unavailable' };
      }
      return { known: false, local: false, text: 'Price unknown', detail: (p && p.note) || 'This provider did not return pricing for this model. Cost estimates will be marked unknown rather than $0.' };
    }

    function updateCostEstimate() {
      const cloudSelect = document.getElementById('setup-cloud-model-select');
      const chosenId = cloudSelect && cloudSelect.value ? cloudSelect.value : activeModelId;
      const m = (allAvailableModels || []).find((x) => x.id === chosenId);
      const view = modelPricingView(m);
      const costEl = document.getElementById('setup-estimated-cost');
      const detailEl = document.getElementById('setup-pricing-detail');
      if (costEl) costEl.textContent = view.text;
      if (detailEl) detailEl.textContent = view.detail;
    }

    function updateTurboUI(enabled) {
      currentTurboMode = Boolean(enabled);
      const btn = document.getElementById('turbo-toggle');
      const label = document.getElementById('turbo-label');
      if (btn && label) {
        if (currentTurboMode) {
          btn.style.borderColor = 'var(--accent)';
          btn.style.color = 'var(--accent)';
          label.textContent = 'Turbo: ON';
        } else {
          btn.style.borderColor = '';
          btn.style.color = '';
          label.textContent = 'Turbo: Off';
        }
      }
      const setupCb = document.getElementById('setup-turbo-checkbox');
      if (setupCb && setupCb.checked !== currentTurboMode) {
        setupCb.checked = currentTurboMode;
        onTurboCheckboxChange();
      }
    }

    function toggleTurboMode() {
      const next = !currentTurboMode;
      updateTurboUI(next);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'set_turbo_mode', enabled: next }));
      }
      fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ turboMode: next }),
      }).catch(() => {});
    }

    async function applySessionSetup() {
      if (agentBusy) {
        alert('Stop the active turn before changing the workflow or session setup.');
        return;
      }
      const webfetchVal = Boolean(document.getElementById('setup-webfetch-checkbox')?.checked);
      const turboVal = Boolean(document.getElementById('setup-turbo-checkbox').checked);

      // 1. Update workspace if user filled a folder path
      const isCreate = currentSetupWorkspaceTab === 'create';
      const wsInputEl = isCreate
        ? document.getElementById('setup-workspace-create-input')
        : document.getElementById('setup-workspace-input');
      const wsTarget = wsInputEl ? wsInputEl.value.trim() : '';
      if (wsTarget && wsTarget !== currentWorkspaceRoot) {
        await applySetupWorkspaceFolder(isCreate);
      }

      // 2. Select appropriate model based on active topology
      const currentTopo = localStorage.getItem('mugil_topology') || 'auto';
      const localSel = document.getElementById('setup-local-model-select');
      const cloudSel = document.getElementById('setup-cloud-model-select');
      let targetModel = activeModelId;
      let targetProvider = undefined;
      let workflowCfg = null;

      if (setupWorkflowMode === 'dual') {
        const coderSel = document.getElementById('setup-coder-model-select');
        const criticSel = document.getElementById('setup-critic-model-select');
        const dutiesSel = document.getElementById('setup-critic-duties-select');
        const cyclesEl = document.getElementById('setup-workflow-cycles');
        const coderModel = coderSel ? coderSel.value : '';
        const criticModel = criticSel ? criticSel.value : '';
        if (!coderModel || !criticModel) {
          alert('Coder + Critic needs both a Coder model and a Critic model. If the model list is still loading, wait a moment and try again.');
          return;
        }
        const coderMeta = (allAvailableModels || []).find((m) => m.id === coderModel);
        const criticMeta = (allAvailableModels || []).find((m) => m.id === criticModel);
        const missingKeys = [];
        if (coderMeta && coderMeta.configured === false) missingKeys.push('Coder (' + (coderMeta.providerLabel || coderMeta.provider) + ')');
        if (criticMeta && criticMeta.configured === false) missingKeys.push('Critic (' + (criticMeta.providerLabel || criticMeta.provider) + ')');
        if (missingKeys.length > 0) {
          alert('Cannot start Coder + Critic: no API key is configured for ' + missingKeys.join(' and ') + '. Add the key in Accounts & Keys, or pick local/configured models. Nothing was sent.');
          return;
        }
        workflowCfg = {
          enabled: true,
          coderModel: coderModel,
          coderProvider: coderMeta ? coderMeta.provider : undefined,
          criticModel: criticModel,
          criticProvider: criticMeta ? criticMeta.provider : undefined,
          criticDuties: dutiesSel ? dutiesSel.value : 'both',
          maxCycles: Math.max(1, Math.min(5, parseInt(cyclesEl ? cyclesEl.value : '3', 10) || 3)),
        };
        targetModel = coderModel;
        targetProvider = workflowCfg.coderProvider;
      }

      if (setupWorkflowMode === 'dual') {
        // Explicit Coder + Critic selection already chose the active (Coder) model.
      } else if (currentTopo === 'local-only') {
        if (localSel && localSel.value) {
          targetModel = localSel.value;
          targetProvider = 'llamacpp';
        }
      } else if (currentTopo === 'cloud-only') {
        if (cloudSel && cloudSel.value) {
          targetModel = cloudSel.value;
          const m = (availableCloudModels || []).find((x) => x.id === targetModel);
          targetProvider = m ? m.provider : 'openrouter';
        }
      } else {
        // Auto / Hybrid: if local model is chosen and available, activate it; otherwise cloud
        if (localSel && localSel.value) {
          targetModel = localSel.value;
          targetProvider = 'llamacpp';
        } else if (cloudSel && cloudSel.value) {
          targetModel = cloudSel.value;
          const m = (availableCloudModels || []).find((x) => x.id === targetModel);
          targetProvider = m ? m.provider : 'openrouter';
        }
      }

      if (targetModel) {
        const targetMeta = (allAvailableModels || []).find((m) => m.id === targetModel);
        if (targetMeta && targetMeta.configured === false) {
          alert('Cannot use "' + targetModel + '": no API key is configured for ' + (targetMeta.providerLabel || targetMeta.provider) + '. Add the key in Accounts & Keys, or pick a local/configured model.');
          return;
        }
        await selectModel(targetModel, targetProvider);
      }

      if (workflowCfg) {
        try { localStorage.setItem('mugil_workflow_config', JSON.stringify(workflowCfg)); } catch (e) { /* ignore */ }
        sendWorkflowConfig(workflowCfg);
      } else {
        try { localStorage.removeItem('mugil_workflow_config'); } catch (e) { /* ignore */ }
        sendWorkflowConfig({ enabled: false });
      }

      // 2. Save config (remove artificial caps + auto-compact)
      await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          unlimited: true,
          webfetchEnabled: webfetchVal,
          turboMode: turboVal,
          thinkingLevel: currentThinkingLevel,
        }),
      });

      // 3. Update turbo mode
      if (turboVal !== currentTurboMode) {
        toggleTurboMode();
      }

      sessionStorage.setItem('mugil_session_configured', '1');
      closeSessionSetupModal();
      const chatInput = document.getElementById('chat-input');
      if (chatInput) chatInput.focus();
    }

    async function loadModules() {
      const container = document.getElementById('modules-list-container');
      container.innerHTML = '<div style="color:var(--text-dim); text-align:center; padding:20px;">Scanning module status and updates...</div>';
      try {
        const res = await fetch('/api/modules');
        if (res.ok) {
          const data = await res.json();
          renderModules(data.modules, data.checkResult);
        } else {
          container.innerHTML = '<div style="color:var(--red); padding:12px;">Failed to load modules.</div>';
        }
      } catch (err) {
        container.innerHTML = '<div style="color:var(--red); padding:12px;">Error: ' + escapeHtml(err.message) + '</div>';
      }
    }

    function renderModules(modules, checkResult) {
      const container = document.getElementById('modules-list-container');
      container.innerHTML = '';
      if (!modules || modules.length === 0) {
        container.innerHTML = '<div style="color:var(--text-dim); padding:16px; text-align:center;">No modules loaded.</div>';
        return;
      }

      modules.forEach(m => {
        const card = document.createElement('div');
        card.className = 'modal-item-card';
        card.style.cursor = 'default';
        card.style.marginBottom = '8px';
        const isUpdatable = checkResult && checkResult.updates && checkResult.updates.some(u => u.id === m.id);

        card.innerHTML = \`
          <div style="flex:1;">
            <div style="display:flex; align-items:center; gap:8px;">
              <strong style="font-size:13px; color:var(--text);">\${escapeHtml(m.name)}</strong>
              <span style="color:var(--green); font-weight:bold; font-size:11px;">● \${escapeHtml(m.status)} (v\${escapeHtml(m.version)})</span>
              \${isUpdatable ? '<span style="color:var(--accent); font-size:10px; font-weight:bold;">[Update Available]</span>' : ''}
            </div>
            <div style="font-size:11.5px; color:var(--cyan); margin-top:2px; font-weight:500;">
              \${escapeHtml(m.role)}
            </div>
            <div style="font-size:11px; color:var(--text-dim); margin-top:3px;">
              \${escapeHtml(m.savingsStrategy)}
            </div>
            <div style="font-size:10.5px; color:var(--text-dim); margin-top:4px;">
              Upstream Project: <a href="\${escapeHtml(m.url)}" target="_blank" style="color:var(--accent); text-decoration:underline;">\${escapeHtml(m.project)} ↗</a>
            </div>
          </div>
        \`;
        container.appendChild(card);
      });
    }

    async function triggerUpdateModules() {
      const btn = document.getElementById('btn-update-modules');
      btn.disabled = true;
      btn.textContent = 'Updating...';
      try {
        const res = await fetch('/api/modules/update', { method: 'POST' });
        if (res.ok) {
          const data = await res.json();
          alert(data.applied && data.applied.length > 0
            ? 'Updated ' + data.applied.length + ' module rules!'
            : 'All token-saving modules and rules are up to date.');
          await loadModules();
        } else {
          alert('Update check failed.');
        }
      } catch (err) {
        alert('Update error: ' + err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = '🔄 Check & Update Rules';
      }
    }

    let hasConfiguredProviders = false;

    async function checkConfiguredProviders() {
      try {
        const res = await fetch('/api/keys');
        if (res.ok) {
          const data = await res.json();
          const configured = (data.providers || []).some(p => p.isConfigured);
          hasConfiguredProviders = configured || (availableLocalModels && availableLocalModels.length > 0);
          const banner = document.getElementById('setup-no-keys-banner');
          if (banner) {
            banner.style.display = hasConfiguredProviders ? 'none' : 'block';
          }
          return hasConfiguredProviders;
        }
      } catch (e) {
        // ignore
      }
      return false;
    }

    /** Header badge: shows when npm has a newer mugil-ide than this build. */
    async function checkForAppUpdate() {
      try {
        const res = await fetch('/api/update-check');
        if (!res.ok) return;
        const data = await res.json();
        if (!data || !data.updateAvailable) return;
        const badge = document.getElementById('version-update');
        if (!badge) return;
        badge.textContent = '⬆ v' + data.latest;
        badge.title = 'Update available: v' + data.current + ' → v' + data.latest + ' — run: npm install -g mugil-ide@latest';
        badge.setAttribute('aria-label', badge.title);
        if (data.releaseUrl) badge.href = data.releaseUrl;
        badge.style.display = 'inline-flex';
        // The header badge is hidden on phones — mirror it in the ☰ Menu.
        const menuUpdate = document.getElementById('menu-update-item');
        if (menuUpdate) {
          menuUpdate.textContent = '⬆ Update available: v' + data.latest;
          menuUpdate.title = badge.title;
          menuUpdate.dataset.url = data.releaseUrl || '';
          menuUpdate.style.display = 'flex';
        }
      } catch {
        // Offline or registry unreachable — no badge.
      }
    }

    let currentStepDebugger = false;
    let activeBreakpointId = null;

    async function applyHunk(relPath, hunkPayload, revert) {
      try {
        const res = await fetch('/api/diff/hunk-apply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: relPath, hunk: hunkPayload, revert }),
        });
        const data = await res.json();
        if (!res.ok || data.applied === false) {
          // Say so instead of silently doing nothing: a stale hunk no longer
          // matching the file is the common case here.
          console.warn('Hunk not applied:', data.error || data.note || 'no match');
          return;
        }
        loadDiffs();
      } catch (err) {
        console.error('Failed to apply hunk:', err);
      }
    }

    function updateDebuggerUI(enabled) {
      currentStepDebugger = Boolean(enabled);
      const btn = document.getElementById('debugger-toggle');
      const label = document.getElementById('debugger-label');
      if (btn && label) {
        if (currentStepDebugger) {
          btn.style.borderColor = 'var(--cyan)';
          btn.style.color = 'var(--cyan)';
          label.textContent = 'Debugger: ON';
        } else {
          btn.style.borderColor = '';
          btn.style.color = '';
          label.textContent = 'Debugger: Off';
        }
      }
    }

    function toggleStepDebugger() {
      const next = !currentStepDebugger;
      updateDebuggerUI(next);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'set_step_debugger', enabled: next }));
      }
      fetch('/api/debugger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: next }),
      }).catch(() => {});
    }

    function showStepDebugger(msg) {
      activeBreakpointId = msg.id;
      const toolName = msg.call ? msg.call.name : (msg.name || 'tool');
      const argsText = msg.call
        ? (typeof msg.call.arguments === 'string'
            ? msg.call.arguments
            : JSON.stringify(msg.call.arguments, null, 2))
        : '{}';

      document.getElementById('debugger-tool-name').textContent = toolName;
      document.getElementById('debugger-timestamp').textContent = new Date(msg.timestamp || Date.now()).toLocaleTimeString();
      document.getElementById('debugger-args-textarea').value = argsText;

      document.getElementById('step-debugger-modal').classList.add('open');
    }

    function sendStepDebuggerAction(action) {
      if (!activeBreakpointId) {
        document.getElementById('step-debugger-modal').classList.remove('open');
        return;
      }
      const bpId = activeBreakpointId;
      activeBreakpointId = null;
      document.getElementById('step-debugger-modal').classList.remove('open');

      const modifiedArgs = document.getElementById('debugger-args-textarea').value;

      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
          type: 'step_debugger_action',
          id: bpId,
          action,
          modifiedArguments: action === 'edit' ? modifiedArgs : undefined,
          skipOutput: action === 'skip' ? 'Skipped by developer in Step Debugger' : undefined,
        }));
      }

      fetch('/api/debugger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: bpId,
          action,
          modifiedArguments: action === 'edit' ? modifiedArgs : undefined,
          skipOutput: action === 'skip' ? 'Skipped by developer in Step Debugger' : undefined,
        }),
      }).catch(() => {});
    }

    function openExtensionsModal() {
      document.getElementById('extensions-modal').classList.add('open');
      loadSkills();
      loadGallery();
    }
    let skillsCache = [];
    function escHtml(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
      ));
    }
    async function loadSkills() {
      const list = document.getElementById('skill-list');
      if (!list) return;
      try {
        const res = await fetch('/api/skills');
        const data = await res.json();
        skillsCache = Array.isArray(data.skills) ? data.skills : [];
        renderSkills();
      } catch (err) {
        list.innerHTML = '<div style="color:var(--red); font-size:11.5px; padding:12px;">Failed to load skills: ' + escHtml(err.message) + '</div>';
      }
    }
    function renderSkills() {
      const list = document.getElementById('skill-list');
      const tab = document.getElementById('exttab-skills');
      const enabled = skillsCache.filter((s) => s.enabled).length;
      if (tab) tab.textContent = 'Agent Skills (' + skillsCache.length + ')';
      if (!list) return;
      if (skillsCache.length === 0) {
        list.innerHTML = '<div style="color:var(--text-dim); font-size:11.5px; padding:12px; border:1px dashed var(--border); border-radius:6px; text-align:center;">No skills found. Create one with <b>✨ New Skill</b> or add <code>.mugil/skills/&lt;name&gt;/SKILL.md</code>.</div>';
        return;
      }
      list.innerHTML = skillsCache.map((skill) => {
        const badgeColor = skill.source === 'workspace' ? '#23863633' : skill.source === 'global' ? '#1f6feb33' : '#8957e533';
        const badgeText = skill.source === 'workspace' ? 'Workspace' : skill.source === 'global' ? 'Global' : 'Built-in';
        const stateStyle = skill.enabled
          ? 'background:#23863633; color:var(--green);'
          : 'background:#6e768133; color:var(--text-dim);';
        const assets = [];
        if (skill.hasScripts) assets.push('📜 scripts');
        if (skill.hasReferences) assets.push('📚 references');
        return '<div style="border:1px solid var(--border); border-radius:6px; padding:12px; background:var(--card-bg);">'
          + '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">'
          + '<strong style="font-size:12.5px;">' + escHtml(skill.name) + '</strong>'
          + '<div style="display:flex; gap:6px; align-items:center;">'
          + '<span style="font-size:10px; padding:2px 8px; border-radius:10px; font-weight:bold; ' + badgeColor + '; color:var(--text);">' + badgeText + '</span>'
          + '<span style="font-size:10px; padding:2px 8px; border-radius:10px; font-weight:bold; ' + stateStyle + '">' + (skill.enabled ? 'Active' : 'Off') + '</span>'
          + '</div></div>'
          + '<p style="font-size:11.5px; color:var(--text-dim); margin:6px 0 0 0;">' + escHtml(skill.description) + '</p>'
          + (assets.length ? '<div style="font-size:10.5px; color:var(--text-dim); margin-top:6px;">' + assets.join(' · ') + '</div>' : '')
          + '<div style="display:flex; gap:6px; margin-top:8px;">'
          + '<button class="btn" style="font-size:10.5px; padding:2px 8px;" data-skill="' + escHtml(skill.name) + '" onclick="viewSkill(this.dataset.skill)">View Instructions</button>'
          + '<button class="btn" style="font-size:10.5px; padding:2px 8px;" data-skill="' + escHtml(skill.name) + '" onclick="toggleSkill(this.dataset.skill)">' + (skill.enabled ? 'Disable' : 'Enable') + '</button>'
          + (skill.source === 'builtin' ? ''
            : '<button class="btn" style="font-size:10.5px; padding:2px 8px; color:var(--red);" data-skill="' + escHtml(skill.name) + '" data-source="' + escHtml(skill.source) + '" onclick="uninstallSkillFromUi(this.dataset.skill, this.dataset.source)">🗑 Uninstall</button>')
          + '</div></div>';
      }).join('')
        + '<div style="font-size:10.5px; color:var(--text-dim); text-align:center;">' + enabled + ' of ' + skillsCache.length + ' skills active for this workspace.</div>';
    }
    async function toggleSkill(name) {
      try {
        const res = await fetch('/api/skills/toggle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
        await loadSkills();
      } catch (err) {
        alert('Could not toggle skill: ' + err.message);
      }
    }
    async function uninstallSkillFromUi(name, source) {
      const tier = source === 'global' ? 'global' : 'workspace';
      if (!confirm('Uninstall "' + name + '" from the ' + tier + ' tier?\\n\\nIts directory and files will be deleted.')) return;
      try {
        const res = await fetch('/api/skills/' + encodeURIComponent(name) + '?target=' + tier, { method: 'DELETE' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
        await loadSkills();
        await loadGallery();
      } catch (err) {
        alert('Could not uninstall skill: ' + err.message);
      }
    }
    async function viewSkill(name) {
      try {
        const res = await fetch('/api/skills/' + encodeURIComponent(name));
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
        document.getElementById('skill-viewer-title').textContent = name + ' — ' + data.skill.source;
        const scripts = (data.assets && data.assets.scripts) || [];
        const references = (data.assets && data.assets.references) || [];
        const assets = scripts.map((f) => '  scripts/' + f).concat(references.map((f) => '  references/' + f));
        document.getElementById('skill-viewer-body').textContent =
          (assets.length ? 'Assets:\\n' + assets.join('\\n') + '\\n\\n' : '') + data.content;
        document.getElementById('skill-viewer').style.display = 'block';
      } catch (err) {
        alert('Could not load skill: ' + err.message);
      }
    }
    function closeSkillViewer() {
      document.getElementById('skill-viewer').style.display = 'none';
    }
    function openSkillCreate() {
      document.getElementById('skill-create-modal').classList.add('open');
    }
    function closeSkillCreate() {
      document.getElementById('skill-create-modal').classList.remove('open');
    }
    async function submitSkillCreate() {
      const name = document.getElementById('skill-create-name').value.trim();
      const description = document.getElementById('skill-create-desc').value.trim();
      const triggers = document.getElementById('skill-create-triggers').value.trim();
      const source = document.getElementById('skill-create-source').value;
      const errBox = document.getElementById('skill-create-error');
      errBox.style.display = 'none';
      if (!name) {
        errBox.textContent = 'Skill name is required.';
        errBox.style.display = 'block';
        return;
      }
      try {
        const res = await fetch('/api/skills/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            description: description || undefined,
            source,
            triggers: triggers ? triggers.split(',').map((t) => t.trim()).filter(Boolean) : [],
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
        closeSkillCreate();
        document.getElementById('skill-create-name').value = '';
        document.getElementById('skill-create-desc').value = '';
        document.getElementById('skill-create-triggers').value = '';
        await loadSkills();
        await viewSkill(name);
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = 'block';
      }
    }

    function closeExtensionsModal() {
      document.getElementById('extensions-modal').classList.remove('open');
    }

    function switchExtTab(tab) {
      const skillsPane = document.getElementById('ext-skills-pane');
      const galleryPane = document.getElementById('ext-gallery-pane');
      const mcpPane = document.getElementById('ext-mcp-pane');
      const btnSkills = document.getElementById('exttab-skills');
      const btnGallery = document.getElementById('exttab-gallery');
      const btnMcp = document.getElementById('exttab-mcp');

      if (skillsPane) skillsPane.style.display = tab === 'skills' ? 'flex' : 'none';
      if (galleryPane) galleryPane.style.display = tab === 'gallery' ? 'flex' : 'none';
      if (mcpPane) mcpPane.style.display = tab === 'mcp' ? 'flex' : 'none';

      if (btnSkills) btnSkills.classList.toggle('active', tab === 'skills');
      if (btnGallery) btnGallery.classList.toggle('active', tab === 'gallery');
      if (btnMcp) btnMcp.classList.toggle('active', tab === 'mcp');
    }

    let galleryCache = [];
    let activeGalleryCategory = 'all';

    async function loadGallery() {
      const list = document.getElementById('gallery-list');
      if (!list) return;
      try {
        const res = await fetch('/api/skills/gallery');
        const data = await res.json();
        galleryCache = Array.isArray(data.gallery) ? data.gallery : [];
        const tab = document.getElementById('exttab-gallery');
        if (tab) tab.textContent = 'Skills Gallery (' + galleryCache.length + ')';
        renderGallery();
      } catch (err) {
        list.innerHTML = '<div style="color:var(--red); font-size:11.5px; padding:12px;">Failed to load gallery: ' + escHtml(err.message) + '</div>';
      }
    }

    function switchGalleryCategory(cat) {
      activeGalleryCategory = cat;
      const chips = document.querySelectorAll('#gallery-categories button');
      chips.forEach((btn) => {
        btn.classList.toggle('btn-primary', btn.id === ('cat-' + (cat === 'Git & Workflow' ? 'git' : cat === 'Business Logic' ? 'business' : cat.toLowerCase())));
      });
      renderGallery();
    }

    function filterGallery() {
      renderGallery();
    }

    function renderGallery() {
      const list = document.getElementById('gallery-list');
      if (!list) return;
      const q = (document.getElementById('gallery-search')?.value || '').toLowerCase().trim();

      let items = galleryCache;
      if (activeGalleryCategory !== 'all') {
        items = items.filter((s) => s.category.toLowerCase() === activeGalleryCategory.toLowerCase());
      }
      if (q) {
        items = items.filter((s) =>
          s.name.toLowerCase().includes(q)
          || s.description.toLowerCase().includes(q)
          || (s.tags && s.tags.some((t) => t.toLowerCase().includes(q)))
          || s.author.toLowerCase().includes(q)
        );
      }

      if (items.length === 0) {
        list.innerHTML = '<div style="color:var(--text-dim); font-size:11.5px; padding:16px; text-align:center;">No matching gallery skills found.</div>';
        return;
      }

      list.innerHTML = items.map((item) => {
        const installedBadge = item.installed
          ? '<span style="font-size:10px; padding:2px 8px; border-radius:10px; font-weight:bold; background:#23863633; color:var(--green);">✓ Installed (' + escHtml(item.installedTarget || 'workspace') + ')</span>'
          : '<span style="font-size:10px; padding:2px 8px; border-radius:10px; font-weight:bold; background:#1f6feb22; color:var(--accent);">Ready to Pick</span>';

        return '<div style="border:1px solid var(--border); border-radius:6px; padding:12px; background:var(--card-bg); display:flex; flex-direction:column; gap:6px;">'
          + '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">'
          + '<div><strong style="font-size:12.5px;">' + escHtml(item.name) + '</strong> <span style="font-size:10.5px; color:var(--text-dim);">(' + escHtml(item.id) + ')</span></div>'
          + '<div style="display:flex; gap:6px; align-items:center;">'
          + '<span style="font-size:10px; padding:2px 6px; border-radius:8px; background:#30363d; color:var(--text-dim);">' + escHtml(item.category) + '</span>'
          + installedBadge
          + '</div></div>'
          + '<p style="font-size:11.5px; color:var(--text-dim); margin:2px 0;">' + escHtml(item.description) + '</p>'
          + '<div style="font-size:10.5px; color:var(--text-dim); display:flex; gap:12px; flex-wrap:wrap;">'
          + '<span>👤 <b>' + escHtml(item.author) + '</b></span>'
          + '<span>⚖️ <b>' + escHtml(item.license) + '</b></span>'
          + '<a href="' + escHtml(item.upstreamUrl) + '" target="_blank" style="color:var(--accent); text-decoration:none;">↗ Upstream Source</a>'
          + '</div>'
          + '<div style="display:flex; gap:6px; margin-top:6px;">'
          + '<button class="btn" style="font-size:10.5px; padding:3px 8px;" onclick="previewGallerySkill(\\'' + escHtml(item.id) + '\\')">Preview Instructions</button>'
          + '<button class="btn btn-primary" style="font-size:10.5px; padding:3px 8px;" onclick="installGallerySkill(\\'' + escHtml(item.id) + '\\', \\'workspace\\')">📥 Install to Workspace</button>'
          + '<button class="btn" style="font-size:10.5px; padding:3px 8px;" onclick="installGallerySkill(\\'' + escHtml(item.id) + '\\', \\'global\\')">🌐 Install Globally</button>'
          + '</div></div>';
      }).join('');
    }

    async function previewGallerySkill(id) {
      const item = galleryCache.find((s) => s.id === id);
      if (!item) return;
      document.getElementById('skill-viewer-title').textContent = item.name + ' (' + item.id + ') — Gallery Preview';
      document.getElementById('skill-viewer-body').textContent = 'Loading…';
      document.getElementById('skill-viewer').style.display = 'block';
      document.getElementById('skill-viewer').scrollIntoView({ behavior: 'smooth' });
      try {
        // Bodies are not in the list payload (that would ship every SKILL.md
        // on every gallery open) — fetch the one being previewed.
        const res = await fetch('/api/skills/gallery/' + encodeURIComponent(id));
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
        document.getElementById('skill-viewer-body').textContent = data.skill.content;
        item.content = data.skill.content;
      } catch (err) {
        document.getElementById('skill-viewer-body').textContent = 'Could not load preview: ' + err.message;
      }
    }

    async function installGallerySkill(id, target) {
      const existing = galleryCache.find((s) => s.id === id);
      // Re-installing replaces the SKILL.md (and any local edits) — ask first.
      const overwrite = existing && existing.installed
        ? confirm('"' + id + '" is already installed (' + (existing.installedTarget || 'workspace') + ').\\n\\nReinstall and replace its SKILL.md? Local edits will be lost.')
        : false;
      if (existing && existing.installed && !overwrite) return;
      try {
        const res = await fetch('/api/skills/install', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'gallery', source: id, target, overwrite }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
        alert('✓ ' + (data.result?.message || 'Skill installed successfully!'));
        await loadSkills();
        await loadGallery();
      } catch (err) {
        alert('Could not install skill: ' + err.message);
      }
    }

    function openSkillInstallModal() {
      document.getElementById('skill-install-modal').classList.add('open');
      document.getElementById('skill-install-error').style.display = 'none';
    }

    function closeSkillInstallModal() {
      document.getElementById('skill-install-modal').classList.remove('open');
    }

    async function submitCustomSkillInstall() {
      const source = document.getElementById('skill-install-source').value.trim();
      const name = document.getElementById('skill-install-name').value.trim();
      const target = document.getElementById('skill-install-target').value;
      const overwrite = document.getElementById('skill-install-force').checked;
      const errBox = document.getElementById('skill-install-error');
      const submitBtn = document.getElementById('skill-install-submit-btn');

      errBox.style.display = 'none';
      if (!source) {
        errBox.textContent = 'Please enter a repository URL, raw SKILL.md URL, or folder path.';
        errBox.style.display = 'block';
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Installing…';

      try {
        const res = await fetch('/api/skills/install', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: source.startsWith('http') ? 'url' : 'path',
            source,
            name: name || undefined,
            target,
            overwrite,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
        closeSkillInstallModal();
        document.getElementById('skill-install-source').value = '';
        document.getElementById('skill-install-name').value = '';
        alert('✓ ' + (data.result?.message || 'Custom skill installed successfully!'));
        await loadSkills();
        await loadGallery();
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = 'block';
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = '📥 Install Skill';
      }
    }

    // Credits Modal
    let creditsCache = null;
    let activeCreditsTab = 'skills';

    function openCreditsModal() {
      document.getElementById('credits-modal').classList.add('open');
      loadCredits();
    }

    function closeCreditsModal() {
      document.getElementById('credits-modal').classList.remove('open');
    }

    async function loadCredits() {
      const container = document.getElementById('credits-container');
      if (!container) return;
      try {
        const res = await fetch('/api/credits');
        creditsCache = await res.json();
        renderCredits();
      } catch (err) {
        container.innerHTML = '<div style="color:var(--red); font-size:11.5px; padding:12px;">Failed to load credits: ' + escHtml(err.message) + '</div>';
      }
    }

    function switchCreditsTab(tab) {
      activeCreditsTab = tab;
      const btnSkills = document.getElementById('credtab-skills');
      const btnModules = document.getElementById('credtab-modules');
      const btnLibs = document.getElementById('credtab-libraries');
      if (btnSkills) btnSkills.classList.toggle('active', tab === 'skills');
      if (btnModules) btnModules.classList.toggle('active', tab === 'modules');
      if (btnLibs) btnLibs.classList.toggle('active', tab === 'libraries');
      renderCredits();
    }

    function filterCredits() {
      renderCredits();
    }

    function renderCredits() {
      const container = document.getElementById('credits-container');
      if (!container || !creditsCache) return;

      const q = (document.getElementById('credits-search')?.value || '').toLowerCase().trim();
      let records = [];
      if (activeCreditsTab === 'skills') records = creditsCache.skills || [];
      else if (activeCreditsTab === 'modules') records = creditsCache.coreModules || [];
      else if (activeCreditsTab === 'libraries') records = creditsCache.libraries || [];

      if (q) {
        records = records.filter((r) =>
          r.name.toLowerCase().includes(q)
          || r.author.toLowerCase().includes(q)
          || r.license.toLowerCase().includes(q)
          || (r.concept && r.concept.toLowerCase().includes(q))
        );
      }

      if (records.length === 0) {
        container.innerHTML = '<div style="color:var(--text-dim); font-size:11.5px; padding:16px; text-align:center;">No matching attribution records found.</div>';
        return;
      }

      container.innerHTML = records.map((r) => {
        const instBadge = r.installed ? '<span style="font-size:10px; padding:2px 8px; border-radius:10px; font-weight:bold; background:#23863633; color:var(--green);">✓ Installed</span>' : '';
        return '<div style="border:1px solid var(--border); border-radius:6px; padding:12px; background:var(--card-bg); display:flex; flex-direction:column; gap:4px;">'
          + '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">'
          + '<strong style="font-size:12.5px;">' + escHtml(r.name) + '</strong>'
          + '<div style="display:flex; gap:6px; align-items:center;">'
          + '<span style="font-size:10px; padding:2px 6px; border-radius:8px; background:#30363d; color:var(--text); font-weight:600;">' + escHtml(r.license) + '</span>'
          + instBadge
          + '</div></div>'
          + '<p style="font-size:11.5px; color:var(--text-dim); margin:2px 0;">' + escHtml(r.concept || '') + '</p>'
          + '<div style="display:flex; justify-content:space-between; align-items:center; font-size:11px; margin-top:4px;">'
          + '<span style="color:var(--text-dim);">Creator / Project: <b style="color:var(--text);">' + escHtml(r.author) + '</b></span>'
          + '<a href="' + escHtml(r.upstreamUrl) + '" target="_blank" style="color:var(--accent); text-decoration:none; font-weight:500;">↗ Upstream Repository</a>'
          + '</div></div>';
      }).join('');
    }

    window.onload = async () => {
      initTerminals();
      const modernScroll = document.getElementById('modern-agent-view');
      if (modernScroll) modernScroll.addEventListener('scroll', updateScrollBottomPill, { passive: true });
      setTheme(currentTheme);
      initResizer();
      const panePrefs = loadPaneState();
      toggleFilesPane(panePrefs.filesOpen, true);
      toggleDiffPane(panePrefs.diffOpen, true);
      renderModernEmptyState();
      initExecutionTopology();
      void loadLlamaHardwareInfo();
      switchAgentViewMode(agentViewMode);
      void checkForAppUpdate();
      connectWs();
      await loadModels();
      await loadConfigLimits();
      refreshFiles();
      const anyKeys = await checkConfiguredProviders();
      if (!sessionStorage.getItem('mugil_session_configured')) {
        if (!anyKeys && availableLocalModels.length === 0) {
          openWelcomeModal();
        } else {
          openSessionSetupModal();
        }
      }
      const chatInput = document.getElementById('chat-input');
      if (chatInput) chatInput.focus();
    };
  </script>
</body>
</html>`;
}
