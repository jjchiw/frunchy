# Operator commands

Frunchy has a command line for the jobs an operator does from a terminal: creating accounts and invites, fixing a stuck user, reviewing MyAnimeList matches and checking the fediverse queue. Most of these have a page on the web too, but the commands work when nobody can sign in.

## How to run them

A command is the Frunchy program started with a command name as its first argument. It reads the same configuration as the web app, connects to the same database, prints to the terminal and exits with a code. With no command, the program starts the web app.

Every command first waits for the database, up to `Frunchy:Database:StartupWaitSeconds` (default 60), and then brings the schema up to date, as the web app does at start. Run commands from the same Frunchy version as the app that uses the database.

### With Docker Compose

Run the command inside the running `frunchy` container, which already has the database connection and every setting. From the root of the repository checkout:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env exec frunchy dotnet FrunchyBackend.dll user-list
```

The container's working directory is `/app`, so `dotnet FrunchyBackend.dll` finds the program. `dotnet /app/FrunchyBackend.dll` is the same command with the full path. A value with spaces needs quotes, as in a shell:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env exec frunchy dotnet FrunchyBackend.dll user-create alice "Alice Example"
```

Output goes to your terminal and is not stored. Secrets such as a sync key or an invite code are printed once and can't be shown again.

### On Caravana

Open the app in the console, go to its **Running** tab, and find **Run a command** under the copy of the `frunchy` service (not `pg`). Type the command and press **Run**:

```
dotnet /app/FrunchyBackend.dll user-list
```

Caravana splits the line like a shell would, so quotes work (`user-create alice "Alice Example"`), but there is no shell behind it: pipes, redirects and `$VARIABLES` are not interpreted. The result appears once on the page that loads, with the exit code, output and errors, and is not kept. Each of the two streams is cut at 64 KB, and the page says when it was, so a long `user-list` on a large instance may be cut. Running a command needs the **maintain** role on the app; a deploy token can't do it. A command is stopped after 60 seconds. The app must be running: a copy that isn't running has no form. With several copies of `frunchy`, any one will do, because they share the database.

Caravana records that a command ran, its first word (`dotnet`), its exit code, who ran it and when, in the app's **Recent actions** and the audit log. It never keeps the arguments or the output, so an invite code or sync key a command prints isn't stored there. See [Caravana's page on commands](https://cosmic-chimps.github.io/caravana/operate/commands/).

The deployed image starts Frunchy with `dotnet /app/FrunchyBackend.dll`, so the same path starts a command.

### From a checkout

Run the project with the command after `--`, and give it the database through the `ConnectionStrings__Database` environment variable:

```bash
ConnectionStrings__Database="Host=localhost;Port=5432;Database=frunchydb;Username=postgres;Password=<password>" dotnet run -- user-list
```

When you run the whole platform with `aspire run`, copy the `frunchydb` connection string from the Aspire dashboard (resource `pg`). See [Run locally](../install/local.md).

## Exit codes

Every command exits with 0 on success and prints errors to the error output. The other codes are the same across the commands:

| Code | Usually means |
|---|---|
| 1 | Wrong arguments. The command prints its usage. |
| 2 | The user, season, series or invite you named doesn't exist. |
| 3 | The input is valid but refused: a username taken, something already in that state or not in the state the command needs. |
| 4 | Used where noted below. |

Each command lists its own codes.

## Destructive commands

Most commands only read, or add something. These change or remove things that can't be put back from the command line:

| Command | What changes |
|---|---|
| `user-delete <username> --yes` | Deletes the account and everything it owns, including the raw pages the extension sent. It can't be undone. |
| `user-regenerate-key <username>` | The user's old sync key stops working at once, and their extension fails until they paste the new key. |
| `user-reset-binding <username>` | Forgets which Crunchyroll account and profile the user's history belongs to, so the next accepted sync binds again, possibly to a different one. |
| `user-rebuild <username>` | Throws away the user's computed watch events and has every stored import processed again. The raw pages are kept. Their numbers are incomplete until the worker has finished. |
| `operator-remove <username>` | The user loses operator access on their next request. |

Back up the database before using the first three. See [Backups and restore](backups.md).

## Users

### `user-create <username> "<Display name>"`

Creates an account that has no sign-in and a sync key, and prints the key once:

```
Created user 'alice'.
Sync key (shown only once, paste it in the extension): <generated>
Public dashboard: /u/alice
```

The username is lowercased and must have 3 to 30 characters from `a-z`, `0-9`, `_` and `-`, start with a letter or digit and not end with `-`. Reserved names such as `admin`, `api` and `signin` are refused. The display name has 1 to 60 characters.

The person can then claim the account from the sign-up page with the sync key, which links a sign-in provider to it. That works only while the account has no sign-in linked.

Exit codes: 0 created, 1 wrong arguments or a display name outside 1 to 60 characters, 3 username invalid or taken.

### `user-list`

Lists every account:

```
USERNAME                       DISPLAY NAME                   BOUND     IMPORTS  LAST SYNC (UTC)   SIGN-IN        VISIBILITY
alice                          Alice Example                  yes            12  2026-11-02 08:44  google         members*
```

`BOUND` says whether the account has synced a Crunchyroll history yet. `SIGN-IN` lists the linked providers, or `-`. `VISIBILITY` is the effective profile visibility, and a star after it means the person never chose, so the instance default applies. Always exits 0.

### `user-regenerate-key <username>`

Makes a new sync key, prints it once and turns the old one off at once:

```
New sync key for 'alice' (shown only once; the old key no longer works): <generated>
```

Use it when a key leaked or was lost. It is recorded in the user's security history. Exit codes: 0 done, 1 wrong arguments, 2 unknown user.

### `user-reset-binding <username>`

The first accepted sync of a user binds the account to one Crunchyroll account and profile. After that, a sync from another account or profile is refused with `history_owner_mismatch`. This command forgets the binding:

```
Binding of 'alice' reset; the next accepted submission binds it again.
```

History is kept, so syncing a different Crunchyroll account afterwards adds that history to the same Frunchy account. Use it when someone changed their Crunchyroll account or profile and wants to keep the Frunchy account. Exit codes: 0 done, 1 wrong arguments, 2 unknown user.

### `user-rebuild <username>`

Deletes the user's watch events and import issues, and sets all their imports back to pending. The app's import worker then processes them again from the raw pages, which are never touched:

```
Queued 12 import(s) of 'alice' for reprocessing; the import worker rebuilds them.
```

Use it after a bug in how pages were read has been fixed. The worker of the running app does the work, so the app must be running. Exit codes: 0 queued, 1 wrong arguments, 2 unknown user.

### `user-delete <username> --yes`

> [!CAUTION]
> This deletes the person's account and their raw history, the pages the extension sent. There is no undo. If in doubt, back up first.

Deletes the account and everything it owns: sign-in links, sync key, security history, all imports with their raw pages, watch history, comments, settings and share link. Without `--yes` it refuses and changes nothing. It can't be undone:

```
Deleted user 'alice' with 12 import(s) and 3401 watch event(s). This can't be undone.
```

The catalog shared by everyone (series, episodes, MyAnimeList data) is not touched. With federation on, the command also queues the deletion of the user's account on the fediverse, which the app's outbox sends. Copies other servers already hold may stay. Exit codes: 0 deleted, 1 wrong arguments or `--yes` missing, 2 unknown user.

## Invites

See [Sign-up and invites](sign-up.md) for what invites are.

### `invite-create [--days N]`

Makes a one-time invite valid for 7 days, or N days from 1 to 365, and prints the code once:

```
Invite code (shown only once, give it to the person you invite): inv_XXXXXXXXXXXX
Id: 7c0f3c1e-2f4a-4a77-9d0e-0a6f5d6b1c11 · expires 2026-11-09 14:03 UTC
```

It gives no operator rights. Exit codes: 0 made, 1 wrong arguments or days outside 1 to 365.

### `invite-list`

Lists every invite, newest first, with `ID`, `CREATED (UTC)`, `EXPIRES (UTC)`, `STATE` (`active`, `used`, `revoked` or `expired`) and `USED BY`. Always exits 0.

### `invite-revoke <id>`

Revokes an active invite by the id `invite-list` prints. Exit codes: 0 revoked, 1 wrong arguments, 2 unknown invite, 3 the invite isn't active (already used, revoked or expired).

## Operators

See [Operators and the root](operators.md). These work with no root configured and with nobody able to sign in.

### `operator-add <username>`

Makes an existing user an operator. Exit codes: 0 added, 1 wrong arguments or an invalid username, 2 unknown user, 3 already an operator, 4 the user is the root operator (set in configuration, so it can't be added).

### `operator-remove <username>`

Removes a user's operator access, effective on their next request. Exit codes: 0 removed, 1 wrong arguments or invalid username, 2 unknown user, 3 not an operator, 4 the user is the root operator.

### `operator-list`

Prints the root operator and each listed operator:

```
Root operator (from configuration): alice
USERNAME                       DISPLAY NAME                   ADDED BY                       ADDED (UTC)
bob                            Bob Example                    alice                          2026-11-02 09:10
```

The root line says `none` when no root is configured. `ADDED BY` is `-` when the command line added them. Always exits 0.

## MyAnimeList

Frunchy matches each Crunchyroll season to an entry on MyAnimeList. A season's match has a status: `pending`, `matched`, `ambiguous` (several candidates), `no_match` or `failed`. A person's choice is a `manual` match and is never overwritten by the automatic matcher. These commands read and change the match tables the same way the `/review/mal` pages do. See [MyAnimeList](../configure/myanimelist.md).

Ids are Crunchyroll ids as the commands print them. A season id comes from `mal-list` or `mal-show`.

### `mal-status`

A summary of the queue:

```
SEASONS
  matched    auto       412
  matched    manual       3
  no_match   auto         9
ANIME     held 380, missing on MyAnimeList 1, refreshes due 12
NEXT TRY  2026-11-02 09:15 UTC
ERROR     <the last few errors>
```

Shows the seasons by status and method, how many anime are held, how many have been removed from MyAnimeList, how many refreshes are due, the next time the queue will try a season, and up to five recent errors. Always exits 0.

### `mal-list [--status S] [--limit N]`

Lists the seasons that aren't matched, in queue order, 50 by default. `--status` is `pending`, `matched`, `ambiguous`, `no_match` or `failed`; with it, only that status. For `ambiguous` and `no_match` seasons the candidates are listed under the season. Exit 1 for wrong arguments, otherwise 0.

### `mal-show <crSeriesId>`

Shows every season of a series with its status, method and MyAnimeList entry (id, title, type, year, score, genres). Exit codes: 0, 1 wrong arguments, 2 unknown series.

### `mal-set <crSeasonId> <malId>`

Sets a manual match. Dubs that follow the season follow it too. This is the only command that calls MyAnimeList, to fetch the anime if Frunchy doesn't hold it, so it needs the client id (`Frunchy:Mal:ClientId`):

```
G6NQ5DNZ6 → 52991 Sousou no Frieren (manual)
```

Exit codes: 0 set, 1 wrong arguments, 2 unknown season, 3 MyAnimeList has no anime with that id (the season is unchanged), 4 MyAnimeList is unavailable (nothing changed, try later).

### `mal-none <crSeasonId>`

Marks a season as not on MyAnimeList. It is a manual decision, so the matcher won't change it. Exit codes: 0, 1 wrong arguments, 2 unknown season.

### `mal-retry <crSeasonId | crSeriesId>`

Puts a season, or every season of a series, at the front of the queue for a new lookup. An automatic match goes back to pending. A manual match is kept, and its anime is queued for refresh. Prints `queued N season(s) for a new lookup and M anime for refresh`. Exit codes: 0, 1 wrong arguments, 2 unknown id.

### `mal-retry-unmatched`

Queues every automatic `no_match` once more, with the series' stored searches dropped so the lookup asks MyAnimeList again. Manual and `ambiguous` seasons are left alone. It prints `queued N unmatched season(s) for a new lookup`. Run it once after an upgrade that improves matching, when the release notes say so. Exit 0, or 1 for any argument.

### `mal-auto <crSeasonId>`

Hands a manual decision back to the automatic matcher; the season and the dubs that follow it are queued at the front. Exit codes: 0, 1 wrong arguments, 2 unknown season, 3 the season isn't a manual decision (nothing changed).

### `mal-rebuild`

Re-derives everything Frunchy computed from MyAnimeList's stored answers, and decides every automatic match again from stored data only. It sends no requests. Manual decisions are not touched:

```
re-derived 380 anime; matches: 420 unchanged, 4 changed, 0 left (data not held)
```

It always exits 0. Caravana's console stops a command after 60 seconds, so for a long run use a terminal.

## The fediverse

These two commands work with federation off too, but only `series-handle` changes anything then. See [How federation works](../fediverse/how-it-works.md).

### `fediverse-status`

Shows the federation settings (never a secret), the outbox queue and the follows of other instances:

```
FEDERATION  enabled
DOMAIN      frunchy.example.com
MEGAFONO    http://megafono-internal:8081/
OUTBOX
  done     publish_comment      41
  pending  ensure_thread         2
OLDEST     #118 ensure_thread series-G6NQ5DNZ6, 3 attempts, next try 2026-11-02 09:20 UTC
ERROR      503
FAILED     1 refused for good, not retried
  publish_comment       1
  #97 publish_comment 5d1c…: 400 invalid_request
FOLLOWS    12 series follows on other Frunchy instances
  accepted       11
  pending         1
INSTANCE   otherfrunchy.example.com (12 series)
```

The lines appear only when they have something to say. With federation off it prints `FEDERATION  disabled`. `OLDEST` is the next item waiting, with its attempt count and the last error. `FAILED` lists items Megáfono refused for good, newest five, which are never retried. Always exits 0. What to do with a stuck or failed item is in [Troubleshooting](troubleshooting.md).

### `series-handle <seriesId> <handle>`

Sets by hand the fediverse handle of a series, for a series whose account hasn't been used yet. Frunchy makes a handle from the series' Crunchyroll slug (or its id) when the series first needs one, so you only use this to choose a better one:

```
Series G6NQ5DNZ6 now has the handle frieren.
```

A handle has 1 to 30 characters from `a-z`, `0-9`, `_` and `-`, with no dash at either end. It must not be used by another series or by a username. Once a series' thread has been published, other servers may know the handle, so it can no longer change. Exit codes: 0 set (or already that handle), 1 wrong arguments, a bad series id or a handle that breaks the rule, 2 unknown series, 3 the series has already federated, 4 the handle is taken.
