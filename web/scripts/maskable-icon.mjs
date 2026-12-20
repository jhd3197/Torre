// Rebuild the committed PWA asset after updating Torre's art pack.
// Run node web/scripts/maskable-icon.mjs with ffmpeg and web/public/art installed.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../public/', import.meta.url));
// A centered 286px square fits inside the 409.6px safe circle, including its corners.
// Use the unframed brand mark on opaque forest so the OS can apply any outer mask.
execFileSync('ffmpeg', [
  '-hide_banner', '-loglevel', 'error', '-y',
  '-f', 'lavfi', '-i', 'color=0x1f4a3e:s=512x512,format=rgb24',
  '-i', 'art/logo/mark.png',
  '-filter_complex', '[1:v]scale=286:286:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos[mark];[0:v][mark]overlay=(W-w)/2:(H-h)/2:format=rgb,format=rgb24',
  '-frames:v', '1', '-compression_level', '9', 'pwa/icon-maskable-512.png',
], { cwd: root, stdio: 'inherit' });
