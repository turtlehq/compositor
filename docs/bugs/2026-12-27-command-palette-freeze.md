# Command palette freezes on open

**Status:** fixed in the working tree, uncommitted as of 2026-12-27

## Symptom

Opening the command palette showed "No results found." with an empty search box, and the whole app appeared to freeze.

## Root cause

`src/routes/CommandPalette.svelte` had `bind:value={demoChrome.paletteQuery}` on `Command.Dialog`. That prop is forwarded to the bits-ui `Command` root, where `value` is the **highlighted item**, not the search text. The first item's id therefore became the query and filtered out every command.

- **Confirmed:** with the old binding the list is empty on open; moving the binding fixes it.
- **Inferred from the code, not traced:** emptying the list clears the highlight, which restores the list, which highlights the first item again. That loop would explain the freeze.

## Fix

Bind the query to `Command.Input` instead of `Command.Dialog`. The theme switcher shares this component and gets the same fix.

## Verification

- `e2e/command-palette.spec.ts` (new): fails with the old binding, passes with the fix
- `bun run agent:smoke` and `pnpm check`: pass
- Not run: the full e2e suite, or a separate test of the theme switcher

## Lesson

- In bits-ui, `Command` `value` is the selection and `Command.Input` `value` is the search text. Never bind a filter query to the former.
- With `shouldFilter={false}` we filter the list ourselves, so any state that both drives the filter and is written by the list can feed back.
- Run a new regression test against the old code and read _why_ it fails. The first version of this one failed before and after the fix because the test itself was wrong: the shortcut is `Control+k` even on macOS, and the input's `data-slot` is not `command-input`, so select it by placeholder.
