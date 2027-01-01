# Vendored formula-core v1

This directory is a verbatim copy of the frozen formula core from:

- repo: `~/turtle/os/trellis-node`
- commit: `fb215cca5b568ac8d2b379c4f071b0f99ec3d1b0`
- source: `src/formula/` (minus `adapters/`, which this prototype does not use)
- decision: ADR 0059 — frozen formula-core dialect + dialect adapters
- license: AGPL-3.0-or-later (inherits `trellis`)

Do not edit files here. The prototype treats the frozen core as immutable and adds
motion builtins in `src/motion/` through a separate versioned registry.

Refresh with:

```bash
bun scripts/sync-formula-core.mjs
```
