# Backups and restore

Frunchy keeps everything in Postgres, so a backup is mostly a database dump. A dump alone is not a full backup, though: two keys have to be kept apart from it, or a restored copy can't use what it holds.

## What to back up

| What | Why | Where it lives |
|---|---|---|
| The Frunchy database, `frunchydb` | Every account, sync key hash, import, watch event, comment and setting. It includes the raw pages people sent, which are the one thing that can't be fetched again, and the stored data-protection keys. | Postgres |
| `FRUNCHY_DATA_PROTECTION_KEY` (`Frunchy:DataProtection:EncryptionKey`) | It encrypts the data-protection keys stored in the database, which sign sessions and forms. Without it a restored database can't read them, and everyone is signed out. Nothing else is lost. | `deploy/.env`, or your secrets manager |
| The Megáfono database, `megafono`, and `MEGAFONO_MASTER_KEY` | Only with federation. The master key encrypts every account's private key in that database, so a dump without the key can't sign anything. | Postgres, and `deploy/.env` |
| `deploy/.env` | Every setting and secret, including `POSTGRES_PASSWORD`, the Megáfono token and the webhook secret. | Your server |
| The `umbral-data` volume | Only if you run Umbral from the compose file. It holds the operator credential, apps, connectors and signing keys. | Docker volume |
| Your domain | Write it down. With federation it is permanent. | |

Keep the two keys in a password manager or other place that is not the server and not next to the database dumps. A leaked dump alone then can't forge a session or sign as one of your accounts.

The shared Postgres of the compose file holds both databases. `megafono` exists even without federation, empty, so dumping it is only worth it when federation is on.

## Dump the database (Docker Compose)

From the root of the repository checkout. `-T` keeps the dump free of terminal characters:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env exec -T postgres pg_dump -U frunchy -Fc frunchydb > frunchydb-$(date -u +%Y-%m-%d).dump
```

The dump is taken from a consistent snapshot, so Frunchy can keep running. `-Fc` writes Postgres's compressed custom format, which `pg_restore` reads. With federation on, dump Megáfono's database the same way:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env exec -T postgres pg_dump -U frunchy -Fc megafono > megafono-$(date -u +%Y-%m-%d).dump
```

Copy the dumps off the machine. Run the commands from a scheduled job (cron, a systemd timer) for a nightly dump, and keep several, deleting the oldest. Dump files grow with the number of accounts and syncs.

Before an upgrade, or before one of the [destructive commands](cli.md#destructive-commands), take a dump first.

## Check that a dump restores

A backup you have never restored is a guess. Restore into a scratch database and look at it:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env exec -T postgres createdb -U frunchy frunchy_check
docker compose -f deploy/compose.yaml --env-file deploy/.env exec -T postgres pg_restore -U frunchy -d frunchy_check --no-owner < frunchydb-2026-11-02.dump
docker compose -f deploy/compose.yaml --env-file deploy/.env exec -T postgres psql -U frunchy -d frunchy_check -c "select count(*) from users"
docker compose -f deploy/compose.yaml --env-file deploy/.env exec -T postgres dropdb -U frunchy frunchy_check
```

## Restore

Restoring replaces the database, so the apps must not be using it.

### On the same server

1. Stop the apps and keep the data volume. `down` removes containers but not volumes (never add `-v` here):

   ```bash
   docker compose -f deploy/compose.yaml --env-file deploy/.env down
   docker compose -f deploy/compose.yaml --env-file deploy/.env up -d postgres
   ```

2. Replace the database and load the dump:

   > [!CAUTION]
   > This drops the live database. Make sure the backup you are about to restore is the one you want, and keep a dump of the current database until you have checked the restore.

   ```bash
   docker compose -f deploy/compose.yaml --env-file deploy/.env exec -T postgres dropdb -U frunchy frunchydb
   docker compose -f deploy/compose.yaml --env-file deploy/.env exec -T postgres createdb -U frunchy frunchydb
   docker compose -f deploy/compose.yaml --env-file deploy/.env exec -T postgres pg_restore -U frunchy -d frunchydb --no-owner < frunchydb-2026-11-02.dump
   ```

3. With federation, do the same for `megafono` with its own dump. Restore both from the same day when you can.
4. Start everything: `docker compose -f deploy/compose.yaml --env-file deploy/.env up -d`.

### On a new server

1. Put the repository checkout and your `deploy/.env` on the new server. It must hold the **same** `FRUNCHY_DATA_PROTECTION_KEY`, and with federation the same `MEGAFONO_MASTER_KEY` and `DOMAIN`. `POSTGRES_PASSWORD` can differ: it only protects the new database.
2. Start only Postgres, which creates `frunchydb` and an empty `megafono` the first time:

   ```bash
   docker compose -f deploy/compose.yaml --env-file deploy/.env up -d postgres
   ```

3. Load the dump into the empty database, and the Megáfono dump into `megafono` if you use federation:

   ```bash
   docker compose -f deploy/compose.yaml --env-file deploy/.env exec -T postgres pg_restore -U frunchy -d frunchydb --no-owner < frunchydb-2026-11-02.dump
   ```

4. Start everything with `up -d`, and point your TLS proxy and DNS at the new server.

When Frunchy starts it reads the restored data. If the data-protection key was right, people stay signed in. If it was wrong or lost, the stored keys can't be read and everyone has to sign in again. Nothing else is lost.

## The right version

**Never restore an older database over a newer Frunchy, or a newer one under an older Frunchy, without reading the release notes.** At every start Frunchy brings the schema up to date, with guarded steps for changes to tables that already exist. That is how an old dump is carried forward, and the release notes say what each version changed and whether it needs anything else. There are no steps backwards: a database that a newer Frunchy has upgraded isn't safe for an older one. Restore a dump under the version that made it, then upgrade as usual. See [Upgrades](upgrades.md).

## On Caravana

Caravana dumps Postgres nightly to the backup destination you set, and with federation it dumps Megáfono's database too. Restoring, and the destination, are Caravana's. Read [Backups](https://cosmic-chimps.github.io/caravana/operate/backups/) and [Database backups](https://cosmic-chimps.github.io/caravana/operate/database-backups/) on its site.

Caravana's backups hold the database dumps, never the secret values. Keep `data-protection-key`, `db-password`, `megafono-master-key` and the other deploy secrets somewhere else, as described in [Install on Caravana](../install/caravana.md).
