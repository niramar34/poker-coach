// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * The coach: suggests an action with plain-language reasons, and grades the
 * player's decisions after the fact.
 *
 * The advice deliberately follows simple, beginner-friendly rules
 * (tight-aggressive preflop by position, equity vs. pot odds postflop)
 * rather than solver-perfect play, so the reasons are easy to understand.
 */

import type { ActionReason, GameState, PlayerAction, Rng } from '../engine';
import { HandCategory } from '../engine';
import { analyze, clampRaise, potFractionTo, type Analysis } from '../ai/analysis';

export type HintAction = 'fold' | 'check' | 'call' | 'raise';

export interface Hint {
  action: HintAction;
  /** Suggested raise-to amount when action = 'raise'. */
  to?: number;
  reasons: ActionReason[];
  equity: number;
  potOdds: number;
}

const pct = (x: number) => Math.round(x * 100);
const R = (key: string, vars?: ActionReason['vars']): ActionReason => ({ key, vars });

export function getHint(s: GameState, seat: number, rng: Rng, iterations = 700): Hint {
  const a = analyze(s, seat, rng, iterations);
  const h = s.street === 'preflop' ? preflopHint(s, a) : postflopHint(s, a);
  // Make the suggestion legal.
  if (h.action === 'raise' && !a.legal.canRaise) h.action = a.legal.canCall ? 'call' : 'check';
  if (h.action === 'fold' && a.legal.canCheck) h.action = 'check';
  if (h.action === 'call' && !a.legal.canCall) h.action = 'check';
  if (h.action === 'check' && !a.legal.canCheck) h.action = 'fold';
  if (h.action === 'raise') h.to = clampRaise(a.legal, h.to ?? a.legal.minRaiseTo);
  return h;
}

function make(a: Analysis, action: HintAction, reasons: ActionReason[], to?: number): Hint {
  return { action, to, reasons, equity: a.equity, potOdds: a.potOdds };
}

function preflopHint(s: GameState, a: Analysis): Hint {
  const bb = a.bb;
  const posR = R(`hint.pos.${a.posGroup}`, { pos: a.position });
  const cls = R(`hint.class.${a.pfClass}`, { hand: a.code });
  const openTo = bb * 3 + a.limpers * bb;
  const threeBetTo = s.currentBet * 3;
  const pair = a.code.length === 2;

  // Short stack: push or fold.
  if (a.stackBB <= 10) {
    const shove = a.pfClass !== 'weak' || (a.posGroup === 'late' && a.chen >= 6);
    return shove
      ? make(a, 'raise', [R('hint.short', { bb: Math.round(a.stackBB) }), cls], a.legal.maxRaiseTo)
      : make(a, a.legal.canCheck ? 'check' : 'fold', [R('hint.shortFold', { bb: Math.round(a.stackBB) }), cls]);
  }

  if (!a.facingRaise) {
    switch (a.pfClass) {
      case 'premium':
      case 'strong':
        return make(a, 'raise', [cls, R('hint.raiseForValue')], openTo);
      case 'playable':
        if (a.posGroup === 'late') return make(a, 'raise', [cls, posR, R('hint.lateOpen')], openTo);
        if (a.posGroup === 'middle' && (pair || a.chen >= 8)) return make(a, 'raise', [cls, posR], openTo);
        if (a.posGroup === 'blinds') {
          if (a.legal.canCheck) return make(a, 'check', [cls, R('hint.freeFlop')]);
          return make(a, 'call', [cls, R('hint.sbComplete')]);
        }
        return make(a, 'fold', [cls, posR, R('hint.earlyCareful')]);
      default:
        if (a.legal.canCheck) return make(a, 'check', [cls, R('hint.freeFlop')]);
        return make(a, 'fold', [cls, R('hint.foldWeak')]);
    }
  }

  // Facing a raise.
  const raiseBB = s.currentBet / bb;
  const cheap = a.toCall <= bb * 3;
  const priceVsStack = a.toCall / Math.max(1, a.stackBB * bb);
  switch (a.pfClass) {
    case 'premium':
      if (a.code === 'AA' || a.code === 'KK' || a.code === 'QQ' || a.code === 'AKs' || priceVsStack < 0.25)
        return make(a, 'raise', [cls, R('hint.threeBet')], threeBetTo);
      return make(a, 'call', [cls]);
    case 'strong':
      if (raiseBB > 12) return make(a, 'fold', [cls, R('hint.bigRaise', { bb: Math.round(raiseBB) })]);
      return make(a, 'call', [cls, R('hint.callRaise')]);
    case 'playable':
      if (pair && priceVsStack <= 0.07) return make(a, 'call', [cls, R('hint.setMine')]);
      if (cheap && (a.posGroup === 'late' || a.position === 'BB')) return make(a, 'call', [cls, posR, R('hint.cheapCall')]);
      return make(a, 'fold', [cls, R('hint.foldToRaise')]);
    default:
      return make(a, 'fold', [cls, R('hint.foldToRaise')]);
  }
}

function postflopHint(s: GameState, a: Analysis): Hint {
  // Equity vs. random hands is too optimistic when someone bets into us.
  const eq = a.toCall > 0 ? a.equity * 0.9 : a.equity;
  const vars = { eq: pct(eq), po: pct(a.potOdds) };
  const outs = a.outs?.outs ?? 0;
  const drawR = outs >= 4 && s.street !== 'river'
    ? [R('hint.outs', { outs, chance: pct(a.outs!.chance) })]
    : [];
  const cat = a.hand?.category ?? HandCategory.HighCard;

  if (a.legal.canCheck) {
    if (eq >= 0.62 || (cat >= HandCategory.TwoPair && eq >= 0.5)) {
      return make(a, 'raise', [R('hint.valueBet', vars)], potFractionTo(s, a.seat, 0.66));
    }
    if (outs >= 8 && s.street !== 'river' && a.opponents <= 2) {
      return make(a, 'raise', [R('hint.semiBluff', { outs }), ...drawR], potFractionTo(s, a.seat, 0.5));
    }
    return make(a, 'check', [R(eq >= 0.45 ? 'hint.checkMedium' : 'hint.checkWeak', vars), ...drawR]);
  }

  // Facing a bet.
  if (eq >= 0.72) {
    return make(a, 'raise', [R('hint.raiseStrong', vars)], s.currentBet * 3);
  }
  if (eq >= a.potOdds + 0.04) {
    return make(a, 'call', [R('hint.callOdds', vars), ...drawR]);
  }
  return make(a, 'fold', [R('hint.foldOdds', vars), ...drawR]);
}

// ---------------------------------------------------------------------------
// Decision review (post-hand feedback)
// ---------------------------------------------------------------------------

export type Rating = 'good' | 'okay' | 'mistake';
export type MistakeTag = 'callTooMuch' | 'foldTooMuch' | 'tooPassive' | 'tooLoose' | 'overBluff';

export interface DecisionReview {
  street: GameState['street'];
  /** What the player did. */
  action: HintAction;
  amount?: number;
  /** What the coach would have done. */
  hint: Hint;
  rating: Rating;
  /** Explanation translation key + vars. */
  explain: ActionReason;
  tag?: MistakeTag;
}

const family = (a: PlayerAction): HintAction => (a.type === 'raise' ? 'raise' : a.type);

/**
 * Grade a decision. Call this with the state BEFORE the action was applied.
 */
export function reviewDecision(s: GameState, seat: number, action: PlayerAction, rng: Rng): DecisionReview {
  const hint = getHint(s, seat, rng);
  const did = family(action);
  const eq = hint.equity;
  const vars = { eq: pct(eq), po: pct(hint.potOdds), better: hint.action };
  const base = { street: s.street, action: did, amount: action.type === 'raise' ? action.to : undefined, hint };

  if (did === hint.action) return { ...base, rating: 'good', explain: { key: `review.good.${did}`, vars } };

  const pre = s.street === 'preflop';
  // Folding when the coach would continue.
  if (did === 'fold') {
    const clear = pre ? hint.action === 'raise' && (hint.reasons[0]?.key.includes('premium') || hint.reasons[0]?.key.includes('strong'))
      : eq >= hint.potOdds + 0.12;
    return clear
      ? { ...base, rating: 'mistake', explain: { key: pre ? 'review.foldStrongPre' : 'review.foldGoodOdds', vars }, tag: 'foldTooMuch' }
      : { ...base, rating: 'okay', explain: { key: 'review.foldOkay', vars } };
  }
  // Calling/raising when the coach would fold.
  if (hint.action === 'fold') {
    if (pre) return { ...base, rating: 'mistake', explain: { key: 'review.tooLoose', vars }, tag: 'tooLoose' };
    const bad = eq < hint.potOdds - 0.05;
    if (did === 'raise' && eq < 0.3) return { ...base, rating: bad ? 'mistake' : 'okay', explain: { key: 'review.raiseWeak', vars }, tag: bad ? 'overBluff' : undefined };
    return bad
      ? { ...base, rating: 'mistake', explain: { key: 'review.callBadOdds', vars }, tag: 'callTooMuch' }
      : { ...base, rating: 'okay', explain: { key: 'review.callClose', vars } };
  }
  // Checking a draw instead of semi-bluffing is perfectly fine.
  if (hint.action === 'raise' && did === 'check' && hint.reasons[0]?.key === 'hint.semiBluff') {
    return { ...base, rating: 'good', explain: { key: 'review.checkDraw', vars } };
  }
  // Passive when the coach would bet/raise.
  if (hint.action === 'raise' && (did === 'call' || did === 'check') && (pre || eq >= 0.5)) {
    const big = eq >= 0.75 || (pre && hint.reasons[0]?.key.includes('premium'));
    return { ...base, rating: big ? 'mistake' : 'okay', explain: { key: 'review.passive', vars }, tag: big ? 'tooPassive' : undefined };
  }
  // Raising when the coach would check/call.
  if (did === 'raise') {
    if (eq < 0.3 && s.players.filter((p) => !p.folded && !p.out).length > 3) {
      return { ...base, rating: 'mistake', explain: { key: 'review.bluffMany', vars }, tag: 'overBluff' };
    }
    return { ...base, rating: 'okay', explain: { key: 'review.aggressive', vars } };
  }
  return { ...base, rating: 'okay', explain: { key: 'review.okay', vars } };
}
