(function () {
  const socket = io();

  const SESSION_KEY = 'brotherchess_session_v1';

  // Client state
  let selectedMinutes = 5;
  let roomState = null;
  let boardOrientation = 'w'; // 'w' or 'b'
  let selectedSquare = null;
  let pendingPromotionMove = null; // { from, to }
  let resignConfirmPending = false;
  let resignConfirmTimer = null;
  let prevMoveCount = 0;
  let prevStatus = null;

  // Authoritative clock interpolation state
  let clockSnapshot = {
    whiteTimeMs: 300000,
    blackTimeMs: 300000,
    activeTurn: null,
    receivedAtPerf: performance.now()
  };

  // DOM Elements
  const lobbyView = document.getElementById('lobbyView');
  const gameView = document.getElementById('gameView');
  const lobbyAlert = document.getElementById('lobbyAlert');
  const connectionBadge = document.getElementById('connectionBadge');
  const connectionText = document.getElementById('connectionText');
  const muteBtn = document.getElementById('muteBtn');
  const muteIcon = document.getElementById('muteIcon');
  const leaveRoomBtn = document.getElementById('leaveRoomBtn');

  // Lobby Forms
  const createRoomForm = document.getElementById('createRoomForm');
  const hostNameInput = document.getElementById('hostNameInput');
  const minutesGrid = document.getElementById('minutesGrid');
  const incrementSelect = document.getElementById('incrementSelect');
  const colorSelect = document.getElementById('colorSelect');
  const hostPasscodeInput = document.getElementById('hostPasscodeInput');

  const joinRoomForm = document.getElementById('joinRoomForm');
  const joinNameInput = document.getElementById('joinNameInput');
  const joinCodeInput = document.getElementById('joinCodeInput');
  const joinPasscodeInput = document.getElementById('joinPasscodeInput');

  // Game UI Elements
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

  // Helper: Parse FEN board placement into 8x8 matrix [row 0 = rank 8 ... row 7 = rank 1]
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

  // Initialize mute button icon
  function updateMuteUi() {
    muteIcon.textContent = window.BrotherSound.isMuted() ? '🔇' : '🔊';
  }
  updateMuteUi();

  muteBtn.addEventListener('click', () => {
    window.BrotherSound.toggleMute();
    updateMuteUi();
  });

  // Minutes pill selection
  minutesGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.pill-btn');
    if (!btn) return;
    minutesGrid.querySelectorAll('.pill-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedMinutes = Number(btn.dataset.minutes);
  });

  // Create Private Room
  createRoomForm.addEventListener('submit', (e) => {
    e.preventDefault();
    showLobbyAlert('');
    const name = hostNameInput.value.trim();
    if (!name) return showLobbyAlert('Please enter your name.');

    const payload = {
      name,
      minutes: selectedMinutes,
      increment: Number(incrementSelect.value),
      color: colorSelect.value,
      passcode: hostPasscodeInput.value.trim()
    };

    socket.emit('createRoom', payload, (res) => {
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
  });

  // Join Private Room
  joinRoomForm.addEventListener('submit', (e) => {
    e.preventDefault();
    showLobbyAlert('');
    const name = joinNameInput.value.trim();
    const roomCode = joinCodeInput.value.trim().toUpperCase();
    const passcode = joinPasscodeInput.value.trim();

    if (!name) return showLobbyAlert('Please enter your name.');
    if (!roomCode) return showLobbyAlert('Please enter the 6-character room code.');

    const saved = loadSession();
    const playerToken = saved && saved.roomCode === roomCode ? saved.playerToken : '';

    socket.emit('joinRoom', { name, roomCode, passcode, playerToken }, (res) => {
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
  });

  // Leave Room button
  leaveRoomBtn.addEventListener('click', () => {
    if (roomState && roomState.status === 'playing') {
      const ok = window.confirm('A match is currently in progress. Leave this room?');
      if (!ok) return;
    }
    clearSession();
    roomState = null;
    selectedSquare = null;
    window.history.replaceState({}, '', '/');
    gameView.classList.add('hidden');
    leaveRoomBtn.classList.add('hidden');
    lobbyView.classList.remove('hidden');
    showLobbyAlert('');
  });

  // Copy Invite / Code Buttons
  copyLinkBtn.addEventListener('click', () => {
    if (roomState) copyText(buildInviteUrl(roomState.roomCode), copyLinkBtn, 'Copy Link');
  });

  copyCodeBtn.addEventListener('click', () => {
    if (roomState) copyText(roomState.roomCode, copyCodeBtn, 'Copy Code');
  });

  sidebarCopyBtn.addEventListener('click', () => {
    if (roomState) copyText(buildInviteUrl(roomState.roomCode), sidebarCopyBtn, 'Copy Invite');
  });

  // Flip Board
  flipBtn.addEventListener('click', () => {
    boardOrientation = boardOrientation === 'w' ? 'b' : 'w';
    if (roomState) renderGame();
  });

  // Request Undo
  undoBtn.addEventListener('click', () => {
    if (!roomState || roomState.status !== 'playing') return;
    socket.emit('requestUndo');
  });

  // Offer Draw
  drawBtn.addEventListener('click', () => {
    if (!roomState || roomState.status !== 'playing') return;
    socket.emit('offerDraw');
  });

  // Resign (with two-click safety confirmation)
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

  // Request Rematch
  rematchBtn.addEventListener('click', () => {
    if (!roomState || roomState.status !== 'finished') return;
    socket.emit('requestRematch');
  });

  // Attempt a move from -> to
  function tryMove(from, to) {
    if (!roomState || roomState.status !== 'playing') return false;
    if (roomState.turn !== roomState.myColor) return false;

    const legalFrom = roomState.legalMoves[from] || [];
    const targetInfo = legalFrom.find((m) => m.to === to);
    if (!targetInfo) return false;

    if (targetInfo.promotion) {
      openPromotionModal(from, to);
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

  function openPromotionModal(from, to) {
    pendingPromotionMove = { from, to };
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
        if (move) {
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

  // Handle square interaction
  function handleSquareClick(squareName, pieceOnSquare) {
    if (!roomState || roomState.status !== 'playing') return;
    if (roomState.turn !== roomState.myColor) return;

    // If a piece is already selected, check if clicked square is a legal destination
    if (selectedSquare) {
      if (selectedSquare === squareName) {
        selectedSquare = null;
        renderBoard();
        return;
      }
      const moved = tryMove(selectedSquare, squareName);
      if (moved) return;
    }

    // Otherwise select own piece if it has legal moves (or any own piece for clear feedback)
    if (pieceOnSquare && pieceOnSquare.color === roomState.myColor) {
      selectedSquare = squareName;
      renderBoard();
    } else {
      selectedSquare = null;
      renderBoard();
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

  function renderBoard() {
    if (!roomState) return;
    const boardMatrix = parseFenBoard(roomState.fen);
    const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const ranks = ['8', '7', '6', '5', '4', '3', '2', '1'];

    const rowIndices = boardOrientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
    const colIndices = boardOrientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];

    const legalTargets =
      selectedSquare && roomState.turn === roomState.myColor && roomState.legalMoves[selectedSquare]
        ? roomState.legalMoves[selectedSquare]
        : [];
    const legalMap = new Map(legalTargets.map((m) => [m.to, m]));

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

        if (selectedSquare === sqName) {
          sqDiv.classList.add('selected');
        }

        if (roomState.inCheck && piece && piece.type === 'k' && piece.color === roomState.turn) {
          sqDiv.classList.add('in-check');
        }

        const legalMove = legalMap.get(sqName);
        if (legalMove) {
          sqDiv.classList.add(legalMove.capture || piece ? 'legal-capture' : 'legal-empty');
        }

        // Rank & file edge labels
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
          pieceDiv.className = 'piece-wrap';
          pieceDiv.innerHTML = window.BrotherPieces.getPieceSvg(piece.color, piece.type);

          // Desktop drag support for own pieces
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

    // 1. Game Finished Banner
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

    // 2. Incoming Undo Request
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

    // 3. Incoming Draw Offer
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

  function renderGame() {
    if (!roomState) return;

    lobbyView.classList.add('hidden');
    gameView.classList.remove('hidden');
    leaveRoomBtn.classList.remove('hidden');

    const topColor = boardOrientation === 'w' ? 'b' : 'w';
    const bottomColor = boardOrientation;

    const topPlayer = roomState.players[topColor];
    const bottomPlayer = roomState.players[bottomColor];

    // Color Badges
    topColorBadge.textContent = topColor === 'w' ? 'White' : 'Black';
    topColorBadge.className = `side-pill ${topColor === 'w' ? 'side-white' : 'side-black'}`;

    bottomColorBadge.textContent = bottomColor === 'w' ? 'White' : 'Black';
    bottomColorBadge.className = `side-pill ${bottomColor === 'w' ? 'side-white' : 'side-black'}`;

    // Names & Online Presence
    topPlayerName.textContent = topPlayer
      ? `${topPlayer.name}${topColor === roomState.myColor ? ' (You)' : ''}`
      : 'Waiting for brother...';
    bottomPlayerName.textContent = bottomPlayer
      ? `${bottomPlayer.name}${bottomColor === roomState.myColor ? ' (You)' : ''}`
      : 'Waiting...';

    topPresenceDot.className = `presence-dot ${topPlayer && topPlayer.connected ? 'online' : 'offline'}`;
    bottomPresenceDot.className = `presence-dot ${bottomPlayer && bottomPlayer.connected ? 'online' : 'offline'}`;

    // Active Turn Highlight
    const isPlaying = roomState.status === 'playing';
    topPlayerBar.classList.toggle('active-turn', isPlaying && roomState.turn === topColor);
    bottomPlayerBar.classList.toggle('active-turn', isPlaying && roomState.turn === bottomColor);

    // Captured Pieces & Material Advantage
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

    // Waiting Overlay
    if (roomState.status === 'waiting') {
      waitingOverlay.classList.remove('hidden');
      inviteLinkInput.value = buildInviteUrl(roomState.roomCode);
      displayRoomCode.textContent = roomState.roomCode;
    } else {
      waitingOverlay.classList.add('hidden');
    }

    // Sidebar Meta
    sidebarRoomCode.textContent = roomState.roomCode;
    const inc = roomState.timeControl.increment;
    sidebarTimeControl.textContent = `${roomState.timeControl.minutes} min${inc > 0 ? ` + ${inc}s` : ''}`;

    if (roomState.status === 'waiting') {
      turnStatusLine.textContent = 'Share the room link so your brother can join.';
    } else if (roomState.status === 'playing') {
      const myTurn = roomState.turn === roomState.myColor;
      const checkNote = roomState.inCheck ? ' (CHECK!)' : '';
      turnStatusLine.textContent = myTurn
        ? `Your turn to move${checkNote}`
        : `Opponent's turn${checkNote}`;
    } else {
      turnStatusLine.textContent = formatResultMessage(roomState);
    }

    // Control Button States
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
    renderBoard();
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

  // Smooth 100ms clock updater
  setInterval(renderClocks, 100);

  // Socket.IO Event Handlers
  socket.on('connect', () => {
    connectionBadge.className = 'conn-badge conn-online';
    connectionText.textContent = 'Connected';

    // Auto-reconnect if saved session exists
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
              // Room expired or invalid -> clear stale session and check URL param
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

    // Orient board to player's assigned color on initial entry or rematch color swap
    if (!previousState || previousState.myColor !== state.myColor) {
      boardOrientation = state.myColor;
    }

    // Audio cues
    const newMoveCount = (state.history || []).length;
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

    renderGame();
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
