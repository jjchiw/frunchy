# MyAnimeList

Crunchyroll's history says which episodes a person watched. It says little about the shows. Frunchy adds the rest from MyAnimeList: the score, genres, studios, format (TV, movie and so on) and year of each show. A background worker matches every Crunchyroll season to a MyAnimeList entry and stores the details.

What you see once it works:

- A score, up to three genres and a MyAnimeList link on the recent cards of a dashboard, and a "Top genres" section.
- On the Anime DNA page, the favourite studio, the dominant decade, and the genres and formats by watch time. Every figure states how much of the history it covers, because a show Frunchy couldn't match isn't counted there.
- Studios, genres and formats on the year pages, and the MyAnimeList details on a series' page.

Imports never wait for it, and no page view calls MyAnimeList. The worker runs in the background and the pages read what it stored.

## Setting it up

You need a client id from MyAnimeList's API. Create an app at [myanimelist.net/apiconfig](https://myanimelist.net/apiconfig) of type `web`. Frunchy uses only the client id, never the secret or a user login, so the redirect address you enter there doesn't matter to it.

Set it where you keep your secrets:

| Key | Environment variable | Compose variable |
|---|---|---|
| `Frunchy:Mal:ClientId` | `Frunchy__Mal__ClientId` | `FRUNCHY_MAL_CLIENT_ID` |

Don't put it in `appsettings.json`. In Caravana it is the `mal-client-id` parameter.

**Without a client id**, Frunchy runs normally. The worker logs a warning that `Frunchy:Mal:ClientId` is not set and stays off, and the dashboard shows no MyAnimeList details.

### Providers

`Frunchy:Mal:Provider` chooses where the data comes from:

- `mal-api` (the default) uses MyAnimeList's official API v2 and needs the client id.
- `jikan` uses Jikan, an unofficial MyAnimeList API, which needs no credentials.

Any other value stops startup. Only one adapter inside Frunchy knows which provider is in use, and the rest of the site is the same either way. Responses are stored exactly as the provider sent them, so changing provider or fixing a matching rule can re-derive every stored match without a single request. The operator command for that is `mal-rebuild`.

## Pacing

Frunchy sends at most one request a second, retries included (`Frunchy:Mal:RequestsPerSecond`). A temporary error (a 429 that gets `Retry-After` honoured, a 5xx, a timeout) is retried up to three times. After that the season waits one minute, then two, four and so on up to six hours. After five failed lookups in a row the worker pauses for five minutes and then sends one probe. Nothing is lost on a restart: the queue is in Postgres.

A match is refreshed after 30 days, and after 7 days while the show is airing. The settings for all of these are in the [Settings reference](settings.md#myanimelist).

## Matching

Matching is automatic and deliberately careful. The series title finds MyAnimeList's first season, and the other seasons and movies follow its sequel and related links. A dub shares its original's entry. When the matcher isn't sure, it records the season as `ambiguous` (with the candidates it found) or `no_match`. It never guesses.

A search that finds nothing is asked again after three days. Shows that are new, aired in the last 120 days, and still unmatched are looked up again every three days.

### Reviewing matches

Operators fix uncertain matches on the web at `/review/mal`. They can pick a candidate, type an id or a link, mark a season as not listed on MyAnimeList, or ask for a retry. Everyone else gets the plain 404 page. See [Operators](../operate/operators.md).

The same work is available on the command line, described in [the command line](../operate/cli.md):

- `mal-status`: what the queue looks like.
- `mal-list`: the seasons by status.
- `mal-show <crSeriesId>`: one series.
- `mal-set <crSeasonId> <malId>` and `mal-none <crSeasonId>`: decide by hand.
- `mal-retry <crSeasonId or crSeriesId>`: look again.
- `mal-auto <crSeasonId>`: hand a manual decision back to the matcher.
- `mal-rebuild`: re-derive everything from the stored responses, with no requests.

A manual decision is never overwritten by the automatic matcher until you hand it back with `mal-auto`.

### After a release that improves matching

Some releases change the matching rules. When the release notes ask for it under Upgrade, run `mal-retry-unmatched` once after deploying. It queues every automatically unmatched season once more so they are looked up with the new rules, and prints how many it queued. It leaves manual and ambiguous matches alone.

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env exec frunchy dotnet FrunchyBackend.dll mal-retry-unmatched
```

See [Upgrades](../operate/upgrades.md).
