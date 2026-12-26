/**
 * node tools/hero/render.mjs             -> README banner and tmp/torre-hero/Torre.{gif,mp4,webp,png}
 * node tools/hero/render.mjs 0 2.9 11   -> stills at those times in dist/hero-preview
 *
 * Requires the Torre art pack (dev.ps1 art fetch), Playwright, Chrome or Chromium,
 * and FFmpeg with libx264 and libwebp_anim. Set TORRE_FONTS to a directory with
 * the two variable fonts from torre.sh, and CHROME_PATH for a custom browser.
 */
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drawBoard } from './board.mjs';
import { chessmen } from './pieces.mjs';
import { stage } from './stage.mjs';
import { animate } from './animation.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require(require.resolve('playwright', {
  paths: [root, join(root, 'web'), join(root, '../torre-sh-video')],
}));
const out = join(root, 'tmp/torre-hero'), preview = join(root, 'dist/hero-preview');
const art = join(root, 'web/public/art');
const fonts = process.env.TORRE_FONTS || join(root, '../torre.sh/gateway/static/fonts');
const data = (file, type = 'image/webp') =>
  'data:' + type + ';base64,' + readFileSync(file).toString('base64');
const assets = {
  mark: data(join(art, 'logo/mark.png'), 'image/png'),
  ...Object.fromEntries(['detective', 'idea', 'puzzle'].map(name =>
    [name, data(join(art, 'mascot', name + '.webp'))])),
  ...Object.fromEntries(['king', 'knight', 'pawn', 'bishop'].map(name =>
    [name, data(join(art, 'pieces', 'black-' + name + '.webp'))])),
};
for (const side of ['w', 'b']) for (const piece of 'KQRBNP') {
  const key = side + piece;
  assets[key] = data(join(art, 'pieces/staunton', key + '.webp'));
}
const duration = 13, fps = 60;
const times = process.argv.slice(2).map(Number);
if (times.some(t => !(t >= 0 && t < duration))) throw Error('Preview time must be in [0, 13).');
mkdirSync(times.length ? preview : out, { recursive: true });

const chrome = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  channel: !process.env.CHROME_PATH && !existsSync(chromium.executablePath()) ? 'chrome' : undefined,
  args: ['--enable-unsafe-swiftshader'],
});
const dest = ext => join(out, 'Torre.' + ext);
const encode = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', dest('mp4'), ...args]);
try {
  const page = await chrome.newPage();
  await page.addScriptTag({ content: [chessmen, drawBoard, stage].join('\n') });
  const font = family => data(join(fonts, family + '-latin.woff2'), 'font/woff2');
  await page.evaluate(animate, { assets, duration, fps, display: font('fredoka'), text: font('nunito') });
  const render = async (t, still) => Buffer.from(
    (await page.evaluate(([s, png]) => window.frame(s, png), [t, still])).split(',')[1], 'base64');
  if (times.length) {
    for (const t of times) writeFileSync(join(preview, 'at-' + t + '.png'), await render(t, true));
  } else {
    writeFileSync(dest('png'), await render(0, true));
    const enc = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps),
      '-i', '-', '-c:v', 'libx264', '-crf', '15', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
      dest('mp4')], { stdio: ['pipe', 'ignore', 'inherit'] });
    const done = once(enc, 'close');
    try {
      for (let i = 0; i < duration * fps; i++) {
        if (!enc.stdin.write(await render(i / fps, false))) await once(enc.stdin, 'drain');
        if (i % fps === 0) console.log('Rendered second', i / fps);
      }
    } finally {
      enc.stdin.end();
    }
    if ((await done)[0]) throw Error('Video encoding failed');
  }
} finally {
  await chrome.close();
}
if (!times.length) {
  // Reserve one unused palette entry for check. The small red square otherwise
  // gets quantized to the same gold as the destination of the mating move.
  encode('-filter_complex', 'select=not(mod(n\\,4)),scale=640:336:flags=area,split[a][b];' +
    '[a]palettegen=max_colors=120,drawbox=x=14:y=15:w=1:h=1:color=0xe86650:t=fill[p];' +
    '[b][p]paletteuse=dither=none',
    '-r', '15', '-loop', '0', dest('gif'));
  encode('-vf', 'select=not(mod(n\\,2)),scale=800:420:flags=lanczos',
    '-r', '30', '-c:v', 'libwebp_anim', '-quality', '80', '-compression_level', '4',
    '-loop', '0', dest('webp'));
  const banner = join(root, 'docs/screenshots/torre-hero');
  copyFileSync(dest('gif'), banner + '.gif');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', dest('png'), '-vf', 'scale=1280:672:flags=lanczos',
    '-q:v', '2', '-frames:v', '1', banner + '.jpg']);
}
