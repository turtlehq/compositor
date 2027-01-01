// Relative URLs for fetch. A browser resolves them against the page; Qt has no
// page, so an app sets a base once, with setBaseUrl from '#platform'. Not done
// with Qt's URL class: it puts "/api" of "https://a.b/c/" at "/c/api".

let base = null;

const ABSOLUTE = /^([a-z][a-z0-9+.-]*):/i;
const PARTS = /^(https?:)\/\/([^/?#]+)([^?#]*)(\?[^#]*)?/i;

export function setBaseUrl(url) {
	if (url != null && !PARTS.test(String(url))) throw new TypeError(`setBaseUrl: not an http or https URL: ${url}`);
	base = url == null ? null : String(url);
}

/** The absolute URL to request, without its #fragment. */
export function resolveUrl(input) {
	const url = String(input).trim();
	const scheme = ABSOLUTE.exec(url);
	if (scheme) {
		if (!PARTS.test(url)) throw new TypeError(`fetch: only http and https URLs work in Qt: ${url}`);
		return url.replace(/#.*$/, '');
	}
	if (!base) throw new TypeError(`fetch: "${url}" is relative, and Qt has no page to resolve it against. Call setBaseUrl() when the app starts`);
	const [, protocol, host, path, query = ''] = PARTS.exec(base);
	const [, target, search] = /^([^?#]*)(\?[^#]*)?/.exec(url);
	if (target.startsWith('//')) return `${protocol}${target}${search ?? ''}`;
	if (!target) return `${protocol}//${host}${path || '/'}${search ?? query}`;
	const full = target.startsWith('/') ? target : `${path.replace(/[^/]*$/, '') || '/'}${target}`;
	return `${protocol}//${host}${withoutDots(full)}${search ?? ''}`;
}

function withoutDots(path) {
	const out = [];
	const parts = path.split('/').slice(1);
	parts.forEach((part, i) => {
		const last = i === parts.length - 1;
		if (part === '..') out.pop();
		else if (part !== '.') out.push(part);
		if (last && (part === '..' || part === '.')) out.push('');
	});
	return `/${out.join('/')}`;
}
