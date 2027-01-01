// Shared state, DOM helpers, icons and small utilities for the Mugil mobile UI.

export const state = {
  connected: false,
  booted: false,
  profile: 'mobile',
  version: '',
  workspace: '',
  workspacePath: '',
  chatOnly: false,
  folderPicker: {
    mode: 'open',
    current: '',
    parent: null,
    dirs: [],
    shortcuts: [],
    loading: false,
    error: '',
    permissionDenied: false,
  },
  newProject: {
    name: '',
    parent: '',
    creating: false,
    error: '',
  },
  model: '',
  provider: '',
  isLocal: false,
  mode: 'act',
  turbo: false,
  busy: false,
  busySince: 0,
  stopRequested: false,
  awaitingStopEvent: false,
  stopSettleTimer: null,
  stopFallbackTimer: null,
  awaitTurnStartTimer: null,
  stats: emptyStats(),
  lastUsage: null,
  efficiency: null,
  workflow: null,
  turns: [],
  live: null,
  files: [],
  filesRoot: '',
  filesLimit: 1000,
  diffs: [],
  diffsLoaded: false,
  keys: [],
  keysActive: '',
  keysLoaded: false,
  models: [],
  modelsActive: '',
  modelsFetchedAt: '',
  modelsLoaded: false,
  modelsLoading: false,
  modelsError: '',
  modelsQuery: '',
  modelsProvider: 'all',
  modelsType: 'all',
  imageGen: {
    loaded: false,
    loading: false,
    error: '',
    providers: [],
    advertisedImageModels: [],
    selectedProvider: '',
    selectedModel: '',
    draftProvider: '',
    draftModel: '',
    draftCustomModel: '',
    confirmed: false,
    prompt: '',
    path: 'assets/generated.png',
    size: '1024x1024',
    style: '',
    busy: false,
    status: '',
    statusKind: '',
    previewUrl: '',
    previewPath: '',
    activeChatModel: '',
    activeChatProvider: '',
  },
  skills: [],
  gallery: [],
  galleryLoaded: false,
  galleryLoading: false,
  galleryError: '',
  skillTab: 'gallery',
  skillCategory: 'all',
  skillQuery: '',
  skillDetail: null,
  workspaces: [],
  workspacesBase: '',
  workspacesLoading: false,
  nativeStorage: null,
  storageMode: 'private',
  storageBase: '',
  storagePrivateBase: '',
  storageSharedBase: '',
  storageLoaded: false,
  storagePermissionPending: false,
  expandedProvider: null,
  pendingPrompts: [],
  theme: 'system',
  panel: { open: null, tab: 'files', height: null, view: 'list', file: null },
  sheetStack: [],
  filesView: {
    folder: '',
    query: '',
    file: null,
    text: '',
    isBinary: false,
    media: false,
    mime: '',
    editing: false,
    editText: '',
    loading: false,
    error: '',
  },
  diffView: { rel: null, loading: false, error: '' },
  attachments: [],
  approvals: {},
  questions: {},
  authToken: '',
  ws: null,
  reconnectAttempt: 0,
  reconnectTimer: null,
  onboarded: false,
  activeSheetParams: null,
};

function emptyStats() {
  return {
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    cacheHits: 0,
    requests: 0,
    tokensSaved: 0,
    compressibleTokens: 0,
    estimatedCost: 0,
    unknownCostRequests: 0,
    filesModified: [],
    savingsBreakdown: {},
    optimisticTokensSaved: 0,
  };
}

export function normalizeStats(stats) {
  const base = emptyStats();
  if (!stats || typeof stats !== 'object') return base;
  return {
    ...base,
    ...stats,
    filesModified: Array.isArray(stats.filesModified) ? stats.filesModified : [],
    savingsBreakdown:
      stats.savingsBreakdown && typeof stats.savingsBreakdown === 'object'
        ? stats.savingsBreakdown
        : {},
  };
}

/** Cross-module UI actions, populated by app.js once every view is wired. */
export const actions = {};

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ICONS = {
  folder:
    '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  folderPlus:
    '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 10v6M9 13h6"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  filePlus:
    '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 11v6M9 14h6"/>',
  fileText:
    '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  fileCode:
    '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M10 12l-2 2 2 2M14 12l2 2-2 2"/>',
  image:
    '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5L5 20"/>',
  upload:
    '<path d="M12 16V4M7 9l5-5 5 5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  download:
    '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  chevronRight: '<path d="M9 6l6 6-6 6"/>',
  chevronLeft: '<path d="M15 6l-6 6 6 6"/>',
  chevronDown: '<path d="M6 9l6 6 6-6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  refresh:
    '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
  trash:
    '<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M10 11v6M14 11v6"/>',
  edit: '<path d="M4 20h4l11-11a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4"/>',
  more: '<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
  globe:
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M19 4l2 2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
  monitor:
    '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.5"/>',
  sparkles:
    '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
  wrench:
    '<path d="M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 0 5.3-5.3l-2.6 2.6-2.5-.5-.5-2.5z"/>',
  shield:
    '<path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  zap: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  terminal: '<path d="M4 7l5 5-5 5M12 17h8"/>',
  layers:
    '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5M3 17l9 4 9-4"/>',
  brain:
    '<path d="M9.5 4a3 3 0 0 0-3 3 3 3 0 0 0-1 5.8A3 3 0 0 0 8 18a3 3 0 0 0 5 1.5V5.5A2.5 2.5 0 0 0 9.5 4zM14.5 4a3 3 0 0 1 3 3 3 3 0 0 1 1 5.8A3 3 0 0 1 16 18a3 3 0 0 1-5 1.5"/>',
  database:
    '<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6M4 11.5v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  package:
    '<path d="M21 8l-9-5-9 5 9 5z"/><path d="M3 8v8l9 5 9-5V8M12 13v8"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff:
    '<path d="M3 3l18 18M10.6 5.2A10.5 10.5 0 0 1 12 5c6.4 0 10 7 10 7a18 18 0 0 1-2.7 3.7M6.3 6.8A17.6 17.6 0 0 0 2 12s3.6 7 10 7c1.6 0 3-.4 4.2-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  play: '<path d="M8 5l11 7-11 7z"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19a2 2 0 0 1 2-2h13"/>',
  cpu: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  cloud:
    '<path d="M7 18a4.5 4.5 0 0 1-.8-8.9A6 6 0 0 1 18 9.5a4.2 4.2 0 0 1 .5 8.5z"/>',
  hardDrive:
    '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 14h18M7 17h.01M10.5 17h.01"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.2a1.7 1.7 0 0 0-1.4 1z"/>',
  sliders:
    '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  message:
    '<path d="M21 12a8 8 0 0 1-8 8H4l2.3-3.2A8 8 0 1 1 21 12z"/>',
  barChart: '<path d="M5 20V11M12 20V4M19 20v-6"/>',
  git: '<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="9" r="2"/><path d="M6 7v10M18 11c0 4-6 3-11 5.5"/>',
  arrowUp: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  arrowDown: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  refreshCw: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
  cornerDownRight: '<path d="M4 5v7a2 2 0 0 0 2 2h14M14 8l6 6-6 6"/>',
  paperclip:
    '<path d="M21.4 11.6l-8.5 8.5a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8"/>',
  square: '<rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" stroke="none"/>',
  minus: '<path d="M5 12h14"/>',
  alert:
    '<path d="M12 3l9.5 17H2.5z"/><path d="M12 10v4M12 17v.5"/>',
  github:
    '<path fill="currentColor" stroke="none" d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/>',
  external:
    '<path d="M14 4h6v6M20 4l-9 9M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4"/>',
  storage:
    '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M8 13h8M8 16h5"/>',
};

export const GITHUB_URL = 'https://github.com/auarunkumar1/mugil-ide';
export const GITHUB_ISSUES_URL = `${GITHUB_URL}/issues`;
export const GITHUB_RELEASES_URL = `${GITHUB_URL}/releases`;

export function icon(name, cls = '') {
  const body = ICONS[name] || ICONS.info;
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export function markSvg() {
  return '<svg viewBox="0 0 100 100" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="8" aria-hidden="true"><path d="M 21 36 C 32 36, 38 23, 51 23 C 64 23, 66 36, 78 33" stroke="#7FF4E3"/><path d="M 18 52 C 29 43, 39 43, 50 51.5 C 61 60, 71 59.5, 82 50" stroke="#2DD4BF"/><path d="M 18 68 C 29 59, 39 59, 50 67.5 C 61 76, 71 75.5, 82 66" stroke="#0E8FA3"/></svg>';
}

export function fmtTokens(n) {
  const value = Number(n) || 0;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1)}M`;
  if (value >= 10_000) return `${(value / 1000).toFixed(value >= 100_000 ? 0 : 1)}k`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return String(Math.round(value));
}

export function fmtInt(n) {
  return (Number(n) || 0).toLocaleString('en-US');
}

export function fmtCost(n) {
  const value = Number(n);
  if (!Number.isFinite(value) || value <= 0) return '$0.00';
  if (value < 0.01) return `$${value.toFixed(4)}`;
  return `$${value.toFixed(2)}`;
}

export function fmtBytes(n) {
  const value = Number(n) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(value < 10240 ? 1 : 0)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function timeAgo(ts) {
  if (!ts) return '';
  const diff = Math.max(0, Date.now() - ts);
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

export function baseName(p) {
  const s = String(p || '').replace(/\\/g, '/').replace(/\/+$/, '');
  const i = s.lastIndexOf('/');
  return i >= 0 ? s.slice(i + 1) : s;
}

export function dirName(p) {
  const s = String(p || '').replace(/\\/g, '/');
  const i = s.lastIndexOf('/');
  return i > 0 ? s.slice(0, i) : '';
}

export function extOf(p) {
  const b = baseName(p);
  const i = b.lastIndexOf('.');
  return i > 0 ? b.slice(i + 1).toLowerCase() : '';
}

export function joinPath(...parts) {
  return parts
    .map((p) => String(p || '').replace(/\\/g, '/'))
    .filter(Boolean)
    .join('/')
    .replace(/\/+/g, '/')
    .replace(/^\/+/, '');
}

/** Human-readable shortened path for Android/desktop storage roots. */
export function formatShortPath(fullPath) {
  const raw = String(fullPath || '').replace(/\\/g, '/').replace(/\/+$/, '');
  if (!raw) return '';
  if (state.storageSharedBase) {
    const shared = String(state.storageSharedBase).replace(/\\/g, '/').replace(/\/+$/, '');
    if (raw === shared) return 'Documents/Mugil';
    if (raw.startsWith(`${shared}/`)) return `Documents/Mugil/${raw.slice(shared.length + 1)}`;
    const storageRoot = shared.replace(/\/Documents\/Mugil$/i, '');
    if (storageRoot && raw === storageRoot) return 'Device storage';
    if (storageRoot && raw.startsWith(`${storageRoot}/`)) return raw.slice(storageRoot.length + 1);
  }
  if (state.storagePrivateBase) {
    const priv = String(state.storagePrivateBase).replace(/\\/g, '/').replace(/\/+$/, '');
    if (raw === priv) return 'App storage';
    if (raw.startsWith(`${priv}/`)) return `App storage/${raw.slice(priv.length + 1)}`;
  }
  const emu = /^\/storage\/emulated\/\d+(?:\/(.*))?$/i.exec(raw);
  if (emu) return emu[1] || 'Device storage';
  const parts = raw.split('/').filter(Boolean);
  if (parts.length > 3) return `…/${parts.slice(-3).join('/')}`;
  return raw;
}

/** Client-side preview matching the server's sanitizeWorkspaceName(). */
export function slugProjectName(raw) {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9._ -]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.\s]+|[-.\s]+$/g, '')
    .slice(0, 48);
}

export function compactModelName(id) {
  const s = String(id || '');
  if (!s) return 'No model';
  const short = s.includes('/') ? s.split('/').slice(1).join('/') : s;
  return short.length > 30 ? `${short.slice(0, 28)}…` : short;
}

export function prettyToolName(name) {
  const map = {
    read_file: 'Read file',
    read_symbol: 'Read symbol',
    read_skeleton: 'Read outline',
    list_files: 'List files',
    search_code: 'Search code',
    codegraph: 'Code graph',
    write_file: 'Write file',
    edit_file: 'Edit file',
    apply_patch: 'Apply patch',
    run_command: 'Run command',
    todowrite: 'Update tasks',
    todoread: 'Read tasks',
    skill: 'Load skill',
    webfetch: 'Fetch web page',
    websearch: 'Web search',
    lsp: 'Language server',
    read_blob: 'Read cached output',
    question: 'Ask a question',
    task: 'Subagent task',
    generate_image: 'Generate image',
    browser: 'Browser',
  };
  return map[name] || String(name || 'Tool').replace(/_/g, ' ');
}

export function toolIconName(name) {
  if (/file|patch|edit|write|symbol|skeleton/.test(name)) return 'fileCode';
  if (/search|fetch|web|graph/.test(name)) return 'search';
  if (/task|todo|question/.test(name)) return 'layers';
  if (/image/.test(name)) return 'image';
  return 'wrench';
}

const PROVIDER_LABELS = {
  custom: 'Custom provider',
  openrouter: 'OpenRouter',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  vercel: 'Vercel AI Gateway',
  cloudflare: 'Cloudflare Workers AI',
  together: 'Together AI',
  opencode: 'OpenCode',
  ollama: 'Ollama',
  lmstudio: 'LM Studio',
  llamacpp: 'llama.cpp',
  'openai-custom': 'Custom provider',
};

export function cleanProviderLabel(label, id) {
  const base = String(label || PROVIDER_LABELS[id] || id || 'Provider');
  return base.replace(/\s*\([^)]*\)\s*/g, ' ').trim() || PROVIDER_LABELS[id] || id;
}

export function providerInfo(provider, label) {
  const id = String(provider || '').toLowerCase();
  const name = cleanProviderLabel(label, id);
  const key =
    id === 'custom' || id === 'openai-custom'
      ? 'custom'
      : id.includes('openrouter')
        ? 'openrouter'
        : id.includes('openai')
          ? 'openai'
          : id.includes('anthropic')
            ? 'anthropic'
            : id.includes('opencode')
              ? 'opencode'
              : id.includes('google') || id.includes('gemini')
                ? 'google'
                : id.includes('vercel')
                  ? 'vercel'
                  : id.includes('cloudflare')
                    ? 'cloudflare'
                    : id.includes('together')
                      ? 'together'
                      : id.includes('ollama')
                        ? 'ollama'
                        : id.includes('lmstudio')
                          ? 'lmstudio'
                          : id.includes('llama')
                            ? 'llamacpp'
                            : id || 'provider';
  const letters = {
    custom: 'CX',
    openrouter: 'OR',
    openai: 'OA',
    anthropic: 'AN',
    opencode: 'OC',
    google: 'GO',
    vercel: 'V',
    cloudflare: 'CF',
    together: 'T',
    ollama: 'OL',
    lmstudio: 'LM',
    llamacpp: 'LC',
  };
  return { key, name, badge: letters[key] || name.slice(0, 2).toUpperCase() };
}

export function providerDisplayName(provider, label) {
  const info = providerInfo(provider, label);
  return info.name;
}

export function fileVisual(path, isDir) {
  if (isDir) return { icon: 'folder', cls: 'dir' };
  const ext = extOf(path);
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'bmp', 'avif'].includes(ext))
    return { icon: 'image', cls: 'img' };
  if (
    ['ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'c', 'h', 'cpp', 'cs', 'php', 'swift', 'sh', 'ps1', 'sql', 'css', 'scss', 'html', 'xml', 'yml', 'yaml', 'toml', 'json'].includes(ext)
  )
    return { icon: 'fileCode', cls: 'code' };
  if (['md', 'markdown', 'txt', 'pdf', 'docx', 'csv', 'log', 'rst'].includes(ext))
    return { icon: 'fileText', cls: 'doc' };
  return { icon: 'file', cls: '' };
}

export function isImagePath(path) {
  return ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif'].includes(extOf(path));
}

export function isMediaPath(path) {
  return (
    isImagePath(path) ||
    ['pdf', 'mp3', 'wav', 'ogg', 'mp4', 'webm'].includes(extOf(path))
  );
}

export function fileMime(path) {
  const ext = extOf(path);
  const map = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    ico: 'image/x-icon',
    bmp: 'image/bmp',
    pdf: 'application/pdf',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    mp4: 'video/mp4',
    webm: 'video/webm',
  };
  return map[ext] || '';
}

export function fileNameToIconSvg(path, isDir) {
  const v = fileVisual(path, isDir);
  return icon(v.icon);
}

// ------------------------------------------------------------------ toasts

let toastTimer = null;
export function toast(message, kind = '') {
  const node = $('#toast');
  if (!node) return;
  node.textContent = message;
  node.className = `toast ${kind}`.trim();
  node.hidden = false;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    node.hidden = true;
  }, 2800);
}

// --------------------------------------------------------------- API + auth

export async function api(path, options = {}) {
  const headers = Object.assign({ Accept: 'application/json' }, options.headers || {});
  if (options.body && !(options.body instanceof FormData) && typeof options.body !== 'string') {
    headers['Content-Type'] = 'application/json';
    options = { ...options, body: JSON.stringify(options.body) };
  }
  if (state.authToken) headers['X-Mugil-Token'] = state.authToken;
  let res;
  try {
    res = await fetch(path, { ...options, headers });
  } catch {
    throw new Error('Cannot reach the local Mugil engine');
  }
  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function wsSend(payload) {
  if (state.ws && state.ws.readyState === WebSocket.OPEN) {
    state.ws.send(JSON.stringify(payload));
    return true;
  }
  toast('Reconnecting to Mugil…', 'err');
  return false;
}

export async function copyText(text, okMessage = 'Copied') {
  try {
    await navigator.clipboard.writeText(String(text ?? ''));
    toast(okMessage);
    return;
  } catch {
    // WebView clipboard fallback
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = String(text ?? '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    toast(okMessage);
  } catch {
    toast('Could not copy', 'err');
  }
}

export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.readAsDataURL(file);
  });
}

export function debounce(fn, ms = 200) {
  let timer = null;
  return (...args) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

// ------------------------------------------------------- markdown rendering

export function renderMarkdown(text, streaming = false) {
  try {
    if (window.MugilModernView) {
      return streaming
        ? window.MugilModernView.renderStream(text)
        : window.MugilModernView.render(text);
    }
  } catch {
    // fall through to escaped text
  }
  return `<p>${esc(text).replace(/\n/g, '<br>')}</p>`;
}

export function enhanceMarkdown(root, rawText) {
  if (!root) return;
  for (const pre of Array.from(root.querySelectorAll('pre'))) {
    if (pre.dataset.enhanced === '1') continue;
    pre.dataset.enhanced = '1';
    const code = pre.querySelector('code');
    const langMatch = code ? /language-([a-zA-Z0-9_+-]+)/.exec(code.className) : null;
    const lang = langMatch ? langMatch[1] : 'code';
    const head = document.createElement('div');
    head.className = 'code-head';
    const label = document.createElement('span');
    label.textContent = lang;
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'code-copy';
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const text = code ? code.textContent || '' : pre.textContent || '';
      copyText(text, 'Code copied');
      copyBtn.textContent = 'Copied';
      setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 1400);
    });
    head.append(label, copyBtn);
    pre.insertBefore(head, pre.firstChild);
    pre.classList.add('has-head');
  }
  if (Array.isArray(rawText)) void rawText;
}

// ------------------------------------------------------------------ modals

let modalResolver = null;

export function openModal(html, { onMount } = {}) {
  const backdrop = $('#modal-backdrop');
  const card = $('#modal');
  delete card.dataset.prompt;
  card.innerHTML = html;
  backdrop.hidden = false;
  if (onMount) onMount(card);
  return new Promise((resolve) => {
    modalResolver = resolve;
  });
}

export function closeModal(result = null) {
  const backdrop = $('#modal-backdrop');
  if (backdrop) backdrop.hidden = true;
  const card = $('#modal');
  if (card) {
    card.innerHTML = '';
    delete card.dataset.prompt;
  }
  const resolve = modalResolver;
  modalResolver = null;
  if (resolve) resolve(result);
}

export function confirmDialog({
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
}) {
  return new Promise((resolve) => {
    openModal(
      `<h3>${esc(title)}</h3>
       <p>${esc(message)}</p>
       <div class="modal-actions">
         <button class="btn ghost" data-modal-cancel type="button">${esc(cancelLabel)}</button>
         <button class="btn ${danger ? 'danger' : 'primary'}" data-modal-ok type="button">${esc(confirmLabel)}</button>
       </div>`,
      {
        onMount(card) {
          card.querySelector('[data-modal-cancel]').addEventListener('click', () => {
            closeModal(false);
            resolve(false);
          });
          card.querySelector('[data-modal-ok]').addEventListener('click', () => {
            closeModal(true);
            resolve(true);
          });
        },
      },
    );
  });
}

export function promptDialog({
  title,
  message = '',
  placeholder = '',
  value = '',
  confirmLabel = 'Create',
  inputType = 'text',
  hint = '',
}) {
  return new Promise((resolve) => {
    openModal(
      `<h3>${esc(title)}</h3>
       ${message ? `<p>${esc(message)}</p>` : ''}
       <input class="modal-input" id="modal-input" type="${esc(inputType)}" placeholder="${esc(placeholder)}" value="${esc(value)}" autocomplete="off" autocapitalize="off" spellcheck="false" />
       ${hint ? `<p class="field-hint" style="margin-top:-8px">${esc(hint)}</p>` : ''}
       <div class="modal-actions">
         <button class="btn ghost" data-modal-cancel type="button">Cancel</button>
         <button class="btn primary" data-modal-ok type="button">${esc(confirmLabel)}</button>
       </div>`,
      {
        onMount(card) {
          const input = card.querySelector('#modal-input');
          const submit = () => {
            const val = input.value.trim();
            if (!val && inputType !== 'text') return;
            closeModal(val);
            resolve(val);
          };
          input.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter') {
              ev.preventDefault();
              submit();
            }
          });
          card.querySelector('[data-modal-cancel]').addEventListener('click', () => {
            closeModal(null);
            resolve(null);
          });
          card.querySelector('[data-modal-ok]').addEventListener('click', submit);
          setTimeout(() => input.focus(), 60);
        },
      },
    );
  });
}

export function applyTheme(pref = state.theme) {
  state.theme = pref;
  try {
    localStorage.setItem('mugil-theme', pref);
  } catch {
    // storage can be disabled
  }
  const root = document.documentElement;
  if (pref === 'system') {
    const dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'dark' : 'light';
  } else {
    root.dataset.theme = pref;
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', root.dataset.theme === 'light' ? '#f6f7f9' : '#0a0e14');
}

export function openExternal(url) {
  const target = String(url || '').trim();
  if (!target) return;
  // In the Android WebView a top-level navigation to an https host is handed
  // to the system browser by Capacitor's URL client (and the app page stays
  // intact). Desktop browsers get a normal new tab.
  if (typeof window.MugilAndroid !== 'undefined') {
    window.location.href = target;
    return;
  }
  try {
    const win = window.open(target, '_blank', 'noopener,noreferrer');
    if (!win) window.location.href = target;
  } catch {
    window.location.href = target;
  }
}
