# Deploying the Milk Collector demo (static only)

This project is a **single-page app**. All data lives in the browser **`localStorage`** (key `milk-collector-local-v1`). There is **no API server**.

## Build

From the repo root:

```bash
npm install
npm run build
```

Upload the contents of **`dist`** to any static host.

## Vercel

1. Import the repo.
2. Leave **Root Directory** empty (repo root).
3. Framework: **Vite** (auto-detected), or rely on the included **`vercel.json`**.
4. Deploy — no environment variables required.

The included **`vercel.json`** adds SPA fallback so React Router routes work on refresh.

## Netlify / GitHub Pages / Cloudflare Pages

Point the site root at **`dist`** after `npm run build`, and configure **SPA fallback** to `index.html` (same idea as Vercel rewrites).

## Note for testers

Each browser profile has **its own** data. Sharing a URL does **not** share farmers or collections — it only shares the app UI.
