# Choose how to run it

There are three ways to run Frunchy. Pick the one that matches what you are doing.

## Docker Compose

This is for self-hosting on a server you manage: a VPS, a home server, any machine with Docker. One compose file runs Frunchy and Postgres, and with a profile it also runs Megáfono and its gateway for the fediverse, or Umbral for sign-in.

You need Docker with Compose v2, a domain name, and a TLS proxy of your own (Caddy, Traefik or nginx) in front of the published port. The Frunchy image is published for amd64 and arm64.

Start with the [Quick start with Docker Compose](quick-start.md), then read [Docker Compose](install/compose.md) for the whole picture.

## Caravana

This is for people who already run [Caravana](https://cosmic-chimps.github.io/caravana/), a self-hosted platform for running apps. You deploy from your own machine with `dotnet aspire deploy`. Frunchy's AppHost describes the whole app (Frunchy, its Postgres and, with federation, Megáfono, its gateway and its database), builds the image, pushes it to your registry and sends the app to Caravana, which handles the domain, health checks and nightly database backups.

You need a running Caravana host and its console address, an API token, a container registry that you can push to and that Caravana can pull from, the .NET 10 SDK and Docker on the machine you deploy from. The deployed image is linux/amd64.

See [Caravana](install/caravana.md). Caravana's own pages cover [installing it](https://cosmic-chimps.github.io/caravana/install/) and [deploying from an Aspire AppHost](https://cosmic-chimps.github.io/caravana/deploy/aspire/).

## Local development

This is for trying Frunchy on your own computer, changing the code, or running the tests. `aspire run` starts the whole platform in containers and a local process: Postgres, Megáfono and its gateway, Umbral and Frunchy. `dotnet run --launch-profile http` runs Frunchy alone against a Postgres you provide.

You need the .NET SDK 10 and Docker. Nothing here is meant for a public site: it runs over plain http on localhost, with development settings.

See [Local development](install/local.md).

## Which one

| You want | Use |
|---|---|
| A site on a server, with the least moving parts | Docker Compose |
| A site on a Caravana host | Caravana |
| To read or change the code, or try federation on your laptop | Local development |

Whichever you pick, the settings are the same. They are listed in the [Settings reference](configure/settings.md).
