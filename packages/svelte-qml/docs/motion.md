# Motion guide

**Status:** Draft, 2026-12-26. Sliding, reduced motion (section 6), presses, popover
origins and faster leaving are built.

For anyone, person or agent, who adds or changes movement in svelte-qml. The rules
hold in Qt and in the browser. Where the two differ, it says so.

Most of the principles and starting numbers come from Emil Kowalski's
[skills](https://github.com/emilkowalski/skills) `emil-design-eng`, `gestures` and
`apple-design`, reworded. He credits some of the spring values to Apple; we haven't
checked that. The Qt facts are ours, measured on Qt 6.12.1 on a Mac.

## 1. Should it move at all?

| How often people see it | Motion |
| --- | --- |
| Constantly: typing, arrow keys in a list, a command palette | None |
| Many times a day: menus, tabs, hover | Very little. Color or opacity |
| Now and then: dialogs, sheets, toasts | Normal |
| Once: first run, a finished goal | Room for something special |

- **What the keyboard starts doesn't animate.** It feels slow by the tenth time.
- Motion needs a job: show where something came from, show a change of state, answer a
  press, or soften a jump. "It looks nice" isn't one.

## 2. Timing

| What | Time |
| --- | --- |
| Answer to a press | 100 to 160 ms |
| Tooltip, small popover | 125 to 200 ms |
| Menu, select | 150 to 250 ms |
| Dialog, sheet | 200 to 500 ms |

- **Leaving is faster than arriving**, for example 200 ms in and 150 ms out.
- Entering and leaving: `ease-out`. Moving from one place to another on screen:
  `ease-in-out`. Steady progress: `linear`. Never `ease-in`: it starts slowly, just when
  someone is waiting for an answer.
- Items that arrive as a group: 30 to 80 ms apart, and usable from the start.

## 3. How things appear

- **Never grow from nothing.** Start at 95% size and see-through.
- **A popover or menu grows from what opened it.** A dialog grows from its center.
- **It leaves the way it came.** A toast that rose from the bottom goes back down.
- **Pressing answers at once**, on the way down: scale to 97%. The action itself happens on
  release, and sliding off cancels it. A small icon button goes to 90%, because 97% of
  24 px can't be seen. On your own buttons:
  `transition duration-150 motion-safe:active:scale-[0.97]`.
- **The first tooltip waits. The next ones don't.** Once one is open, its neighbors open
  immediately, without animation.

## 4. Fingers

1. **While the finger is down, no animation.** The content follows it exactly, from the
   spot that was grabbed.
2. **About 10 px of movement** decides between a tap and a drag, and along which axis.
3. **Past the edge it resists**, and never stops dead.
4. **On release, speed counts as well as distance.** Work out where the content would
   coast to, and settle on the nearest stop to that point. A short, fast flick closes a
   sheet.
5. **The movement continues at the finger's speed.** Never a fixed-length animation after
   a throw.
6. **It can be caught** at any moment, from where it is now.
7. What belongs to the drag is computed from it. The dimming behind a sheet follows the
   sheet's position; it isn't a second animation.
8. Touch targets are at least 44 px, even if what is drawn is smaller.

Two formulas, both already in our scrolling
([scroll-physics.js](../src/scroll-physics.js)):

- **Resistance:** `size * 0.55 * pull / (size + 0.55 * pull)`
- **Coasting distance:** `speed / 2`, with speed in px per second. Our friction of 2 per
  second gives this, and so does the formula in `apple-design`.

## 5. Springs

Use a spring for anything a finger can throw or catch, and a fixed time for the rest.
Describe it with two numbers:

- **Response**, in seconds: how quickly it gets there
- **Damping**: 1 stops without passing the target. Lower passes it and comes back

| What | Response | Damping |
| --- | --- | --- |
| Settling, no throw | 0.4 | 1 |
| After a throw | 0.4 | 0.8 |
| Sheet | 0.3 | 0.8 |

Only bounce after a throw. Closing with a button never bounces.

Qt's `SpringAnimation` uses other units. To convert:

```js
const w = (2 * Math.PI) / response
spring = w * w * 0.016 // 0.4 → 3.95
damping = 2 * ratio * w * 0.016 // 0.4 and 1 → 0.50
```

Measured against the exact curve this was mostly within 2 to 6% of the distance, with a
little less bounce than asked. It keeps its speed when the target changes midway. We
don't yet have a way to use it from Svelte.

## 6. Less motion

Some people get sick from movement, and turn it off for the whole system. Then:

- Nothing slides, grows or bounces. Fade briefly, or just change.
- What follows a finger still follows it, but settles without a bounce.
- Color changes can stay.

Use Tailwind's classes; they work in Qt and in the browser:

- `motion-safe:transition-transform motion-safe:duration-150` slides only if the person
  hasn't asked for less. Put it on both: in a browser, `duration-150` alone animates
  everything.
- `motion-reduce:…` applies only if they have.

As in Tailwind, nothing is reduced without them, so write them wherever something moves.
The switch, dialogs and popovers have them. In Qt this follows
`Qt.styleHints.accessibility.motionPreference`, which needs Qt 6.12. Before that, motion
is never reduced.

## 7. What to animate

- **Position, size by `scale`, rotation, opacity and color.** Not `width`, `height`,
  `padding` or `gap`: each step would lay out the page again.
- Glass and blur are costly to draw over a large area. Try them on a real phone.

What `transition-*` does today:

| Property | Browser | Qt |
| --- | --- | --- |
| Color, border color, opacity, `scale`, `rotate`, `translate-x`, `translate-y` | Animates | Animates |
| `width`, `height` | Animates with `transition-all` | Jumps |
| `ease-linear`, `ease-in`, `ease-out`, `ease-in-out` | Yes | Yes, with Qt's own, slightly different curves |
| `ease-[cubic-bezier(…)]` | Yes | Ignored. Qt can do it (`easing.bezierCurve`) |

## Where we stand

Read from the code on 2026-12-26.

| Today | Guide |
| --- | --- |
| Dialog close, toast buttons and the calendar's month arrows answer a press. Tabs, menu rows, days, switches and checkboxes only change color | As it should be |
| Popovers and the date picker grow from the edge or corner nearest their trigger | As it should be |
| Dialogs take 200 ms in and 150 out, popovers 150 and 100 | As it should be. The times are in [mount-motion.js](../src/bits/mount-motion.js) |
| Toasts appear at once and fade out in 100 ms | They could rise from the edge they sit at |
| Every tooltip waits 250 ms | Only the first |
| Menus and tooltips don't animate at all | Fine for menus. They are used often |
| Scrolling follows the finger, resists, coasts and can be caught | As it should be |

**Suggested next:** the tooltip delay and toasts that rise, together with the Omarchy and
Apple looks.

## Before you call it done

- [ ] It has a job, and isn't seen all day.
- [ ] Turn it back halfway through: no jump, no wait.
- [ ] Watch it slowed down five times.
- [ ] It works with reduced motion.
- [ ] Looked at in Qt and in a browser. For touch, on a real phone.
