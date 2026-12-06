/**
 * Post-Quantum Identifiers & Session Authority
 * ============================================
 * Provides quantum-resistant session tokens, entity IDs, and workspace tags
 * using Node's native NIST-standardized post-quantum primitives when available:
 *   - FIPS 203 (ML-KEM-768) key encapsulation for root session entropy
 *   - FIPS 204 (ML-DSA-65) signatures for session metadata attestation
 *   - FIPS 202 (SHAKE256 / SHA3-512) + 256-bit CSPRNG for ID derivation
 *
 * On Node 20–23 runtimes without OpenSSL 3.5+ PQ support, automatically falls
 * back to 256-bit CSPRNG + SHAKE256/SHA3-512 with zero external dependencies.
 */
import * as crypto from 'node:crypto';
import * as path from 'node:path';

interface NodePqCrypto {
  generateKeyPairSync?: (type: string) => {
    publicKey: crypto.KeyObject;
    privateKey: crypto.KeyObject;
  };
  encapsulate?: (publicKey: crypto.KeyObject) => {
    sharedKey: Buffer;
    ciphertext: Buffer;
  };
  decapsulate?: (privateKey: crypto.KeyObject, ciphertext: Buffer) => Buffer;
}

const pqCrypto = crypto as unknown as NodePqCrypto;

let cachedNativePq: boolean | undefined;
let idCounter = 0;

/**
 * Checks whether the current Node.js / OpenSSL runtime exposes native
 * ML-KEM-768 and ML-DSA-65 primitives.
 */
export function isNativePqSupported(): boolean {
  if (cachedNativePq !== undefined) return cachedNativePq;
  try {
    if (
      typeof pqCrypto.generateKeyPairSync !== 'function' ||
      typeof pqCrypto.encapsulate !== 'function' ||
      typeof pqCrypto.decapsulate !== 'function'
    ) {
      cachedNativePq = false;
      return false;
    }
    const kem = pqCrypto.generateKeyPairSync('ml-kem-768');
    const enc = pqCrypto.encapsulate(kem.publicKey);
    const dec = pqCrypto.decapsulate(kem.privateKey, enc.ciphertext);
    if (!enc.sharedKey.equals(dec)) {
      cachedNativePq = false;
      return false;
    }
    const dsa = pqCrypto.generateKeyPairSync('ml-dsa-65');
    const probe = Buffer.from('mugil-pq-probe');
    const sig = crypto.sign(null, probe, dsa.privateKey);
    cachedNativePq = crypto.verify(null, probe, dsa.publicKey, sig);
    return cachedNativePq;
  } catch {
    cachedNativePq = false;
    return false;
  }
}

function pqHashDigest(input: string | Buffer, outputBytes: number): Buffer {
  try {
    return crypto.createHash('shake256', { outputLength: outputBytes }).update(input).digest();
  } catch {
    const sha3 = crypto.createHash('sha3-512').update(input).digest();
    return sha3.subarray(0, Math.min(outputBytes, sha3.length));
  }
}

/**
 * Generates a URL-safe and cookie-safe (`[a-zA-Z0-9_-]+`) post-quantum
 * identifier derived from 256-bit OS CSPRNG entropy mixed through SHAKE256.
 */
export function generatePqId(prefix = '', byteLength = 24): string {
  const entropyBytes = Math.max(24, byteLength);
  const seed = Buffer.concat([
    crypto.randomBytes(Math.max(32, entropyBytes)),
    Buffer.from(`${process.hrtime.bigint()}:${++idCounter}:${prefix}`),
  ]);
  const digest = pqHashDigest(seed, entropyBytes).toString('base64url');
  return prefix ? `${prefix}_${digest}` : digest;
}

/**
 * Computes a 16-hex-char SHAKE256 workspace tag (replacing legacy SHA-1).
 */
export function pqWorkspaceTag(workspacePath: string): string {
  return pqHashDigest(path.resolve(workspacePath), 8).toString('hex');
}

/**
 * Computes a quantum-resistant content hash using SHAKE256 (default 32 bytes / 256 bits).
 */
export function pqContentHash(input: string | Buffer, outputBytes = 32): string {
  return pqHashDigest(input, outputBytes).toString('hex');
}

export interface PqSessionAuthority {
  readonly algorithm: string;
  readonly nativePq: boolean;
  readonly publicKeyPem?: string;
  mintSessionToken(label?: string): string;
  sign(payload: string | Buffer): string;
  verify(payload: string | Buffer, signatureBase64Url: string): boolean;
}

/**
 * Creates an ephemeral session authority backed by ML-KEM-768 + ML-DSA-65 +
 * SHAKE256 (when supported by Node/OpenSSL) or 256-bit CSPRNG + SHAKE256/SHA3-512.
 */
export function createPqSessionAuthority(): PqSessionAuthority {
  if (isNativePqSupported()) {
    const kem = pqCrypto.generateKeyPairSync!('ml-kem-768');
    const enc = pqCrypto.encapsulate!(kem.publicKey);
    const rootSecret = pqCrypto.decapsulate!(kem.privateKey, enc.ciphertext);
    const dsa = pqCrypto.generateKeyPairSync!('ml-dsa-65');
    const publicKeyPem = dsa.publicKey.export({ type: 'spki', format: 'pem' }).toString();
    let tokenSeq = 0;

    return {
      algorithm: 'ML-KEM-768+ML-DSA-65+SHAKE256',
      nativePq: true,
      publicKeyPem,
      mintSessionToken(label = 'session'): string {
        const material = Buffer.concat([
          rootSecret,
          crypto.randomBytes(32),
          Buffer.from(`${label}:${++tokenSeq}:${process.hrtime.bigint()}`),
        ]);
        const token = pqHashDigest(material, 32).toString('base64url');
        return `pq1_${token}`;
      },
      sign(payload: string | Buffer): string {
        const data = typeof payload === 'string' ? Buffer.from(payload, 'utf8') : payload;
        return crypto.sign(null, data, dsa.privateKey).toString('base64url');
      },
      verify(payload: string | Buffer, signatureBase64Url: string): boolean {
        try {
          const data = typeof payload === 'string' ? Buffer.from(payload, 'utf8') : payload;
          const sig = Buffer.from(signatureBase64Url, 'base64url');
          return crypto.verify(null, data, dsa.publicKey, sig);
        } catch {
          return false;
        }
      },
    };
  }

  const rootSecret = crypto.randomBytes(32);
  let tokenSeq = 0;

  return {
    algorithm: 'SHAKE256+SHA3-512-CSPRNG256',
    nativePq: false,
    mintSessionToken(label = 'session'): string {
      const material = Buffer.concat([
        rootSecret,
        crypto.randomBytes(32),
        Buffer.from(`${label}:${++tokenSeq}:${process.hrtime.bigint()}`),
      ]);
      const token = pqHashDigest(material, 32).toString('base64url');
      return `pq1_${token}`;
    },
    sign(payload: string | Buffer): string {
      const data = typeof payload === 'string' ? Buffer.from(payload, 'utf8') : payload;
      return crypto.createHmac('sha3-512', rootSecret).update(data).digest('base64url');
    },
    verify(payload: string | Buffer, signatureBase64Url: string): boolean {
      try {
        const expected = Buffer.from(this.sign(payload), 'base64url');
        const actual = Buffer.from(signatureBase64Url, 'base64url');
        return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
      } catch {
        return false;
      }
    },
  };
}
