import { cn } from './cn.js';

const BASE =
	'flex items-center justify-center gap-1 w-fit shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap transition-colors duration-150';

export const BADGE_VARIANTS = {
	default: 'border-transparent bg-primary text-primary-foreground',
	secondary: 'border-transparent bg-secondary text-secondary-foreground',
	destructive: 'border-transparent bg-destructive text-destructive-foreground',
	outline: 'border-border bg-transparent text-foreground'
};

export function badgeVariants({ variant = 'default', class: className = '' } = {}) {
	return cn(BASE, BADGE_VARIANTS[variant], className);
}

