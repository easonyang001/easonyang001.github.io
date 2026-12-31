# Quantum Lab 全面改版計畫

建立日期：2026-12-31　規劃：site-architect　狀態：負責人已決定 Three.js 與大廳形式（見 `2026-12-31-owner-decisions.md`），可開工

> **2026-12-31 修訂：3D 大廳。** 負責人選擇「3D 遊戲當 `/lab` 大廳」，不採用原計畫建議的 2D 路徑圖。
> 受影響的章節標有「（2026-12-31 修訂：3D 大廳）」：3.1、3.2、5.10、6、7、8、9、10（階段 1、階段 3）、11、12。
> 其餘章節（視覺語言、八個工具的改版）不變。

本計畫取代 BACKLOG 中「[lab] 撰寫 Lab 學習路徑計畫」一項（學習路徑併入第 3 節）。
只涵蓋 `/lab` 之下的頁面；首頁、Navbar、其他內頁不在範圍內。

---

## 1. 目標

把 Lab 從「十個互不相連的工具目錄」改成「一座可以走完的實驗室」：

1. 訪客進 `/lab` 十秒內知道從哪開始、下一步去哪。
2. 每個工具有一個**一眼記得住的招牌畫面**，而且那個畫面就是物理本身。
3. 全站的效果預算集中花在這裡；其他頁面維持研究機構的安靜調性。
4. 手機、鍵盤、螢幕報讀器、沒有 WebGL、開啟減少動態的訪客都能完成每一關。

### 「酷炫但可信」在這裡的定義

一句話：**儀器，不是遊樂場。會動的東西一律是算出來的。**

| 原則 | 具體意思 |
|---|---|
| 動態只來自計算 | 每一段動畫都對應 `src/lib/` 的一個輸出（狀態向量軌跡、退火路徑、最佳化步驟）。不加純裝飾的粒子、光暈、掃光。 |
| 畫面是主角 | 視覺化佔首屏 60% 以上，控制項是儀器面板，說明文字退到側邊或下方。現況相反：1440 首屏是標題、面板與任務卡，圖在第二屏（`review/lab-redesign-annealing-1440.jpg`）。 |
| 誠實標示 | 簡化模型在畫面上直接寫明（見 1.2）。不宣稱重現論文結果。 |
| 效果有上限 | 每個工具一個招牌互動，不疊第二個。標題、標籤、徽章不做動畫。 |
| 不加聲音 | 決定：**整個 Lab 不做音效**。理由：自動播放限制、無障礙負擔、與機構調性不合，而且對理解沒有幫助。 |

### 1.2 必須在畫面上標示的模型限制（讀程式碼確認）

- `src/lib/optimization/annealing.ts`：是**古典模擬退火**（Metropolis 接受準則、一維地形），不是量子退火。頁面標題與說明不可暗示量子穿隧。
- `src/lib/qml/barrenPlateau.ts`：梯度變異數是**封閉公式**（global：`0.5^n`；local：`1/n`；深度：`exp(-0.12·depth)`）再用高斯取樣，**不是從電路算出來的**。目前頁面沒有清楚標示，這是信譽風險，見 L19 / L20。
- `src/lib/chemistry/h2data.ts`：H₂ 哈密頓量是**校準過的解析模型**（常數調到 R = 0.735 Å 時基態 −1.137 Ha），不是逐點的 STO-3G 積分表。頁面要寫「calibrated model」。
- `src/lib/quantum/circuit.ts`：模擬器上限 4 個量子位元、8 欄。

---

## 2. 現況（2026-12-31 實測）

量測方式：`review/lab-redesign-probe.mjs`（playwright chromium，1440×900 與 390×844，
deviceScaleFactor 1，reducedMotion: reduce）。其他 worker 正在平行修 Lab，數字是當下快照。

| 頁面 | 觀察 |
|---|---|
| `/lab` | 390 寬時頁高 6652px；內容是四格統計 + 目錄樹 + 三張模式卡 + 十張工具卡，同一份清單出現兩次。「Learning modes 3」是湊數的統計。 |
| 八個工具頁 | `main` 內**沒有任何一個連到其他 `/lab` 頁面的連結**——做完沒有下一步。 |
| Bloch / Circuit / VQE | 1440：header 底 137px，`h1` 頂 129px，仍被蓋住 8px；390：header 底 121，`h1` 頂 81。（Annealing / Kernel 已是 166 / 118，平行 worker 修到一半。） |
| Quantum Kernel | `main` 內 1612 個 tab 停駐點（40×40 矩陣每格一個按鈕）。 |
| 無名稱的控制項 | Bloch 3、Annealing 5、Kernel 2、VQE 2。 |
| 觸控目標 | 所有工具頁的互動元素在 390 寬時都小於 44px（Bloch 21/21、Annealing 14/14）。 |
| SVG 文字 | VQE 圖表在 390 寬時最小 8px（稽核回報其他圖有 5–6px）。 |
| Circuit 手機版 | 機率長條圖與狀態表被右緣切掉（`review/lab-redesign-circuit-390.jpg`）。 |
| System Recovery / LAB01 | 頁高 7125 / 5660px（390）；`backdrop-filter` 9–11 處；LAB01 外框用大圓角與膠囊按鈕，和全站 8px / 6px 不一致（`review/lab-redesign-lab01-1440.jpg`）。 |
| `accent-2` | 出現在 7 個檔案：`BlochCanvas.tsx`、`LabNarrative.tsx`、`DecisionBoundary.tsx`、`AnnealingPage.tsx`、`BarrenPlateauPage.tsx`、`QuantumKernelPage.tsx`、`VQEH2Page.tsx`。CLAUDE.md 只允許全站一處。 |
| Bundle（`dist/` 2026-12-31 21:37 的建置，未壓縮） | three + drei 共用 chunk 878 KB（`Html-*.js`）；`Lab01FirstPersonPage` 94 KB；`ToolPageLayout`（含 LabNarrative）51 KB；`BlochSpherePage` 45 KB；主 `index` 324 KB。 |

截圖（`review/`，已 gitignore）：`lab-redesign-lab-1440.jpg`、`lab-redesign-annealing-1440.jpg`、
`lab-redesign-circuit-390.jpg`、`lab-redesign-lab01-1440.jpg`。

值得保留的東西：`src/lib/` 的物理與測試（`bloch.test.ts`、`circuit.test.ts`、`vqe.test.ts`、
`vqc.test.ts`、`qubo.test.ts`）、`LabNarrative` 的任務 / 預測 / 結論流程與三種模式、
localStorage 進度鍵 `mrama.lab.<slug>.progress` 與事件 `mrama:lab-learning`、所有路由網址。

---

## 3. 資訊架構

### 3.1 一條主線、五站（2026-12-31 修訂：3D 大廳）

`/lab` 首頁從「目錄」改成 **3D 大廳**：訪客走進 LAB01 的離子阱實驗室，五站學習路徑標在場景裡的站點上（對應見 3.2）。
同一頁永遠同時有一份**五站路徑清單**（純 HTML，手機由上到下、桌機由左到右）：它是首次繪製的內容、
是不載入 WebGL 時的完整入口，也是鍵盤與報讀器使用者的導覽。清單每站顯示招牌畫面的靜態縮圖、一句目標、完成狀態。
3D 大廳與路徑清單讀同一份 `labPath` 與同一份進度，是同一條路徑的兩種呈現。

| 站 | 工具（依序） | 這一站的問題 | 研究連結 |
|---|---|---|---|
| 01 State | Bloch Sphere | 一個量子位元的狀態長什麼樣子？ | — |
| 02 Circuit | Circuit Playground →（挑戰）System Recovery | 閘怎麼把狀態變成糾纏與量測結果？ | — |
| 03 Optimization | QUBO Solver → Annealing Simulator | 怎麼把一個決策問題寫成能量、再找最低點？ | AED Placement |
| 04 Hybrid | VQE-H₂ → VQC → Quantum Kernel → Barren Plateau | 參數化電路怎麼訓練？什麼時候訓練不動？ | Hybrid Solver |
| 05 Research case | CGA CO₂RR QUBO 簡化版（另案，見第 11 節） | 上面這些在真實問題裡長什麼樣？ | Solutions |

規則：

- 順序是**建議不是鎖**：任何工具都能直接進入，不做解鎖機制。
- 每個工具頁尾固定一塊「下一步」：下一個工具 + 「這個概念在我們的研究中怎麼用」。
  研究連結只連到 `src/App.tsx` 實際存在的路由與 `src/data/` 實際存在的條目；找不到就不放。
- 路徑的唯一資料來源是新檔 `src/data/labPath.ts`（站、順序、上一步 / 下一步、研究連結）。
  `labTools.ts` 不動（例外：L22 移除 LAB01 的獨立條目，因為它變成大廳本身）。
- 從 `/lab` 首頁移除：四格統計、三張模式卡、重複的工具卡清單。模式切換留在工具內。
- **只在 3D 裡做得到的事不算完成**：每一站、每個工具、每個研究連結都必須能從路徑清單到達；3D 大廳不得有清單沒有的內容。

### 3.2 3D 大廳與遊戲的位置（2026-12-31 修訂：3D 大廳）

**`/lab` 的組成（由上到下）**

1. 標頭：`h1`、一句說明、檢視切換（3D 大廳／路徑清單）。
2. 大廳 Stage：首次繪製是一張靜態海報（由場景實際擷取，不是另繪的示意圖）。通過下列條件時，才在首次繪製之後載入 3D 場景取代海報。
3. 五站路徑清單：永遠在 DOM 裡，位於 Stage 下方。

**何時載入 3D（`LobbyGate`；全部成立才載入）**

- 能建立 WebGL context；
- 沒有 `prefers-reduced-motion: reduce`；
- 沒有 `navigator.connection.saveData`；
- 細指標（`pointer: fine`）且視窗寬 ≥ 768px——現有場景用 pointer lock + 鍵盤操作，`Lab01FirstPersonPage.tsx` 內找不到觸控移動的程式。手機要不要 3D 見第 11 節第 6 點；
- 訪客沒有選「路徑清單」（`localStorage` 鍵 `mrama.lab.lobby.view`；網址 `?view=path` 可強制）。

任何一項不成立：海報 + 路徑清單就是完整的大廳。不顯示錯誤畫面，也不顯示「裝置不支援」之類的警告。

**載入之後**

- 場景以靜止的總覽視角出現，鏡頭不自動移動。按下「進入實驗室」或點擊場景才進入第一人稱（pointer lock 本來就需要使用者手勢）；Esc 離開。
- 鍵盤 Tab 不會被 canvas 卡住；Stage 前有 skip link「跳到路徑清單」。
- 站點面板是 HTML，不是畫在 canvas 裡的文字：站號、這一站的問題、工具清單與完成狀態、真正的 `<a>` 連結。
- 站點標記分三種狀態：已完成／下一站／其他。用形狀 + 顏色區分，下一站用 `accent`；標記是靜態的，不脈動、不發光。

**五站在場景中的位置**（不新增幾何、不新增站點；沿用 `Lab01FirstPersonPage.tsx` 既有的五個站點 id）

| 學習站 | 場景站點 | 面板連到 | 為什麼放這裡 |
|---|---|---|---|
| 01 State | `optical` | Bloch Sphere | 雷射脈衝就是單量子位元旋轉 |
| 02 Circuit | `control`、`readout`、`qpu` | control → Circuit Playground；readout → Circuit 的量測結果；qpu → System Recovery（挑戰） | 閘序列、量測、整機除錯 |
| 03 Optimization | `console` | QUBO Solver、Annealing Simulator | 面板標示「古典計算——在這台工作站上執行，不在離子阱上」 |
| 04 Hybrid | `console` | VQE-H₂、VQC、Quantum Kernel、Barren Plateau | 混合演算法是古典最佳化器驅動量子處理器的迴圈，控制台就是那個位置 |
| 05 Research case | `console` | Solutions（另案，見第 11 節） | 同上 |

- `console` 同時是路徑總覽終端：顯示五站與目前進度。
- 最佳化工具**不對應量子硬體站點**：離子阱是閘式量子電腦，不要暗示它是退火機。
- **System Recovery**：仍是第 02 站的結業挑戰（它本來就用 `simulate()` 跑電路），接上進度與下一步。
- 舊網址 `/lab/lab01-first-person` 保留，導向 `/lab`（L22）。
- `public/quantum-lab.html`、`quantum-lab-3d.html`（舊版獨立頁）：本計畫不動，去留見第 11 節。

---

## 4. Lab 的視覺語言

### 4.1 共用實驗外殼（LabShell）

所有 2D 工具同一個骨架，訪客學一次就會用全部：

```
桌機（≥1024）                              手機（<768）
┌─────────────────────────────────────┐    ┌──────────────┐
│ 站號 · 標題 · 上一步/下一步            │    │ 站號 · 標題    │
├──────────────────────┬──────────────┤    ├──────────────┤
│                      │ 儀器面板      │    │ Stage        │
│   Stage（招牌畫面）   │ （控制項）    │    │（固定在上方） │
│   高度 ≥ 60vh        │              │    ├──────────────┤
├──────────────────────┤              │    │ 讀數列        │
│ 讀數列（mono 數字）   │              │    ├──────────────┤
├──────────────────────┴──────────────┤    │ 控制項（單欄） │
│ 任務 / 預測 / 結論（LabNarrative）     │    │ 任務          │
├─────────────────────────────────────┤    │ 下一步        │
│ 下一步 · 研究連結 · 模型限制           │    └──────────────┘
└─────────────────────────────────────┘
```

- 分隔只用 1px `border`；卡片 8px、控制項 6px；header 以外不用 `backdrop-filter`、不用陰影。
- 標題用現有的 heading token（不寫死字體；字體與 CLAUDE.md 的差異是另一個待決事項）。
- `h1` 是工具名稱，頂緣 ≥ header 底緣 + 24px（1440）/ + 16px（390），由外殼統一處理。
- 進場：Stage 一次 400ms 的「上電」——座標格線畫出、讀數出現。只此一次，之後不再有進場動畫。
- 頁面切換：不做跨路由的共享元素動畫（lazy route + Suspense 下容易閃爍，風險大於收益）。

### 4.2 資料色（解決 accent-2 問題，不新增顏色）

資料視覺化改用**現有 token** 的語意別名，放在新檔 `src/lib/viz/labPalette.ts`：

| 用途 | 色 | 來源 |
|---|---|---|
| 類別 A / 目前狀態 | `#A78BFA` | `accent-hover` |
| 類別 B / 對照 | `#FE9F6D` | `magma-4` |
| 目標 / 最佳解 | `#F8FAFC` | `text-primary` |
| 被拒絕 / 歷史 / 次要 | `#94A3B8` | `text-secondary` |
| 連續量（熱圖、機率） | magma 色階 | `src/lib/viz/magma.ts` |

類別一律**顏色 + 形狀**雙重編碼（圓 / 三角）。Lab 內 `accent2` 用量歸零；
全站唯一允許的那一處留給首頁之外的負責人指定位置，Lab 不佔用。
軸線與刻度文字用 `text-secondary`（`text-muted` 對比不足），圖內文字在 390 寬時 ≥ 11px。

### 4.3 動態規則

- 自動播放的動畫只在使用者按下 Run / 拖動控制項後開始，結束後停在最後一格。沒有無限迴圈。
- 離開視窗或分頁隱藏時停掉 `requestAnimationFrame`。
- `prefers-reduced-motion`：Stage 直接畫最終狀態；軌跡畫成靜態路徑（資訊不減）；
  Run 改為「Step」逐步前進；「上電」進場關閉。

---

## 5. 各工具改版

每個工具列出：教什麼、招牌互動、保留什麼、物理來源。**物理函式的行為不改**；
新增的函式一律純函式 + 測試。

### 5.1 Bloch Sphere（01）

- 教：狀態 = 球面上的一點；閘 = 繞某軸的旋轉；量測 = 投影到 Z 軸的機率。
- 招牌：**旋轉軌跡**。套用閘時向量沿大圓弧轉過去並留下一條漸淡的軌跡，連續幾個閘就是一條路徑；
  任務模式顯示一支半透明的「目標向量」，訪客把狀態轉到與它重合。
- 保留：`BlochCanvas.tsx` 的 R3F 場景與座標重映射、`ControlPanel.tsx` 的控制邏輯、`BLOCH_NARRATIVE`。
- 物理：`bloch.ts` 的 `gateAxisAngle`（軸與角度，已存在）、`applySingleQubitGate`、`stateToAngles`、`probabilityFromState`。
- 後備：無 WebGL 或減少動態時用 2D 正交投影（SVG），同一組資料；`SimpleBlochSphere.tsx` 目前沒有被引用，可作起點。

### 5.2 Circuit Playground（02）

- 教：電路逐欄改變振幅；H + CNOT 產生 Bell 態；量測得到的是機率分佈。
- 招牌：**相位圓盤列**（circle notation）。每個基底態一個圓：實心半徑 = |振幅|，指針 = 相位。
  拖動「檢視到第幾欄」的滑桿，圓盤連續變化——看得到干涉。這是標準表示法，不是自創圖像。
- 保留：`CircuitDiagram.tsx` 的放置邏輯、`Histogram.tsx`、範例電路、`CIRCUIT_NARRATIVE`。
- 物理：`simulator.ts` 的 `simulate`、`complex.ts` 的 `magnitude` / `phase`、`examples.ts`。
- 手機：電路圖在自己的容器內橫向捲動（頁面本身不橫捲）；狀態表改成直排卡片；長條圖縮到容器寬。

### 5.3 QUBO Solver（03a）

- 教：決策問題 = 位元串；目標 = 能量 xᵀQx；對角線是偏好、非對角線是衝突或合作。
- 招牌：**圖 ↔ 矩陣對照 + 能譜階梯**。左邊是節點圖（節點 = 變數、邊粗細 = Q_ij），點節點翻位元；
  右邊是全部 2ⁿ 個狀態依能量排成的階梯，目前狀態亮起，翻一個位元就看到它在階梯上跳動。
- 保留：三個範本（Max-Cut triangle、Portfolio selection、Sensor coverage）、矩陣編輯、CSV 匯出、`QUBO_NARRATIVE`。
- 物理：`qubo.ts` 的 `quboEnergy`、`evaluateQubo`、`enumerateBitstrings`、`greedyQubo`。
- 研究連結：Sensor coverage 範本指向 AED Placement 專案，文案寫「同一類問題的玩具版」，不寫成 AED 的實際模型。

### 5.4 Annealing Simulator（03b）——整個 Lab 的門面

- 教：高溫時接受上坡才逃得出局部最小值；降溫太快會凍在錯的谷裡。
- 招牌：**群體退火**。同一組參數、不同亂數種子的 64 個行走者同時在能量地形上跑，
  高溫時像一團雲，降溫後沉進各個谷；最後用落點直方圖直接讀出「找到全域最小值的比例」。
  這也呼應 CLAUDE.md「粒子沉降 = 退火」的構想，只是放在它真正有意義的地方。
- 保留：三種地形、溫度 / 冷卻 / 步數 / 種子控制、逐步檢視、`ANNEALING_NARRATIVE`。
- 物理：`annealing.ts` 的 `runAnnealing`（對 64 個種子各呼叫一次）、`sampleLandscape`。
  新增純函式 `runEnsemble` + `annealing.test.ts`（同種子可重現、成功率介於 0–1）。
- 繪圖：Canvas 2D。標題下方固定一行「Classical simulated annealing — a conceptual model」。

### 5.5 VQE-H₂（04a）

- 教：變分法——猜一個參數化狀態、量能量、往下走；鍵長改變，能量曲線跟著變。
- 招牌：**直接拉開分子**。畫面上兩顆原子，拖動其中一顆改變鍵長，位能曲線即時更新；
  E(θ) 曲線上一顆球沿梯度滾到最低點，旁邊顯示與精確解的差距及化學精度帶（1.6 mHa）。
- 保留：`PesChart.tsx`、`EnergyThetaChart.tsx` 的座標與資料、`VQE_NARRATIVE`。
- 物理：`h2data.ts` 的 `h2Hamiltonian`、`exact.ts` 的 `exactDiagonalize`、`vqe.ts` 的 `optimizeVQE` / `scanEnergyCurve` / `analyticEnergyAndGradient`。
- 鍵長拖動範圍沿用目前滑桿的上下限，不外推。

### 5.6 VQC（04b）

- 教：資料編碼成旋轉角、可訓練的層、用 parameter-shift 算梯度、決策邊界逐步成形。
- 招牌：**邊界顯影 + 訓練時間軸**。訓練時決策邊界熱圖一格一格浮現，損失曲線同步；
  訓練完可以拖時間軸回到任何一步，看邊界當時的樣子。
- 保留：`DecisionBoundary.tsx`、`LossCurve.tsx`、`MagmaLegend.tsx`、三組資料集、`VQC_NARRATIVE`。
- 物理：`qml/train.ts` 的 `trainStep`、`cost.ts` 的 `predict` / `datasetLoss` / `datasetAccuracy`、`gradient.ts`。
- 熱圖用 Canvas 繪製並保存每一步的權重（不是每一步的影像），回放時重算。

### 5.7 Quantum Kernel（04c）

- 教：核 = 兩個資料點在特徵空間的相似度；量子特徵映射與 RBF 給出不同的相似度結構。
- 招牌：**矩陣與散佈圖連動**。核矩陣畫成一張 Canvas 熱圖；指到一格，散佈圖上對應的兩個點亮起並連線，
  反過來點兩個點也會標出矩陣上的格子。RBF 與量子核並排。
- 保留：資料集與參數控制、alignment 讀數、`KERNEL_NARRATIVE`。
- 物理：`kernel.ts` 的 `kernelMatrix`、`rbfKernel`、`quantumKernel`、`kernelAlignment`。
- 無障礙：矩陣是**一個** tab 停駐點，方向鍵移動格子，`aria-live` 讀出「點 i、點 j、相似度」。1612 → 個位數。

### 5.8 Barren Plateau（04d）

- 教：量子位元變多、cost 是全域量測時，梯度變異數指數縮小，訓練停滯。
- 招牌：**坍縮的梯度直方圖**。拖動量子位元數，梯度分佈從寬鐘形收成 0 附近的一根針；
  旁邊對數座標的變異數曲線，local 與 global 兩條線分岔。
- 第一步（L19）：畫面明寫「Illustrative scaling model — not computed from circuits」。
- 第二步（L20）：n ≤ 4 改用模擬器實際計算（隨機初始化 + parameter-shift 取樣），
  圖上分成「computed」與「model」兩種標記。新函式要有測試；做不到就維持第一步，不硬做。
- 物理：`barrenPlateau.ts` 的 `sampleGradients` / `varianceTrend`；L19 會用到 `ansatz.ts`、`simulator.ts`。

### 5.9 System Recovery（02 挑戰）

- 不重寫（818 行，機制可用）。改：套用外殼的標頭與下一步、完成時寫入進度、
  頁面外框回到 8px / 6px、手機頁高 7125px 壓到合理長度（收合說明區塊）。
- 物理：`simulator.ts` 的 `simulate`（已使用）。

### 5.10 LAB01 第一人稱 → 3D 大廳（2026-12-31 修訂：3D 大廳）

- 場景不重畫，**搬家**：把 `Lab01FirstPersonPage.tsx`（3220 行單檔）的場景、站點資料、HUD 拆到
  `src/components/lab/lobby/`，行為不變（L26），再由 `/lab` 掛載（L27）。
- 改的只有四件事：載入方式（3.2 的 `LobbyGate`）、站點面板接上 `labPath` 與進度（L23）、
  外框與 HUD 回到 8px / 6px（L28）、執行期效能保護（L29）。
- HUD 的 `backdrop-blur` 底下是會動的 3D 畫面，維持 BACKLOG 既有建議：視為例外。
- 場景本身的視覺升級（材質、燈光、模型）不在本計畫：先把大廳接起來、量過效能，再決定要不要另寫計畫（第 11 節第 5 點）。

---

## 6. 先做的共用元件（2026-12-31 修訂：3D 大廳，新增最後四列）

全部是**新檔案**，不改現有元件，因此不會和正在平行修 Lab 的 worker 衝突，也不依賴他們的修正。

| 檔案 | 作用 |
|---|---|
| `src/data/labPath.ts` | 站、順序、上一步 / 下一步、研究連結（唯一資料來源） |
| `src/lib/lab/progress.ts`（+ test） | 讀寫 `mrama.lab.<slug>.progress`、發送 `mrama:lab-learning`；沿用現有鍵，舊進度不遺失 |
| `src/lib/viz/labPalette.ts` | 4.2 的資料色語意別名 |
| `src/components/lab/LabShell.tsx` | 4.1 的骨架：標頭、Stage 槽、面板槽、讀數列、任務槽、頁尾；處理 SEO 與 `h1` 間距 |
| `src/components/lab/LabNextStep.tsx` | 下一步 + 研究連結 + 模型限制說明 |
| `src/components/lab/stage/LabStage.tsx` | 視覺化容器：ResizeObserver、DPR 上限 2、離開視窗暫停、減少動態時畫靜態格、文字替代槽 |
| `src/components/lab/stage/useStageClock.ts` | 共用的 rAF 時鐘（播放 / 暫停 / 逐步），遵守減少動態 |
| `src/components/lab/stage/WebGLGate.tsx` | 偵測 WebGL，失敗時渲染 fallback |
| `src/components/lab/controls/LabSlider.tsx` | 有可見標籤與 `aria-valuetext` 的滑桿，觸控高度 44px |
| `src/components/lab/controls/LabSegmented.tsx` | 選項放不下時換行，不裁切；radiogroup 語意與方向鍵 |
| `src/components/lab/controls/Readout.tsx` | mono 數字讀數，`aria-live="polite"`，更新節流 |
| `src/data/labNarratives/*.ts` | 從 `LabNarrative.tsx` 搬出的八份設定（CLAUDE.md：內容放 `src/data/`） |
| `scripts/check-lab-budget.mjs` | 建置後檢查第 7 節的 bundle 預算 |
| `src/components/lab/LabPathList.tsx` | 五站路徑清單：首次繪製的內容，也是不載入 WebGL 時的完整入口 |
| `src/components/lab/lobby/*` | 由 LAB01 拆出的場景、站點資料、HUD（L26）；只能經 lazy import 進入 |
| `src/lib/lab/lobbyCapability.ts`（+ test） | 3.2 的載入條件，純函式 |
| `src/components/lab/lobby/LobbyGate.tsx`、`public/lab/lobby-poster.webp` | 海報、檢視偏好、lazy 載入與失敗後備；本身不 import three |

工具全部搬完後，`ToolPageLayout.tsx` 與 Lab 內對舊 `Segmented.tsx` 的引用才移除（L24）。

---

## 7. 效能預算（2026-12-31 修訂：3D 大廳）

基準是第 2 節的 `dist/` 數字（未壓縮）。用 `scripts/check-lab-budget.mjs` 檢查。
標「新」的數字是依現有 chunk 大小訂的目標；L06 / L27 實測後若做不到，回報實際數字再調整，不要為了過關而拆出無意義的 chunk。

| 項目 | 預算 |
|---|---|
| 主 `index` chunk | 不因 Lab 改版而增加（目前 324 KB）；Lab 程式碼不可進入主 chunk |
| Lab 共用 chunk（外殼 + 控制項 + 任務） | ≤ 70 KB（目前 `ToolPageLayout` chunk 51 KB） |
| 每個 2D 工具自己的 chunk | ≤ 60 KB |
| `/lab` 首次繪製（新） | 不請求 three、不建立 canvas；內容是 HTML 標頭 + 海報 + 路徑清單。把 three chunk 的請求擋掉，頁面仍然完整可用 |
| `/lab` 大廳外殼 chunk（`LabPage` + 路徑清單 + `LobbyGate`）（新） | ≤ 40 KB；不含 three |
| 大廳海報（新） | WebP ≤ 120 KB，有固定寬高，不造成版面位移 |
| 大廳場景 chunk（新） | ≤ 120 KB（目前 `Lab01FirstPersonPage` 94 KB） |
| three 共用 chunk（878 KB） | 只在 `/lab/bloch-sphere` 與「通過 `LobbyGate` 的 `/lab`」請求；`/lab` 上要等 `load` 事件之後的閒置時間才開始請求；不可再變大 |
| 不請求 three 的情況（新） | reduced motion、`saveData`、無 WebGL、粗指標或寬度 < 768px、`?view=path` 或已選路徑清單 |
| 3D 載入失敗或 10 秒內未完成（新） | 留在海報 + 路徑清單，不出現空白或錯誤畫面 |
| 大廳執行期（新） | DPR 上限 2；分頁隱藏或 Stage 離開視窗時停止繪製；載入後連續 3 秒平均每格超過 50ms 時先把 DPR 降到 1，仍超過就顯示一行「改用路徑清單」的提示（不自動切換） |
| 每個工具一條 lazy route | 維持現有 `lazy()`；工具之間不互相 import 頁面 |
| 互動延遲 | 拖動控制項後一格內更新；單次計算超過 16ms 的（核矩陣、熱圖、群體退火）分批或 `useDeferredValue` |
| Canvas | DPR 上限 2；離開視窗或分頁隱藏時停止繪製 |
| WebGL 不可用 | Bloch 顯示 2D 投影；`/lab` 顯示海報與路徑清單；兩者都不出現空白或錯誤畫面 |
| 減少動態 | 見 4.3；所有任務在不播放任何動畫的情況下仍可完成；`/lab` 不載入 3D |

---

## 8. 無障礙要求（2026-12-31 修訂：3D 大廳，新增第 11 項）

每個工具項目的完成條件都包含下列檢查（用 playwright `evaluate` 量，不靠目視）：

1. 一頁一個 `h1`，層級不跳；`h1` 不被 header 遮住。
2. `main` 內每個互動元素都有可存取名稱（量到 0 個無名稱）。
3. 768px 以下所有互動元素的可點範圍 ≥ 44×44px。
4. 390 與 360 寬度下頁面沒有橫向捲動；內容不被裁切。
5. 每個工具 `main` 內的 tab 停駐點 ≤ 40；格狀元件用單一停駐點 + 方向鍵。
6. 每個 Stage 有文字替代：一段隨狀態更新的摘要（例如「狀態 |+⟩，P(0) = 0.50」），報讀器可讀。
7. 圖內文字 ≥ 11px（390 寬）；可見文字對比 ≥ 4.5:1；圖形標記對背景 ≥ 3:1。
8. 類別不只靠顏色區分。
9. 所有拖曳操作都有鍵盤等效（方向鍵或數值輸入）。
10. 可見的鍵盤焦點（`accent`）；`aria-live` 更新節流，不洗版。
11. `/lab` 大廳：不載入 3D 時（停用 WebGL、reduced motion、`?view=path`）只用鍵盤就能從路徑清單到達每一個已發佈工具；
    載入 3D 時 Tab 順序不被 canvas 卡住、skip link 可用、站點面板的連結是可聚焦的 `<a>`；海報有替代文字。

---

## 9. 分階段上線（2026-12-31 修訂：3D 大廳，階段 1 與 3）

每一階段結束時網站都是可上線的狀態；每一項是一個 commit，可單獨 revert。

| 階段 | 內容 | 上線後訪客看到的差別 |
|---|---|---|
| 0 基礎 | 共用元件、路徑資料、預算腳本；Annealing 當試點套外殼 | Annealing 頁版面改變，其餘不變 |
| 1 大廳 | 先把 `/lab` 換成五站路徑清單（L08–L09，本身可上線）；同時把 LAB01 場景拆出（L26）；再掛成 3D 大廳（L27 → L23 → L28 → L29） | Lab 首頁先變短、有明確起點；之後桌機訪客看到 3D 實驗室，其他訪客看到海報與同一份清單 |
| 2 工具 | 八個工具逐一換外殼與招牌畫面（可平行） | 每完成一個就多一個新工具，新舊並存不衝突 |
| 3 遊戲 | System Recovery 接上路徑；舊 LAB01 網址導向大廳 | 遊戲成為路徑的一部分，3D 場景只剩一個入口 |
| 4 收尾 | 移除舊版面、accent-2 與無障礙總驗、預算總驗 | 無新功能，品質把關 |

新舊並存期間，舊工具仍用 `ToolPageLayout`，外觀會和新工具不同——可接受，因為每一頁各自完整。

---

## 10. BACKLOG 項目（由協調者併入 `BACKLOG.md`）

格式同 BACKLOG。未標 `[簡單]` 的交給 design-refiner。
每項的完成條件除了列出的內容外，都要通過 `npm test`、`npm run build`，且 `three` / `@react-three/*` 的 import 只能出現在 `src/components/bloch/` 與 `src/components/lab/lobby/`（L26 拆分前的 `Lab01FirstPersonPage.tsx` 除外），並且只經 lazy import 進入（CLAUDE.md，commit 62966ab）。

### 階段 0：基礎

- [ ] [lab] L01 建立路徑資料與進度模組 — 工具頁 `main` 內量到 0 個連往其他 `/lab` 頁的連結，順序資訊不存在 — 新增 `src/data/labPath.ts`（五站、順序、上下一步、只含實際存在的研究連結）與 `src/lib/lab/progress.ts` + 測試；沿用 `mrama.lab.<slug>.progress` 鍵；測試涵蓋每個已發佈工具都有站別、上下一步不成環
  - 檔案：`src/data/labPath.ts`、`src/lib/lab/progress.ts`、`src/lib/lab/progress.test.ts`（皆新檔）
- [ ] [lab][簡單] L02 建立 Lab 資料色別名 — `accent2` 在 7 個 Lab 檔案被當資料色，規範只允許全站一處 — 新增 `src/lib/viz/labPalette.ts`，匯出 4.2 表列的五個語意色，值全部取自現有 token；檔內不出現 `#D946EF`
  - 檔案：`src/lib/viz/labPalette.ts`（新檔）
- [ ] [lab] L03 把八份任務設定搬到 `src/data/labNarratives/` — `LabNarrative.tsx` 1136 行裡有 450 行是文案，違反「內容放 `src/data/`」，也讓八個工具項目會改到同一個檔案 — 每個工具一個檔；`LabNarrative.tsx` 保留同名 re-export，所以八個頁面檔不用動；`LabNarrative.test.ts` 通過；渲染文字不變
  - 檔案：`src/components/LabNarrative.tsx`、`src/data/labNarratives/*.ts`（新檔）
- [ ] [lab] L04 建立 Stage 容器與時鐘 — 各工具各自處理尺寸、動畫與減少動態，行為不一致 — 新增 `LabStage`、`useStageClock`、`WebGLGate`；單元測試涵蓋時鐘的播放 / 暫停 / 逐步與減少動態下不啟動 rAF
  - 檔案：`src/components/lab/stage/*`（新檔）
- [ ] [lab] L05 建立 Lab 控制元件 — 滑桿與分段選擇在手機被裁切、觸控高度不足、多處沒有可存取名稱 — 新增 `LabSlider`、`LabSegmented`、`Readout`；320px 寬容器內選項換行不裁切；每個元件高度 ≥ 44px；都有可存取名稱與鍵盤操作（測試或 `evaluate` 驗證）
  - 檔案：`src/components/lab/controls/*`（新檔）
- [ ] [lab][簡單] L06 加入 bundle 預算檢查腳本 — 第 7 節的預算需要可重複的檢查方式 — `node scripts/check-lab-budget.mjs` 在 `npm run build` 後列出主 chunk、three chunk、大廳外殼與場景 chunk、各 Lab chunk 大小，超出第 7 節預算時以非零碼結束；尚不存在的 chunk 略過不算失敗；目前的建置能通過
  - 檔案：`scripts/check-lab-budget.mjs`（新檔）
- [ ] [lab] L07 建立 LabShell 並以 Annealing 試點 — 首屏被標題與任務卡佔滿，圖在第二屏；`h1` 在部分工具頁被 header 蓋住 8px — 新增 `LabShell`、`LabNextStep`；Annealing 改用外殼（視覺化內容暫不改）；1440 首屏看得到能量地形；`h1` 頂緣 ≥ header 底緣 + 24（1440）/ + 16（390）；頁尾有下一步連結；第 8 節 1–4 項通過
  - 檔案：`src/components/lab/LabShell.tsx`、`src/components/lab/LabNextStep.tsx`（新檔）、`src/pages/lab/AnnealingPage.tsx`
  - 依賴：L01、L04、L05

平行：L01、L02、L03、L04、L05、L06 互不共用檔案，可同時進行。L07 最後。

### 階段 1：大廳（2026-12-31 修訂：3D 大廳）

- [ ] [lab] L08 `/lab` 改成五站路徑清單（不靠 WebGL 的完整入口） — 390 寬時頁高 6652px，同一份清單出現兩次，「Learning modes 3」是湊數統計；3D 大廳也需要一個不含 WebGL 的首次繪製與後備 — 新增 `LabPathList`，依 `labPath` 渲染五站；移除四格統計、三張模式卡、重複的工具卡；第一個未完成的工具有明顯的「從這裡開始 / 繼續」；390 寬頁高 ≤ 3200px；所有連結觸控高度 ≥ 44px；只用鍵盤可到達每個已發佈工具；`/lab` 不請求 three chunk（此時 3D 尚未掛上，LAB01 暫時是清單頂端的獨立連結）
  - 檔案：`src/components/lab/LabPathList.tsx`（新檔）、`src/pages/lab/LabPage.tsx`
  - 依賴：L01
- [ ] [lab] L09 路徑清單每站加上招牌畫面縮圖 — 純文字的清單看不出每個工具是什麼 — 每個工具一張靜態 SVG 縮圖（單色線稿 + `accent`），不動、不用 Canvas、`aria-hidden`；`/lab` 不請求 three chunk
  - 檔案：`src/components/lab/StationGlyph.tsx`（新檔）、`src/components/lab/LabPathList.tsx`
  - 依賴：L08
- [ ] [lab] L26 把 LAB01 場景拆到 `src/components/lab/lobby/`（行為不變） — 3220 行單檔，場景、站點資料、HUD 與頁面外框綁在一起，`/lab` 無法重用 — 場景、站點資料、HUD 各自成檔；頁面檔只剩外框與掛載（≤ 300 行）；`/lab/lab01-first-person` 的行為與拆分前相同（五個站點都能互動、pointer lock 進出正常）；建置後 three chunk 沒有變大；純搬移，不改視覺
  - 檔案：`src/pages/lab/Lab01FirstPersonPage.tsx`、`src/components/lab/lobby/*`（新檔）
  - 無依賴，可與階段 0 平行
- [ ] [lab] L27 `/lab` 掛上 3D 大廳（LobbyGate + 海報） — 負責人決定 3D 遊戲當大廳；但 878 KB 的 three 不能擋住首次繪製，也不能丟給沒有 WebGL、開啟減少動態或用手機的訪客 — 新增純函式 `lobbyCapability`（測試涵蓋 3.2 的五個條件）與 `LobbyGate`；首次繪製是海報 + 路徑清單；通過條件時在 `load` 後的閒置時間 lazy 載入 L26 的場景；檢視切換寫入 `mrama.lab.lobby.view`，`?view=path` 強制清單；playwright 驗證三件事：(1) 預設桌機 context 會請求 three chunk，且在 `load` 之後；(2) reducedMotion、停用 WebGL、390 寬觸控、`?view=path` 四種 context 都不請求 three，路徑清單可用；(3) 擋掉 three chunk 的請求時頁面沒有錯誤畫面。海報是場景實際擷取的 WebP ≤ 120 KB
  - 檔案：`src/lib/lab/lobbyCapability.ts`、`lobbyCapability.test.ts`、`src/components/lab/lobby/LobbyGate.tsx`、`public/lab/lobby-poster.webp`（皆新檔）、`src/pages/lab/LabPage.tsx`
  - 依賴：L04（`WebGLGate`）、L09（同一個頁面檔）、L26
- [ ] [lab] L23 大廳站點面板接上五站路徑與進度 — 3D 實驗室和 2D 工具是兩個世界；負責人要求五站學習路徑整合進 3D 大廳 — 站點面板依 3.2 的對應表從 `labPath` 取資料（場景內不寫死工具清單）；面板是 HTML，含站號、問題、工具連結與完成狀態；`console` 顯示五站總覽；03 站面板有「古典計算」標示；站點標記分已完成／下一站／其他（形狀 + 顏色，靜態）；面板連結可用鍵盤到達；測試涵蓋「每個已發佈工具都能從某個站點面板到達」
  - 檔案：`src/components/lab/lobby/*`
  - 依賴：L01、L27
- [ ] [lab] L28 大廳外框與 HUD 對齊全站規範 — LAB01 外框是 `rounded-[28px]`、膠囊按鈕、`h-[78vh] min-h-[760px]`（矮螢幕會超出視窗） — 外框 8px、按鈕 6px；1440×900 下整個 Stage 在首屏內且不被 header 遮住；HUD 以外沒有 `backdrop-filter`；HUD 文字對比 ≥ 4.5:1
  - 檔案：`src/components/lab/lobby/*`
  - 依賴：L23（同檔案）
- [ ] [lab] L29 大廳執行期效能保護 — 場景持續繪製，沒有 DPR 上限與暫停條件，低階裝置會卡 — DPR 上限 2；分頁隱藏或 Stage 離開視窗時停止繪製；連續 3 秒平均每格 > 50ms 時 DPR 降為 1，仍超過就顯示「改用路徑清單」提示；判斷邏輯是純函式並有測試
  - 檔案：`src/components/lab/lobby/*`
  - 依賴：L28（同檔案）

序列：L08 → L09 → L27 → L23 → L28 → L29（共用 `LabPage.tsx` 或 `lobby/*`）。L26 可與階段 0 及 L08、L09 平行。
L09 做完時 `/lab` 已經是完整可上線的首頁；之後每一步都只是往上加。

### 階段 2：工具（L10–L19 之間除註明者外可平行）

- [ ] [lab] L10 Annealing：群體退火畫面 — 目前只有單一路徑，看不出「成功率」這個核心概念 — `annealing.ts` 新增純函式 `runEnsemble` 與 `annealing.test.ts`；Stage 用 Canvas 畫 64 個行走者與落點直方圖；讀數列顯示找到全域最小值的比例；標題下有「Classical simulated annealing」標示；減少動態下直接顯示終態；檔內無 `accent2`；第 8 節全部通過
  - 檔案：`src/lib/optimization/annealing.ts`、`annealing.test.ts`（新）、`src/components/lab/annealing/*`（新）、`src/pages/lab/AnnealingPage.tsx`
  - 依賴：L07（同一個頁面檔，必須在它之後）
- [ ] [lab] L11 Bloch：套外殼 + 旋轉軌跡與目標向量 — 閘是瞬間跳過去的，看不出「閘 = 旋轉」；3 個控制項沒有名稱 — 套用閘時沿 `gateAxisAngle` 的軸轉動並留下軌跡；任務模式有目標向量；Reset 清除軌跡；`bloch.test.ts` 通過；無 `accent2`；第 8 節 1–5、8–10 項通過
  - 檔案：`src/pages/lab/BlochSpherePage.tsx`、`src/components/bloch/*`
- [ ] [lab] L12 Bloch：無 WebGL 與減少動態的 2D 後備 + 文字替代 — 3D 畫面對報讀器是空的，WebGL 失敗時整頁沒有內容 — 經 `WebGLGate` 降級到 SVG 正交投影，資料相同；Stage 有隨狀態更新的文字摘要；停用 WebGL 的 playwright context 下頁面可完成第一個任務
  - 檔案：`src/components/bloch/*`、`src/pages/lab/BlochSpherePage.tsx`
  - 依賴：L11（同檔案）
- [ ] [lab] L13 Circuit：套外殼 + 手機版排版 — 390 寬時長條圖與狀態表被右緣切掉，25 個觸控目標過小 — 電路圖在自己的容器內橫捲；狀態表在 768 以下改直排卡片；390 與 360 無頁面橫捲、無裁切；`circuit.test.ts` 通過；第 8 節 1–5 項通過
  - 檔案：`src/pages/lab/CircuitPage.tsx`、`src/components/circuit/*`
- [ ] [lab] L14 Circuit：相位圓盤列 — 表格裡的複數看不出相位與干涉 — 新增 `PhaseDiscs`：每個基底態一個圓（半徑 = |振幅|、指針 = 相位），隨「檢視欄」滑桿更新；Bell 範例在最後一欄顯示兩個等大的圓；每個圓有文字替代；16 個狀態在 390 寬排得下
  - 檔案：`src/components/circuit/PhaseDiscs.tsx`（新）、`src/pages/lab/CircuitPage.tsx`
  - 依賴：L13（同檔案）
- [ ] [lab] L15 QUBO：圖與矩陣對照 + 能譜階梯 — 矩陣數字和「決策」之間沒有視覺連結 — Stage 左側節點圖（點節點翻位元，鍵盤可操作）、右側 2ⁿ 狀態能譜階梯並標出目前狀態與最低能量；能量讀數與 `quboEnergy` 一致；CSV 匯出仍可用；`qubo.test.ts` 通過；第 8 節全部通過
  - 檔案：`src/pages/lab/QuboPage.tsx`、`src/components/lab/qubo/*`（新）
- [ ] [lab] L16 VQE-H₂：拖曳鍵長 + 最佳化滾球 — 2 個控制項沒有名稱，圖內文字在 390 寬只有 8px，且頁面未標示哈密頓量是校準模型 — 可拖曳（與方向鍵）的雙原子圖控制鍵長；E(θ) 上的球依 `optimizeVQE` 的步驟移動；顯示與 `exactDiagonalize` 的差距及 1.6 mHa 帶；標示「calibrated model」；圖內文字 ≥ 11px；無 `accent2`；`vqe.test.ts` 通過
  - 檔案：`src/pages/lab/VQEH2Page.tsx`、`src/components/chemistry/*`
- [ ] [lab] L17 VQC：邊界顯影 + 訓練時間軸 — 訓練過程只看得到最後結果 — 訓練時熱圖逐步更新；結束後時間軸可回放任一步（保存權重、重算畫面）；兩個類別以顏色 + 形狀區分；`DecisionBoundary.tsx` 無 `accent2`；`vqc.test.ts` 通過；第 8 節全部通過
  - 檔案：`src/pages/lab/VQCPage.tsx`、`src/components/qml/*`
- [ ] [lab] L18 Kernel：Canvas 矩陣 + 與散佈圖連動 — `main` 內 1612 個 tab 停駐點，鍵盤使用者無法通過這一頁 — 矩陣改為單一 Canvas、單一停駐點 + 方向鍵 + `aria-live`；指到格子時散佈圖標出對應兩點；RBF 與量子核並排；`main` 內停駐點 ≤ 40；無 `accent2`
  - 檔案：`src/pages/lab/QuantumKernelPage.tsx`、`src/components/lab/kernel/*`（新）
- [ ] [lab] L19 Barren Plateau：標示模型 + 坍縮直方圖 — 梯度是公式加高斯取樣，頁面沒有說明，容易被當成模擬結果 — Stage 顯示梯度直方圖與對數座標變異數曲線（local / global）；畫面上固定顯示「Illustrative scaling model — not computed from circuits」；無 `accent2`；第 8 節全部通過
  - 檔案：`src/pages/lab/BarrenPlateauPage.tsx`
- [ ] [lab] L20 Barren Plateau：n ≤ 4 改用實際電路計算 — 讓至少一部分資料點是真的算出來的 — `barrenPlateau.ts` 新增以模擬器 + parameter-shift 取樣的純函式與測試（固定種子可重現、變異數隨 n 下降）；圖上「computed」與「model」用不同標記；若無法在 16ms 分批預算內完成則回報並維持 L19，不強行上線
  - 檔案：`src/lib/qml/barrenPlateau.ts`、`barrenPlateau.test.ts`（新）、`src/pages/lab/BarrenPlateauPage.tsx`
  - 依賴：L19（同檔案）

平行分組（組內序列、組間可同時）：
`L10` ｜ `L11 → L12` ｜ `L13 → L14` ｜ `L15` ｜ `L16` ｜ `L17` ｜ `L18` ｜ `L19 → L20`。
全部依賴階段 0 完成。建議先單獨做完 L10，確認外殼與招牌畫面的方向對了，再放開其他七組。

### 階段 3：遊戲（2026-12-31 修訂：3D 大廳）

- [ ] [lab] L21 System Recovery 接上路徑 — 遊戲完成後沒有記錄也沒有下一步，390 寬頁高 7125px — 套用外殼標頭與 `LabNextStep`；通關時經 `progress.ts` 寫入完成；說明區塊可收合，390 寬頁高 ≤ 4000px；外框圓角 8px / 6px
  - 檔案：`src/pages/lab/SystemRecoveryPage.tsx`
  - 依賴：L01、L07
- [ ] [lab] L22 舊 LAB01 網址導向大廳 — 大廳就是 LAB01 的場景，留兩個入口等於維護兩份頁面 — `/lab/lab01-first-person` 以 `<Navigate replace>` 導向 `/lab`；`src/` 內除了這條路由以外 grep 不到 `lab01-first-person`；`Lab01FirstPersonPage.tsx` 已刪除（場景在 `lobby/`）；prerender 與 sitemap 的路由清單同步
  - 檔案：`src/App.tsx`、`src/data/labTools.ts`、`src/pages/lab/LabPage.tsx`、`src/pages/lab/Lab01FirstPersonPage.tsx`
  - 依賴：L29（大廳完成後才收掉舊入口）

L21 可與大廳鏈及階段 2 平行（檔案不重疊）。原 L23（LAB01 站點連回工具）已改寫並移到階段 1。

### 階段 4：收尾

- [ ] [lab][簡單] L24 移除舊的工具版面 — 八個工具都搬到 LabShell 後 `ToolPageLayout` 沒有使用者 — `grep -r ToolPageLayout src` 無結果並刪除該檔；`src/pages/lab/` 內不再 import `Segmented.tsx`；建置通過
  - 檔案：`src/components/ToolPageLayout.tsx`
- [ ] [lab] L25 Lab 總驗：accent-2、無障礙、預算 — 逐項完成不代表整體一致 — 在 1440 / 390 / 360 對所有 Lab 頁面跑第 8 節全部檢查（含第 11 項：`/lab` 在載入 3D 與不載入 3D 兩種情況）並把結果貼在 commit 訊息；`grep -ri accent2 src/pages/lab src/components/lab src/components/bloch src/components/circuit src/components/qml src/components/chemistry` 無結果；`check-lab-budget.mjs` 通過；發現的殘留問題另開 BACKLOG 項目，不在本項硬修

合計 29 項、5 個階段（2026-12-31 修訂：新增 L26–L29；L08、L09、L22、L23 改寫）。

---

## 11. 需要負責人決定（2026-12-31 修訂：3D 大廳）

已決定（`docs/plans/2026-12-31-owner-decisions.md`）：

1. **Three.js**：只允許在 `/lab` 的 3D 頁面使用，必須 lazy load、不可進主 bundle（已寫入 CLAUDE.md，commit 62966ab）。
2. **大廳**：3D 遊戲當大廳，五站路徑整合進去，並保留不載入 WebGL 的入口。本計畫已依此修訂。

仍待決定：

3. **第 05 站（CGA CO₂RR 簡化案例）要不要做**。需要您確認哪些資料可以公開簡化；確認後另寫計畫。目前第 05 站只放連到 Solutions 的連結。
4. **舊版 `quantum-lab.html` / `quantum-lab-3d.html`**：首頁與 Navbar 還連著。保留、移到 Lab 的 archive 區，或下架？
5. **LAB01 場景的視覺升級**（材質、燈光、模型）。拆檔已納入 L26；視覺升級等大廳上線、量過效能後再決定要不要另寫計畫。
6. **（新）手機與觸控裝置要不要 3D 大廳**。現有場景沒有觸控移動的操作，所以本計畫讓手機看到海報 + 路徑清單。
   要讓手機也進 3D，需要另案設計觸控操作並重新量效能。在您決定之前維持本計畫的做法。
7. **（新）桌機是自動載入 3D，還是按一下才載入**。本計畫採自動載入（符合「3D 當大廳」）；代價是通過條件的桌機訪客第一次進 `/lab` 會多下載約 1 MB（之後有快取）。若要改成按一下才載入，只需改 L27 的一個條件。

---

## 12. 風險與回滾（2026-12-31 修訂：3D 大廳，新增三列風險與一條回滾）

| 風險 | 對策 |
|---|---|
| 平行 worker 正在改同一批 Lab 頁面 | 階段 0 全是新檔案；階段 2 每個工具項目整頁接手自己的檔案。開工前先 rebase 到最新 main；衝突時以新版為準，因為新外殼已涵蓋那些修正（`h1` 間距、觸控高度、可存取名稱、裁切）。 |
| 招牌畫面做過頭，變成 demo reel | 每個工具只有一個招牌互動；先單獨完成 L10 給負責人看過再放開其他工具。 |
| 視覺化誤導物理 | 動畫只吃 `src/lib/` 的輸出；新函式必附測試；1.2 的模型限制必須出現在畫面上。 |
| 新舊工具並存期間外觀不一致 | 可接受；階段 2 排程盡量集中在短時間內完成。 |
| Canvas 內容對報讀器不可見 | `LabStage` 強制要求文字替代槽，沒填就在開發模式警告。 |
| localStorage 進度遺失 | `progress.ts` 沿用現有鍵與資料格式，L01 的測試涵蓋讀取舊格式。 |
| bundle 變大 | L06 的腳本列為每項的完成條件。 |
| 低階手機效能 | 行走者數量、熱圖解析度依容器寬度縮減；DPR 上限 2。 |
| 3D 大廳拖慢 `/lab` | 首次繪製不含 WebGL；three 在 `load` 之後才請求；`LobbyGate` 擋掉不適合的裝置；L06 的腳本與 L27 的網路檢查把關。 |
| 拆分 3220 行單檔時行為退化 | L26 純搬移、不改視覺；舊路由在 L22 之前一直保留，可以直接對照。 |
| 3D 大廳與路徑清單內容分岔 | 兩者都只讀 `labPath` 與 `progress.ts`；L23 的測試檢查每個已發佈工具都能從站點面板到達。 |

回滾：

- 每個項目一個 commit，`git revert <sha>` 即可單獨退回；工具之間沒有相依（階段 0 除外）。
- 路由網址、localStorage 鍵、`src/lib/` 既有函式簽名全程不變，所以退回任何一項都不會壞掉其他頁面。
- 階段 0 的新檔在沒有使用者時是 dead code（會被 tree-shake），退回試點（L07）後留著也無害。
- 3D 大廳：revert L27 就回到純路徑清單的 `/lab`（L09 完成時的狀態），那本身是完整可上線的 Lab 首頁；L26 的拆檔可以留著。
- 整體還原點：git tag `snapshot/2026-12-31-original`。
