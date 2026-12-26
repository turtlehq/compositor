// A server on a free port for the fetch tests.
import { createServer } from 'node:http';

export async function startServer() {
	const requested = [];
	const server = createServer(async (req, res) => {
		requested.push(req.url);
		const chunks = [];
		for await (const chunk of req) chunks.push(chunk);
		const { pathname, searchParams } = new URL(req.url, 'http://localhost');
		const reply = (status, headers, body) => { res.writeHead(status, headers); res.end(body); };
		if (pathname === '/redirect') return reply(302, { location: '/echo?r=1' });
		if (pathname === '/slow') return void setTimeout(() => res.end('slow'), 3000).unref();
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
