import { TOAST_EXIT_MS } from '../../bits/mount-motion.js';

let toasts = $state([]);
let defaultDuration = 4000;
let nextId = 1;
const timers = new Map();
const exitTimers = new Map();

export function getToasts() {
	return toasts;
}

export function setDefaultDuration(ms) {
	if (typeof ms === 'number' && !Number.isNaN(ms)) defaultDuration = ms;
}

function clearTimer(map, id) {
	const t = map.get(id);
	if (t != null) {
		clearTimeout(t);
		map.delete(id);
	}
}

export function dismissToast(id) {
	if (id == null) {
		for (const item of toasts) dismissToast(item.id);
		return;
	}
	clearTimer(timers, id);
	const idx = toasts.findIndex((t) => t.id === id);
	if (idx === -1) return;
	if (toasts[idx].open) {
		const next = toasts.slice();
		next[idx] = { ...next[idx], open: false };
		toasts = next;
	}
	clearTimer(exitTimers, id);
	const t = setTimeout(() => {
		exitTimers.delete(id);
		toasts = toasts.filter((item) => item.id !== id);
	}, TOAST_EXIT_MS);
	exitTimers.set(id, t);
}

export function clearToasts() {
	for (const t of timers.values()) clearTimeout(t);
	for (const t of exitTimers.values()) clearTimeout(t);
	timers.clear();
	exitTimers.clear();
	toasts = [];
}

function push(title, opts = {}, type = 'default') {
	const id = opts.id ?? `sonner-${nextId++}`;
	clearTimer(timers, id);
	clearTimer(exitTimers, id);
	const record = {
		id,
		open: true,
		type,
		title: title == null ? '' : String(title),
		description: opts.description ?? '',
		action: opts.action ?? null,
		cancel: opts.cancel ?? null,
		dismissible: opts.dismissible ?? true
	};
	const existing = toasts.findIndex((t) => t.id === id);
	if (existing >= 0) {
		const next = toasts.slice();
		next[existing] = record;
		toasts = next;
	} else {
		toasts = [...toasts, record];
	}
	const ms = opts.duration ?? (type === 'loading' ? Infinity : defaultDuration);
	if (typeof ms === 'number' && Number.isFinite(ms) && ms > 0) {
		const t = setTimeout(() => dismissToast(id), ms);
		timers.set(id, t);
	}
	return id;
}

export function toast(title, opts) {
	return push(title, opts, 'default');
}
toast.message = (title, opts) => push(title, opts, 'default');
toast.success = (title, opts) => push(title, opts, 'success');
toast.info = (title, opts) => push(title, opts, 'info');
toast.warning = (title, opts) => push(title, opts, 'warning');
toast.error = (title, opts) => push(title, opts, 'error');
toast.loading = (title, opts) => push(title, opts, 'loading');
toast.dismiss = dismissToast;

