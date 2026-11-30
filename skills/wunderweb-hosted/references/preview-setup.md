# Preview build setup (Astro)

These are the changes that turn the scaffold from `wunderweb init --astro`
into a site the hosted editor can frame. Reference implementation:
[`examples/astro`](https://github.com/wunderwerkio/wunderweb/tree/main/examples/astro).
Decision record: [ADR 0004, preview
mode](https://github.com/wunderwerkio/wunderweb/blob/main/docs/decisions/0004-astro-adapter.md#amendment-2026-11-19-preview-mode-wunderweb).

## `astro.config.mjs`

```js
import node from "@astrojs/node";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import wunderweb, { previewBuild } from "@wunderweb/astro";
import { defineConfig } from "astro/config";

// One commit, two outputs: `astro build` is the static site (dist/);
// WUNDERWEB_PREVIEW=1 builds the preview server (dist-preview/).
const preview = previewBuild();

export default defineConfig({
	server: { port: 3000 },
	outDir: preview ? "dist-preview" : "dist",
	...(preview ? { adapter: node({ mode: "standalone" }) } : {}),
	integrations: [
		react(),
		wunderweb({
			// Every route besides the content route that reads content.
			// A path with no matching route fails the build.
			previewRoutes: ["src/pages/sitemap.xml.ts"],
			// purgeCss: true is fine: it steps aside in the preview build.
		}),
	],
	vite: { plugins: [tailwindcss()] },
});
```

Install the adapter: `npm install @astrojs/node`. The preview build must
be a Node server (`node dist-preview/server/entry.mjs`). A site that
already uses `@astrojs/node` in production keeps it for both builds and
only switches `outDir`.

## `src/pages/[...slug].astro`

Pass the request, and mark the responses:

```astro
---
import { getStaticPaths as contentPaths, loadPage, previewHeaders } from "@wunderweb/astro";
// … Head, Page, createRegistry, components as scaffolded

export const getStaticPaths = () => contentPaths(); // ignored in a preview build

// The request picks the source: the files, or the preview's content service.
const page = await loadPage(Astro.params.slug, { request: Astro.request });
previewHeaders(Astro.response.headers);
if (!page) {
	return new Response(null, { status: 404, headers: previewHeaders(new Headers()) });
}
---
```

Outside a preview build, `previewHeaders` does nothing, and the request
makes no difference: the static build reads the files as before.

## Other routes that read content

```astro
---
import { previewHeaders, sourceFor } from "@wunderweb/astro";
const index = await sourceFor(Astro.request).index(); // never sourceFor() without the request
previewHeaders(Astro.response.headers);
---
```

`export const GET = createSitemap();` already takes the request's
source. List each of these routes in `previewRoutes`.

## Check it locally

```sh
npm run build                                 # static site still builds, dist/
WUNDERWEB_PREVIEW=1 npx astro build           # preview server builds, dist-preview/
```

The preview server needs `WUNDERWEB_CONTENT_URL` and a preview token at
run time, which only the hosted service provides. Locally, check that
both builds succeed; check the framed page in the editor once the site is
connected.

## Behavior that differs in the preview

- No CSS purge, so every token works live.
- No responsive image copies and no consent banner inside the editor's
  frame.
- Responses are `no-store` and `noindex`.
- Site code runs on the preview host too, with unpublished content.
  Check `isPreview` (from `@wunderweb/astro`) in server code that has side
  effects. For example, form endpoints should log instead of sending
  e-mails or creating leads. Load tracking only on production hosts
  (consent `hosts` does this for its tags).
