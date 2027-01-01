# How a change reaches the site

1. A pull request into `main` runs lint, type checks, unit tests, a build with a weight
   budget, and browser tests of the built files on a phone and a desktop screen. The
   screenshots are committed to the `shots` branch.
2. If every check passes, the pipeline squash-merges the pull request, refusing if the
   branch moved after it was checked. A draft, or a pull request from a fork, is checked
   but not merged.
3. The release runs the same checks again on `main`, publishes the files to the `gh-pages`
   branch, waits for the site to serve the new commit, and runs the browser tests against
   the live site.
4. If the live test fails, the previous version is put back, the pipeline waits until the
   site serves it, and an issue is opened. If the site never serves it, the issue says so.

The workflows are [ci.yml](../.github/workflows/ci.yml),
[verify.yml](../.github/workflows/verify.yml) and
[release.yml](../.github/workflows/release.yml).

## What has been tried on GitHub

| Case                              | Result                                       |
| --------------------------------- | -------------------------------------------- |
| A passing pull request            | Merged and released by the pipeline (#1)     |
| A pull request that breaks a test | Not merged, nothing published (#2)           |
| A rollback drill (#4)             | Previous version restored, issue opened (#5) |

## Rehearsing a rollback

Run the `release` workflow from the Actions tab with "Rollback drill" ticked, or put
`[drill rollback]` in the title of a pull request. The live test fails on purpose, the
previous version comes back, and the issue it opens is closed again.

## What this does not protect against

The checks are the normal path, not a lock.

- The branches have no protection rules, so anyone with write access, including an agent,
  can merge without them or push `gh-pages` by hand.
- A pull request can change the checks it is judged by.
- The live test sees what its tests look at. A fault outside them stays up until someone
  notices.

This is a deliberate trade for a project with one owner. See
[ADR 004](adr/004-release-without-approval.md).
