# Watch updates and weekly recaps

With federation on, a person can let their Frunchy account post about what they watch. There are two posts, and each is a separate switch that the person sets for themselves. Nothing is posted unless someone switches it on.

| | Watch updates | Weekly recaps |
|---|---|---|
| What it posts | The series and episode numbers a person finished recently, with links to Frunchy. | The figures of a completed week: episodes, time watched, series, days watched and most watched series. |
| How often | At most one post per UTC day. | At most one post per completed UTC week. |
| Where | The switch in the **Watch updates** section of `/account`. | The switch in the **Weekly recap posts** section of `/account`, right after it. |

You, as the operator, don't set these. They appear on a person's `/account` page only when federation is on and their username can federate. Both are off by default, and they are independent: someone can have a quiet weekly recap without daily posts, or the reverse.

## The rules for both

- **Public profiles only.** A post goes out only while the person's effective profile visibility is Public. That is their own choice, or the instance default when they never chose. Someone with a Members or Private profile sees a note on `/account` that nothing is posted until they make the profile public.
- **Unlisted.** Posts are published as unlisted notes. They reach every follower's home timeline and stay out of public timelines.
- **Only what is new.** The first post covers only what happened after the person switched it on. Nothing from before is ever posted.
- **Never an empty post.** If the window has no fully watched episode of known length, no post is made.
- **English.** The text is in English whatever language the person uses on Frunchy, with links to the series and episode pages on your domain. It carries no episode title, thumbnail or content warning. Titles are escaped.
- **An import never fails because of them.** The post is queued as part of processing an import, inside a step whose failure is logged and undone alone. The import still completes.
- **The posts are checked twice.** The conditions are tested when the post is queued, and again just before it is sent. If the person has turned it off or left Public in between, the post is skipped.
- **A post doesn't change once sent.** The text is built once, at the first attempt, and every retry sends that same text. That keeps Megáfono from refusing a retry as a different body for the same key.

## Watch updates

A post such as:

> Watched 3 episodes of Frieren (5, 6, 7) and 1 episode of The Apothecary Diaries (12).

- The window is what a person finished since the previous post, but never more than the last 48 hours, and never before they switched updates on.
- It lists at most 5 series, then "and N more series". It lists at most 6 episode numbers for each series, then an ellipsis.
- A dub and its original count as one series.
- A sync of 300 episodes makes one post, not 300.
- Its link goes to the person's dashboard on your site.

## Weekly recaps

A post such as:

> My week on Frunchy (Nov 2 – Nov 8, 2026): 14 episodes, 5 h 20 min, 4 series (2 new, 2 continued). Watched on 5 of 7 days.
>
> Most watched: Frieren (6), The Apothecary Diaries (4) and Dandadan (2).

- The week is Monday 00:00 to the next Monday 00:00 UTC, and the post covers the last week that has completed.
- The person must have switched recaps on **before the week began**. The first recap is for the first full week after switching on.
- There is no catch-up. A week that nobody synced in during the week after it is never posted, and a later sync or a `user-rebuild` never posts the same week twice.
- The figures are the same as the recap card on the person's dashboard.

## Turning them off, and leaving Public

When a person turns watch updates off, or makes their profile anything but Public, Frunchy deletes the watch updates it already posted. The same two actions delete the recaps, with one difference: turning recaps off deletes only recaps, turning watch updates off deletes only watch updates, and leaving Public removes both.

A deletion is a request to Megáfono for each post. A post that is already gone counts as done. Copies that other servers already fetched may stay there. Turning a switch back on posts new items only. Changing the instance default visibility deletes nothing, but the check before sending stops new posts for people whose effective visibility is no longer Public.

If you turn federation off, nothing is posted or deleted any more, and the sections disappear from `/account`.

## Seeing what happened

The posts go through the same queue as everything else, so [`fediverse-status`](../operate/cli.md#fediverse-status) counts them under the kinds `post_watch_update` and `post_recap`, and their deletions under `delete_watch_updates` and `delete_recaps`. See [How federation works](how-it-works.md#the-outbox) for how the queue retries and when it gives up.
