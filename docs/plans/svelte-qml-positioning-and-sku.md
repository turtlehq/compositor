# Positioning, decision matrix, and `@turtle/svelte-qml` SKU

**Status:** Draft · captured from design conversation on 2026-12-31  
**Scope:** `turtle-ui` monorepo (`packages/svelte-qml/`, `apps/compositor/`, published layout packages)  
**Related:** [ADR-0021](../adr/0021-sku-split-compositor-and-svelte-qml.md) (decision), [ADR-0002](../adr/0002-compositor-host.md) (compositor host), [ADR-0015](../adr/0015-turtleos-apps-ontology-and-projections.md) through [0017](../adr/0017-app-command-surface-permissions-trust.md) (apps), [product-direction.md](../../packages/svelte-qml/docs/plans/product-direction.md) (layer-0 pitch and gpuix notes) · **Trellis:** TRL-31 (epic) · TRL-32–35 (phases)

## Summary

Turtle UI already **is** cross-platform UI infrastructure (Svelte 5 → Qt/QML + Web DOM). The open choice is **what story leads** (compositor shell vs generic app framework) and **when** to publish `@turtle/svelte-qml` as a separable product similar in shape to [gpuix-svelte](https://gpuix-svelte.stanislav.garden/overview.html).

**Recommended stance:** **Split SKU (C)** with **compositor-first engineering sequencing (A)**.

| Audience | Lead story |
| -------- | ---------- |
| TurtleOS / investors / shell depth | Horizon + compositor host + layout engine (ADR-0002 spine) |
| External Svelte + Qt + web developers | `@turtle/svelte-qml` runtime, bits/ui, counter-quality scaffold (later) |

Engineering order: decouple the runtime from Horizon, dogfood in Compositor until app trust and projections are boring, then npm + docs without promising gpuix-parity shipping (signed `.app`, in-app updates) on day one.

Pitch for a **public runtime** stays aligned with [product-direction.md](../../packages/svelte-qml/docs/plans/product-direction.md): layer 0, primitives, “Svelte inside Qt (+ browser)”, TurtleOS out of the npm elevator pitch until the host is a consumer, not a dependency.

## What we have today

| Layer | Package / app | Role | Nearest analog |
| ----- | ------------- | ---- | -------------- |
| Runtime | `@turtle/svelte-qml` (`private: true`) | Svelte → QML + DOM, `#platform`, bits, `src/ui` | Custom renderer (gpuix, RN-style), not Chromium-in-a-box |
| Layout + motion | `@turtle.tech/compositor`, `@turtle/formula-motion` | Rect solver, expression motion | No direct Electron/Tauri equivalent |
| Reference shell | `apps/compositor` (Horizon Stage) | Workspaces, panes, tabs, pin overlay | Dogfood app, not a generic template |
| ADR stack | 0013–0019, 0002 | Projections, app manifests, host owns layout | OS app platform, not “any npm app in a window” |

**Electron / Tauri:** WebView + native bridge; apps own local state.  
**Flutter:** Own widget tree on Skia.  
**Turtle UI:** Shared Svelte through **two renderers** with explicit Qt/web parity gates (`platform.js` ↔ `platform-web.js`, `just horizon-check`, `just test-horizon-web`).

```mermaid
flowchart TB
  subgraph electron_tauri["Electron / Tauri"]
    WebApp[HTML/Svelte app]
    WebView[WebView + bridge]
    WebApp --> WebView
  end

  subgraph turtleui["Turtle UI"]
    Svelte[Svelte 5 source]
    Runtime[svelte-qml]
    QML[Qt/QML]
    DOM[Web DOM]
    Engine[compositor-core + horizon-layout]
    Svelte --> Runtime
    Runtime --> QML
    Runtime --> DOM
    Engine --> Svelte
  end
```

## Decision matrix: primary narrative

Pick **one lead pitch**; others can exist as secondary SKUs.

| Strategy | Lead pitch | Best when | Primary risk |
| -------- | ---------- | --------- | ------------ |
| **A. Compositor-first** (ADR spine today) | Layout engine + Horizon shell for TurtleOS | TurtleOS milestone, graph projections, shell depth | Runtime reads as internal plumbing |
| **B. Framework-first** | Svelte apps on Qt + web, one codebase | External devs and npm gravity before OS ships | Roadmap bends toward Tauri-shaped gaps; parity tax on every app feature |
| **C. Split SKUs** (recommended) | Runtime · reference shell · layout SDK | Two audiences without one roadmap hostage | Two doc surfaces, semver coupling |
| **D. Layout SDK only** | Publish compositor-core / patterns; host private | Partners embed panes in foreign shells | Do not own window story; svelte-qml stays niche |

### Scorecard (1 = weak fit, 5 = strong fit)

| Criterion | A | B | C | D |
| --------- | - | - | - | - |
| Matches ADR-0002 host/engine split | 5 | 2 | 4 | 3 |
| Defensible vs Tauri + Svelte | 4 | 2 | 3 | 4 |
| Defensible vs gpuix / GPUI | 3 | 3 | **5** | 2 |
| Qt native (glass, haptics, QML tests) as moat | 5 | 4 | 5 | 3 |
| Web parity as quality bar | 5 | 5 | 5 | 2 |
| Time to credible `npm create` | 1 | 5 | 3 | 4 |
| Solo / small-team focus | 4 | 2 | 3 | 4 |
| Supports TurtleOS app manifest (ADR-0015+) | 5 | 3 | 5 | 3 |
| Investor “building an OS” story | 5 | 3 | 4 | 2 |

### Decision triggers

| If this becomes true… | Lean toward… |
| --------------------- | -------------- |
| App loading + trust (ADR-0017) on critical path | **A** or **C** (runtime supports host) |
| Design partners want Svelte+Qt but not TurtleOS | **C** with thin public `svelte-qml` |
| Qt install friction blocks every external trial | **B** pressure; consider prebuilt SDK or web-only tier (weakens moat) |
| gpuix / Tauri owns “Svelte desktop” mindshare | **C**: ship runtime with niche (dual Qt+web, shell-grade components) |
| Horizon pane chrome / motion still moves weekly | **A**: premature framework semver commits to unstable surfaces |

### Sequencing diagram

```mermaid
flowchart LR
  subgraph now["Now"]
    H[Horizon host]
    R[svelte-qml private]
    H --> R
  end
  subgraph later["Split SKU"]
    NPM["@turtle/svelte-qml npm"]
    DEMO[counter / bits example]
    HOST[Horizon consumer]
    NPM --> DEMO
    HOST --> NPM
  end
  now --> later
```

## Ship `svelte-qml` standalone (gpuix-shaped)?

[gpuix-svelte](https://gpuix-svelte.stanislav.garden/overview.html) is the reference **product shape**: custom Svelte renderer, native window, DOM twin, `npm create`, styling matrix, UI kit, shipping docs. We are adjacent in architecture, not equivalent in packaging.

### Overlap (signals standalone is viable)

| gpuix pattern | Turtle analogue |
| ------------- | ----------------- |
| Custom renderer | Svelte → QML + web renderer |
| Hot reload / bin / conditions | `build.mjs`, `just run`, `rev.txt` poll |
| DOM + native twin | `#platform` browser/default |
| Examples as docs | `just example bits`, Horizon gates, devtools MCP |
| UI primitives package | `src/ui`, `src/bits` |

### Divergence (blocks a gpuix-parity launch)

| Topic | gpuix | `@turtle/svelte-qml` today |
| ----- | ----- | -------------------------- |
| Native bits | Prebuilt `@gpuix/native` from npm | Qt + QML on developer machine (VM/CI recipes) |
| Web target | DOM + optional WebGPU/WASM demo | **First-class** parity contract for Compositor |
| Monorepo coupling | Renderer does not import flagship demo | `private: true`; workspace dep on `@turtle/compositor-app` (`#horizon-formula-devtools` import) |
| Framework completeness | Shipping, testing, migration, `npm create` | Agent/QML verification; Horizon contracts |
| Positioning | GPUI / Zed energy | Qt + inset hierarchy + layout engine + formula motion |

### Stance

| Option | Verdict |
| ------ | ------- |
| Ship **now** as the flagship product | **High risk:** coupling, Qt friction, parity SLA, Horizon-owned APIs |
| Ship **later** as `@turtle/svelte-qml` | **Reasonable:** MIT runtime, Horizon optional consumer |
| **Never** ship; internal only | OK if TurtleOS is the sole customer forever |

## Extraction and publish plan

Phases are ordered; later phases do not block Compositor milestones unless explicitly scheduled.

### Phase 0 — Document boundaries (this plan)

- [x] Capture matrix and SKU stance in `docs/plans/`.
- [x] Trellis epic TRL-31 and phased children TRL-32–35.
- [x] **Proposed ADR** [0021](../adr/0021-sku-split-compositor-and-svelte-qml.md); move to Accepted after TRL-32 passes.

### Phase 1 — Runtime decoupling (engineering gate for npm)

**Goal:** `packages/svelte-qml` builds and tests without importing Horizon app code.

| Item | Current | Target |
| ---- | ------- | ------ |
| `@turtle/compositor-app` workspace dep | `package.json` + `#horizon-formula-devtools` | Stub inside `svelte-qml` or optional devtools package; Horizon injects formula sheet in app build only |
| `@turtle.tech/compositor` | workspace dep | **Keep** as optional peer for layout-heavy apps, or split “runtime-only” export set |
| `@turtle/formula-motion` | workspace dep | Optional peer for Horizon; runtime examples do not require it |
| `private: true` | set | clear when Phase 3 publishes |

**Acceptance checks (machine-friendly targets):**

- `packages/svelte-qml/package.json` has no `workspace:*` dependency on `apps/compositor` or `@turtle/compositor-app`.
- `just test` + `just test-qml-mounts` pass in monorepo.
- Counter-style example under `packages/svelte-qml/examples/` builds with only runtime + svelte peers (no Horizon `App.svelte`).

### Phase 2 — External-facing scaffold (gpuix shape, honest scope)

**Goal:** A stranger can open a window and a browser tab from one Svelte app.

| Deliverable | Notes |
| ----------- | ----- |
| Scaffold | `bun create` or documented clone of `examples/counter` (name TBD) with `start` (Qt) and `start:web` |
| Docs section | Element mapping (HTML → QML), styling limits, platform API table, **intentional Qt/web diffs** (mirror `docs/horizon.md` policy, narrowed to app author) |
| Peer policy | `peerDependencies.svelte` aligned with custom-renderer requirement (see gpuix 5.59+ note in their docs) |
| License | Resolve open questions in [product-direction.md](../../packages/svelte-qml/docs/plans/product-direction.md) (TRL-461) before public repo/npm |

**Explicitly defer (gpuix parity optional):** signed macOS apps, in-app updates, standalone Bun `build()` distribution story, unless a wedge demands it.

### Phase 3 — Publish surface

| Artifact | Scope |
| -------- | ----- |
| `@turtle/svelte-qml` on npm | Runtime, bits, ui, build tooling exports; **not** Horizon Stage APIs |
| Horizon (`apps/compositor`) | Stays monorepo flagship demo; depends on published runtime via semver when ready |
| `@turtle.tech/compositor` | Layout SDK; consumers include Horizon and optionally third-party shells |
| Marketing site | Reuse draft at `~/turtle/products/sites/svelte-qml` per product-direction; layer-0 pitch |

### Phase 4 — Optional UI kit SKU

If semver pain appears, split `@turtle/svelte-qml-ui` (gpuix-ui pattern) from core renderer. Today `src/ui` can ship inside core until API stability warrants a break.

## What not to do

- Replatform onto Chromium-only or Skia-only **only** to simplify parity unless Qt strategy changes.
- Market as generic Electron competitor on **breadth** (plugins, store, arbitrary npm).
- Commit to framework semver for Horizon Stage module paths while `Stage.svelte` / pane chrome contracts churn.
- Contradict ADR-0002: published layout engine stays graph-agnostic; host owns projections.

## Open items

| Item | Owner / next step |
| ---- | ----------------- |
| Trellis epic + phases | TRL-31 … TRL-35 |
| ADR acceptance | Proposed [0021](../adr/0021-sku-split-compositor-and-svelte-qml.md); accept after TRL-32 |
| Qt distribution story for external devs | Doc in Phase 2; compare gpuix prebuilds vs `brew install qt` vs bundled SDK |
| Public license | TRL-461 / product-direction |
| Reconcile “compositor-first sequencing” vs “layer 0 pitch” | **Both:** engineering favors host dogfood; **GTM** for npm favors primitives (see product-direction) |

## References

- gpuix-svelte overview: https://gpuix-svelte.stanislav.garden/overview.html
- gpuix repo: https://github.com/khromov/gpuix-svelte
- Horizon map: [packages/svelte-qml/docs/horizon.md](../../packages/svelte-qml/docs/horizon.md)
- Prior product direction and gpuix diff: [packages/svelte-qml/docs/plans/product-direction.md](../../packages/svelte-qml/docs/plans/product-direction.md)