# Production: images, consent, CSS, CI, deployment, Next.js

The full details are in the
[wunderweb README](https://github.com/wunderwerkio/wunderweb#readme). This
file covers what a site usually needs before launch.

## Images

- `<Page>` gives the page's first block priority: its background image
  loads eagerly with `fetchpriority="high"`, and every other image loads
  lazily. Put the hero image in the first block.
- **Responsive copies (Astro):** in `src/pages/[...slug].astro`:

  ```astro
  import { getImage, inferRemoteSize } from "astro:assets";
  import { loadPage, responsiveImages } from "@wunderweb/astro";
  const loaded = await loadPage(Astro.params.slug);
  if (!loaded) return new Response(null, { status: 404 });
  const page = await responsiveImages(loaded, { getImage, inferRemoteSize });
  ```

  Add the asset host to `image.domains` in `astro.config.mjs`.
- **imgproxy instead of build-time copies** (ADR 0007): create the
  transformer once, in a module of its own, and pass it in the third
  argument:

  ```ts
  // src/images.ts
  import { inferRemoteSize } from "astro:assets";
  import { imgproxyTransformer } from "@wunderweb/astro";
  export const transformer = imgproxyTransformer({ key, salt, size: inferRemoteSize });
  // [...slug].astro: responsiveImages(loaded, { getImage, inferRemoteSize }, { transformer })
  ```

  `key` and `salt` are build secrets. Read them from environment variables
  or CI secrets, keep them out of git, and import that module only in
  server code.
- Blocks draw images through `MediaElement` or `imageSrcSet(asset, box)`
  (see blocks.md).

## Consent

A `consent:` section in `wunderweb.config.yaml` adds a banner, settings, a
gate for third-party media, Google Consent Mode v2 and the Meta Pixel (ADR
0005; the README has the full block). In Astro, add
`<ConsentHead page={page} />` right after `<meta charset>` and
`<Consent page={page} />` first in `<body>`. Both come from
`@wunderweb/astro/ConsentHead.astro` and `…/Consent.astro`. Tags load only
on the hosts listed in `hosts`. To open the settings, use
`consent:settings` as a link URL, for example in the footer.

## CSS size

The generated CSS keeps every token at every breakpoint. In Astro,
`wunderweb({ purgeCss: true })` removes the rules no built page uses. As a
result, a class that a browser script adds must be written out literally
in that script.

## CI

Run these on every pull request:

```sh
npx wunderweb generate --check   # generated/ matches theme, blocks and site CSS
npx wunderweb format --check     # content YAML in canonical form, every block has an id
npx wunderweb lint --quiet       # content valid
npm run build
```

CI needs no registry access, because installed blocks are committed.

## Deployment

`astro build` writes a static site to `dist/`. Any static host serves it.
You need a server adapter (for example `@astrojs/node`) only for server
features: redirects with status codes, form endpoints, or other on-demand
routes. Set `siteUrl` before the first production build.

## Next.js

Use Next.js only when the site needs backend features (see "Pick the stack"
in SKILL.md). Setup:

```sh
npm install next react react-dom @wunderweb/next @wunderweb/react @wunderweb/core
npm install -D @wunderweb/cli tailwindcss @tailwindcss/postcss typescript @types/react @types/node
npx wunderweb init --locales de,en
```

`init` writes `app/[[...slug]]/page.tsx`, `app/layout.tsx`,
`app/sitemap.ts` and `app/globals.css`, but **no PostCSS config**. Without
one, `next build` succeeds but Tailwind does not run: the build prints
"Unknown at rule: @source" warnings and the page has no utility CSS. Add
`postcss.config.mjs`:

```js
export default { plugins: { "@tailwindcss/postcss": {} } };
```

Content, theme and blocks work exactly as with Astro. The hosted visual
editor supports only Astro sites, so a Next.js site is edited in its YAML.
