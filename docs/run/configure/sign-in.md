# Sign-in providers

Frunchy has no passwords. People sign in with an outside provider, and Frunchy keeps only the provider's name and that provider's stable id for the person. It stores no email address, no avatar and no password. There are two providers:

- **Google**, through Google's own OAuth sign-in.
- **Umbral**, an OpenID Connect provider from the same authors, which you can run next to Frunchy. Frunchy uses the authorization code flow with PKCE.

Turn on at least one. With none enabled the site runs and its dashboards work, but `/signin` says sign-in is unavailable, so nobody can create an account. A provider that is turned off has no handler and no button.

If you enable a provider and leave its client id or client secret empty, Frunchy refuses to start and names the missing setting. Credentials go in environment variables, `.env`, user secrets or a secrets manager. They never go in `appsettings*.json`. See [Keys and secrets](keys.md).

## Redirect URIs

You register a redirect URI at the provider, and it has to match exactly what Frunchy sends. Frunchy builds it from the address people use, so it must see your public https address. That depends on your [TLS proxy](../install/tls-proxy.md) and the trusted proxies setting.

| Provider | Production | Local, Frunchy alone | Local, under the AppHost |
|---|---|---|---|
| Google | `https://frunchy.example.com/signin-google` | `http://localhost:5099/signin-google` | `http://localhost:5300/signin-google` |
| Umbral | `https://frunchy.example.com/signin-umbral` | `http://localhost:5099/signin-umbral` | `http://localhost:5300/signin-umbral` |

Under the AppHost the redirect URI uses the gateway's port, 5300. See [Local development](../install/local.md).

## Google

1. In Google's Cloud Console, create an OAuth client of type Web application.
2. Add the redirect URI above as an authorized redirect URI.
3. Copy the client id and secret into the settings:

| Key | Compose variable |
|---|---|
| `Frunchy:Auth:Providers:Google:Enabled` | `GOOGLE_ENABLED` |
| `Frunchy:Auth:Providers:Google:ClientId` | `GOOGLE_CLIENT_ID` |
| `Frunchy:Auth:Providers:Google:ClientSecret` | `GOOGLE_CLIENT_SECRET` |

Set `GOOGLE_ENABLED` to `true` only when the other two are filled in.

## Umbral

Umbral is a separate project with [its own repository](https://github.com/Cosmic-Chimps/umbral) and its own documentation. Frunchy needs an Umbral that people can reach over https, with an app registered for Frunchy.

1. In Umbral's admin, under Apps, create an app of type Web application. Give it the redirect URI above.
2. Copy its client id and secret.
3. Set:

| Key | Compose variable |
|---|---|
| `Frunchy:Auth:Providers:Umbral:Enabled` | `UMBRAL_ENABLED` |
| `Frunchy:Auth:Providers:Umbral:Authority` | `UMBRAL_AUTHORITY` |
| `Frunchy:Auth:Providers:Umbral:ClientId` | `UMBRAL_CLIENT_ID` |
| `Frunchy:Auth:Providers:Umbral:ClientSecret` | `UMBRAL_CLIENT_SECRET` |

`Authority` is Umbral's public address, the issuer, with no trailing slash, for example `https://auth.example.com`. Frunchy fetches Umbral's keys and endpoints from it. It must be an `https` address. Plain `http` is accepted only for a localhost address, for local development. Frunchy refuses to start with Umbral enabled and an `Authority` that is neither.

Frunchy's container must be able to reach the authority. The address is the public one, so it has to resolve and connect from inside the container.

### Running Umbral with compose

The compose file has an optional `umbral` profile that runs Umbral from `ghcr.io/cosmic-chimps/umbral`, pinned by `UMBRAL_VERSION`. Add `umbral` to `COMPOSE_PROFILES` and set `UMBRAL__PUBLIC_ORIGIN` to its public https address. Give that address a TLS proxy of its own, pointed at `UMBRAL_PORT`. Then claim Umbral and register Frunchy in its admin. Registering can't be automated, because the client id and secret are generated there. Fill in the `UMBRAL_*` variables with what it gives you and set `UMBRAL_ENABLED` to `true`. See [Docker Compose](../install/compose.md#umbral). Umbral keeps its data in the `umbral-data` volume, which you should back up.

Under Caravana the deploy sets up Umbral sign-in only. See [Caravana](../install/caravana.md#parameters).

## How people use it

The first time someone signs in with a provider, Frunchy doesn't know them yet. The sign-in lands on the sign-up page. In an invite-only instance, which is the default, it asks for an invite code, a username (the address of their dashboard, which can't be changed later) and a display name. See [Sign-up and invites](../operate/sign-up.md).

One person can use both providers. On the account page they can link a second provider, or unlink one. Two rules hold:

- An account has at most one identity per provider.
- The last sign-in method can't be removed.

A provider identity that is already linked to another account can't be linked again.

Accounts that an operator created on the command line have no sign-in method yet. The person signs in with a provider, chooses to claim an account, and pastes the account's current sync key. That works only while the account has no provider identity. See [the command line](../operate/cli.md).

Generating a new sync key and deleting an account need a sign-in within the last 10 minutes. If the person signed in longer ago, Frunchy sends them back to the same provider to confirm.
