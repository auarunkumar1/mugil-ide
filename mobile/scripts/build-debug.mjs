#!/usr/bin/env node
/**
 * Builds the debug APK inside mobile/android (after `npm run sync` copied the
 * web payload + Node project into Android assets). Requires JAVA_HOME (JDK 21)
 * and ANDROID_HOME/ANDROID_SDK_ROOT.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const androidDir = join(here, '..', 'android');
const isWin = process.platform === 'win32';
const gradlew = join(androidDir, isWin ? 'gradlew.bat' : 'gradlew');

if (!existsSync(join(androidDir, 'app', 'src', 'main', 'assets', 'public', 'nodejs', 'server.cjs'))) {
  console.error('Run the root sync first: npm run android:sync');
  process.exit(1);
}

const result = spawnSync(gradlew, ['assembleDebug'], {
  cwd: androidDir,
  stdio: 'inherit',
  shell: isWin,
});

if (result.status !== 0) process.exit(result.status ?? 1);
console.log('\nAPKs: mobile/android/app/build/outputs/apk/debug/app-arm64-v8a-debug.apk & app-armeabi-v7a-debug.apk');
