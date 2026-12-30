// A server on a free port for the fetch tests.
import { createServer } from 'node:http';

export async function startServer() {
	const requested = [];
	const left = new Set();
	const chats = new Set();
	let streams = 0;
	const server = createServer(async (req, res) => {
		requested.push(req.url);
		const chunks = [];
		for await (const chunk of req) chunks.push(chunk);
		const { pathname, searchParams } = new URL(req.url, 'http://localhost');
		const reply = (status, headers, body) => { res.writeHead(status, headers); res.end(body); };
		if (pathname === '/redirect') return reply(302, { location: '/echo?r=1' });
		if (pathname === '/slow') return void setTimeout(() => res.end('slow'), 3000).unref();
		if (pathname === '/ticks') {
			// One event every 60 ms, cut in the middle of the turtle.
			res.on('close', () => { if (!res.writableFinished) left.add(searchParams.get('id')); });
			res.writeHead(200, { 'content-type': 'text/event-stream' });
			res.flushHeaders();
			const times = Number(searchParams.get('n') ?? 1000);
			let sent = 0;
			// One timer after the other: on a busy machine two would mix their halves.
			let timer = setTimeout(function send() {
				const event = Buffer.from(`data: 🐢 ${sent}\n\n`);
				res.write(event.subarray(0, 8));
				timer = setTimeout(() => {
					res.write(event.subarray(8));
					if (++sent === times) res.end();
					else timer = setTimeout(send, 40);
				}, 20);
			}, 60);
			return void res.on('close', () => clearTimeout(timer));
		}
		// As turtle-agent's server/chat/routes.ts.
		if (pathname.startsWith('/api/')) {
			const json = (status, value) => reply(status, { 'content-type': 'application/json' }, JSON.stringify(value));
			const body = chunks.length ? JSON.parse(Buffer.concat(chunks)) : null;
			if (pathname === '/api/open') return reply(200, {}, String(chats.size));
			if (pathname === '/api/auth/redeem') return body.code === 'good' ? json(200, { token: 't' }) : json(401, { error: 'That code has expired.' });
			if (req.headers.authorization !== 'Bearer t') return json(401, { error: 'No token' });
			if (pathname === '/api/chats') return json(201, { chat: { id: 'c1' } });
			if (pathname === '/api/chats/c1/messages') {
				for (const chat of chats) chat.write(`data: ${JSON.stringify({ type: 'message', text: body.text })}\n\n`);
				return json(202, {});
			}
			if (pathname === '/api/chats/c1/cancel') {
				for (const chat of chats) chat.write(`data: ${JSON.stringify({ type: 'status', status: 'ready', error: null })}\n\n`);
				return json(200, { ok: true });
			}
			chats.add(res);
			res.on('close', () => chats.delete(res));
			res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8' });
			res.write(`: keep-alive\n\ndata: ${JSON.stringify({ type: 'snapshot', messages: [], status: 'ready' })}\n\n`);
			// The ninth stream sends nothing more, so the chat rests on it.
			if (++streams < 9) res.write(`data: ${JSON.stringify({ type: 'status', status: 'ready', error: null })}\n\n`);
			return;
		}
		if (pathname === '/left') return reply(200, {}, String(left.has(searchParams.get('id'))));
		if (pathname === '/drop') return req.socket.destroy();
		if (pathname === '/half') {
			res.writeHead(200, { 'content-length': 100 });
			res.write('only this');
			return void setTimeout(() => req.socket.destroy(), 50);
		}
		if (pathname === '/bin') return reply(200, { 'content-type': 'application/octet-stream' }, Buffer.from([0, 255, 128, 10, 13, 65]));
		if (pathname === '/utf8') return reply(200, { 'content-type': 'text/plain; charset=utf-8' }, 'héllo 🐢');
		if (pathname === '/204') return reply(204);
		if (pathname === '/404') {
			res.statusMessage = 'Nope';
			return reply(404, { 'x-a': '1, 2' }, 'missing');
		}
		const item = /^\/items\/(\w+)$/.exec(pathname);
		if (item) return void setTimeout(() => (item[1] === 'bad' ? reply(500, {}, '') : reply(200, {}, JSON.stringify({ name: `item ${item[1]}` }))), Number(searchParams.get('ms') ?? 100));
		reply(200, { 'content-type': 'application/json' }, JSON.stringify({ method: req.method, url: req.url, headers: req.headers, hex: Buffer.concat(chunks).toString('hex') }));
	});
	await new Promise((done) => server.listen(0, '127.0.0.1', done));
	return {
		base: `http://127.0.0.1:${server.address().port}`,
		requested,
		stop: () => { server.closeAllConnections(); server.close(); }
	};
}
