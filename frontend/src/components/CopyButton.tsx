import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface Props {
  tekst: string;
  /** Co kopiujemy — trafia do podpowiedzi, np. „NIP" */
  co: string;
  testId: string;
}

/** Kopiuje wartość do schowka i mówi o tym — także czytnikowi ekranu. */
export default function CopyButton({ tekst, co, testId }: Props) {
  const [stan, setStan] = useState<'' | 'ok' | 'blad'>('');
  const zegar = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (zegar.current) clearTimeout(zegar.current); }, []);

  const kopiuj = async () => {
    try {
      await navigator.clipboard.writeText(tekst);
      setStan('ok');
    } catch {
      setStan('blad');
    }
    if (zegar.current) clearTimeout(zegar.current);
    zegar.current = setTimeout(() => setStan(''), 1600);
  };

  const opis = stan === 'ok' ? 'Skopiowano' : stan === 'blad' ? 'Nie udało się skopiować' : `Kopiuj ${co}`;
  return (
    <>
      <button
        type="button"
        className={'copy-btn' + (stan === 'ok' ? ' done' : '')}
        data-testid={testId}
        aria-label={`Kopiuj ${co}: ${tekst}`}
        title={opis}
        onClick={() => void kopiuj()}
      >
        {stan === 'ok' ? <Check className="icon" /> : <Copy className="icon" />}
      </button>
      <span className="sr-only" aria-live="polite">{stan ? opis : ''}</span>
    </>
  );
}
