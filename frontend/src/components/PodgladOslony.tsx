import { useEffect, useState } from 'react';
import { BARWY_TKANIN, hexKoloru, model, wymiar } from '../lib/konfigurator';
import type { ProductConfig } from '../types';

interface Props {
  config: ProductConfig;
  /** 0 = podniesiona, 1 = całkiem opuszczona */
  opuszczenie: number;
  /** 0 = lamele otwarte, 1 = zamknięte */
  kat: number;
  wieczor: boolean;
}

/* Rysunek mieści się w stałym polu, a okno w nim zmienia proporcje razem
   z wymiarem — wąskie i wysokie od razu widać jako wąskie i wysokie. */
const POLE = { w: 320, h: 300 };
const MAKS = { w: 236, h: 214 };

const ciemniej = (hex: string, ile: number): string => {
  const n = parseInt(hex.slice(1), 16);
  const k = (x: number) => Math.max(0, Math.min(255, Math.round(ile > 0 ? x * (1 - ile) : x + (255 - x) * -ile)));
  return `rgb(${k((n >> 16) & 255)}, ${k((n >> 8) & 255)}, ${k(n & 255)})`;
};

/** Podgląd osłony na oknie. Poglądowy: pokazuje typ, proporcje i kolory,
 *  a nie wzór tkaniny ani dokładny odcień. */
export default function PodgladOslony({ config, opuszczenie, kat, wieczor }: Props) {
  const m = model(config);
  const w = wymiar(config) || { width: 100, height: 120 };
  const osprzet = hexKoloru(m, config.color);
  const tkanina = config.previewColor || BARWY_TKANIN[1].hex;

  // Po zmianie modelu osłona zjeżdża od góry — tak widać, że to inny produkt
  const [wjazd, setWjazd] = useState(false);
  useEffect(() => {
    setWjazd(false);
    const t = window.setTimeout(() => setWjazd(true), 40);
    return () => window.clearTimeout(t);
  }, [m.id]);
  const o = wjazd ? opuszczenie : 0;

  const skala = Math.min(MAKS.w / w.width, MAKS.h / w.height);
  // Skrajne proporcje przycinamy, żeby okno 300 × 30 cm nie stało się kreską
  const sz = Math.max(46, w.width * skala);
  const wy = Math.max(46, w.height * skala);
  const x = (POLE.w - sz) / 2;
  const y = 34 + (MAKS.h - wy) / 2;
  const mm = skala / 10;

  const kaseta = ['kaseta'].includes(m.podglad) || (m.podglad === 'dziennoc' && m.id === 'dn-uni');
  const id = 'okno-podgladu';

  let oslona: React.ReactNode = null;
  if (m.podglad === 'roleta' || m.podglad === 'kaseta' || m.podglad === 'rzymska') {
    const faldy = m.podglad === 'rzymska' ? 5 : 0;
    oslona = (
      <g className="po-ruch" style={{ transform: `translateY(${-(1 - o) * wy}px)` }}>
        <rect x={x} y={y - 4} width={sz} height={wy} fill={tkanina} opacity={wieczor ? 1 : 0.94} />
        {Array.from({ length: faldy }, (_, i) => (
          <rect key={i} x={x} y={y + ((i + 1) * wy) / (faldy + 1) - 8} width={sz} height={5} fill={ciemniej(tkanina, 0.16)} />
        ))}
        <rect x={x} y={y + wy - 9} width={sz} height={5} rx={1.5} fill={m.podglad === 'rzymska' ? ciemniej(tkanina, 0.22) : osprzet} stroke={ciemniej(osprzet, 0.25)} strokeWidth={0.5} />
      </g>
    );
  } else if (m.podglad === 'dziennoc') {
    const pas = Math.max(7, Math.min(16, 75 * mm));
    const ile = Math.ceil(wy / (pas * 2)) + 1;
    const warstwa = (przes: number) =>
      Array.from({ length: ile }, (_, i) => <rect key={i} x={x} y={y + wy - 9 - (i + 1) * pas * 2 + przes} width={sz} height={pas} fill={tkanina} />);
    oslona = (
      <g className="po-ruch" style={{ transform: `translateY(${-(1 - o) * wy}px)` }}>
        <rect x={x} y={y} width={sz} height={wy - 6} fill={tkanina} opacity={0.28} />
        <g>{warstwa(0)}</g>
        <g className="po-ruch" style={{ transform: `translateY(${kat * pas}px)` }}>{warstwa(0)}</g>
        <rect x={x} y={y + wy - 9} width={sz} height={5} rx={1.5} fill={osprzet} stroke={ciemniej(osprzet, 0.25)} strokeWidth={0.5} />
      </g>
    );
  } else if (m.podglad === 'zaluzja') {
    const krok = Math.max(4.5, (m.lamela || 25) * 0.9 * mm);
    const ile = Math.min(48, Math.floor((wy - 12) / krok));
    const rozstaw = (wy - 12) / ile;
    const dol = 6 + o * (wy - 12);
    oslona = (
      <g>
        {Array.from({ length: ile }, (_, i) => (
          <rect
            key={i}
            className="po-ruch"
            x={x + 1}
            y={y}
            width={sz - 2}
            height={rozstaw}
            fill={osprzet}
            stroke={ciemniej(osprzet, 0.28)}
            strokeWidth={0.5}
            style={{ transform: `translateY(${Math.min(6 + i * rozstaw, dol - 1)}px) scaleY(${6 + i * rozstaw >= dol - 1 ? 0 : 0.16 + kat * 0.8})`, transformOrigin: `0 ${y}px` }}
          />
        ))}
        {[0.16, 0.84].map((p) => (
          <rect key={p} className="po-ruch" x={x + sz * p} y={y} width={1} height={wy - 12} fill={ciemniej(osprzet, 0.4)} style={{ transform: `scaleY(${o})`, transformOrigin: `0 ${y}px` }} />
        ))}
        <rect className="po-ruch" x={x} y={y} width={sz} height={6} rx={1} fill={osprzet} stroke={ciemniej(osprzet, 0.35)} strokeWidth={0.6} style={{ transform: `translateY(${dol}px)` }} />
        <rect x={x} y={y - 3} width={sz} height={9} fill={osprzet} stroke={ciemniej(osprzet, 0.35)} strokeWidth={0.6} />
      </g>
    );
  } else if (m.podglad === 'plisa') {
    const ile = Math.max(8, Math.min(26, Math.round(wy / 9)));
    // Drugi suwak przesuwa górny profil: plisa odsłania okno także od góry
    const gora = (1 - kat) * 0.6 * o;
    const plisa = wy / ile;
    oslona = (
      <g>
        <g className="po-ruch" style={{ transform: `translateY(${gora * wy}px) scaleY(${Math.max(0.04, o - gora)})`, transformOrigin: `0 ${y}px` }}>
          {Array.from({ length: ile }, (_, i) => (
            <rect key={i} x={x + 2} y={y + i * plisa} width={sz - 4} height={plisa + 0.4} fill={i % 2 ? ciemniej(tkanina, 0.13) : tkanina} />
          ))}
        </g>
        {[gora, Math.max(gora + 0.04, o)].map((p, i) => (
          <rect key={i} className="po-ruch" x={x} y={y - 2} width={sz} height={5} rx={1} fill={osprzet} stroke={ciemniej(osprzet, 0.35)} strokeWidth={0.6} style={{ transform: `translateY(${p * (wy - 2)}px)` }} />
        ))}
      </g>
    );
  } else if (m.podglad === 'vertical') {
    const ile = Math.max(5, Math.min(30, Math.round(sz / ((m.lamela || 89) * mm * 0.88))));
    const pas = sz / ile;
    oslona = (
      <g>
        {Array.from({ length: ile }, (_, i) => (
          <rect
            key={i}
            className="po-ruch"
            x={x}
            y={y + 2}
            width={pas}
            height={wy - 6}
            fill={i % 2 ? ciemniej(tkanina, 0.07) : tkanina}
            stroke={ciemniej(tkanina, 0.2)}
            strokeWidth={0.4}
            style={{ transform: `translateX(${i * (3 + (pas - 3) * o)}px) scaleX(${0.18 + kat * 0.82})`, transformOrigin: `${x}px 0` }}
          />
        ))}
        <rect x={x} y={y - 3} width={sz} height={7} fill={osprzet} stroke={ciemniej(osprzet, 0.35)} strokeWidth={0.6} />
      </g>
    );
  } else if (m.podglad === 'zewnetrzna') {
    const ile = Math.max(8, Math.min(30, Math.round(wy / 8)));
    oslona = (
      <g className="po-ruch" style={{ transform: `translateY(${-(1 - o) * wy}px)` }}>
        {Array.from({ length: ile }, (_, i) => (
          <rect key={i} x={x} y={y + (i * wy) / ile} width={sz} height={wy / ile} fill={osprzet} stroke={ciemniej(osprzet, 0.24)} strokeWidth={0.8} />
        ))}
      </g>
    );
  } else {
    const plisowana = m.id === 'plisowana';
    const szer = plisowana ? Math.max(0.08, o) : 1;
    oslona = (
      <g className={plisowana ? undefined : 'po-ruch'} style={plisowana ? undefined : { transform: `translateX(${(1 - o) * sz * 0.9}px)` }}>
        <g className="po-ruch" style={{ transform: `scaleX(${szer})`, transformOrigin: `${x}px 0` }}>
          <rect x={x} y={y} width={sz} height={wy} fill={`url(#${id}-siatka)`} />
        </g>
        {plisowana ? (
          <rect className="po-ruch" x={x - 2} y={y} width={6} height={wy} fill={osprzet} stroke={ciemniej(osprzet, 0.35)} strokeWidth={0.6} style={{ transform: `translateX(${szer * (sz - 4)}px)` }} />
        ) : (
          <rect x={x + 3} y={y + 3} width={sz - 6} height={wy - 6} fill="none" stroke={osprzet} strokeWidth={6} />
        )}
      </g>
    );
  }

  const pudlo = kaseta || m.podglad === 'zewnetrzna';

  return (
    <svg
      className={'podglad-oslony' + (wieczor ? ' wieczor' : '')}
      viewBox={`0 0 ${POLE.w} ${POLE.h}`}
      role="img"
      aria-label={`Podgląd: ${m.nazwa}, ${w.width} na ${w.height} cm`}
      data-testid="konf-podglad"
    >
      <defs>
        <clipPath id={`${id}-szyba`}>
          <rect x={x - 1} y={y - 5} width={sz + 2} height={wy + 5} />
        </clipPath>
        <pattern id={`${id}-siatka`} width="4" height="4" patternUnits="userSpaceOnUse">
          <path d="M0 0H4M0 0V4" stroke={wieczor ? '#8A9099' : '#3E4449'} strokeWidth="0.7" opacity="0.55" />
        </pattern>
      </defs>
      <rect className="po-sciana" width={POLE.w} height={POLE.h} />
      <rect className="po-podloga" y={POLE.h - 28} width={POLE.w} height={28} />

      {/* okno: niebo, zieleń, rama ze słupkiem */}
      <rect className="po-niebo" x={x} y={y} width={sz} height={wy} />
      <g clipPath={`url(#${id}-szyba)`}>
        <ellipse className="po-zielen" cx={x + sz * 0.25} cy={y + wy} rx={sz * 0.55} ry={wy * 0.24} />
        <ellipse className="po-zielen-2" cx={x + sz * 0.85} cy={y + wy} rx={sz * 0.5} ry={wy * 0.17} />
      </g>
      <rect x={x - 5} y={y - 5} width={sz + 10} height={wy + 10} fill="none" className="po-rama" strokeWidth={9} />
      {sz > 110 && <rect className="po-slupek" x={x + sz / 2 - 3.5} y={y} width={7} height={wy} />}

      <g clipPath={`url(#${id}-szyba)`} key={m.id}>{oslona}</g>

      {kaseta && [x - 2, x + sz - 4].map((px) => (
        <rect key={px} x={px} y={y} width={6} height={wy} fill={osprzet} stroke={ciemniej(osprzet, 0.3)} strokeWidth={0.6} />
      ))}
      {pudlo && <rect x={x - 5} y={y - 14} width={sz + 10} height={16} rx={2} fill={osprzet} stroke={ciemniej(osprzet, 0.35)} strokeWidth={0.8} />}
      {!pudlo && ['roleta', 'dziennoc', 'rzymska'].includes(m.podglad) && (
        <rect x={x - 3} y={y - 10} width={sz + 6} height={9} rx={4.5} fill={tkanina} stroke={ciemniej(tkanina, 0.3)} strokeWidth={0.8} />
      )}

      {/* wymiar przy krawędziach okna */}
      {wymiar(config) && (
        <g className="po-wymiar">
          <text x={x + sz / 2} y={y + wy + 21} textAnchor="middle">{String(w.width).replace('.', ',')} cm</text>
          <text x={x - 14} y={y + wy / 2} textAnchor="middle" transform={`rotate(-90 ${x - 14} ${y + wy / 2})`}>{String(w.height).replace('.', ',')} cm</text>
        </g>
      )}
    </svg>
  );
}
