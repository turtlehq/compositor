# Tailwind CSS v4 Coverage Matrix (QML Target)

Living reference of Tailwind CSS v4 utility coverage in `svelte-qml`. The **Web** target loads Tailwind CSS directly; the **Desktop (QML)** target translates utilities via `src/tw.js` and `src/layout.js`.

**Status legend:**
- `supported` — implemented in `src/tw.js` / `src/layout.js`
- `partial` — core utilities implemented; subset of full CSS spec
- `requires-qsb` — needs custom compiled `.qsb` RHI fragment shaders (`qt6-shadertools` / `qsb`, not installed in VM)
- `n/a` — web/document-only; not applicable to Qt Quick scene graph

---

## Core Concepts & Variants

| Feature | Status | Notes |
| --- | --- | --- |
| Colors (full 22-family v4 palette + `/alpha` + `[#hex]`) | supported | All 22 Tailwind palettes (`50`–`950`), `white`, `black`, `transparent` |
| `hover:` / `active:` | supported | `HoverHandler` / `TapHandler` / `MouseArea` |
| Responsive (`sm:`, `md:`, `lg:`, `xl:`, `2xl:`) | supported | Viewport width breakpoints `640`–`1536` |
| `focus:` / `disabled:` | supported | `activeFocusChanged` (`TextInput`/`TextEdit`/`Item`) + `disabled` attribute |
| `motion-safe:` / `motion-reduce:` | supported | Follows the system in Qt 6.12 and later (`src/theme/motion.js`) |
| `dark:` | supported | `setColorScheme('dark' \| 'light')` |
| `group-hover:` / `group-active:` / `group-focus:` / `group-data-[…]:` | supported | From the nearest `group`; `group-hover/name:` from the nearest `group/name` |
| Inherited text styles | partial | A `<text>` or `<icon>` takes `text-<color>`, size, weight and `whitespace-*` from its parent, but not from further up |
| Arbitrary values (`[...]`) | partial | Spacing, sizing, colors, font-family, aspect-ratio, rotate |

## Layout

| Property | Status | Notes |
| --- | --- | --- |
| `aspect-ratio` | supported | `aspect-square`, `aspect-video`, `aspect-[w/h]` |
| `display` | partial | `flex`, `grid`, `hidden` |
| `overflow` | supported | `overflow-hidden`, `overflow-visible`, `overflow-auto/scroll`, `overflow-x/y-auto/scroll` (`Flickable`) |
| `position` | supported | `relative`, `absolute` |
| `top / right / bottom / left` | supported | `top-*`, `right-*`, `bottom-*`, `left-*`, `inset-*`, `inset-x/y-*`, `left-1/2` and the like in `layout.js` |
| `visibility` | supported | `visible`, `invisible` |
| `z-index` | supported | `z-*` |
| `object-fit` | supported | `object-fill/contain/cover/scale-down/none` → `Image.fillMode` |
| `object-position` | supported | `object-center/top/bottom/left/right/left-top/...` → `Image` alignment |
| `columns`, `break-*`, `box-decoration-break`, `box-sizing`, `float`, `clear`, `isolation`, `overscroll-behavior` | n/a | Document/browser flow |

## Flexbox & Grid

| Property | Status | Notes |
| --- | --- | --- |
| `flex-basis`, `flex-direction`, `flex-wrap`, `flex`, `flex-grow`, `flex-shrink` | supported | Pure-JS solver in `src/layout.js` |
| `order` | supported | `order-*`, `order-first/last/none`, negative order |
| `grid-template-columns`, `grid-column` | supported | `grid-cols-1..12`, `col-span-1..12/full` |
| `grid-template-rows`, `grid-row` | supported | `grid-rows-1..12`, `row-span-1..12/full` with 2D placement |
| `gap` (`gap-*`, `gap-x-*`, `gap-y-*`) | supported | Flex & Grid |
| `justify-content`, `align-content`, `align-items`, `align-self` | supported | Flex & Grid |
| `justify-items`, `justify-self`, `place-content`, `place-items`, `place-self` | supported | Grid & Flex alignment |
| `grid-auto-flow`, `grid-auto-columns`, `grid-auto-rows` | planned | Tier 3 |

## Spacing & Sizing

| Property | Status | Notes |
| --- | --- | --- |
| `padding` (`p`, `px`, `py`, `pt`, `pr`, `pb`, `pl`) | supported | Scale + arbitrary |
| `margin` (`m`, `mx`, `my`, `mt`, `mr`, `mb`, `ml`, negative) & `space-x/y-*` | supported | Scale + arbitrary |
| `width`, `min-width`, `max-width`, `height`, `min-height`, `max-height`, `size` | supported | Scale, `full`, `auto`, fractions (`w-1/2`, `h-2/3`, etc.), arbitrary |
| `inline-size`, `block-size` logical aliases | supported | `inline-*`, `block-*`, `min/max-inline/block-*` |

## Typography

| Property | Status | Notes |
| --- | --- | --- |
| `font-family` | supported | `font-sans`, `font-serif`, `font-mono`, `font-[...]` |
| `font-size` | supported | `text-xs`–`text-9xl`, `text-[N]` |
| `font-style` | supported | `italic`, `not-italic` |
| `font-weight` | supported | `font-thin`–`font-black` |
| `letter-spacing` | supported | `tracking-tighter`–`tracking-widest` |
| `text-align` | supported | `text-left`, `text-center`, `text-right`, `text-justify` |
| `color` | supported | `text-<color>` on `<text>` |
| `text-decoration-line` | supported | `underline`, `line-through`, `overline`, `no-underline` |
| `line-height` | supported | `leading-none..loose` / `leading-[N]` → `lineHeight` |
| `line-clamp` | supported | `line-clamp-1..N`, `line-clamp-none` → `maximumLineCount` + `elide` |
| `text-transform` | supported | `uppercase`, `lowercase`, `capitalize`, `normal-case` → `font.capitalization` |
| `user-select` | supported | `select-text`, `select-none`, `select-all`, `select-auto`. Unlike a browser, off until a class turns it on. Mouse, keyboard and touch (`src/selection.js`) |
| `text-overflow` | supported | `truncate`, `text-ellipsis`, `text-clip` → `elide` |
| `text-wrap`, `white-space`, `word-break`, `overflow-wrap` | supported | `text-wrap/nowrap`, `whitespace-normal/nowrap`, `break-normal/words/all` → `wrapMode` |
| `vertical-align` | supported | `align-top/middle/bottom` → `verticalAlignment` |
| `font-variant-numeric` | supported | `tabular-nums`, `normal-nums` → `font.features` (Qt 6.7+) |
| `font-smoothing`, `font-stretch`, `font-feature-settings`, `list-style-*`, `text-decoration-color/style/thickness`, `text-underline-offset`, `text-indent`, `tab-size`, `hyphens`, `content` | n/a | Limited/no Qt `Text` equivalent |

## Backgrounds & Borders

| Property | Status | Notes |
| --- | --- | --- |
| `background-color` | supported | `bg-*` |
| `background-image` (linear gradients) | supported | `bg-gradient-to-*` / `bg-linear-to-*`, `from-*`, `via-*`, `to-*` (`Gradient` + `GradientStop`) |
| `border-radius` (uniform & per-corner) | supported | `rounded-*`, `rounded-t/b/l/r/tl/tr/bl/br-*`, `rounded-[N]` (Qt 6.7+ native) |
| `border-width` (uniform & per-side) | supported | `border`, `border-N`, `border-t/r/b/l/x/y` (overlay edge bars) |
| `border-color` | supported | `border-<color>` |
| `ring-*` & `outline-*` | supported | `ring-*`, `ring-offset-*`, `outline-*`, `outline-offset-*`, `outline-none` |
| `border-style` (`solid` / `dashed` / `dotted`) | supported | `QtQuick.Shapes` `ShapePath` + `PathRectangle` overlay |
| `background-attachment/clip/origin/position/repeat/size` | n/a | CSS box-model background image rules |

## Effects & Filters

| Property | Status | Notes |
| --- | --- | --- |
| `box-shadow` | supported | `shadow-none`–`shadow-2xl` via `MultiEffect`; tuned in `src/fx-tokens.js` on QML, Tailwind itself on Web |
| `opacity` | supported | `opacity-0`–`opacity-100` |
| `blur` | supported | `blur-none`–`blur-3xl` calibrated to Tailwind CSS |
| `brightness`, `contrast`, `saturate` | supported | Via `MultiEffect` |
| `grayscale` & `sepia` | supported | `grayscale`/`grayscale-0` (`saturation`), `sepia`/`sepia-0` (`colorization`) |
| `text-shadow` & `drop-shadow` | supported | `text-shadow-*` (`Text.Raised`), `drop-shadow-*` (`MultiEffect`) |
| `backdrop-filter` (`backdrop-blur-*`) | supported | `ShaderEffectSource` + `MultiEffect` against previous sibling |
| `mask-*` (directional fade masks) | supported | `mask-t/b/l/r-from-N%`, `mask-none` (`MultiEffect.maskEnabled` + gradient `ShaderEffectSource`) |
| `hue-rotate`, `invert`, `mix-blend-mode` | requires-qsb | Not exposed on Qt 6 `MultiEffect`; requires compiled `.qsb` fragment shaders |

## Transitions, Animation & Transforms

| Property | Status | Notes |
| --- | --- | --- |
| `transition-property`, `transition-duration` | supported | `NumberAnimation` / `ColorAnimation`: colors, opacity, scale, rotation and translate, not sizes |
| `transition-timing-function` | supported | `ease-linear/in/out/in-out` → `Easing.*` |
| `transition-delay` | supported | `delay-*` → `SequentialAnimation` + `PauseAnimation` |
| `rotate`, `scale` | supported | `rotate-*`, `scale-*` |
| `translate` | supported | `translate-x-*`, `translate-y-*`, also `-full` and `-1/2` of the element → `Translate` transform |
| `transform-origin` | supported | `origin-*` → `Item.transformOrigin` |
| `animation` (`animate-spin/pulse/bounce/none`) | supported | `RotationAnimation` / `SequentialAnimation` |
| `skew` | supported | `skew-x-*`, `skew-y-*` (`Matrix4x4` transform) |
| `rotate-x` / `rotate-y` (3D) & `zoom` | supported | `Rotation` (X/Y axes) & `scale` |
| `perspective`, `backface-visibility`, `transform-style` | n/a | Qt Quick 2D scene graph has fixed projection; use Qt Quick 3D for true 3D camera perspective |

## Interactivity, Tables, SVG & Accessibility

| Property | Status | Notes |
| --- | --- | --- |
| `cursor` | supported | `cursor-pointer/default/text/not-allowed/grab/grabbing/move/wait/crosshair/help/none` |
| `pointer-events` | supported | `pointer-events-none`, `pointer-events-auto` → `enabled` |
| `scroll-*`, `scrollbar-*` | partial | `Flickable` scrolling live via `overflow-auto/scroll`; custom scrollbars future |
| `SVG` (`<svg>`, `<path>`, `fill`, `stroke`, `stroke-width`) | supported | `QtQuick.Shapes` `Shape` + `ShapePath` + `PathSvg` (scaled by `viewBox`) |
| `Tables` (`border-collapse`, `border-spacing`, `table-layout`, `caption-side`) | n/a | HTML table model |
| `accent-color`, `appearance`, `caret-color`, `color-scheme`, `field-sizing`, `resize`, `touch-action`, `will-change`, `forced-color-adjust` | n/a | Browser/DOM-only |

---

## Implementation Plan

1. **Batch 1 (Tier 2 — `src/tw.js`):**
   - Full Tailwind v4 22-family color palette (`slate`, `gray`, `zinc`, `neutral`, `stone`, `red`, `orange`, `amber`, `yellow`, `lime`, `green`, `emerald`, `teal`, `cyan`, `sky`, `blue`, `indigo`, `violet`, `purple`, `fuchsia`, `pink`, `rose`)
   - Typography: `text-6xl..9xl`, `text-justify`, `overline`, `no-underline`, `leading-*`, `uppercase`/`lowercase`/`capitalize`/`normal-case`, `truncate`/`text-ellipsis`/`text-clip`, `line-clamp-*`, `whitespace-*`, `break-*`, `align-top/middle/bottom`, `tabular-nums`/`normal-nums`
   - Filters & FX: `grayscale`, `grayscale-0`, `shadow-2xl`, `blur-[Npx]`
   - Transforms & Transitions: `origin-*`, `ease-linear/in/out/in-out`, `translate-x-*`, `translate-y-*`
   - Media & Interactivity: `object-contain/cover/fill/none/scale-down`, `cursor-*`, `pointer-events-none/auto`, `xl:`/`2xl:` breakpoints
2. **Batch 2 (Tier 2 — `src/layout.js` + `src/tw.js`):**
   - `order-*` (`order-first`, `order-last`, `order-none`, `order-1..12`)
   - Fractional widths/heights (`w-1/2`, `w-1/3`, `w-2/3`, `w-1/4`, `w-3/4`, `w-1/5`..`w-11/12`, `h-1/2`, etc.)
   - Absolute positioning offsets (`top-*`, `right-*`, `bottom-*`, `left-*`, `inset-x-*`, `inset-y-*`)
   - Grid & alignment: `grid-rows-1..12`, `row-span-1..12/full`, `justify-items-*`, `justify-self-*`, `place-content-*`, `place-items-*`, `place-self-*`
3. **Batch 3 (Tier 3 — Future):**
   - Scrollable containers (`overflow-auto/scroll` via `Flickable`)
   - Linear gradients (`bg-gradient-to-*`, `from/via/to-*`)
   - Per-side borders / per-corner radii / `ring-*`
   - `backdrop-blur-*` & `animate-*`
