import { getSize, onMoved } from '#platform';

const NONE = { width: 0, height: 0 };

/** Tells how big a node is, now and whenever that changes. */
export function watchSize(node, tell) {
	let last = NONE;
	let gone = false;
	const read = () => {
		if (gone) return;
		const now = getSize(node);
		if (now.width === last.width && now.height === last.height) return;
		last = now;
		tell(now);
	};
	const off = onMoved(node, read);
	queueMicrotask(read);
	return () => {
		gone = true;
		off();
	};
}
