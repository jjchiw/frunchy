# What Frunchy is

Frunchy is a stats site for anime. People install a browser extension that sends their Crunchyroll watch history to a Frunchy site. The site turns that history into pages they can look at and share. This documentation is for the person who runs such a site: an operator.

## What it does for the people who use it

- A dashboard with the episodes, hours and series a person has watched, a recap of the last seven days, streaks and milestones.
- An Anime DNA page: favourite studios, decades, genres and formats, built from the shows they finished.
- Year pages, a progress tab (completed, watching and unfinished shows), and a "what to watch next" page based on people with similar taste.
- Charts of what the site's members are watching, and a public page for every series and episode, with a comment thread on each episode.
- Optionally, the fediverse. Comments become replies that Mastodon and other servers can see, people and series get follow handles, and a person can choose to publish watch updates and weekly recaps. See [How federation works](fediverse/how-it-works.md).

Frunchy does not store passwords. People sign in with Google or with an OpenID Connect provider you choose, and Frunchy keeps only the provider's name and that provider's id for the person.

## What an instance is

One Frunchy site is one instance. It has its own accounts, its own database and its own settings. Nothing is shared with other Frunchy sites unless you turn on federation and follow them.

A new instance is invite-only: a person needs an invite code from an operator to create an account. The root operator can open sign-up to everyone. See [Sign-up and invites](operate/sign-up.md).

## The parts

- **The Frunchy app.** One web application. It serves the pages, accepts imports from the extension, and runs background workers for imports and for MyAnimeList lookups. It listens on one port and does not terminate TLS.
- **Postgres.** Frunchy keeps everything in one Postgres database, including the keys that sign session cookies (encrypted).
- **The browser extension.** Each person installs it, connects it to your site with a sync key from their account page, and it sends their history.
- **Megáfono and its gateway (optional).** Megáfono is a separate service that speaks ActivityPub for Frunchy. The gateway sits in front of the domain and sends Megáfono's routes to Megáfono and everything else to Frunchy. You need both only if you turn on federation. See [Federation on or off](configure/federation.md).
- **Umbral (optional).** Umbral is an OpenID Connect provider from the same authors. You can run it next to Frunchy as a sign-in option, or use Google, or both. See [Sign-in providers](configure/sign-in.md).
- **A TLS proxy.** Caddy, Traefik, nginx or similar, in front of the one public port. Frunchy needs it for https. See [Behind a TLS proxy](install/tls-proxy.md).

## The sections of this site

- **Install.** [Choose how to run it](choose.md) among Docker Compose, Caravana and local development, or go straight to the [Quick start with Docker Compose](quick-start.md).
- **Configure.** The [Settings reference](configure/settings.md) lists every setting, and the pages after it explain the ones that need a decision: keys, sign-in, MyAnimeList, profiles and federation.
- **Run it.** [First start](operate/first-start.md) covers the first account, and the pages after it cover operators, sign-up, the command line, backups, upgrades and troubleshooting.
- **Fediverse.** [How federation works](fediverse/how-it-works.md) explains what Frunchy publishes and receives once you turn it on.
- **Reference.** [Design notes](reference/design-notes.md) explains why Frunchy is built the way it is.
