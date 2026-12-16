// SPDX-License-Identifier: GPL-3.0-only
// Appended to JDM v1.0.0 web/jdm.js at build time to share its byte renderer.
import {compact_san} from "./core.js";

const MAX_ROWS = 100_000;
const MAX_OUTPUT = 30_000_000;

async function compactEnvelope(bytes, magic) {
    check(bytes.length >= 36 && ascii(magic).every((b,i) => bytes[i] === b), "Invalid " + magic + " envelope");
    const payload = bytes.subarray(36);
    await validate(payload, bytes.subarray(4,36), magic);
    return payload;
}

// Use offsets rather than arrays of strings. Header values can be legacy bytes.
function compactColumns(src, n) {
    const columns = [];
    for (const group of [1,1,1,1,2,1,2,1]) {
        const raw = src.section(), indices = src.section();
        const starts = new Uint32Array(group*n + 1);
        let count = 0;
        for (let i=0; i<raw.length; i++) {
            if (raw[i] !== 0) continue;
            check(++count < starts.length, "Too many JDM tag values");
            starts[count] = i + 1;
        }
        check(starts[count] === raw.length);
        const width = count > 65536 ? 3 : count > 256 ? 2 : 1;
        check(indices.length === width*n*group);
        for (let i=0; i<group; i++) {
            columns.push(slot => {
                let id = 0;
                const at = (i*n + slot)*width;
                for (let j=width-1; j>=0; j--) id = id*256 + indices[at+j];
                check(id < count, "Invalid JDM tag");
                return raw.subarray(starts[id], starts[id+1]-1);
            });
        }
    }
    return columns;
}

function compactFiles(header) {
    check(header.length <= 1_048_576);
    const files = JSON.parse(new TextDecoder("utf-8", {fatal:true}).decode(header));
    check(Array.isArray(files) && files.length >= 1 && files.length <= 4096);
    const names = new Set();
    let total = 0, rows = 0;
    for (const file of files) {
        check(Array.isArray(file) && file.length === 4);
        const [name, count, size, hash] = file;
        check(typeof name === "string" && /^[^\\/:*?"<>|\x00-\x1f]{1,251}\.pgn$/i.test(name)
            && !/^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]) *\./i.test(name)
            && !names.has(name.toLowerCase()), "Invalid PGN name");
        names.add(name.toLowerCase());
        check(Number.isSafeInteger(count) && count >= 0 && Number.isSafeInteger(size) && size >= 0);
        check(typeof hash === "string" && /^[a-f0-9]{64}$/.test(hash));
        total += size;
        rows += count;
        if (total > MAX_OUTPUT || rows > MAX_ROWS) throw new RangeError("JDM expansion limit exceeded");
    }
    return {files, rows};
}

/** Decode a whole compact or dense file locally. Invoke in a dedicated worker. */
export async function readCompact(input, {wasm} = {}) {
    check(input instanceof Uint8Array && globalThis.crypto?.subtle, "JDM requires bytes and Web Crypto");
    if (input.length > 20_000_000) throw new RangeError("JDM upload exceeds 20 MB");
    const dense = input[3] === 53;
    const outer = new Reader(await compactEnvelope(input, dense ? "JDP5" : "JDP2"));
    const page = outer.section();
    const moves = new Reader(await compactEnvelope(outer.bytes.subarray(outer.at), dense ? "JDM5" : "JDM2"));
    ready ??= init(wasm === undefined ? undefined : {module_or_path: wasm})
        .catch(error => { ready = undefined; throw error; });
    await ready;
    const src = new Reader(unxz(page));
    const {files, rows} = compactFiles(src.section());
    const styles = src.section();
    check(styles.length === rows);
    const aux = new Reader(unxz(moves.section()));
    const order = aux.section();
    check(order.length % 3 === 0 && order.length <= rows*3);
    const n = order.length/3;
    const id = at => order[at] + 256*order[at+n] + 65536*order[at+2*n];
    const meta = unstripe(aux.bytes.subarray(aux.at));
    const distinct = word(meta);
    check(distinct > 0 && distinct <= n);
    // The reference encoder sorts unique lines lexicographically. ECO is the one
    // tag column sorted stably by that rank, ignoring template and literal rows.
    const main = [];
    let at = 0;
    for (const style of styles) {
        if (style === 255) continue;
        check((style < 8 || style === 254) && at < n && id(at) < distinct);
        if (style < 8) main.push(id(at));
        at++;
    }
    check(at === n);
    const eco = new Uint32Array(main.length);
    main.map((_,i)=>i).sort((a,b)=>main[a]-main[b] || a-b).forEach((slot,i)=>{ eco[slot]=i; });
    const columns = compactColumns(src,main.length);
    const decoded = new Reader(compact_san(meta, moves.bytes.subarray(moves.at), dense));
    const lines = [];
    for (let i=0; i<distinct; i++) {
        const line = decoded.section();
        check(line.length <= 65535);
        lines.push(line);
    }
    decoded.finish();
    let row = 0, position = 0, slot = 0;
    const results = [];
    for (const [name,count,size,hash] of files) {
        const bytes = new Uint8Array(size);
        let used = 0;
        for (let i=0; i<count; i++) {
            const style = styles[row++];
            let record;
            if (style === 255) {
                record = src.section();
            } else {
                const line = lines[id(position++)];
                if (style === 254) {
                    const pattern = src.section();
                    let marks = 0;
                    for (const b of pattern) if (b === 0) check(++marks <= 4096);
                    record = render({style,data:pattern}, line);
                } else {
                    const tags = columns.slice(0,9+(style>>2)).map((column,i)=>column(i===9 ? eco[slot] : slot));
                    record = render({style,tags}, line);
                    slot++;
                }
            }
            check(used + record.length <= size, "PGN length mismatch");
            bytes.set(record,used);
            used += record.length;
        }
        check(used === size, "PGN length mismatch");
        const digest = Uint8Array.from(hash.match(/../g), pair=>parseInt(pair,16));
        await validate(bytes, digest, "file " + name);
        results.push({name,bytes});
    }
    src.finish();
    return results;
}
