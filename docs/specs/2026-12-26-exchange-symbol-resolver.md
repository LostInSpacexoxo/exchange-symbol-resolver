# Exchange symbol resolver v0.1.0

## Goal

Provide a keyless, read-only Node 20+ ESM library and CLI for comparing spot
and perpetual instruments and preparing rounded order specifications across
the ten requested exchanges.

## Decisions

- Use each Siebly SDK's public REST client for instrument catalogs. Normalize
  XBT to BTC while preserving native IDs. Keep venue-specific limits optional.
- Represent trading values as decimal strings and use decimal.js for calculations.
  Distinguish base-denominated contracts from inverse quote face values.
- Share resolution between the CLI, matrix, rounding and sorted JSON/TS exports.
  Cache catalogs in memory with optional disk persistence and configurable TTL.
  Report failures per venue without losing successful results.

## Acceptance criteria

All ten venues support base and pair queries with market and venue selection.
Results expose available trading rules and support deterministic price and
quantity rounding, contract conversion and limit checks. Snapshots can be
consumed from JSON or TypeScript. The published package contains the ESM
library, declarations and executable CLI, without credentials or install hooks.

## Test plan

Exercise real clients against local HTTP fixtures for all venues, including
aliases, filters, partial failures, caching, rounding, validation and exports.
Run typecheck, build, Prettier, offline tests and an isolated tarball install.
Check exit code 2 for the disabled live smoke test. Live requests require
explicit opt-in and are excluded from this run by the production restriction.
