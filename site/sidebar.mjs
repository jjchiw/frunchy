// The sidebar of the site, and with it the list of pages. scripts/collect.mjs
// imports this file and fails when a generated page is not named here, or when an
// entry names a page that was not generated, so a new document cannot be
// published without a place in the navigation, and a renamed one cannot leave a
// dead entry behind. An entry with `slug` is a page (`index` is the home page);
// an entry with `link` is not, and the check skips it.

export const sidebar = [
  {
    label: 'Start',
    items: [
      { label: 'What Frunchy is', slug: 'index' },
      { label: 'Choose how to run it', slug: 'choose' },
      { label: 'Quick start with Docker Compose', slug: 'quick-start' },
    ],
  },
  {
    label: 'Install',
    items: [
      { label: 'Docker Compose', slug: 'install/compose' },
      { label: 'Caravana', slug: 'install/caravana' },
      { label: 'Local development', slug: 'install/local' },
      { label: 'Behind a TLS proxy', slug: 'install/tls-proxy' },
    ],
  },
  {
    label: 'Configure',
    items: [
      { label: 'Settings reference', slug: 'configure/settings' },
      { label: 'Keys and secrets', slug: 'configure/keys' },
      { label: 'Sign-in providers', slug: 'configure/sign-in' },
      { label: 'MyAnimeList', slug: 'configure/myanimelist' },
      { label: 'Profiles', slug: 'configure/profiles' },
      { label: 'Federation on or off', slug: 'configure/federation' },
    ],
  },
  {
    label: 'Run it',
    items: [
      { label: 'First start and the setup invite', slug: 'operate/first-start' },
      { label: 'Operators and the root', slug: 'operate/operators' },
      { label: 'Sign-up and invites', slug: 'operate/sign-up' },
      { label: 'Operator commands', slug: 'operate/cli' },
      { label: 'Health check', slug: 'operate/health' },
      { label: 'Backups and restore', slug: 'operate/backups' },
      { label: 'Upgrades', slug: 'operate/upgrades' },
      { label: 'Troubleshooting', slug: 'operate/troubleshooting' },
    ],
  },
  {
    label: 'Fediverse',
    items: [
      { label: 'How federation works', slug: 'fediverse/how-it-works' },
      { label: 'Watch updates and weekly recaps', slug: 'fediverse/watch-updates' },
      { label: 'Following other Frunchy instances', slug: 'fediverse/following' },
      { label: 'Blocks', slug: 'fediverse/blocks' },
    ],
  },
  {
    label: 'Reference',
    items: [
      { label: 'Release notes', slug: 'reference/release-notes' },
      { label: 'Design notes', slug: 'reference/design-notes' },
    ],
  },
];

/** The slugs of the pages the sidebar names, walking nested groups. */
export function sidebarSlugs(items = sidebar) {
  return items.flatMap((item) => (item.items ? sidebarSlugs(item.items) : item.slug ? [item.slug] : []));
}
