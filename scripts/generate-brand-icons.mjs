#!/usr/bin/env node
/**
 * Generates all Mugil IDE brand icon assets from the master Concept B SVGs
 * under `assets/brand/`:
 *   - packages/cli/assets/mugil.ico          (16, 24, 32, 48, 64, 256 px PNG-in-ICO)
 *   - packages/cli/assets/pwa/icon-192.png
 *   - packages/cli/assets/pwa/icon-512.png
 *   - packages/cli/assets/pwa/icon-maskable-512.png
 *   - packages/cli/src/server/pwaAssets.ts   (embedded base64 PWA_ICONS + FAVICON_ICO)
 *   - mobile/android/app/src/main/res/mipmap-{mdpi..xxxhdpi}/{ic_launcher,ic_launcher_round,ic_launcher_foreground}.png
 *   - mobile/android/app/src/main/res/drawable/splash.png (+ land & port densities)
 *
 * Requires Inkscape (for razor-sharp vector -> 1024px PNG rasterization) and
 * PowerShell System.Drawing (Windows) or Python Pillow for high-quality downscaling.
 *
 * Usage: node scripts/generate-brand-icons.mjs
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const brandDir = join(root, 'assets', 'brand');
const cliAssets = join(root, 'packages', 'cli', 'assets');
const pwaDir = join(cliAssets, 'pwa');
const pwaTsOut = join(root, 'packages', 'cli', 'src', 'server', 'pwaAssets.ts');
const androidRes = join(root, 'mobile', 'android', 'app', 'src', 'main', 'res');

function findInkscape() {
  const candidates = [
    'inkscape',
    'C:\\Program Files\\Inkscape\\bin\\inkscape.com',
    'C:\\Program Files\\Inkscape\\bin\\inkscape.exe',
  ];
  for (const bin of candidates) {
    try {
      execFileSync(bin, ['--version'], { stdio: 'ignore' });
      return bin;
    } catch {
      // try next
    }
  }
  throw new Error('Inkscape is required to rasterize assets/brand/*.svg.');
}

function buildIco(frames) {
  // frames: Array<{ size: number, png: Buffer }>
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: 1 = icon
  header.writeUInt16LE(frames.length, 4);

  const dirEntries = [];
  let offset = 6 + frames.length * 16;
  for (const { size, png } of frames) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size; // width (0 means 256)
    entry[1] = size >= 256 ? 0 : size; // height (0 means 256)
    entry[2] = 0; // palette count
    entry[3] = 0; // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }
  return Buffer.concat([header, ...dirEntries, ...frames.map((f) => f.png)]);
}

const inkscape = findInkscape();
const work = mkdtempSync(join(tmpdir(), 'mugil-icons-'));

try {
  // 1. Rasterize master SVGs at 1024x1024 via Inkscape.
  const masters = {
    mark: join(work, 'mark-1024.png'),
    maskable: join(work, 'maskable-1024.png'),
    round: join(work, 'round-1024.png'),
    glyph: join(work, 'glyph-1024.png'),
  };
  const svgMap = {
    mark: join(brandDir, 'mugil-mark.svg'),
    maskable: join(brandDir, 'mugil-mark-maskable.svg'),
    round: join(brandDir, 'mugil-mark-round.svg'),
    glyph: join(brandDir, 'mugil-glyph.svg'),
  };

  for (const [key, svgPath] of Object.entries(svgMap)) {
    execFileSync(
      inkscape,
      [
        svgPath,
        '--export-type=png',
        `--export-filename=${masters[key]}`,
        '--export-width=1024',
        '--export-height=1024',
      ],
      { stdio: 'pipe' },
    );
    console.log(`rendered ${key} master (1024x1024)`);
  }

  // 2. Define all target PNGs to produce.
  const icoSizes = [16, 24, 32, 48, 64, 256];
  const icoPngs = icoSizes.map((size) => ({
    size,
    path: join(work, `ico-${size}.png`),
  }));

  mkdirSync(pwaDir, { recursive: true });
  const resizeJobs = [
    ...icoPngs.map((f) => ({ src: masters.mark, dst: f.path, w: f.size, h: f.size, mode: 'fit' })),
    { src: masters.mark, dst: join(pwaDir, 'icon-192.png'), w: 192, h: 192, mode: 'fit' },
    { src: masters.mark, dst: join(pwaDir, 'icon-512.png'), w: 512, h: 512, mode: 'fit' },
    {
      src: masters.maskable,
      dst: join(pwaDir, 'icon-maskable-512.png'),
      w: 512,
      h: 512,
      mode: 'fit',
    },
  ];

  const androidMipmaps = [
    ['mipmap-mdpi', 48, 108],
    ['mipmap-hdpi', 72, 162],
    ['mipmap-xhdpi', 96, 216],
    ['mipmap-xxhdpi', 144, 324],
    ['mipmap-xxxhdpi', 192, 432],
  ];
  for (const [dir, iconSize, fgSize] of androidMipmaps) {
    const outDir = join(androidRes, dir);
    mkdirSync(outDir, { recursive: true });
    resizeJobs.push(
      { src: masters.mark, dst: join(outDir, 'ic_launcher.png'), w: iconSize, h: iconSize, mode: 'fit' },
      { src: masters.round, dst: join(outDir, 'ic_launcher_round.png'), w: iconSize, h: iconSize, mode: 'fit' },
      // Foreground canvas is 108dp; keep glyph inside the central 66dp (~61%) safe zone
      // and compatible with Android 12+ Theme.SplashScreen.
      {
        src: masters.glyph,
        dst: join(outDir, 'ic_launcher_foreground.png'),
        w: fgSize,
        h: fgSize,
        mode: 'center-scale',
        scale: 0.62,
      },
    );
  }

  const splashSpecs = [
    ['drawable', 480, 320],
    ['drawable-land-mdpi', 480, 320],
    ['drawable-land-hdpi', 800, 480],
    ['drawable-land-xhdpi', 1280, 720],
    ['drawable-land-xxhdpi', 1600, 960],
    ['drawable-land-xxxhdpi', 1920, 1280],
    ['drawable-port-mdpi', 320, 480],
    ['drawable-port-hdpi', 480, 800],
    ['drawable-port-xhdpi', 720, 1280],
    ['drawable-port-xxhdpi', 960, 1600],
    ['drawable-port-xxxhdpi', 1280, 1920],
  ];
  for (const [dir, w, h] of splashSpecs) {
    const outDir = join(androidRes, dir);
    mkdirSync(outDir, { recursive: true });
    resizeJobs.push({
      src: masters.glyph,
      dst: join(outDir, 'splash.png'),
      w,
      h,
      mode: 'splash',
    });
  }

  // 3. Execute high-quality bicubic resizing via System.Drawing on Windows.
  const jobsJson = join(work, 'jobs.json');
  writeFileSync(jobsJson, JSON.stringify(resizeJobs, null, 2), 'utf8');

  const psScript = `
Add-Type -AssemblyName System.Drawing
$jobs = Get-Content -Raw -Path '${jobsJson.replace(/'/g, "''")}' | ConvertFrom-Json
foreach ($j in $jobs) {
  $src = [System.Drawing.Image]::FromFile($j.src)
  $bmp = New-Object System.Drawing.Bitmap($j.w, $j.h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  if ($j.mode -eq 'fit') {
    $g.Clear([System.Drawing.Color]::Transparent)
    $g.DrawImage($src, 0, 0, $j.w, $j.h)
  } elseif ($j.mode -eq 'center-scale') {
    $g.Clear([System.Drawing.Color]::Transparent)
    $s = [int][Math]::Round($j.w * $j.scale)
    $ox = [int][Math]::Round(($j.w - $s) / 2.0)
    $oy = [int][Math]::Round(($j.h - $s) / 2.0)
    $g.DrawImage($src, $ox, $oy, $s, $s)
  } elseif ($j.mode -eq 'splash') {
    $bg = [System.Drawing.Color]::FromArgb(255, 10, 14, 20)
    $g.Clear($bg)
    # Smooth banding-free radial ambient glow using a 3-stop ColorBlend (0 = edge, 1 = center).
    $minDim = [Math]::Min($j.w, $j.h)
    $glowR = [int][Math]::Round($minDim * 0.48)
    $gx = [int][Math]::Round($j.w / 2.0 - $glowR)
    $gy = [int][Math]::Round($j.h / 2.0 - $glowR)
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $path.AddEllipse($gx, $gy, $glowR * 2, $glowR * 2)
    $pgb = New-Object System.Drawing.Drawing2D.PathGradientBrush($path)
    $blend = New-Object System.Drawing.Drawing2D.ColorBlend(4)
    $blend.Positions = [float[]]@(0.0, 0.35, 0.7, 1.0)
    $blend.Colors = [System.Drawing.Color[]]@(
      [System.Drawing.Color]::FromArgb(0, 10, 14, 20),
      [System.Drawing.Color]::FromArgb(12, 14, 116, 144),
      [System.Drawing.Color]::FromArgb(28, 45, 212, 191),
      [System.Drawing.Color]::FromArgb(46, 45, 212, 191)
    )
    $pgb.InterpolationColors = $blend
    $g.FillEllipse($pgb, $gx, $gy, $glowR * 2, $glowR * 2)
    $pgb.Dispose()
    $path.Dispose()
    # Center the Concept B glyph at ~34% of the shortest side
    $s = [int][Math]::Round($minDim * 0.34)
    $ox = [int][Math]::Round(($j.w - $s) / 2.0)
    $oy = [int][Math]::Round(($j.h - $s) / 2.0)
    $g.DrawImage($src, $ox, $oy, $s, $s)
  }
  $g.Dispose()
  $src.Dispose()
  $bmp.Save($j.dst, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}
`;
  const psFile = join(work, 'resize.ps1');
  writeFileSync(psFile, psScript, 'utf8');
  execFileSync(
    'powershell',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psFile],
    { stdio: 'inherit' },
  );

  // 4. Assemble multi-resolution Windows .ico (16, 24, 32, 48, 64, 256 px).
  const icoBuf = buildIco(
    icoPngs.map(({ size, path }) => ({ size, png: readFileSync(path) })),
  );
  const icoOut = join(cliAssets, 'mugil.ico');
  writeFileSync(icoOut, icoBuf);
  console.log(`wrote packages/cli/assets/mugil.ico (${icoBuf.length} bytes, ${icoSizes.join('/')} px)`);

  // 5. Embed PWA icons + favicon.ico in packages/cli/src/server/pwaAssets.ts.
  const icon192 = readFileSync(join(pwaDir, 'icon-192.png'));
  const icon512 = readFileSync(join(pwaDir, 'icon-512.png'));
  const iconMask = readFileSync(join(pwaDir, 'icon-maskable-512.png'));
  const ts = `// AUTO-GENERATED by scripts/generate-brand-icons.mjs — do not edit by hand.
// Embedded so the Bun single-file executable serves PWA icons & favicon.ico with no external files.

export const PWA_ICONS = {
  '192': '${icon192.toString('base64')}',
  '512': '${icon512.toString('base64')}',
  'maskable-512': '${iconMask.toString('base64')}',
} as const;

export const FAVICON_ICO_BASE64 = '${icoBuf.toString('base64')}';
`;
  writeFileSync(pwaTsOut, ts, 'utf8');
  console.log(`wrote packages/cli/src/server/pwaAssets.ts (${ts.length} bytes)`);
  console.log(
    `wrote PWA PNGs: 192 (${icon192.length}B), 512 (${icon512.length}B), maskable-512 (${iconMask.length}B)`,
  );
  if (existsSync(join(androidRes, 'mipmap-xxxhdpi', 'ic_launcher.png'))) {
    console.log(`updated ${androidMipmaps.length * 3} Android mipmap PNGs and ${splashSpecs.length} splash PNGs`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
