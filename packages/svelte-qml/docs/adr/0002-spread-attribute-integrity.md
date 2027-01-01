# ADR-0002: Spread-attribute integrity (QML renderer)

- **Status:** Accepted
- **Date:** 2026-12-25
- **Scope:** `svelte-qml` Layer 0 (`renderer.js`), Layer 2 (`bits`), test harness
- **Related:** [phase-1b-bits-foundation.md](../plans/phase-1b-bits-foundation.md) (spread parity), [0001](0001-layered-architecture-and-primitive-contract.md)

## Context

`bits-ui`-style compound components spread merged prop objects onto `<button>` and `<box>` (`{...props}`). On Web, those keys are DOM attributes. On QML, primitives map to `QQuickRectangle` / `Item` types with a **different** property namespace.

**Incident (2026-12-25):** `Dialog.Trigger` spread `type: 'button'`. `setAttribute` forwarded `type` to the QML item via `assign()`, which threw `Cannot assign to non-existent property "type"` and **aborted mount of the entire Bits tab**. Unit tests passed: `just selftest` only exercises Counter, and spread-parity did not yet include `type`.

**Invariant we want:**

> `setAttribute` may **store** any name on `element.attributes` (for Tailwind `data-*`, a11y, tests). It may **mutate `element.item`** only through explicit, reviewed mappings.

Tailwind and layout code also call `assign()` from `tw.js` for known QML keys; that path stays separate.

## Decision

1. **QML `setAttribute` passthrough allowlist**  
   After handling `class`, `style`, `id`, `tabindex`, `data-*`, a11y, `disabled`, tag-specific input/icon/svg/path rules, and HTML-only ignores (`type` on `<button>`), **do not** call `assign()` unless the attribute is on the passthrough allowlist (layout geometry, `objectName`, `anchors.*`, etc.).

2. **Bits spread contract module**  
   Single source for trigger spread shapes in `src/bits/spread-contract.js`. Trigger components import builders from there so tests can apply the same prop bags without duplicating keys.

3. **Automated gates** (see [testing.md](../testing.md))
   - **Node:** `test/bits-spread-contract.test.mjs`, `test/spread-parity.test.mjs`, `test/renderer-qml-passthrough.test.mjs`
   - **QV4:** `test/qml/tst_demo_mounts.qml` via `just test-qml-mounts` (isolated demos + `App.svelte` tab tour)
   - **Headless:** `just local-selftest` (`main.qml --selftest`: Counter + Bits tab)

4. **Phase 1b spread-parity** remains the cross-renderer checklist; QML-specific mount tests catch integration throws Web cannot see.
5. **`QML_PASSTHROUGH_ATTRS`** in `renderer-qml-passthrough.js` is the portable allowlist slice for a future native host.
6. **Debug:** `qml6 main.qml -- --warn-stored-attrs` logs store-only attribute keys.

## Alternatives considered

| Alternative | Why not primary |
| ----------- | ---------------- |
| Try/catch around every `assign()` | Hides bugs; mount can succeed with half-applied state |
| Strip HTML keys in `bits` per platform | Violates zero `if (isQml)` in component code |
| Only document + manual Bits tab | Already failed once under compound Dialog work |

## TypeScript and Rust (explicit non-goals for this wedge)

**TypeScript** helps **inside** the repo (`.svelte.ts` state, build scripts, typed allowlist sets) but does **not** prove that an arbitrary bits-ui spread key is safe on a `QQuickRectangle`. Spreads are runtime objects; unless we model a dedicated `DomSpreadProps` vs `QmlStoredProps` split and enforce it at every `{...props}` site, tsc will not catch the `type` class of bug. Typed `spread-contract.js` exports + tests are the practical integrity layer.

**Rust** (`svelte-qml-rs`, Taffy layout) pays off for layout hot paths and a future native host, not for this renderer boundary. Fixing spread parity still requires a **schema for attribute handling** in whatever hosts Svelte (JS today). Rewriting `setAttribute` in Rust without that schema moves the bug, not removes it.

## Consequences

- New DOM-only spread keys from upstream bits-ui may require either an allowlist ignore entry or an explicit QML mapping.
- Unknown attributes are silently not assigned to QML items; if something relied on accidental passthrough, it will stop (preferred to mount throws).
- Use `--warn-stored-attrs` when debugging new spreads.

## Implementation

Shipped 2026-12-25. Plan: [spread-attribute-integrity.md](../plans/spread-attribute-integrity.md). Narrative: [devlog 2026-12-25](../devlog/2026-12-25-spread-attribute-integrity.md).