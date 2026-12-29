import type { OfferItem } from '../types';
import { CENNIK } from './cennik';
import { domyslna, grupaZZestawu, pozycjaZKonfiguracji, wycen } from './konfigurator';
import { itemUnitPrice } from './offers';
import { poZmianieWymiaru, przeliczPozycje, zCenaReczna } from './offerPricing';
import { matchTable, priceItem } from './pricing';

const poz = (name: string, material: string, x: Partial<OfferItem> = {}): OfferItem => ({ name, material, qty: '1', unitPrice: '', ...x });
const licz = (it: OfferItem) => przeliczPozycje(it, []);
const tabela = (name: string, material: string) => matchTable({ name, material }, CENNIK)?.id;

describe('liczby z wymiaru nie udają produktu ani tkaniny', () => {
  test.each([
    ['Roleta materiałowa Mini 19', 'C 200, 100 x 150 cm', 'rolety-mini-19-D'],
    ['Roleta materiałowa Mini 19', 'C 200, 105 x 150 cm', 'rolety-mini-19-D'],
    ['Roleta materiałowa Midi 25', 'Grupa E, 100 x 160 cm', 'rolety-midi-25-E'],
    ['Roleta materiałowa Midi 25', 'B 700, 120 x 300 cm', 'rolety-midi-25-C'],
    ['Roleta materiałowa Midi 25', 'B 700, szer. 120 wys. 300', 'rolety-midi-25-C'],
    ['Roleta materiałowa Midi 25', 'Grupa 100, 120 x 200 cm', 'rolety-midi-25-D'],
    ['Żaluzja aluminiowa 50 mm', 'Grupa A, 60 x 25 cm', 'zaluzje-alu-50-A'],
    ['Żaluzja aluminiowa 50 mm', 'Grupa A, kolor 25', 'zaluzje-alu-50-A'],
    ['Żaluzja drewniana 50 mm', 'dąb, 25 x 60 cm', 'zaluzje-drewno-50'],
    ['Roleta materiałowa Mini 19', 'A-600 FR, 100 x 150 cm', 'rolety-mini-19-B'],
    ['Roleta materiałowa Mini 19', 'A 600, 100 x 150 cm', 'rolety-mini-19-A']
  ])('%s — %s', (n, m, id) => expect(tabela(n, m)).toBe(id));

  test('każda tkanina z cennika trafia do swojej grupy przy każdym wymiarze z siatki', () => {
    const zle: string[] = [];
    const rodziny: [string, string][] = [
      ['rolety-mini-19', 'Roleta materiałowa Mini 19'], ['rolety-rt-32', 'Roleta materiałowa RT 32'],
      ['rolety-kasetowe-uni', 'Roleta kasetowa UNI'], ['dn-midi-32', 'Roleta dzień-noc Midi 32'], ['dn-uni-bialy', 'Roleta dzień-noc UNI']
    ];
    for (const [plik, nazwa] of rodziny) {
      for (const t of CENNIK.filter((x) => new RegExp(`^${plik}-[A-E1-3]$`).test(x.id))) {
        for (const m of t.materials!) {
          for (const w of t.widths) {
            for (const h of t.heights) {
              const id = tabela(nazwa, `${m}, ${w} x ${h} cm`);
              if (id !== t.id) zle.push(`${nazwa} ${m} ${w}x${h}: ${id}`);
            }
          }
        }
      }
    }
    expect(zle).toEqual([]);
  });
});

describe('kolor kasety UNI wybiera cennik', () => {
  test.each([
    ['Roleta dzień-noc UNI, kaseta czarna', 'Grupa 1', 'dn-uni-antracyt-1'],
    ['Roleta dzień-noc UNI czarna', 'Grupa 1', 'dn-uni-antracyt-1'],
    ['Roleta dzień-noc UNI, kaseta w kolorze czarnym', 'DN 600', 'dn-uni-antracyt-3'],
    ['Roleta kasetowa UNI anoda', 'Grupa A', 'rolety-kasetowe-uni-drewno-A'],
    ['Roleta dzień-noc UNI, kaseta anoda', 'Grupa 2', 'dn-uni-drewno-2'],
    ['Roleta kasetowa UNI, kaseta złoty dąb', 'Grupa A', 'rolety-kasetowe-uni-drewno-A'],
    // kolor tkaniny nie zmienia ceny kasety
    ['Roleta dzień-noc UNI, kaseta biała', 'DN 600 czarny', 'dn-uni-bialy-3'],
    ['Roleta kasetowa UNI, kaseta biała', 'Eden orzech', 'rolety-kasetowe-uni-A'],
    ['Roleta kasetowa UNI, kaseta czarna', 'Grupa A', 'rolety-kasetowe-uni-A']
  ])('%s — %s', (n, m, id) => expect(tabela(n, m)).toBe(id));
});

describe('narzut tkaniny', () => {
  test('Softlux i Apollo kosztują więcej niż ich grupa', () => {
    const e = licz(poz('Roleta materiałowa Midi 25', 'Grupa E, 100 x 160 cm'));
    const s = licz(poz('Roleta materiałowa Midi 25', 'Softlux 7, 100 x 160 cm'));
    const a = licz(poz('Roleta materiałowa Midi 25', 'Apollo, 100 x 160 cm'));
    expect(itemUnitPrice(s)).toBeCloseTo(itemUnitPrice(e) * 1.15, 2);
    expect(itemUnitPrice(a)).toBeCloseTo(itemUnitPrice(e) * 1.25, 2);
  });

  test('po zmianie tkaniny narzut znika, a po zmianie wymiaru się nie dubluje', () => {
    const s = licz(poz('Roleta materiałowa Midi 25', 'Softlux, 100 x 160 cm'));
    const szersza = licz({ ...s, material: 'Softlux, 180 x 160 cm' });
    expect(szersza.surcharges).toHaveLength(1);
    expect(szersza.surcharges![0].amount).toBeCloseTo(Number(szersza.unitPrice) * 0.15, 2);
    expect(licz({ ...s, material: 'Eden, 100 x 160 cm' }).surcharges).toEqual([]);
  });

  test('cena wpisana ręcznie jest ostateczna', () => {
    const s = zCenaReczna({ ...licz(poz('Roleta materiałowa Midi 25', 'Softlux, 100 x 160 cm')), unitPrice: '600' });
    expect(itemUnitPrice(s)).toBe(600);
    expect(itemUnitPrice(licz({ ...s, material: 'Softlux, 180 x 160 cm' }))).toBe(600);
  });
});

describe('dopłata procentowa liczy się od obecnej ceny', () => {
  const drabinka = { name: 'Drabinka taśmowa (tylko drewno)', percent: 20, amount: 1 };
  test('po zmianie wymiaru', () => {
    const it = licz(poz('Żaluzja drewniana 50 mm', '120 x 150 cm', { surcharges: [drabinka] }));
    const wieksza = licz({ ...it, material: '200 x 200 cm' });
    expect(Number(wieksza.unitPrice)).toBeGreaterThan(Number(it.unitPrice));
    expect(wieksza.surcharges![0].amount).toBeCloseTo(Number(wieksza.unitPrice) * 0.2, 2);
  });
  test('po ręcznym wpisaniu ceny', () => {
    expect(zCenaReczna(poz('Żaluzja', '', { unitPrice: '500', surcharges: [drabinka] })).surcharges![0].amount).toBe(100);
  });
  test('dopłata poprzedniego produktu nie przechodzi na nowy, ale czeka na dokończenie nazwy', () => {
    const it = licz(poz('Żaluzja drewniana 50 mm', '120 x 150 cm', { surcharges: [drabinka] }));
    const wTrakcie = licz({ ...it, name: 'Żaluzja drew' });
    expect(wTrakcie.surcharges).toHaveLength(1);
    expect(licz({ ...wTrakcie, name: 'Żaluzja drewniana 25 mm' }).surcharges).toHaveLength(1);
    const roleta = licz({ ...it, name: 'Roleta materiałowa Midi 25', material: 'Softlux 7, 100 x 160 cm' });
    expect(itemUnitPrice(roleta)).toBeCloseTo(532.45, 2);
  });
  test('bez ceny nie zostaje kwota po starym wymiarze', () => {
    const it = licz(poz('Żaluzja drewniana 50 mm', '900 x 150 cm', { surcharges: [drabinka] }));
    expect(it.unitPrice).toBe('');
    expect(itemUnitPrice(it)).toBe(0);
  });
});

describe('wymiar wspólny dla opcji', () => {
  const spec = (w: string, h = '150 cm') => [{ label: 'Szerokość całkowita', value: w }, { label: 'Wysokość całkowita', value: h }];

  test('zmiana wymiaru przelicza opcję z ręki i z konfiguratora, razem z jej kopią wymiaru', () => {
    const a = { ...domyslna('rolety', 'midi-25'), width: '120', height: '150' };
    const b = { ...domyslna('zaluzje-drewno', 'drewno-50'), width: '120', height: '150' };
    const g = grupaZZestawu([a, b], [], true);
    const po = { ...g.items[0], spec: spec('170 cm') };
    const wynik = poZmianieWymiaru(g.options![1].items[0], g.items[0], po, []);
    expect(wynik.unitPrice).toBe(String(wycen({ ...b, width: '170' }).podstawa));
    expect(wynik.spec![0].value).toBe('170 cm');

    const reczna = poZmianieWymiaru(poz('Roleta materiałowa Midi 25', 'Eden'), g.items[0], po, []);
    expect(reczna.unitPrice).toBe(String(priceItem({ name: 'Roleta materiałowa Midi 25', material: 'Eden, 170 x 150 cm' }, CENNIK).cost));
  });

  test('bez zmiany wymiaru i przy cenie ręcznej opcja zostaje, jaka była', () => {
    const szkielet = poz('', '', { spec: spec('120 cm') });
    const it = poz('Roleta materiałowa Midi 25', 'Eden', { unitPrice: '777' });
    expect(poZmianieWymiaru(it, szkielet, szkielet, [])).toBe(it);
    expect(poZmianieWymiaru(it, szkielet, { ...szkielet, spec: spec('170 cm') }, []).unitPrice).toBe('777');
  });
});

test('pozycja z konfiguratora po przeliczeniu ma tę samą kwotę', () => {
  const c = { ...domyslna('rolety', 'midi-25'), fabric: 'Softlux', group: 'E', width: '100', height: '160' };
  const it = pozycjaZKonfiguracji(c);
  expect(itemUnitPrice(licz(it))).toBeCloseTo(itemUnitPrice(it), 2);
});
