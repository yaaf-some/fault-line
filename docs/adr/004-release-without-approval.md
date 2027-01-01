# ADR 004: release with no approval step

## Status

Accepted.

## Context

One person owns this project and agents write the code. A design with an approval tap,
imported branch rules and extra accounts was considered. It would have made some rules
enforceable, and it put setup and waiting on the owner for every protected change.

## Decision

A pull request that passes the checks is merged and released by the pipeline. The release
checks again, tests the live site and rolls back on failure. There is no approval step and
there are no branch protection rules.

## Consequences

- Day-to-day work never waits on the owner.
- The checks are not a lock: whoever can write to the repository can go round them or
  change them. [How a change reaches the site](../releases.md) lists the gaps.
- If the project gains contributors or anything worth protecting, add branch protection
  and required checks first.
