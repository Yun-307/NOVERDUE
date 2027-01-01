import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addCalendarMonths, calculateEffectiveExpiry, daysUntilDate, getEffectiveExpiry,
  getOpenedExpiry, getProductDaysLeft, hasCompleteExpiry, isProductExpiring,
  isValidDate, parsePaoMonths, taipeiToday, validateExpiry, withEffectiveExpiry, productStatusLabel,
} from '../src/productExpiry.ts';

const unopened = { id: 'old-1', status: 'unopened', unopenedExpiry: '2028-12-31', paoMonths: 6 };
const opened = { ...unopened, status: 'using', openedAt: '2027-01-01' };

test('未開封：PAO 不啟動，僅採未開封效期', () => {
  assert.equal(getOpenedExpiry(unopened), '');
  assert.equal(calculateEffectiveExpiry(unopened), '2028-12-31');
  assert.equal(validateExpiry(unopened, '2027-01-01'), null);
  assert.equal(withEffectiveExpiry({ ...unopened, openedAt: '2027-01-01' }).openedAt, '');
});
test('開封後期限較早：採開封後到期日', () => {
  assert.equal(getOpenedExpiry(opened), '2027-07-01');
  assert.equal(calculateEffectiveExpiry(opened), '2027-07-01');
  assert.equal(validateExpiry(opened, '2027-01-01'), null);
});
test('未開封有效期限較早：不因開封而延後', () => {
  assert.equal(calculateEffectiveExpiry({ ...opened, unopenedExpiry: '2027-04-30' }), '2027-04-30');
});
test('月底與閏年按日曆月截到月底', () => {
  assert.equal(addCalendarMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(addCalendarMonths('2028-01-31', 1), '2028-02-29');
  assert.equal(addCalendarMonths('2028-02-29', 12), '2029-02-28');
  assert.equal(addCalendarMonths('2027-12-31', 6), '2028-06-30');
});
test('無效日期不被 JavaScript 自動進位', () => {
  for (const d of ['2027-02-29','2027-04-31','2027-13-01','2027-00-01','2027-1-01','']) {
    assert.equal(isValidDate(d), false);
  }
  assert.equal(isValidDate('2028-02-29'), true);
});
test('未開封效期與月數為必填，且月數須為有效整數', () => {
  assert.ok(validateExpiry({ ...unopened, unopenedExpiry: '' }));
  for (const v of [null, '', '-1', '0', '3.5', '121', 'abc', Infinity]) {
    assert.equal(parsePaoMonths(v), null);
    assert.ok(validateExpiry({ ...unopened, paoMonths: v }));
  }
  assert.equal(parsePaoMonths(' 12 '), 12);
});
test('使用中必須填寫實際開封日期，不能在未來', () => {
  for (const d of ['', '2027-01-02', '2027-02-30']) {
    assert.ok(validateExpiry({ ...opened, openedAt: d }, '2027-01-01'));
  }
});
test('舊資料維持原狀，沒有擅自填入開封日或未開封效期', () => {
  const older = { status: 'using', expiry: '2027-01-05', price: 350 };
  assert.equal(hasCompleteExpiry(older), false);
  assert.equal(getEffectiveExpiry(older), '2027-01-05');
  assert.equal(withEffectiveExpiry(older), older);
  assert.equal(getEffectiveExpiry({ status: 'using', effectiveExpiry: '2027-01-01', expiry: '2027-04-01' }), '2027-01-01');
});
test('已空瓶保留日期、心得、價格，但永不進入提醒清單', () => {
  const finished = withEffectiveExpiry({ ...opened, status: 'finished', rating: 5, review: '喜歡', price: 300 });
  assert.equal(finished.effectiveExpiry, '2027-07-01');
  assert.equal(finished.review, '喜歡');
  assert.equal(isProductExpiring(finished, '2027-08-01'), false);
  assert.equal(isProductExpiring({ status: 'finished', expiry: '2027-01-01' }, '2027-01-01'), false);
  assert.equal(isProductExpiring({ ...unopened, status: 'finished' }, '2029-01-01'), false);
});
test('提醒包含未開封與使用中、30 天界線、當天與逾期', () => {
  const p = { ...unopened, unopenedExpiry: '2027-01-31' };
  assert.equal(isProductExpiring(p, '2027-01-01'), true);
  assert.equal(isProductExpiring(p, '2026-12-31'), false);
  assert.equal(getProductDaysLeft(p, '2027-01-31'), 0);
  assert.equal(getProductDaysLeft(p, '2027-02-01'), -1);
  assert.equal(isProductExpiring({ ...opened, unopenedExpiry: '2027-01-31' }, '2027-01-01'), true);
  assert.equal(isProductExpiring({ status: 'unopened', expiry: '' }, '2027-01-01'), false);
});
test('同步欄位：舊版和新版後端取得相同較早日期，保留其他資料', () => {
  const payload = JSON.parse(JSON.stringify(withEffectiveExpiry({ ...opened, expiry: '2028-12-31', price: 0, photo: 'https://example.invalid/photo' })));
  assert.equal(payload.expiry, '2027-07-01');
  assert.equal(payload.effectiveExpiry, payload.expiry);
  assert.equal(payload.unopenedExpiry, '2028-12-31');
  assert.equal(payload.openedAt, '2027-01-01');
  assert.equal(payload.openedExpiry, '2027-07-01');
  assert.equal(payload.paoMonths, 6);
  assert.equal(payload.price, 0);
  assert.equal(payload.photo, 'https://example.invalid/photo');
});
test('使用台灣日曆日期，不受伺服器時區影響', () => {
  assert.equal(taipeiToday(new Date('2026-12-31T16:01:00Z')), '2027-01-01');
  assert.equal(taipeiToday(new Date('2027-01-01T15:59:00Z')), '2027-01-01');
  assert.equal(daysUntilDate('2027-01-02', '2027-01-01'), 1);
});
test('三種商品狀態標籤', () => {
  assert.deepEqual(['unopened','using','finished'].map(productStatusLabel), ['未開封','使用中','已空瓶']);
});
