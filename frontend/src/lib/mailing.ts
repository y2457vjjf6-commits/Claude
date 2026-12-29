/** Wysyłka masowa: komu, co i z jakim skutkiem.
 *
 *  Trzy zasady, na których stoi ten plik:
 *  1. Każdy dostaje osobną wiadomość — nikt nie widzi cudzych adresów.
 *  2. Nic nie znika po cichu: kto wypadł z listy, ten stoi w podsumowaniu
 *     razem z powodem.
 *  3. Po wysyłce raport idzie na główny adres firmy, a gdy raport nie dojdzie,
 *     program mówi o tym wprost, zamiast udawać, że potwierdzenie jest.
 */
import type {
  AppState,
  Contractor,
  MailingKind,
  MailingLog,
  MailingPerson,
  Offer,
  Settings,
  Smtp
} from '../types';
import { formatDateTimePl } from './printing';
import { uid } from './storage';

/* ------------------------------ Adresaci ------------------------------ */

export interface Kandydat extends MailingPerson {
  /** Klucz do zaznaczania na liście */
  id: string;
  /** Skąd go znamy */
  source: 'kontrahent' | 'oferta' | 'wpisany';
  consent: boolean;
  optedOut: boolean;
}

const ADRES = /^[^\s@,;<>()"]+@[^\s@,;<>()"]+\.[^\s@,;<>()".]{2,}$/;

export function poprawnyEmail(adres: string): boolean {
  return ADRES.test(String(adres || '').trim());
}

const klucz = (email: string) => String(email || '').trim().toLowerCase();

/** Wszyscy, do których można by napisać: kartoteka, a za nią klienci z ofert,
 *  których w kartotece nie ma. Kontrahent bez adresu też tu jest — inaczej
 *  nikt by się nie dowiedział, że go brakuje. */
export function kandydaci(state: Pick<AppState, 'contractors' | 'offers'>): Kandydat[] {
  const lista: Kandydat[] = (state.contractors || []).map((c: Contractor) => ({
    id: `k-${c.id}`,
    name: c.name,
    email: String(c.email || '').trim(),
    source: 'kontrahent',
    consent: !!c.marketingConsent?.at,
    optedOut: !!c.noMailing
  }));
  const znane = new Set(lista.map((k) => klucz(k.email)).filter(Boolean));
  for (const o of state.offers || []) {
    const email = klucz((o as Offer).clientEmail);
    if (!email || znane.has(email)) continue;
    znane.add(email);
    lista.push({
      id: `o-${email}`,
      name: o.client || o.clientEmail.trim(),
      email: o.clientEmail.trim(),
      source: 'oferta',
      consent: false,
      optedOut: false
    });
  }
  return lista.sort((a, b) => a.name.localeCompare(b.name, 'pl'));
}

/** Adresy wpisane ręcznie, po przecinku, średniku, spacji albo w wierszach. */
export function wpisaneAdresy(tekst: string): Kandydat[] {
  return String(tekst || '')
    .split(/[\s,;]+/)
    .map((a) => a.trim())
    .filter(Boolean)
    .map((email) => ({
      id: `w-${klucz(email)}`,
      name: email,
      email,
      source: 'wpisany',
      consent: false,
      optedOut: false
    }));
}

/** Dlaczego ta osoba nie dostanie wiadomości; pusty napis = dostanie. */
export function powodPominiecia(k: Kandydat, rodzaj: MailingKind): string {
  if (!k.email) return 'brak adresu e-mail';
  if (!poprawnyEmail(k.email)) return `błędny adres: ${k.email}`;
  if (k.optedOut) return 'poprosił, żeby nie pisać';
  if (rodzaj === 'handlowa' && !k.consent) return 'brak zgody na wiadomości handlowe';
  return '';
}

export interface PodzialAdresatow {
  doWyslania: MailingPerson[];
  pominieci: { name: string; reason: string }[];
}

/** Dzieli wybranych na tych, do których pójdzie wiadomość, i resztę z powodem.
 *  Ten sam adres przy dwóch firmach dostaje jedną wiadomość.
 *
 *  Sprzeciw odnotowany w kartotece obowiązuje także wtedy, gdy ktoś wpisze
 *  ten adres z ręki — inaczej rezygnacja działałaby tylko do pierwszego
 *  wklejenia listy. */
export function podzielAdresatow(
  wybrani: Kandydat[],
  rodzaj: MailingKind,
  wszyscy: Kandydat[] = wybrani
): PodzialAdresatow {
  const sprzeciw = new Set(wszyscy.filter((k) => k.optedOut).map((k) => klucz(k.email)));
  const zgoda = new Set(wszyscy.filter((k) => k.consent).map((k) => klucz(k.email)));
  const juz = new Set<string>();
  const doWyslania: MailingPerson[] = [];
  const pominieci: { name: string; reason: string }[] = [];
  for (const k of wybrani) {
    const adres = klucz(k.email);
    const powod = powodPominiecia(
      { ...k, optedOut: k.optedOut || sprzeciw.has(adres), consent: k.consent || zgoda.has(adres) },
      rodzaj
    );
    if (powod) pominieci.push({ name: k.name, reason: powod });
    else if (juz.has(adres)) pominieci.push({ name: k.name, reason: `ten sam adres co wyżej: ${k.email}` });
    else {
      juz.add(adres);
      doWyslania.push({ name: k.name, email: k.email.trim() });
    }
  }
  return { doWyslania, pominieci };
}

/* ------------------------------- Treść ------------------------------- */

export const STOPKA_REZYGNACJI =
  'Nie chcesz dostawać od nas takich wiadomości? Odpisz „rezygnuję”, a usuniemy Cię z listy.';

/** Podstawia {firma} i dokleja do wiadomości handlowej sposób rezygnacji. */
export function trescDla(
  tresc: string,
  osoba: MailingPerson,
  rodzaj: MailingKind,
  settings: Pick<Settings, 'seller'>
): string {
  const nazwa = osoba.name && osoba.name !== osoba.email ? osoba.name : 'Państwa';
  const wypelniona = tresc.replaceAll('{firma}', nazwa).replaceAll('{telefon}', settings.seller.phone).trimEnd();
  return rodzaj === 'handlowa' ? `${wypelniona}\n\n--\n${STOPKA_REZYGNACJI}` : wypelniona;
}

export interface SzablonWiadomosci {
  id: string;
  nazwa: string;
  rodzaj: MailingKind;
  temat: string;
  tresc: string;
}

/** Zaczyny do poprawienia. Miejsca w nawiasach kwadratowych celowo są puste:
 *  program nie zna dat urlopu ani warunków promocji i nie ma ich zgadywać. */
export function szablony(settings: Pick<Settings, 'seller'>): SzablonWiadomosci[] {
  const podpis = `Pozdrawiamy,\n${settings.seller.name}\ntel. ${settings.seller.phone} · ${settings.seller.www}`;
  return [
    {
      id: 'przerwa',
      nazwa: 'Przerwa w pracy',
      rodzaj: 'informacyjna',
      temat: 'Przerwa w pracy [data od – do]',
      tresc: `Dzień dobry,\n\nw dniach [data od – do] nasze biuro i warsztat będą nieczynne. Zamówienia złożone w tym czasie zaczniemy realizować od [data].\n\n${podpis}`
    },
    {
      id: 'cennik',
      nazwa: 'Zmiana cennika',
      rodzaj: 'informacyjna',
      temat: 'Zmiana cennika od [data]',
      tresc: `Dzień dobry,\n\nod [data] obowiązuje nowy cennik. Zamówienia przyjęte wcześniej rozliczymy po dotychczasowych cenach.\n\n${podpis}`
    },
    {
      id: 'promocja',
      nazwa: 'Promocja',
      rodzaj: 'handlowa',
      temat: '[Czego dotyczy promocja]',
      tresc: `Dzień dobry,\n\n[opis promocji, warunki i termin].\n\n${podpis}`
    }
  ];
}

/** Miejsca, które ktoś zapomniał uzupełnić: „[data]", „{imię}". */
export function nieuzupelnione(...teksty: string[]): string[] {
  const znane = ['{firma}', '{telefon}'];
  const trafienia = teksty.flatMap((t) => String(t || '').match(/\[[^\][\n]{1,60}\]|\{[^}{\n]{1,30}\}/g) || []);
  return Array.from(new Set(trafienia)).filter((t) => !znane.includes(t));
}

/* ------------------------------ Wysyłanie ------------------------------ */

export interface WynikJednej {
  ok: boolean;
  error?: string;
  code?: string;
}

export interface Postep {
  zrobione: number;
  wszystkie: number;
  teraz: string;
}

export interface WynikWysylkiMasowej {
  sent: MailingPerson[];
  failed: (MailingPerson & { error: string })[];
  stopped?: string;
}

/** Wysyła po kolei, z krótką przerwą między wiadomościami.
 *
 *  Po kolei, bo skrzynki firmowe odcinają serię połączeń naraz. Gdy winna jest
 *  skrzynka albo sieć, a nie adres, przerywamy od razu — powtarzanie złego
 *  hasła do stu adresów kończy się blokadą konta. */
export async function wyslijDoWszystkich(
  osoby: MailingPerson[],
  wyslij: (osoba: MailingPerson) => Promise<WynikJednej>,
  opcje: {
    naPostep?: (p: Postep) => void;
    przerwane?: () => boolean;
    odstepMs?: number;
  } = {}
): Promise<WynikWysylkiMasowej> {
  const { naPostep, przerwane, odstepMs = 700 } = opcje;
  const wynik: WynikWysylkiMasowej = { sent: [], failed: [] };
  for (let i = 0; i < osoby.length; i++) {
    if (przerwane?.()) {
      wynik.stopped = 'Przerwano ręcznie';
      break;
    }
    const osoba = osoby[i];
    naPostep?.({ zrobione: i, wszystkie: osoby.length, teraz: osoba.name });
    let odp: WynikJednej;
    try {
      odp = await wyslij(osoba);
    } catch (e) {
      odp = { ok: false, error: String((e as Error)?.message || e) };
    }
    if (odp.ok) wynik.sent.push(osoba);
    else wynik.failed.push({ ...osoba, error: odp.error || 'nieznany błąd' });
    if (!odp.ok && (odp.code === 'ESKRZYNKA' || odp.code === 'EAUTH' || odp.code === 'EPLIK')) {
      wynik.stopped = odp.error || 'Skrzynka nie przyjmuje wiadomości';
      break;
    }
    if (odstepMs && i < osoby.length - 1) await new Promise((r) => setTimeout(r, odstepMs));
  }
  naPostep?.({ zrobione: wynik.sent.length + wynik.failed.length, wszystkie: osoby.length, teraz: '' });
  return wynik;
}

/** Osoby, do których wiadomość nie poszła: błędy i ci, przed którymi przerwano. */
export function doPonowienia(osoby: MailingPerson[], w: Pick<WynikWysylkiMasowej, 'sent'>): MailingPerson[] {
  const poszlo = new Set(w.sent.map((o) => klucz(o.email)));
  return osoby.filter((o) => !poszlo.has(klucz(o.email)));
}

/* ------------------------- Raport na główny adres ------------------------- */

const csv = (v: string) => `"${String(v).replace(/^([=+\-@\t])/, "'$1").replace(/"/g, '""')}"`;

export interface DaneRaportu {
  /** Co wysyłano, np. „Wysyłka masowa” albo „Dokumenty WZ” */
  co: string;
  at: string;
  by?: string;
  subject?: string;
  body?: string;
  attachments?: string[];
  kind?: MailingKind;
  sent: MailingPerson[];
  failed: (MailingPerson & { error: string })[];
  skipped: { name: string; reason: string }[];
  stopped?: string;
}

/** Raport z wysyłki: temat z wynikiem, w treści pełna lista, a w załączniku
 *  ta sama lista do otwarcia w Excelu. */
export function raportWysylki(d: DaneRaportu): { subject: string; text: string; csv: string } {
  const wszystkich = d.sent.length + d.failed.length + d.skipped.length;
  const nieWyslano = wszystkich - d.sent.length;
  const lista = (tytul: string, wiersze: string[]) =>
    wiersze.length ? `\n${tytul} (${wiersze.length}):\n${wiersze.map((w) => `  - ${w}`).join('\n')}\n` : '';
  const osoba = (o: MailingPerson) => (o.name && o.name !== o.email ? `${o.name} <${o.email}>` : o.email);

  const text =
    `Potwierdzenie wysyłki z programu Lechrol WZ.\n\n` +
    `Co: ${d.co}${d.kind ? ` (${d.kind})` : ''}\n` +
    `Zakończono: ${formatDateTimePl(d.at)}\n` +
    (d.by ? `Wysłał(a): ${d.by}\n` : '') +
    (d.subject ? `Temat: ${d.subject}\n` : '') +
    (d.attachments?.length ? `Załączniki: ${d.attachments.join(', ')}\n` : '') +
    `Wynik: wysłano ${d.sent.length} z ${wszystkich}\n` +
    (d.stopped ? `Przerwano przed końcem: ${d.stopped}\n` : '') +
    lista('Wysłano', d.sent.map(osoba)) +
    lista('Nie udało się', d.failed.map((o) => `${osoba(o)}: ${o.error}`)) +
    lista('Pominięto', d.skipped.map((o) => `${o.name}: ${o.reason}`)) +
    (d.body ? `\nTreść wiadomości:\n----------------------------------------\n${d.body}\n----------------------------------------\n` : '') +
    `\n„Wysłano” znaczy, że serwer pocztowy przyjął wiadomość. Zwrotki o nieistniejących adresach przychodzą osobno na skrzynkę nadawcy.\n`;

  const wiersze = [
    ['Firma', 'E-mail', 'Wynik', 'Uwagi'],
    ...d.sent.map((o) => [o.name, o.email, 'wysłano', '']),
    ...d.failed.map((o) => [o.name, o.email, 'błąd', o.error]),
    ...d.skipped.map((o) => [o.name, '', 'pominięto', o.reason])
  ];
  return {
    subject:
      `Potwierdzenie wysyłki: ${d.sent.length} z ${wszystkich}` +
      (nieWyslano ? ` (nie wysłano: ${nieWyslano})` : '') +
      ` — ${d.subject || d.co}`,
    text,
    // BOM na początku, żeby Excel nie pokazał krzaków zamiast ogonków
    csv: '\ufeff' + wiersze.map((w) => w.map(csv).join(';')).join('\r\n')
  };
}

/** Wysyła raport na główny adres firmy (Ustawienia → Poczta). */
export async function wyslijRaport(d: DaneRaportu, settings: Settings): Promise<MailingLog['confirmation']> {
  const to = String(settings.emailCopyTo || '').trim();
  if (!to) return { to: '', ok: false, error: 'W Ustawieniach → Poczta nie ma głównego adresu firmy.' };
  if (!poprawnyEmail(to)) return { to, ok: false, error: 'Główny adres firmy w Ustawieniach jest błędny.' };
  if (!window.wzApi?.sendMail) return { to, ok: false, error: 'Wysyłka działa tylko w programie Windows.' };
  const r = raportWysylki(d);
  try {
    const odp = await window.wzApi.sendMail({
      smtp: settings.smtp,
      to,
      subject: r.subject,
      text: r.text,
      generated: [{ filename: `raport-wysylki-${d.at.slice(0, 10)}.csv`, content: r.csv }]
    });
    return odp.ok ? { to, ok: true } : { to, ok: false, error: odp.error || 'nieznany błąd' };
  } catch (e) {
    return { to, ok: false, error: String((e as Error)?.message || e) };
  }
}

/* --------------------------- Całość wysyłki --------------------------- */

export interface Wysylka {
  kind: MailingKind;
  subject: string;
  body: string;
  files: { id: string; name: string }[];
  osoby: MailingPerson[];
  pominieci: { name: string; reason: string }[];
}

/** Jedna wysyłka od początku do raportu. Zwraca wpis do historii. */
export async function przeprowadzWysylke(
  w: Wysylka,
  settings: Settings,
  opcje: { by?: string; naPostep?: (p: Postep) => void; przerwane?: () => boolean; odstepMs?: number }
): Promise<MailingLog> {
  const smtp: Smtp = settings.smtp;
  const wynik = await wyslijDoWszystkich(
    w.osoby,
    (osoba) =>
      window.wzApi!.sendMail({
        smtp,
        to: osoba.email,
        subject: w.subject.replaceAll('{firma}', osoba.name),
        text: trescDla(w.body, osoba, w.kind, settings),
        files: w.files.map((f) => f.id),
        ...(w.kind === 'handlowa' ? { unsubscribe: settings.smtp.user } : {})
      }),
    opcje
  );
  // Ci, przed którymi przerwano, też muszą być w raporcie — inaczej liczby
  // się nie zgadzają i nikt nie wie, do kogo trzeba dopisać.
  const ruszeni = new Set([...wynik.sent, ...wynik.failed].map((o) => klucz(o.email)));
  const nieruszeni = w.osoby
    .filter((o) => !ruszeni.has(klucz(o.email)))
    .map((o) => ({ name: `${o.name} <${o.email}>`, reason: 'wysyłkę przerwano wcześniej' }));
  const wpis: MailingLog = {
    id: uid(),
    at: new Date().toISOString(),
    kind: w.kind,
    subject: w.subject,
    body: w.body,
    ...(opcje.by ? { by: opcje.by } : {}),
    ...(w.files.length ? { attachments: w.files.map((f) => f.name) } : {}),
    sent: wynik.sent,
    failed: wynik.failed,
    skipped: [...w.pominieci, ...nieruszeni],
    ...(wynik.stopped ? { stopped: wynik.stopped } : {}),
    confirmation: { to: '', ok: false }
  };
  wpis.confirmation = await wyslijRaport({ ...wpis, co: 'Wysyłka masowa' }, settings);
  return wpis;
}

/** Podsumowanie jednym zdaniem — do dymka po wysyłce. */
export function opiszWynik(l: Pick<MailingLog, 'sent' | 'failed' | 'confirmation' | 'stopped'>): { tekst: string; blad: boolean } {
  const czesci = [`Wysłano: ${l.sent.length}`];
  if (l.failed.length) czesci.push(`nie udało się: ${l.failed.length}`);
  if (l.stopped) czesci.push('przerwano przed końcem');
  czesci.push(
    l.confirmation.ok
      ? `potwierdzenie poszło na ${l.confirmation.to}`
      : `potwierdzenia NIE wysłano (${l.confirmation.error || 'nieznany błąd'})`
  );
  return { tekst: czesci.join(' · ') + '.', blad: !!l.failed.length || !!l.stopped || !l.confirmation.ok };
}

