# NOVERDUE 社群及介面更新

本次更新以之前的 NOVERDUE_expiry_and_community_patch.zip 已套用的版本為基礎，整合 ScrollView Ref 型別修正。不修改 Google 登入、Expo/EAS 配置、套件、Render 或 MongoDB 後端；不建立 APK。

## 1. 更新 App

先停止 Metro（Ctrl+C），備份現有專案。若同學另有新版程式修改，先合併同名檔案，不要直接覆蓋。確定 PowerShell 的現在目錄是有 App.tsx 和 package.json 的真正專案根目錄，而不是 src 或外層資料夾。

```powershell
Test-Path .\App.tsx
Test-Path .\package.json
Expand-Archive -LiteralPath "$HOME\Downloads\NOVERDUE_community_profile_update.zip" -DestinationPath (Get-Location).Path -Force
Test-Path .\components\FloatingOmikuji.tsx
Test-Path .\hooks\useSheetDrag.ts
Test-Path .\GoogleAppsScript\Code.gs
npx tsc --noEmit
```

全部 Test-Path 應為 True。此次沒有新增依賴，已有 node_modules 時不用重新 npm install。

## 2. 必須同步更新 Google Apps Script（價格及等級）

這一步不能只靠重新打包；之前如果新貼文暫時顯示價格、重新整理即變成「未提供價格」，最可能是線上的舊 Apps Script 沒有保存 price。無法查看你現在的試算表部署，因此請先核對。

備份 Reviews 工作表，不刪除或移動原資料。不覆蓋有其他資料的欄位。請核對第一列：

| 欄 | 內容 |
|---|---|
| A | id |
| B | timestamp |
| C | anonName |
| D | persona |
| E | brand |
| F | name |
| G | category |
| H | rating |
| I | tags |
| J | text |
| K | likes |
| L | price |
| M | level |

若 L1 原本是 price，保持不動；若空白且整個 L 欄沒有其他資料，填 price。M 欄同理，新增 M1=level。若指定欄已經有不同用途，先不要覆蓋，請比對並確認欄位配置。舊列空白保持空白，不填造價格/等級。

開啟 Google 試算表的「擴充功能 → Apps Script」，用這次 ZIP 內的 GoogleAppsScript/Code.gs 替換原評論 API 程式，儲存。
接著「部署 → 管理部署」選擇原本 App 使用的 Web App 部署 → 編輯 → 選擇新版本 → 部署。沿用原本的 /exec 網址，不要另建立一個使網址改變的新部署。
如果有其他 Apps Script 函數或排程，先保留，不要刪除無關專案功能；本檔用來替換評論 API 的同名函數。App 的 COMMUNITY_API_URL 位於 theme.ts。

驗證：在原 /exec 網址後加 ?schema=1（若已有 query 則加 &schema=1），應顯示 JSON success:true、schemaVersion:2、fields 中有 price 和 level。不要把含有私密資料的畫面公開。

發文測試：輸入商品價格 350 或 0，再發表評論並重新整理。確認 Reviews 同一列 L 欄是該價格，M 欄是當前等級，App 重新讀取後仍顯示。新版 App 會先檢查部署 schema；未升級時會阻止新增，避免遺失欄位。現有貼文與按讚仍可讀取。舊貼文的價格及等級若本來沒被存到試算表，就無法可靠自動還原；若有確實的原始紀錄，可手動補上正確數值（不要猜測）。已存的價格及等級在編輯評論時不會被改寫。

社群只公開原匿名評論資訊及發文當下的數字等級，例如「混肌 · Lv.7」。這是 App 當下計算的快照，不是伺服器驗證的等級，也不會跟著之後的升級改變；沒有歷史等級的舊貼文不顯示。原有匿名 API 的身分驗證方式未改動。勿將 Google 帳號、頭貼、登入識別資訊或其他隱私資料補進 Reviews。

## 3. 實機測試

```powershell
node --test .\tests\community-api-v2.test.mjs
npx expo start -c
```

使用之前可用的 Expo Tunnel 連線方式（若學校網路需要）。建議測試：
- 商品詳情、社群評論詳情、收藏評論詳情：內容可以垂直捲動；從頂部拉把或標題列向下拖曳，可關閉彈窗。
- 發表評論：長品牌名稱、長商品名稱、鍵盤避讓、價格保存、匿名等級、既有星級/價格/讚數篩選。
- 首頁：往下捲動社群貼文，今日靈籤仍留在可視區域；可拖曳至畫面內其他位置，點擊開啟。
- 新手引導：沒有小兔養成文字。個人頁：顯示 LEVEL 數字，不顯示小兔稱號。
- 個人頭貼：登入後點頭貼→從相簿選擇、裁切；重進個人頁仍存在，並可移除。頭貼只按帳號保存在這台裝置，不上傳雲端，也不顯示在匿名社群；換手機或清除 App 資料不會還原。
- 推薦：效期為今天時標示「今天到期」，昨天才是「已過期」。30 天內未開封與使用中商品皆可能出現在推薦，已空瓶不加入。
- 原有雙效期與商品狀態不變；檢查詳細資料的編輯、標記開封、空瓶、刪除操作仍正常。

本次通過 24 項 Node 邏輯/模擬 API 測試（含原 13 項效期測試）及 15 項既有社群價格/靜態回歸檢查。無法在此環境安裝完整 React Native 依賴或操作真實手機/Google 試算表，仍須在自己的電腦執行 tsc 和實機、線上部署測試。
