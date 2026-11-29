# The documentation site

This folder builds <https://jjchiw.github.io/frunchy/>, the documentation for people who run their
own Frunchy, with [Astro Starlight](https://starlight.astro.build/). The pages are not written here.
They come from the Markdown in the repository (`docs/run/` and `CHANGELOG.md`), which reads the same
on GitHub, and `scripts/collect.mjs` turns it into `src/content/docs/` at build time. That folder is
generated and ignored, so to change a page you edit its source Markdown, and nothing here.

`README.md` is a developer document and is not a source: a page may link to it (the link goes to
GitHub), and nothing here reads its sections, so editing it never breaks this build.

## Build and preview

You need the Node version in `.nvmrc` (22.23.4; Astro asks for that or later). The workflow reads
the same file, so CI and a local build run the same Node.

```sh
cd site
npm ci
npm run build         # check the colours, collect, then astro build, then the check of dist/
npm run dev           # collect, then the dev server (restart it to pick up a changed source)
npm run collect       # the collect script alone
npm run check-tokens  # the colour check alone
```

`npm run build` leaves the site in `dist/`; `npm run preview` serves it.

## Where the pages come from

| Source | Page |
| --- | --- |
| `docs/run/index.md` | the home page (`index`) |
| `docs/run/<path>.md` | the page `<path>`, for example `docs/run/operate/cli.md` is `/operate/cli/` |
| `CHANGELOG.md` | `reference/release-notes`, titled "Release notes" |
| `docs/run/images/` | copied to `public/images/`; a page shows `images/x.png` |

A source has no frontmatter and starts with `# Title`. The script writes the title into the page's
frontmatter and leaves that heading out of the body. Every page also gets an "Edit this page" link to
its source on GitHub, except the release notes: the changelog is never edited for a change (the notes
live in `changelog.d/` until a release gathers them).

Links are written as plain relative links, the way they work on GitHub, and the script rewrites them:

- a link to another page (or a `#heading` on it) becomes the site's address for it, with the base path;
- a link to any other file of the repository (`deploy/compose.yaml`, `docs/fediverse.md`,
  `specs/...`, `README.md`) becomes a link to it on GitHub, and a link to a directory a link to the
  directory there;
- a link to `CHANGELOG.md` goes to the Release notes page.

Sources use GitHub's alerts, which GitHub draws as a box and the script turns into Starlight's
asides: `> [!TYPE]` alone on the first line of a blockquote, the rest of the blockquote as the body
(Markdown and links work, and the links are rewritten and checked like any other). The types map
`NOTE` and `IMPORTANT` to `:::note`, `TIP` to `:::tip`, `WARNING` to `:::caution` and `CAUTION` to
`:::danger`, in any case, each titled with the word GitHub shows (Note, Important, Tip, Warning,
Caution) so a box reads the same in both places; any other type fails the build with
`source:line: unknown alert type`.
Ordinary blockquotes and anything in fenced code are left alone, and a fenced code block inside an
alert is refused. Use an alert only where something can't be undone or breaks for everyone (a lost
key, a deletion, a dropped database), so that it stays rare enough to be read.

## Where things are

| Path | What it is |
| --- | --- |
| `site.config.mjs` | The address of the site and of the repository. The first two lines are the only ones to change if the site moves to a domain of its own. |
| `sidebar.mjs` | The sidebar, and with it the list of pages. |
| `scripts/collect.mjs` | Cuts the Markdown into pages, writes their frontmatter and rewrites their links. It copies the images of `docs/run/images/` into `public/images/`, if that folder exists. |
| `astro.config.mjs` | Starlight's settings, and the site's `head` entries: the Content-Security-Policy and the link preview (both below), and the code blocks' themes. |
| `scripts/check-tokens.mjs` | Compares the colours of `src/styles/frunchy.css` with `Views/Theme.fs`. |
| `scripts/check-dist.mjs` | Reads the built `dist/` and fails if it asks another host for anything, if an image of the site is not in `dist/`, or if a page is without the policy. |
| `src/styles/frunchy.css` | The look: Frunchy's "Night Broadcast" colours and fonts, through Starlight's custom properties. The one stylesheet. |
| `src/assets/`, `public/favicon.svg` | The mark, for the dark and the light theme, and the favicon. |
| `social/card.html`, `public/og.png`, `public/favicon-32.png`, `public/apple-touch-icon.png` | The link preview: the picture and the icons a chat or social app shows beside a link to the site. See below. |

## The look

`src/styles/frunchy.css` has two parts. The first is the app's own colour tokens
(`--color-surface`, `--color-primary` ...), with the values copied from `Views/Theme.fs`: `colors` on
`:root[data-theme='dark']`, `lightColors` on `:root[data-theme='light']`, and the three fill tokens
(`primary-fill`, `secondary-fill`, `tertiary-fill`) in both. The second part maps Starlight's variables
onto those tokens and has no hex colour in it.

Starlight's gray scale keeps its names in both themes and the tokens flip, so one mapping serves both:
`--sl-color-black` is `surface`, `gray-6` and `gray-7` are `surface-container-low`, `gray-5` is
`outline-variant`, `gray-4` and `gray-3` are `outline`, `gray-2` is `on-surface-variant`, and
`gray-1` and `white` are `on-surface`. The accent is amber: the role (`primary`) for text and links, the
fill (`primary-fill`) for solid areas, such as the current entry of the sidebar. Asides are lilac (note
and tip), rose (caution) and coral (danger), never amber. The fonts are Figtree (text), Bricolage
Grotesque (headings) and IBM Plex Mono (code), bundled from `@fontsource` with only the weights the app
loads, so the site asks no font host for anything.

**To change a colour, change `Views/Theme.fs` first, then the copy in `frunchy.css`.** `check-tokens.mjs`
runs at the start of every build and fails, listing each difference, when a value differs from
`Theme.fs`, when a token is missing or extra, or when a hex colour appears in `frunchy.css` outside the
two token blocks. (The token blocks must stay the first rule of their selector; the check reads those.)
It is the docs' version of the app's `DesignSystemTests`.

The mark has a second drawing for the light theme (`src/assets/frunchy-mark-light.svg`, the colours
of Theme.fs's light palette), because the dark drawing's amber is too pale on paper and its slats are the dark surface. The favicon is
the app's own (`Theme.faviconHref`, the mark on a dark tile), decoded into `public/favicon.svg`.

## The link preview

A chat or social app that shows a link to the site draws a picture (`og:image`) and an icon. It does
not draw an SVG, so both are PNG files, committed in `public/`, and `astro.config.mjs` names them in
the page's `head` (meta and link elements only, no script). The picture's source is `social/card.html`:
the mark, the name and one line, in the dark theme's colours and the bundled fonts (read from
`node_modules`, so run `npm ci` first).

To make the picture again after changing the card, with any Chrome or Chromium, from `site/`:

```sh
chrome --headless --hide-scrollbars --virtual-time-budget=2000 --window-size=1200,630 \
  --screenshot=public/og.png social/card.html
```

To make the two icons again after changing `public/favicon.svg` (it uses `sharp`, which Astro
installs; if a later Astro no longer does, `npm install --no-save sharp` first):

```sh
node scripts/preview-icons.mjs
```

Neither runs in the build: the three PNG files are committed.

An app keeps a preview for a while after it first fetched a link, so a changed picture shows only
later, or at once on an address it has not seen (add `?v=2`).

## What fails the build

- A link in a source that does not become a working link on the site: a file that does not exist, an
  anchor that is not a heading. The message is `source:line: target: reason`. A link to a file that is
  not a page (a compose file, a spec) becomes a link to it on GitHub.
- An image a page shows (`![alt](path)`, `src`, `srcset`) that is not a PNG, WebP, JPEG, GIF or AVIF
  file under `docs/run/images/` (no SVG: served from the site's own address, it can run script). Those
  images are copied to the site and the page shows the copy, so nothing is loaded from GitHub. A
  `srcset` holds one address with no descriptor (no comma, no `2x`).
- A source that does not start with a `# ` title, that carries frontmatter, or that has a second `# `
  heading.
- Two sources for one page (for example `docs/run/reference/release-notes.md` next to `CHANGELOG.md`).
- A page that is not in `sidebar.mjs`, or an entry of it for a page that does not exist.
- A deployment variable that `docs/run/configure/settings.md` does not name in backticks. The check
  reads `deploy/compose.yaml` and `deploy/.env.example` and wants on that page: each variable the
  `frunchy` service sets in its `environment` (`Frunchy__...`, `ConnectionStrings__...`), each
  `${VAR}` the compose file reads, and each variable `.env.example` assigns. The lists are read from
  the files, never kept in the script, so a variable added to either file fails the build until the
  settings page describes it. The message lists the missing names.
- A colour of `frunchy.css` that differs from `Views/Theme.fs` (see "The look").
- A link the built pages do not resolve (`starlight-links-validator`, a second check).
- A link preview picture (`og:image`, `twitter:image`) that is not on the site's own host, or that
  `dist/` does not hold at that address.
- An `<img src>` or `<source srcset>` on the site's own host that `dist/` does not hold.
- Anything in `dist/` that asks another host for a file: an external script, stylesheet, font or
  image, a new URL in the JavaScript that `check-dist.mjs` has not been told about, or a host it
  does not know named in a script, a stylesheet or an SVG file. A font inlined as a `data:` URL in a
  stylesheet fails too, because the policy would refuse it.
- A page without the Content-Security-Policy element, one where a script or a stylesheet comes
  before it, or a policy that allows a host, a scheme other than `data:`, or a keyword other than
  `'self'`, `'none'`, `'unsafe-inline'` and `'wasm-unsafe-eval'`. A hash or a nonce is accepted.

External links in the content (an `<a href>` to another site) are allowed: a reader follows them, the
browser does not fetch them.

## The Content-Security-Policy

The site asks no other host for anything. `check-dist.mjs` proves that of the built files; the
policy has the browser refuse it while a page runs, which also covers what a scan of files cannot
see, such as a URL a script puts together at run time.

GitHub Pages sends no header of ours, so the policy is a `<meta http-equiv="Content-Security-Policy">`
in every page. It is the first `head` entry in `astro.config.mjs`. The other entries are the link
preview's, which are meta and link elements only. Another entry needs as good a reason, and a script or
a stylesheet from another host would be refused by this one anyway.

```text
default-src 'self';
script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval';
style-src 'self' 'unsafe-inline';
img-src 'self' data:;
base-uri 'none';
form-action 'self'
```

Each exception to `default-src 'self'` is something a browser refused without it:

| Source | What needs it |
| --- | --- |
| `'unsafe-inline'` in `script-src` | Starlight's inline scripts, such as the one that sets the theme before the first paint and the ones that restore the sidebar's state, and the code blocks' copy button. |
| `'wasm-unsafe-eval'` in `script-src` | Pagefind, the search, is WebAssembly. It runs in a worker; when the worker cannot start, it runs on the page, and the search finds nothing without this. |
| `'unsafe-inline'` in `style-src` | The `style` attributes Starlight and the code blocks write (icon sizes, token colours), and the `<style>` elements of the dev server and the code blocks. |
| `data:` in `img-src` | The icons the stylesheets hold as `data:` URLs. |

`base-uri` and `form-action` are the two directives `default-src` does not cover. Fonts need no
exception: they are files of the site itself.

What the policy does not do:

- It does not stop an inline script from running: `'unsafe-inline'` is there. It stops what such a
  script would load or send to another host.
- A worker takes its policy from its own response, not from the page, and Pages sends none. Firefox
  and WebKit follow that, so Pagefind's worker is outside the policy there; Chrome applies the page's
  policy to what a worker fetches. `check-dist.mjs` reads the worker's file like any other.
- A `meta` element cannot carry `frame-ancestors`, `sandbox` or a report address. Those need a header.

After a change to the policy, or an update of Starlight, Astro or Pagefind, build, run
`npm run preview` and look at the site in a browser with the console open: every page in the dark
and the light theme, the theme select, the menu at a narrow width, a code block's copy button and a
search. The console must show no violation. Do the same once with `npm run dev`.

## Publishing

`.github/workflows/pages.yml` builds the site on a pull request that touches the pages, the deployment
files the settings check reads, `Views/Theme.fs`, or `site/`, and builds and deploys it on a push to
`main` and when a release has finished (so the Release notes page follows each release). A pull
request deploys nothing. Once, in the repository's Settings, Pages, set Source to GitHub Actions.
`ci.yml` ignores changes under `site/` and `docs/run/`, so a documentation change does not run the
.NET suite.
