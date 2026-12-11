// 把正式站在 here.now 服务器上整份复制成一个新名字，或给已有测试站改显示名。
// 只接受 POST .../duplicate 和针对新名字的 PATCH。不会 PUT 正式站。
import http from 'node:http';
import https from 'node:https';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { PRODUCTION_SLUG, assertPreviewSlug } from './pilot-test-slug.mjs';

const API = process.env.HERENOW_BASE_URL || 'https://here.now';
const CLIENT = 'github-actions/acgn-test-site';
const TITLE = '跨作品角色收藏卡 · 测试站';
const DESCRIPTION = '与正式站分开的测试站。内容从正式站复制，之后只在这里试改动。';

function apiKey() {
  if (process.env.HERENOW_API_KEY) return process.env.HERENOW_API_KEY.trim();
  const file = join(homedir(), '.herenow/credentials');
  if (existsSync(file)) return readFileSync(file, 'utf8').trim();
  throw Error('没有 here.now 密钥：仓库 Secret HERENOW_API_KEY 未传入。');
}

function redact(text) {
  return String(text).replace(/hnk_[A-Za-z0-9]+/g, 'hnk_[已隐藏]').replace(/Bearer\s+\S+/gi, 'Bearer [已隐藏]');
}

function send(method, path, body) {
  const key = apiKey();
  const data = body && Buffer.from(JSON.stringify(body));
  return new Promise((resolve, reject) => {
    const request = (API.startsWith('https:') ? https : http).request(API + path, {
      method,
      headers: {
        authorization: 'Bearer ' + key,
        'x-herenow-client': CLIENT,
        ...(data && { 'content-type': 'application/json', 'content-length': data.length }),
      },
    }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, type: response.headers['content-type'] || '', bytes: Buffer.concat(chunks) }));
      response.on('error', reject);
    });
    request.on('error', reject);
    request.end(data);
  });
}

async function api(method, path, body) {
  if (method === 'PUT') throw Error('测试站脚本禁止 PUT');
  const response = await send(method, path, body);
  const text = response.bytes.toString('utf8');
  if (response.status < 200 || response.status >= 300) {
    throw Error(`${method} ${path} → ${response.status} ${redact(text).slice(0, 500)}`);
  }
  return response.type.includes('json') && text ? JSON.parse(text) : {};
}

function slugFrom(result) {
  if (result.slug) return String(result.slug).trim();
  const url = String(result.siteUrl || result.primaryUrl || '');
  return url.match(/https?:\/\/([a-z0-9-]+)\.here\.now/i)?.[1] ?? '';
}

function remember(slug) {
  assertPreviewSlug(slug);
  const url = `https://${slug}.here.now/`;
  console.log('测试站 ' + url);
  console.log('正式站 https://' + PRODUCTION_SLUG + '.here.now/ 没有被这个步骤修改。');
  if (process.env.GITHUB_STEP_SUMMARY) {
    writeFileSync(process.env.GITHUB_STEP_SUMMARY, [
      '### 测试站',
      '',
      url,
      '',
      `名字 \`${slug}\`。下次选「更新测试站」，把这个名字填进去，不要填正式站。`,
      '',
      '正式站未被这个步骤修改。',
      '',
    ].join('\n'), { flag: 'a' });
  }
  return url;
}

async function label(slug) {
  const name = assertPreviewSlug(slug);
  await api('PATCH', `/api/v1/publish/${name}/metadata`, {
    displayName: TITLE,
    displayDescription: DESCRIPTION,
    viewer: { title: TITLE, description: DESCRIPTION },
  });
  console.log('已把显示名改成测试站：' + name);
}

async function duplicate() {
  const result = await api('POST', `/api/v1/publish/${PRODUCTION_SLUG}/duplicate`, {
    viewer: { title: TITLE, description: DESCRIPTION },
  });
  const slug = slugFrom(result);
  if (!slug || slug === PRODUCTION_SLUG) throw Error('复制没有返回新名字，已停止。正式站没有被修改。');
  assertPreviewSlug(slug);
  try {
    await label(slug);
  } catch (error) {
    console.warn('测试站已经复制出来，显示名没有改成：' + error.message);
  }
  remember(slug);
}

const mode = process.argv[2];
if (mode === '--duplicate') {
  await duplicate();
} else if (mode === '--label') {
  const slug = assertPreviewSlug(process.argv[3]);
  try {
    await label(slug);
  } catch (error) {
    console.warn('内容已经发到测试站，显示名没有改成：' + redact(error.message));
  }
  remember(slug);
} else {
  console.error('用法：--duplicate 或 --label <测试站名字>');
  process.exit(1);
}
