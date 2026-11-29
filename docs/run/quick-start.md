# Quick start with Docker Compose

This is the shortest path to a working Frunchy site: Frunchy and Postgres, no federation, one sign-in provider (Google). It takes about ten minutes once you have a server and a domain. [Docker Compose](install/compose.md) covers everything this page skips.

You need:

- A machine with Docker and Compose v2, and `git` and `openssl`.
- A domain name pointing at it, for example `frunchy.example.com`.
- A TLS proxy on that machine (Caddy, Traefik or nginx). This page shows only where it connects. [Behind a TLS proxy](install/tls-proxy.md) has a working example.
- A Google OAuth client. [Sign-in providers](configure/sign-in.md) says where to create one and which redirect URI to give it.

## Get the files

The compose file reads a folder next to it and, when it can't pull an image, builds Frunchy from the repository, so clone the repository. Check out the release you want to run. Replace `X.Y.Z` with the number of [the newest release](https://github.com/jjchiw/frunchy/releases).

```bash
git clone --branch vX.Y.Z --depth 1 https://github.com/jjchiw/frunchy.git
cd frunchy
cp deploy/.env.example deploy/.env
```

## Fill in deploy/.env

Open `deploy/.env` in an editor. Keep every line that is already there. Compose checks the Megáfono and Umbral variables even when you don't use them, and it refuses to start if one is missing. The placeholder values do no harm while federation is off.

Set these:

| Variable | Value |
|---|---|
| `POSTGRES_PASSWORD` | Generate it with `openssl rand -hex 24`. Letters and digits only, because it goes into a connection string. |
| `FRUNCHY_DATA_PROTECTION_KEY` | Generate it with `openssl rand -base64 32`. Copy it somewhere safe that is not the server's database. [Keys and secrets](configure/keys.md) says why. |
| `FRUNCHY_IMAGE` | Uncomment it and set `ghcr.io/jjchiw/frunchy:X.Y.Z`, the same version you checked out. Never use `latest`. |
| `DOMAIN` | Your domain, with no `https://`. With federation off it is used only to print the sign-in address in the setup invite. |
| `FRUNCHY_TRUSTED_PROXIES` | `172.30.0.1` when the TLS proxy runs on the same machine, outside Docker. See [Behind a TLS proxy](install/tls-proxy.md). |
| `FRUNCHY_ROOT_OPERATOR` | Optional. The username you will pick for yourself, which makes you the root operator. |
| `GOOGLE_ENABLED`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | `true`, then the client id and secret from Google. Frunchy refuses to start if `GOOGLE_ENABLED` is `true` and either of the other two is empty. |

Leave `COMPOSE_PROFILES` empty and `FRUNCHY_FEDERATION_ENABLED` as `false`.

## Start it

From the repository root:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env up -d
```

Compose pulls Postgres and the Frunchy image, then starts both. Check that Frunchy is up:

```bash
curl -s http://127.0.0.1:8080/healthz
```

It prints `ok`. Frunchy listens on `127.0.0.1:8080` only, so nothing outside the machine can reach it yet.

## Put the TLS proxy in front

Point your proxy at `127.0.0.1:8080` and send it the whole domain. With Caddy that is one block:

```
frunchy.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

Nothing in Frunchy terminates TLS, so without the proxy you can't sign in over https.

## Read the setup invite

A new site has no accounts, so no one can sign up yet. While that is true, every start of the app prints a one-time setup invite in its log. Read it:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env logs frunchy
```

Look for a banner like this:

```
================================================================
  Frunchy has no accounts yet.

  Sign in   https://frunchy.example.com/signin
  Invite    inv_XXXXXXXXXXXX

  The invite works once and makes its account an operator.
  A restart prints a new invite and cancels this one.
================================================================
```

## Sign in

Open the sign-in address from the banner and sign in with Google. A new identity lands on the sign-up page, which asks for the invite code, a username and a display name. Enter the code from the banner. If you set `FRUNCHY_ROOT_OPERATOR`, use that username and your account becomes the root operator as well as an operator.

That account is an operator. From its account page it can create invites for other people, and the root operator can open sign-up to everyone. [First start](operate/first-start.md) takes it from here.

## What you have, and what is next

You have a working instance without federation. Before real people use it:

- Back up `FRUNCHY_DATA_PROTECTION_KEY` and the Postgres volume. See [Keys and secrets](configure/keys.md) and [Backups](operate/backups.md).
- Add MyAnimeList scores and genres with a client id: [MyAnimeList](configure/myanimelist.md).
- Decide who can see profiles: [Profiles](configure/profiles.md).
- Turn on the fediverse later, if you want it: [Federation on or off](configure/federation.md).
