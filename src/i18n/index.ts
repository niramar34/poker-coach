// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/** Translation runtime: language detection and `{var}` interpolation. */
import en, { type UIKey } from './en';
import he from './he';
import type { Translation } from './types';

export type Lang = 'en' | 'he';
export type { UIKey };
export const translations: Record<Lang, Translation<UIKey>> = { en, he };

/** Browser language -> 'he' for Hebrew, otherwise English. */
export function detectLang(): Lang {
  const langs = typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : [];
  return langs.some((l) => /^(he|iw)\b/i.test(l ?? '')) ? 'he' : 'en';
}

export type Vars = Record<string, string | number | undefined>;

/** Replace {name} placeholders. */
export function interpolate(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] !== undefined ? String(vars[k]) : m));
}

export function makeT(lang: Lang) {
  const tr = translations[lang];
  /** Translate a UI key (falls back to English, then to the key itself). */
  const t = (key: string, vars?: Vars): string => {
    const text = (tr.ui as Record<string, string>)[key] ?? (en.ui as Record<string, string>)[key] ?? key;
    return interpolate(text, vars);
  };
  return t;
}
export type TFunc = ReturnType<typeof makeT>;
