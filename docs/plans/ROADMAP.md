# Mrama 網站路線圖（2027 上半年）

建立日期：2026-12-31。還原點：git tag `snapshot/2026-12-31-original`
（`git checkout snapshot/2026-12-31-original` 即可回到改版前的原始首頁）。

## 原則

1. **保留原始首頁**：Hero、MRAMA 字標、首頁區塊順序不動，只做細節精修
   （間距節奏、字級、對比、一致性）。
2. **先修正確性，再談美感**：壞連結、重複內容、公式亂碼比任何視覺效果都更傷信譽。
3. **一次一小步**：每項改動都能獨立回滾，有前後截圖。
4. GPT 提供的 `Mrama_Claude_Brief.md` 只作參考：採用它的資料品質發現（P0），
   不採用它的首頁改版提案。

## 三條主線

### A. 正確性與信譽（優先）

- Publications：空值 / `None` / 本機 file URI 連結隱藏，不顯示壞按鈕。
- News：W32 重複條目整理成單一入口，舊網址保留可達。
- 週報公式與 Markdown 在列表摘要中不外露。
- Digest 空頁要顯示「最近一期」狀態，而不是 0 期。

### B. 視覺精修（在現有基礎上）

- 全站審一次 CLAUDE.md token 是否落實：`glass-card` 只能在 navbar 用，
  其他地方改回 `border + surface`；heading 字重 ≤ 500；圓角一致。
- 內頁（Research / Publications / News 詳細頁）的閱讀版面：720px 正文寬、
  行高、標題層級。
- 行動版：360 / 390 / 768px 無橫向捲動，觸控目標 ≥ 44px。

### C. Quantum Lab 與遊戲

現況：8 個 2D 工具（Bloch、Circuit、VQC、VQE-H₂、QUBO、Annealing、
Quantum Kernel、Barren Plateau）+ `quantum-lab.html` 3D 遊戲 + LAB01 第一人稱
+ System Recovery。問題是**它們彼此不相連**，訪客不知道從哪開始、玩完要去哪。

方向：**把 Lab 變成一條學習路徑，3D 遊戲是入口大廳。**

| 階段 | 內容 | 連結到研究 |
|---|---|---|
| 1 基礎 | Bloch：把量子位元轉到指定狀態（例如 \|+⟩、\|−i⟩） | — |
| 2 電路 | Circuit：用最少的閘做出 Bell 態，觀察量測崩塌 | — |
| 3 最佳化 | QUBO + Annealing：小規模 AED 選址題，自己調溫度排程找基態 | AED Placement 專案 |
| 4 混合 | VQE-H₂ / VQC：調參數看能量收斂，體驗 barren plateau | Hybrid Solver 專案 |
| 5 研究案例 | CGA CO₂RR QUBO 案例的簡化版 | Solutions 頁 |

- 每關有一個明確目標與「完成」判定，進度存在瀏覽器 localStorage（不需後端）。
- 每關結尾一個連結：「這個概念在我們的研究中怎麼用」→ 對應專案 / 論文。
- 簡化模型一律標示「概念練習」，不宣稱重現論文結果。
- 3D 遊戲（quantum-lab.html，約 200KB）按需載入，不拖慢首頁。

實作前由 `site-architect` 先寫詳細計畫（`docs/plans/<日期>-lab-learning-path.md`）。

## 如何執行

- 日常精修：`design-refiner`（Opus 5.5，effort xhigh）從 `BACKLOG.md` 取下一項。
- 規劃 / 難題：`site-architect`（Fable 5.1，effort xhigh）更新 backlog 與計畫。
- 營運：見 `docs/operations/OPERATIONS.md`。
