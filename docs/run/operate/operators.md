# Operators and the root

An operator is a person who runs the site: they invite people, fix MyAnimeList matches, hide comments and, with federation on, manage blocks and follows. The root operator is the one operator who also controls who the other operators are, and who may sign up.

## Who is an operator

There are two ways to be one.

- **The root operator** is the signed-in user whose username equals the `Frunchy:RootOperator` setting. In Compose it comes from `FRUNCHY_ROOT_OPERATOR`; on Caravana it is the `root-operator` parameter. The comparison ignores case and surrounding spaces. Empty or missing means there is no root. The root is not stored in the database: it is only this setting. The account must exist, so until a person signs up with that username nobody is root.
- **A listed operator** is a user with a row in the `operators` table. The root adds and removes them on the web, and the command line can do the same.

Frunchy checks both on every request. Removing someone's operator row closes their access on their next request, with no sign-out needed. Changing the root setting needs a restart, because it is an environment variable.

Being an operator gives no extra view of other people's data. A private profile answers an operator, and the root too, with the same "not found" page as for any stranger. Operators see the same dashboards as everyone else.

## What operators can do

When you are an operator, `/account` shows an operator section with a link for each page below.

| Page | Link on `/account` | What it is for |
|---|---|---|
| `/review/mal` | **Review MyAnimeList matches** | See seasons that matched wrongly or not at all, and set, clear or retry a match. See [MyAnimeList](../configure/myanimelist.md). |
| `/review/invites` | **Manage invites** | Create, list and revoke sign-up invites. See [Sign-up and invites](sign-up.md). |
| `/review/fediverse` | **Manage fediverse blocks** | Block a server or an account for the whole site. Federation only. See [Blocks](../fediverse/blocks.md). |
| `/review/follows` | **Follow other Frunchy instances** | Follow the series of another Frunchy instance. Federation only. See [Following other Frunchy instances](../fediverse/following.md). |

Operators can also hide and unhide comments on an episode page. A hidden comment is replaced by a note that an operator hid it. Hiding works on Frunchy only: copies of the comment on other servers stay.

## What only the root can do

| Page | Link on `/account` | What it is for |
|---|---|---|
| `/review/operators` | **Manage operators** | Add and remove operators by username. |
| `/review/settings` | **Site settings** | Choose whether sign-up is invite only or open. |

On `/review/operators` you type the username of an existing account and press **Make operator**, or press **Remove** on a row. Both need you to have signed in within the last 10 minutes. If your sign-in is older, Frunchy sends you through the provider again and then back to the page, and changes nothing until you repeat the action.

Some things the page refuses, each with a notice and no change: an unknown username, a user who is already an operator, a user who is not an operator (on remove), and the root itself, which is never added or removed here.

Both changes are recorded in the security history of the affected account, and a change made on the web is also recorded on the root's account.

## Who gets the plain 404

The operator pages answer anyone who is not allowed in with the same "page not found" as a missing page. They never redirect to a sign-in page, so a visitor, a signed-out person and a regular user can't tell that the page exists. This holds for every route and every method, before any form is read. An operator who is not the root gets the same 404 on the root-only pages. With no root configured, nobody gets into them.

The pages that need federation answer the plain 404 for everyone while federation is off.

## Getting back in from the command line

The commands don't depend on the web or on a root. They work even if no one can sign in:

```bash
docker compose -f deploy/compose.yaml --env-file deploy/.env exec frunchy dotnet FrunchyBackend.dll operator-list
docker compose -f deploy/compose.yaml --env-file deploy/.env exec frunchy dotnet FrunchyBackend.dll operator-add <username>
docker compose -f deploy/compose.yaml --env-file deploy/.env exec frunchy dotnet FrunchyBackend.dll operator-remove <username>
```

`operator-list` prints the root first (`Root operator (from configuration): <name>`, or `none`), then each listed operator with who added them and when. `operator-add` and `operator-remove` refuse the root's username with exit code 4. The full list of exit codes is in [Operator commands](cli.md).

To make someone the root, change the setting and restart. The root can't be added with `operator-add`, because it isn't a table entry.

If you can't sign in at all, for example after losing your provider account, you need a user that can. Create an invite with `invite-create` and sign up a new account, then `operator-add` it. Or use `user-create` to make an account that you sign in to by claiming it with its sync key. See [Sign-up and invites](sign-up.md).

## A retired setting

`Frunchy:Operators` listed operators in configuration in an early version. It is retired: it is ignored and grants nothing. Use the root setting and the operators table.
