# Upgrades

An upgrade is a new Frunchy image on the same database. Frunchy updates its own tables when it starts, so most upgrades need nothing more than the new version. Read the release notes first anyway, because some releases ask for one more step.

## Before you upgrade

1. **Read the release notes** for every version between yours and the one you are going to. They are in [CHANGELOG.md](../../../CHANGELOG.md), published on this site as Release notes, and on the [releases page](https://github.com/jjchiw/frunchy/releases) of the repository. Each version lists what was added, changed, fixed and made safer. When a version has an **Upgrade** section, it lists what to do besides deploying the new image: read that section first.
2. **Back up.** Take a database dump, and make sure your keys are stored apart from it. See [Backups and restore](backups.md). There is no step back from an upgrade except a restore.
3. **Check your pins.** Frunchy releases are numbered `X.Y.Z`. There is no `latest` tag, on purpose, so you always choose the version.

## Upgrade with Docker Compose

From the root of the repository checkout:

1. Choose the version. Replace `X.Y.Z` with the number from the releases page, with no `v`.
2. Bring the checkout to the matching tag, so that `deploy/compose.yaml` is the one that release was made with:

   ```bash
   git fetch --tags
   git checkout vX.Y.Z
   ```

3. In `deploy/.env`, pin the image to the same version:

   ```
   FRUNCHY_IMAGE=ghcr.io/jjchiw/frunchy:X.Y.Z
   ```

4. Pull and restart:

   ```bash
   docker compose -f deploy/compose.yaml --env-file deploy/.env pull
   docker compose -f deploy/compose.yaml --env-file deploy/.env up -d
   ```

5. Check the version and that the start was clean:

   ```bash
   docker compose -f deploy/compose.yaml --env-file deploy/.env logs --tail 50 frunchy
   ```

   The first line of the run should read `Frunchy X.Y.Z starting`. Then try `/healthz`; see [Health check](health.md).

Compose recreates the `frunchy` container, so the site is down for the few seconds a start takes.

### Megáfono and Umbral move with Frunchy

The versions of Megáfono, its gateway and Umbral are pinned in the compose file as the defaults of `MEGAFONO_VERSION` and `UMBRAL_VERSION`, and they change in Frunchy's releases. Checking out the new tag gives you the new defaults. But `deploy/.env.example` also lists both variables, so a `.env` copied from it **overrides** the compose file. If your `.env` sets them, update them by hand to the versions in the new `deploy/.env.example`, after reading the release notes of Megáfono or Umbral. Don't move Megáfono back to 0.1.0 with federation on: it marks every account as discoverable, whatever its owner chose.

## What happens at start

Frunchy's schema is created and updated by a routine that is safe to run again and again:

- A new table or column is created if it doesn't exist.
- A change to a table that already exists in a deployed database is a separate guarded step. It looks at the live database first and does nothing if the database is already current, so a second run changes nothing.
- All of it runs in one transaction while holding a database lock, so if two copies start together, one waits for the other. You can run more than one copy of Frunchy without them racing over the schema.

If an upgrade step fails, the start fails and exits with code 1, the transaction is rolled back, and the database stays as it was. Read the error, and see [Troubleshooting](troubleshooting.md).

Some releases also change what a background worker produces, for example how seasons are matched to MyAnimeList. The release notes say so, and name the command to run, such as `mal-retry-unmatched` in [Operator commands](cli.md).

## Rolling back

There are no down-migrations. A release that changed the database can leave it in a shape the old version doesn't know, so don't start the old image on it. To go back:

1. Stop Frunchy.
2. Restore the dump you took before the upgrade. See [Backups and restore](backups.md).
3. Set `FRUNCHY_IMAGE` and the checkout back to the old version, and start.

Anything people did after the dump, such as comments and syncs, is gone with it. If the upgrade only added things and you can live with the new version's bug, waiting for the next release is often better than a rollback.

## On Caravana

Deploy again with the new image tag. Check out the release you want from the repository (the image is built from your checkout), then run the same deploy command as the first time. Aspire builds the new image, pushes it and updates the same app. The database stays in its volume and the new version updates its own tables when it starts. Back up before you deploy, and read the release notes as above. The full steps are in [Install on Caravana](../install/caravana.md). Megáfono's and the gateway's versions are pinned in the AppHost and move with Frunchy's releases.

If a deploy ends with the new copy unhealthy, Caravana reverts to the previous one *(as of writing, not checked live)*. That protects the running site, but not a database change the new version already made before it failed. Restore from a backup in that case.
