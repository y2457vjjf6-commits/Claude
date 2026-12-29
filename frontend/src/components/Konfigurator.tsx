import { useMemo, useState } from 'react';
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Moon, Search, Sun } from 'lucide-react';
import { IKONY_PRODUKTOW } from '../assets/productIcons';
import {
  BARWY_TKANIN, cenyGrup, dodatki, etykietaDodatku, grupy, Kolor, kolory, kolorZmieniaCene, model, modeleMieszczace, przelaczDodatek,
  rodzina, RODZINY, tkaniny, uporzadkuj, wycen, wymiar, zakres, zmienModel
} from '../lib/konfigurator';
import { formatMoney, parseNumber } from '../lib/offers';
import { formatCm } from '../lib/pricing';
import { pasujeFraza } from '../lib/search';
import type { PriceTable, ProductConfig } from '../types';
import PodgladOslony from './PodgladOslony';

interface Props {
  value: ProductConfig;
  onChange: (c: ProductConfig) => void;
  /** Własne tabele cennika wklejone w programie */
  wlasne?: PriceTable[];
  /** Przyciski pod ceną: „Dodaj do zestawu", „Wstaw do oferty"… */
  akcje: React.ReactNode;
}

type Krok = 'produkt' | 'wymiar' | 'tkanina' | 'kolor' | 'wykonanie' | 'dodatki';

const TYTULY: Record<Krok, string> = {
  produkt: 'Produkt',
  wymiar: 'Wymiar',
  tkanina: 'Tkanina',
  kolor: 'Kolor',
  wykonanie: 'Wykonanie',
  dodatki: 'Dodatki'
};

const Z_TKANINA = ['roleta', 'kaseta', 'dziennoc', 'plisa', 'vertical', 'rzymska'];

const ikona = (klucz: string) => IKONY_PRODUKTOW.find((i) => i.key === klucz)?.dataUrl || '';

/** Konfigurator jednego okna: podgląd i cena po lewej, kroki po prawej.
 *  Nie zapisuje niczego sam — oddaje konfigurację temu, kto go otworzył. */
export default function Konfigurator({ value: c, onChange, wlasne = [], akcje }: Props) {
  const [krok, setKrok] = useState<Krok>('produkt');
  const [opuszczenie, setOpuszczenie] = useState(0.7);
  const [kat, setKat] = useState(0.55);
  const [wieczor, setWieczor] = useState(false);
  const [szukana, setSzukana] = useState('');

  const r = rodzina(c.product);
  const m = model(c);
  const cena = useMemo(() => wycen(c, wlasne), [c, wlasne]);
  const ceny = useMemo(() => cenyGrup(c, wlasne), [c, wlasne]);
  const listaTkanin = useMemo(() => tkaniny(c), [c]);
  const dodatkiModelu = dodatki(c, wlasne);
  const grupyModelu = grupy(c);
  const zTkanina = Z_TKANINA.includes(m.podglad);
  const reczna = cena.stan === 'cena-reczna';

  const kroki: Krok[] = (['produkt', 'wymiar', 'tkanina', 'kolor', 'wykonanie', 'dodatki'] as Krok[]).filter((k) => {
    if (k === 'tkanina') return zTkanina || grupyModelu.length > 0;
    if (k === 'wykonanie') return m.wybory.length > 0;
    if (k === 'dodatki') return dodatkiModelu.length > 0 || reczna;
    return true;
  });
  const biezacy = kroki.includes(krok) ? krok : 'produkt';
  const nr = kroki.indexOf(biezacy);

  const zmien = (patch: Partial<ProductConfig>) => onChange(uporzadkuj({ ...c, ...patch }));
  const w = wymiar(c);

  const skrot: Record<Krok, string> = {
    produkt: m.nazwa === r.nazwa ? r.nazwa : `${r.nazwa.split(' ')[0]} ${m.nazwa}`,
    wymiar: w ? `${formatCm(w.width)} × ${formatCm(w.height)} cm` : 'podaj',
    tkanina: c.fabric || (c.group ? `grupa ${c.group}` : c.pattern || 'wybierz'),
    kolor: c.color || 'wybierz',
    wykonanie: m.wybory.length ? c.choices[m.wybory[0].nazwa] : '',
    dodatki: reczna ? (parseNumber(c.manualPrice) ? 'cena wpisana' : 'podaj cenę') : c.extras.length ? `wybrane: ${c.extras.length}` : 'brak'
  };

  return (
    <div className="konf">
      <div className="konf-lewa">
        <div className="konf-scena">
          <PodgladOslony config={c} opuszczenie={opuszczenie} kat={kat} wieczor={wieczor} />
          <button
            className="btn btn-small btn-light konf-pora"
            data-testid="konf-pora"
            aria-pressed={wieczor}
            onClick={() => setWieczor(!wieczor)}
          >
            {wieczor ? <Sun className="icon" /> : <Moon className="icon" />}
            <span>{wieczor ? 'Dzień' : 'Wieczór'}</span>
          </button>
        </div>
        <div className="konf-suwaki">
          <Suwak id="opuszczenie" etykieta={['vertical', 'moskitiera'].includes(m.podglad) ? 'Zasłonięcie' : 'Opuszczenie'} wartosc={opuszczenie} onChange={setOpuszczenie} />
          {['zaluzja', 'vertical', 'dziennoc', 'plisa'].includes(m.podglad) && (
            <Suwak id="kat" etykieta={m.podglad === 'plisa' ? 'Od góry' : m.podglad === 'dziennoc' ? 'Zgranie pasów' : 'Kąt lameli'} wartosc={kat} onChange={setKat} />
          )}
        </div>

        <div className="konf-cena" aria-live="polite">
          {cena.stan === 'ok' || (reczna && cena.podstawa > 0) ? (
            <>
              <dl className="konf-rozbicie">
                <div>
                  <dt>{reczna ? 'Cena wpisana' : m.pas ? 'Tkanina i szyna' : cena.kratka ? `Cennik, kratka ${cena.kratka}` : 'Cennik'}</dt>
                  <dd className="num">{formatMoney(cena.podstawa)}</dd>
                </div>
                {cena.doplaty.map((d) => (
                  <div key={d.name}>
                    <dt>{etykietaDodatku(d.name)}{d.percent ? ` (+${d.percent}%)` : ''}</dt>
                    <dd className="num">{formatMoney(d.amount || 0)}</dd>
                  </div>
                ))}
              </dl>
              <div className="konf-suma">
                <span>{parseNumber(c.qty) === 1 ? 'Razem' : `${c.qty || 0} szt. po ${formatMoney(cena.sztuka)}`}</span>
                <strong className="num" data-testid="konf-suma" key={cena.razem}>{formatMoney(cena.razem)}</strong>
              </div>
            </>
          ) : (
            <Komunikat config={c} stan={cena.stan} onKrok={setKrok} onModel={(p, id) => onChange(zmienModel(c, p, id))} />
          )}
          <div className="konf-akcje">{akcje}</div>
        </div>
      </div>

      <div className="konf-prawa">
        <nav className="konf-kroki" aria-label="Kroki konfiguracji">
          {kroki.map((k, i) => (
            <button
              key={k}
              className={'konf-krok' + (k === biezacy ? ' active' : '')}
              aria-current={k === biezacy ? 'step' : undefined}
              data-testid={`konf-krok-${k}`}
              onClick={() => setKrok(k)}
            >
              <span className="konf-krok-tytul">{i + 1}. {k === 'tkanina' && !zTkanina ? 'Grupa' : TYTULY[k]}</span>
              <span className="konf-krok-skrot">{skrot[k]}</span>
            </button>
          ))}
        </nav>

        <div className="konf-panel" key={biezacy}>
          {biezacy === 'produkt' && (
            <>
              <div className="konf-kafle" role="group" aria-label="Rodzaj produktu">
                {RODZINY.map((x) => (
                  <button
                    key={x.id}
                    className={'konf-kafel' + (x.id === r.id ? ' active' : '')}
                    aria-pressed={x.id === r.id}
                    data-testid={`konf-rodzina-${x.id}`}
                    onClick={() => onChange(zmienModel(c, x.id))}
                  >
                    <span className="konf-ikona"><img src={ikona(x.ikona)} alt="" width={44} height={44} /></span>
                    <span className="konf-kafel-tekst">
                      <strong>{x.nazwa}</strong>
                      <span className="muted">{x.opis}</span>
                    </span>
                  </button>
                ))}
              </div>
              {r.modele.length > 1 && (
                <>
                  <h3 className="konf-naglowek">Model</h3>
                  <div className="konf-modele" role="group" aria-label="Model">
                    {r.modele.map((x) => (
                      <Karta key={x.id} testId={`konf-model-${x.id}`} active={x.id === m.id} onClick={() => onChange(zmienModel(c, r.id, x.id))} tytul={x.nazwa} opis={x.opis} />
                    ))}
                  </div>
                </>
              )}
            </>
          )}

          {biezacy === 'wymiar' && <KrokWymiar config={c} zmien={zmien} onModel={(p, id) => onChange(zmienModel(c, p, id))} />}

          {biezacy === 'tkanina' && (
            <>
              {grupyModelu.length > 0 && (
                <>
                  <h3 className="konf-naglowek">Grupa cenowa</h3>
                  <div className="konf-grupy" role="group" aria-label="Grupa cenowa">
                    {grupyModelu.map((g) => (
                      <button
                        key={g}
                        className={'konf-grupa' + (g === c.group ? ' active' : '')}
                        aria-pressed={g === c.group}
                        data-testid={`konf-grupa-${g}`}
                        onClick={() => zmien({ group: g, fabric: listaTkanin.find((t) => t.nazwa === c.fabric)?.grupa === g ? c.fabric : '' })}
                      >
                        <strong>{g}</strong>
                        <span className="num">{ceny[g] === null ? (w ? 'poza cennikiem' : 'podaj wymiar') : formatMoney(ceny[g]!)}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
              {listaTkanin.length > 0 && (
                <>
                  <div className="konf-naglowek-rzad">
                    <h3 className="konf-naglowek">Tkanina z cennika</h3>
                    {listaTkanin.length > 14 && (
                      <label className="konf-szukaj">
                        <Search className="icon" aria-hidden="true" />
                        <input className="input" type="search" placeholder="Szukaj tkaniny" aria-label="Szukaj tkaniny" data-testid="konf-szukaj" value={szukana} onChange={(e) => setSzukana(e.target.value)} />
                      </label>
                    )}
                  </div>
                  <div className="konf-tkaniny" role="group" aria-label="Tkanina">
                    {listaTkanin.filter((t) => pasujeFraza([t.nazwa, t.grupa ? `grupa ${t.grupa}` : ''], szukana)).map((t) => (
                      <button
                        key={t.nazwa}
                        className={'chip' + (t.nazwa === c.fabric ? ' active' : '')}
                        aria-pressed={t.nazwa === c.fabric}
                        data-testid={`konf-tkanina-${t.nazwa}`}
                        onClick={() => zmien({ fabric: t.nazwa === c.fabric ? '' : t.nazwa })}
                      >
                        {t.nazwa}
                        {(t.grupa || t.procent) && <span className="chip-count">{t.grupa}{t.procent ? ` +${t.procent}%` : ''}</span>}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <div className="konf-dwa">
                <label className="field">
                  <span className="field-label">{zTkanina ? 'Numer albo nazwa wzoru' : 'Numer koloru lameli'}</span>
                  <input className="input" data-testid="konf-wzor" value={c.pattern} placeholder="np. 402" onChange={(e) => zmien({ pattern: e.target.value })} />
                  <span className="muted field-hint">Trafia na ofertę obok materiału.</span>
                </label>
                {zTkanina && (
                  <div className="field">
                    <span className="field-label">Barwa w podglądzie</span>
                    <Probki kolory={BARWY_TKANIN} wybrany={BARWY_TKANIN.find((b) => b.hex === c.previewColor)?.nazwa || ''} onChange={(k) => zmien({ previewColor: k.hex })} testId="konf-barwa" />
                    <span className="muted field-hint">Tylko do obejrzenia, nie trafia na dokument.</span>
                  </div>
                )}
              </div>
            </>
          )}

          {biezacy === 'kolor' && (
            <>
              <h3 className="konf-naglowek">{m.coKolor}</h3>
              <Probki kolory={kolory(m)} wybrany={c.color} onChange={(k) => zmien({ color: k.nazwa })} testId="konf-kolor" zNazwami />
              {kolorZmieniaCene(m) ? (
                <p className="muted card-note">Kolor zmienia cennik, więc razem z nim zmieni się cena.</p>
              ) : (
                <label className="field konf-wlasny">
                  <span className="field-label">Inny kolor</span>
                  <input
                    className="input"
                    data-testid="konf-kolor-wlasny"
                    placeholder="np. RAL 7016"
                    value={kolory(m).some((k) => k.nazwa === c.color) ? '' : c.color}
                    onChange={(e) => zmien({ color: e.target.value })}
                  />
                </label>
              )}
              <p className="muted card-note">Odcienie na ekranie są poglądowe. Ostateczny wybór zrób z próbnika.</p>
            </>
          )}

          {biezacy === 'wykonanie' && m.wybory.map((x) => (
            <fieldset className="field konf-wybor" key={x.nazwa}>
              <legend className="konf-naglowek">{x.nazwa}</legend>
              <div className="konf-tkaniny">
                {x.opcje.map((o) => (
                  <button key={o} className={'chip' + (c.choices[x.nazwa] === o ? ' active' : '')} aria-pressed={c.choices[x.nazwa] === o} onClick={() => zmien({ choices: { ...c.choices, [x.nazwa]: o } })}>
                    {o}
                  </button>
                ))}
                <input
                  className="input input-small konf-inne"
                  aria-label={`${x.nazwa}: inne`}
                  placeholder="inne…"
                  value={x.opcje.includes(c.choices[x.nazwa]) ? '' : c.choices[x.nazwa]}
                  onChange={(e) => zmien({ choices: { ...c.choices, [x.nazwa]: e.target.value } })}
                />
              </div>
            </fieldset>
          ))}

          {biezacy === 'dodatki' && (
            <>
              {reczna && (
                <label className="field konf-wlasny">
                  <span className="field-label">Cena za sztukę (zł)</span>
                  <input className="input num" inputMode="decimal" data-testid="konf-cena-reczna" value={c.manualPrice} onChange={(e) => zmien({ manualPrice: e.target.value })} />
                  <span className="muted field-hint">Tego produktu nie ma w cenniku w programie, więc cenę wpisujesz sam.</span>
                </label>
              )}
              <div className="konf-modele">
                {dodatkiModelu.map((d) => {
                  const jest = c.extras.includes(d.nazwa);
                  return (
                    <Karta
                      key={d.nazwa}
                      testId={`konf-dodatek-${d.nazwa}`}
                      active={jest}
                      disabled={d.kwota === null && !jest}
                      onClick={() => zmien({ extras: przelaczDodatek(c, d.nazwa).extras })}
                      tytul={etykietaDodatku(d.nazwa)}
                      opis={d.kwota === null ? (w ? 'Nie ma go w tym wymiarze' : 'Podaj wymiar, żeby zobaczyć cenę') : `+ ${formatMoney(d.kwota)}${d.procent ? ` (${d.procent}%)` : ''}`}
                    />
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="konf-nawigacja">
          <button className="btn btn-light" disabled={nr === 0} data-testid="konf-wstecz" onClick={() => setKrok(kroki[nr - 1])}>
            <ChevronLeft className="icon" />
            <span>Wstecz</span>
          </button>
          {nr < kroki.length - 1 && (
            <button className="btn" data-testid="konf-dalej" onClick={() => setKrok(kroki[nr + 1])}>
              <span>Dalej: {TYTULY[kroki[nr + 1]].toLowerCase()}</span>
              <ChevronRight className="icon" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Suwak({ id, etykieta, wartosc, onChange }: { id: string; etykieta: string; wartosc: number; onChange: (v: number) => void }) {
  return (
    <label className="konf-suwak">
      <span>{etykieta}</span>
      <input type="range" min={0} max={100} value={Math.round(wartosc * 100)} data-testid={`konf-suwak-${id}`} onChange={(e) => onChange(Number(e.target.value) / 100)} />
    </label>
  );
}

function Karta({ tytul, opis, active, disabled, onClick, testId }: { tytul: string; opis: string; active: boolean; disabled?: boolean; onClick: () => void; testId: string }) {
  return (
    <button className={'konf-karta' + (active ? ' active' : '')} aria-pressed={active} disabled={disabled} data-testid={testId} onClick={onClick}>
      <span className="konf-ptaszek" aria-hidden="true">{active && <Check className="icon" />}</span>
      <span>
        <strong>{tytul}</strong>
        <span className="muted">{opis}</span>
      </span>
    </button>
  );
}

function Probki({ kolory: lista, wybrany, onChange, testId, zNazwami }: { kolory: Kolor[]; wybrany: string; onChange: (k: Kolor) => void; testId: string; zNazwami?: boolean }) {
  return (
    <div className={'konf-probki' + (zNazwami ? ' z-nazwami' : '')} role="group">
      {lista.map((k) => (
        <button key={k.nazwa} className={'konf-probka' + (k.nazwa === wybrany ? ' active' : '')} aria-pressed={k.nazwa === wybrany} aria-label={k.nazwa} title={k.nazwa} data-testid={`${testId}-${k.nazwa}`} onClick={() => onChange(k)}>
          <span className="konf-barwa" style={{ background: k.hex }} />
          {zNazwami && <span className="konf-probka-nazwa">{k.nazwa}</span>}
        </button>
      ))}
    </div>
  );
}

function KrokWymiar({ config: c, zmien, onModel }: { config: ProductConfig; zmien: (p: Partial<ProductConfig>) => void; onModel: (p: string, id: string) => void }) {
  const z = zakres(c);
  const w = wymiar(c);
  const pole = (klucz: 'width' | 'height', etykieta: string, min: number, max: number) => {
    const wartosc = w ? w[klucz] : parseNumber(c[klucz]);
    const zaDuzy = !!z && wartosc > max;
    return (
      <div className="field">
        <label className="field-label" htmlFor={`konf-${klucz}`}>{etykieta}</label>
        <input id={`konf-${klucz}`} className="input num" inputMode="decimal" data-testid={`konf-${klucz}`} value={c[klucz]} placeholder="cm" aria-invalid={zaDuzy} aria-describedby={`konf-${klucz}-opis`} onChange={(e) => zmien({ [klucz]: e.target.value })} />
        <input type="range" min={min} max={max} value={Math.min(max, Math.max(min, wartosc || min))} aria-label={`${etykieta}, suwak`} onChange={(e) => zmien({ [klucz]: e.target.value })} />
        <span id={`konf-${klucz}-opis`} className={zaDuzy ? 'field-error' : 'muted field-hint'}>
          {z ? (zaDuzy ? `Cennik kończy się na ${formatCm(max)} cm` : `Cennik: ${formatCm(min)}–${formatCm(max)} cm`) : 'Bez ograniczeń w cenniku'}
        </span>
      </div>
    );
  };
  const inne = w && z && (w.width > z.maxW || w.height > z.maxH) ? modeleMieszczace(c) : [];
  return (
    <>
      <div className="konf-dwa">
        {pole('width', 'Szerokość całkowita (cm)', z?.minW || 30, z?.maxW || 400)}
        {pole('height', 'Wysokość całkowita (cm)', z?.minH || 30, z?.maxH || 300)}
      </div>
      <label className="field konf-ilosc">
        <span className="field-label">Ilość (szt.)</span>
        <input className="input num" inputMode="numeric" data-testid="konf-ilosc" value={c.qty} onChange={(e) => zmien({ qty: e.target.value })} />
      </label>
      {inne.length > 0 && <Zamienniki lista={inne} onModel={onModel} />}
      <p className="muted card-note">Wymiary między kratkami cennika zaokrąglają się w górę, tak jak u producenta. Możesz też wpisać metry (1,2) albo milimetry (1200).</p>
    </>
  );
}

function Zamienniki({ lista, onModel }: { lista: { product: string; model: string; nazwa: string }[]; onModel: (p: string, id: string) => void }) {
  return (
    <div className="konf-zamienniki">
      <span>Ten wymiar mieści się w:</span>
      {lista.map((x) => (
        <button key={x.model} className="btn btn-small btn-light" data-testid={`konf-zamien-${x.model}`} onClick={() => onModel(x.product, x.model)}>{x.nazwa}</button>
      ))}
    </div>
  );
}

function Komunikat({ config, stan, onKrok, onModel }: { config: ProductConfig; stan: string; onKrok: (k: Krok) => void; onModel: (p: string, id: string) => void }) {
  if (stan === 'brak-wymiaru') {
    return (
      <p className="konf-brak">
        Podaj wymiar, a cena policzy się sama. <button className="link-btn" onClick={() => onKrok('wymiar')}>Wpisz wymiar</button>
      </p>
    );
  }
  if (stan === 'poza-tabela') {
    return (
      <div className="konf-brak">
        <p><AlertTriangle className="icon" /> Ten wymiar jest poza cennikiem producenta. Cenę trzeba ustalić u niego.</p>
        {modeleMieszczace(config).length > 0 && <Zamienniki lista={modeleMieszczace(config)} onModel={onModel} />}
      </div>
    );
  }
  if (stan === 'cena-reczna') {
    return (
      <p className="konf-brak">
        Tego produktu nie ma w cenniku. <button className="link-btn" onClick={() => onKrok('dodatki')}>Wpisz cenę</button>
      </p>
    );
  }
  return (
    <p className="konf-brak">
      Wybierz tkaninę, żeby zobaczyć cenę. <button className="link-btn" onClick={() => onKrok('tkanina')}>Przejdź do tkanin</button>
    </p>
  );
}
