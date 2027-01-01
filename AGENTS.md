# Working on Faultline

## How a change lands

1. Branch from `main`, commit, open a pull request into `main`.
2. Run `npm run check` before opening it.
3. The pipeline runs every check, then merges and releases it. Nothing waits for the owner.
4. A draft is checked but not merged until it is marked ready.
5. A change under `.github/workflows/` cannot be merged by the pipeline's token. Merge it
   yourself once every check is green.

## Rules

- Never ask for, print or store a key, token or password.
- Do not add a dependency without saying why in the pull request.
- A change to behaviour comes with a test that fails without it.
- A mistake that happens twice becomes a lint rule or a test whose message says how to fix it.
- Never weaken a test or a check to get a change through.
- The repository is public. Commit nothing private.
