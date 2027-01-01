// SPDX-License-Identifier: GPL-3.0-only
// Appended to jdm.js and ../jdm-reader/compact.js at build time: packs PGNs into a JDM archive
// and opens every JDM format, all inside the worker. Nothing here uses the network.
import {press, unxz_portable, xz} from "./core.js";

const DENSE_LIMIT = 2_000_000;
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
const sha256 = async bytes => new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));

function glue(parts) {
    const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) {
        out.set(part, at);
        at += part.length;
    }
    return out;
}

function sized(bytes) {
    const length = new Uint8Array(4);
    new DataView(length.buffer).setUint32(0, bytes.length, true);
    return [length, bytes];
}

const sealed = async (magic, bytes) => glue([ascii(magic), await sha256(bytes), bytes]);

function start(wasm) {
    ready ??= init({module_or_path: wasm}).catch(error => { ready = undefined; throw error; });
    return ready;
}

async function packPortable(files) {
    const table = ascii(JSON.stringify(files.map(({name, bytes}) => [name, bytes.length])));
    return sealed("JDX2", xz(glue([...sized(table), ...files.map(file => file.bytes)])));
}

async function readPortable(input) {
    const src = new Reader(unxz_portable(await compactEnvelope(input, "JDX2"), MAX_OUTPUT + 1_048_576));
    const table = JSON.parse(new TextDecoder("utf-8", {fatal: true}).decode(src.section()));
    check(Array.isArray(table) && table.length >= 1 && table.length <= 4096);
    const files = table.map(([name, size]) => {
        check(typeof name === "string" && /^[^\\/:*?"<>|\x00-\x1f]{1,251}\.pgn$/i.test(name), "Invalid PGN name");
        check(Number.isSafeInteger(size) && size >= 0);
        return {name, bytes: src.read(size).slice()};
    });
    src.finish();
    return files;
}

async function readIndexed(input, wasm) {
    const archive = await JDM.open(input, {wasm});
    if (archive.files.reduce((sum, file) => sum + file.size, 0) > MAX_OUTPUT) throw new RangeError("JDM expansion limit exceeded");
    const files = [];
    for (const {name, count, size, sha256: expected} of archive.files) {
        const rows = [];
        for (let i = 1; i <= count; i++) rows.push(await archive.get(name, i));
        const bytes = glue(rows);
        check(bytes.length === size && hex(await sha256(bytes)) === expected, "PGN digest mismatch");
        files.push({name, bytes});
    }
    return files;
}

/** Every PGN in a JDM file of any kind, checked against its stored digests. */
export async function unpackFile(input, {wasm} = {}) {
    await start(wasm);
    const magic = String.fromCharCode(...input.subarray(0, 4));
    if (magic === "JDX2") return readPortable(input);
    if (magic === "JDI3") return readIndexed(input, wasm);
    check(magic === "JDP2" || magic === "JDP5", "Not a JDM file");
    return readCompact(input, {wasm});
}

/** One archive for all the files. It is unpacked and compared with them before it is returned. */
export async function packFiles(files, {wasm, dense, onCheck} = {}) {
    await start(wasm);
    const total = files.reduce((sum, file) => sum + file.bytes.length, 0);
    // The larger model saves about 3% more and takes half as long again, which is felt on big collections.
    dense ??= total < DENSE_LIMIT;
    if (total > MAX_OUTPUT || files.length > 4096) throw new RangeError("Too many PGNs");
    const hashes = [];
    for (const file of files) hashes.push(hex(await sha256(file.bytes)));
    const parts = new Reader(press(glue(files.map(file => file.bytes)), Uint32Array.from(files, file => file.bytes.length),
        files.map(file => JSON.stringify(file.name)).join("\n"), hashes.join("\n"), dense));
    let archive;
    if (parts.bytes.length) {
        const catalog = parts.section();
        const moves = await sealed(dense ? "JDM5" : "JDM2", parts.bytes.subarray(parts.at));
        archive = await sealed(dense ? "JDP5" : "JDP2", glue([...sized(catalog), moves]));
    }
    // The chess model has to pay for itself. On a handful of games plain compression can win.
    if (!archive || archive.length > total / 8) {
        const plain = await packPortable(files);
        if (!archive || plain.length < archive.length) archive = plain;
    }
    onCheck?.();
    const back = await unpackFile(archive, {wasm});
    check(back.length === files.length && back.every(({name, bytes}, i) => name === files[i].name
        && bytes.length === files[i].bytes.length && bytes.every((b, k) => b === files[i].bytes[k])), "Round trip failed");
    return archive;
}
