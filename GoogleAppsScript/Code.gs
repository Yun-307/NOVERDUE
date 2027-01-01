// NOVERDUE 社群評論 API v2 — 保留 A:K；L1 = price、M1 = level，確認後重新部署。
const SHEET_NAME = 'Reviews';
const SCHEMA_VERSION = 2;
const REVIEW_HEADERS = [
  'id', 'timestamp', 'anonName', 'persona', 'brand', 'name',
  'category', 'rating', 'tags', 'text', 'likes', 'price', 'level'
];

function jsonResponse(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

function getReviewSheet() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('找不到 Reviews 工作表');
  const headers = sheet.getRange(1, 1, 1, REVIEW_HEADERS.length).getValues()[0];
  if (!REVIEW_HEADERS.every((name, i) => headers[i] === name)) {
    throw new Error('請確認 Reviews 的 A1:M1 欄位名稱與順序（L1 = price，M1 = level）');
  }
  return sheet;
}

// null / 空白不同於 0。無效輸入回傳 undefined。
function parseReviewPrice(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  const text = String(value).trim();
  if (!text) return null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return undefined;
  const price = Number(text);
  return Number.isFinite(price) && price >= 0 && Number.isSafeInteger(Math.round(price * 100))
    ? price : undefined;
}

function readRating(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : 5;
}

function readLikes(value) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : 0;
}

// 缺少等級的舊貼文保留 null，不將空格轉成 0 或 Lv.1。
function parseReviewLevel(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  const raw = String(value).trim();
  if (!raw) return null;
  if (!/^\d+$/.test(raw)) return undefined;
  const level = Number(raw);
  return Number.isSafeInteger(level) && level >= 1 ? level : undefined;
}

function readReviewRow(row) {
  const post = {};
  REVIEW_HEADERS.forEach((h, i) => { post[h] = row[i]; });
  post.id = String(post.id);
  post.tags = post.tags ? String(post.tags).split(',').filter(Boolean) : [];
  post.rating = readRating(post.rating);
  post.likes = readLikes(post.likes);
  const price = parseReviewPrice(post.price);
  const level = parseReviewLevel(post.level);
  post.price = price === undefined ? null : price;
  post.level = level === undefined ? null : level;
  return post;
}

// 確認部署版本與欄位，再讀取貼文；只回傳已列出的公開欄位。
function doGet(e) {
  try {
    const sheet = getReviewSheet();
    if (e && e.parameter && e.parameter.schema === '1') {
      return jsonResponse({ success: true, schemaVersion: SCHEMA_VERSION, fields: REVIEW_HEADERS });
    }
    const rows = sheet.getDataRange().getValues().slice(1);
    return jsonResponse({
      success: true, schemaVersion: SCHEMA_VERSION,
      data: rows.filter(row => row[0] !== '').map(readReviewRow).reverse()
    });
  } catch (error) {
    return jsonResponse({ success: false, message: String(error.message || error) });
  }
}

// 新增 / 編輯 / 刪除與按讚。鎖定寫入，避免同時操作造成欄位或讚數不一致。
function doPost(e) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    const body = JSON.parse(e.postData.contents);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonResponse({ success: false, message: '請求格式不正確' });
    }
    lock.waitLock(10000);
    locked = true;
    const sheet = getReviewSheet();

    if (['like', 'edit', 'delete'].includes(body.action)) {
      const rows = sheet.getDataRange().getValues();
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) !== String(body.id)) continue;
        const rowNum = i + 1;

        if (body.action === 'like') {
          const delta = body.delta === undefined ? 1 : Number(body.delta);
          if (delta !== 1 && delta !== -1) {
            return jsonResponse({ success: false, message: '按讚變動值不正確' });
          }
          const newLikes = Math.max(0, readLikes(rows[i][10]) + delta);
          sheet.getRange(rowNum, 11).setValue(newLikes);
          return jsonResponse({ success: true, likes: newLikes });
        }

        if (body.action === 'edit') {
          sheet.getRange(rowNum, 3).setValue(body.anonName || '匿名美妝控');
          sheet.getRange(rowNum, 4).setValue(body.persona || '混肌');
          sheet.getRange(rowNum, 8).setValue(readRating(body.rating));
          sheet.getRange(rowNum, 9).setValue(Array.isArray(body.tags) ? body.tags.join(',') : (body.tags || ''));
          sheet.getRange(rowNum, 10).setValue(body.text || '');
          // price 與 level 保留發表當下的值；編輯文字不覆蓋兩欄。
          return jsonResponse({ success: true });
        }

        sheet.deleteRow(rowNum);
        return jsonResponse({ success: true });
      }
      return jsonResponse({ success: false, message: '找不到該則評論' });
    }

    // 相容原本 App：沒有 action 的 POST 就是新增。
    if (body.action && body.action !== 'create') {
      return jsonResponse({ success: false, message: '不支援的動作' });
    }
    const price = parseReviewPrice(body.price);
    if (price === undefined) {
      return jsonResponse({ success: false, message: '價格格式不正確' });
    }
    const level = parseReviewLevel(body.level);
    if (level === undefined) return jsonResponse({ success: false, message: '等級格式不正確' });
    sheet.appendRow([
      body.id || Date.now().toString(),
      new Date().toISOString(),
      body.anonName || '匿名美妝控',
      body.persona || '混肌',
      body.brand || '',
      body.name || '',
      body.category || '其他',
      readRating(body.rating),
      Array.isArray(body.tags) ? body.tags.join(',') : '',
      body.text || '',
      0,
      price === null ? '' : price,
      level === null ? '' : level
    ]);
    SpreadsheetApp.flush();
    const saved = readReviewRow(sheet.getRange(sheet.getLastRow(), 1, 1, REVIEW_HEADERS.length).getValues()[0]);
    return jsonResponse({ success: true, schemaVersion: SCHEMA_VERSION, data: saved });
  } catch (error) {
    return jsonResponse({ success: false, message: String(error.message || error) });
  } finally {
    if (locked) {
      try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
    }
  }
}
