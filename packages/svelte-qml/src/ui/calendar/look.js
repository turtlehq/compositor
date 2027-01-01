// What Calendar and RangeCalendar look like, so that they can't drift apart.
export const ROOT = 'flex flex-col p-3 gap-4 rounded-md bg-background cursor-default';
export const MONTHS = 'flex justify-center gap-4';
export const HEADER = 'relative flex items-center justify-between h-8';
export const STEP = 'size-8 p-0 disabled:opacity-50';
export const HEADING = 'flex text-sm font-medium text-foreground';
export const HEAD_CELL = 'flex items-center justify-center size-8 rounded-md text-xs text-muted-foreground';
export const ROW = 'mt-1';
export const CELL = 'relative flex size-8 p-0 text-sm';
export const DAY = [
	'flex items-center justify-center size-8 p-0 rounded-md text-sm text-foreground cursor-default hover:bg-accent hover:text-accent-foreground',
	'focus-visible:ring-2 focus-visible:ring-ring',
	'data-[today]:bg-accent data-[today]:text-accent-foreground',
	'data-[outside-month]:text-muted-foreground',
	'data-[unavailable]:text-muted-foreground data-[unavailable]:line-through',
	'data-[disabled]:opacity-50 data-[disabled]:hover:bg-transparent'
].join(' ');
// Today's color comes after these in Tailwind's stylesheet, so a chosen today says it again.
const today = (which) => `data-[today]:${which}:bg-primary data-[today]:${which}:text-primary-foreground`;
export const CHOSEN = `data-[selected]:bg-primary data-[selected]:text-primary-foreground data-[selected]:opacity-100 ${today('data-[selected]')}`;
export const RANGE = [
	'data-[highlighted]:bg-accent data-[highlighted]:rounded-none',
	'data-[range-middle]:bg-accent data-[range-middle]:text-accent-foreground data-[range-middle]:rounded-none',
	'data-[range-start]:bg-primary data-[range-start]:text-primary-foreground data-[range-start]:rounded-md',
	'data-[range-end]:bg-primary data-[range-end]:text-primary-foreground data-[range-end]:rounded-md',
	today('data-[range-start]'),
	today('data-[range-end]')
].join(' ');
