import { cn } from './cn.js';

const BASE =
	'flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition duration-150 motion-safe:active:scale-[0.97] disabled:opacity-50 disabled:cursor-default';

export const BUTTON_VARIANTS = {
	default: 'bg-primary text-primary-foreground hover:bg-primary/90',
	destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
	outline: 'border border-input bg-background text-foreground hover:bg-accent hover:text-accent-foreground',
	secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
	ghost: 'text-foreground hover:bg-accent hover:text-accent-foreground',
	link: 'text-primary hover:opacity-80'
};

export const BUTTON_SIZES = {
	default: 'h-9 px-4',
	sm: 'h-8 gap-1.5 px-3',
	lg: 'h-10 px-6',
	icon: 'size-9',
	'icon-sm': 'size-8',
	'icon-lg': 'size-10'
};

/** The classes of a button, for something else that should look like one. */
export function buttonVariants({ variant = 'default', size = 'default', class: className = '' } = {}) {
	return cn(BASE, BUTTON_VARIANTS[variant], BUTTON_SIZES[size], className);
}
