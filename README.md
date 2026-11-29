# Frunchy Backend - Anime Watch History Platform

## Vision

**Build the anime identity of the user independently of Crunchyroll.**

A social stats platform for anime: automatic watch history, statistics, and community, open to the fediverse. The most valuable asset is the accumulated watch history - the anime DNA that no competitor can easily reconstruct once users start using the platform.

## Run your own Frunchy

Frunchy is built to be self-hosted. The documentation site at [jjchiw.github.io/frunchy](https://jjchiw.github.io/frunchy/) explains how to run it, configure it, operate it and optionally join the fediverse. There are three ways to install it: the [quick start](https://jjchiw.github.io/frunchy/quick-start/) with Docker Compose, [Caravana](https://jjchiw.github.io/frunchy/install/caravana/), or [locally](https://jjchiw.github.io/frunchy/install/local/) from a checkout. The rest of this README is for people working on the code.

## Architecture

### Core Principle
**Watch History is the foundation**
```
Watch History
    ↓
Metadata (Anime Catalog)
    ↓
Analytics (Statistics & Projections)
    ↓
Social (Future: Community features)
```

### Code Organization: Vertical Slices

Each endpoint is a self-contained slice in `Handlers/`, laid out top to bottom as:
**view** (or the JSON request/response contract) → **data access** (the slice's own SQL) → **handler** → **endpoint** (route + verb).

```
Handlers/
├── Home.fs                      GET  /
├── Users/Dashboard.fs           GET  /u/{username}          dashboard (private unless its owner makes it public or shares a link, feature 017)
│   ├── Users/Dna.fs                 GET  /u/{username}/dna      Anime DNA (feature 004)
│   ├── Users/Year.fs                GET  /u/{username}/year[/{year}]  year in review (feature 005)
│   ├── Users/Anime.fs               GET  /u/{username}/anime/{seriesId}  one series (feature 006)
│   ├── Users/Compare.fs             GET  /u/{username}/compare  taste compatibility, signed in (feature 011)
├── Charts/Charts.fs             GET  /charts, /charts/season, /charts/all  what Frunchy is watching (feature 012)
├── Series/Series.fs             GET  /anime/{seriesId}                     public series page (feature 013)
├── Review/MalReview.fs          GET  /review/mal[/manual], POST /review/mal/{set,none,retry,auto}  operators only (feature 007)
├── Review/Operators.fs          GET  /review/operators, POST /review/operators/{add,remove}  root operator only (feature 008)
├── Review/Invites.fs            GET  /review/invites, POST /review/invites/{create,revoke}  operators only (feature 019)
├── Review/Settings.fs           GET  /review/settings, POST /review/settings/signup  root operator only (feature 020)
├── Episodes/                    GET  /anime/{seriesId}/episode/{episodeId}, /comments/{id}/edit, POST comments, edit, delete, hide, unhide  (feature 009)
├── Auth/                        /signin, /signin/{provider}, /signin/complete, /signup, /claim, /signin/reconfirm, /signout
├── Share.fs                     GET  /s/{token}             opens a shared profile (feature 017)
├── Account/                     /account, /account/key, /account/display-name, /account/binding/reset,
│                                /account/visibility, /account/share-link[/revoke],
│                                /account/link|unlink/{provider}, /account/delete   (signed-in owner only)
└── Api/
    ├── CreateImport.fs          POST /api/imports           submit history pages
    ├── GetImportStatus.fs       GET  /api/imports/{id}      submission status
    └── WhoAmI.fs                GET  /api/me                who a sync key belongs to
Operations/                      operator CLI commands, one file each (user-create, user-rebuild, …)
Workers/ImportProcessor.fs       background worker: Postgres as the job queue
Infrastructure/                  schema bootstrap, Crunchyroll page parser, sync-key auth, API errors,
                                 WebAuth (browser sessions), AuthConfig (providers), AccountActions (shared by CLI and web)
Views/Texts.fs, Views/Layout.fs  typed en/es UI text and the shared layout
Program.fs                       composition root: DI, middleware, endpoints, CLI dispatch
```

Adding an endpoint = new file in `Handlers/`, add it to `FrunchyBackend.fsproj` (before `Program.fs`; F# compile order matters) and add its `endpoint` to the list in `Program.fs`.

### Domain Separation

#### 1. **Identity Domain** (`Domains/Identity.fs`)
- `User` - Core user identity
- `UserProfile` - Display name, bio, avatar
- `UserConfig` - Sync preferences

#### 2. **Tracking Domain** (`Domains/Tracking.fs`) - **THE CORE**
- `CrunchyrollImport` - Raw import from extension (NEVER DELETE - audit trail)
- `WatchEvent` - Normalized watch event (derived from import)
- `ImportRecord` - Processing status tracker

#### 3. **Catalog Domain** (`Domains/Catalog.fs`)
- `Anime` - Anime entry with JSONB metadata
- `Genre`, `Studio`, `Season` - Supporting data

#### 4. **Analytics Domain** (`Domains/Analytics.fs`) - Projections
- `UserGenreStats` - Genre consumption statistics
- `AnimeStats` - Per-anime consumption
- `UserDNA` - User's anime profile

### Data Flow

```
Extension (Crunchyroll history pages, verbatim)
    ↓
POST /api/imports  (Bearer sync key; history owner checked; 202 Accepted)
    ↓
cr_imports + cr_import_pages   (raw pages stored exactly as received, never modified)
    ↓
ImportProcessorService  (polls; claims with FOR UPDATE SKIP LOCKED)
    ├─ parse each entry: processed / unresolved / unsupported / failed
    ├─ upsert shared catalog: cr_series, cr_seasons, cr_episodes
    └─ upsert watch_events  (one per user + episode, newest watch wins)
    ↓
GET /u/{username}  (figures computed from watch_events at request time)
```

## Database Schema

- **Identity**: `users` (username, display name, SHA-256 of the sync key, bound Crunchyroll history owner)
- **Raw**: `cr_imports` (submissions + status/counts), `cr_import_pages` (verbatim `json` pages), `cr_import_entry_issues`
- **Catalog** (shared): `cr_series`, `cr_seasons`, `cr_episodes` (no `duration_ms` = unresolved)
- **Derived**: `watch_events`; the dashboard figures are computed from it, with no projection tables yet

See `SCHEMA.md` for full details.

## API Endpoints

The full contract, shared with the browser extension, is in
[`specs/001-crunchyroll-history-import/contracts/import-api.md`](specs/001-crunchyroll-history-import/contracts/import-api.md).
Every call needs `Authorization: Bearer <syncKey>`.

| Endpoint | What |
|---|---|
| `POST /api/imports` | `{ "profileId", "pages": [ { "url", "body", "capturedAt" } ] }`, Crunchyroll pages verbatim (1–100 per request, ≤ 30 MB) → `202 { importId, status, statusUrl, entriesReceived }` |
| `GET /api/imports/{id}` | `{ status: pending\|processing\|completed\|failed, counts, issues[] }` (owner only) |
| `GET /api/me` | `{ username, displayName, dashboardUrl, lastSyncAt, historyOwnerBound }` |

Errors are `{ "error": "<code>", "message": "…" }` with codes `unauthorized` 401, `invalid_submission` /
`history_owner_missing` 400, `history_owner_mismatch` / `history_owner_taken` 409, `payload_too_large` 413,
`not_found` 404, `server_error` 500.

### HTML Pages
- `GET /`: home, explains how to sync
- `GET /u/{username}`: the dashboard (series, episodes, hours, days, recent episodes), English or Spanish. Every page under `/u/{username}` is for members by default (features 017 and 021, see [Accounts](#accounts)): a signed-in user sees it, a signed-out visitor is sent to sign in, and a private profile gives anyone but its owner, or someone who opened the owner's share link, the same 404 as for a username that doesn't exist
- `GET /u/{username}/dna`: the Anime DNA (favourite studio, dominant decade, genres and formats by watch time, insignia anime, 90-day viewing pace, totals), from 15 fully watched episodes; every MyAnimeList figure states its coverage
- `GET /u/{username}/year/{year}`: the year in review (hours, episodes, series, new versus continued, month by month, most watched series, genres, top 3 studios, formats, longest streak) for one UTC calendar year, with a picker of the years that have history; `/u/{username}/year` goes to the newest one
- `GET /u/{username}/anime/{seriesId}`: one series as that person watched it (episodes, hours, first and latest watch, seasons with their MyAnimeList details, the episodes watched); every series title on the dashboard, DNA and year pages links to it
  from the browser's `Accept-Language`
- `GET /s/{token}` (feature 017): opens a shared profile. A valid link sets a cookie that remembers the grant and redirects to `/u/{username}`; anything else gets the plain 404 page and no cookie. Limited to 30 a minute per IP.
- `POST /account/visibility`, `POST /account/share-link` and `POST /account/share-link/revoke` (feature 017): the owner's choice of public, members or private, and creating, replacing and turning off the share link. Limited like the other account writes.
- `GET /review/mal` and `/review/mal/manual`, with `POST /review/mal/set|none|retry|auto` (feature 007): operators review the MyAnimeList matches the matcher couldn't decide (pick a candidate, type an id or link, mark the season as not listed, ask for a retry) and send manual decisions back to automatic. Operators are the root operator (the username in `Frunchy:RootOperator`) plus the users the root added; everyone else, signed in or not, gets the plain 404 page. The account page says "You're an operator" and links to it for operators.
- `GET /review/operators`, with `POST /review/operators/add|remove` (feature 008): the root operator makes existing users operators and takes them back, from the web. Everyone else, operators included, gets the plain 404 page. Changes need a sign-in within the last 10 minutes and are limited to 10 a minute; each one is a security event on the root's account and on the affected user's account. The account page links to it for the root.
- `GET /review/invites`, with `POST /review/invites/create|revoke` (feature 019): operators (the root and the users in the `operators` table) create sign-up invites, see the 100 newest with their state (active, used and by whom, revoked, expired) and revoke active ones. The code is shown once, on the page the create POST renders, and only its hash is stored. Everyone else, signed in or not, gets the plain 404 page. Each change is a security event on the operator's account; writes share the 30 a minute `review-write` limit. The account page links to it for operators.
- `GET /review/settings`, with `POST /review/settings/signup` (feature 020): the root operator chooses the sign-up mode, `invite` (the default) or `open`, kept in the `instance_settings` table and read on every request. Everyone else, operators included, gets the plain 404 page. A change needs a sign-in within the last 10 minutes, is limited to 10 a minute and is a `signup_mode_changed` security event on the root's account. A missing or unknown value means `invite`. The account page links to it for the root.
- `GET /anime/{seriesId}/episode/{episodeId}`, with `POST …/comments`, `GET/POST /comments/{id}/edit`, `POST /comments/{id}/delete` and `POST /comments/{id}/hide|unhide` (feature 009): the public page of one episode with its comment thread. Any signed-in user can comment (spoilers start ticked and stay closed until opened), edit and delete their own comments; operators hide and unhide any comment (hiding applies on Frunchy only). Comment writes are limited to 10 a minute per IP.
- Accounts (feature 002): `/signin`, `/signup`, `/claim` and the private `/account` pages. See
  [Accounts](#accounts) and [`contracts/web-account.md`](specs/002-social-login-accounts/contracts/web-account.md).

## Accounts

- **Sign in** with Google or Umbral. Frunchy never stores passwords, emails or avatars, only "provider +
  that provider's stable user id".
- **Sign-up is invite-only**: an operator creates a one-time code on `/review/invites` (shown once, valid for
  1 to 365 days, 7 by default; the same page lists recent invites and revokes active ones) or runs
  `dotnet run -- invite-create`, which prints it. The first sign-in asks for the code, a username (the dashboard address, fixed) and a
  display name.
- **Open sign-up** (feature 020): the root operator can switch sign-up to `open` on `/review/settings` (linked from
  `/account`). Then the first sign-in asks only for a username and a display name, and invites aren't needed (they keep
  working). While it is invite-only, `/signin` says so with a note and a dialog before the provider; the dialog can be
  dismissed for good on a device. The default is invite-only; a missing or unknown setting also means invite-only.
- **Existing accounts** created by the operator are claimed once: sign in, choose "I already have an
  account" and paste the account's current sync key. This works only while the account has no sign-in
  method yet.
- **`/account`**: rename the display name, "Connect extension" (a new sync key shown once; the old one
  stops working), reset the Crunchyroll binding, link or unlink Google/Umbral (never the last one), see
  the last 10 syncs and the last 20 security events, and delete the account. A new key and deletion need
  a sign-in within the last 10 minutes; otherwise you re-confirm with your provider.
- **Profiles are for members by default** (features 017 and 021). Every page under `/u/{username}` (dashboard,
  Anime DNA, years in review, anime pages, compare) has one of three levels: **public** (everyone), **members**
  (anyone signed in to this Frunchy; a signed-out visitor is sent to sign in and back to the page) and
  **private** (only its owner; anyone else gets the same 404 as for a username
  that doesn't exist). Operators get no exception. On `/account#visibility` the owner chooses
  (a choice that outlives any change of the instance default), and can create one **share link**
  (`/s/{token}`): it is shown once, only its hash is stored, and whoever opens it can see the whole profile in
  that browser until the owner replaces the link or turns it off. Instance operators set the default with
  `Frunchy:Profiles:DefaultVisibility` (below). Comment authors link to their profile only for viewers who can
  see it; charts and "Watched by N" counts never name anyone and are unchanged. See
  [the spec](specs/017-private-profiles/private-profiles.spec.md).
- The extension keeps using the sync key exactly as before (import contract v1.2).

## Tech Stack

- **Language:** F#
- **Web Framework:** [Oxpecker](https://lanayx.github.io/Oxpecker/src/Oxpecker/) (F# on ASP.NET Core endpoint routing)
- **Views:** Oxpecker.ViewEngine (server-rendered HTML), HTMX 4 + Alpine.js, Tailwind via CDN on the shared design system: tokens in `Views/Theme.fs` (the same names and values as the browser extension), components in `Views/Components.fs` (see `FRONTEND.md`)
- **Database:** PostgreSQL with Npgsql
- **Background Jobs:** .NET BackgroundService
- **External API:** MyAnimeList API v2 (official, client id in Bella), or Jikan as an alternative

## Getting Started

### Prerequisites
- .NET SDK 10
- Docker running (Aspire starts Postgres and Megáfono in containers, the tests use Testcontainers)
- To run the whole platform: nothing more. The AppHost pulls Megáfono (the fediverse service, a separate repo) as the published images `ghcr.io/cosmic-chimps/megafono` and `megafono-gateway`, pinned by `Megafono:ImageTag` (`0.2.0`). To try an unreleased Megáfono, set `Megafono:BuildFromSource` to `true` and `Megafono:SourcePath` to a checkout (default `../../Megafono`)
- Optional, to sign in with Umbral (our own OpenID Connect provider, a separate repo) under the AppHost: nothing to check out: the AppHost pulls `ghcr.io/cosmic-chimps/umbral` at `Umbral:ImageTag` (`0.1.1`). To try an unreleased Umbral, set `Umbral:BuildFromSource=true` and a checkout at `../../Umbral` (or `Umbral:SourcePath`) is built from its `Dockerfile`; without the checkout the AppHost warns and runs without Umbral
- To run Frunchy alone: PostgreSQL 14+ (locally it runs in Docker: container `postgres-postgres-1`)

### Run it locally (start here)

From the repo root:

```bash
bella sdk run -- aspire run
```

That's the whole platform: Postgres, Megáfono and its gateway, Umbral (if checked out) and Frunchy, with Frunchy reading its secrets from Bella. `Ctrl+C` stops everything; the data stays in Docker volumes.

**Which command?**

| Command | What you get |
|---|---|
| `bella sdk run -- aspire run` | **Use this one.** The Bella CLI hands its credentials (not the secrets) to the AppHost; Frunchy inherits them and fetches its own secrets from Bella (project `frunchy`, environment `development`, chosen by the gitignored `.bella` file in the repo root): Google, the MyAnimeList client id, `Frunchy:RootOperator`, and any provider settings. They are re-read every minute without a restart. |
| `aspire run` (or `dotnet run --project AppHost`) | Everything runs, but Frunchy only sees `appsettings.json` and its user secrets: no Google sign-in and no MyAnimeList enrichment unless they are in user secrets. |
| `bella run -- aspire run` | Don't. It copies **every** Bella secret as an environment variable into the AppHost and every process it starts, frozen until a restart. It works, but there is no reason to spread them further. |

Bella values reach Frunchy only. The containers (Postgres, Megáfono, the gateway, Umbral) get just what the AppHost gives them. Variables the AppHost sets on Frunchy (the database, the Megáfono settings, Umbral once registered) win over Bella.

**First time only:**
1. Docker running, and `bella login` once (`bella whoami` shows who you are).
2. The Megáfono master key (base64 of 32 bytes; keep a copy):
   ```bash
   dotnet user-secrets set "Parameters:megafono-master-key" "$(openssl rand -base64 32)" --project AppHost
   ```
3. Optional, only to build Umbral from source (`Umbral:BuildFromSource=true`; by default its published image is pulled): a checkout at `../../Umbral`. When working from a git worktree that relative path points somewhere else, so set the absolute one: `dotnet user-secrets set "Umbral:SourcePath" "/path/to/Umbral" --project AppHost`. Registering Frunchy in Umbral is a one-time manual step, [below](#run-the-platform-with-aspire-feature-014).

**Where things are** (`aspire run` prints the dashboard link with its login token):

| What | URL |
|---|---|
| The site (through the gateway, as in production) | http://localhost:5300 |
| Frunchy directly (the extension's dev URL) | http://localhost:5099 |
| Aspire dashboard (logs, resources, connection strings) | http://localhost:15180 |
| Umbral and its admin (`/admin`) | http://localhost:5380 |

**Getting in.** Sign-up is invite-only. Make an invite against the AppHost's database (copy the `frunchydb` connection string from the dashboard: resource `pg`, database `frunchydb`), then sign in at http://localhost:5300/signin with a configured provider; a new identity lands on the sign-up page, which asks for the code:
```bash
ConnectionStrings__Database="<connection string from the dashboard>" dotnet run -- invite-create
```
A provider's redirect URI under the AppHost is the gateway's: `http://localhost:5300/signin-google` and `http://localhost:5300/signin-umbral` (Frunchy alone uses 5099). If Bella's `development` environment holds Umbral settings from running Umbral by itself (authority `http://localhost:5173`), they stay in effect under the AppHost until the AppHost's own Umbral is registered as described below.

### Deploy to Caravana

The same AppHost deploys Frunchy and its Postgres to [Caravana](https://github.com/Cosmic-Chimps/caravana) with `aspire deploy` (publish mode builds its own graph: Frunchy, its Postgres and, with federation on by default, Megáfono, its gateway and its database; `Deploy:Federation=false` keeps the first two only). The parameters, the registry login and the one-time Caravana and Umbral setup are in [docs/run/install/caravana.md](docs/run/install/caravana.md) (published at [jjchiw.github.io/frunchy](https://jjchiw.github.io/frunchy/install/caravana/)); how the maintainers release and deploy their own instance is in [docs/maintainers/releasing.md](docs/maintainers/releasing.md).

**The first account on a new deploy.** While there are no accounts, every start prints a one-time **setup invite** in the console output (feature 023). Open the app's logs (in Caravana: the app (`frunchy--production--frunchy`) > Logs, on the **`frunchy`** copy, not `pg`; with Docker, `docker logs`), copy the invite from the banner, sign in at `/signin`, and enter it on the sign-up page. That account becomes an operator, so from then on it creates invites in the browser on `/review/invites` (linked from `/account`). Choose the username you set as `root-operator` (`Parameters__root-operator`) to become the root as well, who can also open sign-up on `/review/settings`.

```
================================================================
  Frunchy has no accounts yet.

  Sign in   https://frunchy.example/signin
  Invite    inv_XXXXXXXXXXXX

  The invite works once and makes its account an operator.
  A restart prints a new invite and cancels this one.
================================================================
```

The invite is valid for 7 days and only its hash is stored; the code is written to the console and never to the log levels or sinks. Restarting while there are still no accounts cancels the old invite and prints a new one; a second copy that starts within two minutes of the first prints a short note instead ("look for it in the other copy's log") so two codes never compete. Once an account exists nothing is printed again. Set `Frunchy:SetupInvite:Enabled=false` to turn it off.

**The fallback: a console command.** If you turned the setup invite off, or lost it, the first invite also comes from the operator CLI inside the running container, which already has the database connection. In Caravana: the app > Running > Run a command, in the box of the **`frunchy`** copy (not `pg`):
```
dotnet /app/FrunchyBackend.dll invite-create
```
It prints the code once (valid 7 days; `invite-create --days 30` for longer, 1 to 365). If `dotnet` isn't found, run `/app/FrunchyBackend invite-create`. An invite made this way is a normal one: it gives no operator rights, so choose the root's username or run `operator-add <username>` afterwards. Any other operator command runs the same way (`dotnet /app/FrunchyBackend.dll user-list`, `operator-add <username>`…).

Releasing deploys it. The preferred way is GitHub's button: Actions > Release > Run workflow on `main` with the version (`X.Y.Z`), and the workflow prepares the changelog on `main`, tags it and deploys, with nothing tagged locally. Pushing a `vX.Y.Z` tag from `main` still works and runs the tests and then `aspire deploy` in GitHub Actions, keyless through Bella Baxter (a pre-release tag such as `v0.2.0-rc.1` only builds the self-host image). The repo pins the Aspire CLI in `.config/dotnet-tools.json`, so `dotnet tool restore` then `dotnet aspire deploy` works locally too (the globally installed `aspire` does as well). One-time setup: "Deploying from a tag" in the same document. Each release's notes are its section of [CHANGELOG.md](CHANGELOG.md), written by hand under "Unreleased" as features land; the workflow refuses a tag with nothing there, and publishes the section as the GitHub Release.

### Run the platform with Aspire (feature 014)

`AppHost/` is an F# [Aspire](https://aspire.dev) AppHost that starts Postgres (databases `frunchydb` and `megafono`), Megáfono, its gateway and Frunchy, with the shared secrets wired in. Aspire is only the development orchestrator: production is the compose file below.

1. **Master key**, once. Megáfono encrypts every actor's private key with it, so it must be base64 of 32 bytes, and you keep a copy:
   ```bash
   dotnet user-secrets set "Parameters:megafono-master-key" "$(openssl rand -base64 32)" --project AppHost
   ```
   The token and webhook secret between Frunchy and Megáfono are generated and persisted in the same user secrets. `Parameters:domain` defaults to `frunchy.test`.
2. **Run** (see [Run it locally](#run-it-locally-start-here) for why `bella sdk run`; plain `aspire run` or `dotnet run --project AppHost` run without Bella):
   ```bash
   bella sdk run -- aspire run
   ```
   The Aspire dashboard lists `pg`, both databases, `megafono`, `gateway` and `frunchy`. The **gateway** is the one public entrance on a single domain: Megáfono's routes (`/.well-known/webfinger`, `/.well-known/nodeinfo`, `/nodeinfo/*`, `/ap/*`, `/inbox`) go to Megáfono and everything else to Frunchy. Megáfono's internal API (port 8081) is reachable only by Frunchy.
3. **The domain is permanent once you federate**: actor ids are `https://{domain}/ap/actors/{users.id}` and changing the domain later orphans every follower.

**Fixed ports.** The site (the gateway) is always `http://localhost:5300` (`Gateway:Port`) and Umbral `http://localhost:5380` (`Umbral:Port`). They are pinned because sign-in redirect URIs are registered once and must not move. Open the site on 5300, not on Frunchy's own port.

**Sign in with Umbral (optional).** With `Umbral:Enabled` (default `true` in `AppHost/appsettings.json`) the AppHost pulls Umbral's published image (`Umbral:ImageTag`, `0.1.1`; `Umbral:BuildFromSource=true` builds the checkout at `Umbral:SourcePath`, default `../../Umbral`, instead) and starts it with its dev settings (plain http on `localhost`, a volume `umbral-data`). Frunchy's Umbral sign-in stays off until Frunchy is registered in Umbral, which cannot be automated (the client id and secret are generated in its admin). Once per `umbral-data` volume (wiping the volume means doing it again):
1. Claim Umbral: `docker exec <umbral container> /app/Umbral reset-credential` prints a credential for `http://localhost:5380/admin`, or use the setup token from Umbral's log at `/admin/setup`.
2. Under Connectors, enable the **fake connector**. It is dev only: it exists because the AppHost sets `UMBRAL__ALLOW_FAKE_CONNECTOR`, and it signs anyone in without a real identity.
3. Apps, Create app, **Web application**, redirect URI exactly `http://localhost:5300/signin-umbral`. Copy the client id and secret.
4. Store them and restart the AppHost:
   ```bash
   dotnet user-secrets set "Parameters:umbral-client-id" "<client id>" --project AppHost
   dotnet user-secrets set "Parameters:umbral-client-secret" "<client secret>" --project AppHost
   ```
   Frunchy then starts with the Umbral provider on (authority `http://localhost:5380`) and waits for Umbral. Until both are set the AppHost prints these steps and leaves the provider off. Google can still be configured through Bella or user secrets as before.

In production (`deploy/compose.yaml`) Umbral is the optional `umbral` profile, from `ghcr.io/cosmic-chimps/umbral` pinned by `UMBRAL_VERSION` (0.1.1); see `deploy/.env.example`.

**One-time wipe.** The schema bootstrap now assumes an empty database, and the AppHost uses its own volume (`frunchy-pg`), so nothing from before carries over. If you ran an older version against `postgres-postgres-1`, drop its old databases (dev data, not real history):
```bash
docker exec postgres-postgres-1 dropdb -U postgres frunchydb
docker exec postgres-postgres-1 dropdb -U postgres megafono   # if it exists
```

**Starting the AppHost's database from empty** (to see the setup invite, for example). Stop the AppHost, then `aspire stop --force --volumes`. That removes only the named volumes Aspire created and records as its own for this AppHost's path; a `frunchy-pg` volume made by an older Aspire, or by the AppHost from another checkout or worktree, is adopted, not owned, and survives (`docker volume inspect frunchy-pg` shows `Labels: null`). Remove such a volume once by hand, with the AppHost stopped: `docker volume rm frunchy-pg` (Megáfono's local database lives in the same Postgres and goes too; `umbral-data` is separate). The next start creates it under Aspire's ownership. On start Frunchy logs either the setup-invite banner or why it didn't print one ("the database already has N account(s)").

**Operator commands against the AppHost's database.** The commands read `ConnectionStrings__Database`: copy the `frunchydb` connection string from the Aspire dashboard (resource `pg`, database `frunchydb`) into that variable for the command:
```bash
ConnectionStrings__Database="Host=localhost;Port=<port>;Username=postgres;Password=<password>;Database=frunchydb" \
  dotnet run -- user-create animegolden "AnimeGolden"
```

### Federation under Aspire (feature 015)

With the platform running (`dotnet run --project AppHost`, federation on, domain `frunchy.test`), Frunchy is on the fediverse through Megáfono. Check it step by step:

1. **Accounts.** Create a user (`dotnet run -- user-create animegolden "AnimeGolden"` against the AppHost's database) and ask the gateway for it: `curl "https://frunchy.test/.well-known/webfinger?resource=acct:animegolden@frunchy.test"` (resolve `frunchy.test` to the gateway, or send a `Host` header). A series answers the same way by its handle, which is made the first time its page is shown (`/anime/{seriesId}` shows it as "Follow on the fediverse") or set with `series-handle`.
2. **A comment becomes a thread and a reply.** Sign in, comment on an episode page, then look at the queue with `fediverse-status`: a thread and the comment are sent within seconds (the worker polls every 5 seconds and retries with backoff when Megáfono is down). Megáfono's database then holds the series' thread post and the user's reply to it, and the episode page carries the thread as its ActivityPub alternate link.
3. **Replies in.** A reply to the thread from another server reaches `POST /megafono/webhooks` and shows on the episode page with its author's handle and server; content warnings become spoilers. Remote peers need Megáfono's dev-fediverse kit, which doesn't exist yet.
4. **Blocks.** `/account` lists the blocks of the signed-in user with a form to add one (a handle, an actor address or a server name); operators manage instance blocks on `/review/fediverse`.

Switch it off with `Frunchy:Federation:Enabled=false`: the routes, the worker and every handle line disappear and the site works as before.

### Settings added by feature 015

| Key | Default | Meaning |
|---|---|---|
| `Frunchy:FediverseWorkerEnabled` | `true` | Runs the outbox worker (only with federation on). The tests turn it off and drive it directly |

### Run Frunchy alone (federation off)

No Aspire, no Megáfono: Frunchy is a complete web app without federation (`Frunchy:Federation:Enabled` is `false` by default).

1. **Database**: `appsettings.json` → `ConnectionStrings:Database` (default
   `Host=localhost;Port=5432;Username=postgres;Password=postgres;Database=frunchydb`), or override with the
   `ConnectionStrings__Database` environment variable. The schema is created on startup on an empty database;
   a database from an older layout isn't migrated, so create a fresh one (there's no local `psql`, so run it
   inside the Postgres container, or use DBeaver):
   ```bash
   docker exec postgres-postgres-1 createdb -U postgres frunchydb
   ```

2. **Create a user**, which prints their sync key once (paste it in the extension):
   ```bash
   dotnet run -- user-create animegolden "AnimeGolden"
   ```

3. **Run** on `http://localhost:5099` (the URL the extension uses in development):
   ```bash
   dotnet run --launch-profile http
   ```

4. **Test** from the repo root (`FrunchyBackend.slnx`; the tests need Docker, not Aspire or Megáfono):
   ```bash
   dotnet test
   ```

### Settings added by feature 014

| Key | Default | Meaning |
|---|---|---|
| `Frunchy:Federation:Enabled` | `false` | When `true`, the four keys below are required and startup fails naming the missing key (never its value) |
| `Frunchy:Federation:Domain` | | The public host, no scheme. Permanent once federating |
| `Frunchy:Megafono:Url` | | Megáfono's **internal** API base URL (port 8081), never through the gateway |
| `Frunchy:Megafono:Token`, `Frunchy:Megafono:WebhookSecret` | | Bearer token and webhook HMAC key shared with Megáfono |
| `Frunchy:SetupInvite:Enabled` | `true` | While there are no accounts, each web start prints a one-time setup invite in the console (its account becomes an operator). `false` for self-hosters who create the first account with the CLI |
| `Frunchy:Database:StartupWaitSeconds` | `60` | How long a start (web or CLI) waits for the database to accept a connection, retrying after 1 s, 2 s, then every 3 s, before exiting with an error. `0` fails at once. Lets Frunchy and its Postgres start together |
| `Frunchy:TrustedProxies` | empty | Comma- or semicolon-separated IPs or CIDRs whose `X-Forwarded-For/-Proto/-Host` are believed; empty means none |

### Setting added by feature 017

| Key | Default | Meaning |
|---|---|---|
| `Frunchy:Profiles:DefaultVisibility` | `members` | `private`, `members` or `public` (case-insensitive; blank means `members`): what a profile is for users who never chose. Any other value stops startup naming the key. A user's own choice always outranks it |

### Health check, keys and releases (feature 016)

- **Health check**: `GET /healthz` answers `200 ok` while Frunchy can reach its database (one second at most) and `503 unavailable` otherwise, as plain text that is never cached, with no cookie and for any Host header. It never depends on Megáfono, MyAnimeList or a sign-in provider. Caravana and other orchestrators call it on the container's own address (port 8080 in the image).
- **Encryption key** (`Frunchy:DataProtection:EncryptionKey`, base64 of 32 bytes: `openssl rand -base64 32`): the keys that protect session cookies and form tokens are stored in Postgres (`data_protection_keys`), so a restart, a release or a second copy keeps everyone signed in. This key encrypts them (AES-256-GCM), so a database backup alone can't forge a session. **The Production environment refuses to start without it**, and a value that isn't base64 of 32 bytes stops startup in every environment, naming the setting and never the value. Keep it in Bella and **back it up apart from the database**: losing it makes the stored keys unreadable and signs everyone out (nothing else is lost). Development, the AppHost and the tests run without it; the keys are then stored as plain XML. `Frunchy:DataProtection:KeysPath` is retired: setting it logs a warning and does nothing.
- **CI and releases**: `.github/workflows/ci.yml` builds the solution and runs every test on each push and pull request. Pushing a tag `vX.Y.Z` runs `.github/workflows/release.yml`: the same tests, then an image for `linux/amd64` and `linux/arm64` pushed to `ghcr.io/<owner>/frunchy:X.Y.Z` (never `latest`: pin a version or its digest, which the run's summary lists). The version is stamped into the app and named in its startup log. The release pipeline and the deploy job are described in [`docs/maintainers/releasing.md`](docs/maintainers/releasing.md).

### Settings added by feature 016

| Key | Default | Meaning |
|---|---|---|
| `Frunchy:DataProtection:EncryptionKey` | | Base64 of 32 bytes; encrypts the stored data-protection keys. Required in Production |
| `Frunchy:DataProtection:KeysPath` | | Retired: logs a warning and is ignored |

Compose: `FRUNCHY_DATA_PROTECTION_KEY` (required) and `FRUNCHY_IMAGE` (default `ghcr.io/jjchiw/frunchy`).

### Self-hosting with Docker Compose

`Dockerfile` builds Frunchy; `deploy/compose.yaml` runs it with Postgres 18. Federation is an optional profile that adds Megáfono and its gateway (pinned `0.2.0`). `FRUNCHY_DATA_PROTECTION_KEY` is required (see above); there is no keys volume:

```bash
cp deploy/.env.example deploy/.env      # fill it in: every variable has its generation command
docker compose -f deploy/compose.yaml --env-file deploy/.env up -d --build
```

The first account, before anyone can sign in: while there are no accounts the app prints a one-time setup invite in its console output (`docker compose -f deploy/compose.yaml logs frunchy`); sign in, enter it, and that account becomes an operator (the username of `FRUNCHY_ROOT_OPERATOR` also becomes the root). The fallback, with `Frunchy:SetupInvite:Enabled=false`: `docker compose -f deploy/compose.yaml exec frunchy dotnet FrunchyBackend.dll invite-create` (the same CLI as under "Operator commands"; a normal invite, no operator rights).

Without the profile you get Frunchy and Postgres, and Frunchy listens on `127.0.0.1:${FRUNCHY_PORT}`. To federate, set `COMPOSE_PROFILES=federation` and `FRUNCHY_FEDERATION_ENABLED=true` together with `DOMAIN` and the Megáfono secrets; the gateway then listens on `127.0.0.1:${GATEWAY_PORT}` and is the entrance of the domain. Neither terminates TLS: put a TLS proxy in front. Megáfono's internal port 8081 is never published. **`DOMAIN` is permanent once you federate, and `MEGAFONO_MASTER_KEY` and `FRUNCHY_DATA_PROTECTION_KEY` must be backed up apart from the database.**

### Sign-in providers (optional locally; the tests use a fake provider)

1. Register a free OAuth app. **Google**: Cloud Console → Credentials → OAuth client ID (Web),
   redirect `http://localhost:5099/signin-google`. **Umbral** (our self-hosted OpenID Connect provider, run
   from its own repo on `http://localhost:5173`): admin UI → Apps, redirect `http://localhost:5099/signin-umbral`;
   its `Authority` is already in `appsettings.json`.
2. Store the credentials **outside the repo**. Never put them in `appsettings*.json` (a test enforces this).
   - **Bella Baxter** (our own secrets manager, recommended). In the Bella project `Frunchy`, environment
     `development`, add the secrets with `__` as the section separator:
     `Frunchy__Auth__Providers__Google__ClientId`, `Frunchy__Auth__Providers__Google__ClientSecret` and
     `Frunchy__Auth__Providers__Google__Enabled` = `true`. Then run through the Bella CLI, which hands the
     app its Bella credentials (the app fetches the secrets itself, via `BellaBaxter.AspNet.Configuration`):
     ```bash
     bella sdk run -- dotnet run --launch-profile http
     ```
     Alternatively, store a Bella API key once (`dotnet user-secrets set "BellaBaxter:ApiKey" "bax-…"`) and
     use plain `dotnet run`. Bella values override appsettings and user secrets; environment variables still
     win. Secrets are polled every minute, and a rotated provider credential is used on the next sign-in
     without a restart (enabling or disabling a provider still needs one). Without Bella credentials, Bella
     isn't used at all.
   - **User secrets**:
     ```bash
     dotnet user-secrets set "Frunchy:Auth:Providers:Google:ClientId" "<id>"
     dotnet user-secrets set "Frunchy:Auth:Providers:Google:ClientSecret" "<secret>"
     dotnet user-secrets set "Frunchy:Auth:Providers:Google:Enabled" "true"
     ```
   In production use Bella or environment variables (`Frunchy__Auth__Providers__Google__ClientSecret`) and
   set the data-protection encryption key ([below](#health-check-keys-and-releases-feature-016)) so sessions survive
   restarts. The site refuses to start if a provider is enabled without its credentials.
3. `dotnet run --launch-profile http` (Development, so user secrets are loaded; the AppHost runs Frunchy in Development too) and open `/signin`.

### Operator commands

`dotnet run -- <command>` from the repo root (with `ConnectionStrings__Database` pointing at the database), or inside a running container: `dotnet /app/FrunchyBackend.dll <command>` (Caravana's "Run a command" on the `frunchy` copy, or `docker compose … exec frunchy dotnet FrunchyBackend.dll <command>`):
- **Users**: `user-create <username> <displayName>`, `user-regenerate-key <username>`,
  `user-reset-binding <username>`, `user-rebuild <username>`, `user-delete <username> --yes`, `user-list`.
- **Invites** (feature 002): `invite-create [--days N]`, `invite-list`, `invite-revoke <id>`.
- **Operators** (feature 008): `operator-add <username>`, `operator-remove <username>`, `operator-list`. They work without a root configured, so they are the way back in if the root can't sign in.
- **Fediverse** (feature 015): `fediverse-status` (federation settings without secrets, outbox counts by state and kind, the oldest waiting item; always exit 0), `series-handle <seriesId> <handle>` (set a series handle until its thread is published; exit 0 set, 1 usage or a handle that breaks the rule, 2 unknown series, 3 already federated, 4 taken by another series or a user).
- **MyAnimeList enrichment** (feature 003): `mal-status`, `mal-list [--status S] [--limit N]`,
  `mal-show <crSeriesId>`, `mal-set <crSeasonId> <malId>`, `mal-none <crSeasonId>`,
  `mal-retry <crSeasonId | crSeriesId>`, `mal-retry-unmatched` (feature 032: queue every automatic no-match once more), `mal-auto <crSeasonId>` (feature 007: back to automatic), `mal-rebuild` (no requests).

Details are in [`001 contracts/operator-cli.md`](specs/001-crunchyroll-history-import/contracts/operator-cli.md),
[`002 contracts/operator-cli.md`](specs/002-social-login-accounts/contracts/operator-cli.md)
[`003 contracts/operator-cli.md`](specs/003-mal-enrichment/contracts/operator-cli.md)
and [`008 contracts/operators.md`](specs/008-root-operator/contracts/operators.md).

**Root operator** (feature 008): set `Frunchy:RootOperator` to one username (`Frunchy__RootOperator` in Bella or the environment; read on every request, case-insensitive, empty or missing means no root). The root is configuration only, never a row, and can't be added or removed. Operators the root adds live in the `operators` table. `Frunchy:Operators` (feature 007) is retired and grants nothing.

### MyAnimeList enrichment (feature 003)

A background worker matches every Crunchyroll season to MyAnimeList through
MyAnimeList's official API v2 and stores the details (genres, studios, format, year, score) in
shared catalog tables. Imports never wait for it, and page views never call MyAnimeList. The public
dashboard then shows score and genres on the recent cards, plus a "Top genres" section.

- **Client id**: register an app at https://myanimelist.net/apiconfig (type `web`, redirect
  `http://localhost:5099/`; only the Client ID is used). Store it in Bella as
  `Frunchy__Mal__ClientId`, or with `dotnet user-secrets set "Frunchy:Mal:ClientId" "…"`, never in
  appsettings. Without it the site runs and enrichment stays off, with a warning in the log.
  `Frunchy:Mal:Provider=jikan` switches to Jikan, which needs no credentials.

- **Pace and retries**: at most 1 request per second, retries included. Temporary errors (429
  honouring `Retry-After`, 5xx, timeouts) are retried 3 times. After that the season waits
  1 min, 2, 4… up to 6 h. After 5 failed lookups in a row the worker pauses 5 minutes, then sends one
  probe. Nothing is lost on restart: the queue is Postgres.
- **Uncertain matches** are recorded as `ambiguous` (with candidates) or `no_match`, never guessed.
  Fix them with `mal-list` and `mal-set` / `mal-none`, or on the web at `/review/mal` (operators, see
  `Frunchy:RootOperator`); manual decisions are never overwritten, and `mal-auto` hands one back to the matcher.
- **Settings** (`appsettings.json`, no secrets): `Frunchy:EnrichmentWorkerEnabled`,
  `Frunchy:Mal:{Provider, BaseUrl, RequestsPerSecond, RetryBaseDelay, AttemptTimeout}` (plus the
  `ClientId` secret),
  `Frunchy:Enrichment:{PauseAfterFailures, PauseFor, RefreshAfterDays, RefreshAiringAfterDays}`,
  `Frunchy:Charts:MinPeople` (feature 012, optional: the fewest people a chart row or "Watched by" count needs; default 3, never below 2).

## What's NOT Included (MVP)

- ❌ Wolverine / Event Sourcing
- ❌ Message queues (Kafka, RabbitMQ)
- ❌ CQRS (formal pattern)
- ❌ Microservices
- ❌ Manual anime lists
- ❌ User ratings
- ❌ Social features (for now)

**Why?** Keep it boring and simple until we discover the interesting analytics that users actually want to see. That will drive the architecture evolution.

## Roadmap

Features are built through spec-kit (`specs/###-name/`), in this order:

| # | Feature | Status |
|---|---|---|
| 001 | **Crunchyroll history import + real dashboard**: raw import, normalization to watch events, import status, public per-user dashboard (`/u/{username}`), sync-key identity bound to the user's Crunchyroll account, English/Spanish UI | Implemented ([spec](specs/001-crunchyroll-history-import/spec.md)) |
| 002 | **Accounts**: sign in through an external provider (Google / Umbral), self-service sign-up, sync key and account deletion. **Required before inviting a second user.** | Implemented ([spec](specs/002-social-login-accounts/spec.md)) |
| 003 | **MAL enrichment**: match Crunchyroll seasons to MyAnimeList through its official API (paced, retried, per distinct anime): genres, studios, format, scores; score, genres and "Top genres" on the dashboard; operator review commands | Implemented ([spec](specs/003-mal-enrichment/spec.md)) |
| 004 | **Anime DNA profile + shared design system**: genre distribution, favourite studio, dominant decade, viewing pace, insignia anime; the whole site on the "Neo-Scrobble Profile" design system shared with the extension | Implemented ([spec](specs/004-anime-dna-design-system/spec.md)) |
| 005 | **Year in review**: one calendar year of a profile (totals, months, most watched series, genres, studios, formats, new versus continued, longest streak), linked from the dashboard and the DNA page | Implemented ([spec](specs/005-year-in-review/year-in-review.spec.md)) |
| 006 | **Anime page**: one series as a profile watched it (progress, seasons with MyAnimeList details, episodes), linked from every series title | Implemented ([spec](specs/006-anime-page/anime-page.spec.md)) |
| 007 | **MyAnimeList review**: operators fix and undo MyAnimeList matches on the web (`/review/mal`), through the same actions as the CLI; everyone else gets a 404 | Implemented ([spec](specs/007-mal-review/mal-review.spec.md)) |
| 008 | **Root operator**: one root operator (`Frunchy:RootOperator`) adds and removes operators on the web (`/review/operators`) or with `operator-add` / `operator-remove`; operators live in a table, security events on both accounts | Implemented ([spec](specs/008-root-operator/root-operator.spec.md)) |
| 009 | **Episode page and comments**: a public page per catalog episode (`/anime/{seriesId}/episode/{episodeId}`) with its details, Crunchyroll and MyAnimeList links and a comment thread; signed-in users comment (spoilers behind a toggle), edit and delete their own, operators hide and unhide; the table is shaped for the fediverse integration in [`docs/fediverse.md`](docs/fediverse.md) | Implemented ([spec](specs/009-episode-comments/episode-comments.spec.md)) |
| 010 | **Night Broadcast design system**: the whole site restyled (warm dark surfaces, amber for you, rose for others, Bricolage Grotesque / Figtree / IBM Plex Mono), same token names, shared with the extension through a new contract | Implemented ([spec](specs/010-night-broadcast/night-broadcast.spec.md)); the extension follows in its own session |
| 011 | **Taste compatibility**: a signed-in viewer sees how their taste matches someone else's, as a level in words (never a percentage), on a card on that dashboard and on `/u/{username}/compare` (genre shares side by side, shared series, shared studios); both need 15 fully watched episodes | Implemented ([spec](specs/011-taste-compatibility/taste-compatibility.spec.md)) |
| 012 | **Charts and trends**: the most-watched series this week, this season and of all time (`/charts`), ranked by people, with movement and an 8-week trend on the week chart, and "Watched by N people on Frunchy" on anime and episode pages; nothing shows below `Frunchy:Charts:MinPeople` people (default 3) | Implemented ([spec](specs/012-charts-trends/charts-trends.spec.md)) |
| 013 | **Series page**: a public page per series (`/anime/{seriesId}`) with its seasons, MyAnimeList details, known episodes with their comment counts and "Watched by N people"; chart rows, the episode page and the anime page link to it; new usernames can no longer end in a dash (Mastodon refuses them) | Implemented ([spec](specs/013-series-page/series-page.spec.md)) |
| 014 | **Aspire platform reset**: an F# Aspire AppHost runs Postgres, Megáfono, its gateway and Frunchy on one domain; a federation switch (off by default) with validated Megáfono settings; forwarded headers only from trusted proxies; Discord removed; a clean schema bootstrap; a Dockerfile and a compose file with an optional federation profile | Implemented ([spec](specs/014-aspire-platform/aspire-platform.spec.md)) |
| 015 | **Fediverse integration**: users are `@username@domain` and series are `@series-handle@domain` on the fediverse; each episode gets a thread post from its series; comments go both ways (a Frunchy comment is a reply, a Mastodon reply shows on the episode page, edits and deletes follow); deleting an account deletes its actor; users block accounts and servers from `/account`, operators from `/review/fediverse`; a Postgres outbox and a worker talk to Megáfono; `fediverse-status` and `series-handle` commands | Implemented ([spec](specs/015-fediverse/fediverse.spec.md)); following and a feed wait for Megáfono's feed feature |
| 016 | **Deploy readiness**: tests on every push (GitHub Actions); `GET /healthz` for Caravana (the app and its database); the data-protection keys in Postgres, encrypted with a configured key, so releases and parallel copies keep everyone signed in; a `v*` tag publishes a two-architecture image on GHCR (never `latest`); the compose file moves to Postgres 18 with no keys volume | Implemented ([spec](specs/016-deploy-readiness/deploy-readiness.spec.md)); the deploy itself waits for Caravana's publisher |
| 017 | **Private profiles**: every page under `/u/{username}` is private unless its owner chooses otherwise. `Frunchy:Profiles:DefaultVisibility` (default `private`) is what a profile is until its owner chooses; owners choose public or private on `/account` and can share a profile through one secret link (`/s/{token}`, shown once, stored only as a hash, replaced or turned off at will); strangers get the unknown-user 404; comment authors link only when the viewer can see them | Implemented ([spec](specs/017-private-profiles/private-profiles.spec.md)) |
| 021 | **Members-only profiles, the new default**: a third level between private and public, `members` (anyone signed in; signed-out visitors are sent to sign in and back); `Frunchy:Profiles:DefaultVisibility` now defaults to `members`; the first guarded, idempotent upgrade of an existing table (`profile_settings`'s check), run under a lock in one transaction; no change to charts, series or episode pages | Implemented ([spec](specs/021-members-profiles/members-profiles.spec.md)) |
| 019 | **Operators manage invites on the web**: `/review/invites` (operators only, 404 for everyone else) creates invites with the code shown once, lists the 100 newest with their state and revokes active ones, through the same module as the `invite-*` commands; `invite_created` and `invite_revoked` security events; no schema change | Implemented ([spec](specs/019-operator-invites/operator-invites.spec.md)) |
| 020 | **Say sign-up is by invitation, and let the root open it**: `/signin` shows a note and a dialog (invite mode only); the root sets the sign-up mode (`invite` or `open`) on `/review/settings` (404 for everyone else, recent sign-in, `signup_mode_changed` event); new table `instance_settings`, no config key | Implemented ([spec](specs/020-open-signup/open-signup.spec.md)) |
| 023 | **The setup invite**: while there are no accounts, each web start prints a one-time invite in the console (a banner, never the logger); the account that signs up with it becomes an operator; a restart cancels the old one, an advisory lock and a 2-minute window keep two copies from competing; `Frunchy:SetupInvite:Enabled`; `invites.is_setup` by a guarded upgrade | Implemented ([spec](specs/023-setup-invite/setup-invite.spec.md)) |

**Also in the backlog**: deploying the released image to Caravana with Bella Baxter, keyless and with no secrets in GitHub, the way Umbral does it; it waits for Caravana's Aspire publisher (feature 016 built the tests, the health check, the keys and the image). The recipe and what differs for Frunchy are in [`docs/maintainers/releasing.md`](docs/maintainers/releasing.md).

The questions that were open for 017 (what a profile covers, who sees it, how share links work, comments, taste compatibility, the fediverse and the setting) are decided in its [spec](specs/017-private-profiles/private-profiles.spec.md).


## Key Design Decisions

| Decision | Reasoning |
|----------|-----------|
| Store raw imports | Audit trail. Allows reprocessing with new logic |
| JSONB for anime.metadata | Flexibility for varying anime data structures |
| Projection tables for stats | Pre-computed analytics for fast dashboard queries |
| Background service over message queue | No external dependencies for MVP |
| Separate watch_events table | Core domain asset, indexed for fast queries |
| Vertical slices per endpoint | View, SQL and route live together; features change in one file |

## Team Philosophy

"Design the system around the product, not the product around the system."

Start with boring, proven technology. Let usage patterns guide architecture evolution.

