/**
 * Off-thread diff computation for the /api/diffs endpoint.
 *
 * `createTwoFilesPatch` (the `diff` package) is worst-case O(N·M) in lines —
 * two large, dissimilar files can block the event loop for hundreds of
 * milliseconds to seconds. This module runs the patch computation on a
 * dedicated worker thread (`./diffWorker.js`, plain JS by design since worker
 * threads don't go through tsc/ts-jest) so slow diffs never stall other
 * requests on the server.
 *
 * The runner is deliberately defensive:
 *  - lazy single worker per server (respawned after a crash),
 *  - a synchronous fallback if the worker can't spawn or never answers
 *    (bounded by the caller's size cap, so the fallback is ~1s worst case),
 *  - a 10s safety-net timeout so a wedged worker can never hang the endpoint.
 */
import { Worker } from 'node:worker_threads';
import { createTwoFilesPatch } from 'diff';

export interface DiffPatchRequest {
  file1: string;
  file2: string;
  before: string;
  after: string;
  header1: string;
  header2: string;
}

export interface DiffRunner {
  /** Computes a two-file patch off the event loop (worker thread). */
  computePatch(request: DiffPatchRequest): Promise<string>;
  /** Terminates the worker and rejects any in-flight requests. */
  dispose(): void;
}

/**
 * Resolves the worker script URL lazily. Bundled runtimes (Android embedded
 * Node, single-file Bun executables) have no sibling diffWorker.js and may
 * not expose import.meta.url; in that case the runner falls back to syncPatch.
 */
function resolveWorkerUrl(): URL | null {
  try {
    const base = import.meta.url;
    if (typeof base === 'string' && base.length > 0) {
      return new URL('./diffWorker.js', base);
    }
  } catch {
    // fall back to the synchronous implementation
  }
  return null;
}

export function createDiffRunner(): DiffRunner {
  const workerUrl = resolveWorkerUrl();
  let worker: Worker | null = null;
  let seq = 0;
  let failed = false;
  const pending = new Map<
    number,
    {
      resolve: (patch: string) => void;
      reject: (err: Error) => void;
      request: DiffPatchRequest;
    }
  >();

  function rejectAll(err: Error): void {
    for (const p of pending.values()) p.reject(err);
    pending.clear();
  }

  /** Synchronous fallback — callers cap input size, so this stays ~1s worst case. */
  function syncPatch(request: DiffPatchRequest): string {
    return createTwoFilesPatch(
      request.file1,
      request.file2,
      request.before,
      request.after,
      request.header1,
      request.header2,
    );
  }

  /**
   * Worker unavailable (bundled runtime without diffWorker.js, blocked
   * worker_threads, crash): settle every in-flight request synchronously so
   * /api/diffs keeps working instead of returning 500.
   */
  function fallbackAll(): void {
    for (const p of pending.values()) p.resolve(syncPatch(p.request));
    pending.clear();
  }

  function ensureWorker(): Worker | null {
    if (worker) return worker;
    if (!workerUrl) return null;
    worker = new Worker(workerUrl);
    // An idle worker must never keep the server (or jest) alive on its own.
    worker.unref();
    worker.on('message', (msg: { id: number; patch?: string; error?: string }) => {
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      if (msg.error) entry.reject(new Error(msg.error));
      else entry.resolve(msg.patch ?? '');
    });
    worker.on('error', () => {
      failed = true;
      worker = null;
      fallbackAll();
    });
    worker.on('exit', (code) => {
      worker = null;
      if (code !== 0) {
        failed = true;
        fallbackAll();
      }
    });
    return worker;
  }

  return {
    computePatch(request) {
      if (failed) return Promise.resolve(syncPatch(request));
      const id = ++seq;
      return new Promise<string>((resolve, reject) => {
        pending.set(id, { resolve, reject, request });
        try {
          const activeWorker = ensureWorker();
          if (!activeWorker) {
            pending.delete(id);
            failed = true;
            resolve(syncPatch(request));
            return;
          }
          activeWorker.postMessage({ id, ...request });
        } catch {
          pending.delete(id);
          failed = true;
          resolve(syncPatch(request));
        }
        // Safety net: a wedged worker must never hang the endpoint.
        const timer = setTimeout(() => {
          if (pending.delete(id)) {
            failed = true;
            resolve(syncPatch(request));
          }
        }, 10_000);
        timer.unref();
      });
    },
    dispose() {
      rejectAll(new Error('diff worker disposed'));
      if (worker) {
        worker.terminate().catch(() => {});
        worker = null;
      }
    },
  };
}
