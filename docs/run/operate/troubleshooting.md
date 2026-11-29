# Troubleshooting

Each entry gives the symptom as you will see it, why it happens and what to do. Start with the app's log: with Compose, `docker compose -f deploy/compose.yaml --env-file deploy/.env logs frunchy`; on Caravana, the **Logs** tab of the app, service `frunchy`.

## Frunchy won't start

A web start that fails exits with code 1 after printing:

```
Frunchy could not start: System.InvalidOperationException: <message>
```

A container with `restart: unless-stopped` then restarts in a loop, so the same message repeats in the log. Frunchy checks its settings at start and names the setting that is wrong. It never prints a value. Find your message here.

| Message (the start of it) | What is wrong | Fix |
|---|---|---|
| `Frunchy:DataProtection:EncryptionKey is required in Production` | No encryption key. The image runs in Production. | Set `FRUNCHY_DATA_PROTECTION_KEY` in `deploy/.env` to the output of `openssl rand -base64 32`. Compose refuses earlier, with `set FRUNCHY_DATA_PROTECTION_KEY`. Keep a copy apart from the database; see [Keys and secrets](../configure/keys.md). |
| `Frunchy:DataProtection:EncryptionKey must be the base64 of exactly 32 bytes` | The key isn't base64 of 32 bytes: truncated, extra characters or quotes, or a hex string. | Generate a new one with `openssl rand -base64 32`, or restore the one you lost. |
| `Provider 'Google' is enabled but Frunchy:Auth:Providers:Google:ClientId is missing` (or `ClientSecret`) | A provider is turned on without its credentials. | Fill in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, or set `GOOGLE_ENABLED=false`. The same goes for `UMBRAL_*`. See [Sign-in providers](../configure/sign-in.md). |
| `Provider 'Umbral' is enabled but Frunchy:Auth:Providers:Umbral:Authority is not an https URL` | Umbral's address isn't https. Plain http is accepted only for localhost. | Set `UMBRAL_AUTHORITY` to the public https address. |
| `Federation is enabled (Frunchy:Federation:Enabled) but its settings are not usable (missing: …)` | Federation is on without its settings, or a malformed one. The message lists the keys. | Set `DOMAIN`, `MEGAFONO_TOKEN` and `MEGAFONO_WEBHOOK_SECRET`, and run the `federation` profile, or set `FRUNCHY_FEDERATION_ENABLED=false`. See [Federation on or off](../configure/federation.md). |
| `Frunchy:Profiles:DefaultVisibility must be 'public', 'members' or 'private', not '…'` | The instance default for profiles is invalid. | Use one of the three words, or leave it empty for `members`. See [Profile visibility](../configure/profiles.md). |
| `Frunchy:Federation:AllowPrivateAddresses must not be true in Production` | A setting meant for local testing is on in a real deployment. | Remove it. |
| `Frunchy:TrustedProxies has an entry that is not an IP address or CIDR range: '…'` | A bad value in the trusted proxies list. | Use comma-separated IP addresses or CIDR ranges such as `172.30.0.1` or `10.0.0.0/8`. |

Compose can also refuse before starting anything: `POSTGRES_PASSWORD` and `FRUNCHY_DATA_PROTECTION_KEY` are required in every run, and so are `DOMAIN`, `MEGAFONO_MASTER_KEY`, `MEGAFONO_TOKEN`, `MEGAFONO_WEBHOOK_SECRET` and `UMBRAL__PUBLIC_ORIGIN`, whether or not you use those profiles. Keep every line of `deploy/.env.example` in your `.env`.

Setting `Frunchy:DataProtection:KeysPath` doesn't stop a start. It logs `Frunchy:DataProtection:KeysPath is retired and ignored` and carries on.

## Frunchy can't reach the database

At the start of the log you see lines like:

```
Waiting for the database (3, 3s): NpgsqlException: Failed to connect to 172.31.0.2:5432
```

Frunchy retries for `Frunchy:Database:StartupWaitSeconds` (60 by default). Then it exits with `The database did not answer within 60s (N attempt(s))`. See [Health check](health.md) for the format.

- **A few lines, then it starts**: Postgres was still starting. Nothing to do.
- **Lines until it gives up, and the message ends in `Connection refused` or a name that doesn't resolve**: Postgres isn't running, or the host name in the connection string is wrong. Check `docker compose ... ps`, and with a custom setup check `ConnectionStrings__Database`.
- **`password authentication failed for user "frunchy"`**: the password in `.env` isn't the one the database has. Postgres takes `POSTGRES_PASSWORD` only when it first creates its volume. Changing `.env` afterwards doesn't change it. Put the old value back in `.env`, or change the password inside Postgres to match:

  ```bash
  docker compose -f deploy/compose.yaml --env-file deploy/.env exec postgres psql -U frunchy -d frunchydb -c "ALTER USER frunchy PASSWORD '<new password>'"
  ```

  The new password must use letters and digits only, because it goes into a connection string. The compose file uses the same password for Megáfono's database.
- **On Caravana**, a `pg` volume that already exists without a `frunchydb` database needs the database created once; see the pitfalls in [Install on Caravana](../install/caravana.md).

Operator commands that can't reach the database fail the same way, with an `Unhandled exception` and the same message.

## I lost the setup invite

The invite is printed once per start, and a restart prints a new one and cancels the old. Restart Frunchy and read the log again: [First start and the setup invite](first-start.md). If the start logs `Setup invite not printed: the database already has N account(s)`, the invite no longer exists because accounts exist. Make an invite with `invite-create` instead, or ask an operator to make one on `/review/invites`. If it logs `Setup invite not printed: Frunchy:SetupInvite:Enabled is false`, the feature is switched off, so use `invite-create`. See [Operator commands](cli.md).

## Everyone was signed out

The key that protects sessions is stored in Postgres, encrypted with `FRUNCHY_DATA_PROTECTION_KEY`. If that value changed, Frunchy can't read the stored keys and every session ends. The same happens after you restore a database with a different key. Nothing else is lost.

Put the old value back and restart to restore the sessions. If you can't, accept it: people sign in again. Check that the `.env` the container uses is the one you think, since a missing or empty value makes Compose refuse to start, not sign people out. See [Keys and secrets](../configure/keys.md).

## Signing in fails behind a proxy

Typical signs: the provider shows `redirect_uri_mismatch`, or the redirect URI in the error starts with `http://` or names an internal host, or you land back on the sign-in page.

Frunchy builds the address it sends to the provider from the request it sees. A proxy in front of it changes that request: Frunchy sees `http` and the container's host unless it believes the proxy's `X-Forwarded-Proto` and `X-Forwarded-Host` headers. It believes them only from addresses in `Frunchy:TrustedProxies`. Check, in order:

1. **The proxy sends the headers** `X-Forwarded-For`, `X-Forwarded-Proto` and `X-Forwarded-Host`, and keeps the original `Host`. See [Behind a TLS proxy](../install/tls-proxy.md).
2. **Frunchy trusts the proxy's address.** In Compose, the gateway is trusted already. A proxy directly in front of Frunchy without federation goes in `FRUNCHY_TRUSTED_PROXIES`, and with federation, a proxy in front of the gateway goes in `GATEWAY_TRUSTED_PROXIES`. For a proxy on the Docker host the address is usually `172.30.0.1`. Docker Desktop and some host setups use another one, so read the address the service logs for the connection.
3. **The redirect URI is registered exactly**, with your public https address: `https://frunchy.example.com/signin-google` or `/signin-umbral`. See [Sign-in providers](../configure/sign-in.md).

On Caravana, the trusted range is `Caravana:ContainerNetwork`; see [Install on Caravana](../install/caravana.md).

## The extension can't sync

Open the extension's **Frunchy settings** page. **Backend URL** must be your public https address, for example `https://frunchy.example.com`. It starts with the default address, so change it to yours. Paste the sync key in **Sync key** and press **Save and check**: it says **Connected as** and a name when the key and address are right.

If it answers with an error, the API returns a code:

| Code | Status | Meaning | What to do |
|---|---|---|---|
| `unauthorized` | 401 | The sync key is missing, unknown or turned off. | The user makes a new key on `/account`, or you run `user-regenerate-key <username>`. Pasting the old key won't work any more. |
| `history_owner_mismatch` | 409 | The key belongs to a user already bound to another Crunchyroll account or profile. | If they changed Crunchyroll account or profile on purpose, run `user-reset-binding <username>`. |
| `history_owner_taken` | 409 | This Crunchyroll history is already bound to another Frunchy user. | Each Crunchyroll account and profile can belong to one Frunchy user. Check that the person uses their own key, and whether they have a second Frunchy account. |
| `payload_too_large` | 413 | The request was over 30,000,000 bytes. | The extension sends one page at a time in a live sync. A very large upload may need a smaller one. |
| `invalid_submission`, `history_owner_missing` | 400 | The request isn't a valid Crunchyroll history. | The extension sent something Frunchy can't read. Update the extension, and report it if it persists. |

If the extension can't connect at all, check the address from another machine, and check that a proxy isn't limiting request bodies: some proxies, nginx by default, refuse bodies over 1 MB before Frunchy sees them.

## MyAnimeList data never appears

Dashboards show scores, genres and studios only after Frunchy has matched seasons to MyAnimeList. Without a client id the matcher doesn't run. The log says, once at start:

```
MyAnimeList enrichment is off: Frunchy:Mal:ClientId is not set (Bella: Frunchy__Mal__ClientId, or dotnet user-secrets)
```

The hint about Bella and user secrets is for development. For Compose, set `FRUNCHY_MAL_CLIENT_ID` in `deploy/.env` and restart. On Caravana it is `mal-client-id`. With it set, the log says `MyAnimeList enrichment worker started (mal-api)`. See [MyAnimeList](../configure/myanimelist.md).

Run `mal-status` to see the queue. Seasons that stay `ambiguous` or `no_match` need a person's decision: see `mal-list`, or the `/review/mal` page. If MyAnimeList keeps failing, the log says `<provider> keeps failing; pausing enrichment for …`, and the worker resumes on its own.

## Fediverse items are stuck or failed

Run `fediverse-status`. Anything Frunchy sends to Megáfono goes into a queue in Postgres first, and a worker in the app sends it. See [How federation works](../fediverse/how-it-works.md).

- **Nothing happens, and federation routes answer 404**: federation is off. With Compose you need both `COMPOSE_PROFILES=federation` and `FRUNCHY_FEDERATION_ENABLED=true`. `fediverse-status` says `FEDERATION  disabled` when off.
- **`OLDEST` shows an item with attempts rising and an `ERROR`**: a temporary failure. Frunchy retries after 1 minute, then 2, 4 and so on up to 1 hour. Network errors, server errors, `401`, `408`, `409` and `429` all count as temporary. A `401` means the token differs: `MEGAFONO_TOKEN` must be the same for Frunchy and Megáfono. Fix the cause and the item goes through on its next try.
- **A `FAILED` section**: Megáfono refused those items for good (for example a `400`, `403`, `404` or `410`). They are never retried and each shows its status and error code. A comment's author sees on the episode page that it wasn't sent; the comment stays visible on Frunchy. A comment whose thread was refused fails with `thread refused`. Fixing the cause helps new items only.
- **Webhooks from Megáfono are refused**: `MEGAFONO_WEBHOOK_SECRET` should be the same on both sides: Frunchy checks each webhook's signature with it.

If an item has gone out but doesn't show on Mastodon, give it a few minutes: other servers fetch posts on their own schedule.
