import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import QRCode from 'qrcode';
import { Server } from 'socket.io';
import { nanoid } from 'nanoid';
import { createStore } from './store.js';
import {
  newGame,
  addPlayer,
  submitAnswer,
  skipExpiredQuestion,
  adminSnapshot,
  playerSnapshot
} from './game.js';
import { parseQuestionFile } from './questions.js';

const env=process.env;
if (!env.JWT_SECRET) throw new Error('JWT_SECRET is required.');
const store=await createStore(env);
const app=express(), server=http.createServer(app);
const allowed=(env.CLIENT_ORIGIN||'http://localhost:5173').split(',');
app.use(helmet({crossOriginResourcePolicy:false}));
app.use(cors({origin:allowed,credentials:true}));
app.use(express.json({limit:'1mb'}));
app.use('/api',rateLimit({windowMs:60_000,limit:180}));
const io=new Server(server,{cors:{origin:allowed,methods:['GET','POST']}});
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:5*1024*1024}});
const games=new Map(); // active in-process cache; persisted after every mutation
const adminTokens=new Set();

const fail=(res,e,status=400)=>res.status(status).json({error:e.message||'Request failed'});
const admin=(req,res,next)=>{
  try { const token=(req.headers.authorization||'').replace(/^Bearer /,''); req.admin=jwt.verify(token,env.JWT_SECRET); next(); }
  catch { res.status(401).json({error:'Admin authentication required.'}); }
};
async function getGame(code) {
  let game=games.get(code);
  if (!game) { game=await store.get('games',code); if(game) games.set(code,game); }
  return game;
}
async function save(game) { games.set(game.code,game); await store.put('games',game.code,game); }
function emitAdmin(game) { io.to(`admin:${game.code}`).emit('admin:update',adminSnapshot(game)); }
function emitPlayers(game) { for(const p of game.players) io.to(`player:${p.token}`).emit('player:update',playerSnapshot(game,p)); }
function emitAll(game) { emitAdmin(game); emitPlayers(game); }
function selectRandomQuestions(questions, count) {
  const shuffled = [...questions];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled.slice(0, count);
}

// Automatically skip expired questions for every active player.
setInterval(async () => {
  for (const game of games.values()) {
    if (game.status !== 'running') continue;

    let changed = false;

    for (const player of game.players) {
      if (skipExpiredQuestion(game, player)) {
        changed = true;
      }
    }

    if (changed) {
      try {
        await save(game);
        emitAll(game);
      } catch (error) {
        console.error('Question timer update failed:', error);
      }
    }
  }
}, 1000);

app.get('/api/health',(_,res)=>res.json({ok:true,service:'tug-of-quiz'}));

app.get('/api/question-bank', async (req, res) => {
  try {
    const questions = await store.get('questions', 'bank') || [];

    res.json({
      availableQuestions: questions.length
    });

  } catch (error) {
    fail(res, error, 500);
  }
});

app.get('/api/admin/stats', admin, async (req, res) => {
  try {
    // Step 1: Get all saved games
    const allGames = await store.list('games');

    // Step 2: Calculate total players
    const totalPlayers = allGames.reduce(
      (total, game) => total + game.players.length,
      0
    );

    // Step 3: Count active games
    const activeGames = allGames.filter(
      game => ['running', 'paused'].includes(game.status)
    ).length;

    // Step 4: Count completed games
    const completedGames = allGames.filter(
      game => game.status === 'finished'
    ).length;

    // Step 5: Send the statistics to frontend
    res.json({
      totalPlayers,
      activeGames,
      completedGames
    });

  } catch (error) {
    fail(res, error, 500);
  }
});

app.post('/api/admin/login',async(req,res)=>{
  const {username,password}=req.body||{};
  if(username!==env.ADMIN_USERNAME) return res.status(401).json({error:'Invalid credentials.'});
  const stored=env.ADMIN_PASSWORD_HASH;
  const valid=stored ? await bcrypt.compare(String(password||''),stored) : String(password||'')===env.ADMIN_PASSWORD;
  if(!valid) return res.status(401).json({error:'Invalid credentials.'});
  const token=jwt.sign({sub:username,role:'admin'},env.JWT_SECRET,{expiresIn:'8h'});
  res.json({token});
});
app.post('/api/admin/games',admin,async(req,res)=>{
  try {
    const {maxPlayers=2,questions=[]}=req.body||{};
    if(!Number.isInteger(maxPlayers)||maxPlayers<1||maxPlayers>5) throw new Error('Team size must be between 1 and 5.');
    const game=newGame({maxPlayers,questions,createdBy:req.admin.sub});
    game.code=game.id; await save(game);
    res.status(201).json({game:adminSnapshot(game),joinUrl:`${allowed[0]}/join/${game.code}`,qrDataUrl:await QRCode.toDataURL(`${allowed[0]}/join/${game.code}`)});
  } catch(e){fail(res,e);}
});

app.post('/api/admin/question-bank/upload', admin, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) throw new Error('Choose a CSV or Excel file.');

    const parsed = await parseQuestionFile(req.file);

    const newQuestions = parsed.valid.map(({ errors, ...q }) => q);

    if (!newQuestions.length) {
      throw new Error('No valid questions found in the uploaded file.');
    }

    // Retrieve existing central question bank
    const existingQuestions = await store.get('questions', 'bank') || [];

    // Add newly uploaded questions
    const updatedBank = [...existingQuestions, ...newQuestions];

    // Save permanently
    await store.put('questions', 'bank', updatedBank);

    res.json({
      message: 'Questions uploaded successfully.',
      uploaded: newQuestions.length,
      invalid: parsed.invalid.length,
      totalQuestions: updatedBank.length
    });

  } catch (error) {
    fail(res, error);
  }
});

app.post('/api/admin/question-bank/import-existing', admin, async (req, res) => {
  try {
    const existingQuestions = await store.get('questions', 'bank') || [];

    // Prevent accidental duplicate imports.
    if (existingQuestions.length > 0) {
      throw new Error(
        'The question bank is not empty. Import cancelled to prevent duplicates.'
      );
    }

    const oldQuestions = req.body.questions;

    if (!Array.isArray(oldQuestions) || oldQuestions.length === 0) {
      throw new Error('No questions were received.');
    }

    const convertedQuestions = oldQuestions.map((q, index) => {
      const text = String(q.question ?? q.text ?? '').trim();

      const options = [
        q.optionA ?? q.options?.[0],
        q.optionB ?? q.options?.[1],
        q.optionC ?? q.options?.[2],
        q.optionD ?? q.options?.[3]
      ].map(option => String(option ?? '').trim());

      const correctAnswer = String(
        q.answer ?? q.correctAnswer ?? ''
      ).trim().toUpperCase();

      if (
        !text ||
        options.some(option => !option) ||
        !['A', 'B', 'C', 'D'].includes(correctAnswer)
      ) {
        throw new Error(`Question ${index + 1} has invalid or missing data.`);
      }

      return {
        id: String(q.id ?? nanoid()),
        text,
        options,
        correctAnswer
      };
    });

    await store.put('questions', 'bank', convertedQuestions);

    res.json({
      message: 'Existing questions imported successfully.',
      imported: convertedQuestions.length,
      totalQuestions: convertedQuestions.length
    });

  } catch (error) {
    fail(res, error);
  }
});
app.put('/api/admin/games/:code/questions',admin,async(req,res)=>{
  try {
    const game=await getGame(req.params.code); if(!game) throw new Error('Game not found.');
    if(game.status!=='lobby') throw new Error('Questions cannot be changed after the game starts.');
    const questions=(req.body.questions||[]).filter(q=>q.text&&q.options?.length===4&&['A','B','C','D'].includes(q.correctAnswer));
    if(!questions.length) throw new Error('At least one valid question is required.');
    game.questions=questions; await save(game); res.json({game:adminSnapshot(game)});
  }catch(e){fail(res,e);}
});
app.get('/api/admin/games/:code',admin,async(req,res)=>{
  const game=await getGame(req.params.code); if(!game) return res.status(404).json({error:'Game not found.'});
  res.json({game:adminSnapshot(game),joinUrl:`${allowed[0]}/join/${game.code}`,qrDataUrl:await QRCode.toDataURL(`${allowed[0]}/join/${game.code}`)});
});
app.post('/api/admin/games/:code/:action',admin,async(req,res)=>{
  try {
    const game=await getGame(req.params.code); if(!game) throw new Error('Game not found.');
    const action=req.params.action;
  if (action === 'pause' && game.status === 'running') {
  game.status = 'paused';
  game.pausedAt = Date.now();
}
else if (action === 'resume' && game.status === 'paused') {
  const pauseDuration = Date.now() - game.pausedAt;

  // Do not count paused time against players' question timers.
  game.players.forEach(player => {
    if (player.questionStartedAt) {
      player.questionStartedAt += pauseDuration;
    }
  });

  game.status = 'running';
  game.pausedAt = null;
}
    else if(action==='end'&&['running','paused'].includes(game.status)){
      // Admin-forced end is a cancellation, not a fabricated winner.
      game.status='cancelled'; game.endedAt=Date.now(); game.result={winner:null,scores:{...game.scores},cancelled:true};
    } else throw new Error('Action is not valid for the current game state.');
    await save(game); emitAll(game); res.json({game:adminSnapshot(game)});
  }catch(e){fail(res,e);}
});


app.post('/api/games', async (req, res) => {
  try {
    const { name, team, questionCount, maxPlayers = 2 } = req.body || {};
        if (
      !Number.isInteger(maxPlayers) ||
      maxPlayers < 1 ||
      maxPlayers > 5
    ) {
      throw new Error('Team size must be between 1 and 5.');
    }

    // Retrieve the central question bank
    const questionBank = await store.get('questions', 'bank') || [];

    if (!questionBank.length) {
      throw new Error('No questions available. Please ask the admin to upload questions.');
    }

    // Validate selected question count
    if (
      !Number.isInteger(questionCount) ||
      questionCount < 1 ||
      questionCount > questionBank.length
    ) {
      throw new Error(
        `Choose between 1 and ${questionBank.length} questions.`
      );
    }

    // Randomly select questions from the central bank
    const selectedQuestions = selectRandomQuestions(
      questionBank,
      questionCount
    );

    // Create a new game
    const game = newGame({
  maxPlayers,
  questions: selectedQuestions,
  createdBy: 'player'
});

    game.code = game.id;

    // Automatically register the creator
    const player = addPlayer(game, { name, team });

    await save(game);
    emitAll(game);

    const joinUrl = `${allowed[0]}/join/${game.code}`;

    res.status(201).json({
      token: player.token,
      player: {
        id: player.id,
        name: player.name,
        team: player.team
      },
      game: adminSnapshot(game),
      snapshot: playerSnapshot(game, player),
      joinUrl,
      qrDataUrl: await QRCode.toDataURL(joinUrl)
    });

  } catch (error) {
    fail(res, error);
  }
});


app.post('/api/games/:code/join',async(req,res)=>{
  try {
    const game=await getGame(req.params.code); if(!game) throw new Error('Game code not found.');
    const player = addPlayer(game, req.body || {});
await save(game);
emitAll(game);
    res.status(201).json({token:player.token,player:{id:player.id,name:player.name,team:player.team},snapshot:playerSnapshot(game,player)});
  }catch(e){fail(res,e);}
});
app.get('/api/player/state',async(req,res)=>{
  const token=req.headers['x-player-token'];
  if(!token) return res.status(401).json({error:'Player token required.'});
  const all=await store.list('games');
  const game=[...games.values(),...all].find(g=>g.players.some(p=>p.token===token));
  if(!game) return res.status(404).json({error:'Player session not found.'});
  const player=game.players.find(p=>p.token===token);
  res.json(playerSnapshot(game,player));
});
app.post('/api/player/answer',async(req,res)=>{
  try {
    const token=req.headers['x-player-token']; if(!token) throw new Error('Player token required.');
    const all=await store.list('games');
    const game=[...games.values(),...all].find(g=>g.players.some(p=>p.token===token));
    if(!game) throw new Error('Player session not found.');
    const player=game.players.find(p=>p.token===token);
    const result=submitAnswer(game,player,req.body||{});
    await save(game); emitAll(game);
    const next=playerSnapshot(game,player);
    res.json({
  correct: result.correct,
  skipped: result.skipped || false,
  progress: next.progress,
  total: next.total,
  completed: next.completed,
  next
});
  }catch(e){fail(res,e);}
});
io.on('connection', socket => {

  // Secure admin room
  socket.on('admin:watch', async ({ code, token } = {}) => {
    try {
      const decoded = jwt.verify(token, env.JWT_SECRET);

      if (decoded.role !== 'admin') return;

      const game = await getGame(code);
      if (!game) return;

      socket.join(`admin:${code}`);
    } catch {
      return;
    }
  });

  // Secure player room
  socket.on('player:watch', async ({ code, token } = {}) => {
    try {
      if (!code || !token) return;

      const game = await getGame(code);
      if (!game) return;

      const player = game.players.find(p => p.token === token);
      if (!player) return;

      socket.join(`player:${token}`);
    } catch {
      return;
    }
  });

});
const port=Number(env.PORT||4000);
server.listen(port,()=>console.log(`Tug of Quiz API listening on ${port}`));
