import { Check } from 'lucide-react';
import { AppState, DocColor } from '../types';
import { PALETY, paletaZUstawien } from '../lib/palety';

interface Props {
  state: AppState;
  onPersist: (next: AppState) => Promise<void>;
}

const KOLORY_DOKUMENTOW: { id: DocColor; nazwa: string; opis: string; probka: string }[] = [
  { id: 'lechrol', nazwa: 'Firmowy pomarańczowy', opis: 'Jak ikona programu i katalog', probka: '#C2410C' },
  { id: 'morska', nazwa: 'Morski', opis: 'Spokojniejszy, do ofert dla biur', probka: '#0F766E' },
  { id: 'mono', nazwa: 'Czarno-biały', opis: 'Na drukarkę bez koloru, oszczędza tusz', probka: '#1C1917' }
];

/** Wygląd programu i wydruków. Zapisuje się od razu po kliknięciu — kolor
 *  trzeba zobaczyć, żeby go wybrać, a przycisk „Zapisz" tylko by to opóźniał. */
export default function AppearanceCard({ state, onPersist }: Props) {
  const paleta = paletaZUstawien(state.settings.palette);
  const dokument = state.settings.docColor || 'lechrol';
  const zapisz = (patch: Partial<AppState['settings']>) =>
    void onPersist({ ...state, settings: { ...state.settings, ...patch } });

  return (
    <div className="card" data-testid="appearance-card">
      <h2 className="card-title">Kolory programu</h2>
      <div className="swatch-row" role="radiogroup" aria-label="Kolory programu">
        {PALETY.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={paleta === p.id}
            className={'swatch-card' + (paleta === p.id ? ' active' : '')}
            data-testid={`palette-${p.id}`}
            onClick={() => zapisz({ palette: p.id })}
          >
            <span className="swatch-strip" aria-hidden="true">
              {p.probki.map((k) => <span key={k} style={{ background: k }} />)}
            </span>
            <span className="swatch-name">{p.nazwa}{paleta === p.id && <Check className="icon" />}</span>
            <span className="muted">{p.opis}</span>
          </button>
        ))}
      </div>
      <h2 className="card-title card-title-next">Kolor wydruków i PDF</h2>
      <div className="swatch-row" role="radiogroup" aria-label="Kolor wydruków i PDF">
        {KOLORY_DOKUMENTOW.map((k) => (
          <button
            key={k.id}
            type="button"
            role="radio"
            aria-checked={dokument === k.id}
            className={'swatch-card' + (dokument === k.id ? ' active' : '')}
            data-testid={`doc-color-${k.id}`}
            onClick={() => zapisz({ docColor: k.id })}
          >
            <span className="swatch-strip" aria-hidden="true"><span style={{ background: k.probka }} /></span>
            <span className="swatch-name">{k.nazwa}{dokument === k.id && <Check className="icon" />}</span>
            <span className="muted">{k.opis}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
