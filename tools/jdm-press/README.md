# Building the PGN to JDM converter

The converter at [torre.sh/pgn-to-jdm](https://torre.sh/pgn-to-jdm) packs PGN files in the visitor's browser. This folder is its source, licensed under [GPL-3.0-only](../../LICENSE). It adds a packer to the browser reader in [jdm-reader](../jdm-reader), on top of an unmodified [Just Decode Moves v1.0.0](https://github.com/jhd3197/JDM/tree/366893641b958b01b3738924a42703a2d178da9b) checkout.

- [press.rs](press.rs): recognizes the games and writes their moves, in WebAssembly.
- [press.js](press.js): picks the format, builds the file, then unpacks it again and compares every byte.
- [worker.js](worker.js): runs both away from the page.

## Build and test

Follow the JDM, Rust and wasm-bindgen steps in the [jdm-reader README](../jdm-reader/README.md) first. The build also needs esbuild 0.25.10, which `npm ci` installs in the `gateway` folder of the torre.sh repository. On Windows, use the Rust from rustup, because other installs do not have the WebAssembly target.

~~~sh
cd Torre/tools/jdm-press
node build.mjs ../../../JDM ../../../torre.sh/gateway/node_modules/esbuild
python -B test.py ../../../JDM
~~~

The test packs here and unpacks with the JDM command line, then the other way round, and checks that damaged files are refused. Add `--extra file.pgn` to try your own games.

Copy `dist/press.js` to `gateway/static/jdm/worker.js` and `dist/press.wasm` to `gateway/static/jdm/codec.wasm` in the torre.sh repository.
