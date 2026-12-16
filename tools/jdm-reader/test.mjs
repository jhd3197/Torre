import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import {readCompact} from './dist/jdm.js';
const wasm = readFileSync('dist/core_bg.wasm');
const raw = name => readFileSync(join(process.argv[2],name));
for (const name of ['2.jdm', '5.jdm', 'blocks.jdm']) {
    const bytes = raw(name);
    const files = await readCompact(bytes,{wasm});
    assert.equal(files.length,readdirSync(join(process.argv[2],'pgns')).length + Number(name==='blocks.jdm'));
    for (const file of files) {
        const expected = raw(file.name==='Literal.pgn' ? 'literal.pgn' : join('pgns',file.name));
        assert.equal(Buffer.from(file.bytes).compare(expected),0,file.name);
    }
    bytes[42] ^= 1;
    await assert.rejects(readCompact(bytes,{wasm}),/Damaged/);
    console.log(name, files.length,'PGNs matched all original bytes.');
}
await assert.rejects(readCompact(raw('oversize.jdm'),{wasm}),RangeError);
await assert.rejects(readCompact(raw('broken.jdm'),{wasm}),/Damaged/);
await assert.rejects(readCompact(raw('digest.jdm'),{wasm}),/Damaged/);
console.log('Nested checksums, file digests and expansion limit passed.');
