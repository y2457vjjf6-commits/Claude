import { useState } from 'react';
import { Bookmark, Columns3, Copy, FilePlus2, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import Konfigurator from '../components/Konfigurator';
import { blankOffer, formatMoney, parseNumber } from '../lib/offers';
import { domyslna, etykietaDodatku, grupaZZestawu, moznaJakoOpcje, nazwaPozycji, opisKonfiguracji, wycen, wymiar } from '../lib/konfigurator';
import { todayStr } from '../lib/dates';
import { uid } from '../lib/storage';
import type { AppState, AskConfirm, Offer, ProductConfig } from '../types';

/** Stan konfiguratora trzyma App: wyjście do innej zakładki nie może skasować
 *  zestawu, który ktoś składa razem z klientem przy biurku. */
export interface SzkicKonfiguratora {
  biezaca: ProductConfig;
  zestaw: { id: string; config: ProductConfig }[];
  /** Pozycja zestawu, którą właśnie poprawiamy */
  edytowana: string | null;
}

export const PUSTY_ZESTAW = (): SzkicKonfiguratora => ({ biezaca: domyslna(), zestaw: [], edytowana: null });

interface Props {
  state: AppState;
  szkic: SzkicKonfiguratora;
  onSzkic: (s: SzkicKonfiguratora) => void;
  onPersist: (next: AppState) => Promise<void>;
  onOffer: (offer: Offer) => void;
  toast: (msg: string, isError?: boolean) => void;
  askConfirm: AskConfirm;
}

export default function ConfiguratorView({ state, szkic, onSzkic, onPersist, onOffer, toast, askConfirm }: Props) {
  const wlasne = state.priceTables || [];
  const { biezaca: c, zestaw, edytowana } = szkic;
  const [nazwa, setNazwa] = useState<string | null>(null);
  const zapisane = state.savedConfigs || [];
  const suma = zestaw.reduce((s, x) => s + wycen(x.config, wlasne).razem, 0);
  const bezCeny = zestaw.filter((x) => !(wycen(x.config, wlasne).razem > 0)).length;

  const dodaj = () => {
    const kopia = structuredClone(c);
    if (edytowana && zestaw.some((x) => x.id === edytowana)) {
      onSzkic({ ...szkic, zestaw: zestaw.map((x) => (x.id === edytowana ? { ...x, config: kopia } : x)), edytowana: null });
      toast('Zapisano zmiany w pozycji zestawu.');
      return;
    }
    // Konfiguracja zostaje na ekranie: następne okno różni się zwykle samym wymiarem
    onSzkic({ ...szkic, zestaw: [...zestaw, { id: uid(), config: kopia }], edytowana: null });
    toast(`Dodano do zestawu: ${nazwaPozycji(c)}.`);
  };

  const utworz = (jakoOpcje: boolean) => {
    const lista = zestaw.length ? zestaw.map((x) => x.config) : [c];
    const oferta = blankOffer(state, todayStr(), [grupaZZestawu(lista, wlasne, jakoOpcje)]);
    onOffer({ ...oferta, showSpecs: true });
  };

  const zapiszWzorzec = async () => {
    const n = (nazwa || '').trim();
    if (!n) return;
    const config = { ...structuredClone(c), width: '', height: '', qty: '1' };
    const jest = zapisane.find((x) => x.name.toLowerCase() === n.toLowerCase());
    if (jest && !(await askConfirm(`Konfiguracja „${jest.name}" już istnieje. Zastąpić ją obecną?`, { confirmLabel: 'Zastąp' }))) return;
    await onPersist({
      ...state,
      savedConfigs: [
        ...zapisane.filter((x) => x.id !== jest?.id),
        { id: jest?.id || uid(), name: n, config, createdAt: new Date().toISOString() }
      ].sort((a, b) => a.name.localeCompare(b.name, 'pl'))
    });
    setNazwa(null);
    toast(`Zapisano konfigurację „${n}".`);
  };

  return (
    <section className="view" data-testid="view-configurator">
      <header className="view-head">
        <h1 className="page-title">Konfigurator</h1>
        <p className="view-meta">Złóż osłonę krok po kroku. Cena liczy się z cennika przy każdej zmianie.</p>
      </header>

      <div className="card konf-karta-glowna">
        <div className="konf-zapisane">
          {zapisane.length > 0 && <span className="muted">Zapisane:</span>}
          {zapisane.map((z) => (
            <span className="konf-zapisana" key={z.id}>
              <button
                className="chip"
                title="Wczytaj, zachowując obecny wymiar i ilość"
                data-testid={`konf-wczytaj-${z.id}`}
                onClick={() => onSzkic({ ...szkic, biezaca: { ...structuredClone(z.config), width: c.width, height: c.height, qty: c.qty } })}
              >
                {z.name}
              </button>
              <button
                className="konf-usun-zapisana"
                aria-label={`Usuń zapisaną konfigurację ${z.name}`}
                onClick={async () => {
                  if (await askConfirm(`Usunąć zapisaną konfigurację „${z.name}"?`, { confirmLabel: 'Usuń', danger: true })) {
                    await onPersist({ ...state, savedConfigs: zapisane.filter((x) => x.id !== z.id) });
                  }
                }}
              >
                <X className="icon" />
              </button>
            </span>
          ))}
          <span className="spacer" />
          {nazwa === null ? (
            <button className="btn btn-small btn-light" data-testid="konf-zapisz" onClick={() => setNazwa(nazwaPozycji(c))}>
              <Bookmark className="icon" />
              <span>Zapisz konfigurację</span>
            </button>
          ) : (
            <form className="konf-nazwij" onSubmit={(e) => { e.preventDefault(); void zapiszWzorzec(); }}>
              <input className="input input-small" autoFocus aria-label="Nazwa konfiguracji" data-testid="konf-nazwa" value={nazwa} onChange={(e) => setNazwa(e.target.value)} />
              <button className="btn btn-small" type="submit" data-testid="konf-zapisz-ok" disabled={!nazwa.trim()}>Zapisz</button>
              <button className="btn btn-small btn-light" type="button" onClick={() => setNazwa(null)}>Anuluj</button>
            </form>
          )}
          <button
            className="btn btn-small btn-light"
            data-testid="konf-od-nowa"
            title="Wraca do ustawień początkowych; zestaw zostaje"
            onClick={() => onSzkic({ ...szkic, biezaca: domyslna(), edytowana: null })}
          >
            <RotateCcw className="icon" />
            <span>Od nowa</span>
          </button>
        </div>

        <Konfigurator
          value={c}
          onChange={(biezaca) => onSzkic({ ...szkic, biezaca })}
          wlasne={wlasne}
          akcje={
            <>
              <button className="btn btn-primary" data-testid="konf-dodaj" disabled={!wymiar(c)} onClick={dodaj}>
                {edytowana ? <Pencil className="icon" /> : <Plus className="icon" />}
                <span>{edytowana ? 'Zapisz w zestawie' : 'Dodaj do zestawu'}</span>
              </button>
              {edytowana ? (
                <button className="btn btn-light" onClick={() => onSzkic({ ...szkic, edytowana: null })}>Porzuć zmiany</button>
              ) : (
                !zestaw.length && (
                  <button className="btn btn-light" data-testid="konf-od-razu" disabled={!wymiar(c)} onClick={() => utworz(false)}>
                    <FilePlus2 className="icon" />
                    <span>Od razu oferta</span>
                  </button>
                )
              )}
            </>
          }
        />
      </div>

      {zestaw.length > 0 && (
        <div className="card" data-testid="konf-zestaw">
          <div className="card-head">
            <h3 className="card-title">Zestaw</h3>
            <span className="spacer" />
            <button
              className="btn btn-small btn-light"
              onClick={async () => {
                if (await askConfirm(`Usunąć cały zestaw (${zestaw.length})?`, { confirmLabel: 'Wyczyść', danger: true })) {
                  onSzkic({ ...szkic, zestaw: [], edytowana: null });
                }
              }}
            >
              <Trash2 className="icon" />
              <span>Wyczyść</span>
            </button>
          </div>
          <ul className="konf-lista">
            {zestaw.map((x, i) => {
              const w = wycen(x.config, wlasne);
              return (
                <li key={x.id} className={x.id === edytowana ? 'active' : ''} data-testid={`konf-poz-${i}`}>
                  <span className="konf-lp num">{i + 1}.</span>
                  <span className="konf-poz-opis">
                    <strong>{nazwaPozycji(x.config)}</strong>
                    <span className="muted">{opisKonfiguracji(x.config)}{x.config.extras.length ? ` · ${x.config.extras.map(etykietaDodatku).join(', ')}` : ''}</span>
                  </span>
                  <label className="konf-poz-ilosc">
                    <input
                      className="input input-small num"
                      inputMode="numeric"
                      aria-label={`Ilość, pozycja ${i + 1}`}
                      data-testid={`konf-poz-ilosc-${i}`}
                      value={x.config.qty}
                      onChange={(e) => onSzkic({ ...szkic, zestaw: zestaw.map((y) => (y.id === x.id ? { ...y, config: { ...y.config, qty: e.target.value } } : y)) })}
                    />
                    szt.
                  </label>
                  <span className="konf-poz-kwota num">{w.razem > 0 ? formatMoney(w.razem) : 'bez ceny'}</span>
                  <span className="konf-poz-akcje">
                    <button className="btn btn-small btn-light" aria-label="Popraw" title="Popraw" data-testid={`konf-poz-popraw-${i}`} onClick={() => { onSzkic({ ...szkic, biezaca: structuredClone(x.config), edytowana: x.id }); document.getElementById('tresc')?.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                      <Pencil className="icon" />
                    </button>
                    <button className="btn btn-small btn-light" aria-label="Powiel" title="Powiel" data-testid={`konf-poz-powiel-${i}`} onClick={() => onSzkic({ ...szkic, zestaw: [...zestaw.slice(0, i + 1), { id: uid(), config: structuredClone(x.config) }, ...zestaw.slice(i + 1)] })}>
                      <Copy className="icon" />
                    </button>
                    <button className="btn btn-small btn-danger" aria-label="Usuń" title="Usuń" data-testid={`konf-poz-usun-${i}`} onClick={() => onSzkic({ ...szkic, zestaw: zestaw.filter((y) => y.id !== x.id), edytowana: edytowana === x.id ? null : edytowana })}>
                      <X className="icon" />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="konf-stopka">
            <span>
              Razem {zestaw.reduce((s, x) => s + parseNumber(x.config.qty), 0)} szt.
              {bezCeny > 0 && <span className="muted"> · bez ceny: {bezCeny}</span>}
            </span>
            <strong className="num" data-testid="konf-zestaw-suma">{formatMoney(suma)}</strong>
            <span className="spacer" />
            {moznaJakoOpcje(zestaw.map((x) => x.config)) && (
              <button className="btn btn-light" data-testid="konf-oferta-opcje" title="Klient zobaczy je obok siebie i wybierze jedną" onClick={() => utworz(true)}>
                <Columns3 className="icon" />
                <span>Jako opcje do wyboru</span>
              </button>
            )}
            <button className="btn btn-primary" data-testid="konf-oferta" onClick={() => utworz(false)}>
              <FilePlus2 className="icon" />
              <span>Utwórz ofertę</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
