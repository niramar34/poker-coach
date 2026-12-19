// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
import { describe, expect, it } from 'vitest';
import { countOuts, parseCards, preflopClass, potOdds, seededRng, legalActions, applyAction } from '../src/engine';
import { getHint, reviewDecision } from '../src/coach/hints';
import en from '../src/i18n/en';
import he from '../src/i18n/he';
import { setupHand } from './helpers';

describe('outs', () => {
  const outs = (hole: string, board: string) => countOuts(parseCards(hole), parseCards(board))!;
  it('flush draw = 9 outs (~35% by the river)', () => {
    const o = outs('Ah 7h', 'Kh 9h 2c');
    expect(o.outs).toBeGreaterThanOrEqual(9);
    expect(o.cards.filter((c) => (c & 3) === 2)).toHaveLength(9);
  });
  it('open-ended straight draw = 8 outs', () => {
    expect(outs('8c 9d', 'Tc Jh 2s').outs).toBe(8);
  });
  it('gutshot = 4 outs', () => {
    expect(outs('5c 6d', '8h 9s Kd').outs).toBe(4);
  });
  it('pairing the board is not an out', () => {
    const o = outs('Ac Kd', 'Ah 7c 2s');
    // 2 aces (trips) + 3 kings (two pair) = 5; 7s and 2s must not count
    expect(o.outs).toBe(5);
  });
  it('turn: one card to come', () => {
    const o = outs('Ah 7h', 'Kh 9h 2c 3s');
    expect(o.chance).toBeCloseTo(o.outs / 46, 5);
  });
});

describe('preflop classes and pot odds', () => {
  it('classifies', () => {
    expect(preflopClass(parseCards('As Ah'))).toBe('premium');
    expect(preflopClass(parseCards('Ts Th'))).toBe('strong');
    expect(preflopClass(parseCards('8s 7s'))).toBe('playable');
    expect(preflopClass(parseCards('7c 2d'))).toBe('weak');
  });
  it('pot odds', () => {
    expect(potOdds(50, 150)).toBeCloseTo(0.25);
  });
});

describe('hints', () => {
  it('always suggests a legal action, in many random spots', () => {
    const rng = seededRng(8);
    for (let k = 0; k < 150; k++) {
      let s = setupHand([1000, 1000, 1000, 1000], k % 4, { seed: k });
      // advance a random number of calls/checks
      const steps = k % 7;
      for (let i = 0; i < steps && !s.handOver; i++) {
        const l = legalActions(s);
        s = applyAction(s, l.canCheck ? { type: 'check' } : { type: 'call' });
      }
      if (s.handOver) continue;
      const h = getHint(s, s.toAct, rng, 100);
      const l = legalActions(s);
      if (h.action === 'fold') expect(l.canFold).toBe(true);
      if (h.action === 'check') expect(l.canCheck).toBe(true);
      if (h.action === 'call') expect(l.canCall).toBe(true);
      if (h.action === 'raise') {
        expect(l.canRaise).toBe(true);
        expect(h.to!).toBeGreaterThanOrEqual(l.minRaiseTo);
        expect(h.to!).toBeLessThanOrEqual(l.maxRaiseTo);
      }
      expect(h.reasons.length).toBeGreaterThan(0);
    }
  });
  it('premium hand preflop: raise; folding it is a mistake', () => {
    const s = setupHand([1000, 1000, 1000], 0, { hole: ['As Ah', '7c 2d', '9s 4h'] });
    expect(s.toAct).toBe(0);
    expect(getHint(s, 0, seededRng(1)).action).toBe('raise');
    const r = reviewDecision(s, 0, { type: 'fold' }, seededRng(1));
    expect(r.rating).toBe('mistake');
    expect(r.tag).toBe('foldTooMuch');
  });
  it('7-2 offsuit facing a raise: fold; calling is too loose', () => {
    let s = setupHand([1000, 1000, 1000], 0, { hole: ['Ks Kh', '7c 2d', '9s 4h'] });
    s = applyAction(s, { type: 'raise', to: 40 }); // BTN raises
    expect(s.toAct).toBe(1);
    expect(getHint(s, 1, seededRng(1)).action).toBe('fold');
    expect(reviewDecision(s, 1, { type: 'call' }, seededRng(1)).tag).toBe('tooLoose');
  });
});

describe('content', () => {
  it('both languages have the same lessons and valid quizzes', () => {
    expect(he.lessons).toHaveLength(en.lessons.length);
    expect(en.lessons).toHaveLength(7);
    en.lessons.forEach((l, i) => {
      const h = he.lessons[i];
      expect(h.cards).toHaveLength(l.cards.length);
      expect(l.cards.length).toBeGreaterThanOrEqual(3);
      expect(l.cards.length).toBeLessThanOrEqual(6);
      expect(h.quiz).toHaveLength(l.quiz.length);
      [...l.quiz, ...h.quiz].forEach((q) => {
        expect(q.answer).toBeGreaterThanOrEqual(0);
        expect(q.answer).toBeLessThan(q.options.length);
      });
      l.quiz.forEach((q, k) => expect(h.quiz[k].answer).toBe(q.answer));
    });
    expect(he.glossary).toHaveLength(en.glossary.length);
  });
});
