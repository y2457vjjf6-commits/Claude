/** Porównanie zapisanych ofert z cennikiem.
 *
 *  Zapisana oferta nie zmienia cen sama, więc kwota sprzed poprawki programu
 *  albo sprzed zmiany cennika zostaje w niej na zawsze. Tu tylko szukamy
 *  różnic — niczego w ofertach nie zmieniamy.
 */
import type { Offer, OfferItem, OfferOption, PriceTable } from '../types';
import { priceTablesFor } from './cennik';
import { przeliczPozycje, przeliczWOpcji } from './offerPricing';
import { fullOptionItem, isOptionGroup, optionLabel } from './offerOptions';
import { groupLpNumbers, itemTotal, itemUnitPrice, offerTotals, parseNumber } from './offers';
import { priceItem } from './pricing';

export interface RoznicaCeny {
  /** Miejsce w ofercie: tabela, pozycja i opcja (null = zwykła tabela) */
  gi: number;
  ii: number;
  oi: number | null;
  lp: string;
  /** Nazwa opcji; pusta w zwykłej tabeli */
  opcja: string;
  nazwa: string;
  opis: string;
  /** Cena sztuki z dopłatami: zapisana w ofercie i z cennika */
  jest: number;
  /** null = cennik nie ma dziś ceny dla tej pozycji */
  powinno: number | null;
  /** Nazwa tabeli cennika, z której pochodzi `powinno` */
  tabela: string;
  /** Cenę wpisał człowiek, więc różnica może być zamierzona */
  reczna: boolean;
  poprawna: OfferItem | null;
}

const puste = (s: string | undefined) => String(s ?? '').trim() === '';

function porownaj(
  it: OfferItem,
  szkielet: OfferItem | null,
  wlasne: PriceTable[] | undefined
): Pick<RoznicaCeny, 'nazwa' | 'opis' | 'jest' | 'powinno' | 'tabela' | 'reczna' | 'poprawna'> | null {
  const kwotaReczna = !puste(it.totalOverride);
  // Pozycja bez ceny nie jest „inna niż w cenniku” — nikt jej jeszcze nie wycenił
  if (puste(it.unitPrice) && !kwotaReczna) return null;
  const reczna = kwotaReczna || it.priceSource !== 'cennik';

  const doWyceny: OfferItem = { ...it, unitPrice: '', totalOverride: undefined, priceSource: undefined };
  const policzona = szkielet ? przeliczWOpcji(doWyceny, szkielet, wlasne) : przeliczPozycje(doWyceny, wlasne);
  const maCene = !puste(policzona.unitPrice);
  // Ręczna cena rzeczy spoza cennika (moskitiery) nie ma się z czym różnić
  if (!maCene && reczna) return null;

  const ilosc = parseNumber(it.qty);
  const jest = kwotaReczna && ilosc > 0 ? itemTotal(it) / ilosc : itemUnitPrice(it);
  const powinno = maCene ? itemUnitPrice(policzona) : null;
  if (powinno !== null && Math.abs(powinno - jest) < 0.01) return null;

  const pelna = szkielet ? { ...fullOptionItem(szkielet, policzona), spec: szkielet.spec } : policzona;
  return {
    nazwa: it.name || szkielet?.name || '',
    opis: pelna.material,
    jest,
    powinno,
    tabela: priceItem(pelna, priceTablesFor(wlasne)).table?.name || '',
    reczna,
    poprawna: maCene ? policzona : null
  };
}

/** Pozycje oferty, których cena jest inna niż w cenniku. */
export function roznicePozycji(offer: Offer, wlasne?: PriceTable[]): RoznicaCeny[] {
  const grupy = offer.groups || [];
  const numery = groupLpNumbers(grupy, offer.continuousNumbering);
  return grupy.flatMap((g, gi) => {
    const zbadaj = (it: OfferItem | undefined, ii: number, opcja?: OfferOption, oi = 0): RoznicaCeny[] => {
      const r = it && porownaj(it, opcja ? g.items[ii] || null : null, wlasne);
      if (!r) return [];
      return [{ ...r, gi, ii, oi: opcja ? oi : null, lp: numery[gi]?.[ii] || String(ii + 1), opcja: opcja ? optionLabel(opcja, oi) : '' }];
    };
    return isOptionGroup(g)
      ? (g.options || []).flatMap((o, oi) => (o.items || []).flatMap((it, ii) => zbadaj(it, ii, o, oi)))
      : g.items.flatMap((it, ii) => zbadaj(it, ii));
  });
}

/** O ile zmieni się wartość oferty po wstawieniu cen z cennika — z rabatem
 *  i z wybraną opcją, czyli tak, jak liczy ją sama oferta. */
export function zmianaWartosci(offer: Offer, roznice: RoznicaCeny[]): { jest: number; bedzie: number } {
  const nowa = (gi: number, ii: number, oi: number | null, it: OfferItem) =>
    roznice.find((r) => r.gi === gi && r.ii === ii && r.oi === oi)?.poprawna || it;
  const poprawiona: Offer = {
    ...offer,
    groups: (offer.groups || []).map((g, gi) => ({
      ...g,
      items: g.items.map((it, ii) => nowa(gi, ii, null, it)),
      options: g.options?.map((o, oi) => ({ ...o, items: o.items.map((it, ii) => nowa(gi, ii, oi, it)) }))
    }))
  };
  return { jest: offerTotals(offer).total, bedzie: offerTotals(poprawiona).total };
}

export interface OfertaZRoznica {
  offer: Offer;
  roznice: RoznicaCeny[];
  jest: number;
  bedzie: number;
}

/** Oferty do sprawdzenia, od największej różnicy. Odrzucone pomijamy: nie ma
 *  już czego w nich poprawiać. `reczne` wybiera ceny wpisane przez człowieka
 *  zamiast podstawionych z cennika. */
export function ofertyZRoznica(
  sprawdzone: { offer: Offer; roznice: RoznicaCeny[] }[],
  reczne: boolean
): OfertaZRoznica[] {
  return sprawdzone
    .map(({ offer, roznice }) => ({ offer, roznice: roznice.filter((r) => r.reczna === reczne) }))
    .filter((x) => x.roznice.length)
    .map((x) => ({ ...x, ...zmianaWartosci(x.offer, x.roznice) }))
    .sort((a, b) => Math.abs(b.bedzie - b.jest) - Math.abs(a.bedzie - a.jest) || b.offer.date.localeCompare(a.offer.date));
}

/* Oferty nie zmieniają się w miejscu — każda poprawka daje nowy obiekt. Dzięki
   temu powrót z edycji sprawdza ponownie tylko tę jedną poprawioną. */
let pamiec = new WeakMap<Offer, RoznicaCeny[]>();
let pamiecDla: PriceTable[] | undefined;

export function sprawdzOferty(offers: Offer[], wlasne?: PriceTable[]): { offer: Offer; roznice: RoznicaCeny[] }[] {
  if (pamiecDla !== wlasne) {
    pamiec = new WeakMap();
    pamiecDla = wlasne;
  }
  return offers
    .filter((o) => o.status !== 'odrzucona')
    .map((offer) => {
      let roznice = pamiec.get(offer);
      if (!roznice) {
        roznice = roznicePozycji(offer, wlasne);
        pamiec.set(offer, roznice);
      }
      return { offer, roznice };
    });
}
