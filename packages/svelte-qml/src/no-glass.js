// Parity switch: plain panels on both hosts, instead of Apple glass or the CSS frost.
// QML: `--no-glass` in Qt.application.arguments. Web: `?no-glass` on the page URL.

export function noGlassFromArgs(args) {
	return Boolean(args && [...args].includes('--no-glass'));
}

export function noGlassFromSearch(search) {
	if (!search) return false;
	const q = new URLSearchParams(String(search).replace(/^\?/, ''));
	return q.has('no-glass');
}

export function noGlassOnQml() {
	try {
		const args = typeof Qt !== 'undefined' && Qt.application ? Qt.application.arguments : [];
		return noGlassFromArgs(args);
	} catch {
		return false;
	}
}

export function noGlassOnWeb() {
	try {
		return typeof location !== 'undefined' && noGlassFromSearch(location.search);
	} catch {
		return false;
	}
}
