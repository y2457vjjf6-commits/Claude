import type { Offer, OfferItem } from '../types';
import { domyslna, grupaZZestawu, pozycjaZKonfiguracji } from './konfigurator';
import { przeliczPozycje } from './offerPricing';
import { ofertyZRoznica, roznicePozycji, sprawdzOferty } from './priceCheck';

const poz = (name: string, material: string, unitPrice: string, x: Partial<OfferItem> = {}): OfferItem =>
  ({ name, material, qty: '1', unitPrice, priceSource: 'cennik', ...x });
const oferta = (items: OfferItem[], x: Partial<Offer> = {}): Offer => ({
  id: 'o', date: '2026-12-01', place: '', client: 'Studio', clientEmail: '',
  groups: [{ id: 'g', header: 'material', title: '', items }],
  continuousNumbering: true, discountEnabled: false, discountPercent: '', deliveryEnabled: false, deliveryPrice: '',
  installationIncluded: true, deadlineDays: '', validityEnabled: false, validityDays: '', notes: '', issuedBy: '',
  status: 'wyslana', createdAt: '', updatedAt: '', ...x
} as Offer);
const MINI = 'Roleta materiałowa Mini 19';
const C200 = 'C 200, 100 x 150 cm';

test('znajduje cenę podstawioną z niewłaściwej grupy', () => {
  const [r, ...reszta] = roznicePozycji(oferta([poz(MINI, 'C 100, 100 x 150 cm', '278'), poz(MINI, C200, '278')]));
  expect(reszta).toEqual([]);
  expect(r).toMatchObject({ lp: '2', jest: 278, powinno: 340, reczna: false });
  expect(r.tabela).toContain('grupa D');
});

test('kwota zapisana z groszami i przecinkiem to ta sama kwota', () => {
  expect(roznicePozycji(oferta([poz(MINI, C200, '340,00')]))).toEqual([]);
});

test('brakujący narzut tkaniny jest różnicą', () => {
  expect(roznicePozycji(oferta([poz('Roleta materiałowa Midi 25', 'Softlux, 100 x 160 cm', '463')]))[0].powinno).toBeCloseTo(532.45, 2);
});

test('dopłata po poprzednim produkcie jest różnicą w drugą stronę', () => {
  const it = poz(MINI, C200, '340', { surcharges: [{ name: 'Drabinka taśmowa (tylko drewno)', percent: 20, amount: 68 }] });
  expect(roznicePozycji(oferta([it]))[0]).toMatchObject({ jest: 408, powinno: 340 });
});

test('cena ręczna i nadpisana kwota idą osobno', () => {
  const o = oferta([poz(MINI, C200, '300', { priceSource: undefined }), poz(MINI, C200, '340', { qty: '2', totalOverride: '600' })]);
  const r = roznicePozycji(o);
  expect(r.map((x) => [x.jest, x.reczna])).toEqual([[300, true], [300, true]]);
  expect(ofertyZRoznica(sprawdzOferty([o]), false)).toEqual([]);
  expect(ofertyZRoznica(sprawdzOferty([o]), true)[0]).toMatchObject({ jest: 900, bedzie: 1020 });
});

test('pozycja bez ceny i ręczna spoza cennika nie są różnicą', () => {
  expect(roznicePozycji(oferta([
    poz(MINI, C200, '', { priceSource: undefined }),
    poz('Moskitiera ramkowa', '60 x 140 cm', '150', { priceSource: undefined })
  ]))).toEqual([]);
});

test('cena z cennika, której cennik już nie ma, jest zgłoszona, ale nie zeruje wartości oferty', () => {
  const o = oferta([poz(MINI, 'C 200, 900 x 150 cm', '500')]);
  expect(roznicePozycji(o)[0].powinno).toBeNull();
  expect(ofertyZRoznica(sprawdzOferty([o]), false)[0]).toMatchObject({ jest: 500, bedzie: 500 });
});

test('wartość oferty uwzględnia ilość i rabat', () => {
  const o = oferta([poz(MINI, C200, '278', { qty: '10' })], { discountEnabled: true, discountPercent: '10' });
  expect(ofertyZRoznica(sprawdzOferty([o]), false)[0]).toMatchObject({ jest: 2502, bedzie: 3060 });
});

test('opcje: stara cena w niewybranej opcji jest widoczna, a suma się nie zmienia', () => {
  const g = grupaZZestawu([
    { ...domyslna('rolety', 'midi-25'), width: '120', height: '150' },
    { ...domyslna('zaluzje-drewno', 'drewno-50'), width: '120', height: '150' }
  ], [], true);
  const o = oferta([], { groups: [g] });
  expect(roznicePozycji(o)).toEqual([]);
  g.options![1].items[0] = { ...g.options![1].items[0], unitPrice: '100' };
  const stara = oferta([], { groups: [{ ...g, selectedOptionId: g.options![0].id } as typeof g] });
  const [w] = ofertyZRoznica(sprawdzOferty([stara]), false);
  expect(w.roznice).toHaveLength(1);
  expect(w.roznice[0]).toMatchObject({ oi: 1, jest: 100 });
  expect(w.bedzie).toBe(w.jest);
});

test('świeżo wyceniona pozycja, także z konfiguratora, nie jest różnicą', () => {
  const a = przeliczPozycje(poz('Roleta materiałowa Midi 25', 'Softlux, 100 x 160 cm', ''), []);
  const b = pozycjaZKonfiguracji({ ...domyslna('kasetowe', undefined as never), width: '120', height: '150' });
  expect(roznicePozycji(oferta([a, b]))).toEqual([]);
});

test('sprawdzanie nie zmienia oferty, a odrzucone pomija', () => {
  const o = oferta([poz(MINI, C200, '278')]);
  const kopia = JSON.stringify(o);
  expect(sprawdzOferty([o, { ...o, status: 'odrzucona' }])).toHaveLength(1);
  expect(JSON.stringify(o)).toBe(kopia);
});

