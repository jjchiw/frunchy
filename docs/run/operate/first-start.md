# First start and the setup invite

A new Frunchy has no accounts, and sign-up needs an invite, so nobody could get in. To solve that, the web app prints a one-time setup invite when it starts with an empty database. You read it in the app's output, sign in, enter it, and the account you create becomes an operator.

## When the invite is printed

Every time the web app starts, it counts the accounts. If there are none, and `Frunchy:SetupInvite:Enabled` is not `false` (it is `true` by default), Frunchy makes a setup invite and prints it in a banner.

- The banner goes to the console output, not through the log levels, so a log filter can't hide it. The log gets one short line instead: `Frunchy has no accounts yet: the setup invite is in the console output`.
- The code is never written to the log, to a security event or to the database. The database keeps only a hash of it, so Frunchy can check the code but can't show it again.
- The invite works once and lasts 7 days from the moment it is printed.
- Operator commands such as `user-list` never print it. Only the web app's start does.

Once any account exists, nothing is printed. The start logs why: `Setup invite not printed: the database already has N account(s); invite people from /review/invites`.

## Find the invite

Look at the output of the Frunchy app, from its start.

With Docker Compose, from the root of the repository checkout:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env logs frunchy
```

To pick the code out of a long log:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env logs --no-log-prefix frunchy | grep -E 'Invite +inv_'
```

On Caravana, open the app in the console, then its **Logs** tab, and choose the `frunchy` service, not `pg`. The range bar shows the last 15 minutes by default, so widen it to **24 h** or **7 d** if the app started earlier. Caravana reads the output files Nomad still holds, so a very old start may no longer be there; see [Caravana's logs page](https://cosmic-chimps.github.io/caravana/operate/logs/).

With `aspire run`, open the Aspire dashboard and read the console logs of the `frunchy` resource. From a checkout with `dotnet run`, the banner is in the terminal where you started it.

The banner looks like this:

```
================================================================
  Frunchy has no accounts yet.

  Sign in   https://frunchy.example.com/signin
  Invite    inv_XXXXXXXXXXXX

  The invite works once and makes its account an operator.
  A restart prints a new invite and cancels this one.
================================================================
```

The sign-in address comes from the `Frunchy:Federation:Domain` setting, which Compose fills from `DOMAIN` in `deploy/.env`, even when federation is off. If that setting is empty, the banner says `Sign in   /signin on this site` and you open `/signin` on whatever address you use. If `DOMAIN` still holds the example value from `.env.example`, the banner shows that address. Use your real one.

## Use it

1. Open `/signin` on your site. Frunchy shows a button for each sign-in provider you enabled. You need at least one; see [Sign-in providers](../configure/sign-in.md).
2. Sign in with a provider. Because the account is new, Frunchy sends you to the sign-up page.
3. Enter the invite code, choose a username and a display name, and create the account. The username becomes the address of your dashboard (`/u/<username>`) and can't be changed afterwards.
4. Open `/account`. You are an operator, and the page links to the operator pages, including **Manage invites**, where you invite everyone else.

A username has 3 to 30 characters from `a-z`, `0-9`, `_` and `-`. It starts with a letter or a digit and can't end with `-`. A few names are reserved because they would clash with Frunchy's own pages, such as `admin`, `api`, `account`, `signin` and `help`.

The invite code is case-insensitive, and `I` and `L` are read as `1` and `O` as `0`.

### Becoming the root operator

The root operator is the account whose username equals `Frunchy:RootOperator`, which Compose sets from `FRUNCHY_ROOT_OPERATOR`. If you choose that username on this first sign-up, the account is the root operator as well as an operator. Only the root can add and remove operators and change who may sign up. See [Operators and the root](operators.md).

Set `FRUNCHY_ROOT_OPERATOR` before you start, so you can pick the name in the first sign-up. You can also set it later and restart Frunchy.

## What a restart does

Until the first account exists, every start of the web app prints a new setup invite and cancels the previous one. The old code then stops working, and the banner says so. If you can't find the invite, restart Frunchy and read the new one.

Two copies starting at about the same time don't print two competing codes. A copy that finds a setup invite made less than 2 minutes ago, by the database's clock, makes none and prints a short note instead:

```
================================================================
  Frunchy has no accounts yet.

  Another copy printed the setup invite at 14:03:27 UTC.
  Look for it in that copy's log.
================================================================
```

If you delete every account later, the next start prints a setup invite again, because there is no account left to sign in with.

In open sign-up mode the setup invite is still printed. Anyone could then sign up without it, but only the account that uses the invite is made an operator. See [Sign-up and invites](sign-up.md).

## Turn it off or use the command line instead

Set `Frunchy:SetupInvite:Enabled` to `false` if you prefer to create the first account from the command line. The deploy files don't have a variable for it, so with Compose add `Frunchy__SetupInvite__Enabled: "false"` to the `environment:` list of the `frunchy` service in an override file, as described on the [Docker Compose](../install/compose.md) page. See also the [Settings reference](../configure/settings.md).

The command line also works when you have lost the invite and don't want to restart. Make a normal invite:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env exec frunchy dotnet FrunchyBackend.dll invite-create
```

It prints a code once, valid for 7 days (`--days N` changes that, from 1 to 365). A normal invite gives no operator rights. After the account signs up, make it an operator:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env exec frunchy dotnet FrunchyBackend.dll operator-add <username>
```

Or choose the root operator's username when you sign up. On Caravana, run the same commands with **Run a command** on the `frunchy` service. See [Operator commands](cli.md).
