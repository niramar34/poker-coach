// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * The oval poker table seen from above: seats around the rail (the user is
 * always at the bottom), community cards and pot in the centre, bets in
 * front of each player, the dealer button, and simple animations
 * (dealing, chips flying to the pot, pot flying to the winner).
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { bestFiveCards, collectedPot, type Card, type GameState } from '../../engine';
import { useApp, speedFactor } from '../../state';
import { PlayingCard, fmt } from './common';

interface Props {
  state: GameState;
  humanSeat: number;
  /** Showdown results are visible (cards flipped, winners highlighted). */
  showResult: boolean;
  onSeatInfo?: (seat: number) => void;
}

// Ellipse centre and radii (percent of the table box) for seats.
const CY = 52;
const RX = 41;
const RY = 40;

function seatAngle(i: number, human: number, n: number): number {
  const rel = (i - human + n) % n;
  return ((90 + (rel * 360) / n) * Math.PI) / 180;
}

export function seatPos(i: number, human: number, n: number, factor = 1) {
  const a = seatAngle(i, human, n);
  return { x: 50 + RX * factor * Math.cos(a), y: CY + RY * factor * Math.sin(a) };
}

/** Where a player's bet chips sit. The user's bet goes beside their big hole cards. */
function betPos(i: number, human: number, n: number) {
  return i === human ? { x: 24, y: 79 } : seatPos(i, human, n, 0.6);
}

interface Fly { id: number; from: { x: number; y: number }; to: { x: number; y: number }; amount: number }

export function TableFelt({ state: s, humanSeat, showResult, onSeatInfo }: Props) {
  const { t, tr, settings } = useApp();
  const n = s.players.length;
  const speed = speedFactor(settings.anim);

  // ---- Board dealing stagger: cards added since the last render animate in sequence.
  const boardSeen = useRef({ hand: -1, len: 0 });
  const base = boardSeen.current.hand === s.handNumber ? boardSeen.current.len : 0;
  useEffect(() => { boardSeen.current = { hand: s.handNumber, len: s.board.length }; });

  // ---- Chip animations (bets -> pot at street end, pot -> winners at showdown).
  const prev = useRef<GameState | null>(null);
  const [flies, setFlies] = useState<Fly[]>([]);
  useEffect(() => {
    const p = prev.current;
    prev.current = s;
    if (!p || p.handNumber !== s.handNumber) return;
    const items: Fly[] = [];
    const center = { x: 50, y: 35 };
    if (p.street !== s.street || (s.handOver && !p.handOver)) {
      p.players.forEach((pl, i) => {
        if (pl.bet > 0) items.push({ id: Math.random(), from: betPos(i, humanSeat, n), to: center, amount: pl.bet });
      });
    }
    if (items.length) {
      setFlies(items);
      const id = setTimeout(() => setFlies([]), 520 * speed);
      return () => clearTimeout(id);
    }
  }, [s, humanSeat, n, speed]);

  const [winFlies, setWinFlies] = useState<Fly[]>([]);
  useEffect(() => {
    if (!showResult || !s.result) return;
    const items: Fly[] = [];
    s.result.pots.forEach((pot) => {
      for (const w of pot.winners) {
        items.push({ id: Math.random(), from: { x: 50, y: 35 }, to: seatPos(w, humanSeat, n, 0.85), amount: pot.shares[w] });
      }
    });
    setWinFlies(items);
    const id = setTimeout(() => setWinFlies([]), 800 * speed);
    return () => clearTimeout(id);
  }, [showResult, s.result, humanSeat, n, speed]);

  const winners = new Set<number>();
  if (showResult && s.result) s.result.pots.forEach((p) => p.winners.forEach((w) => winners.add(w)));

  // Cards that make the winning hand(s), highlighted at showdown.
  const winCards = new Set<Card>();
  if (showResult && s.result?.showdown) {
    for (const w of winners) bestFiveCards([...s.players[w].hole, ...s.board]).forEach((c) => winCards.add(c));
  }

  const pot = s.handOver ? (showResult ? 0 : s.result?.pots.reduce((a, p) => a + p.amount, 0) ?? 0) : collectedPot(s);
  const name = (i: number) => (s.players[i].isHuman ? t('you') : tr.botNames[s.players[i].name] ?? s.players[i].name);
  const dealt = s.players.filter((p) => !p.out).length;
  const dealOrder = (i: number) => {
    // Order in which the seat received cards (starting left of the button).
    let k = 0;
    for (let j = 1; j <= n; j++) {
      const seat = (s.dealer + j) % n;
      if (seat === i) return k;
      if (!s.players[seat].out) k++;
    }
    return 0;
  };

  return (
    <div className="table-wrap" dir="ltr">
      <div className="felt">
        <div className="felt-logo">{tr.ui.appName}</div>
      </div>

      {/* Pot */}
      <div className="pot" style={{ left: '50%', top: '35%' }}>
        {pot > 0 && (
          <>
            <span className="chip-stack" aria-hidden />
            <span>{t('pot')}: <b>{fmt(pot)}</b></span>
          </>
        )}
      </div>

      {/* Board */}
      <div className="board">
        {[0, 1, 2, 3, 4].map((i) => {
          const c = s.board[i];
          if (c === undefined) return <div key={`e${i}`} className="card card-md slot" />;
          // Runouts: pause between flop, turn and river.
          const step = i - base + (i >= 3 && base < 3 ? 1.5 : 0) + (i >= 4 && base < 4 ? 1.5 : 0);
          return (
            <PlayingCard key={`${s.handNumber}-${c}`} card={c} size="md" dealDelay={i >= base ? step : 0}
              win={winCards.has(c)} dim={winCards.size > 0 && !winCards.has(c)} />
          );
        })}
      </div>

      {/* Bets in front of players */}
      {s.players.map((p, i) => {
        if (p.bet <= 0 || s.handOver) return null;
        const pos = betPos(i, humanSeat, n);
        return (
          <div key={`bet${i}`} className="bet" style={{ left: `${pos.x}%`, top: `${pos.y}%` }}>
            <span className="chip" aria-hidden />{fmt(p.bet)}
          </div>
        );
      })}

      {/* Flying chips */}
      {[...flies, ...winFlies].map((f) => (
        <div key={f.id} className="fly-chip"
          style={{ left: `${f.from.x}%`, top: `${f.from.y}%`, '--tx': `${f.to.x - f.from.x}cqw`, '--ty': `${(f.to.y - f.from.y) * 1.25}cqw` } as CSSProperties}>
          <span className="chip" />
        </div>
      ))}

      {/* Dealer button */}
      {s.dealer >= 0 && (() => {
        const a = seatAngle(s.dealer, humanSeat, n) + 0.28;
        const { x, y } = s.dealer === humanSeat
          ? { x: 76, y: 88 }
          : { x: 50 + RX * 0.78 * Math.cos(a), y: CY + RY * 0.78 * Math.sin(a) };
        return <div className="dealer-btn" style={{ left: `${x}%`, top: `${y}%` }} title="Dealer">D</div>;
      })()}

      {/* Seats */}
      {s.players.map((p, i) => {
        const pos = seatPos(i, humanSeat, n);
        const isHuman = i === humanSeat;
        const acting = s.toAct === i && !s.handOver;
        const showCards = isHuman || (showResult && s.result?.showdown && s.result.hands[i] !== undefined);
        const posName = s.positions[i];
        const hv = showResult ? s.result?.hands[i] : undefined;
        return (
          <div key={p.id}
            className={['seat', isHuman ? 'hero' : '', acting ? 'acting' : '', p.folded ? 'folded' : '', p.out ? 'out' : '', winners.has(i) ? 'winner' : ''].join(' ')}
            style={{ left: `${pos.x}%`, top: `${isHuman ? 86 : pos.y}%` }}>
            {!p.out && p.hole.length > 0 && !(p.folded && !isHuman) && (
              <div className={`hole ${isHuman ? 'hole-hero' : ''}`}>
                {p.hole.map((c, k) => (
                  <PlayingCard key={`${s.handNumber}-${k}`} card={c} size={isHuman ? (n >= 8 ? 'md' : 'lg') : 'xs'}
                    faceDown={!showCards}
                    dealDelay={k * dealt + dealOrder(i)}
                    flip={!isHuman && showCards}
                    win={winCards.has(c)} dim={isHuman && p.folded} />
                ))}
              </div>
            )}
            <div className="seat-box">
              <div className="avatar" aria-hidden>{isHuman ? '🙂' : p.bot?.avatar ?? '🤖'}</div>
              <div className="seat-info">
                <div className="seat-name">{name(i)}</div>
                <div className="seat-stack">{p.out ? t('out') : fmt(p.stack)}</div>
              </div>
              {posName && !p.out && (
                <button className={`pos-badge ${i === s.sb ? 'sb' : i === s.bb ? 'bb' : ''}`} onClick={() => onSeatInfo?.(i)} aria-label={posName}>
                  {posName}
                </button>
              )}
            </div>
            {acting && !isHuman && <div className="thinking">{t('thinking')}</div>}
            {!acting && p.allIn && !p.folded && !s.handOver && <div className="tag allin">{t('allinTag')}</div>}
            {!acting && p.lastAction && !p.allIn && !s.handOver && (
              <div className={`tag act-${p.lastAction}`}>{t(`action_${p.lastAction}`)}</div>
            )}
            {hv && <div className="tag hand-tag">{tr.describeHand(hv)}</div>}
          </div>
        );
      })}
    </div>
  );
}
