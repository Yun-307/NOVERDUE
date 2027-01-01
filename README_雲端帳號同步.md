# NOVERDUE V3 - B 方案：雲端帳號資料同步

## 先閱讀：本次只提供程式更新，不自動部署
- 以你這次提供的 App(2).tsx、server(2).js、package(2).json，以及上一版已測試的 40 枚徽章專案為基礎。檔名已還原，不含 (2)。
- 如果同學另有修改 App.tsx、ProfileScreen.tsx 或後端檔案，請先比對再合併。
- **部署新版 noverdue-api 後，舊版 APK 不再能使用原本未驗證的商品讀寫、圖片上傳、手動寄信 API。** 新版 APK 才能恢復操作。請確認組員都能接受，再部署。
- 不必改同學的 noverdue-render-api、Google Apps Script、Google 試算表、EAS 設定、Firebase 設定或原有 MongoDB 連線密碼。
- 請備份原本專案與 Render 實際部署的後端版本。MongoDB/試算表的實際資料備份需另作；不要刪除集合或資料庫。

## 1. 先更新 NOVERDUE 專案、做本機檢查
在已備份的 NOVERDUE 根目錄（App.tsx 和前端 package.json 所在位置）：
```powershell
Test-Path .\App.tsx
Test-Path .\package.json
Expand-Archive -LiteralPath "$HOME\Downloads\NOVERDUE_cloud_account_B.zip" -DestinationPath (Get-Location).Path -Force
Test-Path .\src\accountSync.ts
Test-Path .\backend\accountSync.js
Test-Path .\backend\badgeIds.json
npx tsc --noEmit
node --check .\backend\server.js
node --test .\tests\accountSync.test.mjs .\tests\accountRoutes.test.mjs
```
前端不需新增 npm 套件。本機 Node 建議沿用已安裝的 24 版，以執行測試。
本檔是更新包，不是完整專案；保留既有 40 張圖片、雙效期、社群篩選、拖曳介面、統計缺色修正。暫時不要打包，也不要先部署 Render，先將檢查結果傳回。

## 2. 檢查完成後，準備商品後端（noverdue-api）
本更新包內 backend/ 有 4 個需要一併部署的檔案：
- server.js
- package.json（新增 google-auth-library；其餘套件維持原版）
- accountSync.js
- badgeIds.json（與前端 40 枚徽章 ID 相同）

如果 Render 使用另一個 GitHub repository，請將這四份檔案放進該服務實際使用的 Node 專案根目錄（與現有 server.js 和後端 package.json 同層），而非覆蓋 App 根目錄的 package.json。
在實際後端資料夾執行 npm install，若有 package-lock.json，提交更新的 lockfile。不要執行 npm audit fix --force。
本地可先檢查：
```powershell
node --check server.js
node --check accountSync.js
```

## 3. Render 環境變數與部署（等確認本機檢查結果）
只修改 noverdue-api（商品、圖片、MongoDB 及提醒服務），保留原先 MONGODB_URI、BREVO_API_KEY、SENDER_EMAIL、CLOUDINARY_* 等設定。
新增環境變數：
```
GOOGLE_CLIENT_IDS=109303327543-q55r57elj9hlr30g8u9bffjdq4nv3fj8.apps.googleusercontent.com
```
此值取自使用者提供的 App.tsx 的 Android OAuth Client ID，不是 client secret。如實際 Google Token 的 audience 使用你們另一個已授權的 Client ID，可以由管理者確認後在該欄位以逗號加入，不要取消驗證或任意允許 Client ID。
不需要額外設定 JWT secret，因為採用隨機且不可猜測的 opaque session token，只在 MongoDB 儲存雜湊與期限。
App 已固定使用原本 HTTPS 商品服務 URL，取消在個人頁任意更換伺服器網址，避免將登入憑證傳往錯誤主機。
更新上述四份後端檔案、更新 lockfile（若適用），再用 Render 原有部署方式部署；若 Render 自動部署，先確認環境變數和資料備份後才推送 Git。
部署後打開原本服務的 /health，確認：
```json
{"status":"ok","service":"NOVERDUE API","accountSyncVersion":3,"databaseReady":true,"googleConfigured":true}
```
另有 timestamp 欄位，屬正常。這僅確認設定和 DB 索引初始化完成，不代表 Google 實際登入已測通。
如 databaseReady 為 false，請查看 Render logs（尤其索引重複、權限、資料庫連線錯誤），不要刪除舊資料或停用身分驗證來解決。

## 4. MongoDB 與帳號資料
- 使用原本 noverdue.user_products，舊 products、collections、gamification、trust 等欄位保留，不清除舊文件。
- 經 Google 驗證後以既有正規化 email 對應一次，綁定唯一 googleSub，之後以 Google 身分及有效 session 讀寫自己的資料。Google Workspace/Gmail 須由 Google 確認 email 驗證；其他 Google 帳號需另外驗證信箱，暫不接受。若已綁定 Google 帳號的 email 改變，先由管理者核對，避免自動合併不同帳號。
- 自動建立 email/googleSub 唯一索引及 account_sessions 集合（有效期限 TTL 索引）；MongoDB 連線帳號需有建立索引的權限。如果舊資料已有重複 email，不會擅自刪除重複文件，需先人工確認。既有提醒仍使用原資料集合。
- 新增 revision 版本、accountState：categories、collections、usageLogs、bonus、lastCheckInDate、streak、usedExpKeys、likedPostIds、myPostIds、badgeIds、hasSeenOnboarding、avatar。
- Level 仍按商品、空瓶、解鎖徽章及 bonus 公式即時計算；不是另外可改的 level 欄位。
- 頭貼只在受保護的帳號資料中保存，不上傳至公開的匿名社群或公用 Cloudinary 圖片網址。現有商品圖 Cloudinary URL 的公開可見性不因此改變。
- 取消原本僅檢查 Email/4 碼密碼的假登入入口；本次只支援 Google 真實登入。訪客流程仍可用，但訪客資料不會自動合併到任意登入帳號。
- 新版商品後端 session 有 12 小時有效期限，App 運行期間存在記憶體，登出會嘗試撤銷。原 Google 登入服務仍保持現況。需重新登入時不會清除未同步的本機紀錄。

## 5. 同步與備份
- 首次讀取，已有雲端商品就保留雲端產品清單，舊本機 metadata 遷移到新欄位；沒有雲端商品的全新帳號才採用本機商品。舊本機快取先保存一份，帳號頁可匯出舊版本備份。
- 後續登入讀取雲端。同一手機離線的修改先存本機，已知版本且未衝突時自動重試。每次更新整份快照並比對 revision；如果兩台手機同時變更，較舊的一方會停止寫入。徽章解鎖史為永久聯集。
- 發生衝突時先使用「匯出備份 JSON」，可保存當時本機完整狀態。選擇「重新讀取雲端（先備份本機）」會先存一份私人本機備份，然後採用雲端版本，不自動合併彼此相衝的商品修改、心情心得、按讚或日誌。帳號頁另有「匯出上次本機舊版本備份」。未同步的本機內容若解除安裝仍可能遺失。
- 注意匯出 JSON 含私人商品、心得、日誌及頭貼，不要公開分享。
- 雲端同步限制商品 2000 件，商品快照 7MB、帳號快照 5MB、頭貼約 1MB（base64）。裝置本機儲存容量也受平台限制；本機儲存失敗時停止上傳並提示。
- 本次是帳號讀寫授權改善，非全系統安全稽核。Google Apps Script 公開評論 API 的作者權限、Firebase 收納盒的規則、徽章或 EXP 防作弊（目前由 App 的使用紀錄計算）、多裝置硬體拿取去重等尚未改動，需後續完善。原本 UptimeRobot 跟過期提醒服務排程未改，日數差改用台灣曆日避免伺服器時區誤判。

## 6. 驗證流程（新版 APK 打包後）
1. 使用 Google 登入並確認舊商品、照片、價格、效期存在且同步狀態完成。
2. 新增/編輯/刪除測試商品，記錄拿取、心得、按讚、查看徽章；個人頁手動同步，確認狀態「已同步至雲端」。
3. MongoDB 確認該使用者的 revision 增加、accountState.badgeIds 等欄位存在。不要公開 session token、資料庫密碼或私人資料。
4. 用第二台手機登入同帳號、確認恢復商品/頭貼/徽章/等級；登出後換另一個帳號，確認資料隔離。
5. 離線更改、恢復網路測試重新同步。兩台裝置用不同版本編輯，確認舊版顯示衝突而沒有覆蓋新資料。
6. 透過帳號頁手動測試寄信（需先同步成功，一分鐘限一次），檢查原定時提醒。
7. 若 Google 驗證未通過，捕捉錯誤訊息（不要貼 token），檢查實際 Client ID 與環境變數，而非關閉驗證。

## 已測試的範圍
Node 自動化測試共 54 項通過（含 17 項新雲端同步及模擬後端 API 測試、37 項既有測試）。另外 backend/server.js 與 accountSync.js 的 Node 語法檢查通過。模擬測試使用假的 Google verifier、MongoDB 集合、Express，不會對真實服務發出請求。尚無本機 React Native 型別完整檢查、真實 Google 登入、MongoDB Atlas 寫入或手機實機測試。
