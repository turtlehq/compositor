// Every array operation on a $state array, against the same one on a plain
// array. Runs in Qt, from tst_state_arrays.qml.
export const operations = {
	push: (a) => a.push(7),
	'push several': (a) => a.push(7, 8),
	pop: (a) => a.pop(),
	shift: (a) => a.shift(),
	'shift until empty': (a) => { while (a.length) a.shift(); return a.shift(); },
	unshift: (a) => a.unshift(7, 8),
	splice: (a) => copy(a.splice(1, 1, 7, 8, 9)),
	'splice to the end': (a) => copy(a.splice(-2)),
	reverse: (a) => a.reverse() === a,
	sort: (a) => a.sort() === a,
	'sort with a function': (a) => a.sort((x, y) => y - x) === a,
	fill: (a) => a.fill(7, 1) === a,
	copyWithin: (a) => a.copyWithin(0, 2) === a,
	'write past the end': (a) => { a[a.length] = 7; },
	'write inside': (a) => { a[1] = 7; },
	'shorten with length': (a) => { a.length = 1; },
	'empty with length': (a) => { a.length = 0; return a[0]; },
	'length--': (a) => { a.length--; },
	'length then push': (a) => { a.length = 1; a.push(9); },
	delete: (a) => delete a[1],
	indexOf: (a) => [a.indexOf(2), a.indexOf(4), a.indexOf(99), a.indexOf(3, 1)],
	lastIndexOf: (a) => [a.lastIndexOf(2), a.lastIndexOf(4), a.lastIndexOf(99)],
	includes: (a) => [a.includes(2), a.includes(4), a.includes(99)],
	find: (a) => [a.find((x) => x > 3), a.findIndex((x) => x > 3)],
	map: (a) => a.map((x, i) => x * i),
	filter: (a) => a.filter((x) => x > 1),
	reduce: (a) => [a.reduce((x, y) => x + y, ''), a.reduceRight((x, y) => x + y, '')],
	'some and every': (a) => [a.some((x) => x > 3), a.every((x) => x < 4)],
	forEach: (a) => { const seen = []; a.forEach((x, i) => seen.push([i, x])); return seen; },
	slice: (a) => [a.slice(), a.slice(1, 3), a.slice(-1)],
	concat: (a) => [a.concat([9]), [9].concat(a)],
	join: (a) => [a.join('-'), String(a)],
	spread: (a) => [[...a, 9], Math.max(...a)],
	'for of': (a) => { const seen = []; for (const x of a) seen.push(x); return seen; },
	'for in': (a) => { const seen = []; for (const i in a) seen.push(i); return seen; },
	iterators: (a) => [[...a.entries()], [...a.keys()], [...a.values()]],
	'Object.keys': (a) => [Object.keys(a), Object.entries(a), Object.values(a)],
	'Array.from': (a) => [Array.from(a), Array.isArray(a), a.length],
	'Object.assign': (a) => Object.assign([], a),
	in: (a) => [0 in a, 3 in a, 9 in a],
	destructure: (a) => { const [first, ...rest] = a; return [first, rest]; },
	stringify: (a) => [JSON.stringify(a), JSON.stringify({ a }), JSON.stringify(a, null, 1)],
	'nested stringify': (a) => { a.push([1, [2]], { b: [3] }); return JSON.stringify(a); }
};

export const objectOperations = {
	'add a key': (o) => { o.c = 3; },
	'Object.keys': (o) => [Object.keys(o), Object.values(o), Object.entries(o)],
	stringify: (o) => JSON.stringify(o),
	'for in': (o) => { const seen = []; for (const k in o) seen.push(k); return seen; },
	spread: (o) => ({ ...o, z: 1 }),
	'Object.assign': (o) => Object.assign({}, o),
	rest: (o) => { const { a, ...rest } = o; return [a, rest]; },
	hasOwnProperty: (o) => ['a', 'b', 'c'].map((k) => Object.prototype.hasOwnProperty.call(o, k)),
	in: (o) => ['a', 'b', 'c'].map((k) => k in o),
	delete: (o) => [delete o.a, delete o.b, Object.keys(o)],
	'delete then add': (o) => { delete o.b; o.b = 5; return Object.keys(o).sort(); },
	defineProperty: (o) => { Object.defineProperty(o, 'd', { value: 4, writable: true, enumerable: true, configurable: true }); return Object.keys(o); },
	getOwnPropertyDescriptor: (o) => Object.getOwnPropertyDescriptor(o, 'b')
};

function copy(a) {
	const out = [];
	for (let i = 0; i < a.length; i++) out[i] = a[i];
	return out;
}

const state = (value) => {
	const s = $state(value);
	return s;
};

function outcome(operation, value) {
	let result;
	try {
		result = operation(value);
	} catch (error) {
		result = `threw ${error}`;
	}
	return JSON.stringify([result, Array.isArray(value) ? copy(value) : [value.a, value.b, value.c, value.d]]);
}

function compare(all, plain, asState) {
	const wrong = [];
	for (const name in all) {
		const first = outcome(all[name], asState());
		const expected = outcome(all[name], plain());
		// Again: Qt remembers what kind of array a line of code last worked on.
		const again = outcome(all[name], asState());
		if (first !== expected) wrong.push(`${name}: ${first} instead of ${expected}`);
		else if (again !== expected) wrong.push(`${name}, after a plain one: ${again} instead of ${expected}`);
	}
	return wrong;
}

/** @returns {string[]} what differs, one line each */
export function differences() {
	return [
		...compare(operations, () => [3, 1, 2, 4], () => state([3, 1, 2, 4])),
		// Changed after creation, because $state keeps changes beside the original.
		...compare(operations, () => [3, 1, 2, 4], () => { const a = state([3, 1, 2]); a[3] = 4; return a; }),
		...compare(objectOperations, () => ({ a: 1, b: 2 }), () => state({ a: 1, b: 2 })),
		...compare(objectOperations, () => ({ a: 1, b: 2 }), () => { const o = state({ a: 1 }); o.b = 2; return o; })
	];
}
