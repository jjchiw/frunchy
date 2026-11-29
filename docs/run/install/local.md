# Local development

This page is for running Frunchy on your own computer to try it, change it or test it. It is not a way to run a public site: everything here is plain http on localhost with development settings. For a real site see [Docker Compose](compose.md) or [Caravana](caravana.md).

You need the .NET SDK 10 and Docker running. Clone the repository from [github.com/jjchiw/frunchy](https://github.com/jjchiw/frunchy) and work from its root.

## The whole platform with Aspire

`aspire run` starts everything: Postgres with both databases, Megáfono and its gateway, Umbral, and Frunchy with federation on. Aspire is a development orchestrator here, not a production tool. The AppHost project that describes the platform is in `AppHost/`.

The first time, set the Megáfono master key. It encrypts every actor's private key in Megáfono, so it must be base64 of 32 bytes. Keep a copy if you care about the data.

```bash
dotnet user-secrets set "Parameters:megafono-master-key" "$(openssl rand -base64 32)" --project AppHost
```

The token and webhook secret between Frunchy and Megáfono are generated and saved in the same user secrets. The domain defaults to `frunchy.test`; set `Parameters:domain` to change it.

Then start it:

```bash
dotnet tool restore
dotnet aspire run
```

`dotnet tool restore` installs the Aspire 17 CLI that the repository pins. A globally installed `aspire` works too, and so does `dotnet run --project AppHost`. Stop with Ctrl+C. The data stays in Docker volumes (`frunchy-pg` for Postgres).

### Local addresses

| What | Address |
|---|---|
| The site, through the gateway as in production | http://localhost:5300 |
| Frunchy directly. This is the address the browser extension uses in development | http://localhost:5099 |
| The Aspire dashboard: logs, resources, connection strings | http://localhost:15180 |
| Umbral and its admin at `/admin` | http://localhost:5380 |

The gateway and Umbral ports are fixed on purpose, because a sign-in redirect URI is registered once and must not move. Open the site on 5300, not on Frunchy's own port. `aspire run` prints the dashboard link with its login token.

### Getting in

A new database has no accounts, and sign-up is invite-only. Frunchy prints a setup invite in its console output while there are no accounts. Find Frunchy's logs in the Aspire dashboard. Sign in at http://localhost:5300/signin with a configured provider, and a new identity lands on the sign-up page, which asks for the invite.

You can also make an invite from the command line against the AppHost's database. Copy the `frunchydb` connection string from the dashboard (resource `pg`, database `frunchydb`):

```bash
ConnectionStrings__Database="<connection string from the dashboard>" dotnet run -- invite-create
```

The operator commands read that variable. See [the command line](../operate/cli.md).

### Sign-in providers locally

Under the AppHost the redirect URIs belong to the gateway:

- `http://localhost:5300/signin-google`
- `http://localhost:5300/signin-umbral`

Frunchy alone uses port 5099 instead. Where to register and which settings to set is in [Sign-in providers](../configure/sign-in.md).

The AppHost starts Umbral, but Frunchy's Umbral sign-in stays off until Frunchy is registered there, which can't be automated. Until then the AppHost prints these steps. Do them once for each `umbral-data` volume:

1. Claim Umbral. `docker exec <umbral container> /app/Umbral reset-credential` prints a credential for http://localhost:5380/admin. Umbral's log also has a setup token for `/admin/setup`.
2. In the admin, under Connectors, enable the fake connector. It is for development only: it signs anyone in without a real identity.
3. Under Apps, create an app of type Web application with the redirect URI exactly `http://localhost:5300/signin-umbral`, and copy its client id and secret.
4. Store them and restart the AppHost:

   ```bash
   dotnet user-secrets set "Parameters:umbral-client-id" "<client id>" --project AppHost
   dotnet user-secrets set "Parameters:umbral-client-secret" "<client secret>" --project AppHost
   ```

Umbral's own steps are in [its repository](https://github.com/Cosmic-Chimps/umbral). To run without Umbral, set `Umbral:Enabled` to `false` in `AppHost/appsettings.json`.

### Unreleased Megáfono or Umbral

The AppHost pulls the published Megáfono, gateway and Umbral images at the versions pinned in `AppHost/appsettings.json`. To try an unreleased version, build it from a checkout instead:

- `Megafono:BuildFromSource=true`, with `Megafono:SourcePath` pointing at a Megáfono checkout (default `../../Megafono`, relative to the repository root).
- `Umbral:BuildFromSource=true`, with `Umbral:SourcePath` (default `../../Umbral`). Without the checkout the AppHost warns and runs without Umbral.

Set them in user secrets, for example `dotnet user-secrets set "Umbral:SourcePath" "/path/to/Umbral" --project AppHost`. When you work from a git worktree, the relative default points somewhere else, so give an absolute path.

### Starting from an empty database

To see the setup invite again, stop the AppHost and remove its volumes with `aspire stop --force --volumes`. That removes only volumes Aspire created and owns for this AppHost's path. A `frunchy-pg` volume made by another checkout or an older Aspire survives, and you remove it by hand with the AppHost stopped:

```bash
docker volume rm frunchy-pg
```

Megáfono's local database lives in the same Postgres, so it goes too. `umbral-data` is separate.

## Frunchy alone

Frunchy is a complete web app without Megáfono or Aspire, with federation off. You provide Postgres (version 14 or later). A throwaway one:

```bash
docker run --name frunchy-pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 -d postgres:18-alpine
docker exec frunchy-pg createdb -U postgres frunchydb
```

The default connection string in `appsettings.json` is `Host=localhost;Port=5432;Username=postgres;Password=postgres;Database=frunchydb`, which matches that container. To use another database, set `ConnectionStrings__Database`. Frunchy creates its tables on an empty database at start.

Run it on http://localhost:5099:

```bash
dotnet run --launch-profile http
```

This profile runs in the Development environment, so user secrets are loaded. A Development start doesn't need the data-protection key, and the keys are then stored as plain XML. A Production start refuses to run without it. See [Keys and secrets](../configure/keys.md).

To sign in you need a provider. Register an app with the redirect URI `http://localhost:5099/signin-google`, then store its credentials in user secrets, never in `appsettings.json`:

```bash
dotnet user-secrets set "Frunchy:Auth:Providers:Google:ClientId" "<client id>"
dotnet user-secrets set "Frunchy:Auth:Providers:Google:ClientSecret" "<client secret>"
dotnet user-secrets set "Frunchy:Auth:Providers:Google:Enabled" "true"
```

The setup invite is printed in the console where `dotnet run` is running. Without a provider you can still create an account from the command line, which prints its sync key once for the extension:

```bash
dotnet run -- user-create animegolden "AnimeGolden"
```

An account made this way is claimed later by signing in with a provider and pasting its sync key. See [the command line](../operate/cli.md).

## Secrets, and Bella Baxter

Any setting can come from user secrets or from environment variables. Provider credentials never go in `appsettings*.json`: a test fails if a committed settings file holds a client id or secret.

Bella Baxter is one optional way to supply secrets. When Bella credentials are present, Frunchy reads the environment's secrets as configuration and re-reads them every minute. If you use it, run through its CLI so Frunchy gets the credentials and fetches its own secrets:

```bash
bella sdk run -- dotnet aspire run
```

Plain `dotnet aspire run` runs without it, and then Frunchy sees only `appsettings.json` and its user secrets. Frunchy works the same either way.

## Running the tests

```bash
dotnet test
```

Run it from the repository root. The tests start Postgres in Docker through Testcontainers, so Docker must be running. They need neither Aspire nor Megáfono, and they call no real provider: MyAnimeList and Megáfono are replaced by fakes. To run one test class, filter it:

```bash
dotnet test --filter-class "*DashboardTests*"
```
