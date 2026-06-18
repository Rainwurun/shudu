const STORAGE_KEY = "sudoku-studio-state-v1";
const STATS_KEY = "sudoku-studio-stats-v1";
const APP_VERSION = "2.1.0";

const DIFFICULTIES = {
  beginner: { label: "入门", clues: 48, attempts: 220 },
  easy: { label: "简单", clues: 42, attempts: 280 },
  medium: { label: "中等", clues: 36, attempts: 360 },
  hard: { label: "困难", clues: 30, attempts: 460 },
  expert: { label: "专家", clues: 26, attempts: 560 },
};

const state = {
  difficulty: "beginner",
  puzzle: Array(81).fill(0),
  solution: Array(81).fill(0),
  board: Array(81).fill(0),
  notes: Array.from({ length: 81 }, () => []),
  selected: 0,
  noteMode: false,
  smartNotes: true,
  elapsed: 0,
  paused: false,
  completed: false,
  inGame: false,
  musicEnabled: false,
  undoStack: [],
  redoStack: [],
};

const els = {};
let timerId = null;
let longPressTimer = null;
let longPressTriggered = false;

document.addEventListener("DOMContentLoaded", () => {
  cacheElements();
  bindEvents();
  document.querySelectorAll("[data-version]").forEach((node) => {
    node.textContent = APP_VERSION;
  });
  const restored = restoreState();
  els.continueGameBtn.disabled = !restored;
  if (restored) renderAll();
  else updateDifficultyUI();
  showMenu();
  startTimer();
});

function cacheElements() {
  els.mainMenu = document.querySelector("#mainMenu");
  els.gameApp = document.querySelector("#gameApp");
  els.startGameBtn = document.querySelector("#startGameBtn");
  els.continueGameBtn = document.querySelector("#continueGameBtn");
  els.backMenuBtn = document.querySelector("#backMenuBtn");
  els.musicBtn = document.querySelector("#musicBtn");
  els.menuMusicBtn = document.querySelector("#menuMusicBtn");
  els.mobilePad = document.querySelector("#mobilePad");
  els.mobileNoteBtn = document.querySelector("#mobileNoteBtn");
  els.mobileEraseBtn = document.querySelector("#mobileEraseBtn");
  els.mobileCloseBtn = document.querySelector("#mobileCloseBtn");
  els.bgm = document.querySelector("#bgm");
  els.board = document.querySelector("#board");
  els.timer = document.querySelector("#timer");
  els.pauseBtn = document.querySelector("#pauseBtn");
  els.newGameBtn = document.querySelector("#newGameBtn");
  els.restartBtn = document.querySelector("#restartBtn");
  els.noteBtn = document.querySelector("#noteBtn");
  els.smartNoteBtn = document.querySelector("#smartNoteBtn");
  els.undoBtn = document.querySelector("#undoBtn");
  els.redoBtn = document.querySelector("#redoBtn");
  els.eraseBtn = document.querySelector("#eraseBtn");
  els.hintBtn = document.querySelector("#hintBtn");
  els.checkBtn = document.querySelector("#checkBtn");
  els.difficultyLabel = document.querySelector("#difficultyLabel");
  els.completedCount = document.querySelector("#completedCount");
  els.bestTime = document.querySelector("#bestTime");
  els.overlay = document.querySelector("#overlay");
  els.overlayTitle = document.querySelector("#overlayTitle");
  els.overlayText = document.querySelector("#overlayText");
  els.overlayCloseBtn = document.querySelector("#overlayCloseBtn");
  els.overlayNewBtn = document.querySelector("#overlayNewBtn");
}

function bindEvents() {
  els.board.addEventListener("click", (event) => {
    if (longPressTriggered) {
      longPressTriggered = false;
      event.preventDefault();
      return;
    }
    const cell = event.target.closest(".cell");
    if (!cell || state.paused) return;
    state.selected = Number(cell.dataset.index);
    renderBoard();
    saveState();
  });
  els.board.addEventListener("pointerdown", handleBoardPointerDown);
  els.board.addEventListener("pointerup", handleBoardPointerUp);
  els.board.addEventListener("pointercancel", cancelLongPress);
  els.board.addEventListener("pointerleave", cancelLongPress);
  els.board.addEventListener("contextmenu", preventSystemGesture);

  document.querySelectorAll("[data-number]").forEach((button) => {
    button.addEventListener("click", () => inputNumber(Number(button.dataset.number)));
  });

  document.querySelectorAll("[data-mobile-number]").forEach((button) => {
    button.addEventListener("click", () => inputNumber(Number(button.dataset.mobileNumber)));
  });

  document.querySelectorAll("[data-difficulty]").forEach((button) => {
    button.addEventListener("click", () => {
      state.difficulty = button.dataset.difficulty;
      updateDifficultyUI();
    });
  });

  document.querySelectorAll("[data-menu-difficulty]").forEach((button) => {
    button.addEventListener("click", () => {
      state.difficulty = button.dataset.menuDifficulty;
      updateDifficultyUI();
      saveState();
    });
  });

  els.startGameBtn.addEventListener("click", () => {
    startNewGame(state.difficulty);
    showGame();
    tryPlayMusic();
  });
  els.continueGameBtn.addEventListener("click", () => {
    showGame();
    tryPlayMusic();
  });
  els.backMenuBtn.addEventListener("click", showMenu);
  els.musicBtn.addEventListener("click", toggleMusic);
  els.menuMusicBtn.addEventListener("click", toggleMusic);
  els.mobileNoteBtn.addEventListener("click", toggleNoteMode);
  els.mobileEraseBtn.addEventListener("click", eraseCell);
  els.mobileCloseBtn.addEventListener("click", hideMobilePad);
  els.mobilePad.addEventListener("contextmenu", preventSystemGesture);
  els.newGameBtn.addEventListener("click", () => startNewGame(state.difficulty));
  els.restartBtn.addEventListener("click", restartGame);
  els.noteBtn.addEventListener("click", toggleNoteMode);
  els.smartNoteBtn.addEventListener("click", toggleSmartNotes);
  els.undoBtn.addEventListener("click", undo);
  els.redoBtn.addEventListener("click", redo);
  els.eraseBtn.addEventListener("click", eraseCell);
  els.hintBtn.addEventListener("click", giveHint);
  els.checkBtn.addEventListener("click", checkBoard);
  els.pauseBtn.addEventListener("click", togglePause);
  els.overlayCloseBtn.addEventListener("click", () => els.overlay.classList.add("hidden"));
  els.overlayNewBtn.addEventListener("click", () => {
    els.overlay.classList.add("hidden");
    startNewGame(state.difficulty);
  });

  document.addEventListener("keydown", handleKeyboard);
  document.addEventListener("contextmenu", preventSystemGesture);
  document.addEventListener("selectstart", preventSystemGesture);
  document.addEventListener("dragstart", preventSystemGesture);
}

function preventSystemGesture(event) {
  if (event.target.closest("button, .cell, .board, .mobile-pad")) {
    event.preventDefault();
  }
}

function handleBoardPointerDown(event) {
  const cell = event.target.closest(".cell");
  if (!cell || state.paused || state.completed) return;
  const index = Number(cell.dataset.index);
  if (!canEdit(index)) return;

  cancelLongPress();
  longPressTriggered = false;
  longPressTimer = setTimeout(() => {
    longPressTriggered = true;
    state.selected = index;
    renderBoard();
    showMobilePad();
    saveState();
  }, 450);
}

function cancelLongPress() {
  clearTimeout(longPressTimer);
  longPressTimer = null;
}

function handleBoardPointerUp() {
  cancelLongPress();
  if (longPressTriggered) {
    setTimeout(() => {
      longPressTriggered = false;
    }, 350);
  }
}

function handleKeyboard(event) {
  if (state.paused) {
    if (event.key === " ") {
      event.preventDefault();
      togglePause();
    }
    return;
  }

  if (/^[1-9]$/.test(event.key)) inputNumber(Number(event.key));
  if (event.key === "Backspace" || event.key === "Delete" || event.key === "0") eraseCell();
  if (event.key.toLowerCase() === "n") toggleNoteMode();
  if (event.key === " ") {
    event.preventDefault();
    togglePause();
  }

  const row = Math.floor(state.selected / 9);
  const col = state.selected % 9;
  if (event.key === "ArrowUp") selectCell(Math.max(0, row - 1), col, event);
  if (event.key === "ArrowDown") selectCell(Math.min(8, row + 1), col, event);
  if (event.key === "ArrowLeft") selectCell(row, Math.max(0, col - 1), event);
  if (event.key === "ArrowRight") selectCell(row, Math.min(8, col + 1), event);
}

function selectCell(row, col, event) {
  event.preventDefault();
  state.selected = row * 9 + col;
  renderBoard();
  saveState();
}

function startNewGame(difficulty) {
  const game = generatePuzzle(difficulty);
  Object.assign(state, {
    difficulty,
    puzzle: game.puzzle,
    solution: game.solution,
    board: [...game.puzzle],
    notes: Array.from({ length: 81 }, () => []),
    selected: game.puzzle.findIndex((value) => value === 0),
    elapsed: 0,
    paused: false,
    completed: false,
    inGame: true,
    undoStack: [],
    redoStack: [],
  });
  if (state.selected === -1) state.selected = 0;
  document.body.classList.remove("paused");
  hideMobilePad();
  renderAll();
  saveState();
  els.continueGameBtn.disabled = false;
}

function restartGame() {
  pushHistory();
  state.board = [...state.puzzle];
  state.notes = Array.from({ length: 81 }, () => []);
  state.elapsed = 0;
  state.completed = false;
  state.paused = false;
  state.redoStack = [];
  document.body.classList.remove("paused");
  hideMobilePad();
  renderAll();
  saveState();
}

function inputNumber(number) {
  const index = state.selected;
  if (!canEdit(index) || state.completed) return;

  pushHistory();
  if (state.noteMode) {
    const note = new Set(state.notes[index]);
    if (note.has(number)) note.delete(number);
    else note.add(number);
    state.notes[index] = [...note].sort((a, b) => a - b);
  } else {
    state.board[index] = number;
    state.notes[index] = [];
    if (state.smartNotes) removeRelatedNotes(index, number);
  }
  state.redoStack = [];
  renderAll();
  saveState();
  checkCompletion();
}

function eraseCell() {
  const index = state.selected;
  if (!canEdit(index) || state.completed) return;
  if (state.board[index] === 0 && state.notes[index].length === 0) return;
  pushHistory();
  state.board[index] = 0;
  state.notes[index] = [];
  state.redoStack = [];
  renderAll();
  saveState();
}

function giveHint() {
  if (state.completed) return;
  const emptyIndexes = state.board
    .map((value, index) => (value === 0 ? index : -1))
    .filter((index) => index >= 0);
  if (emptyIndexes.length === 0) return;

  const index = emptyIndexes.includes(state.selected) ? state.selected : emptyIndexes[0];
  pushHistory();
  state.selected = index;
  state.board[index] = state.solution[index];
  state.notes[index] = [];
  if (state.smartNotes) removeRelatedNotes(index, state.solution[index]);
  state.redoStack = [];
  renderAll();
  flashCell(index);
  saveState();
  checkCompletion();
}

function checkBoard() {
  let wrong = 0;
  state.board.forEach((value, index) => {
    if (value !== 0 && value !== state.solution[index]) wrong += 1;
  });
  if (wrong === 0) {
    showOverlay("目前都正确", "没有发现错误。继续保持这个节奏。");
  } else {
    showOverlay("发现错误", `有 ${wrong} 个格子和答案不一致，棋盘上已经用红色标出。`);
  }
  renderBoard(true);
}

function toggleNoteMode() {
  state.noteMode = !state.noteMode;
  renderControls();
  renderMobileControls();
  saveState();
}

function toggleSmartNotes() {
  state.smartNotes = !state.smartNotes;
  renderControls();
  saveState();
}

function togglePause() {
  state.paused = !state.paused;
  document.body.classList.toggle("paused", state.paused);
  els.pauseBtn.querySelector("span").textContent = state.paused ? ">" : "||";
  saveState();
}

function showMenu() {
  state.inGame = false;
  hideMobilePad();
  els.mainMenu.classList.remove("hidden");
  els.gameApp.classList.add("hidden");
  document.body.classList.remove("paused");
  updateDifficultyUI();
  saveState();
}

function showGame() {
  if (state.board.every((value) => value === 0)) startNewGame(state.difficulty);
  state.inGame = true;
  els.mainMenu.classList.add("hidden");
  els.gameApp.classList.remove("hidden");
  document.body.classList.toggle("paused", state.paused);
  renderAll();
  saveState();
}

function showMobilePad() {
  if (!canEdit(state.selected)) return;
  els.mobilePad.classList.remove("hidden");
  renderMobileControls();
}

function hideMobilePad() {
  els.mobilePad.classList.add("hidden");
}

function toggleMusic() {
  state.musicEnabled = !state.musicEnabled;
  if (state.musicEnabled) tryPlayMusic();
  else els.bgm.pause();
  renderMusicControls();
  saveState();
}

function tryPlayMusic() {
  if (!state.musicEnabled) return;
  els.bgm.volume = 0.32;
  els.bgm.play().catch(() => {
    state.musicEnabled = false;
    renderMusicControls();
    saveState();
  });
}

function undo() {
  if (state.undoStack.length === 0) return;
  state.redoStack.push(snapshot());
  restoreSnapshot(state.undoStack.pop());
  renderAll();
  saveState();
}

function redo() {
  if (state.redoStack.length === 0) return;
  state.undoStack.push(snapshot());
  restoreSnapshot(state.redoStack.pop());
  renderAll();
  saveState();
}

function pushHistory() {
  state.undoStack.push(snapshot());
  if (state.undoStack.length > 100) state.undoStack.shift();
}

function snapshot() {
  return {
    board: [...state.board],
    notes: state.notes.map((note) => [...note]),
    selected: state.selected,
    elapsed: state.elapsed,
    completed: state.completed,
  };
}

function restoreSnapshot(snap) {
  state.board = [...snap.board];
  state.notes = snap.notes.map((note) => [...note]);
  state.selected = snap.selected;
  state.elapsed = snap.elapsed;
  state.completed = snap.completed;
}

function canEdit(index) {
  return index >= 0 && state.puzzle[index] === 0;
}

function removeRelatedNotes(index, number) {
  getPeers(index).forEach((peer) => {
    state.notes[peer] = state.notes[peer].filter((value) => value !== number);
  });
}

function checkCompletion() {
  const solved = state.board.every((value, index) => value === state.solution[index]);
  if (!solved) return;
  state.completed = true;
  updateStats();
  renderAll();
  showOverlay("漂亮，解出来了", `本局用时 ${formatTime(state.elapsed)}。`);
  saveState();
}

function renderAll() {
  renderBoard();
  renderControls();
  renderStats();
  updateDifficultyUI();
  renderMusicControls();
}

function renderBoard(showErrors = false) {
  const selectedValue = state.board[state.selected];
  const peers = new Set(getPeers(state.selected));
  els.board.innerHTML = "";

  state.board.forEach((value, index) => {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "cell";
    cell.dataset.index = String(index);
    cell.setAttribute("aria-label", `第 ${Math.floor(index / 9) + 1} 行第 ${(index % 9) + 1} 列`);

    if (state.puzzle[index] !== 0) cell.classList.add("given");
    else if (value !== 0) cell.classList.add("user");
    if (index === state.selected) cell.classList.add("selected");
    else if (peers.has(index)) cell.classList.add("peer");
    if (value !== 0 && selectedValue !== 0 && value === selectedValue) cell.classList.add("same");
    if (value !== 0 && hasConflict(index, value)) cell.classList.add("conflict");
    if (showErrors && value !== 0 && value !== state.solution[index]) cell.classList.add("error");

    if (value !== 0) {
      cell.textContent = value;
    } else {
      const notes = document.createElement("div");
      notes.className = "notes";
      for (let n = 1; n <= 9; n += 1) {
        const span = document.createElement("span");
        span.textContent = state.notes[index].includes(n) ? n : "";
        notes.appendChild(span);
      }
      cell.appendChild(notes);
    }

    els.board.appendChild(cell);
  });
}

function renderControls() {
  els.noteBtn.classList.toggle("active", state.noteMode);
  els.noteBtn.setAttribute("aria-pressed", String(state.noteMode));
  els.smartNoteBtn.classList.toggle("active", state.smartNotes);
  els.smartNoteBtn.setAttribute("aria-pressed", String(state.smartNotes));
  els.undoBtn.disabled = state.undoStack.length === 0;
  els.redoBtn.disabled = state.redoStack.length === 0;
  els.pauseBtn.querySelector("span").textContent = state.paused ? ">" : "||";
  renderMobileControls();
}

function renderMobileControls() {
  els.mobileNoteBtn.classList.toggle("active", state.noteMode);
  els.mobileNoteBtn.setAttribute("aria-pressed", String(state.noteMode));
}

function renderMusicControls() {
  [els.musicBtn, els.menuMusicBtn].forEach((button) => {
    button.textContent = state.musicEnabled ? "音乐：开" : "音乐：关";
    button.classList.toggle("active", state.musicEnabled);
    button.setAttribute("aria-pressed", String(state.musicEnabled));
  });
}

function renderStats() {
  const stats = loadStats();
  const difficultyStats = stats[state.difficulty] || { completed: 0, best: null };
  els.difficultyLabel.textContent = DIFFICULTIES[state.difficulty].label;
  els.completedCount.textContent = difficultyStats.completed;
  els.bestTime.textContent = difficultyStats.best == null ? "--:--" : formatTime(difficultyStats.best);
}

function updateDifficultyUI() {
  document.querySelectorAll("[data-difficulty]").forEach((button) => {
    button.classList.toggle("active", button.dataset.difficulty === state.difficulty);
  });
  document.querySelectorAll("[data-menu-difficulty]").forEach((button) => {
    button.classList.toggle("active", button.dataset.menuDifficulty === state.difficulty);
  });
  renderStats();
}

function flashCell(index) {
  const cell = els.board.querySelector(`[data-index="${index}"]`);
  if (!cell) return;
  cell.classList.add("hint-flash");
  setTimeout(() => cell.classList.remove("hint-flash"), 360);
}

function showOverlay(title, text) {
  els.overlayTitle.textContent = title;
  els.overlayText.textContent = text;
  els.overlay.classList.remove("hidden");
}

function startTimer() {
  clearInterval(timerId);
  timerId = setInterval(() => {
    if (state.inGame && !state.paused && !state.completed) {
      state.elapsed += 1;
      els.timer.textContent = formatTime(state.elapsed);
      saveState();
    }
  }, 1000);
}

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function saveState() {
  const payload = {
    difficulty: state.difficulty,
    puzzle: state.puzzle,
    solution: state.solution,
    board: state.board,
    notes: state.notes,
    selected: state.selected,
    noteMode: state.noteMode,
    smartNotes: state.smartNotes,
    elapsed: state.elapsed,
    paused: state.paused,
    completed: state.completed,
    musicEnabled: state.musicEnabled,
    undoStack: state.undoStack,
    redoStack: state.redoStack,
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

function restoreState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || !Array.isArray(saved.board) || saved.board.length !== 81) return false;
    if (!Array.isArray(saved.puzzle) || saved.puzzle.every((value) => value === 0)) {
      if (saved.difficulty && DIFFICULTIES[saved.difficulty]) state.difficulty = saved.difficulty;
      return false;
    }
    Object.assign(state, saved);
    state.inGame = false;
    els.timer.textContent = formatTime(state.elapsed);
    document.body.classList.toggle("paused", state.paused);
    renderMusicControls();
    return true;
  } catch {
    return false;
  }
}

function loadStats() {
  try {
    return JSON.parse(localStorage.getItem(STATS_KEY)) || {};
  } catch {
    return {};
  }
}

function updateStats() {
  const stats = loadStats();
  const current = stats[state.difficulty] || { completed: 0, best: null };
  current.completed += 1;
  current.best = current.best == null ? state.elapsed : Math.min(current.best, state.elapsed);
  stats[state.difficulty] = current;
  localStorage.setItem(STATS_KEY, JSON.stringify(stats));
}

function generatePuzzle(difficultyKey) {
  const solution = generateSolution();
  const puzzle = [...solution];
  const targetClues = DIFFICULTIES[difficultyKey].clues;
  const maxAttempts = DIFFICULTIES[difficultyKey].attempts;
  const cells = shuffle([...Array(81).keys()]);
  let attempts = 0;

  for (const index of cells) {
    if (puzzle.filter(Boolean).length <= targetClues || attempts > maxAttempts) break;
    const backup = puzzle[index];
    puzzle[index] = 0;
    const testBoard = [...puzzle];
    if (countSolutions(testBoard, 2) !== 1) {
      puzzle[index] = backup;
      attempts += 1;
    }
  }

  return { puzzle, solution };
}

function generateSolution() {
  const board = Array(81).fill(0);
  fillBoard(board);
  return board;
}

function fillBoard(board) {
  const index = findBestEmptyCell(board);
  if (index === -1) return true;
  const candidates = shuffle(getCandidates(board, index));
  for (const value of candidates) {
    board[index] = value;
    if (fillBoard(board)) return true;
    board[index] = 0;
  }
  return false;
}

function countSolutions(board, limit) {
  const index = findBestEmptyCell(board);
  if (index === -1) return 1;
  let count = 0;
  for (const value of getCandidates(board, index)) {
    board[index] = value;
    count += countSolutions(board, limit);
    board[index] = 0;
    if (count >= limit) return count;
  }
  return count;
}

function findBestEmptyCell(board) {
  let bestIndex = -1;
  let bestCount = 10;
  for (let index = 0; index < 81; index += 1) {
    if (board[index] !== 0) continue;
    const count = getCandidates(board, index).length;
    if (count < bestCount) {
      bestCount = count;
      bestIndex = index;
      if (count === 1) break;
    }
  }
  return bestIndex;
}

function getCandidates(board, index) {
  const used = new Set();
  getPeers(index).forEach((peer) => {
    if (board[peer] !== 0) used.add(board[peer]);
  });
  const candidates = [];
  for (let value = 1; value <= 9; value += 1) {
    if (!used.has(value)) candidates.push(value);
  }
  return candidates;
}

function getPeers(index) {
  const row = Math.floor(index / 9);
  const col = index % 9;
  const boxRow = Math.floor(row / 3) * 3;
  const boxCol = Math.floor(col / 3) * 3;
  const peers = new Set();

  for (let i = 0; i < 9; i += 1) {
    peers.add(row * 9 + i);
    peers.add(i * 9 + col);
  }
  for (let r = boxRow; r < boxRow + 3; r += 1) {
    for (let c = boxCol; c < boxCol + 3; c += 1) {
      peers.add(r * 9 + c);
    }
  }
  peers.delete(index);
  return [...peers];
}

function hasConflict(index, value) {
  return getPeers(index).some((peer) => state.board[peer] === value);
}

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
