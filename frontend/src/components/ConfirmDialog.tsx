import { useEffect, useRef } from 'react';

export interface ConfirmRequest {
  message: string;
  confirmLabel: string;
  danger: boolean;
  resolve: (value: boolean) => void;
}

interface Props {
  request: ConfirmRequest;
  onClose: (value: boolean) => void;
}

export default function ConfirmDialog({ request, onClose }: Props) {
  const oknoRef = useRef<HTMLDivElement>(null);
  const tnijRef = useRef(onClose);
  tnijRef.current = onClose;

  // Po zamknięciu fokus wraca tam, skąd wywołano okno — inaczej praca
  // z klawiatury zaczyna się od nowa, od pierwszego elementu ekranu.
  useEffect(() => {
    const skad = document.activeElement as HTMLElement | null;
    oknoRef.current?.querySelector<HTMLButtonElement>('[data-glowny]')?.focus();
    return () => skad?.focus?.();
  }, []);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      // Enter obsługuje sam przycisk z fokusem. Dawniej Enter potwierdzał
      // zawsze — także wtedy, gdy ktoś przeszedł Tabem na „Anuluj".
      if (ev.key === 'Escape') {
        ev.preventDefault();
        tnijRef.current(false);
        return;
      }
      if (ev.key !== 'Tab') return;
      const przyciski = Array.from(oknoRef.current?.querySelectorAll<HTMLElement>('button') || []);
      if (!przyciski.length) return;
      ev.preventDefault();
      const i = przyciski.indexOf(document.activeElement as HTMLElement);
      const krok = ev.shiftKey ? -1 : 1;
      przyciski[(i + krok + przyciski.length) % przyciski.length].focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="modal-overlay" data-testid="confirm-overlay" onClick={() => onClose(false)}>
      <div
        ref={oknoRef}
        className="modal-card"
        role="alertdialog"
        aria-modal="true"
        aria-label="Potwierdzenie"
        aria-describedby="confirm-message"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="modal-message" id="confirm-message" data-testid="confirm-message">
          {request.message}
        </p>
        <div className="modal-actions">
          <button className="btn btn-light" data-testid="confirm-cancel-btn" onClick={() => onClose(false)}>
            Anuluj
          </button>
          <button
            className={'btn ' + (request.danger ? 'btn-danger-solid' : 'btn-primary')}
            data-testid="confirm-accept-btn"
            data-glowny
            onClick={() => onClose(true)}
          >
            {request.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
