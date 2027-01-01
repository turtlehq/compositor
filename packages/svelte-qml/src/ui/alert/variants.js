import { cn } from '../cn.js';

const BASE = 'relative flex items-start gap-3 w-full rounded-lg border px-4 py-3 text-sm';

export const ALERT_VARIANTS = {
	default: 'border-border bg-card text-card-foreground',
	destructive: 'border-destructive/50 bg-card text-destructive'
};

export function alertVariants({ variant = 'default', class: className = '' } = {}) {
	return cn(BASE, ALERT_VARIANTS[variant], className);
}

