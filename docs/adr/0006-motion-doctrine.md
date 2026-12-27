# 6. Motion doctrine (transitions and micro-interactions)

- Status: Accepted
- Date: 2026-10-12
- Deciders: Trent (Turtle Labs)
- Related: `src/lib/motion.ts`, `src/lib/horizon-layout.css`, `Motion` in `src/lib/types.ts`

## Context

HorizonLayout exposes a three-tier `motion` prop (`full` | `reduced` | `none`) mirrored to
`data-motion` and CSS tokens (`--hl-motion-dur`, `--hl-motion-dur-fast`, `--hl-motion-ease`).
Hosts (demo, compositor) set the same attribute on `:root` for workspace chrome.

Problems observed in practice:

- Entry keyframes on every `.horizon-layout-tabgroup__tab` replayed on unrelated
  re-renders → perceived jitter in other panes.
- `filter` / `opacity` transitions on the whole tab group (including the tab strip)
  fought overflow measurement and layout stability.
- Ad hoc durations (`140ms`, `60ms`) sat beside tokens without a documented tier map.
- `prefers-reduced-motion` and the user setting could disagree across engine vs host.
- Programmatic scroll (`scrollTo` / `scrollBy`) ignored `motion`.

## Decision

### 1. Motion classes (what may animate)

| Class | Examples | Policy |
| ----- | -------- | ------ |
| **Structural** | New pane, new tab, maximize zoom, workspace slide | Keyframes in `full` only; off in `reduced` / `none` |
| **Selection** | Active tab colors, pane focus variables | Token transitions on chrome; tab strip avoids `filter` |
| **Manipulator** | Split drag, tab drag, drop hints | No eased position; short opacity/color only |
| **Chrome** | Add/close hover scale | `full` only (transform); disabled via tokens in `reduced` / `none` |

Motion should answer *where did focus go* and *what changed in the tree* — not decorate
every long-lived node.

### 2. Entry animations are lifecycle-scoped

- Use `data-hl-enter` on panes and tabs when they **first appear**, cleared on
  `animationend` (see `TabGroup.svelte`).
- CSS targets `[data-hl-enter].horizon-layout-tabgroup` and
  `[data-hl-enter].horizon-layout-tabgroup__tab` — not bare class selectors.

### 3. Pane dimming affects body, not tab strip

Pane-focus `filter: brightness()` and hover-dim `opacity` apply to
`.horizon-layout-tabgroup__body` only. The tab bar stays off the transitioned
filter path so strip layout stays stable.

### 4. `data-motion` + tokens

- All new engine transitions use `--hl-motion-dur*` tokens unless manipulator-class
  (≤40ms) is documented inline.
- `reduced` shortens tokens and disables structural keyframes.
- `none` disables transitions and animations except the tab **busy** spinner.

### 5. System `prefers-reduced-motion`

`resolveEffectiveMotion()` in `src/lib/motion.ts`:

- If PRM is on and the user chose `full` → effective **`reduced`**.
- `reduced` and `none` are unchanged.

Hosts must set `:root[data-motion]` to the **effective** value (demo does this in
`+page.svelte`). HorizonLayout receives the same effective `motion` prop.

### 6. Programmatic scroll

`programmaticScrollBehavior(motion)` returns `smooth` only for `full`; otherwise
`instant`. Tab overflow auto-scroll and scroll buttons use this helper.

## Consequences

- Fewer spurious tab-strip animations; pane chrome transitions are cheaper and
  localized.
- Host and engine share one effective motion tier when PRM is enabled.
- Future structural motion (tab tear-off, projection changes) should use class
  **Structural** and `data-hl-enter` or explicit one-shot attributes.

## Addenda

- **2026-12-27:** Amended by [ADR-0010](./0010-motion-and-direct-manipulation.md).
  Pointer-driven spatial pane reflow, drag settle, and the single gliding drop
  ghost animate using `--hl-ease-layout` (`Out Expo`, `280ms`, translate + clip,
  never `scale()`), and the active-tab pill glides using `--hl-ease-tab`
  (`Snappy`, `170ms`). Keyboard-initiated layout mutations remain instant, and
  `data-motion` / `prefers-reduced-motion` gating continues to apply.
