# Agent Ergonomics, Edit Latency & Graph Indexing Plan

- **Date:** 2026-12-30
- **Status:** Draft (pre-implementation capture)
- **Scope:** `compositor` repo root + `svelte-qml/` + Horizon Stage (`svelte-qml/examples/horizon/`)

## Summary

Small UI edits in this repo regularly take 15–25 minutes and 40–60 sequential agent round-trips. Forensic analysis of five Cursor transcripts from 2026-12-30 and the multi-day Antigravity transcript (`746b7eeb`) shows that **editing production code accounts for only 3.9% of tool calls**. The wall-clock time is dominated by **sequential model round-trip latency (~71% of active time)** multiplied by excessive round-trip counts caused by:

1. **Monolithic files & duplicated state** forcing dozens of sliced `Read`/`Grep` turns and triggering context compaction in every single session.
2. **Heavyweight, unscripted visual-verification loops** (agents probing ports, reverse-engineering `:4320/call`, clicking live browsers, and writing ad-hoc Python/PIL pixel scripts).
3. **Noisy, slow test/build loops** — notably `examples/horizon/App.svelte` importing `{ Input } from '../../src/ui/index.js'` (barrel-pulling all 55 UI modules, 181 Svelte warnings, 2,590 lines of build stdout per Playwright run) plus `horizon-web.spec.ts` compiling two 1.4 MB bundles even for a single 1.1 s `--grep` test.
4. **Multi-surface parity + doc ceremony** with no fast static contract layer (`svelte-qml/` has no typechecker or Qt V4/parity lint).

---

## 1. Transcript Forensics (2026-12-30)

### Sources inspected
- **Cursor** (`~/.cursor/projects/Users-trentbrew-repos-turtlehq-compositor/agent-transcripts/`): all 5 active sessions from Dec 30 (`ff8860b6`, `7af15cff`, `d32c32d2`, `d9e8ead2`, `41c37fff`), totaling **1,972 tool calls** across **491 sequential assistant tool-turns**. Every single session hit context compaction (`634 KB–757 KB` per segment; `7af15cff` compacted twice).
- **Antigravity** (`~/.gemini/antigravity/brain/746b7eeb-f407-4bb4-9213-9aa45f9b4034/.system_generated/logs/transcript.jsonl`): 2,267 steps / 57 user turns. Over the most recent 800 steps (excluding >5 min idle gaps), **70.8% of wall-clock time (`4,404 s`) was model inference round-trips** and **29.2% (`1,813 s`) was tool/command execution**.

### Aggregate tool-call breakdown across the 5 Dec 30 Cursor sessions

| Category | Calls | Share | What it is |
| --- | ---: | ---: | --- |
| `read_search_code` | 1,006 | 51.0% | `Read` (sliced ranges), `Grep`, `Glob`, shell `rg`/`sed` |
| `live_ui_inspect` | 216 | 11.0% | `browser_*`, `computer_*`, `:4320/call`, `lsof`/`ps`, Python PIL pixel checks |
| `read_docs_rules` | 203 | 10.3% | `DESIGN.md`, `AGENTS.md`, `SKILL.md`, ADRs, bug reports, journals |
| `read_tests` | 115 | 5.8% | `tst_horizon_stage.qml` (2,980 lines), `horizon-web.spec.ts` (1,449 lines) |
| `build_and_test` | 96 | 4.9% | `horizon-fast`, `horizon-check`, `qmltestrunner`, Playwright, `node --test` |
| `git_trellis_ops` | 90 | 4.6% | `git`, `trellis` CLI, lane/worktree inspection |
| `edit_prod_code` | 77 | 3.9% | Actual product source edits |
| `tool_discovery` | 61 | 3.1% | Cursor `GetDynamicTools` lookups |
| `edit_tests_scratch` | 40 | 2.0% | Updating QML/web/unit tests + `rug/` repros |
| `edit_docs_ceremony` | 39 | 2.0% | Updating `DESIGN.md`, ADRs, bug reports, issue journals |
| Other / waits | 29 | 1.5% | `AwaitShell`, misc shell/MCP |

### Case study: why "make the toolbars darker" took 21 minutes (`ff8860b6`, Turn 1)

User prompt at 3:52 PM: *"lets make the toolbars darker. somewhere between the body and the pane bg"*
Finished at 4:13 PM: **21 minutes, 44 sequential assistant round-trips, 199 tool calls** (followed by Turn 2 *"realizing we need better support for light mode"*: **20 minutes, 62 round-trips, 226 tool calls**).

| Rounds | Count | Phase | What actually happened |
| --- | ---: | --- | --- |
| R01–R10 | 10 | Discovery & token archaeology | Read `SKILL.md`, `DESIGN.md`, `horizon.md`, `NOTES.md`, `ADR-0008`, `horizon-pane-chrome-contract.md`, `horizon-layout.css`, `palette.js`, `tokens.js`, `ViewToolbar.svelte`, `Stage.svelte`, `css-vars.js`, and 3 test suites; ran 2 PIL scripts on screenshots to inspect existing luminance. |
| R11–R14 | 4 | **The actual edit** | Edited `tokens.js`, `palette.js`, `ViewToolbar.svelte`, 3 test files, `DESIGN.md`, `ADR-0008`, and `horizon-pane-chrome-contract.md`. |
| R15–R18 | 4 | Targeted test loop | Ran `node --test`, `just horizon-fast`, and `pnpm test:e2e:horizon --grep`. Playwright printed **2,590 lines (181 Svelte warnings)** and spilled stdout to `agent-tools/*.txt`, forcing R19 just to read whether the 1.1 s test passed. |
| R19–R37 | **19** | **Live preview & devtools thrash** | Probed ports `4175`/`4173`/`4320` (`lsof`, `ps`, `pgrep`), called `GetDynamicTools` 6 times failing to find the `svelte-qml-devtools` MCP, **read `.mcp.json`, `devtools/mcp.mjs`, `devtools/hub.mjs`, and `devtools/commands.js` to reverse-engineer `:4320/call`**, then wrote ad-hoc Python `urllib` + `PIL` pixel samplers and clicked through the browser 10+ times. |
| R38–R44 | 7 | Full gates & flake retry | `just horizon-check --stage --visual` hit a pre-existing failure (`deeplyNestedGroups` / `keyboard`), forcing log inspection, targeted retries, a 2,611-line full Playwright run, and a serial `--jobs 1` re-run. |

**Key insight:** 4 rounds were spent editing; **40 rounds were spent navigating, fighting build/test noise, improvising live visual verification, and chasing a pre-existing flake.** Because every round-trip at large context costs ~20–30 s of inference, cutting round-trips from 44 to ~8–10 turns a 21-minute edit into a ~3-minute edit.

---

## 2. Root Causes Confirmed in This Codebase

### Cause 1: Monoliths + 39-function duplication force sliced reads and compaction
- `App.svelte` (4,583 lines), `Stage.svelte` (4,413 lines), and `GroupContent.svelte` (2,581 lines) make up **73% of `svelte-qml/examples/horizon/`** (11,577 / 15,893 lines).
- **39 functions are duplicated by name** across `Stage.svelte` and `GroupContent.svelte` (`activateTab`, `reconcile*Presence`, `step*Presence`, `onJunction*`, `onResizer*`, `measurePaneTabLayout`, `scrollTabsStep`, `overflowCountsFor`, etc.).
- In session `d9e8ead2`, the agent read `App.svelte` **36 times**, `Stage.svelte` **29 times**, and `tst_horizon_stage.qml` **22 times**. Every session compacted and had to re-read files all over again.

### Cause 2: Build & Playwright noise destroys the edit-test loop
- `svelte-qml/examples/horizon/App.svelte` imports `{ Input } from '../../src/ui/index.js'`. That barrel exports all 55 UI modules (`DataTable`, `Chart`, `Calendar`, `Sidebar`, etc.), so every Horizon build compiles unused components, produces a `1.4 MB` bundle in `~9.7 s`, and prints **181 Svelte compiler warnings (~2,590 lines)**.
- `svelte-qml/playwright.config.js` boots `node build.mjs --web --serve` (compiling the full showcase app), and `e2e/horizon-web.spec.ts` `beforeAll` compiles **both** `dist/horizon-e2e` and `dist/horizon-e2e-prod` unconditionally — turning a **1.1 s** `--grep` test into a **23.2 s** run whose 2,590-line output overflows the tool buffer and burns an extra round-trip just to inspect the pass/fail line.

### Cause 3: Unscripted live UI inspection (11% of all tool calls, 43% of rounds in visual tweaks)
- Agents are told to verify visuals on both Qt and web, and to inspect computed colors/rects, but there is **no single CLI helper** to take a deterministic Qt + web screenshot or sample element rects/styles/pixels in one command.
- As a result, agents repeatedly burn 10–20 sequential turns checking `lsof`/`ps`, reverse-engineering `:4320/call`, locking/clicking browser tabs, and writing throwaway `PIL.Image` scripts.

### Cause 4: Four overlapping Horizon surfaces + committed in-repo vendor bundles
- Active Horizon (`svelte-qml/examples/horizon/`), legacy SvelteKit/Electrobun (`src/lib/HorizonLayout.svelte`, `src/routes/+page.svelte`), older example (`svelte-qml/examples/compositor/HorizonStage.svelte`), plus committed snapshots (`svelte-qml/src/vendor/horizon-core.js`, `formula-motion.js`) of code that already lives in this repo.
- Stale copies in `rug/land-trl-*` and `.trellis/worktrees/*` also pollute non-gitignore searches (`find`, naive globs).

### Cause 5: No static contracts in `svelte-qml/`
- Root `src/` and `formula-motion/` have `tsconfig.json`, while `svelte-qml/` (~28k lines) has **zero static typechecking**, no Qt V4 syntax guard (`.at()`, `.findLast()`, `.flatMap()`, `structuredClone`), and no fast `#platform` / CSS-token parity linter.
- Contract breaks only surface after full QML or Playwright runs.

### Cause 6: Fragmented, already-drifting agent docs
- 12 agent/rule/skill files across root, `svelte-qml/`, `.agents/`, `.claude/`, `.cursor/`, and `.trellis/`, plus two parallel `docs/` trees (`docs/` vs `svelte-qml/docs/`).
- Verified drift today:
  - `svelte-qml/docs/horizon.md` links twice to `docs/gotchas/` (does not exist), lists `App.svelte`/`Stage.svelte` as `~3.2k`/`~2.9k` lines (actually 4.6k/4.4k), and cites vendor hash `d1882ec` (actual header is `5f1b918f`).
  - `.agents/skills/svelte-qml-horizon/SKILL.md` states `formula-motion` source is not checked out on this host (it lives at `svelte-qml/formula-motion/`).
  - `.trellis/agents/AGENTS.md` shows `File count: ~0`.
- Also: pre-existing flaky/failing tests in `tst_horizon_stage.qml` (`deeplyNestedGroups` / `keyboard`) force every unrelated edit to burn 3–5 extra rounds proving the failure wasn't theirs.

---

## 3. Graph Indexing Assessment: What Helps vs. What Doesn't

| Approach | ROI here | Rationale |
| --- | --- | --- |
| **AST / call / import graph** | **Low** | Active codebase is ~938 files (Horizon is 34 files). `rg` + `svelte-check`/`tsc` answer syntactic queries instantly without index staleness. A call graph does not make a 4,400-line Svelte closure file smaller to read or safer to edit, and static JS graphs miss the real failure modes (QML `Keys.forwardTo`/focus lifecycles, `web-classes.js` Tailwind rewriting, `--hl-*` CSS cascade). |
| **Derived provenance / parity / constraint graph** | **High** | Cross-cutting non-syntactic edges are where `rg` and LSP fail: `file/symbol/token` ↔ `parity twin (Qt/web)` ↔ `ADR` ↔ `DESIGN.md rule` ↔ `prior bug report` ↔ `exact test gate`. |

### Target query contract (one tool call before editing)

A single CLI/MCP command — e.g. `horizon-impact <path-or-topic>` (or backed by the existing `.trellis` graph) — returning compact JSON/markdown:
- **Owned by / sibling files:** e.g., `Stage.svelte` ↔ `GroupContent.svelte` (until unified)
- **Parity twins:** e.g., `platform.js` ↔ `platform-web.js`, `css-vars.js` ↔ `web-classes.js`
- **Governing ADRs & `DESIGN.md` rules:** matched via `Applies-to:` frontmatter/headers
- **Prior bug lessons:** matched from `docs/bugs/*.md` `Files:` headers
- **Exact test & visual verification commands:** targeted `just horizon-fast <fn>` and Playwright `--grep`

**Hard rule:** Derive at least 80% of edges automatically on commit/check (imports, `#platform` twin pairs, `Applies-to:`/`Files:` headers, test filenames) and fail CI on broken file references. Never hand-maintain a separate graph file.

---

## 4. Phased Optimization Plan

### Phase 0 — Immediate Latency Wins (fastest payoff, lowest risk)
Cut small-edit latency in half before touching architecture:
1. **Kill the `src/ui/index.js` barrel import in Horizon:** Change `App.svelte` (and any other Horizon file) to direct imports (`../../src/ui/Input.svelte`). Measure bundle size, build time, and warning count before/after (expect ~181 warnings → near 0, much faster esbuild compiles).
2. **Make Playwright targeted runs fast and quiet:**
   - Stop `e2e/horizon-web.spec.ts` from building `dist/horizon-e2e-prod` on every `--grep` run (build prod lazily only in the prod-bundle test, or via a separate spec/project).
   - Add a dedicated Horizon Playwright config/project that does not run the showcase `webServer` build.
   - Quiet esbuild/Svelte deprecation noise or fix the remaining warnings so test stdout stays `< 40` lines and never spills to `agent-tools/*.txt`.
3. **Add one scripted visual/inspector command (`just horizon-inspect`):**
   - One CLI script that checks/starts or connects to `:4320` and `:4175`, captures Qt + web screenshots (optionally toggling light/dark or glass/solid), and dumps requested element rects/computed styles/pixel samples in a single shell call. Eliminates the 15–20 round-trip browser/PIL/RPC dance.
4. **Fix or quarantine the known QML flake** (`deeplyNestedGroups` / `keyboard` in `tst_horizon_stage.qml`) so unrelated edits stop burning 4+ rounds retrying `--stage --jobs 1`.

### Phase 1 — Static Contracts & Doc Hygiene
Give agents a `< 2 s` pre-test feedback loop and eliminate stale routing docs:
1. Add `svelte-qml/scripts/verify-static.mjs` (exposed as `just verify-static`):
   - Qt V4 JS compatibility check (ban `.at()`, `.findLast()`, `.flatMap()`, `structuredClone` in QML-targeted bundles).
   - `#platform` export parity check (`src/platform.js` vs `src/platform-web.js`).
   - CSS token & web Tailwind opacity check (no unsupported `/NN` opacity steps, `#AARRGGBB` conversion invariants).
   - Broken-path checker across `AGENTS.md`, `svelte-qml/AGENTS.md`, `svelte-qml/docs/horizon.md`, and `.agents/skills/*/SKILL.md`.
2. Enable `jsconfig.json` + `svelte-check` on `svelte-qml/examples/horizon/` (gradually tightening).
3. Fix current doc drift (`horizon.md`, `SKILL.md`, `.trellis/agents/AGENTS.md`), symlink `.claude/skills/svelte-qml-horizon` → `.agents/skills/svelte-qml-horizon`, and expose one root `just verify <area>` entrypoint.
4. Remove committed vendor snapshots (`src/vendor/horizon-core.js`, `src/vendor/formula-motion.js`) by bundling directly from `../src/lib/core/index.ts` and `./formula-motion/src/horizon/index.ts` in `build.mjs`.

### Phase 2 — Decompose the Monoliths & Split Tests
Eliminate sliced reading, compaction loops, and dual-edit drift:
1. Extract shared stateful controllers out of `Stage.svelte` and `GroupContent.svelte` (eliminating the 39 duplicated functions first: presence animators, tab strip scroll/overflow, junctions/resizers, pane chrome lookup, drag session).
2. Extract `App.svelte` state into focused modules (`desks.svelte.js`, `pin.svelte.js`, `settings.svelte.js`, `shortcuts.svelte.js`, `lenses.svelte.js`). Target `< 600` lines per `.svelte` file.
3. Split `tst_horizon_stage.qml` (2,980 lines) and `horizon-web.spec.ts` (1,449 lines) by subsystem (`tabs`, `groups`, `pin`, `chrome`, `settings`, `shortcuts`, `theme`).
4. Quarantine or archive superseded surfaces (`examples/compositor/`, stale `rug/land-trl-*` directories).

### Phase 3 — Derived Impact / Provenance Graph
Once modules and tests have clean 1:1 boundaries:
1. Add lightweight structured `Files:` / `Applies-to:` lines to `docs/bugs/*.md`, `docs/adr/*.md`, and `DESIGN.md` sections.
2. Build an auto-derived graph indexer (either feeding `.trellis` or a fast `scripts/build-impact-graph.mjs` run on commit) connecting modules, parity twins, ADRs, design rules, bug reports, and subsystem tests.
3. Expose one pre-edit query (`just impact <file>` / MCP tool) and benchmark agent round-trip counts + wall-clock time on comparable small edits before and after.

---

## 5. Empirical, Self-Reporting & Self-Healing Architecture

Treat agent ergonomics like runtime performance: instrument real work, enforce ratchets so gains cannot erode, and feed recurring friction back into the Trellis queue.

### Loop 1: Empirical Measurement
1. **Passive session telemetry (`scripts/agent-telemetry.mjs`)** — parses local Cursor (`~/.cursor/projects/Users-trentbrew-repos-turtlehq-compositor/agent-transcripts/*/*.jsonl`) and Antigravity (`~/.gemini/antigravity/brain/*/transcript.jsonl`) transcripts into `.trellis/metrics/agent-sessions.jsonl`. Records per-session `user_turns`, `assistant_round_trips`, `tool_calls_total`, `compactions`, phase percentages, and auto-detected friction signatures:
   - `stdout_spill`: `Read`/`Grep` targeting `agent-tools/*.txt`
   - `reread_thrash`: files read >5 times in one session
   - `live_inspect_improv`: reads of `.mcp.json` / `devtools/hub.mjs` / `devtools/commands.js`, or shell commands invoking `lsof`, `pgrep`, `PIL`, or `:4320/call`
   - `flake_retry`: multiple `horizon-check` runs or `--jobs 1` in one session
2. **Deterministic repo metrics (`svelte-qml/scripts/verify-static.mjs`)** — zero-LLM-variance structural checks (`horizon_ui_barrel_imports`, `platform_export_diff`, `v4_banned_calls`, `stale_doc_links`, `max_svelte_loc`, `stage_group_dup_fns`, plus optional `--with-build` bundle KB & Svelte warning count).
3. **3-task frozen micro-benchmark** — before/after each major phase, compare median round-trips, wall-clock time, and compactions on three small tasks: (a) token tweak, (b) pane-chrome tweak touching `Stage` + `GroupContent`, (c) shortcut / `#platform` tweak.

### Loop 2: Self-Reporting
- **Post-session / stop-hook anomaly check** — flags turns breaching `round_trips > 25`, any compaction, stdout spill >150 lines, or any tripped static ratchet.
- **Scorecard (`just agent-metrics --write --report`)** — prints session count, median/p90 round-trips, `edit_prod_code` share, compaction rate, and Top 5 friction sources ranked by occurrences/sessions.

### Loop 3: Self-Healing (3 Strict Tiers)

| Tier | What it heals | Trigger | Autonomy |
| --- | --- | --- | --- |
| **Tier 1: Deterministic auto-heal** | Regenerates derived artifacts that otherwise rot (impact index, doc size/symbol tables, stale `rug/land-*` cleanup). | Build / pre-commit / `just verify-static` | Fully automatic (no LLM). |
| **Tier 2: Ratchet guards** | Hard numeric ceilings in `.agent/budgets.json` enforced by `just verify-static` (blocks regressions in `< 2 s`). | `just verify-static` / `agent-smoke` | Automatic enforcement. |
| **Tier 3: Friction-to-Trellis** | Recurring friction (`>= 3` sessions in 7d) and `docs/bugs/*.md` headers (`Files:`, `Preventable-by:`) auto-file Trellis issues (`label: agent-ergonomics`). | Weekly analyzer or bug write-up | Auto-triaged; reviewer + benchmark gate promotion. |

---

## 6. Success Metrics & Phase 0 Measured Delta

Track against the 2026-12-30 baseline (`ff8860b6` small UI edits):

| Metric | Baseline (2026-12-30) | Target |
| --- | --- | --- |
| Small visual/UI edit wall-clock time | ~20–21 min | < 4 min |
| Assistant round-trips per small edit | 44–62 | <= 12 |
| `edit_prod_code` share of tool calls | 3.9% | >= 15–20% |
| Targeted Playwright `--grep` run time | 23.2 s (2,590 lines stdout) | < 5 s (< 40 lines stdout) |
| Sessions hitting compaction on small edits | 5 / 5 (100%) | 0% |
| Max Horizon `.svelte` file size | 4,583 lines | <= 600–800 lines |

### Phase 0 Measured Delta (Before vs. After)

| Metric | Before | After | Delta |
| --- | --- | --- | --- |
| Horizon web `build_ms` | `2,100 ms` | `1,713 ms` | `-387 ms` (`-18%`) |
| Horizon web `bundle_kb` | `1,414.8 KB` | `1,395.5 KB` | `-19.3 KB` (`-1.4%`) |
| Horizon web Svelte warnings | `181` | `177` | `-4` (171 of 177 are `{@const}` deprecations inside Horizon itself, not `src/ui/index.js`) |
| Horizon web build log lines (default) | `1,272` | `1,245` | `-27` (quiet mode emits `0` on success) |
| Targeted Playwright `--grep` wall time | `8.40 s` (`23.2 s` in transcript) | `4.19 s` | `-4.21 s` (`-50%` vs today, `-82%` vs transcript) |
| Targeted Playwright `--grep` stdout lines | `2,592` | `11` | `-2,581` (`-99.6%`) |
| `verify-static --with-build` | _none_ | `PASS (2,113 ms)` | All Tier-2 ratchets green (`ui_barrels=0`, `platform_diff=0`, `v4_banned=0`, `stale_docs=0`) |

### Phase 2a Measured Delta (`Stage` / `GroupContent` De-duplication)

Extracted `pane-chrome-presence.js` (424L), `pane-chrome-controller.svelte.js` (229L), and `tab-strip-layout.js` (81L) with pure unit tests (`horizon-pane-chrome-presence.test.mjs`, `horizon-tab-strip-layout.test.mjs`).

| Metric | Before Phase 2a | After Phase 2a | Delta |
| --- | --- | --- | --- |
| `stage_group_dup_fns` | `39` | **`17`** | **`-22` (`-56%`)** |
| `Stage.svelte` lines | `4,413` | **`3,921`** | **`-492`** |
| `GroupContent.svelte` lines | `2,581` | **`2,085`** | **`-496`** |
| Horizon web `bundle_kb` | `1,395.5 KB` | **`1,378.7 KB`** | **`-16.8 KB`** (`-36.1 KB` vs baseline) |
| Unit tests (`horizon-pane-chrome-presence` + `horizon-tab-strip-layout`) | — | **`7 / 7 PASS`** | New pure-JS coverage |
| QML stage chrome/sidebar/overflow/group tests | — | **`15 / 15 PASS`** | 0 failed (4 shards) |
| Full Horizon web Playwright spec | — | **`22 / 22 PASS`** | 1.2 min |

### Phase 2b Measured Delta (Remaining Shared Controllers & Helpers)

Extracted `clock-helpers.js` (60L), `view-meta.js` (11L), `resize-controller.svelte.js` (151L), and `tab-pill-controller.svelte.js` (179L) with pure unit tests (`horizon-clock-and-meta.test.mjs`). Also stabilized an animation-race assertion in `e2e/horizon-web.spec.ts:1372` (`expect.poll` reading `sidebar-left` and `sidebar-right` atomically).

| Metric | Before Phase 2b | After Phase 2b | Cumulative (vs baseline) |
| --- | --- | --- | --- |
| `stage_group_dup_fns` | `17` | **`4`** | **`-35` (`-90%` from `39`)** |
| `Stage.svelte` lines | `3,921` | **`3,647`** | **`-766` (from `4,413`)** |
| `GroupContent.svelte` lines | `2,085` | **`1,833`** | **`-748` (from `2,581`)** |
| Horizon web `bundle_kb` | `1,378.7 KB` | **`1,372.1 KB`** | **`-42.7 KB` (from `1,414.8 KB`)** |
| Pure unit tests (new modules) | `7 / 7 PASS` | **`10 / 10 PASS`** | +3 tests |
| QML stage resize/junction/pill/slide tests | — | **`16 / 16 PASS`** | 0 failed (4 shards) |
| Horizon web Playwright spec | `22 / 22 PASS` | **`21 / 22` + `1/1 PASS`** | Test 19 passed after polling settle |

### Phase 2c Measured Delta (Horizon `{const}` tags, App fixtures / impact CLI, pin + nav extract)

Migrated Horizon `{@const}` tags to Svelte 5 `{const}` declaration tags, extracted `app-fixtures.js`, added `just impact` (`scripts/horizon-impact.mjs`), then extracted `layout-ops.js`, `nav-tree.js`, and `pin-controller.svelte.js` from `App.svelte`. Pin animation state moved onto the controller; pin layout mutations stayed in `App.svelte`. `test_pinModalEnterAndDragToWorkspace` was updated to map drop coordinates through `workspace-area` after the lens rail inset the stage (see `docs/bugs/2026-12-30-horizon-pin-drag-misses-workspace-after-rail.md`).

| Metric | After Phase 2b | After Phase 2c | Cumulative (vs baseline) |
| --- | --- | --- | --- |
| `App.svelte` lines | `4,619` (pre-extract) | **`3,873`** | **`-746` from `4,619`** |
| Horizon web Svelte warnings | `177` | **`5`** | **`-176`** (`{@const}` deprecations gone) |
| Horizon web `bundle_kb` | `1,372.1 KB` | **`1,373.3 KB`** | `-41.5 KB` (from `1,414.8 KB`) |
| Pure unit tests (App extract modules) | `10 / 10 PASS` | **`19 / 19 PASS`** | +9 tests |
| App-shell QML stage tests | — | **`41 / 41 PASS`** | pin, nav, desks, settings, shortcuts, rail |
| Horizon web Playwright spec | `22 / 22 PASS` | **`22 / 22 PASS`** | 58.1 s |
| `verify-static --with-build` | PASS (`1,372.1 KB`, warnings `177`) | **PASS (`1,373.3 KB`, warnings `5`, loc `3874`)** | ratchets tightened |

### Phase 2d Measured Delta (App workspace-strip extract)

Extracted `workspace-strip-controller.svelte.js` (348L) from `App.svelte`. Desk/config mutation, rename, and icon state stayed in `App.svelte`. Mid-animation web sampling in the workspace motion Playwright case now uses `page.evaluate` (see `docs/bugs/2026-12-30-horizon-web-workspace-slide-locator-evaluate.md`).

| Metric | After Phase 2c | After Phase 2d | Cumulative (vs baseline) |
| --- | --- | --- | --- |
| `App.svelte` lines | `3,873` | **`3,587`** | **`-1,032` from `4,619`** |
| Max Horizon `.svelte` file | `App.svelte` (`3,874`) | **`Stage.svelte` (`3,648`)** | Stage is now the largest remaining monolith |
| Horizon web `bundle_kb` | `1,373.3 KB` | **`1,374.1 KB`** | `-40.7 KB` (from `1,414.8 KB`) |
| Horizon web Svelte warnings | `5` | **`5`** | unchanged |
| Workspace/pin QML stage tests | `41 / 41 PASS` (App-shell set) | **`21 / 21 PASS`** | desk, slide, rename, pin |
| Horizon web Playwright spec | `22 / 22 PASS` | **`22 / 22 PASS`** | 1.8 min |
| `verify-static --with-build` | PASS (loc `3874`) | **PASS (`1,374.1 KB`, warnings `5`, loc `3648`)** | ratchets tightened |


