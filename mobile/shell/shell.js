// Capacitor launch shell: boots the embedded Node runtime and hands the
// WebView over to the local Mugil server (http://127.0.0.1:<port>/m?token=...).

import { Nodejs } from '@capawesome/capacitor-nodejs';

const statusEl = document.getElementById('status');
const progressEl = document.getElementById('progress');
const errorCard = document.getElementById('error-card');
const errorTitle = document.getElementById('error-title');
const errorDetail = document.getElementById('error-detail');
const retryBtn = document.getElementById('retry-btn');
const taglineEl = document.getElementById('tagline');

let navigated = false;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function setStatus(text) {
  if (statusEl) statusEl.textContent = text;
}

function showError(title, detail) {
  if (navigated) return;
  if (progressEl) progressEl.hidden = true;
  if (statusEl) statusEl.hidden = true;
  if (taglineEl) taglineEl.hidden = true;
  if (errorTitle) errorTitle.textContent = title || 'Mugil couldn’t start';
  if (errorDetail) errorDetail.textContent = detail || 'Please close the app and open it again.';
  if (errorCard) errorCard.hidden = false;
}

function openUi(info) {
  if (navigated) return;
  if (!info || !info.port || !info.token) return;
  navigated = true;
  setStatus('Opening Mugil…');
  const url = `http://127.0.0.1:${info.port}/m?token=${encodeURIComponent(info.token)}`;
  window.location.replace(url);
}

async function requestServer() {
  try {
    await Nodejs.send({ eventName: 'get-server' });
  } catch {
    // Node runtime not ready yet; the ready event or poll will retry.
  }
}

async function readNativeStorage() {
  for (let i = 0; i < 30; i += 1) {
    try {
      if (window.MugilAndroid && typeof window.MugilAndroid.getStorageStatus === 'function') {
        return JSON.parse(String(window.MugilAndroid.getStorageStatus()));
      }
    } catch {
      return null;
    }
    await sleep(50);
  }
  return null;
}

async function boot() {
  retryBtn?.addEventListener('click', () => window.location.reload());
  const nativeStorage = await readNativeStorage();

  await Nodejs.addListener('message', (event) => {
    const name = event && event.eventName;
    const arg = event && Array.isArray(event.args) ? event.args[0] : null;
    if (name === 'server-ready') {
      openUi(arg);
    } else if (name === 'server-error') {
      showError('Mugil couldn’t start', (arg && arg.message) || 'The local engine stopped unexpectedly.');
    } else if (name === 'server-status' && arg && arg.phase === 'error') {
      showError('Mugil couldn’t start', 'The local engine reported an error. Close and reopen the app.');
    }
  });

  await Nodejs.addListener('ready', () => {
    setStatus('Starting your private engine…');
    void requestServer();
  });

  const env = { MUGIL_IDE_PROFILE: 'mobile' };
  if (nativeStorage && nativeStorage.storageRoot) {
    env.MUGIL_IDE_SHARED_PROJECTS_DIR = String(nativeStorage.storageRoot);
  }
  try {
    await Nodejs.start({ env });
  } catch (err) {
    const code = String((err && (err.code || err.message)) || err || '');
    if (!code.includes('NODE_ALREADY_RUNNING')) {
      showError('Mugil couldn’t start', code || 'The embedded Node runtime failed to start.');
      return;
    }
    // Activity recreated while the Node runtime is still alive: reuse it.
    setStatus('Reconnecting to your engine…');
  }

  // Poll until the Node bridge is ready, then ask it for the server address.
  const deadline = Date.now() + 90000;
  let asked = 0;
  while (!navigated && Date.now() < deadline) {
    try {
      const state = await Nodejs.isReady();
      if (state && state.ready) {
        await requestServer();
        asked += 1;
        if (asked > 60) {
          showError('Mugil is taking too long', 'The engine started but did not report an address. Try again.');
          return;
        }
      }
    } catch {
      // keep polling
    }
    await sleep(300);
  }
  if (!navigated) {
    showError('Mugil is taking too long', 'The local engine did not become ready. Try again, or reopen the app.');
  }
}

window.addEventListener('error', (event) => {
  if (!navigated && event && event.message) {
    showError('Mugil couldn’t start', String(event.message));
  }
});

void boot();
