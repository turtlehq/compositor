// Qt's JavaScript engine (V4, seen in 6.12.1) makes the last call of a function a jump, and
// forgets that something was still to be done with its result:
//
//     const save = () => (page.title = read());   // reads, and never sets the title
//     return this.size = measure();               // the same
//
// This puts such an assignment in a call of its own, `__set(page.title = read())`, whose
// arguments are worked out first. build.mjs runs it over the whole bundle, libraries too.
import { parse } from 'acorn';

export const HELPER = 'const __set = (value) => value;';

/** Does working out `node` end in a call, which V4 would jump to? */
function endsInCall(node) {
	switch (node.type) {
		case 'CallExpression':
		case 'TaggedTemplateExpression':
			return true;
		case 'ChainExpression':
			return endsInCall(node.expression);
		case 'ConditionalExpression':
			return endsInCall(node.consequent) || endsInCall(node.alternate);
		case 'LogicalExpression':
		case 'AssignmentExpression':
			return endsInCall(node.right);
		case 'SequenceExpression':
			return endsInCall(node.expressions[node.expressions.length - 1]);
		default:
			return false;
	}
}

/** The assignments that are the last thing `node` does. */
function lastAssignments(node, found) {
	switch (node.type) {
		case 'AssignmentExpression':
			if (/^(=|\?\?=|\|\|=|&&=)$/.test(node.operator) && endsInCall(node.right)) found.push(node);
			break;
		case 'ConditionalExpression':
			lastAssignments(node.consequent, found);
			lastAssignments(node.alternate, found);
			break;
		case 'LogicalExpression':
			lastAssignments(node.right, found);
			break;
		case 'SequenceExpression':
			lastAssignments(node.expressions[node.expressions.length - 1], found);
			break;
	}
}

/** @returns {{ code: string, count: number }} `code` without the helper it needs */
export function keepLastAssignments(code) {
	const found = [];
	const visit = (node) => {
		if (node.type === 'ReturnStatement' && node.argument) lastAssignments(node.argument, found);
		else if (node.type === 'ArrowFunctionExpression' && node.expression) lastAssignments(node.body, found);
		for (const key in node) {
			const value = node[key];
			if (Array.isArray(value)) {
				for (const child of value) if (typeof child?.type === 'string') visit(child);
			} else if (typeof value?.type === 'string') visit(value);
		}
	};
	visit(parse(code, { ecmaVersion: 'latest', sourceType: 'module' }));

	const edits = found.flatMap(({ start, end }) => [{ at: start, text: '__set(' }, { at: end, text: ')' }]);
	// One can be inside another's function. At the same place, the one that closes goes first.
	edits.sort((a, b) => a.at - b.at || (a.text === ')' ? -1 : 1));
	let out = '';
	let from = 0;
	for (const { at, text } of edits) {
		out += code.slice(from, at) + text;
		from = at;
	}
	return { code: out + code.slice(from), count: found.length };
}
