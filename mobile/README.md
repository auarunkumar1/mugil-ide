# Mugil for Android

A standalone, local-first Android app: a focused chat UI with collapsible **Files** and **Changes** panes, a prominent **token counter**, **skill gallery**, **model browser**, **API-key setup**, and Android-friendly storage with **limited** or **all files** access.

The agent, token pipeline, sessions and project storage all run inside the app via an embedded Node 24 runtime ([`@capawesome/capacitor-nodejs`](https://github.com/capawesome-team/capacitor-plugins)). The same Mugil server and token-efficiency core power the desktop/CLI build — no Mugil account or PC is required.

Repository: <https://github.com/auarunkumar1/mugil-ide>

## What is in the app

| Area | Details |
| --- | --- |
| Chat | Streaming answers, markdown/code blocks with copy, collapsible tool cards, thinking blocks, Allow/Deny approval prompts, Stop, New chat |
| Files pane | Collapsible bottom pane above the composer. Browse, search, view (images/PDF/media too), create, edit, rename, delete, import with Android's system picker, export/share |
| Changes pane | Collapsible diff reviewer. Per-file diff stats, hunk view, Revert hunk, Undo last edit |
| Token counter | Always visible in the header with a context ring. Tap for input/output, cache hits, savings breakdown, estimated spend, read-ledger stats and context checkpoints |
| Skills | Installed/Gallery tabs, categories, search, detail view with instructions, install/uninstall, enable/disable |
| Models & keys | Friendly provider cards: **Custom provider** (any OpenAI-compatible Base URL, optional key, optional Model ID) first, then OpenRouter, OpenAI, Anthropic, OpenCode, Vercel AI Gateway, Together AI, Cloudflare, Ollama, LM Studio and llama.cpp. Every provider has a Base URL override; password field with show/hide; model browser with search, provider/type filters and **Add model manually** |
| Projects | Multiple projects, clear **working directory** display with copy path, create/switch/delete. Every project gets its own folder — duplicate names are auto-suffixed (`-2`, `-3`, …) |
| Storage | **Limited access** (default, no permissions): system picker copies imports into private app storage. **All files access** (optional): projects live directly in `Documents/Mugil` on shared storage |
| Appearance | System / Dark / Light theme, safe-area and soft-keyboard aware layout |
| Source link | GitHub repo linked from the menu, About sheet and empty chat |

### Mobile profile

Tools that need a desktop OS are hidden from the model in the mobile profile: `run_command`, `browser`, `lsp`, plus stdio MCP servers, diagnostics and built-in llama.cpp. File read/write/edit/patch, search, codegraph, todos, skills, question, web fetch/search, image generation and `read_blob` remain available. Cloud providers work with your own API key.

## Storage & permissions

- **Limited access (default):** importing opens Android's system file picker (Storage Access Framework). No broad storage permission is requested. Imported files are copied into the app's private project folder (`/data/user/0/dev.mugil.app/files/home/projects/<project>`).
- **All files access (optional):** the Files access screen opens Android's *All files access* settings page (`MANAGE_EXTERNAL_STORAGE` on Android 11+; legacy storage permission on Android 8–10). Once granted, Mugil can create projects directly in `/storage/emulated/0/Documents/Mugil/<project>`.
- Switching storage location opens a `default` project in the new location; existing projects stay where they are (switch back to see them).
- The working directory is shown in the Files pane, Projects sheet, Files access sheet and empty chat, and the top-bar label opens the project switcher.
- API keys, chats and projects are not copied by Android cloud backup.
- Because users can point the Custom provider (or any Base URL override) at a local/LAN `http://` endpoint (for example Ollama on `192.168.x.x`), the app permits cleartext traffic. Use `https://` for cloud providers so keys are encrypted in transit.

## Custom providers (any Base URL)

Open **API keys → Custom provider** (or **Menu → API keys** on desktop, or **Welcome → Cloud AI → Custom**):

- **Base URL** (required): full OpenAI-compatible endpoint ending in `/v1`, e.g. `https://api.deepseek.com/v1`, `https://api.groq.com/openai/v1`, `https://api.x.ai/v1`, `https://api.mistral.ai/v1`, a proxy, or `http://192.168.1.20:11434/v1` for Ollama on your LAN.
- **API key**: optional for local endpoints; sent as `Authorization: Bearer <key>` when present.
- **Model ID** (optional): e.g. `deepseek-chat`. If omitted, Mugil probes `<Base URL>/models`; you can also add a model manually from the mobile model browser (**+**) or desktop model picker.

Every built-in provider card also has a Base URL field so you can override the official endpoint (official domain/subdomain or a loopback proxy). Arbitrary third-party hosts are accepted only on the Custom provider (`CUSTOM_BASE_URL`) and local providers (Ollama/LM Studio/llama.cpp) — that preserves the fail-closed guard that stops a prompt from redirecting a built-in provider's key to an attacker host. Environment variables: `AI_PROVIDER=custom`, `CUSTOM_BASE_URL`, `CUSTOM_API_KEY`, `CUSTOM_MODEL` / `CUSTOM_MODELS`; per-provider endpoint overrides use the existing `*_BASE_URL` variables. Custom models are stored in the same app config and follow the same token/caching pipeline.

## Sync

This release is standalone. Projects are plain folders (private app storage or `Documents/Mugil`), ready for Git-based sync to a PC in a future update. There is no fake sync button; the Settings and About sheets state this explicitly.

## Build and run

Requirements: Node 24+, JDK 21, Android SDK (platform 37, build-tools 36+, CMake 3.22.1 — Gradle installs what it needs if licenses are accepted). The embedded Node binaries are downloaded by the `@capawesome/capacitor-nodejs` Gradle task.

From the repository root:

```bash
# 1. Install JS dependencies (root + mobile Capacitor shell)
npm install
npm install --prefix mobile

# 2. Build the workspace, bundle the Android Node project + shell UI,
#    and copy them into the native project
npm run android:sync

# 3. Build the debug APK
npm --prefix mobile run build:debug
# or: npm run android:apk

# 4. Install on a connected device (USB debugging enabled)
adb install -r mobile/android/app/build/outputs/apk/debug/app-arm64-v8a-debug.apk
adb shell monkey -p dev.mugil.app -c android.intent.category.LAUNCHER 1
```

`mobile/android/local.properties` (ignored) must point at your SDK (`sdk.dir=...`) or `ANDROID_HOME` must be set.

### Layout

```
mobile/
  shell/                 Capacitor launch screen (starts Node, hands WebView to /m)
  capacitor.config.json  appId dev.mugil.app, allowNavigation 127.0.0.1/localhost
  scripts/build-debug.mjs
  android/               Capacitor 9 native project (customized manifest, icons, StorageBridge)
  www/                   generated: shell + nodejs/{index.js,server.cjs,tiktoken_bg.wasm}
packages/cli/src/mobile/ Android UI sources (ES modules + CSS + HTML, bundled by embed-mobile-ui.mjs)
packages/cli/src/server/mobileUi.generated.ts   generated embedded UI for /m
scripts/build-android-node.mjs                  esbuild bundle of server + core for Node 24
scripts/android-stubs/child_process.cjs         mobile import shim (throws only if called)
```

### How startup works

1. Capacitor loads the local shell (`https://localhost`).
2. The shell reads `MugilAndroid.getStorageStatus()` (native JS interface), starts the Node runtime with `MUGIL_IDE_PROFILE=mobile` and `MUGIL_IDE_SHARED_PROJECTS_DIR`, and waits for `ready`.
3. `mobile/www/nodejs/index.js` sets `HOME` from `bridge.app.datadir()`, chooses the storage base from `storage-mode.txt` (private app storage or `Documents/Mugil`), restores `last-workspace.txt`, requires the bundled `server.cjs`, and starts the Mugil server on `127.0.0.1:<random>`.
4. The Node process posts `server-ready { port, token }`; the shell navigates the WebView to `http://127.0.0.1:<port>/m?token=...` (allowed by `server.allowNavigation`). The HTML exchanges the token for an HttpOnly cookie and loads the mobile UI.
5. Android hardware/gesture back calls `window.__mugilMobileBack()` to close overlays first; exported files fall back to the system browser when Web Share is unavailable.

### Tests

```bash
# Server/mobile profile unit tests (mobile.test.ts: auth, endpoints, storage modes, WS snapshot)
cd packages/cli && NODE_OPTIONS=--experimental-vm-modules npx jest tests/mobile.test.ts --runInBand --forceExit

# Browser smoke of the /m UI with a scripted model (needs Chrome or Edge)
npm run smoke:mobile
```

### What was verified on a Pixel 10a (Android 16 / SDK 37)

- Debug APK installs over USB, cold-starts, starts the embedded Node server and loads `/m` inside the app WebView (not the browser); app survives going to the background and returning from an external link.
- API key/model selection and real streamed chat through OpenCode (DeepSeek model) with tool calls (`read_file`, `write_file`) and token accounting (cache hits, savings, cost) work on device.
- Files access flow: first prompt, granting **All files access** in Android Settings, automatic switch to `/storage/emulated/0/Documents/Mugil`, and a clearly displayed working directory in the header, empty chat, Files pane, Files access sheet and Projects sheet.
- Unique project folders on shared storage: creating `collision-test`, then the same name again, produced `collision-test-2` and `collision-test-3`; switching, deleting and persistence across relaunch were verified.
- Files pane create/edit, skill gallery install/uninstall, hardware back closing overlays instead of exiting, and the GitHub link opening externally were exercised on device.
- On the final build, a real prompt through the OpenCode provider returned `OK` with token accounting updating; the Custom provider card showed the required Base URL and optional Model ID fields (11 providers listed). Desktop headless checks covered Welcome → Custom Base URL → chat → Stop → next prompt, and Accounts & Keys Base URL editing.
- The headless `npm run smoke:mobile` test covers the full scripted chat turn (approval modal, tool card, diff pane, token sheet, Stop/error recovery, custom provider via Base URL, reload restore) at a 390×844 viewport.

### Known limitations

- Release APK splits (`arm64-v8a`: ~52.5 MB, `armeabi-v7a`: ~51.3 MB) use `useLegacyPackaging = true` for smaller direct downloads from GitHub Releases; Play Store `.aab` packaging is not configured yet.
- No foreground service yet: very long turns with the screen off may be affected by Android background limits (the Node thread stays warm while the process lives).
- No Git sync yet (planned).
- Step debugger, shell, browser automation, MCP stdio and on-device llama.cpp are desktop-only and hidden on mobile.
