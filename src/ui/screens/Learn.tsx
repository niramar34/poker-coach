// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/** Learning path map, lesson viewer, quiz and lessons library. */
import { useMemo, useState } from 'react';
import { defaultRng, evaluate, shuffle } from '../../engine';
import { useApp } from '../../state';
import {
  STAGE_COUNT, isStageUnlocked, isStagePassed, starsFor, passMark, difficultyUnlockedBy, generateShowdownQuestions,
} from '../../learn/path';
import type { QuizQuestion } from '../../i18n/types';
import { navigate } from '../router';
import { ScreenHeader, RichText, Example, HandLadder } from '../components/common';
import { sfx } from '../sound';

const Stars = ({ n }: { n: number }) => (
  <span className="stars" aria-label={`${n}/3`}>{[1, 2, 3].map((i) => <span key={i} className={i <= n ? 'on' : ''}>★</span>)}</span>
);

// ---------------------------------------------------------------------------
export function PathScreen() {
  const { t, tr, progress, settings } = useApp();
  return (
    <div className="screen">
      <ScreenHeader title={t('pathTitle')} />
      <ol className="path">
        {tr.lessons.map((lesson, idx) => {
          const stage = idx + 1;
          const unlocked = isStageUnlocked(progress, stage, settings.unlockAll);
          const passed = isStagePassed(progress, stage);
          const diff = difficultyUnlockedBy(stage);
          return (
            <li key={stage} className={`path-node ${passed ? 'passed' : unlocked ? 'open' : 'locked'}`}>
              <div className="node-dot" aria-hidden>{passed ? '✓' : unlocked ? stage : '🔒'}</div>
              <div className="node-body">
                <div className="node-stage">{t('stage', { n: stage })} {passed && <Stars n={progress[stage]?.stars ?? 0} />}</div>
                <h3>{lesson.title}</h3>
                <p>{lesson.summary}</p>
                {diff && <p className="node-unlock">🔓 {t('unlocksDifficulty', { diff: t(`diff_${diff}`) })}</p>}
                {unlocked && (
                  <div className="btn-row">
                    <button className="btn" onClick={() => navigate({ name: 'lesson', stage })}>
                      {passed ? t('reviewLesson') : t('startLesson')}
                    </button>
                    <button className="btn primary" onClick={() => navigate({ name: 'quiz', stage })}>
                      {passed ? t('retakeQuiz') : t('takeQuiz')}
                    </button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------------------
export function LessonScreen({ stage }: { stage: number }) {
  const { t, tr, progress, settings } = useApp();
  const lesson = tr.lessons[stage - 1];
  const [i, setI] = useState(0);
  if (!lesson) return null;
  const card = lesson.cards[i];
  const last = i === lesson.cards.length - 1;
  const canQuiz = isStageUnlocked(progress, stage, settings.unlockAll);
  return (
    <div className="screen lesson">
      <ScreenHeader title={`${t('stage', { n: stage })} · ${lesson.title}`} back={{ name: 'path' }} />
      <div className="dots" aria-label={t('lessonOf', { i: i + 1, n: lesson.cards.length })}>
        {lesson.cards.map((_, k) => <span key={k} className={k === i ? 'on' : k < i ? 'seen' : ''} />)}
      </div>
      <article className="lesson-card" key={i}>
        <h2>{card.title}</h2>
        <RichText text={card.body} />
        {card.ladder && <HandLadder />}
        {card.example && <Example ex={card.example} />}
      </article>
      <div className="btn-row lesson-nav">
        <button className="btn ghost" disabled={i === 0} onClick={() => setI(i - 1)}>{t('prev')}</button>
        {!last && <button className="btn primary" onClick={() => setI(i + 1)}>{t('next')}</button>}
        {last && (canQuiz
          ? <button className="btn primary" onClick={() => navigate({ name: 'quiz', stage })}>{t('toQuiz')}</button>
          : <button className="btn primary" onClick={() => navigate({ name: 'library' })}>{t('done')}</button>)}
      </div>
      {last && !canQuiz && <p className="fine">{t('readOnlyLesson')}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
export function QuizScreen({ stage }: { stage: number }) {
  const { t, tr, progress, setProgress, settings } = useApp();
  const lesson = tr.lessons[stage - 1];
  const questions: QuizQuestion[] = useMemo(() => {
    if (!lesson) return [];
    const base = [...lesson.quiz];
    if (stage === 1) {
      base.push(...generateShowdownQuestions(3, defaultRng, t, (cards) => tr.describeHand(evaluate(cards))));
    }
    return shuffle(base, defaultRng);
  }, [lesson, stage, t, tr]);
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  if (!lesson) return null;
  if (!isStageUnlocked(progress, stage, settings.unlockAll)) {
    return <div className="screen"><ScreenHeader title={lesson.title} back={{ name: 'path' }} /><p className="muted">{t('readOnlyLesson')}</p></div>;
  }

  const total = questions.length;

  if (finished) {
    const stars = starsFor(score, total);
    const passed = stars > 0;
    const diff = difficultyUnlockedBy(stage);
    return (
      <div className="screen quiz-result">
        <ScreenHeader title={t('quizTitle', { title: lesson.title })} back={{ name: 'path' }} />
        <div className="result-card">
          <div className="big-emoji" aria-hidden>{passed ? '🏆' : '📚'}</div>
          <h2>{passed ? t('quizPassed') : t('quizFailed')}</h2>
          <Stars n={stars} />
          <p>{t('quizScore', { score, total })}</p>
          {!passed && <p className="muted">{t('quizNeed', { need: passMark(total) })}</p>}
          {passed && stage < STAGE_COUNT && <p className="unlock">🔓 {t('unlockedNext', { what: `${t('stage', { n: stage + 1 })} — ${tr.lessons[stage].title}` })}</p>}
          {passed && diff && <p className="unlock">🔓 {t('unlockedNext', { what: t(`diff_${diff}`) })}</p>}
        </div>
        <div className="btn-row">
          {!passed && <button className="btn" onClick={() => navigate({ name: 'lesson', stage })}>{t('reviewLesson')}</button>}
          <button className="btn primary" onClick={() => navigate({ name: 'path' })}>{t('learningPath')}</button>
        </div>
      </div>
    );
  }

  const q = questions[idx];
  const answered = picked !== null;
  const choose = (k: number) => {
    if (answered) return;
    setPicked(k);
    if (k === q.answer) { setScore((s) => s + 1); sfx.correct(); } else sfx.wrong();
  };
  const next = () => {
    if (idx + 1 < total) { setIdx(idx + 1); setPicked(null); return; }
    // Finish: save best result.
    const finalStars = starsFor(score, total);
    const prev = progress[stage];
    setProgress({
      ...progress,
      [stage]: {
        passed: (prev?.passed ?? false) || finalStars > 0,
        stars: Math.max(prev?.stars ?? 0, finalStars),
        best: Math.max(prev?.best ?? 0, score),
      },
    });
    if (finalStars > 0) sfx.win();
    setFinished(true);
  };

  return (
    <div className="screen quiz">
      <ScreenHeader title={t('quizTitle', { title: lesson.title })} back={{ name: 'path' }} />
      <div className="quiz-progress"><span style={{ width: `${(idx / total) * 100}%` }} /></div>
      <p className="muted">{t('question', { i: idx + 1, n: total })}</p>
      <h2 className="quiz-q">{q.q}</h2>
      {q.example && <Example ex={q.example} />}
      <div className="options">
        {q.options.map((o, k) => {
          const state = !answered ? '' : k === q.answer ? 'right' : k === picked ? 'wrong' : 'dim';
          return <button key={k} className={`option ${state}`} onClick={() => choose(k)} disabled={answered && state === 'dim'}>{o}</button>;
        })}
      </div>
      {answered && (
        <div className={`feedback ${picked === q.answer ? 'right' : 'wrong'}`} role="status">
          <b>{picked === q.answer ? t('correct') : t('wrong')}</b> {q.explain}
        </div>
      )}
      {answered && <button className="btn primary wide" onClick={next}>{idx + 1 < total ? t('next') : t('seeResult')}</button>}
    </div>
  );
}

// ---------------------------------------------------------------------------
export function LibraryScreen() {
  const { t, tr } = useApp();
  return (
    <div className="screen">
      <ScreenHeader title={t('lessonsLibrary')} />
      <ul className="library">
        {tr.lessons.map((l, i) => (
          <li key={i}>
            <button className="lib-item" onClick={() => navigate({ name: 'lesson', stage: i + 1 })}>
              <span className="lib-num">{i + 1}</span>
              <span><b>{l.title}</b><small>{l.summary}</small></span>
            </button>
          </li>
        ))}
        <li>
          <button className="lib-item" onClick={() => navigate({ name: 'glossary' })}>
            <span className="lib-num">🔤</span>
            <span><b>{t('glossary')}</b></span>
          </button>
        </li>
      </ul>
    </div>
  );
}
