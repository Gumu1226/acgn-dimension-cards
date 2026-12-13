// 以当前仓库生成官网单页。增量构建只读官网的索引和卡表，不执行下载内容。
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join, dirname, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectRoot } from '../project.mjs';
import { checkPilotBuild, checkPilotIndex } from '../check-pilot-release.mjs';
import { fastPreview } from '../hk-preview/fast.mjs';
import { digest } from '../hk-preview/bundle.mjs';

const origin = 'https://acgncards.com/';
const version = /^release-[a-f0-9]{12}$/;

async function get(path) {
  const res = await fetch(new URL(path,origin), { redirect:'error', signal:AbortSignal.timeout(45000) });
  assert.equal(res.status,200,path+' 读取失败');
  return Buffer.from(await res.arrayBuffer());
}

async function reuse(base, info) {
  const queue = new Set(['src/data/pilot.js','src/data/pilot-scores.js']);
  for (const name of queue) {
    assert(/^src\/data\/[a-zA-Z0-9_-]+\.js$/.test(name));
    const file = readFileSync(join(projectRoot,name));
    if (!file.equals(await get(info.page+'/'+name))) return false;
    for (const [, spec] of file.toString().matchAll(/(?:from|import)\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
      queue.add(posix.join(posix.dirname(name),spec));
    }
    mkdirSync(dirname(join(base,name)),{recursive:true});
    writeFileSync(join(base,name),file);
  }
  for (const name of ['src/data/pilot-art.js','src/data/print-offsets.js']) {
    writeFileSync(join(base,name),await get(info.page+'/'+name));
  }
  return true;
}

export async function officialIndex(siteDir, carried={}) {
  siteDir = realpathSync(siteDir);
  const files = new Map();
  for (const [key,{size,hash}] of Object.entries(carried)) {
    assert(/^release-[a-f0-9]{12}\/assets\/print-bundles\/\d+-(front|back|thumb)\.bin$/.test(key));
    files.set(key,{carried:true,size,hash});
  }
  for (const key of readdirSync(siteDir,{recursive:true})) {
    const local = join(siteDir,key), stat = statSync(local);
    if (!stat.isFile()) continue;
    assert(!files.has(key));
    files.set(key,{key,local,size:stat.size,sha256:digest(readFileSync(local))});
  }
  const index = readFileSync(join(siteDir,'index.html'));
  const page = checkPilotBuild({siteDir,files});
  const preview = await fastPreview({page,index,assets:files,files},{inline:true});
  const html = preview.files.get(preview.entry).decoded.toString();
  // WebKit 中动态 import 和 Worker 从页面 URL 解析，必须显式绑定版本目录。
  const body = html.replace('<base href="./">','<base href="./'+page+'/">')
    .replaceAll("import('./src/","import('/"+page+"/src/")
    .replaceAll('new URL("./src/','new URL("/'+page+'/src/')
    .replace('<script type="module">','<script type="module" data-acgn-entry="'+page+'">');
  assert(body.includes('<title>ACGN官网</title>') && body.includes('property="og:title" content="ACGN官网"'));
  assert(body.includes("import('/"+page+"/src/game/koma-journal.js')") &&
    body.includes("import('/"+page+"/src/data/pilot-scores.js')") && !/import\(\s*['"]\.\/src\//.test(body));
  checkPilotIndex(body,page);
  return {page,body,paths:[...files.keys()].filter(key=>!files.get(key).carried).sort()};
}

async function build(mode) {
  assert(['fresh','reuse'].includes(mode));
  const dir = resolve(process.env.ACGN_OUTPUT || 'outputs/官网发布');
  mkdirSync(dir,{recursive:true});
  const work = mkdtempSync(join(dir,'build-'));
  const info = JSON.parse(await get('acgn-prints.txt'));
  assert(version.test(info.page) && version.test(info.media) && /^[a-f0-9]{64}$/.test(info.index));
  assert.equal(digest(await get('')),info.index,'官网已变更，请重新构建');
  const args = ['scripts/build-pilot-site.mjs'];
  if (mode==='reuse') {
    const live = join(work,'live');
    if (!await reuse(live,info)) { process.exitCode=78; return; }
    args.push('--live-prints',live,'--print-release',info.media);
  } else args.push('--webp');
  const siteDir = execFileSync(process.execPath,args,{cwd:projectRoot,env:{...process.env,PILOT_BUILD_OUTPUT:work},
    encoding:'utf8',stdio:['ignore','pipe','inherit']}).trim().split('\n').at(-1);
  const {page,body,paths} = await officialIndex(siteDir,mode==='reuse'?info.files:{});
  writeFileSync(join(siteDir,'index.html'),body);
  assert(paths.every(key=>/^[\w][\w./-]+$/.test(key) && !key.includes('..')));
  execFileSync('tar',['-cf',join(dir,'site.tar'),'-C',siteDir,'-T','-'],{
    input:paths.join('\n')+'\n',env:{...process.env,COPYFILE_DISABLE:'1'}});
  writeFileSync(join(dir,'release.json'),JSON.stringify({page,previous:info.index,index:digest(Buffer.from(body)),mode}));
  console.log('ACGN官网',page,mode,paths.length,'个文件');
}

if (process.argv[1]===fileURLToPath(import.meta.url)) await build(process.argv[2]);
