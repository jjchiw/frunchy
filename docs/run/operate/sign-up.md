# Sign-up and invites

Frunchy has two sign-up modes. In **invite only** mode, a new account needs a one-time invite code from an operator. In **open** mode, anyone who signs in with a provider can create an account. People who already have an account sign in the same way in both modes.

## The two modes

Invite only is the default, and it is also what you get when the setting is missing or unknown, so a broken setting never opens your site by accident.

In invite only mode:

- `/signin` says so before the provider buttons. A dialog explains it when someone clicks a provider. It has **Continue with** each provider, **Cancel**, and **Don't show this again on this device**, which is kept in that browser only. Without JavaScript, the provider buttons are plain links.
- A person who signs in with a provider Frunchy doesn't know lands on the sign-up page, which asks for an invite code, a username and a display name.
- The code is checked and used in the same step that creates the account, so a code can't be used twice.

In open mode the sign-up page has no invite field, and the account is created without touching any invite. Invites still work, but they aren't required. The `/signin` note and dialog don't appear.

Creating an account is rate limited to 10 attempts per IP address every 15 minutes, in both modes.

## Change the mode

Only the root operator can. See [Operators and the root](operators.md).

1. Sign in as the root and open `/account`. Choose **Site settings**, which opens `/review/settings`.
2. Choose **Invite only** or **Open** and save. You must have signed in within the last 10 minutes. If you haven't, Frunchy sends you through your provider again and returns you to the page, and nothing changes until you save again.
3. The page says **Saved.** The change applies to the whole site at once, with no restart, including with several copies running, because the mode is read from the database on each request.

The change is recorded in the root's security history. Anyone else who opens `/review/settings` gets the plain 404 page, and so does everyone when no root is configured.

If you run an open site, expect strangers. Think about who may see profiles first: new profiles are visible to signed-in members by default. See [Profile visibility](../configure/profiles.md).

## Invites

Operators manage invites on `/review/invites`, linked from `/account` as **Manage invites**. The page needs an operator; everyone else gets the plain 404.

### Create an invite

Enter **Valid for (days)**, a whole number from 1 to 365 (the form starts at 7), and press **Create invite**. Frunchy answers with a page that shows the code once, with a copy button. The code looks like `inv_XXXXXXXXXXXX`.

Frunchy keeps only a fingerprint (a hash) of the code. It can check a code but can't show it again, and it never puts a code in a URL, a log line or a security event. If you lose a code, revoke that invite and create a new one.

Send the code to the person, with your site's address. They sign in with a provider, and the sign-up page asks for the code. It works once. The code is case-insensitive; `I` and `L` are read as `1`, and `O` as `0`, so a code retyped from a screenshot still works.

### Read the list

The page lists the 100 newest invites with their state:

| State | Meaning |
|---|---|
| Active | Not used, not revoked and not expired. |
| Used | An account was created with it. The row names that account, or says **Account deleted** if it has since been deleted. |
| Revoked | An operator revoked it. |
| Expired | Its days ran out. |

### Revoke an invite

Press **Revoke** on an active invite. Only active invites can be revoked. If two operators revoke the same invite at the same moment, one succeeds and the other is told it isn't active. Creating and revoking from the web are recorded in the operator's security history.

## The command line

The same actions are available from the terminal, which is how you make the first invite on a server nobody can sign in to yet. See [Operator commands](cli.md) for how to run them.

| Command | What it does |
|---|---|
| `invite-create [--days N]` | Makes an invite, valid 7 days or N days (1 to 365), and prints the code once. |
| `invite-list` | Lists every invite (not only the newest 100) with its state and who used it. |
| `invite-revoke <id>` | Revokes an active invite by its id. |

The invites the command line makes are not recorded in anyone's security history, because no operator account is involved.

An invite from the command line or `/review/invites` gives no operator rights. Only the [setup invite](first-start.md) does.

## Accounts made by an operator

`user-create <username> "<Name>"` makes an account without any sign-in and prints its sync key once. The person signs in with a provider, chooses **I already have an account** on the sign-up page, and enters the key, which links that provider to the account. That works only while the account has no sign-in linked. It is a way to bring someone in without an invite, in either mode.
