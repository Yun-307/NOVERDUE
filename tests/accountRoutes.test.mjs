import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const require=createRequire(import.meta.url);
const account=require('../backend/accountSync.js');
const code=readFileSync(new URL('../backend/server.js',import.meta.url),'utf8');
const clone=x=>structuredClone(x);
function matches(doc, filter) {
  return Object.entries(filter).every(([key,val])=>{
    if(key==='$or')return val.some(f=>matches(doc,f));
    const got=doc[key];
    if(val && typeof val==='object' && !(val instanceof Date)){
      if('$exists'in val)return (key in doc)===val.$exists;
      if('$gt'in val)return got>val.$gt;
      if('$lt'in val)return got<val.$lt;
    }
    return got===val || (val===null&&got===undefined);
  });
}
function collection(initial=[]){
  const docs=clone(initial);
  return {docs,async createIndex(){},async findOne(filter){const d=docs.find(x=>matches(x,filter));return d?clone(d):null;},async find(q){return{toArray:async()=>docs.filter(d=>matches(d,q)).map(clone)};},
    async insertOne(doc){docs.push(clone(doc));return{insertedId:doc._id};},
    async deleteOne(f){const i=docs.findIndex(d=>matches(d,f));if(i>=0)docs.splice(i,1);},
    async updateOne(f,update,opts){
      let d=docs.find(x=>matches(x,f));
      if(!d&&opts?.upsert){d={_id:'new-'+docs.length,...clone(update.$setOnInsert??{})};docs.push(d);}
      if(!d)return{matchedCount:0};
      Object.assign(d,clone(update.$set??{}));
      for(const[k,n]of Object.entries(update.$inc??{}))d[k]=(d[k]??0)+n;
      return{matchedCount:1};
    }};
}
async function fixture(){
  const users=collection([{_id:'a',email:'a@gmail.com',products:[{id:'old',name:'既有商品',category:'口紅'}],trust:{keep:true}},{_id:'b',email:'b@gmail.com',googleSub:'sub-b',products:[{id:'b',name:'B',category:'保養品'}]}]);
  const sessions=collection();
  const routes=new Map(), schedules=[];
  const app={use(){},get(path,...handlers){routes.set('GET '+path,handlers);},post(path,...handlers){routes.set('POST '+path,handlers);},listen(_p,cb){cb();}};
  const express=()=>app;express.json=()=>()=>{};
  const multer=()=>({single:()=>((_q,_r,next)=>next())});multer.memoryStorage=()=>({});
  const mockGoogleClient={async verifyIdToken({idToken,audience}){assert.deepEqual(Array.from(audience),['client-id']);if(idToken==='good-a')return{getPayload:()=>({email:'a@gmail.com',email_verified:true,sub:'sub-a',name:'A'})};if(idToken==='wrong-sub')return{getPayload:()=>({email:'a@gmail.com',email_verified:true,sub:'not-a'})};throw Error('invalid signature');}};
  const context=vm.createContext({
    console:{log(){},warn(){},error(){}},process:{env:{MONGODB_URI:'mock',GOOGLE_CLIENT_IDS:'client-id'}},Date,Buffer,fetch:async()=>{throw Error('No external calls allowed');},mockGoogleClient,
    require(name){switch(name){case'dotenv':return{config(){}};case'express':return express;case'cors':return()=>()=>{};case'node-cron':return{schedule(...x){schedules.push(x);}};case'mongodb':return{MongoClient:class{async connect(){}db(){return{collection:n=>n==='user_products'?users:sessions};}}};case'multer':return multer;case'cloudinary':return{v2:{config(){}}};case'./accountSync':return account;default:throw Error(name);}}
  });
  vm.runInContext(code,context);
  vm.runInContext('googleClientPromise=Promise.resolve(mockGoogleClient)',context);
  await new Promise(resolve=>setImmediate(resolve));
  const call=async(method,path,{token,body={},query={}}={})=>{
    const req={headers:token?{authorization:'Bearer '+token}:{},query,body};
    let status=200,result;
    const res={set(){return this;},status(n){status=n;return this;},json(v){result=v;return this;}};
    const handlers=routes.get(method+' '+path);
    assert.ok(handlers);
    let i=0;const next=async()=>{if(i<handlers.length)return handlers[i++](req,res,next);};
    // middleware's next() is not awaited by Express; wait for the stub chain.
    await next();await new Promise(resolve=>setImmediate(resolve));
    return{status,body:result};
  };
  return{call,users,sessions,schedules};
}
const state={usageLogs:{},categories:['口紅'],collections:['全部'],bonus:0,streak:1,lastCheckInDate:'',likedPostIds:[],myPostIds:[],usedExpKeys:[],hasSeenOnboarding:false,badgeIds:['inventory.first'],avatar:null};
test('HTTP 路由：舊 APK 未登入時不可讀寫、上傳或觸發寄信',async()=>{
  const {call}=await fixture();
  for(const [m,p]of [['GET','/api/data'],['POST','/api/sync'],['POST','/api/images/upload'],['POST','/api/test-notify']]){
    const r=await call(m,p,{query:{email:'a@gmail.com'},body:{email:'a@gmail.com'}});assert.equal(r.status,401,p);
  }
});
test('Google 登入驗證及原地綁定：保留舊商品與原欄位；假 token 不可登入',async()=>{
  const{call,users,sessions}=await fixture();
  assert.equal((await call('POST','/api/auth/session',{token:'fake'})).status,401);
  const r=await call('POST','/api/auth/session',{token:'good-a'});
  assert.equal(r.status,200);
  assert.equal(users.docs[0].products[0].id,'old');
  assert.equal(users.docs[0].trust.keep,true);
  assert.equal(users.docs[0].googleSub,'sub-a');
  assert.equal(sessions.docs[0]._id,account.hashToken(r.body.sessionToken));
  assert.notEqual(sessions.docs[0]._id,r.body.sessionToken);
  assert.equal((await call('POST','/api/auth/session',{token:'wrong-sub'})).status,409);
});
test('正確登入可讀自身，不能讀寫另一帳號，假 token 過期與登出均遭拒',async()=>{
  const {call,sessions}=await fixture();
  const token=(await call('POST','/api/auth/session',{token:'good-a'})).body.sessionToken;
  assert.equal((await call('GET','/api/data',{token})).body.products[0].id,'old');
  assert.equal((await call('GET','/api/data',{token,query:{email:'b@gmail.com'}})).status,403);
  assert.equal((await call('POST','/api/sync',{token,body:{email:'b@gmail.com'}})).status,403);
  assert.equal((await call('GET','/api/data',{token:'0'.repeat(64)})).status,401);
  sessions.docs[0].expiresAt=new Date(0);
  assert.equal((await call('GET','/api/data',{token})).status,401);
  const token2=(await call('POST','/api/auth/session',{token:'good-a'})).body.sessionToken;
  assert.equal((await call('POST','/api/auth/logout',{token:token2})).status,200);
  assert.equal((await call('GET','/api/data',{token:token2})).status,401);
});
test('實際路由寫入完整快照，版本衝突拒絕，清空商品仍保留已解鎖徽章',async()=>{
  const{call,users}=await fixture();
  const token=(await call('POST','/api/auth/session',{token:'good-a'})).body.sessionToken;
  const good={revision:0,products:users.docs[0].products,accountState:state};
  const first=await call('POST','/api/sync',{token,body:good});assert.equal(first.status,200);assert.equal(first.body.revision,1);
  const stale=await call('POST','/api/sync',{token,body:{...good,products:[]}});assert.equal(stale.status,409);
  assert.equal(users.docs[0].products.length,1);
  const remove=await call('POST','/api/sync',{token,body:{...good,revision:1,products:[],accountState:{...state,badgeIds:[]}}});
  assert.equal(remove.status,200);assert.equal(users.docs[0].products.length,0);
  const data=await call('GET','/api/data',{token});
  assert.equal(data.body.revision,2);assert.deepEqual(Array.from(data.body.accountState.badgeIds),['inventory.first']);
  assert.equal(users.docs[1].products[0].id,'b');assert.equal(users.docs[0].trust.keep,true);
});
test('健康檢查、台北時區早上9點排程仍保留',async()=>{
  const{call,schedules}=await fixture();
  const health=await call('GET','/health');
  assert.equal(health.body.databaseReady,true);assert.equal(health.body.googleConfigured,true);
  assert.equal(schedules[0][0],'0 9 * * *');assert.equal(schedules[0][2].timezone,'Asia/Taipei');
});
