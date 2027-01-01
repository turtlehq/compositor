# 21. Split SKU: compositor host vs publishable `@turtle/svelte-qml`

- Status: Accepted
- Date: 2026-12-31
- Deciders: Trent (Turtle Labs)
- Issues: TRL-31 (epic), TRL-32, TRL-33, TRL-34, TRL-35
- Depends on: [ADR-0002](./0002-compositor-host.md) (host/engine boundary)
- Related: [ADR-0012](./0012-shared-layout-core-and-pane-vantage.md), [ADR-0015](./0015-turtleos-apps-ontology-and-projections.md) through [0017](./0017-app-command-surface-permissions-trust.md), plan [svelte-qml-positioning-and-sku.md](../plans/svelte-qml-positioning-and-sku.md), [product-direction.md](../../packages/svelte-qml/docs/plans/product-direction.md)

## Context

`@turtle/svelte-qml` is a Svelte 5 cross-platform runtime (Qt/QML + Web DOM) with bits, `src/ui`, and dual-target parity gates. Horizon Stage (`apps/compositor/`) dogfoods it as the TurtleOS compositor reference shell. The layout engine (`@turtle.tech/compositor`) and formula motion ship as separate workspace packages.

The monorepo can be read as either:

1. A **compositor-first** stack (ADR-0002): published layout stays graph-agnostic; the host owns workspaces and projections.
2. A **framework-first** stack: Svelte apps on Qt and web, comparable in shape to [gpuix-svelte](https://gpuix-svelte.stanislav.garden/overview.html) (custom renderer + DOM twin + scaffold).

Today the runtime is `private: true` and depends on `@turtle/compositor-app` for Horizon-only devtools wiring (`#horizon-formula-devtools`). That coupling blocks a clean npm surface and blurs which APIs are stable for third-party apps versus Horizon-only stage contracts (`Stage.svelte`, pane chrome, workspace pager).

Competing narratives create roadmap risk: framework-first work pulls toward Tauri-shaped gaps (packaging, generic IPC, arbitrary npm apps) before TurtleOS app trust (ADR-0017) and projections are stable. Compositor-only work hides the runtime from design partners who want Svelte+Qt without adopting the full shell.

## Decision

Adopt a **split SKU** with **compositor-first engineering sequencing**.

### 1. Three publishable surfaces (roles, not one pitch)

| SKU | Artifact | Audience | Stable API boundary |
| --- | --- | --- | --- |
| **Runtime** | `@turtle/svelte-qml` | App authors, agents, layer-0 UI | `platform`, renderers, `bits`, `ui`, build entry; **not** Horizon Stage modules |
| **Layout SDK** | `@turtle.tech/compositor` (+ horizon-layout patterns in host) | Shell embedders, Horizon | Rect solver, flat layout core (ADR-0012); graph-agnostic |
| **Reference host** | `apps/compositor` (Horizon) | TurtleOS dogfood, demos, contracts | Stage commands, projections, workspace/pin; consumes runtime + layout |

Horizon remains the flagship demo. It must become a **consumer** of the runtime package, not a dependency of it.

### 2. Lead narratives by audience

| Audience | Lead story |
| --- | --- |
| TurtleOS, investors, shell depth | Horizon + compositor host + layout engine (ADR-0002 spine) |
| External Svelte + Qt + web developers | Layer-0 runtime, bits/ui, counter-quality getting started (per product-direction) |

Public npm pitch keeps TurtleOS and Trellis out of the elevator pitch until the host is only a consumer. Engineering priority stays compositor milestones until runtime extraction gates pass (TRL-32).

### 3. Dual-target parity stays mandatory

Qt and web parity gates (`platform.js` ↔ `platform-web.js`, `just horizon-check`, `just test-horizon-web`) apply to Horizon and to runtime primitives. Shipping the runtime publicly does not relax parity; it documents intentional Qt/web diffs for app authors.

### 4. Sequencing (phased extraction, not a Big Bang rebrand)

1. **Decouple** runtime from `apps/compositor` imports (TRL-32).
2. **Scaffold + app-author docs** (TRL-33): Qt + web from one example, styling limits, peer Svelte policy.
3. **Publish** `@turtle/svelte-qml` when license and decoupling are done (TRL-34).
4. **Optional** split `@turtle/svelte-qml-ui` if semver pain warrants (TRL-35, backlog).

Signed macOS apps, in-app updates, and gpuix-parity distribution are explicitly deferred unless a wedge demands them.

### 5. What we will not do

- Market as a generic Electron competitor on breadth (plugins, store, arbitrary npm) while the team is shell-sized.
- Commit to semver stability for Horizon Stage module paths while pane chrome and motion contracts churn weekly.
- Replatform to Chromium-only or Skia-only solely to simplify parity unless Qt strategy changes.
- Ship Horizon APIs inside the published runtime package.

## Alternatives considered

| Option | Pros | Cons | Why not |
| --- | --- | --- | --- |
| **A. Compositor-only** (runtime internal) | Focus, ADR-0002 clarity | No npm gravity, partners must fork monorepo | Loses optionality and gpuix-adjacent hiring signal |
| **B. Framework-first** | Fast `npm create` story | Parity tax on every app feature; fights Tauri/gpuix on breadth | Wrong sequencing before ADR-0017 and host stability |
| **C. Split SKU** (chosen) | Two audiences, one stack | Two doc surfaces, semver coupling | Best fit for current team and moat (Qt + web + shell layout) |
| **D. Layout SDK only** | Clean `@turtle.tech/compositor` publish | svelte-qml stays niche; no Svelte desktop story | Undersells existing runtime investment |

## Consequences

### Positive

- Clear boundary for semver: runtime vs Horizon stage contracts.
- Design partners can adopt Svelte+Qt+web without TurtleOS manifest work first.
- ADR-0002 preserved: layout package stays graph-agnostic; host owns projections.

### Negative / tradeoffs

- Extraction and docs work before public launch (TRL-32–34).
- Qt toolchain friction for external devs (no gpuix-style prebuilt native npm yet).
- Risk of premature marketing if Phase 3 ships before Phase 1 gates pass.

### Follow-ups

- [x] Plan captured in `docs/plans/svelte-qml-positioning-and-sku.md`
- [x] Accept ADR after TRL-32 proves decoupling
- [ ] Link epic TRL-31 from `docs/adr/README.md` when issues exist
- [ ] Qt distribution story documented in Phase 2 (TRL-33)

## Addenda

- **2026-12-31 (TRL-32):** Decoupled `@turtle/svelte-qml` from `@turtle/compositor-app` by moving `#horizon-formula-devtools` conditional imports into `apps/compositor/package.json` driven by generic esbuild conditions (`svelte-qml-devtools-qml` / `svelte-qml-devtools-web`), moving `@turtle.tech/compositor` and `@turtle/formula-motion` to `devDependencies` in `packages/svelte-qml/package.json`, and adding the `max_runtime_app_coupling: 0` ratchet in `packages/svelte-qml/scripts/verify-static.mjs`.