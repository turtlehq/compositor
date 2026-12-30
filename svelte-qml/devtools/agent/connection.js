// Asks the hub (../hub.mjs) for commands and posts back the results. The app
// always calls out, so it works from a phone, and long polling needs nothing
// beyond the XMLHttpRequest every QML app has.
import { begin, describeNew, end, run } from './commands.js';
import { onSessionBegan } from './pick.js';

/* global DEVTOOLS_URL */

let link = null;

export function connect(stage) {
	const mine = { session: null, results: [], seen: undefined, request: null };
	link = mine;

	const poll = () => {
		if (link !== mine) return;
		const request = new XMLHttpRequest();
		mine.request = request;
		request.onreadystatechange = () => {
			if (request.readyState !== 4 || link !== mine) return;
			mine.request = null;
			// Another window took over.
			if (request.status === 410) return disconnect();
			if (request.status !== 200) {
				mine.session = null;
				setTimeout(poll, 1000);
				return;
			}
			mine.results = [];
			mine.seen = undefined;
			const { session, commands } = JSON.parse(request.responseText);
			if (session !== mine.session) {
				mine.session = session;
				begin(stage, session);
				onSessionBegan();
			}
			for (const { id, method, params } of commands) {
				try {
					mine.results.push({ id, value: run(method, params) });
				} catch (error) {
					mine.results.push({ id, error: error.message });
				}
			}
			if (commands.length) mine.seen = describeNew();
			poll();
		};
		request.open('POST', `${DEVTOOLS_URL}/app`);
		request.setRequestHeader('Content-Type', 'application/json');
		request.send(JSON.stringify({ session: mine.session, results: mine.results, seen: mine.seen }));
	};
	poll();
}

export function disconnect() {
	if (!link) return;
	const { request } = link;
	link = null;
	request?.abort();
	end();
}
