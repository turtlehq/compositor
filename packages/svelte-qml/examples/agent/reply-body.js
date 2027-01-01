/** Split assistant markdown into prose and fenced code blocks for CodeBlock + Markdown. */
export function replySegments(text) {
	if (!text?.includes('```')) return [{ type: 'markdown', text }];
	const parts = [];
	const re = /```([\w-]*)\r?\n?([\s\S]*?)```/g;
	let last = 0;
	let match;
	while ((match = re.exec(text))) {
		if (match.index > last) {
			const chunk = text.slice(last, match.index);
			if (chunk.trim()) parts.push({ type: 'markdown', text: chunk });
		}
		parts.push({ type: 'code', lang: match[1] || '', code: match[2].replace(/\s+$/, '') });
		last = match.index + match[0].length;
	}
	if (last < text.length) {
		const tail = text.slice(last);
		if (tail.trim()) parts.push({ type: 'markdown', text: tail });
	}
	return parts.length ? parts : [{ type: 'markdown', text }];
}