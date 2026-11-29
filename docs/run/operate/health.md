# Health check

Frunchy has one health endpoint, `GET /healthz`, for orchestrators and uptime monitors. This page also shows what the start of the app writes in its log, which is the first thing to read when a start fails.

## `GET /healthz`

| State | Status | Body |
|---|---|---|
| The app is up and the database answers `SELECT 1` within 1 second | 200 | `ok` |
| Anything else: the database is down, refuses the connection or is too slow | 503 | `unavailable` |

The answer is plain text with `Cache-Control: no-store`. It sets no cookie, needs no sign-in, doesn't redirect, isn't rate limited and works with any `Host` header, so a probe can use the container's own address. Only `GET` is allowed: other methods get the usual 405.

The check looks at the app and its database and nothing else. It never calls Megáfono, MyAnimeList or a sign-in provider, because one of those being down shouldn't take your site out of rotation. When the database is unreachable, Frunchy also logs a warning: `Health check failed: <exception type>: <message>`. The message never contains the password.

Try it from the host. Frunchy's port is published on the loopback address only:

```bash
curl -i http://127.0.0.1:8080/healthz
```

Use `FRUNCHY_PORT` from your `.env` if you changed it from 8080.

## In a Docker Compose healthcheck

The compose file doesn't define a healthcheck for `frunchy`. The Frunchy image holds nothing beyond the ASP.NET base image, which has no `curl` or `wget`, but it does have `bash`, so a check can open the connection itself. Put this in an override file, for example `deploy/compose.health.yaml`:

```yaml
services:
  frunchy:
    healthcheck:
      test: ['CMD', 'bash', '-c', 'exec 3<>/dev/tcp/127.0.0.1/8080; printf "GET /healthz HTTP/1.0\r\nHost: localhost\r\n\r\n" >&3; head -n 1 <&3 | grep -q " 200 "']
      interval: 15s
      timeout: 5s
      retries: 3
      start_period: 90s
```

Start with both files, and read the result in `docker compose ps`:

```bash
docker compose -f deploy/compose.yaml -f deploy/compose.health.yaml --env-file deploy/.env up -d
docker compose -f deploy/compose.yaml -f deploy/compose.health.yaml --env-file deploy/.env ps
```

`start_period` covers the time a start may wait for the database (see below). A healthcheck only marks the container; `restart: unless-stopped` restarts it when it exits, not when it turns unhealthy.

## In an uptime monitor

Point the monitor at your public address and expect a 200:

```
https://frunchy.example.com/healthz
```

That tells you the site answers over https. It reaches Frunchy only when Frunchy is the entrance of your domain. **With federation on, the gateway is the entrance**, and the gateway answers `/healthz` itself without asking Frunchy, so this address says the gateway is up, not that Frunchy and its database are. To watch Frunchy itself in that shape, check its own port from the host or from a monitor on the same machine: `http://127.0.0.1:8080/healthz`.

## On Caravana

Caravana checks the `frunchy` service on its own port, so its health check sees Frunchy, not the gateway. The deploy sets it up for you. The domain's `/healthz` is the gateway's answer, as above. See [Install on Caravana](../install/caravana.md).

## What the start writes in the log

Frunchy writes to the container's standard output. At the start of every run of the web app you see, in this order:

1. `Frunchy X.Y.Z starting`. The version of the image. A build that wasn't stamped with a version says `unknown`. Confirm here which version actually runs after an [upgrade](upgrades.md).
2. If the database isn't ready yet, one line for each wait.
3. The setup invite banner or the reason there isn't one, while the database has no accounts. See [First start and the setup invite](first-start.md).

### Waiting for the database

Frunchy and Postgres often start at the same moment, so Frunchy doesn't give up on the first refused connection. It tries `SELECT 1`, and on failure logs a line and tries again after 1 second, then 2, then every 3 seconds:

```
Waiting for the database (1, 0s): NpgsqlException: Failed to connect to 172.31.0.2:5432
Waiting for the database (2, 1s): NpgsqlException: Failed to connect to 172.31.0.2:5432
```

The format is `Waiting for the database (<attempt>, <seconds waited>s): <exception type>: <message>`, at information level. It never contains the connection string.

The wait is `Frunchy:Database:StartupWaitSeconds`, default `60`. Set `0` to fail at once. When the limit passes, the start fails with `The database did not answer within 60s (N attempt(s))`, the process exits with code 1, and a container with `restart: unless-stopped` starts again. Operator commands wait the same way, but print each wait line to the error output, so their own output stays clean.

If you see waits that never end, see [Troubleshooting](troubleshooting.md). The setting is in the [Settings reference](../configure/settings.md).
