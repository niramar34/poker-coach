// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/** Small shared UI components. */
import { Fragment, useEffect, useState, type ReactNode, type CSSProperties } from 'react';
import { parseCards, rankOf, suitOf, SUIT_SYMBOLS, type Card } from '../../engine';
import { useApp } from '../../state';
import { navigate, type Route } from '../router';
import type { CardExample } from '../../i18n/types';

const RANK_LABEL = ['', '', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUIT_CLASS = ['clubs', 'diamonds', 'hearts', 'spades'];

export type CardSize = 'xs' | 'sm' | 'md' | 'lg';

interface CardProps {
  card?: Card;
  size?: CardSize;
  faceDown?: boolean;
  /** Highlight as part of the winning hand. */
  win?: boolean;
  dim?: boolean;
  /** Animate dealing in, with a delay in "steps". */
  dealDelay?: number;
  /** Play a flip animation when revealed. */
  flip?: boolean;
  className?: string;
}

/** A playing card drawn with CSS (no images). Always left-to-right, even in RTL. */
export function PlayingCard({ card, size = 'md', faceDown, win, dim, dealDelay, flip, className = '' }: CardProps) {
  const { settings } = useApp();
  const style: CSSProperties = dealDelay !== undefined ? ({ '--d': dealDelay } as CSSProperties) : {};
  const cls = [
    'card', `card-${size}`,
    dealDelay !== undefined ? 'deal' : '',
    flip ? 'flip' : '',
    win ? 'win' : '', dim ? 'dim' : '', className,
  ].join(' ');
  if (faceDown || card === undefined) {
    return <div className={cls + ' back'} style={style} aria-label="face-down card" />;
  }
  const r = RANK_LABEL[rankOf(card)];
  const s = suitOf(card);
  const color = settings.fourColor ? `c4-${SUIT_CLASS[s]}` : s === 1 || s === 2 ? 'red' : 'black';
  return (
    <div className={`${cls} face ${color}`} style={style} dir="ltr" aria-label={`${r}${SUIT_SYMBOLS[s]}`}>
      <span className="corner">
        <span className="rank">{r}</span>
        <span className="suit">{SUIT_SYMBOLS[s]}</span>
      </span>
      <span className="pip">{SUIT_SYMBOLS[s]}</span>
    </div>
  );
}

/** Row of cards from compact notation ("As Kd 7h") or an array. */
export function CardRow({ cards, size = 'sm', winSet }: { cards: string | Card[]; size?: CardSize; winSet?: Set<Card> }) {
  const list = typeof cards === 'string' ? parseCards(cards) : cards;
  return (
    <div className="card-row" dir="ltr">
      {list.map((c, i) => <PlayingCard key={i} card={c} size={size} win={winSet?.has(c)} dim={winSet && !winSet.has(c)} />)}
    </div>
  );
}

/** Lesson/quiz example: labeled hands and a board. */
export function Example({ ex }: { ex: CardExample }) {
  return (
    <div className="example">
      {ex.hands && (
        <div className="example-hands">
          {ex.hands.map((h, i) => (
            <div key={i} className="example-hand">
              <div className="example-label">{h.label}</div>
              <CardRow cards={h.cards} size="sm" />
            </div>
          ))}
        </div>
      )}
      {ex.board && <div className="example-board"><CardRow cards={ex.board} size="sm" /></div>}
      {ex.caption && <div className="example-caption">{ex.caption}</div>}
    </div>
  );
}

/** Renders the tiny lesson markup: **bold**, line breaks, "• " bullet lines. */
export function RichText({ text }: { text: string }) {
  const lines = text.split('\n');
  const out: ReactNode[] = [];
  let bullets: string[] = [];
  const inline = (s: string) =>
    s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>,
    );
  const flush = () => {
    if (bullets.length) {
      out.push(<ul key={`ul${out.length}`}>{bullets.map((b, i) => <li key={i}>{inline(b)}</li>)}</ul>);
      bullets = [];
    }
  };
  lines.forEach((line, i) => {
    if (line.startsWith('• ')) { bullets.push(line.slice(2)); return; }
    flush();
    if (line.trim() === '') return;
    out.push(<p key={`p${i}`}>{inline(line)}</p>);
  });
  flush();
  return <div className="rich">{out}</div>;
}

/** The ten hand rankings with example cards. */
const LADDER: { cat: number | 'royal'; cards: string }[] = [
  { cat: 'royal', cards: 'As Ks Qs Js Ts' },
  { cat: 8, cards: '9h 8h 7h 6h 5h' },
  { cat: 7, cards: 'Kc Kd Kh Ks 3d' },
  { cat: 6, cards: 'Qc Qd Qh 7s 7c' },
  { cat: 5, cards: 'Ad Jd 8d 6d 2d' },
  { cat: 4, cards: 'Tc 9d 8h 7s 6c' },
  { cat: 3, cards: '7c 7d 7h Ks 2c' },
  { cat: 2, cards: 'Jc Jd 4h 4s Ac' },
  { cat: 1, cards: '9c 9d Ah 7s 2c' },
  { cat: 0, cards: 'Ac Qd 9h 6s 3c' },
];

export function HandLadder() {
  const { tr } = useApp();
  return (
    <ol className="ladder">
      {LADDER.map((row, i) => (
        <li key={i}>
          <div className="ladder-name"><span className="ladder-num">{i + 1}</span>{row.cat === 'royal' ? tr.royalFlush : tr.categories[row.cat]}</div>
          <CardRow cards={row.cards} size="xs" />
        </li>
      ))}
    </ol>
  );
}

export function ScreenHeader({ title, back = { name: 'home' } }: { title: string; back?: Route }) {
  const { t, tr } = useApp();
  return (
    <header className="screen-header">
      <button className="icon-btn" onClick={() => navigate(back)} aria-label={t('back')}>
        {tr.dir === 'rtl' ? '→' : '←'}
      </button>
      <h1>{title}</h1>
      <span className="icon-btn-spacer" />
    </header>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle-row">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch" aria-hidden />
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: {
  value: T; options: { value: T; label: string; disabled?: boolean }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="segmented" role="radiogroup">
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={value === o.value} disabled={o.disabled}
          className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const fmt = (n: number) => n.toLocaleString('en-US');

/**
 * A button that asks for a second tap to confirm (instead of window.confirm,
 * which is ugly on phones and blocked in some embedded viewers).
 */
export function ConfirmButton({ label, confirmLabel, onConfirm }: { label: string; confirmLabel: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(id);
  }, [armed]);
  return (
    <button className={`btn wide ${armed ? 'danger' : 'ghost'}`}
      onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}>
      {armed ? confirmLabel : label}
    </button>
  );
}
