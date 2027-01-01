/**
 * Dual-target layout class strings (Web CDN Tailwind + QML tw.js).
 * @see docs/adr/0003-dual-target-surface-layout.md
 */

/** Body copy in stretched flex-col surfaces — apply on `<text>`, not wrapping `box`. */
export const SURFACE_BODY = 'text-muted-foreground text-xs leading-relaxed text-left w-full';

/** Labels in fixed-width cells (e.g. icon grid). Caller adds size/color. */
export const SURFACE_CAPTION = 'text-center w-full';

/** Compact control that may sit inline beside text (dialog close, etc.). */
export const INLINE_ICON_BUTTON = 'inline-flex items-center justify-center shrink-0';