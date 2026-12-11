(function () {
  const lobbyAlertEl = document.getElementById('lobbyAlert');
  const connBadgeEl = document.getElementById('connectionBadge');
  const connTextEl = document.getElementById('connectionText');

  if (typeof window.io !== 'function') {
    if (connBadgeEl) connBadgeEl.className = 'conn-badge conn-offline';
    if (connTextEl) connTextEl.textContent = 'Server Offline';
    if (lobbyAlertEl) {
      lobbyAlertEl.textContent =
        'Cannot reach the BrotherChess game server. Please make sure you opened your live Railway/Zeabur link and that package.json and server.js are uploaded with exact names.';
      lobbyAlertEl.classList.remove('hidden');
    }
    return;
  }

  const socket = io();
  const SESSION_KEY = 'brotherchess_session_v1';
  const MULTI_PREMOVE_KEY = 'brotherchess_multipremove_v1';
  const MAX_PREMOVES = 5;

  // Custom circular SVG move-classification logos (zero cross shapes)
  const MOVE_TYPE_LOGOS = {
    brilliant: {
      bg: '#18a4b8',
      fg: '#ffffff',
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#18a4b8" stroke="#ffffff" stroke-width="1.5"/><text x="12" y="16.2" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-weight="900" font-size="12.5" letter-spacing="-0.5">!!</text></svg>'
    },
    great: {
      bg: '#3882e8',
      fg: '#ffffff',
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#3882e8" stroke="#ffffff" stroke-width="1.5"/><text x="12" y="16.5" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-weight="900" font-size="14">!</text></svg>'
    },
    best: {
      bg: '#239e60',
      fg: '#ffffff',
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#239e60" stroke="#ffffff" stroke-width="1.5"/><polygon points="12,5.2 14.1,9.5 18.8,10.2 15.4,13.5 16.2,18.2 12,15.9 7.8,18.2 8.6,13.5 5.2,10.2 9.9,9.5" fill="#ffffff"/></svg>'
    },
    book: {
      bg: '#9c7343',
      fg: '#ffffff',
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#9c7343" stroke="#ffffff" stroke-width="1.5"/><path d="M6.5 8.2 C8.5 7.5, 10.6 7.8, 12 8.8 C13.4 7.8, 15.5 7.5, 17.5 8.2 V16.2 C15.5 15.5, 13.4 15.8, 12 16.8 C10.6 15.8, 8.5 15.5, 6.5 16.2 Z" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linejoin="round"/><line x1="12" y1="8.8" x2="12" y2="16.8" stroke="#ffffff" stroke-width="1.5"/></svg>'
    },
    excellent: {
      bg: '#34b37a',
      fg: '#ffffff',
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#34b37a" stroke="#ffffff" stroke-width="1.5"/><polyline points="7.2,12.4 10.5,15.6 17.0,8.8" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    },
    good: {
      bg: '#65947a',
      fg: '#ffffff',
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#65947a" stroke="#ffffff" stroke-width="1.5"/><polyline points="7.6,12.3 10.6,15.2 16.6,9.2" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    },
    inaccuracy: {
      bg: '#d6a11e',
      fg: '#ffffff',
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#d6a11e" stroke="#ffffff" stroke-width="1.5"/><text x="12" y="16.2" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-weight="900" font-size="11.8" letter-spacing="-0.4">?!</text></svg>'
    },
    mistake: {
      bg: '#e07426',
      fg: '#ffffff',
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#e07426" stroke="#ffffff" stroke-width="1.5"/><text x="12" y="16.6" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-weight="900" font-size="14">?</text></svg>'
    },
    blunder: {
      bg: '#d93638',
      fg: '#ffffff',
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#d93638" stroke="#ffffff" stroke-width="1.5"/><text x="12" y="16.2" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-weight="900" font-size="12" letter-spacing="-0.5">??</text></svg>'
    }
  };

  function getMoveLogoHtml(key, extraClass = '') {
    const entry = MOVE_TYPE_LOGOS[key] || MOVE_TYPE_LOGOS.good;
    return `<span class="move-type-logo ${extraClass}" title="${key}">${entry.svg}</span>`;
  }

  let selectedMinutes = 5;
  let roomState = null;
  let boardOrientation = 'w';
  let selectedSquare = null;
  let premoveQueue = [];
  let multiPremoveEnabled = localStorage.getItem(MULTI_PREMOVE_KEY) !== 'false';
  let pendingPromotionMove = null;
  let resignConfirmPending = false;
  let resignConfirmTimer = null;
  let prevMoveCount = 0;
  let prevStatus = null;
  let lastAnimatedMoveKey = null;

  // Move Analyzer state
  let analysisData = null; // Result from analyzeRoomGame or analyzeCustomPgn
  let reviewMode = false; // True when stepping through analyzed moves
  let standaloneReview = false; // True when reviewing a PGN pasted from Lobby
  let reviewPly = 0; // 0 = starting position, 1..N = after move N

  let clockSnapshot = {
    whiteTimeMs: 300000,
    blackTimeMs: 300000,
    activeTurn: null,
    receivedAtPerf: performance.now()
  };

  const lobbyView = document.getElementById('lobbyView');
  const gameView = document.getElementById('gameView');
  const lobbyAlert = document.getElementById('lobbyAlert');
  const connectionBadge = document.getElementById('connectionBadge');
  const connectionText = document.getElementById('connectionText');
  const openPgnAnalyzerBtn = document.getElementById('openPgnAnalyzerBtn');
  const muteBtn = document.getElementById('muteBtn');
  const muteIcon = document.getElementById('muteIcon');
  const leaveRoomBtn = document.getElementById('leaveRoomBtn');

  const createRoomForm = document.getElementById('createRoomForm');
  const createRoomBtn = document.getElementById('createRoomBtn');
  const hostNameInput = document.getElementById('hostNameInput');
  const minutesGrid = document.getElementById('minutesGrid');
  const incrementSelect = document.getElementById('incrementSelect');
  const colorSelect = document.getElementById('colorSelect');
  const hostPasscodeInput = document.getElementById('hostPasscodeInput');

  const joinRoomForm = document.getElementById('joinRoomForm');
  const joinRoomBtn = document.getElementById('joinRoomBtn');
  const joinNameInput = document.getElementById('joinNameInput');
  const joinCodeInput = document.getElementById('joinCodeInput');
  const joinPasscodeInput = document.getElementById('joinPasscodeInput');

  const chessBoard = document.getElementById('chessBoard');
  const evalBarContainer = document.getElementById('evalBarContainer');
  const evalBarBlackFill = document.getElementById('evalBarBlackFill');
  const evalBarScore = document.getElementById('evalBarScore');

  const topPlayerBar = document.getElementById('topPlayerBar');
  const bottomPlayerBar = document.getElementById('bottomPlayerBar');
  const topColorBadge = document.getElementById('topColorBadge');
  const bottomColorBadge = document.getElementById('bottomColorBadge');
  const topPlayerName = document.getElementById('topPlayerName');
  const bottomPlayerName = document.getElementById('bottomPlayerName');
  const topPresenceDot = document.getElementById('topPresenceDot');
  const bottomPresenceDot = document.getElementById('bottomPresenceDot');
  const topCapturedPieces = document.getElementById('topCapturedPieces');
  const bottomCapturedPieces = document.getElementById('bottomCapturedPieces');
  const topMaterialDiff = document.getElementById('topMaterialDiff');
  const bottomMaterialDiff = document.getElementById('bottomMaterialDiff');
  const topClock = document.getElementById('topClock');
  const bottomClock = document.getElementById('bottomClock');

  const waitingOverlay = document.getElementById('waitingOverlay');
  const inviteLinkInput = document.getElementById('inviteLinkInput');
  const copyLinkBtn = document.getElementById('copyLinkBtn');
  const displayRoomCode = document.getElementById('displayRoomCode');
  const copyCodeBtn = document.getElementById('copyCodeBtn');

  const actionBanner = document.getElementById('actionBanner');
  const actionBannerText = document.getElementById('actionBannerText');
  const actionBannerButtons = document.getElementById('actionBannerButtons');

  const sidebarRoomCode = document.getElementById('sidebarRoomCode');
  const sidebarCopyBtn = document.getElementById('sidebarCopyBtn');
  const sidebarTimeControl = document.getElementById('sidebarTimeControl');
  const turnStatusLine = document.getElementById('turnStatusLine');

  const analysisReportCard = document.getElementById('analysisReportCard');
  const closeAnalysisBtn = document.getElementById('closeAnalysisBtn');
  const whiteAccValue = document.getElementById('whiteAccValue');
  const blackAccValue = document.getElementById('blackAccValue');
  const selectedMoveInsight = document.getElementById('selectedMoveInsight');
  const analysisBreakdown = document.getElementById('analysisBreakdown');

  const undoBtn = document.getElementById('undoBtn');
  const drawBtn = document.getElementById('drawBtn');
  const flipBtn = document.getElementById('flipBtn');
  const resignBtn = document.getElementById('resignBtn');

  const postGameActions = document.getElementById('postGameActions');
  const analyzeGameBtn = document.getElementById('analyzeGameBtn');
  const rematchBtn = document.getElementById('rematchBtn');
  const copyPgnBtn = document.getElementById('copyPgnBtn');

  const moveCountBadge = document.getElementById('moveCountBadge');
  const scrubberBar = document.getElementById('scrubberBar');
  const scrubStartBtn = document.getElementById('scrubStartBtn');
  const scrubPrevBtn = document.getElementById('scrubPrevBtn');
  const scrubPosLabel = document.getElementById('scrubPosLabel');
  const scrubNextBtn = document.getElementById('scrubNextBtn');
  const scrubEndBtn = document.getElementById('scrubEndBtn');
  const moveHistoryList = document.getElementById('moveHistoryList');

  const promotionModal = document.getElementById('promotionModal');
  const promotionChoices = document.getElementById('promotionChoices');

  const pgnModal = document.getElementById('pgnModal');
  const pgnTextarea = document.getElementById('pgnTextarea');
  const pgnModalError = document.getElementById('pgnModalError');
  const cancelPgnBtn = document.getElementById('cancelPgnBtn');
  const runPgnAnalyzeBtn = document.getElementById('runPgnAnalyzeBtn');

  // Inject Multi-Premove toggle & Clear Premoves bar right below turnStatusLine
  let clearPremovesBtn = null;
  let multiPremoveCheckbox = null;
  let pmBarEl = null;
  if (turnStatusLine && turnStatusLine.parentElement) {
    pmBarEl = document.createElement('div');
    pmBarEl.className = 'premove-controls-bar';

    const label = document.createElement('label');
    label.className = 'premove-toggle-label';
    multiPremoveCheckbox = document.createElement('input');
    multiPremoveCheckbox.type = 'checkbox';
    multiPremoveCheckbox.checked = multiPremoveEnabled;
    multiPremoveCheckbox.addEventListener('change', () => {
      multiPremoveEnabled = multiPremoveCheckbox.checked;
      localStorage.setItem(MULTI_PREMOVE_KEY, String(multiPremoveEnabled));
      if (!multiPremoveEnabled && premoveQueue.length > 1) {
        premoveQueue = [premoveQueue[0]];
      }
      if (roomState) renderGame();
    });
    const labelText = document.createElement('span');
    labelText.textContent = 'Multi-Premoves (up to 5)';
    label.appendChild(multiPremoveCheckbox);
    label.appendChild(labelText);

    clearPremovesBtn = document.createElement('button');
    clearPremovesBtn.type = 'button';
    clearPremovesBtn.className = 'btn btn-ghost btn-xs hidden';
    clearPremovesBtn.textContent = 'Clear Premoves';
    clearPremovesBtn.addEventListener('click', () => {
      premoveQueue = [];
      selectedSquare = null;
      if (roomState) renderGame();
    });

    pmBarEl.appendChild(label);
    pmBarEl.appendChild(clearPremovesBtn);
    turnStatusLine.parentElement.appendChild(pmBarEl);
  }

  function parseFenBoard(fen) {
    const placement = fen.split(' ')[0];
    const rows = placement.split('/');
    const board = [];
    for (let r = 0; r < 8; r++) {
      const rowArr = [];
      for (const ch of rows[r]) {
        if (ch >= '1' && ch <= '8') {
          const emptyCount = Number(ch);
          for (let i = 0; i < emptyCount; i++) rowArr.push(null);
        } else {
          const color = ch === ch.toUpperCase() ? 'w' : 'b';
          const type = ch.toLowerCase();
          rowArr.push({ color, type });
        }
      }
      board.push(rowArr);
    }
    return board;
  }

  function computeCapturedFromFen(fen) {
    const initial = { p: 8, n: 2, b: 2, r: 2, q: 1 };
    const current = {
      w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
      b: { p: 0, n: 0, b: 0, r: 0, q: 0 }
    };
    const board = parseFenBoard(fen);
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
    let wMat = 0;
    let bMat = 0;
    for (const type of order) {
      wMat += current.w[type] * values[type];
      bMat += current.b[type] * values[type];
      const missB = Math.max(0, initial[type] - current.b[type]);
      for (let i = 0; i < missB; i++) byWhite.push(type);
      const missW = Math.max(0, initial[type] - current.w[type]);
      for (let i = 0; i < missW; i++) byBlack.push(type);
    }
    return {
      byWhite,
      byBlack,
      whiteAdvantage: Math.max(0, wMat - bMat),
      blackAdvantage: Math.max(0, bMat - wMat)
    };
  }

  function squareToCoords(sqName) {
    const files = 'abcdefgh';
    const col = files.indexOf(sqName[0]);
    const row = 8 - Number(sqName[1]);
    if (col < 0 || row < 0 || row > 7) return null;
    return { row, col };
  }

  function getProjectedBoard(fen, queue) {
    const board = parseFenBoard(fen);
    for (const pm of queue) {
      const fromPos = squareToCoords(pm.from);
      const toPos = squareToCoords(pm.to);
      if (!fromPos || !toPos) continue;
      const movingPiece = board[fromPos.row][fromPos.col];
      if (!movingPiece) continue;
      board[fromPos.row][fromPos.col] = null;
      board[toPos.row][toPos.col] = {
        color: movingPiece.color,
        type: pm.promotion && movingPiece.type === 'p' ? pm.promotion : movingPiece.type,
        isPremoveGhost: true
      };
    }
    return board;
  }

  function getPieceOnBoard(boardMatrix, sqName) {
    const pos = squareToCoords(sqName);
    if (!pos) return null;
    return boardMatrix[pos.row][pos.col];
  }

  function computePremoveTargets(boardMatrix, fromSq, myColor) {
    const piece = getPieceOnBoard(boardMatrix, fromSq);
    if (!piece || piece.color !== myColor) return [];
    const files = 'abcdefgh';
    const f0 = files.indexOf(fromSq[0]);
    const r0 = Number(fromSq[1]);
    const targets = [];

    for (let f = 0; f < 8; f++) {
      for (let r = 1; r <= 8; r++) {
        if (f === f0 && r === r0) continue;
        const df = Math.abs(f - f0);
        const dr = Math.abs(r - r0);
        const rawDr = r - r0;
        let ok = false;

        switch (piece.type) {
          case 'n':
            ok = (df === 1 && dr === 2) || (df === 2 && dr === 1);
            break;
          case 'b':
            ok = df === dr;
            break;
          case 'r':
            ok = df === 0 || dr === 0;
            break;
          case 'q':
            ok = df === dr || df === 0 || dr === 0;
            break;
          case 'k':
            ok =
              (df <= 1 && dr <= 1) ||
              (dr === 0 && df === 2 && ((myColor === 'w' && r0 === 1) || (myColor === 'b' && r0 === 8)));
            break;
          case 'p': {
            const dir = myColor === 'w' ? 1 : -1;
            const startRank = myColor === 'w' ? 2 : 7;
            if (df === 0 && rawDr === dir) ok = true;
            else if (df === 0 && r0 === startRank && rawDr === 2 * dir) ok = true;
            else if (df === 1 && rawDr === dir) ok = true;
            break;
          }
        }
        if (ok) targets.push(`${files[f]}${r}`);
      }
    }
    return targets;
  }

  function formatClockMs(ms) {
    const clamped = Math.max(0, ms);
    const totalSeconds = Math.floor(clamped / 1000);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    const minStr = String(mins).padStart(2, '0');
    const secStr = String(secs).padStart(2, '0');
    if (clamped < 10000 && clamped > 0) {
      const tenths = Math.floor((clamped % 1000) / 100);
      return `${minStr}:${secStr}.${tenths}`;
    }
    return `${minStr}:${secStr}`;
  }

  function showLobbyAlert(msg) {
    if (!msg) {
      lobbyAlert.classList.add('hidden');
      lobbyAlert.textContent = '';
      return;
    }
    lobbyAlert.textContent = msg;
    lobbyAlert.classList.remove('hidden');
  }

  function saveSession(sessionObj) {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(sessionObj));
    } catch (e) {}
  }

  function loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function clearSession() {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch (e) {}
  }

  function buildInviteUrl(roomCode) {
    return `${window.location.origin}/?room=${encodeURIComponent(roomCode)}`;
  }

  async function copyText(text, btnElement, defaultLabel) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      const temp = document.createElement('textarea');
      temp.value = text;
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
    }
    if (btnElement) {
      btnElement.textContent = 'Copied!';
      setTimeout(() => {
        btnElement.textContent = defaultLabel;
      }, 1600);
    }
  }

  function updateMuteUi() {
    muteIcon.textContent = window.BrotherSound.isMuted() ? '🔇' : '🔊';
  }
  updateMuteUi();

  muteBtn.addEventListener('click', () => {
    window.BrotherSound.toggleMute();
    updateMuteUi();
  });

  minutesGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.pill-btn');
    if (!btn) return;
    minutesGrid.querySelectorAll('.pill-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedMinutes = Number(btn.dataset.minutes);
  });

  function handleCreateRoom(e) {
    if (e) e.preventDefault();
    showLobbyAlert('');
    const name = hostNameInput.value.trim();
    if (!name) return showLobbyAlert('Please enter your name first.');

    if (!socket.connected) {
      return showLobbyAlert('Still connecting to server... wait 3 seconds and tap Create Private Room again.');
    }

    const payload = {
      name,
      minutes: selectedMinutes,
      increment: Number(incrementSelect.value),
      color: colorSelect.value,
      passcode: hostPasscodeInput.value.trim()
    };

    createRoomBtn.disabled = true;
    createRoomBtn.textContent = 'Creating Room...';

    socket.emit('createRoom', payload, (res) => {
      createRoomBtn.disabled = false;
      createRoomBtn.textContent = 'Create Private Room';
      if (!res || !res.ok) {
        return showLobbyAlert(res?.error || 'Could not create room.');
      }
      standaloneReview = false;
      reviewMode = false;
      analysisData = null;
      saveSession({
        roomCode: res.roomCode,
        playerToken: res.playerToken,
        name
      });
      boardOrientation = res.myColor;
      window.history.replaceState({}, '', `/?room=${encodeURIComponent(res.roomCode)}`);
    });
  }

  createRoomForm.addEventListener('submit', handleCreateRoom);
  createRoomBtn.addEventListener('click', handleCreateRoom);

  function handleJoinRoom(e) {
    if (e) e.preventDefault();
    showLobbyAlert('');
    const name = joinNameInput.value.trim();
    const roomCode = joinCodeInput.value.trim().toUpperCase();
    const passcode = joinPasscodeInput.value.trim();

    if (!name) return showLobbyAlert('Please enter your name first.');
    if (!roomCode) return showLobbyAlert('Please enter the 6-character room code.');

    if (!socket.connected) {
      return showLobbyAlert('Still connecting to server... wait 3 seconds and tap Join Room again.');
    }

    const saved = loadSession();
    const playerToken = saved && saved.roomCode === roomCode ? saved.playerToken : '';

    joinRoomBtn.disabled = true;
    joinRoomBtn.textContent = 'Joining...';

    socket.emit('joinRoom', { name, roomCode, passcode, playerToken }, (res) => {
      joinRoomBtn.disabled = false;
      joinRoomBtn.textContent = 'Join Room & Start';
      if (!res || !res.ok) {
        return showLobbyAlert(res?.error || 'Unable to join room.');
      }
      standaloneReview = false;
      reviewMode = false;
      analysisData = null;
      saveSession({
        roomCode: res.roomCode,
        playerToken: res.playerToken,
        name
      });
      boardOrientation = res.myColor;
      window.history.replaceState({}, '', `/?room=${encodeURIComponent(res.roomCode)}`);
    });
  }

  joinRoomForm.addEventListener('submit', handleJoinRoom);
  joinRoomBtn.addEventListener('click', handleJoinRoom);

  leaveRoomBtn.addEventListener('click', () => {
    if (!standaloneReview && roomState && roomState.status === 'playing') {
      const ok = window.confirm('A match is currently in progress. Leave this room?');
      if (!ok) return;
    }
    clearSession();
    roomState = null;
    selectedSquare = null;
    premoveQueue = [];
    lastAnimatedMoveKey = null;
    analysisData = null;
    reviewMode = false;
    standaloneReview = false;
    window.history.replaceState({}, '', '/');
    gameView.classList.add('hidden');
    leaveRoomBtn.classList.add('hidden');
    lobbyView.classList.remove('hidden');
    showLobbyAlert('');
  });

  copyLinkBtn.addEventListener('click', () => {
    if (roomState) copyText(buildInviteUrl(roomState.roomCode), copyLinkBtn, 'Copy Link');
  });

  copyCodeBtn.addEventListener('click', () => {
    if (roomState) copyText(roomState.roomCode, copyCodeBtn, 'Copy Code');
  });

  sidebarCopyBtn.addEventListener('click', () => {
    if (roomState && !standaloneReview) {
      copyText(buildInviteUrl(roomState.roomCode), sidebarCopyBtn, 'Copy Invite');
    }
  });

  flipBtn.addEventListener('click', () => {
    boardOrientation = boardOrientation === 'w' ? 'b' : 'w';
    renderGame();
  });

  undoBtn.addEventListener('click', () => {
    if (!roomState || roomState.status !== 'playing') return;
    socket.emit('requestUndo');
  });

  drawBtn.addEventListener('click', () => {
    if (!roomState || roomState.status !== 'playing') return;
    socket.emit('offerDraw');
  });

  resignBtn.addEventListener('click', () => {
    if (!roomState || roomState.status !== 'playing') return;
    if (!resignConfirmPending) {
      resignConfirmPending = true;
      resignBtn.textContent = 'Confirm Resign?';
      resignConfirmTimer = setTimeout(() => {
        resignConfirmPending = false;
        resignBtn.textContent = '⚑ Resign';
      }, 3500);
      return;
    }
    clearTimeout(resignConfirmTimer);
    resignConfirmPending = false;
    resignBtn.textContent = '⚑ Resign';
    socket.emit('resign');
  });

  rematchBtn.addEventListener('click', () => {
    if (!roomState || roomState.status !== 'finished') return;
    socket.emit('requestRematch');
  });

  copyPgnBtn.addEventListener('click', () => {
    if (roomState && roomState.pgn) {
      copyText(roomState.pgn, copyPgnBtn, 'Copy PGN');
    }
  });

  // ==========================================================================
  // MOVE ANALYZER HANDLERS & CONTROLS
  // ==========================================================================
  function startRoomAnalysis() {
    if (!roomState || roomState.status !== 'finished') return;
    if (analysisData) {
      reviewMode = true;
      reviewPly = analysisData.moves.length;
      renderGame();
      return;
    }

    analyzeGameBtn.disabled = true;
    analyzeGameBtn.textContent = 'Analyzing Moves...';

    socket.emit('analyzeRoomGame', (res) => {
      analyzeGameBtn.disabled = false;
      analyzeGameBtn.textContent = '★ Analyze Moves';
      if (!res || !res.ok) {
        window.alert(res?.error || 'Could not analyze game.');
        return;
      }
      analysisData = res.analysis;
      reviewMode = true;
      reviewPly = analysisData.moves.length;
      renderGame();
    });
  }

  analyzeGameBtn.addEventListener('click', startRoomAnalysis);

  closeAnalysisBtn.addEventListener('click', () => {
    if (standaloneReview) {
      standaloneReview = false;
      reviewMode = false;
      analysisData = null;
      gameView.classList.add('hidden');
      leaveRoomBtn.classList.add('hidden');
      lobbyView.classList.remove('hidden');
      return;
    }
    reviewMode = false;
    renderGame();
  });

  function setReviewPly(targetPly) {
    if (!analysisData) return;
    const maxPly = analysisData.moves.length;
    reviewPly = Math.max(0, Math.min(maxPly, targetPly));
    renderGame();
  }

  scrubStartBtn.addEventListener('click', () => setReviewPly(0));
  scrubPrevBtn.addEventListener('click', () => setReviewPly(reviewPly - 1));
  scrubNextBtn.addEventListener('click', () => setReviewPly(reviewPly + 1));
  scrubEndBtn.addEventListener('click', () => {
    if (analysisData) setReviewPly(analysisData.moves.length);
  });

  document.addEventListener('keydown', (e) => {
    if (!reviewMode || !analysisData) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setReviewPly(reviewPly - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setReviewPly(reviewPly + 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setReviewPly(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setReviewPly(analysisData.moves.length);
    }
  });

  // Standalone PGN Modal from Lobby
  openPgnAnalyzerBtn.addEventListener('click', () => {
    pgnModalError.classList.add('hidden');
    pgnModal.classList.remove('hidden');
    pgnTextarea.focus();
  });

  cancelPgnBtn.addEventListener('click', () => {
    pgnModal.classList.add('hidden');
  });

  pgnModal.addEventListener('click', (e) => {
    if (e.target === pgnModal) pgnModal.classList.add('hidden');
  });

  runPgnAnalyzeBtn.addEventListener('click', () => {
    pgnModalError.classList.add('hidden');
    const pgn = pgnTextarea.value.trim();
    if (!pgn) {
      pgnModalError.textContent = 'Please paste a PGN or move list first.';
      pgnModalError.classList.remove('hidden');
      return;
    }

    runPgnAnalyzeBtn.disabled = true;
    runPgnAnalyzeBtn.textContent = 'Analyzing...';

    socket.emit('analyzeCustomPgn', { pgn }, (res) => {
      runPgnAnalyzeBtn.disabled = false;
      runPgnAnalyzeBtn.textContent = 'Analyze Moves';
      if (!res || !res.ok) {
        pgnModalError.textContent = res?.error || 'Could not analyze PGN.';
        pgnModalError.classList.remove('hidden');
        return;
      }

      pgnModal.classList.add('hidden');
      standaloneReview = true;
      reviewMode = true;
      analysisData = res.analysis;
      reviewPly = analysisData.moves.length;
      boardOrientation = 'w';
      renderGame();
    });
  });

  // ==========================================================================
  // BOARD INTERACTION & PREMOVES
  // ==========================================================================
  chessBoard.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (reviewMode) return;
    if (premoveQueue.length > 0 || selectedSquare) {
      premoveQueue = [];
      selectedSquare = null;
      if (roomState) renderGame();
    }
  });

  function enqueuePremove(moveObj) {
    if (!multiPremoveEnabled) {
      premoveQueue = [moveObj];
    } else {
      if (premoveQueue.length >= MAX_PREMOVES) {
        premoveQueue.shift();
      }
      premoveQueue.push(moveObj);
    }
  }

  function tryMove(from, to) {
    if (reviewMode || !roomState || roomState.status !== 'playing') return false;

    if (roomState.turn === roomState.myColor) {
      const legalFrom = roomState.legalMoves[from] || [];
      const targetInfo = legalFrom.find((m) => m.to === to);
      if (!targetInfo) return false;

      if (targetInfo.promotion) {
        openPromotionModal(from, to, false);
        return true;
      }

      socket.emit('makeMove', { from, to }, (res) => {
        if (!res || !res.ok) {
          selectedSquare = null;
          renderBoard();
        }
      });
      selectedSquare = null;
      return true;
    }

    const activeBoard = multiPremoveEnabled
      ? getProjectedBoard(roomState.fen, premoveQueue)
      : parseFenBoard(roomState.fen);

    const piece = getPieceOnBoard(activeBoard, from);
    if (!piece || piece.color !== roomState.myColor) return false;
    const premoveTargets = computePremoveTargets(activeBoard, from, roomState.myColor);
    if (!premoveTargets.includes(to)) return false;

    const isPromotionRank =
      piece.type === 'p' &&
      ((roomState.myColor === 'w' && to[1] === '8') || (roomState.myColor === 'b' && to[1] === '1'));

    if (isPromotionRank) {
      openPromotionModal(from, to, true);
      return true;
    }

    enqueuePremove({ from, to, promotion: 'q' });
    selectedSquare = null;
    renderGame();
    return true;
  }

  function openPromotionModal(from, to, isPremove) {
    pendingPromotionMove = { from, to, isPremove };
    promotionChoices.innerHTML = '';
    const pieces = [
      { type: 'q', label: 'Queen' },
      { type: 'r', label: 'Rook' },
      { type: 'b', label: 'Bishop' },
      { type: 'n', label: 'Knight' }
    ];
    for (const p of pieces) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'promo-btn';
      btn.innerHTML = `${window.BrotherPieces.getPieceSvg(roomState.myColor, p.type)}<span>${p.label}</span>`;
      btn.addEventListener('click', () => {
        const move = pendingPromotionMove;
        closePromotionModal();
        if (!move) return;
        if (move.isPremove) {
          enqueuePremove({ from: move.from, to: move.to, promotion: p.type });
          selectedSquare = null;
          renderGame();
        } else {
          socket.emit('makeMove', { from: move.from, to: move.to, promotion: p.type });
        }
      });
      promotionChoices.appendChild(btn);
    }
    promotionModal.classList.remove('hidden');
  }

  function closePromotionModal() {
    pendingPromotionMove = null;
    promotionModal.classList.add('hidden');
    selectedSquare = null;
    if (roomState) renderBoard();
  }

  promotionModal.addEventListener('click', (e) => {
    if (e.target === promotionModal) closePromotionModal();
  });

  function handleSquareClick(squareName, pieceOnSquare) {
    if (reviewMode || !roomState || roomState.status !== 'playing') return;

    const isMyTurn = roomState.turn === roomState.myColor;

    if (isMyTurn) {
      if (selectedSquare) {
        if (selectedSquare === squareName) {
          selectedSquare = null;
          renderBoard();
          return;
        }
        const moved = tryMove(selectedSquare, squareName);
        if (moved) return;
      }

      if (pieceOnSquare && pieceOnSquare.color === roomState.myColor) {
        selectedSquare = squareName;
        renderBoard();
      } else {
        selectedSquare = null;
        renderBoard();
      }
      return;
    }

    if (selectedSquare) {
      if (selectedSquare === squareName) {
        selectedSquare = null;
        renderGame();
        return;
      }
      const queued = tryMove(selectedSquare, squareName);
      if (queued) return;
    }

    if (premoveQueue.length > 0 && (!pieceOnSquare || pieceOnSquare.color !== roomState.myColor)) {
      premoveQueue = [];
      selectedSquare = null;
      renderGame();
      return;
    }

    if (pieceOnSquare && pieceOnSquare.color === roomState.myColor) {
      selectedSquare = squareName;
      renderGame();
    } else {
      selectedSquare = null;
      renderGame();
    }
  }

  function renderCapturedList(container, pieceTypes, capturedColor) {
    container.innerHTML = '';
    for (const t of pieceTypes) {
      const span = document.createElement('span');
      span.className = 'captured-mini';
      span.innerHTML = window.BrotherPieces.getPieceSvg(capturedColor, t);
      container.appendChild(span);
    }
  }

  function animateLatestMove(fromSq, toSq) {
    const fromEl = chessBoard.querySelector(`.square[data-square="${fromSq}"]`);
    const toEl = chessBoard.querySelector(`.square[data-square="${toSq}"]`);
    if (!fromEl || !toEl) return;

    const pieceEl = toEl.querySelector('.piece-wrap');
    if (!pieceEl) return;

    const fromRect = fromEl.getBoundingClientRect();
    const toRect = toEl.getBoundingClientRect();
    const dx = fromRect.left - toRect.left;
    const dy = fromRect.top - toRect.top;

    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;

    pieceEl.classList.add('animating-move');
    pieceEl.style.transition = 'none';
    pieceEl.style.transform = `translate(${dx}px, ${dy}px)`;

    pieceEl.getBoundingClientRect();

    requestAnimationFrame(() => {
      pieceEl.style.transition = 'transform 190ms cubic-bezier(0.22, 1, 0.36, 1)';
      pieceEl.style.transform = 'translate(0px, 0px)';
      setTimeout(() => {
        pieceEl.classList.remove('animating-move');
        pieceEl.style.transition = '';
        pieceEl.style.transform = '';
      }, 210);
    });
  }

  function renderEvalBar(whiteCp) {
    evalBarContainer.classList.remove('hidden');
    // Convert centipawn score to White win percentage (5%..95%)
    const clamped = Math.max(-1000, Math.min(1000, whiteCp));
    const whitePct = Math.round(50 + 45 * (2 / (1 + Math.exp(-0.004 * clamped)) - 1));
    const blackPct = 100 - whitePct;

    // If board is flipped (Black on bottom), invert bar visually so bottom matches bottom player
    if (boardOrientation === 'w') {
      evalBarBlackFill.style.height = `${blackPct}%`;
    } else {
      evalBarBlackFill.style.height = `${whitePct}%`;
    }

    let scoreText = '0.0';
    if (Math.abs(whiteCp) >= 20000) {
      scoreText = whiteCp > 0 ? 'M' : '-M';
    } else {
      const pawns = Math.abs(whiteCp) / 100;
      scoreText = pawns >= 10 ? pawns.toFixed(0) : pawns.toFixed(1);
      if (whiteCp > 15) scoreText = `+${scoreText}`;
      else if (whiteCp < -15) scoreText = `-${scoreText}`;
    }

    evalBarScore.textContent = scoreText;
    const whiteWinning = whiteCp >= 0;
    const scoreAtBottom = (boardOrientation === 'w' && whiteWinning) || (boardOrientation === 'b' && !whiteWinning);
    evalBarScore.classList.toggle('eval-top', !scoreAtBottom);
  }

  function renderAnalysisPanel() {
    if (!reviewMode || !analysisData) {
      analysisReportCard.classList.add('hidden');
      evalBarContainer.classList.add('hidden');
      scrubberBar.classList.add('hidden');
      return;
    }

    analysisReportCard.classList.remove('hidden');
    scrubberBar.classList.remove('hidden');

    whiteAccValue.textContent = `${analysisData.whiteAccuracy.toFixed(1)}%`;
    blackAccValue.textContent = `${analysisData.blackAccuracy.toFixed(1)}%`;

    const totalPlies = analysisData.moves.length;
    scrubPosLabel.textContent = `${reviewPly} / ${totalPlies}`;
    scrubStartBtn.disabled = reviewPly === 0;
    scrubPrevBtn.disabled = reviewPly === 0;
    scrubNextBtn.disabled = reviewPly >= totalPlies;
    scrubEndBtn.disabled = reviewPly >= totalPlies;

    const currentCp =
      reviewPly === 0
        ? analysisData.initialEvalWhiteCp
        : analysisData.moves[reviewPly - 1].evalWhiteCp;
    renderEvalBar(currentCp);

    if (reviewPly === 0) {
      selectedMoveInsight.innerHTML =
        'Starting position. Tap <strong>&gt;</strong> or click any move in the list to inspect move quality.';
    } else {
      const item = analysisData.moves[reviewPly - 1];
      const q = item.classification;
      const sideLabel = item.color === 'w' ? 'White' : 'Black';
      let bestNote = '';
      if (
        item.bestMove &&
        ['inaccuracy', 'mistake', 'blunder'].includes(q.key) &&
        item.bestMove.san !== item.san
      ) {
        bestNote = ` Best was <strong>${item.bestMove.san}</strong> (highlighted in green).`;
      }
      selectedMoveInsight.innerHTML = `<span class="insight-tag tag-${q.key}">${getMoveLogoHtml(q.key, 'logo-inline')} ${q.label}</span> <strong>${item.moveNumber}${item.color === 'w' ? '.' : '...'} ${item.san}</strong> (${sideLabel}).${bestNote}`;
    }

    // Render pro summary breakdown table (White count | Category Badge | Black count)
    const c = analysisData.counts;
    const rows = [
      { key: 'brilliant', symbol: '!!', label: 'Brilliant' },
      { key: 'great', symbol: '!', label: 'Great' },
      { key: 'best', symbol: '★', label: 'Best' },
      { key: 'book', symbol: '📖', label: 'Book' },
      { key: 'excellent', symbol: '✓', label: 'Excellent' },
      { key: 'good', symbol: '•', label: 'Good' },
      { key: 'inaccuracy', symbol: '?!', label: 'Inaccuracy' },
      { key: 'mistake', symbol: '?', label: 'Mistake' },
      { key: 'blunder', symbol: '??', label: 'Blunder' }
    ];
    analysisBreakdown.innerHTML = `
      <div class="breakdown-header-row">
        <span>White</span>
        <span>Move Quality</span>
        <span>Black</span>
      </div>
      ${rows
        .map(
          (r) => `
          <div class="breakdown-row row-${r.key}">
            <strong class="bd-count">${c.w[r.key] ?? 0}</strong>
            <span class="breakdown-label">
              ${getMoveLogoHtml(r.key, 'logo-table')}
              <span>${r.label}</span>
            </span>
            <strong class="bd-count">${c.b[r.key] ?? 0}</strong>
          </div>`
        )
        .join('')}
    `;
  }

  function renderBoard(animateMove = null) {
    let activeFen = null;
    let activeLastMove = null;
    let bestHintMove = null;
    let boardMoveClassification = null; // { to, key, label }

    if (reviewMode && analysisData) {
      if (reviewPly === 0) {
        activeFen = analysisData.startFen;
      } else {
        const entry = analysisData.moves[reviewPly - 1];
        activeFen = entry.fenAfter;
        activeLastMove = { from: entry.from, to: entry.to };
        boardMoveClassification = {
          to: entry.to,
          key: entry.classification.key,
          label: entry.classification.label
        };
        if (
          entry.bestMove &&
          ['inaccuracy', 'mistake', 'blunder'].includes(entry.classification.key) &&
          entry.bestMove.san !== entry.san
        ) {
          bestHintMove = entry.bestMove;
        }
      }
    } else if (roomState) {
      activeFen = roomState.fen;
      activeLastMove = roomState.lastMove;
    } else {
      return;
    }

    const isMyTurn = !reviewMode && roomState && roomState.turn === roomState.myColor;
    const showProjected =
      !reviewMode &&
      roomState &&
      !isMyTurn &&
      roomState.status === 'playing' &&
      premoveQueue.length > 0 &&
      multiPremoveEnabled;

    const boardMatrix = showProjected
      ? getProjectedBoard(activeFen, premoveQueue)
      : parseFenBoard(activeFen);

    const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const ranks = ['8', '7', '6', '5', '4', '3', '2', '1'];

    const rowIndices = boardOrientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
    const colIndices = boardOrientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];

    const legalTargets =
      selectedSquare && isMyTurn && roomState.legalMoves[selectedSquare]
        ? roomState.legalMoves[selectedSquare]
        : [];
    const legalMap = new Map(legalTargets.map((m) => [m.to, m]));

    const premoveTargets =
      !reviewMode && selectedSquare && !isMyTurn && roomState && roomState.status === 'playing'
        ? new Set(computePremoveTargets(boardMatrix, selectedSquare, roomState.myColor))
        : new Set();

    const premoveSquareStep = new Map();
    if (!reviewMode) {
      premoveQueue.forEach((pm, idx) => {
        premoveSquareStep.set(pm.from, idx + 1);
        premoveSquareStep.set(pm.to, idx + 1);
      });
    }

    chessBoard.innerHTML = '';

    rowIndices.forEach((r, visualRowIdx) => {
      colIndices.forEach((c, visualColIdx) => {
        const sqName = `${files[c]}${ranks[r]}`;
        const piece = boardMatrix[r][c];
        const isLight = (r + c) % 2 === 0;

        const sqDiv = document.createElement('div');
        sqDiv.className = `square ${isLight ? 'light' : 'dark'}`;
        sqDiv.dataset.square = sqName;

        if (activeLastMove && (activeLastMove.from === sqName || activeLastMove.to === sqName)) {
          sqDiv.classList.add('last-move');
        }

        if (bestHintMove && (bestHintMove.from === sqName || bestHintMove.to === sqName)) {
          sqDiv.classList.add('best-move-hint');
        }

        if (boardMoveClassification && boardMoveClassification.to === sqName) {
          const boardBadge = document.createElement('div');
          boardBadge.className = 'board-move-logo';
          boardBadge.title = `${boardMoveClassification.label} move`;
          boardBadge.innerHTML = (MOVE_TYPE_LOGOS[boardMoveClassification.key] || MOVE_TYPE_LOGOS.good).svg;
          sqDiv.appendChild(boardBadge);
        }

        if (premoveSquareStep.has(sqName)) {
          sqDiv.classList.add('premove-sq');
          if (premoveQueue.length > 1) {
            const stepBadge = document.createElement('span');
            stepBadge.className = 'premove-step-badge';
            stepBadge.textContent = String(premoveSquareStep.get(sqName));
            sqDiv.appendChild(stepBadge);
          }
        }

        if (!reviewMode && selectedSquare === sqName) {
          sqDiv.classList.add(isMyTurn ? 'selected' : 'premove-select');
        }

        if (!reviewMode && roomState && roomState.inCheck && piece && piece.type === 'k' && piece.color === roomState.turn) {
          sqDiv.classList.add('in-check');
        }

        const legalMove = legalMap.get(sqName);
        if (legalMove) {
          sqDiv.classList.add(legalMove.capture || piece ? 'legal-capture' : 'legal-empty');
        } else if (premoveTargets.has(sqName)) {
          sqDiv.classList.add('premove-target');
        }

        if (visualColIdx === 0) {
          const rankSpan = document.createElement('span');
          rankSpan.className = 'coord-rank';
          rankSpan.textContent = ranks[r];
          sqDiv.appendChild(rankSpan);
        }
        if (visualRowIdx === 7) {
          const fileSpan = document.createElement('span');
          fileSpan.className = 'coord-file';
          fileSpan.textContent = files[c];
          sqDiv.appendChild(fileSpan);
        }

        if (piece) {
          const pieceDiv = document.createElement('div');
          pieceDiv.className = `piece-wrap${piece.isPremoveGhost ? ' premove-ghost' : ''}`;
          pieceDiv.innerHTML = window.BrotherPieces.getPieceSvg(piece.color, piece.type);

          if (!reviewMode && roomState && roomState.status === 'playing' && piece.color === roomState.myColor) {
            pieceDiv.draggable = true;
            pieceDiv.addEventListener('dragstart', (ev) => {
              selectedSquare = sqName;
              ev.dataTransfer.setData('text/plain', sqName);
            });
          }

          sqDiv.appendChild(pieceDiv);
        }

        sqDiv.addEventListener('dragover', (ev) => {
          ev.preventDefault();
        });

        sqDiv.addEventListener('drop', (ev) => {
          ev.preventDefault();
          const fromSq = ev.dataTransfer.getData('text/plain') || selectedSquare;
          if (fromSq && fromSq !== sqName) {
            tryMove(fromSq, sqName);
          }
        });

        sqDiv.addEventListener('click', () => handleSquareClick(sqName, piece));
        chessBoard.appendChild(sqDiv);
      });
    });

    if (animateMove && animateMove.from && animateMove.to) {
      animateLatestMove(animateMove.from, animateMove.to);
    }
  }

  function renderMoveHistory() {
    const hist =
      reviewMode && analysisData
        ? analysisData.moves.map((m) => m.san)
        : roomState
          ? roomState.history || []
          : [];

    moveCountBadge.textContent = `${hist.length} ${hist.length === 1 ? 'move' : 'moves'}`;

    if (hist.length === 0) {
      moveHistoryList.innerHTML = '<div class="empty-history">Moves will appear here once the match begins.</div>';
      return;
    }

    let html = '';
    for (let i = 0; i < hist.length; i += 2) {
      const moveNum = Math.floor(i / 2) + 1;
      const whiteSan = hist[i] || '';
      const blackSan = hist[i + 1] || '';

      const wPly = i + 1;
      const bPly = i + 2;

      const whiteLatest = !reviewMode && i === hist.length - 1 ? ' latest' : '';
      const blackLatest = !reviewMode && i + 1 === hist.length - 1 ? ' latest' : '';
      const whiteActive = reviewMode && reviewPly === wPly ? ' active-ply' : '';
      const blackActive = reviewMode && reviewPly === bPly ? ' active-ply' : '';

      let wBadge = '';
      let bBadge = '';
      if (analysisData) {
        const wItem = analysisData.moves[i];
        if (wItem) {
          wBadge = getMoveLogoHtml(wItem.classification.key, 'logo-history');
        }
        const bItem = analysisData.moves[i + 1];
        if (bItem) {
          bBadge = getMoveLogoHtml(bItem.classification.key, 'logo-history');
        }
      }

      html += `
        <div class="move-row">
          <span class="move-num">${moveNum}.</span>
          <span class="move-san${whiteLatest}${whiteActive}" data-ply="${wPly}">${whiteSan}${wBadge}</span>
          <span class="move-san${blackLatest}${blackActive}" data-ply="${blackPly}">${blackSan}${bBadge}</span>
        </div>
      `;
    }
    moveHistoryList.innerHTML = html;

    // Allow clicking any move to inspect it in Review Mode (once game is finished or analyzed)
    moveHistoryList.querySelectorAll('.move-san[data-ply]').forEach((el) => {
      const ply = Number(el.dataset.ply);
      if (!ply || ply > hist.length) return;
      el.addEventListener('click', () => {
        if (analysisData) {
          reviewMode = true;
          setReviewPly(ply);
        } else if (roomState && roomState.status === 'finished') {
          startRoomAnalysis();
        }
      });
    });

    if (reviewMode) {
      const activeEl = moveHistoryList.querySelector('.move-san.active-ply');
      if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
    } else {
      moveHistoryList.scrollTop = moveHistoryList.scrollHeight;
    }
  }

  function formatResultMessage(state) {
    const myColor = state.myColor;
    const iWon = state.winner === myColor;
    const isDraw = state.winner === 'draw';

    const reasonLabels = {
      checkmate: 'by checkmate',
      timeout: 'on time',
      resignation: 'by resignation',
      stalemate: 'by stalemate',
      insufficient_material: 'due to insufficient material',
      threefold_repetition: 'by threefold repetition',
      agreement: 'by mutual agreement',
      draw: 'by draw rule'
    };

    const reasonText = reasonLabels[state.resultReason] || '';
    if (isDraw) return `Game Drawn ${reasonText}!`;
    return iWon ? `Victory! You won ${reasonText}.` : `Defeat. Your opponent won ${reasonText}.`;
  }

  function renderActionBanner() {
    actionBanner.classList.add('hidden');
    actionBanner.classList.remove('banner-gameover');
    actionBannerButtons.innerHTML = '';

    if (standaloneReview || !roomState) return;

    if (roomState.status === 'finished') {
      actionBanner.classList.remove('hidden');
      actionBanner.classList.add('banner-gameover');
      const oppColor = roomState.myColor === 'w' ? 'b' : 'w';
      const oppWantsRematch = roomState.rematchVotes && roomState.rematchVotes[oppColor];
      const iWantRematch = roomState.rematchVotes && roomState.rematchVotes[roomState.myColor];

      let msg = formatResultMessage(roomState);
      if (oppWantsRematch && !iWantRematch) {
        msg += ' — Your opponent wants a rematch!';
      } else if (iWantRematch && !oppWantsRematch) {
        msg += ' — Waiting for opponent to accept rematch...';
      }
      actionBannerText.textContent = msg;

      if (!reviewMode && (roomState.history || []).length > 0) {
        const analyzeBtn = document.createElement('button');
        analyzeBtn.type = 'button';
        analyzeBtn.className = 'btn btn-primary banner-analyze-btn';
        analyzeBtn.textContent = analysisData ? 'View Analysis' : '★ Analyze';
        analyzeBtn.addEventListener('click', startRoomAnalysis);
        actionBannerButtons.appendChild(analyzeBtn);
      }

      if (!iWantRematch) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-gold btn-sm';
        btn.textContent = oppWantsRematch ? 'Accept Rematch' : 'Rematch';
        btn.addEventListener('click', () => socket.emit('requestRematch'));
        actionBannerButtons.appendChild(btn);
      }
      return;
    }

    if (roomState.undoRequest) {
      actionBanner.classList.remove('hidden');
      if (roomState.undoRequest !== roomState.myColor) {
        actionBannerText.textContent = 'Your opponent requests to take back the last move.';
        const approveBtn = document.createElement('button');
        approveBtn.type = 'button';
        approveBtn.className = 'btn btn-primary btn-sm';
        approveBtn.textContent = 'Approve';
        approveBtn.addEventListener('click', () => socket.emit('respondUndo', { accept: true }));

        const declineBtn = document.createElement('button');
        declineBtn.type = 'button';
        declineBtn.className = 'btn btn-ghost btn-sm';
        declineBtn.textContent = 'Decline';
        declineBtn.addEventListener('click', () => socket.emit('respondUndo', { accept: false }));

        actionBannerButtons.appendChild(approveBtn);
        actionBannerButtons.appendChild(declineBtn);
      } else {
        actionBannerText.textContent = 'Undo request sent — waiting for opponent approval...';
      }
      return;
    }

    if (roomState.drawOffer) {
      actionBanner.classList.remove('hidden');
      if (roomState.drawOffer !== roomState.myColor) {
        actionBannerText.textContent = 'Your opponent offers a draw.';
        const acceptBtn = document.createElement('button');
        acceptBtn.type = 'button';
        acceptBtn.className = 'btn btn-primary btn-sm';
        acceptBtn.textContent = 'Accept Draw';
        acceptBtn.addEventListener('click', () => socket.emit('respondDraw', { accept: true }));

        const declineBtn = document.createElement('button');
        declineBtn.type = 'button';
        declineBtn.className = 'btn btn-ghost btn-sm';
        declineBtn.textContent = 'Decline';
        declineBtn.addEventListener('click', () => socket.emit('respondDraw', { accept: false }));

        actionBannerButtons.appendChild(acceptBtn);
        actionBannerButtons.appendChild(declineBtn);
      } else {
        actionBannerText.textContent = 'Draw offer sent — waiting for opponent...';
      }
    }
  }

  function renderGame(animateMove = null) {
    if (!roomState && !standaloneReview) return;

    lobbyView.classList.add('hidden');
    gameView.classList.remove('hidden');
    leaveRoomBtn.classList.remove('hidden');

    const topColor = boardOrientation === 'w' ? 'b' : 'w';
    const bottomColor = boardOrientation;

    topColorBadge.textContent = topColor === 'w' ? 'White' : 'Black';
    topColorBadge.className = `side-pill ${topColor === 'w' ? 'side-white' : 'side-black'}`;

    bottomColorBadge.textContent = bottomColor === 'w' ? 'White' : 'Black';
    bottomColorBadge.className = `side-pill ${bottomColor === 'w' ? 'side-white' : 'side-black'}`;

    if (standaloneReview && analysisData) {
      topPlayerName.textContent = topColor === 'w' ? 'White' : 'Black';
      bottomPlayerName.textContent = bottomColor === 'w' ? 'White' : 'Black';
      topPresenceDot.className = 'presence-dot online';
      bottomPresenceDot.className = 'presence-dot online';
      topPlayerBar.classList.remove('active-turn');
      bottomPlayerBar.classList.remove('active-turn');

      const activeFen =
        reviewPly === 0 ? analysisData.startFen : analysisData.moves[reviewPly - 1].fenAfter;
      const cap = computeCapturedFromFen(activeFen);
      renderCapturedList(
        topCapturedPieces,
        topColor === 'w' ? cap.byWhite : cap.byBlack,
        topColor === 'w' ? 'b' : 'w'
      );
      renderCapturedList(
        bottomCapturedPieces,
        bottomColor === 'w' ? cap.byWhite : cap.byBlack,
        bottomColor === 'w' ? 'b' : 'w'
      );
      const topAdv = topColor === 'w' ? cap.whiteAdvantage : cap.blackAdvantage;
      const bottomAdv = bottomColor === 'w' ? cap.whiteAdvantage : cap.blackAdvantage;
      topMaterialDiff.textContent = topAdv > 0 ? `+${topAdv}` : '';
      bottomMaterialDiff.textContent = bottomAdv > 0 ? `+${bottomAdv}` : '';

      topClock.textContent = '--:--';
      bottomClock.textContent = '--:--';
      topClock.classList.remove('clock-running', 'clock-low');
      bottomClock.classList.remove('clock-running', 'clock-low');

      waitingOverlay.classList.add('hidden');
      sidebarRoomCode.textContent = 'ANALYSIS';
      sidebarCopyBtn.classList.add('hidden');
      sidebarTimeControl.textContent = 'PGN Review';
      turnStatusLine.classList.remove('premove-active');
      turnStatusLine.textContent = 'Reviewing imported game';
      if (pmBarEl) pmBarEl.classList.add('hidden');
      if (clearPremovesBtn) clearPremovesBtn.classList.add('hidden');

      undoBtn.disabled = true;
      drawBtn.disabled = true;
      resignBtn.disabled = true;
      postGameActions.classList.add('hidden');

      renderActionBanner();
      renderAnalysisPanel();
      renderBoard(null);
      renderMoveHistory();
      return;
    }

    sidebarCopyBtn.classList.remove('hidden');
    if (pmBarEl) pmBarEl.classList.remove('hidden');

    const topPlayer = roomState.players[topColor];
    const bottomPlayer = roomState.players[bottomColor];

    topPlayerName.textContent = topPlayer
      ? `${topPlayer.name}${topColor === roomState.myColor ? ' (You)' : ''}`
      : 'Waiting for brother...';
    bottomPlayerName.textContent = bottomPlayer
      ? `${bottomPlayer.name}${bottomColor === roomState.myColor ? ' (You)' : ''}`
      : 'Waiting...';

    topPresenceDot.className = `presence-dot ${topPlayer && topPlayer.connected ? 'online' : 'offline'}`;
    bottomPresenceDot.className = `presence-dot ${bottomPlayer && bottomPlayer.connected ? 'online' : 'offline'}`;

    const isPlaying = roomState.status === 'playing';
    topPlayerBar.classList.toggle('active-turn', isPlaying && roomState.turn === topColor);
    bottomPlayerBar.classList.toggle('active-turn', isPlaying && roomState.turn === bottomColor);

    const cap =
      reviewMode && analysisData
        ? computeCapturedFromFen(
            reviewPly === 0 ? analysisData.startFen : analysisData.moves[reviewPly - 1].fenAfter
          )
        : roomState.captured || { byWhite: [], byBlack: [], whiteAdvantage: 0, blackAdvantage: 0 };

    renderCapturedList(
      topCapturedPieces,
      topColor === 'w' ? cap.byWhite : cap.byBlack,
      topColor === 'w' ? 'b' : 'w'
    );
    renderCapturedList(
      bottomCapturedPieces,
      bottomColor === 'w' ? cap.byWhite : cap.byBlack,
      bottomColor === 'w' ? 'b' : 'w'
    );

    const topAdv = topColor === 'w' ? cap.whiteAdvantage : cap.blackAdvantage;
    const bottomAdv = bottomColor === 'w' ? cap.whiteAdvantage : cap.blackAdvantage;
    topMaterialDiff.textContent = topAdv > 0 ? `+${topAdv}` : '';
    bottomMaterialDiff.textContent = bottomAdv > 0 ? `+${bottomAdv}` : '';

    if (roomState.status === 'waiting') {
      waitingOverlay.classList.remove('hidden');
      inviteLinkInput.value = buildInviteUrl(roomState.roomCode);
      displayRoomCode.textContent = roomState.roomCode;
    } else {
      waitingOverlay.classList.add('hidden');
    }

    sidebarRoomCode.textContent = roomState.roomCode;
    const inc = roomState.timeControl.increment;
    sidebarTimeControl.textContent = `${roomState.timeControl.minutes} min${inc > 0 ? ` + ${inc}s` : ''}`;

    turnStatusLine.classList.remove('premove-active');
    if (clearPremovesBtn) {
      clearPremovesBtn.classList.toggle('hidden', premoveQueue.length === 0 || !isPlaying);
    }

    if (reviewMode) {
      turnStatusLine.textContent = 'Move Analyzer Review Mode';
    } else if (roomState.status === 'waiting') {
      turnStatusLine.textContent = 'Share the room link so your brother can join.';
    } else if (roomState.status === 'playing') {
      const myTurn = roomState.turn === roomState.myColor;
      const checkNote = roomState.inCheck ? ' (CHECK!)' : '';
      if (premoveQueue.length > 0 && !myTurn) {
        const seqStr = premoveQueue.map((m) => `${m.from}→${m.to}`).join(', ');
        turnStatusLine.textContent = `Premoves (${premoveQueue.length}): ${seqStr}`;
        turnStatusLine.classList.add('premove-active');
      } else {
        turnStatusLine.textContent = myTurn
          ? `Your turn to move${checkNote}`
          : `Opponent's turn${checkNote}`;
      }
    } else {
      turnStatusLine.textContent = formatResultMessage(roomState);
    }

    undoBtn.disabled = !isPlaying || (roomState.history || []).length === 0 || Boolean(roomState.undoRequest);
    drawBtn.disabled = !isPlaying || Boolean(roomState.drawOffer);
    resignBtn.disabled = !isPlaying;

    if (roomState.status === 'finished') {
      postGameActions.classList.remove('hidden');
      analyzeGameBtn.disabled = (roomState.history || []).length === 0;
      analyzeGameBtn.textContent = analysisData ? '★ View Analysis Report' : '★ Analyze Moves';

      const iVoted = roomState.rematchVotes && roomState.rematchVotes[roomState.myColor];
      rematchBtn.disabled = Boolean(iVoted);
      rematchBtn.textContent = iVoted ? '✓ Rematch Requested' : '↻ Play Rematch';
    } else {
      postGameActions.classList.add('hidden');
    }

    renderActionBanner();
    renderAnalysisPanel();
    renderBoard(reviewMode ? null : animateMove);
    renderMoveHistory();
    renderClocks();
  }

  function renderClocks() {
    if (!roomState || standaloneReview) return;
    const elapsed =
      clockSnapshot.activeTurn && roomState.status === 'playing'
        ? Math.max(0, performance.now() - clockSnapshot.receivedAtPerf)
        : 0;

    const wMs =
      clockSnapshot.activeTurn === 'w'
        ? Math.max(0, clockSnapshot.whiteTimeMs - elapsed)
        : clockSnapshot.whiteTimeMs;
    const bMs =
      clockSnapshot.activeTurn === 'b'
        ? Math.max(0, clockSnapshot.blackTimeMs - elapsed)
        : clockSnapshot.blackTimeMs;

    const topColor = boardOrientation === 'w' ? 'b' : 'w';
    const bottomColor = boardOrientation;

    const topMs = topColor === 'w' ? wMs : bMs;
    const bottomMs = bottomColor === 'w' ? wMs : bMs;

    topClock.textContent = formatClockMs(topMs);
    bottomClock.textContent = formatClockMs(bottomMs);

    const isPlaying = roomState.status === 'playing';
    topClock.classList.toggle('clock-running', isPlaying && roomState.turn === topColor);
    bottomClock.classList.toggle('clock-running', isPlaying && roomState.turn === bottomColor);

    topClock.classList.toggle('clock-low', isPlaying && topMs > 0 && topMs <= 15000);
    bottomClock.classList.toggle('clock-low', isPlaying && bottomMs > 0 && bottomMs <= 15000);
  }

  setInterval(renderClocks, 100);

  socket.on('connect', () => {
    connectionBadge.className = 'conn-badge conn-online';
    connectionText.textContent = 'Connected';

    const saved = loadSession();
    const urlRoom = new URLSearchParams(window.location.search).get('room');

    if (saved && saved.roomCode && saved.playerToken) {
      if (!urlRoom || urlRoom.toUpperCase() === saved.roomCode.toUpperCase()) {
        socket.emit(
          'joinRoom',
          {
            roomCode: saved.roomCode,
            playerToken: saved.playerToken,
            name: saved.name
          },
          (res) => {
            if (res && res.ok) {
              boardOrientation = res.myColor;
            } else {
              clearSession();
              if (urlRoom) {
                joinCodeInput.value = urlRoom.toUpperCase();
                joinNameInput.focus();
              }
            }
          }
        );
        return;
      }
    }

    if (urlRoom) {
      joinCodeInput.value = urlRoom.toUpperCase();
      joinNameInput.focus();
    }
  });

  socket.on('disconnect', () => {
    connectionBadge.className = 'conn-badge conn-offline';
    connectionText.textContent = 'Reconnecting...';
  });

  socket.on('roomState', (state) => {
    const previousState = roomState;
    roomState = state;
    standaloneReview = false;

    clockSnapshot = {
      whiteTimeMs: state.clocks.whiteTimeMs,
      blackTimeMs: state.clocks.blackTimeMs,
      activeTurn: state.status === 'playing' ? state.turn : null,
      receivedAtPerf: performance.now()
    };

    if (!previousState || previousState.myColor !== state.myColor) {
      boardOrientation = state.myColor;
      premoveQueue = [];
      lastAnimatedMoveKey = null;
    }

    // Reset previous game's analysis when a new match starts
    if (state.status === 'playing') {
      analysisData = null;
      reviewMode = false;
    }

    if (state.status !== 'playing') {
      premoveQueue = [];
    }

    const newMoveCount = (state.history || []).length;

    if (newMoveCount < prevMoveCount) {
      premoveQueue = [];
    }

    let moveToAnimate = null;
    if (state.lastMove && newMoveCount > 0) {
      const moveKey = `${newMoveCount}:${state.lastMove.from}-${state.lastMove.to}`;
      if (moveKey !== lastAnimatedMoveKey && newMoveCount >= prevMoveCount) {
        lastAnimatedMoveKey = moveKey;
        moveToAnimate = state.lastMove;
      }
    }

    if (prevStatus === 'waiting' && state.status === 'playing') {
      window.BrotherSound.playGameStart();
    } else if (prevStatus === 'playing' && state.status === 'finished') {
      window.BrotherSound.playGameEnd();
    } else if (newMoveCount > prevMoveCount) {
      const latestSan = state.history[newMoveCount - 1] || '';
      if (state.inCheck) window.BrotherSound.playCheck();
      else if (latestSan.includes('x')) window.BrotherSound.playCapture();
      else window.BrotherSound.playMove();
    } else if (
      (state.drawOffer && state.drawOffer !== state.myColor && (!previousState || !previousState.drawOffer)) ||
      (state.undoRequest && state.undoRequest !== state.myColor && (!previousState || !previousState.undoRequest))
    ) {
      window.BrotherSound.playNotify();
    }

    prevMoveCount = newMoveCount;
    prevStatus = state.status;

    renderGame(moveToAnimate);

    if (state.status === 'playing' && state.turn === state.myColor && premoveQueue.length > 0) {
      const nextPm = premoveQueue.shift();
      selectedSquare = null;

      const legalFrom = state.legalMoves[nextPm.from] || [];
      const isLegal = legalFrom.some((m) => m.to === nextPm.to);
      if (isLegal) {
        socket.emit(
          'makeMove',
          {
            from: nextPm.from,
            to: nextPm.to,
            promotion: nextPm.promotion || 'q'
          },
          (res) => {
            if (!res || !res.ok) {
              premoveQueue = [];
              renderGame();
            }
          }
        );
      } else {
        premoveQueue = [];
        renderGame();
      }
    }
  });

  socket.on('clockSync', (sync) => {
    if (!roomState || roomState.status !== 'playing') return;
    clockSnapshot = {
      whiteTimeMs: sync.whiteTimeMs,
      blackTimeMs: sync.blackTimeMs,
      activeTurn: sync.turn,
      receivedAtPerf: performance.now()
    };
    renderClocks();
  });
})();
