# Abu Kharma × Supabase

Project: **abu-kharma** (`datesnkbnapyjpzyvmtc`) — region `eu-central-1`.

## Frontend env

Copy `.env.example` → `.env` (already wired for this project in local `.env`, gitignored):

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY` (or legacy `VITE_SUPABASE_ANON_KEY`)

Never put the **service_role** key in the Vite client.

## What is live in Postgres

| Table | Purpose |
|-------|---------|
| `profiles` | User profile + account_type (`b2c` / `b2b` / `admin`) |
| `products` / `product_sizes` | Catalog (seeded) |
| `inventory` / `inventory_movements` | Stock |
| `orders` / `order_items` / `order_status_history` | B2C orders |
| `addresses` | Saved addresses |
| `loyalty_accounts` | Stamp card |
| `game_attempts` | Welcome-game reward |
| `commercial_orders` | B2B commercial flow |
| `notifications` | In-app notifications |
| `platform_settings` | Store / loyalty / game / seasonal |
| `admin_activity` | Admin audit log |

RLS is enabled on all of the above. Admin checks use `app_metadata.role` (and `profiles.account_type = 'admin'` as fallback).

## Bootstrap test accounts (seeded)

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@abukharma.de` | `Admin123!` |
| B2C | `buyer@abukharma.de` | `Buyer123!` |
| B2B | `business@abukharma.de` | `Business123!` |

Admin gate uses `app_metadata.role = superadmin` (and `profiles.account_type = admin`).

## Auth notes

- Public auth uses Supabase Auth (`src/auth/mockAuth.js` API kept for compatibility).
- Admin gate: `src/services/AdminAuth.js` rejects non-admin sessions.
- Inventory RPCs: `reserve_inventory` / `release_inventory` — **authenticated only** (SECURITY DEFINER, intentional for stock atomicity under RLS).

## AI Edge Function

Deployed as `ai-chat` (`/functions/v1/ai-chat`). Set secrets in the Supabase dashboard (Edge Functions → Secrets):

- `GROQ_API_KEY`
- `GROQ_MODEL` (optional, default `openai/gpt-oss-120b`)

Local Vite still serves `/api/ai/chat` from `GROQ_API_KEY` in `.env` as a fallback.
