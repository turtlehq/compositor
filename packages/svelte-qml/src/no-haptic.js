// Parity switch: no trackpad ticks. QML: `--no-haptic` in Qt.application.arguments.
// Web: `?no-haptic` on the page URL. The browser is a no-op either way.
export function noHapticFromArgs(args) {
	return Boolean(args && [...args].includes('--no-haptic'));
}

export function noHapticFromSearch(search) {
	if (!search) return false;
	const q = new URLSearchParams(String(search).replace(/^\?/, ''));
	return q.has('no-haptic');
}

export function noHapticOnQml() {
	try {
		const args = typeof Qt !== 'undefined' && Qt.application ? Qt.application.arguments : [];
		return noHapticFromArgs(args);
	} catch {
		return false;
	}
}

export function noHapticOnWeb() {
	try {
		return typeof location !== 'undefined' && noHapticFromSearch(location.search);
	} catch {
		return false;
	}
}
