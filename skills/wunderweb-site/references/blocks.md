# Theme and blocks (rungs 2 to 5)

After every change here, run `npx wunderweb generate` and commit
`generated/` with the change. Full conventions:
[registry README](https://github.com/wunderwerkio/wunderweb/blob/main/registry/README.md)
and [ADR 0002](https://github.com/wunderwerkio/wunderweb/blob/main/docs/decisions/0002-schema-contract.md).

## Theme (`theme.yaml`)

```yaml
tokens:
  Color: {white: "#ffffff", ink: "#1b1b1b", brand: "#c36e01"}
  ButtonVariant: [primary, secondary, outline]
  ContainerSize:
    default: {max: 1280px, gutter: {base: 16px, md: 24px}}
    narrow: {max: 768px, gutter: 16px}
  Breakpoint: {sm: 640, md: 768, lg: 1024, xl: 1280}
extend:                       # optional fields on core object types
  Button:
    subtitle?: {type: string, doc: Second label line.}
  Page:
    updated?: {type: string, doc: "Last revision, YYYY-MM-DD."}   # read in site code as SitePage.extend
richText:
  classes: [text-lead, text-eyebrow]     # allowed class names in rich text
```

Each token name becomes an enum in the schema. Content can then use it,
and the generated CSS ships the matching utilities for every breakpoint.

## Site CSS

The site stylesheet is the `css` key of the config (Astro:
`src/styles/global.css`). It imports Tailwind and
`generated/wunderweb.css`, and it styles **the theme**:

- elements, fonts, `@theme` variables;
- rich text: `.wc-rich …` and the rich text classes of the theme;
- buttons: `.wc-button`, `.wc-button[data-variant="primary"]`,
  `[data-size="sm"]`;
- the page regions themselves: `.wc-header`, `.wc-main`, `.wc-footer`,
  `.wc-dialog`.

`generate` rejects anything else: runtime markup, the internals of one
block, or a block styled by the region it sits in.

## Change an installed block (rung 3)

An installed block is project code. To change it:

1. Add the field to `block.yaml`. A field is content or a variant (an
   enum, a toggle, an `Asset`, `RichText`); a look is a token type
   (`Color`, `Spacing`, `ButtonVariant`). Fields named like style escape
   hatches (`className`, `style`) are rejected.
2. Render it in `<Name>.tsx`, and put CSS for that block only in
   `<Name>.css`.
3. Run `generate`. Then, for a registry block, run `wunderweb diff <Name>`
   to see your changes and the upstream changes. Keep the file formatting
   of the registry (tabs), so that `wunderweb update <Name>` can merge
   later. `update` does a three-way merge. When it leaves conflict markers,
   resolve them and run `wunderweb update <Name> --continue`.

## `block.yaml`

```yaml
doc: Customer quote with avatar.         # shown to editors and in the schema
in: [Leaf]                               # roles: where the block may sit
traits: [Box, Surround, Linkable]        # Box is the usual minimum
fields:
  quote: RichText                        # required
  author?: string                        # optional
  avatar?: Asset
  tone?: {type: Tone, default: calm, doc: Visual weight.}
  size?: Responsive<QuoteSize>
  # A slot is a field of a role type, e.g. `items: Leaf[]` on a block in: [Content].
  # It accepts only roles lower than the block's own.
defaults:
  layout: {padding: {base: {top: 4, bottom: 4}}}
types:                                   # local types
  Tone: {enum: [calm, loud]}
  QuoteSize: {enum: [sm, md, lg]}
rules:
  - oneOf: [quote, avatar]               # at least one
  - only: [size]
    when: {tone: [loud]}
```

These are the rule kinds the registry uses: `oneOf`; `only` with `when`
(and an optional `message`); `childPlace` (the `place` fields a slot
grants to its children, for example `[colSpan, rowSpan]` on Tiles items);
`actionOptional` (a Button field without url or opens, for example a form
submit); and `ratioMax`. Read the registry blocks for working examples.

## New block (rung 5)

`npx wunderweb add-block Quote --in Leaf` scaffolds `blocks/Quote/block.yaml`
and `Quote.tsx` and runs `generate`. The name must be PascalCase. Pick the
role from where the block sits. Its slots may only hold lower roles.

## Component (`<Name>.tsx`)

```tsx
import { type BlockProps, RichText } from "@wunderweb/react";
import type { QuoteBlock } from "../../generated/types";

/** The inside of the block; the runtime draws its box (layout, background, …). */
export function Quote({ block }: BlockProps<QuoteBlock>) {
	return (
		<figure>
			<RichText html={block.quote} />
			{block.author ? <figcaption>{block.author}</figcaption> : null}
		</figure>
	);
}
```

- Export a function with the exact block name. `generate` maps it in
  `generated/components.ts`; a schema without a component is an error.
- Render slot children with `ctx.render(child)`.
- Use the `@wunderweb/react` helpers instead of hand-written markup:
  `RichText`, `ButtonEl` (buttons; never render a dialog), `MediaElement`,
  `IconEl`, `imageSrcSet` (responsive images), `ConsentGate`
  (third-party embeds), and `Classes` with `tw` (Tailwind classes from
  Responsive values). The `.d.ts` files in `node_modules/@wunderweb/react`
  list them all.
- A component that must control its own box wraps itself with `ownBox()`
  and renders `<BoxFrame>`.
- A block can appear several times on a page, so create HTML ids with
  `useId`.
- Inside a component, adapt to the width of the slot with container size
  queries (`@container`, with `container-type` on a wrapper that fills the
  slot). Viewport layout belongs in `Responsive` fields.
- Blocks render on the server without hydration. In Astro, interactivity
  is platform HTML (`<details>`, popover) or a site script.
  `class` strings that a script adds must be written out literally (CSS
  purge).
- Write Tailwind classes as complete literals. The generated CSS scans
  `blocks/` with `@source`.

## Blocks from npm packages

`packages: ["@acme/kit"]` in the config uses an installed package's blocks
as they are. See
[ADR 0008](https://github.com/wunderwerkio/wunderweb/blob/main/docs/decisions/0008-package-blocks.md).
