// The Turtle mark, in the order its pulse travels: shell, head, clockwise
// around the rim, then back to the shell. Each tile is a filled path from
// apps/compositor/assets/turtle-mark.svg, so it draws in Qt and in the browser.

export const TURTLE_LOADER_DEFAULT_DURATION = 1400;

const PULSE_RADIUS = 0.28;

export const TURTLE_TILES = [
  {
    name: 'shell',
    phase: 0,
    d: 'M373.362 226.643C388.087 211.919 411.96 211.919 426.684 226.643L573.37 373.324C588.094 388.047 588.094 411.92 573.37 426.644L426.684 573.324C411.96 588.048 388.087 588.048 373.362 573.324L226.677 426.644C211.952 411.92 211.952 388.047 226.677 373.324L373.362 226.643Z',
  },
  {
    name: 'head',
    phase: 1 / 7,
    d: 'M406.524 93.4982C402.934 97.088 397.113 97.088 393.523 93.4982L356.523 56.499C352.933 52.9092 352.933 47.089 356.523 43.4992L393.523 6.50002C397.113 2.91025 402.934 2.91025 406.524 6.50003L443.524 43.4992C447.114 47.089 447.114 52.9092 443.524 56.499L406.524 93.4982Z',
  },
  {
    name: 'front-right',
    phase: 2 / 7,
    d: 'M686.499 186.483C693.955 193.939 693.955 206.027 686.499 213.482L613.499 286.481C606.043 293.937 593.954 293.937 586.498 286.481L513.497 213.482C506.041 206.027 506.041 193.939 513.497 186.483L586.498 113.484C593.954 106.029 606.043 106.029 613.499 113.484L686.499 186.483Z',
  },
  {
    name: 'back-right',
    phase: 3 / 7,
    d: 'M586.659 513.282C594.021 505.921 605.957 505.921 613.319 513.282L686.66 586.621C694.022 593.983 694.022 605.919 686.66 613.28L613.319 686.619C605.957 693.981 594.021 693.981 586.659 686.619L513.318 613.28C505.956 605.919 505.956 593.983 513.318 586.621L586.659 513.282Z',
  },
  {
    name: 'tail',
    phase: 4 / 7,
    d: 'M356.689 756.666C353.008 752.985 353.008 747.017 356.689 743.336L393.359 706.667C397.04 702.986 403.009 702.986 406.69 706.667L443.36 743.336C447.041 747.017 447.041 752.985 443.36 756.666L406.69 793.335C403.009 797.016 397.04 797.016 393.359 793.335L356.689 756.666Z',
  },
  {
    name: 'back-left',
    phase: 5 / 7,
    d: 'M286.502 586.454C293.958 593.909 293.958 605.997 286.502 613.453L213.501 686.452C206.045 693.907 193.957 693.907 186.501 686.452L113.5 613.453C106.044 605.997 106.044 593.909 113.5 586.454L186.501 513.455C193.957 506 206.045 506 213.501 513.455L286.502 586.454Z',
  },
  {
    name: 'front-left',
    phase: 6 / 7,
    d: 'M186.502 113.498C193.958 106.042 206.047 106.042 213.503 113.498L286.503 186.496C293.959 193.952 293.959 206.04 286.503 213.496L213.503 286.494C206.047 293.95 193.958 293.95 186.502 286.494L113.501 213.496C106.046 206.04 106.046 193.952 113.501 186.496L186.502 113.498Z',
  },
];

function parseHex(value) {
  let text = String(value ?? '').trim().toLowerCase();
  if (text.startsWith('#')) text = text.slice(1);
  if (/^[0-9a-f]{3}$/.test(text)) text = text[0] + text[0] + text[1] + text[1] + text[2] + text[2];
  if (!/^[0-9a-f]{6}$/.test(text)) return null;
  return [0, 2, 4].map((at) => parseInt(text.slice(at, at + 2), 16));
}

function toHex(rgb) {
  return `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
}

function blend(from, to, amount) {
  return toHex(from.map((channel, i) => channel + (to[i] - channel) * amount));
}

/** Mix two hex colors. Anything else is returned untouched. */
export function mixHex(from, to, amount) {
  const a = parseHex(from);
  const b = parseHex(to);
  const t = Number.isFinite(amount) ? Math.max(0, Math.min(1, amount)) : 0;
  if (!a || !b) return from || to || '#9a918a';
  return blend(a, b, t);
}

function wrapPhase(phase) {
  const value = Number(phase);
  if (!Number.isFinite(value) || value === 0) return 0;
  return ((value % 1) + 1) % 1;
}

function pulse(phase, offset) {
  let distance = Math.abs(phase - offset);
  if (distance > 0.5) distance = 1 - distance;
  if (distance >= PULSE_RADIUS) return 0;
  const wave = 0.5 + 0.5 * Math.cos((Math.PI * distance) / PULSE_RADIUS);
  return wave * wave;
}

/**
 * One frame of the loader: a soft pulse travels from the shell around the rim.
 * `phase` is one lap as 0..1. `colors` is a theme's color map.
 */
export function turtleFills(phase, colors) {
  const base = colors?.['muted-foreground'] ?? '#9a918a';
  const highlight = colors?.primary ?? colors?.foreground ?? '#fafafa';
  const from = parseHex(base);
  const to = parseHex(highlight);
  const at = wrapPhase(phase);
  return TURTLE_TILES.map((tile) => {
    const amount = pulse(at, tile.phase);
    if (!from || !to) return amount > 0 ? highlight : base;
    return blend(from, to, amount);
  });
}

/** The mark at rest, for reduced motion: every tile in the spinner's color. */
export function turtleStaticFills(colors) {
  const base = colors?.['muted-foreground'] ?? '#9a918a';
  return TURTLE_TILES.map(() => base);
}
