// Pack every folder of PGNs in the browser build, then open the archives of the reference CLI.
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {packFiles, unpackFile} from './.build/web/dist/jdm.js';

const wasm = readFileSync('dist/press.wasm');
const root = process.argv[2];
const same = (got, want, label) => {
    assert.deepEqual(got.map(f => f.name), want.map(f => f.name), label);
    got.forEach((f, i) => assert.equal(Buffer.compare(Buffer.from(f.bytes), Buffer.from(want[i].bytes)), 0, label + ' ' + f.name));
};
for (const set of readdirSync(join(root, 'sets'))) {
    const files = readdirSync(join(root, 'sets', set)).map(name => ({name, bytes: new Uint8Array(readFileSync(join(root, 'sets', set, name)))}));
    const from = performance.now();
    const archive = await packFiles(files, {wasm});
    const magic = Buffer.from(archive.subarray(0, 4)).toString();
    writeFileSync(join(root, 'ours', set + '.jdm'), archive);
    const total = files.reduce((n, f) => n + f.bytes.length, 0);
    console.log(`${set}: ${magic}, ${total} to ${archive.length} bytes in ${Math.round(performance.now() - from)} ms, checked`);
    for (const kind of readdirSync(join(root, 'reference')).filter(name => name.startsWith(set + '.'))) {
        const input = new Uint8Array(readFileSync(join(root, 'reference', kind)));
        const order = [...files].sort((a, b) => a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1);
        same(await unpackFile(input, {wasm}), order, kind);
        input[input.length >> 1] ^= 1;
        await assert.rejects(unpackFile(input, {wasm}), undefined, kind + ' damaged');
    }
}
await assert.rejects(unpackFile(new TextEncoder().encode('[Event "Not an archive"]'), {wasm}), /Not a JDM/);
await assert.rejects(packFiles([{name: 'big.pgn', bytes: new Uint8Array(30_000_001)}], {wasm}), RangeError);
