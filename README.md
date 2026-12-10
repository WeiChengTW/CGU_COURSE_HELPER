# CGU 選課輔助（CGU_COURSE_HELPER）

一款專為長庚大學學生打造的 Chrome / Edge 擴充功能（Manifest V3），移植自 [WeiChengTW/CodexCGU (`tampermonkey/`)](https://github.com/WeiChengTW/CodexCGU/tree/main/tampermonkey)。在長庚大學的課程預選、課程查詢與成績查詢頁面右側顯示選課輔助面板，整合志願與暫排週課表、即時衝堂標示、畢業學分進度試算與成績表匯入。

> **聲明**：本工具為學生自製之非官方擴充功能，與長庚大學官方無關；正式送出志願、選課與畢業審核一律以校方系統、系辦及教務處公告為準。

## 功能特色

- **即時週課表、衝堂標示與智慧篩選**：自動讀取預選頁上的校方志願，並可在課程查詢頁或預選「新增志願」視窗一鍵「加入課表」暫排；支援「隱藏衝堂」與「只看我需要的課」即時過濾，衝堂課程以紅底與標籤提醒。
- **自動偵測系所與自動同步成績**：支援從個人課表（`/stucourse`）自動偵測系所與入學年度（不保存學號姓名），並透過校方同源 API 自動同步歷年成績與抵免核准學分，呈現雙行進度條與各類學分採計明細。
- **系統深淺色主題與右下角懸浮球**：自動跟隨作業系統切換淺色／深色外觀；收合面板後可透過右下角懸浮球或工具列 Popup 一鍵重新展開。
- **動態抓取規則資料庫 + 本機快取（方案 A）**：背景 Service Worker 自動從 GitHub 下載 `cgu_courses.db` 並以本機打包的 `sql.js`（唯讀模式）解析快取，支援 ETag 304 零流量更新、離線快取降級與本機 SQLite 匯入備援。

## 安裝方式

1. 前往 [Releases 頁面](https://github.com/WeiChengTW/CGU_COURSE_HELPER/releases/latest) 下載最新版本的 `CGU_COURSE_HELPER-v*.zip`（不要選 Source code）並解壓縮到不會隨意刪除的資料夾。

   <img src="docs/install-step1-release.png" alt="從 GitHub Releases 下載最新 zip 檔案" width="520">

2. 開啟 Chrome（或 Edge），在網址列輸入 `chrome://extensions`（Edge 為 `edge://extensions`）。
3. 開啟右上角的 **「開發人員模式」**，接著點選 **「載入未封裝項目」**，選擇剛才解壓縮出來的資料夾即可完成安裝。

   <img src="docs/install-step2-load.png" alt="開啟開發人員模式並載入未封裝項目" width="520">

> 若先前安裝過 Tampermonkey 油猴版，請先停用舊版油猴腳本以避免重複顯示面板。同瀏覽器內原保存於 `localStorage` 的暫排課程與系所設定會自動遷移至 `chrome.storage.local`；成績表需於 `/stugrade` 重新匯入一次。

### 如何更新

> **不用先移除舊版**，直接覆蓋即可保留所有已儲存的暫排課程、系所設定與匯入成績。

1. 前往 [Releases 頁面](https://github.com/WeiChengTW/CGU_COURSE_HELPER/releases/latest) 下載新版 `CGU_COURSE_HELPER-v*.zip`。
2. 將 `.zip` 內的所有檔案解壓縮，**直接覆蓋**原本載入的擴充功能資料夾（選擇全部取代）。
3. 開啟 `chrome://extensions`（或 `edge://extensions`），點選本擴充功能卡片右下角的 **「重新整理（↻）」** 圖示即完成更新。

   <img src="docs/update-step2-reload.png" alt="在擴充功能頁點選重新整理完成更新" width="500">

## 使用步驟

1. **點擊擴充功能圖示快速開啟頁面與檢視快取**  
   點擊瀏覽器工具列上的「CGU 選課輔助」圖示，可快速前往 [課程預選](https://catalog.cgu.edu.tw/booking)、[課程查詢](https://catalog.cgu.edu.tw/course) 或 [成績查詢](https://catalog.cgu.edu.tw/stugrade)，並檢視目前規則資料庫的本機快取狀態或手動點擊 **「立即更新資料庫」**。

   <img src="docs/step1-popup.png" alt="擴充功能彈出視窗與快取管理畫面" width="440">

2. **在課程查詢／預選頁暫排課表與檢查衝堂**  
   開啟課程預選或課程查詢頁後，右側會自動顯示「選課輔助面板」。點擊任一課程列的 **「加入課表」** 即可即時排入週課表並比對衝堂。

   <img src="docs/step2-panel.png" alt="課程列表與右側志願課表、衝堂標示畫面" width="660">

3. **匯入成績並查看畢業進度與缺口推薦**  
   在右側面板點擊 **「開啟成績查詢以匯入 ↗」**，登入並等校方成績表（及抵免表）載入後按 **「匯入本頁成績」**。返回預選或查詢頁，選擇系所、入學年度與修業組別，即可查看各項畢業學分進度條、待確認科目、與缺口對應的推薦課程。

   <img src="docs/step3-graduation.png" alt="畢業進度試算與規則資料庫快取狀態畫面" width="460">

## 規則資料庫快取機制（方案 A）

- 首次載入時，背景 Service Worker 會從 `https://raw.githubusercontent.com/WeiChengTW/CodexCGU/William/cgu_courses.db` 下載 SQLite 資料庫，並以本機打包的 `vendor/sql-asm.js` 唯讀解析成畢業規則 JSON，連同 `ETag` 與時間戳記存入 Extension 的 **Cache API**（預設 TTL 為 **12 小時**）。
- 12 小時內再次開啟頁面直接由快取秒開，不重複下載 35.8 MB 資料庫。
- 超過 12 小時或手動點擊 **「更新資料庫」** 時，會帶 `If-None-Match` 檢查遠端是否更新；若回傳 `HTTP 304` 則零流量續用快取。
- 若離線或 GitHub 連線失敗但本機已有舊快取，會自動降級使用離線快取；亦可在面板使用 **「匯入本機 SQLite」** 手動載入 `.db` 檔。

## 注意事項

- **僅讀取公開目錄與本頁表格**：本擴充功能不會自動送出、修改或刪除你的校方正式選課志願，所有正式選課操作仍由校方原頁面完成。
- **規則資料覆蓋範圍**：各系門檻依入學年度與 `CodexCGU` 資料庫收錄之官方科目表為準；資料不足或修課紀錄有歧義的項目會顯示「待確認」，不自行猜測學分歸屬。
- **首次載入時間**：首次建立快取需下載約 36 MB 的 SQLite 資料庫，視網路速度約需數秒，完成後後續開啟頁面皆會由本機快取瞬間載入。

## 專案結構

```text
CGU_COURSE_HELPER/
├── manifest.json          # Manifest V3 設定、權限與 content_scripts 宣告
├── background.js          # MV3 Service Worker（處理規則載入與快取訊息）
├── db_cache.js            # 動態抓 DB + Cache API / ETag 304 / 離線降級模組
├── popup.html / .css / .js# 擴充功能彈出視窗（快速連結與快取管理）
├── content/
│   └── overlay.js         # 注入預選／查詢／成績頁的右側選課輔助面板
├── lib/
│   ├── schedule.js        # 節次解析與衝堂比對
│   ├── graduation.js      # 畢業門檻、通識／專業領域與缺口推薦計算
│   ├── transcript.js      # 成績表／API 與抵免表讀取
│   ├── sqlite_rules.js    # SQLite 唯讀查詢與規則整理
│   └── profile_detect.js  # 從個人課表自動解析系所與入學年度（不保留個資）
├── vendor/
│   └── sql-asm.js         # 本機打包之 sql.js@1.14.1 asm.js（符合 MV3 CSP）
├── icons/                 # 16 / 48 / 128px 擴充功能圖示
├── docs/                  # README 教學截圖
└── tests/                 # Node.js 單元測試（npm test）
```

## 權限與隱私說明

所有成績紀錄、暫排課表與系所設定皆僅保存於你的本機瀏覽器（`chrome.storage.local`），**不會**上傳至任何第三方伺服器。「查開課單位」僅在手動點擊時，將待確認科目的科目代號與修課學期送往校方公開課程目錄 API。

| 權限 | 用途 |
| --- | --- |
| `storage` | 於本機保存與跨分頁同步已匯入成績、暫排課程、系所與入學年設定（`chrome.storage.local`） |
| `host_permissions` (`https://raw.githubusercontent.com/WeiChengTW/CodexCGU/*`) | 背景 Service Worker 動態下載並快取公開課程規則資料庫 `cgu_courses.db` |
| `host_permissions` (`https://catalog.cgu.edu.tw/*`, `https://i.cgu.edu.tw/*`) | 在長庚課程預選、課程查詢與成績查詢頁注入選課輔助面板與查詢公開節次 API |

## 開發與測試

```bash
npm test
```

## 免責聲明（Disclaimer）

1. **非官方工具**：本專案為學生基於個人學習與排課需求開發之非官方開源工具，與長庚大學（CGU）及其教務處、資訊中心無任何從屬、授權或合作關係。
2. **審核結果以校方為準**：本工具所顯示之學分試算、必修缺修、通識與專業領域認列僅供選課參考，實際畢業資格與學分採認一律以各學系辦公室與長庚大學教務處正式審核結果為準。
3. **風險自負與無擔保**：本工具依「現況（AS IS）」提供，不對資料即時性、正確性或持續可用性作任何明示或默示擔保；若因校方系統改版、規則異動或使用方式導致選課遺漏或誤差，開發者不負任何法律責任。
4. **下架與配合**：如校方或相關單位對本專案有任何疑慮，請透過 GitHub Issues 聯繫，開發者將立即配合調整或下架相關內容。
