// Collapsible Files / Diff panes: Android-friendly file manager, viewer and diff review.

import {
  $,
  actions,
  api,
  baseName,
  confirmDialog,
  copyText,
  dirName,
  esc,
  extOf,
  fileMime,
  fileToBase64,
  fileVisual,
  fmtBytes,
  fmtTokens,
  icon,
  isMediaPath,
  joinPath,
  openModal,
  closeModal,
  promptDialog,
  state,
  toast,
} from './core.js';
import { updateHeader } from './chat.js';

const panelEl = () => $('#bottom-panel');
const filesInput = () => $('#import-files');

function isHiddenFile(path) {
  const parts = String(path || '').split('/');
  if (parts[0] === '.mugil' || parts[0] === '.git') return true;
  return parts.some((p) => p === '.mugil' || p === '.git');
}

// ------------------------------------------------------------------- panels

export function openPanel(tab = 'files') {
  if (state.chatOnly) {
    toast('Open a project folder to browse files and changes');
    actions.openSheet?.('workspaces');
    return;
  }
  state.panel.open = tab;
  state.panel.tab = tab;
  if (tab === 'files') {
    state.panel.view = 'list';
  } else if (tab === 'diff') {
    state.panel.view = state.diffView.rel ? 'detail' : 'list';
  }
  applyPanelHeight();
  renderPanel();
  if (tab === 'files') {
    refreshFiles();
    void actions.promptStorageOnce?.();
  }
  if (tab === 'diff') refreshDiffs();
}

export function closePanel() {
  state.panel.open = null;
  state.panel.height = null;
  state.panel.view = 'list';
  const el = panelEl();
  if (el) el.hidden = true;
  updateRail();
}

function togglePanel(tab) {
  if (state.panel.open === tab) closePanel();
  else openPanel(tab);
}

function updateRail() {
  const files = $('#rail-files');
  const diff = $('#rail-diff');
  if (files) files.classList.toggle('active', state.panel.open === 'files');
  if (diff) diff.classList.toggle('active', state.panel.open === 'diff');
}

function applyPanelHeight() {
  const el = panelEl();
  if (!el) return;
  const viewport = window.innerHeight || 700;
  const fallback = state.panel.tab === 'diff' ? 0.56 : 0.52;
  const height = state.panel.height || Math.round(viewport * fallback);
  el.style.setProperty('--panel-h', `${Math.round(height)}px`);
  el.hidden = !state.panel.open;
  updateRail();
}

function setPanelHeight(height, { snap = false } = {}) {
  const viewport = window.innerHeight || 700;
  const min = 220;
  const max = Math.round(viewport * 0.86);
  let next = Math.max(min, Math.min(max, height));
  if (snap) {
    if (next > viewport * 0.7) next = max;
    else next = Math.round(viewport * 0.52);
  }
  state.panel.height = next;
  applyPanelHeight();
}

// --------------------------------------------------------------- file list

export async function refreshFiles({ silent = false } = {}) {
  try {
    const res = await api(`/api/files?limit=${state.filesLimit}`);
    state.filesRoot = res.root || state.workspacePath || '';
    state.files = Array.isArray(res.files) ? res.files.filter((f) => !isHiddenFile(f.path)) : [];
    if (!silent) renderPanel();
  } catch (err) {
    if (!silent) toast(err.message || 'Could not load files', 'err');
  }
}

function visibleFiles() {
  return state.files.filter((f) => !isHiddenFile(f.path));
}

function listEntries() {
  const { folder, query } = state.filesView;
  const all = visibleFiles();
  const q = String(query || '').trim().toLowerCase();
  if (q) {
    return all
      .filter((f) => !f.isDir && f.path.toLowerCase().includes(q))
      .sort((a, b) => a.path.localeCompare(b.path))
      .slice(0, 300);
  }
  const prefix = folder ? `${folder}/` : '';
  const entries = [];
  for (const f of all) {
    const p = String(f.path || '');
    if (folder && !p.startsWith(prefix)) continue;
    const rest = folder ? p.slice(prefix.length) : p;
    if (!rest || rest.includes('/')) continue;
    entries.push({ ...f, name: rest });
  }
  return entries.sort((a, b) => {
    if (Boolean(a.isDir) !== Boolean(b.isDir)) return a.isDir ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });
}

function crumbsHtml(folder) {
  const parts = folder ? folder.split('/').filter(Boolean) : [];
  let acc = '';
  let html = `<button class="crumb ${parts.length === 0 ? 'current' : ''}" type="button" data-crumb="">Project</button>`;
  for (const part of parts) {
    acc = joinPath(acc, part);
    html += `<span class="crumb-sep">${icon('chevronRight')}</span><button class="crumb ${acc === folder ? 'current' : ''}" type="button" data-crumb="${esc(acc)}">${esc(part)}</button>`;
  }
  return html;
}

function workdirCardHtml() {
  const shared = state.storageMode === 'shared';
  const path = state.workspace || state.filesRoot || '';
  return `<div class="workdir-card">
    <span class="list-icon amber" style="width:34px;height:34px">${icon('folder')}</span>
    <div class="workdir-main">
      <small>Working directory</small>
      <code title="${esc(path)}">${esc(path || 'Loading…')}</code>
      <span class="workdir-meta">${shared ? 'Device storage · All files access' : 'App storage · Limited access'}</span>
    </div>
    <button class="icon-btn" type="button" data-act="open-storage" aria-label="Files access settings" title="Files access">${icon(shared ? 'shield' : 'lock')}</button>
  </div>`;
}

function bindFileList(body) {
  body.querySelectorAll('.fm-row').forEach((row) => {
    const path = row.getAttribute('data-path');
    const isDir = row.getAttribute('data-dir') === '1';
    const open = () => {
      if (isDir) {
        state.filesView.folder = path;
        state.filesView.query = '';
        renderPanel();
      } else {
        void openFileInPanel(path);
      }
    };
    row.addEventListener('click', (ev) => {
      if (ev.target.closest('.fm-more')) return;
      open();
    });
    row.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        open();
      }
    });
    const more = row.querySelector('.fm-more');
    if (more) {
      more.addEventListener('click', (ev) => {
        ev.stopPropagation();
        openItemActions(path, isDir);
      });
    }
  });
}

function openItemActions(path, isDir) {
  const name = baseName(path);
  openModal(
    `<h3>${esc(name)}</h3>
     <p class="mono text-xs" style="word-break:break-all">${esc(path)}</p>
     <div class="list-card mb-12">
       <button class="list-row" type="button" data-act="rename"><span class="list-icon blue">${icon('edit')}</span><span class="list-main"><span class="list-title">Rename</span></span></button>
       ${isDir ? '' : `<button class="list-row" type="button" data-act="copy"><span class="list-icon gray">${icon('copy')}</span><span class="list-main"><span class="list-title">Copy path</span></span></button>`}
       <button class="list-row" type="button" data-act="delete"><span class="list-icon" style="background:var(--red-soft);color:var(--red)">${icon('trash')}</span><span class="list-main"><span class="list-title" style="color:var(--red)">Delete</span></span></button>
     </div>
     <div class="modal-actions"><button class="btn ghost" type="button" data-act="cancel">Cancel</button></div>`,
    {
      onMount(card) {
        card.querySelectorAll('[data-act]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const act = btn.getAttribute('data-act');
            closeModal();
            if (act === 'rename') await renameItem(path);
            else if (act === 'copy') copyText(path, 'Path copied');
            else if (act === 'delete') await deleteItem(path, isDir);
          });
        });
      },
    },
  );
}

async function renameItem(path) {
  const current = baseName(path);
  const next = await promptDialog({
    title: 'Rename',
    placeholder: 'New name',
    value: current,
    confirmLabel: 'Rename',
  });
  if (!next || next === current) return;
  const target = joinPath(dirName(path), next);
  try {
    await api('/api/files/rename', { method: 'POST', body: { from: path, to: target } });
    toast('Renamed');
    await refreshFiles();
  } catch (err) {
    toast(err.message || 'Rename failed', 'err');
  }
}

async function deleteItem(path, isDir) {
  const ok = await confirmDialog({
    title: `Delete ${isDir ? 'folder' : 'file'}?`,
    message: `"${baseName(path)}" will be permanently removed from this project.`,
    confirmLabel: 'Delete',
    danger: true,
  });
  if (!ok) return;
  try {
    await api('/api/files/delete', { method: 'POST', body: { path } });
    toast('Deleted');
    if (state.panel.view === 'viewer' && state.filesView.file === path) {
      state.filesView.file = null;
      state.panel.view = 'list';
    }
    if (isDir && (state.filesView.folder === path || state.filesView.folder.startsWith(`${path}/`))) {
      state.filesView.folder = dirName(path);
    }
    await refreshFiles();
  } catch (err) {
    toast(err.message || 'Delete failed', 'err');
  }
}

function showNewMenu(defaultKind = 'file') {
  const folder = state.filesView.folder;
  let kind = defaultKind === 'dir' ? 'dir' : 'file';
  openModal(
    `<h3>Create in project</h3>
     <p class="mono text-xs muted" style="margin-top:-6px">${esc(folder ? `Inside ${folder}/` : 'In project root')}</p>
     <div class="segmented mb-12" role="group" aria-label="Item type">
       <button type="button" class="${kind === 'file' ? 'active' : ''}" data-new-kind="file">${icon('filePlus')} File</button>
       <button type="button" class="${kind === 'dir' ? 'active' : ''}" data-new-kind="dir">${icon('folderPlus')} Folder</button>
     </div>
     <input class="modal-input" id="new-item-name" type="text" placeholder="${kind === 'dir' ? 'assets' : 'notes.md'}" autocomplete="off" autocapitalize="off" spellcheck="false" />
     <div id="new-item-preview" class="field-hint" style="margin-top:-8px"></div>
     <div id="new-item-error" class="field-hint" style="margin-top:4px;color:var(--red)" hidden></div>
     <div class="modal-actions">
       <button class="btn ghost" type="button" data-new-cancel>Cancel</button>
       <button class="btn primary" type="button" data-new-submit>Create</button>
     </div>`,
    {
      onMount(card) {
        const input = card.querySelector('#new-item-name');
        const preview = card.querySelector('#new-item-preview');
        const errEl = card.querySelector('#new-item-error');
        const submitBtn = card.querySelector('[data-new-submit]');
        const validate = () => {
          const val = input.value.trim();
          if (!val) {
            errEl.hidden = true;
            preview.textContent = '';
            submitBtn.disabled = true;
            return null;
          }
          if (val.includes('..') || val.startsWith('/') || val.includes('\\')) {
            errEl.textContent = 'Avoid "..", leading slashes, or backslashes.';
            errEl.hidden = false;
            preview.textContent = '';
            submitBtn.disabled = true;
            return null;
          }
          errEl.hidden = true;
          const target = joinPath(folder, val);
          preview.textContent = `Will create: ${target}${kind === 'dir' ? '/' : ''}`;
          submitBtn.disabled = false;
          return target;
        };
        const submit = async () => {
          const target = validate();
          if (!target) return;
          submitBtn.disabled = true;
          try {
            await api('/api/files/create', {
              method: 'POST',
              body: { path: target, type: kind === 'dir' ? 'dir' : 'file', content: '' },
            });
            closeModal(true);
            toast(kind === 'dir' ? 'Folder created' : 'File created');
            await refreshFiles();
            if (kind === 'file') await openFileInPanel(target);
          } catch (err) {
            errEl.textContent = err.message || 'Could not create item';
            errEl.hidden = false;
            submitBtn.disabled = false;
          }
        };
        card.querySelectorAll('[data-new-kind]').forEach((btn) => {
          btn.addEventListener('click', () => {
            kind = btn.getAttribute('data-new-kind') === 'dir' ? 'dir' : 'file';
            card.querySelectorAll('[data-new-kind]').forEach((b) =>
              b.classList.toggle('active', b === btn),
            );
            input.placeholder = kind === 'dir' ? 'assets' : 'notes.md';
            validate();
            input.focus();
          });
        });
        input.addEventListener('input', validate);
        input.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            void submit();
          }
        });
        card.querySelector('[data-new-cancel]').addEventListener('click', () => closeModal(null));
        submitBtn.addEventListener('click', () => void submit());
        validate();
        setTimeout(() => input.focus(), 60);
      },
    },
  );
}

async function importPickedFiles(fileList) {
  const files = Array.from(fileList || []);
  if (files.length === 0) return;
  const folder = state.filesView.folder;
  toast(`Importing ${files.length} file${files.length === 1 ? '' : 's'}…`);
  try {
    const payload = [];
    for (const file of files) {
      const dataBase64 = await fileToBase64(file);
      payload.push({ name: file.name, dataBase64 });
    }
    const res = await api('/api/files/import', {
      method: 'POST',
      body: { dir: folder, files: payload },
    });
    const count = Array.isArray(res.imported) ? res.imported.length : files.length;
    toast(`Imported ${count} file${count === 1 ? '' : 's'}`);
    await refreshFiles();
  } catch (err) {
    toast(err.message || 'Import failed', 'err');
  }
}

// -------------------------------------------------------------- file viewer

export async function openFileInPanel(path) {
  state.panel.open = 'files';
  state.panel.tab = 'files';
  state.panel.view = 'viewer';
  state.filesView = {
    ...state.filesView,
    file: path,
    text: '',
    isBinary: false,
    media: isMediaPath(path),
    mime: fileMime(path),
    editing: false,
    editText: '',
    loading: true,
    error: '',
  };
  applyPanelHeight();
  renderPanel();
  updateRail();
  if (state.filesView.media) {
    state.filesView.loading = false;
    renderPanel();
    return;
  }
  try {
    const res = await fetch(`/api/file?path=${encodeURIComponent(path)}`, {
      headers: state.authToken ? { 'X-Mugil-Token': state.authToken } : {},
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Could not open file (${res.status})`);
    }
    const text = await res.text();
    const probe = text.slice(0, 4096);
    const binary = probe.includes('\u0000') || (probe.match(/\uFFFD/g) || []).length > 4;
    state.filesView.text = binary ? '' : text;
    state.filesView.isBinary = binary;
    state.filesView.error = '';
  } catch (err) {
    state.filesView.error = err.message || 'Could not open file';
  } finally {
    state.filesView.loading = false;
    renderPanel();
  }
}

async function saveCurrentFile() {
  const view = state.filesView;
  if (!view.file) return;
  try {
    await api('/api/files/save', {
      method: 'POST',
      body: { path: view.file, content: view.editText },
    });
    view.text = view.editText;
    view.editing = false;
    view.isBinary = false;
    toast('Saved');
    renderPanel();
    void refreshFiles({ silent: true });
  } catch (err) {
    toast(err.message || 'Save failed', 'err');
  }
}

async function exportCurrentFile() {
  const path = state.filesView.file;
  if (!path) return;
  const name = baseName(path);
  try {
    const res = await fetch(`/api/file?path=${encodeURIComponent(path)}`, {
      headers: state.authToken ? { 'X-Mugil-Token': state.authToken } : {},
    });
    if (!res.ok) throw new Error('Could not read file');
    const blob = await res.blob();
    const mime = state.filesView.mime || blob.type || 'application/octet-stream';
    if (navigator.canShare && navigator.share && typeof File === 'function') {
      try {
        const file = new File([blob], name, { type: mime });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: name });
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    toast('Export started — check Downloads');
  } catch (err) {
    toast(err.message || 'Export failed', 'err');
  }
}

function viewerBodyHtml() {
  const view = state.filesView;
  if (view.loading) {
    return `<div class="panel-empty"><span class="spinner"></span><span>Opening ${esc(baseName(view.file))}…</span></div>`;
  }
  if (view.error) {
    return `<div class="panel-empty">${icon('alert')}<strong>Could not open file</strong><span>${esc(view.error)}</span></div>`;
  }
  if (view.media) {
    const src = `/api/file?path=${encodeURIComponent(view.file)}`;
    const ext = extOf(view.file);
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif'].includes(ext)) {
      return `<div class="media-preview"><img src="${src}" alt="${esc(baseName(view.file))}" /></div>`;
    }
    if (ext === 'pdf') {
      return `<div class="media-preview"><iframe src="${src}" title="${esc(baseName(view.file))}"></iframe></div>`;
    }
    if (['mp3', 'wav', 'ogg'].includes(ext)) {
      return `<div class="media-preview"><audio controls src="${src}" style="width:100%"></audio></div>`;
    }
    if (['mp4', 'webm'].includes(ext)) {
      return `<div class="media-preview"><video controls src="${src}"></video></div>`;
    }
  }
  if (view.isBinary) {
    return `<div class="binary-note">${icon('file')}<br />This looks like a binary file, so it can’t be shown as text. You can still export it to another app.</div>`;
  }
  if (view.editing) {
    return `<textarea class="file-editor" id="file-editor" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off">${esc(view.editText)}</textarea>`;
  }
  const lines = view.text.split(/\r?\n/);
  const shown = lines.slice(0, 4000);
  const rows = shown
    .map(
      (line, i) =>
        `<div class="code-line"><span class="ln">${i + 1}</span><span class="lc">${esc(line) || ' '}</span></div>`,
    )
    .join('');
  const truncated =
    lines.length > shown.length
      ? `<div class="fm-import-note" style="margin:10px 0 0">${icon('info')}<span>Showing the first ${fmtTokens(shown.length)} lines of ${fmtTokens(lines.length)}. Switch to Edit to work with the full file.</span></div>`
      : '';
  return `<div class="code-view" id="file-code-view">${rows}</div>${truncated}`;
}

// ------------------------------------------------------------------- diffs

let diffsInFlight = null;

export async function refreshDiffs({ silent = false } = {}) {
  if (diffsInFlight) return diffsInFlight;
  diffsInFlight = (async () => {
    try {
      const res = await api('/api/diffs');
      state.diffs = Array.isArray(res.diffs) ? res.diffs : [];
      state.diffsLoaded = true;
      if (!state.diffs.some((d) => d.rel === state.diffView.rel)) {
        state.diffView.rel = null;
        if (state.panel.open === 'diff' && state.panel.view === 'detail') state.panel.view = 'list';
      }
      updateHeader();
      if (!silent && state.panel.open === 'diff') renderPanel();
      if (state.panel.open === 'diff' && state.diffs.length > 0 && state.panel.view === 'list') {
        renderPanel();
      }
    } catch (err) {
      if (!silent) toast(err.message || 'Could not load changes', 'err');
    } finally {
      diffsInFlight = null;
    }
  })();
  return diffsInFlight;
}

function diffCounts(diff) {
  const lines = String(diff.patch || '').split('\n');
  let add = 0;
  let del = 0;
  for (const line of lines) {
    if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('@@')) continue;
    if (line.startsWith('+')) add += 1;
    else if (line.startsWith('-')) del += 1;
  }
  return { add, del };
}

function diffListHtml() {
  if (state.diffs.length === 0) {
    return `<div class="panel-empty">${icon('git')}<strong>No changes yet</strong><span>Files Mugil creates or edits in this session show up here with a reviewable diff.</span><button class="btn soft small" type="button" data-act="browse-files">Browse files</button></div>`;
  }
  return `<div class="diff-list">${state.diffs
    .map((d) => {
      const counts = diffCounts(d);
      const tone =
        d.action === 'created' ? 'green' : d.action === 'deleted' ? 'red' : 'blue';
      return `<button class="diff-row" type="button" data-diff="${esc(d.rel)}">
        <span class="fm-icon ${d.action === 'deleted' ? '' : 'code'}">${icon('fileCode')}</span>
        <span class="diff-row-main">
          <span class="diff-path">${esc(d.rel)}</span>
          <span class="diff-stats">
            <span class="pill ${tone}">${esc(d.action)}</span>
            <span class="add-count">+${counts.add}</span>
            <span class="del-count">−${counts.del}</span>
            ${d.skipped ? '<span>too large to diff</span>' : ''}
          </span>
        </span>
        ${icon('chevronRight', 'list-chevron')}
      </button>`;
    })
    .join('')}</div>`;
}

function renderDiffDetailHtml(diff) {
  if (diff.binary) {
    return `<div class="binary-note">${icon('image')}<br />This binary file changed. Open it in the file viewer to review the result.</div>`;
  }
  if (diff.skipped) {
    return `<div class="binary-note">${icon('info')}<br />This file is too large to diff safely. Open it in the file viewer to review it.</div>`;
  }
  const lines = String(diff.patch || '').split(/\r?\n/);
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith('@@')) {
      let j = i + 1;
      while (j < lines.length && !lines[j].startsWith('@@')) j += 1;
      const payload = lines.slice(i, j).join('\n');
      const header = line.replace(/@@.*@@\s*/, '') || line;
      out.push(
        `<div class="diff-hunk-bar"><span>${esc(header)}</span><button class="hunk-btn revert" type="button" data-revert-hunk="${esc(payload)}" data-rel="${esc(diff.rel)}">Revert hunk</button></div>`,
      );
      for (let k = i + 1; k < j; k += 1) {
        const l = lines[k];
        const cls = l.startsWith('+') ? 'add' : l.startsWith('-') ? 'del' : 'meta';
        out.push(`<div class="diff-line ${cls}">${esc(l) || ' '}</div>`);
      }
      i = j;
    } else if (line.startsWith('---') || line.startsWith('+++')) {
      out.push(`<div class="diff-line meta">${esc(line)}</div>`);
      i += 1;
    } else {
      i += 1;
    }
  }
  return `<div class="diff-scroll" id="diff-scroll">${out.join('') || '<div class="diff-line meta">No textual differences.</div>'}</div>`;
}

async function revertHunk(rel, hunk) {
  try {
    const res = await api('/api/diff/hunk-apply', {
      method: 'POST',
      body: { path: rel, hunk, revert: true },
    });
    if (res.applied) {
      toast('Hunk reverted');
      await refreshDiffs();
      await refreshFiles({ silent: true });
    } else {
      toast(res.note || 'Hunk did not match the file', 'err');
    }
  } catch (err) {
    toast(err.message || 'Could not revert hunk', 'err');
  }
}

async function undoLastEdit() {
  try {
    const res = await api('/api/undo', { method: 'POST' });
    if (res.result) {
      toast(res.result.message || 'Last edit undone');
      await refreshDiffs();
      await refreshFiles();
    } else {
      toast('Nothing to undo');
    }
  } catch (err) {
    toast(err.message || 'Undo failed', 'err');
  }
}

// ------------------------------------------------------------- panel render

export function renderPanel() {
  const el = panelEl();
  const head = $('#panel-head');
  const body = $('#panel-body');
  if (!el || !head || !body) return;
  if (!state.panel.open) {
    el.hidden = true;
    updateRail();
    return;
  }
  applyPanelHeight();
  const tab = state.panel.tab;
  const view = state.panel.view;
  const diffOpen = tab === 'diff' && state.diffs.length;

  // --------------------------------------------------------------- header
  if (tab === 'files' && view === 'viewer') {
    const viewState = state.filesView;
    const editing = viewState.editing;
    const isText = !viewState.media && !viewState.isBinary;
    head.innerHTML = `
      <button class="panel-btn" type="button" data-act="viewer-back" aria-label="Back to files">${icon('chevronLeft')}</button>
      <div class="panel-subtitle mono">${esc(baseName(viewState.file || ''))}</div>
      <div class="panel-actions">
        ${
          isText && !viewState.loading && !viewState.error
            ? editing
              ? `<button class="panel-btn primary" type="button" data-act="save-file">${icon('check')}<span>Save</span></button>
                 <button class="panel-btn" type="button" data-act="cancel-edit" aria-label="Cancel editing">${icon('close')}</button>`
              : `<button class="panel-btn" type="button" data-act="edit-file" aria-label="Edit file">${icon('edit')}</button>
                 <button class="panel-btn" type="button" data-act="copy-file" aria-label="Copy file">${icon('copy')}</button>`
            : ''
        }
        <button class="panel-btn" type="button" data-act="export-file" aria-label="Export or share file">${icon('share')}</button>
        <button class="panel-btn" type="button" data-act="more-file" aria-label="File actions">${icon('more')}</button>
        <button class="panel-btn" type="button" data-act="collapse-panel" aria-label="Collapse panel">${icon('chevronDown')}</button>
      </div>`;
  } else {
    const isDiff = tab === 'diff';
    const detail = isDiff && state.panel.view === 'detail' && state.diffView.rel;
    if (detail) {
      head.innerHTML = `
        <button class="panel-btn" type="button" data-act="diff-back" aria-label="Back to changes">${icon('chevronLeft')}</button>
        <div class="panel-subtitle mono">${esc(state.diffView.rel)}</div>
        <div class="panel-actions">
          <button class="panel-btn" type="button" data-act="diff-open-file" aria-label="Open file">${icon('fileCode')}</button>
          <button class="panel-btn" type="button" data-act="refresh-diffs" aria-label="Refresh changes">${icon('refresh')}</button>
          <button class="panel-btn" type="button" data-act="collapse-panel" aria-label="Collapse panel">${icon('chevronDown')}</button>
        </div>`;
    } else {
      head.innerHTML = `
        <div class="panel-title-wrap">
          <button class="panel-title ${tab === 'files' ? 'active' : ''}" type="button" data-tab="files">${icon('folder')}<span>Files</span></button>
          <button class="panel-title ${tab === 'diff' ? 'active' : ''}" type="button" data-tab="diff">${icon('git')}<span>Changes</span>${state.diffs.length ? `<span class="badge">${state.diffs.length}</span>` : ''}</button>
        </div>
        <div class="panel-actions">
          ${
            isDiff
              ? `<button class="panel-btn" type="button" data-act="undo-edit" aria-label="Undo last edit" ${diffOpen ? '' : 'disabled'}>${icon('rotate')}</button>
                 <button class="panel-btn" type="button" data-act="refresh-diffs" aria-label="Refresh changes">${icon('refresh')}</button>`
              : `<button class="panel-btn" type="button" data-act="import-files" aria-label="Import from device">${icon('upload')}</button>
                 <button class="panel-btn primary" type="button" data-act="new-item" aria-label="New file or folder">${icon('plus')}</button>`
          }
          <button class="panel-btn" type="button" data-act="collapse-panel" aria-label="Collapse panel">${icon('chevronDown')}</button>
        </div>`;
    }
  }

  // ----------------------------------------------------------------- body
  if (tab === 'files' && view === 'viewer') {
    body.innerHTML = viewerBodyHtml();
  } else if (tab === 'files') {
    const entries = listEntries();
    const folder = state.filesView.folder;
    const query = state.filesView.query;
    const total = visibleFiles().length;
    let listHtml = '';
    if (entries.length === 0) {
      if (query) {
        listHtml = `<div class="panel-empty">${icon('search')}<strong>No matches</strong><span>No files match “${esc(query)}”.</span></div>`;
      } else if (total === 0 && !folder) {
        listHtml = `<div class="panel-empty">${icon('folderPlus')}<strong>Your project is empty</strong><span>Import files from your phone or create your first file. Mugil can also create files for you in chat.</span><button class="btn soft small" type="button" data-act="import-files">${icon('upload')} Import files</button></div>`;
      } else {
        listHtml = `<div class="panel-empty">${icon('folder')}<strong>This folder is empty</strong><span>Tap + to add a file or folder here.</span></div>`;
      }
    } else {
      listHtml = `<div class="fm-list">${entries
        .map((entry) => {
          const visual = fileVisual(entry.path, entry.isDir);
          const meta = entry.isDir
            ? 'Folder'
            : `${fmtBytes(entry.size)}${entry.size === undefined ? '' : ''}`;
          return `<div class="fm-row" role="button" tabindex="0" data-path="${esc(entry.path)}" data-dir="${entry.isDir ? '1' : '0'}">
            <span class="fm-icon ${visual.cls}">${icon(visual.icon)}</span>
            <span class="fm-main">
              <span class="fm-name">${esc(query ? entry.path : entry.name)}</span>
              <span class="fm-meta">${esc(meta)}</span>
            </span>
            <button class="fm-more" type="button" aria-label="Actions for ${esc(entry.name)}">${icon('more')}</button>
          </div>`;
        })
        .join('')}</div>`;
    }
    const shared = state.storageMode === 'shared';
    const sharedPath = state.storageSharedBase || (state.nativeStorage && state.nativeStorage.storageRoot) || 'Documents/Mugil';
    body.innerHTML = `
      ${workdirCardHtml()}
      <div class="fm-toolbar">
        <label class="fm-search">${icon('search')}<input id="fm-search-input" type="search" placeholder="Search files in project" value="${esc(query)}" autocomplete="off" autocapitalize="off" spellcheck="false" /></label>
      </div>
      ${query ? '' : `<div class="crumbs">${crumbsHtml(folder)}</div>`}
      ${listHtml}
      ${
        total > 0 && !query
          ? `<div class="fm-import-note">${icon('shield')}<span>${
              shared
                ? `All files access is on — imports are copied into <span class="mono">${esc(sharedPath)}</span>.`
                : 'Limited access — importing opens Android’s system picker and copies the chosen files into this project. No broad storage permission needed.'
            } <button class="link-btn" type="button" data-act="open-storage">Change access</button></span></div>`
          : ''
      }`;
    const search = body.querySelector('#fm-search-input');
    if (search) {
      let timer = null;
      search.addEventListener('input', () => {
        const value = search.value;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          state.filesView.query = value;
          renderPanel();
          const again = $('#fm-search-input');
          if (again) {
            again.focus();
            again.setSelectionRange(again.value.length, again.value.length);
          }
        }, 180);
      });
      search.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape') {
          state.filesView.query = '';
          renderPanel();
        }
      });
    }
    body.querySelectorAll('[data-crumb]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.filesView.folder = btn.getAttribute('data-crumb') || '';
        state.filesView.query = '';
        renderPanel();
      });
    });
    bindFileList(body);
  } else if (tab === 'diff') {
    const diff = state.diffs.find((d) => d.rel === state.diffView.rel);
    if (state.panel.view === 'detail' && diff) {
      body.innerHTML = `<div class="diff-detail"><div class="row between text-xs muted"><span class="pill ${
        diff.action === 'created' ? 'green' : diff.action === 'deleted' ? 'red' : 'blue'
      }">${esc(diff.action)}</span><span>${esc(diff.rel)}</span></div>${renderDiffDetailHtml(diff)}</div>`;
      const scroll = body.querySelector('#diff-scroll');
      if (scroll) {
        // keep top on first render
      }
    } else {
      state.panel.view = 'list';
      body.innerHTML = diffListHtml();
    }
  }

  // --------------------------------------------------------------- events
  head.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-tab');
      if (next === 'files') {
        state.panel.tab = 'files';
        state.panel.view = 'list';
      } else {
        state.panel.tab = 'diff';
        state.panel.view = state.diffView.rel ? 'detail' : 'list';
      }
      renderPanel();
      if (next === 'diff') refreshDiffs();
      else refreshFiles();
    });
  });
  head.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', () => void handlePanelAction(btn.getAttribute('data-act'), btn));
  });
  body.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', () => void handlePanelAction(btn.getAttribute('data-act'), btn));
  });
  body.querySelectorAll('[data-diff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.diffView.rel = btn.getAttribute('data-diff');
      state.panel.view = 'detail';
      renderPanel();
    });
  });
  body.querySelectorAll('[data-revert-hunk]').forEach((btn) => {
    btn.addEventListener('click', () => {
      void revertHunk(btn.getAttribute('data-rel'), btn.getAttribute('data-revert-hunk'));
    });
  });
  const editor = body.querySelector('#file-editor');
  if (editor) {
    editor.addEventListener('input', () => {
      state.filesView.editText = editor.value;
    });
    setTimeout(() => editor.focus(), 30);
  }
}

async function handlePanelAction(act, btn) {
  const view = state.filesView;
  switch (act) {
    case 'collapse-panel':
      closePanel();
      break;
    case 'import-files':
      if (filesInput()) {
        filesInput().value = '';
        filesInput().click();
      }
      break;
    case 'new-item':
      showNewMenu();
      break;
    case 'open-storage':
      actions.openSheet?.('storage');
      break;
    case 'viewer-back':
      state.panel.view = 'list';
      state.filesView.file = null;
      state.filesView.editing = false;
      renderPanel();
      break;
    case 'edit-file':
      view.editing = true;
      view.editText = view.text;
      renderPanel();
      break;
    case 'cancel-edit':
      view.editing = false;
      renderPanel();
      break;
    case 'save-file':
      await saveCurrentFile();
      break;
    case 'copy-file':
      await copyText(view.text || '', 'File copied');
      break;
    case 'export-file':
      await exportCurrentFile();
      break;
    case 'more-file':
      openItemActions(view.file, false);
      break;
    case 'diff-back':
      state.panel.view = 'list';
      state.diffView.rel = null;
      renderPanel();
      break;
    case 'diff-open-file':
      if (state.diffView.rel) await openFileInPanel(state.diffView.rel);
      break;
    case 'refresh-diffs':
      if (btn) btn.disabled = true;
      await refreshDiffs();
      break;
    case 'undo-edit':
      await undoLastEdit();
      break;
    case 'browse-files':
      state.panel.tab = 'files';
      state.panel.view = 'list';
      renderPanel();
      break;
    default:
      break;
  }
}

// ------------------------------------------------------------------ binding

export function bindPanels() {
  const el = panelEl();
  const grip = $('#panel-grip');
  if (el) el.hidden = true;

  $('#rail-files')?.addEventListener('click', () => togglePanel('files'));
  $('#rail-diff')?.addEventListener('click', () => togglePanel('diff'));

  if (grip) {
    let drag = null;
    grip.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      const startHeight = el.getBoundingClientRect().height;
      drag = { startY: ev.clientY, startHeight, moved: false };
      try {
        grip.setPointerCapture(ev.pointerId);
      } catch {
        // ignore
      }
    });
    grip.addEventListener('pointermove', (ev) => {
      if (!drag) return;
      const dy = drag.startY - ev.clientY;
      if (Math.abs(dy) > 4) drag.moved = true;
      if (!drag.moved) return;
      const viewport = window.innerHeight || 700;
      const next = Math.max(220, Math.min(viewport * 0.86, drag.startHeight + dy));
      el.style.setProperty('--panel-h', `${Math.round(next)}px`);
    });
    const end = (ev) => {
      if (!drag) return;
      const wasMoved = drag.moved;
      drag = null;
      try {
        grip.releasePointerCapture(ev.pointerId);
      } catch {
        // ignore
      }
      if (!wasMoved) {
        const viewport = window.innerHeight || 700;
        const current = el.getBoundingClientRect().height;
        setPanelHeight(current > viewport * 0.68 ? viewport * 0.52 : viewport * 0.86, { snap: true });
        return;
      }
      const height = el.getBoundingClientRect().height;
      const viewport = window.innerHeight || 700;
      if (height < viewport * 0.24) {
        setPanelHeight(viewport * 0.52, { snap: true });
      } else {
        setPanelHeight(height, { snap: true });
      }
    };
    grip.addEventListener('pointerup', end);
    grip.addEventListener('pointercancel', end);
  }

  const input = filesInput();
  if (input) {
    input.addEventListener('change', () => {
      void importPickedFiles(input.files);
      input.value = '';
    });
  }

  window.addEventListener('resize', () => {
    if (!state.panel.open) return;
    if (state.panel.height) {
      const viewport = window.innerHeight || 700;
      state.panel.height = Math.max(220, Math.min(Math.round(viewport * 0.86), state.panel.height));
    }
    applyPanelHeight();
  });
}
