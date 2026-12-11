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

  let selectedMinutes = 5;
  let roomState = null;
  let boardOrientation = 'w';
  let selectedSquare = null;
  let premoveQueue = []; // Array of { from, to, promotion }
  let multiPremoveEnabled = localStorage.getItem(MULTI_PREMOVE_KEY) !== 'false';
  let pendingPromotionMove = null; // { from, to, isPremove }
  let resignConfirmPending = false;
  let resignConfirmTimer = null;
  let prevMoveCount = 0;
  let prevStatus = null;
  let lastAnimatedMoveKey = null;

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

  const undoBtn = document.getElementById('undoBtn');
  const drawBtn = document.getElementById('drawBtn');
  const flipBtn = document.getElementById('flipBtn');
  const resignBtn = document.getElementById('resignBtn');
  const rematchBtn = document.getElementById('rematchBtn');

  const moveCountBadge = document.getElementById('moveCountBadge');
  const moveHistoryList = document.getElementById('moveHistoryList');

  const promotionModal = document.getElementById('promotionModal');
  const promotionChoices = document.getElementById('promotionChoices');

  // Inject Multi-Premove toggle & Clear Premoves bar right below turnStatusLine
  let clearPremovesBtn = null;
  let multiPremoveCheckbox = null;
  if (turnStatusLine && turnStatusLine.parentElement) {
    const pmBar = document.createElement('div');
    pmBar.className = 'premove-controls-bar';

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

    pmBar.appendChild(label);
    pmBar.appendChild(clearPremovesBtn);
    turnStatusLine.parentElement.appendChild(pmBar);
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

  function squareToCoords(sqName) {
    const files = 'abcdefgh';
    const col = files.indexOf(sqName[0]);
    const row = 8 - Number(sqName[1]);
    if (col < 0 || row < 0 || row > 7) return null;
    return { row, col };
  }

  // Builds a projected 8x8 board matrix after applying all queued premoves in order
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
      const temp = document.createElement('input');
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
    if (roomState && roomState.status === 'playing') {
      const ok = window.confirm('A match is currently in progress. Leave this room?');
      if (!ok) return;
    }
    clearSession();
    roomState = null;
    selectedSquare = null;
    premoveQueue = [];
    lastAnimatedMoveKey = null;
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
    if (roomState) copyText(buildInviteUrl(roomState.roomCode), sidebarCopyBtn, 'Copy Invite');
  });

  flipBtn.addEventListener('click', () => {
    boardOrientation = boardOrientation === 'w' ? 'b' : 'w';
    if (roomState) renderGame();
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

  // Right-click on board cancels queued premoves or selection
  chessBoard.addEventListener('contextmenu', (e) => {
    e.preventDefault();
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
    if (!roomState || roomState.status !== 'playing') return false;

    // Case A: Our turn -> execute normal legal move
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

    // Case B: Opponent's turn -> queue premove(s)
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
    if (!roomState || roomState.status !== 'playing') return;

    const isMyTurn = roomState.turn === roomState.myColor;

    // 1. Normal turn handling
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

    // 2. Opponent's turn -> Premove / Multi-Premove handling
    if (selectedSquare) {
      if (selectedSquare === squareName) {
        selectedSquare = null;
        renderGame();
        return;
      }
      const queued = tryMove(selectedSquare, squareName);
      if (queued) return;
    }

    // If user taps an empty or opponent square when no piece is currently selected, clear queued premoves
    if (premoveQueue.length > 0 && (!pieceOnSquare || pieceOnSquare.color !== roomState.myColor)) {
      premoveQueue = [];
      selectedSquare = null;
      renderGame();
      return;
    }

    // Select own piece (from projected board in multi-premove mode, or base board in single-premove mode)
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

  function renderBoard(animateMove = null) {
    if (!roomState) return;
    const isMyTurn = roomState.turn === roomState.myColor;
    const showProjected = !isMyTurn && roomState.status === 'playing' && premoveQueue.length > 0 && multiPremoveEnabled;
    const boardMatrix = showProjected
      ? getProjectedBoard(roomState.fen, premoveQueue)
      : parseFenBoard(roomState.fen);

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
      selectedSquare && !isMyTurn && roomState.status === 'playing'
        ? new Set(computePremoveTargets(boardMatrix, selectedSquare, roomState.myColor))
        : new Set();

    // Map each square involved in premoveQueue to its step index (1-based)
    const premoveSquareStep = new Map();
    premoveQueue.forEach((pm, idx) => {
      premoveSquareStep.set(pm.from, idx + 1);
      premoveSquareStep.set(pm.to, idx + 1);
    });

    chessBoard.innerHTML = '';

    rowIndices.forEach((r, visualRowIdx) => {
      colIndices.forEach((c, visualColIdx) => {
        const sqName = `${files[c]}${ranks[r]}`;
        const piece = boardMatrix[r][c];
        const isLight = (r + c) % 2 === 0;

        const sqDiv = document.createElement('div');
        sqDiv.className = `square ${isLight ? 'light' : 'dark'}`;
        sqDiv.dataset.square = sqName;

        if (
          roomState.lastMove &&
          (roomState.lastMove.from === sqName || roomState.lastMove.to === sqName)
        ) {
          sqDiv.classList.add('last-move');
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

        if (selectedSquare === sqName) {
          sqDiv.classList.add(isMyTurn ? 'selected' : 'premove-select');
        }

        if (roomState.inCheck && piece && piece.type === 'k' && piece.color === roomState.turn) {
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

          if (roomState.status === 'playing' && piece.color === roomState.myColor) {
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
    const hist = roomState.history || [];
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
      const whiteLatest = i === hist.length - 1 ? ' latest' : '';
      const blackLatest = i + 1 === hist.length - 1 ? ' latest' : '';

      html += `
        <div class="move-row">
          <span class="move-num">${moveNum}.</span>
          <span class="move-san${whiteLatest}">${whiteSan}</span>
          <span class="move-san${blackLatest}">${blackSan}</span>
        </div>
      `;
    }
    moveHistoryList.innerHTML = html;
    moveHistoryList.scrollTop = moveHistoryList.scrollHeight;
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

    if (!roomState) return;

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
    if (!roomState) return;

    lobbyView.classList.add('hidden');
    gameView.classList.remove('hidden');
    leaveRoomBtn.classList.remove('hidden');

    const topColor = boardOrientation === 'w' ? 'b' : 'w';
    const bottomColor = boardOrientation;

    const topPlayer = roomState.players[topColor];
    const bottomPlayer = roomState.players[bottomColor];

    topColorBadge.textContent = topColor === 'w' ? 'White' : 'Black';
    topColorBadge.className = `side-pill ${topColor === 'w' ? 'side-white' : 'side-black'}`;

    bottomColorBadge.textContent = bottomColor === 'w' ? 'White' : 'Black';
    bottomColorBadge.className = `side-pill ${bottomColor === 'w' ? 'side-white' : 'side-black'}`;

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

    const cap = roomState.captured || { byWhite: [], byBlack: [], whiteAdvantage: 0, blackAdvantage: 0 };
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

    if (roomState.status === 'waiting') {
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
      rematchBtn.classList.remove('hidden');
      const iVoted = roomState.rematchVotes && roomState.rematchVotes[roomState.myColor];
      rematchBtn.disabled = Boolean(iVoted);
      rematchBtn.textContent = iVoted ? '✓ Rematch Requested' : '↻ Play Rematch';
    } else {
      rematchBtn.classList.add('hidden');
    }

    renderActionBanner();
    renderBoard(animateMove);
    renderMoveHistory();
    renderClocks();
  }

  function renderClocks() {
    if (!roomState) return;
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

    if (state.status !== 'playing') {
      premoveQueue = [];
    }

    const newMoveCount = (state.history || []).length;

    // Clear premove queue if an undo occurred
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

    // Execute the next queued premove immediately if it just became our turn!
    if (state.status === 'playing' && state.turn === state.myColor && premoveQueue.length > 0) {
      const nextPm = premoveQueue.shift();
      selectedSquare = null;

      const legalFrom = state.legalMoves[nextPm.from] || [];
      const isLegal = legalFrom.some((m) => m.to === nextPm.to);
      if (isLegal) {
        socket.emit('makeMove', {
          from: nextPm.from,
          to: nextPm.to,
          promotion: nextPm.promotion || 'q'
        }, (res) => {
          if (!res || !res.ok) {
            premoveQueue = [];
            renderGame();
          }
        });
      } else {
        // Premove was blocked/captured/illegal -> clear remaining premoves cleanly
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
