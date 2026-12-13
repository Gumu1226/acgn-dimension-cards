// 仅由官网 Actions 的受信任务调用。每个操作使用绑定包摘要的独立短期身份凭证。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream, statSync, readFileSync, appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { assertCurrentMain, workflowPlan } from '../pilot-publish-plan.mjs';

const env = process.env;
const plan = workflowPlan();
assert(env.GITHUB_ACTIONS === 'true' && env.GITHUB_REPOSITORY === 'Gumu1226/acgn-dimension-cards');
assert(!plan.dryRun && ['fresh','reuse'].includes(plan.mode));
const dir = join(env.RUNNER_TEMP,'official');
const tar = join(dir,'site.tar');
const {page,mode,previous,index} = JSON.parse(readFileSync(join(dir,'release.json')));
assert(/^release-[a-f0-9]{12}$/.test(page) && ['fresh','reuse'].includes(mode));
assert(plan.mode === 'reuse' || mode === 'fresh');
assert([previous,index].every(h=>/^[a-f0-9]{64}$/.test(h)));
const hash = createHash('sha256');
for await (const block of createReadStream(tar)) hash.update(block);
const digest = hash.digest('hex');
const root = 'https://acgncards.com/';

async function send(op) {
  const url = root + '_acgn/publish/' + op;
  const request = new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL);
  request.searchParams.set('audience',url+'/'+digest);
  const token = await fetch(request,{headers:{Authorization:'Bearer '+env.ACTIONS_ID_TOKEN_REQUEST_TOKEN},
    signal:AbortSignal.timeout(30000),redirect:'error'});
  assert.equal(token.status,200,'无法获取 GitHub 发布身份');
  const {value} = await token.json();
  assert(typeof value === 'string' && value.length > 100);
  const upload = op === 'stage';
  const response = await fetch(url,{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(upload?1800000:60000),
    headers:{Authorization:'Bearer '+value,'X-Content-SHA256':digest,'X-Previous-Index':previous,
      'Content-Length':String(upload?statSync(tar).size:0)},
    ...(upload?{body:createReadStream(tar),duplex:'half'}:{}),
  });
  assert.equal(response.status,200,op+' 未通过，HTTP '+response.status);
  assert.equal(await response.text(),page);
  console.log(op,page);
}

assertCurrentMain(env.GITHUB_SHA);
await send('stage');
try {
  assertCurrentMain(env.GITHUB_SHA);
  await send('activate');
  const home = await fetch(root,{redirect:'error',signal:AbortSignal.timeout(60000)});
  assert(home.ok && createHash('sha256').update(Buffer.from(await home.arrayBuffer())).digest('hex')===index,'首页摘要不符');
  for (const name of ['release','browser']) {
    // 验收子进程不继承短期身份的请求权限。
    const {ACTIONS_ID_TOKEN_REQUEST_TOKEN,ACTIONS_ID_TOKEN_REQUEST_URL,...checks} = env;
    execFileSync(process.execPath,['scripts/check-pilot-'+name+'.mjs','--url',root,'--expect-release',page],
      {env:checks,stdio:'inherit',timeout:300000});
  }
  await send('confirm');
} catch (error) {
  await send('revert').catch(()=>console.error('请检查官网版本，未确认的切换由服务器超时回退'));
  throw error;
}
appendFileSync(env.GITHUB_STEP_SUMMARY,'### [ACGN官网]('+root+') 发布与公网验收通过\n\n'+
  '- 页面 `'+page+'`\n- 模式 `'+mode+'`\n- 提交 `'+env.GITHUB_SHA+'`\n- 首页 SHA-256 `'+index+'`\n');
