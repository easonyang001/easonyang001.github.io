# News 全自動發布計畫（2026-12-31）

> 範圍：`weekly_news.yml` 每週量子週報從「排程 → 上線」不需人工步驟。
> 本文件只是計畫，沒有改任何程式、沒有觸發任何 workflow。
> 查證方式：讀 repo 現有程式碼，加上 GitHub 公開 REST API 的唯讀查詢
> （本機沒有安裝 `gh`，改用等效的唯讀 GET）。失敗 run 的 log 需要登入才能讀，
> 所以「第 6 步為什麼失敗」是推論，見 §2 根因 A。

> **2026-12-31 修訂：負責人決定**（`docs/plans/2026-12-31-owner-decisions.md`）：
> (1) 檢查通過的週報自動合併上線，沒過則留草稿並開 issue、走後台核准；`admin.md` 的人工核准規定改寫，範圍只限 News。
> (2) arXiv Digest 的 20 個未合併 PR 全部合併，之後的 digest 比照自動合併。
> (3) 新聞內的 LaTeX 用 KaTeX 顯示。(4) 內容唯一來源是後台資料庫。
> 受影響的段落：§3.2、§3.3、§4.4、§8、§9（項目加上編號 N01–N23）。

---

## 1. 目標

負責人的要求：週報自己跑、自己上線，不用人去按任何東西。
同時不能放棄 CLAUDE.md 的內容誠信規則（不捏造 DOI / 期刊 / 引用數），
也不能違反 `docs/architecture/admin.md` 的安全約束（PAT 只在後端、GitHub 寫入必須走 PR）。

---

## 2. 現況

### 2.1 現行管線（文字圖）

```
[1] GitHub Actions  weekly_news.yml   cron "0 6 * * 1"（實際延遲到 12:00–18:00 UTC 才跑）
      │
[2] scripts/generate_news.py
      ├─ Supabase：check_existing_draft(week)      ← 第一個對外連線
      ├─ arXiv quant-ph + Google News RSS → 評分 → 去重 → 取 top N
      ├─ OpenAI gpt-4o-mini：en 生成 → 翻 zh-TW / fr → 精讀 → Concept → critic(QA)
      └─ Supabase：寫入 news_drafts（status = draft）＋ news_seen_items
      │
[3] 開一個「通知用」PR（只有 .news-drafts/<week>.txt，沒有內容）
      │
      ▼ ── 人工 ①：登入 mrama.org/admin，打開草稿，按「核准並發布」
[4] Render 後端 PATCH /api/news-automation/drafts/:id/approve
      ├─ markdown → HTML（marked + sanitize）
      ├─ upsert content_news（週報 1 筆 + 「論文精讀」1 筆）
      └─ 以後端 PAT 開 PR：content/news-<timestamp> 改 src/data/news.ts
      │
      ▼ ── 人工 ②：到 GitHub 看 diff、按 Merge
[5] push 到 main → deploy.yml → GitHub Pages 上線
```

從排程到上線有 **兩個人工關卡**，而且 [2] 現在根本過不了。

### 2.2 實際發生了什麼（證據）

| 事實 | 證據 |
|---|---|
| 最後一筆上線的 News 是 2026-08-15（W33） | `src/data/news.ts:65-87`；`git log -- src/data/news.ts` 最新為 `1f73562 content: update news (#92)` |
| 排程沒有被停用 | workflows API：`weekly-quantum-news` state = `active` |
| **排程已連續失敗 18 週**（2026-08-31 起每週一） | run `33396530553`(08-31) … `52332844974`(12-28)，全部 `schedule / failure` |
| 失敗點都在「Generate weekly news draft」，約 8 秒就結束 | run `52332844974`、`43896598354` 的 jobs：step 5 `Validate production configuration` = success，step 6 = failure（16:06:07 → 16:06:15），step 7 skipped |
| 三個 secrets 都還在 | 同上，step 5（`weekly_news.yml:37-51`）通過 |
| 歷史成功率本來就低：39 次 run 只有 4 次成功 | 成功：`31165838528`、`31367705429`、`31855663918`、`32700327545`；08-07 一天手動跑 6 次才成功 1 次；`32004397867`(08-17) 跑了 8 分鐘後失敗 |
| 成功產生的草稿也沒上線：W35 草稿從未核准 | 通知 PR #111（08-24）仍 open；`news.ts` 沒有 W35 |
| 通知 PR 沒人處理 | #66、#85、#91、#111 全部 open |
| 後台核准後開的 PR 也有沒合併的 | #69、#93 open（與 #70、#92 相隔 1 分鐘，看起來是按了兩次） |
| 同類的 digest 管線卡在同一個地方 | `digest.yml` 每週成功，但 PR #84–#134 共 20 個全部 open、沒有一個合併 |
| 線上網站停在 2026-09-21 | deploy run `35556739240` 是最後一次；本機 `refine/2026-12-31` 比 `origin/main` 多 42 個 commit 未推送 |

### 2.3 根因

**A. 生成步驟每週都在第一個對外連線就失敗（目前最直接的原因）**

- 8 秒內失敗，排除 arXiv（`scripts/sources/arxiv.py:64-74` 失敗會重試 3 次、每次等 10 秒，至少 20 秒）和 OpenAI。
- 8 秒內只會執行到 import 與 `init_supabase_client()` / `check_existing_draft()`（`scripts/generate_news.py:231-233`、`scripts/storage/supabase_client.py:12-22`）。
- 兩個最可能的原因，**都還沒驗證**（需要讀 log）：
  1. Supabase 專案被暫停或連不上（免費方案閒置約一週會暫停；後台 8 月中之後沒人用，每週一次的排程剛好踩在界線上；W35 成功、W36 起全掛，時間吻合）。
  2. Python 依賴沒有鎖版本（`scripts/requirements.txt` 全是 `>=`），新版 `supabase` / `openai` / `httpx` 在 import 或建立 client 時就壞掉。
- 失敗原因看不到：`generate_news.py:316-318` 只印一行訊息到 stderr，沒有 `::error::` 註記，API 上只看得到 `Process completed with exit code 1`。

**B. 設計上就不是自動的：兩道人工關卡**

- `weekly_news.yml:66-104` 只開通知 PR，內容留在 Supabase 當草稿。
- 上線必須由人在 `/admin` 按核准（`server/src/routes/newsAutomation.ts:176`），再到 GitHub 合併（`newsAutomation.ts:289-296`，`server/src/github.ts:110-125`）。
- 這是 `admin.md:130-131`「永不直接寫入 main，由人在 GitHub 檢視 diff 後合併」的直接結果，是刻意的設計，不是 bug。要全自動就必須由負責人明確放寬這一條（見 §8 決定 1）。

**C. 失敗沒有人知道**

- 沒有任何失敗通知步驟；18 次失敗沒有產生 issue 或其他訊號。

**D.「GITHUB_TOKEN 推送不會觸發 deploy」目前沒有發生，但改成自動後一定會踩到**

- 現在合併都是負責人本人或後端 PAT 做的，所以 `deploy.yml:3-6`（`on: push`）會正常觸發。
- 一旦改成 workflow 用 `GITHUB_TOKEN` 自己合併，該 push **不會**觸發 `deploy.yml`。目標設計必須明確處理（§3.3）。

**E. W32 重複條目的來源**

- `news_drafts.week_label` 的唯一限制被拿掉（migration 008），`--force` 可在同一週再產生草稿（`generate_news.py:234`）。
- 發布 slug 帶草稿 id（`newsAutomation.ts:37-43`），所以同週兩份草稿會變成兩組獨立條目。
- 08-07 同一天核准了兩份 W32 草稿 → `f670b584`、`84dfb760` 各一組（`news.ts:17-63`），加上更早的舊格式 `weekly-quantum-news-2026-w32`，共 5 筆 W32。
- 發布端沒有「這一週已經發布過」的檢查。

**F. 摘要與公式的資料品質問題**

- 「論文精讀」摘要＝正文開頭：`newsAutomation.ts:215` 用 `extractSummary()` 取精讀 markdown 的第一段（最多 500 字），而 `extractSummary`（`:19-27`）只去掉 `* _ \` #`，清單的 `- ` 和換行原樣留下。實測 3 筆精讀的摘要都是正文開頭，其中 2 筆含 `\n- ` 清單語法（`news.ts:33`、`:57`、`:81`）。
- 詳細頁會把這段摘要再印一次在正文上方（`src/pages/NewsDetailPage.tsx:80`），所以讀者看到同一段兩次。
- 公式：目前資料中有 3 處 `$…$` 行內公式、14 個 TeX 指令（例：W33 的 `$p \geq 2$`），網站沒有任何公式渲染器（`package.json` 沒有 katex / mathjax）。
- 隱藏陷阱：後端用 `marked` 轉 HTML（`server/src/weeklyBrief.ts:80`），會吃掉公式裡的反斜線跳脫（`\(`、`\{`、`\_`、`\\`）並把 `_…_` 變成斜體。只在前端加 KaTeX 不夠，轉檔時要先保護公式。
- prompt 沒有任何關於公式格式或摘要必須是純文字的規則（`scripts/generation/prompt.py:43` 只寫「2-3 sentence issue summary」）。

---

## 3. 目標管線

### 3.1 文字圖

```
[1] 排程  weekly_news.yml（每週一；concurrency 鎖，同時只跑一個）
      │
[2] 生成  generate_news.py（不變的主流程；依賴鎖版本；失敗有 ::error:: 與 traceback）
      │        └─ 新增輸出：乾淨摘要（純文字）、deepDiveSummary、公式統一格式
      │
[3] 驗證  兩層，全部通過才往下
      ├─ 決定性檢查（程式判斷，不靠模型）
      │    · 內容中每個連結都必須出現在本週 sources 清單
      │    · 不得出現 sources 以外的 DOI / doi.org 連結
      │    · 每篇 arXiv 條目都有「預印本、未經同行審查」說明
      │    · 摘要為純文字（無 markdown / LaTeX / 連結），長度上限
      │    · 公式分隔符成對
      └─ critic（現有 scripts/generation/critic.py）：zh-TW 與 en 都要 status = pass
      │
[4] 去重  該 ISO 週在 content_news 已有已發布的週報 → 停止，不發布
      │
      ├─ 任一關沒過 ──▶ 草稿留在 Supabase（status = draft）
      │                  開一個 issue「本週週報需要人工審核」＋原因
      │                  （走現有 /admin 核准流程，見 [7]）
      ▼ 全過，且 NEWS_AUTOPUBLISH = true
[5] 發布  scripts 內的新發布腳本（在 Actions 內執行，不經過 Render）
      ├─ markdown → HTML（重用 server/src/weeklyBrief.ts，含公式保護）
      ├─ upsert content_news、news_drafts.status = published（reviewed_by = "automation"）
      ├─ 由 content_news 重新產生 src/data/news.ts（重用 newsToTypeScript）
      ├─ 保護：新檔不得少掉 main 上既有的任何 slug
      └─ 開 PR  news/publish-<week>（只改 src/data/news.ts）→ 在 PR 分支跑 build → 自己合併
      │
[6] 部署  同一個 workflow 接著 `gh workflow run deploy.yml --ref main`
      │    （workflow_dispatch 是 GITHUB_TOKEN 可以觸發的例外）→ 等 deploy 結束
      │
      ▼ 上線。Job summary 寫上 PR、文章網址。

[7] 人工路徑（只在 [3][4] 擋下、或負責人自己想手動時才用）
      /admin 核准 → 後端 PAT 開 PR content/news-* →
      新 workflow 檢查「只改 src/data/news.ts、同 repo 分支、build 通過」後自動合併 → 部署
```

### 3.2 與 admin.md 的關係

- 約束 1（PAT 只在後端）：不變。自動路徑完全不使用 PAT，只用 Actions 內建的 `GITHUB_TOKEN`。
- 約束 2（所有 GitHub 寫入必須產生 PR，不得直接推 main）：**保留**。自動路徑仍然開 PR，只是合併的人從「負責人」變成「通過檢查的 workflow」。每一期都有獨立 PR 可看 diff、可一鍵 Revert。
- `admin.md:130-131`「由人在 GitHub 上檢視 diff 後合併」：這一句**負責人已同意改寫**（2026-12-31），範圍只限 News 週報（N19 執行）。Projects / People / Publications 的內容 PR 維持人工合併。
- 人工審核沒有消失，變成例外處理：檢查沒過的那一週才需要人。

### 3.3 為什麼發布放在 Actions、不呼叫 Render

- 要呼叫 Render 的核准端點就得新增一種機器身分的登入，增加後台攻擊面，也違反「無新註冊／新入口」的精神。
- Render 免費方案會休眠，排程打過去容易逾時。
- Actions 已經有 Supabase service role key，資料來源相同（`content_news` → `news.ts`），所以後台「Content → News」之後重新發布不會把自動發布的內容蓋掉。
- 這與負責人「內容只由後台資料庫產生」的決定一致：自動發布寫的是同一張 `content_news` 表，`news.ts` 永遠由資料庫產生。
  前提是 repo 現有的 News 已先匯入資料庫（後台計畫 A02）；否則「不得少掉既有 slug」的檢查會擋下第一次自動發布。

---

## 4. Workflow 的具體變更

### 4.1 `.github/workflows/weekly_news.yml`

1. `permissions` 改為：`contents: write`、`pull-requests: write`、`actions: write`（觸發 deploy 用）、`issues: write`（通知用）。
2. 加 `concurrency: { group: weekly-news, cancel-in-progress: false }`，避免同一天重複執行互相疊加。
3. cron 改到離峰分鐘（例：`17 22 * * 0`，台灣時間週一 06:17），整點排程目前都被延後 6–12 小時。
4. `workflow_dispatch` 新增輸入 `publish`（`auto` / `draft-only`，預設 `auto`）。`force` 保留，但 `force` 執行時**一律不自動發布**（只產生草稿），這是 W32 重複的來源。
5. 新增 `actions/setup-node` 與 `npm ci`（發布腳本與 build 需要）。
6. 「Generate」步驟之後依序新增：
   - `Validate draft`：執行決定性檢查 + 讀 critic 結果，輸出 `gate=pass|hold` 與原因。
   - `Publish`（條件：`gate == pass`、`vars.NEWS_AUTOPUBLISH == 'true'`、非 `force`、`publish == auto`）：執行發布腳本 → 建分支 → commit `content: publish weekly news <week>` → `gh pr create` → `npm run build`（或至少 `tsc --noEmit` + `vitest run`）→ `gh pr merge --squash --delete-branch`。
   - `Trigger deploy`：`gh workflow run deploy.yml --ref main`，再用 `gh run watch` 等到結束，失敗則本 job 失敗。
   - `Hold for review`（條件：`gate == hold` 或自動發布關閉）：開 issue（標籤 `news-review`），內容為週次、草稿 id、被擋原因、`/admin` 連結。
7. 刪除現有「Create notification branch and PR」步驟（`weekly_news.yml:66-104`）與 `.news-drafts/` 的用法：通知改用 issue，不再堆積只含一個 txt 的 PR。
8. 最後加 `if: failure()` 步驟：找有沒有 open 的 `news-automation-failure` issue，有就留言、沒有就新開，附 run 網址。

### 4.2 新檔 `.github/workflows/news_pr_automerge.yml`（人工路徑的最後一步）

- 觸發：`pull_request`（`opened`、`synchronize`），條件 `head.ref` 以 `content/news-` 開頭，且 `head.repo.full_name == github.repository`（排除 fork）。
- 檢查：PR 變更的檔案**只有** `src/data/news.ts`；`npm ci` + `npm run build` 通過；`news.ts` 沒有少掉 main 既有 slug。
- 通過 → `gh pr merge --squash --delete-branch` → `gh workflow run deploy.yml --ref main`。不通過 → 留言說明，PR 保持 open。
- 同一週已有較新的 `content/news-*` PR 合併時，舊的重複 PR 直接關閉（處理 #69 / #93 這種連按兩次的情況）。
- 權限：`contents: write`、`pull-requests: write`、`actions: write`。
- 使用 `pull_request` 而不是 `pull_request_target`。

### 4.3 `.github/workflows/deploy.yml`

- 不需要改（已有 `workflow_dispatch`，`deploy.yml:5`）。
- 備案：若日後想在同一個 run 裡看到部署結果，可加 `workflow_call` 讓 news workflow 以 job 方式呼叫，呼叫端要帶 `pages: write`、`id-token: write`。目前不建議，改動較大。

### 4.4 `.github/workflows/digest.yml`（2026-12-31 修訂：負責人決定全部合併）

- 現有 20 個 open 的 digest PR（#84–#134）：**全部合併**。這需要 GitHub 的寫入權限，執行者（agent）沒有，
  所以是負責人或協調者的步驟（N22）。每個 PR 都改 `data/digest/seen-ids.json`，由舊到新依序合併時後面的會衝突；
  衝突的解法是保留兩邊的 id（聯集），不要丟掉任何一邊。
- 之後的 digest：新增 `.github/workflows/digest_pr_automerge.yml`（N23），規則比照 §4.2——
  只認同 repo 的 `digest/*` 分支；變更的檔案只能是 `src/data/digest/*.ts` 與 `data/digest/seen-ids.json`；
  `npm ci` + `npm run build` 通過才合併，接著 `gh workflow run deploy.yml --ref main`；不通過就留言並保持 open。
- `digest.yml` 本身不改（它只開 PR，從不直接推 main，這一點保留）。
- digest 內容是 arXiv 的原始條目（標題、作者、連結），不是模型寫的摘要，所以不需要 §3 的 critic 關卡；
  若日後 digest 加入模型生成的文字，要先補上對應的檢查再讓它自動合併。

---

## 5. Secrets / 權限（只列名稱）

| 名稱 | 種類 | 狀態 |
|---|---|---|
| `SUPABASE_URL` | Actions secret | 已存在（step 5 通過） |
| `SUPABASE_SERVICE_ROLE_KEY` | Actions secret | 已存在；若 Supabase 專案曾重建或換 key 需更新 |
| `OPENAI_API_KEY` | Actions secret | 已存在；需確認仍有額度 |
| `VITE_API_BASE_URL`、`VITE_SUPABASE_ANON_KEY` | Actions secret | 已存在（deploy 用），PR 內 build 也要帶 |
| `GITHUB_TOKEN` | 內建 | 需要 `contents` / `pull-requests` / `actions` / `issues` 的 write 權限（寫在 workflow 內） |
| `NEWS_AUTOPUBLISH` | **新增** repository variable（不是 secret） | `true` = 自動發布；其他值 = 只產生草稿 |
| `NEWS_BOT_TOKEN` | 選用 secret | **只有**在 main 的規則擋住 `GITHUB_TOKEN` 合併時才需要（fine-grained，單一 repo，Contents + Pull requests） |

Repo 設定：
- 「Allow GitHub Actions to create and approve pull requests」已於 2026-08-07 開啟，維持。
- `main` 的分支 API 回報 `protected: true`。需要負責人確認規則內容：若要求「必須經 PR」沒問題（本設計走 PR）；若要求「必須有人核准」，自動合併會失敗，要調整規則或改用 `NEWS_BOT_TOKEN`。
- 不新增任何 Render 環境變數，不動後端 PAT。

---

## 6. 安全護欄

**不重複**
- 排程：`check_existing_draft` 既有檢查保留（同週已有草稿就跳過）。
- 發布：同一 ISO 週在 `content_news` 已有已發布週報 → 不發布、不覆蓋。
- `force` 產生的草稿永不自動發布。
- workflow `concurrency` 鎖。
- 既有的 5 筆 W32 不刪除（ROADMAP 要求舊網址可達，列表頁已做同標題去重）。

**內容誠信（CLAUDE.md）**
- 連結白名單：內容裡的每個 URL 必須在本週 `sources` 裡，否則擋下。這是「不捏造 DOI / 連結」的程式化保證。
- 不產生期刊／會議名稱：prompt 已要求只用來源支持的說法（news-automation.md §4），critic 的 `unsupported_claims` 非空即擋下。
- 預印本警語必須在。
- critic 沒回報（呼叫失敗）視同沒過，不是視同通過。現在 `_build_qa_report` 失敗會靜默略過（`generate_news.py:206-219`），對人工審核可以，對自動發布不行。
- 生成內容不會帶 `[SAMPLE]` 前綴，因為它不是佔位內容；若檢查到 `[SAMPLE]` 字樣則擋下。

**不弄壞網站**
- 合併前在 PR 分支跑 build。
- `news.ts` 不得少掉既有 slug（防 Supabase 資料遺失或被暫停重建後整份被清空）。
- 自動 PR 只能動 `src/data/news.ts` 一個檔案。

**負責人如何暫停**
1. 只停自動上線、仍產生草稿：把 repository variable `NEWS_AUTOPUBLISH` 改成 `false`。
2. 整個停掉：GitHub → Actions → weekly-quantum-news → Disable workflow。
3. 單次不發布：手動觸發時選 `publish = draft-only`。

**監控與失敗通知**
- 任何步驟失敗 → `news-automation-failure` issue（GitHub 會寄信給 repo 擁有者）。同一個 issue 累加留言，不洗版。
- 被檢查擋下 → `news-review` issue。
- 成功 → job summary 列出週次、PR、文章網址、critic 分數。
- 失敗訊息要看得到原因：`generate_news.py` 失敗時輸出 traceback 與 `::error::`。
- 提醒：公開 repo 連續 60 天沒有活動，GitHub 會自動停用排程。自動合併每週會產生 commit，正常運作時不會觸發；長期暫停後要記得重新啟用。

**回滾**
- 撤掉某一期：在該期 PR 頁按 Revert → 合併（負責人合併會正常觸發 deploy）；**同時**到 `/admin` → Content → News 把該筆取消發布，否則下一次由 `content_news` 重新產生 `news.ts` 時它會回來。
- 撤掉整個自動化：`NEWS_AUTOPUBLISH = false` 立即回到「只產生草稿」；要完全回到舊行為就 revert workflow 那幾個 commit。每個 BACKLOG 項目都是獨立 commit，可單獨 revert。
- 公式渲染回滾：移除詳細頁對公式元件的使用即可，資料不變（原始 TeX 仍在內容裡）。

---

## 7. 公式渲染與乾淨摘要

### 7.1 網站端（負責人已決定用公式渲染器）

- 套件：KaTeX（需新增依賴；這是 CLAUDE.md 技術清單以外的套件，但不是動畫庫，且為負責人指定）。
- 只在需要時載入：詳細頁先用字串判斷內容是否含公式分隔符，含才 `import("katex")` 與其 CSS。`/news` 列表頁、沒有公式的文章、其他頁面都不會下載 KaTeX。
- 渲染順序：一定在 `sanitizeRichText` **之後**，對 DOM 的文字節點處理（略過 `code`、`a`）。KaTeX 產生的 `span` 不在 `src/lib/sanitize.ts:3` 的白名單，先渲染再消毒會被清掉；也不要為了公式放寬白名單。
- 支援的分隔符：`\(…\)`、`\[…\]`、`$$…$$`；舊資料的 `$…$` 用保守規則（內容須含 `\`、`^`、`_`、`{` 或 `=`，且緊貼分隔符處無空白），避免把「$5 million … $3 billion」當成公式。
- `throwOnError: false`，渲染失敗就保留原文字。
- 樣式：公式顏色沿用正文，行間公式在 390px 寬可水平捲動、不撐破版面。
- 預渲染：`scripts/prerender.mjs` 用 Playwright 產生靜態 HTML，要確認它等到公式渲染完才擷取。

### 7.2 轉檔端（後端與發布腳本共用）

- `server/src/weeklyBrief.ts` 的 `renderWeeklyBrief`：送進 `marked` 前先把公式片段換成佔位符，消毒後換回並統一輸出成 `\(…\)` / `\[…\]`（HTML 跳脫）。這樣 markdown 不會破壞 TeX，之後也沒有貨幣符號的歧義。

### 7.3 生成端

- `summary`：純文字 2–3 句，禁止 markdown、清單、連結、LaTeX；`scripts/generation/brief.py` 驗證，不合格就重試（沿用現有重試）。
- 新欄位 `deepDiveSummary`：專門給「論文精讀」用的 2 句純文字導言，講這篇為什麼值得讀，**不得**是正文第一段。英文產生一次再翻譯（沿用 canonical 流程）。
- 後端／發布腳本改用 `deepDiveSummary`；沒有這個欄位（舊草稿）時退回週報的 `summary`，不再取正文開頭（取代 `newsAutomation.ts:215` 的作法）。
- 公式規則寫進 prompt / teacher / concept：行內一律 `$…$`、獨立一律 `$$…$$`、金額寫成 `USD 5 million` 不用 `$`、每個公式後用一句話說明。
- 既有 3 筆精讀的摘要重複：詳細頁在「摘要等於正文開頭」時不顯示摘要段，不必回頭改資料。

---

## 8. 需要負責人決定（2026-12-31 修訂：已標示決定結果）

已決定：

1. **News 週報通過檢查後由 workflow 自動合併上線**：同意。`admin.md:130-131` 那一句改寫，範圍只限 News（N19）。
2. **檢查沒過時**：留草稿並開 issue，由您在 `/admin` 核准。
4. **arXiv Digest 的 20 個未合併 PR（#84–#134）**：全部合併（N22，需要 GitHub 權限）；之後的 digest 自動合併（N23）。
6. **KaTeX 新依賴**：可以加入，只在含公式的新聞頁延遲載入（N10）。

仍需要您親自處理：

3. **確認失敗原因**：請在 GitHub 打開 run `52332844974` 的 log 看第 6 步的錯誤訊息，並到 Supabase 後台看專案是否被暫停（N01）。
5. **`main` 的分支規則**：確認沒有「需要他人核准」的要求；有的話自動合併會失敗。
7. **未推送的 commit**：workflow 的修改要進 `main` 才會生效，需要您決定 `refine/2026-12-31` 何時合併。
8. **（新）開啟自動發布的時間點**：`NEWS_AUTOPUBLISH` 要等三件事都完成才設成 `true`——N01 查明原因、後台計畫 A02 把現有 News 匯入資料庫、N15 的 workflow 已在 `main` 上並以 `dry_run` 試過一次。

---

## 9. BACKLOG 項目（依順序；每項一次迭代）

> 2026-12-31 修訂：項目加上編號 N01–N23，已併入 `docs/plans/BACKLOG.md` 的 E 區。
> 「可並行」欄：同一組字母的項目互不碰同一個檔案，可同時做。

### 第 0 階段：先讓它活過來（必須先做）

- [ ] [news] N01 查明排程第 6 步失敗的真正原因 — 18 週連續失敗（run `33396530553`…`52332844974`），8 秒內結束，log 需登入才看得到 — 完成條件：BACKLOG 或本計畫記下 log 中的實際錯誤訊息與處置（Supabase 恢復／更新 secret／修依賴）。**需負責人登入**。檔案：無。
- [ ] [news][簡單] N02 生成失敗時輸出 traceback 與 `::error::` 註記 — 現在只有 `Process completed with exit code 1`，無法從 API 判斷原因 — 完成條件：`scripts/generate_news.py` 例外處理印出 traceback 並在有 `GITHUB_ACTIONS` 時輸出 `::error::`；`pytest scripts/tests/test_generate_news.py` 通過。檔案：`scripts/generate_news.py`、`scripts/tests/test_generate_news.py`。可並行：A。
- [ ] [news][簡單] N03 鎖定 Python 依賴版本 — `scripts/requirements.txt` 全為 `>=`，排程每週裝到不同版本 — 完成條件：每個套件有上限或固定版本；`pip install -r scripts/requirements.txt && pytest scripts/tests` 通過。檔案：`scripts/requirements.txt`。可並行：A。
- [ ] [news] N04 失敗時自動開／更新 issue — 18 次失敗沒有任何通知 — 完成條件：`weekly_news.yml` 有 `if: failure()` 步驟，使用 `issues: write`，重複失敗只在同一個 open issue 留言；`grep -n "news-automation-failure" .github/workflows/weekly_news.yml` 有結果。檔案：`.github/workflows/weekly_news.yml`。可並行：B（與下面所有改同一檔的項目互斥）。

### 第 1 階段：內容品質（生成端與轉檔端，可與第 0 階段並行）

- [ ] [news] N05 摘要必須是純文字 — 3 筆精讀摘要含 `\n- ` 清單語法，prompt 沒有規定 — 完成條件：`brief.py` 拒絕含 markdown／連結／`$` 的 `summary`；prompt 寫明規則；新增測試通過。檔案：`scripts/generation/brief.py`、`scripts/generation/prompt.py`、`scripts/tests/test_brief.py`、`scripts/tests/test_prompt.py`。可並行：C。
- [ ] [news] N06 新增 `deepDiveSummary` 欄位 — 「論文精讀」摘要等於正文開頭（`newsAutomation.ts:215`） — 完成條件：生成結果每個語言都有 `deepDiveSummary`（純文字、≤ 300 字），翻譯流程涵蓋它；測試通過。檔案：`scripts/generation/brief.py`、`prompt.py`、`translator.py`、對應測試。**在上一項之後**（同檔）。
- [ ] [news] N07 發布時改用 `deepDiveSummary` — 同上 — 完成條件：`server/src/weeklyBrief.ts` 接受選用欄位；`newsAutomation.ts` 的精讀摘要取 `deepDiveSummary`，缺少時退回週報 `summary`，不再呼叫 `extractSummary` 取正文；`server` 測試／`tsc` 通過。檔案：`server/src/weeklyBrief.ts`、`server/src/routes/newsAutomation.ts`。可並行：D。
- [ ] [news] N08 轉檔時保護公式 — `marked` 會吃掉 `\(`、`\_`、`\\` 並把 `_…_` 變斜體 — 完成條件：`renderWeeklyBrief` 對含 `$x_i \geq 2$`、`$$\sum_{i} x_i$$`、`\(a\_b\)` 的輸入，輸出保留完整 TeX 並統一成 `\(…\)` / `\[…\]`；有單元測試。檔案：`server/src/weeklyBrief.ts` ＋測試檔。**在上一項之後**（同檔）。
- [ ] [news] N09 prompt 加入公式與金額寫法規則 — 目前沒有規定，`$` 同時被當公式與貨幣 — 完成條件：`prompt.py`、`teacher.py`、`concept.py` 都有「行內 `$…$`、獨立 `$$…$$`、金額寫 USD」的規則；`grep -n "USD" scripts/generation/*.py` 三個檔都有。檔案：`scripts/generation/prompt.py`、`teacher.py`、`concept.py`。**在「摘要必須是純文字」之後**（同檔 `prompt.py`）。

### 第 2 階段：網站端顯示（與第 0、1 階段並行）

- [ ] [news] N10 詳細頁用 KaTeX 渲染公式（延遲載入） — 3 處 `$…$` 以原始碼顯示（例：`/news/weekly-quantum-news-2026-w33-31a07596` 的 `$p \geq 2$`） — 完成條件：該頁 `document.querySelectorAll('.katex').length >= 1` 且頁面文字不含 `\geq`；`/news` 列表頁與無公式文章的 network 沒有 katex chunk；390px 無水平捲動。檔案：`package.json`、新檔 `src/lib/renderMath.ts`（或元件）、`src/pages/NewsDetailPage.tsx`。可並行：E。KaTeX 已由負責人同意。
- [ ] [news] N11 詳細頁摘要與正文開頭相同時不顯示摘要 — 3 筆精讀同一段出現兩次（`NewsDetailPage.tsx:80`） — 完成條件：三個 `weekly-quantum-paper-deep-dive-*` 頁面的導言段不存在或不等於正文第一段；其他文章的摘要照常顯示。檔案：`src/pages/NewsDetailPage.tsx`。**在上一項之後**（同檔）。
- [ ] [news][簡單] N12 預渲染等公式完成再擷取 — 否則靜態 HTML 仍是原始 TeX — 完成條件：`npm run build` 後 `dist/news/weekly-quantum-news-2026-w33-31a07596/index.html` 含 `class="katex"`。檔案：`scripts/prerender.mjs`。在 KaTeX 項目（N10）之後。

### 第 3 階段：自動發布（決定 1、2 已定；決定 5 待負責人確認；依序做）

- [ ] [news] N13 決定性驗證腳本 — 自動發布需要不靠模型的檢查 — 完成條件：新模組對草稿回報 pass / hold＋原因，涵蓋：連結白名單、無來源外 DOI、預印本警語、摘要純文字、公式分隔符成對、critic zh-TW 與 en 皆 pass 且存在；有 pytest。檔案：新檔 `scripts/processing/publish_gate.py`、`scripts/tests/test_publish_gate.py`。可並行：F。
- [ ] [news] N14 發布腳本（在 Actions 內執行） — 目前發布邏輯只存在 Render 後端的核准端點 — 完成條件：新腳本讀指定草稿 → 用 `renderWeeklyBrief` 轉 HTML → upsert `content_news` → 以 `newsToTypeScript` 重寫 `src/data/news.ts` → 更新草稿狀態；同週已有已發布週報時以非零碼結束；產生的檔案少掉既有 slug 時以非零碼結束；有以假資料跑的測試（不連真的 Supabase）。檔案：新檔 `server/scripts/publishWeeklyDraft.ts`（或 `scripts/publish-news.ts`）＋測試。在「轉檔時保護公式」與「發布時改用 deepDiveSummary」之後。注意不可 import `server/src/github.ts`（缺 `GITHUB_TOKEN` 會在 import 時丟錯）。
- [ ] [news] N15 `weekly_news.yml` 接上驗證 → 發布 → PR → 自動合併 → 觸發 deploy — 現在只開通知 PR，且 `GITHUB_TOKEN` 的合併不會觸發 `deploy.yml` — 完成條件：workflow 含 §4.1 的權限、concurrency、`NEWS_AUTOPUBLISH` 條件、`gh pr merge`、`gh workflow run deploy.yml`；舊的通知 PR 步驟已刪除；`force` 與 `draft-only` 不會進入發布步驟。以 `dry_run` 手動觸發驗證語法（由負責人觸發）。`NEWS_AUTOPUBLISH` 在 N01 與後台 A02（匯入現有 News）完成前不設為 `true`。檔案：`.github/workflows/weekly_news.yml`。在前兩項與「失敗時開 issue」之後。
- [ ] [news] N16 被擋下時開 `news-review` issue — 草稿需要人看時要有訊號 — 完成條件：gate = hold 或自動發布關閉時開 issue，內容含週次、草稿 id、原因、`/admin` 連結。檔案：`.github/workflows/weekly_news.yml`。在上一項之後（同檔）。
- [ ] [news] N17 後台核准的 News PR 自動合併並部署 — 核准後還要到 GitHub 再按一次（#69、#93 至今 open） — 完成條件：新 workflow 符合 §4.2；對只改 `src/data/news.ts` 的 `content/news-*` PR 會合併並觸發 deploy；改到其他檔案的 PR 不會被合併。檔案：新檔 `.github/workflows/news_pr_automerge.yml`。可並行：G（不碰 `weekly_news.yml`）。
- [ ] [news][簡單] N18 核准按鈕送出後停用，避免連按 — #69/#70、#92/#93 都是相隔 1 分鐘的重複 PR — 完成條件：`NewsDraftsAdmin.tsx` 核准請求進行中按鈕為 `disabled`；`grep -n "disabled" src/components/admin/NewsDraftsAdmin.tsx` 可見對應狀態。檔案：`src/components/admin/NewsDraftsAdmin.tsx`。可並行：H。注意：與後台計畫 A10、A20 改同一個檔，排在它們之前做；若 A20 已開工就併入 A20。
- [ ] [docs] N19 更新 `admin.md` 與 `news-automation.md` — 文件仍寫「由人合併」與舊流程（逐語言生成、通知 PR） — 完成條件：兩份文件反映 §3 的管線、News 例外條款、暫停與回滾方式。檔案：`docs/architecture/admin.md`、`docs/architecture/news-automation.md`。負責人已同意。最後做；與後台計畫 A06 改同一個檔，兩者依序。

### 第 4 階段：清理與 Digest（N20–N22 需要 GitHub 權限，由負責人或協調者操作）

- [ ] [news] N20 關閉過期的通知 PR 與重複 PR — #66、#85、#91、#111（通知用）、#69、#93（重複）仍 open — 完成條件：這 6 個 PR 已關閉、對應分支已刪除。
- [ ] [news] N21 決定 W35 草稿（08-24 產生、未核准）要不要補發 — 內容已是 4 個月前 — 完成條件：在 `/admin` 核准或拒絕。
- [ ] [digest] N22 合併 20 個未合併的 digest PR（負責人或協調者操作） — #84–#134 全部 open；負責人決定全部合併；執行者沒有 GitHub 寫入權限 — 完成條件：20 個 PR 都已合併、分支已刪除；由舊到新合併，`data/digest/seen-ids.json` 衝突時保留兩邊的 id；合併後 `npm run build` 通過並已部署。
- [ ] [digest] N23 之後的 digest PR 自動合併並部署 — 每週一個 PR 沒人合併，20 週就積了 20 個 — 完成條件：新 workflow 符合 §4.4；只合併同 repo `digest/*` 分支、且只改 `src/data/digest/*.ts` 與 `data/digest/seen-ids.json` 的 PR；build 通過才合併並觸發 deploy；改到其他檔案的 PR 不會被合併。檔案：新檔 `.github/workflows/digest_pr_automerge.yml`。可並行（不碰其他 workflow）。

### 並行建議

- 可同時開工：A 組兩項、C（生成端）、D（後端轉檔）、E（網站端 KaTeX）、F（驗證腳本）、G（automerge workflow）、H（後台按鈕）。
- 必須排隊：所有改 `.github/workflows/weekly_news.yml` 的項目（B）；所有改 `server/src/weeklyBrief.ts` 的項目；所有改 `scripts/generation/prompt.py` 的項目；所有改 `src/pages/NewsDetailPage.tsx` 的項目。
- 第 3 階段的 workflow 接線要等發布腳本與驗證腳本都完成。
- 跨計畫（2026-12-31 修訂）：N07 與後台 A19、A28、A29 都改 `server/src/routes/newsAutomation.ts`，依序；N18 與 A10、A20 都改 `NewsDraftsAdmin.tsx`，依序；N19 與 A06 都改 `admin.md`，依序。N23 是新檔，可隨時做。

---

## 10. 風險

| 風險 | 處理 |
|---|---|
| 根因 A 其實是別的原因 | 第 0 階段第一項先讀 log；其餘項目不依賴這個假設 |
| critic 用的是和寫稿同一個小模型，會漏判 | 決定性檢查不靠模型；連結白名單是硬性條件；出錯時可一鍵 Revert |
| critic 太嚴格，每週都被擋下 | 被擋下會開 issue，累積兩三週就看得出來；門檻調整是之後的事，不要先放寬 |
| Supabase 資料與 `news.ts` 不一致，重新產生時掉資料 | 「不得少掉既有 slug」檢查 |
| 自動合併的 PR 被拿來合併其他東西 | automerge 只認同 repo 分支、只允許 `src/data/news.ts` 一個檔案 |
| KaTeX 增加 bundle | 只在含公式的詳細頁動態載入，列表與首頁不受影響 |
| 一週內容不足 | 現有行為：跳過不產生（`generate_news.py:251-253`），不是失敗，不開 issue |
