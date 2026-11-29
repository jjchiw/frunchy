# Keys and secrets

A Frunchy instance has a few secrets. Most can be replaced if you lose them. Two cannot, and you must keep a copy of those somewhere other than the server's database. This page says which is which.

## The data protection key

`Frunchy:DataProtection:EncryptionKey` (environment variable `Frunchy__DataProtection__EncryptionKey`, compose variable `FRUNCHY_DATA_PROTECTION_KEY`) is base64 of 32 random bytes. Generate one with:

```bash
openssl rand -base64 32
```

What it does. Frunchy signs its session cookies and form tokens with keys that ASP.NET Core calls data protection keys. Frunchy stores them in the `data_protection_keys` table of its Postgres database, so a restart, an upgrade or a second copy of the app keeps everyone signed in. The encryption key encrypts them there (AES-256-GCM). A copy of the database alone therefore can't be used to forge a session.

The rules:

- **Production refuses to start without it.** The image runs in Production, so with compose or Caravana it is required. Development, local runs and the tests start without it, and then the keys are stored as plain XML.
- **An invalid value refuses startup everywhere**, in every environment. It must be base64 of exactly 32 bytes. The error names the setting and never prints the value.
- **Keep it out of `appsettings*.json`.** Put it in `.env`, an environment variable, user secrets or a secrets manager.

### If you lose it

> [!WARNING]
> Without this key the stored keys can't be read, and everyone is signed out. Keep it in your secrets manager and back it up apart from the database.

Browsers that opened a profile through a share link lose that access until they open the link again. Share links themselves keep working, because Frunchy stores only their hash in the database. No watch history, account, comment or setting is lost. People sign in again.

Frunchy can't rotate this key for you. Treat a changed key as a lost key *(not tested)*.

## The Postgres password

`POSTGRES_PASSWORD` in compose, `db-password` in Caravana. It is the password of the database user for Frunchy's database, and with the compose file for Megáfono's database as well. It goes into connection strings, so use letters and digits only (`openssl rand -hex 24`).

Postgres applies it when it first creates its data volume. Changing the variable afterwards does not change the password stored in an existing volume. To change it later you change it inside Postgres and then in `.env`. Losing it means no way into the database, so keep a copy.

## The Megáfono secrets

Only with federation. See [Federation on or off](federation.md).

| Secret | Compose variable | Generate with | If you lose it |
|---|---|---|---|
| Master key | `MEGAFONO_MASTER_KEY` | `openssl rand -base64 32` | Every actor's private key in Megáfono's database becomes unreadable. A restored dump can't sign anything, so Megáfono can no longer act as any of your people or series. **Back it up.** |
| Token | `MEGAFONO_TOKEN` | `openssl rand -hex 32` | Replace it. Frunchy and Megáfono must both get the same new value, and both restart. |
| Webhook secret | `MEGAFONO_WEBHOOK_SECRET` | `openssl rand -hex 32` | Replace it the same way. |

The master key must be base64 of exactly 32 bytes. Megáfono refuses to start with anything else, and the Caravana deploy checks it before it builds anything. The token is the bearer token Frunchy and Megáfono send each other. The webhook secret signs the webhooks Megáfono sends to Frunchy.

## Sign-in provider credentials

The client id and secret of Google or Umbral never go in `appsettings*.json`. A test fails if a committed settings file has a non-empty `ClientId` or `ClientSecret`, and Frunchy refuses to start if an enabled provider is missing either. Both are replaceable: create a new secret at the provider and update the setting. See [Sign-in providers](sign-in.md).

The MyAnimeList client id is not very sensitive but is kept the same way.

## Where secrets can come from

Frunchy reads its secrets from configuration, so any of these works, and a later one overrides an earlier one:

- Environment variables, written `Frunchy__Section__Key`. In compose, from the `.env` file.
- User secrets, in the Development environment only.
- A secrets manager. Bella Baxter is supported: with its credentials present, Frunchy reads the environment's secrets and re-reads them every minute, so a rotated provider credential is used on the next sign-in without a restart. It is optional, and nothing else in Frunchy depends on it.

See [How settings are read](settings.md#how-settings-are-read).

## The domain

`DOMAIN` (`Frunchy:Federation:Domain`) is not secret, but treat it like one you can't replace. Once you federate, every actor is `https://<domain>/ap/actors/<id>`, and every person and series is `@name@<domain>`. Remote servers store those addresses for their followers and threads. Change the domain and every follow and thread breaks, and the old identities can't be moved. Never wipe Megáfono's database after the first follow, and never use a production domain for a test instance. See [Federation on or off](federation.md).

## What to back up

| What | Where it lives | Back it up |
|---|---|---|
| Frunchy's database: accounts, watch history, comments, settings, the encrypted data protection keys | Postgres database `frunchydb`, in the `postgres-data` volume with compose | Regular database dumps, kept off the server. See [Backups](../operate/backups.md). |
| `FRUNCHY_DATA_PROTECTION_KEY` | Your `.env`, or your secrets manager | A copy **apart from the database dump**. Without it the dump can't read the keys it holds. |
| Megáfono's database: actors, followers, the federation side of threads | Postgres database `megafono`, same volume with compose | Dumps, with federation on. |
| `MEGAFONO_MASTER_KEY` | Your `.env`, or your secrets manager | A copy **apart from the database dump**. Without it Megáfono's dump can't sign anything. |
| `POSTGRES_PASSWORD` | Your `.env` | A copy. |
| Umbral's data: its operator credential, apps, connectors and signing keys | The `umbral-data` volume (`umbral` profile) | The volume. Wiping it means claiming Umbral and registering Frunchy again. |
| Your `.env` file | The server | A copy that is not in git. It holds every secret above. |

The token and webhook secret can be regenerated and don't need a backup. Provider credentials can be re-issued at the provider.
