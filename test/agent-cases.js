// The agent demo's server transport, run in Node and in Qt against the routes
// of turtle-agent that test/fetch-server.mjs imitates.
import { serverTransport } from '../examples/agent/server.js';

export async function agentRun(base) {
	const seen = [];
	const until = async (test) => {
		for (let i = 0; i < 400 && !test(); i++) await new Promise((r) => setTimeout(r, 30));
		if (!test()) throw new Error(`waited too long; saw ${JSON.stringify(seen).slice(-400)}`);
	};
	const wrong = [];
	const refused = serverTransport({ url: base, code: 'old' });
	refused.start((event) => wrong.push(event));
	// Each stream goes over the limit after its snapshot, so the next follows.
	const chat = serverTransport({ url: base, code: 'good', maxStreamChars: 10 });
	chat.start((event) => seen.push(event));
	const snapshots = () => seen.filter((event) => event.type === 'snapshot').length;
	await until(() => snapshots() >= 9);
	await new Promise((r) => setTimeout(r, 200));
	if (snapshots() !== 9) throw new Error(`${snapshots()} streams; a snapshot alone must not start another`);
	chat.send('hé');
	await until(() => seen.some((event) => event.type === 'message'));
	// The message put its stream over the limit too. What the server says between two
	// streams is only in the next snapshot, so cancel once the next stream is open.
	await until(() => snapshots() === 10);
	const before = seen.length;
	chat.cancel();
	await until(() => seen.slice(before).some((event) => event.type === 'status' && event.status === 'ready'));
	chat.stop();
	await new Promise((r) => setTimeout(r, 200));
	const count = seen.length;
	const open = await (await fetch(`${base}/api/open`)).text();
	await new Promise((r) => setTimeout(r, 200));
	return [wrong.map((event) => event.error ?? event.status), seen.find((event) => event.type === 'message').text, seen.length === count, open];
}

export const agentExpected = [['connecting', 'That code has expired.'], 'hé', true, '0'];
