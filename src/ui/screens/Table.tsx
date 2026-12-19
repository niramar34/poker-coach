// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * The table screen: runs the game loop on top of the pure engine.
 *  - bots act after a short "thinking" delay
 *  - the user acts through the ActionBar; each decision is graded by the coach
 *  - at the end of a hand: reveal, stats, summary, next hand / rebuy / game over
 * The game is saved to localStorage after every change.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyAction, defaultRng, handsUntilNextLevel, legalActions, rebuy, startHand,
  type PlayerAction,
} from '../../engine';
import { decideBot, thinkingDelay } from '../../ai/bots';
import { getHint, reviewDecision, type Hint } from '../../coach/hints';
import { useApp, speedFactor, type SavedGame } from '../../state';
import { navigate } from '../router';
import { TableFelt } from '../components/TableFelt';
import { ActionBar } from '../components/ActionBar';
import { CoachPanel } from '../components/CoachPanel';
import { HandSummary } from '../components/HandSummary';
import { fmt } from '../components/common';
import { sfx } from '../sound';

export function TableScreen() {
  const { savedGame, setSavedGame, settings, t, updateStats } = useApp();
  const [game, setGameState] = useState<SavedGame | null>(savedGame);
  const [hint, setHint] = useState<Hint | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const speed = speedFactor(settings.anim);

  /**
   * Store the new game state. When a hand has just ended, record stats
   * (exactly once — this runs on the transition, not on re-render or resume).
   */
  const setGame = useCallback((g: SavedGame, prev?: SavedGame) => {
    const ns = g.state;
    const h = g.humanSeat;
    if (prev && !prev.state.handOver && ns.handOver && ns.result && !ns.players[h].out) {
      const r = ns.result;
      const net = r.net[h];
      const atShowdown = r.showdown && r.hands[h] !== undefined;
      updateStats((st) => {
        const mistakes = { ...st.mistakes };
        const dec = { ...st.decisions };
        for (const d of g.decisions) {
          dec[d.rating]++;
          if (d.tag) mistakes[d.tag] = (mistakes[d.tag] ?? 0) + 1;
        }
        const me = ns.players[h];
        const finished = ns.config.mode === 'tournament' && me.place !== undefined;
        return {
          ...st,
          handsPlayed: st.handsPlayed + 1,
          handsWon: st.handsWon + (net > 0 ? 1 : 0),
          netBB: Math.round((st.netBB + net / ns.blinds.bb) * 10) / 10,
          showdowns: st.showdowns + (atShowdown ? 1 : 0),
          showdownsWon: st.showdownsWon + (atShowdown && net > 0 ? 1 : 0),
          decisions: dec,
          mistakes,
          tournamentsPlayed: st.tournamentsPlayed + (finished ? 1 : 0),
          tournamentsWon: st.tournamentsWon + (finished && me.place === 1 ? 1 : 0),
          bestFinish: finished ? Math.min(st.bestFinish ?? 99, me.place!) : st.bestFinish,
        };
      });
    }
    setGameState(g);
    setSavedGame(g);
  }, [setSavedGame, updateStats]);

  // No game: go to setup.
  useEffect(() => { if (!game) navigate({ name: 'setup' }, true); }, [game]);

  const s = game?.state;
  const human = game?.humanSeat ?? 0;
  const me = s?.players[human];
  const myTurn = !!s && !s.handOver && s.toAct === human;

  // ---- Sounds for new log events.
  const lastLog = useRef(savedGame?.state.log.length ?? 0);
  useEffect(() => {
    if (!s) return;
    const fresh = s.log.slice(lastLog.current > s.log.length ? 0 : lastLog.current);
    lastLog.current = s.log.length;
    for (const e of fresh) {
      if (e.t === 'action') {
        if (e.kind === 'fold') sfx.fold();
        else if (e.kind === 'check') sfx.check();
        else sfx.chips();
      } else if (e.t === 'deal') sfx.deal();
    }
  }, [s]);

  // ---- Bot turns.
  useEffect(() => {
    if (!game || !s || s.handOver || s.toAct < 0) return;
    const p = s.players[s.toAct];
    if (p.isHuman) return;
    const delay = thinkingDelay(defaultRng, { action: { type: 'call' }, reason: { key: '' } }) * speed;
    const id = setTimeout(() => {
      const d = decideBot(s, defaultRng, { difficulty: game.difficulty });
      setGame({ ...game, state: applyAction(s, d.action, d.reason) }, game);
    }, delay);
    return () => clearTimeout(id);
  }, [game, s, speed, setGame]);

  // ---- Your turn: auto-hint, sound.
  useEffect(() => {
    setHint(null);
    if (myTurn && s) {
      sfx.turn();
      if (settings.autoHint && settings.hintButton) {
        const id = setTimeout(() => setHint(getHint(s, human, defaultRng)), 50);
        return () => clearTimeout(id);
      }
    }
  }, [myTurn, s?.street, s?.currentBet, s?.handNumber]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Hand over: reveal after the run-out animation, record stats, open summary.
  useEffect(() => {
    if (!game || !s) return;
    if (!s.handOver || !s.result) { setShowResult(false); setSummaryOpen(false); return; }
    const deals = s.log.filter((e) => e.t === 'deal').length;
    const lastAction = s.log.map((e) => e.t).lastIndexOf('action');
    const runoutCards = s.log.slice(lastAction + 1).reduce((a, e) => a + (e.t === 'deal' ? e.cards.length : 0), 0);
    const revealDelay = (runoutCards > 0 ? 500 + runoutCards * 420 : deals ? 350 : 250) * speed;
    const id1 = setTimeout(() => {
      setShowResult(true);
      const net = s.result!.net[human];
      if (net > 0) sfx.win(); else if (net < 0 && s.result!.showdown) sfx.lose();
    }, revealDelay);
    const id2 = settings.summary ? setTimeout(() => setSummaryOpen(true), revealDelay + 1500 * speed) : undefined;

    return () => { clearTimeout(id1); if (id2) clearTimeout(id2); };
  }, [s?.handOver, s?.handNumber]); // eslint-disable-line react-hooks/exhaustive-deps

  const tourneyOver = !!s && s.config.mode === 'tournament' && s.handOver && (me?.place !== undefined);

  const onAction = useCallback((a: PlayerAction) => {
    if (!game || !s || s.toAct !== human) return;
    const review = reviewDecision(s, human, a, defaultRng);
    setHint(null);
    setGame({ ...game, state: applyAction(s, a), decisions: [...game.decisions, review] }, game);
  }, [game, s, human, setGame]);

  const nextHand = useCallback(() => {
    if (!game || !s) return;
    setSummaryOpen(false);
    setShowResult(false);
    const next = startHand(s, defaultRng);
    setGame({ ...game, state: next, decisions: [] });
  }, [game, s, setGame]);

  const doRebuy = useCallback(() => {
    if (!game || !s) return;
    setGame({ ...game, state: rebuy(s, human) });
  }, [game, s, human, setGame]);

  const legal = useMemo(() => (s && myTurn ? legalActions(s, human) : null), [s, myTurn, human]);

  if (!game || !s || !me) return null;

  const levelInfo = s.config.mode === 'tournament'
    ? (() => {
        const left = handsUntilNextLevel(s);
        return `${t('level')} ${s.level + 1} · ${left !== null ? t('nextLevelIn', { n: left }) : t('lastLevel')}`;
      })()
    : null;

  const busted = s.handOver && me.stack === 0;
  const showSeatInfo = (i: number) => {
    const pos = s.positions[i];
    const key = pos?.startsWith('UTG') ? 'UTG' : pos?.startsWith('MP') ? 'MP' : pos;
    setToast(t(`pos_explain_${key}`));
    setTimeout(() => setToast(null), 3000);
  };

  return (
    <div className="table-screen">
      <header className="table-top">
        <button className="icon-btn" onClick={() => navigate({ name: 'home' })} aria-label={t('leaveTable')}>☰</button>
        <div className="table-meta">
          <span>{t('hand')} #{s.handNumber}</span>
          <span>{t('blinds')} {fmt(s.blinds.sb)}/{fmt(s.blinds.bb)}</span>
          {levelInfo && <span className="level">{levelInfo}</span>}
        </div>
        <span className="street-name">{s.handNumber > 0 ? t(`street_${s.street}`) : ''}</span>
      </header>

      <div className="table-area">
        <TableFelt state={s} humanSeat={human} showResult={showResult} onSeatInfo={showSeatInfo} />
        {toast && <div className="toast" role="status">{toast}</div>}
      </div>

      <div className="table-bottom">
        {!s.handOver && (settings.showStrength || hint) && (
          <CoachPanel state={s} seat={human} hint={hint} showStrength={settings.showStrength} />
        )}

        {myTurn && legal ? (
          <ActionBar state={s} seat={human} legal={legal} onAction={onAction}
            onHint={settings.hintButton ? () => setHint((h) => (h ? null : getHint(s, human, defaultRng))) : undefined}
            hintOpen={!!hint} suggestedTo={hint?.action === 'raise' ? hint.to : undefined} />
        ) : s.handOver ? (
          <div className="action-bar">
            {tourneyOver ? (
              <div className="game-over">
                <h2>{me.place === 1 ? t('youWonTournament') : t('tournamentOver')}</h2>
                {me.place !== 1 && <p>{t('finishedPlace', { place: me.place!, total: s.players.length })}</p>}
                <div className="btn-row">
                  <button className="btn ghost" onClick={() => navigate({ name: 'home' })}>{t('home')}</button>
                  <button className="btn primary" onClick={() => navigate({ name: 'setup' })}>{t('playAgain')}</button>
                </div>
              </div>
            ) : busted && s.config.mode === 'cash' ? (
              <div className="game-over">
                <p>{t('bustedCash')}</p>
                <button className="btn primary wide" onClick={doRebuy}>{t('rebuy', { n: fmt(s.config.startingStack) })}</button>
              </div>
            ) : (
              <div className="btn-row">
                {settings.summary && showResult && (
                  <button className="btn ghost" onClick={() => setSummaryOpen(true)}>{t('showSummary')}</button>
                )}
                <button className="btn primary" onClick={nextHand}>{t('nextHand')}</button>
              </div>
            )}
          </div>
        ) : (
          <div className="action-bar waiting">{t('waiting')}</div>
        )}
      </div>

      {summaryOpen && s.result && (
        <HandSummary state={s} humanSeat={human} decisions={game.decisions}
          onNext={() => { setSummaryOpen(false); if (!tourneyOver && !busted) nextHand(); }}
          nextLabel={tourneyOver || busted ? t('close') : t('nextHand')} />
      )}
    </div>
  );
}

