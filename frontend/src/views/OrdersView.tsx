import { useMemo, useState } from 'react';
import { Search, Plus, Pencil, Trash2, LayoutGrid, Clock, Printer, FileOutput, Factory } from 'lucide-react';
import { ProductionOrder, Stage, StageEvent, UserAccount } from '../types';
import {
  leastAdvancedStage,
  OPISY_STATUSU,
  orderProgress,
  orderStatus,
  overdueOrders
} from '../lib/production';
import { todayStr } from '../lib/dates';
import { mojaPozycja, mojeZlecenie } from '../lib/departments';
import { formatDatePl } from '../lib/printing';
import { pasujeFraza } from '../lib/search';
import { isRowBackgroundClick, useRowKeyboard } from '../hooks/useRowKeyboard';
import PopMenu from '../components/PopMenu';

interface Props {
  orders: ProductionOrder[];
  stages: Stage[];
  events: StageEvent[];
  onEdit: (id: string) => void;
  onNew: () => void;
  onBoard: () => void;
  onPrint: (order: ProductionOrder) => void;
  onDelete: (order: ProductionOrder) => void;
  onIssueWz: (order: ProductionOrder) => void;
  /** Kto patrzy — warsztat widzi tylko zlecenia ze swoich oddziałów */
  user: UserAccount | null;
  /** Warsztat ogląda i przestawia etapy; zakładanie i kasowanie to biuro */
  canEdit: boolean;
}

function mianoZlecen(n: number): string {
  if (n === 1) return 'zlecenie';
  const d = n % 10;
  const s = n % 100;
  return d >= 2 && d <= 4 && (s < 12 || s > 14) ? 'zlecenia' : 'zleceń';
}

/** „za 1 dzień", „2 dni po terminie", „dziś" */
export function opisTerminu(dni: number): string {
  if (dni === 0) return 'dziś';
  const ile = Math.abs(dni);
  const slowo = ile === 1 ? 'dzień' : 'dni';
  return dni < 0 ? `${ile} ${slowo} po terminie` : `za ${ile} ${slowo}`;
}

/** Ile dni do terminu — ujemnie, gdy po terminie. */
function doTerminu(due: string | undefined, dzis: string): number | null {
  if (!due) return null;
  const a = new Date(due + 'T00:00:00');
  const b = new Date(dzis + 'T00:00:00');
  return Math.round((a.getTime() - b.getTime()) / 86400000);
}

export default function OrdersView({
  orders,
  stages,
  events,
  onEdit,
  onNew,
  onBoard,
  onPrint,
  onDelete,
  onIssueWz,
  user,
  canEdit
}: Props) {
  const [q, setQ] = useState('');
  // Zakładka etapu. „Wszystkie" to lista robocza, każdy etap z osobna
  // odpowiada na pytanie „co dziś czeka na materiał", bez przeglądania całości.
  const [etapFiltr, setEtapFiltr] = useState<string>('wszystkie');
  const dzis = todayStr();
  // Warsztat widzi tylko swoje oddziały — i to samo musi dotyczyć liczników
  // oraz przypomnień, bo inaczej program mówiłby o zleceniach, których nie widać.
  const moje = useMemo(() => orders.filter((o) => mojeZlecenie(user, o)), [orders, user]);
  const spoznione = useMemo(() => overdueOrders(moje, stages, dzis), [moje, stages, dzis]);

  const widoczne = useMemo(() => {
    const pasuje = (o: ProductionOrder) =>
      pasujeFraza([o.number, o.ownNumber, o.client, o.notes, ...o.items.flatMap((i) => [i.name, i.material])], q);
    // Zlecenie trafia do zakładki etapu, gdy choć jedna jego pozycja tam stoi —
    // zlecenie z ośmioma roletami bywa naraz w trzech etapach.
    const wEtapie = (o: ProductionOrder) =>
      etapFiltr === 'wszystkie' || o.items.some((i) => i.stageId === etapFiltr);
    // Niewydane na górze, w kolejności terminu — to jest lista „co robimy dalej",
    // a nie archiwum, więc najpilniejsze ma stać najwyżej.
    return moje
      .filter((o) => pasuje(o) && wEtapie(o))
      .slice()
      .sort((a, b) => {
        const zrobione = (o: ProductionOrder) => (orderStatus(o, stages) === 'wydane' ? 1 : 0);
        if (zrobione(a) !== zrobione(b)) return zrobione(a) - zrobione(b);
        const termin = (o: ProductionOrder) => o.dueDate || '9999-12-31';
        if (termin(a) !== termin(b)) return termin(a) < termin(b) ? -1 : 1;
        return (b.number || '') < (a.number || '') ? -1 : 1;
      });
  }, [moje, stages, q, etapFiltr]);

  const ileWEtapie = (id: string) =>
    id === 'wszystkie'
      ? moje.length
      : moje.filter((o) => o.items.some((i) => i.stageId === id && mojaPozycja(user, i))).length;

  return (
    <section className="view" data-testid="view-orders">
      <header className="view-head">
        <h1 className="page-title">Zlecenia</h1>
        {moje.length > 0 && (
          <p className="view-meta" data-testid="orders-count">
            {moje.length} {mianoZlecen(moje.length)}
            {spoznione.length ? ` · ${spoznione.length} po terminie` : ''}
          </p>
        )}
      </header>

      <div className="toolbar">
        {moje.length > 0 && (
          <div className="search-wrap">
            <Search className="icon" />
            <input
              type="search"
              className="input"
              data-testid="search-orders-input"
              placeholder="Szukaj: klient, numer, produkt…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        )}
        <span className="spacer" />
        <button className="btn btn-light" data-testid="orders-board-btn" onClick={onBoard}>
          <LayoutGrid className="icon" />
          Tablica
        </button>
        {canEdit && (
          <button className="btn btn-primary" data-testid="new-order-btn" onClick={onNew}>
            <Plus className="icon" />
            Nowe zlecenie
          </button>
        )}
      </div>

      {spoznione.length > 0 && (
        <div className="notice-card notice-warn" data-testid="orders-overdue">
          <div className="notice-head">
            <Clock className="icon" />
            {spoznione.length === 1
              ? 'Jedno zlecenie jest po terminie albo kończy się dziś'
              : `Zleceń po terminie albo na dziś: ${spoznione.length}`}
          </div>
          <div className="followup-list">
            {spoznione.map((o) => (
              <div className="followup-row" key={o.id} data-testid={`order-overdue-${o.id}`}>
                <span className="followup-client">{o.client || '—'}</span>
                <span className="followup-days">
                  {o.number} · termin {formatDatePl(o.dueDate || '')}
                </span>
                <span className="spacer" />
                <button className="btn btn-small btn-light" onClick={() => onEdit(o.id)}>
                  <Pencil className="icon" />
                  Otwórz
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {moje.length > 0 && (
        <div className="chips tabs" data-testid="stage-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            className={'chip' + (etapFiltr === 'wszystkie' ? ' active' : '')}
            aria-selected={etapFiltr === 'wszystkie'}
            data-testid="stage-tab-wszystkie"
            onClick={() => setEtapFiltr('wszystkie')}
          >
            Wszystkie
            <span className="chip-count">{ileWEtapie('wszystkie')}</span>
          </button>
          {stages.map((e) => (
            <button
              key={e.id}
              type="button"
              role="tab"
              className={'chip' + (etapFiltr === e.id ? ' active' : '')}
              aria-selected={etapFiltr === e.id}
              data-testid={`stage-tab-${e.id}`}
              onClick={() => setEtapFiltr(e.id)}
            >
              <span className="stage-dot" style={{ background: e.color }} />
              {e.name}
              <span className="chip-count">{ileWEtapie(e.id)}</span>
            </button>
          ))}
        </div>
      )}

      <div className="tab-panel" key={etapFiltr} data-testid="orders-panel">
      {moje.length === 0 ? (
        <div className="empty" data-testid="orders-empty">
          <Factory className="icon" />
          <h2 className="empty-title">
            {orders.length
              ? 'Nie ma zleceń dla Twoich oddziałów.'
              : 'Nie ma jeszcze żadnego zlecenia'}
          </h2>
          <p className="muted">
            Zlecenie zakłada się z zaakceptowanej oferty — przycisk „Zleć do produkcji” w menu wiersza
            na liście ofert — albo od zera przyciskiem powyżej.
          </p>
          {canEdit && (
            <button className="btn btn-primary" data-testid="orders-empty-new-btn" onClick={onNew}>
              <Plus className="icon" />
              Nowe zlecenie
            </button>
          )}
        </div>
      ) : (
        <div className="table-card">
        <table className="table table-rows" data-testid="orders-table">
          <thead>
            <tr>
              <th className="kol-zlecenie">Numer</th>
              <th>Klient</th>
              <th className="kol-termin">Termin</th>
              <th className="kol-etap">Etap</th>
              <th className="kol-postep">Postęp</th>
              <th className="th-actions kol-akcje">Akcje</th>
            </tr>
          </thead>
          <tbody data-testid="orders-body">
            {widoczne.map((o, i) => (
              <Wiersz key={o.id} order={o} kolejnosc={i} {...{ stages, dzis, canEdit, onEdit, onIssueWz, onPrint, onDelete }} />
            ))}
            {!widoczne.length && (
              <tr>
                <td colSpan={6} className="muted" style={{ textAlign: 'center', padding: 24 }}>
                  {q.trim() ? `Brak wyników dla „${q.trim()}”.` : 'Na tym etapie nie ma teraz żadnego zlecenia.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      )}
      </div>
      {events.length > 0 && <span hidden data-testid="orders-events-count">{events.length}</span>}
    </section>
  );
}

interface WierszProps extends Pick<Props, 'stages' | 'canEdit' | 'onEdit' | 'onIssueWz' | 'onPrint' | 'onDelete'> {
  order: ProductionOrder;
  kolejnosc: number;
  dzis: string;
}

function Wiersz({ order: o, kolejnosc, stages, dzis, canEdit, onEdit, onIssueWz, onPrint, onDelete }: WierszProps) {
  const naKlawisz = useRowKeyboard({ onEnter: () => onEdit(o.id) });
  const postep = orderProgress(o, stages);
  const etap = leastAdvancedStage(o, stages);
  const stan = orderStatus(o, stages);
  const dni = doTerminu(o.dueDate, dzis);
  const pilne = dni !== null && dni <= 0 && stan !== 'wydane';

  return (
    <tr
      data-row
      tabIndex={0}
      style={{ ['--i' as string]: Math.min(kolejnosc, 12) }}
      data-testid={`order-row-${o.id}`}
      aria-label={`Zlecenie ${o.number || o.client}`}
      onClick={(e) => isRowBackgroundClick(e) && e.currentTarget.focus()}
      onDoubleClick={(e) => isRowBackgroundClick(e) && onEdit(o.id)}
      onKeyDown={naKlawisz}
    >
      <td className="doc-number-cell">
        {o.number || '—'}
        {o.ownNumber && <span className="cell-sub" title="Numer własny">{o.ownNumber}</span>}
      </td>
      <td>{o.client || '—'}</td>
      <td className={pilne ? 'cennik-brak nowrap num' : 'nowrap num'}>
        {o.dueDate ? formatDatePl(o.dueDate) : '—'}
        {dni !== null && stan !== 'wydane' && <span className="cell-sub">{opisTerminu(dni)}</span>}
      </td>
      <td>
        {stan === 'wstrzymane' ? (
          <span className="stage-dot-label">{OPISY_STATUSU.wstrzymane}</span>
        ) : (
          <span className="stage-dot-label">
            <span className="stage-dot" style={{ background: etap?.color || 'var(--muted)' }} />
            {etap?.name || '—'}
          </span>
        )}
      </td>
      <td>
        <span className="progress-wrap" title={`${postep.zrobione} z ${postep.wszystkie}`}>
          <span className="progress-bar">
            <span className="progress-fill" style={{ transform: `scaleX(${postep.procent / 100})` }} />
          </span>
          <span className="muted num">
            {postep.zrobione}/{postep.wszystkie}
          </span>
        </span>
      </td>
      <td>
        <div className="row-actions">
          <button className="btn btn-small btn-light" data-testid={`order-edit-${o.id}`} onClick={() => onEdit(o.id)}>
            <Pencil className="icon" />
            Otwórz
          </button>
          <PopMenu
            testId={`order-more-${o.id}`}
            label={`Więcej działań dla zlecenia ${o.number || o.client}`}
            items={[
              { key: 'print', label: 'Kartka na warsztat', ikona: <Printer className="icon" />, onPick: () => onPrint(o) },
              ...(canEdit
                ? [
                    { key: 'wz', label: 'Wystaw WZ', ikona: <FileOutput className="icon" />, onPick: () => onIssueWz(o) },
                    {
                      key: 'delete',
                      label: 'Usuń zlecenie',
                      ikona: <Trash2 className="icon" />,
                      separator: true,
                      danger: true,
                      onPick: () => onDelete(o)
                    }
                  ]
                : [])
            ]}
          />
        </div>
      </td>
    </tr>
  );
}
