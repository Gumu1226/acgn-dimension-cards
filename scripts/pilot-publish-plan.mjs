import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { projectRoot } from './project.mjs';

const git = (...args) => execFileSync('git', args, { cwd: projectRoot, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
const commitId = /^[a-f0-9]{40}$/;

export function publishMode(paths) {
  // 只有进入 ACGN官网的内容变动才自动发布。改检查脚本、工作流或数据文档时只验现网。
  if (paths.some(path => /^(src\/data\/(pilot[^/]*|print-offsets)\.js$|assets\/card-prints\/)/.test(path))) return 'fresh';
  if (paths.some(path => /^(index\.html$|src\/|assets\/(mascot|fonts)\/)/.test(path))) return 'reuse';
  return 'verify';
}

export function workflowPlan(env = process.env, runGit = git) {
  const { GITHUB_EVENT_NAME: event, GITHUB_REF: ref, GITHUB_SHA: sha, GITHUB_EVENT_PATH: path } = env;
  if (event === 'pull_request') return { mode: 'check', dryRun: false };
  if (ref !== 'refs/heads/main' || !commitId.test(sha)) throw Error('只允许在 main 上运行发布流程');
  const { before, inputs } = JSON.parse(readFileSync(path, 'utf8'));
  if (event === 'workflow_dispatch') {
    if (!['reuse', 'fresh'].includes(inputs?.mode) || !['true', 'false'].includes(String(inputs.dry_run))) {
      throw Error('手动发布参数不完整');
    }
    return { mode: inputs.mode, dryRun: String(inputs.dry_run) === 'true' };
  }
  if (event !== 'push' || !commitId.test(before) || /^0+$/.test(before)) throw Error('无法判定推送的变更范围，中止发布');
  // 禁用重命名检测，确保删掉或移出产品目录的文件也计入。用 NUL 处理中文和含换行的路径。
  const names = runGit('diff', '--name-only', '--no-renames', '-z', before, sha, '--').split('\0');
  return { mode: publishMode(names), dryRun: false };
}

// 在提交清单和最终切换前分别检查，防止旧任务排队或上传期间已有新提交。
export function assertCurrentMain(sha, runGit = git) {
  if (!commitId.test(sha) || runGit('rev-parse', 'HEAD').trim() !== sha ||
      runGit('ls-remote', '--exit-code', 'origin', 'refs/heads/main').split(/\s/)[0] !== sha) {
    throw Error('工作区或远端 main 已不是本次提交，中止发布');
  }
}

const mediaType = type => type?.split(';')[0].trim().toLowerCase().replace(/^application\/javascript$/, 'text/javascript');

// here.now 切换后短时间内可能仍返回旧版。遇到第三个版本立即停止，不重试写操作。
export async function verifyPublishedSite(read, previous, version, manifest, wait = delay) {
  for (let attempt = 0; ; attempt++) {
    const active = await read();
    if (active.currentVersionId !== version) {
      if (active.currentVersionId !== previous || attempt === 3) {
        throw Error(`线上版本与发布结果不符，期待 ${version}，实际 ${active.currentVersionId}`);
      }
      await wait(1000 * 2 ** attempt);
      continue;
    }
    const files = new Map(active.manifest.map(file => [file.path, file]));
    if (files.size !== manifest.length || files.size !== active.manifest.length) throw Error('线上文件数量不符或存在重复路径');
    for (const { path, hash, size, contentType } of manifest) {
      const file = files.get(path);
      if (!file || !hash || file.hash !== hash || !/^\d+$/.test(file.size) || Number(file.size) !== Number(size) ||
          (contentType && file.contentType && mediaType(file.contentType) !== mediaType(contentType))) {
        throw Error('线上文件与发布清单不符 ' + path);
      }
    }
    return;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { mode, dryRun } = workflowPlan();
  console.log(`模式 ${mode}，只构建比对 ${dryRun}`);
  appendFileSync(process.env.GITHUB_OUTPUT, `mode=${mode}\n`);
}
