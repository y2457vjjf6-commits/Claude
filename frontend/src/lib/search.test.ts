import { pasujeFraza } from './search';

test('znajduje bez polskich znaków i bez względu na wielkość liter', () => {
  expect(pasujeFraza(['Żaluzje drewniane'], 'zaluzje')).toBe(true);
  expect(pasujeFraza(['ul. Łąkowa 3'], 'LAKOWA')).toBe(true);
  expect(pasujeFraza(['zaluzje'], 'żaluzje')).toBe(true);
});

test('słowa mogą stać w dowolnej kolejności i w różnych polach', () => {
  expect(pasujeFraza(['Rolety Siejka', '1214/RA/2026'], 'siejka 1214')).toBe(true);
  expect(pasujeFraza(['Rolety Siejka'], 'siejka plisy')).toBe(false);
});

test('pusta fraza pasuje do wszystkiego, puste pola nie wywracają', () => {
  expect(pasujeFraza([undefined, null], '  ')).toBe(true);
  expect(pasujeFraza([undefined, null], 'a')).toBe(false);
});
