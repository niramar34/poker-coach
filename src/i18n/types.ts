// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * Shapes of the translation files. `en.ts` is the reference: `he.ts` must
 * provide exactly the same UI keys (TypeScript enforces this).
 *
 * Lesson / quiz text supports a tiny markup:
 *   **bold**   and line breaks (\n). Lists: lines starting with "• ".
 * Card examples use the compact notation "As Kd 7h" (rank + suit letter c/d/h/s, T = 10).
 */
import type { HandValue } from '../engine';

export interface CardExample {
  /** Labeled hands, e.g. [{ label: 'You', cards: 'As Kd' }] */
  hands?: { label: string; cards: string }[];
  /** Board cards, e.g. 'Ah 7c 2d' */
  board?: string;
  caption?: string;
}

export interface LessonCard {
  title: string;
  body: string;
  example?: CardExample;
  /** Render the full hand-rankings ladder with example cards. */
  ladder?: boolean;
}

export interface QuizQuestion {
  q: string;
  options: string[];
  /** Index of the correct option. */
  answer: number;
  explain: string;
  example?: CardExample;
}

export interface Lesson {
  title: string;
  summary: string;
  cards: LessonCard[];
  quiz: QuizQuestion[];
}

export interface GlossaryEntry {
  term: string;
  def: string;
}

export interface Translation<K extends string = string> {
  dir: 'ltr' | 'rtl';
  ui: Record<K, string>;
  lessons: Lesson[];
  glossary: GlossaryEntry[];
  /** Hand category names indexed by HandCategory (0 = high card ... 8 = straight flush). */
  categories: string[];
  royalFlush: string;
  /** "Pair of Kings, Ace kicker" */
  describeHand: (hv: HandValue) => string;
  /** Bot display names by roster id. */
  botNames: Record<string, string>;
}
