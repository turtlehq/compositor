// Server-sent events from a fetch response, in Qt and the browser. Unlike
// EventSource it can send headers and a body, and it does not reconnect.

/**
 * Calls `onEvent({ type, data, id })` for each event until the stream ends.
 * Rejects if the stream breaks, is aborted, or `onEvent` throws. In Qt, ask with
 * `Accept: text/event-stream`: stopping then really closes the connection.
 */
export async function readEvents(response, onEvent) {
	if (!response.body) throw new TypeError('readEvents: the response has no body');
	const reader = response.body.getReader();
	const decoder = new TextDecoder();
	let rest = '';
	let type = '';
	let data = [];
	let id = '';

	const line = (text) => {
		if (!text) {
			if (data.length) onEvent({ type: type || 'message', data: data.join('\n'), id });
			type = '';
			data = [];
			return;
		}
		const at = text.indexOf(':');
		const field = at < 0 ? text : text.slice(0, at);
		const value = at < 0 ? '' : text.slice(at + 1).replace(/^ /, '');
		if (field === 'data') data.push(value);
		else if (field === 'event') type = value;
		else if (field === 'id') id = value;
	};

	for (;;) {
		const { value, done } = await reader.read();
		if (done) return;
		rest += decoder.decode(value, { stream: true });
		// A \r at the very end may be half of a \r\n.
		const whole = /\r$/.test(rest) ? rest.slice(0, -1) : rest;
		const lines = whole.split(/\r\n|\n|\r/);
		rest = lines.pop() + rest.slice(whole.length);
		try {
			lines.forEach(line);
		} catch (error) {
			await reader.cancel();
			throw error;
		}
	}
}
