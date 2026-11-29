# Profiles

A person's profile is everything under `/u/<username>`: the dashboard, the Anime DNA page, the year pages, the progress tab, one-series pages and the compare page. Each profile has a visibility level. As the operator you choose the default for people who never chose, and each person can choose for themselves.

## The three levels

| Level | Who can see the profile |
|---|---|
| `public` | Everyone, signed in or not. |
| `members` | Anyone signed in to this instance. A signed-out visitor is sent to sign in and then back to the page. |
| `private` | Only the owner, and people who hold the owner's share link. |

Private is strict:

- **Operators get no exception.** The root operator and other operators see a private profile as they would any other visitor.
- **A private profile looks like a username that doesn't exist.** Everyone else gets exactly the same 404 page as for an unknown username, so the page doesn't confirm that the person has an account.

Charts and "Watched by N" counts are not part of a profile. They never name anyone, so they are unchanged by these levels. Comment authors link to their profile only for viewers who can see it.

## The instance default

`Frunchy:Profiles:DefaultVisibility` (environment variable `Frunchy__Profiles__DefaultVisibility`) sets what a profile is for people who never chose. The values are `public`, `members` and `private`, in any letter case. The default is `members`, and a blank value also means `members`. Any other value stops startup, and the error names the key.

There is no compose variable for it. To set it with compose, add the environment variable to the `frunchy` service in an override file. See [Docker Compose](../install/compose.md).

Changing the default changes the profiles of people who never chose. It never overrides a choice: once someone picks a level, their choice wins, whatever the default is later.

Choose the default by what your site is for. `members` suits an instance where people know each other, `private` one where nothing is visible until each person opts in, and `public` one that wants to be found. With federation, a person's effective level also decides whether they are discoverable on the fediverse. Only public profiles are. See [Federation on or off](federation.md).

## What people choose

On the account page, under visibility, each person sets their own level.

Each person also has one share link. It is shown once when they create it, like the sync key, and Frunchy keeps only a hash of it. Whoever opens the link can see the whole profile in that browser until the owner replaces the link or turns it off. Creating a new link replaces the old one, and replacing or turning off the link ends everyone's access at once, in every browser. The access is a cookie that names the person and the current link, so a stale one stops working.

Opening a share link is rate limited, 30 requests a minute per client address. An invalid link gets the plain 404 and sets no cookie.

Each change of level and each share-link change is recorded as a security event on the person's account, which they can see on their account page.

The share-link cookie is protected by the [data protection key](keys.md#the-data-protection-key). If you lose that key, browsers lose their share-link access until the link is opened again. The link itself keeps working.
