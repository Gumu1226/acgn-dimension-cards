import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { promisify } from 'node:util';
import { projectRoot } from '../scripts/project.mjs';
import { pilotCards } from '../src/data/pilot.js';
import { printModule } from '../scripts/bind-print-release.mjs';
import { checkPilotBuild, checkPrintIndex, foilPaths, retainPreviousFiles } from '../scripts/check-pilot-release.mjs';
import { fontFolder, fontFolderIn, fontPaths } from '../scripts/pilot-fonts.mjs';
import { assertCurrentMain, publishMode, verifyPublishedSite, workflowPlan } from '../scripts/pilot-publish-plan.mjs';

const workflow = readFileSync(join(projectRoot, '.github/workflows/publish-pilot.yml'), 'utf8');
const main = { GITHUB_REF: 'refs/heads/main', GITHUB_SHA: 'a'.repeat(40), GITHUB_EVENT_NAME: 'push' };

function tempDir(t) {
  const root = mkdtempSync(join(tmpdir(), 'acgn 发布测试-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

test('发布计划按完整推送范围判定，流程改动只验现网，PR 永不发布', t => {
  const checks = ['scripts/publish-pilot-site.mjs', '.github/workflows/publish-pilot.yml',
    'scripts/check-pilot-release.mjs', 'scripts/build-pilot-site.mjs', 'test/pilot-publish.test.mjs',
    'package-lock.json', 'package.json', 'docs/project/当前进度.md', '_config.yml'];
  assert.equal(publishMode(checks), 'verify');
  for (const page of ['index.html', 'src/game.js', 'src/foil/SSR/etch.png', 'assets/mascot/a.mp4', 'assets/fonts/a.woff']) {
    assert.equal(publishMode([...checks, page]), 'reuse');
  }
  for (const print of ['src/data/pilot.js', 'src/data/pilot-wave4.js', 'src/data/pilot-scores.js',
    'src/data/print-offsets.js', 'assets/card-prints/某角色/back.png']) {
    assert.equal(publishMode(['src/game.js', print]), 'fresh');
  }
  assert.equal(workflowPlan({ GITHUB_EVENT_NAME: 'pull_request' }).mode, 'check');
  assert.throws(() => workflowPlan({ ...main, GITHUB_REF: 'refs/heads/test' }), /main/);
  const path = join(tempDir(t), 'event.json');
  const env = { ...main, GITHUB_EVENT_PATH: path };
  const before = 'b'.repeat(40);
  writeFileSync(path, JSON.stringify({ before }));
  assert.equal(workflowPlan(env, (...args) => {
    assert.deepEqual(args, ['diff', '--name-only', '--no-renames', '-z', before, main.GITHUB_SHA, '--']);
    return checks.join('\0');
  }).mode, 'verify');
  writeFileSync(path, JSON.stringify({ before: '0'.repeat(40) }));
  assert.throws(() => workflowPlan(env), /变更范围/);
  writeFileSync(path, JSON.stringify({ inputs: { mode: 'fresh', dry_run: 'true' } }));
  assert.deepEqual(workflowPlan({ ...env, GITHUB_EVENT_NAME: 'workflow_dispatch' }), { mode: 'fresh', dryRun: true });
});

test('拒绝过期 main 和错误的检出提交', () => {
  const sha = main.GITHUB_SHA;
  assertCurrentMain(sha, cmd => cmd === 'rev-parse' ? sha : sha + '\trefs/heads/main\n');
  for (const stale of ['rev-parse', 'ls-remote']) {
    assert.throws(() => assertCurrentMain(sha, cmd => cmd === stale ? 'b'.repeat(40) : sha), /中止发布/);
  }
});

test('回读核对版本和全部文件，短暂旧版可重试，第三方切换与清单差异均失败', async () => {
  const file = { path: 'index.html', size: 30, contentType: 'text/html; charset=utf-8', hash: 'sha' };
  const bundle = { path: 'release-old/assets/print-bundles/0-thumb.bin', size: 90, hash: 'sha2' };
  const manifest = [file, bundle];
  const active = { currentVersionId: 'new', manifest: [bundle, { ...file, size: '30', contentType: 'text/html' }] };
  const old = { currentVersionId: 'old' };
  const verify = read => verifyPublishedSite(read, 'old', 'new', manifest, () => {});
  let count = 0;
  await verify(() => ++count === 1 ? old : active);
  assert.equal(count, 2);
  count = 0;
  await assert.rejects(verify(() => { count++; return old; }), /版本/);
  assert.equal(count, 4);
  count = 0;
  await assert.rejects(verify(() => { count++; return { currentVersionId: 'other' }; }), /版本/);
  assert.equal(count, 1);
  for (const bad of [[file], [file, bundle, bundle], [file, { ...bundle, path: 'wrong' }],
    [file, { ...bundle, size: 91 }], [file, { ...bundle, hash: 'bad' }], [{ ...file, contentType: 'image/png' }, bundle]]) {
    await assert.rejects(verify(() => ({ ...active, manifest: bad })), /线上文件/);
  }
});

test('工作流以无密钥预检为前置，只有 main 两个发布步骤可接收密钥', () => {
  assert.match(workflow, /\n  pull_request:\n/);
  assert.doesNotMatch(workflow, /pull_request_target|continue-on-error|secrets: inherit/);
  const steps = workflow.split(/^      - (?:name|uses): /m);
  const secret = steps.filter(step => step.includes('secrets.HERENOW_API_KEY'));
  assert.equal(secret.length, 2);
  for (const step of secret) {
    assert.match(step, /if: github.event_name != 'pull_request' && github.ref == 'refs\/heads\/main'/);
    assert.match(step, /node scripts\/publish-pilot-site\.mjs/);
  }
  const before = workflow.slice(0, workflow.indexOf(secret[0]));
  for (const item of ['assets/card-prints/bgm-7254', 'npm test', 'check-project-data.py --rarity-pool',
    'npm run check:pilot', 'node scripts/check-pilot-browser.mjs']) assert.ok(before.includes(item), item);
  assert.doesNotMatch(before, /\n +assets\/card-prints\s*\n/);
  assert.match(secret[0], /steps.plan.outputs.mode == 'reuse'/);
  assert.match(secret[1], /steps.prints.outcome == 'success'/);
  assert.match(workflow, /steps.plan.outputs.mode == 'fresh' \|\| steps.reuse.outputs.fallback == 'true'/);
});

// 实跑 Actions 的 shell 片段。替身命令仅回显参数，既不跑真实发布命令也不访问公网。
test('只有明确的卡池变动会重试 fresh，线上验收锁定发布目录并传播失败', t => {
  const steps = workflow.split(/^      - name: /m);
  const shell = step => step.split('        run: |\n')[1].replaceAll(/\$\{\{ inputs.dry_run .*?\}\}/g, '');
  const reuse = shell(steps.find(step => step.includes('id: reuse')));
  const live = shell(steps.at(-1));
  const output = join(tempDir(t), 'workflow output');
  const run = (script, values) => spawnSync('bash', ['-euc',
    'node() { echo "$@"; return "$STATUS"; }\n' + script], {
    encoding: 'utf8', env: { STATUS: '0', GITHUB_OUTPUT: output, ...values },
  });
  writeFileSync(output, '');
  assert.equal(run(reuse, { STATUS: '1' }).status, 1);
  assert.equal(run(reuse, {}).status, 0);
  assert.equal(readFileSync(output, 'utf8'), '');
  const fallback = run(reuse, { STATUS: '78' });
  assert.equal(fallback.status, 0);
  assert.match(readFileSync(output, 'utf8'), /fallback=true/);
  const verify = { MODE: 'verify', RELEASE: '' };
  const published = { MODE: 'fresh', RELEASE: 'release-9117b23ff108' };
  assert.notEqual(run(live, { ...verify, MODE: 'reuse' }).status, 0);
  assert.equal(run(live, { ...verify, STATUS: '9' }).status, 9);
  for (const env of [verify, published]) {
    const result = run(live, env);
    assert.equal(result.status, 0, result.stderr);
    const suffix = env.RELEASE ? ' --expect-release ' + env.RELEASE : '';
    for (const command of ['release', 'browser']) {
      assert.ok(result.stdout.split('\n').includes(`scripts/check-pilot-${command}.mjs --url https://unbound-sketch-yeg9.here.now/${suffix}`));
    }
  }
});

test('发布命令阻断 PR、缺密钥及无效产物，正式和 dry-run 都先校验再写入', async t => {
  const root = tempDir(t);
  const event = join(root, 'event.json');
  writeFileSync(event, JSON.stringify({ inputs: { mode: 'fresh', dry_run: 'false' } }));
  writeFileSync(join(root, 'index.html'), '<base href="./release-000000000000/">');
  const requests = [];
  const server = createServer((req, res) => {
    requests.push(req.method);
    if (req.method !== 'GET') return res.writeHead(400).end();
    if (req.url.endsWith('/files/index.html')) return res.end('<base href="./release-000000000000/">');
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ currentVersionId: 'old', manifest: [] }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const run = (env, ...args) => promisify(execFile)(process.execPath,
    ['scripts/publish-pilot-site.mjs', '--dir', root, '--fresh', ...args], {
      cwd: projectRoot, timeout: 15000,
      env: { HOME: root, PATH: process.env.PATH, HERENOW_API_KEY: 'test-only',
        HERENOW_BASE_URL: 'http://127.0.0.1:' + server.address().port, ...env },
    });
  const ci = { ...main, GITHUB_ACTIONS: 'true', GITHUB_EVENT_PATH: event, GITHUB_EVENT_NAME: 'workflow_dispatch' };
  await assert.rejects(run({ ...ci, GITHUB_EVENT_NAME: 'pull_request' }), /不允许此发布操作/);
  await assert.rejects(run({ ...ci, HERENOW_API_KEY: ' ' }), /HERENOW_API_KEY/);
  assert.deepEqual(requests, []);
  for (const args of [[], ['--dry-run']]) {
    await assert.rejects(run({}, ...args), error => error.code === 1 && /首页版本或卡数不符/.test(error.stderr));
    assert.deepEqual(requests.splice(0), ['GET', 'GET']);
  }
});

// 本地生成模拟沿用清单，不下载成卡包。实际构建独立站，并在无密钥环境核对发布前检查。
test('真实构建核对全部成卡包，拦住缺动作、缺名单脚本和末包丢失', async t => {
  const root = tempDir(t);
  const dir = join(root, 'src/data');
  mkdirSync(dir, { recursive:true });
  for (const name of readdirSync(join(projectRoot, 'src/data'))) {
    if (name === 'pilot-art.js' || name === 'print-offsets.js') continue;
    symlinkSync(join(projectRoot, 'src/data', name), join(dir, name));
  }
  const release = 'release-abc123456789';
  const files = new Map(), offsets = {};
  const ids = pilotCards.map(card => card.id);
  const last = Math.floor((ids.length - 1) / 10);
  for (let i = 0; i <= last; i++) for (const side of ['front','back','thumb']) {
    const path = 'assets/print-bundles/' + i + '-' + side + '.bin';
    const n = Math.min(10, ids.length - 10*i);
    const ends = Array.from({length:n}, (_,j) => 4*(n+1) + (j+1)*100);
    offsets['./'+path] = ends;
    files.set(release+'/'+path, {carried:true, size:ends.at(-1), hash:'a'.repeat(64)});
  }
  writeFileSync(join(dir,'pilot-art.js'), printModule(ids, './assets/print-bundles/'));
  writeFileSync(join(dir,'print-offsets.js'), 'export default ' + JSON.stringify(offsets) + ';\n');
  const args = ['scripts/build-pilot-site.mjs','--live-prints',root,'--print-release',release];
  const run = () => promisify(execFile)(process.execPath, args, {
    cwd:projectRoot, env:{ ...process.env, PILOT_BUILD_OUTPUT:join(root,'build') }, timeout:30000,
  });
  const siteDir = (await run()).stdout.trim();
  assert.ok(siteDir.startsWith(join(root,'build')+'/'));
  for (const path of readdirSync(siteDir,{recursive:true})) {
    const local = join(siteDir,path), info = statSync(local);
    if (info.isFile()) files.set(path,{local, size:info.size});
  }
  const check = () => checkPilotBuild({siteDir,files});
  const page = check();
  const home = readFileSync(join(siteDir,'index.html'),'utf8');
  assert.doesNotMatch(home, /id="pilotGallery"|全卡预览/);
  for (const id of ['komaButton','pilotArchive','binderButton']) assert.ok(home.includes('id="'+id+'"'), id);
  const fonts = fontFolderIn(home);
  const read = name => readFileSync(join(projectRoot,name));
  assert.equal(fonts, fontFolder(read));
  const style = readFileSync(join(siteDir,page,'src/styles/game.css'),'utf8');
  for (const path of fontPaths) {
    const url = fonts + '/' + path.split('/').pop();
    if (path.endsWith('.woff')) assert.ok(style.includes("url('../../../" + url + "')"));
    assert.deepEqual(readFileSync(join(siteDir,url)),read(path));
    assert.ok(!files.has(page+'/'+path));
    assert.notEqual(fontFolder(name => name === path ? Buffer.from('changed') : read(name)), fonts);
  }
  for (const key of [page+'/assets/mascot/tiaoge-lean-wink.mp4',page+'/assets/mascot/koma/N-0.webp',
    page+'/assets/mascot/koma/scene-19.webp',page+'/assets/mascot/koma/UR-1.webp',page+'/assets/mascot/koma/profile.png',
    page+'/assets/mascot/koma/profile.webp',page+'/src/game/pilot-roster-worker.js',
    ...foilPaths.map(path => page+'/'+path),
    fonts+'/archive-bold.woff',fonts+'/archive-regular.woff',fonts+'/LICENSE.txt',
    release+'/assets/print-bundles/'+last+'-front.bin']) {
    const file = files.get(key);
    assert.ok(file,key);
    files.delete(key);
    assert.throws(check, error => error.message.includes(key.split('/').pop()));
    files.set(key,file);
  }
  // 再沿用已经跨目录的页面，其包仍在第一版目录。两种入口都必须重现同一个发布版号。
  for (const options of [['--reuse-prints',join(siteDir,page)],['--live-prints',join(siteDir,page),'--print-release',release]]) {
    const {stdout} = await promisify(execFile)(process.execPath,['scripts/build-pilot-site.mjs',...options],{
      cwd:projectRoot, env:{ ...process.env, PILOT_BUILD_OUTPUT:join(root,'build') }, timeout:30000,
    });
    assert.equal(stdout.trim(),siteDir);
  }
  // 换掉模拟的远端评分引用，确认构建不会导入它。删除测试目录里的软链接，不触碰原文件。
  const scores = join(dir, 'pilot-scores.js');
  unlinkSync(scores);
  writeFileSync(scores, 'throw Error("unexpected evaluation");');
  await assert.rejects(run(), /卡池或评分有变/);
});

function bundleFixture(ids,root,size) {
  const art = printModule(ids,root,size), offsets = {};
  for (let i=0;i<ids.length;i+=size) for (const side of ['front','back','thumb']) {
    const n = Math.min(size,ids.length-i);
    offsets[root+(i/size)+'-'+side+'.bin'] = Array.from({length:n},(_,j) => 4*(n+1) + (j+1)*120);
  }
  const index = 'export default ' + JSON.stringify(offsets) + ';\n';
  return {art,index,...checkPrintIndex(art,index,ids)};
}

function previousFixture({separate,fresh,size}) {
  const page = 'release-941ca78e6f39';
  const print = separate ? 'release-755b12a89f20' : page;
  const fonts = 'fonts-27e54ae5f29f3d91';
  const ids = pilotCards.map(c => c.id);
  const old = bundleFixture(ids,(separate ? '../'+print : '.')+'/assets/print-bundles/',size);
  const next = bundleFixture(ids,(fresh ? '.' : '../'+print)+'/assets/print-bundles/',fresh ? 16 : size);
  const html = '<html data-fonts="'+fonts+'"><base href="./'+page+'/">共 '+ids.length+' 张 ·';
  const live = new Map(), files = new Map();
  const add = (path,text='x') => live.set(path,{path,size:Buffer.byteLength(text),hash:createHash('sha256').update(text).digest('hex')});
  add(page+'/src/data/pilot-art.js',old.art);
  add(page+'/src/data/print-offsets.js',old.index);
  for (const path of ['src/main.js','src/game.js','src/styles/game.css','src/data/pilot.js','src/data/pilot-scores.js','src/game/lazy.js']) add(page+'/'+path);
  for (const path of fontPaths) add(fonts+'/'+path.split('/').pop());
  for (const [ref,ends] of Object.entries(old.offsets)) {
    const path = posix.join(page,ref);
    live.set(path,{path,size:ends.at(-1),hash:'c'.repeat(64)});
  }
  if (fresh) for (const ref of Object.keys(next.offsets)) files.set('release-cccccccccccc/'+ref.slice(2),{});
  const shared = fonts+'/archive-bold.woff';
  files.set(shared,{...live.get(shared),local:true});
  add('release-000000000000/src/main.js');
  return {files,live,html,art:old.art,index:old.index,next,fresh,page,print,shared};
}

test('fresh 与增量均保留上一版页面、实际成卡目录和字体，共用路径只计一次', () => {
  for (const size of [10,16]) for (const separate of [true,false]) for (const fresh of [true,false]) {
    const fixture = previousFixture({separate,fresh,size});
    const {files,page,print,shared,live} = fixture;
    const {keptPrevious,printRelease} = retainPreviousFiles(fixture);
    assert.equal(printRelease,print);
    assert.equal(keptPrevious,live.size-2);
    assert.equal(files.get(shared).local,true);
    assert.ok(files.get(page+'/src/game/lazy.js').carried);
    assert.equal(files.has('release-000000000000/src/main.js'),false);
    assert.equal([...files.keys()].filter(path => path.endsWith('.bin')).length,
      3*Math.ceil(pilotCards.length/size) + (fresh ? 3*Math.ceil(pilotCards.length/16) : 0));
  }
});

test('旧版缺包、同路径冲突、偏移错配或完整清单超过 2500 时禁止继续', () => {
  for (const fresh of [true,false]) {
    const make = () => previousFixture({separate:true,fresh,size:10});
    const missing = make();
    missing.live.delete(missing.print+'/assets/print-bundles/0-thumb.bin');
    assert.throws(()=>retainPreviousFiles(missing),/0-thumb.bin/);
    const conflict = make();
    conflict.files.get(conflict.shared).hash = 'd'.repeat(64);
    assert.throws(()=>retainPreviousFiles(conflict),/冲突/);
    const full = make();
    while (full.files.size+full.live.size-2 < 2500) full.files.set('other-'+full.files.size,{});
    retainPreviousFiles(full);
    assert.equal(full.files.size,2500);
    full.files.set('one-too-many',{});
    assert.throws(()=>retainPreviousFiles(full),/2501.*2500/);
    if (!fresh) {
      const changed = make();
      changed.next.offsets[changed.next.root+'0-thumb.bin'][0]++;
      assert.throws(()=>retainPreviousFiles(changed),/偏移/);
    }
  }
});
