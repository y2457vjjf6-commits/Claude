/** Wyszukiwanie wspólne dla wszystkich list.
 *
 *  „zaluzje" ma znaleźć „Żaluzje", a „siejka rolety" — „Rolety Siejka".
 *  Przy ladzie pisze się szybko, bez ogonków i w dowolnej kolejności, a pusta
 *  lista w odpowiedzi wygląda jak brak dokumentu, a nie jak literówka. */
import { normalizujNazwe } from './photos';

/** Czy wszystkie słowa frazy stoją w którymś z pól. Pusta fraza pasuje zawsze. */
export function pasujeFraza(pola: unknown[], fraza: string): boolean {
  const slowa = normalizujNazwe(fraza).split(' ').filter(Boolean);
  if (!slowa.length) return true;
  const tekst = pola.map((p) => normalizujNazwe(String(p ?? ''))).join(' \n ');
  return slowa.every((s) => tekst.includes(s));
}
