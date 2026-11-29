# Settings reference

Every setting an operator can set, grouped by topic. Each has a configuration key, written `Frunchy:Section:Key`, an environment variable, and where one exists a variable for the compose `.env` file.

## How settings are read

Frunchy is an ASP.NET Core app and reads its settings from several places. Later ones override earlier ones:

1. `appsettings.json`, shipped in the image. It holds defaults and no secrets.
2. User secrets, in the Development environment only. See [Local development](../install/local.md).
3. A secrets manager, when you use one. Bella Baxter is supported: when its credentials are present, its values join the configuration and are re-read every minute.
4. Environment variables.
5. Command-line arguments.

**Environment variables.** Write a key with `__` (two underscores) where it has `:`. `Frunchy:Mal:ClientId` becomes `Frunchy__Mal__ClientId`. Names are case-insensitive. A value of `true` or `false` is a boolean.

**Docker Compose.** The compose file maps `.env` variables to Frunchy's environment variables, so in compose you set the `.env` name from the third column. A setting with no `.env` variable can still be set by adding its environment variable to the `frunchy` service in a compose override file. See [Docker Compose](../install/compose.md).

**Caravana.** The deploy sets the settings it needs from its own parameters. See [Caravana parameters](#caravana-parameters).

**Secrets.** Sign-in credentials, the MyAnimeList client id, the encryption key and the Megáfono secrets go in environment variables, `.env`, user secrets or a secrets manager. Never in `appsettings*.json`: a test fails if a committed settings file holds a non-empty client id or secret. Frunchy never prints a secret value in an error.

In every table, "required" means Frunchy refuses to start without it, or the service named does.

## Database

| Key | Environment variable | `.env` variable | Default | What it does |
|---|---|---|---|---|
| `ConnectionStrings:Database` | `ConnectionStrings__Database` | built from `POSTGRES_PASSWORD` | `Host=localhost;Port=5432;Username=postgres;Password=postgres;Database=frunchydb` | The Postgres connection string. The default suits local development only. Compose and Caravana set it for you. Required in practice on a real deployment. |
| `Frunchy:Database:StartupWaitSeconds` | `Frunchy__Database__StartupWaitSeconds` | none | `60` | How long a start waits for the database to accept a connection, retrying after 1, 2, then every 3 seconds. `0` fails at once. A whole number from 0 to 3600, otherwise startup stops naming the key. This lets Frunchy and Postgres start together. |
| none | `POSTGRES_PASSWORD` in the `postgres` service | `POSTGRES_PASSWORD` | none, required | The password of the Postgres user `frunchy`, for both databases. Compose only. Letters and digits only, because it goes into connection strings. Generate with `openssl rand -hex 24`. It takes effect when Postgres first creates its volume, and changing it later does not change the password inside an existing volume. |

Frunchy creates and updates its own tables when it starts. There is no migration command.

## Image, ports and profiles (compose only)

| `.env` variable | Default | What it does |
|---|---|---|
| `FRUNCHY_IMAGE` | `ghcr.io/jjchiw/frunchy` | The Frunchy image. Pin a version, for example `ghcr.io/jjchiw/frunchy:X.Y.Z`. There is no `latest`. With the default, Compose builds from the checkout. |
| `FRUNCHY_PORT` | `8080` | The host port of Frunchy, bound to `127.0.0.1` only. |
| `GATEWAY_PORT` | `8090` | The host port of the gateway (federation profile), bound to `127.0.0.1` only. |
| `UMBRAL_PORT` | `8100` | The host port of Umbral (`umbral` profile), bound to `127.0.0.1` only. |
| `COMPOSE_PROFILES` | empty | Which optional services run: `federation`, `umbral`, or both separated by a comma. With `federation` it must be paired with `FRUNCHY_FEDERATION_ENABLED=true`. |
| `MEGAFONO_VERSION` | pinned in [deploy/compose.yaml](../../../deploy/compose.yaml) | The Megáfono and gateway image version. Change it deliberately. |
| `UMBRAL_VERSION` | pinned in [deploy/compose.yaml](../../../deploy/compose.yaml) | The Umbral image version. Change it deliberately. |

## Keys

| Key | Environment variable | `.env` variable | Default | What it does |
|---|---|---|---|---|
| `Frunchy:DataProtection:EncryptionKey` | `Frunchy__DataProtection__EncryptionKey` | `FRUNCHY_DATA_PROTECTION_KEY` | none | Base64 of 32 bytes (`openssl rand -base64 32`). Encrypts the keys that sign session cookies and form tokens, which Frunchy stores in Postgres. **Required in Production.** A value that is not base64 of exactly 32 bytes stops startup in every environment. Without it in Development, the keys are stored as plain XML. See [Keys and secrets](keys.md). |

## Sign-in

People sign in with Google or Umbral. A provider with `Enabled` set to `true` needs its client id and secret, and Frunchy refuses to start if one is missing. See [Sign-in providers](sign-in.md).

| Key | Environment variable | `.env` variable | Default | What it does |
|---|---|---|---|---|
| `Frunchy:Auth:Providers:Google:Enabled` | `Frunchy__Auth__Providers__Google__Enabled` | `GOOGLE_ENABLED` | `false` | Turns Google sign-in on. |
| `Frunchy:Auth:Providers:Google:ClientId` | `Frunchy__Auth__Providers__Google__ClientId` | `GOOGLE_CLIENT_ID` | none | The OAuth client id. Required when Google is enabled. |
| `Frunchy:Auth:Providers:Google:ClientSecret` | `Frunchy__Auth__Providers__Google__ClientSecret` | `GOOGLE_CLIENT_SECRET` | none | The OAuth client secret. Required when Google is enabled. |
| `Frunchy:Auth:Providers:Umbral:Enabled` | `Frunchy__Auth__Providers__Umbral__Enabled` | `UMBRAL_ENABLED` | `false` | Turns Umbral sign-in on. |
| `Frunchy:Auth:Providers:Umbral:Authority` | `Frunchy__Auth__Providers__Umbral__Authority` | `UMBRAL_AUTHORITY` | `http://localhost:5380` in `appsettings.json` | Umbral's public address, the issuer, with no trailing slash. Must be `https`, except for a localhost address. Required when Umbral is enabled. |
| `Frunchy:Auth:Providers:Umbral:ClientId` | `Frunchy__Auth__Providers__Umbral__ClientId` | `UMBRAL_CLIENT_ID` | none | Frunchy's app id in Umbral. Required when Umbral is enabled. |
| `Frunchy:Auth:Providers:Umbral:ClientSecret` | `Frunchy__Auth__Providers__Umbral__ClientSecret` | `UMBRAL_CLIENT_SECRET` | none | Frunchy's app secret in Umbral. Required when Umbral is enabled. |

The Umbral container of the `umbral` profile has its own variables, listed under [Umbral container](#umbral-container-compose-only).

## Operators and sign-up

| Key | Environment variable | `.env` variable | Default | What it does |
|---|---|---|---|---|
| `Frunchy:RootOperator` | `Frunchy__RootOperator` | `FRUNCHY_ROOT_OPERATOR` | empty | The username of the root operator. Read on every request, trimmed, case-insensitive. Empty means there is no root operator. The root manages other operators and sets the sign-up mode. It is configuration, never a database row, and can't be added or removed from the web. See [Operators](../operate/operators.md). |

Whether sign-up needs an invite is not a setting in the configuration. The root operator chooses it on `/review/settings`, it is kept in the database, and a missing or unknown value means invite-only. See [Sign-up and invites](../operate/sign-up.md).

## Setup invite

| Key | Environment variable | `.env` variable | Default | What it does |
|---|---|---|---|---|
| `Frunchy:SetupInvite:Enabled` | `Frunchy__SetupInvite__Enabled` | none | `true` | While there are no accounts, each start of the web app prints a one-time setup invite in the console output. Its account becomes an operator. Set it to `false` if you create the first account another way. The code goes to the console only, never to the log, an event or the database. The address shown in the banner is `https://` plus `Frunchy:Federation:Domain` when that is set, and "/signin on this site" otherwise. See [First start](../operate/first-start.md). |

## Profiles

| Key | Environment variable | `.env` variable | Default | What it does |
|---|---|---|---|---|
| `Frunchy:Profiles:DefaultVisibility` | `Frunchy__Profiles__DefaultVisibility` | none | `members` | What a profile is for people who never chose: `public`, `members` or `private`, case-insensitive. Blank means `members`. Any other value stops startup naming the key. A person's own choice always outranks it. See [Profiles](profiles.md). |

## MyAnimeList

Frunchy matches Crunchyroll seasons to MyAnimeList entries in the background. See [MyAnimeList](myanimelist.md).

| Key | Environment variable | `.env` variable | Default | What it does |
|---|---|---|---|---|
| `Frunchy:Mal:ClientId` | `Frunchy__Mal__ClientId` | `FRUNCHY_MAL_CLIENT_ID` | none | The MyAnimeList API client id. Without it, and with the `mal-api` provider, enrichment stays off and the log says so. |
| `Frunchy:Mal:Provider` | `Frunchy__Mal__Provider` | none | `mal-api` | `mal-api` or `jikan`. Any other value stops startup. Jikan needs no client id. |
| `Frunchy:Mal:BaseUrl` | `Frunchy__Mal__BaseUrl` | none | the provider's own address | Overrides the API address. Rarely needed. |
| `Frunchy:Mal:RequestsPerSecond` | `Frunchy__Mal__RequestsPerSecond` | none | `1` | The most requests a second, retries included. |
| `Frunchy:Mal:RetryBaseDelay` | `Frunchy__Mal__RetryBaseDelay` | none | `00:00:02` | The first retry delay, as hours:minutes:seconds. |
| `Frunchy:Mal:AttemptTimeout` | `Frunchy__Mal__AttemptTimeout` | none | `00:00:15` | How long one attempt may take. |
| `Frunchy:Enrichment:PauseAfterFailures` | `Frunchy__Enrichment__PauseAfterFailures` | none | `5` | Failed lookups in a row before the worker pauses. |
| `Frunchy:Enrichment:PauseFor` | `Frunchy__Enrichment__PauseFor` | none | `00:05:00` | How long that pause lasts. |
| `Frunchy:Enrichment:RefreshAfterDays` | `Frunchy__Enrichment__RefreshAfterDays` | none | `30` | Days before a stored entry is refreshed. |
| `Frunchy:Enrichment:RefreshAiringAfterDays` | `Frunchy__Enrichment__RefreshAiringAfterDays` | none | `7` | The same, for shows still airing. |

## Charts

| Key | Environment variable | `.env` variable | Default | What it does |
|---|---|---|---|---|
| `Frunchy:Charts:MinPeople` | `Frunchy__Charts__MinPeople` | none | `3` | The fewest people a chart row or a "Watched by N" count needs before it is shown. Never below 2: a smaller number is raised to 2, and a value that is not a number means 3. It keeps charts from pointing at one person. |

## Federation

Federation is off by default. When it is on, all four required keys must be set, or startup fails naming the missing key, never a value. See [Federation on or off](federation.md).

| Key | Environment variable | `.env` variable | Default | What it does |
|---|---|---|---|---|
| `Frunchy:Federation:Enabled` | `Frunchy__Federation__Enabled` | `FRUNCHY_FEDERATION_ENABLED` | `false` | Turns federation on. In compose, set it together with `COMPOSE_PROFILES=federation`. |
| `Frunchy:Federation:Domain` | `Frunchy__Federation__Domain` | `DOMAIN` | none | The public host name, no scheme or path. Required when federation is on. **Permanent once you federate.** In compose it is also the domain Megáfono uses. |
| `Frunchy:Megafono:Url` | `Frunchy__Megafono__Url` | none, set by compose | none | Megáfono's internal API address, port 8081, never through the gateway. Required when federation is on. Compose sets `http://megafono-internal:8081`. |
| `Frunchy:Megafono:Token` | `Frunchy__Megafono__Token` | `MEGAFONO_TOKEN` | none | The bearer token between Frunchy and Megáfono, in both directions. `openssl rand -hex 32`. Required when federation is on. |
| `Frunchy:Megafono:WebhookSecret` | `Frunchy__Megafono__WebhookSecret` | `MEGAFONO_WEBHOOK_SECRET` | none | Signs the webhooks Megáfono sends to Frunchy. `openssl rand -hex 32`. Required when federation is on. |
| `Frunchy:Federation:AllowPrivateAddresses` | `Frunchy__Federation__AllowPrivateAddresses` | none | `false` | Lets the check that other servers are Frunchy connect to private addresses. For a local development fediverse only. Frunchy refuses to start with it `true` in Production. |
| `Frunchy:FediverseWorkerEnabled` | `Frunchy__FediverseWorkerEnabled` | none | `true` | Runs the worker that delivers queued fediverse messages. It does nothing unless federation is on. |

Compose variables of the Megáfono services:

| `.env` variable | What it does |
|---|---|
| `MEGAFONO_MASTER_KEY` | Base64 of 32 bytes (`openssl rand -base64 32`). Encrypts every actor's private key in Megáfono. Required with the `federation` profile. Back it up apart from the database. |
| `GATEWAY_TRUSTED_PROXIES` | The address the TLS proxy connects to the gateway from. Default `172.30.0.1`. See [Behind a TLS proxy](../install/tls-proxy.md). |

With federation off, every federation route in Frunchy is absent and answers the plain 404, nothing is queued, and no page shows a fediverse handle.

## Proxies

| Key | Environment variable | `.env` variable | Default | What it does |
|---|---|---|---|---|
| `Frunchy:TrustedProxies` | `Frunchy__TrustedProxies` | `FRUNCHY_TRUSTED_PROXIES` | empty | IP addresses or CIDR ranges, separated by commas or semicolons, whose `X-Forwarded-For`, `X-Forwarded-Proto` and `X-Forwarded-Host` headers Frunchy believes. Empty means none. A bad entry stops startup naming the key and the entry. In compose, `FRUNCHY_TRUSTED_PROXIES` is added to the gateway's fixed address `172.30.0.10`, which is always trusted. |

See [Behind a TLS proxy](../install/tls-proxy.md).

## Startup and workers

| Key | Environment variable | `.env` variable | Default | What it does |
|---|---|---|---|---|
| `Frunchy:ImportWorkerEnabled` | `Frunchy__ImportWorkerEnabled` | none | `true` | Runs the worker that processes imports from the extension. The tests turn it off. Leave it on. |
| `Frunchy:EnrichmentWorkerEnabled` | `Frunchy__EnrichmentWorkerEnabled` | none | `true` | Runs the MyAnimeList worker. Set it to `false` to turn enrichment off on purpose. |
| `Frunchy:FediverseWorkerEnabled` | `Frunchy__FediverseWorkerEnabled` | none | `true` | See [Federation](#federation). |

## Umbral container (compose only)

These variables configure the Umbral service of the `umbral` profile, not Frunchy. Umbral is a separate project with [its own documentation](https://github.com/Cosmic-Chimps/umbral).

| `.env` variable | Default | What it does |
|---|---|---|
| `UMBRAL__PUBLIC_ORIGIN` | none, required by compose | Umbral's public https address, with no path or trailing slash, for example `https://auth.example.com`. |
| `UMBRAL__TRUSTED_PROXIES` | `172.30.0.1` | The address your TLS proxy connects to Umbral from. |
| `UMBRAL_PORT` | `8100` | Host port, loopback only. |
| `UMBRAL_VERSION` | pinned in the compose file | Image version. |

## Logging and other ASP.NET settings

Standard ASP.NET Core settings work as usual. The image runs in the Production environment. The ones you may reach for:

| Key | Environment variable | Default | What it does |
|---|---|---|---|
| `Logging:LogLevel:Default` | `Logging__LogLevel__Default` | `Information` | The log level. |
| `Logging:LogLevel:Microsoft.AspNetCore` | `Logging__LogLevel__Microsoft.AspNetCore` | `Warning` | The framework's log level. |
| `BellaBaxter:ApiKey` | `BellaBaxter__ApiKey` | none | An API key for Bella Baxter, one optional source of secrets. Without Bella credentials Bella isn't used. |

## Caravana parameters

A Caravana deploy takes its values from AppHost parameters, not from `.env`. The names, which are secret and how to set them are in [Caravana](../install/caravana.md#parameters). The AppHost turns them into the settings above: `data-protection-key` is `Frunchy:DataProtection:EncryptionKey`, `umbral-*` are the Umbral provider's, `mal-client-id` is `Frunchy:Mal:ClientId`, `root-operator` is `Frunchy:RootOperator`, `frunchy-domain` is `Frunchy:Federation:Domain`, and the `megafono-*` parameters feed the Megáfono settings.

## Retired settings

Setting these does nothing useful.

| Key | What happens |
|---|---|
| `Frunchy:Operators` | Retired. It grants nothing. Operators are the root operator plus the people the root adds on `/review/operators`. |
| `Frunchy:DataProtection:KeysPath` | Retired. Frunchy always stores its keys in Postgres. A start logs a warning and ignores it. |
