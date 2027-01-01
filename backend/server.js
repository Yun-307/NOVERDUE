/* ==========================================================================
   NOVERDUE V2.1 - BACKEND NODE.JS + MONGODB ATLAS (user_products) + GMAIL
   ========================================================================== */
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const { MongoClient } = require('mongodb');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const account = require('./accountSync');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({ origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE'], allowedHeaders: ['Content-Type', 'Authorization'] }));
app.use(express.json({ limit: '15mb' }));

// 連接 MongoDB Atlas 雲端資料庫（對齊原本的 noverdue / user_products 集合）
const MONGODB_URI = process.env.MONGODB_URI;
let usersCollection = null;
let sessionsCollection = null;

async function connectDB() {
  if (!MONGODB_URI) {
    console.warn('[警告] 尚未設定 MONGODB_URI，資料將無法永久保存！');
    return;
  }
  try {
    const client = new MongoClient(MONGODB_URI);
    await client.connect();
    const db = client.db('noverdue');
    const users = db.collection('user_products');
    const sessions = db.collection('account_sessions');
    usersCollection=users; // Keep the existing scheduled reminder working if an auth index requires review.
    // Index creation is non-destructive; duplicate legacy identities require manual review.
    await users.createIndex({email:1},{unique:true,name:'noverdue_email_unique_v3'});
    await users.createIndex({googleSub:1},{unique:true,name:'noverdue_google_sub_unique_v3',partialFilterExpression:{googleSub:{$type:'string'}}});
    await sessions.createIndex({expiresAt:1},{expireAfterSeconds:0});
    usersCollection = users;
    sessionsCollection = sessions;
    console.log('[系統啟動] 已成功連線至 MongoDB 雲端資料庫 (noverdue.user_products)');
  } catch (err) {
    console.error('[錯誤] 連線 MongoDB 失敗:', err);
  }
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  })[char]);
}

// The data server independently verifies Google's ID token. The existing
// noverdue-render-api Google login service does not need to be changed.
const googleClientIds = (process.env.GOOGLE_CLIENT_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
let googleClientPromise;
async function getGoogleClient() {
  if (!googleClientPromise) googleClientPromise = import('google-auth-library').then(({ OAuth2Client }) => new OAuth2Client());
  return googleClientPromise;
}
function respondError(res, e) {
  if (e.status) return res.status(e.status).json({ success:false, message:e.message });
  console.error('[Account API]', e.message);
  return res.status(500).json({success:false,message:'伺服器處理失敗'});
}
function requireDatabase(req,res,next) {
  if (!usersCollection || !sessionsCollection) return res.status(503).json({success:false,message:'資料庫尚未連線完成'});
  next();
}
app.post('/api/auth/session', requireDatabase, async (req,res)=>{
  if (!googleClientIds.length) return res.status(503).json({success:false,message:'後端尚未設定 GOOGLE_CLIENT_IDS'});
  const header=req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ') || header.length>20000) return res.status(401).json({success:false,message:'請使用 Google 登入'});
  let identity;
  try {
    const client=await getGoogleClient();
    const ticket=await client.verifyIdToken({idToken:header.slice(7),audience:googleClientIds});
    identity=account.checkIdentity(ticket.getPayload());
  } catch(e) { return res.status(e.status || 401).json({success:false,message:e.status ? e.message : 'Google 登入憑證無效或已過期'}); }
  try {
    // Bind an existing document in place; do not delete or replace legacy products.
    const bySub=await usersCollection.findOne({googleSub:identity.sub});
    if (bySub && bySub.email !== identity.email) throw account.bad('此 Google 帳號的信箱已變更，請由管理者確認舊資料後再移轉',409);
    const byEmail=await usersCollection.findOne({email:identity.email});
    if (byEmail?.googleSub && byEmail.googleSub!==identity.sub) throw account.bad('帳號資料已綁定其他身分，請聯繫管理者',409);
    await usersCollection.updateOne(
      {email:identity.email,$or:[{googleSub:{$exists:false}},{googleSub:null},{googleSub:identity.sub}]},
      {$set:{googleSub:identity.sub},$setOnInsert:{email:identity.email,products:null,revision:0,createdAt:new Date()}},
      {upsert:true}
    );
    const session=account.makeSession();
    await sessionsCollection.insertOne({_id:session.digest,googleSub:identity.sub,email:identity.email,expiresAt:session.expiresAt,createdAt:new Date()});
    res.set('Cache-Control','no-store');
    res.json({success:true,sessionToken:session.token,expiresAt:session.expiresAt.toISOString(),user:{email:identity.email,name:identity.name}});
  } catch(e) {
    if(e.code===11000) return res.status(409).json({success:false,message:'帳號資料綁定衝突，請聯繫管理者'});
    respondError(res,e);
  }
});
async function requireAccount(req,res,next) {
  if (!usersCollection || !sessionsCollection) return res.status(503).json({success:false,message:'資料庫尚未連線完成'});
  const raw=account.bearer(req);
  if (!raw) return res.status(401).json({success:false,message:'請使用新版 App 登入 Google'});
  try {
    const digest=account.hashToken(raw);
    const session=await sessionsCollection.findOne({_id:digest,expiresAt:{$gt:new Date()}});
    if (!session) return res.status(401).json({success:false,message:'登入已過期，請重新登入 Google'});
    const owner=await usersCollection.findOne({googleSub:session.googleSub,email:session.email});
    if (!owner) return res.status(401).json({success:false,message:'登入帳號已變更'});
    for (const provided of [req.query?.email, req.body?.email]) {
      if (provided!==undefined && account.emailOf(provided)!==session.email) return res.status(403).json({success:false,message:'不可操作其他帳號'});
    }
    req.account={sub:session.googleSub,email:session.email,digest,owner};
    res.set('Cache-Control','no-store');
    next();
  } catch(e) { respondError(res,e); }
}
app.post('/api/auth/logout', requireAccount, async(req,res)=>{
  try {await sessionsCollection.deleteOne({_id:req.account.digest});res.json({success:true});}
  catch(e){respondError(res,e);}
});

// Read and write the same noverdue.user_products account document.
// Revision comparison prevents a stale phone from replacing a newer snapshot.
app.get('/api/data', requireAccount, (req,res)=>{
  const d=req.account.owner;
  res.json({
    success:true, revision:account.revisionOf(d),
    products:Array.isArray(d.products)?d.products:null,
    accountState:d.accountState || null,
    collections:Array.isArray(d.collections)?d.collections:account.DEFAULT_COLLECTIONS,
    gamification:d.gamification || null,
    communityReviews:Array.isArray(d.communityReviews)?d.communityReviews:[]
  });
});
app.post('/api/sync', requireAccount, async(req,res)=>{
  try {
    const input=account.normalizeSnapshot(req.body);
    const doc=req.account.owner;
    if (input.revision!==account.revisionOf(doc)) return res.status(409).json({success:false,code:'REVISION_CONFLICT',message:'雲端資料已有更新，未覆蓋任何資料'});
    const state=account.withPermanentHistory(doc.accountState,input.state);
    // The version and all fields are saved atomically in one MongoDB document.
    const versionFilter=input.revision===0?{$or:[{revision:0},{revision:{$exists:false}}]}:{revision:input.revision};
    const result=await usersCollection.updateOne(
      {_id:doc._id,googleSub:req.account.sub,...versionFilter},
      {$set:{products:input.products,accountState:state,collections:state.collections,updatedAt:new Date()},$inc:{revision:1}}
    );
    if (!result.matchedCount) return res.status(409).json({success:false,code:'REVISION_CONFLICT',message:'雲端資料已有更新，未覆蓋任何資料'});
    res.json({success:true,revision:input.revision+1,accountState:state,message:'帳號資料同步完成'});
  } catch(e) {respondError(res,e);}
});

// Cloudinary 圖片上傳：金鑰僅存於 Render 後端環境變數。
cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'kbvfnsrz', api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET });
const imageUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (_req, file, cb) => cb(null, ['image/jpeg','image/png','image/webp'].includes(file.mimetype)) });
app.post('/api/images/upload', requireAccount, imageUpload.single('image'), async (req, res) => {
  if (!process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) return res.status(503).json({ success: false, message: 'Cloudinary 尚未設定' });
  if (!req.file) return res.status(400).json({ success: false, message: '請提供 JPG、PNG 或 WebP 圖片（最大 5MB）' });
  try {
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({ folder: 'noverdue/products', resource_type: 'image' }, (error, value) => error ? reject(error) : resolve(value));
      stream.end(req.file.buffer);
    });
    res.json({ success: true, url: result.secure_url, publicId: result.public_id });
  } catch (error) { console.error('圖片上傳失敗', error); res.status(502).json({ success: false, message: '圖片雲端上傳失敗' }); }
});

// 3. 過期提醒寄信邏輯（改用 Resend HTTPS API，徹底解決 Render Connection timeout）
// 3. 過期提醒寄信邏輯（改用 Brevo HTTPS API，可寄給任何 Gmail 且無 timeout 問題）
async function sendExpiryEmail(userEmail, expiringProducts) {
  const brevoApiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.SENDER_EMAIL || 'shirleygirl307@gmail.com'; // 必須是在 Brevo 驗證過的寄件人信箱

  if (!brevoApiKey) {
    console.warn('[警告] 尚未設定 BREVO_API_KEY，略過寄信');
    return false;
  }

  const expiredList = expiringProducts.filter(p => p.diffDays < 0);
  const soonList = expiringProducts.filter(p => p.diffDays >= 0);

  const productRows = expiringProducts.map(p => {
    const isExpired = p.diffDays < 0;
    const statusText = isExpired
      ? `已過期 ${Math.abs(p.diffDays)} 天`
      : (p.diffDays === 0 ? '今天到期' : `剩餘 ${p.diffDays} 天`);
    const badgeColor = isExpired ? '#f43f5e' : '#f59e0b';

    return `
      <tr style="border-bottom: 1px solid #334155;">
        <td style="padding: 10px; color: #ffffff;"><b>${escapeHtml(p.brand)}</b> ${escapeHtml(p.name)}</td>
        <td style="padding: 10px; color: #e2e8f0;">${escapeHtml(p.effectiveExpiry || p.expiry)}</td>
        <td style="padding: 10px; color: ${badgeColor}; font-weight: bold;">${statusText}</td>
        <td style="padding: 10px; color: #94a3b8;">${escapeHtml(p.zone || '未指定')}</td>
      </tr>`;
  }).join('');

  const subjectParts = [];
  if (expiredList.length > 0) subjectParts.push(`${expiredList.length} 件已過期`);
  if (soonList.length > 0) subjectParts.push(`${soonList.length} 件即將過期`);

  const htmlContent = `
    <div style="background-color: #0f172a; padding: 24px; color: #f8fafc; font-family: sans-serif; border-radius: 12px;">
      <h2 style="color: #e6c8b7; margin-top: 0;">NOVERDUE 效期到期提醒</h2>
      <p style="font-size: 13px; color: #cbd5e1;">以下商品已過期或進入 30 天內到期倒數（含開封 PAO 計算），請留意使用狀態並適時封存或整理：</p>
      <table style="width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px;">
        <thead>
          <tr style="border-bottom: 2px solid #475569; text-align: left; color: #94a3b8;">
            <th style="padding: 8px;">品牌 / 品名</th>
            <th style="padding: 8px;">實際到期日</th>
            <th style="padding: 8px;">狀態</th>
            <th style="padding: 8px;">收納區</th>
          </tr>
        </thead>
        <tbody>${productRows}</tbody>
      </table>
      <p style="font-size: 12px; color: #64748b; margin-top: 20px; text-align: center;">此信件由 NOVERDUE 智慧管理系統自動發送，請勿直接回覆。</p>
    </div>`;

  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': brevoApiKey,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        sender: { name: 'NOVERDUE 智慧管家', email: senderEmail },
        to: [{ email: userEmail }],
        subject: `【NOVERDUE 提醒】您的美妝品有 ${subjectParts.join('、')}！`,
        htmlContent: htmlContent
      })
    });

    const data = await response.json();
    if (!response.ok) {
      console.error(`[失敗] Brevo API 錯誤:`, data);
      return false;
    }

    console.log(`[成功] 已透過 Brevo 發送過期提醒郵件至: ${userEmail} (ID: ${data.messageId})`);
    return true;
  } catch (error) {
    console.error(`[失敗] 發送郵件至 ${userEmail} 發生錯誤:`, error.message);
    return false;
  }
}

async function checkAndNotifyAllUsers(targetEmail = null) {
  if (!usersCollection) return { attempted: 0 };
  const today = Date.parse(new Date(Date.now()+8*3600000).toISOString().slice(0,10)+'T00:00:00Z');
  const query = targetEmail ? { email: targetEmail } : {};
  const allUsers = await usersCollection.find(query).toArray();

  const notifications = allUsers.map(async userDoc => {
    const products = userDoc.products || [];
    const expiringProducts = products
      .map(p => {
        const targetDate = p && (p.effectiveExpiry || p.expiry);
        if (!targetDate || p.status === 'finished' || typeof targetDate !== 'string') return null;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) return null;
        const [y, m, d] = targetDate.split('-').map(Number);
        const expDate = Date.UTC(y, m - 1, d);
        if (new Date(expDate).toISOString().slice(0,10) !== targetDate) return null;
        const diffDays = Math.round((expDate - today) / 86400000);
        return diffDays <= 30 ? { ...p, diffDays } : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.diffDays - b.diffDays); // 最緊急（已過期最久）的排在最前面

    if (expiringProducts.length > 0) {
      return await sendExpiryEmail(userDoc.email, expiringProducts);
    }
    return false;
  });

  const results = await Promise.all(notifications);
  return { attempted: results.filter(Boolean).length };
}

// 排程改為台灣時間每日早上 9:00 執行
cron.schedule('0 9 * * *', () => {
  checkAndNotifyAllUsers().catch(error => console.error('[排程錯誤]', error));
}, { timezone: 'Asia/Taipei' });

// 修正回呼叫 checkAndNotifyAllUsers(email)，才能正確撈出使用者的過期商品並寄信
app.post('/api/test-notify', requireAccount, async (req, res) => {
  const email = req.account.email;
  try {
    const now=new Date();
    const gate=await usersCollection.updateOne({_id:req.account.owner._id,$or:[{lastTestNotifyAt:{$exists:false}},{lastTestNotifyAt:{$lt:new Date(now.getTime()-60000)}}]},{$set:{lastTestNotifyAt:now}});
    if(!gate.matchedCount) return res.status(429).json({success:false,message:'請間隔一分鐘再測試寄信'});
    const result = await checkAndNotifyAllUsers(email);
    res.json({ success: true, message: result.attempted ? `已成功寄出 ${result.attempted} 封通知` : '目前沒有符合條件的商品' });
  } catch (error) {
    res.status(500).json({ success: false, message: '測試通知執行失敗' });
  }
});

// 健康檢查 API，供 UptimeRobot 監控使用
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'NOVERDUE API',
    accountSyncVersion: 3,
    databaseReady: !!usersCollection && !!sessionsCollection,
    googleConfigured: googleClientIds.length > 0,
    timestamp: new Date().toISOString()
  });
});

connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`NOVERDUE V2.1 後端服務已啟動於 http://localhost:${PORT}`);
  });
});