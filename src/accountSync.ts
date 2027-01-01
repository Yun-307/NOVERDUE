import type { Product } from '../theme';
import { withEffectiveExpiry } from './productExpiry';
import { mergeBadgeUnlocks } from './badgeCatalog';

export const DATA_API = 'https://noverdue-api.onrender.com';
const DEFAULT_CATEGORIES = ['口紅','粉底液','腮紅','眼影盤','保養品','防曬'];
const DEFAULT_COLLECTIONS = ['全部','日常必備','底妝精選','晚間修護'];
export type AccountState = {
  usageLogs: Record<string,string[]>; collections: string[]; categories: string[];
  bonus: number; lastCheckInDate: string; streak: number; likedPostIds: string[];
  myPostIds: string[]; usedExpKeys: string[]; hasSeenOnboarding: boolean;
  badgeIds: string[]; avatar: string | null;
};
export type Snapshot = { products: (Product & {useCount?:number})[]; accountState: AccountState };
export type CloudData = {success: true; revision: number; products: Snapshot['products'] | null; accountState: AccountState | null; collections?: string[]};
export type LocalSync = {revision: number | null; pending: boolean};
const strings = (x:unknown, fallback:string[] = []): string[] => Array.isArray(x) ? [...new Set(x.filter(v => typeof v==='string' && v.trim()).map(String))] : [...fallback];
const ids = (x:unknown):string[] => Array.isArray(x) ? [...new Set(x.filter(v=>typeof v==='string'||typeof v==='number').map(String).filter(v=>v.trim()))] : [];
const n = (v:unknown, fallback:number) => typeof v==='number' && Number.isSafeInteger(v) && v>=0 ? v : fallback;
const date = (v:unknown) => typeof v==='string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
export function avatarOf(v:unknown):string|null {
  return typeof v==='string' && v.length<=1000100 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(v) ? v:null;
}
export function normalizeState(input:unknown): AccountState {
  const d = input && typeof input==='object' ? input as Partial<AccountState> : {};
  const logs:Record<string,string[]> = {};
  if(d.usageLogs && typeof d.usageLogs==='object') for(const [day,values] of Object.entries(d.usageLogs)) {
    if(date(day) && Array.isArray(values)) logs[day]=values.filter(x=>typeof x==='string'||typeof x==='number').map(String).filter(v=>v.trim());
  }
  const categories=strings(d.categories,DEFAULT_CATEGORIES);
  return { usageLogs:logs, collections:strings(d.collections,DEFAULT_COLLECTIONS),
    categories:categories.length?categories:DEFAULT_CATEGORIES.slice(), bonus:n(d.bonus,0),
    lastCheckInDate:date(d.lastCheckInDate), streak:Math.max(1,n(d.streak,1)),
    likedPostIds:ids(d.likedPostIds), myPostIds:ids(d.myPostIds), usedExpKeys:ids(d.usedExpKeys),
    hasSeenOnboarding:d.hasSeenOnboarding===true, badgeIds:mergeBadgeUnlocks(strings(d.badgeIds)),
    avatar:avatarOf(d.avatar) };
}
export function normalizeProducts(v:unknown):Snapshot['products'] {
  return Array.isArray(v) ? v.map(p=>withEffectiveExpiry(p)) : [];
}
export function localSnapshot(raw:Record<string,unknown>, avatar:string|null, badgeIds:string[]):Snapshot {
  return {products:normalizeProducts(raw.products),accountState:normalizeState({...raw,avatar,badgeIds:mergeBadgeUnlocks(ids(raw.badgeIds),badgeIds)})};
}
export function readLocalSync(raw:Record<string,unknown>):LocalSync {
  const meta=raw._sync as Partial<LocalSync>|undefined;
  return {revision:typeof meta?.revision==='number' && Number.isSafeInteger(meta.revision)&&meta.revision>=0?meta.revision:null,pending:meta?.pending===true};
}
function canonical(v: unknown):unknown {
  if(Array.isArray(v)) return v.map(canonical);
  if(v && typeof v==='object') return Object.fromEntries(Object.entries(v).filter(([,x])=>x!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,canonical(x)]));
  return v;
}
export const snapshotKey=(snapshot:Snapshot):string=>JSON.stringify(canonical(snapshot));
export function hydrateAccount(local:Snapshot, meta:LocalSync, cloud:CloudData | null) {
  if(!cloud) return {snapshot:local,revision:meta.revision,ack:null as string|null,conflict:false,offline:true};
  if(!Number.isSafeInteger(cloud.revision)||cloud.revision<0) throw new Error('雲端版本不正確');
  const cloudSnapshot:Snapshot={
    products:normalizeProducts(cloud.products),
    accountState:normalizeState(cloud.accountState??{collections:cloud.collections}),
  };
  const ack=cloud.accountState!==null && cloud.products!==null ? snapshotKey(cloudSnapshot):null;
  if(meta.pending){
    if(meta.revision===cloud.revision) return {snapshot:{...local,accountState:{...local.accountState,badgeIds:mergeBadgeUnlocks(local.accountState.badgeIds,cloudSnapshot.accountState.badgeIds)}},revision:cloud.revision,ack,conflict:false,offline:false};
    if(ack===snapshotKey(local)) return {snapshot:local,revision:cloud.revision,ack,conflict:false,offline:false};
    // No known base version, or another phone has saved newer data.
    return {snapshot:local,revision:meta.revision,ack:null,conflict:true,offline:false};
  }
  if(cloud.accountState===null) {
    // First V3 migration: authoritative old cloud product list, existing local metadata.
    const products=cloud.products===null?local.products:cloudSnapshot.products;
    const snapshot={products,accountState:{...local.accountState,
      collections:[...new Set([...local.accountState.collections,...cloudSnapshot.accountState.collections])],
      categories:[...new Set([...local.accountState.categories,...products.map(p=>p.category).filter(Boolean)])]}};

    return {snapshot,revision:cloud.revision,ack:null,conflict:false,offline:false};
  }
  const snapshot={...cloudSnapshot,accountState:{...cloudSnapshot.accountState,badgeIds:mergeBadgeUnlocks(cloudSnapshot.accountState.badgeIds,local.accountState.badgeIds)}};
  return {snapshot,revision:cloud.revision,ack,conflict:false,offline:false};
}
export class CloudError extends Error {
  status:number;
  constructor(message:string,status:number){super(message);this.status=status;}
}
export async function accountRequest<T>(path:string,token?:string,body?:unknown,signal?:AbortSignal):Promise<T> {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),45000);
  const abort=()=>controller.abort();
  if(signal?.aborted) controller.abort(); else signal?.addEventListener('abort',abort,{once:true});
  try {
    const r=await fetch(DATA_API+path,{
      method:body===undefined?'GET':'POST', signal:controller.signal,
      headers:{...(body!==undefined?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},
      ...(body!==undefined?{body:JSON.stringify(body)}:{})
    });
    const d=await r.json();
    if(!r.ok||d.success!==true) throw new CloudError(typeof d.message==='string'?d.message:'雲端請求失敗',r.status);
    return d as T;
  } finally {clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
