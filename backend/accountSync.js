'use strict';
const crypto = require('node:crypto');
const BADGE_IDS = require('./badgeIds.json');
const badgeSet = new Set(BADGE_IDS);
const DEFAULT_CATEGORIES = ['口紅','粉底液','腮紅','眼影盤','保養品','防曬'];
const DEFAULT_COLLECTIONS = ['全部','日常必備','底妝精選','晚間修護'];
const SESSION_MS = 12 * 60 * 60 * 1000;

function bad(message, status = 400) { return Object.assign(new Error(message), { status }); }
function isObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
function emailOf(v) { return typeof v === 'string' ? v.trim().toLowerCase() : ''; }
function validEmail(v) { return v.length <= 254 && /^\S+@\S+\.\S+$/.test(v); }
function cleanId(v) { return typeof v === 'string' && v.length > 0 && v.length <= 200 && v.trim() === v; }
function list(v, limit, maxLen = 200) {
  if (!Array.isArray(v) || v.length > limit || v.some(x => typeof x !== 'string' || x.length > maxLen || !x.trim())) throw bad('清單格式不正確或超過限制');
  return [...new Set(v)];
}
function int(v,min,max) {
  if (!Number.isSafeInteger(v) || v < min || v > max) throw bad('數字格式不正確或超過限制');
  return v;
}
function date(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0,10) === v;
}
function validAvatar(v) { return v === null || (typeof v === 'string' && v.length <= 1000100 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(v)); }
function jsonSafe(value, depth = 0) {
  if (depth > 8) throw bad('商品資料結構過深');
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return;
  if (typeof value === 'number' && Number.isFinite(value)) return;
  if (Array.isArray(value)) { if (value.length > 10000) throw bad('商品清單過長'); value.forEach(v => jsonSafe(v, depth+1)); return; }
  if (!isObject(value)) throw bad('商品資料格式錯誤');
  for (const [k,v] of Object.entries(value)) {
    if (k.includes('.') || k.startsWith('$') || ['__proto__','constructor','prototype'].includes(k)) throw bad('商品資料欄位無效');
    jsonSafe(v, depth+1);
  }
}
function validateProducts(products) {
  if (!Array.isArray(products) || products.length > 2000) throw bad('商品資料格式不正確或超過 2000 件');
  const seen = new Set();
  for (const p of products) {
    if (!isObject(p) || !cleanId(p.id) || seen.has(p.id) || typeof p.name !== 'string' || typeof p.category !== 'string') throw bad('商品資料格式不正確或 ID 重複');
    seen.add(p.id); jsonSafe(p);
  }
  if (Buffer.byteLength(JSON.stringify(products)) > 7 * 1024 * 1024) throw bad('商品資料過大');
  return products;
}
function validateState(s) {
  if (!isObject(s)) throw bad('缺少完整帳號資料');
  if (!isObject(s.usageLogs) || Object.keys(s.usageLogs).length > 120) throw bad('拿取日誌格式錯誤');
  const usageLogs = {};
  let total = 0;
  for (const [day, ids] of Object.entries(s.usageLogs)) {
    if (!date(day) || !Array.isArray(ids) || ids.some(id => !cleanId(id))) throw bad('拿取日誌格式錯誤');
    total += ids.length;
    if (total > 50000) throw bad('拿取日誌超過限制');
    usageLogs[day] = ids.slice(); // repeated takes on one day are meaningful
  }
  if (s.lastCheckInDate !== '' && !date(s.lastCheckInDate)) throw bad('簽到日期錯誤');
  if (typeof s.hasSeenOnboarding !== 'boolean' || !validAvatar(s.avatar)) throw bad('帳號設定格式錯誤');
  const badgeIds = list(s.badgeIds, 40);
  if (badgeIds.some(id => !badgeSet.has(id))) throw bad('未知徽章 ID');
  const categories = list(s.categories, 500);
  if (!categories.length) throw bad('至少保留一個商品分類');
  return {
    usageLogs, categories, collections: list(s.collections, 500),
    bonus: int(s.bonus,0,10000000), streak: int(s.streak,1,1000000),
    lastCheckInDate: s.lastCheckInDate, likedPostIds: list(s.likedPostIds,10000),
    myPostIds: list(s.myPostIds,10000), usedExpKeys: list(s.usedExpKeys,50000),
    hasSeenOnboarding: s.hasSeenOnboarding, badgeIds, avatar: s.avatar
  };
}
function normalizeSnapshot(body) {
  if (!isObject(body)) throw bad('缺少同步資料');
  const revision = int(body.revision, 0, Number.MAX_SAFE_INTEGER-1);
  const products = validateProducts(body.products);
  const state = validateState(body.accountState);
  if (Buffer.byteLength(JSON.stringify(state)) > 5 * 1024 * 1024) throw bad('帳號資料過大');
  return { revision, products, state };
}
function withPermanentHistory(before, incoming) {
  const old = isObject(before) ? before : {};
  const union = new Set([...(Array.isArray(old.badgeIds) ? old.badgeIds : []), ...incoming.badgeIds]);
  return {
    ...incoming,
    badgeIds: BADGE_IDS.filter(x=>union.has(x)),
    // These bonus event IDs are monotonic; never reinstate an already claimed event.
    usedExpKeys: [...new Set([...(Array.isArray(old.usedExpKeys) ? old.usedExpKeys : []),...incoming.usedExpKeys])],
    bonus: Math.max(Number.isSafeInteger(old.bonus) ? old.bonus : 0, incoming.bonus),
    hasSeenOnboarding: old.hasSeenOnboarding === true || incoming.hasSeenOnboarding,
  };
}
function revisionOf(doc) { return Number.isSafeInteger(doc.revision) && doc.revision >= 0 ? doc.revision : 0; }
function makeSession() {
  const token = crypto.randomBytes(32).toString('hex');
  return {token, digest: hashToken(token), expiresAt: new Date(Date.now()+SESSION_MS)};
}
function hashToken(token) { return crypto.createHash('sha256').update(token).digest('hex'); }
function bearer(req) {
  const h = req.headers.authorization;
  return typeof h === 'string' && /^Bearer [a-f0-9]{64}$/.test(h) ? h.slice(7) : null;
}
function checkIdentity(payload) {
  // Only link existing email-keyed documents to an email Google is authoritative for.
  const email = emailOf(payload?.email);
  const trusted = email.endsWith('@gmail.com') || (typeof payload?.hd === 'string' && !!payload.hd.trim());
  if (!payload || payload.email_verified !== true || !trusted || !validEmail(email) || typeof payload.sub !== 'string' || !payload.sub) throw bad('請使用已驗證的 Gmail 或 Google Workspace 帳號',403);
  return { email, sub: payload.sub, name: typeof payload.name === 'string' ? payload.name.slice(0,200) : email.split('@')[0] };
}
module.exports = {bad, emailOf, validEmail, normalizeSnapshot, withPermanentHistory, revisionOf, makeSession, hashToken, bearer, checkIdentity, DEFAULT_CATEGORIES, DEFAULT_COLLECTIONS};
