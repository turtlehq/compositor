// Where the trace demo finds its replay server. Qt takes `--server URL`; the
// browser takes `?server=URL`, or the local replay server on port 4178.
export function traceServerUrl({ args = [], search = '', location = undefined } = {}) {
	const clean = (value) => {
		const text = String(value ?? '').trim().replace(/\/+$/, '');
		if (!text || text === 'off' || text === 'none') return '';
		return text;
	};
	const at = args.indexOf('--server');
	if (at >= 0) return clean(args[at + 1]);
	const params = new URLSearchParams(search || '');
	if (params.has('server')) return clean(params.get('server'));
	if (location?.protocol && location?.hostname) {
		return `${location.protocol}//${location.hostname}:4178`;
	}
	return '';
}
