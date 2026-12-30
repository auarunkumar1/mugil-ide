# Mugil for Android (`v0.11.2`)

**Your token-efficient AI coding agent — now running locally on Android.**

Mugil for Android packages the same local-first server, tool pipeline, read ledger, compaction engine, and prompt-cache accounting as desktop Mugil IDE inside a standalone Capacitor 9 app powered by an embedded **Node 24** runtime (`@capawesome/capacitor-nodejs`). No Mugil account, cloud proxy, or paired PC is required.

- **Download:** [GitHub Releases — `v0.11.2`](https://github.com/auarunkumar1/mugil-ide/releases/tag/v0.11.2)
  - `mugil-ide-v0.11.2-android-arm64-v8a.apk` — **52.51 MB** (recommended for almost all modern Android phones)
  - `mugil-ide-v0.11.2-android-armeabi-v7a.apk` — **51.26 MB** (older 32-bit Android devices)
- **Source & docs:** [github.com/auarunkumar1/mugil-ide](https://github.com/auarunkumar1/mugil-ide) · [mobile/README.md](../mobile/README.md)

---

## Screenshots

<table>
  <tr>
    <td align="center" width="33%"><img src="./assets/android-launch.png" alt="Mugil launch screen" width="240" /><br /><sub><b>Launch screen</b> — unified Concept B logo on obsidian</sub></td>
    <td align="center" width="33%"><img src="./assets/android-chat.png" alt="Mugil chat and tool card" width="240" /><br /><sub><b>Chat &amp; tools</b> — streaming answers, markdown, code copy, approval prompts</sub></td>
    <td align="center" width="33%"><img src="./assets/android-files.png" alt="Mugil Files pane" width="240" /><br /><sub><b>Files pane</b> — browse, edit, import/export, clear working dir</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="./assets/android-changes.png" alt="Mugil Changes diff pane" width="240" /><br /><sub><b>Changes pane</b> — per-file diffs, hunk revert, undo</sub></td>
    <td align="center" width="33%"><img src="./assets/android-tokens.png" alt="Mugil Token usage sheet" width="240" /><br /><sub><b>Token usage</b> — live context ring, cache hits, savings &amp; spend</sub></td>
    <td align="center" width="33%"><img src="./assets/android-providers.png" alt="Mugil API keys and Custom provider" width="240" /><br /><sub><b>Providers &amp; keys</b> — Custom OpenAI-compatible Base URL first</sub></td>
  </tr>
</table>

<sub>Captured from the live Mugil mobile UI (<code>/m</code> + launch shell) at 390×844 @2x.</sub>

---

## What's Included in v0.11.2

### Standalone Mobile Experience
- **Chat-first UI (`/m`):** streaming answers, syntax-clean markdown & code blocks with Copy, collapsible tool/thinking cards, Allow/Deny approval prompts, Stop/error recovery, and session restore across reloads.
- **Files & Changes panes:** collapsible bottom panes above the composer — browse/search/edit files, import with Android's system picker (SAF), export/share, inspect per-file diffs, revert individual hunks, and undo last edit.
- **Always-visible Token Ring:** tap to open input/output totals, provider prompt-cache hits, Mugil savings breakdown (YAGNI / Caveman / Read Ledger / Smart Cache), estimated spend, and context checkpoints.
- **Skills & Models:** gallery/installed skill tabs with search and install/uninstall; model browser with provider/type filters, pricing/context metadata, and **Add model manually**.
- **Any OpenAI-compatible provider:** **Custom provider** appears first (any Base URL, optional API key for local/LAN servers like Ollama on your Wi-Fi, optional Model ID), alongside OpenRouter, OpenAI, Anthropic, OpenCode, Vercel AI Gateway, Together AI, Cloudflare Workers AI, Ollama, LM Studio, and llama.cpp — each with Base URL override support.

### Unified Brand & UI Polish
- **New Concept B logo** across desktop (`mugil.ico` + `/favicon.ico` + header), web/PWA (`icon-{192,512,maskable-512}.png`), Linux `.deb` (`.desktop` + icons), and Android (adaptive vector icon, Android 13+ monochrome themed icon, dark obsidian splash screen).
- **Cohesive Teal UI:** **Mugil Teal** is now the default theme on desktop too (GitHub Dark and all other themes remain in the Menu), yellow UI accents have been shifted to teal on both platforms, and desktop Send button contrast is now `#042f2e` on `#5eead4`.

### ~86% Smaller APK Download
Earlier debug APKs bundled three uncompressed `libnode.so` ABIs into a single **381.9 MB** archive. `v0.11.2` ships:
- Per-ABI splits: **`arm64-v8a` (52.51 MB)** and **`armeabi-v7a` (51.26 MB)**
- `useLegacyPackaging = true` (compresses `libnode.so` from ~118 MB → ~40 MB inside direct-download APKs)
- `shrinkResources true` on release builds
- Minified `server.cjs` (**7.6 MB → 4.7 MB**, −38%) and embedded mobile UI JS (**191.7 KB → 127.1 KB**, −34%)

### Privacy & Storage
- **Limited access (default, zero storage permissions):** Android's system picker copies imported files into app-private storage.
- **All files access (optional):** create and manage projects directly in `/storage/emulated/0/Documents/Mugil/<project>`.
- **Local-only secrets:** API keys, chats, and projects stay on the device (Android cloud backup disabled).

---

## Install & Verify

1. Download **`mugil-ide-v0.11.2-android-arm64-v8a.apk`** from the [`v0.11.2` release](https://github.com/auarunkumar1/mugil-ide/releases/tag/v0.11.2) (or verify its checksum against `SHA256SUMS.txt`).
2. Install via your file manager (allow *Install unknown apps* if prompted) or over USB:
   ```bash
   adb install -r mugil-ide-v0.11.2-android-arm64-v8a.apk
   ```
3. Open **Mugil**, tap the menu → **API keys**, configure **Custom provider** or any built-in provider, pick a model, and start building.

> **Note:** Desktop-only tools (`run_command`, `browser`, `lsp`, stdio MCP, built-in `llama.cpp`) are intentionally hidden in the mobile profile. `v0.11.2` APKs are built in CI with debug signing until release keystore secrets are configured — future updates signed with the same release keystore will upgrade in place.
