# ADR 003: a shared run lives in the address, and there is no backend

## Status

Accepted.

## Context

A run worth talking about should be sendable. Storing runs would need a server, a
database, and care for whatever visitors put in it, on a site that is otherwise static.

## Decision

The scenario, seed, progress and actions are encoded after the `#` of the address. That
part is not sent to the host. Anything that does not parse as a valid run is refused.

## Consequences

- Nothing to run, pay for or leak. The site is static files.
- Links grow with the number of actions. A run stops at ten minutes, and one with more
  than 300 actions cannot be shared.
- A link depends on the engine version (see ADR 001).
