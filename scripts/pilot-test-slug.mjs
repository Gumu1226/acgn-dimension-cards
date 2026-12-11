// 测试站名字校验。正式站 slug 在这里被拒绝，发布脚本不会被这个模块调用。
export const PRODUCTION_SLUG = 'unbound-sketch-yeg9';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function assertPreviewSlug(slug) {
  const name = String(slug ?? '').trim();
  if (!name) throw Error('测试站名字是空的。填 here.now 名字本身，不要填网址。');
  if (name.toLowerCase() === PRODUCTION_SLUG) throw Error('拒绝：unbound-sketch-yeg9 是正式站，这个按钮不会发到那里。');
  if (!SLUG_PATTERN.test(name)) throw Error('测试站名字只能是小写字母、数字和短横线，例如 warm-lake-f3k9。不要带 https:// 或 .here.now。');
  return name;
}

export function gatePreviewAction(action, slug) {
  const name = String(slug ?? '').trim();
  if (name.toLowerCase() === PRODUCTION_SLUG) {
    throw Error('拒绝：unbound-sketch-yeg9 是正式站，这个按钮不会发到那里。');
  }
  if (action === '复制正式站') {
    if (name) throw Error('复制时不要填名字。留空，here.now 会新建一个名字。');
    return { action, slug: '' };
  }
  if (action === '更新测试站') return { action, slug: assertPreviewSlug(name) };
  throw Error('未知操作：' + action);
}

const invoked = process.argv[1] && process.argv[1].endsWith('pilot-test-slug.mjs');
if (invoked) {
  try {
    if (process.argv[2] === '--gate') {
      const result = gatePreviewAction(process.env.TEST_ACTION, process.env.TEST_SLUG);
      process.stdout.write(JSON.stringify(result));
    } else if (process.argv[2] === '--check') {
      process.stdout.write(assertPreviewSlug(process.argv[3] ?? process.env.TEST_SLUG));
    } else {
      throw Error('用法：--gate（读 TEST_ACTION、TEST_SLUG）或 --check <名字>');
    }
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
