import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import vm from 'node:vm';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === './pricing' || specifier === './communityMetadata') return nextResolve(specifier + '.ts', context);
    return nextResolve(specifier, context);
  },
});
const { createCommunityPost } = await import('../src/communityPublish.ts');
const { communityLevelSuffix } = await import('../src/communityMetadata.ts');
const { expiryReminderLabel, isProductExpiring } = await import('../src/productExpiry.ts');

const source = readFileSync(new URL('../GoogleAppsScript/Code.gs', import.meta.url), 'utf8');
const headers = ['id','timestamp','anonName','persona','brand','name','category','rating','tags','text','likes','price','level'];
const old = ['old','2026-12-22','匿名','混肌','A','唇膏','口紅',5,'保濕,好用','心得',2];
function setup(header=headers) {
  const rows = [header.slice(),old.slice()];
  let locks=0;
  const sheet = {
    getRange(r,c,h=1,w=1) {
      return { getValues:()=>Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>rows[r+i-1]?.[c+j-1]??'')),
        setValue(v){rows[r-1][c-1]=v;} };
    },
    getDataRange(){return {getValues:()=>rows.map(r=>r.slice())};},
    getLastRow(){return rows.length;},
    appendRow(r){rows.push(Array.from(r));},
    deleteRow(r){rows.splice(r-1,1);},
  };
  const ctx = vm.createContext({
    SpreadsheetApp:{getActiveSpreadsheet:()=>({getSheetByName:()=>sheet}),flush(){}},
    LockService:{getScriptLock:()=>({waitLock(){locks++},releaseLock(){locks--}})},
    ContentService:{MimeType:{JSON:'JSON'},createTextOutput(text){return {setMimeType(){return text;}}}},
  });
  vm.runInContext(source,ctx);
  const post=body=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify(body)}}));
  const get=(parameter={})=>JSON.parse(ctx.doGet({parameter}));
  return {rows,post,get,locks:()=>locks};
}
const draft = { id:'new', anonName:'匿名', persona:'混肌', brand:'品牌', name:'商品', category:'口紅', price:350.25, level:7, rating:4, tags:['好用'], text:'心得' };

test('既有欄位不被修改，空白的價格及等級不猜測數字',()=>{
  const {get,rows}=setup();
  assert.equal(get().data[0].price,null); assert.equal(get().data[0].level,null);
  assert.deepEqual(rows[1],old); assert.equal(get().data[0].likes,2);
});
test('schema 只回報確實存在的價格、等級欄位',()=>{
  const a=setup(); assert.equal(a.get({schema:'1'}).schemaVersion,2);
  assert.deepEqual(a.get({schema:'1'}).fields,headers);
  const b=setup(headers.slice(0,12)); assert.equal(b.get({schema:'1'}).success,false);
  assert.equal(b.post(draft).success,false); assert.equal(b.rows.length,2);
});
test('新增的 price 與 level 從實際儲存列讀回，重新 GET 仍相同',()=>{
  const a=setup(); const result=a.post(draft);
  assert.equal(result.success,true);
  assert.equal(result.data.price,350.25); assert.equal(result.data.level,7);
  assert.equal(a.rows[2][11],350.25); assert.equal(a.rows[2][12],7);
  assert.equal(a.get().data[0].price,350.25); assert.equal(a.get().data[0].level,7);
  assert.equal(a.locks(),0);
});
test('0 元有效，空白 level 保留 null，舊 App 仍能寫入',()=>{
  const a=setup();
  assert.equal(a.post({id:'free',price:0,level:1}).data.price,0);
  assert.equal(a.post({id:'legacy'}).data.level,null);
  assert.equal(a.get().data[0].price,null); assert.equal(a.rows[2][11],0);
});
test('編輯保留價格與等級的發表快照，按讚與刪除不受影響',()=>{
  const a=setup(); a.post(draft);
  assert.equal(a.post({action:'edit',id:'new',price:999,level:99,rating:3,text:'更新'}).success,true);
  assert.equal(a.get().data[0].price,350.25); assert.equal(a.get().data[0].level,7);
  assert.equal(a.post({action:'like',id:'new',delta:1}).likes,1);
  assert.equal(a.post({action:'like',id:'new',delta:-1}).likes,0);
  assert.equal(a.post({action:'delete',id:'new'}).success,true); assert.equal(a.get().data.length,1);
});
test('無效價格與無效等級不會新增列',()=>{
  const a=setup();
  for(const price of [-1,'abc','1.234',true]) assert.equal(a.post({...draft,price}).success,false);
  for(const level of [0,-1,2.5,'abc',true]) assert.equal(a.post({...draft,level}).success,false);
  assert.equal(a.rows.length,2); assert.equal(a.locks(),0);
});
test('等級後綴只在有效等級出現，不因空值顯示 Lv.0',()=>{
  assert.equal(communityLevelSuffix('7'),' · Lv.7');
  for(const value of [null,'',undefined,0,-1,'x',true]) assert.equal(communityLevelSuffix(value),'');
});
test('新版發文前檢查舊部署，未升級時禁止寫入', async()=>{
  let posts=0;
  const original=globalThis.fetch;
  globalThis.fetch=async(_url,init)=>{
    if(init?.method==='POST') posts++;
    return {ok:true,json:async()=>({success:true,data:[]})};
  };
  try {
    await assert.rejects(createCommunityPost('https://example.invalid/exec', draft), /尚未更新/);
    assert.equal(posts,0);
  } finally {globalThis.fetch=original;}
});
test('發文到模擬試算表 API，0 與等級可持久化，不傳帳號資訊',async()=>{
  const a=setup();const original=globalThis.fetch;
  let sent;
  globalThis.fetch=async(url,init)=>{
    const response=init?.method==='POST' ? a.post(sent=JSON.parse(init.body)) : a.get({schema:'1'});
    return {ok:true,json:async()=>response};
  };
  try {
    const saved=await createCommunityPost('https://example.invalid/exec',{...draft,price:0,email:'private@example.invalid',avatar:'private-avatar',token:'private-token'});
    assert.equal(saved.price,0);assert.equal(saved.level,7);
    assert.equal(a.get().data[0].price,0);assert.equal(a.get().data[0].level,7);
    assert.equal('email' in sent,false);assert.equal('avatar' in sent,false);assert.equal('token' in sent,false);
  } finally {globalThis.fetch=original;}
});
test('若後端成功回應卻沒存價格，不會顯示假成功',async()=>{
  const original=globalThis.fetch;
  globalThis.fetch=async(_url,init)=>({ok:true,json:async()=>init?.method==='POST' ?
    {success:true,data:{id:draft.id,price:null,level:7}} : {success:true,schemaVersion:2,fields:headers}});
  try {await assert.rejects(createCommunityPost('https://example.invalid/exec',draft), /無法確認價格/);}
  finally {globalThis.fetch=original;}
});
test('推薦與快到期區在同日標示今天到期，僅昨天或更早是已過期',()=>{
  const today='2027-01-01';
  for(const status of ['unopened','using']) {
    assert.equal(expiryReminderLabel({status,expiry:today},today),'今天到期');
    assert.equal(isProductExpiring({status,expiry:today},today),true);
    assert.match(expiryReminderLabel({status,expiry:'2026-12-31'},today),/已過期/);
    assert.equal(expiryReminderLabel({status,expiry:'2027-01-02'},today),'剩 1 天到期');
  }
  assert.equal(expiryReminderLabel({status:'finished',expiry:today},today),'');
  assert.equal(expiryReminderLabel({status:'using',expiry:''},today),'');
});
