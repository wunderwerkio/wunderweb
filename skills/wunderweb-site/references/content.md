# Content: pages, fragments, blocks

This file describes how content works. For the exact fields of each block,
read `generated/schema.json` and `blocks/<Name>/block.yaml`.

## Files

```
content/<locale>/pages/<file>.yaml       a page (subfolders allowed)
content/<locale>/fragments/<ref>.yaml    a fragment: header, footer, shared sections, dialogs
```

```yaml
# content/en/pages/about.yaml
id: about              # translation id: the same in every locale; default = file name
title: About us
description: Meta description.
path: /about           # without the locale prefix; "/" = home. The default locale has no prefix: /about, /en/about
# image: {kind: image, url: /media/og.jpg}    social preview
# noindex: true
# chrome: false        no site header or footer
# header: header-dark  another fragment than the config's chrome default
blocks:
  - type: Section
    …
```

```yaml
# content/en/fragments/cta.yaml
fragment: cta
blocks: […]
```

## Nesting: roles

Each block joins one or more roles (`in:` in its `block.yaml`). A slot
accepts only roles lower than the block's own role:

```
Page / Fragment
└─ PageBlock   Section, Include, and every Row
   └─ Row      SideBySide, Tiles, Timeline, and every Content
      └─ Content  Stack, and every Leaf
         └─ Leaf  Text, Media, Card, Buttons, …
Surround slots (before / after) on any block: Inline blocks
```

Membership is transitive: a Leaf is also a valid PageBlock, so a lone `Text`
can stand at the top of a page. You cannot nest deeper than these roles
allow. A section that needs more structure becomes a dedicated block
(rung 5).

A typical section:

```yaml
- type: Section
  layout: {container: default, padding: {base: {top: 12, bottom: 12}, md: {top: 20, bottom: 20}}}
  background: {color: paper}
  blocks:
    - type: SideBySide
      split: {ratio: {md: "7:5"}, gap: {base: 6, md: 10}}   # stacked below md
      start:
        type: Stack
        layout: {gap: {base: 4}}
        items:
          - type: Text
            body: <h2>Title</h2><p>Copy.</p>
          - type: Buttons
            items: [{label: Contact, url: "page:contact", variant: primary}]
      end:
        type: Media
        asset: {kind: image, url: /media/team.jpg, alt: The team, width: 1600, height: 1067}
        aspectRatio: "4:3"
```

## Traits every block has

`Box` gives each block these fields. The runtime draws them, so the
component does not:

- `layout`: `container`, `padding`, `gap`, `alignX`, `alignY`,
  `minHeight`, `textAlign`, `clip`.
- `place`: `maxWidth`, `x`, `y`, `margin` (negative top or bottom
  overlaps the neighbour), and `colSpan` / `rowSpan` only where the parent
  block allows them.
- `background`: `base`, `color`, `asset`, `position`, `opacity`, `blur`,
  `gradients`, `parallax`.
- `appearance`: `textColor`, `rounded`, `shadow`, `border`.
- `edges` (wave, slant, curve), `decorations` (pinned SVGs), `visible`
  (per breakpoint), `anchor` (target of `#anchor` links).

`Surround` adds `before` / `after` (Inline blocks around the content, for
example a badge above a title). `Linkable` adds `link` (the whole block is
clickable).

## Values

- **Tokens, not values.** Colors, button variants and container sizes are
  the names defined in `theme.yaml`. Spacing is a scale step (1 = 4px). A
  free hex color (`Paint`) is allowed only where the schema says `Paint`.
- **Responsive<T>** is `{base?, sm?, md?, lg?, xl?, …}`: mobile first, and
  each value applies upward. When you set it, it replaces the block
  default as a whole (lint enforces `base`).
- **Rich text** is HTML in a closed vocabulary: `p`, `h1`–`h6`, lists,
  `strong`, `em`, `a`, `br`, `blockquote`, tables, and a few more. Only the
  classes in the core list (`text-align-*`, `measure-*`, `mt-*`, `mb-*`,
  `font-bold`) or in `theme.yaml` `richText.classes` are allowed. There
  are no `style` attributes. When you need a new look, add a rich text
  class to the theme (rung 2).
- **Links (`Url`):** `page:<id>` (the page in the current locale, with an
  optional `#anchor`), a root-relative path, `https://…`, `#anchor`,
  `mailto:`, `tel:`, or `consent:settings`. Prefer `page:<id>` for
  internal links: it survives path changes and translation.
- **Assets:** `{kind: image | video | remote-video, url, alt, width,
  height, poster}`. A root-relative `url` resolves against `assets` in the
  config. Give `width` and `height` for images, so nothing shifts while
  they load. `remote-video` is a YouTube or Vimeo URL.

## Shared sections: fragments, Include, slots

A section that appears on more than one page is a fragment placed with
`Include`:

```yaml
- {type: Include, ref: cta}
```

A block in a fragment can be marked `slot: <name>`. A page can then replace
it:

```yaml
- type: Include
  ref: cta
  with:
    - slot: text
      block: {type: Text, body: <p>Page-specific text.</p>}
```

The replacement must be allowed where the slot sits. An `Include` cannot
replace a slot.

## Dialogs

`Button.opens: <fragment ref>` shows that fragment in a dialog. The page
renders each dialog once, however many buttons open it. When the button
has both `url: "#form"` and `opens: form`, the anchor wins if the page
has it, and the dialog is the fallback. Blocks never render dialogs
themselves.

## Editing rules

- Change only what the task needs. Edit in place and keep comments, key
  order and quoting. Then run `wunderweb format`, which restores the
  canonical form and assigns ids to new blocks.
- Use one YAML document per file. Do not use anchors (`&a`, `*a`) or
  merge keys (`<<`).
- When you change a page in one locale, check the same page in the other
  locales.
