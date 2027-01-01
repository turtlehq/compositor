# Horizon web workspace-slide test missed in-flight transforms

**Status:** fixed, 2026-12-30.

## Symptom

`workspace tabs share the resolved motion clock on the web target` failed intermittently after the workspace-strip extract. Incoming or outgoing `slideX` stayed `0`, or the workspace pill sat ~2-12px off the new button until the 5s poll timed out. The same switch animated correctly when sampled with `page.evaluate`.

## Root cause

- **Confirmed:** a live Chromium sample after `ws-btn-2` showed incoming/outgoing transforms moving across ~800ms.
- **Confirmed:** Playwright `locator.evaluate` and `boundingBox()` wait for actionability. On an actively translating workspace deck those waits can land after the slide has already settled, so the poll never observes `> 20` / `< -20`.
- **Inferred:** extracting strip motion into `workspace-strip-controller.svelte.js` changed when the first transform frame committed relative to Playwright's click/evaluate scheduling, which made a previously passing race flake.

## Fix

- `svelte-qml/e2e/horizon-web.spec.ts`: sample workspace slide transforms and pill/button rects with `page.evaluate` instead of locator actionability waits.

## Verification

- `pnpm test:e2e:horizon --grep "workspace tabs share the resolved motion clock" --repeat-each=5 --workers=1`: 5/5 passed after the `page.evaluate` slide sampler.
- Full `pnpm test:e2e:horizon`: 22/22 passed.
- QML `test_workspaceSwitchSlidesHorizontally` and related desk/workspace/pin stage tests: 21/21 passed.

## Lesson

For mid-animation geometry on the web target, read transforms and rects with `page.evaluate`. Locator helpers can wait out the motion they are supposed to catch.
