# Behind a TLS proxy

Nothing in Frunchy terminates TLS. The app, the gateway and Umbral all speak plain http on a port bound to `127.0.0.1`. To serve your site over https you put a reverse proxy in front: Caddy, Traefik, nginx or another. This page is about what that proxy has to do and what Frunchy has to be told about it. It applies to [Docker Compose](compose.md). On [Caravana](caravana.md) the platform's own proxy does this job and the deploy sets the trusted addresses for you.

## Where the proxy connects

Send the proxy to the one published port that is the entrance of your site:

| Federation | Point the proxy at | Default |
|---|---|---|
| Off | Frunchy, `FRUNCHY_PORT` | `127.0.0.1:8080` |
| On | The gateway, `GATEWAY_PORT` | `127.0.0.1:8090` |

With federation on, send the whole domain to the gateway and nothing else. Do not split paths between the gateway and Frunchy yourself. The gateway already sends Megáfono's routes (`/.well-known/webfinger`, `/.well-known/nodeinfo`, `/nodeinfo/`, `/ap/`, `/inbox`) to Megáfono and everything else to Frunchy, and a proxy that filters paths would cut federation off. Frunchy's own port stays published with federation on, but only for local checks.

If you run Umbral, give it its own domain and its own proxy block, pointed at `UMBRAL_PORT` (default `127.0.0.1:8100`).

The ports are bound to loopback, so the proxy has to run on the same machine.

## A minimal Caddyfile

Caddy gets certificates by itself and sets the forwarding headers. Without federation:

```
frunchy.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

With federation, the same block aimed at the gateway:

```
frunchy.example.com {
    reverse_proxy 127.0.0.1:8090
}
```

With Umbral too:

```
auth.example.com {
    reverse_proxy 127.0.0.1:8100
}
```

For nginx, the equivalent location is below. Set the forwarding headers yourself, and raise the body limit: the extension sends a person's history in requests that can be up to 30 MB, and nginx's default limit would refuse them.

```
server {
    server_name frunchy.example.com;
    client_max_body_size 30m;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
    }
    # listen 443 ssl and your certificate settings go here
}
```

Whichever proxy you use, it must send `X-Forwarded-For`, `X-Forwarded-Proto` and `X-Forwarded-Host`, and it must not pass on values it received from a client.

## Trusted proxies

Frunchy reads `X-Forwarded-For`, `X-Forwarded-Proto` and `X-Forwarded-Host` only from addresses you list in `Frunchy:TrustedProxies` (the environment variable `Frunchy__TrustedProxies`). The value is a list of IP addresses or CIDR ranges, separated by commas or semicolons. Empty means none: Frunchy then believes no forwarded header at all. An entry that is not an address or a range stops startup, naming the key and the entry.

In compose you don't set that key directly. The compose file builds it:

- It always includes `172.30.0.10`, the gateway's fixed address on the `edge` network, so the headers the gateway sets are believed.
- It adds whatever is in `FRUNCHY_TRUSTED_PROXIES`. Leave that empty when the gateway is in front. With federation off, set it to the address your proxy connects from.

A proxy running on the Docker host connects to a published port from the bridge address `172.30.0.1`, so for that setup:

```
FRUNCHY_TRUSTED_PROXIES=172.30.0.1
```

That address comes from the comments in the compose file. If your Docker setup differs (Docker Desktop, for example), the address may too. If client addresses in the logs are wrong, the proxy connects from somewhere else. Find that address before you widen the list. Trust only the proxy and never a whole network that other machines or containers can send from, because a trusted address can claim any client address.

With federation on, the TLS proxy sits in front of the gateway, so the gateway needs the proxy's address instead. `GATEWAY_TRUSTED_PROXIES` sets it, default `172.30.0.1`, again the bridge address for a proxy on the same host. Umbral has the same setting in `UMBRAL__TRUSTED_PROXIES`.

If the proxy is itself a container, it connects from its own address on the `frunchy_edge` network, in `172.30.0.0/24`, not from `172.30.0.1`. Give it a fixed address there and trust that address.

## Why it matters

Three things depend on Frunchy knowing the real scheme, host and client address:

- **Sign-in.** The redirect URI Frunchy sends to Google or Umbral is built from the scheme and host the app sees. Behind a proxy it can't see them without the forwarded headers, and the provider rejects the mismatch. The URIs you register are `https://frunchy.example.com/signin-google` and `https://frunchy.example.com/signin-umbral`. See [Sign-in providers](../configure/sign-in.md).
- **Cookies.** Over https Frunchy marks its cookies Secure. It decides that from the forwarded scheme.
- **Rate limits.** Sign-in, sign-up, account changes, comments and the review pages are limited per client IP. If the proxy's address is not trusted, every visitor looks like the proxy and shares one limit.

## Check it

Open `https://frunchy.example.com/healthz`. Frunchy answers `ok` as plain text. With federation on, that answer comes from the gateway, which answers `/healthz` itself. Then try signing in. A redirect URI error from the provider almost always means the proxy's address is missing from the trusted list, so the app built an `http://` address.

See also [health checks](../operate/health.md) and [Troubleshooting](../operate/troubleshooting.md).
