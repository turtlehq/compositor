# 2026-12-26: foundations done, motion started

Step 1 of the [order in the plan](../plans/product-direction.md#order) is finished, and
the movement that step 2 builds on is in. This covers the evening of 2026-12-25 and the
night after it.

## What works now

| Part | State | Seen on |
| --- | --- | --- |
| `fetch`, streaming, `$state` arrays and objects | Done | Mac, browser, Galaxy S8 |
| HTTPS in the Android app | Done, with OpenSSL files pinned by hash | Galaxy S8 |
| Safe areas (`pt-safe`, `pb-safe-or-4`) | Done | Mac, Galaxy S8. No phone with a notch yet |
| Colors from the system (`bg-primary`) | Done | Mac, browser, every Omarchy theme here (as test data) |
| Selecting and copying text | Done, mouse and touch | Mac, Galaxy S8 |
| Liquid Glass | Works. Finishing touches wait | Mac |
| Markdown | Done, used for the agent's replies | Mac, browser |
| Motion ([guide](../motion.md)) | Sliding, reduced motion, presses, popovers, closing | Mac (offscreen tests), Chromium |

## Bugs worth remembering

- **Buttons with an `active:` class ignored clicks in Qt**, from `d96abec8` until
  `2bb45045`. They still shrank when pressed, so they looked fine.
- **Pressing anything inside a dialog closed it, clicks went through popovers and menus,
  and toasts couldn't be dismissed.** All three only in Qt, and hidden on a Mac with
  Liquid Glass, because glass catches its own clicks. So test panels without glass too:
  the offscreen tests do.
- **Text copied on Android pasted as nothing.** See
  [the gotcha](../../../../../docs/gotchas/2026-12-26-on-android-text-copied-with-textedit-copy-pastes.md).

## Not checked yet

- On the Galaxy: the blue highlight, and all of the new motion.
- The real reduced-motion setting. It was only simulated.
- An iPhone or Linux for text selection. Nothing new was tried on an iPhone.
- `test_handleKeepsTheFinger` (selection by touch) failed once, on a very busy Mac, and
  passed every run since. Being slow is the likely cause, not a proven one.
- The smoke stops each part after 75 seconds. On a busy Mac that isn't enough, so tonight
  its parts were run one by one instead.

## Next

1. **A mockup of the Omarchy and Apple looks,** for Trent to react to before any code
   (step 2 of the plan).
2. **More components:** Collapsible, Sheet, Button, Input, Separator, Skeleton, then
   Sidebar. Another session (`prose`) has started on these.
3. **Small motion leftovers:** only the first tooltip should wait, and toasts could rise
   from their edge.
4. **Before publishing an Android app:** move to OpenSSL 3.5.

`2bb45045` and this entry are on this machine only. Push them first: GitHub still has the
bug with `active:` buttons.
