import type { Contractor, MailingPerson, Offer, Settings } from '../types';
import {
  doPonowienia,
  kandydaci,
  nieuzupelnione,
  opiszWynik,
  podzielAdresatow,
  poprawnyEmail,
  przeprowadzWysylke,
  raportWysylki,
  STOPKA_REZYGNACJI,
  szablony,
  trescDla,
  wpisaneAdresy,
  wyslijDoWszystkich
} from './mailing';
import { DEFAULT_STATE } from './storage';

const firma = (id: string, patch: Partial<Contractor> = {}): Contractor => ({
  id,
  name: `Firma ${id}`,
  email: `${id}@example.com`,
  ...patch
});
const oferta = (client: string, clientEmail: string) => ({ client, clientEmail }) as Offer;
const osoby = (n: number): MailingPerson[] =>
  Array.from({ length: n }, (_, i) => ({ name: `F${i}`, email: `f${i}@example.com` }));
const ustawienia = (): Settings => ({
  ...structuredClone(DEFAULT_STATE.settings),
  smtp: { host: 'h', port: 465, user: 'biuro@example.com', pass: 'x', from: '' },
  emailCopyTo: 'glowny@example.com'
});

describe('adresaci', () => {
  test('klient z oferty dochodzi tylko wtedy, gdy nie ma go w kartotece', () => {
    const k = kandydaci({
      contractors: [firma('a')],
      offers: [oferta('A z oferty', 'A@example.com '), oferta('Nowy', 'nowy@example.com'), oferta('Bez', '')]
    });
    expect(k.map((x) => x.email)).toEqual(['a@example.com', 'nowy@example.com']);
  });

  test('brak adresu, literówka i powtórka wypadają z podanym powodem', () => {
    const k = kandydaci({
      contractors: [firma('a'), firma('b', { email: '' }), firma('c', { email: 'zly-adres' }), firma('d', { email: 'A@example.com' })],
      offers: []
    });
    const w = podzielAdresatow(k, 'informacyjna');
    expect(w.doWyslania.map((o) => o.email)).toEqual(['a@example.com']);
    expect(w.pominieci.map((p) => p.reason)).toEqual([
      'brak adresu e-mail',
      'błędny adres: zly-adres',
      'ten sam adres co wyżej: A@example.com'
    ]);
  });

  test('handlowa idzie tylko do osób ze zgodą, informacyjna do wszystkich poza sprzeciwem', () => {
    const k = kandydaci({
      contractors: [
        firma('zgoda', { marketingConsent: { at: '2026-01-02', source: 'formularz' } }),
        firma('bez'),
        firma('sprzeciw', { noMailing: true, marketingConsent: { at: '2026-01-02', source: 'x' } })
      ],
      offers: []
    });
    expect(podzielAdresatow(k, 'handlowa').doWyslania.map((o) => o.email)).toEqual(['zgoda@example.com']);
    expect(podzielAdresatow(k, 'informacyjna').doWyslania.map((o) => o.email).sort()).toEqual([
      'bez@example.com',
      'zgoda@example.com'
    ]);
  });

  test('sprzeciw z kartoteki działa także na adres wpisany z ręki', () => {
    const wszyscy = kandydaci({ contractors: [firma('x', { noMailing: true })], offers: [] });
    const w = podzielAdresatow(wpisaneAdresy('X@example.com, y@example.com'), 'informacyjna', wszyscy);
    expect(w.doWyslania.map((o) => o.email)).toEqual(['y@example.com']);
    expect(w.pominieci[0].reason).toContain('nie pisać');
  });

  test.each(['a@b.pl', 'jan.kowalski+wz@firma.com.pl'])('%s to poprawny adres', (a) => {
    expect(poprawnyEmail(a)).toBe(true);
  });
  test.each(['', 'a@b', 'a b@c.pl', 'a@b.pl, c@d.pl', '<a@b.pl>', 'a@b.pl\nBcc: x@y.pl'])('„%s" to nie adres', (a) => {
    expect(poprawnyEmail(a)).toBe(false);
  });
});

describe('treść', () => {
  test('podstawia nazwę firmy, a do handlowej dokleja rezygnację', () => {
    const o = { name: 'Rolety Siejka', email: 'a@b.pl' };
    expect(trescDla('Witaj {firma}', o, 'informacyjna', ustawienia())).toBe('Witaj Rolety Siejka');
    expect(trescDla('Witaj {firma}', o, 'handlowa', ustawienia())).toContain(STOPKA_REZYGNACJI);
  });

  test('wytyka nieuzupełnione miejsca z szablonu', () => {
    for (const s of szablony(ustawienia())) expect(nieuzupelnione(s.temat, s.tresc).length).toBeGreaterThan(0);
    expect(nieuzupelnione('Witaj {firma}, tel. {telefon}')).toEqual([]);
    expect(nieuzupelnione('Witaj {imie}')).toEqual(['{imie}']);
  });
});

describe('wysyłanie', () => {
  test('błąd jednego adresu nie zatrzymuje reszty', async () => {
    const w = await wyslijDoWszystkich(
      osoby(3),
      async (o) => (o.name === 'F1' ? { ok: false, error: 'nie ma takiej skrzynki', code: 'EENVELOPE' } : { ok: true }),
      { odstepMs: 0 }
    );
    expect(w.sent.map((o) => o.name)).toEqual(['F0', 'F2']);
    expect(w.failed).toEqual([{ name: 'F1', email: 'f1@example.com', error: 'nie ma takiej skrzynki' }]);
    expect(w.stopped).toBeUndefined();
    expect(doPonowienia(osoby(3), w).map((o) => o.name)).toEqual(['F1']);
  });

  test('złe hasło zatrzymuje od razu, zamiast próbować stu adresów', async () => {
    const proby: string[] = [];
    const w = await wyslijDoWszystkich(
      osoby(5),
      async (o) => { proby.push(o.name); return { ok: false, error: 'złe hasło', code: 'EAUTH' }; },
      { odstepMs: 0 }
    );
    expect(proby).toEqual(['F0']);
    expect(w.stopped).toBe('złe hasło');
    expect(doPonowienia(osoby(5), w)).toHaveLength(5);
  });

  test('przerwanie ręczne zostawia resztę niewysłaną', async () => {
    let n = 0;
    const w = await wyslijDoWszystkich(osoby(5), async () => { n++; return { ok: true }; }, {
      odstepMs: 0,
      przerwane: () => n >= 2
    });
    expect(w.sent).toHaveLength(2);
    expect(w.stopped).toBe('Przerwano ręcznie');
  });
});

describe('raport na główny adres', () => {
  test('wymienia wysłanych, błędy i pominiętych, a temat mówi wprost, ilu brakuje', () => {
    const r = raportWysylki({
      co: 'Wysyłka masowa',
      at: '2026-12-29T10:00:00.000Z',
      subject: 'Przerwa',
      body: 'Dzień dobry',
      sent: osoby(2),
      failed: [{ name: 'Zła', email: 'z@example.com', error: 'odrzucono' }],
      skipped: [{ name: 'Bez adresu', reason: 'brak adresu e-mail' }]
    });
    expect(r.subject).toBe('Potwierdzenie wysyłki: 2 z 4 (nie wysłano: 2) — Przerwa');
    expect(r.text).toContain('F0 <f0@example.com>');
    expect(r.text).toContain('Zła <z@example.com>: odrzucono');
    expect(r.text).toContain('Bez adresu: brak adresu e-mail');
    expect(r.csv.split('\r\n')).toHaveLength(5);
  });

  test('nazwa zaczynająca się od „=” nie staje się w Excelu formułą', () => {
    const r = raportWysylki({
      co: 'x', at: '2026-12-29T10:00:00.000Z', failed: [], skipped: [],
      sent: [{ name: '=HYPERLINK("x")', email: 'a@b.pl' }]
    });
    expect(r.csv).toContain(`"'=HYPERLINK(""x"")"`);
  });
});

describe('cała wysyłka', () => {
  const uruchom = async (sendMail: jest.Mock, settings = ustawienia()) => {
    (window as any).wzApi = { sendMail };
    return przeprowadzWysylke(
      { kind: 'informacyjna', subject: 'Temat', body: 'Dzień dobry {firma}', files: [], osoby: osoby(3), pominieci: [] },
      settings,
      { odstepMs: 0, by: 'Jacek' }
    );
  };
  afterEach(() => { delete (window as any).wzApi; });

  test('każdy dostaje własną wiadomość, a na końcu jeden raport na główny adres', async () => {
    const sendMail = jest.fn(async (_p: any) => ({ ok: true }));
    const log = await uruchom(sendMail);
    expect(sendMail.mock.calls.map((c) => c[0].to)).toEqual([
      'f0@example.com', 'f1@example.com', 'f2@example.com', 'glowny@example.com'
    ]);
    expect(sendMail.mock.calls[1][0].text).toBe('Dzień dobry F1');
    expect(sendMail.mock.calls[3][0].text).toContain('Wysłał(a): Jacek');
    expect(log.confirmation).toEqual({ to: 'glowny@example.com', ok: true });
    expect(opiszWynik(log)).toEqual({
      tekst: 'Wysłano: 3 · potwierdzenie poszło na glowny@example.com.',
      blad: false
    });
  });

  test('gdy raport nie dojdzie, program mówi o tym, zamiast ogłaszać sukces', async () => {
    const log = await uruchom(jest.fn(async (p: any) => (p.to === 'glowny@example.com' ? { ok: false, error: 'limit' } : { ok: true })));
    expect(log.sent).toHaveLength(3);
    expect(opiszWynik(log)).toEqual({ tekst: 'Wysłano: 3 · potwierdzenia NIE wysłano (limit).', blad: true });
  });

  test('po przerwaniu raport wymienia także tych, do których nie doszło', async () => {
    const log = await uruchom(jest.fn(async () => ({ ok: false, code: 'EAUTH', error: 'złe hasło' })));
    expect(log.sent.length + log.failed.length + log.skipped.length).toBe(3);
    expect(log.skipped[0].reason).toContain('przerwano');
  });

  test('pusty główny adres jest zgłoszony, a nie pominięty', async () => {
    const s = ustawienia();
    s.emailCopyTo = '';
    const log = await uruchom(jest.fn(async () => ({ ok: true })), s);
    expect(log.confirmation.ok).toBe(false);
    expect(log.confirmation.error).toContain('głównego adresu');
  });
});
