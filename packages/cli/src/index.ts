#!/usr/bin/env node
import 'dotenv/config';
import { statSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { Command } from 'commander';
import {
  VERSION,
  createEngine,
  deleteUserEnvKeys,
  loadConfig,
  loadUserEnvIntoProcess,
  readUserEnv,
  userEnvPath,
  llamacpp,
} from '@mugil-ide/core';
import { runOnce } from './run.js';
import { startIdeServer } from './server/server.js';
import { applyWindowsFirewallRule, getFirewallStatus } from './server/firewall.js';
import { PROVIDERS, maskKey } from './providers.js';
import { bold, cyan, green, dim } from './terminal/ansi.js';
import { createShutdownHandler } from './shutdown.js';

loadUserEnvIntoProcess();

const program = new Command();

program
  .name('mugil-ide')
  .description(
    'Mugil IDE — token-efficient AI IDE: PTY + xterm.js UI, refines prompts, caches aggressively, hands off models automatically.',
  )
  .version(VERSION);

program
  .command('ui')
  .description('Launch the modern PTY + xterm.js Web UI')
  .argument('[dir]', 'project directory path to open as workspace', '.')
  .option('-p, --port <number>', 'server port (default: random open port)')
  .option('-h, --host <string>', 'server host (default: all interfaces with session token auth)')
  .option('-r, --remote', 'allow streaming to devices on the local network (enabled by default)')
  .option('--no-remote', 'restrict server strictly to localhost (disables LAN streaming)')
  .option('-m, --model <id>', 'initial model id')
  .option('--no-open', 'do not automatically open the browser')
  .action(
    async (
      dir: string,
      options: { port?: string; host?: string; model?: string; open?: boolean; remote?: boolean },
    ) => {
      if (dir && dir !== '.') {
        try {
          process.chdir(path.resolve(dir));
        } catch (err) {
          program.error(
            `error: invalid project directory ${dir}: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
      await launchUi(options);
    },
  );

program
  .command('run')
  .description('Run a single prompt and print the result')
  .argument('[prompt...]', 'prompt text')
  .option('-m, --model <id>', 'preferred model id')
  .option('-b, --budget <tokens>', 'token budget for refinement')
  .option('--json', 'output raw JSON')
  .option('--no-refine', 'skip token refinement')
  .option('--no-cache', 'skip the cache')
  .option('--no-ponytail', 'disable output minimization')
  .option('--output-budget <tokens>', 'cap completion tokens (ponytail)')
  .option('-t, --thinking <level>', 'thinking/reasoning level: off | low | medium | high')
  .action(async (promptParts: string[], options: Record<string, unknown>) => {
    const prompt = promptParts.join(' ');
    if (!prompt) {
      program.error('error: prompt required for "run" (e.g. mugil-ide run "write a parser")');
    }
    const engine = createEngine(loadConfig());
    await runOnce(engine, prompt, options);
    await engine.backend.close();
  });

program
  .command('update')
  .description('Check for module/package updates and apply them')
  .option('--check', 'only report; do not apply anything')
  .option('--watch', 'run the check/apply cycle periodically (implies apply)')
  .option('--interval <seconds>', 'periodic interval when --watch', '3600')
  .option('--registry <url>', 'module rules registry URL (or MUGIL_IDE_MODULES_REGISTRY)')
  .option('--no-npm', 'skip the npm package version check')
  .action(async (options: Record<string, unknown>) => {
    const { UpdateManager } = await import('@mugil-ide/core');
    const manager = new UpdateManager({
      registryUrl: typeof options.registry === 'string' ? options.registry : undefined,
      checkNpm: options.npm !== false,
      onError: (err) => console.error(`  ⚠ ${err instanceof Error ? err.message : String(err)}`),
    });
    if (options.watch) {
      const interval = Number(options.interval ?? 3600);
      console.log(`watching for updates every ${interval}s (Ctrl+C to stop)…`);
      manager.watch({
        intervalSeconds: interval,
        onUpdate: (result, applied) => {
          printUpdates(result, applied);
        },
      });
    } else {
      const result = await manager.check();
      const applied =
        result.updates.length > 0 && !options.check ? await manager.apply(result.updates) : [];
      printUpdates(result, applied);
    }
  });

program
  .command('graph')
  .description(
    'Build a code knowledge graph for a project (symbols, imports, call edges) and query it for context',
  )
  .argument('[dir]', 'project root to scan', '.')
  .option('-q, --query <text>', 'find the symbols most relevant to a task (context injection)')
  .option('-o, --output <file>', 'write the serialized graph as JSON')
  .option('--top <n>', 'number of results for --query', '10')
  .action(async (dir: string, options: { query?: string; output?: string; top?: string }) => {
    const { buildCodeGraph, queryCodeGraph } = await import('@mugil-ide/core');
    const root = path.resolve(dir);
    const graph = buildCodeGraph(root);
    if (options.query) {
      const results = queryCodeGraph(graph, options.query, { top: Number(options.top ?? 10) });
      console.log(`\n  codegraph — ${results.length} relevant symbols for "${options.query}"\n`);
      for (const { symbol, score } of results) {
        console.log(
          `  [${String(score).padStart(3)}] ${symbol.file}:${symbol.line}  ${symbol.signature}`,
        );
        const head = symbol.snippet.split('\n').slice(0, 2).join(' ');
        console.log(`        ${head.slice(0, 110)}`);
      }
      console.log('');
    } else if (options.output) {
      writeFileSync(options.output, JSON.stringify(graph, null, 2));
      console.log(
        `\n  codegraph: ${graph.stats.files} files · ${graph.stats.symbols} symbols · ${graph.stats.importEdges} imports · ${graph.stats.callEdges} calls → ${options.output}\n`,
      );
    } else {
      console.log(`\n  codegraph — ${path.basename(root) || root}`);
      console.log(`  files:    ${graph.stats.files}`);
      console.log(`  symbols:  ${graph.stats.symbols}`);
      console.log(`  imports:  ${graph.stats.importEdges} edges`);
      console.log(`  calls:    ${graph.stats.callEdges} edges (same-file)`);
      console.log(
        `  languages: ${Object.entries(graph.stats.languages)
          .map(([l, n]) => `${l} (${n})`)
          .join(', ')}`,
      );
      console.log('  hint: --query "<task>" returns the relevant code for context\n');
    }
  });

program
  .command('logout')
  .description('Remove a saved API key for a provider (--all removes every key, --unused removes inactive keys)')
  .argument('[provider]', 'provider id (e.g. openrouter, opencode, openai, anthropic, vercel, cloudflare, together, ollama, lmstudio)')
  .option('--all', 'remove all saved provider keys')
  .option('--unused', 'remove all saved keys except the currently active provider')
  .action(async (provider: string | undefined, options: { all?: boolean; unused?: boolean }) => {
    const env = readUserEnv();
    const activeProvider = process.env.AI_PROVIDER || env.AI_PROVIDER || 'openrouter';
    const keysToDelete: string[] = [];

    if (options.all) {
      for (const p of PROVIDERS) {
        if (p.keyVar) keysToDelete.push(p.keyVar);
        if (p.baseVar) keysToDelete.push(p.baseVar);
      }
      keysToDelete.push('AI_PROVIDER');
    } else if (options.unused) {
      for (const p of PROVIDERS) {
        if (p.id !== activeProvider) {
          if (env[p.keyVar] || process.env[p.keyVar]) keysToDelete.push(p.keyVar);
          if (p.baseVar && (env[p.baseVar] || process.env[p.baseVar])) keysToDelete.push(p.baseVar);
        }
      }
    } else if (provider) {
      const p = PROVIDERS.find((x) => x.id === provider || x.keyVar === provider);
      if (p) {
        if (p.keyVar) keysToDelete.push(p.keyVar);
        if (p.baseVar) keysToDelete.push(p.baseVar);
      } else {
        keysToDelete.push(provider);
      }
    } else {
      program.error(
        `error: provide a provider (${PROVIDERS.map((p) => p.id).join(' | ')}) or --unused or --all`,
      );
    }

    const { file, removed } = deleteUserEnvKeys(keysToDelete);
    for (const k of keysToDelete) {
      delete process.env[k];
    }
    if (removed.length === 0) {
      console.log(`  nothing to remove — no matching saved keys in ${file}`);
      return;
    }
    console.log(`  removed ${removed.join(', ')} from ${file}`);
  });

program
  .command('keys')
  .description('Show configured provider API keys, or delete unused/specific keys')
  .option('-d, --delete <provider>', 'delete key and config for a specific provider')
  .option('--delete-unused', 'delete all configured keys except the active provider')
  .option('--delete-all', 'delete all configured keys')
  .action((options: { delete?: string; deleteUnused?: boolean; deleteAll?: boolean }) => {
    const env = readUserEnv();
    const file = userEnvPath();
    const activeProvider = process.env.AI_PROVIDER || env.AI_PROVIDER || 'openrouter';

    if (options.deleteAll) {
      const keysToDelete: string[] = [];
      for (const p of PROVIDERS) {
        if (p.keyVar) keysToDelete.push(p.keyVar);
        if (p.baseVar) keysToDelete.push(p.baseVar);
      }
      keysToDelete.push('AI_PROVIDER');
      const { removed } = deleteUserEnvKeys(keysToDelete);
      for (const k of keysToDelete) delete process.env[k];
      console.log(`\n  removed all API keys (${removed.join(', ') || 'none found'}) from ${file}\n`);
      return;
    }

    if (options.deleteUnused) {
      const keysToDelete: string[] = [];
      for (const p of PROVIDERS) {
        if (p.id !== activeProvider) {
          if (env[p.keyVar] || process.env[p.keyVar]) keysToDelete.push(p.keyVar);
          if (p.baseVar && (env[p.baseVar] || process.env[p.baseVar])) keysToDelete.push(p.baseVar);
        }
      }
      const { removed } = deleteUserEnvKeys(keysToDelete);
      for (const k of keysToDelete) delete process.env[k];
      if (removed.length === 0) {
        console.log(`\n  no unused keys found to remove (active provider: ${activeProvider})\n`);
      } else {
        console.log(
          `\n  removed unused keys (${removed.join(', ')}) from ${file} (retained active provider: ${activeProvider})\n`,
        );
      }
      return;
    }

    if (options.delete) {
      const provId = options.delete;
      const p = PROVIDERS.find((x) => x.id === provId || x.keyVar === provId);
      const keysToDelete = p ? [p.keyVar, ...(p.baseVar ? [p.baseVar] : [])] : [provId];
      const { removed } = deleteUserEnvKeys(keysToDelete);
      for (const k of keysToDelete) delete process.env[k];
      if (removed.length === 0) {
        console.log(`\n  no saved key found for "${provId}" in ${file}\n`);
      } else {
        console.log(`\n  removed ${removed.join(', ')} from ${file}\n`);
      }
      return;
    }

    console.log(`\n  Mugil IDE API Key Manager — ${file}`);
    console.log(`  Active Provider: ${activeProvider}\n`);
    let any = false;
    let unusedCount = 0;
    for (const p of PROVIDERS.filter((x) => !x.custom)) {
      const value = env[p.keyVar] || process.env[p.keyVar];
      if (value) {
        any = true;
        const isActive = p.id === activeProvider;
        const status = isActive ? '[ACTIVE]' : '[UNUSED]';
        if (!isActive) unusedCount++;
        console.log(`  ${status.padEnd(9)} ${p.id.padEnd(14)} ${maskKey(value)}`);
      } else {
        console.log(`  ${'[—]'.padEnd(9)} ${p.id.padEnd(14)} — not configured`);
      }
    }
    for (const p of PROVIDERS.filter((x) => x.custom)) {
      const base =
        env[p.keyVar] ||
        process.env[p.keyVar] ||
        (p.baseVar ? env[p.baseVar] || process.env[p.baseVar] : undefined);
      if (base) {
        any = true;
        const isActive = p.id === activeProvider;
        const status = isActive ? '[ACTIVE]' : '[UNUSED]';
        if (!isActive) unusedCount++;
        console.log(`  ${status.padEnd(9)} ${p.id.padEnd(14)} base: ${base}`);
      }
    }
    if (!any) {
      console.log('  none configured — use the web UI API Key Manager modal or mugil-ide login');
    } else if (unusedCount > 0) {
      console.log(
        `\n  💡 Tip: You have ${unusedCount} unused key(s). Run 'mugil-ide keys --delete-unused' to clean them up.`,
      );
    }
    try {
      const mode = statSync(file).mode;
      if (process.platform !== 'win32' && (mode & 0o077) !== 0) {
        console.log(`\n  ⚠ ${file} is readable by others — fix with: chmod 600 "${file}"`);
      }
    } catch {
      // file absent
    }
    console.log('');
  });

program
  .command('docs')
  .description('Generate markdown documentation for a project (periodic with --watch)')
  .argument('[dir]', 'project root to scan', '.')
  .option('-o, --output <file>', 'output markdown file (default: <dir>/DOCUMENTATION.md)')
  .option('-g, --glob <pattern>', 'include glob (repeatable)', collect, [])
  .option('--watch', 'regenerate periodically')
  .option('--interval <seconds>', 'watch interval', '60')
  .action(async (dir: string, options: Record<string, unknown>) => {
    const { generateDocs, watchDocs } = await import('@mugil-ide/docs');
    const docsOptions = {
      root: dir,
      output: typeof options.output === 'string' ? options.output : undefined,
      globs: (options.glob as string[]).length > 0 ? (options.glob as string[]) : undefined,
    };
    const report = (result: {
      output: string;
      filesScanned: number;
      symbols: number;
      tokens: number;
    }): void => {
      console.log(
        `\n  docs: ${result.output}\n  files: ${result.filesScanned} · symbols: ${result.symbols} · ~${result.tokens} tokens\n`,
      );
    };
    if (options.watch) {
      const interval = Number(options.interval ?? 60);
      console.log(
        `Mugil IDE docs: watching ${dir} — regenerating every ${interval}s (Ctrl+C to stop)`,
      );
      watchDocs({ ...docsOptions, intervalSeconds: interval, onGenerated: report });
    } else {
      report(await generateDocs(docsOptions));
    }
  });

const llamacppCmd = program
  .command('llamacpp')
  .description('Manage built-in local llama.cpp runtime and weights');

llamacppCmd
  .command('status')
  .description('Show status of llama-server and hardware probe')
  .option('--json', 'output status as JSON')
  .action(async (opts) => {
    const hw = await llamacpp.probeHardware();
    const isInst = llamacpp.isInstalled();
    const status = llamacpp.LlamaServerManager.instance().status();
    const models = await llamacpp.listInstalledModels();
    if (opts.json) {
      console.log(JSON.stringify({ status, hardware: hw, binaryInstalled: isInst, models }, null, 2));
      return;
    }
    console.log(`\n  ${bold('Built-in Local AI (llama.cpp)')}`);
    console.log(`  State:      ${status.state === 'running' ? green('● running') : dim('○ stopped')}`);
    if (status.baseUrl) console.log(`  Endpoint:   ${cyan(status.baseUrl)}`);
    if (status.modelPath) console.log(`  Model:      ${dim(status.modelPath)}`);
    console.log(`  Binary:     ${isInst ? green('installed') : dim('not installed')}`);
    console.log(`  Hardware:   ${hw.totalRamGb} GB RAM · ${hw.cpuCores} cores · GPU: ${hw.gpu} (${hw.vramGb ?? 0} GB VRAM)`);
    console.log(`  Models:     ${models.length} installed in ${llamacpp.modelsDir()}\n`);
  });

llamacppCmd
  .command('install-binary')
  .description('Download and vendor pinned llama.cpp binary')
  .option('--variant <variant>', 'cpu | cuda | vulkan', 'cpu')
  .action(async (opts) => {
    console.log(`\n  Downloading and unpacking vendored llama.cpp (b${llamacpp.LLAMA_CPP_BUILD}-${opts.variant})...`);
    const bin = await llamacpp.ensureLlamaServerBinary({
      variant: opts.variant,
      onProgress: (p) => {
        if (p.phase === 'download') process.stdout.write(`\r  Downloading: ${p.percent ?? 0}%`);
        if (p.phase === 'extract') process.stdout.write(`\r  Extracting libraries and binary...`);
      },
    });
    console.log(`\n  ${green('✓')} Binary ready at: ${bin}\n`);
  });

llamacppCmd
  .command('pull <catalogId>')
  .description('Download model weights from catalog')
  .action(async (catalogId: string) => {
    const model = llamacpp.MODEL_CATALOG.find((m) => m.id === catalogId);
    if (!model) {
      console.error(`\n  Unknown catalog id: "${catalogId}". Available models:\n`);
      for (const m of llamacpp.MODEL_CATALOG) {
        console.log(`    - ${bold(m.id)} (${m.label}, ${(m.sizeBytes / 1e9).toFixed(2)} GB)`);
      }
      process.exit(1);
    }
    const dest = path.join(llamacpp.modelsDir(), model.hfFile);
    console.log(`\n  Downloading ${model.label} to ${dest}...`);
    await llamacpp.downloadFile({
      url: llamacpp.downloadUrl(model),
      dest,
      sha256: model.sha256,
      onProgress: (p) => {
        process.stdout.write(`\r  Progress: ${p.percent ?? 0}% (${((p.received ?? 0) / 1e6).toFixed(1)} MB)`);
      },
    });
    console.log(`\n  ${green('✓')} Successfully downloaded ${model.label} (${model.hfFile})\n`);
  });

llamacppCmd
  .command('list')
  .description('List installed .gguf models')
  .option('--json', 'output list as JSON')
  .action(async (opts) => {
    const models = await llamacpp.listInstalledModels();
    if (opts.json) {
      console.log(JSON.stringify(models, null, 2));
      return;
    }
    console.log(`\n  Installed models in ${llamacpp.modelsDir()}:`);
    if (models.length === 0) {
      console.log(`    (none installed. Run 'mugil-ide llamacpp pull <catalogId>' or place .gguf files there)`);
    } else {
      for (const m of models) {
        console.log(`    - ${bold(m.file)} (${(m.sizeBytes / 1e9).toFixed(2)} GB)`);
      }
    }
    console.log('');
  });

llamacppCmd
  .command('start <modelOrId>')
  .description('Start llama-server with the specified model')
  .option('-p, --port <number>', 'loopback port (default: 8080-8199 auto)')
  .option('-c, --ctx <number>', 'context window size', '8192')
  .action(async (modelOrId: string, opts) => {
    await llamacpp.reapStaleProcess();
    const mgr = llamacpp.LlamaServerManager.instance();
    let modelPath = modelOrId;
    const cat = llamacpp.MODEL_CATALOG.find((m) => m.id === modelOrId);
    if (cat) modelPath = path.join(llamacpp.modelsDir(), cat.hfFile);
    if (!path.isAbsolute(modelPath)) modelPath = path.join(llamacpp.modelsDir(), modelPath);

    console.log(`\n  Starting llama-server for: ${modelPath}...`);
    const status = await mgr.start({
      modelPath,
      port: opts.port ? Number(opts.port) : undefined,
      ctx: opts.ctx ? Number(opts.ctx) : 8192,
    });
    console.log(`  ${green('✓')} llama-server is running on: ${bold(cyan(status.baseUrl || ''))}`);
    console.log(`  ${dim('Press Ctrl+C to stop.')}\n`);

    const onStop = async () => {
      console.log('\n  Stopping llama-server...');
      await mgr.stop();
      await llamacpp.reapStaleProcess();
      process.exit(0);
    };
    process.on('exit', () => {
      mgr.killSync();
    });
    process.on('beforeExit', () => {
      mgr.killSync();
    });
    process.on('SIGINT', onStop);
    process.on('SIGTERM', onStop);
    process.on('SIGHUP', onStop);
    process.on('SIGQUIT', onStop);
    await new Promise<void>(() => {});
  });

llamacppCmd
  .command('stop')
  .description('Stop running llama-server')
  .action(async () => {
    const mgr = llamacpp.LlamaServerManager.instance();
    await mgr.stop();
    await llamacpp.reapStaleProcess();
    console.log(`\n  ${green('✓')} Stopped llama-server.\n`);
  });

llamacppCmd
  .command('rm <file>')
  .description('Delete an installed model file')
  .action(async (file: string) => {
    await llamacpp.deleteInstalledModel(file);
    console.log(`\n  ${green('✓')} Removed model: ${file}\n`);
  });

// Default behavior when invoked without arguments: launch UI
program
  .argument('[dir]', 'project directory path to open as workspace', '.')
  .action(async (dir?: string) => {
    if (dir && dir !== '.') {
      try {
        process.chdir(path.resolve(dir));
      } catch (err) {
        program.error(
          `error: invalid project directory ${dir}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
    await launchUi({ open: true });
  });

let hasOpenedBrowser = false;

async function openBrowser(url: string): Promise<void> {
  if (hasOpenedBrowser) return;
  hasOpenedBrowser = true;

  const { spawn } = await import('node:child_process');

  if (process.platform === 'darwin') {
    const child = spawn('open', [url], { detached: true, stdio: 'ignore' });
    child.unref();
    return;
  }

  if (process.platform === 'win32') {
    const child = spawn('cmd.exe', ['/c', 'start', '""', url], { detached: true, stdio: 'ignore' });
    child.unref();
    return;
  }

  // Linux: Use gio open first to prevent double-tab issues with Flatpak/Chromium browsers (e.g. Brave)
  try {
    const child = spawn('gio', ['open', url], { detached: true, stdio: 'ignore' });
    child.on('error', () => {
      try {
        const fallback = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' });
        fallback.unref();
      } catch {
        /* ignore */
      }
    });
    child.unref();
  } catch {
    try {
      const fallback = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' });
      fallback.unref();
    } catch {
      /* ignore */
    }
  }
}

async function launchUi(options: {
  port?: string;
  host?: string;
  model?: string;
  open?: boolean;
  remote?: boolean;
}): Promise<void> {
  installCrashGuards();
  await llamacpp.reapStaleProcess();
  const llama = llamacpp.LlamaServerManager.instance();
  process.on('exit', () => {
    llama.killSync();
  });
  process.on('beforeExit', () => {
    llama.killSync();
  });

  const isRemote = options.remote !== false && process.env.MUGIL_IDE_LOCAL_ONLY !== '1';
  const engine = createEngine(loadConfig());
  let shutdownUi: () => Promise<void> = async () => {};
  const server = await startIdeServer({
    port: options.port !== undefined ? Number(options.port) : undefined,
    host: options.host,
    remote: isRemote,
    engine,
    model: options.model,
    // The in-browser "Kill Server" button calls POST /api/shutdown.
    onShutdown: () => void shutdownUi(),
  });

  const launchUrl = server.tokenUrl || server.url;

  // Before printing a LAN QR/URL, check whether the host firewall is likely to
  // block it. Windows gets an explicit y/N prompt that requests UAC approval
  // for a narrowly scoped Private/LocalSubnet rule; non-interactive runs and
  // other platforms get a diagnostic + manual command instead.
  let firewallNote = '';
  if (server.remoteStreamDetails?.primaryNetworkUrl && isRemote) {
    try {
      let fw = await getFirewallStatus(server.port, true);
      if (fw.firewallEnabled === true && fw.rulePresent !== true) {
        if (fw.canChange && process.platform === 'win32' && process.stdin.isTTY && process.stdout.isTTY) {
          console.log(`\n  ${bold('🛡 Network access:')} Windows Firewall may block devices on your Wi-Fi.`);
          console.log(`  ${dim('Scope: TCP for this Mugil executable only, Private networks only, local subnet only — works across random session ports. Windows will ask for administrator approval.')}`);
          const { createInterface } = await import('node:readline/promises');
          const rl = createInterface({ input: process.stdin, output: process.stdout });
          let answer = '';
          try {
            answer = (await rl.question('  Allow this app through Windows Firewall on private networks? [y/N] ')).trim().toLowerCase();
          } finally {
            rl.close();
          }
          if (answer === 'y' || answer === 'yes') {
            const result = await applyWindowsFirewallRule(server.port, 'allow');
            fw = await getFirewallStatus(server.port, true);
            if (result.ok && fw.ready) {
              firewallNote = green('Firewall: allowed on Private networks for this port.');
            } else if (result.cancelled) {
              firewallNote = dim('Firewall permission was cancelled. In-app Stream Session can retry; manual command: ' + (fw.manualCommand || ''));
            } else {
              firewallNote = dim(`Firewall change did not complete: ${result.error || fw.summary}`);
            }
          } else {
            firewallNote = dim('Firewall access was not granted. In-app Stream Session can retry; devices may be blocked.');
          }
        } else {
          firewallNote = dim(fw.summary + (fw.manualCommand ? ` Manual: ${fw.manualCommand}` : ''));
        }
      }
    } catch {
      firewallNote = dim('Could not check firewall access. If devices cannot connect, allow this port for Private/local-subnet clients.');
    }
  }

  console.log(`\n  ${bold('☁️ Mugil IDE')} ${dim('— Token-Efficient PTY + xterm.js Interface')}`);
  console.log(`  ${green('✓')} Local:   ${bold(cyan(launchUrl))}`);
  if (server.remoteStreamDetails?.primaryNetworkUrl && isRemote) {
    console.log(`  ${green('📱')} Network: ${bold(cyan(server.remoteStreamDetails.primaryNetworkUrl))}`);
    if (firewallNote) console.log(`  ${firewallNote}`);
    if (server.remoteStreamDetails.qrAnsi) {
      console.log(`\n  ${dim('Scan QR code to stream session to phone / tablet (same Wi-Fi):')}\n`);
      console.log(server.remoteStreamDetails.qrAnsi);
    }
  }
  console.log(`  ${dim('\n  Press Ctrl+C to stop server.\n')}`);

  const shutdown = createShutdownHandler({
    stopLlama: () => {
      console.log('\n  Stopping local LLM server...');
      return llama.stop();
    },
    closeServer: () => {
      console.log('  Shutting down server...');
      return server.close();
    },
    closeBackend: () => engine.backend.close(),
    exit: (code) => process.exit(code),
  });

  shutdownUi = shutdown;

  if (options.open !== false) {
    try {
      await openBrowser(launchUrl);
    } catch {
      // ignore
    }
  }

  // Keep alive until SIGINT/SIGTERM/SIGHUP/SIGQUIT (shutdown() terminates the process).
  await new Promise<void>(() => {
    process.on('SIGINT', () => void shutdown());
    process.on('SIGTERM', () => void shutdown());
    process.on('SIGHUP', () => void shutdown());
    process.on('SIGQUIT', () => void shutdown());
  });
}

/**
 * A single missed error must not take down the whole IDE and the user's
 * session. Log it and keep serving instead — request handlers and socket
 * listeners already degrade individually.
 */
function installCrashGuards(): void {
  const report = (kind: string) => (err: unknown) => {
    const detail = err instanceof Error ? (err.stack ?? err.message) : String(err);
    console.error(`\n  ⚠ ${kind} — server kept running:\n${detail}\n`);
  };
  process.on('unhandledRejection', report('Unhandled promise rejection'));
  process.on('uncaughtException', report('Uncaught exception'));
}

function printUpdates(
  result: {
    configured: boolean;
    registryUrl?: string;
    updates: Array<{ id: string; current: string; latest: string; applied?: boolean }>;
    npm: { current: string; latest: string } | null;
  },
  applied: Array<{ id: string; applied?: boolean }>,
): void {
  console.log('');
  if (result.updates.length === 0 && !result.npm) {
    console.log('  ✓ everything is up to date');
  }
  for (const update of result.updates) {
    const wasApplied = applied.some((a) => a.id === update.id && a.applied);
    console.log(
      `  module  ${update.id.padEnd(18)} ${update.current} -> ${update.latest}  ${wasApplied ? '✓ applied' : 'available'}`,
    );
  }
  if (result.npm) {
    console.log(
      `  package ${'mugil-ide'.padEnd(18)} ${result.npm.current} -> ${result.npm.latest}  (npm i -g mugil-ide@latest)`,
    );
  }
  if (!result.configured) {
    console.log(
      '  note: no module registry configured — set MUGIL_IDE_MODULES_REGISTRY (or --registry) to enable remote module updates',
    );
  }
  console.log('');
}

function collect(value: string, previous: string[]): string[] {
  return [...previous, value];
}

program.parseAsync().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
