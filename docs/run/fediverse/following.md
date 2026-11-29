# Following other Frunchy instances

Frunchy instances can share episode discussions. An operator on `frunchy.example.com` types `otherfrunchy.example.com` on `/review/follows`, and every series watched on your site follows the same series there. Threads from the other instance then show on your episode pages as "Also discussed on otherfrunchy.example.com", with a link.

This is a tool for operators. Only an operator sets it up, only toward other Frunchy instances, and nobody reads a feed or timeline from it. It works only with federation on. With federation off, the page and its routes answer the plain 404, as for anyone who isn't an operator.

Nothing about anyone's watch history is sent. The follows are series accounts following series accounts. An instance follow shows the other instance which series are watched on yours, and that someone watches them, and nothing else.

## Following

Open `/account` as an operator and choose **Follow other Frunchy instances**. It opens `/review/follows`. Type one thing in **Server or series account** and press **Follow**. Frunchy reads what you typed by its shape:

| You type | What happens |
|---|---|
| A server name, such as `otherfrunchy.example.com` | An **instance follow**. Your series with a watched episode of known length each follow the same series on that server. |
| A handle, such as `@frieren@otherfrunchy.example.com`, or the series account's `https://` address | A follow of **that one series**. |

"The same series" is found by its Crunchyroll series id, never by its title. Every Frunchy names its series accounts after that id, so your `series-GG5H5XQX4` follows `https://otherfrunchy.example.com/ap/actors/series-GG5H5XQX4`.

### The checks, in order

Each check that fails stops the follow with a message and writes nothing.

For a handle or an address:

1. **Shape.** Is it a server name, a handle or an address? If not, Frunchy says it isn't a server name, a handle or a series account address.
2. **Megáfono's lookup.** Megáfono looks the account up on the other server. If the account isn't found, the server can't be reached, or your site blocks that server, you get a message to that effect. The account must also be a series account of a Frunchy: a Group named `series-` followed by an id, otherwise "that account isn't a Frunchy series".
3. **Not your own domain.** You can't follow yourself.
4. **The server is a Frunchy.** See below.
5. **Your catalog has the series.** If no episode of that series has reached your site, there is nothing to follow it with.

For a server name, the checks are shape, not your own domain, and the server is a Frunchy. It doesn't look up an account. Your site then follows every series it has with a watched episode of known length.

### Only Frunchy

Frunchy asks the other server's NodeInfo (`/.well-known/nodeinfo`) what software it runs, and refuses anything that doesn't say `frunchy`. Megáfono advertises that name when it is set up with `Megafono__Software__Name=frunchy`. The compose file and the Caravana deploy set it. If you wrote your own compose file, set it yourself, or other Frunchy instances won't recognise yours.

This is the one request Frunchy makes to a server a person typed, so it is restricted: https on port 443 only, no redirects, 5 seconds, at most 256 KB of answer, the schema link on the same host only, and no connection to loopback, private, link-local, shared (CGNAT), multicast, unspecified or unique-local addresses.

For local testing against a fediverse on your own machine, `Frunchy:Federation:AllowPrivateAddresses` lifts the address rule. **Frunchy refuses to start with it on in Production**, with `Frunchy:Federation:AllowPrivateAddresses must not be true in Production`. A real deployment can't use it.

## What the page shows

`/review/follows` lists the **Instances followed** (each with how many series follow there) and the **Series followed**, the 500 newest, each with its state and where the follow came from. Each row has **Stop following**.

| State shown | Meaning |
|---|---|
| Queued | Frunchy hasn't sent the request yet. |
| Waiting for an answer | The request is out. |
| Following | The other side accepted. |
| Refused | The other side said no. |
| Ended by them | They ended the follow. |
| Not on that instance | Their site doesn't have that series. |
| Failed | A permanent error, with the last answer shown. |
| Unfollowed here | An operator stopped this one series while its instance follow stays. |

A series row says whether it was **Chosen by an operator** or is **From an instance follow**. `fediverse-status` counts the follows by state and lists each followed instance. See [Operator commands](../operate/cli.md#fediverse-status).

## The hourly sweep

An instance follow covers the series you have watched now and the ones that appear later. About once an hour, the app adds the series that were watched since and asks again after 7 days for those the other instance didn't have (**Not on that instance**).

- Stopping an instance follow keeps the series follows an operator typed by hand.
- Stopping one series while its instance follow stays keeps the row as **Unfollowed here**, so the sweep doesn't follow it again. Typing the series by hand follows it again.
- Follow requests and stop requests go through the queue, like everything else Frunchy sends. See [How federation works](how-it-works.md#the-outbox).

Adding, and stopping, are recorded in your security history, with the server (or the series and the server) in the detail.

## What your episode pages show

With a follow in place, the other instance's posts about an episode become threads on yours. A post counts as a thread only when it comes from the account of a series you follow, it isn't a reply, and it is public or unlisted.

- The episode page lists the live threads of its episode, and of its series, as "Also discussed on `<server>`". A link shows only when it is an `https` address on that thread's own server.
- Which episode a thread belongs to: the episode id it names when your catalog has that episode of that series. Otherwise, an episode of yours with the same number in the same season, or a season matched as the same one (a dub's original).
- A reply in their thread is stored and shown, as text, with a mark `via <server>`, if Megáfono passes it on. For that, Megáfono has to announce the replies its series accounts receive. As of writing it doesn't, so their replies don't reach you yet, while Frunchy is ready to show them when they do.
- Your users can't reply into the other instance's thread. They comment on your own episode page, and the other instance can follow yours the same way. Each instance moderates its own, and operators can hide a remote comment on your site.

Your threads carry the series and episode ids, which is how the other Frunchy matches them to its episodes. Nothing else about them is sent.
