// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * Collapsible learning panel above the action buttons:
 *  - your current hand in words (or the preflop strength label)
 *  - outs and chance to improve (flop / turn)
 *  - pot odds when facing a bet
 *  - the coach's hint, when requested
 */
import { useMemo, useState } from 'react';
import { countOuts, evaluate, potSize, preflopClass, legalActions, potOdds, type GameState } from '../../engine';
import type { Hint } from '../../coach/hints';
import { useApp } from '../../state';
import { fmt } from './common';

interface Props {
  state: GameState;
  seat: number;
  hint: Hint | null;
  showStrength: boolean;
}

export function CoachPanel({ state: s, seat, hint, showStrength }: Props) {
  const { t, tr } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  const p = s.players[seat];

  const info = useMemo(() => {
    if (p.hole.length < 2 || p.out) return null;
    if (s.board.length === 0) return { pre: preflopClass(p.hole) };
    const hv = evaluate([...p.hole, ...s.board]);
    const boardHv = s.board.length === 5 ? evaluate(s.board) : null;
    const outs = s.board.length <= 4 ? countOuts(p.hole, s.board) : null;
    return { hv, boardPlays: boardHv !== null && boardHv.value === hv.value, outs };
  }, [p.hole, p.out, s.board]);

  const legal = s.toAct === seat ? legalActions(s, seat) : null;
  const facing = legal && legal.callAmount > 0 ? legal.callAmount : 0;
  const pot = potSize(s);

  if (!showStrength && !hint) return null;
  if (!info && !hint) return null;

  const hintLabel = hint
    ? hint.action === 'raise'
      ? legalActions(s, seat).isBet ? `${t('bet')} ${fmt(hint.to ?? 0)}` : t('raiseTo', { n: fmt(hint.to ?? 0) })
      : hint.action === 'call' ? `${t('call')} ${fmt(legal?.callAmount ?? 0)}` : t(hint.action)
    : '';

  return (
    <section className={`coach ${collapsed ? 'collapsed' : ''}`}>
      <button className="coach-toggle" onClick={() => setCollapsed((c) => !c)} aria-expanded={!collapsed}>
        {showStrength && info ? (
          <>
            <span>{info.pre ? t('preflopStrength') : t('strength')}:</span>
            <b className={info.pre ? `pf pf-${info.pre}` : ''}>
              {info.pre ? t(`pf_${info.pre}`) : info.hv ? tr.describeHand(info.hv) : ''}
            </b>
            {info.boardPlays && <small> {t('boardPlays')}</small>}
          </>
        ) : (
          <span>💡 {t('coachSuggests')}</span>
        )}
        <span className="chev" aria-hidden>{collapsed ? '▴' : '▾'}</span>
      </button>
      {!collapsed && (
        <div className="coach-body">
          {showStrength && info?.outs && info.outs.outs > 0 && (
            <div className="coach-line">
              🎯 {t(s.board.length === 3 ? 'outsLine' : 'outsLineTurn', { outs: info.outs.outs, chance: Math.round(info.outs.chance * 100) })}
            </div>
          )}
          {showStrength && facing > 0 && (
            <div className="coach-line">⚖️ {t('potOddsLine', { call: fmt(facing), pot: fmt(pot), po: Math.round(potOdds(facing, pot) * 100) })}</div>
          )}
          {hint && (
            <div className="hint-box">
              <div className="hint-head">💡 {t('coachSuggests')}: <b dir="auto" className={`hint-act act-${hint.action}`}>{hintLabel}</b></div>
              <ul>{hint.reasons.map((r, i) => <li key={i}>{t(r.key, r.vars)}</li>)}</ul>
              {s.board.length > 0 && <div className="coach-line small">{t('winChance', { eq: Math.round(hint.equity * 100) })}</div>}
              <div className="hint-note">{t('suggestionNote')}</div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
