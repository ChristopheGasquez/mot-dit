import { readFileSync } from 'node:fs';

// WCAG 2.x AA (CA-110): 4.5 for text, 3 for large text (tiles and keys) and the focus ring
const TEXT = 4.5;
const LARGE = 3;
const NON_TEXT = 3;

const PAIRS: [text: string, background: string, minimum: number][] = [
  ['ink', 'bg', TEXT],
  ['ink', 'surface', TEXT],
  ['ink', 'surface-window', TEXT],
  ['ink-soft', 'surface', TEXT],
  ['muted', 'bg', TEXT],
  ['muted', 'surface', TEXT],
  ['muted', 'surface-window', TEXT],
  ['accent-text', 'bg', TEXT],
  ['accent-text', 'surface', TEXT],
  ['on-accent', 'accent', TEXT],
  ['on-correct', 'correct', TEXT],
  ['on-present', 'present', TEXT],
  ['ink', 'surface-keyboard', LARGE],
  ['locked-letter', 'surface-keyboard', LARGE],
  ['on-absent', 'absent', LARGE],
  ['ink', 'key', LARGE],
  ['on-key-absent', 'key-absent', LARGE],
  ['accent-text', 'bg', NON_TEXT],
  ['accent-text', 'surface', NON_TEXT],
  ['accent-text', 'key', NON_TEXT],
];

const colors = Object.fromEntries(
  [
    ...readFileSync('src/styles/variables/_colors.scss', 'utf8').matchAll(
      /--mdt-color-([\w-]+):\s*(#[0-9a-f]{6})/gi,
    ),
  ].map(([, name, hex]) => [name, hex]),
);

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe('colour contrasts (CA-110)', () => {
  it.each(PAIRS)('%s on %s reaches %d:1', (text, background, minimum) => {
    expect(colors[text], text).toBeDefined();
    expect(colors[background], background).toBeDefined();

    expect(ratio(colors[text], colors[background])).toBeGreaterThanOrEqual(minimum);
  });
});
