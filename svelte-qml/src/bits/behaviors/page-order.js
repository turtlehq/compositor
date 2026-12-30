// The order nodes are in on the page, whatever order they were made in.

/** Where a node is: its place in its parent, that one's in its own, and so on. */
function pathTo(node) {
	const path = [];
	for (let at = node; at?.parent; at = at.parent) path.unshift(at.parent.children?.indexOf(at) ?? -1);
	return path;
}

function byPath(a, b) {
	for (let i = 0; i < Math.min(a.path.length, b.path.length); i++) {
		if (a.path[i] !== b.path[i]) return a.path[i] - b.path[i];
	}
	return a.path.length - b.path.length;
}

/**
 * @template T
 * @param {T[]} items
 * @param {(item: T) => object | null | undefined} nodeOf
 * @param {(a: T, b: T) => number} [first] what counts before their place
 * @returns {T[]}
 */
export function inPageOrder(items, nodeOf, first = () => 0) {
	return items
		.map((item) => ({ item, path: pathTo(nodeOf(item)) }))
		.sort((a, b) => first(a.item, b.item) || byPath(a, b))
		.map(({ item }) => item);
}
