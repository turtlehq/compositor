// Lightweight reactive form store for Form.* components (no HTML <form> in Qt).

function normalizeErrors(raw) {
	const out = {};
	if (!raw || typeof raw !== 'object') return out;
	for (const [key, val] of Object.entries(raw)) {
		if (!val) continue;
		const list = Array.isArray(val) ? val.filter(Boolean).map(String) : [String(val)];
		if (list.length > 0) out[key] = list;
	}
	return out;
}

export function createForm({ initialValues = {}, validate = undefined, onSubmit = undefined } = {}) {
	let values = $state({ ...initialValues });
	let errors = $state({});
	let touched = $state({});
	let submitting = $state(false);

	function validateAll() {
		if (typeof validate !== 'function') {
			errors = {};
			return true;
		}
		const next = normalizeErrors(validate(values));
		errors = next;
		return Object.keys(next).length === 0;
	}

	function validateField(name) {
		if (typeof validate !== 'function') return true;
		const all = normalizeErrors(validate(values));
		const next = { ...errors };
		if (all[name]) next[name] = all[name];
		else delete next[name];
		errors = next;
		return !all[name];
	}

	function setValue(name, value) {
		values = { ...values, [name]: value };
		if (touched[name]) validateField(name);
	}

	async function submit() {
		const nextTouched = { ...touched };
		for (const key of Object.keys(values)) nextTouched[key] = true;
		touched = nextTouched;
		if (!validateAll()) return false;
		submitting = true;
		try {
			await onSubmit?.({ ...values });
			return true;
		} finally {
			submitting = false;
		}
	}

	function reset() {
		values = { ...initialValues };
		errors = {};
		touched = {};
		submitting = false;
	}

	return {
		get values() { return values; },
		set values(v) { values = v; },
		get errors() { return errors; },
		set errors(v) { errors = v; },
		get touched() { return touched; },
		get submitting() { return submitting; },
		setValue,
		validateField,
		validateAll,
		submit,
		reset,
	};
}

