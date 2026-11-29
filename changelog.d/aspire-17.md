### Changed

- The AppHost and the Caravana deploy now use Aspire 17.0.0 (it was 13.6.4). This fixes two security advisories
  (GHSA-f7vh-h5g3-7jrh and GHSA-4g86-54fm-h9h8) in the Aspire packages. The graphs and the deployed services are
  the same.

### Security

- The Caravana deploy's Postgres moves from `postgres:18.3` to `postgres:18.6` (Aspire 17's default image; a minor
  update, the data volume is used as it is). The 18.3 image is no longer rebuilt and carried fixable critical
  findings (glibc, GnuTLS, Perl). The Frunchy image is rebuilt on the current `aspnet:10.0` base, which has the
  fixed glibc.

### Upgrade

- Developers: run `dotnet tool restore` once to get the Aspire 17.0.0 CLI pinned in `.config/dotnet-tools.json`
  (the globally installed `aspire` should be 17 too). The AppHost's user secrets are read as before; nothing else
  changes for `aspire run`.
