# Abu Kharma × Supabase

Project: **abu-kharma** (`datesnkbnapyjpzyvmtc`) — region `eu-central-1`.

## Frontend env

Copy `.env.example` to `.env` and supply the project URL and publishable key locally:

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

## Test accounts

Create test users in the Supabase dashboard and assign roles through trusted server-side
administration. Do not commit account passwords or privileged credentials.
The admin gate uses `app_metadata.role` (and `profiles.account_type = admin` as fallback).

## Auth notes

- Public auth uses Supabase Auth (`src/auth/mockAuth.js` API kept for compatibility).
- Admin gate: `src/services/AdminAuth.js` rejects non-admin sessions.
- Inventory RPCs: `reserve_inventory` / `release_inventory` — **authenticated only** (SECURITY DEFINER, intentional for stock atomicity under RLS).

## AI Edge Function

Deployed as `ai-chat` (`/functions/v1/ai-chat`). Set secrets in the Supabase dashboard (Edge Functions → Secrets):

- `GROQ_API_KEY`
- `GROQ_MODEL` (optional, default `openai/gpt-oss-120b`)

Local Vite still serves `/api/ai/chat` from `GROQ_API_KEY` in `.env` as a fallback.
