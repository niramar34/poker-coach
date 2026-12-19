// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/** Home, New-game setup, Stats, Glossary and Settings screens. */
import { useMemo, useState } from 'react';
import { createTable, defaultRng, startHand, type BlindLevel, type GameMode } from '../../engine';
import { makeBotSeats, type Difficulty } from '../../ai/bots';
import { useApp, type AnimSpeed } from '../../state';
import { isDifficultyUnlocked, DIFFICULTY_UNLOCK, STAGE_COUNT } from '../../learn/path';
import type { MistakeTag } from '../../coach/hints';
import { navigate } from '../router';
import { COPY_YEAR, APP_VERSION } from '../../credits';
import { ScreenHeader, Segmented, Toggle, CardRow, ConfirmButton, fmt } from '../components/common';

// ---------------------------------------------------------------------------
export function HomeScreen() {
  const { t, savedGame } = useApp();
  const canContinue = savedGame && !(savedGame.state.handOver && savedGame.state.config.mode === 'tournament' &&
    savedGame.state.players[savedGame.humanSeat].place !== undefined);
  return (
    <div className="screen home">
      <div className="hero-logo" aria-hidden>
        <CardRow cards="As Ah" size="md" />
      </div>
      <h1 className="title">{t('appName')}</h1>
      <p className="tagline">{t('tagline')}</p>
      <nav className="menu">
        {canContinue && <button className="btn primary big" onClick={() => navigate({ name: 'table' })}>▶ {t('continue')}</button>}
        <button className={`btn big ${canContinue ? '' : 'primary'}`} onClick={() => navigate({ name: 'setup' })}>🃏 {t('newGame')}</button>
        <button className="btn big" onClick={() => navigate({ name: 'path' })}>🗺️ {t('learningPath')}</button>
        <div className="menu-grid">
          <button className="btn" onClick={() => navigate({ name: 'library' })}>📖 {t('lessonsLibrary')}</button>
          <button className="btn" onClick={() => navigate({ name: 'glossary' })}>🔤 {t('glossary')}</button>
          <button className="btn" onClick={() => navigate({ name: 'stats' })}>📊 {t('stats')}</button>
          <button className="btn" onClick={() => navigate({ name: 'settings' })}>⚙️ {t('settings')}</button>
        </div>
      </nav>
      <p className="fine">{t('playMoneyNote')}</p>
      <p className="fine credit">{t('copyright', { year: COPY_YEAR })}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
/** Tournament blind schedule (starting stack 1500). */
export const TOURNAMENT_LEVELS: BlindLevel[] = [
  { sb: 10, bb: 20 }, { sb: 15, bb: 30 }, { sb: 25, bb: 50 }, { sb: 50, bb: 100 }, { sb: 75, bb: 150 },
  { sb: 100, bb: 200 }, { sb: 150, bb: 300 }, { sb: 200, bb: 400 }, { sb: 300, bb: 600 }, { sb: 400, bb: 800 },
  { sb: 500, bb: 1000 }, { sb: 750, bb: 1500 }, { sb: 1000, bb: 2000 }, { sb: 1500, bb: 3000 }, { sb: 2500, bb: 5000 },
];

export function SetupScreen() {
  const { t, progress, settings, savedGame, setSavedGame } = useApp();
  const [mode, setMode] = useState<GameMode>('cash');
  const [players, setPlayers] = useState(6);
  const [diff, setDiff] = useState<Difficulty>('beginner');
  const [perLevel, setPerLevel] = useState(10);
  const diffs: Difficulty[] = ['beginner', 'intermediate', 'advanced'];

  const start = () => {
    const bots = makeBotSeats(players - 1, defaultRng);
    const seats = [{ id: 'you', name: 'you', isHuman: true }, ...bots];
    const config = mode === 'cash'
      ? { mode, blinds: { sb: 5, bb: 10 }, startingStack: 1000, botsRebuy: true }
      : { mode, blinds: TOURNAMENT_LEVELS[0], startingStack: 1500, blindLevels: TOURNAMENT_LEVELS, handsPerLevel: perLevel };
    const state = startHand(createTable(config, seats), defaultRng);
    setSavedGame({ state, difficulty: diff, humanSeat: 0, decisions: [] });
    navigate({ name: 'table' });
  };

  return (
    <div className="screen">
      <ScreenHeader title={t('setupTitle')} />
      <section className="panel">
        <h2>{t('mode')}</h2>
        <div className="choice-list">
          {(['cash', 'tournament'] as GameMode[]).map((m) => (
            <button key={m} className={`choice ${mode === m ? 'on' : ''}`} onClick={() => setMode(m)} aria-pressed={mode === m}>
              <b>{m === 'cash' ? t('modeCash') : t('modeTournament')}</b>
              <span>{m === 'cash' ? t('modeCashDesc') : t('modeTournamentDesc')}</span>
            </button>
          ))}
        </div>
        {mode === 'tournament' && (
          <div className="inline-field">
            <span>{t('handsPerLevel')}</span>
            <Segmented value={String(perLevel)} onChange={(v) => setPerLevel(Number(v))}
              options={[5, 10, 15, 20].map((n) => ({ value: String(n), label: String(n) }))} />
            <span>{t('hands')}</span>
          </div>
        )}
      </section>

      <section className="panel">
        <h2>{t('players')}: <b>{players}</b> {players === 2 && <small>({t('playersHeadsUp')})</small>}</h2>
        <div className="number-pick">
          {[2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
            <button key={n} className={players === n ? 'on' : ''} onClick={() => setPlayers(n)} aria-pressed={players === n}>{n}</button>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>{t('difficulty')}</h2>
        <div className="choice-list">
          {diffs.map((d) => {
            const unlocked = isDifficultyUnlocked(progress, d, settings.unlockAll);
            return (
              <button key={d} className={`choice ${diff === d ? 'on' : ''}`} disabled={!unlocked}
                onClick={() => setDiff(d)} aria-pressed={diff === d}>
                <b>{unlocked ? '' : '🔒 '}{t(`diff_${d}`)}</b>
                <span>{unlocked ? t(`diffDesc_${d}`) : t('unlockAt', { n: DIFFICULTY_UNLOCK[d] })}</span>
              </button>
            );
          })}
        </div>
      </section>

      {savedGame && <p className="fine">{t('replaceGameWarning')}</p>}
      <button className="btn primary big wide" onClick={start}>{t('startGame')}</button>
    </div>
  );
}

// ---------------------------------------------------------------------------
export function StatsScreen() {
  const { t, stats, resetStats, progress } = useApp();
  const total = stats.decisions.good + stats.decisions.okay + stats.decisions.mistake;
  const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
  const mistakes = (Object.entries(stats.mistakes) as [MistakeTag, number][]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const stars = Object.values(progress).reduce((a, p) => a + (p?.stars ?? 0), 0);
  const passed = Object.values(progress).filter((p) => p?.passed).length;

  return (
    <div className="screen">
      <ScreenHeader title={t('statsTitle')} />
      <div className="stat-grid">
        <div className="stat"><span>{t('handsPlayed')}</span><b>{fmt(stats.handsPlayed)}</b></div>
        <div className="stat"><span>{t('handsWon')}</span><b>{fmt(stats.handsWon)}</b></div>
        <div className="stat"><span>{t('winRate')}</span><b>{pct(stats.handsWon, stats.handsPlayed)}%</b></div>
        <div className="stat"><span>{t('netBB')}</span><b className={stats.netBB >= 0 ? 'pos' : 'neg'}>{stats.netBB > 0 ? '+' : ''}{stats.netBB}</b></div>
        <div className="stat"><span>{t('showdownsWon')}</span><b>{stats.showdownsWon}/{stats.showdowns}</b></div>
        <div className="stat"><span>{t('learningProgress')}</span><b>{passed}/{STAGE_COUNT} · ⭐{stars}</b></div>
      </div>

      <section className="panel">
        <h2>{t('decisionsQuality')}</h2>
        <div className="quality-bar" aria-hidden>
          <span className="q-good" style={{ flex: stats.decisions.good || 0.0001 }} />
          <span className="q-okay" style={{ flex: stats.decisions.okay || 0.0001 }} />
          <span className="q-mistake" style={{ flex: stats.decisions.mistake || 0.0001 }} />
        </div>
        <div className="quality-legend">
          <span>✅ {t('rating_good')} {pct(stats.decisions.good, total)}%</span>
          <span>🟡 {t('rating_okay')} {pct(stats.decisions.okay, total)}%</span>
          <span>❌ {t('rating_mistake')} {pct(stats.decisions.mistake, total)}%</span>
        </div>
      </section>

      <section className="panel">
        <h2>{t('commonMistakes')}</h2>
        {mistakes.length === 0 ? <p className="muted">{t('noMistakes')}</p> : (
          <ul className="mistakes">
            {mistakes.map(([tag, n]) => (
              <li key={tag}><b>{t(`mistake_${tag}`)}</b> <span className="count">×{n}</span><p>{t(`mistake_${tag}_tip`)}</p></li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2>{t('tournaments')}</h2>
        <div className="stat-grid small">
          <div className="stat"><span>{t('tournamentsPlayed')}</span><b>{stats.tournamentsPlayed}</b></div>
          <div className="stat"><span>{t('tournamentsWon')}</span><b>{stats.tournamentsWon}</b></div>
          <div className="stat"><span>{t('bestFinish')}</span><b>{stats.bestFinish ?? '—'}</b></div>
        </div>
      </section>

      <ConfirmButton label={t('resetStats')} confirmLabel={t('resetConfirm')} onConfirm={resetStats} />
    </div>
  );
}

// ---------------------------------------------------------------------------
export function GlossaryScreen() {
  const { t, tr } = useApp();
  const [q, setQ] = useState('');
  const items = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = [...tr.glossary].sort((a, b) => a.term.localeCompare(b.term));
    return needle ? list.filter((g) => (g.term + ' ' + g.def).toLowerCase().includes(needle)) : list;
  }, [q, tr]);
  return (
    <div className="screen">
      <ScreenHeader title={t('glossaryTitle')} />
      <input className="search" type="search" placeholder={t('searchPlaceholder')} value={q} onChange={(e) => setQ(e.target.value)} />
      {items.length === 0 ? <p className="muted">{t('noResults')}</p> : (
        <dl className="glossary">
          {items.map((g) => (
            <div key={g.term} className="gloss-item">
              <dt dir="auto">{g.term}</dt>
              <dd>{g.def}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
export function SettingsScreen() {
  const { t, settings, setSettings, setProgress } = useApp();
  return (
    <div className="screen">
      <ScreenHeader title={t('settingsTitle')} />
      <section className="panel">
        <h2>{t('language')}</h2>
        <Segmented value={settings.lang} onChange={(v) => setSettings({ lang: v })}
          options={[{ value: 'auto', label: t('langAuto') }, { value: 'en', label: 'English' }, { value: 'he', label: 'עברית' }]} />
      </section>

      <section className="panel">
        <h2>{t('learningTools')}</h2>
        <Toggle label={t('setStrength')} checked={settings.showStrength} onChange={(v) => setSettings({ showStrength: v })} />
        <Toggle label={t('setHints')} checked={settings.hintButton} onChange={(v) => setSettings({ hintButton: v })} />
        <Toggle label={t('setAutoHint')} checked={settings.autoHint} onChange={(v) => setSettings({ autoHint: v, hintButton: v || settings.hintButton })} />
        <Toggle label={t('setSummary')} checked={settings.summary} onChange={(v) => setSettings({ summary: v })} />
        <Toggle label={t('setBotWhy')} checked={settings.botWhy} onChange={(v) => setSettings({ botWhy: v })} />
      </section>

      <section className="panel">
        <h2>{t('soundAndLook')}</h2>
        <Toggle label={t('setSound')} checked={settings.sound} onChange={(v) => setSettings({ sound: v })} />
        <div className="field">
          <span>{t('animSpeed')}</span>
          <Segmented value={settings.anim} onChange={(v: AnimSpeed) => setSettings({ anim: v })}
            options={(['slow', 'normal', 'fast'] as AnimSpeed[]).map((a) => ({ value: a, label: t(`anim_${a}`) }))} />
        </div>
        <div className="field">
          <span>{t('cardStyle')}</span>
          <Segmented value={settings.fourColor ? '4' : '2'} onChange={(v) => setSettings({ fourColor: v === '4' })}
            options={[{ value: '2', label: t('cards2') }, { value: '4', label: t('cards4') }]} />
          <CardRow cards="As Kh Qd Jc" size="xs" />
        </div>
      </section>

      <section className="panel">
        <h2>{t('progressSection')}</h2>
        <Toggle label={t('unlockAll')} checked={settings.unlockAll} onChange={(v) => setSettings({ unlockAll: v })} />
        <ConfirmButton label={t('resetProgress')} confirmLabel={t('resetProgressConfirm')} onConfirm={() => setProgress({})} />
      </section>

      <section className="panel">
        <h2>{t('about')}</h2>
        <p className="muted">{t('aboutText')}</p>
        <p className="muted">{t('installHint')}</p>
      </section>

      <section className="panel credits">
        <img src="./icons/icon.svg" alt="" width={44} height={44} />
        <strong>{t('appName')}</strong>
        <span className="muted">{t('createdBy')}</span>
        <small>{t('copyright', { year: COPY_YEAR })}</small>
        <small>{t('noCopy')}</small>
        <small className="ver">{t('appName')} v{APP_VERSION}</small>
      </section>
    </div>
  );
}
