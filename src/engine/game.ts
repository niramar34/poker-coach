// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * No-Limit Texas Hold'em game engine — pure state machine, no UI.
 *
 * Usage:
 *   let s = createTable(config, seats);
 *   s = startHand(s, rng);
 *   while (!s.handOver) s = applyAction(s, decide(s));
 *   s = startHand(s, rng); ...
 *
 * Every function returns a NEW state object (the input is never mutated), so
 * the UI can keep history, and the whole state is JSON-serialisable.
 *
 * Rules implemented:
 *  - Button moves clockwise to the next player with chips each hand.
 *  - SB = left of button, BB = left of SB. Heads-up: button posts SB and acts
 *    first preflop, last postflop.
 *  - A short stack posts what it has as a blind and is all-in; the bet to call
 *    preflop is still the full big blind.
 *  - Min bet = big blind. Min raise = size of the last full bet/raise.
 *  - An all-in that is less than a full raise does not re-open betting for
 *    players who already acted, unless several short all-ins add up to at
 *    least a full raise since that player last acted.
 *  - Uncalled bets are returned at the end of each betting round.
 *  - Side pots, split pots, odd chips to the first winner left of the button.
 */

import type { Card } from './cards';
import { evaluate, type HandValue } from './evaluator';
import { computePots, splitPot, type Pot } from './pots';
import { assignPositions, type PositionName } from './positions';
import { type Rng, shuffledDeck } from './rng';

export type Street = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';
export type GameMode = 'cash' | 'tournament';

/** What a player asks to do. `raise.to` is the player's TOTAL bet for this street. */
export type PlayerAction =
  | { type: 'fold' }
  | { type: 'check' }
  | { type: 'call' }
  | { type: 'raise'; to: number };

/** What actually happened (for logs and UI labels). */
export type ActionKind = 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'allin';

/** Optional explanation attached to an action (used by bots for "why did it do that?"). */
export interface ActionReason {
  key: string;
  vars?: Record<string, string | number>;
}

export interface BlindLevel {
  sb: number;
  bb: number;
}

export interface TableConfig {
  mode: GameMode;
  /** Cash: the fixed blinds. Tournament: level 0. */
  blinds: BlindLevel;
  startingStack: number;
  /** Tournament: blind schedule and hands per level. */
  blindLevels?: BlindLevel[];
  handsPerLevel?: number;
  /** Cash game: bots that bust are given a new stack automatically. */
  botsRebuy?: boolean;
}

export interface SeatConfig {
  id: string;
  name: string;
  isHuman: boolean;
  /** Free-form data for the AI (style id etc.); the engine ignores it. */
  bot?: { style: string; avatar: string };
}

export interface PlayerState extends SeatConfig {
  stack: number;
  /** Chips put in on the current street. */
  bet: number;
  /** Chips put in during the whole hand. */
  totalBet: number;
  hole: Card[];
  folded: boolean;
  allIn: boolean;
  /** Not dealt in this hand (no chips / eliminated). */
  out: boolean;
  /** Has voluntarily acted on this street (posting a blind doesn't count). */
  hasActed: boolean;
  /** The street bet level this player matched/made when they last acted. */
  actedAt: number;
  lastAction?: ActionKind;
  /** Tournament finishing place once eliminated (1 = winner). */
  place?: number;
  /** Total chips bought in (for cash-game rebuys and chip conservation). */
  buyIns: number;
}

export type LogEvent =
  | { t: 'hand'; hand: number; dealer: number; sb: number; bb: number; blinds: BlindLevel }
  | { t: 'blind'; p: number; kind: 'sb' | 'bb'; amount: number }
  | { t: 'deal'; street: Street; cards: Card[] }
  | {
      t: 'action';
      p: number;
      street: Street;
      kind: ActionKind;
      /** Chips added to the pot by this action. */
      added: number;
      /** The player's street total after the action. */
      to: number;
      /** Pot (all chips in, including this action) after the action. */
      potAfter: number;
      reason?: ActionReason;
    }
  | { t: 'uncalled'; p: number; amount: number }
  | { t: 'win'; p: number; amount: number; pot: number; hand?: HandValue };

export interface PotResult {
  amount: number;
  eligible: number[];
  winners: number[];
  /** Chips each winner received from this pot. */
  shares: Record<number, number>;
}

export interface HandResult {
  /** True when the hand went to a showdown (2+ players left after the river). */
  showdown: boolean;
  pots: PotResult[];
  /** Net chips won (positive) or lost (negative) by each seat in this hand. */
  net: number[];
  /** Hand values of players who reached showdown. */
  hands: Record<number, HandValue>;
  /** Chips each seat put into the pot this hand. */
  contributed: number[];
}

export interface GameState {
  config: TableConfig;
  players: PlayerState[];
  handNumber: number;
  /** Blind level index (tournament). */
  level: number;
  blinds: BlindLevel;
  dealer: number;
  sb: number;
  bb: number;
  street: Street;
  board: Card[];
  deck: Card[];
  /** Highest street bet that must be matched. */
  currentBet: number;
  /** Size of the last full bet/raise on this street (minimum raise increment). */
  minRaise: number;
  /** Index of the player to act, or -1. */
  toAct: number;
  handOver: boolean;
  /** Tournament finished / no more hands possible. */
  gameOver: boolean;
  positions: Record<number, PositionName>;
  log: LogEvent[];
  result?: HandResult;
  /** Stacks at the start of the hand (for summaries). */
  startStacks: number[];
  /** How many players have been eliminated so far (tournament places). */
  eliminatedCount: number;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Total chips in the middle (all contributions this hand). */
export const potSize = (s: GameState): number => s.players.reduce((a, p) => a + p.totalBet, 0);

/** Chips from previous streets only (the "pot" graphic in the centre). */
export const collectedPot = (s: GameState): number => s.players.reduce((a, p) => a + p.totalBet - p.bet, 0);

export const inHand = (p: PlayerState): boolean => !p.out && !p.folded;
export const canAct = (p: PlayerState): boolean => inHand(p) && !p.allIn;

/** Next seat index clockwise from `from` that satisfies `pred` (excluding `from` itself unless it is the only match). */
function nextSeat(s: GameState, from: number, pred: (p: PlayerState) => boolean): number {
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (pred(s.players[i])) return i;
  }
  return -1;
}

/** Blinds for the current hand, taking the tournament schedule into account. */
export function blindsFor(config: TableConfig, handNumber: number): { level: number; blinds: BlindLevel } {
  if (config.mode !== 'tournament' || !config.blindLevels?.length) return { level: 0, blinds: config.blinds };
  const per = Math.max(1, config.handsPerLevel ?? 10);
  const level = Math.min(Math.floor((handNumber - 1) / per), config.blindLevels.length - 1);
  return { level, blinds: config.blindLevels[level] };
}

/** Hands remaining at the current blind level (tournament), counting the current hand. */
export function handsUntilNextLevel(s: GameState): number | null {
  const c = s.config;
  if (c.mode !== 'tournament' || !c.blindLevels?.length) return null;
  if (s.level >= c.blindLevels.length - 1) return null;
  const per = Math.max(1, c.handsPerLevel ?? 10);
  return per - ((s.handNumber - 1) % per);
}

// ---------------------------------------------------------------------------
// Table setup
// ---------------------------------------------------------------------------

export function createTable(config: TableConfig, seats: SeatConfig[]): GameState {
  if (seats.length < 2 || seats.length > 9) throw new Error('A table needs 2-9 players');
  const players: PlayerState[] = seats.map((seat) => ({
    ...seat,
    stack: config.startingStack,
    bet: 0,
    totalBet: 0,
    hole: [],
    folded: false,
    allIn: false,
    out: false,
    hasActed: false,
    actedAt: 0,
    buyIns: config.startingStack,
  }));
  return {
    config,
    players,
    handNumber: 0,
    level: 0,
    blinds: config.blinds,
    dealer: -1,
    sb: -1,
    bb: -1,
    street: 'preflop',
    board: [],
    deck: [],
    currentBet: 0,
    minRaise: config.blinds.bb,
    toAct: -1,
    handOver: true,
    gameOver: false,
    positions: {},
    log: [],
    startStacks: players.map((p) => p.stack),
    eliminatedCount: 0,
  };
}

/** Cash game: give a busted player a fresh starting stack. */
export function rebuy(state: GameState, seat: number): GameState {
  const s = clone(state);
  const p = s.players[seat];
  if (s.config.mode !== 'cash' || p.stack > 0 || !s.handOver) return state;
  p.stack = s.config.startingStack;
  p.buyIns += s.config.startingStack;
  p.out = false;
  s.gameOver = false;
  return s;
}

/** Put chips from a player's stack into their street bet. Returns chips actually moved. */
function commit(p: PlayerState, amount: number): number {
  const a = Math.max(0, Math.min(amount, p.stack));
  p.stack -= a;
  p.bet += a;
  p.totalBet += a;
  if (p.stack === 0) p.allIn = true;
  return a;
}

// ---------------------------------------------------------------------------
// Starting a hand
// ---------------------------------------------------------------------------

export function startHand(state: GameState, rng: Rng): GameState {
  if (!state.handOver) throw new Error('Hand in progress');
  const s = clone(state);
  s.result = undefined;
  s.log = [];

  // Cash game: bots that are broke rebuy so the table never empties.
  if (s.config.mode === 'cash' && s.config.botsRebuy) {
    for (const p of s.players) {
      if (!p.isHuman && p.stack <= 0) {
        p.stack = s.config.startingStack;
        p.buyIns += s.config.startingStack;
      }
    }
  }

  // Reset per-hand state. Players without chips sit out.
  for (const p of s.players) {
    p.out = p.stack <= 0;
    p.bet = 0;
    p.totalBet = 0;
    p.hole = [];
    p.folded = false;
    p.allIn = false;
    p.hasActed = false;
    p.actedAt = 0;
    p.lastAction = undefined;
  }
  const active = s.players.map((p, i) => (p.out ? -1 : i)).filter((i) => i >= 0);
  if (active.length < 2) {
    s.gameOver = true;
    return s;
  }

  s.handNumber += 1;
  const { level, blinds } = blindsFor(s.config, s.handNumber);
  s.level = level;
  s.blinds = blinds;

  // Move the button to the next player with chips (random seat on hand 1).
  if (s.dealer < 0) s.dealer = active[Math.floor(rng() * active.length)];
  else s.dealer = nextSeat(s, s.dealer, (p) => !p.out);

  const headsUp = active.length === 2;
  s.sb = headsUp ? s.dealer : nextSeat(s, s.dealer, (p) => !p.out);
  s.bb = nextSeat(s, s.sb, (p) => !p.out);

  const pos = assignPositions(active, s.sb);
  s.positions = Object.fromEntries(pos);
  s.startStacks = s.players.map((p) => p.stack);

  s.log.push({ t: 'hand', hand: s.handNumber, dealer: s.dealer, sb: s.sb, bb: s.bb, blinds });

  // Post blinds (a short stack posts what it has and is all-in).
  const sbAmt = commit(s.players[s.sb], blinds.sb);
  s.log.push({ t: 'blind', p: s.sb, kind: 'sb', amount: sbAmt });
  const bbAmt = commit(s.players[s.bb], blinds.bb);
  s.log.push({ t: 'blind', p: s.bb, kind: 'bb', amount: bbAmt });

  s.street = 'preflop';
  s.board = [];
  s.currentBet = blinds.bb;
  s.minRaise = blinds.bb;

  // Shuffle and deal two cards to each player, one at a time, starting left of the button.
  s.deck = shuffledDeck(rng);
  const dealOrder: number[] = [];
  let seat = s.dealer;
  for (let k = 0; k < active.length; k++) {
    seat = nextSeat(s, seat, (p) => !p.out);
    dealOrder.push(seat);
  }
  for (let round = 0; round < 2; round++) {
    for (const i of dealOrder) s.players[i].hole.push(s.deck.pop()!);
  }

  s.handOver = false;
  s.gameOver = false;
  // First to act preflop: left of the big blind (heads-up: the button/SB).
  s.toAct = -1;
  return advance(s, s.bb);
}

// ---------------------------------------------------------------------------
// Legal actions
// ---------------------------------------------------------------------------

export interface LegalActions {
  canFold: boolean;
  canCheck: boolean;
  canCall: boolean;
  /** Chips needed to call (capped at the player's stack). */
  callAmount: number;
  canRaise: boolean;
  /** Minimum legal raise-to (street total). If the player can't afford it, equals maxRaiseTo (all-in). */
  minRaiseTo: number;
  /** Maximum raise-to (all-in). */
  maxRaiseTo: number;
  /** True if there is no bet yet on this street (raise = "bet"). */
  isBet: boolean;
}

/** Other players (not `i`) who could still respond to a raise. */
const othersCanAct = (s: GameState, i: number): boolean => s.players.some((p, j) => j !== i && canAct(p));

export function legalActions(s: GameState, i = s.toAct): LegalActions {
  const p = s.players[i];
  const none: LegalActions = {
    canFold: false, canCheck: false, canCall: false, callAmount: 0,
    canRaise: false, minRaiseTo: 0, maxRaiseTo: 0, isBet: false,
  };
  if (!p || s.handOver || i !== s.toAct || !canAct(p)) return none;

  const toCall = Math.max(0, s.currentBet - p.bet);
  const callAmount = Math.min(toCall, p.stack);
  const maxRaiseTo = p.bet + p.stack;
  // Raising is (re)opened if the player hasn't acted yet this street, or the
  // bet has grown by at least a full raise since they last acted.
  const reopened = !p.hasActed || s.currentBet - p.actedAt >= s.minRaise;
  const canRaise = p.stack > toCall && reopened && othersCanAct(s, i);
  const minRaiseTo = Math.min(s.currentBet + s.minRaise, maxRaiseTo);

  return {
    canFold: toCall > 0,
    canCheck: toCall === 0,
    canCall: toCall > 0,
    callAmount,
    canRaise,
    minRaiseTo,
    maxRaiseTo,
    isBet: s.currentBet === 0,
  };
}

// ---------------------------------------------------------------------------
// Applying an action
// ---------------------------------------------------------------------------

export function applyAction(state: GameState, action: PlayerAction, reason?: ActionReason): GameState {
  const legal = legalActions(state);
  const i = state.toAct;
  if (i < 0 || state.handOver) throw new Error('No player to act');
  const s = clone(state);
  const p = s.players[i];
  let kind: ActionKind;
  let added = 0;

  switch (action.type) {
    case 'fold':
      if (!legal.canFold) throw new Error('Cannot fold (check is free)');
      p.folded = true;
      kind = 'fold';
      break;
    case 'check':
      if (!legal.canCheck) throw new Error('Cannot check facing a bet');
      kind = 'check';
      break;
    case 'call':
      if (!legal.canCall) throw new Error('Nothing to call');
      added = commit(p, legal.callAmount);
      kind = p.allIn ? 'allin' : 'call';
      break;
    case 'raise': {
      if (!legal.canRaise) throw new Error('Raise not allowed');
      const to = Math.floor(action.to);
      if (to > legal.maxRaiseTo) throw new Error(`Raise to ${to} exceeds stack`);
      if (to < legal.minRaiseTo) throw new Error(`Raise to ${to} below minimum ${legal.minRaiseTo}`);
      const wasBet = s.currentBet === 0;
      added = commit(p, to - p.bet);
      const increment = p.bet - s.currentBet;
      if (increment >= s.minRaise) s.minRaise = increment; // full raise
      s.currentBet = p.bet;
      kind = p.allIn ? 'allin' : wasBet ? 'bet' : 'raise';
      break;
    }
    default:
      throw new Error('Unknown action');
  }

  p.hasActed = true;
  p.actedAt = s.currentBet;
  p.lastAction = kind;
  s.log.push({ t: 'action', p: i, street: s.street, kind, added, to: p.bet, potAfter: potSize(s), reason });
  return advance(s, i);
}

// ---------------------------------------------------------------------------
// Flow control
// ---------------------------------------------------------------------------

/** Does this player still need to act on the current street? */
function needsToAct(s: GameState, i: number): boolean {
  const p = s.players[i];
  if (!canAct(p)) return false;
  if (p.bet < s.currentBet) return true;
  return !p.hasActed && othersCanAct(s, i);
}

/**
 * After an action (or blinds) by seat `from`: find the next player to act,
 * or close the betting round, deal the next street, or finish the hand.
 * Mutates `s` (callers pass a fresh clone).
 */
function advance(s: GameState, from: number): GameState {
  // Everyone else folded -> the last player wins without a showdown.
  const live = s.players.filter(inHand);
  if (live.length === 1) {
    closeBettingRound(s);
    return finishHand(s, false);
  }

  // Search clockwise from the seat after `from` for someone who must act.
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (needsToAct(s, i)) {
      s.toAct = i;
      return s;
    }
  }

  // Betting round complete.
  closeBettingRound(s);
  return nextStreet(s);
}

/** Return any uncalled part of the biggest bet and reset street bets. */
function closeBettingRound(s: GameState): void {
  const bets = s.players.map((p) => p.bet);
  const max = Math.max(...bets);
  const top = bets.indexOf(max);
  const second = Math.max(0, ...bets.filter((_, i) => i !== top));
  if (max > second) {
    const p = s.players[top];
    const refund = max - second;
    p.bet -= refund;
    p.totalBet -= refund;
    p.stack += refund;
    if (p.stack > 0) p.allIn = false;
    s.log.push({ t: 'uncalled', p: top, amount: refund });
  }
  for (const p of s.players) {
    p.bet = 0;
    p.hasActed = false;
    p.actedAt = 0;
  }
  s.currentBet = 0;
  s.minRaise = s.blinds.bb;
  s.toAct = -1;
}

function dealBoard(s: GameState, count: number, street: Street): void {
  s.deck.pop(); // burn card
  const cards: Card[] = [];
  for (let k = 0; k < count; k++) cards.push(s.deck.pop()!);
  s.board.push(...cards);
  s.street = street;
  s.log.push({ t: 'deal', street, cards });
}

function nextStreet(s: GameState): GameState {
  for (;;) {
    if (s.street === 'river') return finishHand(s, true);
    if (s.street === 'preflop') dealBoard(s, 3, 'flop');
    else if (s.street === 'flop') dealBoard(s, 1, 'turn');
    else dealBoard(s, 1, 'river');

    for (const p of s.players) if (inHand(p)) p.lastAction = undefined;

    // Postflop, the first player left of the button acts first.
    // If fewer than two players can still bet, keep dealing (all-in run-out).
    if (s.players.filter(canAct).length >= 2) {
      const first = nextSeat(s, s.dealer, canAct);
      s.toAct = first;
      return s;
    }
  }
}

/** Award the pot(s) and end the hand. */
function finishHand(s: GameState, showdown: boolean): GameState {
  const n = s.players.length;
  const contributions = s.players.map((p) => ({ total: p.totalBet, folded: p.folded || p.out }));
  const pots: Pot[] = computePots(contributions);
  const hands: Record<number, HandValue> = {};
  const winnings = new Array<number>(n).fill(0);
  const potResults: PotResult[] = [];

  if (showdown) {
    s.players.forEach((p, i) => {
      if (inHand(p)) hands[i] = evaluate([...p.hole, ...s.board]);
    });
  }

  pots.forEach((pot, potIndex) => {
    let winners: number[];
    if (pot.eligible.length === 1 || !showdown) {
      winners = pot.eligible.length ? [pot.eligible[0]] : [];
    } else {
      const best = Math.max(...pot.eligible.map((i) => hands[i].value));
      winners = pot.eligible.filter((i) => hands[i].value === best);
    }
    const shares = splitPot(pot.amount, winners, s.dealer, n);
    const shareObj: Record<number, number> = {};
    for (const [w, amt] of shares) {
      winnings[w] += amt;
      shareObj[w] = amt;
      s.log.push({ t: 'win', p: w, amount: amt, pot: potIndex, hand: hands[w] });
    }
    potResults.push({ amount: pot.amount, eligible: pot.eligible, winners, shares: shareObj });
  });

  const contributed = s.players.map((p) => p.totalBet);
  s.players.forEach((p, i) => {
    p.stack += winnings[i];
    p.bet = 0;
    p.totalBet = 0;
  });

  // A showdown "really" happens only if 2+ players are still in the hand.
  const realShowdown = showdown && s.players.filter(inHand).length >= 2;
  s.street = realShowdown ? 'showdown' : s.street;
  s.result = {
    showdown: realShowdown,
    pots: potResults,
    net: s.players.map((p, i) => p.stack - s.startStacks[i]),
    hands,
    contributed,
  };
  s.toAct = -1;
  s.handOver = true;

  // Eliminations. Players busting in the same hand: the one who started
  // the hand with more chips finishes higher.
  const busted = s.players
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => !p.out && p.stack === 0)
    .sort((a, b) => s.startStacks[a.i] - s.startStacks[b.i]);
  const totalPlayers = s.players.length;
  for (const { p } of busted) {
    if (s.config.mode === 'tournament') {
      p.place = totalPlayers - s.eliminatedCount;
      s.eliminatedCount++;
    }
  }

  const withChips = s.players.filter((p) => p.stack > 0);
  if (s.config.mode === 'tournament' && withChips.length === 1) {
    withChips[0].place = 1;
    s.gameOver = true;
  }
  return s;
}

/** Sum of all chips at the table (stacks + chips in the pot). Constant during a hand. */
export const totalChips = (s: GameState): number => s.players.reduce((a, p) => a + p.stack + p.totalBet, 0);

/** Players (by index) still in the current hand. */
export const livePlayers = (s: GameState): number[] =>
  s.players.map((p, i) => (inHand(p) ? i : -1)).filter((i) => i >= 0);
