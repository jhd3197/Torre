import { readCompact } from '#jdm-reader';

// A dedicated worker gives the main thread a hard deadline even on a malformed archive.
self.onmessage = async ({ data }: MessageEvent<ArrayBuffer>) => {
  try {
    const files = await readCompact(new Uint8Array(data));
    self.postMessage({ files }, { transfer: files.map(f => f.bytes.buffer as ArrayBuffer) });
  } catch (error) {
    self.postMessage({ error: error instanceof RangeError ? 'size' : 'invalid' });
  }
};
