# Proposal: svelte-qml parity — slice 5 scroll (elastic)

**Parent epic:** `docs/issues/sqml-parity-epic.md`  
**Depends on:** `sqml-parity-controls` (Review PASS)  
**Status:** Spec ready (`summary.md`)

## Problem

P1 scroll regions on QML still feel like stock `Flickable` (hard stop at bounds). Web demo and product roadmap call for Matter-style rubber-band overscroll on `<scroll>` / `overflow-y-auto` paths used by Primitives, Tasks, and Bits.

## Constraints

- Lab repo is JS-first; Matter C++ adapter is roadmap (`docs/plans/architecture-roadmap.md` §2.2), not assumed in this wedge.
- Slice 5 should close the **visible parity gap** in the demo playground, not block on `turtle-comp` native host.

## Open questions (Architect)

1. MVP in pure JS/QML: spring on `contentY` at bounds vs wheel-only rubber-band vs defer until native Matter item exists?
2. Which fixtures must pass: Primitives P1 scroll, Tasks list, Bits tab body?
3. AC: unit test on integrator mock, manual `just dev` only, or e2e scroll gesture?

## Suggested scope bias

Ship a **bounded JS rubber-band** on existing `Flickable` scroll views (`ensureScrollView` / layout scroll) with tests for overscroll offset decay; document native Matter as follow-up ADR if C++ is required for 120 Hz feel.

## Out of scope (default)

- Full Matter port, macOS trackpad inertia parity, horizontal elastic on every axis combo.