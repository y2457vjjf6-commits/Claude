import { useMemo, useState } from 'react';
import { ArrowLeft, BadgeCheck, ChevronDown, Pencil } from 'lucide-react';
import type { Offer, PriceTable } from '../types';
import { formatDatePl } from '../lib/printing';
import { formatMoney, OFFER_STATUS_LABELS } from '../lib/offers';
import { OfertaZRoznica, ofertyZRoznica, RoznicaCeny, sprawdzOferty } from '../lib/priceCheck';
import { mianoOfert } from './OffersView';

interface Props {
  offers: Offer[];
  wlasne?: PriceTable[];
  /** Która zakładka: ceny podstawione z cennika czy wpisane ręcznie */
  reczne: boolean;
  onReczne: (reczne: boolean) => void;
  onOpen: (id: string) => void;
  onBack: () => void;
}

const PORCJA = 30;

function roznica(kwota: number): string {
  return `${kwota > 0 ? '+' : '−'}${formatMoney(Math.abs(kwota))}`;
}

/** Zapisane oferty, w których cena różni się od cennika. Ekran tylko pokazuje:
 *  o wysłanej ofercie decyduje człowiek, bo klient ma już tamtą kwotę. */
export default function PriceCheckView({ offers, wlasne, reczne, onReczne, onOpen, onBack }: Props) {
  const [limit, setLimit] = useState(PORCJA);
  const sprawdzone = useMemo(() => sprawdzOferty(offers, wlasne), [offers, wlasne]);
  const zCennika = useMemo(() => ofertyZRoznica(sprawdzone, false), [sprawdzone]);
  const wpisane = useMemo(() => ofertyZRoznica(sprawdzone, true), [sprawdzone]);
  const lista = reczne ? wpisane : zCennika;

  const zakladka = (czyReczne: boolean, nazwa: string, ile: number) => (
    <button
      type="button"
      className={'chip' + (reczne === czyReczne ? ' active' : '')}
      data-testid={czyReczne ? 'ceny-reczne' : 'ceny-cennik'}
      aria-pressed={reczne === czyReczne}
      onClick={() => {
        onReczne(czyReczne);
        setLimit(PORCJA);
      }}
    >
      {nazwa}
      <span className="chip-count">{ile}</span>
    </button>
  );

  return (
    <section className="view" data-testid="view-offer-prices">
      <header className="view-head">
        <h1 className="page-title">Ceny inne niż w cenniku</h1>
        <p className="view-meta" data-testid="ceny-licznik">
          Sprawdzono {sprawdzone.length} {mianoOfert(sprawdzone.length)}, bez odrzuconych
        </p>
      </header>

      <div className="toolbar">
        <div className="chips" role="group" aria-label="Skąd jest cena w ofercie">
          {zakladka(false, 'Ceny z cennika', zCennika.length)}
          {zakladka(true, 'Wpisane ręcznie', wpisane.length)}
        </div>
        <span className="spacer" />
        <button className="btn btn-light" data-testid="ceny-wroc" onClick={onBack}>
          <ArrowLeft className="icon" />
          Wróć do ofert
        </button>
      </div>

      <p className="muted ceny-opis">
        {reczne
          ? 'Te ceny ktoś wpisał sam, więc różnica może być zamierzona. Program nigdy ich nie przelicza.'
          : 'Te ceny podstawił program, ale dziś cennik daje inną kwotę: cennik się zmienił albo wycena była błędna. '
            + 'Żeby przeliczyć pozycję, otwórz ofertę i popraw jej opis lub wymiar albo wpisz właściwą cenę.'}
      </p>

      {lista.slice(0, limit).map((x) => <Oferta key={x.offer.id} x={x} onOpen={onOpen} />)}

      {lista.length > limit && (
        <button className="btn btn-light more-btn" data-testid="ceny-wiecej" onClick={() => setLimit((l) => l + PORCJA)}>
          <ChevronDown className="icon" />
          Pokaż kolejne {Math.min(PORCJA, lista.length - limit)} (zostało {lista.length - limit})
        </button>
      )}

      {!lista.length && (
        <div className="empty" data-testid="ceny-puste">
          <BadgeCheck className="icon" />
          <h2 className="empty-title">
            {reczne ? 'Ceny wpisane ręcznie zgadzają się z cennikiem' : 'Ceny z cennika są aktualne'}
          </h2>
          <p>Pozycji bez ceny i produktów spoza cennika program tu nie porównuje.</p>
        </div>
      )}
    </section>
  );
}

function Oferta({ x, onOpen }: { x: OfertaZRoznica; onOpen: (id: string) => void }) {
  const { offer: o, roznice, jest, bedzie } = x;
  const zmiana = bedzie - jest;
  return (
    <article className="table-card ceny-oferta" data-testid={`ceny-oferta-${o.id}`}>
      <div className="ceny-glowka">
        <div>
          <h2 className="ceny-klient">
            {o.client || 'Bez odbiorcy'}
            {!!o.wzDocumentIds?.length && (
              <span className="group-tag" title="Z tej oferty wystawiono już dokument WZ">WZ</span>
            )}
          </h2>
          <p className="muted ceny-dane">
            {[o.number, formatDatePl(o.date), OFFER_STATUS_LABELS[o.status]].filter(Boolean).join(' · ')}
          </p>
        </div>
        <span className="spacer" />
        <p className="ceny-suma" data-testid={`ceny-suma-${o.id}`}>
          {Math.abs(zmiana) < 0.01 ? (
            <span className="muted">
              {roznice.some((r) => r.powinno === null) ? 'Tego wymiaru albo produktu nie ma dziś w cenniku' : 'Różnica tylko w niewybranej opcji lub wariancie'}
            </span>
          ) : (
            <>
              <span className="muted">Wartość oferty {formatMoney(jest)}, według cennika </span>
              <strong>{formatMoney(bedzie)}</strong>
            </>
          )}
        </p>
        <button
          className="btn btn-small btn-light"
          data-testid={`ceny-otworz-${o.id}`}
          aria-label={`Otwórz ofertę: ${o.client || 'bez odbiorcy'}`}
          onClick={() => onOpen(o.id)}
        >
          <Pencil className="icon" />
          <span>Otwórz</span>
        </button>
      </div>
      <table className="table ceny-tabela">
        <thead>
          <tr>
            <th className="ceny-lp">Lp.</th>
            <th>Pozycja</th>
            <th className="th-num kol-kwota">W ofercie</th>
            <th className="th-num kol-kwota">Cennik</th>
            <th className="th-num kol-kwota">Różnica/szt.</th>
          </tr>
        </thead>
        <tbody>
          {roznice.map((r) => <Pozycja key={`${r.gi}-${r.oi}-${r.ii}`} r={r} />)}
        </tbody>
      </table>
    </article>
  );
}

function Pozycja({ r }: { r: RoznicaCeny }) {
  return (
    <tr>
      <td className="num muted">{r.lp}</td>
      <td>
        {r.nazwa || 'Pozycja bez nazwy'}
        {r.opcja && <span className="group-tag">{r.opcja}</span>}
        <span className="muted ceny-szczegol">{[r.opis, r.tabela].filter(Boolean).join(' · ')}</span>
      </td>
      <td className="td-num">{formatMoney(r.jest)}</td>
      <td className={r.powinno === null ? 'td-num muted' : 'td-money'}>{r.powinno === null ? 'brak ceny' : formatMoney(r.powinno)}</td>
      <td className="td-num">{r.powinno === null ? '—' : roznica(r.powinno - r.jest)}</td>
    </tr>
  );
}
