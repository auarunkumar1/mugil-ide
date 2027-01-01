// Sheets: token ledger, menu, settings, API keys, model browser, skills, projects, about.

import {
  $,
  actions,
  api,
  applyTheme,
  baseName,
  cleanProviderLabel,
  closeModal,
  compactModelName,
  confirmDialog,
  copyText,
  debounce,
  enhanceMarkdown,
  esc,
  fmtCost,
  fmtInt,
  fmtTokens,
  formatShortPath,
  GITHUB_ISSUES_URL,
  GITHUB_RELEASES_URL,
  GITHUB_URL,
  icon,
  markSvg,
  openExternal,
  openModal,
  prettyToolName,
  promptDialog,
  providerInfo,
  renderMarkdown,
  slugProjectName,
  state,
  timeAgo,
  toast,
  wsSend,
} from './core.js';
import { updateHeader, newChat, scrollChatToBottom } from './chat.js';
import { refreshDiffs, refreshFiles } from './files.js';

const backdrop = () => $('#sheet-backdrop');
const sheetBody = () => $('#sheet-body');
const sheetTitle = () => $('#sheet-title');
const sheetActions = () => $('#sheet-actions');

const SKILL_GLYPHS = {
  Architecture: { icon: 'layers', cls: '' },
  Security: { icon: 'shield', cls: 'purple' },
  Testing: { icon: 'check', cls: 'blue' },
  Frontend: { icon: 'monitor', cls: 'blue' },
  Backend: { icon: 'database', cls: 'amber' },
  DevOps: { icon: 'terminal', cls: 'amber' },
  Documentation: { icon: 'book', cls: '' },
  Data: { icon: 'barChart', cls: 'purple' },
  Mobile: { icon: 'cpu', cls: 'blue' },
  AI: { icon: 'sparkles', cls: 'purple' },
};

function skillGlyph(category) {
  return SKILL_GLYPHS[category] || { icon: 'sparkles', cls: '' };
}

// --------------------------------------------------------------- sheet stack

export function openSheet(name, params = {}, { replace = false } = {}) {
  if (replace && state.sheetStack.length > 0) {
    state.sheetStack[state.sheetStack.length - 1] = { name, params };
  } else {
    state.sheetStack.push({ name, params });
  }
  renderSheet();
  void onSheetOpened(name, params);
}

export function replaceSheet(name, params = {}) {
  openSheet(name, params, { replace: true });
}

export function backSheet() {
  if (state.sheetStack.length <= 1) return closeSheet();
  state.sheetStack.pop();
  renderSheet();
  const top = activeSheet();
  if (top) void onSheetOpened(top.name, top.params, { back: true });
  return undefined;
}

export function closeSheet() {
  state.sheetStack = [];
  if (backdrop()) backdrop().hidden = true;
  if (sheetBody()) sheetBody().innerHTML = '';
}

function activeSheet() {
  return state.sheetStack[state.sheetStack.length - 1] || null;
}

export function activeSheetName() {
  return activeSheet()?.name || '';
}

export function refreshActiveSheet() {
  renderSheet();
}

function renderSheet() {
  const top = activeSheet();
  const bd = backdrop();
  if (!top) {
    if (bd) bd.hidden = true;
    return;
  }
  if (bd) bd.hidden = false;
  const back = $('#sheet-back');
  if (back) back.hidden = state.sheetStack.length <= 1;
  const body = sheetBody();
  const title = sheetTitle();
  const actionsEl = sheetActions();
  if (actionsEl) actionsEl.innerHTML = '';
  if (body) body.classList.remove('flush');

  switch (top.name) {
    case 'menu':
      if (title) title.textContent = 'Mugil';
      if (body) body.innerHTML = menuHtml();
      bindMenu();
      break;
    case 'tokens':
      if (title) title.textContent = 'Token usage';
      if (body) body.innerHTML = tokenSheetHtml();
      bindTokenSheet();
      break;
    case 'settings':
      if (title) title.textContent = 'Settings';
      if (body) body.innerHTML = settingsHtml();
      bindSettings();
      break;
    case 'keys':
      if (title) title.textContent = 'API keys';
      if (body) body.innerHTML = keysHtml();
      bindKeys();
      break;
    case 'models':
      if (title) title.textContent = 'Models';
      if (body) body.innerHTML = modelsHtml();
      bindModels();
      if (actionsEl) {
        actionsEl.innerHTML = `<button class="icon-btn" type="button" data-sheet-act="add-model" aria-label="Add model manually" title="Add model manually">${icon('plus')}</button><button class="icon-btn" type="button" data-sheet-act="refresh-models" aria-label="Refresh models">${icon('refresh')}</button>`;
        actionsEl.querySelector('[data-sheet-act="add-model"]').addEventListener('click', () => {
          void promptManualModel();
        });
        actionsEl.querySelector('[data-sheet-act="refresh-models"]').addEventListener('click', () => {
          void ensureModels(true, { rerender: true });
        });
      }
      break;
    case 'skills':
      if (title) title.textContent = 'Skills';
      if (body) body.innerHTML = skillsHtml();
      bindSkills();
      if (actionsEl) {
        actionsEl.innerHTML = `<button class="icon-btn" type="button" data-sheet-act="refresh-skills" aria-label="Refresh skills">${icon('refresh')}</button>`;
        actionsEl.querySelector('[data-sheet-act]').addEventListener('click', () => {
          void ensureSkills(true, { rerender: true });
        });
      }
      break;
    case 'skill': {
      if (title) title.textContent = 'Skill';
      if (body) body.innerHTML = '<div class="empty-note"><span class="spinner"></span><br />Loading skill…</div>';
      break;
    }
    case 'workspaces':
      if (title) title.textContent = 'Projects';
      if (body) body.innerHTML = workspacesHtml();
      bindWorkspaces();
      break;
    case 'folder-picker':
      if (title) title.textContent = state.folderPicker.mode === 'parent' ? 'Choose location' : 'Browse folders';
      if (body) {
        body.classList.add('flush');
        body.innerHTML = folderPickerHtml();
        bindFolderPicker();
      }
      if (actionsEl) {
        actionsEl.innerHTML = `<button class="icon-btn" type="button" data-sheet-act="fp-new-dir" aria-label="New folder here" title="New folder here">${icon('folderPlus')}</button><button class="icon-btn" type="button" data-sheet-act="fp-refresh" aria-label="Refresh folders">${icon('refresh')}</button>`;
        actionsEl.querySelector('[data-sheet-act="fp-new-dir"]').addEventListener('click', () => {
          void createFolderInPicker();
        });
        actionsEl.querySelector('[data-sheet-act="fp-refresh"]').addEventListener('click', () => {
          void loadFolderPicker(state.folderPicker.current);
        });
      }
      break;
    case 'new-project':
      if (title) title.textContent = 'New project';
      if (body) body.innerHTML = newProjectHtml();
      bindNewProject();
      break;
    case 'storage':
      if (title) title.textContent = 'Files access';
      if (body) body.innerHTML = storageHtml();
      bindStorage();
      break;
    case 'about':
      if (title) title.textContent = 'About';
      if (body) body.innerHTML = aboutHtml();
      bindAbout();
      break;
    case 'imagegen':
      if (title) title.textContent = 'Generate image';
      if (body) body.innerHTML = imageGenHtml();
      bindImageGen();
      if (actionsEl) {
        actionsEl.innerHTML = `<button class="icon-btn" type="button" data-sheet-act="refresh-imagegen" aria-label="Refresh image providers">${icon('refresh')}</button>`;
        actionsEl.querySelector('[data-sheet-act="refresh-imagegen"]').addEventListener('click', () => {
          void ensureImageModels(true);
        });
      }
      break;
    default:
      if (body) body.innerHTML = '<div class="empty-note">Nothing here yet.</div>';
  }
}

async function onSheetOpened(name, params, opts = {}) {
  try {
    if (name === 'tokens') {
      const res = await api('/api/efficiency').catch(() => null);
      if (res && res.efficiency) {
        state.efficiency = res.efficiency;
        if (activeSheet()?.name === 'tokens' && !opts.back) {
          const top = $('#sheet-body');
          if (top) top.innerHTML = tokenSheetHtml();
          bindTokenSheet();
        }
      }
    } else if (name === 'keys') {
      await ensureKeys(!state.keysLoaded || Boolean(opts.force));
      if (activeSheet()?.name === 'keys') {
        renderSheet();
      }
    } else if (name === 'models') {
      if (!state.modelsLoaded || opts.force) await ensureModels(false, { rerender: true });
      if (state.modelsLoaded && activeSheet()?.name === 'models') {
        renderSheet();
      }
    } else if (name === 'skills') {
      if (!state.galleryLoaded || opts.force) await ensureSkills(false, { rerender: true });
      if (activeSheet()?.name === 'skills') renderSheet();
    } else if (name === 'skill') {
      await loadSkillDetail(params);
    } else if (name === 'workspaces') {
      await ensureStorage();
      await ensureWorkspaces();
      if (activeSheet()?.name === 'workspaces') renderSheet();
    } else if (name === 'folder-picker') {
      const startPath =
        (params && params.path) ||
        state.folderPicker.current ||
        state.storageBase ||
        state.workspace ||
        '';
      await loadFolderPicker(startPath);
    } else if (name === 'new-project') {
      if (!state.newProject.parent) {
        await ensureStorage();
        state.newProject.parent = state.storageBase || state.workspacesBase || state.workspace || '';
      }
      if (activeSheet()?.name === 'new-project') renderSheet();
    } else if (name === 'storage') {
      await ensureStorage();
      if (activeSheet()?.name === 'storage') renderSheet();
    } else if (name === 'imagegen') {
      await ensureImageModels(Boolean(opts.force));
      if (activeSheet()?.name === 'imagegen') renderSheet();
    }
  } catch (err) {
    toast(err.message || 'Could not load', 'err');
  }
}

export function bindSheetChrome() {
  $('#sheet-close')?.addEventListener('click', closeSheet);
  $('#sheet-back')?.addEventListener('click', backSheet);
  const bd = backdrop();
  if (bd) {
    bd.addEventListener('click', (ev) => {
      if (ev.target === bd) closeSheet();
    });
  }
  const modalBd = $('#modal-backdrop');
  if (modalBd) {
    modalBd.addEventListener('click', (ev) => {
      if (ev.target === modalBd) closeModal(null);
    });
  }
}

// ------------------------------------------------------------- token ledger

function tokenSheetHtml() {
  const stats = state.stats;
  const last = state.lastUsage || {};
  const ctxMatch = state.models.find((m) => m && m.id === state.model);
  const ctxWindow =
    Number(ctxMatch && (ctxMatch.contextWindow || ctxMatch.context_length)) > 0
      ? Number(ctxMatch.contextWindow || ctxMatch.context_length)
      : 128000;
  const promptTokens = Number(last.promptTokens) || 0;
  const ratio = Math.max(0, Math.min(1, promptTokens / ctxWindow));
  const ratioPct = Math.round(ratio * 100);
  const breakdown = stats.savingsBreakdown || {};
  const breakdownEntries = Object.entries(breakdown)
    .filter(([, value]) => Number(value) > 0)
    .sort((a, b) => Number(b[1]) - Number(a[1]));
  const breakdownTotal = breakdownEntries.reduce((sum, [, value]) => sum + (Number(value) || 0), 0);
  const saved = Math.max(
    Number(stats.tokensSaved) || 0,
    Number(stats.optimisticTokensSaved) || 0,
    breakdownTotal,
  );
  const compressible = Number(stats.compressibleTokens) || 0;
  const savedPct =
    typeof stats.savingsPct === 'number' && stats.savingsPct > 0
      ? stats.savingsPct
      : saved + compressible > 0
        ? Math.round((saved / (saved + compressible)) * 100)
        : 0;
  const unknownCost = Number(stats.unknownCostRequests) || 0;
  const maxSaving = breakdownEntries.reduce((m, [, v]) => Math.max(m, Number(v) || 0), 0) || 1;
  const eff = state.efficiency || {};
  const ledger = eff.readLedger || {};
  const usage = eff.usage || last;
  const cached = Number(usage.cachedTokens || last.cachedTokens) || 0;
  const cacheWrite = Number(usage.cacheWriteTokens || last.cacheWriteTokens) || 0;
  const inputTokens = Number(usage.promptTokens || last.promptTokens) || 0;
  const hitRatio =
    inputTokens > 0 ? Math.round((cached / inputTokens) * 100) : Number(usage.cacheHitRatio) || 0;
  const checkpoint = eff.lastCheckpoint;

  return `
    <div class="token-hero">
      <div class="token-hero-num"><strong>${fmtInt(stats.totalTokens)}</strong><span>tokens this chat</span></div>
      <div class="token-hero-sub">${fmtInt(stats.requests)} request${Number(stats.requests) === 1 ? '' : 's'} · ${fmtInt(cached)} cached · ${fmtInt(saved)} saved by Mugil</div>
      <div class="meter ${ratio >= 0.9 ? 'danger' : ratio >= 0.7 ? 'warn' : ''}"><span style="width:${Math.max(ratio > 0 ? 3 : 0, ratioPct)}%"></span></div>
      <div class="meter-row"><span>Last request context</span><span><strong>${fmtInt(promptTokens)}</strong> / ${fmtTokens(ctxWindow)} (${ratioPct}%)</span></div>
      <div class="meter-row"><span>Input ${fmtInt(inputTokens)} · Output ${fmtInt(Number(last.completionTokens) || 0)}${last.reasoningTokens ? ` · Reasoning ${fmtInt(last.reasoningTokens)}` : ''}</span><span>${cached ? `${hitRatio}% cached` : 'no cache hits yet'}</span></div>
    </div>

    <div class="metric-grid">
      <div class="metric"><small>Input</small><strong>${fmtInt(stats.promptTokens)}</strong><span>prompt tokens</span></div>
      <div class="metric"><small>Output</small><strong>${fmtInt(stats.completionTokens)}</strong><span>completion tokens</span></div>
      <div class="metric"><small>Saved</small><strong>${fmtTokens(saved)}</strong><span>${savedPct}% of compressible input</span></div>
      <div class="metric"><small>Estimated spend</small><strong>${fmtCost(stats.estimatedCost)}</strong><span>${unknownCost > 0 ? `${unknownCost} unpriced request${unknownCost === 1 ? '' : 's'} excluded` : 'provider-reported pricing'}</span></div>
    </div>

    <div class="section-label">Last turn</div>
    <div class="card card-pad">
      ${
        promptTokens || last.completionTokens
          ? `<div class="metric-grid" style="margin-top:0">
              <div class="metric" style="background:var(--bg-soft)"><small>Prompt</small><strong>${fmtInt(last.promptTokens)}</strong><span>${cached ? `${fmtInt(cached)} cached${cacheWrite ? ` · ${fmtInt(cacheWrite)} written` : ''}` : `${fmtInt(cacheWrite)} cache writes`}</span></div>
              <div class="metric" style="background:var(--bg-soft)"><small>Completion</small><strong>${fmtInt(last.completionTokens)}</strong><span>${last.reasoningTokens ? `${fmtInt(last.reasoningTokens)} reasoning` : 'final answer + tool calls'}</span></div>
            </div>`
          : '<div class="text-sm muted">No turns in this chat yet. Token usage appears here as soon as Mugil answers.</div>'
      }
    </div>

    ${
      breakdownEntries.length
        ? `<div class="section-label">Where the savings came from</div>
           <div class="card card-pad">
             ${breakdownEntries
               .slice(0, 6)
               .map(
                 ([key, value]) => `<div class="savings-row">
                   <span class="savings-label">${esc(key.replace(/([A-Z])/g, ' $1'))}</span>
                   <span class="savings-track"><span style="width:${Math.max(4, Math.round((Number(value) / maxSaving) * 100))}%"></span></span>
                   <span class="savings-val">${fmtTokens(Number(value))}</span>
                 </div>`,
               )
               .join('')}
           </div>`
        : ''
    }

    <div class="section-label">Efficiency on this device</div>
    <div class="list-card">
      <div class="list-row">
        <span class="list-icon green">${icon('book')}</span>
        <span class="list-main"><span class="list-title">Read ledger</span><span class="list-sub">${fmtInt(ledger.fullReads || 0)} full · ${fmtInt(ledger.partialReads || 0)} partial · ${fmtInt(ledger.stubs || 0)} unchanged stubs</span></span>
        <span class="pill green">${fmtTokens(Number(ledger.tokensAvoided) || 0)} saved</span>
      </div>
      <div class="list-row">
        <span class="list-icon blue">${icon('database')}</span>
        <span class="list-main"><span class="list-title">Prompt cache</span><span class="list-sub">${cached ? `${fmtInt(cached)} tokens served from provider cache` : 'Warm the cache with a second turn'}</span></span>
        <span class="pill blue">${hitRatio}%</span>
      </div>
      ${
        checkpoint
          ? `<div class="list-row" style="align-items:flex-start">
              <span class="list-icon amber">${icon('layers')}</span>
              <span class="list-main" style="white-space:normal"><span class="list-title">Latest context checkpoint</span><span class="list-sub" style="white-space:normal">${esc(String(checkpoint.text || '').slice(0, 320))}${String(checkpoint.text || '').length > 320 ? '…' : ''}</span></span>
            </div>`
          : ''
      }
    </div>

    <div class="row wrap mt-16">
      <button class="btn soft small" type="button" data-token-act="caches">${icon('database')} Clear response cache</button>
      <button class="btn ghost small" type="button" data-token-act="new-chat">${icon('refreshCw')} New chat</button>
    </div>
    <div class="info-note mt-12">${icon('info')}<span>Counts come straight from the provider’s usage reports plus Mugil’s local token ledger. Unknown cloud pricing is never shown as $0.</span></div>
  `;
}

function bindTokenSheet() {
  const body = sheetBody();
  if (!body) return;
  body.querySelectorAll('[data-token-act]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const act = btn.getAttribute('data-token-act');
      if (act === 'new-chat') {
        closeSheet();
        newChat();
      } else if (act === 'caches') {
        try {
          await api('/api/cache/clear', { method: 'POST', body: { scope: 'response' } });
          toast('Response cache cleared');
        } catch (err) {
          toast(err.message || 'Could not clear cache', 'err');
        }
      }
    });
  });
}

// --------------------------------------------------------------------- menu

function menuHtml() {
  const theme = state.theme;
  const configured = visibleKeyProviders().filter((k) => k.isConfigured).length;
  return `
    <button class="gh-card" type="button" data-open-github="${GITHUB_URL}">
      <span class="list-icon gray">${icon('github')}</span>
      <span class="list-main"><span class="list-title">Mugil on GitHub</span><span class="list-sub">auarunkumar1/mugil-ide · source, releases & issues</span></span>
      ${icon('external', 'list-chevron')}
    </button>
    <div class="list-card mb-12">
      <button class="list-row" type="button" data-menu="workspaces">
        <span class="list-icon amber">${icon(state.chatOnly ? 'message' : 'folder')}</span>
        <span class="list-main"><span class="list-title">${state.chatOnly ? 'No-project chat' : 'Projects & folders'}</span><span class="list-sub">${state.chatOnly ? 'Chat only · tap to open a project' : esc(baseName(state.workspace) || 'Switch or create a project')}</span></span>
        ${icon('chevronRight', 'list-chevron')}
      </button>
      <button class="list-row" type="button" data-menu="skills">
        <span class="list-icon purple">${icon('sparkles')}</span>
        <span class="list-main"><span class="list-title">Skill gallery</span><span class="list-sub">Browse, install and manage agent skills</span></span>
        ${icon('chevronRight', 'list-chevron')}
      </button>
      <button class="list-row" type="button" data-menu="keys">
        <span class="list-icon amber">${icon('key')}</span>
        <span class="list-main"><span class="list-title">API keys</span><span class="list-sub">${configured ? `${configured} provider${configured === 1 ? '' : 's'} connected` : 'Connect a model provider'}</span></span>
        ${icon('chevronRight', 'list-chevron')}
      </button>
      <button class="list-row" type="button" data-menu="models">
        <span class="list-icon blue">${icon('cpu')}</span>
        <span class="list-main"><span class="list-title">Model browser</span><span class="list-sub">${state.model ? compactModelName(state.model) : 'Choose a model'}</span></span>
        ${icon('chevronRight', 'list-chevron')}
      </button>
      <button class="list-row" type="button" data-menu="imagegen">
        <span class="list-icon purple">${icon('image')}</span>
        <span class="list-main"><span class="list-title">Generate image</span><span class="list-sub">${state.imageGen.selectedModel ? esc(`${state.imageGen.selectedProvider} · ${compactModelName(state.imageGen.selectedModel)}`) : 'Pick a model (no default fallback)'}</span></span>
        ${icon('chevronRight', 'list-chevron')}
      </button>
      <button class="list-row" type="button" data-menu="tokens">
        <span class="list-icon green">${icon('barChart')}</span>
        <span class="list-main"><span class="list-title">Token usage</span><span class="list-sub">${fmtInt(state.stats.totalTokens)} tokens used this chat</span></span>
        ${icon('chevronRight', 'list-chevron')}
      </button>
    </div>

    <div class="section-label">Appearance</div>
    <div class="segmented mb-12" role="group" aria-label="Theme">
      <button type="button" class="${theme === 'system' ? 'active' : ''}" data-theme="system">System</button>
      <button type="button" class="${theme === 'dark' ? 'active' : ''}" data-theme="dark">Dark</button>
      <button type="button" class="${theme === 'light' ? 'active' : ''}" data-theme="light">Light</button>
    </div>

    <div class="list-card">
      <button class="list-row" type="button" data-menu="settings">
        <span class="list-icon gray">${icon('settings')}</span>
        <span class="list-main"><span class="list-title">Settings</span><span class="list-sub">Agent behaviour, projects and privacy</span></span>
        ${icon('chevronRight', 'list-chevron')}
      </button>
      <button class="list-row" type="button" data-menu="about">
        <span class="list-icon gray">${icon('info')}</span>
        <span class="list-main"><span class="list-title">About Mugil</span><span class="list-sub">Version ${esc(state.version || '0.11.1')} · local-first</span></span>
        ${icon('chevronRight', 'list-chevron')}
      </button>
    </div>
  `;
}

function bindMenu() {
  const body = sheetBody();
  if (!body) return;
  body.querySelectorAll('[data-open-github]').forEach((btn) => {
    btn.addEventListener('click', () => openExternal(btn.getAttribute('data-open-github') || GITHUB_URL));
  });
  body.querySelectorAll('[data-menu]').forEach((btn) => {
    btn.addEventListener('click', () => openSheet(btn.getAttribute('data-menu')));
  });
  body.querySelectorAll('[data-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyTheme(btn.getAttribute('data-theme'));
      renderSheet();
    });
  });
}

// ----------------------------------------------------------------- settings

function settingsHtml() {
  const isPlan = state.mode === 'plan';
  return `
    <div class="section-label">Agent</div>
    <div class="card card-pad mb-12">
      <div class="toggle-row" style="padding:0 0 12px">
        <div class="toggle-text"><strong>Mode</strong><small>Plan mode only reads and researches. Act mode can write files and make edits.</small></div>
      </div>
      <div class="segmented">
        <button type="button" class="${!isPlan ? 'active' : ''}" data-mode="act">${icon('zap')} Act</button>
        <button type="button" class="${isPlan ? 'active' : ''}" data-mode="plan">${icon('book')} Plan</button>
      </div>
    </div>
    <div class="list-card mb-12">
      <div class="toggle-row">
        <div class="toggle-text"><strong>Auto-approve edits</strong><small>Skip the Allow / Deny prompt for file edits and other tools. Only use this when you trust the task.</small></div>
        <button class="switch ${state.turbo ? 'on' : ''}" type="button" role="switch" aria-checked="${state.turbo ? 'true' : 'false'}" aria-label="Auto-approve edits" data-toggle="turbo"></button>
      </div>
    </div>

    <div class="section-label">Workspace & models</div>
    <div class="list-card mb-12">
      <button class="list-row" type="button" data-settings="workspaces">
        <span class="list-icon amber">${icon(state.chatOnly ? 'message' : 'folder')}</span>
        <span class="list-main"><span class="list-title">Projects & working directory</span><span class="list-sub">${state.chatOnly ? 'No-project chat mode active' : `${esc(baseName(state.workspace) || 'Current project')} · ${esc(storageSummary())}`}</span></span>
        ${icon('chevronRight', 'list-chevron')}
      </button>
      <button class="list-row" type="button" data-settings="storage">
        <span class="list-icon green">${icon('shield')}</span>
        <span class="list-main"><span class="list-title">Files access</span><span class="list-sub">${esc(storageSummary())}</span></span>
        ${icon('chevronRight', 'list-chevron')}
      </button>
      <button class="list-row" type="button" data-settings="models">
        <span class="list-icon blue">${icon('cpu')}</span>
        <span class="list-main"><span class="list-title">Model browser</span><span class="list-sub">${esc(compactModelName(state.model))}</span></span>
        ${icon('chevronRight', 'list-chevron')}
      </button>
      <button class="list-row" type="button" data-settings="imagegen">
        <span class="list-icon purple">${icon('image')}</span>
        <span class="list-main"><span class="list-title">Image generation</span><span class="list-sub">${state.imageGen.selectedModel ? esc(`${state.imageGen.selectedProvider} · ${compactModelName(state.imageGen.selectedModel)}`) : 'No image model selected'}</span></span>
        ${icon('chevronRight', 'list-chevron')}
      </button>
      <button class="list-row" type="button" data-settings="keys">
        <span class="list-icon amber">${icon('key')}</span>
        <span class="list-main"><span class="list-title">API keys</span><span class="list-sub">Stored privately on this device</span></span>
        ${icon('chevronRight', 'list-chevron')}
      </button>
      <button class="list-row" type="button" data-settings="tokens">
        <span class="list-icon green">${icon('barChart')}</span>
        <span class="list-main"><span class="list-title">Token usage</span><span class="list-sub">${fmtInt(state.stats.totalTokens)} tokens used this chat</span></span>
        ${icon('chevronRight', 'list-chevron')}
      </button>
    </div>

    <div class="section-label">Appearance</div>
    <div class="segmented mb-12" role="group" aria-label="Theme">
      <button type="button" class="${state.theme === 'system' ? 'active' : ''}" data-theme="system">System</button>
      <button type="button" class="${state.theme === 'dark' ? 'active' : ''}" data-theme="dark">Dark</button>
      <button type="button" class="${state.theme === 'light' ? 'active' : ''}" data-theme="light">Light</button>
    </div>

    <div class="section-label">Sync</div>
    <div class="info-note">${icon('git')}<span><strong>Local-only in this release.</strong> Projects are plain files inside this app’s private storage, ready for Git-based sync to your PC in a later update.</span></div>

    <div class="row wrap mt-16">
      <button class="btn ghost small" type="button" data-settings="about">${icon('info')} About Mugil</button>
      <button class="btn ghost small" type="button" data-settings="new-chat">${icon('refreshCw')} New chat</button>
    </div>
  `;
}

function bindSettings() {
  const body = sheetBody();
  if (!body) return;
  body.querySelectorAll('[data-settings]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-settings');
      if (target === 'new-chat') {
        closeSheet();
        newChat();
      } else {
        openSheet(target);
      }
    });
  });
  body.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-mode');
      state.mode = mode;
      wsSend({ type: 'set_mode', mode });
      renderSheet();
      toast(mode === 'plan' ? 'Plan mode — read-only' : 'Act mode — edits need approval');
    });
  });
  const turbo = body.querySelector('[data-toggle="turbo"]');
  if (turbo) {
    turbo.addEventListener('click', () => {
      state.turbo = !state.turbo;
      wsSend({ type: 'set_turbo_mode', enabled: state.turbo });
      renderSheet();
      toast(state.turbo ? 'Auto-approve is on' : 'Auto-approve is off');
    });
  }
  body.querySelectorAll('[data-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyTheme(btn.getAttribute('data-theme'));
      renderSheet();
    });
  });
}

// ----------------------------------------------------------------- API keys

export async function ensureKeys(force = false) {
  if (state.keysLoaded && !force) return;
  try {
    const res = await api('/api/keys');
    state.keys = Array.isArray(res.providers) ? res.providers : [];
    state.keysActive = res.activeProvider || state.keysActive;
    state.keysLoaded = true;
  } catch (err) {
    state.keysLoaded = true;
    toast(err.message || 'Could not load providers', 'err');
  }
}

function visibleKeyProviders() {
  return Array.isArray(state.keys) ? state.keys : [];
}

function rememberModelInState(id, provider, extra = {}) {
  const providerKey = String(provider || state.provider || 'custom');
  const existing = state.models.find(
    (m) => m && m.id === id && String(m.provider || '') === providerKey,
  );
  if (existing) return existing;
  const entry = {
    id,
    name: id,
    provider: providerKey,
    providerLabel: providerInfo(providerKey, '').name,
    isLocal: false,
    contextWindow: 128000,
    supportsTools: true,
    configured: true,
    pricing: null,
    ...extra,
  };
  state.models.unshift(entry);
  return entry;
}

function providerCardHtml(p) {
  const info = providerInfo(p.id, p.label);
  const open = state.expandedProvider === p.id;
  const configured = Boolean(p.isConfigured);
  const active = Boolean(p.isActive);
  const isCustom = p.id === 'custom';
  const hasKeyField = Boolean(p.keyVar) && p.keyVar !== p.baseVar;
  const sub = configured
    ? `${esc(p.maskedKey || (isCustom ? 'Key optional' : 'Configured'))}${active ? ' · In use' : ''}`
    : isCustom
      ? 'Any OpenAI-compatible endpoint'
      : p.id === 'openrouter'
        ? 'Recommended · one key, many models'
        : p.local
          ? 'Local / LAN endpoint · no key needed'
          : `Connect to ${info.name}`;
  const baseValue = p.baseUrl || '';
  const basePlaceholder = p.defaultBaseUrl || p.url || 'https://api.example.com/v1';
  const saveLabel = configured ? 'Update' : isCustom ? 'Save & use' : p.local ? 'Connect' : 'Save';
  return `<div class="provider-card ${configured ? 'configured' : ''} ${active ? 'active' : ''} ${open ? 'open' : ''}">
    <button class="provider-head" type="button" data-provider-toggle="${esc(p.id)}" aria-expanded="${open ? 'true' : 'false'}">
      <span class="provider-logo">${esc(info.badge)}</span>
      <span class="provider-main">
        <span class="provider-name">${esc(info.name)}</span>
        <span class="provider-sub">${sub}</span>
      </span>
      ${configured ? `<span class="pill ${active ? 'accent' : 'green'}">${active ? 'Active' : 'Saved'}</span>` : ''}
      ${icon('chevronDown')}
    </button>
    ${
      open
        ? `<div class="provider-form">
            ${
              hasKeyField
                ? `<div class="field">
                    <label for="key-input-${esc(p.id)}">${isCustom ? 'API key (optional for local endpoints)' : 'API key'}</label>
                    <div class="field-input-wrap">
                      <input id="key-input-${esc(p.id)}" type="password" placeholder="${configured ? 'Enter a new key to replace the saved one' : isCustom ? 'Paste your API key (optional)' : 'Paste your API key'}" autocomplete="off" autocapitalize="off" spellcheck="false" />
                      <button class="icon-btn" type="button" data-toggle-key="${esc(p.id)}" aria-label="Show or hide key">${icon('eye')}</button>
                    </div>
                    ${
                      p.url && !isCustom
                        ? `<div class="field-hint">Get one at <a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" data-open-url="${esc(p.url)}">${esc(String(p.url).replace(/^https?:\/\//, '').replace(/\/$/, ''))}</a></div>`
                        : ''
                    }
                  </div>`
                : ''
            }
            ${
              p.baseVar
                ? `<div class="field">
                    <label for="base-input-${esc(p.id)}">Base URL${isCustom || p.local ? ' (required)' : ' (optional)'}</label>
                    <div class="field-input-wrap">
                      <input id="base-input-${esc(p.id)}" type="url" placeholder="${esc(basePlaceholder)}" value="${esc(baseValue)}" autocomplete="off" autocapitalize="off" spellcheck="false" />
                    </div>
                    <div class="field-hint">${
                      isCustom
                        ? 'Any OpenAI-compatible endpoint: DeepSeek, Groq, xAI, Mistral, Fireworks, a proxy, or your own server (e.g. https://api.deepseek.com/v1).'
                        : p.local
                          ? 'Point to a local or LAN endpoint, e.g. http://192.168.1.20:11434/v1.'
                          : 'Leave blank for the official endpoint. Built-in overrides must stay on the provider’s domain or loopback — use Custom provider for any other API.'
                    }</div>
                  </div>`
                : ''
            }
            ${
              isCustom
                ? `<div class="field">
                    <label for="model-input-${esc(p.id)}">Model ID (optional)</label>
                    <div class="field-input-wrap">
                      <input id="model-input-${esc(p.id)}" type="text" placeholder="e.g. deepseek-chat" autocomplete="off" autocapitalize="off" spellcheck="false" />
                    </div>
                    <div class="field-hint">Save a model now, or leave blank to pick from the endpoint’s /models list (you can also add a model manually in the model browser).</div>
                  </div>`
                : ''
            }
            <div class="provider-form-actions">
              <button class="btn primary small" type="button" data-key-save="${esc(p.id)}">${icon('check')} ${esc(saveLabel)}</button>
              ${
                configured && !active
                  ? `<button class="btn soft small" type="button" data-key-use="${esc(p.id)}">Use this provider</button>`
                  : ''
              }
              ${
                configured
                  ? `<button class="btn ghost small" type="button" style="color:var(--red)" data-key-remove="${esc(p.id)}">${icon('trash')} Remove</button>`
                  : ''
              }
            </div>
          </div>`
        : ''
    }
  </div>`;
}

function keysHtml() {
  if (!state.keysLoaded) {
    return '<div class="empty-note"><span class="spinner"></span><br />Loading providers…</div>';
  }
  const providers = visibleKeyProviders();
  const configured = state.keys.filter((k) => k.isConfigured).length;
  const hasAnyModel = Boolean(state.model);
  return `
    ${
      !configured
        ? `<div class="info-note mb-12" style="border-color:color-mix(in srgb,var(--accent) 34%,var(--border))">${icon('sparkles')}<span><strong>Welcome to Mugil.</strong> Pick a provider, paste a key, or choose <strong>Custom provider</strong> to use any OpenAI-compatible Base URL. No account or PC needed.</span></div>`
        : ''
    }
    ${providers.map(providerCardHtml).join('')}
    ${
      state.profile === 'mobile'
        ? `<div class="info-note mt-12">${icon('shield')}<span>Keys are saved in this app’s private storage on your phone and are sent only to the provider endpoint you configure. They are never logged or included in chats. Use HTTPS for cloud providers; HTTP is for local or trusted LAN endpoints.</span></div>`
        : ''
    }
    ${
      configured
        ? `<div class="row wrap mt-12">
            <button class="btn soft small" type="button" data-keys-action="models">${icon('cpu')} Browse models${hasAnyModel ? '' : ' next'}</button>
          </div>`
        : ''
    }
  `;
}

function bindKeys() {
  const body = sheetBody();
  if (!body) return;
  body.querySelectorAll('[data-open-url]').forEach((link) => {
    link.addEventListener('click', (ev) => {
      ev.preventDefault();
      const url = link.getAttribute('data-open-url');
      if (url) openExternal(url);
    });
  });
  body.querySelectorAll('[data-provider-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-provider-toggle');
      state.expandedProvider = state.expandedProvider === id ? null : id;
      body.innerHTML = keysHtml();
      bindKeys();
      if (state.expandedProvider) {
        const input =
          body.querySelector(`#key-input-${CSS.escape(state.expandedProvider)}`) ||
          body.querySelector(`#base-input-${CSS.escape(state.expandedProvider)}`);
        if (input) setTimeout(() => input.focus(), 60);
      }
    });
  });
  body.querySelectorAll('[data-toggle-key]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-toggle-key');
      const input = body.querySelector(`#key-input-${CSS.escape(id)}`);
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.innerHTML = icon(show ? 'eyeOff' : 'eye');
    });
  });
  body.querySelectorAll('[data-key-save]').forEach((btn) => {
    btn.addEventListener('click', () => void saveProviderKey(btn.getAttribute('data-key-save'), btn));
  });
  body.querySelectorAll('[data-key-use]').forEach((btn) => {
    btn.addEventListener('click', () => void activateProvider(btn.getAttribute('data-key-use'), btn));
  });
  body.querySelectorAll('[data-key-remove]').forEach((btn) => {
    btn.addEventListener('click', () => void removeProvider(btn.getAttribute('data-key-remove'), btn));
  });
  body.querySelectorAll('[data-keys-action="models"]').forEach((btn) => {
    btn.addEventListener('click', () => openSheet('models'));
  });
}

async function saveProviderKey(id, btn) {
  const provider = state.keys.find((k) => k.id === id);
  if (!provider) return;
  const body = sheetBody();
  const keyInput = body ? body.querySelector(`#key-input-${CSS.escape(id)}`) : null;
  const baseInput = body ? body.querySelector(`#base-input-${CSS.escape(id)}`) : null;
  const modelInput = body ? body.querySelector(`#model-input-${CSS.escape(id)}`) : null;
  const keyVal = keyInput ? keyInput.value.trim() : '';
  const baseVal = baseInput ? baseInput.value.trim() : '';
  const modelVal = modelInput ? modelInput.value.trim() : '';
  const isCustom = provider.id === 'custom';
  if (isCustom && !baseVal) {
    toast('Enter the Base URL for your custom provider', 'err');
    if (baseInput) baseInput.focus();
    return;
  }
  if (provider.local && !baseVal) {
    toast('Enter the endpoint Base URL', 'err');
    if (baseInput) baseInput.focus();
    return;
  }
  if (!keyVal && !baseVal && !modelVal && !provider.isConfigured) {
    toast('Enter an API key or Base URL', 'err');
    if (keyInput) keyInput.focus();
    else if (baseInput) baseInput.focus();
    return;
  }
  const payload = { provider: provider.id };
  if (keyVal && provider.keyVar && provider.keyVar !== provider.baseVar) {
    payload.keyVar = provider.keyVar;
    payload.value = keyVal;
  }
  if (baseVal && provider.baseVar) {
    payload.baseVar = provider.baseVar;
    payload.baseUrl = baseVal;
  }
  if (modelVal) payload.model = modelVal;
  if (btn) btn.disabled = true;
  try {
    const hadProvider = state.keys.some((k) => k.isConfigured);
    const res = await api('/api/keys', { method: 'POST', body: payload });
    state.keysLoaded = false;
    state.modelsLoaded = false;
    state.expandedProvider = null;
    try {
      localStorage.setItem('mugil-onboarded', '1');
    } catch {
      // ignore
    }
    await ensureKeys(true);
    if (res.activeModel) {
      state.model = res.activeModel;
      state.provider = res.provider || provider.id;
      state.isLocal = Boolean(provider.local);
      state.modelsActive = res.activeModel;
      rememberModelInState(res.activeModel, state.provider, { isLocal: Boolean(provider.local) });
      updateHeader();
    }
    toast(isCustom ? 'Custom provider saved' : 'Provider saved');
    if (!hadProvider || (isCustom && !modelVal)) {
      openSheet('models', {}, { replace: true });
      await ensureModels(true, { rerender: true });
    } else {
      renderSheet();
    }
  } catch (err) {
    toast(err.message || 'Could not save provider', 'err');
    if (btn) btn.disabled = false;
  }
}

async function activateProvider(id, btn) {
  const provider = state.keys.find((k) => k.id === id);
  if (!provider) return;
  if (btn) btn.disabled = true;
  try {
    // The server never returns saved keys, so switch the active provider and
    // let the already-saved credential stay untouched.
    await api('/api/keys', { method: 'POST', body: { provider: provider.id } });
    state.keysLoaded = false;
    state.modelsLoaded = false;
    await ensureKeys(true);
    toast(`${providerInfo(provider.id, provider.label).name} is now active`);
    renderSheet();
  } catch (err) {
    toast(err.message || 'Could not switch provider', 'err');
    if (btn) btn.disabled = false;
  }
}

async function removeProvider(id, btn) {
  const provider = state.keys.find((k) => k.id === id);
  if (!provider) return;
  const ok = await confirmDialog({
    title: `Remove ${providerInfo(id, provider.label).name} key?`,
    message: 'Mugil will forget the saved key on this device. You can add it again at any time.',
    confirmLabel: 'Remove key',
    danger: true,
  });
  if (!ok) return;
  if (btn) btn.disabled = true;
  try {
    await api('/api/keys', { method: 'DELETE', body: { provider: id } });
    state.keysLoaded = false;
    state.modelsLoaded = false;
    await ensureKeys(true);
    state.expandedProvider = null;
    toast('Key removed');
    renderSheet();
  } catch (err) {
    toast(err.message || 'Could not remove key', 'err');
    if (btn) btn.disabled = false;
  }
}

// ------------------------------------------------------------- model browser

export async function ensureModels(force = false, { rerender = false } = {}) {
  if (state.modelsLoading) return;
  if (state.modelsLoaded && !force) return;
  state.modelsLoading = true;
  state.modelsError = '';
  if (rerender && activeSheet()?.name === 'models') renderSheet();
  try {
    const res = await api(`/api/models${force ? '?refresh=1' : ''}`);
    state.models = Array.isArray(res.models) ? res.models : [];
    state.modelsActive = res.activeModel || state.modelsActive;
    state.modelsFetchedAt = res.fetchedAt || '';
    if (res.activeModel && !state.model) state.model = res.activeModel;
    state.modelsLoaded = true;
  } catch (err) {
    state.modelsError = err.message || 'Could not load models';
  } finally {
    state.modelsLoading = false;
  }
  if (activeSheet()?.name === 'models') renderSheet();
}

function filteredModels() {
  const q = state.modelsQuery.trim().toLowerCase();
  const providerFilter = state.modelsProvider;
  return state.models
    .filter((m) => {
      if (!m || !m.id) return false;
      if (state.modelsType === 'cloud' && m.isLocal) return false;
      if (state.modelsType === 'local' && !m.isLocal) return false;
      if (providerFilter !== 'all' && String(m.provider || '') !== providerFilter) return false;
      if (q) {
        const hay = `${m.id} ${m.name || ''} ${m.providerLabel || ''} ${m.provider || ''} ${m.developer || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if ((a.id === state.model) !== (b.id === state.model)) return a.id === state.model ? -1 : 1;
      if (Boolean(a.isLocal) !== Boolean(b.isLocal)) return a.isLocal ? -1 : 1;
      return String(a.name || a.id).localeCompare(String(b.name || b.id));
    });
}

function modelMetaHtml(m) {
  const bits = [];
  if (m.isLocal) bits.push('<span class="pill green">On device</span>');
  const ctx = Number(m.contextWindow || m.context_length || 0);
  if (ctx > 0) bits.push(`<span>${fmtTokens(ctx)} context</span>`);
  const price = m.pricing || null;
  const input = price && typeof price.input === 'number' ? price.input : undefined;
  const output = price && typeof price.output === 'number' ? price.output : undefined;
  if (input !== undefined || output !== undefined) {
    const fmtRate = (v) => (v === 0 ? 'Free' : `$${v < 0.01 ? v.toFixed(4) : v.toFixed(2)}`);
    bits.push(`<span>${input !== undefined ? fmtRate(input) : '?'} in${output !== undefined ? ` / ${fmtRate(output)} out` : ''}</span>`);
    bits.push('<span>per 1M tok</span>');
  } else if (m.isLocal) {
    bits.push('<span>no per-token cost</span>');
  }
  if (m.supportsTools === false) bits.push('<span class="pill amber">no tools</span>');
  return bits.join('');
}

function modelsListHtml() {
  const models = filteredModels();
  if (models.length === 0) {
    if (state.models.length === 0) return '';
    return `<div class="empty-note">No models match these filters.<br /><br /><button class="btn soft small" type="button" data-model-reset>Clear filters</button></div>`;
  }
  const groups = new Map();
  for (const m of models) {
    const key = String(m.providerLabel || m.provider || 'Other');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  }
  let html = '';
  for (const [group, items] of groups) {
    html += `<div class="section-label">${esc(cleanProviderLabel(group))} · ${items.length}</div><div class="model-list">`;
    html += items
      .map((m) => {
        const active = m.id === state.model;
        const info = providerInfo(m.provider, m.providerLabel);
        return `<button class="model-card ${active ? 'active' : ''}" type="button" data-model-id="${esc(m.id)}" data-model-provider="${esc(m.provider || '')}">
          <span class="provider-logo" style="${active ? 'background:var(--accent);color:var(--accent-ink)' : ''}">${esc(info.badge)}</span>
          <span class="model-main">
            <span class="model-title"><span>${esc(m.name || m.id)}</span>${m.isGo ? '<span class="pill accent">Go</span>' : ''}</span>
            <span class="model-meta">${modelMetaHtml(m)}</span>
          </span>
          <span class="model-check">${icon('check')}</span>
        </button>`;
      })
      .join('');
    html += '</div>';
  }
  return html;
}

function modelsChipsHtml() {
  const providers = Array.from(
    new Map(
      state.models
        .filter((m) => m && m.provider)
        .map((m) => [String(m.provider), String(m.providerLabel || m.provider)]),
    ).entries(),
  );
  return `
    <div class="segmented mb-12" role="group" aria-label="Model location">
      <button type="button" class="${state.modelsType === 'all' ? 'active' : ''}" data-model-type="all">All</button>
      <button type="button" class="${state.modelsType === 'cloud' ? 'active' : ''}" data-model-type="cloud">Cloud</button>
      <button type="button" class="${state.modelsType === 'local' ? 'active' : ''}" data-model-type="local">Local</button>
    </div>
    <div class="chip-row">
      <button class="chip ${state.modelsProvider === 'all' ? 'active' : ''}" type="button" data-model-provider="all">All providers</button>
      ${providers
        .map(
          ([id, label]) =>
            `<button class="chip ${state.modelsProvider === id ? 'active' : ''}" type="button" data-model-provider="${esc(id)}">${esc(cleanProviderLabel(label, id))}</button>`,
        )
        .join('')}
    </div>`;
}

function modelsHtml() {
  if (state.modelsLoading && state.models.length === 0) {
    return '<div class="empty-note"><span class="spinner"></span><br />Finding models your keys can use…</div>';
  }
  if (state.modelsError) {
    return `<div class="empty-note"><strong>Couldn’t load models</strong>${esc(state.modelsError)}<br /><br /><button class="btn soft small" type="button" data-model-retry>${icon('refresh')} Try again</button></div>`;
  }
  if (state.models.length === 0) {
    const hasProvider = state.keys.some((k) => k.isConfigured);
    return `<div class="empty-note"><strong>${hasProvider ? 'No models returned' : 'Add a provider key first'}</strong>${
      hasProvider
        ? 'Your provider did not return any models. Check the key, your connection, or refresh.'
        : 'Models appear here automatically once a provider key is saved.'
    }<br /><br />${
      hasProvider
        ? `<button class="btn soft small" type="button" data-model-retry>${icon('refresh')} Refresh</button>`
        : `<button class="btn primary small" type="button" data-model-keys>${icon('key')} Add API key</button>`
    }</div>`;
  }
  const filtered = filteredModels().length;
  const providers = new Set(state.models.map((m) => m.provider)).size;
  return `
    <div class="search-box">${icon('search')}<input id="model-search" type="search" placeholder="Search ${state.models.length} models" value="${esc(state.modelsQuery)}" autocomplete="off" autocapitalize="off" spellcheck="false" /></div>
    ${modelsChipsHtml()}
    <div class="row between mb-8 text-xs muted">
      <span>${filtered} of ${state.models.length} models · ${providers} provider${providers === 1 ? '' : 's'}</span>
      ${state.modelsFetchedAt ? `<span>Updated ${esc(timeAgo(Date.parse(state.modelsFetchedAt)))}</span>` : ''}
    </div>
    <div id="model-list">${modelsListHtml()}</div>
  `;
}

function renderModelListOnly() {
  const list = $('#model-list');
  if (list) list.innerHTML = modelsListHtml();
  bindModelCards();
}

function bindModelCards() {
  const body = sheetBody();
  if (!body) return;
  body.querySelectorAll('[data-model-id]').forEach((card) => {
    card.addEventListener('click', () => {
      void selectModel(card.getAttribute('data-model-id'), card.getAttribute('data-model-provider') || '');
    });
  });
  const reset = body.querySelector('[data-model-reset]');
  if (reset) {
    reset.addEventListener('click', () => {
      state.modelsQuery = '';
      state.modelsProvider = 'all';
      state.modelsType = 'all';
      renderSheet();
    });
  }
}

function bindModels() {
  const body = sheetBody();
  if (!body) return;
  body.querySelector('[data-model-retry]')?.addEventListener('click', () => {
    state.modelsLoaded = false;
    void ensureModels(true, { rerender: true });
  });
  body.querySelector('[data-model-keys]')?.addEventListener('click', () => openSheet('keys'));
  bindModelCards();
  const search = body.querySelector('#model-search');
  if (search) {
    const apply = debounce(() => {
      state.modelsQuery = search.value;
      renderModelListOnly();
    }, 160);
    search.addEventListener('input', apply);
  }
  body.querySelectorAll('[data-model-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.modelsType = btn.getAttribute('data-model-type');
      const fresh = modelsHtml();
      body.innerHTML = fresh;
      bindModels();
    });
  });
  body.querySelectorAll('[data-model-provider]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.modelsProvider = btn.getAttribute('data-model-provider');
      const fresh = modelsHtml();
      body.innerHTML = fresh;
      bindModels();
    });
  });
}

async function promptManualModel() {
  const provider = state.provider || 'custom';
  const value = await promptDialog({
    title: 'Add model manually',
    message: `Enter the model ID to use with ${providerInfo(provider, '').name}.`,
    placeholder: 'e.g. deepseek-chat',
    confirmLabel: 'Use model',
    hint: 'Useful for custom endpoints without a /models listing.',
  });
  if (!value) return;
  try {
    const res = await api('/api/model', {
      method: 'POST',
      body: { model: value, provider },
    });
    const activeId = res.activeModel || value;
    state.model = activeId;
    state.provider = res.provider || provider;
    const meta = rememberModelInState(activeId, state.provider, { isLocal: false });
    state.isLocal = Boolean(meta.isLocal);
    state.modelsActive = activeId;
    wsSend({ type: 'set_model', model: activeId, provider: state.provider });
    closeSheet();
    toast(`Using ${compactModelName(activeId)}`);
  } catch (err) {
    toast(err.message || 'Could not add model', 'err');
  }
}

async function selectModel(id, provider) {
  if (!id) return;
  const match = state.models.find((m) => m.id === id && (!provider || String(m.provider || '') === provider));
  try {
    await api('/api/model', { method: 'POST', body: { model: id, provider: provider || (match && match.provider) } });
    state.model = id;
    state.provider = provider || (match && match.provider) || state.provider;
    state.isLocal = Boolean(match && match.isLocal);
    state.modelsActive = id;
    state.lastUsage = state.lastUsage && { ...state.lastUsage };
    wsSend({ type: 'set_model', model: id, provider: state.provider });
    updateHeader();
    closeSheet();
    toast(`Using ${compactModelName(id)}`);
  } catch (err) {
    toast(err.message || 'Could not select model', 'err');
  }
}

// ------------------------------------------------------------------- skills

export async function ensureSkills(force = false, { rerender = false } = {}) {
  if (state.galleryLoading) return;
  if (state.galleryLoaded && !force) return;
  state.galleryLoading = true;
  state.galleryError = '';
  if (rerender && activeSheet()?.name === 'skills') renderSheet();
  try {
    const [installedRes, galleryRes] = await Promise.all([
      api('/api/skills'),
      api('/api/skills/gallery'),
    ]);
    state.skills = Array.isArray(installedRes.skills) ? installedRes.skills : [];
    state.gallery = Array.isArray(galleryRes.gallery) ? galleryRes.gallery : [];
    state.galleryLoaded = true;
  } catch (err) {
    state.galleryError = err.message || 'Could not load skills';
  } finally {
    state.galleryLoading = false;
  }
  if (activeSheet()?.name === 'skills') renderSheet();
}

function galleryCategories() {
  return Array.from(new Set(state.gallery.map((s) => s.category).filter(Boolean))).sort();
}

function filteredGallery() {
  const q = state.skillQuery.trim().toLowerCase();
  return state.gallery.filter((s) => {
    if (state.skillCategory !== 'all' && s.category !== state.skillCategory) return false;
    if (q) {
      const hay = `${s.id} ${s.name || ''} ${s.description || ''} ${(s.tags || []).join(' ')} ${s.category || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function filteredInstalled() {
  const q = state.skillQuery.trim().toLowerCase();
  return state.skills.filter((s) => {
    if (!q) return true;
    return `${s.name} ${s.description || ''} ${(s.tags || []).join(' ')} ${s.source || ''}`
      .toLowerCase()
      .includes(q);
  });
}

function skillCardHtml(s) {
  const glyph = skillGlyph(s.category);
  return `<button class="skill-card ${s.installed ? 'installed' : ''}" type="button" data-gallery-skill="${esc(s.id)}">
    <span class="skill-top">
      <span class="skill-glyph ${glyph.cls}">${icon(glyph.icon)}</span>
      <span class="skill-name">${esc(s.name || s.id)}</span>
    </span>
    <span class="skill-desc">${esc(s.description || '')}</span>
    <span class="skill-foot">
      <span>${esc(s.category || 'General')}</span>
      <span class="pill ${s.installed ? 'green' : ''}">${s.installed ? 'Installed' : 'View'}</span>
    </span>
  </button>`;
}

function installedRowHtml(s) {
  const sourceTone = s.source === 'workspace' ? 'accent' : s.source === 'global' ? 'blue' : 'gray';
  return `<div class="list-row" data-installed-row="${esc(s.name)}">
    <span class="list-icon purple">${icon('sparkles')}</span>
    <button class="list-main" type="button" data-installed-open="${esc(s.name)}" style="text-align:left;background:none;border:0;padding:0;color:inherit">
      <span class="list-title">${esc(s.name)}</span>
      <span class="list-sub">${esc(s.description || '')}</span>
    </button>
    <span class="pill ${sourceTone}">${esc(s.source || 'skill')}</span>
    <button class="switch ${s.enabled ? 'on' : ''}" type="button" role="switch" aria-checked="${s.enabled ? 'true' : 'false'}" aria-label="Toggle ${esc(s.name)}" data-skill-toggle="${esc(s.name)}"></button>
  </div>`;
}

function skillsBodyInnerHtml() {
  const q = state.skillQuery.trim().toLowerCase();
  if (state.skillTab === 'installed') {
    const installed = filteredInstalled();
    if (installed.length === 0) {
      return `<div class="empty-note"><strong>${q ? 'No matching skills' : 'No skills installed yet'}</strong>${q ? 'Try a different search.' : 'Open the Gallery tab to add curated skills like API Designer, Code Review or Security Audit.'}<br /><br /><button class="btn soft small" type="button" data-skill-tab="gallery">Browse gallery</button></div>`;
    }
    return `<div class="list-card">${installed.map(installedRowHtml).join('')}</div>
      <div class="info-note mt-12">${icon('info')}<span>Enabled skills are offered to Mugil in chat and can activate automatically when your request matches their triggers. Tap a skill to read its instructions.</span></div>`;
  }
  const items = filteredGallery();
  if (items.length === 0) {
    return `<div class="empty-note"><strong>No skills match</strong>Try another category or search phrase.<br /><br /><button class="btn soft small" type="button" data-skill-clear>Clear filters</button></div>`;
  }
  return `<div class="skill-grid">${items.map(skillCardHtml).join('')}</div>
    <div class="info-note mt-12">${icon('sparkles')}<span>Skills are reusable playbooks that teach Mugil a workflow — review, API design, testing and more. Installed skills live in this project’s private <span class="mono">.mugil/skills</span> folder.</span></div>`;
}

function skillsHtml() {
  if (state.galleryLoading && !state.galleryLoaded) {
    return '<div class="empty-note"><span class="spinner"></span><br />Loading the skill gallery…</div>';
  }
  if (state.galleryError && !state.galleryLoaded) {
    return `<div class="empty-note"><strong>Couldn’t load skills</strong>${esc(state.galleryError)}<br /><br /><button class="btn soft small" type="button" data-skill-retry>${icon('refresh')} Try again</button></div>`;
  }
  const installedCount = state.gallery.filter((s) => s.installed).length;
  const totalInstalled = state.skills.length;
  const categories = galleryCategories();
  return `
    <div class="segmented mb-12" role="tablist">
      <button type="button" role="tab" aria-selected="${state.skillTab === 'gallery'}" class="${state.skillTab === 'gallery' ? 'active' : ''}" data-skill-tab="gallery">Gallery</button>
      <button type="button" role="tab" aria-selected="${state.skillTab === 'installed'}" class="${state.skillTab === 'installed' ? 'active' : ''}" data-skill-tab="installed">Installed${totalInstalled ? ` · ${totalInstalled}` : ''}</button>
    </div>
    <div class="search-box">${icon('search')}<input id="skill-search" type="search" placeholder="Search skills, e.g. review, security, tests" value="${esc(state.skillQuery)}" autocomplete="off" autocapitalize="off" spellcheck="false" /></div>
    ${
      state.skillTab === 'gallery'
        ? `<div class="chip-row">
            <button class="chip ${state.skillCategory === 'all' ? 'active' : ''}" type="button" data-skill-cat="all">All${installedCount ? ` · ${installedCount} installed` : ''}</button>
            ${categories
              .map(
                (cat) =>
                  `<button class="chip ${state.skillCategory === cat ? 'active' : ''}" type="button" data-skill-cat="${esc(cat)}">${esc(cat)}</button>`,
              )
              .join('')}
          </div>`
        : ''
    }
    <div id="skills-content">${skillsBodyInnerHtml()}</div>
  `;
}

function renderSkillsContentOnly() {
  const content = $('#skills-content');
  if (content) content.innerHTML = skillsBodyInnerHtml();
  bindSkillsContent();
}

function bindSkillsContent() {
  const body = sheetBody();
  if (!body) return;
  body.querySelectorAll('[data-gallery-skill]').forEach((card) => {
    card.addEventListener('click', () => {
      openSheet('skill', { kind: 'gallery', id: card.getAttribute('data-gallery-skill') });
    });
  });
  body.querySelectorAll('[data-installed-open]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openSheet('skill', { kind: 'installed', id: btn.getAttribute('data-installed-open') });
    });
  });
  body.querySelectorAll('[data-skill-toggle]').forEach((sw) => {
    sw.addEventListener('click', async () => {
      const name = sw.getAttribute('data-skill-toggle');
      const current = state.skills.find((s) => s.name === name);
      if (!current) return;
      try {
        const res = await api('/api/skills/toggle', {
          method: 'POST',
          body: { name, enabled: !current.enabled },
        });
        current.enabled = Boolean(res.enabled);
        sw.classList.toggle('on', current.enabled);
        sw.setAttribute('aria-checked', current.enabled ? 'true' : 'false');
        toast(`${name} ${current.enabled ? 'enabled' : 'disabled'}`);
      } catch (err) {
        toast(err.message || 'Could not toggle skill', 'err');
      }
    });
  });
  body.querySelector('[data-skill-clear]')?.addEventListener('click', () => {
    state.skillQuery = '';
    state.skillCategory = 'all';
    renderSheet();
  });
  body.querySelector('[data-skill-tab="gallery"]')?.addEventListener('click', () => {
    state.skillTab = 'gallery';
    renderSheet();
  });
}

function bindSkills() {
  const body = sheetBody();
  if (!body) return;
  body.querySelector('[data-skill-retry]')?.addEventListener('click', () => {
    void ensureSkills(true, { rerender: true });
  });
  body.querySelectorAll('[data-skill-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.skillTab = btn.getAttribute('data-skill-tab');
      state.skillQuery = '';
      renderSheet();
    });
  });
  body.querySelectorAll('[data-skill-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.skillCategory = btn.getAttribute('data-skill-cat');
      const fresh = skillsHtml();
      body.innerHTML = fresh;
      bindSkills();
    });
  });
  const search = body.querySelector('#skill-search');
  if (search) {
    const apply = debounce(() => {
      state.skillQuery = search.value;
      renderSkillsContentOnly();
    }, 160);
    search.addEventListener('input', apply);
  }
  bindSkillsContent();
}

// ------------------------------------------------------------ skill detail

function stripFrontmatter(markdown) {
  const text = String(markdown || '').replace(/\r\n/g, '\n');
  if (text.startsWith('---\n')) {
    const end = text.indexOf('\n---', 4);
    if (end > 0) return text.slice(end + 4).replace(/^\n+/, '');
  }
  return text;
}

async function loadSkillDetail(params) {
  const body = sheetBody();
  if (!body) return;
  try {
    let detail;
    if (params.kind === 'gallery') {
      const res = await api(`/api/skills/gallery/${encodeURIComponent(params.id)}`);
      detail = { ...res.skill, kind: 'gallery' };
    } else {
      const res = await api(`/api/skills/${encodeURIComponent(params.id)}`);
      detail = { ...res.skill, content: res.content || '', assets: res.assets || [], kind: 'installed' };
    }
    state.skillDetail = detail;
    if (activeSheet()?.name === 'skill') renderSkillDetail(detail);
  } catch (err) {
    if (activeSheet()?.name === 'skill') {
      body.innerHTML = `<div class="empty-note"><strong>Couldn’t load skill</strong>${esc(err.message || '')}</div>`;
    }
  }
}

function renderSkillDetail(detail) {
  const body = sheetBody();
  if (!body) return;
  const title = sheetTitle();
  const displayName = detail.name || detail.id;
  if (title) title.textContent = displayName;
  let contentHtml = renderMarkdown(stripFrontmatter(detail.content || ''));
  const glyph = skillGlyph(detail.category);
  const installed = Boolean(detail.installed);
  const metaBits = [
    detail.category ? `<span class="pill ${glyph.cls === 'purple' ? 'purple' : glyph.cls === 'blue' ? 'blue' : 'accent'}">${esc(detail.category)}</span>` : '',
    detail.version ? `<span class="pill">v${esc(detail.version)}</span>` : '',
    detail.license ? `<span class="pill">${esc(detail.license)}</span>` : '',
    detail.author ? `<span class="text-xs faint">${esc(detail.author)}</span>` : '',
  ]
    .filter(Boolean)
    .join('');
  const isInstalledSkill = detail.kind === 'installed';
  body.innerHTML = `
    <div class="skill-detail-hero">
      <span class="skill-glyph ${glyph.cls}">${icon(glyph.icon)}</span>
      <div class="grow">
        <h3>${esc(displayName)}</h3>
        <p>${esc(detail.description || '')}</p>
        <div class="row wrap mt-8">${metaBits}</div>
      </div>
    </div>
    <div class="row wrap mb-12">
      ${
        isInstalledSkill
          ? ''
          : installed
            ? `<button class="btn danger small" type="button" data-skill-detail-act="uninstall">${icon('trash')} Uninstall</button>`
            : `<button class="btn primary small" type="button" data-skill-detail-act="install">${icon('download')} Install to project</button>`
      }
      ${
        detail.kind === 'installed' && detail.source !== 'builtin'
          ? `<button class="btn danger small" type="button" data-skill-detail-act="uninstall-installed">${icon('trash')} Uninstall</button>`
          : ''
      }
      <button class="btn soft small" type="button" data-skill-detail-act="use">${icon('message')} Use in chat</button>
    </div>
    ${detail.assets && detail.assets.length ? `<div class="info-note mb-12">${icon('package')}<span>Includes ${detail.assets.length} supporting file${detail.assets.length === 1 ? '' : 's'} next to SKILL.md.</span></div>` : ''}
    <div class="skill-content md-body" id="skill-content">${contentHtml}</div>
    ${
      detail.upstreamUrl
        ? `<div class="info-note mt-12">${icon('link')}<span>Upstream: <a href="${esc(detail.upstreamUrl)}" target="_blank" rel="noopener noreferrer" data-open-url="${esc(detail.upstreamUrl)}">${esc(String(detail.upstreamUrl).replace(/^https?:\/\//, ''))}</a></span></div>`
        : ''
    }
  `;
  enhanceMarkdown(body.querySelector('#skill-content'));
  body.querySelectorAll('[data-open-url]').forEach((link) => {
    link.addEventListener('click', (ev) => {
      ev.preventDefault();
      openExternal(link.getAttribute('data-open-url'));
    });
  });
  body.querySelectorAll('[data-skill-detail-act]').forEach((btn) => {
    btn.addEventListener('click', () => void handleSkillDetailAction(btn.getAttribute('data-skill-detail-act'), detail));
  });
}

async function handleSkillDetailAction(act, detail) {
  const displayName = detail.name || detail.id;
  try {
    if (act === 'install') {
      await api('/api/skills/install', {
        method: 'POST',
        body: { type: 'gallery', source: detail.id, target: 'workspace' },
      });
      toast(`${displayName} installed`);
      state.galleryLoaded = false;
      await ensureSkills(true);
      if (activeSheet()?.name === 'skill') {
        await loadSkillDetail({ kind: 'gallery', id: detail.id });
      }
    } else if (act === 'uninstall') {
      await api(`/api/skills/${encodeURIComponent(detail.id)}?target=workspace`, { method: 'DELETE' });
      toast(`${displayName} uninstalled`);
      state.galleryLoaded = false;
      await ensureSkills(true);
      if (activeSheet()?.name === 'skill') {
        await loadSkillDetail({ kind: 'gallery', id: detail.id });
      }
    } else if (act === 'uninstall-installed') {
      await api(`/api/skills/${encodeURIComponent(displayName)}?target=${detail.source === 'global' ? 'global' : 'workspace'}`, { method: 'DELETE' });
      toast(`${displayName} uninstalled`);
      state.galleryLoaded = false;
      await ensureSkills(true);
      backSheet();
    } else if (act === 'use') {
      closeSheet();
      const input = $('#composer-input');
      if (input) {
        input.value = `Use the ${displayName} skill to `;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
      }
      scrollChatToBottom();
      toast(`${displayName} added to your prompt`);
    }
  } catch (err) {
    toast(err.message || 'Action failed', 'err');
  }
}

// ------------------------------------------------------- image generation

function findMobileImageProvider(id) {
  return state.imageGen.providers.find((p) => p.id === id) || null;
}

function isMobileModelVerified(prov, modelId) {
  if (!prov || !modelId) return false;
  if (prov.id === 'mock') return true;
  return (prov.imageModels || []).some((m) => m.id === modelId);
}

async function ensureImageModels(force = false) {
  const ig = state.imageGen;
  if (ig.loading) return;
  if (ig.loaded && !force) return;
  ig.loading = true;
  ig.error = '';
  try {
    const res = await api('/api/image-models');
    ig.providers = Array.isArray(res.providers) ? res.providers : [];
    ig.advertisedImageModels = Array.isArray(res.advertisedImageModels)
      ? res.advertisedImageModels
      : [];
    ig.selectedProvider = String(res.selected?.provider || '');
    ig.selectedModel = String(res.selected?.model || '');
    ig.activeChatModel = String(res.activeChatModel || state.model || '');
    ig.activeChatProvider = String(res.activeChatProvider || state.provider || '');
    if (!ig.draftProvider) {
      if (ig.selectedProvider) {
        ig.draftProvider = ig.selectedProvider;
      } else {
        const withImg = ig.providers.find(
          (p) => p.id !== 'mock' && p.configured && (p.imageModels || []).length > 0,
        );
        const activeProv = ig.providers.find(
          (p) => p.id === ig.activeChatProvider.toLowerCase() && p.configured,
        );
        const withAny = ig.providers.find(
          (p) => p.id !== 'mock' && p.configured && (p.allModels || []).length > 0,
        );
        ig.draftProvider = (withImg || activeProv || withAny)?.id || '';
      }
    }
    if (force && ig.selectedProvider) ig.draftProvider = ig.selectedProvider;
    if (ig.draftProvider) {
      const prov = findMobileImageProvider(ig.draftProvider);
      const targetModel = ig.draftModel || ig.draftCustomModel || ig.selectedModel || '';
      const allKnown = [
        ...((prov && prov.imageModels) || []),
        ...((prov && prov.allModels) || []),
      ];
      if (prov && targetModel) {
        if (allKnown.some((m) => m.id === targetModel)) {
          ig.draftModel = targetModel;
          ig.draftCustomModel = '';
        } else if (prov.id !== 'mock') {
          ig.draftModel = '__custom__';
          ig.draftCustomModel = targetModel;
        }
      } else if (prov && prov.id === 'mock') {
        ig.draftModel = 'mock-svg';
        ig.draftCustomModel = '';
      }
    }
    ig.loaded = true;
  } catch (err) {
    ig.error = err.message || 'Could not load image generation providers';
  } finally {
    ig.loading = false;
  }
  if (activeSheet()?.name === 'imagegen') renderSheet();
}

async function refreshMobileImageProvider(provId) {
  if (!provId || provId === 'mock') return;
  try {
    const res = await api(`/api/image-models?provider=${encodeURIComponent(provId)}`);
    const updated = (res.providers || []).find((p) => p.id === provId);
    if (!updated) return;
    const idx = state.imageGen.providers.findIndex((p) => p.id === provId);
    if (idx >= 0) state.imageGen.providers[idx] = updated;
    else state.imageGen.providers.push(updated);
    if (activeSheet()?.name === 'imagegen') renderSheet();
  } catch {
    // non-blocking
  }
}

function currentImageModelValue() {
  const ig = state.imageGen;
  if (ig.draftProvider === 'mock') return ig.draftModel || 'mock-svg';
  if (ig.draftModel === '__custom__') return String(ig.draftCustomModel || '').trim();
  return String(ig.draftModel || '').trim();
}

function imageGenHtml() {
  const ig = state.imageGen;
  if (ig.loading && !ig.loaded) {
    return '<div class="empty-note"><span class="spinner"></span><br />Checking provider catalogs…</div>';
  }
  if (ig.error && !ig.loaded) {
    return `<div class="empty-note"><strong>Couldn’t load image providers</strong>${esc(ig.error)}<br /><br /><button class="btn soft small" type="button" data-ig-retry>${icon('refresh')} Try again</button></div>`;
  }
  const prov = findMobileImageProvider(ig.draftProvider);
  const imgModels = (prov && prov.imageModels) || [];
  const imgIds = new Set(imgModels.map((m) => m.id));
  const otherModels = ((prov && prov.allModels) || []).filter((m) => !imgIds.has(m.id));
  const modelVal = currentImageModelValue();
  const verified = isMobileModelVerified(prov, modelVal);

  const provStatusText = !prov
    ? 'No default fallback — choose a provider explicitly.'
    : prov.id === 'mock'
      ? 'Generates a local offline vector SVG.'
      : prov.id === 'pollinations'
        ? 'Free keyless endpoint — live model list queried from Pollinations.'
        : prov.configured
          ? imgModels.length > 0
            ? `${imgModels.length} image-gen capable model(s) listed by live catalog.`
            : 'API key configured. Live catalog did not flag image-gen models.'
          : `Missing ${prov.requiresKey || 'API key'} — add it in API keys.`;

  let modelOptions = '';
  if (!prov) {
    modelOptions = '<option value="">Select a provider first…</option>';
  } else {
    if (prov.id !== 'mock') {
      modelOptions += `<option value="" ${!ig.draftModel ? 'selected' : ''}>Select a model…</option>`;
    }
    if (imgModels.length > 0) {
      modelOptions += `<optgroup label="${prov.id === 'mock' ? 'Offline' : 'Image-generation capable (catalog)'}">${imgModels
        .map(
          (m) =>
            `<option value="${esc(m.id)}" ${ig.draftModel === m.id ? 'selected' : ''}>${esc(
              `${m.name || m.id}${m.isMoe ? ' [MoE]' : ''}`,
            )}</option>`,
        )
        .join('')}</optgroup>`;
    }
    if (otherModels.length > 0) {
      modelOptions += `<optgroup label="Other provider models (confirm image gen)">${otherModels
        .slice(0, 100)
        .map(
          (m) =>
            `<option value="${esc(m.id)}" ${ig.draftModel === m.id ? 'selected' : ''}>${esc(
              m.name || m.id,
            )}</option>`,
        )
        .join('')}</optgroup>`;
    }
    if (prov.id !== 'mock') {
      modelOptions += `<option value="__custom__" ${ig.draftModel === '__custom__' ? 'selected' : ''}>Custom model ID…</option>`;
    }
  }

  const statusTone =
    ig.statusKind === 'error'
      ? 'border-color:color-mix(in srgb,var(--red) 45%,var(--border));color:var(--red)'
      : ig.statusKind === 'success'
        ? 'border-color:color-mix(in srgb,var(--green) 45%,var(--border));color:var(--green)'
        : ig.statusKind === 'warn'
          ? 'border-color:color-mix(in srgb,var(--amber) 45%,var(--border));color:var(--amber)'
          : 'border-color:color-mix(in srgb,var(--accent) 40%,var(--border));color:var(--accent)';
  const savedLabel =
    ig.selectedProvider && (ig.selectedModel || ig.selectedProvider === 'mock')
      ? `Saved: ${ig.selectedProvider} · ${ig.selectedModel || 'mock-svg'}`
      : 'No saved image model — automatic default fallback is disabled.';

  let adviceBlock = '';
  if (!prov && ig.advertisedImageModels.length > 0) {
    adviceBlock = `<div class="card card-pad mb-12">
      <div class="text-xs" style="font-weight:600;color:var(--accent);margin-bottom:8px">Image-generation capable models already advertised by your API catalog (${ig.advertisedImageModels.length}):</div>
      <div class="row wrap" style="gap:6px">
        ${ig.advertisedImageModels
          .slice(0, 16)
          .map(
            (m) =>
              `<button class="btn soft small" type="button" data-ig-pick-provider-model="${esc(m.provider)}" data-ig-pick-model="${esc(m.id)}">${esc(
                `${m.provider} · ${m.id}${m.isMoe ? ' [MoE]' : ''}`,
              )}</button>`,
          )
          .join('')}
      </div>
    </div>`;
  } else if (prov && prov.id !== 'mock') {
    if (imgModels.length > 0) {
      adviceBlock = `<div class="card card-pad mb-12">
        <div class="text-xs" style="font-weight:600;color:var(--accent);margin-bottom:8px">${esc(prov.name)} catalog lists ${imgModels.length} image-generation capable model(s):</div>
        <div class="row wrap" style="gap:6px">
          ${imgModels
            .slice(0, 16)
            .map(
              (m) =>
                `<button class="btn ${m.id === modelVal ? 'primary' : 'soft'} small" type="button" data-ig-pick-model="${esc(m.id)}">${esc(
                  `${m.id}${m.isMoe ? ' [MoE]' : ''}`,
                )}</button>`,
            )
            .join('')}
        </div>
      </div>`;
    } else {
      adviceBlock = `<div class="info-note mb-12" style="border-color:color-mix(in srgb,var(--amber) 45%,var(--border));color:var(--amber)">${icon('info')}<span>${esc(
        !prov.catalogChecked && prov.catalogError
          ? `Could not inspect ${prov.name}'s live catalog (${prov.catalogError}). Ensure your selected model supports image generation before running.`
          : `${prov.name}'s catalog does not advertise image-generation capabilities. Ensure your selected model is capable of image generation before running.`,
      )}</span></div>`;
    }
  }

  const confirmBlock =
    prov && prov.id !== 'mock' && modelVal && !verified
      ? `<label class="info-note mb-12" style="border-color:color-mix(in srgb,var(--amber) 45%,var(--border));cursor:pointer;align-items:flex-start">
          <input id="ig-confirm-checkbox" type="checkbox" ${ig.confirmed ? 'checked' : ''} style="margin-top:2px" />
          <span>${esc(
            imgModels.length > 0
              ? `"${modelVal}" is not marked image-generation capable in ${prov.name}'s catalog. I confirm it supports image generation.`
              : `I confirm "${modelVal}" is capable of image generation on ${prov.name}.`,
          )}</span>
        </label>`
      : '';

  return `
    <div class="info-note mb-12">${icon('info')}<span>Checks each configured provider’s <strong>live API catalog</strong> for image-generation models (no hardcoded model list). If none are advertised, confirm your selected model supports image generation to run.</span></div>

    <div class="card card-pad mb-12">
      <div class="field">
        <label for="ig-prompt">Prompt *</label>
        <div class="field-input-wrap" style="padding:8px 10px">
          <textarea id="ig-prompt" rows="3" placeholder="e.g. Modern geometric logo, dark background, teal accent">${esc(ig.prompt)}</textarea>
        </div>
      </div>

      <div class="field">
        <label for="ig-provider">Provider *</label>
        <div class="field-input-wrap">
          <select id="ig-provider">
            <option value="" ${!ig.draftProvider ? 'selected' : ''}>Select a provider…</option>
            ${ig.providers
              .map((p) => {
                const count = (p.imageModels || []).length;
                const tag =
                  p.id === 'mock'
                    ? ' [Offline]'
                    : p.id === 'pollinations'
                      ? ' [Free]'
                      : p.configured
                        ? count > 0
                          ? ` [${count} image model(s)]`
                          : ' [Ready]'
                        : ' [Key needed]';
                return `<option value="${esc(p.id)}" ${ig.draftProvider === p.id ? 'selected' : ''}>${esc(p.name + tag)}</option>`;
              })
              .join('')}
          </select>
        </div>
        <div class="field-hint">${esc(provStatusText)}</div>
      </div>

      <div class="field">
        <label for="ig-model">Model *</label>
        <div class="field-input-wrap">
          <select id="ig-model">${modelOptions}</select>
        </div>
      </div>

      ${
        ig.draftModel === '__custom__' && prov && prov.id !== 'mock'
          ? `<div class="field">
              <label for="ig-custom-model">Custom model ID *</label>
              <div class="field-input-wrap">
                <input id="ig-custom-model" type="text" class="mono" placeholder="Enter exact model ID" value="${esc(ig.draftCustomModel)}" autocomplete="off" autocapitalize="off" spellcheck="false" />
              </div>
            </div>`
          : ''
      }

      <div class="text-xs muted mb-8">${esc(savedLabel)}</div>
      <div class="row wrap mb-12" style="gap:8px">
        <button class="btn soft small" type="button" data-ig-use-chat>Use active chat model</button>
        <button class="btn soft small" type="button" data-ig-save>Save selection</button>
      </div>

      <div class="field">
        <label for="ig-path">Output path (relative to project)</label>
        <div class="field-input-wrap">
          <input id="ig-path" type="text" class="mono" value="${esc(ig.path)}" placeholder="assets/generated.png" autocomplete="off" autocapitalize="off" spellcheck="false" />
        </div>
      </div>

      <div class="row" style="gap:10px">
        <div class="field grow">
          <label for="ig-size">Dimensions</label>
          <div class="field-input-wrap">
            <select id="ig-size">
              ${['1024x1024', '1792x1024', '1024x1792', '512x512', '1280x720']
                .map((s) => `<option value="${s}" ${ig.size === s ? 'selected' : ''}>${s}</option>`)
                .join('')}
            </select>
          </div>
        </div>
        <div class="field grow">
          <label for="ig-style">Style</label>
          <div class="field-input-wrap">
            <select id="ig-style">
              <option value="" ${!ig.style ? 'selected' : ''}>None / from prompt</option>
              <option value="vector icon, clean SVG style" ${ig.style === 'vector icon, clean SVG style' ? 'selected' : ''}>Vector icon</option>
              <option value="photorealistic, 8k resolution, cinematic lighting" ${ig.style === 'photorealistic, 8k resolution, cinematic lighting' ? 'selected' : ''}>Photorealistic</option>
              <option value="flat illustration, modern minimal design" ${ig.style === 'flat illustration, modern minimal design' ? 'selected' : ''}>Flat illustration</option>
              <option value="pixel art, 16-bit retro style" ${ig.style === 'pixel art, 16-bit retro style' ? 'selected' : ''}>Pixel art</option>
              <option value="cyberpunk, futuristic neon lighting" ${ig.style === 'cyberpunk, futuristic neon lighting' ? 'selected' : ''}>Cyberpunk</option>
              <option value="minimalist line art" ${ig.style === 'minimalist line art' ? 'selected' : ''}>Minimalist line art</option>
            </select>
          </div>
        </div>
      </div>

      ${adviceBlock}
      ${confirmBlock}

      <div class="row mt-12">
        <button class="btn primary grow" type="button" data-ig-generate ${ig.busy ? 'disabled' : ''}>${ig.busy ? 'Generating…' : `${icon('sparkles')} Generate image`}</button>
      </div>
    </div>

    ${ig.status ? `<div class="info-note mb-12" style="${statusTone};white-space:pre-wrap"><span>${esc(ig.status)}</span></div>` : ''}

    ${
      ig.previewUrl
        ? `<div class="card card-pad mb-12" style="text-align:center">
            <img src="${esc(ig.previewUrl)}" alt="Generated image preview" style="max-width:100%;max-height:240px;object-fit:contain;border-radius:8px;margin-bottom:10px" />
            <div class="row wrap" style="justify-content:center;gap:8px">
              <button class="btn soft small" type="button" data-ig-open-file>${icon('fileCode')} Open in Files</button>
            </div>
          </div>`
        : ''
    }
  `;
}

function bindImageGen() {
  const body = sheetBody();
  if (!body) return;
  const ig = state.imageGen;
  body.querySelector('[data-ig-retry]')?.addEventListener('click', () => void ensureImageModels(true));
  body.querySelector('#ig-prompt')?.addEventListener('input', (ev) => {
    ig.prompt = ev.target.value;
  });
  body.querySelector('#ig-path')?.addEventListener('input', (ev) => {
    ig.path = ev.target.value;
  });
  body.querySelector('#ig-size')?.addEventListener('change', (ev) => {
    ig.size = ev.target.value;
  });
  body.querySelector('#ig-style')?.addEventListener('change', (ev) => {
    ig.style = ev.target.value;
  });
  body.querySelector('#ig-confirm-checkbox')?.addEventListener('change', (ev) => {
    ig.confirmed = Boolean(ev.target.checked);
  });
  body.querySelector('#ig-provider')?.addEventListener('change', (ev) => {
    ig.draftProvider = ev.target.value;
    ig.draftModel = ig.draftProvider === 'mock' ? 'mock-svg' : '';
    ig.draftCustomModel = '';
    ig.confirmed = false;
    renderSheet();
    const prov = findMobileImageProvider(ig.draftProvider);
    if (prov && prov.configured && !prov.catalogChecked) {
      void refreshMobileImageProvider(prov.id);
    }
  });
  body.querySelector('#ig-model')?.addEventListener('change', (ev) => {
    ig.draftModel = ev.target.value;
    if (ig.draftModel !== '__custom__') ig.draftCustomModel = '';
    ig.confirmed = false;
    renderSheet();
  });
  body.querySelector('#ig-custom-model')?.addEventListener('input', (ev) => {
    ig.draftCustomModel = ev.target.value;
    ig.confirmed = false;
  });
  body.querySelectorAll('[data-ig-pick-model]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const provAttr = btn.getAttribute('data-ig-pick-provider-model') || '';
      const modelId = btn.getAttribute('data-ig-pick-model') || '';
      if (provAttr) ig.draftProvider = provAttr;
      ig.draftModel = modelId;
      ig.draftCustomModel = '';
      ig.confirmed = false;
      ig.status = `Selected ${ig.draftProvider} · ${modelId}. Save selection or tap Generate image.`;
      ig.statusKind = 'info';
      renderSheet();
    });
  });
  body.querySelector('[data-ig-use-chat]')?.addEventListener('click', () => {
    const chatModel = String(ig.activeChatModel || state.model || '').trim();
    const chatProv = String(ig.activeChatProvider || state.provider || '').trim().toLowerCase();
    if (!chatModel) {
      ig.status = 'No active chat model is currently selected.';
      ig.statusKind = 'warn';
      renderSheet();
      return;
    }
    const matchProv = findMobileImageProvider(chatProv);
    if (matchProv) {
      ig.draftProvider = matchProv.id;
      const allKnown = [...(matchProv.imageModels || []), ...(matchProv.allModels || [])];
      if (allKnown.some((m) => m.id === chatModel)) {
        ig.draftModel = chatModel;
        ig.draftCustomModel = '';
      } else {
        ig.draftModel = '__custom__';
        ig.draftCustomModel = chatModel;
      }
      ig.confirmed = false;
      ig.status = `Prefilled active chat model: ${matchProv.id} · ${chatModel}.`;
      ig.statusKind = 'info';
    } else if (ig.draftProvider && ig.draftProvider !== 'mock') {
      ig.draftModel = '__custom__';
      ig.draftCustomModel = chatModel;
      ig.confirmed = false;
      ig.status = `Prefilled model ID: ${chatModel}.`;
      ig.statusKind = 'info';
    } else {
      ig.status = `Active chat provider "${chatProv || 'unknown'}" is not an image provider. Pick a provider first, then use ${chatModel}.`;
      ig.statusKind = 'warn';
    }
    renderSheet();
  });
  body.querySelector('[data-ig-save]')?.addEventListener('click', () => void saveImageGenSelection());
  body.querySelector('[data-ig-generate]')?.addEventListener('click', () => void runMobileImageGen());
  body.querySelector('[data-ig-open-file]')?.addEventListener('click', () => {
    if (ig.previewPath) {
      closeSheet();
      actions.openFile?.(ig.previewPath);
    }
  });
}

async function saveImageGenSelection() {
  const ig = state.imageGen;
  const provider = String(ig.draftProvider || '').trim();
  const model = currentImageModelValue();
  if (!provider || (provider !== 'mock' && !model)) {
    ig.status = 'Select both a provider and a model before saving.';
    ig.statusKind = 'error';
    renderSheet();
    return;
  }
  try {
    const res = await api('/api/image-config', {
      method: 'POST',
      body: { provider, model: model || 'mock-svg' },
    });
    ig.selectedProvider = res.selected.provider;
    ig.selectedModel = res.selected.model;
    ig.status = `Saved image model: ${res.selected.provider} · ${res.selected.model}`;
    ig.statusKind = 'success';
    toast('Image model saved');
  } catch (err) {
    ig.status = err.message || 'Could not save image model';
    ig.statusKind = 'error';
  }
  if (activeSheet()?.name === 'imagegen') renderSheet();
}

async function runMobileImageGen() {
  const ig = state.imageGen;
  const prompt = String(ig.prompt || '').trim();
  const provider = String(ig.draftProvider || '').trim();
  const model = currentImageModelValue();
  const prov = findMobileImageProvider(provider);
  const verified = isMobileModelVerified(prov, model);
  if (!prompt) {
    ig.status = 'Enter a prompt description first.';
    ig.statusKind = 'error';
    renderSheet();
    return;
  }
  if (!provider || (provider !== 'mock' && !model)) {
    ig.status = 'Select both a provider and a model. Automatic default fallback is disabled.';
    ig.statusKind = 'error';
    renderSheet();
    return;
  }
  if (provider !== 'mock' && !verified && !ig.confirmed) {
    ig.status = `Confirm "${model}" is capable of image generation above, or select a catalog-listed image model.`;
    ig.statusKind = 'warn';
    renderSheet();
    return;
  }
  ig.busy = true;
  ig.status = `Generating with ${provider} · ${model || 'mock-svg'}…`;
  ig.statusKind = 'info';
  ig.previewUrl = '';
  ig.previewPath = '';
  renderSheet();
  try {
    const res = await api('/api/generate-image', {
      method: 'POST',
      body: {
        prompt,
        path: String(ig.path || '').trim() || undefined,
        size: ig.size || '1024x1024',
        style: ig.style || undefined,
        provider,
        model: model || 'mock-svg',
        persist: true,
        confirmed: verified || ig.confirmed,
      },
    });
    const result = res.result || {};
    ig.selectedProvider = provider;
    ig.selectedModel = model || 'mock-svg';
    ig.previewUrl = `${res.fileUrl}${res.fileUrl.includes('?') ? '&' : '?'}t=${Date.now()}`;
    ig.previewPath = result.path || '';
    ig.status = `Generated via ${result.provider}${result.model ? ` · ${result.model}` : ''} (${result.width}x${result.height}, ${result.format}, ${result.sizeBytes} bytes)`;
    ig.statusKind = 'success';
    void refreshFiles({ silent: true });
    toast('Image generated');
  } catch (err) {
    ig.status = err.message || 'Image generation failed';
    ig.statusKind = 'warn';
    if (prov && provider !== 'mock') void refreshMobileImageProvider(provider);
  } finally {
    ig.busy = false;
  }
  if (activeSheet()?.name === 'imagegen') renderSheet();
}

// ------------------------------------------------------- storage & file access

const STORAGE_ASKED_KEY = 'mugil-storage-asked';

function readNativeStorage() {
  try {
    const apiBridge = window.MugilAndroid;
    if (apiBridge && typeof apiBridge.getStorageStatus === 'function') {
      const parsed = JSON.parse(String(apiBridge.getStorageStatus() || '{}'));
      return { ...parsed, nativeAvailable: true };
    }
  } catch {
    // not running inside the Android shell
  }
  return null;
}

export function storageSummary() {
  if (state.storageMode === 'shared') return 'All files access · Documents/Mugil';
  return state.nativeStorage && state.nativeStorage.nativeAvailable
    ? 'Limited access · app storage'
    : 'Limited access · app storage';
}

export async function ensureStorage(force = false) {
  const native = readNativeStorage();
  if (native) state.nativeStorage = native;
  if (state.storageLoaded && !force) return;
  try {
    const res = await api('/api/storage');
    state.storageMode = res.mode === 'shared' ? 'shared' : 'private';
    state.storageBase = res.base || '';
    state.storagePrivateBase = res.privateBase || '';
    state.storageSharedBase = res.sharedBase || (native && native.storageRoot) || '';
    state.storageLoaded = true;
  } catch {
    // keep previous values
  }
}

function storageHtml() {
  const native = state.nativeStorage;
  const nativeAvailable = Boolean(native && native.nativeAvailable);
  const allFiles = Boolean(native && native.allFiles);
  const mode = state.storageMode === 'shared' ? 'shared' : 'private';
  const sharedPath = state.storageSharedBase || (native && native.storageRoot) || 'Documents/Mugil';
  const privatePath = state.storagePrivateBase || (native && native.appStorageRoot) || 'App storage (private)';
  const currentPath = state.workspace || state.storageBase || (mode === 'shared' ? sharedPath : privatePath);
  const pending = Boolean(state.storagePermissionPending);

  return `
    <div class="storage-hero ${mode === 'shared' ? 'shared' : ''}">
      <span class="storage-hero-icon">${icon(mode === 'shared' ? 'shield' : 'lock')}</span>
      <div class="grow">
        <strong>${mode === 'shared' ? 'All files access is on' : 'Limited access is on'}</strong>
        <p>${
          mode === 'shared'
            ? 'Mugil works directly inside Documents/Mugil on your device. Projects are regular folders you can see in the Files app or sync with a PC.'
            : 'Imports use Android’s system file picker and are copied into Mugil’s private app storage. No broad storage permission is needed.'
        }</p>
      </div>
    </div>

    ${
      pending
        ? `<div class="info-note mb-12" style="border-color:color-mix(in srgb,var(--accent) 40%,var(--border))">${icon('info')}<span><strong>Android Settings is open.</strong> Turn on <em>Allow access to manage all files</em> for Mugil, then come back to this screen — we’ll switch to Documents/Mugil automatically.</span></div>`
        : ''
    }

    <div class="section-label">Access level</div>
    <div class="list-card mb-12">
      <div class="list-row" style="align-items:flex-start">
        <span class="list-icon blue">${icon('folder')}</span>
        <span class="list-main" style="white-space:normal">
          <span class="list-title">Limited access <span class="pill ${mode === 'private' ? 'green' : ''}" style="margin-left:4px">${mode === 'private' ? 'Active' : 'Available'}</span></span>
          <span class="list-sub" style="white-space:normal">You pick files with Android’s system picker and Mugil copies them into its private app storage. Great for keeping everything sandboxed.</span>
        </span>
      </div>
      <div class="list-row" style="align-items:flex-start;flex-wrap:wrap;gap:8px">
        <span class="list-icon amber">${icon('shield')}</span>
        <span class="list-main" style="white-space:normal;flex:1 1 190px">
          <span class="list-title">All files access <span class="pill ${mode === 'shared' ? 'green' : allFiles ? 'blue' : ''}" style="margin-left:4px">${mode === 'shared' ? 'Active' : allFiles ? 'Granted' : 'Optional'}</span></span>
          <span class="list-sub" style="white-space:normal">Work directly in <span class="mono">${esc(sharedPath)}</span> and create as many projects as you like.</span>
        </span>
        <span class="row" style="margin-left:45px;flex:0 0 auto">
          ${
            mode === 'shared'
              ? ''
              : allFiles
                ? `<button class="btn soft small" type="button" data-storage-mode="shared">Use device storage</button>`
                : nativeAvailable
                  ? `<button class="btn primary small" type="button" data-storage-request>${icon('shield')} Allow access</button>`
                  : '<span class="text-xs faint">Available in the Android app</span>'
          }
        </span>
      </div>
    </div>

    <div class="section-label">Where projects are saved</div>
    <div class="segmented mb-12" role="group" aria-label="Storage location">
      <button type="button" class="${mode === 'private' ? 'active' : ''}" data-storage-mode="private">App storage</button>
      <button type="button" class="${mode === 'shared' ? 'active' : ''}" data-storage-mode="shared">Device storage</button>
    </div>
    <div class="card card-pad mb-12">
      <div class="row between mb-8">
        <small class="section-label" style="margin:0">Working directory</small>
        <button class="btn ghost small" type="button" data-copy-path="${esc(currentPath)}">${icon('copy')} Copy path</button>
      </div>
      <div class="workdir-path mono">${esc(currentPath)}</div>
      <div class="field-hint mt-8">${
        mode === 'shared'
          ? `Projects are created inside ${esc(sharedPath)}. Other apps and your PC can open the same folders.`
          : `Projects are created inside Mugil’s private app storage${privatePath ? ` (${esc(privatePath)})` : ''}. Only Mugil can open these folders.`
      }</div>
    </div>
    <div class="info-note">${icon('info')}<span>${
      allFiles || !nativeAvailable
        ? 'Switching storage opens the “default” project in the new location. Existing projects stay where they are — switch location again to see them.'
        : 'All files access is a special Android permission. You can grant or revoke it any time in Android Settings → Special app access → All files access → Mugil.'
    }</span></div>
  `;
}

function bindStorage() {
  const body = sheetBody();
  if (!body) return;
  body.querySelectorAll('[data-storage-request]').forEach((btn) => {
    btn.addEventListener('click', () => void requestAllFilesAccess());
  });
  body.querySelectorAll('[data-storage-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-storage-mode');
      if (mode === 'shared' && !(state.nativeStorage && state.nativeStorage.allFiles)) {
        void requestAllFilesAccess();
        return;
      }
      void changeStorageMode(mode);
    });
  });
  body.querySelectorAll('[data-copy-path]').forEach((btn) => {
    btn.addEventListener('click', () => copyText(btn.getAttribute('data-copy-path') || '', 'Path copied'));
  });
}

export async function requestAllFilesAccess() {
  await ensureStorage(true);
  const native = state.nativeStorage;
  if (!native || !native.nativeAvailable || !window.MugilAndroid) {
    toast('All files access is available in the Android app', 'err');
    return;
  }
  try {
    window.MugilAndroid.requestAllFilesAccess();
    state.storagePermissionPending = true;
    toast('Turn on All files access for Mugil, then come back');
    if (activeSheet()?.name === 'storage') renderSheet();
  } catch {
    toast('Could not open Android settings', 'err');
  }
}

async function changeStorageMode(mode) {
  const target = mode === 'shared' ? 'shared' : 'private';
  if (target === state.storageMode) return;
  try {
    const res = await api('/api/storage/mode', { method: 'POST', body: { mode: target } });
    state.storageMode = res.mode === 'shared' ? 'shared' : 'private';
    if (res.base) {
      state.storageBase = res.base;
      state.workspacesBase = res.base;
    }
    if (res.root) {
      state.workspace = res.root;
      state.workspacePath = res.root;
    }
    state.turns = [];
    state.live = null;
    state.busy = false;
    state.diffs = [];
    state.diffsLoaded = false;
    state.filesView = { ...state.filesView, folder: '', query: '', file: null };
    state.panel.view = 'list';
    updateHeader();
    actions.renderChat?.();
    await Promise.all([refreshFiles({ silent: true }), refreshDiffs({ silent: true })]);
    if (activeSheet()?.name === 'storage' || activeSheet()?.name === 'workspaces') renderSheet();
    toast(
      target === 'shared'
        ? 'All files access on — projects now save in Documents/Mugil'
        : 'Using limited access and private app storage',
    );
  } catch (err) {
    toast(err.message || 'Could not change storage', 'err');
    if (activeSheet()?.name === 'storage') renderSheet();
  }
}

export async function handleStorageVisibility() {
  if (!state.storagePermissionPending) return;
  const native = readNativeStorage();
  if (native) state.nativeStorage = native;
  state.storagePermissionPending = false;
  if (native && native.allFiles) {
    await changeStorageMode('shared');
  } else {
    if (activeSheet()?.name === 'storage') renderSheet();
    toast('Still on limited access — you can allow it any time');
  }
}

export async function promptStorageOnce() {
  if (!state.nativeStorage) await ensureStorage(true);
  const native = state.nativeStorage;
  if (!native || !native.nativeAvailable) return;
  if (state.storageMode === 'shared') return;
  let asked = false;
  try {
    asked = localStorage.getItem(STORAGE_ASKED_KEY) === '1';
  } catch {
    asked = false;
  }
  if (asked) return;
  try {
    localStorage.setItem(STORAGE_ASKED_KEY, '1');
  } catch {
    // ignore
  }
  openSheet('storage');
}

// ---------------------------------------------------------------- projects

export async function ensureWorkspaces() {
  if (state.workspacesLoading) return;
  state.workspacesLoading = true;
  try {
    const res = await api('/api/workspaces');
    state.workspaces = Array.isArray(res.workspaces) ? res.workspaces : [];
    state.workspacesBase = res.base || '';
    state.workspace = res.current || state.workspace;
    if (res.mode === 'shared' || res.mode === 'private') state.storageMode = res.mode;
    if (res.privateBase) state.storagePrivateBase = res.privateBase;
    if (res.sharedBase) state.storageSharedBase = res.sharedBase;
  } catch (err) {
    toast(err.message || 'Could not load projects', 'err');
  } finally {
    state.workspacesLoading = false;
  }
}

function workspacesHtml() {
  if (state.workspacesLoading && state.workspaces.length === 0) {
    return '<div class="empty-note"><span class="spinner"></span><br />Loading projects…</div>';
  }
  const current = state.workspacePath || state.workspace;
  const shared = state.storageMode === 'shared';
  const shortCurrent = formatShortPath(current) || current || 'Loading…';
  return `
    <div class="workdir-card ${state.chatOnly ? 'chat-mode' : ''}">
      <span class="list-icon ${state.chatOnly ? 'blue' : 'amber'}" style="width:38px;height:38px">${icon(state.chatOnly ? 'message' : 'folder')}</span>
      <div class="workdir-main">
        <small>${state.chatOnly ? 'Active mode' : 'Active project'}</small>
        <code title="${esc(current)}">${state.chatOnly ? 'No project · General chat' : esc(baseName(current) || shortCurrent)}</code>
        <span class="workdir-meta">${
          state.chatOnly
            ? 'Files and project tools stay off'
            : esc(shortCurrent)
        }</span>
      </div>
      ${
        state.chatOnly
          ? ''
          : `<button class="icon-btn" type="button" data-copy-path="${esc(current || '')}" aria-label="Copy working directory">${icon('copy')}</button>`
      }
    </div>

    <div class="ws-actions-grid">
      <button class="ws-action-btn primary" type="button" data-ws-new>
        ${icon('folderPlus')}
        <span>New project</span>
      </button>
      <button class="ws-action-btn" type="button" data-ws-browse>
        ${icon('search')}
        <span>Browse folders</span>
      </button>
      <button class="ws-action-btn ${state.chatOnly ? 'active' : ''}" type="button" data-ws-chat-mode>
        ${icon('message')}
        <span>${state.chatOnly ? 'In chat mode' : 'Chat only'}</span>
      </button>
    </div>

    <div class="row between mb-8">
      <span class="section-label" style="margin:0">Recent projects${state.workspaces.length ? ` (${state.workspaces.length})` : ''}</span>
      <button class="btn ghost small" type="button" data-ws-storage>${icon(shared ? 'shield' : 'lock')} ${shared ? 'Device storage' : 'App storage'}</button>
    </div>

    ${
      state.workspaces.length === 0
        ? `<div class="empty-note" style="padding:18px 12px"><strong>No projects yet</strong><br />Tap <b>New project</b> or <b>Browse folders</b> above to get started.</div>`
        : state.workspaces
            .map((ws) => {
              const isCurrent = !state.chatOnly && (ws.current || ws.path === current);
              const initial = (ws.name || '?').replace(/^[^a-zA-Z0-9]+/, '').slice(0, 1) || 'P';
              return `<div class="ws-card ${isCurrent ? 'current' : ''}">
                <span class="ws-avatar">${esc(initial)}</span>
                <button class="ws-main" type="button" data-ws-switch="${esc(ws.path)}" style="text-align:left;background:none;border:0;padding:0;color:inherit">
                  <span class="ws-name">${esc(ws.name)}</span>
                  <span class="ws-meta">${ws.files} file${ws.files === 1 ? '' : 's'}${ws.updatedAt ? ` · ${esc(timeAgo(ws.updatedAt))}` : ''}${isCurrent ? ' · open' : ''}</span>
                </button>
                ${
                  isCurrent
                    ? `<span class="pill accent">Open</span>`
                    : `<button class="icon-btn" type="button" data-ws-more="${esc(ws.name)}" data-ws-path="${esc(ws.path)}" aria-label="Actions for ${esc(ws.name)}">${icon('more')}</button>`
                }
              </div>`;
            })
            .join('')
    }
    <div class="field-hint mt-12">Saved in ${shared ? 'Documents/Mugil on your device' : 'private app storage'}. Chat history, files and skills stay separate per project — and <b>Chat only</b> keeps its own separate thread.</div>
  `;
}

function bindWorkspaces() {
  const body = sheetBody();
  if (!body) return;
  body.querySelectorAll('[data-copy-path]').forEach((btn) => {
    btn.addEventListener('click', () => copyText(btn.getAttribute('data-copy-path') || '', 'Path copied'));
  });
  body.querySelector('[data-ws-storage]')?.addEventListener('click', () => openSheet('storage'));
  body.querySelector('[data-ws-new]')?.addEventListener('click', () => {
    state.newProject = {
      name: '',
      parent: state.storageBase || state.workspacesBase || state.workspace || '',
      creating: false,
      error: '',
    };
    openSheet('new-project');
  });
  body.querySelector('[data-ws-browse]')?.addEventListener('click', () => {
    state.folderPicker = {
      ...state.folderPicker,
      mode: 'open',
      current: state.workspace || state.storageBase || '',
    };
    openSheet('folder-picker', { path: state.folderPicker.current });
  });
  body.querySelector('[data-ws-chat-mode]')?.addEventListener('click', () => {
    void setChatOnlyMode(!state.chatOnly);
  });
  body.querySelectorAll('[data-ws-switch]').forEach((btn) => {
    btn.addEventListener('click', () => void switchWorkspace(btn.getAttribute('data-ws-switch')));
  });
  body.querySelectorAll('[data-ws-more]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const name = btn.getAttribute('data-ws-more') || '';
      const wsPath = btn.getAttribute('data-ws-path') || '';
      openWorkspaceActions(name, wsPath);
    });
  });
}

function openWorkspaceActions(name, wsPath) {
  openModal(
    `<h3>${esc(name)}</h3>
     <p class="mono text-xs" style="word-break:break-all">${esc(formatShortPath(wsPath) || wsPath)}</p>
     <div class="list-card mb-12">
       <button class="list-row" type="button" data-wsa="open"><span class="list-icon amber">${icon('folder')}</span><span class="list-main"><span class="list-title">Open project</span></span></button>
       <button class="list-row" type="button" data-wsa="copy"><span class="list-icon gray">${icon('copy')}</span><span class="list-main"><span class="list-title">Copy full path</span></span></button>
       <button class="list-row" type="button" data-wsa="delete"><span class="list-icon" style="background:var(--red-soft);color:var(--red)">${icon('trash')}</span><span class="list-main"><span class="list-title" style="color:var(--red)">Delete project</span></span></button>
     </div>
     <div class="modal-actions"><button class="btn ghost" type="button" data-wsa="cancel">Cancel</button></div>`,
    {
      onMount(card) {
        card.querySelectorAll('[data-wsa]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const act = btn.getAttribute('data-wsa');
            closeModal();
            if (act === 'open') void switchWorkspace(wsPath);
            else if (act === 'copy') copyText(wsPath, 'Path copied');
            else if (act === 'delete') void deleteWorkspace(name);
          });
        });
      },
    },
  );
}

// --------------------------------------------------------- in-app folder picker

async function loadFolderPicker(targetPath) {
  state.folderPicker.loading = true;
  state.folderPicker.error = '';
  state.folderPicker.permissionDenied = false;
  if (activeSheet()?.name === 'folder-picker') renderSheet();
  try {
    const query = targetPath ? `?path=${encodeURIComponent(targetPath)}` : '';
    const res = await fetch(`/api/fs/browse${query}`, {
      headers: state.authToken ? { 'X-Mugil-Token': state.authToken } : {},
    });
    const data = await res.json().catch(() => ({}));
    state.folderPicker.current = data.current || targetPath || '';
    state.folderPicker.parent = data.parent || null;
    state.folderPicker.dirs = Array.isArray(data.dirs) ? data.dirs : [];
    state.folderPicker.shortcuts = Array.isArray(data.shortcuts) ? data.shortcuts : [];
    state.folderPicker.permissionDenied = Boolean(data.permissionDenied || res.status === 403);
    state.folderPicker.error = res.ok ? '' : data.error || 'Could not open folder';
  } catch {
    state.folderPicker.error = 'Could not read folders right now';
  } finally {
    state.folderPicker.loading = false;
    if (activeSheet()?.name === 'folder-picker') renderSheet();
  }
}

function folderPickerHtml() {
  const fp = state.folderPicker;
  const isParent = fp.mode === 'parent';
  const shortPath = formatShortPath(fp.current) || fp.current || 'Select a folder';
  const shortcutsHtml = fp.shortcuts.length
    ? `<div class="fp-shortcuts">${fp.shortcuts
        .map(
          (s) =>
            `<button class="chip ${s.path === fp.current ? 'active' : ''}" type="button" data-fp-nav="${esc(s.path)}">${esc(s.label)}</button>`,
        )
        .join('')}</div>`
    : '';
  let listHtml = '';
  if (fp.loading) {
    listHtml = '<div class="empty-note"><span class="spinner"></span><br />Loading folders…</div>';
  } else if (fp.permissionDenied) {
    listHtml = `<div class="empty-note" style="padding:20px 14px">
      <strong>Access needed</strong><br />
      <span>Android blocked access to this folder. Enable All files access to browse device folders.</span>
      <div class="mt-12"><button class="btn primary small" type="button" data-fp-allow>${icon('shield')} Allow access</button></div>
    </div>`;
  } else if (fp.error) {
    listHtml = `<div class="empty-note"><strong>Could not load folder</strong><br /><span>${esc(fp.error)}</span></div>`;
  } else if (fp.dirs.length === 0) {
    listHtml = '<div class="empty-note"><strong>No subfolders here</strong><br />You can use this folder directly, or tap <b>+</b> above to create a new subfolder.</div>';
  } else {
    listHtml = fp.dirs
      .map(
        (d) => `<button class="fp-row" type="button" data-fp-nav="${esc(d.path)}">
          <span class="list-icon amber">${icon('folder')}</span>
          <span class="fp-row-name">${esc(d.name)}</span>
          ${icon('chevronRight', 'list-chevron')}
        </button>`,
      )
      .join('');
  }
  return `
    <div class="fp-shell">
      <div class="fp-top">
        ${shortcutsHtml}
        <div class="fp-pathbar">
          <button class="icon-btn" type="button" data-fp-up ${fp.parent ? '' : 'disabled'} aria-label="Parent folder">${icon('arrowUp')}</button>
          <span class="fp-path mono" title="${esc(fp.current)}">${esc(shortPath)}</span>
        </div>
      </div>
      <div class="fp-list">${listHtml}</div>
      <div class="sheet-sticky-footer">
        <div class="fp-footer-path">
          <small>${isParent ? 'Save new project inside' : 'Selected folder'}</small>
          <span class="mono">${esc(shortPath)}</span>
        </div>
        <button class="btn primary" type="button" data-fp-select ${fp.current && !fp.permissionDenied ? '' : 'disabled'}>
          ${isParent ? 'Use this location' : 'Open folder'}
        </button>
      </div>
    </div>
  `;
}

function bindFolderPicker() {
  const body = sheetBody();
  if (!body) return;
  body.querySelectorAll('[data-fp-nav]').forEach((btn) => {
    btn.addEventListener('click', () => void loadFolderPicker(btn.getAttribute('data-fp-nav')));
  });
  body.querySelector('[data-fp-up]')?.addEventListener('click', () => {
    if (state.folderPicker.parent) void loadFolderPicker(state.folderPicker.parent);
  });
  body.querySelector('[data-fp-allow]')?.addEventListener('click', () => {
    void requestAllFilesAccess();
  });
  body.querySelector('[data-fp-select]')?.addEventListener('click', () => {
    const chosen = state.folderPicker.current;
    if (!chosen) return;
    if (state.folderPicker.mode === 'parent') {
      state.newProject.parent = chosen;
      backSheet();
      if (activeSheet()?.name === 'new-project') renderSheet();
    } else {
      void switchWorkspace(chosen);
    }
  });
}

async function createFolderInPicker() {
  const base = state.folderPicker.current;
  if (!base) return;
  const raw = await promptDialog({
    title: 'New folder',
    message: `Inside ${formatShortPath(base) || base}`,
    placeholder: 'my-folder',
    confirmLabel: 'Create',
  });
  const slug = slugProjectName(raw);
  if (!slug) return;
  const sep = base.includes('\\') && !base.includes('/') ? '\\' : '/';
  const target = `${base.replace(/[\\/]+$/, '')}${sep}${slug}`;
  try {
    const res = await api('/api/workspace/create', { method: 'POST', body: { path: target } });
    toast(`Created ${slug}`);
    await loadFolderPicker(res.root || target);
  } catch (err) {
    toast(err.message || 'Could not create folder', 'err');
  }
}

// ------------------------------------------------------------- new project sheet

function newProjectHtml() {
  const np = state.newProject;
  const parent = np.parent || state.storageBase || state.workspacesBase || state.workspace || '';
  const slug = slugProjectName(np.name);
  const shortParent = formatShortPath(parent) || parent || 'App storage';
  return `
    <div class="card card-pad mb-12">
      <label class="section-label" for="np-name-input" style="margin:0 0 6px;display:block">Project name</label>
      <input id="np-name-input" class="modal-input" style="margin-bottom:6px" type="text" placeholder="my-app" maxlength="48" value="${esc(np.name)}" autocomplete="off" autocapitalize="off" spellcheck="false" />
      <div id="np-slug-hint" class="field-hint">${slug ? `Folder name: <span class="mono">${esc(slug)}</span>` : 'Letters, numbers, dashes and dots.'}</div>
    </div>

    <div class="section-label">Save location</div>
    <div class="list-card mb-12">
      <div class="list-row" style="align-items:center">
        <span class="list-icon amber">${icon('folder')}</span>
        <span class="list-main">
          <span class="list-title">${esc(shortParent)}</span>
          <span class="list-sub mono">${esc(parent)}</span>
        </span>
        <button class="btn soft small" type="button" data-np-change-parent>Change</button>
      </div>
    </div>

    <div class="new-project-preview mb-12">
      <small>Will create</small>
      <span id="np-dest-preview" class="mono">${esc(shortParent)}/${esc(slug || 'my-app')}</span>
    </div>

    ${np.error ? `<div class="info-note mb-12" style="color:var(--red);border-color:var(--red)">${icon('alert')}<span>${esc(np.error)}</span></div>` : ''}

    <button class="btn primary" style="width:100%;height:46px" type="button" data-np-create ${slug && !np.creating ? '' : 'disabled'}>
      ${np.creating ? 'Creating…' : 'Create & open project'}
    </button>
  `;
}

function bindNewProject() {
  const body = sheetBody();
  if (!body) return;
  const input = body.querySelector('#np-name-input');
  const slugHint = body.querySelector('#np-slug-hint');
  const destPreview = body.querySelector('#np-dest-preview');
  const createBtn = body.querySelector('[data-np-create]');
  const parent = state.newProject.parent || state.storageBase || state.workspacesBase || state.workspace || '';
  const shortParent = formatShortPath(parent) || parent || 'App storage';

  const updatePreview = () => {
    const val = input ? input.value : '';
    state.newProject.name = val;
    const slug = slugProjectName(val);
    if (slugHint) {
      slugHint.innerHTML = slug
        ? `Folder name: <span class="mono">${esc(slug)}</span>`
        : 'Letters, numbers, dashes and dots.';
    }
    if (destPreview) destPreview.textContent = `${shortParent}/${slug || 'my-app'}`;
    if (createBtn) createBtn.disabled = !slug || state.newProject.creating;
  };
  input?.addEventListener('input', updatePreview);
  input?.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      void submitNewProject();
    }
  });
  body.querySelector('[data-np-change-parent]')?.addEventListener('click', () => {
    state.folderPicker = {
      ...state.folderPicker,
      mode: 'parent',
      current: parent,
    };
    openSheet('folder-picker', { path: parent });
  });
  createBtn?.addEventListener('click', () => void submitNewProject());
  setTimeout(() => input?.focus(), 60);
}

async function submitNewProject() {
  const slug = slugProjectName(state.newProject.name);
  if (!slug) {
    toast('Give your project a name', 'err');
    return;
  }
  const parent = state.newProject.parent || state.storageBase || state.workspacesBase || '';
  const managedBase = state.storageBase || state.workspacesBase || '';
  const sameAsManaged =
    !parent || (managedBase && parent.replace(/\\/g, '/').replace(/\/+$/, '') === managedBase.replace(/\\/g, '/').replace(/\/+$/, ''));
  state.newProject.creating = true;
  state.newProject.error = '';
  if (activeSheet()?.name === 'new-project') renderSheet();
  try {
    let res;
    if (sameAsManaged) {
      res = await api('/api/workspaces/create', { method: 'POST', body: { name: slug } });
    } else {
      const sep = parent.includes('\\') && !parent.includes('/') ? '\\' : '/';
      const fullPath = `${parent.replace(/[\\/]+$/, '')}${sep}${slug}`;
      res = await api('/api/workspace', { method: 'POST', body: { path: fullPath, create: true } });
    }
    state.chatOnly = false;
    state.workspace = res.root;
    state.workspacePath = res.root;
    state.turns = [];
    state.live = null;
    state.diffs = [];
    state.diffsLoaded = false;
    state.filesView = { ...state.filesView, folder: '', query: '', file: null };
    state.panel.view = 'list';
    state.newProject.creating = false;
    closeSheet();
    updateHeader();
    actions.renderChat?.();
    await Promise.all([refreshFiles(), refreshDiffs({ silent: true })]);
    toast(`Created ${res.name || slug}`);
  } catch (err) {
    state.newProject.creating = false;
    state.newProject.error = err.message || 'Could not create project';
    if (activeSheet()?.name === 'new-project') renderSheet();
  }
}

async function setChatOnlyMode(enabled) {
  const next = Boolean(enabled);
  try {
    const res = await api('/api/chat-mode', { method: 'POST', body: { enabled: next } });
    state.chatOnly = next;
    state.turns = Array.isArray(res.turns) ? res.turns : [];
    state.live = null;
    state.diffs = [];
    state.diffsLoaded = false;
    if (next && state.panel.open) actions.closePanel?.();
    closeSheet();
    updateHeader();
    actions.renderChat?.();
    if (!next) await Promise.all([refreshFiles({ silent: true }), refreshDiffs({ silent: true })]);
    toast(next ? 'No-project chat mode on' : `Opened ${baseName(state.workspace)}`);
  } catch (err) {
    toast(err.message || 'Could not switch chat mode', 'err');
  }
}

async function switchWorkspace(path) {
  if (!path) return;
  try {
    const res = await api('/api/workspace', { method: 'POST', body: { path } });
    state.chatOnly = false;
    state.workspace = res.root || path;
    state.workspacePath = res.root || path;
    state.turns = [];
    state.live = null;
    state.diffs = [];
    state.diffsLoaded = false;
    state.filesView = { ...state.filesView, folder: '', query: '', file: null };
    state.panel.view = 'list';
    closeSheet();
    updateHeader();
    actions.renderChat?.();
    await Promise.all([refreshFiles(), refreshDiffs({ silent: true })]);
    toast(`Switched to ${baseName(state.workspace)}`);
  } catch (err) {
    toast(err.message || 'Could not switch project', 'err');
  }
}

async function deleteWorkspace(name) {
  const ok = await confirmDialog({
    title: `Delete “${name}”?`,
    message: 'All files in this project will be permanently removed from this phone.',
    confirmLabel: 'Delete project',
    danger: true,
  });
  if (!ok) return;
  try {
    await api('/api/workspaces/delete', { method: 'POST', body: { name } });
    toast('Project deleted');
    await ensureWorkspaces();
    renderSheet();
  } catch (err) {
    toast(err.message || 'Could not delete project', 'err');
  }
}

// -------------------------------------------------------------------- about

function aboutHtml() {
  return `
    <div class="center" style="padding:10px 0 6px">
      <div class="empty-mark" style="margin:0 auto 12px;width:64px;height:64px">${markSvg()}</div>
      <h3 style="margin:0;font-size:21px;letter-spacing:-0.02em">Mugil for Android</h3>
      <div class="text-sm muted" style="margin-top:3px">Version ${esc(state.version || '0.11.1')} · standalone, local-first</div>
    </div>
    <div class="info-note mb-12">${icon('shield')}<span><strong>Your phone, your keys, your files.</strong> The agent, token pipeline and project storage all run on this device. API keys and chats never pass through a Mugil server.</span></div>
    <button class="gh-card" type="button" data-open-github="${GITHUB_URL}">
      <span class="list-icon gray">${icon('github')}</span>
      <span class="list-main"><span class="list-title">Mugil on GitHub</span><span class="list-sub">github.com/auarunkumar1/mugil-ide</span></span>
      ${icon('external', 'list-chevron')}
    </button>
    <div class="row wrap mb-12">
      <button class="btn soft small" type="button" data-open-github="${GITHUB_RELEASES_URL}">${icon('package')} Releases</button>
      <button class="btn ghost small" type="button" data-open-github="${GITHUB_ISSUES_URL}">${icon('message')} Report an issue</button>
    </div>
    <div class="list-card mb-12">
      <div class="list-row"><span class="list-icon green">${icon('check')}</span><span class="list-main"><span class="list-title">Chat + coding agent</span><span class="list-sub">Reads, writes, edits and organises project files</span></span></div>
      <div class="list-row"><span class="list-icon green">${icon('check')}</span><span class="list-main"><span class="list-title">Files, diffs & skills</span><span class="list-sub">Import with Android’s picker, review changes, install skills</span></span></div>
      <div class="list-row"><span class="list-icon green">${icon('check')}</span><span class="list-main"><span class="list-title">Token counter & ledger</span><span class="list-sub">Live usage, cache hits, savings and context checkpoints</span></span></div>
    </div>
    <div class="section-label">Not included on the phone</div>
    <div class="card card-pad text-sm muted">Shell commands, desktop browser automation, stdio MCP servers and on-device llama.cpp need a desktop OS, so they are hidden from the agent in the mobile profile. Everything else runs here.</div>
    <div class="section-label">Sync & source</div>
    <div class="card card-pad text-sm muted">This release is standalone. Projects are plain files — in private app storage or Documents/Mugil — ready for Git sync to your PC in a future update. The source code is open on GitHub.</div>
    <div class="text-xs faint center mt-16">Built on Mugil IDE · MIT licensed</div>
  `;
}

function bindAbout() {
  const body = sheetBody();
  if (!body) return;
  body.querySelectorAll('[data-open-github]').forEach((btn) => {
    btn.addEventListener('click', () => openExternal(btn.getAttribute('data-open-github') || GITHUB_URL));
  });
}

// ------------------------------------------------- approval / question prompts

export function showApprovalPrompt(frame) {
  state.pendingPrompts.push({ kind: 'approval', ...frame });
  renderPromptModal();
}

export function showQuestionPrompt(frame) {
  state.pendingPrompts.push({ kind: 'question', ...frame });
  renderPromptModal();
}

export function dismissPrompts() {
  state.pendingPrompts = [];
  const card = $('#modal');
  if (card && card.dataset.prompt === '1') closeModal(null);
}

function renderPromptModal() {
  const next = state.pendingPrompts[0];
  if (!next) {
    if ($('#modal') && $('#modal').dataset.prompt === '1') closeModal(null);
    return;
  }
  const card = $('#modal');
  const bd = $('#modal-backdrop');
  if (!card || !bd) return;
  card.dataset.prompt = '1';
  bd.hidden = false;
  if (next.kind === 'approval') {
    card.innerHTML = `
      <h3>Allow ${esc(prettyToolName(next.tool))}?</h3>
      <p>Mugil wants to use <strong>${esc(prettyToolName(next.tool))}</strong> in this project. Review the arguments before allowing it.</p>
      <pre class="modal-args">${esc(String(next.args || '').slice(0, 4000))}</pre>
      <div class="modal-actions">
        <button class="btn ghost" type="button" data-prompt-deny>Deny</button>
        <button class="btn primary" type="button" data-prompt-allow>Allow once</button>
      </div>`;
    card.querySelector('[data-prompt-deny]').addEventListener('click', () => answerPrompt(false));
    card.querySelector('[data-prompt-allow]').addEventListener('click', () => answerPrompt(true));
  } else {
    card.innerHTML = `
      <h3>${esc(next.header || 'Mugil has a question')}</h3>
      <p>${esc(next.question || '')}</p>
      <div class="list-card mb-12">
        ${(next.options || [])
          .map(
            (opt, i) =>
              `<button class="list-row" type="button" data-question-option="${i}"><span class="list-main"><span class="list-title" style="white-space:normal">${esc(opt)}</span></span>${icon('chevronRight', 'list-chevron')}</button>`,
          )
          .join('')}
      </div>
      <div class="modal-actions"><button class="btn ghost" type="button" data-question-dismiss>Dismiss</button></div>`;
    card.querySelectorAll('[data-question-option]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-question-option'));
        answerQuestion((next.options || [])[idx] || '');
      });
    });
    card.querySelector('[data-question-dismiss]').addEventListener('click', () =>
      answerQuestion('(dismissed — no answer provided)'),
    );
  }
}

function answerPrompt(granted) {
  const next = state.pendingPrompts.shift();
  if (next) wsSend({ type: 'approval_answer', id: next.id, granted });
  renderPromptModal();
}

function answerQuestion(answer) {
  const next = state.pendingPrompts.shift();
  if (next) wsSend({ type: 'question_answer', id: next.id, answer });
  renderPromptModal();
}

export function nextPrompt() {
  renderPromptModal();
}
