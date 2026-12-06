import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as crypto from 'node:crypto';
import {
  createPqSessionAuthority,
  generatePqId,
  isNativePqSupported,
  pqContentHash,
  pqWorkspaceTag,
} from '../src/modules/security/pqIds.js';
import { loadSessionFile, sessionFilePath, saveSession } from '../src/modules/sessions.js';

describe('Post-Quantum IDs & Session Authority', () => {
  it('generates unique URL/cookie-safe PQ IDs with prefixes', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const id = generatePqId('bp', 24);
      expect(id).toMatch(/^bp_[A-Za-z0-9_-]{32}$/);
      expect(seen.has(id)).toBe(false);
      seen.add(id);
    }
  });

  it('computes deterministic 16-hex SHAKE256 workspace tags and 256-bit content hashes', () => {
    const tag1 = pqWorkspaceTag('/tmp/project-alpha');
    const tag2 = pqWorkspaceTag('/tmp/project-beta');
    expect(tag1).toMatch(/^[0-9a-f]{16}$/);
    expect(tag2).toMatch(/^[0-9a-f]{16}$/);
    expect(tag1).not.toBe(tag2);
    expect(pqWorkspaceTag('/tmp/project-alpha')).toBe(tag1);

    const h = pqContentHash('hello world');
    expect(h).toMatch(/^[0-9a-f]{64}$/);
  });

  it('mints PQ session tokens and signs/verifies payloads', () => {
    const authority = createPqSessionAuthority();
    const token1 = authority.mintSessionToken();
    const token2 = authority.mintSessionToken();
    expect(token1).toMatch(/^pq1_[A-Za-z0-9_-]{40,}$/);
    expect(token2).not.toBe(token1);

    if (isNativePqSupported()) {
      expect(authority.nativePq).toBe(true);
      expect(authority.algorithm).toBe('ML-KEM-768+ML-DSA-65+SHAKE256');
    }

    const sig = authority.sign('session-payload-v0.7.0');
    expect(authority.verify('session-payload-v0.7.0', sig)).toBe(true);
    expect(authority.verify('tampered-payload', sig)).toBe(false);
  });

  it('migrates/falls back cleanly when a legacy SHA-1 session file exists', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mugil-pq-mig-'));
    const prevCache = process.env.MUGIL_IDE_CACHE_DIR;
    process.env.MUGIL_IDE_CACHE_DIR = tmpDir;
    try {
      const legacyTag = crypto
        .createHash('sha1')
        .update(path.resolve(process.cwd()))
        .digest('hex')
        .slice(0, 10);
      const legacyPath = path.join(tmpDir, `last-session-${legacyTag}.json`);
      saveSession([{ id: 1, prompt: 'legacy p', response: 'legacy r' }], legacyPath);

      const newPath = sessionFilePath(process.env, process.cwd());
      expect(fs.existsSync(newPath)).toBe(false);

      const loaded = loadSessionFile();
      expect(loaded.entries).toHaveLength(1);
      expect(loaded.entries[0]!.prompt).toBe('legacy p');
    } finally {
      if (prevCache === undefined) delete process.env.MUGIL_IDE_CACHE_DIR;
      else process.env.MUGIL_IDE_CACHE_DIR = prevCache;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
