import type { Archive, Member } from '#jdm-reader';

// Studio limits the JSON request, expanded scoresheets and compressed uploads separately.
export const MAX_REQUEST = 30_000_000;
export const MAX_ARCHIVE = 20_000_000;
export type PickedFile = { name: string; text: string } | { name: string; jdm: string };

async function readCompact(file: File) {
  const data = await file.arrayBuffer();
  const worker = new Worker(new URL('./jdm.worker.ts', import.meta.url), { type: 'module' });
  let timer: number | undefined;
  try {
    return await new Promise<Member[]>((resolve, reject) => {
      timer = window.setTimeout(() => reject(new Error('timeout')), 90_000);
      worker.onmessage = ({ data }) => {
        if (data.files) resolve(data.files);
        else reject(data.error === 'size' ? new RangeError() : new Error('invalid'));
      };
      worker.onerror = () => reject(new Error('invalid'));
      worker.postMessage(data, [data]);
    });
  } finally {
    window.clearTimeout(timer);
    worker.terminate();
  }
}

/** Only portable JDX2 archives are posted as binary data. */
export async function readFiles(files: File[]) {
  const picked: PickedFile[] = [];
  let indexed: File | undefined;
  let compressed = 0, payload = 0;
  for (const file of files) {
    if (/\.jdm$/i.test(file.name)) {
      const magic = await file.slice(0, 4).text();
      if (magic === 'JDI3') {
        if (indexed) throw new Error('oneArchive');
        indexed = file;
        continue;
      }
      compressed += file.size;
      if (compressed > MAX_ARCHIVE) throw new RangeError();
      if (magic === 'JDP2' || magic === 'JDP5') {
        if (!globalThis.crypto?.subtle) throw new Error('secure');
        for (const { name, bytes } of await readCompact(file)) {
          payload += bytes.length;
          if (payload > MAX_REQUEST) throw new RangeError();
          picked.push({ name, text: decodeScoresheet(bytes) });
        }
        continue;
      }
      payload += 4 * Math.ceil(file.size / 3);
      if (payload > MAX_REQUEST) throw new RangeError();
      const encoded = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      picked.push({ name: file.name, jdm: encoded });
    } else {
      payload += file.size;
      if (payload > MAX_REQUEST) throw new RangeError();
      picked.push({ name: file.name, text: await file.text() });
    }
  }
  return { picked, indexed };
}

/** Preserve two same-named files with different contents, even across separate selections. */
export function combineFiles(files: PickedFile[], added: PickedFile[]) {
  const combined = new Map(files.map(f => [f.name, f]));
  for (const file of added) {
    let name = file.name;
    for (let copy = 2; ; copy++) {
      const existing = combined.get(name);
      if (!existing) { combined.set(name, { ...file, name }); break; }
      if ('text' in file ? 'text' in existing && existing.text === file.text
        : 'jdm' in existing && existing.jdm === file.jdm) break;
      name = file.name.replace(/(\.[^.]+)?$/, ` (${copy})$1`);
    }
  }
  const result = [...combined.values()];
  const compressed = result.reduce((n, f) => n + ('jdm' in f ? Math.floor(f.jdm.replace(/=+$/, '').length * .75) : 0), 0);
  if (compressed > MAX_ARCHIVE || new Blob([JSON.stringify(result)]).size > MAX_REQUEST) throw new RangeError();
  return result;
}

export function decodeScoresheet(bytes: Uint8Array): string {
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  try {
    return utf8.decode(bytes);
  } catch {
    // Some older PGNs have a single legacy header in an otherwise UTF-8 game.
    const legacy = new TextDecoder('windows-1252');
    const lines: string[] = [];
    let start = 0;
    while (start < bytes.length) {
      const lf = bytes.indexOf(10, start);
      const end = lf < 0 ? bytes.length : lf + 1;
      const line = bytes.subarray(start, end);
      try { lines.push(utf8.decode(line)); }
      catch { lines.push(legacy.decode(line)); }
      start = end;
    }
    return lines.join('');
  }
}

export async function openJdm(file: File): Promise<Archive> {
  const { JDM } = await import('#jdm-reader');
  return JDM.open(file);
}

/** Reassemble each complete PGN in order and check its original digest before preview. */
export async function readMembers(archive: Archive, member: string | null, signal: AbortSignal, progress: (done: number, total: number) => void) {
  const files = archive.files.filter(f => f.count && (member === null || f.name === member));
  if (files.reduce((n, file) => n + file.size, 0) > MAX_REQUEST) throw new RangeError();
  const total = files.reduce((n, file) => n + file.count, 0);
  const picked: PickedFile[] = [];
  let done = 0;
  progress(0, total);
  for (const file of files) {
    const bytes = new Uint8Array(file.size);
    let offset = 0;
    for (let i = 1; i <= file.count; i++) {
      signal.throwIfAborted();
      const row = await archive.get(file.name, i);
      if (offset + row.length > file.size) throw new Error('Invalid member size');
      bytes.set(row, offset);
      offset += row.length;
      if (++done % 16 === 0) {
        progress(done, total);
        await new Promise(resolve => setTimeout(resolve, 0)); // let the browser paint and accept Cancel
      }
    }
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    if (offset !== file.size || Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') !== file.sha256) {
      throw new Error('Invalid member digest');
    }
    picked.push({ name: file.name, text: decodeScoresheet(bytes) });
  }
  return picked;
}
