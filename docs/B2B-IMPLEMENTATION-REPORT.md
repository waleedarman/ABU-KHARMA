# B2B Implementation Report

## Existing functionality reused

- `mockDb` (`abu-kharma-platform-v1`) remains the shared frontend store.
- `CommercialOrderService` is still the commercial order API, extended into one lifecycle.
- `InventoryService` reserve/release is used only after confirmation.
- `AdminService`, `AdminAuth`, admin layout, `DataTable`, `Drawer`, and Arabic admin i18n stay in place.
- `NotificationService` now also stores business and supplier notices. Admin notices still use `adminNotifications`.
- Retail catalog sizes and images from `src/data/products.js`.
- Existing logistics route `/demo-logistik` is the supplier portal. B2C fulfillment actions remain on that page.
- B2B auth, `/demo-b2b`, and company profile fields are unchanged.

## New features

- One commercial request can contain Qizha, Black Seed Oil, and the gift set, with catalog sizes, units, cartons, packaging notes, German address, and preferred date.
- Status lifecycle from pending review through completion, with separate payment, production, and shipment fields.
- Admin review, clarification, rejection, logistics quote request, offer draft/send/revision, simulated payment, agreement confirmation, inventory allocation, production, pickup readiness, shipment assignment, and invoice issue.
- Logistics partner login, quotation, pickup, tracking, customs, delivery, and proof of delivery.
- Business offer accept / revise / reject, receipt confirmation, issue report, and reorder draft.
- In-app notifications linked to the relevant record. No email or SMS is sent.

## Pages modified

- B2B layout and navigation.
- New operational pages: dashboard, products, product details, request builder, offers, orders, order detail, agreements, shipments, invoices, company account.
- Catalog cards browse only. Quantity and size are chosen on `/unternehmen/produkte/:slug` and collected on `/unternehmen/anfrage`.
- Admin B2B orders page rebuilt as a unified order file. Other admin pages were not redesigned.
- `/demo-logistik` extended. B2C tracking links remain.
- B2B AI route `/unternehmen/ki-berater` redirects to the dashboard. Implementation files are preserved.
- Old wholesale, checkout, confirmation, and tracking routes redirect into the new request/order flow.
- Homepage recipe CTAs on `/unternehmen` no longer open the B2B advisor. Retail `/ki-assistent` is unchanged.

## Services and models

Updated: `wholesaleConfig.js`, `CommercialOrderService.js`, `NotificationService.js`, `mockDb.js`, `AdminService.js`, `index.js`.

Added: `LogisticsAuth.js`.

Order records now carry `items`, `offers[]`, `agreement`, `payment`, `inventoryAllocation`, `shipment`, `activity`, and split statuses. Related maps: `logisticsQuoteRequests`, `logisticsQuotations`, `commercialAgreements`, `paymentRecords`, `supplierNotifications`.

## Commercial workflow

1. Business submits a request. Status `pending_review`. Inventory is not touched.
2. Admin reviews stock, may ask for clarification, reject with a reason, or request a logistics quote.
3. The assigned logistics supplier submits cost, duration, date, method, and conditions. The supplier cannot set product prices.
4. Admin saves a draft or sends a versioned offer.
5. Business accepts, rejects, or requests changes. Revisions stay on the same reference.
6. Offer acceptance generates an electronic commercial agreement from the accepted terms. Business and admin each record an approval timestamp. Both parties can download a PDF. Confirmation then requires both approvals and a simulated payment record. This is not a legal e-signature and not a real payment.
7. Inventory is reserved once at allocation. Production and packaging are updated by admin. Ready for pickup requires prior allocation.
8. Admin assigns the shipment. Supplier advances export and delivery and records proof of delivery.
9. Business confirms receipt or reports an issue. Confirmation completes the order. Reorder creates a new request draft and requires a new review.

## Role permissions

Frontend gates only:

- Business: own `b2b:{email}` orders.
- Admin: `AdminAuth` session.
- Logistics: `LogisticsAuth` session and matching `supplierId`.
- These checks are prototype restrictions, not production authorization.

## Removed or disabled

- Sample request entry points removed from live B2B navigation and product pages.
- Filtered/unfiltered wholesale oil options removed from the live catalog.
- Separate RFQ checkout is no longer the live path.
- B2B AI advisor links and route access are disabled. Source remains for later work.
- B2C AI assistant is unchanged.

## Testing results

Procurement redesign verification:

- `node scripts/verify-b2b-workflow.mjs` passed `AK-B2B-2026-0001`, including offer revision history, automatic agreement generation on acceptance, dual electronic approval timestamps, PDF content generation, payment gate, inventory allocation, supplier delivery, and receipt completion.
- B2C service verification still passed 20/20 with the Node loader.
- Browser click-through of the redesigned catalog, request builder, agreement preview, admin approval, and logistics shipment was stopped by the desktop session before those screens were exercised. Routes `/unternehmen/produkte`, `/unternehmen/produkte/qizha-paste`, `/unternehmen/anfrage`, `/demo-b2b`, `/admin/b2b-bestellungen`, and `/demo-logistik` returned HTTP 200.

Earlier pass:

- `npm run build` succeeded.
- `npm run lint` completed with existing warnings and no new errors that failed the command.
- `node scripts/verify-b2b-workflow.mjs` passed the shared lifecycle: request with 500 / 300 / 100 units, no inventory change on submit, duplicate prevention, MOQ rejection, admin gate, logistics quote, offer draft, revision versions, simulated payment gate, one-time inventory allocation, shipment progression, delivery proof, receipt confirmation, notifications, and persisted completed status.
- Existing B2C service script `scripts/verify-b2c-journey.mjs` passed 20/20 when run with the same Node resolver used for the B2B script. A plain `node scripts/verify-b2c-journey.mjs` failed on this machine because Node does not resolve extensionless local imports. That failure is the runner, not a B2C status regression.

Browser check: `/unternehmen` loaded, `/demo-b2b` signed in and opened the English dashboard with zeroed operational counts. The commercial request form, admin drawer, and logistics actions were not clicked through after the desktop session was stopped. Those UI paths are implemented but not claimed as fully visually verified.

## Remaining limitations

- No Supabase backend. Data lives in `localStorage`.
- MOQ, carton capacity, carton weight, and commercial unit prices are configurable demonstration values in `COMMERCIAL_RULES`.
- Legacy seeded orders with liter-based fields are normalized for display and are not rewritten.
- Supplier portal copy is German, matching the previous logistics demo.
- Admin overview still counts pending review through the shared status constants.

## Simulated functionality

- Payment records are marked simulated.
- Agreement text states that no legally binding electronic signature was processed.
- Logistics tracking is entered by the demo supplier, not a carrier API.
- Notifications are in-app only.

## Future Supabase integration

Map these collections to tables keyed by commercial order reference:

- companies / business profiles
- commercial_orders and commercial_order_items
- logistics_quote_requests and logistics_quotations
- commercial_offers
- agreements and payment_records
- production records and inventory movements
- shipment_assignments and tracking_events
- invoices
- notifications per role

Replace frontend role gates with Supabase Auth and row-level security. Keep status transitions in one server-side function so the three portals cannot diverge.
