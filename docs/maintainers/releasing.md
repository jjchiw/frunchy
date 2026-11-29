# Releasing Frunchy and deploying the maintainers' instance

This page is for the maintainers of jjchiw/frunchy. It is not published on the documentation site. It covers how a
release is made and how its tag deploys the maintainers' own instance to Caravana. To deploy your own Frunchy on
Caravana (the parameters, the registry, federation, trusted addresses and the pitfalls), read
[Install on Caravana](../run/install/caravana.md).

## What the deploy job does

`release.yml` has a job `deploy`. It runs `bella run -- dotnet aspire deploy --non-interactive` on the tagged commit,
with GitHub's OIDC token exchanged for a short-lived Bella key, so no deploy secret is stored in GitHub. Every
parameter of the Caravana install page is read from Bella as a `Parameters__<name>` key. The secrets that matter most
(`data-protection-key`, `db-password`, the four `megafono-*` secrets) are kept in Bella and backed up there: Caravana's
backups do not include secrets.

### The image tag in CI

The pushed image is tagged with `Deploy:ImageTag` (env `Deploy__ImageTag`), through Aspire's `WithRemoteImageTag`. The
release workflow sets it to the version plus `-amd64` (`v0.1.0` pushes `frunchy:0.1.0-amd64`): the self-host `image`
job owns `frunchy:0.1.0` (multi-arch) in the same package and runs at the same time, so the deploy's image gets its
own tag. A local deploy has none and gets `local-<UTC timestamp>` (`local-20261019195636`): unique and traceable, and
never `latest`, which Aspire would otherwise use. Set `Deploy__ImageTag` yourself to deploy a chosen version; `latest`
is refused.

## Releasing (and deploying from a tag)


**Preferred: the button.** In GitHub, Actions > Release > Run workflow, branch `main`, and type the version in
`version` (`0.2.2`, no `v`; a pre-release such as `0.3.0-rc.1` works too). The workflow runs the tests on `main` as
it is; only when they pass does it gather the notes in `changelog.d/` into the changelog, commit that (the new
section and the deleted note files) as github-actions[bot] (`chore(release): 0.2.2`), tag that commit `v0.2.2` and
push both in one atomic push (refused, and nothing tagged, if `main` moved during the tests). Then the image, the
deploy and the GitHub Release run on the tagged commit. The tag therefore always contains its own changelog section
and red tests never leave a tag behind.
A tag that already exists is refused with the commands to delete it. Nothing is tagged locally.

**By hand: prepare, commit, then tag.** `.github/scripts/changelog.sh prepare 0.2.2`, commit it
(`chore(release): 0.2.2`), tag that commit (`v0.2.2`, annotated), then push `main` and the tag together with
`--atomic`. The workflow refuses a pushed tag whose commit doesn't hold its own `## 0.2.2` section, so every release
tag records its notes.

**Notes are files, and released notes are protected.** Nothing is written in `CHANGELOG.md` for a change: each
change adds one file in `changelog.d/` (see its README), and the release gathers them. CI runs three things on every
push:

- `.github/scripts/changelog.sh check`: every note file is well formed (a lowercase-dashes `.md` name, only
  `### Added|Changed|Fixed|Security|Upgrade` subsections of `- ` bullets, not empty), and `CHANGELOG.md` has no
  `## Unreleased` section. The error names the file and line.
- `.github/scripts/changelog.sh released`: each `## X.Y.Z` section must read exactly as in its tag. Releases from
  before this rule (0.1.0, 0.2.0) don't hold their section in their tag and aren't checked.
- `.github/scripts/changelog-test.sh`: tests for the script itself, in a temporary tree.

`changelog.sh unreleased` prints what the next release would say.

Either way `release.yml` runs the tests, then the job `deploy`, which runs `bella run -- dotnet aspire deploy
--non-interactive` with GitHub's OIDC token exchanged for a short-lived Bella key. No deploy secret is stored in
GitHub; every parameter of the Caravana install page is read from Bella. The multi-arch `image` job still runs beside it for self-hosters.

One-time setup, done by the owner:

1. **Bella Baxter**, project `frunchy`, environment `production`: every parameter as a `Parameters__<name>` key
   (`Parameters__caravana-url`, `Parameters__caravana-token`, `Parameters__registry-endpoint` = `ghcr.io`,
   `Parameters__registry-repository` = `jjchiw`, and the rest of the parameters in the install page). Then Identity > Add trust domain >
   GitHub template:
   - issuer `https://token.actions.githubusercontent.com`, role Consumer, TTL 15, audiences empty;
   - claim rules: `repository_id` Equals the numeric id (`gh api repos/jjchiw/frunchy --jq .id`) AND `environment`
     Equals `production`.
2. **GitHub repository variables** (variables, not secrets: a job-level `if:` can't see environment ones):
   `BELLA_BAXTER_TENANT` (the tenant slug; the local `.bella` file names the org `code4fun-17d1c3`),
   `BELLA_BAXTER_PROJECT` = `frunchy`, `BELLA_BAXTER_ENV` = `production`. The deploy job is skipped while
   `BELLA_BAXTER_PROJECT` is empty.
3. **GitHub environment** `production` > Deployment branches and tags > Selected > two rules: the tag rule `v*` (a
   pushed tag) **and the branch rule `main` (Run workflow)**. GitHub checks the rule against the ref the run is on,
   and a Run workflow run is on `main`, so with only the tag rule the `deploy` job is refused ("not allowed to deploy
   to production due to environment protection rules") and the release stops there, after the tag was pushed. With the
   trust domain's `environment` rule, only a run of this workflow on a rule-matching ref can read the secrets. Bella's
   claim `environment = production` is the environment's name, so the trust domain doesn't change. If `main` is a
   protected branch, github-actions[bot] must be allowed to push to it (or the bot's changelog commit is refused and
   the run fails before anything is tagged).
4. **GHCR**: after the first push, make the `frunchy` package public, or add ghcr.io credentials (a `read:packages`
   token) in Caravana > Settings > Registries (the rollout otherwise dies at its 10-minute deadline). The workflow
   pushes with `GITHUB_TOKEN`; the first push creates the package under the repository, so check its "Manage Actions
   access" if a later push is refused.
5. Also "Before the first deploy" in [Install on Caravana](../run/install/caravana.md) (project and environment in Caravana, backup destination, Umbral).

The order of the jobs:
1. `changelog` first. It decides the version and the tag and hands them to every later job as outputs (`version`,
   `tag`, `prerelease`; no job reads `GITHUB_REF_NAME`, which is `main` on a dispatch). A release gathers
   `changelog.d/*.md` into `## X.Y.Z - <date>` in `CHANGELOG.md` (one subsection per kind) and fails the run when
   there are no notes in `changelog.d`, so nothing builds or deploys without notes. On a dispatch it also commits
   that (the section and the deleted files) to `main`, tags the commit and pushes both.
2. `test` (the same tests as every push, on the tagged commit), then `image` (self-host) and `deploy` (Caravana),
   each checking out the tag.
3. `release` last: the GitHub Release (the version's section plus GitHub's commit list). On a tag push it also
   commits the changed `CHANGELOG.md` to `main` as github-actions[bot], only if `main` is still the tagged commit;
   otherwise a warning tells you to run `.github/scripts/changelog.sh prepare X.Y.Z` on `main`. It runs only when the
   deploy succeeded or was skipped, so a failed rollout leaves the tag without a release.

If a run fails after the tag was pushed (the image or a failed rollout; red tests stop a button run before tagging),
the changelog commit and the tag already exist. Re-run the failed jobs of that run (the tag and notes are kept), or delete the tag and run the workflow again
with the same version (the version's section is reused, it is not made twice).

The notes are written by hand (the same script as Umbral and Caravana): every branch that changes something for
whoever runs Frunchy adds one file in `changelog.d/`, in the same branch (`changelog.d/027-seasons.md`; the branch
or feature name is a good file name); nobody edits `CHANGELOG.md` or a released section. **The old trap is gone**:
notes used to sit under a shared `## Unreleased` heading, which a release renamed, so a branch started before a
release and merged after it could have git put its bullets inside the released section. Now no two changes edit the
same lines, and `CHANGELOG.md` has no heading for a stale branch to land under. A branch that still carries the
old `## Unreleased` section (started before this rule) fails `changelog.sh check` in CI with what to do: move its
bullets into a new `changelog.d/<name>.md` and delete the section. Nothing needs checking by hand before a release.

- The tests gate the deploy: a red test run means no deploy (and no self-host image).
- A pre-release (`0.2.0-rc.1`, by the button or by tag) builds the self-host image but does not deploy; the button
  tags `main`'s current commit for it and leaves the changelog alone.
- Re-running the jobs of a run redeploys the same tag (`aspire deploy` is idempotent).
- A tag pushed by the workflow doesn't start another run (GitHub doesn't trigger workflows from `GITHUB_TOKEN`
  pushes), so the button never releases twice.

---

## History: before `aspire deploy`

Until feature 018 the plan was Umbral's way (shared by the Umbral session and the caravana session on 2026-10-19): a
hand-written `deploy/caravana-app.json` (frunchy plus a Postgres service, filled by jq in CI) deployed by
`Cosmic-Chimps/caravana-action` with the image digest, the Caravana settings read from Bella through GitHub OIDC.
Caravana's `PublishToCaravana` (`CosmicChimps.Aspire.Hosting.Caravana`) replaced the file and the action; the
Bella keyless setup, the GHCR visibility pitfall, the trusted proxy `10.99.0.1` and the data protection keys in
Postgres (feature 016) carried over into [Install on Caravana](../run/install/caravana.md). Umbral's `release.yml` and `deploy/caravana-app.json`
(https://github.com/Cosmic-Chimps/umbral) and this file's git history keep the details.
