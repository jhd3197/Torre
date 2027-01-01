// SPDX-License-Identifier: GPL-3.0-only
// The reader of ../jdm-reader plus the packing half, in one worker file and one WebAssembly file.
// Usage: node build.mjs path/to/JDM path/to/esbuild. Uses an unmodified JDM v1.0.0 checkout.
import {createHash} from 'node:crypto';
import {copyFileSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {homedir} from 'node:os';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [jdm, esbuild] = process.argv.slice(2);
if (!jdm || !esbuild) throw new Error('Usage: node build.mjs path/to/JDM path/to/node_modules/esbuild');
const root = resolve(jdm), local = resolve('.build'), web = join(local, 'web');
const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const {commit, sha256} = JSON.parse(read('../jdm-reader/upstream.json'));
function upstream(file) {
    const source = read(join(root, file));
    if (createHash('sha256').update(source).digest('hex') !== sha256[file]) {
        throw new Error(file + ' differs from pinned jhd3197/JDM commit ' + commit);
    }
    return source;
}
for (const dir of ['src', 'web/src', 'web/dist']) mkdirSync(join(local, dir), {recursive: true});
for (const file of ['src/model.rs', 'src/model_v5.rs', 'src/coder.rs', 'web/Cargo.lock']) writeFileSync(join(local, file), upstream(file));
// The same pinned crates. Only the XZ writer is switched on.
const manifest = upstream('web/Cargo.toml').replace('features = ["std", "xz"]', 'features = ["std", "xz", "encoder"]')
    .replace('opt-level = "s"', 'opt-level = 3');
if (!manifest.includes('"encoder"') || !manifest.includes('opt-level = 3')) throw new Error('Unexpected Cargo.toml');
writeFileSync(join(web, 'Cargo.toml'), manifest);
writeFileSync(join(web, 'src/lib.rs'), [upstream('web/src/lib.rs'), read('../jdm-reader/compact.rs'), read('press.rs')].join('\n'));
const roots = [homedir(), process.env.CARGO_HOME, local].filter(Boolean);
// The XZ writer's 8 MiB window needs about 100 MB of working memory on top of the files.
const flags = [...roots.map(p => '--remap-path-prefix=' + p + '=/source'), '-C', 'link-arg=--max-memory=536870912'];
function run(cmd, args) {
    const proc = spawnSync(cmd, args, {cwd: web, env: {...process.env, CARGO_ENCODED_RUSTFLAGS: flags.join('\x1f')}, stdio: 'inherit'});
    if (proc.error) throw proc.error;
    if (proc.status !== 0) process.exit(proc.status ?? 1);
}
run('cargo', ['build', '--locked', '--release', '--target', 'wasm32-unknown-unknown']);
run('wasm-bindgen', ['--target', 'web', '--out-name', 'core', '--out-dir', 'dist', 'target/wasm32-unknown-unknown/release/jdm_web.wasm']);
const binary = readFileSync(join(web, 'dist/core_bg.wasm'));
for (const path of roots) if (path.length > 3 && binary.includes(path)) throw new Error('Unexpected local path in binary');
writeFileSync(join(web, 'dist/jdm.js'), [upstream('web/jdm.js'), read('../jdm-reader/compact.js'), read('press.js')].join('\n'));
writeFileSync(join(web, 'dist/worker.js'), read('worker.js'));
mkdirSync('dist', {recursive: true});
const {build} = await import(pathToFileURL(join(resolve(esbuild), 'lib/main.js')));
await build({
    entryPoints: [join(web, 'dist/worker.js')], bundle: true, minify: true, format: 'iife', outfile: 'dist/press.js',
    // The page passes the address of the WebAssembly file, so the default one is never used.
    define: {'import.meta.url': '"about:blank"'},
    banner: {js: '// Just Decode Moves, GPL-3.0-only. Source: https://github.com/jhd3197/Torre/tree/main/tools/jdm-press'},
    legalComments: 'none',
});
copyFileSync(join(web, 'dist/core_bg.wasm'), 'dist/press.wasm');
