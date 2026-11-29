# Design notes

The repository holds the documents the code was designed from. They are written for people working on Frunchy, not for operators, but they answer the "why" and give the exact details that these pages leave out. The links go to the files on GitHub.

- [docs/fediverse.md](../../fediverse.md): the federation design and the contract between Frunchy and Megáfono, including what each side promises the other.
- [SCHEMA.md](../../../SCHEMA.md): every table in the database, what is personal, what is shared and what is derived. Read it before you query the database by hand.
- [specs/](../../../specs/): one folder per feature, with its specification, plan, tasks and contracts. The contracts describe the exact behaviour of routes and commands.
- [specs/001-crunchyroll-history-import/contracts/import-api.md](../../../specs/001-crunchyroll-history-import/contracts/import-api.md): the API the browser extension uses to send a watch history, with its errors and limits.
- [PRODUCT.md](../../../PRODUCT.md): what Frunchy is for and who it is for.
- [.specify/memory/constitution.md](../../../.specify/memory/constitution.md): the principles the project keeps, such as treating the watch history as the core asset and keeping the code simple.
- [docs/maintainers/releasing.md](../../maintainers/releasing.md): how the maintainers make a release and deploy their own instance. It is for maintainers and isn't part of running your own Frunchy.
