# 20. Pane grouping grammar: grouped by default, ungrouped panes hide the tab bar

- Status: Proposed
- Date: 2026-12-30
- Deciders: Trent (Turtle Labs)
- Related: [ADR-0001](./0001-workspaces-above-layout-engine.md), [ADR-0003](./0003-keyboard-pane-navigation.md), [ADR-0008](./0008-surface-color-and-inset-hierarchy.md), [ADR-0013](./0013-entity-projections-and-stage-contract.md), turtleOS [ADR 0026](../../../turtleos/docs/adr/0026-grouping-grammar.md), turtleOS [ADR 0040](../../../turtleos/docs/adr/0040-nested-surfaces.md)
- Visual: [adr-0020-pane-grouping-grammar_aid.html](../artifacts/adr-0020-pane-grouping-grammar_aid.html)

## Context

TurtleOS already treats grouping as optional tile state. Super+G (`togglegroup`) turns the focused tile into a group or dissolves a group back into tiles. Super+Alt+G pulls one window out beside the group. A grouped tile wears a group bar. An ungrouped window has no tab bar. A split says which panes are visible together. A group says which windows share one pane (turtleOS ADR 0026). Nested-surface chrome follows the same split: a grouped window sits in a group frame; an ungrouped window has no frame (turtleOS ADR 0040).

Horizon is meant to become that layout engine. Today every leaf is a `TabGroupConfig`. One tab is still a tab group, and Stage draws the strip unless the whole workspace sets `hideTabBar`. Horizon **Ungroup Tabs** explodes a multi-tab pane into neighboring panes, and each result still has a tab bar. Compositor **group** in ADR-0001 is a nested `LayoutConfig` (`group:` tab, child Space). Those three nouns currently share the word group and none of them is TurtleOS tile grouping.

The live desktop starts ungrouped. Horizon starts with a tab bar on every pane, including one-tab panes. Keeping that look is the point of this repo's chrome: tabs are rounded mini-cards, the pane menu lives in the strip, and a one-tab pane still reads as a group that can take another tab.

## Decision

Adopt TurtleOS grouping grammar in Horizon and the compositor host. **Grouped is the default.** Ungrouped is an explicit pane state. Nested `group:` layouts stay a separate noun.

### 1. Three nouns, kept apart

| Noun | Meaning | Chrome |
| --- | --- | --- |
| **Split** | Which panes are visible together | Gutters between pane cards |
| **Grouped pane** | Ordered tabs sharing one pane, one active | Tab bar |
| **Ungrouped pane** | One view occupying the pane | No tab bar |
| **Nested group** | Layout within a layout (`group:` tab, ADR-0001) | Nested Stage inside the parent pane |

A pane is a grouped pane or an ungrouped pane. A nested group is not a grouped pane.

### 2. Grouped is the default

New panes start grouped. A grouped pane shows its tab bar even when it holds one tab. Existing persisted layouts without a grouping field load as grouped, so current Horizon chrome stays the resting state.

`TabGroupConfig` gains `grouped?: boolean`. Omitted or `true` means grouped. `false` means ungrouped. Ungrouped panes hold exactly one tab.

Workspace `hideTabBar` remains a chrome override: it can hide bars on grouped panes. It does not change grouping state. An ungrouped pane has no bar because it is ungrouped, not because the workspace hid bars.

### 3. Ungrouped panes hide the tab bar

An ungrouped pane draws no tab strip and reclaims that height, the same geometry path as `tabBarHeight: 0` on that pane only. View toolbars, sidebars, and the content well stay. Pane identity (`TabGroupConfig.id`) stays, so focus, resize, and the graph `Pane` still address the same leaf.

Adding a second tab to an ungrouped pane groups it and restores the bar. Dropping a tab onto a grouped pane joins that group. Dropping onto an ungrouped pane body splits the grid, matching TurtleOS `drag_into_group`.

### 4. Commands and chords

Grouping is a stage command, on the same path as split, move, and chrome toggles (ADR-0013). Pointer, keyboard, CLI, and agent call the same verbs.

| Command | Chord | Behavior |
| --- | --- | --- |
| `pane.toggleGroup` | Super+G (`mod+g`) | Groups an ungrouped one-tab pane and shows the bar. Grouped panes are a no-op. |
| `pane.ungroupPane` | Super+Shift+G (`mod+shift+g`) | One-tab grouped pane becomes ungrouped and drops its pane chrome (zero padding/gap, no border, no background). Multi-tab grouped pane dissolves into sibling panes. |
| `pane.leaveGroup` | Super+Alt+G | Pulls the active tab out as a sibling pane. The source stays grouped if two or more tabs remain. |
| `pane.ungroupTabs` | Pane menu **Ungroup Tabs** | Same dissolve as Super+Shift+G on a multi-tab pane. |

After a dissolve, each resulting pane follows the default and starts grouped, with one tab and a tab bar. The person can then ungroup a one-tab pane if they want the bar gone.

New panes, including split results and empty-pane launches, start grouped.

On macOS, Super is `mod` as in ADR-0003. Off macOS, Super is the same key TurtleOS already uses.

### 5. Persistence, snapshot, and both targets

`grouped` serializes with the rest of `TabGroupConfig` through clone, parse, and validate. `StageSnapshot` carries it on each pane. Undo treats toggle, leave, and dissolve as layout commands.

Horizon Qt and web share the state and the commands. Legacy `HorizonLayout` / SvelteKit hosts pick up the same field when they render Horizon chrome. A QML-only grouping change is incomplete.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Copy TurtleOS and default to ungrouped | Horizon's resting chrome is the tab bar. Starting barless would make today's one-tab panes look ungrouped and hide the strip that already holds tabs, `+`, and the pane menu. |
| Keep every pane grouped forever | Leaves TurtleOS Super+G and barless ungrouped panes with no home in the layout engine this repo is becoming. |
| Encode ungrouped as workspace `hideTabBar` | That flag is global chrome. Grouping is per pane. |
| Reuse nested `group:` as TurtleOS groups | ADR-0001 nested groups are layouts within a layout. TurtleOS groups are tabs sharing one pane. |
| Super+G on a multi-tab pane only hides the bar and keeps the tabs | TurtleOS dissolve turns a group back into tiles. Horizon already has Ungroup Tabs for that explosion. |

## Consequences

**Positive**
- Horizon can host TurtleOS grouping without giving up grouped-by-default chrome.
- Ungrouped panes reclaim tab-bar height per pane.
- Nested `group:` layouts keep the ADR-0001 meaning.
- Super+G, the pane menu, and the agent share one command set.

**Costs and risks**
- `TabGroupConfig` grows a field; parsers and fixtures must default missing values to grouped.
- Drop targets fork: grouped pane body joins as a tab, ungrouped pane body splits.
- One-tab grouped panes still show a single tab, which is the default, and can look busy next to an ungrouped neighbor.
- Chord Super+G must stay clear of app `mod+g` find-next bindings; pane scope wins unless a focused editor claims the key (ADR-0016).

**Follow-ups**
- Implementation issue for `TabGroupConfig.grouped`, Stage chrome, Super+G / Super+Alt+G, drop rules, Qt + web tests, and legacy host mirror.
- Persist `grouped` on graph `Pane` entities in the compositor host.
- DESIGN.md rule for ungrouped pane chrome once the look is ratified.

## Addenda

### 2026-12-30: implementation

`TabGroupConfig.grouped`, Super+G / Super+Alt+G, ungrouped tab-bar chrome, and the grouped-versus-ungrouped drop fork landed in the shared core, Horizon Qt/web Stage, and the legacy HorizonLayout host. Legacy layout handles assign pane ids before toggle or leave, because the SvelteKit demo config stores groups without ids. Status stays Proposed until ratification.

### 2027-01-01: chord split and flush ungrouped chrome

Group and ungroup are separate verbs. `pane.toggleGroup` / Super+G now only groups (`groupPaneGrouping`); `pane.ungroupPane` / Super+Shift+G ungroups (`ungroupPaneGrouping`), ungrouping a one-tab pane or dissolving a multi-tab pane. `LayoutHandle` exposes `groupActivePaneGroup` and `ungroupActivePaneGroup`. Pane context menus label the action by state: Group Pane invokes the group verb; Ungroup Pane / Ungroup Tabs invoke the ungroup verb.

An ungrouped one-tab pane is flush: its chrome metrics zero `panePadding`, `borderWidth`, `headerGap`, and sidebar `gap`, the pane card drops radius, border, and background, and the content well fills the pane rect. This applies on both Qt and web through the shared `paneChromeMetrics` helper and Stage / GroupContent / WorkspaceSnapshot rendering. Status stays Proposed.
