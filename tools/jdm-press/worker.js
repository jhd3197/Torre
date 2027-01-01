// SPDX-License-Identifier: GPL-3.0-only
// The converter's worker. The page sends files and gets files back; it can end the worker at any time.
import {packFiles, unpackFile} from "./jdm.js";

self.onmessage = async ({data: {files, archive, wasm}}) => {
    try {
        if (archive) {
            const unpacked = await unpackFile(archive, {wasm});
            self.postMessage({files: unpacked}, unpacked.map(file => file.bytes.buffer));
        } else {
            const packed = await packFiles(files, {wasm, onCheck: () => self.postMessage({checking: true})});
            self.postMessage({archive: packed}, [packed.buffer]);
        }
    } catch (error) {
        // Running out of memory surfaces as a RangeError or a WebAssembly trap.
        const large = error instanceof RangeError || error instanceof WebAssembly.RuntimeError;
        self.postMessage({error: large ? "size" : "broken"});
    }
};
