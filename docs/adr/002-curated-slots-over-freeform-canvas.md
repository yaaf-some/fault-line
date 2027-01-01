# ADR 002: curated fix slots instead of a freeform canvas

## Status

Accepted.

## Context

A canvas where the visitor draws any architecture looks ambitious. It also needs an editor,
behaviour for every pairing of parts, and it usually teaches nothing, because most drawings
have no interesting failure. It is close to unusable on a phone.

## Decision

Each scenario has a fixed topology and a handful of fixes that snap into it. Every fix has
a price and a stated downside.

## Consequences

- Every combination can be tested, so each scenario is known to be winnable and losable.
  The tests try them at the starting dial settings, on three seeds.
- The whole game works with thumbs and with a keyboard.
- Visitors cannot model their own system. That is out of scope for good.
