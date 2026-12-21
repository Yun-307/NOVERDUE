# NOVERDUE 整合測試版

以同學 `project2-main` 的 UI、主題、導覽、儀表板及統計頁面為基礎；加入使用者 `project-main` 的 Google OAuth 程式、MongoDB/Brevo 每日 09:00 提醒後端、最愛分頁與 Cloudinary 圖片上傳。

## 設定
1. 前端 `npm install`；`npx expo start`（Expo Go 可測一般 UI，Google 登入請使用對應簽章的 EAS APK）。
2. `backend/` 執行 `npm install`，將 `.env.example` 複製為 `.env`，自行設定 `MONGODB_URI`、`BREVO_API_KEY`、`SENDER_EMAIL`、`CLOUDINARY_API_KEY`、`CLOUDINARY_API_SECRET`。請勿上傳 `.env`。
3. Render 設定相同環境變數；圖片上傳 API 為 `POST /api/images/upload`，圖片欄位為 `image`，上限 5MB。Cloud name 已預設為 `kbvfnsrz`。
4. Cloudinary 上傳成功後才儲存商品，MongoDB `products[].photo` 會是 HTTPS 網址；舊有 `file://` 圖片不會自動遷移，需要在原手機重新選圖儲存。
5. 使用原 Google Android OAuth Client ID；**本次保留同學的 EAS projectId**，可能與原 APK 簽章不同。請先比對簽章 SHA-1，再決定是否改回使用者原 EAS 專案設定。

## 尚未完成／上線前必修
- **安全性：** 原後端 `/api/data`、`/api/sync` 只依 Email 辨識使用者；新增圖片上傳 API 也尚無身分驗證。此版僅供本機／受控測試，請勿公開部署給其他人使用。正式上線前需驗證 Google ID Token，並在所有讀寫／上傳端點實施權限與速率限制。
- 原本 Email/密碼表單沒有真正的密碼驗證；不應視為安全登入。
- 原始兩專案的鎖定檔不再與新增依賴一致；執行 `npm install` 更新 `package-lock.json`。
- 未執行 Expo Android APK 實機測試；雲端 MongoDB、Cloudinary、Brevo、Firebase 未使用真實憑證測試。
- 每天 09:00 的排程保留，但仍需部署後檢查時區、執行紀錄與防重複寄信。
- 雲端資料同步目前仍採用原始的整份 products 覆寫邏輯，多裝置同時編輯可能發生最後寫入覆蓋，建議後續加入版本衝突處理。
