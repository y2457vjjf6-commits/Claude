/** Konfigurator produktu — jak przy zamawianiu samochodu: model, wymiar,
 *  tkanina, kolor, sterowanie, dodatki, a cena zmienia się po każdym wyborze.
 *
 *  Podział jest ważny. Modele, grupy cenowe, tkaniny i dopłaty pochodzą
 *  z cennika producenta i tylko one wpływają na cenę. Kolory lameli, sposoby
 *  montażu i reszta wyborów bez dopłaty to lista robocza: trafiają do
 *  specyfikacji, ale kwoty nie ruszają. Niczego, co kosztuje, nie ma tutaj
 *  „na oko" — jeśli cennik czegoś nie wycenia, cenę wpisuje człowiek.
 */
import type { OfferGroup, OfferItem, OfferSpecRow, PriceSurcharge, PriceTable, ProductConfig } from '../types';
import { CENNIK, materialyDla } from './cennik';
import { formatCm, itemDimensions, lookupPrice, matchTable, surchargeAmount, toCm, Wymiar } from './pricing';
import { priceVertical, SzerokoscPasa, VERTICALE } from './verticale';
import { parseNumber } from './offers';
import { syncOptions } from './offerOptions';
import { uid } from './storage';

/* ------------------------------- Katalog ------------------------------- */

export type RodzajPodgladu = 'roleta' | 'kaseta' | 'dziennoc' | 'zaluzja' | 'plisa' | 'vertical' | 'moskitiera' | 'rzymska' | 'zewnetrzna';

export interface Kolor {
  nazwa: string;
  hex: string;
}

export interface Wybor {
  /** Etykieta wiersza specyfikacji */
  nazwa: string;
  opcje: string[];
}

export interface ModelProduktu {
  id: string;
  nazwa: string;
  opis: string;
  podglad: RodzajPodgladu;
  /** Szerokość lameli albo pasa w mm — do rysunku */
  lamela?: number;
  /** Cenniki tego modelu. Gdy jest ich kilka, wybiera kolor: UNI w antracycie
   *  kosztuje inaczej niż biały, a drewnopodobny jeszcze inaczej. */
  cenniki: { plik: string; kolory?: Kolor[] }[];
  /** Verticale liczy się z m² i mb, a nie z siatki */
  pas?: SzerokoscPasa;
  /** Kolory do wyboru, gdy nie wynikają z cennika */
  kolory?: Kolor[];
  /** Jak nazwać kolor w specyfikacji, np. „Kolor kasety" */
  coKolor: string;
  wybory: Wybor[];
  /** Nazwa pozycji na ofercie. Musi trafiać na właściwą tabelę cennika także
   *  bez podpowiedzi konfiguratora — pilnuje tego test. */
  pozycja: (kolor: string) => string;
  /** Dopłaty, których ten model nie może mieć, choć stoją we wspólnym cenniku */
  bezDoplat?: string[];
}

export interface RodzinaProduktow {
  id: string;
  nazwa: string;
  opis: string;
  /** Klucz rysunku z biblioteki ikon */
  ikona: string;
  modele: ModelProduktu[];
}

const K = (nazwa: string, hex: string): Kolor => ({ nazwa, hex });

const DREWNOPODOBNE: Kolor[] = [
  K('Turner Oak', '#B08A5E'), K('Jasny dąb', '#C79F69'), K('Winchester', '#A8743F'), K('Dąb', '#A67B4B'),
  K('Złoty dąb', '#A5652A'), K('Orzech', '#5E3D28'), K('Dąb bagienny', '#4A3A30'), K('Wiśnia', '#7E3B25'),
  K('Mahoń', '#5B241B')
];

const LAMELE_ALU: Kolor[] = [
  K('biały', '#F4F4F1'), K('kremowy', '#EFE6D0'), K('beżowy', '#D3C1A2'), K('srebrny', '#BFC3C7'),
  K('szary', '#8E9297'), K('antracyt', '#3E4449'), K('czarny', '#1D1E20'), K('brązowy', '#5A4030')
];

const LAMELE_DREWNO: Kolor[] = [
  K('biały', '#F1EEE7'), K('naturalny', '#D8B98A'), K('dąb', '#B98B55'), K('orzech', '#6B4630'),
  K('wenge', '#3B2C26'), K('szary', '#9B958D'), K('czarny', '#232120')
];

const PROFILE: Kolor[] = [
  K('biały', '#F4F4F1'), K('brązowy', '#5A4030'), K('antracyt', '#3E4449'), K('czarny', '#1D1E20'), K('anoda', '#BFC3C7')
];

const RAMKI: Kolor[] = [
  K('biały', '#F4F4F1'), K('brązowy', '#5A4030'), K('antracyt', '#3E4449'), K('czarny', '#1D1E20'),
  K('złoty dąb', '#A5652A'), K('orzech', '#5E3D28')
];

const STRONA: Wybor = { nazwa: 'Strona sterowania', opcje: ['prawa', 'lewa'] };
const MONTAZ_ROLETY: Wybor = { nazwa: 'Montaż', opcje: ['do ściany', 'do sufitu', 'na skrzydle okna', 'we wnęce'] };
const MONTAZ_UNI: Wybor = { nazwa: 'Montaż', opcje: ['przyklejany do listwy', 'przykręcany do listwy'] };
const NAWIJANIE: Wybor = { nazwa: 'Nawijanie tkaniny', opcje: ['od strony okna', 'od strony pokoju'] };
const LANCUSZEK: Wybor = { nazwa: 'Łańcuszek', opcje: ['biały', 'szary', 'brązowy', 'czarny'] };
const DRABINKA: Wybor = { nazwa: 'Sznurki i drabinka', opcje: ['w kolorze lameli', 'białe', 'szare', 'czarne'] };
const STRONY_ZALUZJI: Wybor = { nazwa: 'Strona sterowania', opcje: ['prawa', 'lewa', 'sznurek prawy, drążek lewy', 'sznurek lewy, drążek prawy'] };

const rolety = (): Pick<ModelProduktu, 'coKolor' | 'kolory' | 'wybory'> => ({
  coKolor: 'Kolor osprzętu',
  kolory: PROFILE.filter((k) => k.nazwa !== 'anoda'),
  wybory: [STRONA, MONTAZ_ROLETY, NAWIJANIE, LANCUSZEK]
});

const zaluzja = (id: string, lamela: number, plik: string, opis: string, venus = false): ModelProduktu => ({
  id,
  nazwa: `${venus ? 'VENUS ' : ''}${lamela} mm`,
  opis,
  podglad: 'zaluzja',
  lamela,
  cenniki: [{ plik }],
  kolory: LAMELE_ALU,
  coKolor: 'Kolor lameli',
  wybory: [STRONY_ZALUZJI, { nazwa: 'Montaż', opcje: ['do ściany', 'do sufitu', 'na skrzydle okna', 'w świetle szyby'] }, DRABINKA],
  pozycja: () => `Żaluzja aluminiowa ${venus ? 'VENUS ' : ''}${lamela} mm`
});

const drewniana = (lamela: 25 | 50, bambus: boolean): ModelProduktu => ({
  id: `${bambus ? 'bambus' : 'drewno'}-${lamela}`,
  nazwa: `${bambus ? 'Bambusowa' : 'Drewniana'} ${lamela} mm`,
  opis: lamela === 25 ? 'Wąska lamela, do mniejszych okien' : 'Szeroka lamela, dobry widok przy otwartych',
  podglad: 'zaluzja',
  lamela,
  cenniki: [{ plik: `zaluzje-drewno-${lamela}` }],
  kolory: LAMELE_DREWNO,
  coKolor: 'Kolor lameli',
  wybory: [STRONY_ZALUZJI, { nazwa: 'Montaż', opcje: ['do ściany', 'do sufitu', 'we wnęce'] }, DRABINKA],
  pozycja: () => `Żaluzja ${bambus ? 'bambusowa' : 'drewniana'} ${lamela} mm`,
  ...(bambus ? { bezDoplat: ['Drabinka taśmowa (tylko drewno)'] } : {})
});

const bezCennika = (
  id: string, nazwa: string, opis: string, podglad: RodzajPodgladu, coKolor: string, kolory: Kolor[], wybory: Wybor[], pozycja: string
): ModelProduktu => ({ id, nazwa, opis, podglad, cenniki: [], kolory, coKolor, wybory, pozycja: () => pozycja });

const SIATKA: Wybor = { nazwa: 'Siatka', opcje: ['standardowa szara', 'standardowa czarna', 'antyalergiczna', 'wzmocniona'] };

/** Wszystko, co da się skonfigurować. Kolejność jest kolejnością na ekranie. */
export const RODZINY: RodzinaProduktow[] = [
  {
    id: 'rolety',
    nazwa: 'Rolety wolnowiszące',
    opis: 'Tkanina na rurze, bez kasety',
    ikona: 'roleta-materialowa',
    modele: [
      { id: 'mini-19', nazwa: 'Mini 19 mm', opis: 'Na skrzydło okna, do 150 cm', podglad: 'roleta', cenniki: [{ plik: 'rolety-mini-19' }], ...rolety(), pozycja: () => 'Roleta materiałowa Mini 19 mm' },
      { id: 'midi-25', nazwa: 'Midi 25 mm', opis: 'Do 200 cm szerokości', podglad: 'roleta', cenniki: [{ plik: 'rolety-midi-25' }], ...rolety(), pozycja: () => 'Roleta materiałowa Midi 25 mm' },
      { id: 'rt-32', nazwa: 'RT 32 mm', opis: 'Do 250 cm, opcjonalny profil montażowy', podglad: 'roleta', cenniki: [{ plik: 'rolety-rt-32' }], ...rolety(), pozycja: () => 'Roleta materiałowa RT 32 mm' },
      { id: 'rt-40-45', nazwa: 'RT 40/45 mm', opis: 'Duże przeszklenia do 320 cm, także z silnikiem', podglad: 'roleta', cenniki: [{ plik: 'rolety-rt-40-45' }], ...rolety(), pozycja: () => 'Roleta materiałowa RT 40/45 mm' }
    ]
  },
  {
    id: 'kasetowe',
    nazwa: 'Rolety kasetowe UNI',
    opis: 'Kaseta i prowadnice na oknie',
    ikona: 'roleta-kasetowa',
    modele: [
      {
        id: 'uni',
        nazwa: 'System UNI',
        opis: 'Kolor kasety wybiera cennik: standard, antracyt albo drewnopodobny',
        podglad: 'kaseta',
        cenniki: [
          { plik: 'rolety-kasetowe-uni', kolory: [K('biały', '#F4F4F1'), K('brązowy', '#5A4030'), K('czarny', '#1D1E20')] },
          { plik: 'rolety-kasetowe-uni-antracyt', kolory: [K('antracyt', '#3E4449')] },
          { plik: 'rolety-kasetowe-uni-drewno', kolory: [...DREWNOPODOBNE, K('Anoda', '#BFC3C7')] }
        ],
        coKolor: 'Kolor kasety',
        wybory: [STRONA, MONTAZ_UNI, LANCUSZEK],
        pozycja: (k) => nazwaUni('Roleta kasetowa UNI', k)
      }
    ]
  },
  {
    id: 'dzien-noc',
    nazwa: 'Rolety dzień-noc',
    opis: 'Pasy przezierne i zaciemniające',
    ikona: 'roleta-dzien-noc',
    modele: [
      { id: 'dn-mini-19', nazwa: 'Mini 19 mm', opis: 'Na skrzydło okna, do 150 cm', podglad: 'dziennoc', cenniki: [{ plik: 'dn-mini-19' }], ...rolety(), wybory: [STRONA, MONTAZ_ROLETY, LANCUSZEK], pozycja: () => 'Roleta dzień-noc Mini 19 mm' },
      { id: 'dn-midi-32', nazwa: 'Midi 32 mm', opis: 'Do 250 cm, opcjonalna kaseta', podglad: 'dziennoc', cenniki: [{ plik: 'dn-midi-32' }], ...rolety(), wybory: [STRONA, MONTAZ_ROLETY, LANCUSZEK], pozycja: () => 'Roleta dzień-noc Midi 32 mm' },
      {
        id: 'dn-uni',
        nazwa: 'System UNI',
        opis: 'W kasecie, z prowadnicami na oknie',
        podglad: 'dziennoc',
        cenniki: [
          { plik: 'dn-uni-bialy', kolory: [K('biały', '#F4F4F1'), K('brązowy', '#5A4030')] },
          { plik: 'dn-uni-antracyt', kolory: [K('antracyt', '#3E4449'), K('czarny', '#1D1E20')] },
          { plik: 'dn-uni-drewno', kolory: [...DREWNOPODOBNE, K('Anoda', '#BFC3C7')] }
        ],
        coKolor: 'Kolor kasety',
        wybory: [STRONA, MONTAZ_UNI, LANCUSZEK],
        pozycja: (k) => nazwaUni('Roleta dzień-noc UNI', k)
      }
    ]
  },
  {
    id: 'dachowe',
    nazwa: 'Rolety dachowe DECOLUX',
    opis: 'Do okien połaciowych',
    ikona: 'roleta-kasetowa',
    modele: [
      {
        id: 'decolux',
        nazwa: 'DECOLUX',
        opis: 'Prowadnice trzymają tkaninę na skosie',
        podglad: 'kaseta',
        cenniki: [
          { plik: 'decolux-bialy', kolory: [K('biały', '#F4F4F1'), K('anoda', '#BFC3C7')] },
          { plik: 'decolux-drewno', kolory: [K('jasna sosna', '#D6B179'), K('ciemna sosna', '#8E5F33')] }
        ],
        coKolor: 'Kolor kasety',
        wybory: [],
        pozycja: (k) => `Roleta dachowa DECOLUX, ${k}`
      }
    ]
  },
  {
    id: 'zaluzje-alu',
    nazwa: 'Żaluzje aluminiowe',
    opis: 'Lamela 16, 25 albo 50 mm',
    ikona: 'zaluzja-aluminiowa',
    modele: [
      zaluzja('alu-16', 16, 'zaluzje-alu-16', 'Najwęższa lamela, na skrzydło okna'),
      zaluzja('alu-25', 25, 'zaluzje-alu-25', 'Najczęściej wybierana'),
      zaluzja('alu-50', 50, 'zaluzje-alu-50', 'Szeroka lamela, do 350 cm'),
      zaluzja('venus-16', 16, 'venus-16', 'System VENUS, wąska lamela', true),
      zaluzja('venus-25', 25, 'venus-25', 'System VENUS, lamela 25 mm', true)
    ]
  },
  {
    id: 'zaluzje-drewno',
    nazwa: 'Żaluzje drewniane i bambusowe',
    opis: 'Lamela 25 albo 50 mm',
    ikona: 'zaluzja-drewniana',
    modele: [drewniana(25, false), drewniana(50, false), drewniana(25, true), drewniana(50, true)]
  },
  {
    id: 'plisy',
    nazwa: 'Plisy',
    opis: 'Zasłaniają okno od góry i od dołu',
    ikona: 'zaluzja-plisowana',
    modele: [
      {
        id: 'plisa',
        nazwa: 'Plisa okienna',
        opis: 'Dwa ruchome profile, dowolna część okna',
        podglad: 'plisa',
        cenniki: [{ plik: 'plisy' }],
        kolory: PROFILE,
        coKolor: 'Kolor profili',
        wybory: [{ nazwa: 'Typ montażu', opcje: ['przykręcany do listwy', 'na uchwytach bezinwazyjnych', 'w listwie przyszybowej', 'do sufitu'] }],
        pozycja: () => 'Plisa okienna'
      }
    ]
  },
  {
    id: 'verticale',
    nazwa: 'Verticale',
    opis: 'Pasy pionowe, liczone z metra',
    ikona: 'zaluzja-pionowa',
    modele: (['89', '127'] as SzerokoscPasa[]).map((pas) => ({
      id: `vertical-${pas}`,
      nazwa: `Pas ${pas} mm`,
      opis: pas === '89' ? 'Drobniejszy podział, do biur i mieszkań' : 'Szerszy pas, mniej łączeń',
      podglad: 'vertical',
      lamela: Number(pas),
      cenniki: [],
      pas,
      kolory: PROFILE,
      coKolor: 'Kolor szyny',
      wybory: [{ nazwa: 'Zbieranie pasów', opcje: ['w lewo', 'w prawo', 'na dwie strony', 'do środka'] }, STRONA, { nazwa: 'Montaż', opcje: ['do sufitu', 'do ściany'] }],
      pozycja: () => `Żaluzja pionowa (verticale), pas ${pas} mm`
    }))
  },
  {
    id: 'moskitiery',
    nazwa: 'Moskitiery',
    opis: 'Cena wpisywana ręcznie',
    ikona: 'moskitiera-ramkowa',
    modele: [
      bezCennika('ramkowa', 'Ramkowa', 'Stała ramka na oknie', 'moskitiera', 'Kolor ramki', RAMKI, [SIATKA, { nazwa: 'Mocowanie', opcje: ['zaczepy obrotowe', 'zaczepy sprężynowe', 'przykręcana'] }], 'Moskitiera ramkowa'),
      bezCennika('drzwiowa', 'Drzwiowa', 'Skrzydło na zawiasach', 'moskitiera', 'Kolor ramki', RAMKI, [SIATKA, { nazwa: 'Zawiasy', opcje: ['lewe', 'prawe'] }, { nazwa: 'Domykanie', opcje: ['magnes', 'zawias samodomykający'] }], 'Moskitiera drzwiowa'),
      bezCennika('plisowana', 'Plisowana', 'Składa się w harmonijkę', 'moskitiera', 'Kolor ramki', RAMKI, [SIATKA, { nazwa: 'Otwieranie', opcje: ['w lewo', 'w prawo', 'na dwie strony'] }], 'Moskitiera plisowana')
    ]
  },
  {
    id: 'inne',
    nazwa: 'Rzymskie i zewnętrzne',
    opis: 'Cena wpisywana ręcznie',
    ikona: 'roleta-rzymska',
    modele: [
      bezCennika('rzymska', 'Roleta rzymska', 'Tkanina układa się w fałdy', 'rzymska', 'Kolor mechanizmu', PROFILE.slice(0, 1), [STRONA, MONTAZ_ROLETY], 'Roleta rzymska'),
      bezCennika('zewnetrzna', 'Roleta zewnętrzna', 'Pancerz przed oknem', 'zewnetrzna', 'Kolor pancerza', RAMKI, [STRONA, { nazwa: 'Sterowanie', opcje: ['taśma', 'korba', 'silnik'] }], 'Roleta zewnętrzna')
    ]
  }
];

/** Nazwa rolety w systemie UNI z kolorem. Drewnopodobne i anoda mają własny
 *  cennik, a słowo w nazwie jest tym, po czym wycena go rozpoznaje. */
function nazwaUni(poczatek: string, kolor: string): string {
  const drewno = DREWNOPODOBNE.some((k) => k.nazwa === kolor);
  const srodek = drewno ? ' drewnopodobna' : '';
  return `${poczatek}${srodek}, kaseta ${kolor.toLowerCase()}`;
}

/** Barwy tkaniny do podglądu. Świadomie bez nazw handlowych: wzór wybiera się
 *  z próbnika, a te kolory mają tylko pomóc zobaczyć całość. */
export const BARWY_TKANIN: Kolor[] = [
  K('biel', '#F2EFE8'), K('len', '#DDD0BB'), K('piasek', '#C8AE88'), K('szarość', '#A9A8A4'), K('grafit', '#55585C'),
  K('granat', '#2E3F57'), K('butelkowa zieleń', '#2F4F45'), K('oliwka', '#7C7A52'), K('rdza', '#A9552F'), K('bordo', '#6B2B32')
];

/* ------------------------------- Odczyt ------------------------------- */

const KOLOR_WLASNY = '#B9B4AC';

export function rodzina(id: string): RodzinaProduktow {
  return RODZINY.find((r) => r.id === id) || RODZINY[0];
}

export function model(c: Pick<ProductConfig, 'product' | 'model'>): ModelProduktu {
  const r = rodzina(c.product);
  return r.modele.find((m) => m.id === c.model) || r.modele[0];
}

/** Kolory do wyboru — z cennika albo z listy modelu. */
export function kolory(m: ModelProduktu): Kolor[] {
  const zCennika = m.cenniki.flatMap((c) => c.kolory || []);
  return zCennika.length ? zCennika : m.kolory || [];
}

/** Czy kolor decyduje o cenie. Wtedy nie wolno wpisać własnego. */
export function kolorZmieniaCene(m: ModelProduktu): boolean {
  return m.cenniki.length > 1;
}

export function hexKoloru(m: ModelProduktu, nazwa: string): string {
  return kolory(m).find((k) => k.nazwa === nazwa)?.hex || KOLOR_WLASNY;
}

/** Plik cennika dla wybranego koloru; pusty, gdy produkt nie ma siatki. */
function plikCennika(m: ModelProduktu, kolor: string): string {
  const trafiony = m.cenniki.find((c) => c.kolory?.some((k) => k.nazwa === kolor));
  return (trafiony || m.cenniki[0])?.plik || '';
}

const tabelePliku = (plik: string): PriceTable[] =>
  plik ? CENNIK.filter((t) => t.id === plik || t.id.startsWith(`${plik}-`) && /^[A-Z0-9]{1,2}$/.test(t.id.slice(plik.length + 1))) : [];

const grupaTabeli = (plik: string, t: PriceTable) => (t.id === plik ? '' : t.id.slice(plik.length + 1));

/** Grupy cenowe produktu. Pusta lista = produkt bez podziału na grupy. */
export function grupy(c: ProductConfig): string[] {
  const plik = plikCennika(model(c), c.color);
  return tabelePliku(plik).map((t) => grupaTabeli(plik, t)).filter(Boolean);
}

export interface Tkanina {
  nazwa: string;
  grupa: string;
  /** Narzut producenta na tę tkaninę ponad cenę grupy */
  procent?: number;
}

/** Tkaniny z cennika dla tego produktu, razem z grupą cenową. */
export function tkaniny(c: ProductConfig): Tkanina[] {
  const m = model(c);
  if (m.pas) return VERTICALE.tkaniny.map((t) => ({ nazwa: t.nazwa, grupa: '' }));
  const plik = plikCennika(m, c.color);
  const dostepne = grupy(c);
  return plik ? materialyDla(plik).filter((t) => dostepne.includes(t.grupa)) : [];
}

export function wymiar(c: Pick<ProductConfig, 'width' | 'height'>): Wymiar | null {
  const width = toCm(parseNumber(c.width));
  const height = toCm(parseNumber(c.height));
  return width > 0 && height > 0 ? { width, height } : null;
}

/** Zakres wymiarów z siatki cennika; null = cennik nie stawia granic. */
export function zakres(c: ProductConfig): { minW: number; maxW: number; minH: number; maxH: number } | null {
  const plik = plikCennika(model(c), c.color);
  const t = tabelePliku(plik).find((x) => grupaTabeli(plik, x) === c.group) || tabelePliku(plik)[0];
  if (!t) return null;
  return { minW: t.widths[0], maxW: t.widths[t.widths.length - 1], minH: t.heights[0], maxH: t.heights[t.heights.length - 1] };
}

/* ------------------------------- Wycena ------------------------------- */

/** Dopłaty, z których wolno wziąć tylko jedną: okno ma jeden typ prowadnic
 *  i jeden silnik. Reszta jest niezależna. */
export function wykluczajace(nazwa: string): string {
  if (/^Prowadnice typ/.test(nazwa)) return 'Prowadnice';
  if (/^Sterowanie elektryczne/.test(nazwa)) return 'Napęd';
  return '';
}

/* Cennik nazywa dopłaty po księgowemu. Na ekranie i na ofercie ma stać, co
   klient dostaje, więc te nazwy podmieniamy — sama dopłata zachowuje nazwę
   z cennika, bo po niej jest rozpoznawana przy przeliczaniu. */
const LUDZKIE: Record<string, string> = {
  'Drabinka taśmowa (tylko drewno)': 'Drabinka taśmowa',
  'Dopłata za kasetę': 'Kaseta',
  'Dopłata do profilu montażowego': 'Profil montażowy',
  'Dopłata za opcję 2 i 3, zależna od szerokości': 'Wykonanie w opcji 2 lub 3',
  'Dopłata za opcję 3, zależna od szerokości': 'Wykonanie w opcji 3'
};

export function etykietaDodatku(nazwa: string): string {
  return LUDZKIE[nazwa] || nazwa;
}

export interface Dodatek {
  nazwa: string;
  /** null = poza zakresem cennika przy tym wymiarze */
  kwota: number | null;
  procent?: number;
  grupa: string;
  wzorzec: PriceSurcharge;
}

export type StanWyceny = 'ok' | 'brak-wymiaru' | 'poza-tabela' | 'wybierz-material' | 'cena-reczna';

export interface WycenaKonfiguracji {
  stan: StanWyceny;
  /** Cena bez dopłat */
  podstawa: number;
  doplaty: PriceSurcharge[];
  sztuka: number;
  razem: number;
  tabela: PriceTable | null;
  /** Kratka cennika, z której wzięto cenę: „140 × 160 cm" */
  kratka: string;
}

/** Tabela dla konfiguracji. Własna tabela wklejona w programie wygrywa
 *  z wbudowaną, tak samo jak przy zwykłej pozycji oferty. */
export function tabela(c: ProductConfig, wlasne: PriceTable[] = []): PriceTable | null {
  const plik = plikCennika(model(c), c.color);
  if (!plik) return null;
  const wbudowana = tabelePliku(plik).find((t) => grupaTabeli(plik, t) === c.group) || null;
  if (wlasne.length) {
    const trafiona = matchTable({ name: nazwaPozycji(c), material: opisMaterialu(c) }, [...wlasne, ...CENNIK]);
    if (trafiona && wlasne.includes(trafiona)) return trafiona;
  }
  return wbudowana;
}

const groszy = (x: number) => Math.round(x * 100) / 100;

function podstawaCeny(c: ProductConfig, wlasne: PriceTable[]): { stan: StanWyceny; kwota: number; tabela: PriceTable | null; kratka: string } {
  const m = model(c);
  const w = wymiar(c);
  const pusta = { kwota: 0, tabela: null, kratka: '' };
  if (!m.pas && !m.cenniki.length) return { ...pusta, stan: 'cena-reczna', kwota: parseNumber(c.manualPrice) };
  if (m.pas) {
    if (!c.fabric) return { ...pusta, stan: 'wybierz-material' };
    if (!w) return { ...pusta, stan: 'brak-wymiaru' };
    const v = priceVertical(c.fabric, m.pas, w.width, w.height);
    return v
      ? { stan: 'ok', kwota: v.razem, tabela: null, kratka: `${formatCm(groszy(v.metry))} m² tkaniny, ${formatCm(groszy(v.mb))} mb szyny` }
      : { ...pusta, stan: 'wybierz-material' };
  }
  const t = tabela(c, wlasne);
  if (!t) return { ...pusta, stan: 'wybierz-material' };
  if (!w) return { ...pusta, tabela: t, stan: 'brak-wymiaru' };
  const odczyt = lookupPrice(t, w);
  if (!odczyt) return { ...pusta, tabela: t, stan: 'poza-tabela' };
  return { stan: 'ok', kwota: odczyt.cost, tabela: t, kratka: `${formatCm(odczyt.cellWidth)} × ${formatCm(odczyt.cellHeight)} cm` };
}

/** Dopłaty dostępne dla konfiguracji, z kwotami dla obecnego wymiaru. */
export function dodatki(c: ProductConfig, wlasne: PriceTable[] = []): Dodatek[] {
  const m = model(c);
  const p = podstawaCeny(c, wlasne);
  const w = wymiar(c);
  const wzorce: PriceSurcharge[] = m.pas
    ? VERTICALE.doplaty.map((d) => (typeof d.procent === 'number' ? { name: d.nazwa, percent: d.procent } : { name: d.nazwa, amount: d.kwota }))
    : (p.tabela || tabelePliku(plikCennika(m, c.color))[0])?.surcharges || [];
  return wzorce
    .filter((d) => !(m.bezDoplat || []).includes(d.name))
    .map((d) => ({
      nazwa: d.name,
      kwota: surchargeAmount(d, w, p.stan === 'ok' ? p.kwota : undefined),
      ...(d.percent ? { procent: d.percent } : {}),
      grupa: wykluczajace(d.name),
      wzorzec: d
    }));
}

/** Pełna wycena: cena z siatki, narzut tkaniny i zaznaczone dodatki. */
export function wycen(c: ProductConfig, wlasne: PriceTable[] = []): WycenaKonfiguracji {
  const p = podstawaCeny(c, wlasne);
  const doplaty: PriceSurcharge[] = [];
  if (p.stan === 'ok' || p.stan === 'cena-reczna') {
    const tk = tkaniny(c).find((t) => t.nazwa === c.fabric);
    if (tk?.procent) {
      doplaty.push({ name: `Tkanina ${tk.nazwa}`, percent: tk.procent, amount: groszy((p.kwota * tk.procent) / 100) });
    }
    for (const d of dodatki(c, wlasne)) {
      if (c.extras.includes(d.nazwa) && d.kwota !== null) doplaty.push({ ...d.wzorzec, amount: d.kwota });
    }
  }
  const sztuka = groszy(p.kwota + doplaty.reduce((s, d) => s + (d.amount || 0), 0));
  return {
    stan: p.stan,
    podstawa: p.kwota,
    doplaty,
    sztuka,
    razem: groszy(sztuka * parseNumber(c.qty)),
    tabela: p.tabela,
    kratka: p.kratka
  };
}

/** Cena za sztukę przy każdej grupie — do porównania przed wyborem tkaniny. */
export function cenyGrup(c: ProductConfig, wlasne: PriceTable[] = []): Record<string, number | null> {
  return Object.fromEntries(
    grupy(c).map((g) => {
      const w = podstawaCeny({ ...c, group: g, fabric: '' }, wlasne);
      return [g, w.stan === 'ok' ? w.kwota : null];
    })
  );
}

/** Modele, które mieszczą podany wymiar — podpowiedź, gdy wybrany jest za mały. */
export function modeleMieszczace(c: ProductConfig): { product: string; model: string; nazwa: string }[] {
  const w = wymiar(c);
  if (!w) return [];
  return RODZINY.filter((r) => r.id === c.product)
    .flatMap((r) => r.modele.map((m) => ({ r, m })))
    .filter(({ m }) => m.id !== c.model && m.cenniki.length > 0)
    .filter(({ r, m }) => {
      const z = zakres(domyslna(r.id, m.id));
      return !!z && w.width <= z.maxW && w.height <= z.maxH;
    })
    .map(({ r, m }) => ({ product: r.id, model: m.id, nazwa: m.nazwa }));
}

/* ------------------------- Zakładanie i zmiany ------------------------- */

/** Konfiguracja startowa: pierwsza grupa, pierwszy kolor, pierwsze wybory. */
export function domyslna(produkt = RODZINY[0].id, modelId = ''): ProductConfig {
  const r = rodzina(produkt);
  const m = r.modele.find((x) => x.id === modelId) || r.modele[0];
  const c: ProductConfig = {
    product: r.id,
    model: m.id,
    color: kolory(m)[0]?.nazwa || '',
    fabric: '',
    group: '',
    choices: Object.fromEntries(m.wybory.map((w) => [w.nazwa, w.opcje[0]])),
    extras: [],
    pattern: '',
    previewColor: BARWY_TKANIN[1].hex,
    width: '',
    height: '',
    qty: '1',
    manualPrice: ''
  };
  return { ...c, group: grupy(c)[0] || '' };
}

/** Doprowadza konfigurację do porządku po zmianie: to, co nowy model też ma,
 *  zostaje; reszta wraca do wartości domyślnych. Wymiar i ilość nie znikają
 *  nigdy, bo okno się nie zmieniło. */
export function uporzadkuj(c: ProductConfig): ProductConfig {
  const m = model(c);
  const d = domyslna(c.product, m.id);
  const nastepna: ProductConfig = { ...c, product: rodzina(c.product).id, model: m.id };
  const znaneKolory = kolory(m).map((k) => k.nazwa);
  if (kolorZmieniaCene(m) ? !znaneKolory.includes(c.color) : !c.color.trim()) nastepna.color = d.color;
  const dostepneGrupy = grupy(nastepna);
  if (!dostepneGrupy.includes(c.group)) nastepna.group = dostepneGrupy[0] || '';
  const tk = tkaniny(nastepna).find((t) => t.nazwa === c.fabric);
  if (!tk) nastepna.fabric = '';
  else if (tk.grupa) nastepna.group = tk.grupa;
  nastepna.choices = Object.fromEntries(
    m.wybory.map((w) => [w.nazwa, String(c.choices?.[w.nazwa] || '').trim() ? c.choices[w.nazwa] : w.opcje[0]])
  );
  const dostepne = dodatki(nastepna).map((x) => x.nazwa);
  nastepna.extras = (c.extras || []).filter((e) => dostepne.includes(e));
  return nastepna;
}

/** Zmiana modelu: wybory z innego produktu (np. kolor lameli) nie przechodzą. */
export function zmienModel(c: ProductConfig, produkt: string, modelId = ''): ProductConfig {
  const nowa = domyslna(produkt, modelId);
  const m = model(nowa);
  const tenSamKolor = kolory(m).some((k) => k.nazwa === c.color);
  return uporzadkuj({
    ...c,
    product: nowa.product,
    model: nowa.model,
    color: tenSamKolor ? c.color : nowa.color,
    pattern: produkt === c.product ? c.pattern : '',
    choices: Object.fromEntries(
      m.wybory.map((w) => [w.nazwa, w.opcje.includes(c.choices[w.nazwa]) ? c.choices[w.nazwa] : w.opcje[0]])
    )
  });
}

/** Zaznacza albo zdejmuje dodatek, pilnując, by z jednej grupy był tylko jeden. */
export function przelaczDodatek(c: ProductConfig, nazwa: string): ProductConfig {
  if (c.extras.includes(nazwa)) return { ...c, extras: c.extras.filter((e) => e !== nazwa) };
  const g = wykluczajace(nazwa);
  return { ...c, extras: [...c.extras.filter((e) => !g || wykluczajace(e) !== g), nazwa] };
}

/* --------------------------- Pozycja oferty --------------------------- */

export function nazwaPozycji(c: ProductConfig): string {
  return model(c).pozycja(c.color);
}

/** Co stoi w drugiej linijce przed wymiarem: tkanina z numerem wzoru, a gdy
 *  jej nie wybrano — sama grupa cenowa. */
export function opisMaterialu(c: ProductConfig): string {
  const wzor = c.pattern.trim();
  const tkanina = c.fabric ? [c.fabric, wzor].filter(Boolean).join(' ') : wzor;
  const grupa = !c.fabric && c.group ? `Grupa ${c.group}` : '';
  return [tkanina, grupa].filter(Boolean).join(', ');
}

export function opisWymiaru(c: ProductConfig): string {
  const w = wymiar(c);
  return w ? `${formatCm(w.width)} x ${formatCm(w.height)} cm` : '';
}

export function specyfikacjaKonfiguracji(c: ProductConfig): OfferSpecRow[] {
  const m = model(c);
  const wiersze: OfferSpecRow[] = [];
  if (c.color.trim()) wiersze.push({ label: m.coKolor, value: c.color });
  for (const w of m.wybory) {
    const wartosc = String(c.choices[w.nazwa] || '').trim();
    if (wartosc) wiersze.push({ label: w.nazwa, value: wartosc });
  }
  // Dodatki są w cenie sztuki, więc klient musi zobaczyć na dokumencie,
  // za co płaci — inaczej dwie takie same rolety mają różne ceny bez powodu.
  if (c.extras.length) wiersze.push({ label: 'Dodatki', value: c.extras.map((e) => etykietaDodatku(e).replace(/\s*\(.*\)$/, '')).join(', ') });
  return wiersze;
}

/** Gotowa pozycja oferty: nazwa, opis, cena z cennika, dopłaty i specyfikacja. */
export function pozycjaZKonfiguracji(c: ProductConfig, wlasne: PriceTable[] = []): OfferItem {
  const w = wycen(c, wlasne);
  const maCene = w.stan === 'ok' || (w.stan === 'cena-reczna' && w.podstawa > 0);
  return {
    name: nazwaPozycji(c),
    material: [opisMaterialu(c), opisWymiaru(c)].filter(Boolean).join(', '),
    qty: String(parseNumber(c.qty) || 1),
    unitPrice: maCene ? String(w.podstawa) : '',
    ...(w.stan === 'ok' ? { priceSource: 'cennik' as const } : {}),
    ...(w.tabela ? { priceTable: w.tabela.id } : {}),
    ...(w.doplaty.length ? { surcharges: w.doplaty } : {}),
    spec: specyfikacjaKonfiguracji(c),
    config: structuredClone(c)
  };
}

/** Opis jednym wierszem — na listę i do zapisanych konfiguracji. */
export function opisKonfiguracji(c: ProductConfig): string {
  return [opisMaterialu(c), opisWymiaru(c), c.color].filter(Boolean).join(' · ');
}

/** Pozycja do grupy opcji. Wymiar idzie w pola specyfikacji, bo tam jest
 *  wspólny dla wszystkich opcji; opis niesie samą tkaninę. */
export function pozycjaDoOpcji(c: ProductConfig, wlasne: PriceTable[] = []): OfferItem {
  const w = wymiar(c);
  const poz = pozycjaZKonfiguracji(c, wlasne);
  return {
    ...poz,
    material: opisMaterialu(c),
    spec: [
      ...(w
        ? [
            { label: 'Szerokość całkowita', value: `${formatCm(w.width)} cm` },
            { label: 'Wysokość całkowita', value: `${formatCm(w.height)} cm` }
          ]
        : []),
      ...(poz.spec || [])
    ]
  };
}

const zwarty = (t: string) => String(t || '').replace(/\s+/g, ' ').trim().toLowerCase();

/** Ponowna wycena pozycji z konfiguratora po poprawce w ofercie.
 *
 *  Zmiana wymiaru liczy się od nowa z tej samej tabeli, razem z narzutem
 *  tkaniny i dopłatami procentowymi. Gdy ktoś zmienił produkt albo tkaninę,
 *  konfiguracja przestaje opisywać pozycję — zwracamy null i dalej rządzi
 *  zwykłe dopasowanie po nazwie. */
export function przeliczSkonfigurowana(it: OfferItem, wlasne: PriceTable[] = []): OfferItem | null {
  const c = it.config;
  if (!c) return null;
  if (!zwarty(it.name).includes(zwarty(nazwaPozycji(c))) || !zwarty(it.material).includes(zwarty(opisMaterialu(c)))) return null;
  const w = itemDimensions(it);
  const nowa: ProductConfig = {
    ...c,
    width: w ? formatCm(w.width) : '',
    height: w ? formatCm(w.height) : '',
    // dopłaty mógł ktoś odznaczyć w ofercie — liczy się stan pozycji
    extras: (it.surcharges || []).map((d) => d.name).filter((n) => !/^Tkanina /.test(n))
  };
  const wynik = wycen(nowa, wlasne);
  const reczna = String(it.unitPrice || '').trim() !== '' && it.priceSource !== 'cennik';
  if (reczna) return { ...it, config: nowa };
  if (wynik.stan !== 'ok') return { ...it, config: nowa, unitPrice: '', priceSource: undefined };
  return {
    ...it,
    config: nowa,
    unitPrice: String(wynik.podstawa),
    priceSource: 'cennik',
    priceTable: wynik.tabela?.id,
    surcharges: wynik.doplaty
  };
}

/** Tabela oferty z zestawu konfiguracji: zwykłe pozycje albo opcje obok
 *  siebie, z których klient wybiera jedną. */
export function grupaZZestawu(lista: ProductConfig[], wlasne: PriceTable[] = [], jakoOpcje = false): OfferGroup {
  if (!jakoOpcje || lista.length < 2) {
    return { id: uid(), header: 'materialSize', title: '', variant: false, items: lista.map((c) => pozycjaZKonfiguracji(c, wlasne)) };
  }
  const pierwsza = pozycjaDoOpcji(lista[0], wlasne);
  return syncOptions({
    id: uid(),
    header: 'materialSize',
    title: '',
    variant: false,
    items: [{ name: '', material: '', qty: pierwsza.qty, unitPrice: '', spec: (pierwsza.spec || []).slice(0, wymiar(lista[0]) ? 2 : 0) }],
    options: lista.map((c) => ({ id: uid(), title: `${model(c).nazwa}${c.color ? `, ${c.color}` : ''}`, items: [pozycjaDoOpcji(c, wlasne)] }))
  });
}

/** Czy zestaw da się pokazać jako opcje: to musi być jedno i to samo okno. */
export function moznaJakoOpcje(lista: ProductConfig[]): boolean {
  if (lista.length < 2) return false;
  const klucz = (c: ProductConfig) => `${opisWymiaru(c)}|${parseNumber(c.qty)}`;
  return lista.every((c) => klucz(c) === klucz(lista[0]));
}
