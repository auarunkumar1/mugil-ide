// App bootstrap: event wiring, WebSocket lifecycle and initial data load.

import {
  $,
  actions,
  api,
  applyTheme,
  closeModal,
  confirmDialog,
  normalizeStats,
  state,
  toast,
} from './core.js';
import {
  autoGrowComposer,
  bindChat,
  clearLocalConversation,
  handleAgentEvent,
  handleStopStatus,
  handleTurnComplete,
  newChat,
  renderChat,
  updateActivity,
  updateComposer,
  updateHeader,
} from './chat.js';
import {
  bindPanels,
  closePanel,
  openFileInPanel,
  openPanel,
  refreshDiffs,
  refreshFiles,
  renderPanel,
} from './files.js';
import {
  activeSheetName,
  backSheet,
  bindSheetChrome,
  closeSheet,
  dismissPrompts,
  ensureKeys,
  ensureStorage,
  handleStorageVisibility,
  nextPrompt,
  openSheet,
  promptStorageOnce,
  refreshActiveSheet,
  showApprovalPrompt,
  showQuestionPrompt,
} from './sheets.js';

function readTokenFromLocation() {
  try {
    const url = new URL(window.location.href);
    const token = url.searchParams.get('token');
    if (token) {
      try {
        sessionStorage.setItem('mugil-token', token);
      } catch {
        // ignore
      }
      url.searchParams.delete('token');
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
      return token;
    }
  } catch {
    // ignore malformed URL
  }
  try {
    return sessionStorage.getItem('mugil-token') || '';
  } catch {
    return '';
  }
}

function updateAppHeight() {
  const viewport = window.visualViewport;
  const height = viewport && viewport.height ? viewport.height : window.innerHeight;
  document.documentElement.style.setProperty('--app-h', `${Math.round(height)}px`);
}

function showConnBanner(text) {
  const banner = $('#conn-banner');
  const label = $('#conn-banner-text');
  if (label) label.textContent = text;
  if (banner) banner.hidden = false;
}

function hideConnBanner() {
  const banner = $('#conn-banner');
  if (banner) banner.hidden = true;
}

let reconnectTimer = null;

function scheduleReconnect() {
  if (reconnectTimer) return;
  state.reconnectAttempt += 1;
  const delay = Math.min(5000, 600 * state.reconnectAttempt);
  showConnBanner('Reconnecting to Mugil…');
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectWs();
  }, delay);
}

function forceReconnect() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  const old = state.ws;
  state.ws = null;
  state.connected = false;
  state.reconnectAttempt = 0;
  try {
    old?.close();
  } catch {
    // already closed
  }
  showConnBanner('Reconnecting to Mugil…');
  updateComposer();
  setTimeout(() => connectWs(), 120);
}

function connectWs() {
  if (state.ws && (state.ws.readyState === WebSocket.OPEN || state.ws.readyState === WebSocket.CONNECTING)) {
    return;
  }
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  const tokenQuery = state.authToken ? `?token=${encodeURIComponent(state.authToken)}` : '';
  let ws;
  try {
    ws = new WebSocket(`${proto}://${window.location.host}/ws${tokenQuery}`);
  } catch {
    scheduleReconnect();
    return;
  }
  state.ws = ws;
  if (!state.connected) showConnBanner('Starting Mugil engine…');
  ws.addEventListener('open', () => {
    if (state.ws !== ws) return;
    state.connected = true;
    state.reconnectAttempt = 0;
    hideConnBanner();
    updateComposer();
    // Let the embedded engine know the viewport width in columns for its terminal log.
    try {
      ws.send(JSON.stringify({ type: 'resize_agent', cols: 88 }));
    } catch {
      // ignore
    }
  });
  ws.addEventListener('message', (event) => {
    if (state.ws !== ws) return;
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }
    handleFrame(msg);
  });
  ws.addEventListener('close', () => {
    if (state.ws !== ws) return;
    state.connected = false;
    updateComposer();
    scheduleReconnect();
  });
  ws.addEventListener('error', () => {
    // close fires next; reconnect is scheduled there.
  });
}

let initialDataLoaded = false;

async function loadInitialData() {
  if (initialDataLoaded) return;
  initialDataLoaded = true;
  await ensureStorage(true);
  await ensureKeys(true);
  updateHeader();
  if (state.turns.length === 0 && !state.live) renderChat();
  const hasProvider = state.keys.some((k) => k.isConfigured);
  if (!hasProvider) {
    let seen = false;
    try {
      seen = localStorage.getItem('mugil-onboarded') === '1';
    } catch {
      seen = false;
    }
    if (!seen) {
      try {
        localStorage.setItem('mugil-onboarded', '1');
      } catch {
        // ignore
      }
      openSheet('keys');
    }
  }
  if (!state.chatOnly) {
    void refreshFiles({ silent: true });
  }
}

function handleFrame(msg) {
  switch (msg.type) {
    case 'mobile_session': {
      state.booted = true;
      if (msg.version) state.version = msg.version;
      if (msg.profile) state.profile = msg.profile;
      if (typeof msg.chatOnly === 'boolean') state.chatOnly = msg.chatOnly;
      if (msg.workspace) {
        state.workspace = msg.workspace;
        state.workspacePath = msg.workspace;
      }
      // A fresh session snapshot (initial connect or reconnect after a stop)
      // supersedes any optimistic live turn or pending stop state.
      if (state.stopSettleTimer) clearTimeout(state.stopSettleTimer);
      if (state.stopFallbackTimer) clearTimeout(state.stopFallbackTimer);
      if (state.awaitTurnStartTimer) clearTimeout(state.awaitTurnStartTimer);
      state.stopSettleTimer = null;
      state.stopFallbackTimer = null;
      state.awaitTurnStartTimer = null;
      state.stopRequested = false;
      state.awaitingStopEvent = false;
      state.live = null;
      state.busy = false;
      state.busySince = 0;
      state.turns = Array.isArray(msg.turns) ? msg.turns : [];
      if (msg.stats) state.stats = normalizeStats(msg.stats);
      if (msg.efficiency) state.efficiency = msg.efficiency;
      updateHeader();
      renderChat({ stick: true });
      updateActivity();
      updateComposer();
      void loadInitialData();
      break;
    }
    case 'status': {
      if (msg.version) state.version = msg.version;
      if (msg.profile) state.profile = msg.profile;
      if (msg.activeModel) state.model = msg.activeModel;
      if (msg.provider) state.provider = msg.provider;
      if (typeof msg.isLocal === 'boolean') state.isLocal = msg.isLocal;
      if (msg.mode) state.mode = msg.mode;
      if (typeof msg.chatOnly === 'boolean') state.chatOnly = msg.chatOnly;
      if (typeof msg.turboMode === 'boolean') state.turbo = msg.turboMode;
      if (msg.efficiency) state.efficiency = msg.efficiency;
      if (msg.stats) state.stats = normalizeStats(msg.stats);
      if (msg.lastUsage) state.lastUsage = msg.lastUsage;
      if (msg.workflow) state.workflow = msg.workflow;
      const wasBusy = state.busy;
      if (typeof msg.busy === 'boolean') state.busy = msg.busy;
      if (state.busy && !wasBusy && !state.busySince) state.busySince = Date.now();
      if (!state.busy) state.busySince = 0;
      if (!msg.busy && state.stopRequested) {
        // Stop was acknowledged: release the UI now. If the engine doesn't
        // emit its abort event shortly, handleStopStatus() recycles the socket.
        handleStopStatus();
      } else if (!msg.busy && state.live && state.live.turnId === null && !state.live.error && !state.live.text && !state.live.thinking && state.live.tools.length === 0) {
        // The server was still finishing an abandoned turn and rejected the
        // new prompt before turn_start. Clear the optimistic bubble + reconnect.
        state.live = null;
        state.busy = false;
        state.busySince = 0;
        state.awaitingStopEvent = false;
        if (state.stopSettleTimer) clearTimeout(state.stopSettleTimer);
        if (state.stopFallbackTimer) clearTimeout(state.stopFallbackTimer);
        if (state.awaitTurnStartTimer) clearTimeout(state.awaitTurnStartTimer);
        state.stopSettleTimer = null;
        state.stopFallbackTimer = null;
        state.awaitTurnStartTimer = null;
        updateHeader();
        renderChat({ stick: true });
        updateActivity();
        updateComposer();
        toast('The engine was busy — reconnecting…', 'err');
        forceReconnect();
        break;
      }
      updateHeader();
      updateActivity();
      updateComposer();
      void loadInitialData();
      break;
    }
    case 'agent_event':
      handleAgentEvent(msg.event);
      break;
    case 'turn_complete':
      handleTurnComplete(msg.turn);
      break;
    case 'chat_mode_changed': {
      const next = Boolean(msg.chatOnly);
      if (next !== state.chatOnly) {
        state.chatOnly = next;
        state.turns = [];
        state.live = null;
        state.diffs = [];
        state.diffsLoaded = false;
        if (next && state.panel.open) closePanel();
        updateHeader();
        renderChat({ stick: true });
        if (!next) {
          void refreshFiles();
          void refreshDiffs({ silent: true });
        }
      }
      break;
    }
    case 'workspace_changed': {
      const root = msg.root || msg.workspace;
      if (msg.chatOnly === false) state.chatOnly = false;
      if (root && root !== state.workspace) {
        state.workspace = root;
        state.workspacePath = root;
        state.turns = [];
        state.live = null;
        state.diffs = [];
        state.diffsLoaded = false;
        state.filesView = { ...state.filesView, folder: '', query: '', file: null };
        state.panel.view = 'list';
        updateHeader();
        renderChat({ stick: true });
        void refreshFiles();
        void refreshDiffs({ silent: true });
      }
      break;
    }
    case 'approval':
      showApprovalPrompt(msg);
      break;
    case 'question':
      showQuestionPrompt(msg);
      break;
    case 'dismiss_prompts':
      dismissPrompts();
      break;
    case 'workflow_state':
      state.workflow = msg.state || null;
      break;
    case 'tool_breakpoint':
      // The step debugger is a desktop feature and stays disabled on mobile.
      break;
    default:
      break;
  }
}

function wireActions() {
  actions.openSheet = openSheet;
  actions.closeSheet = closeSheet;
  actions.openPanel = openPanel;
  actions.closePanel = closePanel;
  actions.openFile = (path) => openFileInPanel(path);
  actions.refreshFiles = refreshFiles;
  actions.refreshDiffs = refreshDiffs;
  actions.renderChat = () => renderChat({ stick: true });
  actions.promptStorageOnce = promptStorageOnce;
  actions.confirm = (title, message, confirmLabel) =>
    confirmDialog({ title, message, confirmLabel, danger: true });
  actions.newChat = newChat;
  actions.forceReconnect = forceReconnect;
}

function bindGlobalUi() {
  $('#brand-btn')?.addEventListener('click', () => openSheet('menu'));
  $('#workspace-btn')?.addEventListener('click', () => openSheet('workspaces'));
  $('#model-btn')?.addEventListener('click', () => openSheet('models'));
  $('#token-btn')?.addEventListener('click', () => openSheet('tokens'));
  $('#new-chat-btn')?.addEventListener('click', () => newChat());
  $('#rail-open-project')?.addEventListener('click', () => openSheet('workspaces'));
  $('#rail-skills')?.addEventListener('click', () => openSheet('skills'));

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      const modal = $('#modal-backdrop');
      if (modal && !modal.hidden) {
        closeModal(null);
        return;
      }
      if (state.sheetStack.length > 0) {
        if (state.sheetStack.length > 1) backSheet();
        else closeSheet();
      } else if (state.panel.open) {
        closePanel();
      }
    }
  });

  const input = $('#composer-input');
  if (input) {
    input.addEventListener('focus', () => {
      setTimeout(() => {
        updateAppHeight();
        input.scrollIntoView({ block: 'nearest' });
      }, 180);
    });
  }

  window.addEventListener('resize', () => {
    updateAppHeight();
    autoGrowComposer();
  });
  window.addEventListener('orientationchange', () => {
    setTimeout(() => {
      updateAppHeight();
      autoGrowComposer();
    }, 180);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => {
      updateAppHeight();
      autoGrowComposer();
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      updateAppHeight();
      void handleStorageVisibility();
      if (!state.connected) connectWs();
      else if (state.panel.open === 'diff') void refreshDiffs({ silent: true });
      const topName = activeSheetName();
      if (topName === 'storage' || topName === 'workspaces' || topName === 'settings') {
        void ensureStorage(true).then(() => {
          if (activeSheetName() === topName) refreshActiveSheet();
        });
      }
      if (state.panel.open === 'files') {
        void refreshFiles({ silent: true }).then(() => {
          if (state.panel.open === 'files' && state.panel.view === 'list') renderPanel();
        });
      }
    }
  });

  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (state.theme === 'system') applyTheme('system');
    };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
  }
}

function boot() {
  state.authToken = readTokenFromLocation();
  try {
    state.theme = localStorage.getItem('mugil-theme') || 'system';
  } catch {
    state.theme = 'system';
  }
  applyTheme(state.theme);
  updateAppHeight();
  wireActions();
  bindChat();
  bindPanels();
  bindSheetChrome();
  bindGlobalUi();
  updateHeader();
  updateComposer();
  renderChat();
  nextPrompt();
  connectWs();
  // Keep the first-run empty state honest once keys finish loading.
  updateAppHeight();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}

// Android hardware/gesture back: close overlays first, then let the activity exit.
window.__mugilMobileBack = () => {
  const modal = $('#modal-backdrop');
  const card = $('#modal');
  if (modal && !modal.hidden) {
    if (card && card.dataset.prompt === '1') {
      const deny = card.querySelector('[data-prompt-deny], [data-question-dismiss]');
      if (deny) deny.click();
      else closeModal(null);
    } else {
      closeModal(null);
    }
    return true;
  }
  if (state.sheetStack.length > 0) {
    if (state.sheetStack.length > 1) backSheet();
    else closeSheet();
    return true;
  }
  if (state.panel.open) {
    closePanel();
    return true;
  }
  return false;
};

// Expose a tiny diagnostic surface for smoke tests and WebView debugging.
window.__mugilMobile = {
  state,
  openSheet,
  closeSheet,
  openPanel,
  closePanel,
  refreshFiles,
  refreshDiffs,
  toast,
  api,
  clearLocalConversation,
};
