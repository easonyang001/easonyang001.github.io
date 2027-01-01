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
- [x] [global][簡單] navbar 的 `transition-all` 只過渡背景與邊框 — header 同時有 CSS `transition-all duration-200` 與 framer-motion 的 transform，一般模式下量到位移約 3.5–4.5 秒才歸零（commit 2f61e8f 回報） — `Navbar.tsx` 改用 `transition-[background-color,border-color]`（或 transition-colors）；一般模式 header top 在 1 秒內為 0；捲動時背景/邊框淡入照舊
- [x] [about][簡單] `AboutHero` 進場位移在減少動態下不生效 — `src/components/about/AboutHero.tsx:11` 有 `y: 12` 進場，About 頁沒有判斷 reduced motion（commit 2f61e8f 回報） — 照 Navbar 的 `useReducedMotion` 寫法；reduced motion 下 hero 載入當下就在最終位置；順便量 `HomeAbout` 並回報（首頁不改）

## C. 規劃

- [x] [lab] 撰寫 Lab 學習路徑計畫（交給 site-architect） — `/lab` 現在是目錄（4 條 path、3 個 mode、10 個工具），工具之間沒有先後與「下一步」 — 產出 `docs/plans/<日期>-lab-learning-path.md`（已由 `docs/plans/2026-12-31-lab-redesign.md` 取代，項目見 D 區）

## D. Lab 重新設計

> 計畫：`docs/plans/2026-12-31-lab-redesign.md`（2026-12-31 修訂：3D 大廳）。共 29 項，依相依順序排列。
> 每項的完成條件另含 `npm test`、`npm run build` 通過；`three` 只能經 lazy import 出現在
> `src/components/bloch/` 與 `src/components/lab/lobby/`。「第 8 節」指該計畫的無障礙檢查清單，
> 「3.2」指該計畫的大廳規格。每項的檔案清單與細節以計畫第 10 節為準。

### 階段 0：基礎

- [x] [lab] L01 建立路徑資料與進度模組 — 工具頁 `main` 內量到 0 個連往其他 `/lab` 頁的連結，順序資訊不存在 — 新增 `src/data/labPath.ts`（五站、順序、上下一步、只含實際存在的研究連結）與 `src/lib/lab/progress.ts` + 測試；沿用 `mrama.lab.<slug>.progress` 鍵；測試涵蓋每個已發佈工具都有站別、上下一步不成環
- [x] [lab][簡單] L02 建立 Lab 資料色別名 — `accent2` 在 7 個 Lab 檔案被當資料色，規範只允許全站一處 — 新增 `src/lib/viz/labPalette.ts`，匯出計畫 4.2 表列的五個語意色，值全部取自現有 token；檔內不出現 `#D946EF`
- [x] [lab] L03 把八份任務設定搬到 `src/data/labNarratives/` — `LabNarrative.tsx` 1136 行裡有 450 行是文案，違反「內容放 `src/data/`」，也讓八個工具項目會改到同一個檔案 — 每個工具一個檔；`LabNarrative.tsx` 保留同名 re-export，八個頁面檔不用動；`LabNarrative.test.ts` 通過；渲染文字不變
- [x] [lab] L04 建立 Stage 容器與時鐘 — 各工具各自處理尺寸、動畫與減少動態，行為不一致 — 新增 `src/components/lab/stage/` 的 `LabStage`、`useStageClock`、`WebGLGate`；單元測試涵蓋時鐘的播放 / 暫停 / 逐步，以及減少動態下不啟動 rAF
- [x] [lab] L05 建立 Lab 控制元件 — 滑桿與分段選擇在手機被裁切、觸控高度不足、多處沒有可存取名稱 — 新增 `src/components/lab/controls/` 的 `LabSlider`、`LabSegmented`、`Readout`；320px 寬容器內選項換行不裁切；每個元件高度 ≥ 44px；都有可存取名稱與鍵盤操作（測試或 `evaluate` 驗證）
- [x] [lab][簡單] L06 加入 bundle 預算檢查腳本 — 計畫第 7 節的預算需要可重複的檢查方式 — `node scripts/check-lab-budget.mjs` 在 `npm run build` 後列出主 chunk、three chunk、大廳外殼與場景 chunk、各 Lab chunk 大小，超出預算時以非零碼結束；尚不存在的 chunk 略過；目前的建置能通過
- [x] [lab] L26 把 LAB01 場景拆到 `src/components/lab/lobby/`（行為不變） — `Lab01FirstPersonPage.tsx` 是 3220 行單檔，場景、站點資料、HUD 與頁面外框綁在一起，`/lab` 無法重用 — 場景、站點資料、HUD 各自成檔；頁面檔只剩外框與掛載（≤ 300 行）；`/lab/lab01-first-person` 行為與拆分前相同（五個站點都能互動、pointer lock 進出正常）；three chunk 沒有變大；純搬移，不改視覺
- [x] [lab] L07 建立 LabShell 並以 Annealing 試點 — 首屏被標題與任務卡佔滿，圖在第二屏；`h1` 在部分工具頁被 header 蓋住 8px — 新增 `LabShell`、`LabNextStep`；Annealing 改用外殼（視覺化內容暫不改）；1440 首屏看得到能量地形；`h1` 頂緣 ≥ header 底緣 + 24（1440）/ + 16（390）；頁尾有下一步連結；第 8 節 1–4 項通過（依賴 L01、L04、L05；改 `AnnealingPage.tsx`）

### 階段 1：大廳（3D 大廳 + 不靠 WebGL 的入口）

- [x] [lab] L08 `/lab` 改成五站路徑清單（不靠 WebGL 的完整入口） — 390 寬時頁高 6652px，同一份清單出現兩次，「Learning modes 3」是湊數統計；3D 大廳也需要一個不含 WebGL 的首次繪製與後備 — 新增 `LabPathList`，依 `labPath` 渲染五站；移除四格統計、三張模式卡、重複的工具卡；第一個未完成的工具有明顯的「從這裡開始 / 繼續」；390 寬頁高 ≤ 3200px；連結觸控高度 ≥ 44px；只用鍵盤可到達每個已發佈工具；`/lab` 不請求 three chunk（依賴 L01；改 `LabPage.tsx`）
- [ ] [lab] L09 路徑清單每站加上招牌畫面縮圖 — 純文字的清單看不出每個工具是什麼 — 每個工具一張靜態 SVG 縮圖（單色線稿 + `accent`），不動、不用 Canvas、`aria-hidden`；`/lab` 不請求 three chunk（依賴 L08）
- [x] [lab] L27 `/lab` 掛上 3D 大廳（LobbyGate + 海報） — 負責人決定 3D 遊戲當大廳；但 878 KB 的 three 不能擋住首次繪製，也不能丟給沒有 WebGL、開啟減少動態或用手機的訪客 — 新增純函式 `lobbyCapability`（測試涵蓋 3.2 的五個條件）與 `LobbyGate`；首次繪製是海報 + 路徑清單；通過條件時在 `load` 後的閒置時間 lazy 載入 L26 的場景；檢視切換寫入 `mrama.lab.lobby.view`，`?view=path` 強制清單；playwright 驗證：預設桌機會在 `load` 之後請求 three；reducedMotion、停用 WebGL、390 寬觸控、`?view=path` 都不請求 three 且清單可用；擋掉 three 時沒有錯誤畫面；海報是場景實際擷取的 WebP ≤ 120 KB（依賴 L04、L09、L26；改 `LabPage.tsx`）
- [x] [lab] L23 大廳站點面板接上五站路徑與進度 — 3D 實驗室和 2D 工具是兩個世界；負責人要求五站學習路徑整合進 3D 大廳 — 站點面板依 3.2 的對應表從 `labPath` 取資料（場景內不寫死工具清單）；面板是 HTML，含站號、問題、工具連結與完成狀態；`console` 顯示五站總覽；03 站面板有「古典計算」標示；站點標記分已完成／下一站／其他（形狀 + 顏色，靜態）；面板連結可用鍵盤到達；測試涵蓋「每個已發佈工具都能從某個站點面板到達」（依賴 L01、L27；改 `lobby/*`）
- [x] [lab] L28 （作廢：大廳改用原型 B）大廳外框與 HUD 對齊全站規範 — LAB01 外框是 `rounded-[28px]`、膠囊按鈕、`h-[78vh] min-h-[760px]`（矮螢幕會超出視窗） — 外框 8px、按鈕 6px；1440×900 下整個 Stage 在首屏內且不被 header 遮住；HUD 以外沒有 `backdrop-filter`；HUD 文字對比 ≥ 4.5:1（依賴 L23；改 `lobby/*`）
- [x] [lab] L29 （作廢：大廳改用原型 B）大廳執行期效能保護 — 場景持續繪製，沒有 DPR 上限與暫停條件，低階裝置會卡 — DPR 上限 2；分頁隱藏或 Stage 離開視窗時停止繪製；連續 3 秒平均每格 > 50ms 時 DPR 降為 1，仍超過就顯示「改用路徑清單」提示；判斷邏輯是純函式並有測試（依賴 L28；改 `lobby/*`）

### 階段 2：工具

- [x] [lab] L10 Annealing：群體退火畫面 — 目前只有單一路徑，看不出「成功率」這個核心概念 — `annealing.ts` 新增純函式 `runEnsemble` 與 `annealing.test.ts`；Stage 用 Canvas 畫 64 個行走者與落點直方圖；讀數列顯示找到全域最小值的比例；標題下有「Classical simulated annealing」標示；減少動態下直接顯示終態；檔內無 `accent2`；第 8 節全部通過（依賴 L07，同一個頁面檔）
- [x] [lab] L11 Bloch：套外殼 + 旋轉軌跡與目標向量 — 閘是瞬間跳過去的，看不出「閘 = 旋轉」；3 個控制項沒有名稱 — 套用閘時沿 `gateAxisAngle` 的軸轉動並留下軌跡；任務模式有目標向量；Reset 清除軌跡；`bloch.test.ts` 通過；無 `accent2`；第 8 節 1–5、8–10 項通過
- [x] [lab] L12 Bloch：無 WebGL 與減少動態的 2D 後備 + 文字替代 — 3D 畫面對報讀器是空的，WebGL 失敗時整頁沒有內容 — 經 `WebGLGate` 降級到 SVG 正交投影，資料相同；Stage 有隨狀態更新的文字摘要；停用 WebGL 的 playwright context 下可完成第一個任務（依賴 L11，同檔案）
- [x] [lab] L13 Circuit：套外殼 + 手機版排版 — 390 寬時長條圖與狀態表被右緣切掉，25 個觸控目標過小 — 電路圖在自己的容器內橫捲；狀態表在 768 以下改直排卡片；390 與 360 無頁面橫捲、無裁切；`circuit.test.ts` 通過；第 8 節 1–5 項通過
- [x] [lab] L14 Circuit：相位圓盤列 — 表格裡的複數看不出相位與干涉 — 新增 `PhaseDiscs`：每個基底態一個圓（半徑 = |振幅|、指針 = 相位），隨「檢視欄」滑桿更新；Bell 範例在最後一欄顯示兩個等大的圓；每個圓有文字替代；16 個狀態在 390 寬排得下（依賴 L13，同檔案）
- [x] [lab] L15 QUBO：圖與矩陣對照 + 能譜階梯 — 矩陣數字和「決策」之間沒有視覺連結 — Stage 左側節點圖（點節點翻位元，鍵盤可操作）、右側 2ⁿ 狀態能譜階梯並標出目前狀態與最低能量；能量讀數與 `quboEnergy` 一致；CSV 匯出仍可用；`qubo.test.ts` 通過；第 8 節全部通過
- [x] [lab] L16 VQE-H₂：拖曳鍵長 + 最佳化滾球 — 2 個控制項沒有名稱，圖內文字在 390 寬只有 8px，且頁面未標示哈密頓量是校準模型 — 可拖曳（與方向鍵）的雙原子圖控制鍵長；E(θ) 上的球依 `optimizeVQE` 的步驟移動；顯示與 `exactDiagonalize` 的差距及 1.6 mHa 帶；標示「calibrated model」；圖內文字 ≥ 11px；無 `accent2`；`vqe.test.ts` 通過
- [x] [lab] L17 VQC：邊界顯影 + 訓練時間軸 — 訓練過程只看得到最後結果 — 訓練時熱圖逐步更新；結束後時間軸可回放任一步（保存權重、重算畫面）；兩個類別以顏色 + 形狀區分；`DecisionBoundary.tsx` 無 `accent2`；`vqc.test.ts` 通過；第 8 節全部通過
- [x] [lab] L18 Kernel：Canvas 矩陣 + 與散佈圖連動 — `main` 內 1612 個 tab 停駐點，鍵盤使用者無法通過這一頁 — 矩陣改為單一 Canvas、單一停駐點 + 方向鍵 + `aria-live`；指到格子時散佈圖標出對應兩點；RBF 與量子核並排；`main` 內停駐點 ≤ 40；無 `accent2`
- [x] [lab] L19 Barren Plateau：標示模型 + 坍縮直方圖 — 梯度是公式加高斯取樣，頁面沒有說明，容易被當成模擬結果 — Stage 顯示梯度直方圖與對數座標變異數曲線（local / global）；畫面上固定顯示「Illustrative scaling model — not computed from circuits」；無 `accent2`；第 8 節全部通過
- [x] [lab] L20 Barren Plateau：n ≤ 4 改用實際電路計算 — 讓至少一部分資料點是真的算出來的 — `barrenPlateau.ts` 新增以模擬器 + parameter-shift 取樣的純函式與測試（固定種子可重現、變異數隨 n 下降）；圖上「computed」與「model」用不同標記；若無法在 16ms 分批預算內完成則回報並維持 L19，不強行上線（依賴 L19，同檔案）

### 階段 3：遊戲

- [x] [lab] L21 System Recovery 接上路徑 — 遊戲完成後沒有記錄也沒有下一步，390 寬頁高 7125px — 套用外殼標頭與 `LabNextStep`；通關時經 `progress.ts` 寫入完成；說明區塊可收合，390 寬頁高 ≤ 4000px；外框圓角 8px / 6px（依賴 L01、L07）
- [x] [lab] L22 （作廢：負責人決定 LAB01 保留原網址，之後依規格重做）舊 LAB01 網址導向大廳 — 大廳就是 LAB01 的場景，留兩個入口等於維護兩份頁面 — `/lab/lab01-first-person` 以 `<Navigate replace>` 導向 `/lab`；`src/` 內除了這條路由以外 grep 不到 `lab01-first-person`；`Lab01FirstPersonPage.tsx` 已刪除；prerender 與 sitemap 的路由清單同步（依賴 L29）

### 階段 4：收尾

- [ ] [lab][簡單] L24 移除舊的工具版面 — 八個工具都搬到 LabShell 後 `ToolPageLayout` 沒有使用者 — `grep -r ToolPageLayout src` 無結果並刪除該檔；`src/pages/lab/` 內不再 import `Segmented.tsx`；建置通過（依賴 L10–L20 全部完成）
- [ ] [lab] L25 Lab 總驗：accent-2、無障礙、預算 — 逐項完成不代表整體一致 — 在 1440 / 390 / 360 對所有 Lab 頁面跑第 8 節全部檢查（`/lab` 要量載入 3D 與不載入 3D 兩種情況），結果貼在 commit 訊息；`grep -ri accent2 src/pages/lab src/components/lab src/components/bloch src/components/circuit src/components/qml src/components/chemistry` 無結果；`check-lab-budget.mjs` 通過；殘留問題另開 BACKLOG 項目，不在本項硬修

**並行分組（D）**

- 可同時（互不共用檔案）：`L01`、`L02`、`L03`、`L04`、`L05`、`L06`、`L26`。
- 必須序列：`L07`（等 L01、L04、L05）；大廳鏈 `L08 → L09 → L27 → L23 → L28 → L29 → L22`（共用 `LabPage.tsx` 或 `lobby/*`；L27 另外要等 L04、L26）。
- 階段 2 組間可同時、組內序列：`L10`（等 L07）｜`L11 → L12`｜`L13 → L14`｜`L15`｜`L16`｜`L17`｜`L18`｜`L19 → L20`。全部等階段 0 完成；先單獨做完 L10，確認外殼與招牌畫面的方向對了，再放開其他七組。
- `L21` 可與大廳鏈、階段 2 同時（等 L07）。`L24`、`L25` 最後，依序。
- 待負責人決定（見計畫第 11 節）：手機要不要 3D 大廳；桌機自動載入還是按一下才載入；第 05 站；舊版 `quantum-lab*.html` 的去留。
- [x] [lab][簡單] L30 重新開始已完成的任務不要清掉完成紀錄 — `LabNarrative` 重新開始會把 `completed` 寫回 false（L01 讀程式碼發現，未實測） — 重新開始只重設 `stepIndex`；`completed` 保持 true；加單元測試
- [x] [lab][簡單] L31 大廳文字與模擬數值一致 — 頁面寫房間「16.8m x 12.4m」但 `ROOM` 是 24 × 18；Experiment queue 顯示「shots /64」但實際跑 1024 shots（L26 回報） — 文字改成與 `src/components/lab/lobby/` 的實際值一致（由常數產生，不寫死）
- [x] [lab] L32 `LabNarrative` 重複報讀與紫紅聚焦框 — LabNarrative 與 LabStage 各有一個 live region，狀態變更可能被唸兩次；任務聚焦框是紫紅色光暈（accent-2，L07 回報）；768 以上舊按鈕 31–38px — 只留一個 live region；聚焦框改 2px accent 外框；按鈕在所有寬度 ≥ 44px 或符合計畫的桌機規格
- [x] [global] L33 主 chunk 預算只剩約 0.2 kB — L07 後主 chunk 323.77 / 324 kB，下一個共用改動就會超標 — 找出主 chunk 裡可延遲載入的模組（例如只在單一路由用到的元件、資料）並拆出，讓主 chunk ≤ 315 kB；`check-lab-budget` 通過
- [x] [lab] L34 （作廢：大廳改用原型 B）3D 大廳提亮（待負責人確認） — 場景與海報都接近全黑（L27 回報；計畫 §11 第 5 點把燈光列為待決定） — 提高環境光／主光讓五個站點在 1440 首屏可辨識，文字對比 ≥ 4.5；重跑 `node scripts/capture-lobby-poster.mjs` 更新海報
- [x] [lab] L35 原型 B 正式成為 `/lab` 大廳 — 負責人選定抽象視覺化方向（取代 L27 掛上的 LAB01 場景；L28、L29、L34 隨之作廢） — 把 `src/prototypes/lab-abstract/` 搬進正式元件，由 L27 的 `LobbyGate` 載入（保留 poster＋路徑清單、條件載入、10 秒逾時）；重拍海報；平板寬度資訊卡不壓到節點；站點 01 hover 時大 Bloch 球同步亮起；three 共用 chunk 不變大、主 chunk 不變大；`/lab/prototype/abstract` 移除
- [x] [lab] L36 舊 LAB01 從大廳鏈拆開 — 大廳不再用 LAB01 場景 — `LobbyGate` 不再引用 `src/components/lab/lobby/`；`/lab/lab01-first-person` 照舊可玩；L22 改為「保留原網址」

## E. News 自動發布

> 計畫：`docs/plans/2026-12-31-news-automation.md`（已套用負責人決定：通過檢查自動合併、沒過留草稿開 issue；
> Digest 20 個 PR 全部合併；KaTeX）。共 23 項。標「負責人操作」的項目需要登入 GitHub 或 Supabase，執行者不要嘗試。
> 「§」指該計畫的章節。

### 第 0 階段：先讓排程活過來

- [x] [news] N01 查明排程第 6 步失敗的真正原因（負責人操作） — 18 週連續失敗（run `33396530553`…`52332844974`），8 秒內結束，log 需登入才看得到 — 計畫或本檔記下 log 中的實際錯誤訊息與處置（Supabase 恢復／更新 secret／修依賴）
- [x] [news][簡單] N02 生成失敗時輸出 traceback 與 `::error::` 註記 — 現在只有 `Process completed with exit code 1`，無法從 API 判斷原因 — `scripts/generate_news.py` 的例外處理印出 traceback，並在有 `GITHUB_ACTIONS` 時輸出 `::error::`；`pytest scripts/tests/test_generate_news.py` 通過
- [x] [news][簡單] N03 鎖定 Python 依賴版本 — `scripts/requirements.txt` 全為 `>=`，排程每週裝到不同版本 — 每個套件有上限或固定版本；`pip install -r scripts/requirements.txt && pytest scripts/tests` 通過
- [x] [news] N04 失敗時自動開／更新 issue — 18 次失敗沒有任何通知 — `weekly_news.yml` 有 `if: failure()` 步驟，使用 `issues: write`，重複失敗只在同一個 open issue 留言；`grep -n "news-automation-failure" .github/workflows/weekly_news.yml` 有結果

### 第 1 階段：內容品質（生成端與轉檔端）

- [x] [news] N05 摘要必須是純文字 — 3 筆精讀摘要含 `\n- ` 清單語法，prompt 沒有規定 — `scripts/generation/brief.py` 拒絕含 markdown／連結／`$` 的 `summary`；`prompt.py` 寫明規則；新增測試通過
- [x] [news] N06 新增 `deepDiveSummary` 欄位 — 「論文精讀」摘要等於正文開頭（`newsAutomation.ts:215`） — 生成結果每個語言都有 `deepDiveSummary`（純文字、≤ 300 字），翻譯流程涵蓋它；測試通過（在 N05 之後，同檔 `brief.py`、`prompt.py`）
- [x] [news] N07 發布時改用 `deepDiveSummary` — 同上 — `server/src/weeklyBrief.ts` 接受選用欄位；`newsAutomation.ts` 的精讀摘要取 `deepDiveSummary`，缺少時退回週報 `summary`，不再用 `extractSummary` 取正文；`server` 測試與 `tsc` 通過
- [x] [news] N08 轉檔時保護公式 — `marked` 會吃掉 `\(`、`\_`、`\\` 並把 `_…_` 變斜體 — `renderWeeklyBrief` 對含 `$x_i \geq 2$`、`$$\sum_{i} x_i$$`、`\(a\_b\)` 的輸入保留完整 TeX 並統一輸出成 `\(…\)` / `\[…\]`；有單元測試（在 N07 之後，同檔 `weeklyBrief.ts`）
- [x] [news] N09 prompt 加入公式與金額寫法規則 — 目前沒有規定，`$` 同時被當公式與貨幣 — `scripts/generation/` 的 `prompt.py`、`teacher.py`、`concept.py` 都有「行內 `$…$`、獨立 `$$…$$`、金額寫 USD」的規則；`grep -n "USD" scripts/generation/*.py` 三個檔都有（在 N06 之後，同檔 `prompt.py`；三個檔，不標 `[簡單]`）

### 第 2 階段：網站端顯示

- [x] [news] N10 詳細頁用 KaTeX 渲染公式（延遲載入） — 3 處 `$…$` 以原始碼顯示（例：`/news/weekly-quantum-news-2026-w33-31a07596` 的 `$p \geq 2$`）；負責人已同意用 KaTeX — 該頁 `document.querySelectorAll('.katex').length >= 1` 且頁面文字不含 `\geq`；`/news` 列表頁與無公式文章的 network 沒有 katex chunk；390px 無水平捲動；渲染在 `sanitizeRichText` 之後，不放寬消毒白名單（`package.json`、新檔 `src/lib/renderMath.ts`、`src/pages/NewsDetailPage.tsx`）
- [x] [news] N11 詳細頁摘要與正文開頭相同時不顯示摘要 — 3 筆精讀同一段出現兩次（`NewsDetailPage.tsx:80`） — 三個 `weekly-quantum-paper-deep-dive-*` 頁面的導言段不存在或不等於正文第一段；其他文章的摘要照常顯示（在 N10 之後，同檔）
- [x] [news][簡單] N12 預渲染等公式完成再擷取 — 否則靜態 HTML 仍是原始 TeX — `npm run build` 後 `dist/news/weekly-quantum-news-2026-w33-31a07596/index.html` 含 `class="katex"`（`scripts/prerender.mjs`；在 N10 之後）

### 第 3 階段：自動發布

- [x] [news] N13 決定性驗證腳本 — 自動發布需要不靠模型的檢查 — 新模組 `scripts/processing/publish_gate.py` 對草稿回報 pass / hold 與原因，涵蓋：連結白名單、無來源外 DOI、預印本警語、摘要純文字、公式分隔符成對、critic zh-TW 與 en 皆存在且 pass、出現 `[SAMPLE]` 即擋下；有 pytest
- [x] [news] N14 發布腳本（在 Actions 內執行） — 目前發布邏輯只存在 Render 後端的核准端點 — 新腳本讀指定草稿 → 用 `renderWeeklyBrief` 轉 HTML → upsert `content_news` → 以 `newsToTypeScript` 重寫 `src/data/news.ts` → 更新草稿狀態；同週已有已發布週報時以非零碼結束；產生的檔案少掉既有 slug 時以非零碼結束；有以假資料跑的測試（不連真的 Supabase）；不 import `server/src/github.ts`（在 N07、N08 之後）
- [x] [news] N15 `weekly_news.yml` 接上驗證 → 發布 → PR → 自動合併 → 觸發 deploy — 現在只開通知 PR，且 `GITHUB_TOKEN` 的合併不會觸發 `deploy.yml` — workflow 含 §4.1 的權限、concurrency、`NEWS_AUTOPUBLISH` 條件、`gh pr merge`、`gh workflow run deploy.yml`；舊的通知 PR 步驟已刪除；`force` 與 `draft-only` 不會進入發布步驟（在 N04、N13、N14 之後；`NEWS_AUTOPUBLISH` 在 N01 與 A02 完成前不設為 `true`）
- [x] [news] N16 被擋下時開 `news-review` issue — 草稿需要人看時要有訊號 — gate = hold 或自動發布關閉時開 issue，內容含週次、草稿 id、原因、`/admin` 連結（在 N15 之後，同檔）
- [x] [news] N17 後台核准的 News PR 自動合併並部署 — 核准後還要到 GitHub 再按一次（#69、#93 至今 open） — 新檔 `.github/workflows/news_pr_automerge.yml` 符合 §4.2；只改 `src/data/news.ts` 的 `content/news-*` PR 會合併並觸發 deploy；改到其他檔案的 PR 不會被合併
- [x] [news][簡單] N18 核准按鈕送出後停用，避免連按 — #69/#70、#92/#93 都是相隔 1 分鐘的重複 PR — `src/components/admin/NewsDraftsAdmin.tsx` 核准請求進行中按鈕為 `disabled`；`grep -n "disabled" src/components/admin/NewsDraftsAdmin.tsx` 可見對應狀態（排在 A10、A20 之前；A20 已開工就併入 A20）
- [x] [docs] N19 更新 `admin.md` 與 `news-automation.md` — 文件仍寫「由人合併」與舊流程；負責人已同意 News 例外 — `docs/architecture/` 兩份文件反映 §3 的管線、「通過檢查的 News 由 workflow 合併，其他內容類型維持人工合併」的例外條款、暫停與回滾方式（最後做；與 A06 同檔，依序）

### 第 4 階段：清理與 Digest

- [x] [news] N20 關閉過期的通知 PR 與重複 PR（負責人操作） — #66、#85、#91、#111（通知用）、#69、#93（重複）仍 open — 這 6 個 PR 已關閉、對應分支已刪除
- [ ] [news] N21 決定 W35 草稿要不要補發（負責人操作） — 08-24 產生、未核准，內容已是 4 個月前 — 在 `/admin` 核准或拒絕
- [x] [digest] N22 合併 20 個未合併的 digest PR（負責人或協調者操作） — #84–#134 全部 open；負責人決定全部合併；執行者沒有 GitHub 寫入權限 — 20 個 PR 都已合併、分支已刪除；由舊到新合併，`data/digest/seen-ids.json` 衝突時保留兩邊的 id；合併後 `npm run build` 通過並已部署
- [x] [digest] N23 之後的 digest PR 自動合併並部署 — 每週一個 PR 沒人合併，20 週積了 20 個 — 新檔 `.github/workflows/digest_pr_automerge.yml` 符合 §4.4；只合併同 repo `digest/*` 分支、且只改 `src/data/digest/*.ts` 與 `data/digest/seen-ids.json` 的 PR；build 通過才合併並觸發 deploy；改到其他檔案的 PR 不會被合併

**並行分組（E）**

- 可同時（互不共用檔案）：`N02`、`N03`、`N04`、`N05`、`N07`、`N10`、`N13`、`N17`、`N23`；`N18` 也可同時，但要搶在 F 區的 A10、A20 之前。
- 必須序列：`N05 → N06 → N09`（`brief.py`、`prompt.py`）；`N07 → N08 → N14`（`weeklyBrief.ts`）；`N10 → N11`、`N10 → N12`（`NewsDetailPage.tsx`、需要 KaTeX）；`N04 → N15 → N16`（`weekly_news.yml`；N15 另外要等 N13、N14）；`N19` 最後。
- 跨區序列：`N07` 與 A19、A28、A29 都改 `server/src/routes/newsAutomation.ts`；`N18` 與 A10、A20 都改 `NewsDraftsAdmin.tsx`；`N19` 與 A06 都改 `docs/architecture/admin.md`。
- 負責人或協調者：`N01`、`N20`、`N21`、`N22`。另需確認 `main` 的分支規則沒有「需要他人核准」，以及 workflow 的修改何時進 `main`（進了才生效）。
- [ ] [news] N24 critic 也審 `summary` 與 `deepDiveSummary` — 目前 `critic.py` 不看這兩欄，「不得抄正文第一段」只寫在 prompt（N06 回報） — critic 檢查兩欄與正文的重複度、事實是否出自來源；不合格走現有重試；有測試
- [x] [news] N25 後台編輯器可以看到並修改 `deepDiveSummary` — `src/lib/news/weeklyBrief.ts` 型別沒宣告這欄，審稿者看不到也改不了（N07 回報） — 型別加入選用欄位；後台週報編輯畫面有對應的純文字欄位（≤ 300 字、繁中標籤）；有測試
- [x] [news] N26 精讀也要有預印本警語 — `teacher.py` 的 prompt 沒要求「未經同行審查」說明，沒有 arXiv 連結時 gate 不擋（N13 回報） — teacher prompt 要求警語；`publish_gate` 對精讀一律檢查警語；有測試
- [x] [news][簡單] N27 純文字檢查抓得到緊貼中文的網址 — `validate_plain_text` 抓不到「見https://…」（N13 實測） — 緊接在中文、標點後的 `http(s)://` 也被拒；有測試
- [x] [news] N28 文中 arXiv 編號必須在來源內 — 只寫編號、沒連結的論文目前不檢查（N13 回報） — `publish_gate` 擷取 `arXiv:XXXX.XXXXX` / `XXXX.XXXXX` 樣式，不在本週來源就 hold；有測試
- [x] [news][簡單] N29 翻譯也遵守公式與金額規則 — `translator.py` 內文翻譯沒要求原樣保留公式、金額寫法與 JSON 反斜線（N09 回報） — 翻譯 prompt 引用 `style_rules.MATH_AND_CURRENCY_RULES`；有測試
- [x] [news][簡單] N30 修好 W33 中文版損壞的公式 — 已發布資料的反斜線沒跳脫：`\text` 變成 Tab＋ext、`\rangle` 變成換行＋angle，KaTeX 無法解析（N10 回報） — `src/data/news.ts` 該筆的公式字串還原成正確 TeX；W33 中文版 `.katex` ≥ 2、殘留 `$` 原始碼 0
- [x] [news][簡單] N31 發布檢查擋下公式裡的控制字元 — 同上，生成端沒發現 JSON 跳脫錯誤 — `publish_gate` 在公式內偵測 Tab／換頁／換行等控制字元就 hold；有測試
- [ ] [news] N32 摘要不合格時自動重寫 — N24 的 critic 只會擋下（needs_review），重試只重問 critic，不會重寫文章（N24 回報） — `generate_news.py` 的生成／翻譯重試接上 `critic.find_repeated_summaries()`，重複時重新產生摘要；事實不符時重寫或交人工，依計畫設計；有測試

## F. 後台介面

> 計畫：`docs/plans/2026-12-31-admin-ui.md`（已套用負責人決定：內容只由後台產生、介面用繁體中文；
> JWT 2 小時已在 commit a7a5fa5 完成，不列項目）。共 30 項。硬性約束見 `docs/architecture/admin.md`。
> 所有後台可見文字用繁體中文（台灣用語）。改 `server/` 的項目完成條件含 `server` 的 `tsc` 通過；
> 改 `src/` 的含 `npm run build` 與 `npm test` 通過。執行者不得連正式資料庫或正式 API。

### 階段 0：安全與資料正確

- [x] [admin] A01 盤點資料庫與 repo 資料檔的差異 — 發布會整檔覆寫 `src/data/<type>.ts`，repo 近期有直接改檔的修正（publications 4 個 commit），資料庫若未同步會被還原 — 新增只讀腳本 `server/scripts/diff-content.ts`（由負責人在本機執行），輸出四個類型各自「只在 repo」「只在資料庫」「兩邊不同」的 slug 清單；不寫入任何資料；`server/README.md` 補上用法
- [x] [admin] A02 把 repo 現有內容匯入資料庫 — 負責人決定四個資料檔以後只由後台產生；資料庫若少了 repo 已有的條目，第一次發布就會把它們蓋掉 — 新增 `server/scripts/import-content.ts`：把資料庫沒有的 slug 寫入對應的 `content_*` 表，兩邊不同的以 repo 為準；預設 `--dry-run`，加 `--apply` 才寫入；不刪除任何資料庫列；以假資料跑的測試通過。實際執行由負責人在本機做；執行後 A01 的腳本對四個類型都回報無差異（在 A01 之後）
- [x] [admin] A03 發布前檢查會被移除的條目 — 發布整檔覆寫，沒有任何防護 — `PATCH …/publish` 在產生檔案前讀 main 上現有檔案的 slug；若產生結果會少掉既有 slug，回 409 並列出，除非請求帶 `confirmRemovals: true`；有單元測試（`server/src/routes/content.ts`、新檔 `server/src/publishGuard.ts`）
- [x] [admin] A04 PR 成功後才標記為已發布 — 現在先寫 `published` 再開 PR，失敗時狀態已錯 — 開 PR 失敗時該列維持原狀態；成功才寫入；回傳 `{ prUrl, prNumber }`（在 A03 之後，同檔 `content.ts`）
- [x] [admin][簡單] A05 後台頁面加上 noindex — `/admin` 量到 `meta robots = index, follow` — 進入 `/admin` 時 `document.querySelector('meta[name=robots]').content` 為 `noindex, nofollow`，離開後還原；`document.title` 以「後台」開頭（`src/pages/AdminPage.tsx`）
- [x] [admin] A06 架構文件與實作對齊 — 文件的環境變數名稱、端點、資料流與程式不一致 — `docs/architecture/admin.md` 的端點表、環境變數（只列名稱）、寫入流程與 `server/src` 一致；已完成的待辦打勾（含 JWT 2 小時）；寫明「四個資料檔只由後台產生，不直接修改」；不含任何密鑰值（與 N19 同檔，依序）

### 階段 1：外殼與基礎元件

- [x] [admin] A07 新增後台共用表單元件 — 同一串 input class 重複約 10 次、label 未關聯 — `src/components/admin/ui/` 內有 `Button`、`Field`、`TextInput`、`Textarea`、`Select`、`InlineAlert`、`StatusBadge`；`Field` 產生的 input 都有對應 `label[for]`；有元件測試；尚未被頁面引用也可
- [x] [admin] A08 新增 `danger` 與 `warning` 色 — 錯誤訊息與說明文字同色，調色盤沒有錯誤色 — `tailwind.config.js` 各新增一個值；在 `#020617` 與 `#0F172A` 上對比皆 ≥ 4.5:1（附量測數字）；`InlineAlert` 使用它們（在 A07 之後；另一位執行者正在為按鈕對比改 `tailwind.config.js`，等那項合併後再做）
- [x] [admin] A09 統一後台 API 請求與錯誤型別 — 三個檔各自有一份 `request()`，401 只丟字串，欄位錯誤被串成一行 — 新增 `src/lib/admin/apiClient.ts`：回傳含 `status`、`message`、`details[]` 的錯誤物件，401 觸發註冊的回呼；`content.ts`、`newsDrafts.ts`、`uploadImage.ts` 改用它；有單元測試
- [x] [admin] A10 `ConfirmDialog` 取代 `window.confirm` — 兩處破壞性操作用瀏覽器原生對話框 — 新元件有焦點鎖定、Esc 關閉、焦點還原；`grep -rn "window.confirm" src` 無結果（`src/components/admin/ui/ConfirmDialog.tsx`、`AdminPage.tsx`、`NewsDraftsAdmin.tsx`）
- [x] [admin] A11 後台改用獨立外殼與巢狀路由 — 後台包在公開導覽列與頁尾內，按 8 次 Tab 才到表單；畫面無法書籤與返回 — `/admin/*` 掛在公開 `Layout` 之外，使用 `AdminShell`（桌機側欄、手機上方列）；`/admin/login`、`/admin`、`/admin/news-drafts`、`/admin/content/:type` 可直接開啟與重新整理；後台頁面中 `header nav a` 不含公開站連結；未登入開任一後台路由會導到登入並於登入後返回（`src/App.tsx`、新檔 `src/pages/admin/*`、`AdminShell.tsx`；拆分 `AdminPage.tsx`，只搬移不改行為）
- [x] [admin] A12 登入頁重做 — label 未關聯、無 autofocus、對比 4.24:1、限流與斷線訊息不清楚 — 兩個輸入皆有 `label[for]`；載入後焦點在帳號欄；429 與連線失敗有各自的訊息；錯誤為 `role="alert"`；390 與 1440 無橫向捲動（`src/pages/admin/LoginPage.tsx`）
- [x] [admin] A13 Session 到期提示與原地重新登入 — token 失效時只出現一行錯誤，表單內容可能遺失；JWT 已是 2 小時，這件事更常發生 — 側欄顯示剩餘時間；剩 10 分鐘出現提示；任一請求 401 時開啟重新登入對話框，成功後重送原請求且表單內容不變（以測試模擬 401 驗證）（`src/lib/admin/session.ts`、`src/lib/auth/useAuth.ts`、`ReauthDialog.tsx`）

### 階段 2：核心畫面

- [x] [admin] A14 內容列表頁 — 列表沒有搜尋、篩選、日期，操作全部攤在列上 — `/admin/content/:type` 有搜尋框、狀態篩選、最後更新日期、列尾操作選單；載入／空／錯誤三種狀態各有畫面；390px 下每列可點高度 ≥ 44px（`src/pages/admin/ContentListPage.tsx`）
- [x] [admin] A15 內容編輯頁與欄位分組 — 所有欄位一長串，無欄位層級錯誤 — `/admin/content/:type/:id` 與 `/new` 依計畫 4.6 分三組；錯誤顯示在對應欄位下方並有 `aria-invalid`；儲存失敗時表單內容保留；介面不提供 DOI、venue 的任何自動填入或建議值（`ContentEditPage.tsx`、`ContentForm.tsx`）
- [x] [admin] A16 前端驗證規則與後端一致 — 必填只在標籤加 `*`；URL 欄位可輸入 `None`、`file://` — 新增 `src/lib/admin/validation.ts`（slug、日期、年份、長度、`https://` URL、email），每條規則有單元測試；編輯既有項目時 slug 欄位唯讀
- [x] [admin] A17 儲存列與未儲存變更保護 — 切換類型或按取消會直接丟棄修改 — 底部固定儲存列顯示「未儲存／儲存中／已儲存 時間」；有修改時離開路由或關閉分頁會先詢問；`Ctrl/Cmd+S` 觸發儲存（在 A15 之後）
- [x] [admin] A18 圖片移除延後到儲存成功後 — 按移除立即刪除 storage 物件，取消編輯也救不回 — 移除只清除表單引用；儲存成功後才呼叫刪除；取消編輯時圖片仍在（以測試驗證刪除呼叫時機）（在 A17 之後，同檔 `ContentForm.tsx`）
- [x] [admin] A19 新聞草稿列表顯示 QA 結果與篩選 — 列表看不出哪份草稿被 QA 標為需檢查 — `GET /api/news/drafts` 增加 `qa_status`、`published_at`；列表顯示 QA 欄與狀態篩選（預設待審）；空狀態有說明文字（`server/src/routes/newsAutomation.ts`、`NewsDraftsListPage.tsx`、`src/lib/admin/newsDrafts.ts`）
- [x] [admin] A20 新聞草稿審核頁重排 — QA 報告排在 Sources 與 Evidence 之後，最重要的資訊最難看到；沒有預覽 — `/admin/news-drafts/:id` 桌機兩欄、手機單欄；QA 在檢查資料最上方且 `needs_review` 預設展開；有經消毒的預覽切換；底部固定操作列（`NewsDraftReviewPage.tsx`；拆分 `NewsDraftsAdmin.tsx`）
- [x] [admin] A21 核准前先儲存並確認 — 有未儲存修改時按核准，發布的是資料庫裡的舊內容 — 核准時若有未儲存修改會先儲存；確認對話框列出將產生的條目；核准鈕沒有鍵盤快捷鍵（在 A20 之後）

### 階段 3：發布狀態與稽核

- [x] [admin] A22 內容同步狀態端點 — 修改或封存已發布項目後不會產生 PR，也看不出落差 — `GET /api/content/sync` 回傳四個類型的 `in_sync / pending_changes / pr_open`、新增與移除的 slug、對應 PR；需 JWT；有單元測試（新檔 `server/src/routes/publishing.ts`、`server/src/index.ts`）
- [x] [admin] A23 類型層級的「送出變更」 — 同上；目前只能對非 published 的單筆按發布 — `POST /api/content/:type/publish` 以現有 published 列重新產生檔案並開 PR；該類型已有 open PR 時更新同一分支而不另開；套用 A03 的移除檢查（在 A22 之後）
- [x] [admin] A24 發布狀態頁 — 後端有 `GET /api/github/pulls`，前端沒有任何畫面使用 — `/admin/publishing` 顯示待合併 PR、四個類型的同步狀態與「送出變更」；會移除既有條目時需勾選確認；有手動重新整理，不自動輪詢（在 A23 之後）
- [x] [admin] A25 稽核紀錄資料表與寫入 — 沒有任何操作紀錄 — 新 migration `014_admin_audit_log.sql`（RLS 啟用、無 anon policy）；登入、建立、修改、發布、封存、刪除、核准、退回都寫入一筆；紀錄不含內文與憑證；寫入失敗不阻擋原操作但會記 log（新檔 `server/src/audit.ts`、各 route）
- [x] [admin] A26 活動紀錄頁 — 同上 — `GET /api/audit`（分頁、可依動作與類型篩選，需 JWT）；`/admin/activity` 顯示列表、篩選、分頁與空狀態（在 A25 之後）
- [x] [admin] A27 總覽頁 — 登入後直接掉進內容列表，看不到有什麼待處理 — `/admin` 顯示待處理、發布狀態摘要、最近活動三個區塊；各區塊獨立載入與錯誤重試；沒有統計數字或圖表（在 A24、A26 之後）
- [x] [admin][簡單] A28 發布與核准端點加限流 — 失控的重試會洗出大量分支與 PR — 兩個端點套用 `express-rate-limit`（15 分鐘 20 次）；超過回 429 與固定訊息（`server/src/routes/content.ts`、`newsAutomation.ts`；在 A23、A25 之後）

### 階段 4：流程整合與收尾

- [x] [admin] A29 草稿 `approved` 狀態與發布進度 — `approved` 從未使用，核准後只顯示一次 PR 連結 — 核准寫入 `approved` 並保存 PR 編號；`GET /api/news/drafts/:id/publish-state` 回傳 PR 狀態並在合併後改為 `published`；審核頁以 `PublishProgress` 顯示進度；另加「重新開啟已退回草稿」；自動合併（N17）上線後進度會自己走完，畫面不用另外改（在 N07、N17、A20、A28 之後）
- [ ] [admin] A30 後台行動版與無障礙總檢 — 新畫面完成後需要一次實測 — 390 與 1440 下所有後台路由：無橫向捲動、未關聯 label 的輸入為 0、對比 < 4.5 的可見文字為 0、手機可點元素高度 < 44px 為 0、每頁恰好一個 `h1`、沒有殘留的英文介面文字（專有名詞與 slug 除外）；量測結果寫在 commit 訊息（只修量到的問題）

**並行分組（F）**

- 批次 0，可同時：`A01`、`A03`、`A05`、`A06`。序列：`A01 → A02`；`A03 → A04`（`content.ts`）。
- 批次 1：`A07`、`A09`、`A10` 可同時；`A08` 等 A07。`A11` 單獨做，其他前端項目等它完成；`AdminPage.tsx` 的順序是 `A05 → A10 → A11`。之後 `A12`、`A13` 可同時。
- 批次 2，可同時：`A14`、`A16`、`A19`、`A20`。序列：`A15 → A17 → A18`（`ContentForm.tsx`）；`A20 → A21`。
- 批次 3：兩條鏈互相平行——`A22 → A23 → A24` 與 `A25 → A26`（`server/src/index.ts` 各加一行，合併時留意）；之後 `A27`、`A28`。
- 批次 4：`A29 → A30`。
- 負責人：在本機執行 A01、A02 的腳本（執行者只寫腳本）；A02 執行前不要從後台發布任何類型。待決定：PAT 是否增加 `Actions: read`（顯示部署結果用）；Cases 是否納入後台。
- [x] [admin][簡單] A31 `pub_type` 限制補上 `Oral Presentation` — `supabase/migrations/004_content.sql` 的 CHECK 沒有這個值，但 repo 的 `aqc2026` 用它；正式資料庫是否已手動改過不明（A02 回報） — 新增 migration 讓 CHECK 包含 repo 用到的所有 `type` 值；A02 試跑不再報 `content_publications_pub_type_check`
- [x] [admin] A32 週報核准也要擋下會被移除的條目 — `server/src/routes/newsAutomation.ts` 的 approve 會整檔覆寫 `news.ts`，沒有 A03 的 `findRemovedSlugs` 防護（A03 回報） — approve 前比對 main 上的 `news.ts`，會少掉既有 slug 時回 409 且不開 PR；N13–N15 自動發布沿用同一檢查；有單元測試
- [x] [admin][簡單] A33 CORS 開放 `Retry-After` 標頭 — 後端有送 `Retry-After`，但 `server/src/index.ts` 的 `cors()` 沒有 `exposedHeaders`，登入頁讀不到剩餘時間，固定顯示 15 分鐘（A12 回報） — `cors()` 加 `exposedHeaders: ["Retry-After"]`；有測試確認回應含 `Access-Control-Expose-Headers: Retry-After`
- [x] [admin] A34 後端也擋下無效 URL／email／日期 — 後端仍接受 `None`、`http://`、`file://`；前後端都接受 `2026-13-45`，年份清空變 0（A16 回報） — `server/src/routes/content.ts` 的驗證與 `src/lib/admin/validation.ts` 一致（https 或站內路徑、email 格式、真實日期、年份必填）；`contentValidation.test.ts` 的「前端拒、後端收」組改為共同規則並全過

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

## G. 首頁與新聞版面（2027-01-01，負責人依 Mrama_Design_Reference.pdf 提出）

> 負責人意見：參考 PDF 第 2、3 頁的**版面**，但**不要**它的字體與等寬大寫 eyebrow（例如「MRAMA WEEKLY / 2026–W33」這種標籤），字體與標籤沿用網站現有樣式。第 1 頁只採用「Journal Club」那一塊，首頁盡量在原有基礎上加。參考檔：`docs/design/Mrama_Design_Reference.pdf`。

- [x] [home] H01 首頁加入「本週研討問題」區塊 — 參考 PDF 第 1 頁右側：一個問題式標題（例「Fewer CNOT gates. A shorter circuit?」）、一行說明、「Explore the evidence →」連到該期論文精讀 — 資料取自最新一篇有精讀的週報（不寫死）；不改首頁既有區塊的順序與樣式，只新增一個區塊；無新 eyebrow 樣式；1440/390 截圖給負責人看位置
- [x] [news] N33 週報內頁改成「左側目錄＋右側章節」版面 — 參考 PDF 第 2 頁：左欄顯示日期區間、01 技術新聞／02 論文選讀／03 論文研討、歷史期數；每則標示來源類型（企業公告／預印本·數值模擬）與來源連結（寫出機構或 arXiv 編號）；語言切換在右上；手機改單欄、目錄可收合；章節可單獨分享（錨點） — 沿用網站字體與標籤；1440/390 無橫向捲動；鍵盤可操作
- [x] [news] N34 論文精讀頁改成「研討講義」版面 — 參考 PDF 第 3 頁：研究問題、比較表、讀圖結論、主持人提問側欄、時間分配、小型驗證提案（標「尚未執行」）、查核位置 — 只呈現資料中已有的欄位，沒有的就不顯示，不得編造；不得暗示活動已舉辦；先盤點現有精讀資料有哪些欄位，缺的欄位另開生成端項目（在 N33 之後，同檔 `NewsDetailPage.tsx`）
- [x] [home] H02 研討問題區塊更接近參考圖 — H01 目前只有標題、一行字與連結，區塊約 400px 高、右半空白，和參考圖第 1 頁的問句＋右側線條圖差很多 — 高度收斂（1440 ≤ 280px）；右側放一個安靜的示意線條（沿用 Hero 粒子／線條語彙，不新增動畫）；標題用 N35 的問句欄位（沒有時維持現狀）；1440/390 截圖給負責人
- [x] [news] N35 週報生成「問句標題」欄位 — 首頁研討問題需要「Fewer CNOT gates. A shorter circuit?」這種問句，目前資料沒有（H01 回報） — 生成端為論文精讀產生 `questionTitle`（三語、純文字、≤ 60 字、必須是原文研究問題的改寫，不得加入原文沒有的主張）；`publish_gate` 檢查格式；前端型別與後台編輯器可見
- [x] [news] N36 KaTeX 內嵌字型被 CSP 擋下 — W33 公式頁在 build 後的主控台出現 `data:` 字型被擋（N33 回報） — CSP 的 `font-src` 允許 KaTeX 需要的來源（或改用自架字型檔），W33 頁主控台無 CSP 錯誤，公式字型正確
- [ ] [news] N37 新聞保存原始來源、發布者與類型 — 新聞連結全是 Google News 轉址，版面無法標「企業公告」與機構名（N33 回報） — 生成端解析並儲存原始網址、發布者、類型（企業公告／媒體報導等），不確定時留空；週報內頁據此標示；不得猜測
- [x] [news] N38 消毒白名單允許 h2 與 table — teacher.py 會產出 `##` 標題與表格，但 `server/src/sanitize.ts` 與 `src/lib/sanitize.ts` 都不允許 h2／table，之後的精讀發布後標題會變普通文字、表格散掉（N34 回報，依程式碼判斷） — 兩份白名單加入 h2、h3、table、thead、tbody、tr、th、td（無屬性或僅限安全屬性）；有測試
- [x] [news] N39 精讀頁發布英、法文版 — `briefToEntries` 只取 zh-TW（N34 回報） — 精讀頁三語都有，語言切換同週報
- [x] [news][簡單] N40 內文 h2 與表格的樣式 — N38 允許 h2／table 後，`NewsDetailPage.tsx` 的 `RICH_TEXT_CLASS` 沒有對應樣式，h2 像一般文字、表格無框線、手機可能溢出（N38 回報） — h2 用 h3 級標題樣式、表格 1px border、手機在自己的容器內橫捲；後台 TipTap 重新儲存不丟表格（若會丟，另記）
- [x] [admin][簡單] A35 瀏覽器上一頁的離開保護測試偶發失敗 — `src/pages/admin/unsavedChanges.dom.test.tsx`「asks before the browser's Back」在完整測試（--maxWorkers=1）時失敗一次，單獨跑 2 次都過 — 改用 `findBy*`／`waitFor` 等待，而不是固定時序；完整測試連跑 3 次都過
- [ ] [admin] A36 後台富文本編輯器保留 h2 與表格 — `src/components/admin/RichTextEditor.tsx` 沒有表格擴充、標題只開 h3／h4，重新儲存精讀會丟掉表格、h2 降成段落（N40 回報，依程式碼判斷） — 編輯器支援 h2 與表格（TipTap table 擴充，若需新套件由協調者安裝），載入含表格的內容再儲存不變；有測試
- [x] [lab] L37 相位圓盤標示全域相位 — 圓盤顯示模擬器原始相位（含全域相位，Rz 會讓 |0⟩ 也轉），畫面沒說明全域相位量測不到（L14 回報） — 預設顯示相對於第一個非零振幅的相對相位，並有一句說明；可切換看原始相位；有測試
- [x] [admin] A37 草稿審核頁的預覽（後端轉換） — A20 完成條件的「經消毒的預覽切換」未做；前端沒有 `marked`（A20 回報）。採後端做法，預覽與實際發布一致 — 新增 `POST /api/news/drafts/:id/preview`（JWT）重用發布時的 `renderWeeklyBrief` + 消毒 + 公式保護；審核頁加「編輯／預覽」切換，預覽用 KaTeX 渲染；完成後 A20 打勾
- [x] [admin][簡單] A38 週報欄位清空時不要退成原始 JSON — 把標題、摘要或任一段落清空，`parseWeeklyBrief` 不接受空字串，編輯器變成整份 JSON（A20 回報） — 空字串視為「待填」並在欄位顯示必填錯誤，編輯器維持表單；有測試
- [x] [lab][簡單] L38 VQC 任務在預設設定下達不到 — 預設（Two Moons、2 層、學習率 0.2）準確率停在約 75–80%，任務要求 80%（L17 回報） — 任務提示引導到可達成的設定（如 3 層），或把門檻改成預設可達的值並說明；預設設定下實測任務可完成
- [x] [global][簡單] A39 `SegmentedButton` 加 `aria-pressed` — 螢幕報讀器分不出目前選的是哪一個（A21/A37 回報；公開頁語言切換也用它） — 選取中的按鈕 `aria-pressed="true"`，其他為 false；有測試
- [x] [lab][簡單] L39 Kernel 任務最後一步幾乎達不到 — 要求 alignment ≥ 0.45，只有 Linear 資料集＋深度 5 達得到（0.454），提示沒講（L18 回報） — 提示引導到可達設定，或調整門檻並說明；固定種子測試確認可完成
- [ ] [lab] L40 VQE 模型的「Exact」只涵蓋 |01⟩/|10⟩ 區塊 — 多數鍵長下 |00⟩ 能量更低（0.735 Å 約 −1.428 Ha vs Exact −1.137 Ha）；g1 = g2 使最佳 θ 永遠是 π/2；`VQE_NARRATIVE` 仍寫係數是「tabulated」（L16 回報） — 由負責人決定是否重新校準係數；至少把共用文案改成與實際模型一致
- [x] [news] N41 精讀缺少預印本說明時由程式補上 — 2026-W53 三語精讀都缺「預印本、未經同行審查」說明，被 gate 擋下（issue #137） — 生成後、存檔前若精讀提到 arXiv 論文卻沒有說明，程式自動在第 1 節加上固定的三語說明句；gate 仍檢查；有測試
- [x] [news] N42 解析模型 JSON 前修復公式裡的反斜線 — W53 英文「本週概念」的 `\text` 被 JSON 解成 Tab＋ext（gate 報 math_control_character） — 在 `json.loads` 之前，把公式分隔符內未跳脫的 `\t`、`\f`、`\b`、`\r`、`\n` 後接字母的情況改成雙反斜線；只動公式範圍；有測試（含 \text、\frac、\rangle、\nu）
- [x] [lab] L41 System Recovery 第 3 關說明框與標籤錯位 — 「Transport board」說明框蓋住離子阱地圖和部分節點，390 寬被裁切；System board 亮的標籤比實際步驟錯開一格（捕捉離子後亮 MOTION CONTROL）（L21 回報） — 說明框不遮地圖，390 完整顯示；每一步亮對應的子系統；有測試
- [x] [admin] A40 後台 News 內容編輯會弄壞週報與精讀（優先） — 週報與精讀的 `content` 是 JSON（weekly brief / `mrama-deep-dive-v1`），`server/src/routes/content.ts` 把整串當 HTML 消毒，連結 href 會消失；富文本編輯器也不認得這格式（N39 回報） — 這兩種條目在內容編輯頁改為唯讀並顯示「請從新聞草稿編輯」，或改用對應的結構化編輯器；伺服器對 JSON 內容不做 HTML 消毒而改做結構驗證；有測試確認存檔前後 JSON 不變
