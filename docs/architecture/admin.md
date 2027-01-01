# Admin 系統架構

> **這份文件的用途**：讓 Claude Code 在每次 session 開始時就知道
> admin 系統的架構與安全約束，不需要重新解釋。
>
> **存放位置**：`docs/architecture/admin.md`，並在 `claude.md`
> 中以一行指向它。

---

# 一句話

`/admin` 有兩套互不相干的機制：**登入**是自己刻的（帳密 + JWT +
Postgres），**內容管理**是透過後端代呼叫 GitHub API 開 PR。
兩者只是剛好都掛在同一頁上。

---

# 服務拓撲

```
瀏覽器 (mrama.org · GitHub Pages · 純靜態)
   │
   │  所有需要後端密鑰的操作一律經過後端
   ▼
Render (Node + TypeScript + Express)
   │
   ├──→ Supabase (Postgres)      users 表（DATABASE_URL）；內容、草稿、稽核表（service role key）
   ├──→ Supabase Storage          簽發 content-images 的上傳網址、刪除圖片
   └──→ GitHub REST API           以後端持有的 PAT 開 PR
```

圖片檔案本身由瀏覽器用後端簽發的網址直接 `PUT` 到 Supabase Storage。

## 資料流

```
/admin 編輯 → 後端驗證、消毒 → 寫入資料庫
  → 發布／送出／核准：由資料庫重新產生 src/data/<type>.ts → 開 PR
  → 合併（News 通過檢查時由 workflow 自動合併，其餘由人）
  → 部署到 GitHub Pages（.github/workflows/deploy.yml 或自動合併的 workflow）
```

**四個資料檔（`src/data/news.ts`、`projects.ts`、`people.ts`、`publications.ts`）只由後台
（及週報 workflow 的 `publish-news`）從資料庫產生，不直接修改。** 手改的內容會在下次發布時被覆蓋。

**三個服務各自獨立部署，互不共用執行環境。**

---

# 系統 ① 登入

| 項目 | 內容 |
|---|---|
| 位置 | `server/`，部署於 Render |
| 資料庫 | Supabase Postgres，**僅當一般 Postgres 用**，不使用 Supabase Auth |
| 資料表 | `users`：帳號 + bcrypt 雜湊密碼 |
| 憑證 | JWT，以 `JWT_SECRET` 簽章 |
| 有效期 | **2 小時**（見下方說明） |
| 儲存 | 前端 localStorage |
| 驗證 | `GET /api/verify` |

## 防護

- `express-rate-limit`：15 分鐘內同 IP 最多 5 次登入嘗試（超過回 429，附 `Retry-After`）
- CORS 僅放行 `https://mrama.org`，**不得使用 `origin: '*'`**
- **無公開註冊功能**。新增帳號需在本機執行腳本直接寫入資料庫（見「腳本」）
- 登入失敗訊息不區分「帳號不存在」與「密碼錯誤」（避免帳號枚舉）

## JWT 有效期：2 小時，不是 12 小時

管理後台的 token 若外洩，攻擊者可在有效期內任意操作。12 小時的
暴露窗口對一個能改動公開網站的憑證而言過長。

實作為 2 小時、HS256，沒有 refresh token。後台顯示剩餘時間，剩 10 分鐘時提醒；
任一請求回 401 時就地開啟重新登入對話框，成功後重送原請求，表單內容保留。

---

# 系統 ② 內容管理

## 核心原則：PAT 存在後端，不存在瀏覽器

```
❌ 舊設計：瀏覽器持有 PAT → 直接呼叫 api.github.com
✅ 新設計：瀏覽器 → Render（帶 JWT）→ Render 以 PAT 呼叫 GitHub
```

### 為什麼必須改

**localStorage 對同源的任何 JavaScript 皆可讀**，包含被注入的
第三方腳本。而這個系統使用 Tiptap 產生 HTML 並以 DOMPurify 消毒
——HTML 處理是 XSS 的高風險面，只要有一處消毒疏漏，PAT 即外洩。

該 PAT 具備寫入 repo 的權限，外洩等同交出網站控制權。

**此外，舊設計讓 JWT 形同虛設。** 若 PAT 在瀏覽器端，任何取得它
的人都能直接呼叫 GitHub API，完全繞過登入系統。JWT 只擋住了
`/admin` 這個頁面，沒有保護真正重要的資產。

改為後端代呼叫後，**JWT 成為存取 GitHub 的唯一途徑**，登入系統
才真正發揮作用。

## GitHub PAT 規格

```
類型：Fine-grained personal access token（不使用 classic token）
範圍：僅 easonyang001.github.io 這一個 repo
權限：Contents        Read and write
      Pull requests   Read and write
有效期：90 天，到期前更換
存放：Render 環境變數 GITHUB_TOKEN
```

**token 過期或被撤銷時，GitHub 回 401。** 後端 log 會出現
`GitHub API request failed with status 401`，後台則顯示比對、發布或核准失敗
（例如「無法檢查網站上的現有內容，尚未核准」）。2027-01 發生過一次（`Content sync check failed`）。
處理方式：在 GitHub 產生同樣範圍與權限的新 token，更新 Render 的 `GITHUB_TOKEN` 並重新部署。

**Fine-grained 而非 classic**：classic token 的 `repo` scope 涵蓋
你所有的 repo，包含私有的 `mrama-cases`。

## 端點

`:type` = `news` / `projects` / `people` / `publications`。「JWT」表示需要 `Authorization: Bearer <token>`。
「發布限流」是同一使用者 10 分鐘最多 10 次，`publish`、`submit`、`approve` 共用額度。

| 方法 | 路徑 | 驗證／限流 | 用途 |
|---|---|---|---|
| GET | `/health` | 無 | 存活檢查 |
| POST | `/api/login` | 無；登入限流 | 帳密比對，簽發 JWT |
| GET | `/api/verify` | JWT | 確認 token 有效 |
| GET | `/api/content/:type/drafts` | JWT | 列表 |
| GET | `/api/content/:type/drafts/:id` | JWT | 讀取 |
| POST | `/api/content/:type/drafts` | JWT | 新增 |
| PUT | `/api/content/:type/drafts/:id` | JWT | 修改 |
| DELETE | `/api/content/:type/drafts/:id` | JWT | 刪除（僅草稿） |
| PATCH | `/api/content/:type/drafts/:id/publish` | JWT；發布限流 | 重新產生資料檔、開 PR，該列改為 `published` |
| PATCH | `/api/content/:type/drafts/:id/archive` | JWT | 封存 |
| GET | `/api/content/sync` | JWT | 四個類型與 main 的同步狀態 |
| POST | `/api/content/:type/submit` | JWT；發布限流 | 送出該類型的所有變更：開 PR 或更新既有 PR |
| GET | `/api/github/pulls` | JWT | 列出待審 PR |
| GET | `/api/news/drafts` | JWT | 週報草稿列表 |
| GET | `/api/news/drafts/:id` | JWT | 讀取（有精讀時附 `paper_intelligence`） |
| PATCH | `/api/news/drafts/:id` | JWT | 修改標題、內文（僅 `draft` 狀態） |
| POST | `/api/news/drafts/:id/preview` | JWT | 以送來的內容產生發布後的 HTML，不寫入任何資料 |
| PATCH | `/api/news/drafts/:id/approve` | JWT；發布限流 | 核准並開 PR |
| PATCH | `/api/news/drafts/:id/reject` | JWT | 退回 |
| PATCH | `/api/news/drafts/:id/reopen` | JWT | 重新開啟已退回的草稿 |
| GET | `/api/news/drafts/:id/status` | JWT | 向 GitHub 查核准時開的 PR，並更新草稿狀態 |
| POST | `/api/images/upload-url` | JWT | 簽發圖片上傳網址 |
| DELETE | `/api/images/<type>/<filename>` | JWT | 刪除圖片 |
| GET | `/api/audit?page=&action=&type=` | JWT | 活動紀錄（唯讀，新到舊，每頁 30 筆） |

`GET /api/content/sync` 比對 main 上的 `src/data/<type>.ts` 與資料庫，每個類型回傳
`state`（`pr_open` / `pending_changes` / `in_sync`）、`added` / `changed` / `removed` 的 slug
與對應的 open PR。有 open PR 時一律是 `pr_open`；差異永遠相對於 main，所以包含 PR 裡已有的變更。
main 的檔案快取 60 秒，PR 與資料庫不快取。

`POST /api/content/:type/submit` 以所有 `published` 的列重新產生資料檔，不改任何列的狀態。
修改或封存已發布的項目後，用它把變更送到網站。回傳 `result`：

- `in_sync`：與 main 沒有差異，不做任何事。
- `opened`：開了新 PR。
- `updated`：該類型已有後台開的 PR（`content/<type>-<timestamp>`），更新最新的那一個。
  更新時在該分支加一個合併 main 的 commit（不 force push），內容是 main 加上這個資料檔，
  所以不會與 main 衝突；有人在該分支改過的其他檔案不會保留。

會移除網站現有條目時回 409 與 slug 清單，請求帶 `{"confirmRemovals": true}` 才會送出。

`GET /api/news/drafts` 另外回傳 `qa_status`（由 `qa_report` 彙總：`pass` / `needs_review` / `none`）
與核准時開的 PR（`pr_number`、`pr_url`）。PR 欄位需要先在 Supabase SQL Editor 執行
`supabase/migrations/013_news_drafts_pull_request.sql`；執行前列表照常運作，只是沒有 PR 連結，
而且核准會直接標為 `published`（沒有 PR 編號就無法追蹤）。

核准後草稿是 `approved`（後台顯示「發布中」），由 `GET /api/news/drafts/:id/status` 推進：

- PR 開啟中：不變。
- PR 已合併：改為 `published`，`published_at` 是合併時間。
- PR 關閉但未合併：內容已由另一個 News PR 上線時同樣改為 `published`；否則回到 `draft`，
  並把核准時寫入 `content_news` 的條目改回 `draft`，以免跟著下一次 News 發布上線。
  PR 編號保留，後台據此說明草稿為何回到待審。

沒有輪詢：審核頁與列表有重新檢查按鈕，回到該分頁時也會檢查一次。

週報與精讀在 `content_news.content` 存的是 JSON（`mrama-weekly-brief-v1`／`mrama-deep-dive-v1`）。
`POST`／`PUT` 驗證它的結構，只消毒其中的 HTML 欄位（`server/src/structuredNews.ts`），格式錯誤回 400；
內容編輯頁把這個欄位顯示為唯讀。

## 資料庫 migration

都在 Supabase SQL Editor 手動執行。

| 檔案 | 內容 |
|---|---|
| `server/migrations/001_create_users.sql` | `users` 表 |
| `supabase/migrations/004_content.sql` | 四個 `content_*` 表 |
| `supabase/migrations/005_storage.sql`、`006_people_location.sql` | 圖片 bucket、人員所在地欄位 |
| `supabase/migrations/007_news_automation.sql` 至 `011_deep_dive_arxiv_id.sql` | 週報與論文分析 |
| `supabase/migrations/012_publication_type_oral.sql` | `pub_type` 加上 `Oral Presentation` |
| `supabase/migrations/013_news_drafts_pull_request.sql` | `news_drafts` 的 `pr_number`、`pr_url` |
| `supabase/migrations/014_admin_audit_log.sql` | `admin_audit_log` 表 |

## 腳本

在 `server/` 執行；用法細節見 `server/README.md`。

| 指令 | 作用 |
|---|---|
| `npm run create-user` | 新增後台帳號（密碼在終端機輸入） |
| `npm run reset-password` | 重設既有帳號密碼（至少 12 字元） |
| `npm run diff-content` | 唯讀比對資料檔與資料庫 |
| `npm run import-content` | 試跑：把資料檔匯入資料庫；加 `:apply` 或 `--apply` 才寫入，`--skip=<type>[,<type>]` 略過類型 |
| `npm run publish-news` | 供週報 workflow 用：由一份草稿產生 `news.ts`；加 `-- --apply` 才寫入資料庫 |

## 稽核紀錄

登入（成功與失敗）、內容的新增／修改／發布／送出／封存／刪除、週報草稿的修改／核准／退回／重新開啟、
刪除圖片，每次請求在 `admin_audit_log` 留一筆，成功或失敗都記（`server/src/audit.ts` 的 `audited()`）。
被登入限流擋下的請求不記；檢查發布狀態只在草稿狀態因此改變時記。

- 欄位：時間、操作者、動作、對象類型與 id、結果、request id、少量 metadata
  （HTTP 狀態碼、slug、變更的欄位名稱、PR 編號）。
- **不記內文、不記憑證**；登入失敗不記輸入的帳號（可能是誤填的密碼）。metadata 只收白名單欄位。
- 在回應送出後才寫入；寫入失敗只記 log，不影響原本的操作。
- `/admin/activity` 以 `GET /api/audit` 讀取；讀取時 metadata 再過一次同一份白名單。
- request id 同時放在回應標頭 `X-Request-Id`。
- 後端只能新增與讀取，不能改或刪；要清理舊紀錄請在 Supabase SQL Editor 執行。

需要先在 Supabase SQL Editor 執行 `supabase/migrations/014_admin_audit_log.sql`；
執行前後台照常運作，只是沒有紀錄，每次操作會在 log 留一行錯誤。
新增會改變資料的後台端點時，用 `audited()` 包起來。

## 寫入流程

開新 PR（`publish`、`approve`，以及沒有既有 PR 時的 `submit`）：

```
1. 讀取 main 的最新 commit SHA            Git Data API
2. 建立分支 content/{type}-{timestamp}    Git Data API
3. 寫入檔案至該分支                       Contents API
4. 開啟 Pull Request                      Pull Requests API
5. 回傳 PR 網址給前端
```

**永不直接寫入 `main`。** `main` 有自動部署，直接寫入等於未經審閱
就上線。所有變更必須經由 PR，由人在 GitHub 上檢視 diff 後合併，
唯一例外見下節。

開 PR 前會比對 slug（`server/src/publishGuard.ts`）：產生的檔案若會移除
網站上現有的條目，回 409 並列出清單，不寫入任何資料。

## 例外：News 由 workflow 合併

負責人於 2026-12-31 同意（`docs/plans/2026-12-31-owner-decisions.md`）。
範圍**僅限 News**：

- 通過 `scripts/processing/publish_gate.py` 全部檢查，且 repository variable
  `NEWS_AUTOPUBLISH` 為 `true` 時，workflow 開 PR 後自行合併並觸發部署。
- 檢查沒過：草稿留著、開 issue，由人在 `/admin` 核准。
- 後台開的 News PR（核准週報，或在 News 內容按發布）：只改 `src/data/news.ts`、
  沒有少掉既有條目且 build 通過時，workflow 合併並觸發部署；否則由人合併。
- Projects、People、Publications 維持人工合併。
- 仍然經由 PR，不直接推 `main`；只使用 Actions 內建的 `GITHUB_TOKEN`，
  不使用本文件的 PAT。

接線在 `.github/workflows/weekly_news.yml` 與
`.github/workflows/news_pr_automerge.yml`。流程、repo 必要設定、暫停與回滾見
[news-automation.md](news-automation.md)。

## 支援的內容類型

| 類型 | 富文本欄位 |
|---|---|
| News | content |
| Projects | — |
| People | — |
| Publications | —（abstract 是純文字） |

富文本以 Tiptap 編輯，存為 HTML。

## HTML 消毒：兩端都要做

```
編輯時（前端）→ DOMPurify → 送出
接收時（後端）→ 再次消毒 → 寫入 repo
顯示時（前端）→ 再次消毒 → 渲染
```

**前端消毒是體驗，後端消毒是安全。** 前端的檢查可被繞過，
後端必須重做一次。

允許的標籤限定為（`server/src/sanitize.ts` 與 `src/lib/sanitize.ts` 相同）：
`p, br, strong, em, u, a, ul, ol, li, h2, h3, h4, blockquote, code, img, table, thead, tbody,
tr, th, td`。屬性僅允許 `href, title, target, rel, src, alt`。`a` 的 `href` 必須為 `https:` 或
`mailto:`；`img` 只接受 `content-images` bucket 的 https 公開網址且必須有 `alt`。

---

# 環境變數

只列名稱與用途。

## 後端（Render；本機為 `server/.env`）

| 名稱 | 用途 |
|---|---|
| `DATABASE_URL` | Supabase Postgres 連線字串（必填） |
| `SUPABASE_URL` | Supabase 專案網址（必填） |
| `SUPABASE_SERVICE_ROLE_KEY` | 後端存取內容資料表與 Storage（必填） |
| `JWT_SECRET` | 隨機字串，至少 32 位元組（必填） |
| `GITHUB_TOKEN` | Fine-grained PAT（必填） |
| `GITHUB_OWNER` | repo 擁有者（必填） |
| `GITHUB_REPO` | repo 名稱（必填） |
| `ALLOWED_ORIGINS` | 允許的前端來源（逗號分隔） |
| `PORT` | 監聽埠，預設 3001 |
| `JSON_BODY_LIMIT` | 請求內文上限，預設 `1mb` |

`publish-news` 另需 `NEWS_DRAFT_ID`，且不讀 `server/.env`。

## 前端（build 時注入，會進入 bundle）

| 名稱 | 用途 |
|---|---|
| `VITE_API_BASE_URL` | 後端網址 |
| `VITE_SUPABASE_ANON_KEY` | 上傳圖片到簽發網址時使用的公開 anon key |

**後端的密鑰不得出現在任何前端程式碼、commit、或 log 中。**

---

# 技術清單

| 用途 | 技術 |
|---|---|
| 後端 | Node.js · Express · TypeScript |
| 密碼雜湊 | bcrypt |
| 登入憑證 | jsonwebtoken |
| 防暴力破解 | express-rate-limit |
| 資料庫 | Supabase (Postgres) |
| 後端部署 | Render |
| 內容存取 | GitHub REST API（Contents · Git Data · Pull Requests） |
| 富文本 | Tiptap |
| HTML 消毒 | DOMPurify（前後端各一次） |

---

# 修改此系統時的約束

Claude Code 在改動 admin 相關程式碼時必須遵守：

```
1. GITHUB_TOKEN 只能存在於後端環境變數。
   任何將其傳送至前端、寫入回應、或記錄於 log 的程式碼皆不可接受。

2. 所有 GitHub 寫入操作必須產生 PR，不得直接推送至 main。
   PR 由人合併；唯一例外是 News（見「例外」一節）。

3. 所有 /api/content/* 端點必須驗證 JWT。

4. 使用者提供的 HTML 在後端寫入前必須再次消毒，
   不得僅依賴前端的 DOMPurify。

5. CORS 僅放行 ALLOWED_ORIGINS。

6. 不得新增公開註冊端點。

7. 錯誤回應不得包含資料庫錯誤訊息或 schema 資訊。
```

---

# 待辦

```
■ PAT 從 localStorage 移至 Render 環境變數
■ 新增 /api/content/* 端點，由後端代呼叫 GitHub
■ 前端移除所有 api.github.com 的直接呼叫
□ 現有 PAT 撤銷後重新簽發 fine-grained token（負責人操作，無法由程式碼確認）
■ JWT 有效期 12h → 2h
■ 後端加入 DOMPurify（isomorphic-dompurify）
■ 確認前端原始碼中不含任何 token 字串
```

**第一項與第四項是安全修正，優先於功能開發。**
