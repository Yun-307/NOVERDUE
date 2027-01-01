import type { CommunityPost } from '../theme';
import { normalizePrice } from './pricing';
import { normalizeCommunityLevel } from './communityMetadata';

type NewPost = Omit<CommunityPost, 'timestamp' | 'likes'>;

// Ask the *deployed* Web App whether it supports both new columns before
// writing. A stale deployment previously acknowledged a POST but lost price.
export async function createCommunityPost(apiUrl: string, draft: NewPost): Promise<CommunityPost> {
  const schemaResponse = await fetch(apiUrl + (apiUrl.includes('?') ? '&' : '?') + 'schema=1');
  const schema = await schemaResponse.json();
  if (!schemaResponse.ok || schema.success !== true || Number(schema.schemaVersion) !== 2 ||
      !Array.isArray(schema.fields) || !schema.fields.includes('price') || !schema.fields.includes('level')) {
    throw new Error(schema.success === false && schema.message ? String(schema.message) :
      '社群後端尚未更新價格與等級欄位。請更新並重新部署 Google Apps Script，再發表評論。');
  }
  // Only include explicitly public review fields (never email, avatar, token or user ID).
  const payload: NewPost = {
    id: draft.id, anonName: draft.anonName, persona: draft.persona, brand: draft.brand,
    name: draft.name, category: draft.category, price: normalizePrice(draft.price),
    level: normalizeCommunityLevel(draft.level), rating: draft.rating, tags: draft.tags, text: draft.text,
  };
  const response = await fetch(apiUrl, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'create', ...payload }),
  });
  const result = await response.json();
  if (!response.ok || result.success !== true) throw new Error(result.message || '試算表寫入失敗。');
  const saved = result.data;
  if (!saved || String(saved.id) !== String(payload.id) ||
      !Object.prototype.hasOwnProperty.call(saved, 'price') || !Object.prototype.hasOwnProperty.call(saved, 'level') ||
      normalizePrice(saved.price) !== payload.price || normalizeCommunityLevel(saved.level) !== payload.level) {
    throw new Error('後端可能已發表貼文，但無法確認價格或等級已存入。請先重新整理社群確認，勿立即重複發表。');
  }
  return { ...payload, timestamp: String(saved.timestamp || new Date().toISOString()), likes: Number(saved.likes) || 0 };
}
