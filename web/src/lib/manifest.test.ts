import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';

const asset = (path: string) => readFileSync(resolve(process.cwd(), 'public', path));

test('install icons use relative paths and a dedicated opaque maskable tile', () => {
  const manifest = JSON.parse(asset('manifest.webmanifest').toString('utf8'));
  const icons: { src: string; type: string; sizes: string; purpose?: string }[] = manifest.icons;
  const standard = icons.filter(icon => !icon.purpose || icon.purpose === 'any');
  expect(standard.map(icon => icon.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
  expect(icons.find(icon => icon.purpose === 'maskable')?.sizes).toBe('512x512');
  for (const icon of icons) {
    expect(icon.src).toMatch(/^pwa\/[\w-]+\.png$/);
    expect(icon.type).toBe('image/png');
    const png = asset(icon.src);
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)].join('x')).toBe(icon.sizes);
    if (icon.purpose === 'maskable') {
      // The source mark fits in a centered 286px square, entirely inside the 80% safe circle.
      expect(png[25]).toBe(2); // truecolor RGB, no alpha channel
      expect(png.includes(Buffer.from('tRNS'))).toBe(false);
    }
  }
});
