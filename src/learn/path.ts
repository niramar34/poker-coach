// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * Learning path rules: unlocking, stars, and generated quiz questions.
 * Lesson content itself lives in the translation files (src/i18n).
 */
import type { Difficulty } from '../ai/bots';
import { evaluate, shuffledDeck, type Card, type Rng } from '../engine';
import type { QuizQuestion } from '../i18n/types';
import type { TFunc } from '../i18n';
import { cardToString } from '../engine';

export const STAGE_COUNT = 7;
/** Fraction of correct answers needed to pass a quiz. */
export const PASS_RATIO = 0.7;

/** Passing this stage unlocks the given opponent difficulty. */
export const DIFFICULTY_UNLOCK: Record<Difficulty, number> = { beginner: 0, intermediate: 3, advanced: 5 };

export interface StageProgress { passed: boolean; stars: number; best: number }
export type Progress = Record<number, StageProgress>;

export const isStagePassed = (p: Progress, stage: number) => !!p[stage]?.passed;

export function isStageUnlocked(p: Progress, stage: number, unlockAll: boolean): boolean {
  return unlockAll || stage === 1 || isStagePassed(p, stage - 1);
}

export function isDifficultyUnlocked(p: Progress, d: Difficulty, unlockAll: boolean): boolean {
  const need = DIFFICULTY_UNLOCK[d];
  return unlockAll || need === 0 || isStagePassed(p, need);
}

/** Difficulty unlocked by passing `stage`, if any. */
export const difficultyUnlockedBy = (stage: number): Difficulty | undefined =>
  (Object.keys(DIFFICULTY_UNLOCK) as Difficulty[]).find((d) => DIFFICULTY_UNLOCK[d] === stage);

export const passMark = (total: number) => Math.ceil(total * PASS_RATIO);

/** 1–3 stars for a passing score, 0 for a fail. */
export function starsFor(score: number, total: number): number {
  if (score < passMark(total)) return 0;
  if (score === total) return 3;
  return score / total >= 0.85 ? 2 : 1;
}

/**
 * "Which hand wins?" questions for the hand-rankings quiz, generated from
 * random deals and answered by the real evaluator.
 */
export function generateShowdownQuestions(count: number, rng: Rng, t: TFunc, describe: (cards: Card[]) => string): QuizQuestion[] {
  const out: QuizQuestion[] = [];
  let guard = 0;
  while (out.length < count && guard++ < 200) {
    const deck = shuffledDeck(rng);
    const a = [deck.pop()!, deck.pop()!];
    const b = [deck.pop()!, deck.pop()!];
    const board = [deck.pop()!, deck.pop()!, deck.pop()!, deck.pop()!, deck.pop()!];
    const ha = evaluate([...a, ...board]);
    const hb = evaluate([...b, ...board]);
    // Prefer instructive questions: at least one player has a pair or better.
    if (ha.category === 0 && hb.category === 0) continue;
    const answer = ha.value > hb.value ? 0 : hb.value > ha.value ? 1 : 2;
    out.push({
      q: t('quizWhichWins'),
      options: [t('handA'), t('handB'), t('splitPot')],
      answer,
      explain: t('quizHandsExplain', { a: describe([...a, ...board]), b: describe([...b, ...board]) }),
      example: {
        hands: [{ label: t('handA'), cards: a.map(cardToString).join(' ') }, { label: t('handB'), cards: b.map(cardToString).join(' ') }],
        board: board.map(cardToString).join(' '),
      },
    });
  }
  return out;
}
