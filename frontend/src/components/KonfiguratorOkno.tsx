import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import type { PriceTable, ProductConfig } from '../types';
import Konfigurator from './Konfigurator';

interface Props {
  poczatek: ProductConfig;
  wlasne?: PriceTable[];
  tytul: string;
  potwierdz: string;
  onZatwierdz: (c: ProductConfig) => void;
  onClose: () => void;
}

/** Konfigurator w oknie nad ofertą. Zmiany wchodzą do pozycji dopiero po
 *  zatwierdzeniu — zamknięcie niczego w ofercie nie rusza. */
export default function KonfiguratorOkno({ poczatek, wlasne, tytul, potwierdz, onZatwierdz, onClose }: Props) {
  const [c, setC] = useState(poczatek);
  const okno = useRef<HTMLDivElement>(null);
  const zamknij = useRef(onClose);
  zamknij.current = onClose;

  useEffect(() => {
    const skad = document.activeElement as HTMLElement | null;
    okno.current?.focus();
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        zamknij.current();
      }
      if (ev.key !== 'Tab') return;
      const pola = Array.from(okno.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input') || []);
      const pierwszy = pola[0];
      const ostatni = pola[pola.length - 1];
      const teraz = document.activeElement;
      if (ev.shiftKey && (teraz === pierwszy || teraz === okno.current)) {
        ev.preventDefault();
        ostatni?.focus();
      } else if (!ev.shiftKey && teraz === ostatni) {
        ev.preventDefault();
        pierwszy?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      skad?.focus?.();
    };
  }, []);

  // Okno wychodzi poza widok: szerokie, wewnątrz niego chowałoby się pod menu
  return createPortal(
    <div className="modal-overlay" data-testid="konf-okno">
      <div ref={okno} className="modal-card konf-okno" role="dialog" aria-modal="true" aria-label={tytul} tabIndex={-1}>
        <div className="card-head">
          <h2 className="card-title">{tytul}</h2>
          <span className="spacer" />
          <button className="btn btn-small btn-light" aria-label="Zamknij bez zmian" title="Zamknij bez zmian" data-testid="konf-zamknij" onClick={onClose}>
            <X className="icon" />
          </button>
        </div>
        <Konfigurator
          value={c}
          onChange={setC}
          wlasne={wlasne}
          akcje={
            <button className="btn btn-primary" data-testid="konf-zatwierdz" onClick={() => onZatwierdz(c)}>
              <Check className="icon" />
              <span>{potwierdz}</span>
            </button>
          }
        />
      </div>
    </div>,
    document.body
  );
}
