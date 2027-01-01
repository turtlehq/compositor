// How every menu looks: Dropdown menu, Context menu and Menubar.
import { POPOVER_CONTENT_MOTION } from '../../bits/mount-motion.js';

export const PANEL = `z-50 flex flex-col cursor-default w-44 max-h-[var(--bits-content-available-height)] overflow-y-auto p-1 gap-0.5 rounded-xl glass bg-popover/82 backdrop-blur-2xl backdrop-saturate-150 border border-border shadow-2xl text-popover-foreground outline-none opacity-100 ${POPOVER_CONTENT_MOTION}`;

export const ITEM =
	'flex w-full shrink-0 items-center gap-2 px-2.5 py-1.5 rounded-md text-xs text-left cursor-default outline-none text-popover-foreground transition-colors duration-100 data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[state=open]:bg-accent data-[state=open]:text-accent-foreground data-[variant=destructive]:text-destructive data-[highlighted]:data-[variant=destructive]:text-destructive data-[inset]:pl-8 disabled:opacity-40';

export const HEADING = 'px-2.5 py-1.5 text-xs font-semibold text-popover-foreground';
