// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * Action buttons at the bottom of the table: Fold / Check-Call / Bet-Raise,
 * with a bet-sizing panel (slider + Min, ½ pot, ¾ pot, Pot, All-in).
 */
import { useEffect, useState } from 'react';
import type { GameState, LegalActions, PlayerAction } from '../../engine';
import { potFractionTo } from '../../ai/analysis';
import { useApp } from '../../state';
import { fmt } from './common';

interface Props {
  state: GameState;
  seat: number;
  legal: LegalActions;
  onAction: (a: PlayerAction) => void;
  onHint?: () => void;
  hintOpen?: boolean;
  /** Pre-fill the raise amount (e.g. from the coach's suggestion). */
  suggestedTo?: number;
}

export function ActionBar({ state: s, seat, legal, onAction, onHint, hintOpen, suggestedTo }: Props) {
  const { t } = useApp();
  const [sizing, setSizing] = useState(false);
  const [amount, setAmount] = useState(legal.minRaiseTo);
  const bb = s.blinds.bb;
  const p = s.players[seat];

  useEffect(() => { setSizing(false); setAmount(legal.minRaiseTo); }, [s.toAct, s.street, s.handNumber, legal.minRaiseTo]);

  const clamp = (x: number) => Math.max(legal.minRaiseTo, Math.min(legal.maxRaiseTo, Math.round(x)));
  const quick: { label: string; to: number }[] = [
    { label: t('minBtn'), to: legal.minRaiseTo },
    { label: t('halfPot'), to: clamp(potFractionTo(s, seat, 0.5)) },
    { label: t('threeQuarterPot'), to: clamp(potFractionTo(s, seat, 0.75)) },
    { label: t('potBtn'), to: clamp(potFractionTo(s, seat, 1)) },
    { label: t('allin'), to: legal.maxRaiseTo },
  ];
  const raiseWord = legal.isBet ? t('bet') : t('raise');
  const isAllIn = amount >= legal.maxRaiseTo;
  const callIsAllIn = legal.canCall && legal.callAmount >= p.stack;

  if (sizing) {
    const step = Math.max(1, Math.round(bb / 2));
    return (
      <div className="action-bar sizing">
        <div className="quick-row">
          {quick.map((q) => (
            <button key={q.label} className={`quick ${amount === q.to ? 'on' : ''}`} onClick={() => setAmount(q.to)}>{q.label}</button>
          ))}
        </div>
        <div className="slider-row" dir="ltr">
          <button className="step" onClick={() => setAmount((a) => clamp(a - bb))} aria-label="-">−</button>
          <input type="range" min={legal.minRaiseTo} max={legal.maxRaiseTo} step={step} value={amount}
            onChange={(e) => setAmount(clamp(Number(e.target.value)))} aria-label={raiseWord} />
          <button className="step" onClick={() => setAmount((a) => clamp(a + bb))} aria-label="+">+</button>
        </div>
        <div className="btn-row">
          <button className="btn ghost" onClick={() => setSizing(false)}>{t('cancel')}</button>
          <button className="btn raise" dir="auto" onClick={() => onAction({ type: 'raise', to: amount })}>
            {isAllIn ? `${t('allin')} ${fmt(amount)}` : legal.isBet ? `${t('betAmount')} ${fmt(amount)}` : t('raiseTo', { n: fmt(amount) })}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="action-bar">
      {onHint && (
        <button className={`hint-btn ${hintOpen ? 'on' : ''}`} onClick={onHint} aria-pressed={hintOpen}>
          💡 {hintOpen ? t('hideHint') : t('hint')}
        </button>
      )}
      <div className="btn-row">
        {legal.canFold && <button className="btn fold" onClick={() => onAction({ type: 'fold' })}>{t('fold')}</button>}
        {legal.canCheck && <button className="btn check" onClick={() => onAction({ type: 'check' })}>{t('check')}</button>}
        {legal.canCall && (
          <button className="btn call" dir="auto" onClick={() => onAction({ type: 'call' })}>
            {callIsAllIn ? t('allin') : t('call')} {fmt(legal.callAmount)}
          </button>
        )}
        {legal.canRaise && (
          <button className="btn raise" dir="auto" onClick={() => { setAmount(suggestedTo ? clamp(suggestedTo) : legal.minRaiseTo); setSizing(true); }}>
            {raiseWord}…
          </button>
        )}
      </div>
    </div>
  );
}
