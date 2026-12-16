import { customAlphabet } from 'nanoid';
const codeGen = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 6);
export const QUESTION_TIME_LIMIT_SECONDS = 30;
export function teamsAreFull(game) {
  const teamACount = game.players.filter(
    p => p.team === 'A'
  ).length;

  const teamBCount = game.players.filter(
    p => p.team === 'B'
  ).length;

  return (
    teamACount === game.maxPlayers &&
    teamBCount === game.maxPlayers
  );
}
const shuffle = (items) => {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
export const publicQuestion = (q, index, total) => ({
  id: q.id, text: q.text, options: q.options, number: index + 1, total
});
export const safePlayer = p => ({
  id:p.id, name:p.name, team:p.team, completed:p.answers.length,
  totalQuestions:p.questionOrder.length, joinedAt:p.joinedAt
});
export function newGame({ maxPlayers = 2, questions, createdBy }) {
  if (!Number.isInteger(maxPlayers) || maxPlayers < 1 || maxPlayers > 5) {
    throw new Error('Team size must be between 1 and 5.');
  }

  if (!Array.isArray(questions) || questions.length < 1) {
    throw new Error('Upload at least one valid question.');
  }

  return {
    id: codeGen(),
    code: null,
    status: 'lobby',
    maxPlayers,
    createdBy,
    questions,
    players: [],
    createdAt: Date.now(),
    startedAt: null,
    endedAt: null,
    pausedAt: null,
    ropePosition: 0,
    scores: { A: 0, B: 0 },
    result: null
  };
}
export function addPlayer(game, { name, team }) {
  if (game.status !== 'lobby') throw new Error('This game is no longer accepting players.');
  if (!['A','B'].includes(team)) throw new Error('Choose Team A or Team B.');
  const clean = String(name || '').trim().slice(0,24);
  if (clean.length < 1) throw new Error('Enter a display name.');
  if (game.players.some(p => p.name.toLowerCase() === clean.toLowerCase())) throw new Error('That display name is already used in this game.');
  if (game.players.filter(p => p.team === team).length >= game.maxPlayers) throw new Error(`Team ${team} is full.`);
  const p = { id:crypto.randomUUID(), token:crypto.randomUUID(), name:clean, team, joinedAt:Date.now(), answers:[], questionOrder:[], completedAt:null, startedAt:null, questionStartedAt:null };
  game.players.push(p);

// Automatically start when both teams are full
if (teamsAreFull(game)) {
  startGame(game);
}

return p;
}
export function startGame(game) {
  if (game.status !== 'lobby') {
    throw new Error('Game cannot be started in its current state.');
  }

  if (!teamsAreFull(game)) {
  throw new Error('Both teams must be full before starting.');
}

  const now = Date.now();

  game.players.forEach(p => {
    p.questionOrder = shuffle(game.questions.map(q => q.id));
    p.startedAt = now;
    p.questionStartedAt = now;
  });

  game.status = 'running';
  game.startedAt = now;

  return game;
}
export function skipExpiredQuestion(game, player) {
  if (game.status !== 'running') return false;

  const nextQuestionId = player.questionOrder.find(
    id => !player.answers.some(a => a.questionId === id)
  );

  if (!nextQuestionId || !player.questionStartedAt) return false;

  const timeLimit = QUESTION_TIME_LIMIT_SECONDS * 1000;
  const expired = Date.now() >= player.questionStartedAt + timeLimit;

  if (!expired) return false;

  const now = Date.now();

  player.answers.push({
    questionId: nextQuestionId,
    answer: null,
    correct: false,
    skipped: true,
    submittedAt: now
  });

  if (player.answers.length === player.questionOrder.length) {
    player.completedAt = now;
    player.questionStartedAt = null;
  } else {
    player.questionStartedAt = now;
  }

  if (
    game.players.every(
      p => p.answers.length === p.questionOrder.length
    )
  ) {
    finishGame(game);
  }

  return true;
}
export function submitAnswer(game, player, { questionId, answer }) {
  if (game.status !== 'running') {
    throw new Error('The game is not accepting answers.');
  }

  // Check the timer before accepting an answer.
  if (skipExpiredQuestion(game, player)) {
    return {
      correct: false,
      skipped: true,
      completed: player.answers.length,
      total: player.questionOrder.length,
      game
    };
  }

  const currentQuestionId = player.questionOrder.find(
    id => !player.answers.some(a => a.questionId === id)
  );

  if (questionId !== currentQuestionId) {
    throw new Error('This is not your current question.');
  }

  const question = game.questions.find(q => q.id === questionId);

  if (!question || !['A', 'B', 'C', 'D'].includes(answer)) {
    throw new Error('Invalid answer submission.');
  }

  const submittedAt = Date.now();
  const correct = answer === question.correctAnswer;

  player.answers.push({
    questionId,
    answer,
    correct,
    skipped: false,
    submittedAt
  });

  if (player.answers.length === player.questionOrder.length) {
    player.completedAt = submittedAt;
    player.questionStartedAt = null;
  } else {
    player.questionStartedAt = submittedAt;
  }

  game.scores[player.team] += correct ? 1 : 0;

  const diff = game.scores.B - game.scores.A;
  const max = Math.max(1, game.players.length * game.questions.length);

  game.ropePosition = Math.max(-1, Math.min(1, diff / max));

  if (
    game.players.every(
      p => p.answers.length === p.questionOrder.length
    )
  ) {
    finishGame(game);
  }

  return {
    correct,
    skipped: false,
    completed: player.answers.length,
    total: player.questionOrder.length,
    game
  };
}

export function finishGame(game) {
  game.status = 'finished';
  game.endedAt = Date.now();

  const timeA = game.players
    .filter(p => p.team === 'A')
    .reduce((s, p) => s + (p.completedAt - p.startedAt), 0);

  const timeB = game.players
    .filter(p => p.team === 'B')
    .reduce((s, p) => s + (p.completedAt - p.startedAt), 0);

  let winner = null;

  if (game.scores.A > game.scores.B) {
    winner = 'A';
  } else if (game.scores.B > game.scores.A) {
    winner = 'B';
  }

  game.result = {
    winner,
    scores: { ...game.scores },
    totalTimeMs: { A: timeA, B: timeB },
    finishedAt: game.endedAt
  };

  game.ropePosition =
    winner === 'A' ? -1 :
    winner === 'B' ? 1 : 0;
}

export function adminSnapshot(game) {
  return {
    id:game.id, code:game.code, status:game.status, maxPlayers:game.maxPlayers,
    teams:{ A:game.players.filter(p=>p.team==='A').map(safePlayer), B:game.players.filter(p=>p.team==='B').map(safePlayer) },
    scores:game.scores, answered:{A:game.players.filter(p=>p.team==='A').reduce((s,p)=>s+p.answers.length,0),B:game.players.filter(p=>p.team==='B').reduce((s,p)=>s+p.answers.length,0)},
    totalPossible:{A:game.players.filter(p=>p.team==='A').length*game.questions.length,B:game.players.filter(p=>p.team==='B').length*game.questions.length},
    ropePosition:game.ropePosition, result:game.result, questionCount:game.questions.length
  };
}


export function playerSnapshot(game, player) {
  const next = player.questionOrder.find(
    id => !player.answers.some(a => a.questionId === id)
  );

  const q = next
    ? game.questions.find(x => x.id === next)
    : null;

  return {
    gameCode: game.code,
    status: game.status,

    player: {
      id: player.id,
      name: player.name,
      team: player.team
    },

    progress: player.answers.length,
    total: player.questionOrder.length,

    question: q
      ? publicQuestion(q, player.answers.length, player.questionOrder.length)
      : null,

    completed: player.answers.length === player.questionOrder.length,

    // Send final game result to every player
    result: game.result,

    // Send live scores
    scores: game.scores,

    // Send rope position
    ropePosition: game.ropePosition,
    questionStartedAt: player.questionStartedAt,

questionEndsAt: player.questionStartedAt
  ? player.questionStartedAt + QUESTION_TIME_LIMIT_SECONDS * 1000
  : null,

timeLimitSeconds: QUESTION_TIME_LIMIT_SECONDS,
  };
}
