/**
 * Which page buttons to show, with an ellipsis where numbers are skipped.
 * Same rule as Bits UI / Melt: first, last, and `siblingCount` on each side of the current page.
 *
 * @param {{ page?: number, totalPages: number, siblingCount?: number }} opts
 */
export function getPageItems({ page = 1, totalPages, siblingCount = 1 }) {
	const pageItems = [];
	const pagesToShow = new Set([1, totalPages]);
	const firstItemWithSiblings = 3 + siblingCount;
	const lastItemWithSiblings = totalPages - 2 - siblingCount;

	if (firstItemWithSiblings > lastItemWithSiblings) {
		for (let i = 2; i <= totalPages - 1; i++) pagesToShow.add(i);
	} else if (page < firstItemWithSiblings) {
		for (let i = 2; i <= Math.min(firstItemWithSiblings, totalPages); i++) pagesToShow.add(i);
	} else if (page > lastItemWithSiblings) {
		for (let i = totalPages - 1; i >= Math.max(lastItemWithSiblings, 2); i--) pagesToShow.add(i);
	} else {
		for (let i = Math.max(page - siblingCount, 2); i <= Math.min(page + siblingCount, totalPages); i++) {
			pagesToShow.add(i);
		}
	}

	let lastNumber = 0;
	let ellipsis = 0;
	for (const p of Array.from(pagesToShow).sort((a, b) => a - b)) {
		if (p - lastNumber > 1) pageItems.push({ type: 'ellipsis', key: `ellipsis-${++ellipsis}` });
		pageItems.push({ type: 'page', value: p, key: `page-${p}` });
		lastNumber = p;
	}
	return pageItems;
}

/** How many pages `count` items make, at least one. */
export function pageCount(count, perPage) {
	if (!count) return 1;
	return Math.ceil(count / Math.max(1, perPage));
}

/** The 1-based item numbers shown on `page`. */
export function pageRange(count, perPage, page) {
	if (!count) return { start: 0, end: 0 };
	const start = (page - 1) * perPage;
	return { start: start + 1, end: Math.min(start + perPage, count) };
}
