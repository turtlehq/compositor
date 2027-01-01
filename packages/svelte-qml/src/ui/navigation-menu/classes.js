/** Also for a Link in the row, beside the triggers. */
export const navigationMenuTriggerStyle = () =>
	'flex w-auto h-9 items-center gap-1 px-3 rounded-md text-sm font-medium text-foreground bg-transparent hover:bg-accent data-[state=open]:bg-accent/60 disabled:opacity-50 cursor-default';

/** The panel: the Viewport's look, or a Content's without one. */
export const PANEL =
	'rounded-xl glass bg-popover border border-border shadow-2xl transition-opacity duration-200 data-[ending-style]:duration-150 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0';
