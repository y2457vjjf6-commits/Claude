import { useMemo, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, ChevronDown, Info, Loader2, Paperclip, RotateCcw, Search, Send, Square, X
} from 'lucide-react';
import { AppState, AskConfirm, MailingKind, MailingLog } from '../types';
import {
  Kandydat,
  kandydaci,
  nieuzupelnione,
  podzielAdresatow,
  poprawnyEmail,
  Postep,
  powodPominiecia,
  szablony,
  trescDla,
  wpisaneAdresy,
  Wysylka
} from '../lib/mailing';
import { formatDateTimePl } from '../lib/printing';
import { pasujeFraza } from '../lib/search';

/** Niewysłana wiadomość. Trzyma ją App, żeby wyjście po numer telefonu do
 *  innej zakładki nie kasowało napisanego tekstu. */
export interface SzkicWysylki {
  kind: MailingKind;
  subject: string;
  body: string;
  zaznaczeni: string[];
  wpisane: string;
  files: { id: string; name: string; size: number }[];
}

export const PUSTY_SZKIC: SzkicWysylki = {
  kind: 'informacyjna',
  subject: '',
  body: '',
  zaznaczeni: [],
  wpisane: '',
  files: []
};

interface Props {
  state: AppState;
  szkic: SzkicWysylki;
  onSzkic: (s: SzkicWysylki) => void;
  /** Postęp trwającej wysyłki; null = nic się nie wysyła */
  postep: Postep | null;
  onSend: (w: Wysylka) => Promise<MailingLog | null>;
  onStop: () => void;
  onRetryConfirmation: (log: MailingLog) => Promise<void>;
  onOpenMailSettings: () => void;
  toast: (msg: string, isError?: boolean) => void;
  askConfirm: AskConfirm;
}

/** Łączny rozmiar załączników, przy którym większość skrzynek odmawia. */
const LIMIT_ZALACZNIKOW = 15 * 1024 * 1024;
/** Od tylu adresatów przypominamy o dobowych limitach dostawcy poczty. */
const DUZO_ADRESATOW = 50;

const rozmiar = (b: number) =>
  b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;

/** Dopełniacz: „do 1 osoby", „do 4 osób". */
function osobOdmiana(n: number): string {
  return n === 1 ? 'osoby' : 'osób';
}

/** „Wiadomość dostanie 1 osoba", „dostaną 4 osoby", „dostanie 5 osób". */
function ktoDostanie(n: number): string {
  const kilka = n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14);
  if (n === 1) return 'Wiadomość dostanie 1 osoba.';
  return kilka ? `Wiadomość dostaną ${n} osoby.` : `Wiadomość dostanie ${n} osób.`;
}

export default function MailingView(props: Props) {
  const { state, szkic, onSzkic, postep, onSend, onStop, onRetryConfirmation, onOpenMailSettings, toast, askConfirm } = props;
  const [q, setQ] = useState('');
  const [tylkoMozliwi, setTylkoMozliwi] = useState(false);
  const set = (patch: Partial<SzkicWysylki>) => onSzkic({ ...szkic, ...patch });

  const { settings } = state;
  const wszyscy = useMemo(() => kandydaci(state), [state]);
  const wpisani = useMemo(() => wpisaneAdresy(szkic.wpisane), [szkic.wpisane]);
  const zaznaczeni = useMemo(() => new Set(szkic.zaznaczeni), [szkic.zaznaczeni]);
  const { doWyslania, pominieci } = useMemo(
    () => podzielAdresatow([...wszyscy.filter((k) => zaznaczeni.has(k.id)), ...wpisani], szkic.kind, wszyscy),
    [wszyscy, zaznaczeni, wpisani, szkic.kind]
  );
  const widoczni = wszyscy.filter(
    (k) => pasujeFraza([k.name, k.email], q) && (!tylkoMozliwi || !powodPominiecia(k, szkic.kind))
  );
  const mozliwi = widoczni.filter((k) => !powodPominiecia(k, szkic.kind));
  const wszyscyZaznaczeni = mozliwi.length > 0 && mozliwi.every((k) => zaznaczeni.has(k.id));

  const maApi = !!window.wzApi?.sendMail;
  const maSkrzynke = !!settings.smtp.host && !!settings.smtp.user;
  const glowny = settings.emailCopyTo.trim();
  const puste = nieuzupelnione(szkic.subject, szkic.body);
  const wagaPlikow = szkic.files.reduce((s, f) => s + f.size, 0);
  const historia = state.mailings || [];

  const przelacz = (id: string) =>
    set({ zaznaczeni: zaznaczeni.has(id) ? szkic.zaznaczeni.filter((x) => x !== id) : [...szkic.zaznaczeni, id] });

  const zaznaczWszystkich = () => {
    const ids = mozliwi.map((k) => k.id);
    set({
      zaznaczeni: wszyscyZaznaczeni
        ? szkic.zaznaczeni.filter((x) => !ids.includes(x))
        : Array.from(new Set([...szkic.zaznaczeni, ...ids]))
    });
  };

  const wstawSzablon = async (id: string) => {
    const s = szablony(settings).find((x) => x.id === id);
    if (!s) return;
    if (szkic.body.trim() && !(await askConfirm('Zastąpić napisaną treść szablonem?', { confirmLabel: 'Zastąp', danger: false }))) return;
    set({ kind: s.rodzaj, subject: s.temat, body: s.tresc });
  };

  const dodajPliki = async () => {
    const nowe = (await window.wzApi?.pickAttachments?.()) || [];
    if (nowe.length) set({ files: [...szkic.files, ...nowe] });
  };

  const wyslij = async () => {
    if (!szkic.subject.trim()) return toast('Wpisz temat wiadomości.', true);
    if (!szkic.body.trim()) return toast('Wpisz treść wiadomości.', true);
    if (puste.length) return toast(`Uzupełnij miejsca z szablonu: ${puste.join(', ')}.`, true);
    if (!doWyslania.length) return toast('Zaznacz choć jednego adresata z poprawnym adresem.', true);
    if (wagaPlikow > LIMIT_ZALACZNIKOW) return toast('Załączniki ważą ponad 15 MB. Większość skrzynek ich nie przyjmie.', true);
    const zgoda = await askConfirm(
      `Wysłać wiadomość „${szkic.subject.trim()}” do ${doWyslania.length} ${osobOdmiana(doWyslania.length)}?\n` +
        'Każdy dostanie osobną wiadomość i nie zobaczy pozostałych adresów.\n' +
        (pominieci.length ? `Pominiętych: ${pominieci.length}.\n` : '') +
        (glowny ? `Potwierdzenie z listą trafi na ${glowny}.` : 'Główny adres firmy nie jest ustawiony, więc potwierdzenie nie dojdzie.'),
      { confirmLabel: `Wyślij do ${doWyslania.length}`, danger: false }
    );
    if (!zgoda) return;
    const log = await onSend({
      kind: szkic.kind,
      subject: szkic.subject.trim(),
      body: szkic.body.trim(),
      files: szkic.files.map(({ id, name }) => ({ id, name })),
      osoby: doWyslania,
      pominieci
    });
    // Treść zostaje, gdy komuś nie doszło — przyda się do ponowienia
    if (log && !log.failed.length && !log.stopped) onSzkic(PUSTY_SZKIC);
  };

  /** Wraca do formularza z tymi, do których nie doszło. */
  const ponow = (l: MailingLog) => {
    const adresy = [
      ...l.failed.map((o) => o.email),
      ...l.skipped.map((s) => /<([^>]+)>$/.exec(s.name)?.[1] || '').filter(poprawnyEmail)
    ];
    const zListy = wszyscy.filter((k) => adresy.some((a) => a.toLowerCase() === k.email.toLowerCase()));
    const reszta = adresy.filter((a) => !zListy.some((k) => k.email.toLowerCase() === a.toLowerCase()));
    onSzkic({
      kind: l.kind,
      subject: l.subject,
      body: l.body,
      zaznaczeni: zListy.map((k) => k.id),
      wpisane: reszta.join(', '),
      files: []
    });
    toast(
      l.attachments?.length
        ? `Wczytano ${adresy.length} adresów. Załączniki trzeba wskazać jeszcze raz.`
        : `Wczytano ${adresy.length} adresów, do których wiadomość nie doszła.`
    );
  };

  const wTrakcie = !!postep;
  const przyklad = doWyslania[0] || { name: 'Nazwa firmy', email: '' };

  return (
    <section className="view" data-testid="view-mailing">
      <header className="view-head">
        <h1 className="page-title">Wysyłka masowa</h1>
        <p className="view-meta">Jedna wiadomość do wielu firm, każda wysłana osobno. Po wszystkim raport trafia na główny adres.</p>
      </header>

      {!maApi && (
        <div className="notice-card notice-info">
          <div className="notice-head">
            <Info className="icon" />
            Wysyłka działa w programie Windows. Tutaj możesz przygotować treść i listę.
          </div>
        </div>
      )}
      {maApi && !maSkrzynke && (
        <div className="notice-card notice-warn" data-testid="mailing-no-smtp">
          <div className="notice-head">
            <AlertTriangle className="icon" />
            Skrzynka do wysyłania nie jest ustawiona
            <span className="spacer" />
            <button className="btn btn-small btn-light" onClick={onOpenMailSettings}>Ustaw skrzynkę</button>
          </div>
        </div>
      )}

      {postep && (
        <div className="card mailing-progress" data-testid="mailing-progress" role="status" aria-live="polite">
          <div className="mailing-progress-head">
            <strong className="num">
              {postep.teraz ? `Wysyłanie ${postep.zrobione + 1} z ${postep.wszystkie}` : 'Wysyłanie potwierdzenia…'}
            </strong>
            <span className="muted">{postep.teraz}</span>
            <span className="spacer" />
            {postep.teraz && (
              <button className="btn btn-small btn-light" data-testid="mailing-stop" onClick={onStop}>
                <Square className="icon" />
                Przerwij
              </button>
            )}
          </div>
          {/* Lamele zamykają się w miarę wysyłania — jedna lamela to stały ułamek całości */}
          <div className="slat-progress" aria-hidden="true">
            {Array.from({ length: 24 }, (_, i) => (
              <span key={i} className={i < Math.round((postep.zrobione / postep.wszystkie) * 24) ? 'on' : ''} />
            ))}
          </div>
        </div>
      )}

      <div className="mailing-grid">
        <div className="card">
          <div className="card-head">
            <h2 className="card-title">Wiadomość</h2>
            <span className="spacer" />
            <select
              className="input select-small"
              data-testid="mailing-template"
              aria-label="Wstaw szablon"
              value=""
              disabled={wTrakcie}
              onChange={(e) => void wstawSzablon(e.target.value)}
            >
              <option value="">Wstaw szablon…</option>
              {szablony(settings).map((s) => (
                <option key={s.id} value={s.id}>{s.nazwa}</option>
              ))}
            </select>
          </div>

          <fieldset className="field" disabled={wTrakcie}>
            <legend>Rodzaj</legend>
            <div className="chips">
              {(['informacyjna', 'handlowa'] as MailingKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={'chip' + (szkic.kind === k ? ' active' : '')}
                  aria-pressed={szkic.kind === k}
                  data-testid={`mailing-kind-${k}`}
                  onClick={() => set({ kind: k })}
                >
                  {k === 'informacyjna' ? 'Informacyjna' : 'Handlowa'}
                </button>
              ))}
            </div>
            <span className="field-hint">
              {szkic.kind === 'handlowa'
                ? 'Promocje i oferty idą tylko do firm z odnotowaną zgodą. Na końcu doklejamy, jak zrezygnować.'
                : 'Przerwa w pracy, zmiana adresu albo cennika. Promocji tu nie wpisuj: na nie trzeba mieć zgodę.'}
            </span>
          </fieldset>

          <label className="field">
            <span>Temat</span>
            <input
              type="text"
              className="input"
              data-testid="mailing-subject"
              disabled={wTrakcie}
              value={szkic.subject}
              onChange={(e) => set({ subject: e.target.value })}
            />
          </label>
          <label className="field">
            <span>Treść</span>
            <textarea
              className="input"
              rows={11}
              data-testid="mailing-body"
              disabled={wTrakcie}
              value={szkic.body}
              onChange={(e) => set({ body: e.target.value })}
            />
            <span className="field-hint">
              <code>{'{firma}'}</code> zamieni się na nazwę odbiorcy, <code>{'{telefon}'}</code> na Wasz numer.
            </span>
          </label>
          {puste.length > 0 && (
            <p className="field-error" data-testid="mailing-unfilled">Do uzupełnienia: {puste.join(', ')}</p>
          )}

          <div className="mailing-files">
            <button className="btn btn-small btn-light" data-testid="mailing-attach" disabled={!maApi || wTrakcie} onClick={() => void dodajPliki()}>
              <Paperclip className="icon" />
              Dodaj załącznik
            </button>
            {szkic.files.map((f) => (
              <span className="file-chip" key={f.id}>
                {f.name} <span className="muted">{rozmiar(f.size)}</span>
                <button
                  type="button"
                  aria-label={`Usuń załącznik ${f.name}`}
                  disabled={wTrakcie}
                  onClick={() => set({ files: szkic.files.filter((x) => x.id !== f.id) })}
                >
                  <X className="icon" />
                </button>
              </span>
            ))}
          </div>

          {szkic.body.trim() && (
            <details className="mailing-preview">
              <summary>Podgląd dla: {przyklad.name}</summary>
              <pre data-testid="mailing-preview">{trescDla(szkic.body.trim(), przyklad, szkic.kind, settings)}</pre>
            </details>
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <h2 className="card-title">Adresaci</h2>
            <span className="spacer" />
            <span className="muted num" data-testid="mailing-count">zaznaczono {szkic.zaznaczeni.length}</span>
          </div>
          <div className="search-wrap">
            <Search className="icon" />
            <input
              type="search"
              className="input"
              data-testid="mailing-search"
              placeholder="Szukaj firmy albo adresu…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="mailing-tools">
            <label className="checkbox-field">
              <input
                type="checkbox"
                data-testid="mailing-all"
                checked={wszyscyZaznaczeni}
                disabled={!mozliwi.length || wTrakcie}
                onChange={zaznaczWszystkich}
              />
              Zaznacz wszystkich ({mozliwi.length})
            </label>
            <label className="checkbox-field">
              <input type="checkbox" checked={tylkoMozliwi} onChange={(e) => setTylkoMozliwi(e.target.checked)} />
              Ukryj niedostępnych
            </label>
          </div>
          <ul className="mailing-list" data-testid="mailing-list">
            {widoczni.map((k) => (
              <Adresat key={k.id} k={k} rodzaj={szkic.kind} zaznaczony={zaznaczeni.has(k.id)} zablokowany={wTrakcie} onToggle={przelacz} />
            ))}
            {!widoczni.length && (
              <li className="mailing-none muted">
                {wszyscy.length ? `Brak wyników dla „${q.trim()}”.` : 'Kartoteka jest pusta. Dodaj kontrahentów albo wpisz adresy poniżej.'}
              </li>
            )}
          </ul>
          <label className="field">
            <span>Dodatkowe adresy</span>
            <textarea
              className="input"
              rows={2}
              data-testid="mailing-manual"
              placeholder="po przecinku albo w osobnych wierszach"
              disabled={wTrakcie}
              value={szkic.wpisane}
              onChange={(e) => set({ wpisane: e.target.value })}
            />
          </label>
          {pominieci.length > 0 && (
            <details className="mailing-skipped" data-testid="mailing-skipped">
              <summary>Wiadomości nie dostanie: {pominieci.length}</summary>
              <ul>
                {pominieci.map((p, i) => (
                  <li key={i}>{p.name}: {p.reason}</li>
                ))}
              </ul>
            </details>
          )}
          {doWyslania.length >= DUZO_ADRESATOW && (
            <p className="field-hint">
              Dostawcy poczty mają dobowe limity wiadomości. Przy {doWyslania.length} adresach sprawdź limit swojej skrzynki
              albo podziel wysyłkę na dni.
            </p>
          )}
        </div>
      </div>

      <div className="mailing-send">
        <p className="muted" data-testid="mailing-summary">
          {doWyslania.length ? ktoDostanie(doWyslania.length) : 'Nikt nie jest jeszcze wybrany.'}{' '}
          {glowny ? <>Potwierdzenie: <strong>{glowny}</strong></> : (
            <button className="link-btn" onClick={onOpenMailSettings}>Ustaw główny adres na potwierdzenia</button>
          )}
        </p>
        <span className="spacer" />
        <button
          className="btn btn-primary"
          data-testid="mailing-send"
          disabled={!maApi || !maSkrzynke || wTrakcie || !doWyslania.length}
          onClick={() => void wyslij()}
        >
          {wTrakcie ? <Loader2 className="icon icon-spin" /> : <Send className="icon" />}
          {wTrakcie ? 'Wysyłanie…' : `Wyślij do ${doWyslania.length}`}
        </button>
      </div>

      <div className="card" data-testid="mailing-history">
        <h2 className="card-title">Historia wysyłek</h2>
        {!historia.length && <p className="muted">Pierwsza wysyłka pojawi się tutaj razem z listą odbiorców.</p>}
        {historia.map((l) => (
          <Wpis key={l.id} log={l} zablokowany={wTrakcie || !maApi} onPonow={() => ponow(l)} onRaport={() => onRetryConfirmation(l)} />
        ))}
      </div>
    </section>
  );
}

interface AdresatProps {
  k: Kandydat;
  rodzaj: MailingKind;
  zaznaczony: boolean;
  zablokowany: boolean;
  onToggle: (id: string) => void;
}

function Adresat({ k, rodzaj, zaznaczony, zablokowany, onToggle }: AdresatProps) {
  const powod = powodPominiecia(k, rodzaj);
  return (
    <li>
      <label className={'mailing-person' + (powod ? ' off' : '')}>
        <input
          type="checkbox"
          data-testid={`mailing-person-${k.id}`}
          checked={zaznaczony && !powod}
          disabled={!!powod || zablokowany}
          onChange={() => onToggle(k.id)}
        />
        <span className="mailing-name">{k.name}</span>
        <span className={powod ? 'mailing-reason' : 'mailing-email'}>{powod || k.email}</span>
        {k.source === 'oferta' && !powod && <span className="tag">z oferty</span>}
      </label>
    </li>
  );
}

interface WpisProps {
  log: MailingLog;
  zablokowany: boolean;
  onPonow: () => void;
  onRaport: () => Promise<void>;
}

function Wpis({ log: l, zablokowany, onPonow, onRaport }: WpisProps) {
  const [wysyla, setWysyla] = useState(false);
  const niedoszle = l.failed.length + l.skipped.filter((s) => s.reason.includes('przerwano')).length;
  return (
    <details className="mailing-log" data-testid={`mailing-log-${l.id}`}>
      <summary>
        <ChevronDown className="icon mailing-chevron" aria-hidden="true" />
        <span className="mailing-log-title">{l.subject}</span>
        <span className="muted num">{formatDateTimePl(l.at)}</span>
        <span className="state-pill state-sent num">wysłano {l.sent.length}</span>
        {l.failed.length > 0 && <span className="state-pill state-failed num">błędy {l.failed.length}</span>}
        {l.confirmation.ok ? (
          <span className="mailing-confirm ok"><CheckCircle2 className="icon" />potwierdzone</span>
        ) : (
          <span className="mailing-confirm bad"><AlertTriangle className="icon" />bez potwierdzenia</span>
        )}
      </summary>
      <div className="mailing-log-body">
        <p>
          {l.confirmation.ok
            ? `Raport wysłany na ${l.confirmation.to}.`
            : `Raport nie doszedł: ${l.confirmation.error || 'nieznany błąd'}.`}
          {l.by ? ` Wysłał(a): ${l.by}.` : ''}
          {l.stopped ? ` Przerwano: ${l.stopped}.` : ''}
        </p>
        {l.sent.length > 0 && <p><strong>Wysłano:</strong> {l.sent.map((o) => o.name).join(', ')}</p>}
        {l.failed.map((o, i) => <p key={i} className="field-error">{o.name} ({o.email}): {o.error}</p>)}
        {l.skipped.length > 0 && (
          <p className="muted">Pominięto: {l.skipped.map((s) => `${s.name} (${s.reason})`).join(', ')}</p>
        )}
        <pre>{l.body}</pre>
        <div className="actions-bar">
          {niedoszle > 0 && (
            <button className="btn btn-small btn-light" disabled={zablokowany} data-testid={`mailing-retry-${l.id}`} onClick={onPonow}>
              <RotateCcw className="icon" />
              Ponów do {niedoszle}, którym nie doszło
            </button>
          )}
          <button
            className="btn btn-small btn-light"
            disabled={zablokowany || wysyla}
            data-testid={`mailing-report-${l.id}`}
            onClick={() => { setWysyla(true); void onRaport().finally(() => setWysyla(false)); }}
          >
            <Send className="icon" />
            {l.confirmation.ok ? 'Wyślij raport jeszcze raz' : 'Wyślij brakujący raport'}
          </button>
        </div>
      </div>
    </details>
  );
}
