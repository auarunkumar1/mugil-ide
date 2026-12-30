/**
 * Mobile (Android) stub for child_process. The embedded Node runtime has no
 * child_process; importing it from bundled dependencies must never crash the
 * engine at startup. Any actual call throws a clear error, and the mobile
 * profile hides every tool/route that would reach one.
 */
function unavailable() {
  throw new Error('child_process is not available in the Android app');
}

module.exports = {
  spawn: unavailable,
  spawnSync: unavailable,
  exec: unavailable,
  execSync: unavailable,
  execFile: unavailable,
  execFileSync: unavailable,
  fork: unavailable,
  default: { spawn: unavailable },
};
