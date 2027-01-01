// TextDecoder for Qt, whose engine has none. UTF-8 only.
export class TextDecoder {
	constructor(label = 'utf-8', { fatal = false, ignoreBOM = false } = {}) {
		if (!/^\s*(unicode-1-1-)?utf-?8\s*$/i.test(label)) throw new RangeError(`TextDecoder: only UTF-8 works in Qt, not "${label}"`);
		this.encoding = 'utf-8';
		this.fatal = fatal;
		this.ignoreBOM = ignoreBOM;
		this._reset();
	}

	_reset() {
		this._begun = false;
		this._start();
	}

	/** Ready for a character's first byte. */
	_start() {
		this._code = 0;
		this._needed = 0;
		this._low = 0x80;
		this._high = 0xbf;
	}

	decode(input, { stream = false } = {}) {
		const bytes = input === undefined ? [] : ArrayBuffer.isView(input) ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength) : new Uint8Array(input);
		let out = '';
		const bad = () => {
			this._start();
			if (this.fatal) {
				this._reset();
				throw new TypeError('The encoded data was not valid UTF-8');
			}
			this._begun = true;
			out += '\ufffd';
		};
		for (let i = 0; i < bytes.length; i++) {
			const byte = bytes[i];
			if (this._needed) {
				if (byte < this._low || byte > this._high) {
					bad();
					i--; // This byte may start the next character.
					continue;
				}
				this._low = 0x80;
				this._high = 0xbf;
				this._code = (this._code << 6) | (byte & 0x3f);
				if (--this._needed) continue;
			} else if (byte < 0x80) {
				this._code = byte;
			} else if (byte >= 0xc2 && byte <= 0xf4) {
				// The narrower ranges leave out overlong forms, surrogates and
				// anything past U+10FFFF.
				if (byte === 0xe0) this._low = 0xa0;
				if (byte === 0xed) this._high = 0x9f;
				if (byte === 0xf0) this._low = 0x90;
				if (byte === 0xf4) this._high = 0x8f;
				this._needed = byte < 0xe0 ? 1 : byte < 0xf0 ? 2 : 3;
				this._code = byte & (0x3f >> this._needed);
				continue;
			} else {
				bad();
				continue;
			}
			const code = this._code;
			this._start();
			if (code !== 0xfeff || this._begun || this.ignoreBOM) out += String.fromCodePoint(code);
			this._begun = true;
		}
		if (!stream) {
			if (this._needed) bad();
			this._reset();
		}
		return out;
	}
}
