# Custom Print ERP — Storefront + Admin

React + TypeScript + Vite. The customer shop and the admin panel (`/admin`) in one app. Pairs with the `custom-print-backend` API. See **`CLAUDE.md`** for how it is put together.

## Setup
```bash
cp .env.example .env      # VITE_API_URL and how customers sign in
npm install
npm run dev               # http://localhost:5173 — the backend must be running
```

## Checks
```bash
npm run build             # type-check + production build (what Vercel runs)
npm run lint
```

Going live: `DEPLOY.md` in the backend repo.
