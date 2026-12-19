# ABU KHARMA — From Nablus to Germany

**An AI-enhanced e-commerce, B2B export, and marketing intelligence platform.**

A hackathon project designed to support Abu Kharma's proposed expansion into the German market, introducing Palestinian black seed products through a multilingual digital storefront, business ordering, local fulfillment, international logistics, and data-driven marketing.

[Explore the website](https://abu-kharma.vercel.app/)

---

## Overview

Entering a new market requires more than an online store. Customers need to understand unfamiliar products, businesses need a reliable wholesale purchasing process, and management needs visibility into demand, inventory, and marketing performance.

ABU KHARMA brings these needs together in one platform, connecting the product discovery experience to purchasing, fulfillment, customer retention, and business decision-making.

The product collection includes **Qizha (black seed paste), black seed oil, and gift sets**, presented with a visual identity inspired by Nablus and Palestinian heritage.

## Key Features

### B2C — Consumer Commerce

- Multilingual storefront with product information, sizes, pricing, and availability.
- Shopping cart, guest checkout, registered checkout, and simulated payment.
- Automatic routing of confirmed consumer orders to the logistics partner in Germany.
- Order tracking and delivery status updates.
- Welcome game with a first-purchase discount.
- Digital loyalty cards that reward eligible delivered orders.

### B2B — Wholesale & Export

A dedicated purchasing workflow for businesses in Germany:

1. Submit a commercial request with products, quantities, and delivery requirements.
2. Receive a tailored quotation from Abu Kharma.
3. Accept, reject, or request revisions to the quotation.
4. Approve a commercial agreement and fulfill simulated payment conditions.
5. Reserve inventory in Palestine and prepare the order.
6. Assign the ready shipment to the logistics partner for international delivery.
7. Track the shipment and confirm receipt.

Quotation versioning, quantity validation, inventory controls, and agreement/invoice consistency support the commercial workflow.

### AI-Powered Assistants

Three role-specific AI experiences support different needs within the same platform.

| Assistant | Audience | Purpose |
| --- | --- | --- |
| **Consumer AI Assistant** | B2C customers | Product discovery, recipe suggestions, and practical culinary uses for Qizha and black seed oil. |
| **Business AI Assistant** | B2B customers | Commercial product guidance, wholesale inquiries, and assistance understanding ordering and supply options. |
| **Admin AI Assistant** | Abu Kharma management | Questions about dashboard indicators, sales, inventory, and operational data. |

AI responses are intended to assist users and management, not automatically issue binding quotations, approve orders, or change inventory. AI availability depends on configured model access. The business assistant is included in the project scope; verify that its entry point and model integration are enabled in the deployed build.

### Marketing & Customer Growth

- **Gamification:** an optional welcome game encourages first-time purchases.
- **Loyalty:** eligible delivered orders earn digital stamps and unlock rewards.
- **Refer a Friend:** registered consumer accounts share a personal referral link. An eligible new customer must sign in and complete a first delivered purchase before referral points become redeemable.
- **Referral rewards:** configurable tiers include 10%, 20%, and 50% discounts, as well as an eligible free product.
- **Abandoned Cart Recovery:** saved carts, return reminders, recovery coupons, and recovery performance indicators.

Referral points remain pending until delivery, helping prevent duplicate and premature rewards. Guest checkout remains available for ordinary purchases without referral rewards.

### Market Intelligence

An administrative analytics workspace supports the proposed German market expansion.

| Module | Capabilities |
| --- | --- |
| Demand Intelligence | Sales trends, demand projections, stock coverage, low-stock alerts, and replenishment recommendations. |
| Market Analytics | Geographic demand analysis, city-level comparisons, product performance, and customer insights. |
| Campaign Performance | Campaign management, conversions, acquisition cost (CAC), and return on ad spend (ROAS). |
| Customer Growth | Referral performance, rewards, abandoned carts, and recovered revenue. |

Replenishment recommendations connect directly to the stock-transfer workflow for management review. Demonstration analytics are clearly identified as simulated market data and kept separate from operational inventory.

### Inventory & Logistics

The platform separates stock in Palestine (PS) and Germany (DE) and supports three fulfillment flows.

| Flow | Origin | Destination | Assignment |
| --- | --- | --- | --- |
| B2C | German local inventory | Consumer in Germany | Automatic |
| B2B | Abu Kharma, Palestine | Business in Germany | Manual, after preparation |
| Stock replenishment | Palestine | German inventory | Management-approved transfer |

The logistics partner has an independent dashboard for assigned consumer orders, commercial shipments, and inventory replenishments.

Internal stock transfers reserve or deduct the appropriate source inventory and credit the German stock only upon confirmed arrival. They do not create retail sales, commercial invoices, or loyalty rewards.

## System Roles

| Role | Access |
| --- | --- |
| Consumer (B2C) | Shop, checkout, orders, loyalty, referrals, and consumer AI. |
| Business (B2B) | Wholesale catalog, quotations, agreements, shipping progress, and business AI. |
| Administrator | Products, orders, inventory, agreements, customers, marketing analytics, replenishment, and admin AI. |
| Logistics Partner | Assigned shipments, preparation or pickup, transit, delivery, and issue reporting. |

## Architecture

```mermaid
flowchart LR
    B2C[Consumer storefront]
    B2B[Business portal]
    ADM[Admin dashboard]
    LOG[Logistics dashboard]
    API[Application services]
    DB[(Supabase)]
    AI[AI model gateway]

    B2C --> API
    B2B --> API
    ADM --> API
    LOG --> API
    API --> DB
    API --> AI
```

Shared application services connect the role-specific interfaces to persistent data, authorization, order transitions, and inventory operations.

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React, Vite, Tailwind CSS |
| Backend & database | Supabase, PostgreSQL |
| Authentication & authorization | Supabase Auth, role-based access, Row Level Security (RLS) |
| Business operations | Application services and database RPCs |
| AI | Groq-backed model integration (configuration required) |
| End-to-end testing | Browser-based scenario testing / Playwright |
| Deployment | Vercel |
| Localization | German, English, Arabic (RTL) |

## Getting Started

### Prerequisites

- Node.js and npm
- Access to a configured Supabase project
- AI service credentials if the AI features are required

### Local development

From the repository root:

```bash
npm install
npm run dev
```

Configure the environment variables expected by the repository using its existing environment template or configuration. Apply the project's Supabase migrations and provision authorized demo accounts before testing database-dependent features.

Do not commit private credentials, service-role keys, AI API keys, or demo account passwords. Keep server-side secrets outside the browser bundle.

### Build & lint

```bash
npm run build
npm run lint
```

## Quality Assurance

Development verification has focused on:

- B2C and B2B end-to-end order flows.
- Role-based authorization and shipment visibility.
- Inventory reservation, cancellation, and replenishment consistency.
- Delivery synchronization and duplicate reward prevention.
- Guest checkout and referral eligibility.
- Referral coupon calculation and redemption.
- Multilingual interfaces and responsive layouts.

Reported development checks include successful B2C/B2B and replenishment scenarios, as well as a **27/27 referral workflow test result** after guest checkout and coupon issues were corrected. These are reported scenario results, not a guarantee of complete test coverage or production readiness.

## Project Status

This project is a **functional hackathon prototype** supporting a proposed market-entry strategy. Supabase-backed workflows are implemented, while payments, commercial agreement approvals, logistics events, and market analytics include simulation or demonstration data.

A production rollout would require commercial and logistics agreements, payment and carrier integrations, legal and operational review, security validation, and real-market analytics.

---

**Palestinian heritage. Digital commerce. Global ambition.**

ABU KHARMA — Nablus, since 1918.
