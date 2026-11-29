# Docker Compose

This page is the full guide to self-hosting Frunchy with the compose file in [deploy/compose.yaml](../../../deploy/compose.yaml). If you only want a running site, start with the [Quick start](../quick-start.md) and come back here for the rest.

All commands run from the root of the repository checkout. Every one passes the same two options, so they are easy to paste:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env <command>
```

Compose names the project `frunchy`, so containers are `frunchy-frunchy-1` and so on, and the volumes are `frunchy_postgres-data` and `frunchy_umbral-data`.

## What the file runs

| Service | When | What |
|---|---|---|
| `frunchy` | always | The Frunchy app. Listens on port 8080 inside the container. |
| `postgres` | always | Postgres 18, with the databases `frunchydb` and `megafono`. Data in the `postgres-data` volume. |
| `megafono` | profile `federation` | Megáfono, the fediverse service. |
| `gateway` | profile `federation` | The entrance of the domain: sends Megáfono's routes to Megáfono and everything else to Frunchy. |
| `umbral` | profile `umbral` | Umbral, an OpenID Connect provider, as a sign-in option. |

Without a profile you get Frunchy and Postgres, and Frunchy is a complete web app. Profiles add services; they do not change Frunchy's behaviour on their own (see [Federation](#federation)).

Postgres creates `frunchydb` and, through [deploy/postgres-init](../../../deploy/postgres-init/01-databases.sql), an empty `megafono` database the first time its volume is created. Frunchy creates its own tables at start. An empty `megafono` database does nothing until you turn on federation.

## The Frunchy image

The image is `ghcr.io/jjchiw/frunchy`. Releases are published for `linux/amd64` and `linux/arm64`, tagged with the version (`X.Y.Z`, with no `v`). There is no `latest` tag, on purpose: pin a version. The newest number is on the [releases page](https://github.com/jjchiw/frunchy/releases).

Set it in `deploy/.env`:

```
FRUNCHY_IMAGE=ghcr.io/jjchiw/frunchy:X.Y.Z
```

`FRUNCHY_IMAGE` defaults to `ghcr.io/jjchiw/frunchy` with no tag. No image is published without a version, so with the default Compose can't pull anything and builds Frunchy from the checkout instead, naming the result that way. That works, but it builds whatever is checked out, so pin the version.

To build from the checkout on purpose, for example to run unreleased code, add `--build`:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env up -d --build
```

`--build` always builds, even when `FRUNCHY_IMAGE` names a published version. The build needs the whole repository, not only the `deploy` folder, which is why the quick start clones it.

The image listens on port 8080 as an unprivileged user and needs no volume: the keys that protect sessions are stored in Postgres. Check the version a container runs in its log, which starts with `Frunchy X.Y.Z starting`.

## Settings

Compose reads `deploy/.env`. Copy [deploy/.env.example](../../../deploy/.env.example) and fill it in. Each variable is described in the [Settings reference](../configure/settings.md); this page explains how they fit together.

Only two variables are always required, and compose refuses to start without them:

- `POSTGRES_PASSWORD`: the password of the Postgres user `frunchy`, for both databases. It goes into connection strings, so use letters and digits only: `openssl rand -hex 24`. Postgres sets the password when it first creates the volume. Changing the variable later does not change the password inside an existing volume.
- `FRUNCHY_DATA_PROTECTION_KEY`: `openssl rand -base64 32`. See [Keys and secrets](../configure/keys.md).

Compose also checks the federation and Umbral variables (`DOMAIN`, `MEGAFONO_MASTER_KEY`, `MEGAFONO_TOKEN`, `MEGAFONO_WEBHOOK_SECRET`, `UMBRAL__PUBLIC_ORIGIN`) in every run, whether or not you use those profiles, because it reads the whole file before it chooses services. Keep the lines from `.env.example` in your `.env`. Unused ones can keep their placeholders.

Sign-in, MyAnimeList and the root operator are set here too: `GOOGLE_*`, `UMBRAL_*`, `FRUNCHY_MAL_CLIENT_ID` and `FRUNCHY_ROOT_OPERATOR`. See [Sign-in providers](../configure/sign-in.md), [MyAnimeList](../configure/myanimelist.md) and [First start](../operate/first-start.md).

A setting that has no variable in `.env` (a MyAnimeList pacing value, for example) can still be set. Add it to the `environment:` list of the `frunchy` service in a [compose override file](https://docs.docker.com/compose/how-tos/multiple-compose-files/merge/), written as `Frunchy__Section__Key`. The [Settings reference](../configure/settings.md) gives every name.

## Ports and the network

Every published port is bound to `127.0.0.1`. Nothing is reachable from outside the machine until you put a TLS proxy in front. See [Behind a TLS proxy](tls-proxy.md).

| Port | Variable | Default | What |
|---|---|---|---|
| Frunchy | `FRUNCHY_PORT` | `8080` | The app. Your proxy's target when federation is off. |
| Gateway | `GATEWAY_PORT` | `8090` | The entrance of the domain with federation on. Your proxy's target then. |
| Umbral | `UMBRAL_PORT` | `8100` | Umbral, with the `umbral` profile. Your proxy's target for Umbral's own domain. |

Frunchy's port stays published even with federation on, because compose can't drop a port by profile. Use it for local checks only, and point the proxy at the gateway. Megáfono's internal API port, 8081, is never published.

Two private networks hold the services together:

- `edge` (`172.30.0.0/24`) carries `frunchy`, `gateway`, `megafono` (its federation port) and `umbral`. Outbound traffic to the internet leaves from here.
- `internal` (`172.31.0.0/24`) has no route to the outside. It carries `frunchy`, `megafono` (its internal API) and `postgres`. Megáfono's internal API listens only on `172.31.0.10`, which `edge` cannot reach, so only Frunchy can call it. Frunchy reaches it as `http://megafono-internal:8081`, a name that exists only on `internal`.

The gateway has the fixed address `172.30.0.10` on `edge`. Frunchy and Megáfono trust `X-Forwarded-*` headers from that address and no other by default, which is how they learn the real client address, host and scheme behind the gateway. Compose always adds it to `Frunchy__TrustedProxies`. A TLS proxy on the Docker host reaches published ports from the bridge address `172.30.0.1`, which is why that is the default for `GATEWAY_TRUSTED_PROXIES`, and the value to give `FRUNCHY_TRUSTED_PROXIES` when the proxy sits directly in front of Frunchy. Both come from the comments in the compose file. If client addresses look wrong, check the service's log. Docker Desktop and some host network setups use a different address. More in [Behind a TLS proxy](tls-proxy.md).

## Federation

Federation adds Megáfono and its gateway and makes the gateway the entrance of your domain. Two settings must change together, because compose can't derive one from the other:

```
COMPOSE_PROFILES=federation
FRUNCHY_FEDERATION_ENABLED=true
```

Then set `DOMAIN` and the three Megáfono secrets:

| Variable | Generate with | What |
|---|---|---|
| `DOMAIN` | | The public host name, no scheme or path. Permanent once you federate. |
| `MEGAFONO_MASTER_KEY` | `openssl rand -base64 32` | Encrypts every actor's private key. Back it up apart from the database. |
| `MEGAFONO_TOKEN` | `openssl rand -hex 32` | The bearer token between Frunchy and Megáfono, in both directions. |
| `MEGAFONO_WEBHOOK_SECRET` | `openssl rand -hex 32` | Signs the webhooks Megáfono sends to Frunchy. |

If Frunchy is told to federate and one of these is missing, it refuses to start and names the missing key, never a value. If you set `COMPOSE_PROFILES=federation` but leave `FRUNCHY_FEDERATION_ENABLED=false`, the containers run but Frunchy ignores them. If you set `FRUNCHY_FEDERATION_ENABLED=true` without the profile, Frunchy starts, but there is no Megáfono for it to talk to.

The Megáfono and gateway images are `ghcr.io/cosmic-chimps/megafono` and `megafono-gateway`, pinned together by `MEGAFONO_VERSION`. The version is pinned in the compose file; change it deliberately, after reading Megáfono's release notes. Don't go back to Megáfono 0.1.0: it marks every account as discoverable on the fediverse, whatever its owner chose.

Send the whole domain to `GATEWAY_PORT`. The gateway sends Megáfono's routes (WebFinger, NodeInfo, actors and inboxes) to Megáfono and everything else to Frunchy. Read [Federation on or off](../configure/federation.md) before turning it on: the domain can't be changed afterwards.

## Umbral

Umbral is an optional sign-in provider. Add its profile, comma-separated with `federation` if you use both:

```
COMPOSE_PROFILES=umbral
```

Set `UMBRAL__PUBLIC_ORIGIN` to its public https address (for example `https://auth.example.com`), with no path or trailing slash. Umbral needs a TLS proxy of its own for that domain, pointed at `UMBRAL_PORT`. `UMBRAL__TRUSTED_PROXIES` is the address your proxy connects from (default `172.30.0.1`, the bridge address for a proxy on the same host). `UMBRAL_VERSION` pins the image, `ghcr.io/cosmic-chimps/umbral`.

Umbral keeps its operator credential, apps, connectors and signing keys in the `umbral-data` volume. Back it up. Registering Frunchy as an app in Umbral's admin and filling in the `UMBRAL_*` variables is covered in [Sign-in providers](../configure/sign-in.md).

## Logs, the command line and health

Read the app's log, and follow it as it grows:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env logs -f frunchy
```

Operator commands run inside the container, which already has the database connection:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env exec frunchy dotnet FrunchyBackend.dll user-list
```

See [the command line](../operate/cli.md) for the commands and [health checks](../operate/health.md) for `/healthz`.

## Stopping and updating

Stop and remove the containers. The volumes, and with them your data, stay:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env down
```

Add `-v` only if you mean to delete the database and Umbral's data.

To update, read the release notes first. Each release lists what it changes and, under Upgrade, anything to do besides deploying. They are in [CHANGELOG.md](../../../CHANGELOG.md) and on the [releases page](https://github.com/jjchiw/frunchy/releases). Then:

1. Set `FRUNCHY_IMAGE` to the new version, and check out the matching tag of the repository so the compose file is the one that release shipped (`git fetch --tags`, then `git checkout vX.Y.Z`).
2. Pull and restart:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env pull
docker compose -f deploy/compose.yaml --env-file deploy/.env up -d
```

Frunchy updates its own tables when it starts. Back up before you update. [Upgrades](../operate/upgrades.md) and [Backups](../operate/backups.md) have the details.
