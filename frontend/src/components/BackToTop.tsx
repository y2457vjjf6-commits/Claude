import { RefObject, useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

/** Powrót na górę długiej listy. Pojawia się dopiero po dwóch ekranach. */
export default function BackToTop({ kontener }: { kontener: RefObject<HTMLElement | null> }) {
  const [widoczny, setWidoczny] = useState(false);

  useEffect(() => {
    const el = kontener.current;
    if (!el) return;
    const sprawdz = () => setWidoczny(el.scrollTop > el.clientHeight * 1.5);
    el.addEventListener('scroll', sprawdz, { passive: true });
    return () => el.removeEventListener('scroll', sprawdz);
  }, [kontener]);

  if (!widoczny) return null;
  return (
    <button
      type="button"
      className="btn back-to-top"
      data-testid="back-to-top"
      aria-label="Wróć na górę"
      title="Wróć na górę"
      onClick={() => {
        const spokojnie = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        kontener.current?.scrollTo({ top: 0, behavior: spokojnie ? 'auto' : 'smooth' });
      }}
    >
      <ArrowUp className="icon" />
    </button>
  );
}
