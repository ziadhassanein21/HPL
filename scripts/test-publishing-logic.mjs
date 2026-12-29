import assert from 'assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  buildApprovedArticleMarkdown,
  decideGitHubPublishAction,
  validateApprovedRow,
} from '../automation/lib/publishing-core.mjs';
import { loadAndValidateAllBlogPosts } from '../lib/blog-validator.mjs';

const validRow = {
  id: 'ART-001',
  keyword: 'قواطع حمامات hpl للمقاولين',
  topic: 'قائمة فحص بنود الكميات لقواطع حمامات HPL',
  slug: 'hpl-boq-checklist-test',
  status: 'approved',
  draft_title: 'قائمة فحص: بنود قواطع حمامات "HPL" للمقاولين #السعودية',
  description: 'دليل عملي لمراجعة سماكة الألواح والإكسسوارات: SS304 وSS316 قبل اعتماد عرض السعر.',
  body: [
    'مقدمة عملية للمقاولين والاستشاريين في السعودية حول تجهيز بنود قواطع الحمامات.',
    '',
    '## ما الذي يجب مراجعته؟',
    '',
    '- السماكة المطلوبة حسب الاستخدام.',
    '- نوع الإكسسوارات مثل SS 304 أو SS 316.',
    '',
    'اطلع على [قواطع حمامات HPL](/ar/hpl-bathroom-partitions-ksa) أو [اطلب عرض سعر](/ar#contact).',
  ].join('\n'),
  date: '2026-12-29T09:00:00.000Z',
};

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`OK | ${name}`);
}

test('1. Valid approved row passes validation & blog-validator.mjs round-trip', () => {
  const result = validateApprovedRow(validRow);
  assert.equal(result.valid, true, result.error);
  const markdown = buildApprovedArticleMarkdown(result.normalized);

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hpl-pub-test-'));
  try {
    const arDir = path.join(tmpRoot, 'ar');
    fs.mkdirSync(arDir, { recursive: true });
    fs.writeFileSync(path.join(arDir, `${validRow.slug}.md`), markdown, 'utf8');
    const loaded = loadAndValidateAllBlogPosts({ contentRoot: tmpRoot });
    assert.equal(loaded.ar.length, 1);
    assert.equal(loaded.ar[0].title, validRow.draft_title);
    assert.equal(loaded.ar[0].description, validRow.description);
    assert.equal(loaded.ar[0].keyword, validRow.keyword);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('2. Non-approved status is rejected', () => {
  const res = validateApprovedRow({ ...validRow, status: 'drafted' });
  assert.equal(res.valid, false);
  assert.match(res.error, /approved/);
});

test('3. Missing required field is rejected', () => {
  const res = validateApprovedRow({ ...validRow, description: '   ' });
  assert.equal(res.valid, false);
  assert.match(res.error, /description/);
});

test('4. Invalid slug is rejected', () => {
  const res = validateApprovedRow({ ...validRow, slug: 'Bad_Slug!' });
  assert.equal(res.valid, false);
  assert.match(res.error, /Invalid slug/);
});

test('5. Confirmation marker [تحتاج تأكيد] blocked in title, description, and body', () => {
  assert.equal(validateApprovedRow({ ...validRow, draft_title: 'سعر [تحتاج تأكيد]' }).valid, false);
  assert.equal(validateApprovedRow({ ...validRow, description: 'ضمان [تحتاج تأكيد]' }).valid, false);
  assert.equal(validateApprovedRow({ ...validRow, body: 'المدة [تحتاج تأكيد]' }).valid, false);
});

test('6. Raw HTML in body is blocked', () => {
  const res = validateApprovedRow({ ...validRow, body: 'فقرة <div>HTML</div> غير مسموح.' });
  assert.equal(res.valid, false);
  assert.match(res.error, /Raw HTML/);
});

test('7. Unverified internal link is blocked', () => {
  const res = validateApprovedRow({
    ...validRow,
    body: 'راجع [رابط وهمي](/ar/fake-nonexistent-page) للمزيد.',
  });
  assert.equal(res.valid, false);
  assert.match(res.error, /Unverified internal link/);
});

test('8. GitHub 404 triggers commit action with base64 content', () => {
  const decision = decideGitHubPublishAction({ existingStatusCode: 404, row: validRow });
  assert.equal(decision.action, 'commit');
  assert.equal(decision.path, `content/blog/ar/${validRow.slug}.md`);
  assert.ok(Buffer.from(decision.base64Content, 'base64').toString('utf8').includes(validRow.keyword));
});

test('9. Safe retry: existing matching file skips commit (ignores date drift)', () => {
  const earlierMarkdown = buildApprovedArticleMarkdown({
    ...validateApprovedRow(validRow).normalized,
    date: '2026-12-28T00:00:00.000Z',
  });
  const decision = decideGitHubPublishAction({
    existingStatusCode: 200,
    existingBase64Content: Buffer.from(earlierMarkdown, 'utf8').toString('base64'),
    row: { ...validRow, date: '2026-12-29T12:00:00.000Z' },
  });
  assert.equal(decision.action, 'skip_commit');
});

test('10. Duplicate slug with DIFFERENT existing content fails without overwriting', () => {
  const otherMarkdown = buildApprovedArticleMarkdown({
    ...validateApprovedRow(validRow).normalized,
    body: 'محتوى مقال آخر مختلف تماماً لا يجب الكتابة فوقه أبداً.',
  });
  const decision = decideGitHubPublishAction({
    existingStatusCode: 200,
    existingBase64Content: Buffer.from(otherMarkdown, 'utf8').toString('base64'),
    row: validRow,
  });
  assert.equal(decision.action, 'fail');
  assert.match(decision.error, /different content/);
});

console.log(`\nALL ${passed} PUBLISHING LOGIC TESTS PASSED.`);
