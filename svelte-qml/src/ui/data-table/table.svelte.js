// Lightweight TanStack-shaped helpers for DataTable (zero DOM dependencies).

export function renderSnippet(snippet, props = {}) {
	return { __sqSnippet: true, snippet, props };
}

export function createSvelteTable({
	data,
	columns,
	pageSize = 0,
	rowKey = (row, i) => row?.id ?? String(i),
	selected: selectedProp = undefined,
	onSelectedChange = undefined,
	page: pageProp = undefined,
	onPageChange = undefined,
	filter: filterProp = undefined,
	onFilterChange = undefined,
}) {
	let sortKey = $state(null);
	let sortDir = $state(null); // 'asc' | 'desc' | null
	let innerFilter = $state('');
	let innerPage = $state(0);
	let innerSelected = $state([]);

	const readData = () => (typeof data === 'function' ? data() : data) ?? [];
	const readCols = () => (typeof columns === 'function' ? columns() : columns) ?? [];
	const readFilter = () => (typeof filterProp === 'function' ? filterProp() : innerFilter) ?? '';
	const writeFilter = (next) => {
		const str = String(next ?? '');
		innerFilter = str;
		onFilterChange?.(str);
	};
	const readPage = () => (typeof pageProp === 'function' ? pageProp() : innerPage) ?? 0;
	const writePage = (next) => {
		const clamped = Math.max(0, next);
		innerPage = clamped;
		onPageChange?.(clamped);
	};
	const readSelected = () => (typeof selectedProp === 'function' ? selectedProp() : innerSelected) ?? [];
	const writeSelected = (next) => {
		innerSelected = next;
		onSelectedChange?.(next);
	};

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
		const q = readFilter().trim().toLowerCase();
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
	let currentPage = $derived(Math.max(0, Math.min(pageCount - 1, readPage())));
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
		writePage(0);
	}

	function setFilter(next) {
		writeFilter(next);
		writePage(0);
	}

	function toggleRow(key) {
		const cur = readSelected();
		if (cur.includes(key)) writeSelected(cur.filter((k) => k !== key));
		else writeSelected([...cur, key]);
	}

	function toggleAll() {
		const cur = readSelected();
		const visibleKeys = pageRows.map((entry) => entry.key);
		const allSelected = visibleKeys.length > 0 && visibleKeys.every((k) => cur.includes(k));
		if (allSelected) writeSelected(cur.filter((k) => !visibleKeys.includes(k)));
		else writeSelected([...new Set([...cur, ...visibleKeys])]);
	}

	return {
		get sortKey() { return sortKey; },
		get sortDir() { return sortDir; },
		get filter() { return readFilter(); },
		set filter(v) { setFilter(v); },
		get page() { return currentPage; },
		set page(v) { writePage(v); },
		get pageCount() { return pageCount; },
		get selected() { return readSelected(); },
		set selected(v) { writeSelected(Array.isArray(v) ? v : []); },
		get filteredRows() { return filteredRows; },
		get sortedRows() { return sortedRows; },
		get pageRows() { return pageRows; },
		get canPrev() { return canPrev; },
		get canNext() { return canNext; },
		toggleSort,
		setFilter,
		toggleRow,
		toggleAll,
		prevPage() { if (canPrev) writePage(currentPage - 1); },
		nextPage() { if (canNext) writePage(currentPage + 1); },
		cellValue,
	};
}

