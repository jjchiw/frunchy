### Changed

- The AppHost and the Caravana deploy now use Aspire 17.0.0 (it was 13.6.4). This fixes two security advisories
  (GHSA-f7vh-h5g3-7jrh and GHSA-4g86-54fm-h9h8) in the Aspire packages. The graphs and the deployed services are
  the same.

### Upgrade

- Developers: run `dotnet tool restore` once to get the Aspire 17.0.0 CLI pinned in `.config/dotnet-tools.json`
  (the globally installed `aspire` should be 17 too). The AppHost's user secrets are read as before; nothing else
  changes for `aspire run`.
