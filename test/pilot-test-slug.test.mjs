import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRODUCTION_SLUG, assertPreviewSlug, gatePreviewAction } from '../scripts/pilot-test-slug.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

assert.equal(gatePreviewAction('复制正式站', '').slug, '');
assert.equal(gatePreviewAction('复制正式站', '   ').slug, '');
assert.equal(gatePreviewAction('更新测试站', 'warm-lake-f3k9').slug, 'warm-lake-f3k9');
assert.equal(assertPreviewSlug(' saffron-realm-6xfw '), 'saffron-realm-6xfw');

for (const slug of [PRODUCTION_SLUG, ' Unbound-Sketch-Yeg9 ', 'https://unbound-sketch-yeg9.here.now/']) {
  assert.throws(() => gatePreviewAction('更新测试站', slug), /正式站|小写/);
  assert.throws(() => gatePreviewAction('复制正式站', slug), /正式站|不要填名字|小写/);
}
assert.throws(() => gatePreviewAction('复制正式站', 'warm-lake-f3k9'), /不要填名字/);
assert.throws(() => gatePreviewAction('更新测试站', ''), /空的/);
assert.throws(() => gatePreviewAction('发布正式站', ''), /未知操作/);

const workflow = readFileSync(join(root, '.github/workflows/publish-test-site.yml'), 'utf8');
assert.match(workflow, /workflow_dispatch:/);
assert.doesNotMatch(workflow, /^\s*push:\s*$/m);
assert.match(workflow, /secrets\.HERENOW_API_KEY/);
assert.equal(workflow.includes('npm run publish:pilot'), false);
const checkAt = workflow.indexOf('pilot-test-slug.mjs --check');
const publishAt = workflow.indexOf('publish-pilot-site.mjs');
assert.ok(checkAt > 0 && publishAt > checkAt);

const duplicate = readFileSync(join(root, 'scripts/duplicate-pilot-site.mjs'), 'utf8');
assert.match(duplicate, /\/api\/v1\/publish\/\$\{PRODUCTION_SLUG\}\/duplicate/);
assert.match(duplicate, /method === 'PUT'/);
assert.doesNotMatch(duplicate, /api\(\s*'PUT'/);
assert.doesNotMatch(duplicate, /publish-pilot-site/);
