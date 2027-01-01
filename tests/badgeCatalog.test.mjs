import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === './pricing' || specifier === './productExpiry') return nextResolve(specifier + '.ts', context);
    return nextResolve(specifier, context);
  },
});
const { BADGE_GROUPS, BADGE_CATALOG, getBadgeProgress, mergeBadgeUnlocks, parseBadgeHistory, applyBadgeHistory, badgeHistoryKey } = await import('../src/badgeCatalog.ts');
const defaultCategories = ['口紅', '粉底液', '腮紅', '眼影盤', '保養品', '防曬'];
const empty = {products: [], categories:defaultCategories, defaultCategories, usageLogs:{}, myPostIds:[], likedPostIds:[], today:'2027-01-01'};
const item = (i, category='口紅', fields={}) => ({id:String(i), category, status:'unopened', price:null, zone:'無', ...fields});
const compute = fields => Object.fromEntries(getBadgeProgress({...empty,...fields}).map(b=>[b.id,b]));
test('40 種不同徽章：5 個系列各 8 枚，全部對應獨立 PNG', () => {
  assert.equal(BADGE_CATALOG.length,40);
  assert.equal(new Set(BADGE_CATALOG.map(b=>b.id)).size,40);
  assert.equal(new Set(BADGE_CATALOG.map(b=>b.name)).size,40);
  assert.equal(new Set(BADGE_CATALOG.map(b=>b.image)).size,40);
  for (const g of BADGE_GROUPS) assert.equal(BADGE_CATALOG.filter(b=>b.group===g.id).length,8);
  const folder = new URL('../assets/badges/unlocked/',import.meta.url);
  assert.equal(readdirSync(folder).length,40);
  const map = readFileSync(new URL('../src/badgeImages.ts',import.meta.url),'utf8');
  for(const b of BADGE_CATALOG){
    assert.equal(readFileSync(new URL(b.image+'.png',folder)).subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.ok(map.includes(`${b.image}: require('../assets/badges/unlocked/${b.image}.png')`));
  }
});
test('新帳號沒有自動解鎖，包括整理達人；保留原 8 名', () => {
  assert.equal(getBadgeProgress(empty).filter(b=>b.isUnlocked).length,0);
  for (const name of ['初入美妝','底妝研究員','唇彩控','腮紅收藏家','眼妝玩家','心得編輯','整理達人','美妝典藏家']) assert.ok(BADGE_CATALOG.find(b=>b.name===name));
});
test('照片、備註、零元、缺價格、錯誤價格正確判定',()=>{
  const b=compute({products:[item(1,'口紅',{price:0,photo:'image',notes:'備註'}),item(2,'口紅',{price:' ',photo:' ',notes:' '}),item(3,'口紅',{price:-1}),item(4,'口紅',{price:150})]});
  assert.equal(b['inventory.prices'].value,2);
  assert.equal(b['inventory.photos'].value,1);
  assert.equal(b['inventory.notes'].value,1);
  assert.equal(b['inventory.first'].isUnlocked,true);
  assert.equal(b['inventory.five'].progress,80);
});
test('自訂分類、預設品類與收納區皆區分重複及無效資訊',()=>{
  const b=compute({categories:[...defaultCategories,'刷具','刷具','香水','卸妝'],products:[...defaultCategories.slice(0,5).map((c,i)=>item(i,c,{zone:'A'})),item(6,'刷具',{zone:'1區'}),item(7,'香水',{zone:'20區'}),item(8,'香水',{zone:'21區'})]});
  assert.equal(b['storage.organizer'].value,3);
  assert.equal(b['category.all'].value,5);
  assert.equal(b['category.all'].isUnlocked,false);
  assert.equal(b['category.three'].isUnlocked,true);
  assert.equal(b['storage.threeZones'].value,2);
  assert.equal(b['storage.fiveZoned'].value,7);
});
test('雙效期、有效開封日、空瓶區分',()=>{
  const dual={unopenedExpiry:'2028-01-01',paoMonths:6};
  const b=compute({products:[item(1,'口紅',dual),item(2,'口紅',{...dual,status:'using',openedAt:'2027-01-01'}),item(3,'口紅',{...dual,status:'using',openedAt:'2027-01-02'}),item(4,'口紅',{status:'finished',expiry:'2028-01-01'})]});
  assert.equal(b['expiry.first'].value,2);
  assert.equal(b['expiry.opened'].value,1);
  assert.equal(b['expiry.emptyOne'].value,1);
});
test('拿取與社群心得 ID 不重複，忽略空白及未來日期',()=>{
  const b=compute({products:[item(1,'口紅',{useCount:4,review:'心得',rating:5}),item(2,'口紅',{review:'',rating:3})],usageLogs:{'2026-12-30':['1','1','2'],'2026-12-31':['2','3'],'2027-01-01':[],'2027-01-02':['4']},myPostIds:['101',101,'102',''],likedPostIds:['a','a','b',' ']});
  assert.equal(b['storage.threeUsed'].value,3);
  assert.equal(b['storage.threeDays'].value,2);
  assert.equal(b['community.firstReview'].value,1);
  assert.equal(b['community.threePosts'].value,2);
  assert.equal(b['community.fiveLikes'].value,2);
});
test('用完整測試資料能達成全部 40 種',()=>{
  const products=Array.from({length:30},(_,i)=>item(i,defaultCategories[i%6],{photo:'photo',notes:'notes',price:0,zone:(i%3+1)+'區',unopenedExpiry:'2028-01-01',paoMonths:12,openedAt:'2026-12-01',status:i<5?'finished':'using',rating:5,review:'心得',useCount:1}));
  const usageLogs=Object.fromEntries(Array.from({length:7},(_,i)=>['2026-12-'+(20+i),['1','2','3']]));
  const b=getBadgeProgress({...empty,products,categories:[...defaultCategories,'刷具','香水','卸妝'],usageLogs,myPostIds:['1','2','3'],likedPostIds:['1','2','3','4','5']});
  assert.equal(b.filter(b=>b.isUnlocked).length,40);
});
test('解鎖紀錄保存：即使數量歸零也保留成就、忽略未知 ID、帳號隔離',()=>{
  const current=getBadgeProgress({...empty,products:[item(1)]});
  const history=mergeBadgeUnlocks(current.filter(b=>b.isUnlocked).map(b=>b.id),['unknown','inventory.first']);
  assert.deepEqual(history,['inventory.first']);
  const restored=applyBadgeHistory(getBadgeProgress(empty),parseBadgeHistory(JSON.stringify(history)));
  assert.equal(restored.find(b=>b.id==='inventory.first').isUnlocked,true);
  assert.equal(restored.find(b=>b.id==='inventory.first').progress,100);
  assert.equal(restored.filter(b=>b.isUnlocked).length,1);
  assert.deepEqual(parseBadgeHistory(null),[]);
  assert.throws(()=>parseBadgeHistory('invalid'));
  assert.throws(()=>parseBadgeHistory('{}'));
  assert.notEqual(badgeHistoryKey('NOVERDUE_DATA_GUEST'),badgeHistoryKey('NOVERDUE_DATA_a@example.com'));
  assert.notEqual(badgeHistoryKey('NOVERDUE_DATA_a@example.com'),badgeHistoryKey('NOVERDUE_DATA_b@example.com'));
});
