# How a change reaches the site

1. A pull request into `main` runs lint, type checks, unit tests, a build, and browser tests
   of the built files on a phone and a desktop screen.
2. If every check passes, the pipeline squash-merges it. Nobody taps anything.
3. The release runs the same checks again on `main`, publishes the files to the `gh-pages`
   branch, waits for the site to serve the new commit, and runs the browser tests against
   the live site.
4. If the live test fails, the previous version is put back and an issue is opened.
