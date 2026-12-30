import { cn } from './cn.js';

const BASE =
	'flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium text-foreground whitespace-nowrap transition-colors duration-150 hover:bg-muted hover:text-muted-foreground data-[state=on]:bg-accent data-[state=on]:text-accent-foreground disabled:opacity-50 disabled:cursor-default';

export const TOGGLE_VARIANTS = {
	default: 'bg-transparent',
	outline: 'border border-input bg-transparent shadow-sm hover:bg-accent hover:text-accent-foreground'
};

export const TOGGLE_SIZES = {
	default: 'h-9 px-2.5 min-w-9',
	sm: 'h-8 px-2 min-w-8',
	lg: 'h-10 px-3 min-w-10'
};

export function toggleVariants({ variant = 'default', size = 'default', class: className = '' } = {}) {
	return cn(BASE, TOGGLE_VARIANTS[variant], TOGGLE_SIZES[size], className);
}

