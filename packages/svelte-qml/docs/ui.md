# Styled components (`src/ui`)

`src/bits` has the parts that do the work: opening, focus, keys. `src/ui` has components
that also look right, with the names and props of [shadcn-svelte](https://shadcn-svelte.com).
Both run in Qt and in the browser and take their colors from the system's theme.

| Component | Notes |
| --- | --- |
| `Button` | `variant`: default, destructive, outline, secondary, ghost, link. `size`: default, sm, lg, icon, icon-sm, icon-lg. `buttonVariants()` gives the classes alone |
| `Badge` | `variant`: default, secondary, destructive, outline; `href` makes it a link button. `badgeVariants()` gives the classes alone |
| `Input`, `Textarea` | `bind:value` |
| `Label` | `for` focuses a field or clicks another element by `id` |
| `Separator`, `Skeleton`, `Spinner` | `Spinner` wraps `TurtleLoader` with the default `Loading` label and `role="status"` |
| `TurtleLoader` | The Turtle mark with a highlight travelling around its tiles. `duration` (ms, default 1400), `label` for `role="status"`; shows the static mark when reduced motion is requested |
| `AspectRatio` | `ratio` (e.g. `16 / 9`) |
| `Progress` | `value`, `min`, `max`; `null` for indeterminate |
| `Toggle` | `bind:pressed`, `variant`: default, outline, `size`: default, sm, lg. `toggleVariants()` gives the classes alone |
| `ToggleGroup` | `Root` (`type`: single or multiple, `bind:value`, `variant`, `size`), `Item` |
| `RadioGroup` | `Root` (`bind:value`), `Item` |
| `Accordion` | `Root` (`type`: single or multiple, `bind:value`), `Item`, `Header`, `Trigger` (rotating chevron), `Content` |
| `Collapsible` | `Root` (`bind:open`), `Trigger`, `Content` |
| `Avatar` | `Root` (`bind:loadingStatus`), `Image`, `Fallback` |
| `Alert` | `Root` (`variant`: default, destructive), `Title`, `Description`. `alertVariants()` gives the classes alone |
| `Card` | `Root`, `Header`, `Title`, `Description`, `Action`, `Content`, `Footer` |
| `Carousel` | `Root` (`orientation`, `opts`, `setApi`), `Content`, `Item`, `Previous`, `Next` |
| `Chart` | `Container` (`config`), `Tooltip`, `BarChart`, `LineChart`, `AreaChart` (`data`, `xKey`, `series`, `width`, `height`) |
| `DataTable` | `DataTable` (`data`, `columns`, `filterPlaceholder`, `enableSelection`, `bind:selected`, `pageSize`), `FlexRender`, `createSvelteTable`, `renderSnippet` |
| `Drawer` | `Root` (`bind:open`, `direction`), `Trigger`, `Portal`, `Overlay`, `Content` (drag handle to dismiss on `top`/`bottom`), `Header`, `Footer`, `Title`, `Description`, `Close` |
| `Form` | `createForm({ initialValues, validate, onSubmit })`, `Field`, `Control`, `Label`, `Description`, `FieldErrors`, `Fieldset`, `Legend`, `Button` |
| `NativeSelect` | `Root` (`bind:value`, `placeholder`), `Option` (`value`, `label`, `disabled`), `OptGroup` (`label`, `disabled`) |
| `Breadcrumb` | `Root`, `List`, `Item`, `Link`, `Page`, `Separator`, `Ellipsis` |
| `Table` | `Root`, `Header`, `Body`, `Footer`, `Row`, `Head`, `Cell`, `Caption` |
| `Kbd` | `Root`, `Group` |
| `Empty` | `Root`, `Header`, `Media` (`variant`: default, icon), `Title`, `Description`, `Content` |
| `Item` | `Root` (`variant`: default, outline, muted; `size`: default, sm), `Group`, `Separator`, `Media` (`variant`: default, icon, image), `Content`, `Title`, `Description`, `Actions`, `Header`, `Footer` |
| `ButtonGroup` | `Root` (`orientation`), `Separator`, `Text` |
| `InputGroup` | `Root`, `Addon` (`align`), `Button`, `Text`, `Input`, `Textarea` |
| `Field` | `Set`, `Legend` (`variant`: legend, label), `Group`, `Field` (`orientation`, `invalid`), `Content`, `Label`, `Title`, `Description`, `Separator`, `Error` (`errors`) |
| `Toaster`, `toast` | Sonner-shaped notifications: `toast()`, `.message`, `.success`, `.info`, `.warning`, `.error`, `.loading`, `.dismiss`. `<Toaster position closeButton duration />` |
| `Resizable` | `PaneGroup` (`direction`, `onLayout`), `Pane` (`defaultSize`, `minSize`, `maxSize`), `Handle` (`withHandle`, `step`), `Grip` (`src/ui/resizable/Grip.svelte` — reusable gradient resize handle for panes and sidebars) |
| `PopupMenu` | `src/ui/menu/PopupMenu.svelte` — declarative floating/context menu with `backdrop-blur-2xl backdrop-saturate-150`, optional `<portal>` + scrim catcher, non-truncating single-line rows, and icon/hint/danger styling |
| `Switch`, `Checkbox` | `bind:checked`; `Checkbox` also has `bind:indeterminate` |
| `Tabs` | `Root`, `List`, `Trigger`, `Content` |
| `DropdownMenu`, `ContextMenu`, `Menubar` | `Root`, `Trigger`, `Content`, `Item` (`variant="destructive"`), `CheckboxItem`, `RadioGroup`, `RadioItem`, `Sub`, `SubTrigger`, `SubContent`, `Label`, `Separator`, `Shortcut` |
| `NavigationMenu` | `Root` (`viewport={false}` gives each item a panel of its own), `List`, `Item`, `Trigger`, `Content`, `Link`, `Indicator`; `navigationMenuTriggerStyle()` for a link in the row |
| `HoverCard` | `Root`, `Trigger`, `Content`: Bits UI's Link preview |
| `Popover` | `Root`, `Trigger` (`openOnHover`), `Content`, `Close` |
| `Tooltip` | `Root`, `Trigger`, `Content` (with an arrow), and `Provider` for one delay for all of them. It also works without a `Provider` |
| `Slider` | `bind:value`: a number, or a list for several thumbs. `step` can be a list of values; `orientation` |
| `Command` | `Root`, `Input`, `List`, `Empty`, `Group` (`heading`), `Item`, `LinkItem`, `Separator`, `Shortcut`, `Loading`, and `Dialog` for one over the page |
| `Calendar` | `bind:value`: a `CalendarDate`, or a list with `type="multiple"`. `captionLayout`: label, dropdown, dropdown-months or dropdown-years. `numberOfMonths`, `minValue`, `maxValue`, `isDateUnavailable`, `day` to draw a day yourself |
| `RangeCalendar` | The same, with `{ start, end }` as its value |
| `Select` | `Root` (`type`, `bind:value`, `items`), `Trigger` (`size`), `Value` (`placeholder`), `Content`, `Item`, `Group`, `GroupHeading`, `Separator` |
| `Pagination` | `Root` (`count`, `perPage`, `bind:page`), `Content`, `Item`, `Link` (`page`, `isActive`), `PrevButton`, `NextButton`, `Ellipsis` |
| `InputOTP` | `Root` (`maxlength`, `bind:value`), `Group`, `Slot` (`cell`), `Separator`: Bits UI's PIN input |
| `ScrollArea` | `orientation`: vertical, horizontal or both. `type`: hover, scroll, auto or always. `ScrollAreaScrollbar` for one of your own |
| `Dialog` | `Root`, `Trigger`, `Content` (`showCloseButton`), `Header`, `Footer`, `Title`, `Description`, `Close`. `Content` brings the dark layer |
| `AlertDialog` | The same, with `Cancel` and `Action`. `Action` doesn't close it: set `open` when what it does is done |
| `Sheet` | A dialog that slides in: `side` is left, right, top or bottom |
| `Trace` | `Root`, `Line` (`status`), `Icon`, `Title`, `Collapsible`, `CollapsibleTrigger`, `CollapsibleContent`, plus subagent parts: `Status` (`status`, `label`, `showLabel`), `Meta` (`durationMs`, `steps`, `tokens`, `diffstat`, `detail`), `Output` (`text`, `stream`: stdout, stderr, `streaming`, `showCopy`), `Failure` (alias `Error`: `title`, `message`, `detail`, `code`), `Approval` (`status`: waiting, granted, declined; `preview`, `busy`, `onapprove`, `ondecline`), `Cancelled` (`reason`: cancel, timeout, step-budget), `Result` (`envelope` or `status`/meta fallbacks), `Tool` (`name`, `summary`, `status`, `input`, `output`, `open`), `Run` (`status`, meta, `collapsible`, `open`), and the data-driven `RunTree` (`events` + `initial` or a `node`, `open` for the root card, `showStatus` to show or hide status labels, `showPendingApproval` to hide the non-interactive pending approval child when the host renders its own approval card, folded with `foldTraceEvents` over `LaneRunEvent`). `createTraceStore(initial)` accumulates streamed events one `applyTraceEvent` call at a time and exposes `node`, `push`, `reset`, `subscribe`. `sessionRunNodes(messages, { status, error })` maps turtle-agent chat messages to aligned run nodes and `activeRunIndex(...)` marks the live run |
| `CodeBlock` | `Root` (`size`: default, sm), `Header`, `Content` (`code`, `lang`, `wrap`, `error`, `showCopy`) |
| `Message` | `Root` (`align`: start, end), `Content` |
| `Bubble` | `Root` (`align`, `variant`: default, muted), `Content` |
| `MessageScroller` | `Provider` (`autoScroll`), `Root`, `Viewport`, `Content` (`busy`), `Item` (`messageId`, `scrollAnchor`), `Button` |
| `Sidebar` | Below |

`cn()` joins classes; a later one wins over an earlier one for the same thing. Every
component passes its `class` through it, so `<Button class="h-7">` is 28 px high.

## Differences from shadcn-svelte

- Put text in `<text>` and icons in `<icon name="plus" class="size-4" />`. Loose text in a
  button isn't drawn in Qt.
- `[&>svg]:size-4`, `peer-*`, `has-*`, `focus-visible:`, `after:`, `first:` and `last:` do
  nothing in Qt. Keyboard focus has a ring of its own there.
- `InputOTP` has a rounded cell for each digit and `ButtonGroup` keeps rounded buttons with
  gaps, not joined strips: Qt has no `first:` and `last:`.
- `Table` uses flex rows with ARIA table roles (`flex-1 min-w-0` columns by default; override
  a column with `w-* flex-none`), because Qt has no HTML `<table>` layout.
- `Toaster` and `toast` are built on svelte-qml's `<portal>` and `Presence` rather than
  `svelte-sonner`.
- `Resizable` (`PaneGroup`, `Pane`, `Handle`) is built in-tree rather than `paneforge`;
  non-last panes are sized in pixels from the group width minus the 8 px handles, and the
  last pane takes `flex-1`.
- Sizes don't animate (see [motion.md](motion.md)): the sidebar's panel slides, and the
  page beside it takes its new width at once. `Accordion` and `Collapsible` open at once.
- **Layer-2 AI primitives** (`Trace`, `CodeBlock`, `Message`, `Bubble`, `MessageScroller`) follow [shadcn AI Elements](https://www.shadcn-svelte.com/docs/ai-elements) shapes; Qt uses `scroll` + `#platform` scrolling (see `src/ui/message-scroller/`). Fixtures: `test/qml/AiKitApp.svelte`, `test/qml/TraceApp.svelte`, `test/qml/TraceLiveApp.svelte`; integration: `examples/agent/` (TRL-41) and `examples/trace/` (`just trace`, `just trace-web`). The trace demo streams recorded `LaneRunEvent`s from `examples/trace/server.js` over SSE and falls back to scripted playback when the server is down.
- All 56 components in shadcn-svelte's `registry:ui` catalog are present. The 6 non-DOM ones
  are built in-tree with zero web-only dependencies: `Drawer` adds pointer-capture drag-to-dismiss
  over `Dialog`; `Carousel` slides without Embla; `DataTable` is a lightweight helper over
  `Table` without TanStack Table; `Chart` draws with `<box>` bars and `<svg>`/`<path>` without
  LayerChart; `Form` uses `createForm()` without Superforms/Formsnap (Qt has no HTML `<form>`);
  and `NativeSelect` wraps `Select` with declarative `Option`/`OptGroup` children (Qt has no
  HTML `<select>`).

## Combobox

As in shadcn, it is a Popover with a Command in it:

```svelte
<Popover.Root bind:open>
  <Popover.Trigger>
    {#snippet child({ props })}
      <Button {...props} variant="outline"><text>{fruit || 'Choose a fruit'}</text></Button>
    {/snippet}
  </Popover.Trigger>
  <Popover.Content class="w-48 p-0" align="start">
    <Command.Root class="bg-transparent h-auto">
      <Command.Input placeholder="Search" />
      <Command.List>
        <Command.Empty><text>Nothing found</text></Command.Empty>
        <Command.Group>
          {#each fruits as name (name)}
            <Command.Item value={name} onSelect={() => { fruit = name; open = false }}><text>{name}</text></Command.Item>
          {/each}
        </Command.Group>
      </Command.List>
    </Command.Root>
  </Popover.Content>
</Popover.Root>
```

## Date picker

As in shadcn, it is a Popover with a Calendar in it. For a date that can be typed too, use
`DatePicker` from `src/bits`.

```svelte
<Popover.Root bind:open>
  <Popover.Trigger>
    {#snippet child({ props })}
      <Button {...props} variant="outline"><text>{day ? dateFormat().long(day) : 'Pick a date'}</text></Button>
    {/snippet}
  </Popover.Trigger>
  <Popover.Content class="w-auto p-0" align="start">
    <Calendar bind:value={day} onValueChange={() => (open = false)} />
  </Popover.Content>
</Popover.Root>
```

`dateFormat()` comes from `#platform`.

## Sidebar

```svelte
<Sidebar.Provider bind:open>
  <Sidebar.Root collapsible="icon">
    <Sidebar.Content>
      <Sidebar.Group>
        <Sidebar.GroupLabel><text>Today</text></Sidebar.GroupLabel>
        <Sidebar.Menu>
          <Sidebar.MenuItem>
            <Sidebar.MenuButton isActive tooltip="Reading list" onclick={open}>
              <icon name="message-square" class="size-4 shrink-0" />
              <text class="truncate">Reading list</text>
            </Sidebar.MenuButton>
            <Sidebar.MenuAction showOnHover aria-label="Delete"><icon name="trash" class="size-3.5" /></Sidebar.MenuAction>
          </Sidebar.MenuItem>
        </Sidebar.Menu>
      </Sidebar.Group>
    </Sidebar.Content>
  </Sidebar.Root>
  <Sidebar.Inset><Sidebar.Trigger /> … </Sidebar.Inset>
</Sidebar.Provider>
```

- `Root`: `collapsible` is offcanvas, icon or none; `variant` is `sidebar`, `floating`, `inset`, or `glass`;
  `side` is left or right; `resizable` adds a draggable resize edge using `Resizable.Grip`.
- `Provider`: bindable `width` (`bind:width`, clamped by `minWidth`/`maxWidth`), plus `iconWidth` and
  `mobileWidth` in pixels. Below `mobileBelow` (768) the sidebar becomes a sheet over the page.
  `shortcut` is `b`, with Cmd or Ctrl.
- Inside it, `useSidebar()` gives `open`, `isMobile`, `toggle()` and `setOpenMobile(false)`.
  The sheet stays open after a choice, as in shadcn; call the last one to close it.
- Whether it was open isn't remembered. Save it from `onOpenChange`.

`examples/Sidebar.svelte` is a list of chats with search, folding groups and deleting.

## Backdrop blur, filters, and edge masks

Use core Tailwind utility classes in `src/tw.js` (mirrored in `src/web-classes.js` for the browser)
instead of custom QML effects:

- **Live backdrop blur:** `backdrop-blur-*` (`sm`, `md`, `lg`, `xl`, `2xl`, `3xl`, `[Npx]`). On Qt
  this uses a portal-aware, scrim-skipping live scene capture (`mapToItem`) with rounded-corner
  masking parented inside the scene graph so `MultiEffect` renders cleanly behind floating menus,
  dialogs, and glass sidebars.
- **Backdrop filters:** `backdrop-saturate-*` and `backdrop-contrast-*`.
- **Edge-fade masks:** `mask-l-from-[Npx]`, `mask-r-from-[Npx]`, `mask-t-from-[Npx]`,
  `mask-b-from-[Npx]`, combinable on a single element for dual-edge fades, plus `mask-none` to clear.

Apps must not reach for raw `Qt.*`, `createQmlObject`, `ShaderEffectSource`, `MultiEffect`, or
`.layer.effect` / `.layer.enabled` — `just verify-static` enforces `max_app_qt_leaks: 0`.

## Declarative contributions (menus & settings)

`@turtle/svelte-qml/contributions.js` provides renderer-agnostic registries (ADR-0019) so domain
modules declare menu commands and settings schemas as data while the host shell owns one
`<PopupMenu>`, one `<SettingsDialog>`, persistence, and validation:

- **`createMenuRegistry()`**
  - `register({ id, region | regions, group, priority, title, when, items }, { replace })` → returns idempotent `dispose()`
  - `resolve(regionOrChain, ctx, opts)` → `{ title, items }` sorted by `priority` then registration order, with automatic separators between groups/regions and leading/trailing/consecutive separator collapsing
  - `list(region?)`, `unregister(id)`, `subscribe(fn)`, `clear()`
- **`createSettingsRegistry()`**
  - `register({ id, section | sections, fields | schema }, { replace })` → rejects duplicate section IDs, duplicate field keys, invalid `scope` (`'component' | 'global' | 'workspace' | 'pane' | 'tab' | 'lens'`), or invalid `menuMode` (`'toggle' | 'radio' | 'cycle'`); validates `select` options; returns idempotent `dispose()`
  - `getSections()`, `getSectionGroups()`, `getSchema({ section, scope, surface, platform })`, `getFieldsForSection(id, opts)`
  - `getDefaults()` (shallow-cloned arrays/objects), `schemaKeySet()`, `validateValue(key, value)`, `validatePatch(patch, { ignoreUnknown })`, `subscribe(fn)`, `clear()`
- **`projectSettingsToMenuItems(fields, ctx)`**
  - Projects boolean and select fields (sorted by `menuOrder`) into checkable, radio, or cycle menu items driven by `{ getSetting, setSetting }`
- **`registerSettingsMenuBridge(menuRegistry, settingsRegistry, specs)`**
  - Bridges declared `surfaces` into matching `menuRegistry` regions and optionally appends a deep-link footer (`ctx-open-settings-<sectionId>`) that calls `ctx.openSettings(sectionId)`; returns idempotent `dispose()`

```js
import { createMenuRegistry, createSettingsRegistry } from '@turtle/svelte-qml/contributions.js'

const menuRegistry = createMenuRegistry()
menuRegistry.register({
  id: 'editor.tab',
  region: 'pane.tab',
  group: 'actions',
  priority: 10,
  title: (ctx) => ctx.viewTitle,
  items: (ctx) => [{ id: 'editor-format', label: 'Format', icon: 'code', onSelect: ctx.format }]
})

const settingsRegistry = createSettingsRegistry()
settingsRegistry.register({
  id: 'editor.settings',
  section: { id: 'editor', group: 'Apps', label: 'Editor', icon: 'code', order: 200 },
  fields: [{ key: 'editorFontSize', type: 'number', label: 'Font size', default: 13, min: 10, max: 24 }]
})
```

Both registries avoid newer JS methods unsupported by Qt V4 (`.at()`, `.findLast()`, `.flatMap()`,
`.toSorted()`, `.toReversed()`, `.toSpliced()`, `structuredClone()`).

## The parts in `src/bits`

They have the names, props and `data-` attributes of [Bits UI](https://bits-ui.com), and no
look of their own.

| State | Components |
| --- | --- |
| Like Bits UI: all 43 | Accordion, Alert dialog, Aspect ratio, Avatar, Button, Calendar, Checkbox, Collapsible, Combobox, Command, Context menu, Date field, Date picker, Date range field, Date range picker, Dialog, Dropdown menu, Input, Label, Link preview, Menubar, Meter, Navigation menu, Pagination, PIN input, Popover, Progress, Radio group, Range calendar, Rating group, Scroll area, Select, Separator, Slider, Switch, Tabs, Textarea, Time field, Time range field, Toggle, Toggle group, Toolbar, Tooltip |

- **`child` needs only `props`:** `{#snippet child({ props })}<box {...props} />{/snippet}`.
- **Not there:** `name` and `form`, as there are no forms to send in Qt, and
  `hiddenUntilFound`. An accordion opens at once, as sizes don't animate in Qt.
- **Menus and other panels** go in a `Portal`; a submenu brings its own. The size of what
  opened one is in `--bits-anchor-width`, for `w-[var(--bits-anchor-width)]`.
  `forceMount`, `trapFocus`, `preventScroll`, `sticky`, `strategy`, `hideWhenDetached`,
  `collisionBoundary`, `arrowPadding`, `onFocusOutside` and `dir` do nothing.
- **Select** needs `items` (`{ value, label, disabled }`) to show the name of a value, and to
  choose by typing, before its list was ever open. `Select.Value` is Bits UI's newest part.
  **Combobox** doesn't filter: show the items that fit what its `Input` says in `oninput`.
  shadcn makes its combobox of a Popover and a Command, so `src/ui` has none; see above.
- **Popover** takes the focus and keeps Tab inside, unless the pointer resting on its trigger
  opened it (`openOnHover`): then it leaves the focus alone until it is used.
- **Tooltip:** several triggers can share one with `createTether()`, and each gives a `payload`.
- **Command** finds and sorts by the rules of Bits UI. Put items right in a `List`, `Viewport`
  or `GroupItems`: it sorts them with the `order` attribute, which works on any element in a
  flex or grid box, in Qt too. `columns` makes the arrow keys follow a grid.
- **Slider** places its own thumbs, range and ticks with `x` and `y`. Give the root a size.
- **Dialogs** take the focus, keep Tab inside and give the focus back. `Overlay` and
  `Content` go beside each other or one in the other, and have no place of their own. Without
  an `Overlay` the page behind still gets clicks.
- **Navigation menu** also closes on a press outside. With a `Viewport`, a `Content` is
  `absolute` in it, and its size is in `--bits-navigation-menu-viewport-width` and `-height`.
  A link closes the menu; `href` opens in the system's browser, as `Button`'s does.
- **Writing one:** start from `src/bits/Part.svelte` and `context.js`. Pass attachments with
  `withAttachment`: Qt's engine drops symbols from `Object.assign` and `{ ...props, [key]: fn }`.
- **PIN input:** `pasteTransformer={(text) => text.replace(/-/g, '')}`. Qt's JavaScript has
  no `replaceAll`. `pushPasswordManagerStrategy` does nothing.
- **Scroll area:** the parts have no size of their own: give a scrollbar `w-2.5` or `h-2.5`.
  Its padding is kept around the thumb. A bar that goes does so at once; to fade it, use
  `forceMount` and `data-[state=hidden]:opacity-0`.
- **Dates** are `CalendarDate`, `CalendarDateTime` and `Time` from `@internationalized/date`.
  Keep them in `$state.raw`. They are written as the system's language has it, or as `locale`
  says; Bits UI writes English unless told. Qt has no `Intl`, so in Qt the words come from
  Qt itself: Western calendar only, and no time zones by name.
- **Date and time fields:** a segment isn't a text field, so a phone doesn't open its
  keyboard for one. In a range, `Input` needs `type="start"` or `type="end"`.
- **Calendar:** `MonthSelect` and `YearSelect` give `{ items, selected, disabled, select }` to
  their children, as Qt has no `<select>`. Several months: `pagedNavigation` turns them all.
- **Entity UI (`src/ui/entity/`):** `mention-helpers.js`, `EntityPill.svelte`, `EntityPopup.svelte`, `MentionInput.svelte`, and `LocationBar.svelte` provide ADR-0013 URI-addressed mention and location-bar widgets using `<portal>` + `bindFloatingPosition` so popups clear pane and pin chrome in Qt and web.
- **Numeric `var(--token)` arbitrary utilities (`src/tw.js`):** `resolveNumericVarToken` resolves arbitrary numeric CSS variable classes (e.g. `rounded-[var(--hl-radius-2)]`, `gap-[var(--hl-gap)]`, `p-[var(--hl-pad)]`, `min-w-[var(--bits-select-anchor-width)]`) and subscribes via `registerVarSubscriber` so token updates re-apply live without rebuild or reload.
- **Tests:** `test/qml/ControlsApp.svelte` is one page for `test/controls.test.mjs` (Qt) and
  `e2e/controls.spec.ts` (browser). `MenusApp.svelte` is the same for the menus,
  `ListsApp.svelte` for Select and Combobox, `DialogsApp.svelte` for both dialogs,
  `NavigationApp.svelte` for Navigation menu and Link preview, `PickersApp.svelte` for
  Popover, Tooltip, Command, Slider and the combobox above, and `LeftoversApp.svelte` for
  Pagination, PIN input, Rating group, Scroll area and Toolbar. `CalendarApp.svelte` has both
  calendars, and `DatesApp.svelte` the date and time fields and both pickers.
