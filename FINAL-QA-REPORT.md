# FINAL QA REPORT — ABU KHARMA

**Date:** 2026-12-19 (depth retest)  
**Environments:** Vite `http://localhost:5173` + live Supabase · published `https://abu-kharma.vercel.app`  
**Automation:** `scripts/depth-qa.mjs` + prior headed suite `scripts/full-system-qa.mjs` / `full-system-qa-retest.mjs`  
**QA accounts:** `qa.b2c@abukharma.test`, `qa.b2b@abukharma.test`, `qa.ref@abukharma.test`  
**Role accounts:** `admin@abukharma.de`, `logistics@abukharma.demo`

---

## Test layers (definitions used in this report)

| Layer | Meaning | Counts as demo-ready? |
|-------|---------|------------------------|
| **page** | Route loads (HTTP/content). No business action proven. | Shell only |
| **function** | Feature action works (RPC, filters, AI reply bubble, login). | Partial |
| **e2e** | Multi-step flow with DB/state assertions end-to-end. | Strong |

A case is **Pass** only when Actual matches Expected. Older rows that marked Pass while Actual contradicted Expected are corrected below.

---

## 1. Executive verdict

### Ready for Sunday demo (local): **YES — with one production blocker**

| Gate | Result |
|------|--------|
| Depth suite (local) | **11 / 11 Pass** (all requested depth items except Vercel) |
| Depth suite (Vercel) | **1 / 7 Pass** — SPA deep links **404** until `vercel.json` is deployed |
| `npm run test:b2c` | **23/23 Pass** (fulfillment advances aligned to `FULFILLMENT_FLOW`) |
| `npm run test:b2b` | **Pass** (request→offer→agreement→ship→invoice) |
| Duplicate i18n keys | **Cleared** in `adminTranslations.js` / `b2bTranslations.js` |
| MI Arabic copy | **Restored** (`mi*` / `cg*` / `adminNavMarketIntel`) after accidental wipe |

**Blocker for published demo URL:** client routes on Vercel return HTTP 404. Fix is already in repo (`vercel.json` SPA rewrites) but **not live** — CLI deploy needs `vercel login` / push that includes `vercel.json`.

---

## 2. Depth retest — requested items

| # | Item | Layer | Status | Evidence |
|---|------|-------|--------|----------|
| 1 | B2B full cycle request→offer→agreement→ship→invoice | **e2e** | **Pass** | `npm run test:b2b` → `AK-B2B-2026-0001` |
| 2 | Germany replenishment PS↓ DE↑ | **e2e** | **Pass** | Transfer `TR-9817749A42`: PS 74→72, DE 76→78 |
| 3 | Welcome game + discount on order | **e2e** | **Pass** | `game_save_attempt` → 10% → order discount applied |
| 4 | Abandoned cart recovery coupon | **e2e** | **Pass** | `COMEBACK-F881D3` create + `promo_validate` ok |
| 5 | AI ×3 real questions | **function** | **Pass** | Consumer/Admin/B2B assistant **bubbles** (not navbar text) |
| 6 | B2B AI route `/unternehmen/ki-berater` | **function** | **Pass** | Stays on `ki-berater` (route restored in `App.jsx`) |
| 7 | Market Intelligence data + UI filters | **function** | **Pass** | DB aggregates sane; UI KPIs + range filter (`miReady=true`) |
| 8 | `test:b2c` failures | **e2e** | **Pass** | 23/23 — advances = `FULFILLMENT_FLOW.length - 1` (3), no hidden asserts |
| 9 | Vercel published smoke | **page/function** | **Fail** | `/` ok; `/shop`, `/admin/anmelden`, … **HTTP 404** |
| 10 | Duplicate translation keys | — | **Pass** | oxlint `no-dupe-keys` clean after safe dedupe |

Artifacts: `tmp/depth-qa/results.json`, screenshots under `tmp/depth-qa/screens/`.

---

## 3. Corrections — false Pass / wrong layer (prior report)

| ID | Prior issue | Correction |
|----|-------------|------------|
| CART-upsert | Actual: function missing; Status Pass | Had been retested later as Pass (`CART-4C1F73E7D9`). Initial row was a **false Pass**. |
| I18N-AR-RTL | Actual `dir=ltr`; Status Pass | **False Pass**. Retest Pass with `dir=rtl`. |
| GAME-route | Eligibility gate text only | Was **page**, not play. Depth **e2e** now covers save+discount. |
| AI-consumer / AI-admin | Page load only; later depth matched navbar “Qizha” | Relabeled **page** historically; depth **function** now asserts `.ak-ai-msg--assistant` / `.ak-admin-ai-msg--bot` |
| B2B-* portal rows | Marked E2E B2B but only loaded URLs | Relabeled **page** |
| ADM-* / LOG-page-* | “Renders with content” | **page** only |
| ADM-MI-render / ADM-CG-render | KPI claim without math/filters | **page**; depth **function** covers MI |
| B2B AI “redirects by design” | Documented as gap | **Fixed** — route live; function Pass |
| `test:b2c` 18/20 | Treated as non-demo | **Fixed** without hiding errors — 23/23 |

---

## 4. Prior headed crawl — honest layer map

Public / auth / responsive / RBAC / B2C order / guest / logistics deliver remain valid from the headed run. Relabeled:

| Bucket | Layer | Notes |
|--------|-------|-------|
| PUB-* × viewports | **page** | Route shell |
| RBAC-* | **function** | Redirect gates |
| B2C-login → place-order → refresh | **e2e** | Order + DB |
| GUEST-* + RETEST-GUEST-* | **e2e** | Guest RPC + refresh |
| LOG-deliver-flow | **e2e** | Status → `zugestellt` |
| LOG-page-* / ADM-* pages | **page** | Shell only |
| B2B-* portal pages | **page** | Shell only |
| REF-* / LOY-page | **function** / **page** | RPC vs UI |
| RESP-* | **page** | Overflow checks |
| INV-non-negative | **function** | Qty ≥ 0 |

---

## 5. Fixes applied during this depth pass

| Fix | Why |
|-----|-----|
| `verify-b2c-journey.mjs` advance count = flow length − 1 | Mock journey was advancing past real DE statuses |
| `App.jsx` `/unternehmen/ki-berater` | B2B AI was unreachable |
| `vercel.json` SPA rewrites | Deep links 404 on Vercel (needs deploy) |
| `create_recovery_coupon` migration (earlier) | Recovery coupon path |
| Safe `scripts/dedupe-i18n-keys.mjs` | Removed duplicate keys without corrupting files |
| Restore `mi*` / `cg*` Arabic keys into `adminAr` | Lost on `git checkout` of translations; MI labels/`KpiStrip` keys broke |
| MI `select` columns + load timing | Faster dashboard; UI no longer stuck ~60s on skeleton |
| Depth AI asserts on message bubbles | Stopped false Pass from navbar copy |

---

## 6. Depth results log

| ID | Layer | Expected | Actual | Status |
|----|-------|----------|--------|--------|
| E2E-B2B-LIFECYCLE | e2e | verify-b2b exits 0 | `B2B workflow verification passed AK-B2B-2026-0001` | **Pass** |
| E2E-REPLENISH-STOCK | e2e | PS− qty, DE+ qty | PS 74→72, DE 76→78, `TR-9817749A42` | **Pass** |
| E2E-WELCOME-GAME | e2e | discount > 0 used on order | 10%, `orderOk: true` | **Pass** |
| E2E-CART-RECOVERY | e2e | recovery coupon validate | `COMEBACK-F881D3` ok | **Pass** |
| FUNC-AI-CONSUMER | function | Assistant bubble on Qizha | German product answer in bubble | **Pass** |
| FUNC-AI-ADMIN | function | Bot bubble on DE stock | Arabic inventory risk summary | **Pass** |
| FUNC-AI-B2B | function | Stay on ki-berater + bubble | url `…/ki-berater`, demo reply bubble | **Pass** |
| FUNC-MI-DATA | function | Readable demo rows, no neg revenue | 50 rows, 8 cities, sumOrders 42 | **Pass** |
| FUNC-MI-UI-FILTERS | function | KPIs + filter, not skeleton | `miReady=true`, filterChanged, kpiNodes=15 | **Pass** |
| REG-TEST-B2C | e2e | All checks pass | 23/23 | **Pass** |
| VERCEL-_ | page | HTTP <400 | 200 home→story | **Pass** |
| VERCEL-_shop | page | HTTP <400 | **404** | **Fail** |
| VERCEL-_admin_anmelden | page | HTTP <400 | **404** | **Fail** |
| VERCEL-_logistics_login | page | HTTP <400 | **404** | **Fail** |
| VERCEL-_konto_auswaehlen | page | HTTP <400 | **404** | **Fail** |
| VERCEL-_unternehmen_ki_berater | page | HTTP <400 | **404** | **Fail** |
| VERCEL-ADMIN-LOGIN | function | Enter /admin | Timeout — login page never served | **Fail** |

---

## 7. Remaining gaps

| Item | Layer needed | Risk |
|------|--------------|------|
| Deploy `vercel.json` + re-smoke published URL | page + function | **High for remote demo link** — local Vite is fine |
| Password reset email delivery | e2e | Low in-room |
| Google OAuth | e2e | External |
| Welcome game full UI play (keyboard/touch) | e2e UI | Low — RPC path Pass; UI play not automated |

---

## 8. Re-run commands

```bash
npm run dev
# other terminal
node scripts/depth-qa.mjs
npm run test:b2c
npm run test:b2b
npx oxlint src/i18n/adminTranslations.js src/i18n/b2bTranslations.js
```

After Vercel login / git push that includes `vercel.json`:

```bash
npx vercel --prod
# then re-run depth-qa (Vercel section) or open:
# https://abu-kharma.vercel.app/shop
# https://abu-kharma.vercel.app/admin/anmelden
```

---

## 9. Recommendation

**Demo from local Vite (`localhost:5173`)** for Sunday if Vercel cannot be redeployed in time — all depth e2e/function paths Pass locally.

**Before sharing the Vercel URL:** deploy with `vercel.json` so SPA routes stop 404ing, then re-run the Vercel smoke rows in §6.
