---
name: wunderweb-site
description: Build or change a website with wunderweb, where pages are YAML in git, blocks are React components the project owns, and the `wunderweb` CLI checks both. Use to start a new wunderweb site, or to add pages, sections, theme tokens or blocks in a project that has a `wunderweb.config.yaml`.
---

# Build a site with wunderweb

A wunderweb site **is content**. Pages and fragments are YAML files in
`content/<locale>/`. They are checked against a closed schema: there are no
class names, no inline CSS and no free HTML. React blocks in `blocks/`
render them. The `wunderweb` CLI (`@wunderweb/cli`) compiles the schema
from the theme and the blocks, checks the content, and installs blocks from
a git registry. Everything here works with plain files, git and CI. You need
no account and no service.

The hosted visual editor is a separate product. It is not needed to build
or run a site. When a task mentions the editor, previews or publishing,
read the `wunderweb-hosted` skill as well.

## Sources of truth

Look these up instead of guessing; they are exact for the installed version:

- `npx wunderweb --help`: the commands and their flags.
- `generated/schema.json`: every block, field, enum and token that content
  may use. It includes the `doc` of each field and the roles of each block
  (`x-roles`).
- `blocks/<Name>/block.yaml`: a block's fields, defaults, rules and its
  provenance (first line, when it came from a registry).
- `theme.yaml`: token values (colors, button variants, containers,
  breakpoints), core type extensions (`extend`) and rich text classes.
- `wunderweb.config.yaml`: locales, asset base, `siteUrl`, chrome
  fragments, site CSS, registries, consent.
- The `.d.ts` files in `node_modules/@wunderweb/{react,astro,next,core}`:
  the helpers a block component or a route may use.
- The wunderweb repository README and decision records (ADRs):
  <https://github.com/wunderwerkio/wunderweb>.

## Pick the stack

**Astro is the default.** Astro renders the blocks on the server and ships
no JavaScript for content. Its preview build is also what the hosted editor
frames. Use Next.js only when the site needs application or backend features
that a static content site with a few Astro server routes cannot provide.
Write down that reason when you pick it.

## New site

1. Create the project and install the packages. `init` writes no
   `package.json`, so the packages must be installed before it runs:

   ```sh
   npm init -y && npm pkg set type=module
   npm install astro @astrojs/react react react-dom @wunderweb/astro @wunderweb/react @wunderweb/core
   npm install -D @wunderweb/cli tailwindcss @tailwindcss/vite @astrojs/check typescript
   npx wunderweb init --astro --locales de,en   # first locale = default locale
   ```

   `init` never overwrites existing files. It writes the config, the
   theme, a home page with header and footer fragments for each locale, the
   Astro route and sitemap, and `.vscode/settings.json` (YAML
   autocompletion from the schema). It then installs the starter blocks
   (Section, SideBySide, Tiles, Stack, Text, Media, Buttons, Card) and runs
   `generate`. For Next.js, see [references/production.md](references/production.md#nextjs).
2. Run `npx wunderweb format` once. The scaffolded content has no block ids
   yet, so `lint` warns until `format` assigns them.
3. Add the scripts the loop uses to `package.json`:

   ```json
   "dev": "astro dev",
   "build": "astro build",
   "typecheck": "astro check",
   "generate": "wunderweb generate",
   "check": "wunderweb generate --check && wunderweb format --check && wunderweb lint --quiet"
   ```

4. Set `siteUrl` in `wunderweb.config.yaml`. The canonical URLs, hreflang
   links and the sitemap need it. Set `assets` to the base URL for
   root-relative media URLs (for example a bucket or a CDN).
5. Fill `theme.yaml` with the brand tokens before you write content: colors,
   button variants, container sizes and breakpoints. Content can only name
   tokens that exist there.
6. Commit everything, `generated/` included. Done when `npm run check`,
   `npm run typecheck` and `npm run build` pass.

## Change a site: the content-first ladder

Go down this ladder from the top for each request. Stop at the **first
rung that solves it**. Go to a lower rung only when the rung above
provably cannot express the change. What is said in content stays visible
to the schema, the lint and the visual editor. The same thing said in code
is invisible to all three.

| Rung | Where | Solves |
| --- | --- | --- |
| 1. Content | `content/<locale>/pages`, `content/<locale>/fragments` | Pages, sections, copy, images, buttons, links, order, spacing, colors, alignment, visibility per breakpoint, dialogs, shared sections (fragment + `Include`). Composed from the installed blocks. |
| 2. Theme | `theme.yaml` | A new token value, a rich text class, an optional field on a core type (`extend`). |
| 3. Block option | `blocks/<Name>/block.yaml` + `<Name>.tsx` (+ `.css`) | An installed block needs one more field, variant or default. Installed blocks are project code: edit them in place. |
| 4. Registry block | `npx wunderweb add <Item>` | A registry block that is not installed yet (list below). |
| 5. New block | `npx wunderweb add-block <Name> --in <Role>` | A named section whose **structure** no composition of Section, SideBySide, Tiles, Stack and `place` can express (for example a timeline, a navigation or a form). |
| 6. Site code | `src/` (Astro) or `app/` (Next.js) | Behavior outside the content model: form backends, browser scripts, extra routes, the build. |

Before you go below rung 1, open `generated/schema.json` or the block's
`block.yaml` and name the field that is missing. A new block is justified
by a structure that existing blocks cannot compose. It is not justified
because JSX is easier to write.

Read [references/content.md](references/content.md) before you write or
change content (rung 1). Read [references/blocks.md](references/blocks.md)
before you change or write a block, or the theme (rungs 2 to 5).

Registry items in the default registry: Section (PageBlock); SideBySide,
Tiles, Timeline (Row); Stack (Content); Text, Media, Buttons, Card,
Accordion, List, Gallery, Badge, Divider, IconBlock, Person, Rating (Leaf,
most also Inline). The `item.yaml` of each item describes it:
<https://github.com/wunderwerkio/wunderweb/tree/main/registry/blocks>.

## The loop

1. Make the change on the rung you chose.
2. If you changed `theme.yaml`, a `block.yaml`, a component or the site CSS,
   run `npx wunderweb generate`. `lint` and `format` refuse to run while
   `generated/` is stale. Content edits alone need no `generate`.
3. Run `npx wunderweb format`. It rewrites changed YAML into the canonical
   form and gives new blocks an id. Keep comments and the key order of the
   rest of each file. Edit in place and leave the rest of the file as it is.
4. Run `npx wunderweb lint` and fix every error. The messages name the path
   (`blocks/0/blocks/0/start/items/1 (Card)`) and the fix.
5. Look at the result: `npm run dev` serves on port 3000. Check every
   locale you touched, at a phone width and at a desktop width.
6. Done when `npm run check`, `npm run typecheck` and `npm run build`
   pass, and `generated/` is committed with the change that caused it.

## Gotchas

- **Responsive values replace defaults as a whole.** `padding: {md: …}` on a
  block whose default has `base` drops the mobile padding. Lint rejects
  this: restate `base`, or write `base: {}` for none.
- **Same `id` across locales means translations.** A page changed in one
  locale usually needs the same change in the others. Lint warns about a
  page that has no translation.
- **Block ids are editor metadata.** Leave ids as they are and let `format`
  assign new ones. Components never receive `id`. For a unique HTML id, use
  `useId` or a field.
- **Registries are read with your git credentials** (SSH or
  `gh auth setup-git`). `add` uses the registry tag of the installed
  `@wunderweb/react` unless you give `--ref`. CI never needs registry
  access, because installed blocks are committed files.
- **The site CSS is checked.** `generate` rejects site CSS that styles
  runtime markup (`.wc-inner`, `.wc-<Block>`), the internals of one block,
  or blocks inside a page region (`.wc-footer .wc-button`). Put block CSS
  in `blocks/<Name>/<Name>.css`, and give a different look as a token,
  field, variant or rich text class.
- **Renaming from wundercms:** a site with `wundercms.config.yaml` or
  `@wunderwerkio/wundercms-*` packages needs `npx @wunderweb/cli migrate`
  once (`--check` for a dry run). Commit the result.

Images, consent, CSS purge, CI, deployment and the Next.js variant:
[references/production.md](references/production.md).
