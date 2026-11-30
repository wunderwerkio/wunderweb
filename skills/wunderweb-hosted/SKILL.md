---
name: wunderweb-hosted
description: What the hosted wunderweb service (visual editor at app.wunderweb.eu) adds to a wunderweb site, and how a site connects to it. Use to make a site editable in the hosted editor (preview build, deployments), to judge whether a change fits the editor, or to change a repository the editor also publishes to.
---

# wunderweb hosted: the visual editor and how a site connects

To build the site itself (content, theme, blocks, the CLI), use the
`wunderweb-site` skill. This skill covers only what the hosted service adds
on top. A site never depends on the service: without it, the site is plain
YAML in git, edited in an IDE or by an agent.

## What the service adds

The hosted wunderweb service (`https://app.wunderweb.eu`) gives editors a
visual editor for the content of a site that lives in a GitHub repository:

- **Visual editing.** The editor frames the site's own **preview build**,
  so pages look exactly as the site renders them. Editors select blocks on
  the page and edit their fields. A field can only take the values the
  site's schema allows (`generated/schema.json`).
- **Changesets.** Edits are collected in named drafts against a base
  commit. Several changesets can be open per site, each with its own undo
  and redo. When the branch moves, every open changeset is rebased onto
  the new commit.
- **Publishing.** A changeset is published as **one commit** on the site's
  branch (default `main`). The service's GitHub App makes the commit, and
  it changes only files in the content directory. The site's own pipeline
  then deploys that commit like any other. The editor follows the build and
  the deployment until the change is live.
- **Members and grants.** Roles per site: viewer, editor, publisher, admin.
  A grant can be limited to the whole site, a pages folder, the fragments,
  or one fragment.
- **Media library.** Editors upload media to the site's asset bucket. The
  content then refers to it as a root-relative URL (`/media/<uuid>.<ext>`)
  that resolves against `assets` in the config.

The service does **not** edit theme tokens, blocks, site code or the
config. Those stay code changes in git, made by developers or agents with
the CLI. There is no self-service sign-up yet: the wunderweb team adds a
site (it installs the GitHub App on the repository and registers the site
and its members).

## How a site connects

The repository is the single source of truth. For each commit on the
branch, the service reads three things through the GitHub App:

1. `wunderweb.config.yaml`
2. `generated/schema.json`: so `generated/` must be committed and current.
3. Every YAML file under the content directory.

The editor shows that content in the site's preview build, a second output
of the same commit:

```
editor (app.wunderweb.eu) ──frames──▶ preview server (site's code, this commit)
                                         │ per request: page content of the changeset
                                         ▼
                                     content service (WUNDERWEB_CONTENT_URL)
```

- `WUNDERWEB_PREVIEW=1 astro build` makes the preview build: a server
  (for example `@astrojs/node`) that renders the content route on demand.
  It reads content per request from the content service at
  `WUNDERWEB_CONTENT_URL` (read at run time). It never falls back to the
  files.
- Access is checked in front of the preview server. The proxy adds a
  short-lived preview token to each request, and the preview server passes
  it on to the content service. The site holds no credential.
- A request that the editor frames (`Sec-Fetch-Dest: iframe`) is rendered
  with annotations: block paths, the page JSON, and a small bridge script
  that talks to the editor through `postMessage` (the frame protocol,
  core's `ToBridge` / `FromBridge`). Any other request takes the normal
  render path. Consent components and responsive images step aside inside
  the frame.
- `astro build` without the variable stays the static production site.
  The production site never talks to the service.

**Only Astro sites can be edited visually.** A Next.js site works with
wunderweb, but it is edited in its YAML only.

## Make a site editable

Done when every item holds on the branch the service follows. Read
[references/preview-setup.md](references/preview-setup.md) for the code.

- [ ] The site is an Astro site in a GitHub repository.
- [ ] `astro.config.mjs` switches to the preview build with `previewBuild()`
      and adds a server adapter only in that build. Every route besides
      the content route that reads content is listed in `previewRoutes`.
- [ ] The content route passes the request (`loadPage(slug, { request:
      Astro.request })`) and sets `previewHeaders`. Custom routes read
      content through `sourceFor(Astro.request)`. The sitemap uses
      `createSitemap()`.
- [ ] Site code reads no content YAML from disk. Page extension fields
      come from `SitePage.extend`, because a preview has no content files.
- [ ] `generated/` is committed and current: `wunderweb generate --check`
      passes in CI.
- [ ] The content is clean: `wunderweb format --check` (canonical YAML,
      every block has an id) and `wunderweb lint` pass. The editor cannot
      patch a file that is not canonical. That file becomes read-only in
      the editor and causes conflicts on rebase.
- [ ] `assets` in the config points at the base URL where the service's
      media uploads are served.
- [ ] Each commit on the branch gets a preview server. The workflow that
      builds and runs it reports a GitHub Deployment in environment
      `cms-preview`. The production deployment reports environment
      `production`. The editor shows the build and live status from these.
- [ ] Branch protection lets the service's GitHub App push content commits
      to the branch.

The wunderweb team runs the preview servers for hosted sites. Agree with
them on the image and how it is released before you write the workflow.

## Change a repository the editor also publishes to

The editor and the code in git change the same repository. Keep them
compatible:

- **Commits from the editor** have the headline `content: <changeset name>`
  and the trailer `wunderweb-publication: <id>`. Pull before you work.
  Content may have changed since your last checkout.
- **Edit content in place.** Change only what the task needs, keep the ids,
  then run `wunderweb format` and `wunderweb lint`. Open changesets are
  rebased onto your commit field by field, and they find blocks by id.
  A field that you and a changeset both changed becomes a `changed`
  conflict. A block or file that you removed, renamed or moved becomes a
  `gone` conflict. A block inserted next to one you removed becomes a
  `neighbour` conflict. A file that is not canonical YAML becomes a `file`
  conflict.
- **Schema changes reach open drafts.** When you remove a field, narrow an
  enum or rename a block or token, edits in open changesets that used it
  become `incompatible` conflicts. These block publishing until an editor
  resolves them. Prefer additive changes: new optional fields and new
  tokens. When a removal is needed, migrate the content in the same
  commit.
- **Code changes reach the editor with the next preview.** After you change
  a block, the theme or site code, the editor uses the new schema at once.
  Until the preview server of the new commit is running, it shows a "site
  is updating" banner.
- **Theme tokens are used live.** The editor can apply any token at any
  breakpoint. The preview build keeps the full generated CSS (CSS purge
  steps aside there), so a token works in the editor before any page uses
  it.
