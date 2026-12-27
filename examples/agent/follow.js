// Keep a scroll area at its end while content grows, until the reader scrolls
// up. Returning to the end picks it up again.
export function followEnd(node) {
	const view = node.scrollView ?? null; // a Flickable in Qt, else a DOM element
	const el = node.item ?? node;
	const read = () => (view ? view.contentY : el.scrollTop);
	const end = () => Math.max(0, view ? view.contentHeight - view.height : el.scrollHeight - el.clientHeight);
	const write = (y) => {
		if (view) view.contentY = y;
		else el.scrollTop = y;
	};
	let following = true;
	let last = read();
	let lastGoal = 0;
	let shrunkAt = 0;
	const timer = setInterval(() => {
		const now = read();
		const goal = end();
		// When the area grows (a sheet closes) or a shorter chat opens, the view
		// moves up to fit. That is not the reader scrolling.
		if (goal < lastGoal) {
			shrunkAt = Date.now();
			if (lastGoal - goal > 120) following = true;
		}
		lastGoal = goal;
		if (now < last - 2 && Date.now() - shrunkAt > 250) following = false;
		if (goal - now < 4) following = true;
		if (following && goal - now >= 1) write(goal - now < 3 ? goal : Math.ceil(now + (goal - now) * 0.3));
		last = read();
	}, 16);
	return () => clearInterval(timer);
}
