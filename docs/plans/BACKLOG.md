# Refinement Backlog

格式：`- [ ] [區域] 標題 — 為什麼 — 完成條件`。由上往下做，一次一項。
`site-auditor`（例行檢查）與 `site-architect`（大規劃）負責新增與排序；執行者打勾。標 `[簡單]` 的交給 `quick-fixer`（便宜模型），其餘交給 `design-refiner`。

> 2026-12-31 已對實際渲染頁面核對（Home / Lab / Publications / News，
> CSS 寬度 1440、390、360；以 `browser_evaluate` 量測為主，截圖在
> `review/audit-1231-*.jpg`）。下列「為什麼」都是量到或看到的結果。
> 量測注意：Playwright 瀏覽器的 devicePixelRatio 是 0.9，要得到真正的
> 390 / 360 CSS 寬度，viewport 要設成 351 / 324（1440 → 1296）。

## A. 正確性與信譽

- [x] [publications] 隱藏無效連結 — 第一筆論文實際渲染出 `PDF` → `file:///C:/Users/123/Desktop/...pdf`、`DOI` → `href="None"`、`Code` → `href="None"`（`src/data/publications.ts` 存的是字串 `"None"`，`pub.doiUrl &&` 擋不住） — 連結只在值為 `https://` 或站內存在的路徑時顯示；`/publications` 上 `a[href^="file:"], a[href="None"]` 數量為 0；驗證函式有單元測試；資料中的 `"None"` 與 `file://` 改為 `null`
- [x] [publications][簡單] 沒有 BibTeX 時不顯示按鈕 — 5 筆的 `bibtex` 全是 `null`，但 5 張卡都有 `BibTeX` 按鈕，點了沒有任何反應 — `bibtex` 為空時不渲染按鈕；目前頁面上 BibTeX 按鈕數為 0
- [x] [publications] 卡片顯示作者 — `authors` 在資料裡有，但卡片完全沒渲染，學術論文列表少了作者是硬傷 — 標題下方一行 `text-small text-text-secondary` 列出作者（照資料順序，不增刪）；順手把第一筆的 `Chia-Chen yang` 改為 `Chia-Chen Yang`
- [x] [publications][簡單] metadata 列不出現孤立的間隔點與重複字 — 3 筆 preprint 的 `venue` 是 `null`，實際顯示為 `· JOURNAL ARTICLE · PREPRINT`、`· PREPRINT · PREPRINT` — 空值不輸出、`type` 與 `status` 相同時只顯示一次；沒有任何一列以 `·` 開頭
- [x] [publications] 摘要文字清理 — 第一筆摘要開頭是 `oordinated truck-drone…`（漏字），多筆帶有 PDF 複製來的硬換行與斷字（`Exper\niments`、`Bi\nnary`），第三筆以 `Abstract—` 開頭 — 對照原論文只修漏字、斷字、換行與 `Abstract—` 前綴，不改寫內容；摘要為連續段落
- [x] [news] 列表摘要改為純文字並限制行數 — 7 筆中 2 筆把 Markdown 清單的 `- ` 原樣擠在同一段，1 筆露出 `[閱讀更多](https://arxiv.org/abs/2608.12213)`；「論文精讀」摘要 250–290 字、高 214px，其他只有 78px — 列表摘要去除 Markdown/HTML 標記後以純文字顯示，`line-clamp` 最多 3 行；DOM 中摘要不含 `](` 且不以 `- ` 開頭
- [x] [news] W32 重複條目在列表只留一筆 — 7 筆中 5 筆是 W32；同一天有兩筆標題完全相同的 `2026年第32週量子研究簡報` 與兩筆 `論文精讀｜2026年第32週量子研究簡報` — 列表中同標題只顯示最新一筆，舊 slug 的 `/news/<slug>` 仍可直接開啟；結果數跟著更新
- [x] [news][簡單] 只有一行標籤的摘要不顯示 — 最舊一筆的摘要就是 `量子週報（2026-W32）`，沒有資訊量 — 摘要長度過短（或等於週次標籤）時不渲染摘要區塊，只留標題與 `Read article`

## B. 視覺與規範

- [x] [layout] 行動版列表頁標題不要貼到 logo — 390px 時 `/lab`、`/publications`、`/news` 的 navbar 高約 120px，logo 底緣 y=87，`h1` 頂緣 y=81，兩者相疊（見 `review/audit-1231-news-390-top.jpg`） — 390 與 360 寬度下 `h1` 頂緣 ≥ header 底緣 + 16px；桌機版不變
- [x] [publications][簡單] Directory 兩張卡改回一般卡片樣式 — 用了首頁的 `home-explore-card`：量到 `backdrop-filter: blur(64px)`、圓角 26px、外加 box-shadow 與 `font-semibold` 標籤，同頁其他卡片是 8px + border（見 `review/audit-1231-publications-1440.jpg`） — 改用 `border-border bg-surface rounded-lg p-8`、eyebrow 用 mono-label；`/publications` 上 header 以外沒有 `backdrop-filter`，卡片圓角只有 8px
- [x] [global] metadata 文字對比達 AA — `text-muted`（#64748B）在 `bg` 上 4.24:1、在 `surface` 卡片上 3.75:1，用在篩選標籤、結果數、論文 metadata 列、Lab 目錄分類等 12–15px 小字 — 這些位置改用 `text-secondary`（不新增近似色）；四個頁面量不到對比 < 4.5 的可見文字（`accent` 連結另計）
- [x] [news] 行動版日期列不要留孤立的 `·` — 390px 時日期一行、`·` 掛在行尾、分類掉到下一行 — 換行時 `·` 不顯示（或日期與分類固定分兩行且無間隔點）
- [x] [publications, news] 行動版文字連結的觸控高度 — `PDF` / `BibTeX` / `Read article` / `arXiv Digest` 連結高度只有 19px（ROADMAP 目標 ≥ 44px） — 768px 以下以 padding 撐到 ≥ 44px，外觀與桌機版不變
- [x] [lab] 行動版目錄樹連結的觸控高度 — `/lab` 目錄樹 9 個工具連結高度 19px — 768px 以下每列可點高度 ≥ 44px
- [x] [lab][簡單] `LabNarrative` 進度列移除 `backdrop-blur` 與陰影 — `src/components/LabNarrative.tsx:227` 用 `bg-background/95 backdrop-blur shadow-[…]`，95% 不透明下 blur 沒有效果（8 個工具頁共用；此項只讀過程式碼，尚未在工具頁上量測） — 改為 `bg-background border border-border`；工具頁 header 以外沒有 `backdrop-filter`
- [x] [global] `glass-card` 改名為 `surface-card` — 這個 class 實際只是 `border + surface`，沒有任何 blur，名稱會誤導（上一版 backlog 就因此誤判）；全站 28 處 — 純改名，畫面無差異，`grep glass-card src` 為 0
- [x] [layout] 桌機版列表頁標題被 header 蓋住約 8px — 1440 寬時 `/lab`、`/publications`、`/news` 的 header 底緣 137px、`h1` 頂緣 129px（commit 4f695ea 量到） — 1440 下三頁 `h1` 頂緣 ≥ header 底緣 + 24px；手機版與首頁不變
- [x] [publications][簡單] 年份分組框圓角改為 8px — `/publications` 年份分組框用 `rounded-2xl`（16px），CLAUDE.md 卡片/面板只用 8px（commit 0e3df1d 回報） — `/publications` 上 header 以外沒有圓角 > 8px 的卡片或面板
- [x] [global] 減少動態時 navbar 停在往上偏 12px — navbar 的 framer-motion 進場動畫（y: -12 → 0）在 `prefers-reduced-motion: reduce` 下量到 header top = -12px（commit 4228b1f 回報） — reduced motion 下 header `getBoundingClientRect().top` 為 0 且沒有進場位移；一般模式動畫不變
- [ ] [global][簡單] navbar 的 `transition-all` 只過渡背景與邊框 — header 同時有 CSS `transition-all duration-200` 與 framer-motion 的 transform，一般模式下量到位移約 3.5–4.5 秒才歸零（commit 2f61e8f 回報） — `Navbar.tsx` 改用 `transition-[background-color,border-color]`（或 transition-colors）；一般模式 header top 在 1 秒內為 0；捲動時背景/邊框淡入照舊
- [ ] [about][簡單] `AboutHero` 進場位移在減少動態下不生效 — `src/components/about/AboutHero.tsx:11` 有 `y: 12` 進場，About 頁沒有判斷 reduced motion（commit 2f61e8f 回報） — 照 Navbar 的 `useReducedMotion` 寫法；reduced motion 下 hero 載入當下就在最終位置；順便量 `HomeAbout` 並回報（首頁不改）

## C. 規劃

- [ ] [lab] 撰寫 Lab 學習路徑計畫（交給 site-architect） — `/lab` 現在是目錄（4 條 path、3 個 mode、10 個工具），工具之間沒有先後與「下一步」 — 產出 `docs/plans/<日期>-lab-learning-path.md`

## 需負責人決定（design-refiner 不要自行處理）

- 字體與 CLAUDE.md 不一致：規格寫 Space Grotesk / JetBrains Mono、h1 60px；
  實際上線的是 Cormorant Garamond / IBM Plex Mono，內頁 h1 56px、首頁 112px
  （`tailwind.config.js`，commit `6c641e7`）。看起來是刻意的選擇，
  需決定是更新 CLAUDE.md 還是改回。
- 首頁（保留原樣的範圍）量到的規範偏差，僅記錄：4 張 `home-explore-card`
  有 `backdrop-filter: blur(64px)`、26px / 16px 圓角與陰影；白底區塊的
  `Full story` 連結是 `text-orange-600`（規範外的顏色，對比 3.56:1）。
- 遊戲頁（`Lab01FirstPersonPage`、`SystemRecoveryPage`）的 HUD 用了
  `backdrop-blur`；底下是會動的 3D 畫面，blur 有實際效果，建議視為例外。

## 已核對後移除

- 「LabPage 卡片移除 glass-card」：`/lab` 在三個寬度下量到 0 個
  `backdrop-filter`、0 個 box-shadow，圓角只有 8px / 6px。`.glass-card`
  本身就是 `border-border bg-surface`。（改名另列於 B。）
- 「全站 heading 字重稽核」：四個頁面、三個寬度下沒有任何 h1–h4 的
  computed `font-weight` > 500；原始碼中也沒有 h1–h4 帶 `font-bold` /
  `font-semibold`。
- 「行動版橫向捲動稽核」：四個頁面在 360 / 390 / 1440 都沒有橫向捲動，
  也沒有超出視窗的未裁切元素；768px 以下沒有多欄 grid；內頁 section
  padding 為 80px（桌機 128px）。注意 `html` / `body` 設了
  `overflow-x: clip`，之後新增區塊時仍要量元素右緣。
