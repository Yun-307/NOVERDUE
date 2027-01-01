# NOVERDUE 雙效期與社群修正

此更新以提供的 NOVERDUE-main(3).zip（含同學的 Google 登入更新）為基礎，且整合了前一次社群評論修正。只包含更新、必要新增的程式與效期測試，並未修改 app.json、eas.json、package.json、lock 檔、Render 後端或 Google 登入設定。

## 安裝（先停止 Metro 並備份目前專案）
在 PowerShell 進入真正含有 App.tsx 與 package.json 的 NOVERDUE-main 專案根目錄。如果檔案下載於 Downloads：

```powershell
Test-Path .\App.tsx
Test-Path .\package.json
Expand-Archive -LiteralPath "$HOME\Downloads\NOVERDUE_expiry_and_community_patch.zip" -DestinationPath (Get-Location).Path -Force
Test-Path .\src\productExpiry.ts
Test-Path .\components\CommunityReviewSheet.tsx
```

所有 Test-Path 應為 True。若檔案下載位置或名稱不同，請調整 LiteralPath。不要解壓到 src 裡。此次沒有新套件；已有 node_modules 時不用重新 npm install。若同學在此基礎版本後修改了同名檔案，請先比對/合併，避免覆蓋較新的修改。

## 狀態與日期
- 未開封（新增預設）：必須輸入包裝上的有效期限和開封後可使用月數，但不提前啟動開封倒數。
- 使用中：兩個效期資料都必填，並選擇實際開封日；不可選未來的開封日。開封後到期日為實際開封日加標示月數，實際到期日取未開封期限、開封後到期日中的較早者。月底日期按當月最後一天計算。
- 已空瓶：保留所有歷史資料及既有空瓶功能，不發送過期提醒。原本的「標為已丟棄」也保留為已空瓶狀態。
- 舊商品：不擅自推測開封日；維持舊效期及狀態，編輯時補齊指定欄位。舊空瓶不必補輸未知的日期，可保留歷史。
- 開封後月數接受 1～120 整數；3M、6M、12M、18M、24M、36M 可快速選取。這是本次的輸入限制設定。
- 「標記為已開封」會把開封日期暫填今天，可更正後儲存。從使用中改為未開封僅供登記錯誤時更正，會要求確認清除開封日。

## 測試
Node.js 24 可執行：

```powershell
node --test .\tests\productExpiry.test.mjs
npx expo start -c
```

如果原本需要 Expo tunnel，沿用先前已確認可用的啟動方式。Expo Go 若仍無法 Google 登入，先檢查可開啟的頁面；真正登入、雲端同步及 Gmail 通知留到可登入的開發版本測試。此更新不建立 APK。

實機檢查：
1. 新增、未開封：包裝效期 2028-12-31，開封後 6M，實際到期日 2028-12-31。
2. 標記為已開封，開封日 2027-01-01，實際到期日應為 2027-07-01。
3. 若包裝效期改為 2027-04-30，實際到期日應為 2027-04-30。
4. 已空瓶後從快到期清單消失，個人歷史仍可看到。
5. 建立一件 30 天內到期的未開封商品，確認快到期分頁；以使用中狀態的商品測另一種效期提醒。
6. 社群測試：點開自己的/他人的評論；長品牌名、商品名完整顯示；心得輸入區不被鍵盤遮蔽；原有價格與星級篩選保留。

## MongoDB、Render 及 Gmail
新商品會同步以下欄位：status、unopenedExpiry、paoMonths、openedAt、openedExpiry、effectiveExpiry、expiry。
expiry 與 effectiveExpiry 均為實際到期日，讓只讀舊欄位的後端仍能取到正確日期。提供的 backend/server.js 本來就會完整保存 products，提醒使用 effectiveExpiry || expiry、排除 finished，並於 Asia/Taipei 9:00 執行。因此 ZIP 不替換或部署後端。
仍須登入後確認 Render 實際部署的是相容版本且 MongoDB 已收到新欄位，才能驗證寄信；單元測試不代表已完成手機端或線上實際測試。
