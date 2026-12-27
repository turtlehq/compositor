// Lightweight TanStack-shaped helpers for DataTable (zero DOM dependencies).

export function renderSnippet(snippet, props = {}) {
	return { __sqSnippet: true, snippet, props };
}

export function createSvelteTable({ data, columns, pageSize = 0, rowKey = (row, i) => row?.id ?? String(i) }) {
	let sortKey = $state(null);
	let sortDir = $state(null); // 'asc' | 'desc' | null
	let filter = $state('');
	let page = $state(0);
	let selected = $state([]);

	const readData = () => (typeof data === 'function' ? data() : data) ?? [];
	const readCols = () => (typeof columns === 'function' ? columns() : columns) ?? [];

	function cellValue(row, col) {
		if (typeof col.accessorFn === 'function') return col.accessorFn(row);
		if (col.accessorKey) return row?.[col.accessorKey];
		return undefined;
	}

	function keyOf(row, idx) {
		return String(rowKey(row, idx));
	}

	let filteredRows = $derived.by(() => {
		const rows = readData().map((row, idx) => ({ row, key: keyOf(row, idx) }));
		const q = filter.trim().toLowerCase();
		if (!q) return rows;
		const cols = readCols();
		return rows.filter(({ row }) =>
			cols.some((col) => {
				const v = cellValue(row, col);
				return v != null && String(v).toLowerCase().includes(q);
			}),
		);
	});

	let sortedRows = $derived.by(() => {
		if (!sortKey || !sortDir) return filteredRows;
		const col = readCols().find((c) => (c.id ?? c.accessorKey) === sortKey);
		if (!col) return filteredRows;
		const dir = sortDir === 'desc' ? -1 : 1;
		return filteredRows.slice().sort((a, b) => {
			const av = cellValue(a.row, col);
			const bv = cellValue(b.row, col);
			if (av === bv) return 0;
			if (av == null) return 1;
			if (bv == null) return -1;
			if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
			return String(av).localeCompare(String(bv)) * dir;
		});
	});

	let pageCount = $derived(pageSize > 0 ? Math.max(1, Math.ceil(sortedRows.length / pageSize)) : 1);
	let currentPage = $derived(Math.max(0, Math.min(pageCount - 1, page)));
	let pageRows = $derived(pageSize > 0 ? sortedRows.slice(currentPage * pageSize, (currentPage + 1) * pageSize) : sortedRows);
	let canPrev = $derived(currentPage > 0);
	let canNext = $derived(currentPage < pageCount - 1);

	function toggleSort(colId) {
		if (sortKey !== colId) {
			sortKey = colId;
			sortDir = 'asc';
		} else if (sortDir === 'asc') {
			sortDir = 'desc';
		} else {
			sortKey = null;
			sortDir = null;
		}
		page = 0;
	}

	function setFilter(next) {
		filter = next;
		page = 0;
	}

	function toggleRow(key) {
		if (selected.includes(key)) selected = selected.filter((k) => k !== key);
		else selected = [...selected, key];
	}

	function toggleAll() {
		const visibleKeys = pageRows.map((entry) => entry.key);
		const allSelected = visibleKeys.length > 0 && visibleKeys.every((k) => selected.includes(k));
		if (allSelected) selected = selected.filter((k) => !visibleKeys.includes(k));
		else selected = [...new Set([...selected, ...visibleKeys])];
	}

	return {
		get sortKey() { return sortKey; },
		get sortDir() { return sortDir; },
		get filter() { return filter; },
		set filter(v) { setFilter(v); },
		get page() { return currentPage; },
		set page(v) { page = Math.max(0, v); },
		get pageCount() { return pageCount; },
		get selected() { return selected; },
		set selected(v) { selected = v; },
		get filteredRows() { return filteredRows; },
		get sortedRows() { return sortedRows; },
		get pageRows() { return pageRows; },
		get canPrev() { return canPrev; },
		get canNext() { return canNext; },
		toggleSort,
		setFilter,
		toggleRow,
		toggleAll,
		prevPage() { if (canPrev) page = currentPage - 1; },
		nextPage() { if (canNext) page = currentPage + 1; },
		cellValue,
	};
}

