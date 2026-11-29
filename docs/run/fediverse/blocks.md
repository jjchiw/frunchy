# Blocks

With federation on, people can block fediverse accounts and servers for themselves, and operators can block servers and accounts for the whole site. The blocks are kept by Megáfono, not by Frunchy. Frunchy asks Megáfono to add, remove and list them, and doesn't keep its own copy.

## Who can block what

| Who | Where | Effect |
|---|---|---|
| A person, for themselves | **Fediverse blocks** on `/account` (`/account#blocks`) | The account or server can't follow that person, and nothing they post from Frunchy is delivered to it. |
| An operator, for the site | `/review/fediverse`, linked from `/account` as **Manage fediverse blocks** | Covers everyone on your Frunchy. Follows between any user and that account or server end, and nothing is delivered to it. |

The personal section appears only when federation is on and the person's username can federate. The operator page needs an operator, and everyone else gets the plain 404. See [Operators and the root](../operate/operators.md).

A site-wide block of a server also stops your operators following its accounts or series, because Frunchy's lookups of that server are refused. A person's own block affects only them.

## What you can type

One field takes any of these. Frunchy reads it by its shape:

| Form | Example | Meaning |
|---|---|---|
| `@user@host` | `@someone@mastodon.example` | One account. |
| `user@host` | `someone@mastodon.example` | The same, without the first `@`. |
| An `https://` address with a path | `https://mastodon.example/users/someone` | One account, by its web address. |
| A bare server name | `mastodon.example` | A whole server and everyone on it. |

Spaces aren't allowed, and a web address must be `https` and have a path (a bare `https://mastodon.example` is not an account). A server name is letters, digits, hyphens and dots. Anything else is refused with a notice, before any request is made.

The page lists what is blocked, each row marked **Account** or **Server**, with an **Unblock** button. To block, press **Block**.

## What you will be told

Every action ends back on the page with a notice. Nothing changes except in the first one of each pair:

| Notice | Meaning |
|---|---|
| Blocked. | The block was added. |
| That block was already in place. Nothing changed. | You had already blocked it. |
| Unblocked. | The block was removed. |
| That wasn't blocked any more. Nothing changed. | It had already been removed. |
| We couldn't find that account or server. Check the address and try again. Nothing changed. | Megáfono couldn't find it. Check the spelling. |
| This site blocks that server, so its accounts can't be looked up. Nothing changed. | The server is already blocked site-wide. |
| We couldn't reach that server just now. Try again in a minute. Nothing changed. | Megáfono couldn't reach it, or couldn't be reached itself. |
| That isn't an account or server we can block. Nothing changed. | The text isn't one of the forms above, or Megáfono refused it. |
| Something went wrong on our side. Nothing changed. Try again in a minute. | Any other failure. |

If Megáfono can't be asked when the page loads, the list is replaced by a plain line saying the blocks can't be loaded right now, and the rest of the page still works.

## Good to know

- **Blocks are not queued.** Unlike comments and follows, a block goes to Megáfono at once, because the answer decides what the person is told. If Megáfono is down, the person sees the "couldn't reach" notice and can try again.
- **Records.** Adding and removing a block, when it really changes something, is recorded in the security history of the person or operator who did it. A repeat or a refusal records nothing.
- **Copies elsewhere.** A block stops new deliveries and follows. It doesn't recall what other servers already hold.
- **Comments.** Hiding a comment on an episode page is a different action and hides it on Frunchy only. See [How federation works](how-it-works.md#moderation).
