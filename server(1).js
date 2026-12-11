const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { Chess } = require('chess.js');
const crypto = require('crypto');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  pingInterval: 10000,
  pingTimeout: 20000
});

const PORT = process.env.PORT || 3000;

const BLOCKED_FILES = new Set([
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/render.yaml',
  '/.gitignore'
]);

app.use((req, res, next) => {
  if (BLOCKED_FILES.has(req.path) || req.path.startsWith('/node_modules')) {
    return res.status(404).end();
  }
  next();
});

app.use(express.static(__dirname));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', rooms: rooms.size, uptime: process.uptime() });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

const ALLOWED_MINUTES = new Set([1, 3, 5, 10, 15, 30]);
const ALLOWED_INCREMENTS = new Set([0, 1, 2, 3, 5, 10, 15, 30]);

const rooms = new Map();

function generateRoomCode() {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code = '';
  do {
    code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += alphabet[bytes[i] % alphabet.length];
    }
  } while (rooms.has(code));
  return code;
}

function generateToken() {
  return crypto.randomBytes(16).toString('hex');
}

function sanitizeName(name, fallback) {
  if (typeof name !== 'string') return fallback;
  const cleaned = name.trim().replace(/[<>]/g, '').slice(0, 24);
  return cleaned || fallback;
}

function computeCapturedPieces(game) {
  const initial = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const current = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0 }
  };

  const board = game.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (sq && sq.type !== 'k') {
        current[sq.color][sq.type]++;
      }
    }
  }

  const byWhite = [];
  const byBlack = [];
  const order = ['q', 'r', 'b', 'n', 'p'];
  const values = { q: 9, r: 5, b: 3, n: 3, p: 1 };

  let whiteMaterial = 0;
  let blackMaterial = 0;

  for (const type of order) {
    whiteMaterial += current.w[type] * values[type];
    blackMaterial += current.b[type] * values[type];

    const missingBlack = Math.max(0, initial[type] - current.b[type]);
    for (let i = 0; i < missingBlack; i++) byWhite.push(type);

    const missingWhite = Math.max(0, initial[type] - current.w[type]);
    for (let i = 0; i < missingWhite; i++) byBlack.push(type);
  }

  return {
    byWhite,
    byBlack,
    whiteAdvantage: Math.max(0, whiteMaterial - blackMaterial),
    blackAdvantage: Math.max(0, blackMaterial - whiteMaterial)
  };
}

function computeLegalMovesMap(game) {
  const verboseMoves = game.moves({ verbose: true });
  const map = {};
  for (const m of verboseMoves) {
    if (!map[m.from]) map[m.from] = [];
    const existing = map[m.from].find((item) => item.to === m.to);
    if (!existing) {
      map[m.from].push({
        to: m.to,
        promotion: Boolean(m.promotion),
        capture: Boolean(m.captured) || m.flags.includes('e')
      });
    }
  }
  return map;
}

function getLiveClocks(room, now = Date.now()) {
  if (room.status !== 'playing' || !room.lastTurnStartedAt) {
    return {
      whiteTimeMs: Math.max(0, Math.round(room.whiteTimeMs)),
      blackTimeMs: Math.max(0, Math.round(room.blackTimeMs))
    };
  }
  const turn = room.game.turn();
  const elapsed = Math.max(0, now - room.lastTurnStartedAt);
  const whiteTimeMs = turn === 'w' ? Math.max(0, room.whiteTimeMs - elapsed) : room.whiteTimeMs;
  const blackTimeMs = turn === 'b' ? Math.max(0, room.blackTimeMs - elapsed) : room.blackTimeMs;
  return {
    whiteTimeMs: Math.round(whiteTimeMs),
    blackTimeMs: Math.round(blackTimeMs)
  };
}

function buildStateForColor(room, myColor) {
  const now = Date.now();
  const clocks = getLiveClocks(room, now);
  const turn = room.game.turn();
  const historyVerbose = room.game.history({ verbose: true });
  const historySan = historyVerbose.map((m) => m.san);
  const captured = computeCapturedPieces(room.game);
  const legalMoves = room.status === 'playing' ? computeLegalMovesMap(room.game) : {};

  return {
    roomCode: room.code,
    hasPasscode: Boolean(room.passcode),
    myColor,
    status: room.status,
    turn,
    fen: room.game.fen(),
    pgn: room.status === 'finished' ? room.game.pgn() : '',
    history: historySan,
    lastMove: room.lastMove,
    inCheck: room.game.inCheck(),
    legalMoves,
    captured,
    timeControl: {
      minutes: room.minutes,
      increment: room.increment
    },
    clocks: {
      whiteTimeMs: clocks.whiteTimeMs,
      blackTimeMs: clocks.blackTimeMs,
      serverNow: now
    },
    players: {
      w: room.players.w
        ? { name: room.players.w.name, connected: room.players.w.connected }
        : null,
      b: room.players.b
        ? { name: room.players.b.name, connected: room.players.b.connected }
        : null
    },
    drawOffer: room.drawOffer,
    undoRequest: room.undoRequest,
    rematchVotes: room.rematchVotes,
    winner: room.winner,
    resultReason: room.resultReason
  };
}

function broadcastRoomState(room) {
  room.updatedAt = Date.now();
  if (room.players.w && room.players.w.socketId) {
    io.to(room.players.w.socketId).emit('roomState', buildStateForColor(room, 'w'));
  }
  if (room.players.b && room.players.b.socketId) {
    io.to(room.players.b.socketId).emit('roomState', buildStateForColor(room, 'b'));
  }
}

function findPlayerSeatBySocket(room, socketId) {
  if (room.players.w && room.players.w.socketId === socketId) return 'w';
  if (room.players.b && room.players.b.socketId === socketId) return 'b';
  return null;
}

function startNewMatchInRoom(room) {
  room.game = new Chess();
  room.status = 'playing';
  room.whiteTimeMs = room.initialTimeMs;
  room.blackTimeMs = room.initialTimeMs;
  room.lastTurnStartedAt = Date.now();
  room.lastMove = null;
  room.drawOffer = null;
  room.undoRequest = null;
  room.rematchVotes = { w: false, b: false };
  room.winner = null;
  room.resultReason = null;
  room.cachedAnalysis = null;
}

// ============================================================================
// BUILT-IN CHESS POSITION & MOVE ANALYZER (PeSTO Tables + Alpha-Beta Search)
// ============================================================================
const PIECE_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

// Tables from White's perspective (row 0 = rank 8, row 7 = rank 1)
const PST = {
  p: [
    [  0,  0,  0,  0,  0,  0,  0,  0],
    [ 50, 50, 50, 50, 50, 50, 50, 50],
    [ 10, 10, 20, 30, 30, 20, 10, 10],
    [  5,  5, 10, 25, 25, 10,  5,  5],
    [  0,  0,  0, 20, 20,  0,  0,  0],
    [  5, -5,-10,  0,  0,-10, -5,  5],
    [  5, 10, 10,-20,-20, 10, 10,  5],
    [  0,  0,  0,  0,  0,  0,  0,  0]
  ],
  n: [
    [-50,-40,-30,-30,-30,-30,-40,-50],
    [-40,-20,  0,  0,  0,  0,-20,-40],
    [-30,  0, 10, 15, 15, 10,  0,-30],
    [-30,  5, 15, 20, 20, 15,  5,-30],
    [-30,  0, 15, 20, 20, 15,  0,-30],
    [-30,  5, 10, 15, 15, 10,  5,-30],
    [-40,-20,  0,  5,  5,  0,-20,-40],
    [-50,-40,-30,-30,-30,-30,-40,-50]
  ],
  b: [
    [-20,-10,-10,-10,-10,-10,-10,-20],
    [-10,  0,  0,  0,  0,  0,  0,-10],
    [-10,  0,  5, 10, 10,  5,  0,-10],
    [-10,  5,  5, 10, 10,  5,  5,-10],
    [-10,  0, 10, 10, 10, 10,  0,-10],
    [-10, 10, 10, 10, 10, 10, 10,-10],
    [-10,  5,  0,  0,  0,  0,  5,-10],
    [-20,-10,-10,-10,-10,-10,-10,-20]
  ],
  r: [
    [  0,  0,  0,  0,  0,  0,  0,  0],
    [  5, 10, 10, 10, 10, 10, 10,  5],
    [ -5,  0,  0,  0,  0,  0,  0, -5],
    [ -5,  0,  0,  0,  0,  0,  0, -5],
    [ -5,  0,  0,  0,  0,  0,  0, -5],
    [ -5,  0,  0,  0,  0,  0,  0, -5],
    [ -5,  0,  0,  0,  0,  0,  0, -5],
    [  0,  0,  0,  5,  5,  0,  0,  0]
  ],
  q: [
    [-20,-10,-10, -5, -5,-10,-10,-20],
    [-10,  0,  0,  0,  0,  0,  0,-10],
    [-10,  0,  5,  5,  5,  5,  0,-10],
    [ -5,  0,  5,  5,  5,  5,  0, -5],
    [  0,  0,  5,  5,  5,  5,  0, -5],
    [-10,  5,  5,  5,  5,  5,  0,-10],
    [-10,  0,  5,  0,  0,  0,  0,-10],
    [-20,-10,-10, -5, -5,-10,-10,-20]
  ],
  k: [
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-20,-30,-30,-40,-40,-30,-30,-20],
    [-10,-20,-20,-20,-20,-20,-20,-10],
    [ 20, 20,  0,  0,  0,  0, 20, 20],
    [ 20, 30, 10,  0,  0, 10, 30, 20]
  ],
  k_end: [
    [-50,-40,-30,-20,-20,-30,-40,-50],
    [-30,-20,-10,  0,  0,-10,-20,-30],
    [-30,-10, 20, 30, 30, 20,-10,-30],
    [-30,-10, 30, 40, 40, 30,-10,-30],
    [-30,-10, 30, 40, 40, 30,-10,-30],
    [-30,-10, 20, 30, 30, 20,-10,-30],
    [-30,-30,  0,  0,  0,  0,-30,-30],
    [-50,-30,-30,-30,-30,-30,-30,-50]
  ]
};

function evaluatePositionWhiteCp(game) {
  if (game.isCheckmate()) {
    return game.turn() === 'w' ? -29000 : 29000;
  }
  if (game.isDraw() || game.isStalemate() || game.isThreefoldRepetition() || game.isInsufficientMaterial()) {
    return 0;
  }

  const board = game.board();
  let whiteMat = 0;
  let blackMat = 0;
  let score = 0;
  let whiteBishops = 0;
  let blackBishops = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;
      if (sq.type !== 'k') {
        if (sq.color === 'w') whiteMat += PIECE_VALUES[sq.type];
        else blackMat += PIECE_VALUES[sq.type];
      }
      if (sq.type === 'b') {
        if (sq.color === 'w') whiteBishops++;
        else blackBishops++;
      }
    }
  }

  const isEndgame = whiteMat + blackMat <= 2600;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;
      const baseVal = PIECE_VALUES[sq.type];
      const tableKey = sq.type === 'k' && isEndgame ? 'k_end' : sq.type;
      const pstRow = sq.color === 'w' ? r : 7 - r;
      const posVal = PST[tableKey][pstRow][c];

      if (sq.color === 'w') {
        score += baseVal + posVal;
      } else {
        score -= baseVal + posVal;
      }
    }
  }

  // Bishop pair bonus
  if (whiteBishops >= 2) score += 35;
  if (blackBishops >= 2) score -= 35;

  return score;
}

function scoreMoveOrdering(m) {
  let s = 0;
  if (m.captured) {
    s += 10 * PIECE_VALUES[m.captured] - PIECE_VALUES[m.piece];
  }
  if (m.promotion) {
    s += PIECE_VALUES[m.promotion];
  }
  if (m.san && (m.san.includes('+') || m.san.includes('#'))) {
    s += 60;
  }
  return s;
}

function quiescence(game, alpha, beta, maximizingWhite, qDepth) {
  const standPat = evaluatePositionWhiteCp(game);
  if (qDepth >= 2) return standPat;

  if (maximizingWhite) {
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
    const moves = game.moves({ verbose: true }).filter((m) => m.captured || m.promotion);
    moves.sort((a, b) => scoreMoveOrdering(b) - scoreMoveOrdering(a));
    for (const m of moves) {
      game.move(m);
      const score = quiescence(game, alpha, beta, false, qDepth + 1);
      game.undo();
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  } else {
    if (standPat <= alpha) return alpha;
    if (standPat < beta) beta = standPat;
    const moves = game.moves({ verbose: true }).filter((m) => m.captured || m.promotion);
    moves.sort((a, b) => scoreMoveOrdering(b) - scoreMoveOrdering(a));
    for (const m of moves) {
      game.move(m);
      const score = quiescence(game, alpha, beta, true, qDepth + 1);
      game.undo();
      if (score <= alpha) return alpha;
      if (score < beta) beta = score;
    }
    return beta;
  }
}

function alphaBeta(game, depth, alpha, beta, maximizingWhite, deadlineMs) {
  if (depth === 0 || game.isGameOver() || Date.now() > deadlineMs) {
    if (game.isGameOver()) return evaluatePositionWhiteCp(game);
    return quiescence(game, alpha, beta, maximizingWhite, 0);
  }

  const moves = game.moves({ verbose: true });
  moves.sort((a, b) => scoreMoveOrdering(b) - scoreMoveOrdering(a));

  if (maximizingWhite) {
    let best = -Infinity;
    for (const m of moves) {
      game.move(m);
      const val = alphaBeta(game, depth - 1, alpha, beta, false, deadlineMs);
      game.undo();
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      game.move(m);
      const val = alphaBeta(game, depth - 1, alpha, beta, true, deadlineMs);
      game.undo();
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

function findBestMoveAndEval(fen, maxDepth = 2, budgetMs = 45) {
  const game = new Chess(fen);
  const turn = game.turn();
  const maximizingWhite = turn === 'w';
  const moves = game.moves({ verbose: true });

  if (moves.length === 0) {
    return {
      evalWhiteCp: evaluatePositionWhiteCp(game),
      bestMove: null
    };
  }

  moves.sort((a, b) => scoreMoveOrdering(b) - scoreMoveOrdering(a));
  const deadlineMs = Date.now() + budgetMs;

  let bestMove = moves[0];
  let bestScore = maximizingWhite ? -Infinity : Infinity;

  // Iterative deepening (depth 1 -> maxDepth) so we always have a solid result within budget
  for (let d = 1; d <= maxDepth; d++) {
    if (d > 1 && Date.now() > deadlineMs) break;
    let iterBestMove = moves[0];
    let iterBestScore = maximizingWhite ? -Infinity : Infinity;
    let alpha = -Infinity;
    let beta = Infinity;

    for (const m of moves) {
      game.move(m);
      const score = alphaBeta(game, d - 1, alpha, beta, !maximizingWhite, deadlineMs);
      game.undo();

      if (maximizingWhite) {
        if (score > iterBestScore) {
          iterBestScore = score;
          iterBestMove = m;
        }
        if (iterBestScore > alpha) alpha = iterBestScore;
      } else {
        if (score < iterBestScore) {
          iterBestScore = score;
          iterBestMove = m;
        }
        if (iterBestScore < beta) beta = iterBestScore;
      }

      if (d > 1 && Date.now() > deadlineMs) break;
    }

    bestMove = iterBestMove;
    bestScore = iterBestScore;

    // Put best move first for next iteration
    const idx = moves.indexOf(bestMove);
    if (idx > 0) {
      moves.splice(idx, 1);
      moves.unshift(bestMove);
    }
  }

  // Compute second-best move score on final iteration if multiple legal moves exist
  let secondBestScore = bestScore;
  if (moves.length > 1) {
    let secondBest = maximizingWhite ? -Infinity : Infinity;
    for (let i = 1; i < Math.min(moves.length, 8); i++) {
      const m = moves[i];
      game.move(m);
      const s = alphaBeta(game, 0, -Infinity, Infinity, !maximizingWhite, Date.now() + 8);
      game.undo();
      if (maximizingWhite) {
        if (s > secondBest) secondBest = s;
      } else {
        if (s < secondBest) secondBest = s;
      }
    }
    if (Number.isFinite(secondBest)) secondBestScore = secondBest;
  }

  return {
    evalWhiteCp: bestScore,
    secondBestEvalWhiteCp: secondBestScore,
    bestMove: {
      from: bestMove.from,
      to: bestMove.to,
      san: bestMove.san,
      promotion: bestMove.promotion || null
    }
  };
}

function cpToWinPercent(whiteCp) {
  const clamped = Math.max(-1200, Math.min(1200, whiteCp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

function isTacticalSacrificeMove(fenBefore, move) {
  try {
    const temp = new Chess(fenBefore);
    const movingPiece = temp.get(move.from);
    if (!movingPiece || movingPiece.type === 'p' || movingPiece.type === 'k') return false;

    const targetPiece = temp.get(move.to);
    const capturedVal = targetPiece ? PIECE_VALUES[targetPiece.type] : 0;
    const movingVal = PIECE_VALUES[movingPiece.type];

    // Moving a higher-value piece onto a square where it wasn't simply trading equally
    if (movingVal <= capturedVal + 50) return false;

    const applied = temp.move({ from: move.from, to: move.to, promotion: move.promotion || 'q' });
    if (!applied) return false;

    // Check if opponent can immediately capture the moved piece on its destination square
    const oppReplies = temp.moves({ verbose: true });
    return oppReplies.some((r) => r.to === move.to);
  } catch (e) {
    return false;
  }
}

function classifyMoveQuality(winPctLoss, isPlayedBest, moveIndex, ctx = {}) {
  const { isSacrifice = false, playerWinBefore = 50, playerWinAfter = 50, secondBestGap = 0 } = ctx;

  // Brilliant (!!): Best/near-best tactical sacrifice that maintains a strong/winning position (not already completely winning by >92%)
  if ((isPlayedBest || winPctLoss <= 1.5) && isSacrifice && playerWinAfter >= 55 && playerWinBefore <= 92 && moveIndex >= 4) {
    return { key: 'brilliant', label: 'Brilliant', symbol: '!!' };
  }

  // Great (!): Only strong move finding a crucial advantage or saving a tough spot (clearly outperforming the 2nd-best move)
  if ((isPlayedBest || winPctLoss <= 1.0) && secondBestGap >= 9.5 && playerWinAfter >= 48 && moveIndex >= 6) {
    return { key: 'great', label: 'Great', symbol: '!' };
  }

  if (isPlayedBest || winPctLoss <= 1.2) {
    return { key: 'best', label: 'Best', symbol: '★' };
  }
  if (moveIndex < 6 && winPctLoss <= 4.5) {
    return { key: 'book', label: 'Book', symbol: '📖' };
  }
  if (winPctLoss <= 3.5) {
    return { key: 'excellent', label: 'Excellent', symbol: '✓' };
  }
  if (winPctLoss <= 7.5) {
    return { key: 'good', label: 'Good', symbol: '•' };
  }
  if (winPctLoss <= 14.0) {
    return { key: 'inaccuracy', label: 'Inaccuracy', symbol: '?!' };
  }
  if (winPctLoss <= 24.0) {
    return { key: 'mistake', label: 'Mistake', symbol: '?' };
  }
  return { key: 'blunder', label: 'Blunder', symbol: '??' };
}

function moveAccuracyFromWinLoss(winPctLoss) {
  if (winPctLoss <= 0.5) return 100;
  const raw = 103.1668 * Math.exp(-0.04354 * winPctLoss) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

async function runFullGameAnalysis(verboseHistory) {
  const replay = new Chess();
  const startFen = replay.fen();

  const positions = [{ fen: startFen, move: null }];
  for (const m of verboseHistory) {
    const applied = replay.move({ from: m.from, to: m.to, promotion: m.promotion || 'q' });
    if (!applied) break;
    positions.push({
      fen: replay.fen(),
      move: {
        from: applied.from,
        to: applied.to,
        san: applied.san,
        color: applied.color,
        promotion: applied.promotion || null
      }
    });
  }

  // Evaluate each position yielding back to event loop so live games never lag
  const evals = [];
  for (let i = 0; i < positions.length; i++) {
    const res = findBestMoveAndEval(positions[i].fen, 2, 35);
    evals.push(res);
    await new Promise((resolve) => setImmediate(resolve));
  }

  const counts = {
    w: { brilliant: 0, great: 0, best: 0, book: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
    b: { brilliant: 0, great: 0, best: 0, book: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 }
  };
  const accSamples = { w: [], b: [] };

  const movesAnalysis = [];
  for (let i = 0; i < positions.length - 1; i++) {
    const move = positions[i + 1].move;
    const before = evals[i];
    const after = evals[i + 1];

    const whiteWinBefore = cpToWinPercent(before.evalWhiteCp);
    const whiteWinAfter = cpToWinPercent(after.evalWhiteCp);

    const playerWinBefore = move.color === 'w' ? whiteWinBefore : 100 - whiteWinBefore;
    const playerWinAfter = move.color === 'w' ? whiteWinAfter : 100 - whiteWinAfter;
    const winPctLoss = Math.max(0, playerWinBefore - playerWinAfter);

    const isPlayedBest =
      before.bestMove &&
      before.bestMove.from === move.from &&
      before.bestMove.to === move.to &&
      (before.bestMove.promotion || null) === (move.promotion || null);

    const secondWinWhite = cpToWinPercent(
      before.secondBestEvalWhiteCp !== undefined ? before.secondBestEvalWhiteCp : before.evalWhiteCp
    );
    const secondPlayerWin = move.color === 'w' ? secondWinWhite : 100 - secondWinWhite;
    const secondBestGap = Math.max(0, playerWinBefore - secondPlayerWin);
    const isSacrifice = isTacticalSacrificeMove(positions[i].fen, move);

    const classification = classifyMoveQuality(winPctLoss, isPlayedBest, i, {
      isSacrifice,
      playerWinBefore,
      playerWinAfter,
      secondBestGap
    });
    counts[move.color][classification.key]++;
    accSamples[move.color].push(moveAccuracyFromWinLoss(winPctLoss));

    movesAnalysis.push({
      ply: i + 1,
      moveNumber: Math.floor(i / 2) + 1,
      color: move.color,
      san: move.san,
      from: move.from,
      to: move.to,
      fenAfter: positions[i + 1].fen,
      evalWhiteCp: after.evalWhiteCp,
      bestMove: before.bestMove,
      classification
    });
  }

  const avg = (arr) => (arr.length === 0 ? 100 : Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10);

  return {
    startFen,
    initialEvalWhiteCp: evals[0] ? evals[0].evalWhiteCp : 25,
    whiteAccuracy: avg(accSamples.w),
    blackAccuracy: avg(accSamples.b),
    counts,
    moves: movesAnalysis
  };
}

// ============================================================================
// SERVER CLOCK LOOP
// ============================================================================
let tickCounter = 0;
setInterval(() => {
  const now = Date.now();
  tickCounter++;
  const shouldEmitSync = tickCounter % 10 === 0;

  for (const [code, room] of rooms.entries()) {
    if (now - room.updatedAt > 4 * 60 * 60 * 1000) {
      rooms.delete(code);
      continue;
    }

    if (room.status !== 'playing') continue;

    const clocks = getLiveClocks(room, now);
    if (clocks.whiteTimeMs <= 0) {
      room.whiteTimeMs = 0;
      room.status = 'finished';
      room.winner = 'b';
      room.resultReason = 'timeout';
      room.drawOffer = null;
      room.undoRequest = null;
      broadcastRoomState(room);
      continue;
    }

    if (clocks.blackTimeMs <= 0) {
      room.blackTimeMs = 0;
      room.status = 'finished';
      room.winner = 'w';
      room.resultReason = 'timeout';
      room.drawOffer = null;
      room.undoRequest = null;
      broadcastRoomState(room);
      continue;
    }

    if (shouldEmitSync) {
      io.to(code).emit('clockSync', {
        whiteTimeMs: clocks.whiteTimeMs,
        blackTimeMs: clocks.blackTimeMs,
        turn: room.game.turn(),
        serverNow: now
      });
    }
  }
}, 100);

io.on('connection', (socket) => {
  let boundRoomCode = null;

  socket.on('createRoom', (payload = {}, callback) => {
    try {
      const minutes = Number(payload.minutes);
      const increment = Number(payload.increment);
      if (!ALLOWED_MINUTES.has(minutes) || !ALLOWED_INCREMENTS.has(increment)) {
        return callback?.({ ok: false, error: 'Invalid time control selected.' });
      }

      const playerName = sanitizeName(payload.name, 'Player 1');
      const preferredColor = payload.color === 'b' ? 'b' : payload.color === 'w' ? 'w' : Math.random() < 0.5 ? 'w' : 'b';
      const passcode = typeof payload.passcode === 'string' ? payload.passcode.trim().slice(0, 20) : '';

      const code = generateRoomCode();
      const playerToken = generateToken();
      const initialTimeMs = minutes * 60 * 1000;
      const incrementMs = increment * 1000;

      const room = {
        code,
        passcode,
        minutes,
        increment,
        initialTimeMs,
        incrementMs,
        game: new Chess(),
        status: 'waiting',
        whiteTimeMs: initialTimeMs,
        blackTimeMs: initialTimeMs,
        lastTurnStartedAt: null,
        lastMove: null,
        drawOffer: null,
        undoRequest: null,
        rematchVotes: { w: false, b: false },
        winner: null,
        resultReason: null,
        cachedAnalysis: null,
        updatedAt: Date.now(),
        players: {
          w: null,
          b: null
        }
      };

      room.players[preferredColor] = {
        token: playerToken,
        name: playerName,
        socketId: socket.id,
        connected: true
      };

      rooms.set(code, room);
      boundRoomCode = code;
      socket.join(code);

      callback?.({
        ok: true,
        roomCode: code,
        playerToken,
        myColor: preferredColor
      });

      broadcastRoomState(room);
    } catch (err) {
      callback?.({ ok: false, error: 'Could not create room. Please try again.' });
    }
  });

  socket.on('joinRoom', (payload = {}, callback) => {
    try {
      const code = typeof payload.roomCode === 'string' ? payload.roomCode.trim().toUpperCase() : '';
      const room = rooms.get(code);
      if (!room) {
        return callback?.({ ok: false, error: 'Room not found. Check the room code or invitation link.' });
      }

      const providedToken = typeof payload.playerToken === 'string' ? payload.playerToken : '';

      let existingSeat = null;
      if (providedToken) {
        if (room.players.w && room.players.w.token === providedToken) existingSeat = 'w';
        else if (room.players.b && room.players.b.token === providedToken) existingSeat = 'b';
      }

      if (existingSeat) {
        room.players[existingSeat].socketId = socket.id;
        room.players[existingSeat].connected = true;
        if (payload.name) {
          room.players[existingSeat].name = sanitizeName(payload.name, room.players[existingSeat].name);
        }
        boundRoomCode = code;
        socket.join(code);

        callback?.({
          ok: true,
          roomCode: code,
          playerToken: providedToken,
          myColor: existingSeat,
          reconnected: true
        });

        broadcastRoomState(room);
        return;
      }

      const openSeat = !room.players.w ? 'w' : !room.players.b ? 'b' : null;
      if (!openSeat) {
        return callback?.({
          ok: false,
          error: 'This private room is already full (2/2 players). Unauthorized entry is blocked.'
        });
      }

      if (room.passcode) {
        const suppliedPasscode = typeof payload.passcode === 'string' ? payload.passcode.trim() : '';
        if (suppliedPasscode !== room.passcode) {
          return callback?.({
            ok: false,
            requiresPasscode: true,
            error: suppliedPasscode ? 'Incorrect room passcode.' : 'This private room requires a passcode.'
          });
        }
      }

      const playerName = sanitizeName(payload.name, 'Player 2');
      const playerToken = generateToken();

      room.players[openSeat] = {
        token: playerToken,
        name: playerName,
        socketId: socket.id,
        connected: true
      };

      boundRoomCode = code;
      socket.join(code);

      startNewMatchInRoom(room);

      callback?.({
        ok: true,
        roomCode: code,
        playerToken,
        myColor: openSeat
      });

      broadcastRoomState(room);
    } catch (err) {
      callback?.({ ok: false, error: 'Failed to join room.' });
    }
  });

  socket.on('makeMove', (payload = {}, callback) => {
    try {
      if (!boundRoomCode) return callback?.({ ok: false, error: 'Not in a room.' });
      const room = rooms.get(boundRoomCode);
      if (!room || room.status !== 'playing') {
        return callback?.({ ok: false, error: 'Game is not active.' });
      }

      const seat = findPlayerSeatBySocket(room, socket.id);
      if (!seat || seat !== room.game.turn()) {
        return callback?.({ ok: false, error: 'It is not your turn.' });
      }

      const now = Date.now();
      const elapsed = Math.max(0, now - room.lastTurnStartedAt);
      const currentRemaining = seat === 'w' ? room.whiteTimeMs - elapsed : room.blackTimeMs - elapsed;

      if (currentRemaining <= 0) {
        if (seat === 'w') room.whiteTimeMs = 0;
        else room.blackTimeMs = 0;
        room.status = 'finished';
        room.winner = seat === 'w' ? 'b' : 'w';
        room.resultReason = 'timeout';
        broadcastRoomState(room);
        return callback?.({ ok: false, error: 'Time expired.' });
      }

      const from = typeof payload.from === 'string' ? payload.from : '';
      const to = typeof payload.to === 'string' ? payload.to : '';
      const promotion = ['q', 'r', 'b', 'n'].includes(payload.promotion) ? payload.promotion : 'q';

      let moveResult = null;
      try {
        moveResult = room.game.move({ from, to, promotion });
      } catch (e) {
        moveResult = null;
      }

      if (!moveResult) {
        return callback?.({ ok: false, error: 'Illegal move.' });
      }

      let gameEnded = false;
      if (room.game.isCheckmate()) {
        room.status = 'finished';
        room.winner = seat;
        room.resultReason = 'checkmate';
        gameEnded = true;
      } else if (room.game.isStalemate()) {
        room.status = 'finished';
        room.winner = 'draw';
        room.resultReason = 'stalemate';
        gameEnded = true;
      } else if (room.game.isInsufficientMaterial()) {
        room.status = 'finished';
        room.winner = 'draw';
        room.resultReason = 'insufficient_material';
        gameEnded = true;
      } else if (room.game.isThreefoldRepetition()) {
        room.status = 'finished';
        room.winner = 'draw';
        room.resultReason = 'threefold_repetition';
        gameEnded = true;
      } else if (room.game.isDraw()) {
        room.status = 'finished';
        room.winner = 'draw';
        room.resultReason = 'draw';
        gameEnded = true;
      }

      const updatedTime = Math.max(0, currentRemaining) + (gameEnded ? 0 : room.incrementMs);
      if (seat === 'w') room.whiteTimeMs = updatedTime;
      else room.blackTimeMs = updatedTime;

      room.lastTurnStartedAt = now;
      room.lastMove = { from: moveResult.from, to: moveResult.to };
      room.drawOffer = null;
      room.undoRequest = null;

      callback?.({ ok: true });
      broadcastRoomState(room);
    } catch (err) {
      callback?.({ ok: false, error: 'Server error processing move.' });
    }
  });

  socket.on('offerDraw', () => {
    if (!boundRoomCode) return;
    const room = rooms.get(boundRoomCode);
    if (!room || room.status !== 'playing') return;
    const seat = findPlayerSeatBySocket(room, socket.id);
    if (!seat) return;

    room.drawOffer = seat;
    broadcastRoomState(room);
  });

  socket.on('respondDraw', (payload = {}) => {
    if (!boundRoomCode) return;
    const room = rooms.get(boundRoomCode);
    if (!room || room.status !== 'playing' || !room.drawOffer) return;
    const seat = findPlayerSeatBySocket(room, socket.id);
    if (!seat || seat === room.drawOffer) return;

    if (payload.accept) {
      const clocks = getLiveClocks(room);
      room.whiteTimeMs = clocks.whiteTimeMs;
      room.blackTimeMs = clocks.blackTimeMs;
      room.status = 'finished';
      room.winner = 'draw';
      room.resultReason = 'agreement';
      room.drawOffer = null;
      room.undoRequest = null;
    } else {
      room.drawOffer = null;
    }
    broadcastRoomState(room);
  });

  socket.on('requestUndo', () => {
    if (!boundRoomCode) return;
    const room = rooms.get(boundRoomCode);
    if (!room || room.status !== 'playing') return;
    if (room.game.history().length === 0) return;
    const seat = findPlayerSeatBySocket(room, socket.id);
    if (!seat) return;

    room.undoRequest = seat;
    broadcastRoomState(room);
  });

  socket.on('respondUndo', (payload = {}) => {
    if (!boundRoomCode) return;
    const room = rooms.get(boundRoomCode);
    if (!room || room.status !== 'playing' || !room.undoRequest) return;
    const seat = findPlayerSeatBySocket(room, socket.id);
    if (!seat || seat === room.undoRequest) return;

    if (payload.accept) {
      const now = Date.now();
      const clocks = getLiveClocks(room, now);
      room.whiteTimeMs = clocks.whiteTimeMs;
      room.blackTimeMs = clocks.blackTimeMs;

      room.game.undo();
      const hist = room.game.history({ verbose: true });
      const prev = hist.length > 0 ? hist[hist.length - 1] : null;
      room.lastMove = prev ? { from: prev.from, to: prev.to } : null;
      room.lastTurnStartedAt = now;
      room.drawOffer = null;
    }
    room.undoRequest = null;
    broadcastRoomState(room);
  });

  socket.on('resign', () => {
    if (!boundRoomCode) return;
    const room = rooms.get(boundRoomCode);
    if (!room || room.status !== 'playing') return;
    const seat = findPlayerSeatBySocket(room, socket.id);
    if (!seat) return;

    const clocks = getLiveClocks(room);
    room.whiteTimeMs = clocks.whiteTimeMs;
    room.blackTimeMs = clocks.blackTimeMs;
    room.status = 'finished';
    room.winner = seat === 'w' ? 'b' : 'w';
    room.resultReason = 'resignation';
    room.drawOffer = null;
    room.undoRequest = null;
    broadcastRoomState(room);
  });

  socket.on('requestRematch', () => {
    if (!boundRoomCode) return;
    const room = rooms.get(boundRoomCode);
    if (!room || room.status !== 'finished') return;
    const seat = findPlayerSeatBySocket(room, socket.id);
    if (!seat) return;

    room.rematchVotes[seat] = true;

    if (room.rematchVotes.w && room.rematchVotes.b) {
      const prevWhite = room.players.w;
      const prevBlack = room.players.b;
      room.players.w = prevBlack;
      room.players.b = prevWhite;
      startNewMatchInRoom(room);
    }

    broadcastRoomState(room);
  });

  // Post-game Move Analyzer (only allowed when room match is finished to prevent live cheating)
  socket.on('analyzeRoomGame', async (callback) => {
    try {
      if (!boundRoomCode) return callback?.({ ok: false, error: 'Not in a room.' });
      const room = rooms.get(boundRoomCode);
      if (!room) return callback?.({ ok: false, error: 'Room not found.' });
      if (room.status !== 'finished') {
        return callback?.({ ok: false, error: 'Move Analyzer unlocks automatically once the game ends.' });
      }

      const historyVerbose = room.game.history({ verbose: true });
      if (historyVerbose.length === 0) {
        return callback?.({ ok: false, error: 'No moves were played in this match.' });
      }

      if (!room.cachedAnalysis) {
        room.cachedAnalysis = await runFullGameAnalysis(historyVerbose);
      }

      callback?.({ ok: true, analysis: room.cachedAnalysis });
    } catch (err) {
      callback?.({ ok: false, error: 'Failed to analyze game.' });
    }
  });

  // Standalone PGN / Move List Analyzer (accessible from Lobby anytime)
  socket.on('analyzeCustomPgn', async (payload = {}, callback) => {
    try {
      const raw = typeof payload.pgn === 'string' ? payload.pgn.trim() : '';
      if (!raw) return callback?.({ ok: false, error: 'Please paste a chess game PGN or move list first.' });
      if (raw.length > 15000) return callback?.({ ok: false, error: 'PGN text is too long.' });

      const parser = new Chess();
      try {
        parser.loadPgn(raw);
      } catch (e) {
        return callback?.({ ok: false, error: 'Could not read that PGN or move list. Check the notation and try again.' });
      }

      const historyVerbose = parser.history({ verbose: true });
      if (historyVerbose.length === 0) {
        return callback?.({ ok: false, error: 'No valid chess moves found in the text provided.' });
      }
      if (historyVerbose.length > 220) {
        return callback?.({ ok: false, error: 'Game exceeds 220 half-moves limit for instant analysis.' });
      }

      const analysis = await runFullGameAnalysis(historyVerbose);
      callback?.({ ok: true, analysis });
    } catch (err) {
      callback?.({ ok: false, error: 'Error analyzing PGN.' });
    }
  });

  socket.on('disconnect', () => {
    if (!boundRoomCode) return;
    const room = rooms.get(boundRoomCode);
    if (!room) return;
    const seat = findPlayerSeatBySocket(room, socket.id);
    if (seat && room.players[seat]) {
      room.players[seat].connected = false;
      room.players[seat].socketId = null;
      broadcastRoomState(room);
    }
  });
});

server.listen(PORT, () => {
  console.log(`BrotherChess server running on port ${PORT}`);
});
