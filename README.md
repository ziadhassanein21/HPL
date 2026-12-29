# hplksa.com — NEW BASIC Company Website & AI Blog Automation

Next.js 16 (App Router, JavaScript) website for **NEW BASIC Company** (`https://hplksa.com`) with a validated Markdown blog layer and a self-hosted **n8n** workflow for human-approved Arabic article publishing.

## Quick Start (Website)

```bash
npm install
npm run dev
```

Useful scripts:
- `npm run validate:blog` — validates all Markdown articles in `content/blog/ar/` and `content/blog/en/` (slug format, required front matter, valid dates, local image existence, zero raw HTML, zero `[تحتاج تأكيد]` markers). Runs automatically on `prebuild`.
- `npm run test:publishing` — runs unit checks for Flow C validation, YAML escaping, `[تحتاج تأكيد]` blocking, duplicate-slug refusal, and safe retry (`skip_commit`).
- `npm run test:gemini` — runs one live structured-output test call against `GEMINI_MODEL` (default `gemini-helium`) when `GEMINI_API_KEY` is present in `.env.local` or process env. Pass `-- --model gemini-3.5-flash-lite` to test the lightweight fallback.
- `npm run lint` — runs ESLint (`eslint-config-next/core-web-vitals`).
- `npm run build` — runs `validate:blog` then `next build --webpack`.

## Blog Content Layer

- Existing bilingual articles live in `content/blog/ar/<slug>.md` and `content/blog/en/<slug>.md`.
- New automated articles are published exclusively to `content/blog/ar/<slug>.md`.
- Pages with no English translation automatically omit `hreflang="en"` from metadata/`sitemap.xml`, return `404` on `/en/blog/<slug>`, and send the header language button to `/en/blog`.
- Blog pages emit native server-rendered `<script type="application/ld+json">` tags (escaping `<` as `\u003c`) via `app/[lang]/blog/components/BlogJsonLd.js`.

## Phase 2: Self-Hosted n8n Blog Publishing Setup

### Deliverables
- `company-facts.md` — single source of truth for AI drafts (conservative verified facts only; no invented prices, warranties, certificates, or statistics).
- `automation/prompts/suggest-topics.md` — Prompt A (5 non-duplicate Arabic topics from real GSC queries).
- `automation/prompts/write-article.md` — Prompt B (800–1200 word pure Markdown draft using only `company-facts.md`).
- `automation/sheets/articles-template.csv` — Google Sheet header template for `Articles`.
- `automation/sheets/gsc-queries-template.csv` — sample header & rows for `GSC_Queries`.
- `automation/lib/publishing-core.mjs` — shared validation, safe YAML escaping, and safe-retry/idempotency logic.
- `automation/n8n/hpl-blog-publishing-workflow.json` — importable n8n workflow (no embedded credentials or secrets).
- `GUIDE-AR.md` — simple Arabic guide for the client.

### 1. Run Local n8n (Free, Self-Hosted)

```bash
npm install -g n8n
n8n start
```

Open `http://localhost:5678` in your browser and complete initial local owner setup.

To import the workflow via CLI:

```bash
n8n import:workflow --input="automation/n8n/hpl-blog-publishing-workflow.json"
n8n list:workflow
```

### 2. Gemini Model Choice & Configuration

`gemini-2.5-flash` was officially deprecated on **December 1, 2026** (removed from Google AI Studio; traffic auto-reroutes to `gemini-3.5-flash-lite`).

The workflow uses a single configurable field **`GEMINI_MODEL`** inside the **`Workflow Config`** node:
- Default: **`gemini-helium`** (stable, December 2026, free input/output on Google AI Studio Free Tier, native Structured Outputs).
- Lightweight fallback if you hit Free Tier rate limits (`429`): **`gemini-3.5-flash-lite`** (stable, free input/output, higher throughput).

> **Note:** On the Google AI Studio Free Tier, prompts/outputs may be used by Google to improve products. Never paste private credentials or sensitive customer data into prompts.

### 3. Add Credentials Inside n8n UI (Never Commit Keys)

1. **Google Gemini (PaLM) API** (HTTP Header Auth or `googlePalmApi` credential): create a free API key in [Google AI Studio](https://aistudio.google.com) and bind it to the Gemini HTTP Request nodes (header `x-goog-api-key`).
2. **Google Sheets OAuth2 API**: connect your Google account and paste the Sheet ID into `GOOGLE_SHEET_ID` inside `Workflow Config`. Create two tabs matching `ARTICLES_SHEET_NAME` (`Articles`) and `GSC_SHEET_NAME` (`GSC_Queries`) using the CSV templates in `automation/sheets/`.
3. **GitHub Header Auth (`Authorization: Bearer <TOKEN>`)**: create a **Fine-Grained Personal Access Token** scoped to **this repository only (`ziadhassanein21/HPL`)** with **`Contents: Read and write`** permission only.

### 4. Workflow Flows & Safe Retry Logic

- **Flow 0 (`Test Gemini Model`)**: run manually first to confirm your key and `GEMINI_MODEL` quota with Structured Outputs.
- **Flow A (Weekly / Manual — Suggest Topics)**: reads `GSC_Queries`, `Articles`, and `sitemap.xml`, calls Gemini with Retry/Backoff, deduplicates slugs/keywords, and appends 5 `suggested` rows.
- **Flow B (15-min / Manual — Draft Selected)**: processes rows with `status = selected` one at a time, fetches `company-facts.md` from GitHub, drafts an 800–1200 word Markdown article via Gemini with Retry/Backoff, and sets `status = drafted` (or `failed` with a readable `error`).
- **Flow C (15-min / Manual — Publish Approved)**:
  - Runs **only** on `status = approved`.
  - Immediately sets `status = publishing`.
  - Validates required fields, `slug` regex `^[a-z0-9-]+$`, zero raw HTML, zero `[تحتاج تأكيد]` markers, and verified internal `/ar/...` URLs.
  - Checks `GET /repos/{owner}/{repo}/contents/content/blog/ar/{slug}.md?ref={GITHUB_TARGET_BRANCH}` first:
    - **`404`**: commits new file via `PUT` with `JSON.stringify`-escaped YAML front matter.
    - **`200` + matching content** (`title`, `description`, `keyword`, normalized `body`): **skips the commit** and jumps straight to live URL verification (safe retry after timeout).
    - **`200` + different content**: **never overwrites**; sets `status = failed` with a duplicate-slug error.
  - Polls `${SITE_BASE_URL}/ar/blog/${slug}` with backoff (`followRedirect: false`) until real `HTTP 200` + `<article` HTML is returned, then sets `status = published` with `url` and `published_at`.

### 5. Testing on `test/publishing` vs Production

- By default, `Workflow Config` points to:
  - `GITHUB_TARGET_BRANCH`: `test/publishing`
  - `SITE_BASE_URL`: `https://hpl-git-test-publishing-zoxz8973-4706s-projects.vercel.app`
- **Important (Vercel Deployment Protection):** This Vercel project has `ssoProtection` enabled on `all_except_custom_domains`. Unauthenticated HTTP requests to `*.vercel.app` preview URLs return `302` to `vercel.com/sso-api`, whereas `https://hplksa.com` is public. Flow C detects this redirect immediately instead of treating it as a success. If you want n8n to poll a protected preview URL directly, configure a Vercel Protection Bypass Secret in Vercel Project Settings and pass it via the `x-vercel-protection-bypass` header (`VERCEL_PROTECTION_BYPASS_SECRET` in `Workflow Config`).
- **Never merge `test/publishing` into `main` or `feat/ai-blog-system`.** Only switch `GITHUB_TARGET_BRANCH` to `main` and `SITE_BASE_URL` to `https://hplksa.com` after you have verified and explicitly approved production publishing.
