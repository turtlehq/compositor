// How the built-in parts move: docs/motion.md. Written as Tailwind classes, so they work
// in the browser and in Qt (`tw.js`). With reduced motion things only fade.
//
// Leaving is faster than arriving. `Presence` removes a part after its EXIT_MS, so that
// has to match the part's `data-[ending-style]:duration-…`.

export const DIALOG_EXIT_MS = 150;
export const POPOVER_EXIT_MS = 100;
export const TOAST_EXIT_MS = 100;

/** Dialog content panel: grows from its center. */
export const DIALOG_CONTENT_MOTION =
	'transition-all duration-200 data-[ending-style]:duration-150 data-[starting-style]:opacity-0 motion-safe:data-[starting-style]:scale-95 data-[state=closed]:opacity-0 data-[ending-style]:opacity-0 motion-safe:data-[ending-style]:scale-95';

/** The dark layer behind a dialog. */
export const DIALOG_OVERLAY_MOTION =
	'transition-opacity duration-200 data-[ending-style]:duration-150 data-[starting-style]:opacity-0 data-[state=closed]:opacity-0 data-[ending-style]:opacity-0';

/** Grows from the edge or corner nearest what opened it. Needs data-side and data-align. */
const FROM_TRIGGER = [
	'data-[side=bottom]:origin-top data-[side=bottom]:data-[align=start]:origin-top-left data-[side=bottom]:data-[align=end]:origin-top-right',
	'data-[side=top]:origin-bottom data-[side=top]:data-[align=start]:origin-bottom-left data-[side=top]:data-[align=end]:origin-bottom-right',
	'data-[side=right]:origin-left data-[side=right]:data-[align=start]:origin-top-left data-[side=right]:data-[align=end]:origin-bottom-left',
	'data-[side=left]:origin-right data-[side=left]:data-[align=start]:origin-top-right data-[side=left]:data-[align=end]:origin-bottom-right'
].join(' ');

/** Anchored popover panel. `transition`, not `transition-all`: in a browser the
 * latter also animates `left`/`top`, so the first place would slide in from the
 * placeholder. */
export const POPOVER_CONTENT_MOTION =
	`${FROM_TRIGGER} transition duration-150 data-[ending-style]:duration-100 data-[starting-style]:opacity-0 motion-safe:data-[starting-style]:scale-95 data-[state=closed]:opacity-0 data-[ending-style]:opacity-0 motion-safe:data-[ending-style]:scale-95`;

/** A toast only fades, and only on its way out. */
export const TOAST_MOTION = 'transition-opacity duration-100 opacity-100 data-[state=closed]:opacity-0';

/** A button answers a press at once. */
export const PRESS_MOTION = 'motion-safe:transition-transform motion-safe:duration-100 motion-safe:active:scale-[0.97]';

/** The same for a small icon button, where 97% can't be seen. */
export const PRESS_ICON_MOTION = 'motion-safe:transition-transform motion-safe:duration-100 motion-safe:active:scale-90';
