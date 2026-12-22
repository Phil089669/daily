import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLearning } from '../../src/lib/learning.js';
import { applyMockAttempt, applyQuizAttempt } from '../../src/lib/library.js';

// Default variant in Node is the private app. New grading data must stay in
// the public Dayclear app (/daily/app/) and must not change private data.
test('Private Version: keine Grading-Felder, kein Verlauf, keine KI-Rückmeldung im Quiz', () => {
  const learning = normalizeLearning({ subjects: [{ id: 's1', name: 'Mathematik' }] });
  const attempt = {
    id: 'private-mock',
    libraryId: 'lib-1',
    title: 'Test',
    subjectId: 's1',
    sources: [],
    tasks: [
      {
        id: 'T1',
        topic: 'Ableitungen',
        prompt: 'Leite ab.',
        points: 5,
        answer: '2x',
        userAnswer: '2x',
        earnedPoints: 3,
        feedback: 'Teilweise.',
        criteria: [{ criterion: 'Inhalt', maxPoints: 5, earnedPoints: 3 }],
        grade: 4,
        percent: 60,
        verdict: 'Urteil',
        reason: 'Grund',
        strengths: ['Stärke'],
        improvements: ['Hinweis'],
        example: 'Beispiel',
        empty: false,
      },
    ],
    totalPoints: 5,
    earnedPoints: 3,
    durationMinutes: 30,
    timeUsedSeconds: 60,
    createdAt: '2026-12-22T10:00:00Z',
    completedAt: '2026-12-22T10:01:00Z',
  };

  const afterMock = normalizeLearning(applyMockAttempt(learning, attempt));
  assert.equal('gradeHistory' in afterMock, false);
  assert.equal(afterMock.mockAttempts.length, 1);
  const storedTask = afterMock.mockAttempts[0].tasks[0];
  for (const key of ['criteria', 'grade', 'percent', 'verdict', 'reason', 'strengths', 'improvements', 'example', 'empty']) {
    assert.equal(key in storedTask, false, `privater Mock-Task darf ${key} nicht enthalten`);
  }
  assert.equal(storedTask.feedback, 'Teilweise.');

  const quiz = {
    id: 'private-quiz',
    libraryId: 'lib-2',
    title: 'Quiz',
    subjectId: 's1',
    sources: [],
    questions: [
      {
        id: 'q1',
        type: 'mc',
        topic: 'Ableitungen',
        prompt: 'Ableitung von x²?',
        options: ['2x', 'x'],
        correctIndex: 0,
        answer: '2x',
        explanation: 'Potenzregel.',
        sourceIds: [],
        sourceQuote: '',
        points: 1,
        userAnswer: '2x',
        correct: true,
        earnedPoints: 1,
        aiFeedback: 'Lob.',
      },
    ],
    totalPoints: 1,
    earnedPoints: 1,
    createdAt: '2026-12-22T11:00:00Z',
    completedAt: '2026-12-22T11:01:00Z',
  };
  const afterQuiz = normalizeLearning(applyQuizAttempt(afterMock, quiz, '2026-12-22'));
  assert.equal('gradeHistory' in afterQuiz, false);
  assert.equal(afterQuiz.quizzes.length, 1);
  assert.equal('aiFeedback' in afterQuiz.quizzes[0].questions[0], false);

  // Auch alte/importierte Daten mit neuen Feldern werden in der privaten
  // Version auf die alten Felder bereinigt.
  const imported = normalizeLearning({
    ...afterQuiz,
    gradeHistory: [
      {
        id: 'trainer:x',
        attemptId: 'x',
        kind: 'trainer',
        title: 'Alt',
        subjectId: 's1',
        totalPoints: 5,
        earnedPoints: 3,
        percent: 60,
        grade: 4,
        completedAt: '2026-12-22T10:00:00Z',
        tasks: [],
      },
    ],
    mockAttempts: afterMock.mockAttempts.map((entry) => ({
      ...entry,
      tasks: entry.tasks.map((task) => ({
        ...task,
        criteria: [{ criterion: 'Inhalt', maxPoints: 5, earnedPoints: 3 }],
        verdict: 'Alt',
      })),
    })),
    quizzes: afterQuiz.quizzes.map((entry) => ({
      ...entry,
      questions: entry.questions.map((question) => ({ ...question, aiFeedback: 'Alt' })),
    })),
  });
  assert.equal('gradeHistory' in imported, false);
  assert.equal('criteria' in imported.mockAttempts[0].tasks[0], false);
  assert.equal('verdict' in imported.mockAttempts[0].tasks[0], false);
  assert.equal('aiFeedback' in imported.quizzes[0].questions[0], false);
});
