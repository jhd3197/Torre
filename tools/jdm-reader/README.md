# Rebuilding Torre’s browser reader

The reader in [web/src/vendor/jdm](../../web/src/vendor/jdm) uses [Just Decode Moves v1.0.0](https://github.com/jhd3197/JDM/tree/366893641b958b01b3738924a42703a2d178da9b), licensed under [GPL-3.0-only](../../LICENSE). Torre adds whole-file JDP2 and JDP5 decoding to the indexed JDI3 reader. The two source additions are [compact.rs](compact.rs) and [compact.js](compact.js).

## Build and verify

Use a clean JDM checkout beside Torre. The release build used Rust 1.97.1, wasm-bindgen 0.2.129, Node.js 22 and Python 3.11. Run these commands from the common parent of both projects.

~~~sh
git clone https://github.com/jhd3197/JDM.git
git -C JDM checkout --detach 366893641b958b01b3738924a42703a2d178da9b
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.129 --locked
cargo build --manifest-path JDM/Cargo.toml --release --locked
cd Torre/tools/jdm-reader
node build.mjs ../../../JDM
python -B test.py ../../../JDM
~~~

The build checks every upstream source input against the pinned SHA-256 hashes in [upstream.json](upstream.json), normalizing CRLF to LF. It works in a local .build directory, uses the upstream Cargo.lock and runs the original JDI3 tests. The Python test creates temporary PGNs, packs them with the reference CLI, compares every restored byte in Node, then checks multiple restart blocks, bad checksums and oversized output.

Copy core.js, core_bg.wasm and jdm.js together from dist into ../../web/src/vendor/jdm after the tests pass. Nothing is fetched when a player opens an archive.

## Compact reader limits

Call **await readCompact(bytes)** on a Uint8Array in a dedicated worker with a timeout. It returns an array of objects with name and bytes fields only after verifying both SHA-256 envelopes, every member size and every original PGN digest. Always treat filenames as labels. The existing JDM.open API handles indexed archives separately.

- 20 MB input, 30 MB total restored PGNs, 4,096 members and 100,000 records.
- The upstream XZ reader permits 16 MiB per metadata section. The WebAssembly module has a 128 MiB linear memory ceiling.
- The move decoder accepts at most 4,096 half-moves per coded line and two million across distinct coded lines. JavaScript holds additional arrays for the source, metadata and reconstructed files.

Use the native JDM CLI to extract larger archives before selecting PGNs in Torre.
