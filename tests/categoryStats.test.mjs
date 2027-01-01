import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getCategoryStats } from '../src/categoryStats.ts';

const defaults = ['口紅', '粉底液', '腮紅', '眼影盤', '保養品', '防曬'];
const from = names => names.map(category => ({ category }));
const index = stats => Object.fromEntries(stats.map(s => [s.name, s]));

test('六件各一品類：相同數量而非不同排名，比例約16.7%，各有獨立顏色', () => {
  const data = getCategoryStats(from(defaults));
  assert.equal(data.length, 6);
  assert.equal(new Set(data.map(x => x.color)).size, 6);
  assert.ok(data.every(x => x.count === 1 && x.pct === 16.7));
});
test('十三件：精確計數，百分比保留一位小數，無產品遺漏', () => {
  const data = getCategoryStats(from(['保養品','保養品','保養品','保養品','防曬','防曬','防曬','口紅','口紅','口紅','腮紅','眼影盤','粉底液']));
  assert.equal(data.reduce((n, s) => n + s.count, 0), 13);
  assert.equal(index(data)['保養品'].pct, 30.8);
  assert.equal(index(data)['防曬'].pct, 23.1);
  assert.equal(index(data)['粉底液'].pct, 7.7);
});
test('商品數量與排名變化不會改變既有預設和相同自訂品類的顏色', () => {
  const a = index(getCategoryStats(from([...defaults, '刷具', '香水'])));
  const b = index(getCategoryStats(from(['香水','香水','刷具','口紅','口紅', ...defaults])));
  for (const name of Object.keys(a)) assert.equal(a[name].color, b[name].color);
});
test('無商品或缺少品類不造成計算錯誤', () => {
  assert.deepEqual(getCategoryStats([]), []);
  assert.equal(getCategoryStats([{}, {category:''}])[0].name, '其他');
  assert.equal(getCategoryStats([{}, {category:''}])[0].count, 2);
  assert.equal(getCategoryStats([{category:'__proto__'}])[0].count, 1);
});
test('六種預設顏色相對淺色、黑色背景都有足夠區辨度', () => {
  const lum = hex => {
    const srgb = [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)/255).map(v => v <= 0.04045 ? v / 12.92 : ((v+0.055)/1.055) ** 2.4);
    return srgb[0]*0.2126 + srgb[1]*0.7152 + srgb[2]*0.0722;
  };
  const contrast = (a,b) => (Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
  for (const item of getCategoryStats(from(defaults))) {
    assert.ok(contrast(item.color,'#FAF6F0') >= 3, item.name);
    assert.ok(contrast(item.color,'#000000') >= 3, item.name);
  }
});
