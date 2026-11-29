# Federation on or off

Federation connects your Frunchy instance to the fediverse, the network of servers that speak ActivityPub and that Mastodon belongs to. It is off by default, and a Frunchy instance is a complete site without it. This page says what turning it on gives you, what it needs, and what you can't undo.

## What it gives you

- **Comments as replies.** Each episode with comments gets a thread on the fediverse. A comment written on Frunchy is published as a reply to it, and a reply from another server shows up on the episode page with its author's handle and server. Remote replies are shown as text only.
- **Follow handles.** Every person and every series gets a handle such as `@alice@frunchy.example.com`. Other servers can follow it. Only people with a Public profile are discoverable. People with a Members or Private profile are not, and series always are.
- **Watch updates and weekly recaps.** A person with a Public profile can switch on a note listing what they recently finished, and a separate weekly recap. Both are off by default and are published as unlisted notes, so they don't appear in public timelines.
- **Following other Frunchy instances.** Operators can follow another Frunchy instance, or one of its series, and see that instance's episode threads on the matching episode pages. Frunchy checks that the other server really is a Frunchy first.
- **Blocks.** People can block accounts and servers for themselves, and operators can block servers for the whole instance.

Nothing about anyone's watch history is sent, apart from what a person chooses to publish: their comments, and if they opt in, a watch update or a recap. The pages [How federation works](../fediverse/how-it-works.md), [Watch updates](../fediverse/watch-updates.md), [Following other instances](../fediverse/following.md) and [Blocks](../fediverse/blocks.md) cover each in detail.

## What it needs

Federation needs two more services next to Frunchy:

- **Megáfono**, a separate service that speaks ActivityPub on Frunchy's behalf and keeps the federation side of the data in its own database.
- **The gateway**, which becomes the entrance of your domain. It sends Megáfono's routes (WebFinger, NodeInfo, the actors and inboxes) to Megáfono and everything else to Frunchy. Megáfono's internal API, port 8081, is never public.

Frunchy has one switch and four settings that become required when it is on. If federation is enabled and any of the four is missing or malformed, Frunchy refuses to start and the error names the key, never a value:

| Key | Compose variable | What |
|---|---|---|
| `Frunchy:Federation:Enabled` | `FRUNCHY_FEDERATION_ENABLED` | `true`. |
| `Frunchy:Federation:Domain` | `DOMAIN` | Your public host name, no scheme or path. |
| `Frunchy:Megafono:Url` | set by compose | Megáfono's internal API address. |
| `Frunchy:Megafono:Token` | `MEGAFONO_TOKEN` | The bearer token between the two. |
| `Frunchy:Megafono:WebhookSecret` | `MEGAFONO_WEBHOOK_SECRET` | Signs Megáfono's webhooks to Frunchy. |

Megáfono also needs a master key (`MEGAFONO_MASTER_KEY`). Every setting is in the [Settings reference](settings.md#federation) and the secrets are in [Keys and secrets](keys.md).

How you turn it on depends on how you run Frunchy:

- **Docker Compose.** Set `COMPOSE_PROFILES=federation` and `FRUNCHY_FEDERATION_ENABLED=true` together, plus `DOMAIN` and the secrets. Compose can't derive one from the other. Point your TLS proxy at the gateway. See [Docker Compose](../install/compose.md#federation).
- **Caravana.** It is on by default, and the app then has five services, with the gateway owning the domain. `Deploy:Federation=false` turns it off. See [Caravana](../install/caravana.md#federation).
- **Local development.** `aspire run` always runs with federation on. See [Local development](../install/local.md).

Your site also needs to be reachable from the internet over https, on the domain you name. Other servers contact it there.

## When it is off

With `Frunchy:Federation:Enabled` false, which is the default:

- Every federation route is absent and answers the plain 404.
- Nothing is queued for delivery.
- No page shows a fediverse handle, and the account page has no federation sections.

The rest of Frunchy works as before.

## The domain is permanent

Choose `DOMAIN` before you turn federation on, and don't change it afterwards. Once you federate, every actor is `https://<domain>/ap/actors/<id>`, and every person and series is `@name@<domain>`. Other servers store those addresses for their followers and their threads. If you change the domain, every follow and every thread breaks, and the old identities can't be moved.

Two more things follow from that:

- Never wipe Megáfono's database after the first follow. Its actors and followers are the identity your site has on the fediverse.
- Never use your production domain for a test instance. A second instance on the same domain would sign with different keys.

Turning federation off later doesn't recall what other servers have already received.

## Running it

[First start](../operate/first-start.md) and [Troubleshooting](../operate/troubleshooting.md) apply as usual. Two operator tools belong to federation: the `fediverse-status` command, which prints the settings (never a secret), the delivery queue by state and the oldest waiting item, and `/review/fediverse`, where operators manage instance blocks. See [the command line](../operate/cli.md) and [Blocks](../fediverse/blocks.md).
