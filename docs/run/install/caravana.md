# Caravana

This page covers what is specific to Frunchy when you deploy it to [Caravana](https://cosmic-chimps.github.io/caravana/). Caravana itself is documented on its own site. Read these there instead of here:

- [Installing Caravana](https://cosmic-chimps.github.io/caravana/install/)
- [Deploying from an Aspire AppHost](https://cosmic-chimps.github.io/caravana/deploy/aspire/)
- [Projects and environments](https://cosmic-chimps.github.io/caravana/operate/projects/)
- [Variables and secrets](https://cosmic-chimps.github.io/caravana/configure/variables/)
- [Domains](https://cosmic-chimps.github.io/caravana/configure/domains/)
- [Volumes](https://cosmic-chimps.github.io/caravana/configure/volumes/)
- [Backups](https://cosmic-chimps.github.io/caravana/operate/backups/) and [database backups](https://cosmic-chimps.github.io/caravana/operate/database-backups/)
- [Tokens](https://cosmic-chimps.github.io/caravana/deploy/ci/)
- [Troubleshooting](https://cosmic-chimps.github.io/caravana/host/troubleshooting/)

## How the deploy works

Frunchy's repository contains an Aspire AppHost, a small program that describes the whole app. `dotnet aspire deploy` runs it in publish mode. It builds the Frunchy image from your checkout, pushes it to a container registry you choose, sends the app to Caravana, waits until it is healthy and prints Caravana's warnings. Run it again and the same app is updated. The AppHost is the source of truth: if you change in the console something the AppHost describes, the next deploy replaces it. Each deploy replaces the app's variables and secrets as a whole, so a secret you add in the console and not in the AppHost is removed by the next `aspire deploy`. [The publisher](https://github.com/Cosmic-Chimps/aspire-hosting-caravana) documents the details.

With federation on, which is the default, the app has five services:

| Service | What |
|---|---|
| `frunchy` | The Frunchy app. No domain of its own. |
| `pg` | Postgres 18 with the database `frunchydb`, in the volume `frunchy-pg`. |
| `megafono-pg` | Megáfono's own Postgres, in the volume `megafono-pg`. |
| `megafono` | Megáfono. Port 8080 is the federation port, port 8081 the internal API Frunchy calls. |
| `gateway` | The entrance of the domain. It sends Megáfono's routes to Megáfono and everything else to Frunchy. |

With `Deploy:Federation` set to `false` the app has `frunchy` (which then owns the domain) and `pg` only. See [Staying off](#staying-off).

The Caravana host is linux/amd64, and the deployed Frunchy image is built for linux/amd64 whatever machine builds it. Megáfono and the gateway are pulled from `ghcr.io/cosmic-chimps` at the release pinned in `AppHost/appsettings.json` (`Megafono:ImageTag`, never `latest`). You push only the Frunchy image.

You need these on the machine you deploy from: the .NET SDK 10, Docker, and the Aspire 17 CLI. The repository pins the CLI as a local tool, so `dotnet tool restore` installs it. The publisher needs Caravana 0.9.0 or later (as its own documentation states).

## Parameters

Aspire asks for any parameter that has no value. Secret ones are marked. Frunchy's own settings behind them are in the [Settings reference](../configure/settings.md).

| Parameter | Secret | What |
|---|---|---|
| `caravana-url` | no | The Caravana console, `https://caravana.example.com`, no trailing slash. |
| `caravana-token` | yes | An API token (`cvat_…`). |
| `registry-endpoint` | no | Where the image is pushed, for example `ghcr.io`. |
| `registry-repository` | no | Your owner or namespace in that registry. |
| `frunchy-domain` | no | Frunchy's public host, no scheme, for example `frunchy.example.com`. Never the Caravana console's domain. **Permanent once federation is on.** |
| `db-password` | yes | Postgres password. `openssl rand -hex 24`. |
| `data-protection-key` | yes | `openssl rand -base64 32`. See [Keys and secrets](../configure/keys.md). |
| `umbral-authority` | no | The `https://` address of your Umbral. |
| `umbral-client-id` | no | Frunchy's app in Umbral. |
| `umbral-client-secret` | yes | Same. |
| `mal-client-id` | yes | Your MyAnimeList client id. See [MyAnimeList](../configure/myanimelist.md). |
| `root-operator` | no | The username of the root operator. |
| `megafono-master-key` | yes | Federation only. `openssl rand -base64 32`. Encrypts every actor's private key in Megáfono. |
| `megafono-token` | yes | Federation only. `openssl rand -hex 32`. The bearer token between Frunchy and Megáfono. |
| `megafono-webhook-secret` | yes | Federation only. `openssl rand -hex 32`. Signs Megáfono's webhooks to Frunchy. |
| `megafono-db-password` | yes | Federation only. `openssl rand -hex 32`. Megáfono's Postgres password. Hex is safe in a connection string. |

The four `megafono-*` parameters exist only while `Deploy:Federation` is true, so a deploy without federation is never asked for them. The master key is checked before anything is built. A missing key, or one that isn't base64 of 32 bytes, stops the deploy and names the parameter, never the value.

The deploy sets up the Umbral provider only. It has no Google parameters, so you need an Umbral to sign in with: one you run yourself, for example as its own Caravana app (see [Umbral's repository](https://github.com/Cosmic-Chimps/umbral)). Register Frunchy there as a Web application with the redirect URI `https://<frunchy-domain>/signin-umbral`, and put the client id and secret in the two parameters. See [Sign-in providers](../configure/sign-in.md).

### Setting parameters

Either of these works:

- User secrets of the AppHost, which keep them on your machine:

  ```bash
  dotnet user-secrets set "Parameters:caravana-token" "<token>" --project AppHost
  ```

- Environment variables named `Parameters__<name>`, for example `Parameters__db-password`, set in the shell that runs the deploy. This is what an unattended deploy (`--non-interactive`) needs.

Or answer the prompts when `aspire deploy` asks. A secrets manager such as Bella Baxter can hold the same `Parameters__<name>` values and hand them to the command; it is optional.

Keep `data-protection-key`, `db-password` and the four `megafono-*` secrets somewhere safe that is not Caravana. Losing `data-protection-key` signs everyone out. Losing `db-password` means no way into the database. Caravana's backups hold the database dumps, never the secret values.

### Plain settings

These are in `AppHost/appsettings.json`. Override them in the AppHost's user secrets or with an environment variable (`Deploy__Federation=false`, for example).

| Setting | Default | What |
|---|---|---|
| `Caravana:Project` | `frunchy` | The Caravana project the app goes in. |
| `Caravana:Environment` | `production` | The environment. |
| `Deploy:Federation` | `true` | Deploy Megáfono, its gateway and its database, and turn federation on. `false` deploys Frunchy and Postgres only. |
| `Caravana:ContainerNetwork` | `172.26.64.0/20` | The address range Frunchy and Megáfono trust for `X-Forwarded-*` headers inside Caravana. This is Frunchy's own setting, not a Caravana feature. The default is the first server's network; see [Trusted addresses](#trusted-addresses) for more servers. |
| `Megafono:ImageTag` | pinned in the file | The Megáfono and gateway release. Empty or `latest` is refused. |
| `Deploy:ImageTag` | none | The tag of the Frunchy image you push. See [The image tag](#the-image-tag). |

`Megafono:BuildFromSource` is for local development. With federation on, `aspire deploy` refuses it, because a deploy always uses the published Megáfono images.

## Before the first deploy

1. Log in to your registry on the machine you deploy from, for example `docker login ghcr.io`. The push uses that login.
2. Let Caravana pull the image. It pulls from the same registry. On GitHub's registry, make the `frunchy` package public once it exists, or add pull credentials in Caravana under **Settings › Registries** (an entry is a host or `host/path`, such as `ghcr.io/<owner>`; use a read-only token, because the credentials reach the app's container environment). With neither, the deploy is refused at once: Caravana looks the image up before it deploys anything, can't find it, and says to add credentials for the registry.
3. If you use a deploy token (scoped to one app), create the project and the environment in Caravana first. A deploy token can't create them. A full token can. See [Projects and environments](https://cosmic-chimps.github.io/caravana/operate/projects/) and [deploy tokens](https://cosmic-chimps.github.io/caravana/deploy/ci/#deploy-tokens).
4. Set the backup destination in **Settings › Backup storage**. Without one the deploy is refused. Postgres is dumped nightly at 03:00 UTC with 14 dumps kept, and with federation Megáfono's database is dumped at 03:30 UTC.
5. Register Frunchy in your Umbral, as described under [Parameters](#parameters).
6. Check that the pushed image is amd64. After the first push, `docker buildx imagetools inspect <image>:<tag>` must list `linux/amd64`. An arm64 image fails on the host with "exec format error". A copy that stays unhealthy for 3 minutes counts as unhealthy, and a rollout with no healthy copy after 10 minutes fails and goes back to the previous version. On a first deploy there is no previous version, so the app is left failed.

## Deploy

Check out the Frunchy release you want to deploy, because the image is built from your checkout. Replace `X.Y.Z` with a number from [the releases page](https://github.com/jjchiw/frunchy/releases).

```bash
git clone --branch vX.Y.Z --depth 1 https://github.com/jjchiw/frunchy.git
cd frunchy
dotnet tool restore
dotnet aspire deploy
```

The tool restore installs the Aspire CLI that the repository pins. A globally installed Aspire 17 CLI works too. The deploy builds and pushes the image, creates or updates the app, and waits for it to be healthy. When it works, the console shows the app `frunchy` in your project and environment (its ID, which the API and tokens use, is `<project>--<environment>--frunchy`), with its services running and healthy, and the domain answers over https.

To see what would be sent without deploying anything, run `aspire publish -o <dir>`. It writes a compose file and an `.env` and contacts nothing. The domain, health checks, backups and memory are sent in the request and aren't in that file.

### The image tag

The Frunchy image is pushed with the tag in `Deploy:ImageTag`. Without it, a deploy from your machine gets `local-<UTC timestamp>`, such as `local-20261019195636`: unique and traceable. Set `Deploy__ImageTag` to choose a tag, for example the release number. `latest` is refused.

## The first account

While Frunchy has no accounts, every start prints a one-time setup invite in the app's log. In the Caravana console open the app `frunchy` in your project and environment, then its **Logs** tab, and choose the **`frunchy`** service, not `pg`. The log range starts at the last 15 minutes, so widen it if the app started earlier. Copy the invite from the banner, open `/signin` on your domain, sign in with Umbral and enter the invite on the sign-up page. That account becomes an operator. Use the username you gave as `root-operator` to become the root operator too. See [First start](../operate/first-start.md).

If you lost the invite, the console can run a command in the `frunchy` service: open the app's **Running** tab and use **Run a command** under the `frunchy` copy.

```
dotnet /app/FrunchyBackend.dll invite-create
```

That prints a normal invite once, which gives no operator rights. Every [operator command](../operate/cli.md) runs the same way. Running a command needs the **maintain** role, so a deploy token can't do it. There is no shell behind the box (quotes work, pipes and `&&` don't), and a command is stopped after 60 seconds. The output is shown once and not kept, so copy the invite then.

## Federation

With federation on, the gateway owns the domain. Caravana's proxy sends the whole host to the gateway, which sends Megáfono's routes (WebFinger, the actor and inbox URLs) to Megáfono's federation port and everything else to Frunchy. Megáfono's port 8081 never goes through the gateway and has no domain.

Before the first federated deploy:

1. Have the four `megafono-*` parameters ready.
2. Back up `megafono-master-key` apart from the database. It encrypts every actor's private key in Megáfono's database, so a restored dump can't sign anything without it.
3. Settle on the domain. It is permanent. Once an instance has been followed, every actor is `@name@<frunchy-domain>` and remote servers store that, so changing it breaks every follow and every thread, and the old identities can't be moved. Never wipe Megáfono's database after the first follow, and never use the production domain for a test instance. A second instance on the same domain would sign with different keys. See [Federation on or off](../configure/federation.md).
4. Check the host's memory. The app reserves about 960 MB, with ceilings up to about 2.2 GB. Per service, reserved and ceiling in MB: `frunchy` 256 and 768, `pg` 256 and 512, `megafono-pg` 128 and 256, `megafono` 256 and 512, `gateway` 64 and 128.

### Trusted addresses

Frunchy and Megáfono only believe `X-Forwarded-*` headers from addresses they trust. Inside one Caravana app the services reach each other by name, so Megáfono sees the gateway's own container address, which changes on every deploy and always sits in the container network's range. That range is `Caravana:ContainerNetwork`, and Frunchy and Megáfono trust it. The gateway trusts `10.99.0.1`, the address Caravana's own proxy uses to reach it on hosts made by Caravana's installer.

`172.26.64.0/20` is the container network of a Caravana installation's first server. Each server added later has its own range inside `10.97.0.0/16`, and a service's copies can run on any server unless placement pins them. On a one-server installation keep the default. With more servers, add `10.97.0.0/16` to `Caravana:ContainerNetwork` (comma-separated), or keep the app on the first server. Never add `172.26.64.1` to the range: traffic from other apps through a host port arrives as that address.

Two risks to know about, both because Caravana doesn't isolate apps, or environments, from each other on the network:

- A container of another app can reach Megáfono or Frunchy directly and send its own `X-Forwarded-For`. It can then choose its rate-limit bucket and the address in the logs. It gets no session, sign-in or data from that.
- Port 8081 has no domain, and its bearer token, `megafono-token`, is its only lock. Apps of the same project and environment can even reach it by name (see [connecting apps](https://cosmic-chimps.github.io/caravana/configure/connect-apps/)). Keep that token long and secret.

### Staying off

Set `Deploy__Federation=false` in the environment of the deploy. The app is then `frunchy` with the domain, and `pg`. No Megáfono parameter is needed, and every federation route in Frunchy answers the plain 404. In that shape Frunchy trusts `10.99.0.1` for forwarded headers. Before you turn federation on again, check that the `megafono-pg` volume is still there: its identities, and the master key that unlocks them, must come back with the same domain. A volume that a deploy stops declaring is kept on the server and listed under **Operator › Servers ›** the server **› Space**, where someone could also delete it; declaring it again picks up the same volume. See [reclaiming space](https://cosmic-chimps.github.io/caravana/host/reclaim-space/).

### After the deploy

1. WebFinger answers through the gateway. A `self` link in the JSON means Megáfono is reachable:

   ```bash
   curl -s "https://frunchy.example.com/.well-known/webfinger?resource=acct:alice@frunchy.example.com"
   ```

2. From a Mastodon account, search for `@alice@frunchy.example.com` and follow. Only people with a Public profile are meant to be found there.
3. Comment on an episode page as that user and check that the post shows up in Mastodon. Reply from Mastodon and check that the reply shows on the episode page.
4. Run `fediverse-status` in the `frunchy` service. Items stuck waiting or listed as failed say what is wrong.

   ```
   dotnet /app/FrunchyBackend.dll fediverse-status
   ```

`https://<frunchy-domain>/healthz` is the gateway's own answer, not Frunchy's. Caravana checks each service on its own port: Frunchy's `/healthz` on 8080, and the gateway's own `/healthz` on its port 8080.

## Pitfalls

- The Postgres images create their database only while the data volume is empty. On an existing `pg` volume without `frunchydb`, create it once on the `pg` service: `psql -U postgres -c 'create database frunchydb'`. The same holds for `megafono` on `megafono-pg`.
- The image must be reachable by Caravana. See step 2 above.
- `Frunchy__TrustedProxies` is `10.99.0.1` only without federation. With federation Frunchy is behind the gateway and trusts `Caravana:ContainerNetwork`.
- `frunchy-domain` must be a host name only, and not the console's domain.

For deploy problems that are not specific to Frunchy, see Caravana's [troubleshooting](https://cosmic-chimps.github.io/caravana/host/troubleshooting/). For upgrades see [Upgrades](../operate/upgrades.md).
