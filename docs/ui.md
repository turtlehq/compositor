# Styled components (`src/ui`)

`src/bits` has the parts that do the work: opening, focus, keys. `src/ui` has components
that also look right, with the names and props of [shadcn-svelte](https://shadcn-svelte.com).
Both run in Qt and in the browser and take their colors from the system's theme.

| Component | Notes |
| --- | --- |
| `Button` | `variant`: default, destructive, outline, secondary, ghost, link. `size`: default, sm, lg, icon, icon-sm, icon-lg. `buttonVariants()` gives the classes alone |
| `Input` | `bind:value` |
| `Separator`, `Skeleton` | |
| `Switch`, `Checkbox` | `bind:checked`; `Checkbox` also has `bind:indeterminate` |
| `Tabs` | `Root`, `List`, `Trigger`, `Content` |
| `DropdownMenu`, `ContextMenu`, `Menubar` | `Root`, `Trigger`, `Content`, `Item` (`variant="destructive"`), `CheckboxItem`, `RadioGroup`, `RadioItem`, `Sub`, `SubTrigger`, `SubContent`, `Label`, `Separator`, `Shortcut` |
| `NavigationMenu` | `Root` (`viewport={false}` gives each item a panel of its own), `List`, `Item`, `Trigger`, `Content`, `Link`, `Indicator`; `navigationMenuTriggerStyle()` for a link in the row |
| `HoverCard` | `Root`, `Trigger`, `Content`: Bits UI's Link preview |
| `Select` | `Root` (`type`, `bind:value`, `items`), `Trigger` (`size`), `Value` (`placeholder`), `Content`, `Item`, `Group`, `GroupHeading`, `Separator` |
| `Dialog` | `Root`, `Trigger`, `Content` (`showCloseButton`), `Header`, `Footer`, `Title`, `Description`, `Close`. `Content` brings the dark layer |
| `AlertDialog` | The same, with `Cancel` and `Action`. `Action` doesn't close it: set `open` when what it does is done |
| `Sheet` | A dialog that slides in: `side` is left, right, top or bottom |
| `Sidebar` | Below |

`cn()` joins classes; a later one wins over an earlier one for the same thing. Every
component passes its `class` through it, so `<Button class="h-7">` is 28 px high.

## Differences from shadcn-svelte

- Put text in `<text>` and icons in `<icon name="plus" class="size-4" />`. Loose text in a
  button isn't drawn in Qt.
- `[&>svg]:size-4`, `peer-*`, `has-*`, `focus-visible:` and `after:` do nothing in Qt.
  Keyboard focus has a ring of its own there.
- Sizes don't animate (see [motion.md](motion.md)): the sidebar's panel slides, and the
  page beside it takes its new width at once.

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

- `Root`: `collapsible` is offcanvas, icon or none; `variant` is sidebar, floating or inset;
  `side` is left or right.
- `Provider`: `width`, `iconWidth` and `mobileWidth` in pixels. Below `mobileBelow` (768) the
  sidebar becomes a sheet over the page. `shortcut` is `b`, with Cmd or Ctrl.
- Inside it, `useSidebar()` gives `open`, `isMobile`, `toggle()` and `setOpenMobile(false)`.
  The sheet stays open after a choice, as in shadcn; call the last one to close it.
- Whether it was open isn't remembered. Save it from `onOpenChange`.

`examples/Sidebar.svelte` is a list of chats with search, folding groups and deleting.

## The parts in `src/bits`

They have the names, props and `data-` attributes of [Bits UI](https://bits-ui.com), and no
look of their own.

| State | Components |
| --- | --- |
| Like Bits UI | Accordion, Alert dialog, Aspect ratio, Avatar, Button, Checkbox, Collapsible, Combobox, Context menu, Dialog, Dropdown menu, Input, Label, Link preview, Menubar, Meter, Navigation menu, Progress, Radio group, Select, Separator, Switch, Tabs, Textarea, Toggle, Toggle group |
| Made of parts, but with a look, or parts missing | Calendar, Date picker, Popover, Tooltip |
| One simple piece | Command, Slider |
| Missing | Date field, Date range field, Date range picker, Pagination, PIN input, Range calendar, Rating group, Scroll area, Time field, Time range field, Toolbar |

- **`child` needs only `props`:** `{#snippet child({ props })}<box {...props} />{/snippet}`.
  In the second and third rows a trigger still needs `{@attach attachTrigger}` too.
- **Not there:** `name` and `form`, as there are no forms to send in Qt, and
  `hiddenUntilFound`. An accordion opens at once, as sizes don't animate in Qt.
- **Menus and other panels** go in a `Portal`; a submenu brings its own. The size of what
  opened one is in `--bits-anchor-width`, for `w-[var(--bits-anchor-width)]`.
  `forceMount`, `trapFocus`, `preventScroll`, `sticky`, `strategy`, `hideWhenDetached`,
  `collisionBoundary`, `arrowPadding`, `onFocusOutside` and `dir` do nothing.
- **Select** needs `items` (`{ value, label, disabled }`) to show the name of a value, and to
  choose by typing, before its list was ever open. `Select.Value` is Bits UI's newest part.
  **Combobox** doesn't filter: show the items that fit what its `Input` says in `oninput`.
  shadcn makes its combobox of a Popover and a Command, so `src/ui` has none.
- **Dialogs** take the focus, keep Tab inside and give the focus back. `Overlay` and
  `Content` go beside each other or one in the other, and have no place of their own. Without
  an `Overlay` the page behind still gets clicks.
- **Navigation menu** also closes on a press outside. With a `Viewport`, a `Content` is
  `absolute` in it, and its size is in `--bits-navigation-menu-viewport-width` and `-height`.
  A link closes the menu; `href` opens in the system's browser, as `Button`'s does.
- **Writing one:** start from `src/bits/Part.svelte` and `context.js`. Pass attachments with
  `withAttachment`: Qt's engine drops symbols from `Object.assign` and `{ ...props, [key]: fn }`.
- **Tests:** `test/qml/ControlsApp.svelte` is one page for `test/controls.test.mjs` (Qt) and
  `e2e/controls.spec.ts` (browser). `MenusApp.svelte` is the same for the menus,
  `ListsApp.svelte` for Select and Combobox, `DialogsApp.svelte` for both dialogs, and
  `NavigationApp.svelte` for Navigation menu and Link preview.
