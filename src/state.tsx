// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * App-wide state: settings, learning progress, stats and the saved game,
 * persisted to localStorage. Exposed through a React context.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { detectLang, makeT, translations, type Lang, type TFunc } from './i18n';
import type { Translation } from './i18n/types';
import type { UIKey } from './i18n/en';
import { load, save, remove } from './storage';
import type { Progress } from './learn/path';
import type { GameState } from './engine';
import type { Difficulty } from './ai/bots';
import type { DecisionReview, MistakeTag } from './coach/hints';
import { setSoundEnabled } from './ui/sound';

export type AnimSpeed = 'slow' | 'normal' | 'fast';

export interface Settings {
  lang: 'auto' | Lang;
  showStrength: boolean;
  hintButton: boolean;
  autoHint: boolean;
  summary: boolean;
  botWhy: boolean;
  sound: boolean;
  anim: AnimSpeed;
  fourColor: boolean;
  unlockAll: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  lang: 'auto', showStrength: true, hintButton: true, autoHint: false, summary: true,
  botWhy: true, sound: true, anim: 'normal', fourColor: false, unlockAll: false,
};

export interface Stats {
  handsPlayed: number;
  handsWon: number;
  netBB: number;
  showdowns: number;
  showdownsWon: number;
  decisions: { good: number; okay: number; mistake: number };
  mistakes: Partial<Record<MistakeTag, number>>;
  tournamentsPlayed: number;
  tournamentsWon: number;
  bestFinish: number | null;
}

export const EMPTY_STATS: Stats = {
  handsPlayed: 0, handsWon: 0, netBB: 0, showdowns: 0, showdownsWon: 0,
  decisions: { good: 0, okay: 0, mistake: 0 }, mistakes: {},
  tournamentsPlayed: 0, tournamentsWon: 0, bestFinish: null,
};

export interface SavedGame {
  state: GameState;
  difficulty: Difficulty;
  humanSeat: number;
  /** Decisions made in the current hand (for the summary). */
  decisions: DecisionReview[];
  /** Tournament result already recorded in stats. */
  recorded?: boolean;
}

interface AppContextValue {
  settings: Settings;
  setSettings: (patch: Partial<Settings>) => void;
  lang: Lang;
  t: TFunc;
  tr: Translation<UIKey>;
  progress: Progress;
  setProgress: (p: Progress) => void;
  stats: Stats;
  updateStats: (fn: (s: Stats) => Stats) => void;
  resetStats: () => void;
  savedGame: SavedGame | null;
  setSavedGame: (g: SavedGame | null) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setSettingsState] = useState<Settings>(() => load('settings', DEFAULT_SETTINGS));
  const [progress, setProgressState] = useState<Progress>(() => load<Progress>('progress', {}));
  const [stats, setStats] = useState<Stats>(() => ({ ...EMPTY_STATS, ...load<Stats>('stats', EMPTY_STATS) }));
  const [savedGame, setSavedGameState] = useState<SavedGame | null>(() => load<SavedGame | null>('game', null));

  const lang: Lang = settings.lang === 'auto' ? detectLang() : settings.lang;
  const t = useMemo(() => makeT(lang), [lang]);
  const tr = translations[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = tr.dir;
    document.title = tr.ui.appName;
  }, [lang, tr]);

  useEffect(() => {
    setSoundEnabled(settings.sound);
    const speed = settings.anim === 'slow' ? 1.6 : settings.anim === 'fast' ? 0.5 : 1;
    document.documentElement.style.setProperty('--speed', String(speed));
  }, [settings.sound, settings.anim]);

  const setSettings = useCallback((patch: Partial<Settings>) => {
    setSettingsState((s) => {
      const n = { ...s, ...patch };
      save('settings', n);
      return n;
    });
  }, []);
  const setProgress = useCallback((p: Progress) => { setProgressState(p); save('progress', p); }, []);
  const updateStats = useCallback((fn: (s: Stats) => Stats) => {
    setStats((s) => { const n = fn(s); save('stats', n); return n; });
  }, []);
  const resetStats = useCallback(() => { setStats(EMPTY_STATS); save('stats', EMPTY_STATS); }, []);
  const setSavedGame = useCallback((g: SavedGame | null) => {
    setSavedGameState(g);
    if (g) save('game', g); else remove('game');
  }, []);

  const value: AppContextValue = {
    settings, setSettings, lang, t, tr, progress, setProgress, stats, updateStats, resetStats, savedGame, setSavedGame,
  };
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp outside AppProvider');
  return ctx;
}

/** Animation speed multiplier (also used to scale bot thinking time). */
export const speedFactor = (s: AnimSpeed) => (s === 'slow' ? 1.6 : s === 'fast' ? 0.5 : 1);
