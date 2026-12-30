import { twMerge } from 'tailwind-merge';

function flatten(value) {
	if (!value) return '';
	if (Array.isArray(value)) return value.map(flatten).filter(Boolean).join(' ');
	if (typeof value === 'object') return Object.keys(value).filter((key) => value[key]).join(' ');
	return String(value);
}

/**
 * Join classes, where a later one takes the place of an earlier one that sets the
 * same thing: `cn('h-9 px-4', 'h-8')` is `px-4 h-8`. A browser would otherwise go
 * by the order in Tailwind's stylesheet.
 */
export const cn = (...classes) => twMerge(flatten(classes));
