// For the thinking, which is drawn small and plain: drop Markdown's marks and
// keep the shape. Replies use the Markdown component.
export function plain(text) {
	return text
		.replace(/^[ \t]*[*-][ \t]+/gm, '•  ')
		.replace(/^#{1,6}[ \t]+/gm, '')
		.replace(/\*\*([^*\n]+)\*\*/g, '$1')
		.replace(/(^|[\s(])\*([^*\s][^*\n]*)\*/gm, '$1$2')
		.replace(/`([^`\n]+)`/g, '$1');
}

/** The end of a long text, from a word boundary. */
export function tail(text, max) {
	if (text.length <= max) return text;
	const cut = text.slice(-max);
	return '… ' + cut.slice(cut.indexOf(' ') + 1);
}
