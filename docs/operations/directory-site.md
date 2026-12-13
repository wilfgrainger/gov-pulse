# public-data.org directory site

Since November 2026 public-data.org serves a static directory of where to find
UK government data. The evidence application (Next.js, Workers, KV, Queues)
remains in this repository but is not deployed; its Cloudflare resources were
removed.

- Data: `app/lib/govDataDirectory.ts` (shared with the app's `/find-data/` page).
- Renderer: `directory/render.mjs`, CLI `directory/build.mjs` (Node 24+).
- Output: `directory/dist/` — `index.html`, `404.html`, `favicon.svg`,
  `og.png`, `apple-touch-icon.png`, `directory.json` and `directory.csv` (the
  whole list as open data), `robots.txt`, `sitemap.xml`, `_headers` (HSTS, and a
  CSP whose `script-src` is the SHA-256 of the one inline script, so no
  third-party or injected script can run) and `_redirects`.
- Share card and touch icon: committed PNGs in `directory/assets/`, drawn by
  `directory/og.mjs` with Playwright Chromium. Rerun it when the brand or the
  headline counts change (`CHROMIUM_PATH=/path/to/chromium node directory/og.mjs`
  if the pinned browser is not installed).
- Look: "liquid glass" surfaces ported from
  [bilalgursen/liquid-glass](https://github.com/bilalgursen/liquid-glass) (MIT;
  the attribution sits in the page's CSS) to plain CSS. Chromium also gets an
  SVG displacement filter for rim refraction on the masthead and finder. Every
  glass surface keeps a tint opaque enough for 4.5:1 text contrast, and turns
  solid under `prefers-reduced-transparency` and `prefers-contrast: more`.
- Finder: search with synonyms and one-typo tolerance, nation, access route
  (API, Download, Map, Dashboard, Request) and official-only filters, all kept in
  the URL (`?q=&nation=&access=&official=1`).
- Tests: `tests/unit/directorySite.test.ts`, `tests/unit/directoryWorker.test.ts`,
  and `npm run directory:check` (builds, serves the Pages worker with its real
  headers and drives it in Chromium: CSP, filters, layout, target sizes, axe).

## Deploy

Cloudflare Pages project `public-data-org` (production branch `main`, direct
upload; custom domains `public-data.org`, `www.public-data.org`).

```bash
npm run directory:build
npx wrangler pages deploy directory/dist --project-name public-data-org --branch main --commit-hash "$(git rev-parse HEAD)"
```

Needs `CLOUDFLARE_API_TOKEN` (Pages edit) and `CLOUDFLARE_ACCOUNT_ID`.

Where static asset upload is unavailable (it needs a short-lived upload JWT in
the `Authorization` header, which a credential-injecting proxy overwrites),
deploy `directory/dist-worker/_worker.js` instead. The build writes it
alongside `dist/`; it embeds every page and applies the same `_headers` and
`_redirects` (tested in `tests/unit/directoryWorker.test.ts`). Send it as the
`_worker.js` part of a `POST /accounts/:id/pages/projects/public-data-org/deployments`
multipart request with `manifest` `{}` and `branch` `main`. Deploy to a
preview branch first and check `https://<branch>.public-data-org.pages.dev`.

A manifest that lists file hashes without uploading them deploys
"successfully" but serves HTTP 500 for every path. Never do that to `main`.
Roll back by promoting an earlier deployment in the Pages dashboard.

## Adding a source

Add an entry to the right category in `app/lib/govDataDirectory.ts` with the
publisher's own HTTPS URL, conservative coverage, access modes and
`owner: "independent"` for anything not run by a public body. Run
`npm run test` and check the link resolves.
