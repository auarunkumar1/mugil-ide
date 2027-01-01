// Chat transcript, live agent event rendering and the prompt composer.

import {
  $,
  actions,
  api,
  baseName,
  compactModelName,
  debounce,
  enhanceMarkdown,
  esc,
  fileToBase64,
  fmtInt,
  fmtTokens,
  formatShortPath,
  GITHUB_URL,
  icon,
  markSvg,
  openExternal,
  prettyToolName,
  renderMarkdown,
  state,
  toast,
  toolIconName,
  wsSend,
} from './core.js';

const isCoarsePointer = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

export function modelIsChosen() {
  if (!state.model || state.model === 'No model') return false;
  if (state.models.length > 0) return state.models.some((m) => m && m.id === state.model);
  return true;
}

function activeContextWindow() {
  const current = state.model;
  const match = state.models.find((m) => m && m.id === current);
  const fromModel = match && (match.contextWindow || match.context_length || match.contextLength);
  return Number(fromModel) > 0 ? Number(fromModel) : 128000;
}

export function updateTokenUI() {
  const total = Number(state.stats.totalTokens) || 0;
  const totalEl = $('#token-total');
  if (totalEl) totalEl.textContent = fmtTokens(total);
  const promptTokens = Number(state.lastUsage && state.lastUsage.promptTokens) || 0;
  const contextWindow = activeContextWindow();
  const ratio = Math.max(0, Math.min(1, promptTokens / contextWindow));
  const ring = $('#token-ring-fill');
  const circumference = 94.25;
  if (ring) ring.style.strokeDashoffset = String(circumference * (1 - ratio));
  const pill = $('#token-btn');
  if (pill) {
    pill.classList.toggle('warn', ratio >= 0.7 && ratio < 0.9);
    pill.classList.toggle('danger', ratio >= 0.9);
    pill.setAttribute(
      'aria-label',
      `Token usage: ${fmtInt(total)} tokens used. Last request context ${fmtInt(promptTokens)} of ${fmtInt(contextWindow)} tokens.`,
    );
  }
}

export function updateHeader() {
  const wsLabel = $('#workspace-label');
  const wsName = $('#workspace-name');
  const wsBtn = $('#workspace-btn');
  if (state.chatOnly) {
    if (wsLabel) wsLabel.textContent = 'Chat mode';
    if (wsName) wsName.textContent = 'No project';
    if (wsBtn) {
      wsBtn.classList.add('chat-mode');
      wsBtn.title = 'No-project chat mode — tap to open a project';
      wsBtn.setAttribute('aria-label', 'No-project chat mode. Tap to open a project folder.');
    }
  } else {
    if (wsLabel) wsLabel.textContent = 'Project';
    if (wsName) wsName.textContent = baseName(state.workspace) || 'workspace';
    if (wsBtn) {
      wsBtn.classList.remove('chat-mode');
      const fullPath = state.workspace || 'Loading working directory';
      wsBtn.title = `Working directory: ${fullPath}`;
      wsBtn.setAttribute('aria-label', `Working directory: ${fullPath}. Tap to switch or create a project.`);
    }
  }
  const railFiles = $('#rail-files');
  const railDiff = $('#rail-diff');
  const railOpenProject = $('#rail-open-project');
  if (railFiles) railFiles.hidden = Boolean(state.chatOnly);
  if (railDiff) railDiff.hidden = Boolean(state.chatOnly);
  if (railOpenProject) railOpenProject.hidden = !state.chatOnly;
  const input = $('#composer-input');
  if (input) {
    input.placeholder = state.chatOnly
      ? 'Ask Mugil anything…'
      : 'Ask Mugil to build, fix, or explain…';
  }
  const modelEl = $('#model-name');
  if (modelEl) modelEl.textContent = state.model ? compactModelName(state.model) : 'Choose a model';
  const dot = $('#model-dot');
  if (dot) {
    dot.className = 'status-dot';
    if (state.busy) dot.classList.add('busy');
    else if (state.model) dot.classList.add(state.isLocal ? 'local' : 'online');
  }
  const badge = $('#rail-diff-count');
  if (badge) {
    const count = state.diffs.length;
    badge.textContent = String(count);
    badge.hidden = count === 0;
    const rail = $('#rail-diff');
    if (rail) rail.classList.toggle('has-changes', count > 0);
  }
  updateTokenUI();
}

function toolCardHtml(tool, index = 0, live = false) {
  const status = tool.ok === null || tool.ok === undefined ? 'pending' : tool.ok ? 'ok' : 'err';
  const argsText = tool.summary || summarizeArgs(tool.args);
  const body =
    tool.result ||
    (status === 'pending' ? 'Running…' : status === 'ok' ? 'Completed' : 'Failed');
  const openAttr = live && status === 'err' ? ' open' : '';
  return `<details class="tool-card ${status}" data-tool-index="${index}"${openAttr}>
    <summary>
      <span class="tool-icon">${icon(toolIconName(tool.name))}</span>
      <span class="tool-name">${esc(prettyToolName(tool.name))}</span>
      <span class="tool-args">${esc(argsText)}</span>
    </summary>
    <pre class="tool-body">${esc(String(body).slice(0, 12000))}</pre>
  </details>`;
}

function summarizeArgs(args) {
  if (!args || typeof args !== 'object') return '';
  if (args.path) return String(args.path);
  if (args.query) return String(args.query);
  if (args.command) return String(args.command);
  if (args.description) return String(args.description);
  const keys = Object.keys(args);
  if (keys.length === 0) return '';
  return `${keys[0]}: ${String(args[keys[0]]).slice(0, 60)}`;
}

function normalizeTools(turn) {
  const list = Array.isArray(turn.toolsCalled) ? turn.toolsCalled : [];
  return list.map((t) => ({
    name: t.name || 'tool',
    args: t.args || {},
    summary: summarizeArgs(t.args || {}),
    ok: typeof t.ok === 'boolean' ? t.ok : null,
    result: t.result || '',
  }));
}

function assistantHeadHtml(label = 'Mugil') {
  return `<div class="assistant-head"><span class="assistant-avatar">${markSvg()}</span><span>${esc(label)}</span></div>`;
}

function turnEl(turn) {
  const root = document.createElement('article');
  root.className = 'turn';
  root.dataset.turnId = String(turn.id ?? '');
  const user = document.createElement('div');
  user.className = 'msg-user';
  user.textContent = String(turn.prompt || '');
  root.appendChild(user);

  const assistant = document.createElement('div');
  assistant.className = 'assistant';
  assistant.innerHTML = assistantHeadHtml(turn.model ? `Mugil · ${compactModelName(turn.model)}` : 'Mugil');
  const tools = normalizeTools(turn);
  if (tools.length > 0) {
    const wrap = document.createElement('div');
    wrap.className = 'assistant-tools';
    wrap.style.display = 'flex';
    wrap.style.flexDirection = 'column';
    wrap.style.gap = '6px';
    wrap.innerHTML = tools.map((t, i) => toolCardHtml(t, i, false)).join('');
    assistant.appendChild(wrap);
  }
  const body = document.createElement('div');
  body.className = 'md-body';
  const response = String(turn.response || '').replace(
    /^\s*REVIEW_VERDICT\s*:\s*(PASS|CHANGES[_ ]REQUIRED)\s*$/gim,
    '',
  );
  body.innerHTML = renderMarkdown(response.trim());
  enhanceMarkdown(body);
  assistant.appendChild(body);

  const files = Array.isArray(turn.filesModified) ? Array.from(new Set(turn.filesModified)) : [];
  if (files.length > 0) {
    const row = document.createElement('div');
    row.className = 'files-touched';
    for (const file of files) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'file-chip';
      chip.innerHTML = `${icon('fileCode')}<span>${esc(String(file))}</span>`;
      chip.addEventListener('click', () => actions.openFile?.(String(file)));
      row.appendChild(chip);
    }
    assistant.appendChild(row);
  }
  root.appendChild(assistant);
  return root;
}

function emptyStateEl() {
  const root = document.createElement('section');
  root.className = 'empty';
  const hasProvider = state.keys.some((k) => k.isConfigured);
  const hasModel = hasProvider && modelIsChosen();
  const ready = hasProvider && hasModel;
  const subtitle = !hasProvider
    ? 'Bring your own API key. It stays in this app’s private storage on your phone.'
    : !hasModel
      ? 'Your key is saved. Now pick a model for this session.'
      : state.chatOnly
        ? 'No project folder attached. Ask anything — history stays separate from your projects.'
        : 'Chat with a coding agent that can read, edit, and organise the project on your phone.';

  const heading = !ready
    ? 'Build from your pocket.'
    : state.chatOnly
      ? 'What’s on your mind?'
      : 'What are we building?';

  const contextPill = state.chatOnly
    ? `<button class="empty-workdir chat-mode" type="button" data-open-workspaces>${icon('message')}<span>No project · Chat only</span>${icon('chevronRight')}</button>`
    : state.workspace
      ? `<button class="empty-workdir" type="button" data-open-workspaces title="${esc(state.workspace)}">${icon('folder')}<span class="mono">${esc(formatShortPath(state.workspace) || state.workspace)}</span>${icon('chevronRight')}</button>`
      : '';

  const suggestionsHtml = state.chatOnly
    ? `<div class="suggestions">
        <button class="suggestion" type="button" data-suggest="Explain a tricky concept in plain English.">Explain a concept</button>
        <button class="suggestion" type="button" data-suggest="Help me brainstorm ideas and trade-offs for a new app.">Brainstorm ideas</button>
        <button class="suggestion" type="button" data-suggest="Draft a clean checklist or spec from my notes.">Draft a plan</button>
        <button class="suggestion" type="button" data-suggest="Review a code snippet I paste next and suggest improvements.">Review a snippet</button>
      </div>`
    : `<div class="suggestions">
        <button class="suggestion" type="button" data-suggest="Give me a tour of this project and suggest the first improvement.">Explain this project</button>
        <button class="suggestion" type="button" data-suggest="Create a README.md that explains what this project does and how to use it.">Write a README</button>
        <button class="suggestion" type="button" data-suggest="Review the project for bugs and fix the most important one.">Find and fix a bug</button>
        <button class="suggestion" type="button" data-suggest="Create a small starter app in this project with clean, modern code.">Scaffold an app</button>
      </div>`;

  root.innerHTML = `
    <div class="empty-mark">${markSvg()}</div>
    <h1>${heading}</h1>
    <p>${esc(subtitle)}</p>
    ${contextPill}
    ${
      ready
        ? ''
        : `<div class="setup-card">
            <button class="setup-step ${hasProvider ? 'done' : 'current'}" type="button" data-setup="keys">
              <span class="setup-num">${hasProvider ? icon('check') : '1'}</span>
              <span class="setup-text"><strong>Add an API key</strong><small>${hasProvider ? 'Provider connected' : 'OpenRouter, OpenAI, Anthropic, OpenCode and more'}</small></span>
              ${icon('chevronRight')}
            </button>
            <button class="setup-step ${hasProvider ? (hasModel ? 'done' : 'current') : ''}" type="button" data-setup="models" ${hasProvider ? '' : 'disabled'}>
              <span class="setup-num">${hasProvider && hasModel ? icon('check') : '2'}</span>
              <span class="setup-text"><strong>Choose a model</strong><small>${hasModel ? compactModelName(state.model) : hasProvider ? 'Browse the live model list' : 'Add a key first'}</small></span>
              ${icon('chevronRight')}
            </button>
            <div class="setup-step ${ready ? 'done' : ''}">
              <span class="setup-num">${ready ? icon('check') : '3'}</span>
              <span class="setup-text"><strong>Start building</strong><small>${ready ? 'Type a request below' : 'You are one step away'}</small></span>
            </div>
          </div>`
    }
    ${ready ? suggestionsHtml : ''}
    <button class="gh-link" type="button" data-open-github>${icon('github')} Open source on GitHub ${icon('external')}</button>
  `;
  root.querySelectorAll('[data-setup]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-setup');
      if (target === 'keys') actions.openSheet?.('keys');
      if (target === 'models') actions.openSheet?.('models');
    });
  });
  root.querySelectorAll('[data-open-workspaces]').forEach((btn) => {
    btn.addEventListener('click', () => actions.openSheet?.('workspaces'));
  });
  root.querySelectorAll('[data-open-github]').forEach((btn) => {
    btn.addEventListener('click', () => openExternal(GITHUB_URL));
  });
  root.querySelectorAll('[data-suggest]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = $('#composer-input');
      if (!input) return;
      input.value = btn.getAttribute('data-suggest') || '';
      autoGrowComposer();
      input.focus();
      updateComposer();
    });
  });
  return root;
}

function liveEl() {
  const live = state.live;
  if (!live) return null;
  const root = document.createElement('article');
  root.className = 'turn';
  root.id = 'live-turn';
  const user = document.createElement('div');
  user.className = 'msg-user';
  user.textContent = live.prompt;
  root.appendChild(user);
  const assistant = document.createElement('div');
  assistant.className = 'assistant';
  assistant.innerHTML = assistantHeadHtml(
    state.model ? `Mugil · ${compactModelName(state.model)}` : 'Mugil',
  );
  const think = document.createElement('details');
  think.className = 'think-card';
  think.id = 'live-think';
  think.hidden = true;
  think.innerHTML = `<summary><span class="tool-icon">${icon('brain')}</span><span>Thinking</span></summary><div class="think-body" id="live-think-body"></div>`;
  assistant.appendChild(think);
  const tools = document.createElement('div');
  tools.id = 'live-tools';
  tools.style.display = 'flex';
  tools.style.flexDirection = 'column';
  tools.style.gap = '6px';
  assistant.appendChild(tools);
  const notes = document.createElement('div');
  notes.id = 'live-notes';
  notes.style.display = 'flex';
  notes.style.flexDirection = 'column';
  notes.style.gap = '5px';
  assistant.appendChild(notes);
  const answer = document.createElement('div');
  answer.className = 'md-body';
  answer.id = 'live-answer';
  assistant.appendChild(answer);
  const typing = document.createElement('div');
  typing.id = 'live-typing';
  typing.className = 'typing-dots';
  typing.innerHTML = '<i></i><i></i><i></i>';
  assistant.appendChild(typing);
  const error = document.createElement('div');
  error.className = 'assistant-error';
  error.id = 'live-error';
  error.hidden = true;
  assistant.appendChild(error);
  root.appendChild(assistant);
  return root;
}

function nearBottom() {
  const scroller = $('#chat-scroll');
  if (!scroller) return true;
  return scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 140;
}

function scrollToBottom(force = false) {
  const scroller = $('#chat-scroll');
  if (!scroller) return;
  if (force || nearBottom()) {
    scroller.scrollTop = scroller.scrollHeight;
    const jump = $('#jump-btn');
    if (jump) jump.hidden = true;
  } else {
    const jump = $('#jump-btn');
    if (jump) jump.hidden = false;
  }
}

export function renderChat({ stick = false } = {}) {
  const chat = $('#chat');
  if (!chat) return;
  const wasNear = nearBottom();
  chat.innerHTML = '';
  if (state.turns.length === 0 && !state.live) {
    chat.appendChild(emptyStateEl());
    updateJump(wasNear);
    return;
  }
  for (const turn of state.turns) {
    chat.appendChild(turnEl(turn));
  }
  if (state.live) {
    const liveNode = liveEl();
    if (liveNode) chat.appendChild(liveNode);
    renderLive();
  }
  updateJump(wasNear || stick);
}

function updateJump(stick) {
  if (stick) {
    scrollToBottom(true);
  } else {
    const jump = $('#jump-btn');
    if (jump) jump.hidden = nearBottom();
  }
}

let liveFrame = null;
let liveRenderAt = 0;

function scheduleLiveRender() {
  if (liveFrame) return;
  const run = () => {
    liveFrame = null;
    liveRenderAt = Date.now();
    renderLiveAnswer();
  };
  const wait = Math.max(0, 32 - (Date.now() - liveRenderAt));
  liveFrame = setTimeout(run, wait);
}

function renderLiveAnswer() {
  const live = state.live;
  if (!live) return;
  const answer = $('#live-answer');
  const typing = $('#live-typing');
  if (answer) {
    if (live.text) {
      answer.innerHTML = renderMarkdown(live.text, true);
      if (typing) typing.hidden = true;
    } else {
      answer.innerHTML = '';
      if (typing) typing.hidden = false;
    }
  }
  scrollToBottom(false);
}

export function renderLive() {
  const live = state.live;
  if (!live) return;
  const think = $('#live-think');
  if (think) {
    const hasThinking = Boolean(live.thinking && live.thinking.trim());
    think.hidden = !hasThinking;
    const body = $('#live-think-body');
    if (body && hasThinking) {
      body.textContent = live.thinking;
      body.scrollTop = body.scrollHeight;
    }
  }
  const toolsEl = $('#live-tools');
  if (toolsEl) {
    toolsEl.innerHTML = live.tools.map((t, i) => toolCardHtml(t, i, true)).join('');
  }
  const notesEl = $('#live-notes');
  if (notesEl) {
    notesEl.innerHTML = (live.notes || [])
      .map((n) => `<span class="note-chip">${icon('zap')}${esc(n)}</span>`)
      .join('');
  }
  const errorEl = $('#live-error');
  if (errorEl) {
    errorEl.hidden = !live.error;
    errorEl.textContent = live.error ? (live.aborted ? 'Stopped.' : live.error) : '';
  }
  renderLiveAnswer();
  updateActivity();
}

// ---------------------------------------------------------- activity + timer

function ensureLiveTimer() {
  if (state.liveTimer) return;
  state.liveTimer = setInterval(() => {
    if (!state.live && !state.busy) {
      clearInterval(state.liveTimer);
      state.liveTimer = null;
      return;
    }
    const timeEl = $('#activity-time');
    if (timeEl && state.live) {
      const sec = Math.max(0, Math.floor((Date.now() - state.live.startedAt) / 1000));
      timeEl.textContent = sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}m ${sec % 60}s`;
    }
  }, 500);
}

function stopLiveTimer() {
  if (state.liveTimer) {
    clearInterval(state.liveTimer);
    state.liveTimer = null;
  }
}

export function updateActivity() {
  const line = $('#activity-line');
  const text = $('#activity-text');
  const time = $('#activity-time');
  const live = state.live;
  const liveActive = Boolean(live && !live.error && !live.aborted);
  const show = state.stopRequested || state.busy || liveActive;
  if (line) line.hidden = !show;
  if (!show) {
    stopLiveTimer();
    updateComposer();
    return;
  }
  if (text) {
    let label = 'Working…';
    if (state.stopRequested) {
      label = 'Stopping…';
    } else if (live) {
      const pending = [...live.tools].reverse().find((t) => t.ok === null || t.ok === undefined);
      if (pending) label = `${prettyToolName(pending.name)}…`;
      else if (live.text) label = 'Writing response…';
      else if (live.thinking) label = 'Thinking…';
      else label = 'Thinking & planning…';
    }
    text.textContent = label;
  }
  if (time) {
    const started = live ? live.startedAt : state.busySince || Date.now();
    const sec = Math.max(0, Math.floor((Date.now() - started) / 1000));
    time.textContent = sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}m ${sec % 60}s`;
  }
  ensureLiveTimer();
  updateComposer();
}

function startLive(prompt, turnId = null) {
  clearStopTimers();
  if (state.awaitTurnStartTimer) {
    clearTimeout(state.awaitTurnStartTimer);
    state.awaitTurnStartTimer = null;
  }
  state.stopRequested = false;
  state.awaitingStopEvent = false;
  state.live = {
    turnId,
    prompt: prompt || '',
    text: '',
    thinking: '',
    tools: [],
    notes: [],
    error: null,
    aborted: false,
    startedAt: Date.now(),
  };
  state.busy = true;
  state.busySince = Date.now();
  ensureLiveTimer();
}

function clearStopTimers() {
  if (state.stopSettleTimer) {
    clearTimeout(state.stopSettleTimer);
    state.stopSettleTimer = null;
  }
  if (state.stopFallbackTimer) {
    clearTimeout(state.stopFallbackTimer);
    state.stopFallbackTimer = null;
  }
}

/**
 * Clears the optimistic live turn after a stop. The UI must never stay stuck
 * on "Stopping…" because a provider ignored the abort signal.
 */
function clearAwaitTurnStart() {
  if (state.awaitTurnStartTimer) {
    clearTimeout(state.awaitTurnStartTimer);
    state.awaitTurnStartTimer = null;
  }
}

export function finalizeStoppedTurn(message = 'Stopped') {
  clearAwaitTurnStart();
  const hadLive = Boolean(state.live) || state.busy || state.stopRequested;
  state.stopRequested = false;
  state.busy = false;
  state.busySince = 0;
  state.live = null;
  if (state.stopFallbackTimer) {
    clearTimeout(state.stopFallbackTimer);
    state.stopFallbackTimer = null;
  }
  stopLiveTimer();
  updateHeader();
  renderChat({ stick: true });
  updateActivity();
  updateComposer();
  if (hadLive && message) toast(message);
}

function scheduleStopReconnect(delayMs = 250) {
  if (state.stopSettleTimer) clearTimeout(state.stopSettleTimer);
  state.stopSettleTimer = setTimeout(() => {
    state.stopSettleTimer = null;
    if (state.awaitingStopEvent) {
      // The turn was aborted server-side but never unwound (e.g. a provider
      // stream ignored the abort). Reconnect to get a fresh agent session so
      // the next message works instead of being rejected as "still processing".
      state.awaitingStopEvent = false;
      actions.forceReconnect?.();
    }
    updateComposer();
  }, delayMs);
}

export function requestStop() {
  if (!state.live && !state.busy && !state.stopRequested) return;
  if (state.stopRequested) return;
  state.stopRequested = true;
  state.awaitingStopEvent = true;
  clearStopTimers();
  if (state.live) state.live.stopping = true;
  if (!wsSend({ type: 'cancel_turn' })) {
    finalizeStoppedTurn('Stopped');
    actions.forceReconnect?.();
    return;
  }
  updateActivity();
  updateComposer();
  // If the server never answers the cancel (wedged engine thread), release
  // the UI and reconnect regardless.
  state.stopFallbackTimer = setTimeout(() => {
    state.stopFallbackTimer = null;
    if (state.stopRequested || state.live) {
      state.awaitingStopEvent = false;
      finalizeStoppedTurn('Stopped');
      actions.forceReconnect?.();
    }
  }, 1500);
}

/** Server status arrived with busy=false while a stop was pending. */
export function handleStopStatus() {
  if (!state.stopRequested) return;
  finalizeStoppedTurn('Stopped');
  // Give the engine a moment to emit its abort event; otherwise recycle WS.
  if (!state.stopSettleTimer) scheduleStopReconnect(300);
  updateComposer();
}

export function handleAgentEvent(ev) {
  if (!ev || !ev.type) return;
  clearAwaitTurnStart();
  switch (ev.type) {
    case 'turn_stopping': {
      if (!state.stopRequested && (state.busy || state.live)) {
        state.stopRequested = true;
        state.awaitingStopEvent = true;
        if (state.live) state.live.stopping = true;
        updateActivity();
        updateComposer();
      }
      break;
    }
    case 'turn_start': {
      const prompt = ev.prompt || (state.live && state.live.prompt) || '';
      if (!state.live || state.live.turnId !== ev.turnId || state.live.error || state.live.aborted) {
        startLive(prompt, ev.turnId);
      } else {
        state.live.turnId = ev.turnId;
        if (ev.prompt) state.live.prompt = ev.prompt;
      }
      state.busy = true;
      updateHeader();
      renderChat({ stick: true });
      updateActivity();
      break;
    }
    case 'thinking': {
      if (!state.live) startLive('');
      state.live.thinking += String(ev.text || '');
      renderLive();
      break;
    }
    case 'delta': {
      if (!state.live) startLive('');
      state.live.text += String(ev.text || '');
      scheduleLiveRender();
      updateActivity();
      break;
    }
    case 'tool_call': {
      if (!state.live) startLive('');
      state.live.tools.push({
        name: ev.name || 'tool',
        args: ev.args || {},
        summary: ev.summary || summarizeArgs(ev.args || {}),
        ok: null,
        result: '',
      });
      renderLive();
      scrollToBottom(false);
      break;
    }
    case 'tool_result': {
      if (!state.live) startLive('');
      const tools = state.live.tools;
      let idx = -1;
      for (let i = tools.length - 1; i >= 0; i -= 1) {
        if (tools[i].ok === null || tools[i].ok === undefined) {
          if (tools[i].name === ev.name || idx < 0) idx = i;
          if (tools[i].name === ev.name) break;
        }
      }
      if (idx < 0) idx = tools.length - 1;
      if (idx >= 0) {
        tools[idx].ok = Boolean(ev.ok);
        tools[idx].result = String(ev.result || '');
      }
      renderLive();
      scrollToBottom(false);
      break;
    }
    case 'compacted': {
      if (!state.live) startLive('');
      state.live.notes.push(
        `Context compacted: ${fmtTokens(ev.savedTokens || 0)} tokens saved (${ev.removedCount || 0} older items)`,
      );
      renderLive();
      break;
    }
    case 'refined': {
      if (!state.live) startLive('');
      if (Number(ev.savingsPct) > 0) {
        state.live.notes.push(`Prompt refined · ${ev.originalTokens} → ${ev.refinedTokens} tokens`);
        renderLive();
      }
      break;
    }
    case 'turn_error': {
      if (ev.aborted) {
        const hadLive = Boolean(state.live) || state.busy || state.stopRequested;
        state.awaitingStopEvent = false;
        if (state.stopSettleTimer) {
          clearTimeout(state.stopSettleTimer);
          state.stopSettleTimer = null;
        }
        if (hadLive) finalizeStoppedTurn('Stopped');
        else updateComposer();
        return;
      }
      if (!state.live) startLive('');
      state.live.error = ev.message || 'Something went wrong';
      state.live.aborted = false;
      state.busy = false;
      state.busySince = 0;
      renderLive();
      updateHeader();
      updateActivity();
      updateComposer();
      scrollToBottom(false);
      break;
    }
    default:
      break;
  }
}

export function handleTurnComplete(turn) {
  if (!turn) return;
  stopLiveTimer();
  clearStopTimers();
  clearAwaitTurnStart();
  state.stopRequested = false;
  state.awaitingStopEvent = false;
  const existing = state.turns.findIndex((t) => Number(t.id) === Number(turn.id));
  if (existing >= 0) state.turns[existing] = turn;
  else state.turns.push(turn);
  state.live = null;
  state.busy = false;
  state.busySince = 0;
  updateHeader();
  renderChat({ stick: true });
  updateActivity();
  updateComposer();
  actions.refreshFiles?.();
  actions.refreshDiffs?.({ silent: true });
}

export function clearLocalConversation() {
  clearStopTimers();
  clearAwaitTurnStart();
  state.stopRequested = false;
  state.awaitingStopEvent = false;
  state.turns = [];
  state.live = null;
  state.busy = false;
  state.busySince = 0;
  stopLiveTimer();
  state.stats.totalTokens = 0;
  state.stats.promptTokens = 0;
  state.stats.completionTokens = 0;
  state.stats.requests = 0;
  state.lastUsage = null;
  state.diffs = [];
  state.diffsLoaded = false;
  updateHeader();
  renderChat({ stick: true });
  updateActivity();
  updateComposer();
}

// ----------------------------------------------------------------- composer

export function autoGrowComposer() {
  const input = $('#composer-input');
  if (!input) return;
  input.style.height = 'auto';
  const max = Math.max(88, Math.min(132, Math.floor(window.innerHeight * 0.3)));
  const next = Math.min(input.scrollHeight, max);
  input.style.height = `${Math.max(40, next)}px`;
  input.style.overflowY = input.scrollHeight > max ? 'auto' : 'hidden';
}

export function updateComposer() {
  const sendBtn = $('#send-btn');
  const stopBtn = $('#stop-btn');
  const input = $('#composer-input');
  const attach = $('#attach-btn');
  const stopping = state.stopRequested || Boolean(state.stopSettleTimer);
  const working = state.busy || state.stopRequested;
  if (sendBtn) sendBtn.hidden = state.busy || stopping;
  if (stopBtn) {
    stopBtn.hidden = !working;
    stopBtn.disabled = state.stopRequested;
  }
  if (input) input.disabled = false;
  if (attach) attach.disabled = state.busy || stopping;
  if (sendBtn && input) {
    const hasText = input.value.trim().length > 0 || state.attachments.length > 0;
    sendBtn.disabled = !hasText || !state.connected || stopping;
  }
  renderAttachmentChips();
}

export function renderAttachmentChips() {
  const wrap = $('#attachment-chips');
  if (!wrap) return;
  if (state.attachments.length === 0) {
    wrap.hidden = true;
    wrap.innerHTML = '';
    return;
  }
  wrap.hidden = false;
  wrap.innerHTML = state.attachments
    .map(
      (a, i) => `<span class="att-chip">${icon(a.kind === 'image' ? 'image' : 'fileText')}<span>${esc(a.name)}</span><button type="button" data-remove-att="${i}" aria-label="Remove ${esc(a.name)}">${icon('close')}</button></span>`,
    )
    .join('');
  wrap.querySelectorAll('[data-remove-att]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-remove-att'));
      state.attachments.splice(idx, 1);
      updateComposer();
    });
  });
}

export async function addComposerFiles(fileList) {
  const files = Array.from(fileList || []);
  if (files.length === 0) return;
  if (state.attachments.length + files.length > 10) {
    toast('Attach up to 10 files per message', 'err');
    return;
  }
  for (const file of files) {
    try {
      if (file.size > 25 * 1024 * 1024) {
        toast(`${file.name} is larger than 25 MB`, 'err');
        continue;
      }
      const dataBase64 = await fileToBase64(file);
      const res = await api('/api/attachments', {
        method: 'POST',
        body: {
          name: file.name,
          mime: file.type || 'application/octet-stream',
          dataBase64,
        },
      });
      if (res.attachment) state.attachments.push(res.attachment);
    } catch (err) {
      toast(err.message || `Could not attach ${file.name}`, 'err');
    }
  }
  updateComposer();
}

async function sendMessage() {
  const input = $('#composer-input');
  if (!input) return;
  const text = input.value.trim();
  if (!text && state.attachments.length === 0) return;
  if (state.busy) {
    toast('Mugil is still working — stop it first');
    return;
  }
  if (state.stopRequested || state.stopSettleTimer) {
    toast('Just a moment — finishing the previous stop…');
    return;
  }
  if (state.keysLoaded && !state.keys.some((k) => k.isConfigured)) {
    toast('Add an API key to start');
    actions.openSheet?.('keys');
    return;
  }
  if (!state.model || (state.models.length > 0 && !modelIsChosen())) {
    toast(state.models.length > 0 ? 'Pick a model for this provider first' : 'Choose a model first');
    actions.openSheet?.('models');
    return;
  }
  const attachments = state.attachments.slice();
  const optimisticPrompt = text || '(attached files)';
  const payload = { type: 'agent_input', data: `${text}\r` };
  if (attachments.length > 0) payload.attachments = attachments;
  if (!wsSend(payload)) return;

  input.value = '';
  state.attachments = [];
  autoGrowComposer();
  startLive(optimisticPrompt);
  updateComposer();
  renderChat({ stick: true });
  updateActivity();
  // Defensive: turn_start is emitted as soon as the server accepts the prompt.
  // If it never arrives (engine wedged, server rejected the prompt silently),
  // release the optimistic spinner and reconnect to a fresh agent session.
  state.awaitTurnStartTimer = setTimeout(() => {
    state.awaitTurnStartTimer = null;
    if (
      state.live &&
      state.live.turnId === null &&
      !state.live.text &&
      !state.live.thinking &&
      !state.live.error &&
      state.live.tools.length === 0
    ) {
      state.live = null;
      state.busy = false;
      state.busySince = 0;
      state.stopRequested = false;
      state.awaitingStopEvent = false;
      updateHeader();
      renderChat({ stick: true });
      updateActivity();
      updateComposer();
      toast('The engine did not start the request — reconnecting…', 'err');
      actions.forceReconnect?.();
    }
  }, 6000);
  input.focus();
}

export function newChat() {
  if (state.busy) {
    toast('Stop the running turn before starting a new chat', 'err');
    return;
  }
  if (state.turns.length === 0 && !state.live) {
    toast('Already a fresh chat');
    return;
  }
  actions.confirm?.('Start a new chat?', 'This clears the conversation context and token counters for this project. Files stay untouched.', 'New chat').then((ok) => {
    if (!ok) return;
    wsSend({ type: 'agent_input', data: '/reset\r' });
    clearLocalConversation();
    toast('New chat started');
  });
}

export function bindChat() {
  const input = $('#composer-input');
  const sendBtn = $('#send-btn');
  const stopBtn = $('#stop-btn');
  const attachBtn = $('#attach-btn');
  const attachInput = $('#composer-files');
  const scroller = $('#chat-scroll');
  const jump = $('#jump-btn');

  if (input) {
    input.addEventListener('input', () => {
      autoGrowComposer();
      updateComposer();
    });
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
        const explicit = ev.ctrlKey || ev.metaKey;
        if (explicit || (!isCoarsePointer() && window.innerWidth >= 720)) {
          ev.preventDefault();
          sendMessage();
        }
      }
    });
  }
  if (sendBtn) sendBtn.addEventListener('click', sendMessage);
  if (stopBtn) {
    stopBtn.addEventListener('click', () => {
      requestStop();
    });
  }
  if (attachBtn && attachInput) {
    attachBtn.addEventListener('click', () => {
      attachInput.value = '';
      attachInput.click();
    });
    attachInput.addEventListener('change', () => {
      void addComposerFiles(attachInput.files);
    });
  }
  if (scroller) {
    scroller.addEventListener(
      'scroll',
      debounce(() => {
        if (nearBottom()) {
          if (jump) jump.hidden = true;
        } else if (state.live || state.turns.length > 0) {
          if (jump) jump.hidden = false;
        }
      }, 80),
      { passive: true },
    );
  }
  if (jump) {
    jump.addEventListener('click', () => scrollToBottom(true));
  }
}

export function scrollChatToBottom() {
  scrollToBottom(true);
}
