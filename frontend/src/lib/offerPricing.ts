/** Przeliczanie pozycji oferty z cennika po każdej poprawce.
 *
 *  Zasada: cena wpisana ręcznie jest nietykalna, a wszystko, co się od ceny
 *  liczy w procentach, liczy się od ceny obecnej, nigdy od poprzedniej.
 */
import type { OfferItem, PriceSurcharge, PriceTable } from '../types';
import { priceTablesFor } from './cennik';
import { przeliczSkonfigurowana } from './konfigurator';
import { fullOptionItem } from './offerOptions';
import { parseNumber } from './offers';
import { isDimensionField, itemDimensions, jestNarzutem, priceItem, surchargeAmount } from './pricing';

const pusta = (cena: string | undefined) => String(cena || '').trim() === '';

/** Dopłata procentowa od podanej ceny; stałe i zależne od wymiaru bez zmian. */
function odCeny(d: PriceSurcharge, cena: number): PriceSurcharge {
  return typeof d.percent === 'number' ? { ...d, amount: Math.round(cena * d.percent) / 100 } : d;
}

/** Pozycja po ręcznym wpisaniu ceny. Wpisana kwota jest ceną tej tkaniny,
 *  więc narzut producenta już się do niej nie dolicza. */
export function zCenaReczna(it: OfferItem): OfferItem {
  const { priceSource: _zrodlo, ...reszta } = it;
  if (!it.surcharges) return reszta;
  const cena = parseNumber(it.unitPrice);
  return { ...reszta, surcharges: it.surcharges.filter((d) => !jestNarzutem(d)).map((d) => odCeny(d, cena)) };
}

/** Przelicza pozycję po cenniku: cenę, narzut tkaniny i zaznaczone dopłaty.
 *
 *  Cenę podstawiamy tylko wtedy, gdy pole jest puste albo poprzednia kwota też
 *  pochodzi z cennika. */
export function przeliczPozycje(poz: OfferItem, wlasne: PriceTable[] | undefined): OfferItem {
  // Pozycja z konfiguratora wie, z której tabeli powstała. Gdy ktoś zmieni
  // jej produkt, traci to wskazanie i liczy się jak każda inna.
  const zKonfiguratora = przeliczSkonfigurowana(poz, wlasne);
  if (zKonfiguratora) return zKonfiguratora;

  const { config: _config, priceTable: _tabela, ...it } = poz;
  const wycena = priceItem(it, priceTablesFor(wlasne));
  const wymiar = itemDimensions(it);
  const dostepne = wycena.table?.surcharges || [];
  const reczna = !pusta(it.unitPrice) && it.priceSource !== 'cennik';
  const zCennika = wycena.status === 'ok' && typeof wycena.cost === 'number' ? wycena.cost : null;
  const cena = reczna ? parseNumber(it.unitPrice) : zCennika ?? 0;

  const doplaty = (it.surcharges || [])
    .filter((d) => !jestNarzutem(d))
    // Dopłata poprzedniego produktu (drabinka od żaluzji) nie przechodzi na
    // nowy, który jej nie ma. Póki produkt jest nierozpoznany, czeka: nazwa
    // bywa właśnie w połowie wpisywania.
    .filter((d) => !wycena.table || dostepne.some((x) => x.name === d.name))
    .map((d) => {
      const wzorzec = dostepne.find((x) => x.name === d.name);
      const kwota = wzorzec ? surchargeAmount(wzorzec, wymiar, cena) : null;
      return wzorzec && kwota !== null ? { ...wzorzec, amount: kwota } : odCeny(d, cena);
    });

  if (reczna) return { ...it, surcharges: doplaty };
  // kwota z cennika przestała obowiązywać — czyścimy ją, zamiast zostawiać starą
  if (zCennika === null) return { ...it, unitPrice: '', priceSource: undefined, surcharges: doplaty };
  return {
    ...it,
    unitPrice: String(zCennika),
    priceSource: 'cennik',
    surcharges: wycena.narzut ? [wycena.narzut, ...doplaty] : doplaty
  };
}

/** Wycena pozycji opcji. Liczy z pełnego opisu (wymiar ze szkieletu, materiał
 *  z opcji), ale zapisuje wyłącznie to, co do opcji należy. */
export function przeliczWOpcji(it: OfferItem, szkielet: OfferItem, wlasne: PriceTable[] | undefined): OfferItem {
  const w = przeliczPozycje({ ...it, material: fullOptionItem(szkielet, it).material, spec: szkielet.spec }, wlasne);
  return {
    ...it,
    unitPrice: w.unitPrice,
    priceSource: w.priceSource,
    surcharges: w.surcharges,
    config: w.config,
    priceTable: w.priceTable
  };
}

/** Pozycja w pozostałych opcjach, gdy w jednej zmieniono wspólny wymiar.
 *
 *  Opcja bywa zapisana z własną kopią wymiaru, więc najpierw przepisujemy
 *  nowy, a potem liczymy cenę. Bez zmiany wymiaru opcja zostaje nietknięta. */
export function poZmianieWymiaru(
  it: OfferItem,
  przed: OfferItem,
  po: OfferItem,
  wlasne: PriceTable[] | undefined
): OfferItem {
  const wymiary = (x: OfferItem) =>
    (x.spec || []).filter((w) => isDimensionField(w.label)).map((w) => ({ nazwa: w.label.trim().toLowerCase(), value: w.value }));
  const nowe = wymiary(po);
  if (JSON.stringify(wymiary(przed)) === JSON.stringify(nowe)) return it;
  const spec = it.spec?.map((w) => {
    const nowy = nowe.find((n) => n.nazwa === w.label.trim().toLowerCase());
    return nowy ? { ...w, value: nowy.value } : w;
  });
  const zWymiarem = spec ? { ...it, spec } : it;
  // Pusta opcja, której nikt jeszcze nie opisał, nie ma czego wyceniać
  if (!String(it.name || '').trim() && !String(it.material || '').trim()) return zWymiarem;
  return przeliczWOpcji(zWymiarem, po, wlasne);
}
