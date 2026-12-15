import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface FirewallStatus {
  platform: NodeJS.Platform;
  port: number;
  remoteBound: boolean;
  supported: boolean;
  /** Whether Mugil can show the allow/remove control on this platform. */
  canChange: boolean;
  firewallEnabled: boolean | null;
  activePrivate: boolean;
  connections: Array<{ name: string; category: string; interfaceAlias?: string }>;
  publicConnections: string[];
  rulePresent: boolean | null;
  ruleName: string;
  /** True when the listener, network profile and firewall state appear reachable. */
  ready: boolean | null;
  summary: string;
  manualCommand?: string;
}

export interface FirewallApplyResult {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
  status?: FirewallStatus;
}

/** True only for a direct loopback TCP peer; never trust Host/X-Forwarded-For. */
export function isLoopbackAddress(address: string | undefined): boolean {
  if (!address) return false;
  const a = address.toLowerCase();
  return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1' || a.startsWith('127.');
}

/** Display name for the app-scoped rule belonging to this executable. */
export function firewallRuleName(programPath: string = process.execPath): string {
  // Parse both Windows and POSIX separators so the display name is identical
  // when the helper is exercised from Windows or from Linux/macOS tests.
  const normalized = (programPath || 'Mugil IDE').replace(/\\/g, '/');
  const base = path.posix.basename(normalized).replace(/[^\w .()-]/g, '_') || 'Mugil IDE';
  return `Mugil IDE LAN (${base})`;
}

/** Legacy per-port rule name created by early v0.9.0 builds. */
export function legacyFirewallRuleName(port: number): string {
  return `Mugil IDE LAN (TCP ${Number(port)})`;
}

function psQuote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function powershellPath(): string {
  return path.join(
    process.env.SystemRoot || 'C:\\Windows',
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'powershell.exe',
  );
}

interface ParsedFirewall {
  firewallEnabled: boolean | null;
  connections: Array<{ name: string; category: string; interfaceAlias?: string }>;
  rulePresent: boolean | null;
}

/** Parses the compact JSON emitted by the Windows detection script. */
export function parseWindowsFirewallStatus(raw: string, port: number): ParsedFirewall {
  try {
    const parsed = JSON.parse(raw.trim()) as {
      enabled?: boolean | string | number;
      connections?: Array<{ name?: string; category?: string; interfaceAlias?: string }> | { name?: string; category?: string; interfaceAlias?: string };
      rule?: boolean;
    };
    const conns = Array.isArray(parsed.connections)
      ? parsed.connections
      : parsed.connections
        ? [parsed.connections]
        : [];
    const connections = conns.map((c) => ({
      name: String(c.name || 'Network'),
      category: String(c.category || 'Unknown'),
      interfaceAlias: c.interfaceAlias ? String(c.interfaceAlias) : undefined,
    }));
    const enabledRaw = parsed.enabled;
    const firewallEnabled =
      enabledRaw === true || enabledRaw === 1 || String(enabledRaw).toLowerCase() === 'true'
        ? true
        : enabledRaw === false || enabledRaw === 0 || String(enabledRaw).toLowerCase() === 'false'
          ? false
          : null;
    return {
      firewallEnabled,
      connections,
      rulePresent: typeof parsed.rule === 'boolean' ? parsed.rule : port > 0 ? false : null,
    };
  } catch {
    return { firewallEnabled: null, connections: [], rulePresent: null };
  }
}

function windowsDetectScript(port: number): string {
  // Detect an inbound allow rule scoped to THIS executable (the portable Bun
  // exe, or node.exe in source runs), Private/Any profile, where the rule is
  // either app-wide (LocalPort Any) or permits the current session port.
  return [
    "$ErrorActionPreference='SilentlyContinue'",
    `$program=${psQuote(process.execPath)}`,
    `$portValue=${Number(port)}`,
    '$profile = Get-NetFirewallProfile -Name Private | Select-Object -First 1',
    '$conns = @(Get-NetConnectionProfile | ForEach-Object { [pscustomobject]@{ name=[string]$_.Name; category=[string]$_.NetworkCategory; interfaceAlias=[string]$_.InterfaceAlias } })',
    '$matched = 0',
    '$apps = @(Get-NetFirewallApplicationFilter -Program $program -ErrorAction SilentlyContinue)',
    'foreach ($app in $apps) {',
    '  $r = $app | Get-NetFirewallRule -ErrorAction SilentlyContinue',
    '  if (-not $r) { continue }',
    '  if ($r.Enabled -ne "True" -or $r.Direction -ne "Inbound" -or $r.Action -ne "Allow") { continue }',
    '  if (-not ([string]$r.Profile -match "Private|Any")) { continue }',
    '  $pf = $r | Get-NetFirewallPortFilter -ErrorAction SilentlyContinue',
    '  $ports = @($pf.LocalPort)',
    '  if ($ports -contains "Any" -or $ports -contains [string]$portValue) { $matched++ }',
    '}',
    '[pscustomobject]@{ enabled=$profile.Enabled; connections=$conns; rule=($matched -gt 0) } | ConvertTo-Json -Depth 4 -Compress',
  ].join('\n');
}

export async function getFirewallStatus(port: number, remoteBound: boolean): Promise<FirewallStatus> {
  const base: FirewallStatus = {
    platform: process.platform,
    port,
    remoteBound,
    supported: false,
    canChange: false,
    firewallEnabled: null,
    activePrivate: false,
    connections: [],
    publicConnections: [],
    rulePresent: null,
    ruleName: firewallRuleName(process.execPath),
    ready: null,
    summary: '',
  };
  if (process.platform === 'win32') {
    base.supported = true;
    base.canChange = true;
    const script = windowsDetectScript(port);
    try {
      const { stdout } = await execFileAsync(
        powershellPath(),
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
        { timeout: 6000, windowsHide: true, maxBuffer: 256 * 1024 },
      );
      const parsed = parseWindowsFirewallStatus(stdout, port);
      base.firewallEnabled = parsed.firewallEnabled;
      base.connections = parsed.connections;
      base.activePrivate = parsed.connections.some((c) => c.category === 'Private');
      base.publicConnections = parsed.connections
        .filter((c) => c.category === 'Public')
        .map((c) => c.name || 'Public network');
      base.rulePresent = parsed.rulePresent;
      const blockedByPublic = base.activePrivate === false && base.publicConnections.length > 0;
      base.ready =
        !remoteBound
          ? false
          : blockedByPublic
            ? false
            : parsed.rulePresent === true || parsed.firewallEnabled === false;
      if (!remoteBound) {
        base.summary = 'This server is bound to localhost only. Restart without --no-remote to allow devices on the LAN.';
      } else if (blockedByPublic) {
        base.summary = 'The active Windows network is Public. A private-network firewall rule will not make the QR URL reachable until you switch the network to Private in Windows Settings (Mugil never changes this for you).';
      } else if (parsed.firewallEnabled === false) {
        base.summary = 'Windows Firewall is off for the Private profile; no rule is needed.';
      } else if (parsed.rulePresent) {
        base.summary = 'Windows Firewall allows this Mugil executable on TCP for the Private profile and local subnet (works across session ports).';
      } else {
        base.summary = 'Windows Firewall does not yet allow this Mugil executable on Private networks. Devices on your Wi-Fi will probably be blocked.';
      }
      base.manualCommand = `New-NetFirewallRule -DisplayName "${base.ruleName}" -Direction Inbound -Action Allow -Protocol TCP -Program "${process.execPath}" -Profile Private -RemoteAddress LocalSubnet`;
      return base;
    } catch {
      base.canChange = true;
      base.summary = 'Could not read Windows Firewall state. You can still request access for this executable.';
      return base;
    }
  }

  if (process.platform === 'linux') {
    base.supported = true;
    base.canChange = false;
    try {
      const { stdout } = await execFileAsync('ufw', ['status'], { timeout: 2500 });
      const active = /Status:\s*active/i.test(stdout);
      base.firewallEnabled = active;
      if (!active) {
        base.ready = remoteBound;
        base.summary = 'ufw is inactive; no host firewall rule is needed.';
      } else {
        base.rulePresent = new RegExp(`\\b${Number(port)}\\b.*ALLOW`, 'i').test(stdout);
        base.ready = remoteBound && base.rulePresent;
        base.summary = base.rulePresent
          ? 'A ufw allow rule mentions this port. Confirm it is restricted to your local network.'
          : 'ufw is active and no allow rule for this port was found.';
        base.manualCommand = `sudo ufw allow from 192.168.0.0/16 to any port ${Number(port)} proto tcp`;
      }
    } catch {
      base.summary = 'Could not inspect ufw. If devices cannot connect, allow this TCP port in your host firewall for local-network clients only.';
      base.manualCommand = `sudo ufw allow from 192.168.0.0/16 to any port ${Number(port)} proto tcp`;
    }
    return base;
  }

  if (process.platform === 'darwin') {
    base.supported = true;
    base.summary = 'macOS may show its own firewall prompt when the server starts accepting connections. If your device cannot connect, allow incoming connections for Node in System Settings → Network → Firewall, or add the port to pf.';
    base.manualCommand = `sudo pfctl -sr   # inspect rules; allow TCP ${Number(port)} from your LAN only`;
    return base;
  }

  base.summary = 'Firewall management is not automated on this platform. If a device cannot connect, allow the session TCP port for local-network clients only.';
  return base;
}

function buildElevatedScript(port: number, action: 'allow' | 'remove'): string {
  const name = psQuote(firewallRuleName(process.execPath));
  const program = psQuote(process.execPath);
  const legacyName = psQuote(legacyFirewallRuleName(port));
  const cleanup = [
    `$program=${program}`,
    `$name=${name}`,
    `$legacyName=${legacyName}`,
    // Only touch rules that belong to Mugil LAN access for this exact exe,
    // plus the legacy per-port rule name from early v0.9.0 builds.
    '$apps = @(Get-NetFirewallApplicationFilter -Program $program -ErrorAction SilentlyContinue)',
    'foreach ($app in $apps) {',
    '  $r = $app | Get-NetFirewallRule -ErrorAction SilentlyContinue',
    '  if ($r -and ([string]$r.DisplayName -like "Mugil IDE LAN*")) { $r | Remove-NetFirewallRule -ErrorAction SilentlyContinue }',
    '}',
    'foreach ($candidate in @($legacyName, $name)) {',
    '  $named = @(Get-NetFirewallRule -DisplayName $candidate -ErrorAction SilentlyContinue)',
    '  foreach ($r in $named) {',
    '    $af = $r | Get-NetFirewallApplicationFilter -ErrorAction SilentlyContinue',
    '    if ($af -and $af.Program -and ([string]$af.Program -ieq $program)) { $r | Remove-NetFirewallRule -ErrorAction SilentlyContinue }',
    '  }',
    '}',
  ];
  if (action === 'remove') {
    return ["$ErrorActionPreference='SilentlyContinue'", `$portValue=${Number(port)}`, ...cleanup, 'exit 0'].join('\n');
  }
  return [
    "$ErrorActionPreference='Stop'",
    `$portValue=${Number(port)}`,
    ...cleanup,
    // App-scoped equivalent of "allow this app": TCP for this executable only,
    // Private profile, local subnet only. Any local session port works, so a
    // new random port next launch does not require another UAC prompt.
    `New-NetFirewallRule -DisplayName $name -Direction Inbound -Action Allow -Protocol TCP -Program $program -Profile Private -RemoteAddress LocalSubnet | Out-Null`,
    'exit 0',
  ].join('\n');
}

/**
 * Creates or removes the app-scoped Windows rule after the user approves the
 * UAC prompt. Never called automatically. Scoped to TCP for this exact
 * executable (portable Bun exe or node.exe), Private profile and LocalSubnet.
 * App-scoped like a ufw application allow, so random session ports keep
 * working without a new UAC prompt on every launch.
 */
export async function applyWindowsFirewallRule(
  port: number,
  action: 'allow' | 'remove',
): Promise<FirewallApplyResult> {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Automatic firewall changes are currently supported on Windows only.' };
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { ok: false, error: 'Invalid server port.' };
  }
  const scriptContent = buildElevatedScript(port, action);
  const scriptPath = path.join(
    os.tmpdir(),
    `mugil-firewall-${action}-${port}-${process.pid}-${Date.now()}.ps1`,
  );
  try {
    // UTF-8 with BOM so Windows PowerShell 5 reads any non-ASCII path correctly.
    fs.writeFileSync(scriptPath, '\uFEFF' + scriptContent, { encoding: 'utf8', mode: 0o600 });
    const launcher = [
      "$ErrorActionPreference='Stop'",
      'try {',
      `  $p = Start-Process -FilePath ${psQuote(powershellPath())} -Verb RunAs -PassThru -Wait -WindowStyle Hidden -ArgumentList ${psQuote(`-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "${scriptPath}"`)}`,
      '  exit $p.ExitCode',
      '} catch {',
      '  Write-Error $_.Exception.Message',
      '  exit 1223',
      '}',
    ].join('\n');
    await execFileAsync(
      powershellPath(),
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', launcher],
      { timeout: 120_000, windowsHide: true, maxBuffer: 256 * 1024 },
    );
    return { ok: true };
  } catch (err) {
    const e = err as { code?: number | string; stderr?: string; message?: string };
    const text = `${e.stderr || ''} ${e.message || ''}`;
    const cancelled = e.code === 1223 || /canceled by the user|cancelled by the user|The operation was canceled/i.test(text);
    return {
      ok: false,
      cancelled,
      error: cancelled
        ? 'Windows permission request was cancelled. Devices on your network may be blocked.'
        : text.trim() || 'Windows firewall helper failed.',
    };
  } finally {
    try {
      fs.unlinkSync(scriptPath);
    } catch {
      // best-effort cleanup
    }
  }
}

export async function getFirewallStatusForPort(
  port: number,
  remoteBound: boolean,
): Promise<FirewallStatus> {
  return getFirewallStatus(port, remoteBound);
}
