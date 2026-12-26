// Shared enter/exit utilities for bits mount-managed surfaces (bits-ui transitions doc).
// With reduced motion they only fade. Works on Web (Tailwind CDN) and QML (`tw.js` data-[…] variants).

/** Dialog content panel — opacity + slight scale on close */
export const DIALOG_CONTENT_MOTION =
	'transition-all duration-150 data-[starting-style]:opacity-0 motion-safe:data-[starting-style]:scale-95 data-[state=closed]:opacity-0 data-[ending-style]:opacity-0 motion-safe:data-[ending-style]:scale-95';

/** Full-screen overlay scrim */
export const DIALOG_OVERLAY_MOTION =
	'transition-opacity duration-150 data-[starting-style]:opacity-0 data-[state=closed]:opacity-0 data-[ending-style]:opacity-0';

/** Anchored popover / menu panel */
export const POPOVER_CONTENT_MOTION =
	'transition-all duration-150 data-[starting-style]:opacity-0 motion-safe:data-[starting-style]:scale-95 data-[state=closed]:opacity-0 data-[ending-style]:opacity-0 motion-safe:data-[ending-style]:scale-95';