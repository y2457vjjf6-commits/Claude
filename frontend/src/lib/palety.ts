/** Palety interfejsu do wyboru w Ustawieniach.
 *
 *  Sama wartość trafia do `data-paleta` na elemencie `html`; kolory siedzą
 *  w index.css. Tutaj trzymamy tylko to, czego potrzebuje ekran ustawień. */
import type { Palette } from '../types';

export interface OpisPalety {
  id: Palette;
  nazwa: string;
  opis: string;
  /** Próbki: akcja, kwoty, tło ciemne, tło jasne */
  probki: [string, string, string, string];
}

export const PALETY: OpisPalety[] = [
  {
    id: 'lechrol',
    nazwa: 'Lechrol',
    opis: 'Pomarańcz z katalogu firmy, kwoty w morskim',
    probki: ['#C2410C', '#0B6B63', '#1B1917', '#F6F5F4']
  },
  {
    id: 'morska',
    nazwa: 'Morska',
    opis: 'Morska zieleń, kwoty w bursztynie',
    probki: ['#0F766E', '#AB5900', '#131920', '#F9FAFC']
  },
  {
    id: 'niebieska',
    nazwa: 'Niebieska',
    opis: 'Wygląd programu do wersji 33',
    probki: ['#245FD4', '#AB5900', '#131920', '#F9FAFC']
  }
];

/** Paleta zapisana w danych albo domyślna, gdy wartości nie ma lub jest obca. */
export function paletaZUstawien(id: string | undefined): Palette {
  return PALETY.some((p) => p.id === id) ? (id as Palette) : 'lechrol';
}
