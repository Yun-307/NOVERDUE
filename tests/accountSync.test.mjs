import assert from 'node:assert/strict';
import {test} from 'node:test';
import {registerHooks,createRequire} from 'node:module';
registerHooks({resolve(specifier,context,next){return next(['./productExpiry','./badgeCatalog','./pricing'].includes(specifier)?specifier+'.ts':specifier,context);}});
const {hydrateAccount,localSnapshot,normalizeState,snapshotKey,readLocalSync}=await import('../src/accountSync.ts');
const require=createRequire(import.meta.url);
const backend=require('../backend/accountSync.js');
const p=(id,category='口紅')=>({id,category,name:'商品',brand:'品牌',status:'unopened',price:0,unopenedExpiry:'2028-01-01',paoMonths:6});
const local=localSnapshot({products:[p('local')],categories:['口紅','自訂'],usageLogs:{'2027-01-01':['local','local']},bonus:5,likedPostIds:['a'],myPostIds:['b']},null,['inventory.first']);
const cloud={success:true,revision:0,products:[p('cloud','香水')],accountState:null,collections:['全部','雲端分類']};
test('首次遷移：既有雲端商品優先，保留本機分類、徽章、日誌與價格',()=>{
  const r=hydrateAccount(local,{revision:null,pending:false},cloud);
  assert.equal(r.snapshot.products[0].id,'cloud');
  assert.equal(r.snapshot.products[0].price,0);
  assert.deepEqual(r.snapshot.accountState.badgeIds,['inventory.first']);
  assert.deepEqual(r.snapshot.accountState.usageLogs['2027-01-01'],['local','local']);
  assert.ok(r.snapshot.accountState.categories.includes('香水'));
  assert.ok(r.snapshot.accountState.collections.includes('雲端分類'));
});
test('新帳號沒有雲端產品時，安全採用本機資料',()=>{
  assert.equal(hydrateAccount(local,{revision:null,pending:false},{...cloud,products:null}).snapshot.products[0].id,'local');
});
test('第二台手機：讀取雲端帳號資料與徽章，保留本機已解鎖徽章',()=>{
  const state=normalizeState({badgeIds:['inventory.five'],categories:['口紅'],bonus:20,avatar:'data:image/jpeg;base64,AA=='});
  const r=hydrateAccount(local,{revision:1,pending:false},{...cloud,revision:4,accountState:state});
  assert.deepEqual(r.snapshot.accountState.badgeIds,['inventory.first','inventory.five']);
  assert.equal(r.snapshot.accountState.bonus,20);
  assert.equal(r.snapshot.accountState.avatar,state.avatar);
});
test('離線變更與版本相同：保留本機待同步資料',()=>{
  const r=hydrateAccount(local,{revision:2,pending:true},{...cloud,revision:2,accountState:normalizeState({})});
  assert.equal(r.conflict,false);assert.equal(r.snapshot.products[0].id,'local');assert.equal(r.revision,2);
});
test('雲端已更新且本機有修改：停止覆蓋、保留本機；未知版本同樣阻擋',()=>{
  for(const revision of [1,null]){
    const r=hydrateAccount(local,{revision,pending:true},{...cloud,revision:2,accountState:normalizeState({})});
    assert.equal(r.conflict,true);assert.equal(r.snapshot.products[0].id,'local');
  }
});
test('請求成功但回應丟失時，同一份資料可辨識為已保存',()=>{
  const r=hydrateAccount(local,{revision:2,pending:true},{...cloud,revision:3,products:local.products,accountState:local.accountState});
  assert.equal(r.conflict,false);assert.equal(r.ack,snapshotKey(local));
});
test('讀取失敗：保留本機資料及版本，未知版本不能直接寫入',()=>{
  const r=hydrateAccount(local,{revision:null,pending:false},null);
  assert.equal(r.offline,true);assert.equal(r.revision,null);assert.equal(r.snapshot,local);
  assert.deepEqual(readLocalSync({_sync:{revision:2,pending:true}}),{revision:2,pending:true});
});
test('伺服器接受完整有效快照、不抹去相同日的重複拿取',()=>{
  const v=backend.normalizeSnapshot({revision:1,products:local.products,accountState:local.accountState});
  assert.equal(v.products[0].price,0);
  assert.deepEqual(v.state.usageLogs['2027-01-01'],['local','local']);
});
test('伺服器拒絕空白或不完整快照、重複商品、未知徽章、惡意欄位及不合法頭貼',()=>{
  const good={revision:0,products:local.products,accountState:local.accountState};
  for(const body of [
    {},{...good,revision:-1},{...good,products:[p('a'),p('a')]},
    {...good,products:[{...p('a'),'$bad':1}]},
    {...good,accountState:{...good.accountState,badgeIds:['fake.id']}},
    {...good,accountState:{...good.accountState,avatar:'https://example.com/avatar.jpg'}},
    {...good,accountState:{...good.accountState,usageLogs:{'2027-02-30':['local']}}},
  ]) assert.throws(()=>backend.normalizeSnapshot(body));
});
test('永久徽章、已領用 EXP 與引導狀態不會被較小快照抹除',()=>{
  const state=backend.withPermanentHistory({badgeIds:['inventory.five'],usedExpKeys:['old'],bonus:15,hasSeenOnboarding:true},local.accountState);
  assert.deepEqual(state.badgeIds,['inventory.first','inventory.five']);
  assert.deepEqual(state.usedExpKeys,['old']);
  assert.equal(state.bonus,15);assert.equal(state.hasSeenOnboarding,true);
});
test('只接受 Google 確認的 Gmail 或 Workspace 信箱，並正規化地址',()=>{
  assert.equal(backend.checkIdentity({email:'A@GMAIL.COM',email_verified:true,sub:'google-1'}).email,'a@gmail.com');
  assert.equal(backend.checkIdentity({email:'a@school.example',email_verified:true,hd:'school.example',sub:'google-2'}).sub,'google-2');
  assert.equal(backend.checkIdentity({email:'a@school-alias.example',email_verified:true,hd:'school.example',sub:'google-2'}).sub,'google-2');
  for(const payload of [{email:'a@gmail.com',email_verified:false,sub:'a'},{email:'a@example.org',email_verified:true,sub:'a'},{email:'a@other.example',email_verified:true,hd:'',sub:'a'}]) assert.throws(()=>backend.checkIdentity(payload));
});
test('登入憑證不可預測、雜湊而非原始憑證保存，並有期限',()=>{
  const a=backend.makeSession(), b=backend.makeSession();
  assert.notEqual(a.token,b.token);assert.notEqual(a.token,a.digest);
  assert.equal(backend.hashToken(a.token),a.digest);
  assert.ok(a.expiresAt.getTime()>Date.now());
  assert.equal(backend.bearer({headers:{authorization:'Bearer '+a.token}}),a.token);
  assert.equal(backend.bearer({headers:{authorization:'Bearer email@gmail.com'}}),null);
});
