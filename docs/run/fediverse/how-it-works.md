# How federation works

This page explains, for the person running the server, what Frunchy does on the fediverse, what it never does, and how to see that it is working. To turn federation on, read [Federation on or off](../configure/federation.md) first.

## The parts

Frunchy contains no ActivityPub code of its own. It talks to the fediverse through **Megáfono**, a separate service that does the protocol work: WebFinger, accounts, keys, signatures, followers and delivery. In front of both sits the **gateway**, which owns your domain. It sends Megáfono's routes to Megáfono and everything else to Frunchy.

Frunchy keeps its users, its data and its pages. It asks Megáfono to publish, and Megáfono tells Frunchy about what arrives by sending it webhooks. Megáfono's internal API is reachable only by Frunchy and is never public. Sign-in remains Frunchy's job, through its own providers.

## What is on the fediverse

- **People.** Every Frunchy account is a Person account with the handle `@username@your-domain`. Other servers can follow it. The account is keyed on the user's internal id. A username has to fit the handle rule to federate, which excludes the rare older name that ends in `-`. Such a person's comments stay on Frunchy.
- **Series.** Each series is a Group account, like a community on Lemmy, with a short handle such as `@frieren@your-domain`. Frunchy makes the handle from the series' Crunchyroll slug (or its id) the first time the series needs one. Operators can choose another with `series-handle` until the series' thread is published. The handle is `@name@domain` with the same domain as everyone.
- **Episode threads.** Threads are made as needed, not for the whole catalog. The first comment on an episode, with federation on, makes its series account publish one post for it, like "Frieren S2 E5: Title", linking to the episode page. A dub and its original share one thread.
- **Comments.** A comment written on Frunchy is published from its author's account as a reply to the thread, so the author's followers see it. A reply from another server shows on the episode page with the author's handle and server. Edits and deletes follow in both directions, and copies other servers already hold may stay. Deleting an account deletes its fediverse account.
- **Optional posts.** A person can opt in to [watch updates and weekly recaps](watch-updates.md).
- **Other Frunchy instances.** Operators can [follow](following.md) other Frunchy instances to show their threads next to yours.

The dashboard and the series page show a `Follow on the fediverse` line with the handle and a copy button, and the episode page does the same for its published thread. The pages also advertise the account to software that looks for it, so pasting an episode page's address into a Mastodon search finds the thread.

### Who can find a profile

Each account tells other servers whether it is discoverable and indexable, and Frunchy answers that from the person's profile visibility. A **Public** profile is discoverable and indexable. A **Members** or **Private** profile is neither. A series is always both. When a person changes their visibility, the change is sent as a profile update. See [Profile visibility](../configure/profiles.md). This needs Megáfono 0.2.0 or later: version 0.1.0 marked every account discoverable.

## What is never sent

Nobody's watch history leaves your server. What goes out is what a person chose to publish: their comments on episodes, and, only if they opt in, a watch update or a recap. A series account and a series follow reveal which series are watched on your instance, not by whom.

Comments are public text. The gateway, Megáfono and other servers will see and store them, and a hidden comment is hidden only on Frunchy. Replies from other servers are stored and shown as text only, with no images or markup.

## The outbox

Everything Frunchy sends to Megáfono about threads, comments, accounts and follows goes through a queue in Postgres, the outbox. The change that causes it, for example a new comment, writes the queue item in the same transaction. If Megáfono is down, nothing is lost: a worker inside the app retries.

- The worker takes the items one after another, and sleeps for 5 seconds when the queue is empty.
- **A temporary failure is retried** with a growing wait: 1 minute, then 2, 4, and so on, up to 1 hour. Temporary means a network error, a server error, `401` (a wrong token, which an operator can fix), `408`, `409` and `429`.
- **A permanent refusal is not retried.** Any other `4xx` answer sets the item to `failed` and keeps the status and error code. The episode page tells the comment's author, and only them, that the comment wasn't sent.
- Items that wait for a thread follow its fate: a comment whose thread was refused fails with `thread refused`.

`fediverse-status` shows the queue by state and kind, the oldest waiting item with its last error, the failed items, and the follows of other instances. It always exits 0:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env exec frunchy dotnet FrunchyBackend.dll fediverse-status
```

Read [Operator commands](../operate/cli.md#fediverse-status) for its output, and [Troubleshooting](../operate/troubleshooting.md#fediverse-items-are-stuck-or-failed) for what to do. The worker can be switched off with `Frunchy:FediverseWorkerEnabled` (default true), which exists for tests and shouldn't be touched in production.

One thing doesn't go through the outbox. Blocks are sent at once, because the answer tells the person whether it worked. See [Blocks](blocks.md).

## Moderation

Operators can hide a comment on its episode page. It hides the comment on Frunchy only, and says so on the page. Copies on other servers are not recalled. To stop a server or an account reaching your site at all, use a block. Each instance moderates its own site.

## Things that depend on other servers

- A reply from the fediverse reaches Frunchy only if Megáfono receives it. In practice it must address the series account, which Mastodon does when the reply keeps the series mention that the client prefills. A reply that removes the mention may never arrive.
- Other servers pick up new posts on their own schedule. Mastodon can take about five minutes to show replies from people the reader doesn't follow.
- GoToSocial doesn't follow the link on an episode page; its users paste the post's own address or the series handle instead.

## The domain is permanent

Every account address contains your domain, and other servers store it. Don't change it after you federate, and never wipe Megáfono's database after the first follow. See [Federation on or off](../configure/federation.md#the-domain-is-permanent).
