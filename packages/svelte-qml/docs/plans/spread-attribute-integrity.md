# Spread-attribute integrity (implementation plan)

**Status:** Shipped 2026-12-25  
**ADR:** [0002-spread-attribute-integrity.md](../adr/0002-spread-attribute-integrity.md)  
**Operator guide:** [testing.md](../testing.md)  
**Devlog:** [2026-12-25-spread-attribute-integrity.md](../devlog/2026-12-25-spread-attribute-integrity.md)

## Problem

DOM-shaped spreads on QML primitives can throw at mount time. Counter-only `just selftest` and Web e2e do not cover QML mount failures.

## Scoped phases

### Phase 1 — done

| Item | Done when |
| ---- | --------- |
| `src/renderer-qml-passthrough.js` + `setAttribute` uses allowlist | Unknown attrs stored only; layout `x`/`width`/`objectName` still work |
| `src/bits/spread-contract.js`; triggers use it | One source for dialog/dropdown/popover/tooltip trigger spreads |
| `test/bits-spread-contract.test.mjs` | `just test` applies all contract spreads on QML mock renderer |
| `test/qml/tst_demo_mounts.qml` + `just test-qml-mounts` | Offscreen QML mount matrix |
| ADR 0002 + this plan | Linked from `docs/adr/README.md` |

### Phase 2 — done

- Per-demo mounts: Bits, Tasks, Primitives.
- `main.qml --selftest`: Counter increments + Bits tab landmark.
- `--warn-stored-attrs` for store-only `setAttribute` keys.
- AC: `test:qml-mounts` on `sqml-parity-dropdown` summary.

### Phase 3 — done

- Full shell: `MountAppShell` clicks every `App.svelte` tab and checks a landmark per tab.
- Isolated mounts: Counter, Flex, Stopwatch, FX (`EffectsGrid`), plus Phase 2 demos.
- `QML_PASSTHROUGH_ATTRS` exported from `renderer-qml-passthrough.js` (native host can import the same table).
- JSDoc `@typedef` on spread-contract context shapes.

### Later (not scheduled)

- Port allowlist to `svelte-qml-rs` when it hosts the custom renderer.
- Register new toast/menu spreads in `spread-contract.js` when they use `{#snippet child({ props })}`.

## Commands

```bash
just test                  # Node unit tests (includes spread contract)
just test-qml-mounts       # Full mount matrix under QV4 offscreen (needs qmltestrunner)
just local-selftest        # Counter increments + Bits tab landmark
qml6 main.qml -- --warn-stored-attrs   # optional spread debugging
```

## Test contract for new bits spreads

When adding `{#snippet child({ props })}` or new keys in `mergeProps` outputs:

1. Add or extend a builder in `spread-contract.js`.
2. Register in `TRIGGER_SPREAD_BUILDERS` so `bits-spread-contract.test.mjs` applies it on the QML renderer mock.
3. If the showcase demo gains a new compound component, ensure `just test-qml-mounts` still passes (extend landmarks or `MountAppShell` row).