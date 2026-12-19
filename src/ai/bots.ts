// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * AI opponents.
 *
 * Each bot = a difficulty (how well it thinks) + a style (its personality).
 *  - Beginner bots look mostly at their own cards: loose, passive, call a lot,
 *    almost never bluff. Easy to read.
 *  - Intermediate bots play reasonable starting hands by position, bet for
 *    value, and bluff now and then.
 *  - Advanced bots are tight-aggressive: they compare equity to pot odds,
 *    semi-bluff draws, vary bet sizes and use push/fold when short-stacked.
 *
 * Every decision comes with an `ActionReason` (translation key + variables)
 * so the UI can explain "Why did the bot do that?" after the hand.
 */

import type { ActionReason, GameState, PlayerAction, Rng, SeatConfig } from '../engine';
import { analyze, clampRaise, potFractionTo, type Analysis } from './analysis';

export type Difficulty = 'beginner' | 'intermediate' | 'advanced';
export type StyleId = 'tight' | 'loose' | 'aggressive' | 'passive' | 'balanced';

export interface BotStyle {
  id: StyleId;
  /** Shifts preflop thresholds (positive = plays fewer hands). */
  tightness: number;
  /** 0..1: how often it bets/raises instead of checking/calling. */
  aggression: number;
  /** 0..1: bluff frequency multiplier. */
  bluff: number;
  /** 0..1: tendency to call when it should fold. */
  stickiness: number;
}

export const STYLES: Record<StyleId, BotStyle> = {
  tight: { id: 'tight', tightness: 1.5, aggression: 0.5, bluff: 0.5, stickiness: 0.2 },
  loose: { id: 'loose', tightness: -1.5, aggression: 0.45, bluff: 0.8, stickiness: 0.6 },
  aggressive: { id: 'aggressive', tightness: 0, aggression: 0.85, bluff: 1.3, stickiness: 0.3 },
  passive: { id: 'passive', tightness: 0.5, aggression: 0.2, bluff: 0.3, stickiness: 0.5 },
  balanced: { id: 'balanced', tightness: 0, aggression: 0.55, bluff: 1, stickiness: 0.35 },
};

/** The bot roster: distinct names, avatars and styles. Names are translated in i18n. */
export const ROSTER: { id: string; avatar: string; style: StyleId }[] = [
  { id: 'rocky', avatar: '🪨', style: 'tight' },
  { id: 'lulu', avatar: '🍀', style: 'loose' },
  { id: 'max', avatar: '🦈', style: 'aggressive' },
  { id: 'rose', avatar: '🌹', style: 'passive' },
  { id: 'otto', avatar: '🦉', style: 'balanced' },
  { id: 'bella', avatar: '🐱', style: 'loose' },
  { id: 'duke', avatar: '🎩', style: 'tight' },
  { id: 'zara', avatar: '🔥', style: 'aggressive' },
  { id: 'milo', avatar: '🐢', style: 'passive' },
];

export function makeBotSeats(count: number, rng: Rng): SeatConfig[] {
  const pool = [...ROSTER];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count).map((b) => ({
    id: b.id, name: b.id, isHuman: false, bot: { style: b.style, avatar: b.avatar },
  }));
}

export interface BotDecision {
  action: PlayerAction;
  reason: ActionReason;
}

export interface BotOptions {
  difficulty: Difficulty;
  /** Monte Carlo iterations (lower = faster; tests use small numbers). */
  iterations?: number;
}

const pct = (x: number) => Math.round(x * 100);

/** Main entry point: decide an action for the player to act. */
export function decideBot(s: GameState, rng: Rng, opts: BotOptions): BotDecision {
  const seat = s.toAct;
  const style = STYLES[(s.players[seat].bot?.style as StyleId) ?? 'balanced'] ?? STYLES.balanced;
  const iters = opts.iterations ?? (opts.difficulty === 'advanced' ? 300 : opts.difficulty === 'intermediate' ? 200 : 120);
  const a = analyze(s, seat, rng, iters);
  const d = s.street === 'preflop'
    ? preflop(s, a, style, opts.difficulty, rng)
    : postflop(s, a, style, opts.difficulty, rng);
  return sanitize(d, a);
}

/** Make sure a decision is legal (e.g. turn "fold" into "check" when free). */
function sanitize(d: BotDecision, a: Analysis): BotDecision {
  const l = a.legal;
  const act = d.action;
  if (act.type === 'fold' && l.canCheck) return { action: { type: 'check' }, reason: d.reason };
  if (act.type === 'check' && !l.canCheck) return { action: l.canFold ? { type: 'fold' } : { type: 'call' }, reason: d.reason };
  if (act.type === 'call' && !l.canCall) return { action: { type: 'check' }, reason: d.reason };
  if (act.type === 'raise') {
    if (!l.canRaise) return { action: l.canCall ? { type: 'call' } : { type: 'check' }, reason: d.reason };
    return { action: { type: 'raise', to: clampRaise(l, act.to) }, reason: d.reason };
  }
  return d;
}

const R = (key: string, vars?: ActionReason['vars']): ActionReason => ({ key, vars });

// ---------------------------------------------------------------------------
// Preflop
// ---------------------------------------------------------------------------

function preflop(s: GameState, a: Analysis, st: BotStyle, diff: Difficulty, rng: Rng): BotDecision {
  const bb = a.bb;
  const chen = a.chen + (rng() - 0.5) * 1.5; // a little natural variation
  const t = st.tightness;

  // Push/fold when short (intermediate & advanced).
  if (diff !== 'beginner' && a.stackBB <= 10) {
    const need = a.facingRaise ? 9 : a.posGroup === 'late' || a.posGroup === 'blinds' ? 6 : 8;
    if (chen >= need + t * 0.5) return { action: { type: 'raise', to: a.legal.maxRaiseTo }, reason: R('bot.shortShove', { bb: Math.round(a.stackBB) }) };
    return { action: { type: 'fold' }, reason: R('bot.shortFold', { bb: Math.round(a.stackBB) }) };
  }

  // Thresholds by difficulty and position.
  let play: number, raise: number;
  if (diff === 'beginner') {
    play = 4 + t; raise = 11;
  } else {
    const byPos = { early: 9, middle: 8, late: 6, blinds: 7 }[a.posGroup];
    play = byPos + t;
    raise = byPos + 2 + t * 0.5 - st.aggression;
  }

  const open = !a.facingRaise;
  const raiseSize = open
    ? bb * (diff === 'advanced' ? 2.75 + rng() * 0.5 : 3) + a.limpers * bb
    : s.currentBet * 3;

  if (open) {
    if (chen >= raise && rng() < 0.5 + st.aggression * 0.6) {
      return { action: { type: 'raise', to: raiseSize }, reason: R(chen >= 12 ? 'bot.premiumRaise' : 'bot.openRaise', { hand: a.code }) };
    }
    if (chen >= play) {
      // Late-position steal for aggressive thinkers.
      if (diff !== 'beginner' && a.posGroup === 'late' && a.limpers === 0 && rng() < st.aggression) {
        return { action: { type: 'raise', to: raiseSize }, reason: R('bot.steal', { pos: a.position }) };
      }
      if (a.legal.canCheck) return { action: { type: 'check' }, reason: R('bot.freeCheck') };
      return { action: { type: 'call' }, reason: R('bot.limp', { hand: a.code }) };
    }
    if (a.legal.canCheck) return { action: { type: 'check' }, reason: R('bot.freeCheck') };
    return { action: { type: 'fold' }, reason: R('bot.weakFold', { hand: a.code, pos: a.position }) };
  }

  // Facing a raise.
  const raiseBB = s.currentBet / bb;
  const callNeed = diff === 'beginner'
    ? play + 1 - st.stickiness * 2
    : play + 1.5 + Math.min(4, raiseBB / 4) - st.stickiness;
  const reraiseNeed = diff === 'beginner' ? 14 : 11.5 + t * 0.5 - st.aggression * 0.5;

  if (chen >= reraiseNeed && rng() < 0.4 + st.aggression * 0.6) {
    return { action: { type: 'raise', to: raiseSize }, reason: R('bot.threeBet', { hand: a.code }) };
  }
  // Advanced bots sometimes 3-bet bluff with suited aces in position.
  if (diff === 'advanced' && /^A[2-5]s$/.test(a.code) && a.posGroup === 'late' && rng() < 0.1 * st.bluff) {
    return { action: { type: 'raise', to: raiseSize }, reason: R('bot.threeBetBluff', { hand: a.code }) };
  }
  // Small pairs: call to "set mine" when the price is small.
  const pair = a.code.length === 2;
  if (pair && diff !== 'beginner' && a.toCall <= (s.players[a.seat].stack) * 0.08) {
    return { action: { type: 'call' }, reason: R('bot.setMine', { hand: a.code }) };
  }
  if (chen >= callNeed) return { action: { type: 'call' }, reason: R('bot.callRaise', { hand: a.code }) };
  return { action: { type: 'fold' }, reason: R('bot.foldToRaise', { hand: a.code }) };
}

// ---------------------------------------------------------------------------
// Postflop
// ---------------------------------------------------------------------------

function postflop(s: GameState, a: Analysis, st: BotStyle, diff: Difficulty, rng: Rng): BotDecision {
  const cat = a.hand?.category ?? 0;
  const draws = a.outs && a.outs.outs >= 8;
  // Beginner bots over-rate their hands; better bots discount equity when facing a bet
  // (bettors usually hold something).
  let eq = a.equity;
  if (diff === 'beginner') eq = Math.min(1, eq + 0.08 + (cat >= 1 ? 0.1 : 0));
  else if (a.toCall > 0) eq = eq * (diff === 'advanced' ? 0.88 : 0.92);
  const vars = { eq: pct(eq), po: pct(a.potOdds) };

  const sizing = (base: number) =>
    diff === 'advanced' ? base + (rng() - 0.5) * 0.15 : diff === 'intermediate' ? base : 0.5;
  const betTo = (f: number) => potFractionTo(s, a.seat, sizing(f));

  const valueLine = diff === 'beginner' ? 0.7 : 0.62 - st.aggression * 0.06;
  const strongLine = diff === 'beginner' ? 0.85 : 0.78;

  if (a.legal.canCheck) {
    // Nobody has bet.
    if (eq >= strongLine && diff === 'advanced' && rng() < 0.2) {
      return { action: { type: 'check' }, reason: R('bot.slowplay', vars) };
    }
    if (eq >= valueLine && rng() < 0.45 + st.aggression * 0.5) {
      return { action: { type: 'raise', to: betTo(eq >= strongLine ? 0.75 : 0.6) }, reason: R('bot.valueBet', vars) };
    }
    if (draws && diff !== 'beginner' && s.street !== 'river' && rng() < st.aggression * 0.5) {
      return { action: { type: 'raise', to: betTo(0.55) }, reason: R('bot.semiBluff', { outs: a.outs!.outs }) };
    }
    const bluffChance = (diff === 'beginner' ? 0.03 : diff === 'intermediate' ? 0.1 : 0.12) * st.bluff / Math.max(1, a.opponents);
    if (eq < 0.35 && rng() < bluffChance) {
      return { action: { type: 'raise', to: betTo(0.5) }, reason: R('bot.bluff', vars) };
    }
    return { action: { type: 'check' }, reason: R(eq >= 0.45 ? 'bot.checkMedium' : 'bot.checkWeak', vars) };
  }

  // Facing a bet.
  if (eq >= strongLine && a.legal.canRaise && rng() < 0.4 + st.aggression * 0.5) {
    const to = a.spr < 1.5 ? a.legal.maxRaiseTo : s.currentBet * (2.5 + (diff === 'advanced' ? rng() : 0.3));
    return { action: { type: 'raise', to }, reason: R('bot.raiseValue', vars) };
  }
  if (diff === 'advanced' && draws && s.street === 'flop' && a.legal.canRaise && rng() < 0.2 * st.bluff) {
    return { action: { type: 'raise', to: s.currentBet * 2.7 }, reason: R('bot.semiBluffRaise', { outs: a.outs!.outs }) };
  }

  if (diff === 'beginner') {
    // Calls with any pair or any draw; ignores pot odds mostly.
    if (cat >= 1 || (a.outs && a.outs.outs >= 4) || eq > a.potOdds || rng() < st.stickiness * 0.3) {
      return { action: { type: 'call' }, reason: R('bot.callStation', vars) };
    }
    return { action: { type: 'fold' }, reason: R('bot.foldWeak', vars) };
  }

  const margin = diff === 'advanced' ? 0.02 : 0.05;
  if (eq >= a.potOdds + margin) return { action: { type: 'call' }, reason: R('bot.callOdds', vars) };
  // Drawing hands: count on implied odds a bit when the bet is small.
  if (draws && s.street !== 'river' && a.betFraction <= 0.5 && diff === 'advanced') {
    return { action: { type: 'call' }, reason: R('bot.callImplied', { outs: a.outs!.outs }) };
  }
  if (rng() < st.stickiness * 0.15) return { action: { type: 'call' }, reason: R('bot.hero', vars) };
  return { action: { type: 'fold' }, reason: R('bot.foldOdds', vars) };
}

/** A short, natural thinking delay in ms (before animation-speed scaling). */
export function thinkingDelay(rng: Rng, decision: BotDecision): number {
  const base = 550 + rng() * 650;
  return decision.action.type === 'raise' ? base + 250 : base;
}
