import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';
import { base, repository, site } from './site.config.mjs';
import { sidebar } from './sidebar.mjs';

// No custom components, no layouts, no head scripts: Starlight's defaults plus
// one stylesheet and the `head` entries below (the policy, then the link
// preview: meta and link elements only). The site asks no other host for
// anything: scripts/check-dist.mjs proves it after every build, and the policy
// makes the browser refuse it.

// GitHub Pages sends no header of ours, so the Content-Security-Policy travels
// in every page, as a meta element. Everything comes from the site itself; each
// exception is something a browser refused under a bare default-src 'self'.
const contentSecurityPolicy = [
  "default-src 'self'",
  // 'unsafe-inline': Starlight's inline scripts (the theme before the first
  // paint, the sidebar's state) and the code blocks' copy button.
  // 'wasm-unsafe-eval': Pagefind, the search, is WebAssembly; without it the
  // search finds nothing.
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  // The style attributes and <style> elements Starlight and the code blocks write.
  "style-src 'self' 'unsafe-inline'",
  // The icons the stylesheets hold as data: URLs.
  "img-src 'self' data:",
  // The two directives default-src does not cover: no <base>, no form posts elsewhere.
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

// What a chat or social app shows beside a link to the site. Starlight writes
// the title and the description but no picture, and its favicon is an SVG, which
// apps do not draw: without these the preview has an empty box where the picture
// goes. The picture's address must be absolute.
const linkPreview = [
  { tag: 'meta', attrs: { property: 'og:image', content: `${site}${base}/og.png` } },
  { tag: 'meta', attrs: { property: 'og:image:type', content: 'image/png' } },
  { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
  { tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
  { tag: 'meta', attrs: { property: 'og:image:alt', content: 'Frunchy: docs for running your own instance' } },
  { tag: 'meta', attrs: { name: 'twitter:image', content: `${site}${base}/og.png` } },
  { tag: 'link', attrs: { rel: 'icon', type: 'image/png', sizes: '32x32', href: `${base}/favicon-32.png` } },
  { tag: 'link', attrs: { rel: 'apple-touch-icon', sizes: '180x180', href: `${base}/apple-touch-icon.png` } },
];

export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  integrations: [
    starlight({
      title: 'Frunchy',
      description: 'Documentation for running your own Frunchy: install, configure, operate and federate it.',
      // The mark in its dark colours, and a light-theme version (both are
      // drawings of design/brand/frunchy-mark.svg). The word "Frunchy" is the
      // site title, shown beside it.
      logo: {
        light: './src/assets/frunchy-mark-light.svg',
        dark: './src/assets/frunchy-mark.svg',
        alt: '',
      },
      favicon: '/favicon.svg',
      // The policy first. Starlight puts an http-equiv meta right after the
      // charset and viewport, before the first script and stylesheet, which is
      // where the policy has to be. One `head` key: a second would silently
      // replace this one.
      head: [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy } },
        ...linkPreview,
      ],
      customCss: ['./src/styles/frunchy.css'],
      social: [{ icon: 'github', label: 'GitHub', href: repository }],
      sidebar,
      // The local-development page links to http://localhost addresses on purpose.
      plugins: [starlightLinksValidator({ errorOnLocalLinks: false })],
      // "Edit this page" is written per page by scripts/collect.mjs, because a
      // page's file in the repository (docs/run/...) is not its path on the site.
      lastUpdated: false,
      credits: false,
      pagefind: true,
      // Code blocks: a matched pair, one per theme, muted, with no amber in the
      // syntax colours. The colours around the code are Frunchy's own tokens
      // (see src/styles/frunchy.css), so they follow the theme with the page.
      expressiveCode: {
        themes: ['github-dark-dimmed', 'github-light'],
        useStarlightUiThemeColors: false,
        styleOverrides: {
          codeBackground: 'var(--color-surface-container-lowest)',
          borderColor: 'var(--color-outline-variant)',
          borderRadius: '0.75rem',
          frames: {
            // Flat, like the app: no drop shadow under a code block.
            frameBoxShadowCssValue: 'none',
            editorTabBarBackground: 'var(--color-surface-container-low)',
            editorActiveTabBackground: 'var(--color-surface-container-lowest)',
            editorActiveTabForeground: 'var(--color-on-surface-variant)',
            editorActiveTabBorderColor: 'var(--color-outline-variant)',
            editorTabBarBorderBottomColor: 'var(--color-outline-variant)',
            terminalTitlebarBackground: 'var(--color-surface-container-low)',
            terminalTitlebarForeground: 'var(--color-on-surface-variant)',
            terminalTitlebarBorderBottomColor: 'var(--color-outline-variant)',
            terminalBackground: 'var(--color-surface-container-lowest)',
          },
        },
      },
    }),
  ],
});
