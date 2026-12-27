import { DIALOG_CONTENT_MOTION, DIALOG_OVERLAY_MOTION } from '../../bits/mount-motion.js';

/** The dark layer. The dialog is in it, in the middle. */
export const OVERLAY = `flex w-full h-full items-center justify-center bg-black/60 cursor-default above-glass ${DIALOG_OVERLAY_MOTION}`;
export const PANEL = `relative flex flex-col w-80 p-4 gap-3 rounded-xl glass bg-popover border border-border shadow-2xl cursor-default outline-none ${DIALOG_CONTENT_MOTION}`;
