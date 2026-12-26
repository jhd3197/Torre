// Some older art downloads contain more figures than this edition uses.
// Validate the actual bytes, including replacements with a familiar name.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(import.meta.url);
const web = resolve(file, '../..');
const approved = JSON.parse(readFileSync(resolve(web, 'bot-art.json'), 'utf8'));

export function copyPublic(source, destination) {
  cpSync(source, destination, { recursive: true, filter(path) {
    const name = relative(source, path).split(sep).join('/');
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) throw new Error('Unexpected public link ' + name);
    if (stat.isDirectory() || !/^art\/(bots|avatars)\//i.test(name)) return true;
    if (!Object.hasOwn(approved, name)) return false;
    const digest = createHash('sha256').update(readFileSync(path)).digest('hex');
    if (digest !== approved[name]) throw new Error('Unreviewed bot artwork ' + name);
    return true;
  } });
}

export function checkRelease(source) {
  for (const [name, digest] of Object.entries(approved)) {
    const path = resolve(source, name);
    if (!existsSync(path) || createHash('sha256').update(readFileSync(path)).digest('hex') !== digest) {
      throw new Error('Missing or changed artwork ' + name);
    }
  }
  for (const entry of readdirSync(resolve(source, 'art'), { recursive: true, withFileTypes: true })) {
    const name = relative(source, resolve(entry.parentPath, entry.name)).split(sep).join('/');
    if (entry.isSymbolicLink() || (entry.isFile() && /^art\/(bots|avatars)\//i.test(name) && !Object.hasOwn(approved, name))) {
      throw new Error('Unreviewed release file ' + name);
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === file) {
  if (process.argv[2] === 'import') copyPublic(resolve(process.argv[3]), resolve(web, 'public'));
  else if (process.argv[2] === 'check') checkRelease(resolve(web, 'public'));
  else throw new Error('Expected import <directory> or check');
}
