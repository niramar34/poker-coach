// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
import { describe, expect, it } from 'vitest';
import { evaluate, HandCategory, parseCards, bestFiveCards, cardToString } from '../src/engine';

const ev = (s: string) => evaluate(parseCards(s));
const cmp = (a: string, b: string) => Math.sign(ev(a).value - ev(b).value);

describe('hand categories', () => {
  const cases: [string, HandCategory][] = [
    ['As Ks Qs Js Ts', HandCategory.StraightFlush],
    ['9h 8h 7h 6h 5h', HandCategory.StraightFlush],
    ['Ad 2d 3d 4d 5d', HandCategory.StraightFlush],
    ['Kc Kd Kh Ks 2c', HandCategory.Quads],
    ['Qc Qd Qh 7s 7c', HandCategory.FullHouse],
    ['Ah 9h 7h 4h 2h', HandCategory.Flush],
    ['Tc 9d 8h 7s 6c', HandCategory.Straight],
    ['Ac 2d 3h 4s 5c', HandCategory.Straight],
    ['7c 7d 7h Ks 2c', HandCategory.Trips],
    ['Jc Jd 4h 4s Ac', HandCategory.TwoPair],
    ['9c 9d Ah 7s 2c', HandCategory.Pair],
    ['Ac Qd 9h 7s 3c', HandCategory.HighCard],
  ];
  it.each(cases)('%s', (cards, cat) => expect(ev(cards).category).toBe(cat));

  it('flags royal flush', () => {
    expect(ev('As Ks Qs Js Ts').isRoyal).toBe(true);
    expect(ev('Ks Qs Js Ts 9s').isRoyal).toBe(false);
  });

  it('does not treat K-A-2-3-4 as a straight', () => {
    expect(ev('Kc Ad 2h 3s 4c').category).toBe(HandCategory.HighCard);
  });
});

describe('category ordering', () => {
  it('each category beats the one below', () => {
    const ladder = [
      'Ac Qd 9h 7s 3c', '9c 9d Ah 7s 2c', 'Jc Jd 4h 4s Ac', '7c 7d 7h Ks 2c',
      'Tc 9d 8h 7s 6c', 'Ah 9h 7h 4h 2h', 'Qc Qd Qh 7s 7c', 'Kc Kd Kh Ks 2c', '9h 8h 7h 6h 5h',
    ];
    for (let i = 1; i < ladder.length; i++) expect(cmp(ladder[i], ladder[i - 1])).toBe(1);
  });
});

describe('kickers and tie-breaks', () => {
  it('pair kicker decides', () => {
    expect(cmp('Kc Kd Ah 7s 2c', 'Kh Ks Qh 7d 2d')).toBe(1);
    expect(cmp('Kc Kd Ah 7s 3c', 'Kh Ks Ad 7d 2d')).toBe(1);
  });
  it('two pair: higher top pair, then lower pair, then kicker', () => {
    expect(cmp('Ac Ad 2h 2s 3c', 'Kc Kd Qh Qs Jc')).toBe(1);
    expect(cmp('Ac Ad 5h 5s 3c', 'Ah As 4h 4d Kc')).toBe(1);
    expect(cmp('Ac Ad 5h 5s Kc', 'Ah As 5c 5d Qc')).toBe(1);
  });
  it('trips kickers', () => {
    expect(cmp('7c 7d 7h As 2c', '7s 7d 7h Ks Qc')).toBe(1);
  });
  it('straights compare by top card; wheel is the lowest', () => {
    expect(cmp('2c 3d 4h 5s 6c', 'Ac 2d 3h 4s 5c')).toBe(1);
    expect(cmp('Tc Jd Qh Ks Ac', '9c Td Jh Qs Kc')).toBe(1);
  });
  it('flush compares all five cards', () => {
    expect(cmp('Ah Kh 7h 4h 3h', 'Ad Kd 7d 4d 2d')).toBe(1);
  });
  it('full house: trips first, then pair', () => {
    expect(cmp('3c 3d 3h 2s 2c', '2h 2d 2s As Ac')).toBe(1);
    expect(cmp('Ac Ad Ah 3s 3c', 'As Ad Ah 2s 2c')).toBe(0 + 1);
  });
  it('quads kicker', () => {
    expect(cmp('9c 9d 9h 9s Ac', '9c 9d 9h 9s Kc')).toBe(1);
  });
  it('exact ties', () => {
    expect(cmp('Ac Kd Qh Js 9c', 'Ad Kh Qs Jc 9d')).toBe(0);
  });
});

describe('7-card hands', () => {
  it('picks the best five', () => {
    // Board plays: straight on board beats pair in hand
    expect(ev('2c 2d 5h 6s 7c 8d 9h').category).toBe(HandCategory.Straight);
    // Flush beats straight available in the same 7 cards
    expect(ev('Ah 9h 7h 6h 5c 8d 2h').category).toBe(HandCategory.Flush);
    // Straight flush hidden in a flush with 6 suited cards
    expect(ev('Ah 9h 8h 7h 6h 5h 2c').ranks[0]).toBe(9);
    // Three pair -> best two pair with best kicker
    const tp = ev('Ac Ad Kh Ks 2c 2d Qh');
    expect(tp.category).toBe(HandCategory.TwoPair);
    expect(tp.ranks).toEqual([14, 13, 12]);
    // Two trips -> full house
    const fh = ev('7c 7d 7h 9s 9c 9d 2h');
    expect(fh.category).toBe(HandCategory.FullHouse);
    expect(fh.ranks).toEqual([9, 7]);
    // Quads with a pair on board: kicker is highest remaining card
    expect(ev('5c 5d 5h 5s Kc Kd Ah').ranks).toEqual([5, 14]);
    // Wheel straight with an ace and a six-high straight available -> six high
    expect(ev('Ac 2d 3h 4s 5c 6d Kh').ranks[0]).toBe(6);
    // Wheel straight flush
    expect(ev('Ad 2d 3d 4d 5d Kd Qd').category).toBe(HandCategory.StraightFlush);
  });

  it('bestFiveCards returns cards making the hand', () => {
    const cards = parseCards('Ah 9h 7h 6h 5c 8d 2h');
    const five = bestFiveCards(cards);
    expect(five).toHaveLength(5);
    expect(five.map(cardToString).every((c) => c.endsWith('h'))).toBe(true);
  });
});

describe('partial hands', () => {
  it('evaluates fewer than five cards', () => {
    expect(ev('Ac Ad 7h 2s').category).toBe(HandCategory.Pair);
    expect(ev('Ac Ad Ah').category).toBe(HandCategory.Trips);
  });
});
