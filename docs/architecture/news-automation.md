# Weekly Quantum News 自動發布

`weekly_news.yml` 每週產生量子週報；通過檢查的週報自動上線，沒通過的留草稿
給人審核。本文件描述 repo 內現有的程式。設計理由見
`docs/plans/2026-12-31-news-automation.md`，負責人決定見
`docs/plans/2026-12-31-owner-decisions.md`。

## 1. 管線

```
weekly_news.yml（排程 + 手動觸發）
  → scripts/generate_news.py          產生草稿，寫入 Supabase news_drafts
  → scripts/processing/publish_gate.py  決定性檢查：pass / hold
      ├─ pass 且 NEWS_AUTOPUBLISH = true
      │     → server/scripts/publish-news.ts → PR → workflow 合併 → deploy
      └─ 其他情況
            → 草稿維持 draft，開 issue → 人到 /admin 核准
```

人工合併的例外只限 News（通過檢查的週報，以及後台核准的 News PR），條款寫在
`docs/architecture/admin.md`。

arXiv Digest 是另一條獨立的管線，PR 也會自動合併，見第 9 節。

## 2. 產生草稿（`scripts/generate_news.py`）

```bash
python scripts/generate_news.py             # 正常執行
python scripts/generate_news.py --dry-run   # 只抓取與評分，不呼叫 OpenAI、Supabase
python scripts/generate_news.py --force     # 同週已有草稿時仍再產生一份
```

1. 該 ISO 週已有草稿就跳過（`--force` 除外）。
2. 來源：arXiv quant-ph 過去 7 天（`scripts/sources/arxiv.py`）、
   Google News RSS（`scripts/sources/google_news.py`）。
3. 關鍵字評分（`scripts/processing/score.py`）、去重
   （`dedup.py`，帳本是 `news_seen_items`）、取前幾名（`filter.py`）。
   內容不足時正常結束、不產生草稿。
4. 先產生英文版（`gpt-4o-mini`），再翻成 `zh-TW`、`fr`
   （`scripts/generation/translator.py`），三語言內容一致。
5. 附加步驟（失敗不中斷）：首選論文的全文分析與精讀講解
   （`scripts/research/`、`teacher.py`）、Concept of the Week（`concept.py`）、
   各語言的 critic 報告（`critic.py`，存入 `qa_report`）。
6. 寫入 `news_drafts`（`status = draft`），成功後才標記已見項目。
   在 Actions 中輸出 `draft_created`、`draft_id`、`week_label`。

失敗時印出遮蔽過密鑰的 traceback，並指出失敗的階段。

### 內容格式

`news_drafts.content_md` 是 JSON（`scripts/generation/brief.py`）：

```
format: "mrama-weekly-brief-v1"
contentType: "markdown"
translations: { zh-TW, en, fr } 各含
  title            ≤ 200 字
  summary          ≤ 500 字，純文字
  deepDiveSummary  ≤ 300 字，純文字（「論文精讀」條目的導言）
  questionTitle    選用，問句，純文字，≤ 60 字（zh-TW ≤ 36）；首頁研討問題的標題
  sections: weeklyNews, selectedPapers, literatureDeepDive
  conceptOfTheWeek 選用
```

公式寫成 `$…$` / `$$…$$`，金額寫 `USD 5 million`
（`scripts/generation/style_rules.py`）。

存檔前有兩項程式修復，gate 仍照常檢查：

- 解析模型 JSON 前，補上公式內沒跳脫的反斜線（`scripts/generation/tex.py`）
- 當週有 arXiv 論文、精讀卻完全沒有預印本說明時，在第 1 節開頭加上固定句
  （`scripts/generation/disclaimer.py`）

## 3. 檢查與發布

### 3.1 決定性檢查（`scripts/processing/publish_gate.py`）

不呼叫模型、不連網路。缺資料或讀不懂一律 hold。

```bash
python -m scripts.processing.publish_gate draft.json --published-weeks weeks.json
```

`draft.json` 是一列 `news_drafts`；`weeks.json` 是已發布的週次。
exit 0 = pass、2 = hold、1 = 檢查本身無法執行（workflow 不得當成 pass）。
沒給 `--published-weeks` 時，該規則列在報告的 `skipped`，自動發布必須給。

以下任一情況就 hold：

- 週次格式錯誤，或該週已發布過
- 來源清單空白或網址無效；內容不是有效的週報格式
- 缺語言版本、欄位缺漏或超長；`summary`／`deepDiveSummary`／`questionTitle` 不是純文字或含連結；
  `questionTitle` 存在但不是問句
- 連結、DOI、arXiv 編號不在本週來源中
- arXiv 論文缺「預印本、未經同行審查」說明
- 公式分隔符不成對，或公式內有控制字元（反斜線沒跳脫）
- 出現 `[SAMPLE]`
- `zh-TW` 或 `en` 的 critic 報告不存在、`status` 不是 `pass`、
  或 `unsupported_claims` 不是空清單

### 3.2 發布腳本（`server/scripts/publish-news.ts`）

在 Actions 內執行，不經過 Render、不使用後端的 PAT。把草稿轉成 HTML、
寫入 `content_news`、由資料庫重新產生 `src/data/news.ts`。它**不**做
commit／PR，也**不**檢查 gate 與 `NEWS_AUTOPUBLISH`。用法、拒絕發布的條件
（會少掉既有 slug、同週已發布等）見 `server/README.md` 的
「Publish a weekly draft」。

轉換規則與後台核准共用（`server/src/newsEntries.ts`、
`server/src/weeklyBrief.ts`）：一份草稿產生週報與「論文精讀」兩個條目；
兩者的 `content` 都是含三種語言的 JSON（精讀的格式是 `mrama-deep-dive-v1`，
前端由 `src/lib/news/deepDiveDocument.ts` 讀取；較早發布的精讀是單一中文 HTML，仍然有效）；
TeX 先以佔位符保護再交給 `marked`，消毒前放回。`questionTitle` 留在週報條目的
`content` JSON（不需要新的資料庫欄位），首頁由同一份草稿的週報條目讀取。

### 3.3 Workflow（`.github/workflows/weekly_news.yml`，名稱 `weekly-quantum-news`）

**觸發**

- 排程：每週一 01:17 UTC（台灣時間 09:17）。
- 手動（`workflow_dispatch`）輸入：

| 輸入 | 預設 | 作用 |
|---|---|---|
| `publish` | `auto` | `auto`：檢查全過才發布；`draft-only`：不發布 |
| `draft_id` | 空 | 不產生新草稿，改處理這一份（用於接續失敗的發布）；不可與 `dry_run`、`force` 併用 |
| `dry_run` | `false` | 只抓取與評分，不呼叫 OpenAI、Supabase，不產生草稿 |
| `force` | `false` | 同週已有草稿仍再產生一份；永遠不自動發布 |

同時間只跑一個（concurrency group `weekly-news`，不取消執行中的）。

**Jobs**（預設沒有任何權限，各 job 只開自己需要的）

| job | 執行條件（`if:`） | 內容 | 權限 |
|---|---|---|---|
| `generate` | 一律執行 | 產生草稿（或採用 `draft_id`），以 `python -m scripts.check_draft` 跑 gate；輸出 `draft_id`、`week_label`、`gate`、`gate_reasons` | `contents: read` |
| `publish` | `needs.generate.outputs.gate == 'pass'`、`vars.NEWS_AUTOPUBLISH == 'true'`、`!inputs.force`、`inputs.publish != 'draft-only'`、`github.ref == 'refs/heads/main'` 全部成立 | 見下方 | `contents`、`pull-requests`: write |
| `deploy` | `needs: publish`（沒有另寫 `if:`，`publish` 成功才跑） | `gh workflow run deploy.yml --ref main` 並等它結束（`GITHUB_TOKEN` 的合併不會自己觸發部署）；被更新的部署取代（cancelled）只給警告 | `actions: write` |
| `hold` | `!cancelled()`、`generate` 成功、`draft_id` 非空、`publish` 被跳過 | `scripts/news_issue.py review` | `contents: read`、`issues: write` |
| `notify-failure` | `!cancelled()`，且 `generate`、`publish`、`deploy`、`hold` 任一為 failure 或 cancelled | `scripts/news_issue.py failure` | `contents`、`actions`、`checks`: read，`issues: write` |

沒有產生草稿時（dry run、內容不足、本週已有草稿），不跑 gate，也不發布、不開
`news-review` issue。

`publish` 依序：checkout 最新的 `main` → `npm run publish-news`（不寫資料庫）→
`npm run build` → `npm run publish-news -- --apply`（寫入資料庫，產生的
`news.ts` 必須與剛才 build 的相同）→ 分支 `news/publish-<週次>`，只 commit
`src/data/news.ts` → 開 PR → `gh pr merge --squash`。

**Issue**（每週各一個，open 中的同標題 issue 只追加留言）

- `news-review`：「週報草稿待審核：<週次>」，含未發布原因、草稿 id、gate 結果、
  `/admin` 審核連結。
- `news-automation-failure`：「每週週報自動化失敗：<週次>」，含失敗的 job、步驟、
  `::error::` 訊息。人手動取消的執行不通報；job 超時會通報。

**repo 必要設定**

- Settings → Actions → General：開啟「Allow GitHub Actions to create and approve
  pull requests」。
- `main` 的分支規則不得要求他人核准，也不得有 required status checks，否則自動
  合併會失敗。
- 允許 squash merge。

## 4. 人工審核（被擋下的週）

1. 到 `/admin` 開草稿，看 critic 報告，修改標題或內容。
2. 按核准（`PATCH /api/news/drafts/:id/approve`）：後端寫入 `content_news`
   並開 `content/news-*` PR，草稿變成 `approved`（發布中）。核准會移除既有條目時回
   409，不寫入任何資料。PR 合併後草稿才變成 `published`，見 [admin.md](admin.md)。
3. `news_pr_automerge.yml` 檢查並合併該 PR，觸發部署（見下）。沒有自動合併時，
   PR 上會有留言說明原因，由人到 GitHub 處理。
4. 關閉該週的 `news-review` issue。

人工核准不會跑 `publish_gate.py`，審核者自行負責上述規則。

### 後台 PR 自動合併（`.github/workflows/news_pr_automerge.yml`）

後台的核准就是人工把關，所以 PR 不必再到 GitHub 按一次。在 `/admin` 的 News
內容按發布所開的 PR 也適用。與 `NEWS_AUTOPUBLISH` 無關；要暫停就在 GitHub →
Actions 停用 `news-pr-automerge`。

以下全部成立才合併（squash），否則 PR 保持開啟：

- 分支是同一個 repo 的 `content/news-<數字>`，不是 fork 或 draft
- PR 作者是 repo 擁有者（後端 PAT 的帳號；PAT 改用其他帳號時要一併修改）
- 只修改 `src/data/news.ts`，且沒有少掉 `main` 既有的條目
- 合併後的內容通過 `npm ci`、`npm run build`
- 檢查期間 `main` 的 `news.ts` 與該 PR 都沒有再變更

另有較新的後台 News PR 開啟時，只合併最新的那個；較舊的 PR 若變更都已上線，
會自動關閉。

觸發用 `pull_request`，不用 `pull_request_target`：build 會執行 PR 裡的程式碼，
只在唯讀權限的 `check` job 進行；有寫入權限的 `merge` job 不 checkout PR，只看
GitHub API。

限制：一開啟就與 `main` 衝突的 PR，GitHub 不會執行這個 workflow，也不會有留言；
workflow 上線前已開啟的 PR 也不會被處理。兩者都由人處理。

## 5. 網站端顯示

`src/pages/NewsDetailPage.tsx` 提供語言切換。公式由
`src/lib/news/renderMath.ts` 在 HTML 消毒**之後**以 KaTeX 排版，只有含公式的
頁面才載入。它與 `server/src/weeklyBrief.ts`、`publish_gate.py` 使用相同的
分隔符規則，修改時三處一起改。

## 6. 設定名稱（只列名稱，不記錄值）

| 名稱 | 種類 | 用途 |
|---|---|---|
| `SUPABASE_URL` | Actions secret | 產生、發布 |
| `SUPABASE_SERVICE_ROLE_KEY` | Actions secret | 產生、發布 |
| `OPENAI_API_KEY` | Actions secret | 產生 |
| `VITE_API_BASE_URL`、`VITE_SUPABASE_ANON_KEY` | Actions secret | 網站 build |
| `GITHUB_TOKEN` | Actions 內建 | 開 PR、合併、觸發部署、開 issue |
| `NEWS_AUTOPUBLISH` | repository variable | 只有 `true` 才自動發布 |
| `NEWS_ADMIN_URL` | repository variable（選用） | review issue 的後台網址，沒設定用 `https://mrama.org/admin` |
| `NEWS_DRAFT_ID` | 步驟環境變數 | 發布腳本要處理的草稿 |

`NEWS_AUTOPUBLISH` 在以下完成前不要設為 `true`：查明排程失敗原因（N01）、
現有 News 已匯入資料庫（`npm run import-content:apply`，之後
`npm run diff-content` 無差異）、workflow 進 `main` 並以 dry run 試過。

## 7. 暫停與回滾

**暫停**

- 只停自動上線、仍產生草稿：`NEWS_AUTOPUBLISH` 改為 `false`。
- 單次不發布：手動觸發時選 `publish = draft-only`。
- 整個停掉：GitHub → Actions → `weekly-quantum-news` → Disable workflow。

**失敗後接續**

先看 `news-automation-failure` issue 或執行紀錄，排除原因，再依情況處理：

- `publish` 失敗（週報還沒進 `main` 的 `news.ts`）：在 `main` 上手動執行
  workflow，填 `draft_id`。重跑是安全的：已寫入資料庫的部分會接著完成，
  殘留的分支與 PR 會沿用。
- `deploy` 失敗（週報已合併）：用該次執行的「Re-run failed jobs」，只會重跑
  部署。`news.ts` 已含該週時不要重跑 `publish`，也不要用 `draft_id` 重新執行
  （gate 會因該週已發布而 hold）。
- `generate` 失敗且沒有草稿：直接重新手動執行。已有草稿時填 `draft_id`
  （不填會因本週已有草稿而跳過）。

**撤掉某一期**（兩步都要做）

1. 在該期的 PR 按 Revert 並由人合併（會觸發部署）。
2. 到 `/admin` 的 News 內容把該期的兩個條目（週報、論文精讀）封存。
   否則下次由 `content_news` 重新產生 `news.ts` 時它們會回來。

只做第 2 步不會改網站；只做第 2 步之後的下一次發布，也會因為「會移除既有
條目」而被拒絕，直到第 1 步合併。

## 8. 歷史教訓與限制

- 三語言塞在一次 API 呼叫會超過模型輸出上限、JSON 被截斷，所以分次呼叫。
- `news_drafts.week_label` 不是 unique（`--force` 需要）。slug 帶草稿 id，
  同週兩份草稿都核准會產生重複條目；`--force` 的草稿因此不應自動發布。
- 公開 repo 連續 60 天沒有活動，GitHub 會停用排程。
- 來源只有 arXiv quant-ph 與 Google News RSS；評分是純關鍵字；沒有封面圖；
  critic 與撰稿用同一個小模型，可能漏判。

## 9. arXiv Digest

`digest.yml` 每週一抓 arXiv 條目，開一個 `digest/<週次>` PR，內容是
`src/data/digest/<週次>.ts` 與 `data/digest/seen-ids.json`。只有標題、作者、
連結等原始資料，沒有模型寫的文字，所以不經過 `publish_gate.py`。

`digest_pr_automerge.yml` 接著檢查、合併（squash）並觸發部署。負責人於
2027-01-01 同意。以下全部成立才合併，否則 PR 保持開啟並留言說明原因：

- 分支是同一個 repo 的 `digest/<週次>`，由 `github-actions[bot]` 開啟，不是 draft
- 是這次 digest 執行所開或更新的 PR，而且是週次最新的一個
- 只新增該週的檔案、更新 `seen-ids.json`；同一週已上線時不覆蓋
- `seen-ids.json` 沒有少掉 `main` 既有的 id，`summary` 都是空的
- 合併後的內容通過 `npm ci`、`npm run build`
- 檢查期間 `main` 的 `seen-ids.json` 與該 PR 都沒有再變更

觸發用 `workflow_run`（`digest.yml` 成功結束後），不用 `pull_request`：
`digest.yml` 以 `GITHUB_TOKEN` 開 PR，GitHub 不會為這種 PR 執行
`pull_request` workflow。權限分工與 `news_pr_automerge.yml` 相同：PR 的程式碼
只在唯讀的 `check` job 執行，`merge` job 不 checkout。

合併後，較舊的 digest PR 只有在論文 id 全部已包含於 `main` 時才會自動關閉。
每週的論文通常不同，所以舊 PR 會保持開啟、由人處理；衝突時 `seen-ids.json`
保留兩邊的 id。

暫停：GitHub → Actions → `digest-pr-automerge` → Disable workflow。
`digest.yml` 改名（`name:`）時，這裡的 `workflows:` 要一起改。
