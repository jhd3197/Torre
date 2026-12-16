// SPDX-License-Identifier: GPL-3.0-only
// Build using an unmodified JDM v1.0.0 source checkout. Never write there.
import {copyFileSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {join, resolve} from 'node:path';
import {homedir} from 'node:os';

if (!process.argv[2]) throw new Error('Usage: node build.mjs path/to/JDM');
const root = resolve(process.argv[2]);
const local = resolve('.build');
const web = join(local,'web');
const read = file => readFileSync(file,'utf8').replaceAll('\r\n','\n');
const {commit, sha256} = JSON.parse(read('upstream.json'));
function upstream(file) {
    const source = read(join(root,file));
    if (createHash('sha256').update(source).digest('hex') !== sha256[file]) {
        throw new Error(file + ' differs from pinned jhd3197/JDM commit ' + commit);
    }
    return source;
}
for (const dir of ['src', 'web/src', 'web/dist']) mkdirSync(join(local,dir),{recursive:true});
for (const file of ['src/model.rs','src/model_v5.rs','src/coder.rs','web/Cargo.toml',
    'web/Cargo.lock','web/fixture.json','web/test.mjs','web/package.json']) {
    writeFileSync(join(local,file),upstream(file));
}
writeFileSync(join(web,'src/lib.rs'),upstream('web/src/lib.rs')+'\n'+read('compact.rs'));
const source = upstream('web/jdm.js');
const roots = [homedir(), process.env.CARGO_HOME, local].filter(Boolean);
const flags = roots.map(p=>'--remap-path-prefix='+p+'=/source');
flags.push('-C','link-arg=--max-memory=134217728');
const env = {...process.env,CARGO_ENCODED_RUSTFLAGS: flags.join('\x1f')};
function run(cmd,args) {
    const proc = spawnSync(cmd,args,{cwd:web,env,stdio:'inherit'});
    if (proc.error) throw proc.error;
    if (proc.status !== 0) process.exit(proc.status ?? 1);
}
run('cargo',['build','--locked','--release','--target','wasm32-unknown-unknown']);
run('wasm-bindgen',['--target','web','--out-name','core','--out-dir','dist',
    'target/wasm32-unknown-unknown/release/jdm_web.wasm']);
const binary = readFileSync(join(web,'dist/core_bg.wasm'));
for (const path of roots) {
    if (path.length > 3 && binary.includes(path)) throw new Error('Unexpected local path in binary');
}
writeFileSync(join(web,'dist/jdm.js'),source+'\n'+read('compact.js'));
run('node',['test.mjs']);
mkdirSync('dist',{recursive:true});
for (const name of ['core.js','core_bg.wasm','jdm.js']) copyFileSync(join(web,'dist',name),join('dist',name));
