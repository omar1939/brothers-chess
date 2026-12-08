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

app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', rooms: rooms.size, uptime: process.uptime() });
});

// Fallback to index.html for clean URLs
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Allowed time controls (minutes) and increments (seconds)
const ALLOWED_MINUTES = new Set([1, 3, 5, 10, 15, 30]);
const ALLOWED_INCREMENTS = new Set([0, 1, 2, 3, 5, 10, 15, 30]);

// Active rooms map: roomCode -> RoomObject
const rooms = new Map();

function generateRoomCode() {
  // Exclude ambiguous chars: 0, O, 1, I, L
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
  // Starting counts per side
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

  // Pieces captured BY white are missing black pieces; captured BY black are missing white pieces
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
    // Deduplicate promotion targets visually while flagging promotion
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
    status: room.status, // 'waiting' | 'playing' | 'finished'
    turn,
    fen: room.game.fen(),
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
}

// Server-authoritative clock loop (runs every 100ms)
let tickCounter = 0;
setInterval(() => {
  const now = Date.now();
  tickCounter++;
  const shouldEmitSync = tickCounter % 10 === 0; // Every 1 second

  for (const [code, room] of rooms.entries()) {
    // Garbage-collect abandoned rooms older than 4 hours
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

      // 1. Check if returning player with valid secret token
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

      // 2. Otherwise enforce strict 2-player limit (no 3rd player allowed!)
      const openSeat = !room.players.w ? 'w' : !room.players.b ? 'b' : null;
      if (!openSeat) {
        return callback?.({
          ok: false,
          error: 'This private room is already full (2/2 players). Unauthorized entry is blocked.'
        });
      }

      // 3. Verify optional passcode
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

      // Both players are now seated -> start the match and White's clock!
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

      // Check if this move ended the game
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

      // Update player's authoritative clock (+ increment if game continues)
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
      // Settle current running clock fairly before reverting turn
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
      // Swap White and Black seats for fairness on rematch
      const prevWhite = room.players.w;
      const prevBlack = room.players.b;
      room.players.w = prevBlack;
      room.players.b = prevWhite;
      startNewMatchInRoom(room);
    }

    broadcastRoomState(room);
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
