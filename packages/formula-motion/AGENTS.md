# formula-motion

Canonical in-repo source for the Horizon formula-motion prototype. Agent guide:

- `src/formula-core/` is vendored frozen Trellis formula-core — never edit it; refresh with `bun run sync:formula-core`.
- Host extensions live in `src/motion/` as versioned additive registries.
- Keep evaluator semantics pinned to formula-core; add parity tests when touching `evaluate.ts`.
- Work on `main`; entry points: `just install`, `just run` (builds `dist/` and serves on port 4173).
- Gates: `just test`, `just typecheck`, `just bench`.
- The Horizon stage consumes `../src/vendor/formula-motion.js`; regenerate it with
  `node ../scripts/sync-formula-motion.mjs` from `svelte-qml/` after committing
  changes here.
