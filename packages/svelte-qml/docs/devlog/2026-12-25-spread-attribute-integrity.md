# Spread-attribute integrity (bits mount safety)

**Date:** 2026-12-25  
**ADR:** [0002-spread-attribute-integrity.md](../adr/0002-spread-attribute-integrity.md)  
**Plan:** [spread-attribute-integrity.md](../plans/spread-attribute-integrity.md)

## What shipped

Compound `Dialog.Trigger` spreads included `type: 'button'`. The QML renderer forwarded that to `QQuickRectangle`, which threw and prevented the Bits tab from mounting. Web was unaffected.

We locked a Layer 0 rule: **store any attribute; only assign to QML items through known paths.** Passthrough is limited to layout keys (`x`, `y`, `width`, `height`, `objectName`, `anchors.*`, `image` `src`).

`src/bits/spread-contract.js` centralizes trigger spread shapes so Node tests apply the same prop bags components use. Gates:

- `test/bits-spread-contract.test.mjs`, `test/renderer-qml-passthrough.test.mjs`
- `just test-qml-mounts` (full demo matrix + App shell tab tour)
- `just local-selftest` (Counter + Bits landmark)

Optional: `qml6 main.qml -- --warn-stored-attrs` for spread debugging.

## Docs entry point

[`docs/testing.md`](../testing.md) is the operator guide; ADR 0002 is the decision record.

## Next (not part of this ship)

- Port `QML_PASSTHROUGH_ATTRS` when `svelte-qml-rs` hosts the renderer.
- Add spread builders when new bits compounds adopt `{...props}` (e.g. toast triggers).