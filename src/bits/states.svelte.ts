// Reactive headless state machines compiled via Svelte 5's compileModule
// (.svelte.ts) identically for both QML V4 and Web DOM targets.

export class DialogState {
	open = $state(false);
	onOpenChange?: (next: boolean) => void;

	constructor(initial = false, onOpenChange?: (next: boolean) => void) {
		this.open = initial;
		this.onOpenChange = onOpenChange;
	}

	get dataState(): 'open' | 'closed' {
		return this.open ? 'open' : 'closed';
	}

	setOpen(next: boolean) {
		if (this.open === next) return;
		this.open = next;
		this.onOpenChange?.(next);
	}

	toggle() {
		this.setOpen(!this.open);
	}
}

export class CommandState<T extends { id: string; label: string; disabled?: boolean }> {
	query = $state('');
	selectedIndex = $state(0);
	items = $state<T[]>([]);

	filtered = $derived.by(() => {
		const q = this.query.trim().toLowerCase();
		if (!q) return this.items;
		return this.items.filter((item) => item.label.toLowerCase().includes(q));
	});

	selectedItem = $derived(this.filtered[this.selectedIndex] ?? null);

	constructor(items: T[] = []) {
		this.items = items;
	}

	setQuery(q: string) {
		this.query = q;
		this.selectedIndex = 0;
	}

	move(delta: number) {
		const list = this.filtered;
		if (list.length === 0) return;
		let next = this.selectedIndex;
		for (let i = 0; i < list.length; i++) {
			next = (next + delta + list.length) % list.length;
			if (!list[next].disabled) {
				this.selectedIndex = next;
				return;
			}
		}
	}
}
