import { getWebUiHtml } from '../src/server/html.js';
import {
  firewallRuleName,
  isLoopbackAddress,
  legacyFirewallRuleName,
  parseWindowsFirewallStatus,
} from '../src/server/firewall.js';

describe('v0.9.0 UI and firewall safeguards', () => {
  it('ships one single conversation with role colours, CRT colourways and a prominent activity indicator', () => {
    const html = getWebUiHtml();
    for (const token of [
      'crt-amber',
      'crt-cyan',
      'crt-white',
      '--role-user',
      '--role-coder',
      '--role-critic',
      'single transcript',
      'id="agent-activity-bar"',
      'id="workflow-decision-panel"',
      'id="setup-workflow-dual"',
      'id="setup-workflow-cycles"',
      'Continue for one cycle',
      'Continue for one cycle',
      'Accept coder’s result',
      'clipboard-',
      'images need vision',
      'id="remote-firewall-panel"',
      'Allow on Private networks',
    ]) {
      expect(html).toContain(token);
    }
    // No two-pane role tabs/classes were introduced.
    expect(html).not.toContain('critic-pane');
    expect(html).not.toContain('coder-pane');
    // Empty configured-model lists explain the absence instead of offering a
    // synthetic unconfigured openrouter/auto fallback.
    expect(html).toContain('No configured cloud models — add an API key');
    expect(html).toContain('No configured models — add an API key or a local model');
    expect(html).not.toContain("id: 'openrouter/auto', provider: 'openrouter'");
  });

  it('adds shared CRT structural styling for the new colourways', () => {
    const html = getWebUiHtml();
    expect(html).toContain('[data-theme^="crt-"] #workspace');
    expect(html).toContain('[data-theme="crt-white"]');
    expect(html).toContain('[data-theme="crt-amber"]');
    expect(html).toContain('[data-theme="crt-cyan"]');
  });

  it('only treats direct loopback peers as eligible for firewall changes', () => {
    expect(isLoopbackAddress('127.0.0.1')).toBe(true);
    expect(isLoopbackAddress('::1')).toBe(true);
    expect(isLoopbackAddress('::ffff:127.0.0.1')).toBe(true);
    expect(isLoopbackAddress('192.168.1.50')).toBe(false);
    expect(isLoopbackAddress('::ffff:192.168.1.50')).toBe(false);
    expect(isLoopbackAddress(undefined)).toBe(false);
  });

  it('parses Windows firewall detection output including a single-connection object', () => {
    const parsed = parseWindowsFirewallStatus(
      JSON.stringify({
        enabled: 1,
        connections: { name: 'Home Wi-Fi', category: 'Private' },
        rule: true,
      }),
      4317,
    );
    expect(parsed.firewallEnabled).toBe(true);
    expect(parsed.connections).toEqual([{ name: 'Home Wi-Fi', category: 'Private', interfaceAlias: undefined }]);
    expect(parsed.rulePresent).toBe(true);

    const missing = parseWindowsFirewallStatus('not json', 4317);
    expect(missing.rulePresent).toBeNull();
    expect(missing.firewallEnabled).toBeNull();
  });

  it('names the app-scoped rule for the portable executable and keeps legacy names distinct', () => {
    expect(firewallRuleName('C:\\Tools\\Mugil IDE.exe')).toBe('Mugil IDE LAN (Mugil IDE.exe)');
    expect(legacyFirewallRuleName(4317)).toBe('Mugil IDE LAN (TCP 4317)');
    expect(firewallRuleName('C:\\Tools\\Mugil.exe')).toContain('Mugil.exe');
  });
});
