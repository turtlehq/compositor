# Design Taste — horizon-layout

Precedence: Turtle's brand system (`~/turtle/company/brand/system/NOTES.md`) takes precedence over design skills and repo defaults.

Canonical rules captured from user design corrections. For the full architectural rationale behind the layer tokens, see [docs/adr/0008-surface-color-and-inset-hierarchy.md](docs/adr/0008-surface-color-and-inset-hierarchy.md). For motion tiers and `data-hl-enter` lifecycle rules, see [docs/adr/0006-motion-doctrine.md](docs/adr/0006-motion-doctrine.md).

Automated checks live in `src/lib/design-taste.smoke.ts` (run via `bun run test:unit-smoke`).

## Surfaces

- **Pane tabs are always rounded mini-cards (`border-radius: var(--hl-radius)`) separated by `--hl-tab-gap` (`4px` default), never flush square tabs with vertical seam dividers or a bottom fusion bridge.**
  Why: *inferred:* matches the rounded content cards so tab strips and pane bodies share one card vocabulary.
  <!-- 2026-12-26: "im thinking we should make the tabs look like cards too. rounded with gaps." -->

- **Always build containers on the 4-layer elevation ladder in `src/lib/horizon-layout.css` (canonical ADR: `docs/adr/0008-surface-color-and-inset-hierarchy.md`).**
  Default toggle **`brandInsetLayers` (`data-hl-inset-layers="true"`, Settings → Theme)** uses back:darker → front:lighter luminance (`L0 < L1 < L2 < L3-muted < L3 < --hl-tab-active-bg`), exact `outer radius = inner radius + gap`, softened borders, and no shadows on static chrome (shadows are for passing overlays only). The base layer (**Root Pane, `L0`**) is always the darkest on-theme surface in the active palette (or an ambient mesh / custom wallpaper image) with no rounded corners and no border—carrying root-level chrome (status bar in an OS, nav in a website, sidebar in a dashboard) and wrapping its child cards directly as a fractal. Surface material toggles between **`solid`** (opaque layers) and **`glass`** (frosted glass alpha-stacking with live blur, saturation, and contrast over any `L0` backdrop or image). Active tabs sit one step lighter (`--hl-tab-active-bg`) than the `L3` content card. Floating windows (`FloatingPaneFrame`) let `.floating-frame` act as `L2` so a single-root pane never double-borders.
  Why: keeps visual depth reading back:darker → front:lighter while adopting exact concentric radii, softened borders, and shadow-free static chrome.
  <!-- 2026-12-26: "im thinking we should wrap each pane in its own card surrounding the whole thing. we should also make the entire ui under the statusbar a card, and make the bg of the base layer black." / "add a rule about color and formalize how these layers / inset heirarchy works." / "What if we were to treat the status bar as just another tab bar" / "lets try it." -->
  <!-- 2026-12-27: "yes, but i wanna approach this batch as a flag we can toggle off if needed." (re: aligning with NOTES.md Inset Hierarchy) -->
  <!-- 2026-12-27: "seems like the color rule is inverse. it should be back:darker front:lighter" -->

- **Chrome surfaces are borderless: rail buttons, navigator rows, status chips, workspace tabs, and pane or group tabs carry no visible border at rest, hover, or active. State reads through fill (`--hl-tab-active-bg`, `--hl-layer-3-muted`, `--hl-layer-3-hover`) and text weight. Drag still shows its dashed accent border, and pane focus, resize, and keyboard focus rings stay.**
  Why: borders inside chrome strips compete with content card edges, and the fill ladder already separates rest, hover, and active.
  <!-- 2026-12-26: "lets make sure the counter uses the same borders as everything else." -->
  <!-- 2027-01-01: "borderless chrome" pass: dropped borders across rail, navigator, status chips, workspace tabs, and window/pane tabs (ADR-0008 addendum). -->

- **Nested group panes (`.group-pane`) remove the redundant outer gap and parent content border around child panes, while keeping each child pane's own `L2` card border.**
  Strip the parent `.horizon-layout-tabgroup__content` border/background and nested `.horizon-layout` root padding so the child pane(s) sit flush inside the parent `Group` `L2` card with zero extra perimeter gap; both unsplit and split child panes retain their own `L2` card border (`--hl-border-layer-2`, `--hl-frame` when focused), padding, and radius (`var(--hl-pad)` between split siblings).
  Why: *inferred:* avoids double-bordered outer gaps while keeping child panes clearly framed inside a group.
  <!-- 2026-12-26: "for groups im thinking we could remove the gap around the child pane. thoughts?" -->
  <!-- 2026-12-27: "i think we should still have a border around the child pane." -->

## Color

- **Never hardcode bare hex colors in component `<style>` blocks; consume `--hl-layer-*`, `--hl-border-*`, `--hl-fg`, `--hl-muted`, and `--hl-frame` (hex allowed only as fallbacks inside `var(..., #...)`).**
  Dark mode climbs monotonically inward (`L0 < L1 < L2 < L3-muted < L3`; nested `.group-pane` stays transparent inside the parent `L2` card unless opt-in `insetHierarchy` is enabled). Reserve `--hl-local-accent` / `--hl-theme-accent` for focus rings, active tab top edge, open menu triggers, drop hints, and hovered/active resize handles—never passive surface fills. Semantic tones (`success`, `warning`, `danger`) stay scoped to tab status indicators and badges. Enforced by `src/lib/design-taste.smoke.ts`.
  Why: *inferred:* keeps dark/light themes and custom presets consistent without bypassing the elevation ladder.
  <!-- 2026-12-26: "i would also like to add a rule about color and formalize how these layers / inset heirarchy works." -->

- **Pane view toolbars use `--hl-toolbar-bg`, the midpoint between the `L0` body and the `L2` pane card, so they sit darker than the pane body and the active tab.**
  Why: keeps the address/editor strip from reading as a second active-tab pill.
  <!-- 2026-12-30: "lets make the toolbars darker. somewhere between the body and the pane bg" -->

- **The default solid wallpaper follows the active color scheme: dark uses the solid black bed, light uses the light `L0` bed. Chosen photo wallpapers stay as selected.**
  Why: light glass is white-alpha, so a black bed turns gutters and chrome into dark gaps under a washed pane.
  <!-- 2026-12-30: "realizing we need better support for light mode" -->

## Typography & Iconography

- **All chrome action icons across the status bar, workspace bar, and pane tab bars use `size={12}`, `strokeWidth={2}`, `--hl-muted` at rest → `--hl-fg` on hover, and `--hl-radius` hover plates.**
  Exception: `11px` inline overflow counter chevrons (`chevron-left` / `chevron-right` in `src/lib/TabGroup.svelte`). Enforced by `src/lib/design-taste.smoke.ts`.
  Why: *inferred:* keeps top-level shell chrome and pane chrome visually unified as one system.
  <!-- 2026-12-26: "lets make sure the icons in the statusbar are the same size and style as the ones in the tab bar." -->

## Spacing & layout

- **All pane-to-pane gutters (horizontal and vertical) use symmetric `--hl-pane-half-gap` margins totaling `var(--hl-pad)`, with no visible border or grab-handle line in the gutter at rest (resizer handles stay `opacity: 0` until hover, drag, or `:focus-visible`).**
  Keep radii concentric: `R_L3 = var(--hl-radius)`, `R_L2 = var(--hl-radius-layer-2)`, `R_L1 = var(--hl-radius-layer-1)`. Corner radius `0` squares every layer. Enforced by `src/lib/design-taste.smoke.ts`.
  Why: *inferred:* keeps split separation clean without noisy grid lines bisecting gutters.
  <!-- 2026-12-26: "we should also make the gaps between the panes consistent with no visible grab handle border between them" -->

- **The root pane (`L0`) fills the viewport edge-to-edge in the darkest on-theme surface (or wallpaper/mesh) with no rounded corners or border, carrying the top status bar with `padding: var(--hl-pad) var(--hl-pad) 0`. Workspace tabs, `+`, and trailing mini-card actions share the pane tab-bar contract, and gaps between `+`, tab viewport, and `...` are all uniform `var(--hl-tab-gap)`.**
  Why: the base layer is the fractal root pane that wraps all child cards; uniform `var(--hl-tab-gap)` prevents double-stacked gaps when the drag spacer collapses on overflow.
  <!-- 2026-12-26: "now lets add padding to the status bar so it respects the gaps around the viewport." / "What if we were to treat the status bar as just another tab bar" / "lets try it." -->
  <!-- 2026-12-27: "lets make sure the gaps between the +, counter, and ellipsis are consistent." / "the base layer (the layer furthest back) should always be black with no rounded corners or border." / "the background can be on-theme. wont always be black, just darkest in the palette." -->

- **Empty pane launchers (`EmptyPane.svelte`) always stack actions vertically (`grid-template-columns: 1fr`, `max-width: 16rem`), never expanding into 2-column or 4-column horizontal rows.**
  Why: keeps the empty-pane action list scannable and consistent at every split width.
  <!-- 2026-12-27: "lets make the empty pane launcher vertical instead of horizontal." -->

## Motion

- **Edge-mounted overflow indicators enter and exit with a directional slide matching their edge (`x: -12` left, `x: +12` right, `160ms` `cubicOut`), scaled down/disabled under `motion="reduced"|"none"` and `prefers-reduced-motion: reduce`.**
  Why: *inferred:* directional motion signals which edge items overflowed off instead of popping in abruptly.
  <!-- 2026-12-26: "lets animate the in/out transition of the counter. have it swoop in from the left or right depending on what side its on." -->

## Interaction

- **In scrollable tab strips, place the `+` (add) button directly after the clipped tab viewport on the left; overlay `< N` and `N >` overflow counters on top of the scrolling tabs (zero layout shift) with eased `mask-image` gradient fades and directional drop shadows (`[ < N | tabs | N > ] [ + ]`).**
  Why: keeps the add action adjacent to the list it appends to, prevents the tab row from jumping when counters enter/exit, and fades overflowed tabs smoothly in both solid and frosted glass modes.
  <!-- 2026-12-26: "lets also move the + button to the left, next to the tabs. make it sticky on overflow, left of the counter." -->
  <!-- 2026-12-27: "i think we should have the counter render ontop of the tabs instead of beside the tabs if that makes sense. it doesnt need to be relative or alter the position of the tabs at all. use shadows/gradient for the tab overflow." -->

- **Clicking a horizontal overflow counter always scrolls by the exact pixel delta required to bring the next partially clipped or off-screen item fully into view—never a fixed percentage jump.**
  Why: scroll enough so the next tab is fully in view.
  <!-- 2026-12-26: "when clicking it, it should scroll enough so the next tab is fully in few." -->

- **When a pane header exposes 2+ secondary pane-level actions (split directions, pane/tab/window fullscreen), collapse them into a single `ellipsis` trigger button (`size={12}`) opening a dropdown menu on click rather than lining up multiple icon buttons.**
  Why: *inferred:* eliminates repeating icon clutter and visual ambiguity across every split pane header.
  <!-- 2026-12-26: "lets collapse the three buttons on the right into a single ellipsis button with a context menu on click." -->

- **Grouped panes show a tab bar even with one tab. Ungrouped panes hide the tab bar and reclaim that height. Super+G groups; Super+Shift+G ungroups; adding a second tab regroups the pane.**
  Why: Horizon keeps grouped chrome as the default, and ungrouped is an explicit pane state (ADR-0020).
  <!-- 2026-12-30: "i think we should include it here, but with grouped as the default." -->
  <!-- 2027-01-01: "keep Super+G as the group chord for each child and move ungrouping to Super+Shift+G" + flush ungrouped pane (no padding, gap, border, background). -->

