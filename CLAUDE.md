# Custom Print ERP — Frontend (Storefront + Admin)

React + TypeScript + Vite. Two apps in one: a VistaPrint-style **customer storefront** and a full **ERP admin panel**. Pairs with the `custom-print-backend` API.

## Run
```bash
npm install
npm run dev        # vite → http://localhost:5173
```
Backend must be running at `http://localhost:4000` (see the backend repo). Admin at `/admin` (owner login: see the backend README).

## Env (.env — see .env.example)
- `VITE_API_URL` (backend address, no trailing slash), `VITE_LOCAL_AUTH=true` for our own customer accounts, or `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`.

## Layout
- `src/App.tsx` — storefront routes; the admin (`src/admin/AdminApp.tsx`) is a separate lazy chunk under `/admin/*`. `FULLSCREEN_PATHS` hides navbar/footer (editor, review, checkout, admin, etc.).
- `src/customer/pages/*` — storefront. `src/admin/pages/*` — ERP admin (one page per nav item). `src/admin/components/AdminLayout.tsx` — sidebar + topbar + route guard. `src/shared/components/product-editor/*` — the design editor.
- `src/lib/api.ts` — `api.get/post/patch/delete` (sends the internal JWT as Bearer), plus `loginInternal`, `fetchMe`, `updateMyAccount`, `posVerify`, `posLogin`, token helpers (localStorage `inkora_admin_token`).

## Admin auth + rights (internal = our DB, NOT Supabase)
- `src/admin/lib/AuthContext.tsx` — `AuthProvider` + `useAuth()` → `{ user, can(key), logout }`. `can()` = owner bypasses, else `permissions.includes(key)`.
- `src/admin/lib/rights.ts` — **single source of truth** for grantable rights: `PAGE_RIGHTS` (grouped, key = route path after `/admin/`), `FEATURE_RIGHTS` (feature.* fraud toggles), `PRESETS` (Sales/Warehouse/Finance/Purchasing/Viewer starting points).
- Owner assigns per-employee rights in **Employees → Access** (`AccessModal` in `EmployeesPage.tsx`): login email/password/PIN, Owner toggle, page checklist, feature toggles, POS counter dropdown.
- **Nav + routes filter by rights** (`AdminLayout` `canSeePage`): sidebar shows only granted pages; the route guard blocks direct-URL access; owner sees all. Special cases: a user with an assigned POS counter auto-gets **POS Terminal**; **My Jobs** shows for non-owners only; base `/admin` (Dashboard) needs the `dashboard` right (else AdminGate redirects to their first available page).
- On login → navigate to `/admin` (Dashboard), or first available page if no dashboard right.
- **My Jobs** (`MyJobsPage.tsx`, `/admin/my-jobs`): worker's own assigned jobs — Start/Mark-Done + log materials from the order's warehouse. Not shown to owner.
- Self-service **My Account** (sidebar footer, `AccountSettingsModal.tsx`): change own username/password/POS password. This is also the owner's password-change UI.

## Storefront buy flow (see backend for the order engine)
- Products, prices, options and pictures come from the API. `COPY` in `ProductDetailPage.tsx` is only extra selling text for the starter products. `lib/shopProducts.ts` = suggestions; `lib/productConfigurator.ts` = options and price (must match the backend's rule).
- **Designs and chosen files** are kept in IndexedDB (`lib/designs.ts`) under a `designId` on the cart line, and uploaded at checkout. localStorage is too small for them.
- Product with `editorTemplate`: "Design it" → `/editor?design=` → `/review?design=` → cart. Without: choose a file → cart, or "Order now".
- Editor templates: `src/shared/components/product-editor/templates.ts`; print files are drawn by `render.ts` at 300 DPI.
- Checkout (`CheckoutPage.tsx`) → `POST /customer/orders`; card → provider page → `/orders/:id/confirmation`.
- Shop texts (about, shipping, privacy, terms…), social links, gallery and promo are written in Admin → Storefront. Empty = no link. Don't hard-code claims, reviews or contact details.

## Design conventions (admin pages)
- Font: Poppins. Dark `#0F172A`, blue `#3B82F6`/`#1D4ED8`, green `#10B981`. Pages use `AdminLayout` + shared `Table`/`Badge`/`StatCard`/`StatGrid`/`SearchInput`. Money is AED, VAT-inclusive.
- Light theme only (`color-scheme: light`): panels have fixed white backgrounds.

## Gotchas
- `tsconfig` has `noUnusedLocals`/`noUnusedParameters` — remove unused imports/vars or the build fails.
- Vite's oxc parser is stricter than `tsc` — e.g. a duplicate named import compiles under `tsc` but 500s Vite and blanks the app. If the screen goes blank with a 500, check for duplicate imports.
- `npm run build` = `tsc -b && vite build`, also on Vercel: a type error stops the deploy.

## Known gaps / TODO
- Lint still reports `react-hooks/set-state-in-effect` on pages that load data in an effect; new code should avoid adding more.
- Reordering a designed product does not bring the old artwork back.
- Delivery Notes, Bills of Materials, Manufacturing and Promotions are view-only pages.
