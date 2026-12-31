# Refinement Backlog

格式：`- [ ] [區域] 標題 — 為什麼 — 完成條件`。由上往下做，一次一項。
`site-architect` 負責新增與排序；`design-refiner` 負責執行並打勾。

> 以下是初始項目，依據程式碼閱讀與 GPT brief 的公開頁觀察，**尚未截圖驗證**。
> site-architect 第一次執行時應先截圖核對，刪除不成立的項目。

- [ ] [publications] 隱藏空值與無效連結 — brief 指出 PDF 是本機 file URI、DOI/Code 為 `None` — 所有 PDF/DOI/Code 按鈕只在值為有效 https 或站內存在的檔案時顯示；加一個單元測試
- [ ] [lab] LabPage 卡片移除 `glass-card` — CLAUDE.md 規定 backdrop-blur 只能用在 navbar — 改成 `border-border bg-surface`，hover 照 Motion Budget；1440/390 截圖無視覺退化
- [ ] [news] 列表摘要不外露 Markdown 與公式原文 — brief 觀察到列表露出 Markdown — 列表摘要為純文字，最多兩行
- [ ] [global] 全站 heading 字重稽核 — CLAUDE.md 上限 500 — `grep` 不到 h1–h4 上的 `font-bold`/`font-semibold`
- [ ] [global] 行動版橫向捲動稽核 — 360/390px 常見問題 — 主要頁面在 360px 無橫向捲動
- [ ] [lab] 撰寫 Lab 學習路徑計畫（交給 site-architect） — 工具彼此不相連 — 產出 `docs/plans/<日期>-lab-learning-path.md`
