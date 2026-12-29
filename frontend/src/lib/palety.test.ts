import fs from 'fs';
import path from 'path';
import { PALETY, paletaZUstawien } from './palety';

/* Kontrast liczymy wprost z index.css. Zmiana jednego koloru „bo ładniej”
   potrafi odebrać czytelność polu, którego nikt akurat nie ogląda. */

const css = fs.readFileSync(path.join(__dirname, '..', 'index.css'), 'utf8');

/** Zmienne z wszystkich reguł o dokładnie takim selektorze, w kolejności pliku. */
function zmienne(selektor: string): Record<string, string> {
  const wynik: Record<string, string> = {};
  const reguly = Array.from(css.matchAll(/([^{}]+)\{([^{}]*)\}/g));
  for (const [, sel, tresc] of reguly) {
    const lista = sel
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split(',')
      .map((s) => s.trim());
    if (!lista.includes(selektor)) continue;
    for (const [, k, v] of Array.from(tresc.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g))) wynik[k] = v;
  }
  return wynik;
}

function paleta(id: string, motyw: 'dark' | 'light'): Record<string, string> {
  const jasny = motyw === 'light';
  return {
    ...zmienne(':root'),
    ...(jasny ? zmienne(":root[data-theme='light']") : {}),
    ...zmienne(`:root[data-paleta='${id}']`),
    ...(jasny ? zmienne(`:root[data-paleta='${id}'][data-theme='light']`) : {})
  };
}

function jasnosc(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function kontrast(a: string, b: string): number {
  const [x, y] = [jasnosc(a), jasnosc(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

const TEKST: [string, string][] = [
  ['text', 'canvas'], ['text', 'surface'], ['text', 'surface-2'], ['text', 'surface-3'],
  ['text-mid', 'canvas'], ['text-mid', 'surface'], ['text-mid', 'surface-2'],
  ['muted', 'canvas'], ['muted', 'surface'], ['muted', 'surface-2'],
  ['accent', 'canvas'], ['accent', 'surface'], ['accent', 'surface-2'], ['accent', 'accent-soft'],
  ['accent-fg', 'accent-solid'], ['accent-fg', 'accent-solid-hover'],
  ['value', 'canvas'], ['value', 'surface'], ['value', 'surface-2'],
  ['success', 'surface'], ['success', 'success-soft'],
  ['warn', 'surface'], ['warn', 'warn-soft'],
  ['danger', 'surface'], ['danger', 'danger-soft'], ['text', 'accent-soft']
];
const OBRYSY: [string, string][] = [
  ['field-edge', 'canvas'], ['field-edge', 'surface'], ['ring', 'canvas'], ['ring', 'surface']
];

describe.each(PALETY.map((p) => p.id))('paleta %s', (id) => {
  describe.each(['dark', 'light'] as const)('motyw %s', (motyw) => {
    const p = paleta(id, motyw);
    test.each(TEKST)('tekst %s na %s ma co najmniej 4,5:1', (a, b) => {
      expect(kontrast(p[a], p[b])).toBeGreaterThanOrEqual(4.5);
    });
    test.each(OBRYSY)('obrys %s na %s ma co najmniej 3:1', (a, b) => {
      expect(kontrast(p[a], p[b])).toBeGreaterThanOrEqual(3);
    });
  });
});

test('obca albo brakująca paleta w danych daje domyślną', () => {
  expect(paletaZUstawien(undefined)).toBe('lechrol');
  expect(paletaZUstawien('różowa')).toBe('lechrol');
  expect(paletaZUstawien('niebieska')).toBe('niebieska');
});
