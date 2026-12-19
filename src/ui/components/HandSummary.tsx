// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * Post-hand summary: who won what, the showdown, feedback on each of the
 * player's decisions, and the optional "Why did the bot do that?" reveal.
 */
import { useState } from 'react';
import type { GameState } from '../../engine';
import type { DecisionReview } from '../../coach/hints';
import { useApp } from '../../state';
import { CardRow, fmt } from './common';

interface Props {
  state: GameState;
  humanSeat: number;
  decisions: DecisionReview[];
  onNext: () => void;
  nextLabel: string;
}

const RATING_ICON = { good: '✅', okay: '🟡', mistake: '❌' } as const;

export function HandSummary({ state: s, humanSeat, decisions, onNext, nextLabel }: Props) {
  const { t, tr, settings } = useApp();
  const [showWhy, setShowWhy] = useState(false);
  const r = s.result;
  if (!r) return null;
  const name = (i: number) => (s.players[i].isHuman ? t('you') : tr.botNames[s.players[i].name] ?? s.players[i].name);
  const net = r.net[humanSeat];
  const actionText = (kind: string, amount?: number) =>
    `${t(`action_${kind}`)}${amount ? ` ${fmt(amount)}` : ''}`;

  const botActions = s.log.filter((e) => e.t === 'action' && !s.players[e.p].isHuman);

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true">
      <div className="sheet">
        <h2>{t('summaryTitle', { n: s.handNumber })}</h2>
        <div className={`net ${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}`}>
          {net > 0 ? t('youWon', { n: fmt(net) }) : net < 0 ? t('youLost', { n: fmt(-net) }) : t('youEven')}
        </div>

        {s.board.length > 0 && <div className="summary-board"><CardRow cards={s.board} size="sm" /></div>}

        <ul className="pots">
          {r.pots.map((pot, k) => (
            <li key={k}>
              {r.pots.length > 1 && <span className="pot-label">{k === 0 ? t('mainPot') : t('sidePot', { n: k })}: </span>}
              {pot.winners.map((w) =>
                r.showdown
                  ? t('wonWith', { name: name(w), amount: fmt(pot.shares[w]), hand: tr.describeHand(r.hands[w]) })
                  : t('wonNoShowdown', { name: name(w), amount: fmt(pot.shares[w]) }),
              ).join(' · ')}
            </li>
          ))}
        </ul>

        {r.showdown && (
          <>
            <h3>{t('showdownHands')}</h3>
            <ul className="showdown-list">
              {Object.keys(r.hands).map(Number).map((i) => (
                <li key={i} className={r.pots.some((p) => p.winners.includes(i)) ? 'won' : ''}>
                  <span className="sd-name">{name(i)}</span>
                  <CardRow cards={s.players[i].hole} size="xs" />
                  <span className="sd-hand">{tr.describeHand(r.hands[i])}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        <h3>{t('yourDecisions')}</h3>
        {decisions.length === 0 ? (
          <p className="muted">{t('noDecisions')}</p>
        ) : (
          <ul className="decisions">
            {decisions.map((d, i) => (
              <li key={i} className={`rating-${d.rating}`}>
                <div className="dec-head">
                  <span className="street-chip">{t(`street_${d.street}`)}</span>
                  <b>{actionText(d.action, d.amount)}</b>
                  <span className={`rating rating-${d.rating}`}>{RATING_ICON[d.rating]} {t(`rating_${d.rating}`)}</span>
                </div>
                <p>{t(d.explain.key, d.explain.vars)}</p>
                {d.rating !== 'good' && (
                  <p className="better">{t('better', { action: d.hint.action === 'raise' ? (d.hint.to ? t('raiseTo', { n: fmt(d.hint.to) }) : t('raise')) : t(d.hint.action) })}</p>
                )}
              </li>
            ))}
          </ul>
        )}

        {settings.botWhy && botActions.length > 0 && (
          <>
            <button className="btn ghost wide" onClick={() => setShowWhy((v) => !v)}>
              🤖 {showWhy ? t('hideWhy') : t('whyBots')}
            </button>
            {showWhy && (
              <ul className="why-list">
                {s.players.map((p, i) => {
                  if (p.isHuman || p.out) return null;
                  const acts = botActions.filter((e) => e.t === 'action' && e.p === i);
                  if (!acts.length) return null;
                  return (
                    <li key={i}>
                      <div className="why-head">
                        <span>{p.bot?.avatar} <b>{name(i)}</b></span>
                        <CardRow cards={p.hole} size="xs" />
                      </div>
                      <ul>
                        {acts.map((e, k) => e.t === 'action' && (
                          <li key={k}>
                            <span className="street-chip">{t(`street_${e.street}`)}</span>{' '}
                            <b>{actionText(e.kind, e.kind === 'fold' || e.kind === 'check' ? undefined : e.to)}</b>
                            {e.reason && <> — {t(e.reason.key, e.reason.vars)}</>}
                          </li>
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}

        <button className="btn primary wide sticky-next" onClick={onNext}>{nextLabel}</button>
      </div>
    </div>
  );
}
