import { useId } from 'react';

/** Znak firmy: „LR" ułożone z lameli, jak na ikonie programu i w katalogu.
 *
 *  Lamele rozchylają się raz, przy pojawieniu się znaku — to jedyne miejsce,
 *  gdzie ruch jest ozdobą, dlatego nie powtarza się przy każdej zakładce. */
export default function SlatMark({ className = 'lr-mark' }: { className?: string }) {
  const id = useId();
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="11" fill="var(--accent-solid)" />
      <clipPath id={id}>
        <path d="M8 11h7v20h9v6H8z M27 11h8.2c4 0 6.8 2.7 6.8 6.6 0 2.9-1.5 5-3.9 6l4.6 13.4h-7.3L31.6 25H34V37h-7z" />
      </clipPath>
      <g clipPath={`url(#${id})`} fill="var(--accent-fg)">
        {Array.from({ length: 7 }, (_, i) => (
          <rect key={i} className="slat" x="6" y={11 + i * 3.8} width="38" height="2.9" style={{ ['--i' as string]: i }} />
        ))}
      </g>
    </svg>
  );
}
