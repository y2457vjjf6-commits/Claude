import type { PriceTable, ProductConfig } from '../types';
import { CENNIK } from './cennik';
import { matchTable, priceItem } from './pricing';
import { itemTotal } from './offers';
import { matchPhotoOrIcon } from './photos';
import { IKONY_PRODUKTOW } from '../assets/productIcons';
import {
  cenyGrup, dodatki, domyslna, grupaZZestawu, grupy, kolory, model, modeleMieszczace, moznaJakoOpcje, nazwaPozycji,
  pozycjaZKonfiguracji, przeliczSkonfigurowana,
  przelaczDodatek, RODZINY, specyfikacjaKonfiguracji, tabela, tkaniny, uporzadkuj, wycen, zmienModel
} from './konfigurator';

const okno = (c: ProductConfig, width = '100', height = '120'): ProductConfig => ({ ...c, width, height });
const wszystkie = RODZINY.flatMap((r) => r.modele.map((m) => ({ r, m })));

/** Każdy model × kolor × grupa cenowa. */
const kombinacje = wszystkie.flatMap(({ r, m }) =>
  kolory(m).flatMap((k) => {
    const c = uporzadkuj({ ...domyslna(r.id, m.id), color: k.nazwa });
    return (grupy(c).length ? grupy(c) : ['']).map((g) => ({ opis: `${m.id} / ${k.nazwa} / ${g || '-'}`, c: { ...c, group: g } }));
  })
);

test('katalog obejmuje cały cennik — żadna tabela nie zostaje bez modelu', () => {
  const uzyte = new Set(kombinacje.map(({ c }) => tabela(c)?.id).filter(Boolean));
  expect(CENNIK.map((t) => t.id).filter((id) => !uzyte.has(id))).toEqual([]);
});

test('każda kombinacja modelu, koloru i grupy daje cenę dokładnie ze swojej tabeli', () => {
  const zle = kombinacje.filter(({ c }) => {
    const t = tabela(c);
    if (!t) return !!model(c).cenniki.length;
    const w = wycen(okno(c, String(t.widths[1]), String(t.heights[1])));
    return w.stan !== 'ok' || w.podstawa !== t.prices[1][1];
  });
  expect(zle.map((z) => z.opis)).toEqual([]);
});

test('pozycja trafia do tego samego cennika także wtedy, gdy zgubi wskazanie tabeli', () => {
  // Znane wyjątki dopasowania po nazwie (stąd w ogóle wskazanie tabeli):
  // „Anoda" i czarne UNI dzień-noc nie mają swojego słowa w cenniku, a wymiar
  // 100 cm myli się z tkaniną „Grupa 100" — dlatego tu 105 × 125.
  const wyjatek = (c: ProductConfig) => c.color === 'Anoda' || (c.model === 'dn-uni' && c.color === 'czarny');
  const rozne = kombinacje
    .filter(({ c }) => tabela(c) && !wyjatek(c))
    .filter(({ c }) => {
      const poz = pozycjaZKonfiguracji(okno(c, '105', '125'));
      return matchTable(poz, CENNIK)?.id !== tabela(c)!.id;
    });
  expect(rozne.map((r) => r.opis)).toEqual([]);
});

test('zmiana wymiaru w ofercie liczy się dalej z tabeli wskazanej przez konfigurator', () => {
  const c = okno({ ...domyslna('kasetowe', 'uni'), color: 'Anoda' });
  const poz = pozycjaZKonfiguracji(uporzadkuj(c));
  expect(poz.priceTable).toBe('rolety-kasetowe-uni-drewno-A');
  const w = priceItem({ ...poz, material: 'Grupa A, 150 x 200 cm' }, CENNIK);
  expect(w.table?.id).toBe('rolety-kasetowe-uni-drewno-A');
});

test('każdy produkt dostaje na ofercie właściwy rysunek', () => {
  for (const { r, m } of wszystkie) {
    const c = domyslna(r.id, m.id);
    expect(matchPhotoOrIcon({ name: nazwaPozycji(c), material: '' }, [])).not.toBeNull();
  }
  for (const r of RODZINY) expect(IKONY_PRODUKTOW.some((i) => i.key === r.ikona)).toBe(true);
});

test('tkanina ustawia swoją grupę, a narzut producenta wchodzi jako dopłata', () => {
  const c = uporzadkuj({ ...okno(domyslna('rolety', 'midi-25')), fabric: 'Softlux' });
  expect(c.group).toBe('E');
  const w = wycen(c);
  expect(w.doplaty).toEqual([{ name: 'Tkanina Softlux', percent: 15, amount: Math.round(w.podstawa * 15) / 100 }]);
  expect(w.sztuka).toBeCloseTo(w.podstawa * 1.15, 2);
});

test('kwota na pozycji oferty zgadza się z tą z konfiguratora', () => {
  let c = okno({ ...domyslna('zaluzje-drewno', 'drewno-50'), qty: '3' }, '120', '140');
  c = przelaczDodatek(c, 'Prowadzenie boczne linki');
  c = przelaczDodatek(c, 'Drabinka taśmowa (tylko drewno)');
  const w = wycen(c);
  expect(w.doplaty).toHaveLength(2);
  expect(itemTotal(pozycjaZKonfiguracji(c))).toBeCloseTo(w.razem, 2);
});

test('z prowadnic i z silników można wziąć tylko jeden', () => {
  let c = okno(domyslna('kasetowe', 'uni'));
  c = przelaczDodatek(przelaczDodatek(c, 'Prowadnice typ C'), 'Prowadnice typ G');
  expect(c.extras).toEqual(['Prowadnice typ G']);
  expect(przelaczDodatek(c, 'Prowadnice typ G').extras).toEqual([]);
});

test('dodatek, którego nowy kolor nie ma, znika razem z dopłatą', () => {
  const c = przelaczDodatek(okno(domyslna('kasetowe', 'uni')), 'Prowadnice typ G');
  const antracyt = uporzadkuj({ ...c, color: 'antracyt' });
  expect(antracyt.extras).toEqual([]);
  expect(antracyt.width).toBe('100');
});

test('na dokumencie dodatki mają nazwy dla klienta, a dopłata zachowuje nazwę z cennika', () => {
  const c = przelaczDodatek(okno(domyslna('rolety', 'rt-32')), 'Dopłata do profilu montażowego');
  const poz = pozycjaZKonfiguracji(c);
  expect(poz.spec!.find((s) => s.label === 'Dodatki')!.value).toBe('Profil montażowy');
  expect(poz.surcharges![0].name).toBe('Dopłata do profilu montażowego');
});

test('drabinka taśmowa jest tylko dla drewna, nie dla bambusa', () => {
  const nazwy = (m: string) => dodatki(okno(domyslna('zaluzje-drewno', m))).map((d) => d.nazwa).join();
  expect(nazwy('drewno-50')).toContain('Drabinka taśmowa');
  expect(nazwy('bambus-50')).not.toContain('Drabinka taśmowa');
});

test('za duży wymiar nie dostaje zmyślonej ceny, tylko podpowiedź większego modelu', () => {
  const c = okno(domyslna('rolety', 'mini-19'), '240', '200');
  expect(wycen(c).stan).toBe('poza-tabela');
  expect(pozycjaZKonfiguracji(c).unitPrice).toBe('');
  expect(modeleMieszczace(c).map((m) => m.model)).toEqual(['rt-32', 'rt-40-45']);
});

test('verticale liczy się z metra, a dopłata za skos od ceny', () => {
  const c = przelaczDodatek({ ...okno(domyslna('verticale', 'vertical-89'), '200', '250'), fabric: 'Berlin' }, 'Verticale skośne');
  const w = wycen(c);
  expect(w.stan).toBe('ok');
  expect(w.doplaty[0].amount).toBeCloseTo(w.podstawa * 0.3, 2);
});

test('produkt bez cennika nie udaje ceny: pusta kwota zostaje pusta', () => {
  const c = okno(domyslna('moskitiery', 'ramkowa'));
  expect(pozycjaZKonfiguracji(c).unitPrice).toBe('');
  expect(pozycjaZKonfiguracji({ ...c, manualPrice: '180' })).toMatchObject({ unitPrice: '180' });
  expect(pozycjaZKonfiguracji({ ...c, manualPrice: '180' }).priceSource).toBeUndefined();
});

test('zmiana modelu zachowuje wymiar i ilość, a gubi to, czego model nie ma', () => {
  const c = { ...okno(domyslna('zaluzje-alu', 'alu-25')), color: 'srebrny', qty: '4' };
  const n = zmienModel(c, 'plisy');
  expect(n).toMatchObject({ product: 'plisy', width: '100', height: '120', qty: '4', color: 'biały' });
  expect(specyfikacjaKonfiguracji(n).map((s) => s.label)).toEqual(['Kolor profili', 'Typ montażu']);
});

test('ceny grup rosną razem z grupą i pokazują się dopiero przy wymiarze', () => {
  const c = domyslna('rolety', 'midi-25');
  expect(Object.values(cenyGrup(c)).every((x) => x === null)).toBe(true);
  const ceny = Object.values(cenyGrup(okno(c))) as number[];
  expect(ceny).toHaveLength(5);
  expect([...ceny].sort((a, b) => a - b)).toEqual(ceny);
});

test('własna tabela wklejona w programie wygrywa z wbudowaną', () => {
  const wlasna: PriceTable = {
    id: 'moja', name: 'Moja', product: ['Mini 19', 'materiałowa'], materials: ['Grupa A'],
    widths: [200], heights: [300], prices: [[999]], updatedAt: ''
  };
  expect(wycen(okno(domyslna('rolety', 'mini-19')), [wlasna]).podstawa).toBe(999);
});

test('tkaniny pochodzą z cennika i pasują do grup produktu', () => {
  expect(tkaniny(domyslna('rolety', 'rt-32')).length).toBeGreaterThan(25);
  expect(tkaniny(domyslna('dzien-noc', 'dn-uni')).every((t) => ['1', '2', '3'].includes(t.grupa))).toBe(true);
});

describe('pozycja z konfiguratora poprawiana w ofercie', () => {
  const softlux = () =>
    pozycjaZKonfiguracji(uporzadkuj({ ...okno(domyslna('rolety', 'midi-25')), fabric: 'Softlux', pattern: '12' }));

  test('nowy wymiar przelicza cenę i narzut procentowy od nowej ceny', () => {
    const n = przeliczSkonfigurowana({ ...softlux(), material: 'Softlux 12, 180 x 250 cm' })!;
    const wzor = wycen(uporzadkuj({ ...okno(domyslna('rolety', 'midi-25'), '180', '250'), fabric: 'Softlux' }));
    expect(n.unitPrice).toBe(String(wzor.podstawa));
    expect(n.surcharges).toEqual(wzor.doplaty);
    expect(n.config).toMatchObject({ width: '180', height: '250' });
  });

  test('dopisek przy nazwie nie psuje wyceny, a inna tkanina ją unieważnia', () => {
    expect(przeliczSkonfigurowana({ ...softlux(), name: 'Roleta materiałowa Midi 25 mm — salon' })).not.toBeNull();
    expect(przeliczSkonfigurowana({ ...softlux(), material: 'Eden, 100 x 120 cm' })).toBeNull();
  });

  test('cena wpisana ręcznie zostaje nietknięta', () => {
    const n = przeliczSkonfigurowana({ ...softlux(), unitPrice: '500', priceSource: undefined, material: 'Softlux 12, 180 x 250 cm' })!;
    expect(n.unitPrice).toBe('500');
  });

  test('wymiar poza cennikiem czyści cenę zamiast zostawić starą', () => {
    expect(przeliczSkonfigurowana({ ...softlux(), material: 'Softlux 12, 400 x 250 cm' })!.unitPrice).toBe('');
  });

  test('opcje mają wspólny wymiar i własne ceny', () => {
    const a = okno(domyslna('rolety', 'midi-25'));
    const b = okno(domyslna('dzien-noc', 'dn-uni'));
    expect(moznaJakoOpcje([a, b])).toBe(true);
    expect(moznaJakoOpcje([a, okno(b, '90')])).toBe(false);
    const g = grupaZZestawu([a, b], [], true);
    expect(g.options).toHaveLength(2);
    expect(g.items[0].spec!.map((s) => s.value)).toEqual(['100 cm', '120 cm']);
    expect(g.options!.map((o) => o.items[0].unitPrice)).toEqual([String(wycen(a).podstawa), String(wycen(b).podstawa)]);
    expect(grupaZZestawu([a, b]).items).toHaveLength(2);
  });
});
