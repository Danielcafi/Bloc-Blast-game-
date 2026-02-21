import React, { useState, useEffect, useCallback, useRef, createContext, useContext } from 'react';
import { Crown, RotateCcw, Play, X, Settings } from 'lucide-react';

// --- MODELS & CONFIG ---
const GRID_SIZE = 8;
const SHAPES = [
  // Basics
  { id: '1x1', m: [[1]], c: 'block-orange' },
  { id: '1x2', m: [[1, 1]], c: 'block-green' },
  { id: '2x1', m: [[1], [1]], c: 'block-green' },
  { id: '1x3', m: [[1, 1, 1]], c: 'block-blue' },
  { id: '3x1', m: [[1], [1], [1]], c: 'block-blue' },
  { id: '1x4', m: [[1, 1, 1, 1]], c: 'block-orange' },
  { id: '4x1', m: [[1], [1], [1], [1]], c: 'block-orange' },
  { id: '1x5', m: [[1, 1, 1, 1, 1]], c: 'block-green' },
  { id: '5x1', m: [[1], [1], [1], [1], [1]], c: 'block-green' },
  { id: '2x2', m: [[1, 1], [1, 1]], c: 'block-pink' },
  { id: '3x3', m: [[1, 1, 1], [1, 1, 1], [1, 1, 1]], c: 'block-purple' },

  // T-Shapes (Rotations)
  { id: 'T-u', m: [[1, 1, 1], [0, 1, 0]], c: 'block-rose' },
  { id: 'T-d', m: [[0, 1, 0], [1, 1, 1]], c: 'block-rose' },
  { id: 'T-l', m: [[1, 0], [1, 1], [1, 0]], c: 'block-rose' },
  { id: 'T-r', m: [[0, 1], [1, 1], [0, 1]], c: 'block-rose' },

  // L-Shapes (Small 2x2)
  { id: 'L-tl', m: [[1, 0], [1, 1]], c: 'block-cyan' },
  { id: 'L-tr', m: [[0, 1], [1, 1]], c: 'block-cyan' },
  { id: 'L-bl', m: [[1, 1], [1, 0]], c: 'block-cyan' },
  { id: 'L-br', m: [[1, 1], [0, 1]], c: 'block-cyan' },

  // LL-Shapes (Large 3x3 L)
  { id: 'LL-tl', m: [[1, 0, 0], [1, 0, 0], [1, 1, 1]], c: 'block-indigo' },
  { id: 'LL-tr', m: [[0, 0, 1], [0, 0, 1], [1, 1, 1]], c: 'block-indigo' },
  { id: 'LL-bl', m: [[1, 1, 1], [1, 0, 0], [1, 0, 0]], c: 'block-indigo' },
  { id: 'LL-br', m: [[1, 1, 1], [0, 0, 1], [0, 0, 1]], c: 'block-indigo' },

  // Z & S Shapes
  { id: 'Z-h', m: [[1, 1, 0], [0, 1, 1]], c: 'block-yellow' },
  { id: 'Z-v', m: [[0, 1], [1, 1], [1, 0]], c: 'block-yellow' },
  { id: 'S-h', m: [[0, 1, 1], [1, 1, 0]], c: 'block-red' },
  { id: 'S-v', m: [[1, 0], [1, 1], [0, 1]], c: 'block-red' },

  // Advanced / Exotic
  { id: 'Plus', m: [[0, 1, 0], [1, 1, 1], [0, 1, 0]], c: 'block-purple' },
  { id: 'U-u', m: [[1, 0, 1], [1, 1, 1]], c: 'block-blue' },
  { id: 'U-d', m: [[1, 1, 1], [1, 0, 1]], c: 'block-blue' },
  { id: 'Stair', m: [[1, 0, 0], [1, 1, 0], [0, 1, 1]], c: 'block-green' },
];

const get3RandomShapes = () =>
  Array(3).fill(null).map(() => SHAPES[Math.floor(Math.random() * SHAPES.length)]);

// --- AUDIO UTILS & SMART SOUND DESIGN ---
let audioCtx = null;
const initAudio = () => {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
};

const createOsc = (freq, type, duration, vol, startTime = 0) => {
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime + startTime);
  gain.gain.setValueAtTime(vol, audioCtx.currentTime + startTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + startTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(audioCtx.currentTime + startTime);
  osc.stop(audioCtx.currentTime + startTime + duration);
};

const sounds = {
  // Short, clean pop (under 150ms)
  place: () => {
    initAudio();
    createOsc(300, 'sine', 0.1, 0.2);
    createOsc(600, 'sine', 0.05, 0.1);
  },

  // Clean line clear sounds with rising pitch
  clear: (linesCount, comboStreak) => {
    initAudio();
    const baseFreq = 400 + (comboStreak * 100);

    // Light whoosh + sparkle
    for (let i = 0; i < linesCount; i++) {
      createOsc(baseFreq + (i * 150), 'sine', 0.3, 0.15, i * 0.05);
      createOsc(baseFreq * 2 + (i * 200), 'triangle', 0.2, 0.05, i * 0.05);
    }
  },

  invalid: () => {
    initAudio();
    createOsc(150, 'triangle', 0.15, 0.2);
  },

  over: () => {
    initAudio();
    createOsc(200, 'sawtooth', 0.4, 0.2);
    createOsc(150, 'sawtooth', 0.6, 0.1, 0.2);
  },

  speak: (text) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      const bestVoice = voices.find(v => v.name.includes('Neural') || v.name.includes('Natural') || v.name.includes('Google US English'))
        || voices.find(v => v.lang === 'en-US' && v.name.includes('Google')) || voices[0];
      if (bestVoice) utterance.voice = bestVoice;
      utterance.rate = text.length > 8 ? 1.0 : 1.3;
      utterance.pitch = text.length > 8 ? 0.9 : 1.1;
      window.speechSynthesis.speak(utterance);
    }
  }
};

// --- PROCEDURAL BACKGROUND MUSIC HOOK ---
const useBGM = (isGameOver, isTense) => {
  const bgmRef = useRef(null);

  useEffect(() => {
    if (!audioCtx) return;

    const playBeat = () => {
      if (isGameOver) return;
      const now = audioCtx.currentTime;

      // Simple bass pulse
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.frequency.setValueAtTime(isTense ? 45 : 55, now);
      gain.gain.setValueAtTime(isTense ? 0.05 : 0.02, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(now + 0.5);
    };

    const interval = setInterval(playBeat, 1200); // ~100 BPM
    return () => clearInterval(interval);
  }, [isGameOver, isTense]);
};

// --- CONTEXT ---
const GameContext = createContext();
export const useGame = () => useContext(GameContext);

// --- MAIN CONTROLLER HOOK ---
const useGameController = () => {
  const [board, setBoard] = useState(() => Array(GRID_SIZE).fill(null).map(() => Array(GRID_SIZE).fill(null)));
  const [availableShapes, setAvailableShapes] = useState(get3RandomShapes);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => parseInt(localStorage.getItem('blockBlastHighScore') || '0'));
  const [isGameOver, setIsGameOver] = useState(false);
  const [comboStreak, setComboStreak] = useState(0);
  const [isTense, setIsTense] = useState(false);

  // Animation States
  const [clearingCells, setClearingCells] = useState(new Set());
  const [lastPlacedCells, setLastPlacedCells] = useState(new Set());
  const [floatingScores, setFloatingScores] = useState([]);
  const [comboMsg, setComboMsg] = useState(null);
  const [dragState, setDragState] = useState({ active: false });
  const [particles, setParticles] = useState([]);
  const [canCleanse, setCanCleanse] = useState(true);

  const addParticles = (x, y, color) => {
    const newParticles = Array(8).fill(0).map(() => ({
      id: Math.random(),
      x, y,
      vx: (Math.random() - 0.5) * 15,
      vy: (Math.random() - 0.5) * 15,
      color,
      life: 1.0
    }));
    setParticles(prev => [...prev, ...newParticles]);
  };

  useEffect(() => {
    if (particles.length === 0) return;
    const interval = setInterval(() => {
      setParticles(prev => prev
        .map(p => ({ ...p, x: p.x + p.vx, y: p.y + p.vy, vy: p.vy + 0.5, life: p.life - 0.05 }))
        .filter(p => p.life > 0)
      );
    }, 30);
    return () => clearInterval(interval);
  }, [particles]);

  useBGM(isGameOver, isTense);

  useEffect(() => {
    if (score > highScore) {
      setHighScore(score);
      localStorage.setItem('blockBlastHighScore', score.toString());
    }
  }, [score, highScore]);

  const canPlace = useCallback((currentBoard, matrix, startR, startC) => {
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (matrix[r][c] === 1) {
          const br = startR + r;
          const bc = startC + c;
          if (br < 0 || br >= GRID_SIZE || bc < 0 || bc >= GRID_SIZE) return false;
          if (currentBoard[br][bc] !== null) return false;
        }
      }
    }
    return true;
  }, []);

  const addFloatingScore = (points, x, y) => {
    const id = Date.now() + Math.random();
    setFloatingScores(prev => [...prev, { id, points, x, y }]);
    setTimeout(() => {
      setFloatingScores(prev => prev.filter(fs => fs.id !== id));
    }, 600);
  };

  const getClearedLines = (currentBoard) => {
    let rowsToClear = [];
    let colsToClear = [];
    for (let r = 0; r < GRID_SIZE; r++) if (currentBoard[r].every(cell => cell !== null)) rowsToClear.push(r);
    for (let c = 0; c < GRID_SIZE; c++) if (currentBoard.every(r => r[c] !== null)) colsToClear.push(c);
    return { rowsToClear, colsToClear };
  };

  const handlePlacement = (row, col, shape, index) => {
    let newBoard = board.map(r => [...r]);
    const placedSet = new Set();
    for (let r = 0; r < shape.m.length; r++) {
      for (let c = 0; c < shape.m[r].length; c++) {
        if (shape.m[r][c] === 1) {
          const br = row + r;
          const bc = col + c;
          newBoard[br][bc] = shape.c;
          placedSet.add(`${br},${bc}`);
        }
      }
    }

    setBoard(newBoard);
    setLastPlacedCells(placedSet);
    setTimeout(() => setLastPlacedCells(new Set()), 300);

    const cellCount = shape.m.flat().filter(v => v === 1).length;
    const placementPoints = cellCount * 10;
    setScore(s => s + placementPoints);

    const gridEl = document.getElementById('game-grid');
    const rect = gridEl.getBoundingClientRect();
    addFloatingScore(placementPoints, rect.left + rect.width / 2, rect.top + rect.height / 2);

    const { rowsToClear, colsToClear } = getClearedLines(newBoard);
    const linesCount = rowsToClear.length + colsToClear.length;

    if (linesCount > 0) {
      const clearSet = new Set();
      rowsToClear.forEach(r => { for (let c = 0; c < GRID_SIZE; c++) clearSet.add(`${r},${c}`); });
      colsToClear.forEach(c => { for (let r = 0; r < GRID_SIZE; r++) clearSet.add(`${r},${c}`); });
      setClearingCells(clearSet);

      const newStreak = comboStreak + 1;
      setComboStreak(newStreak);
      sounds.clear(linesCount, newStreak);

      // Add Particles at the center of the grid for each cleared line
      const gridEl = document.getElementById('game-grid');
      const rect = gridEl.getBoundingClientRect();
      for (let i = 0; i < 20; i++) {
        addParticles(rect.left + rect.width / 2, rect.top + rect.height / 2, 'white');
      }

      // Psychological Word Tiers
      const wordTiers = {
        1: ["NICE!", "GOOD!", "CLEAN!", "SHARP!"],
        2: ["GREAT!", "STRONG MOVE!", "BRILLIANT!"],
        3: ["AMAZING!", "POWER MOVE!", "WOW!"],
        4: ["INCREDIBLE!", "UNSTOPPABLE!", "LEGENDARY!"]
      };

      const tier = Math.min(linesCount, 4);
      const tierList = wordTiers[tier];
      const word = tierList[Math.floor(Math.random() * tierList.length)];

      setComboMsg(word);
      sounds.speak(word);

      if (linesCount >= 2) {
        document.getElementById('game-container')?.classList.add('animate-shake');
        setTimeout(() => document.getElementById('game-container')?.classList.remove('animate-shake'), 400);
      }

      let clearPoints = linesCount * 100;
      if (linesCount > 1 || newStreak > 1) {
        const comboBonus = (linesCount + newStreak - 1) * 50;
        clearPoints += comboBonus;
      }

      setScore(s => s + clearPoints);
      addFloatingScore(clearPoints, rect.left + rect.width / 2, rect.top + rect.height / 3);

      setTimeout(() => {
        const clearedBoard = newBoard.map(rowArr => [...rowArr]);
        rowsToClear.forEach(r => { for (let c = 0; c < GRID_SIZE; c++) clearedBoard[r][c] = null; });
        colsToClear.forEach(c => { for (let r = 0; r < GRID_SIZE; r++) clearedBoard[r][c] = null; });
        setBoard(clearedBoard);
        setClearingCells(new Set());
        setComboMsg(null);
      }, 1000);
    } else {
      sounds.place();
      setComboStreak(0); // Reset combo streak if no clear
    }

    const nextShapes = [...availableShapes];
    nextShapes[index] = null;
    const remaining = nextShapes.filter(s => s !== null);
    if (remaining.length === 0) setAvailableShapes(get3RandomShapes());
    else setAvailableShapes(nextShapes);
  };

  // Game Over & Tension Engine
  useEffect(() => {
    if (clearingCells.size > 0 || isGameOver) return;
    const remaining = availableShapes.filter(s => s !== null);
    if (remaining.length === 0) return;

    let possibleMoves = 0;
    for (const shape of remaining) {
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          if (canPlace(board, shape.m, r, c)) possibleMoves++;
        }
      }
    }

    const boardFill = board.flat().filter(cell => cell !== null).length / (GRID_SIZE * GRID_SIZE);

    // tension: many blocks or only 1 move left
    setIsTense(boardFill > 0.75 || (possibleMoves === 1 && remaining.length > 0));

    if (possibleMoves === 0) {
      setIsGameOver(true);
      sounds.over();
    }
  }, [board, availableShapes, clearingCells, isGameOver, canPlace]);

  const pointerDown = (e, shape, index) => {
    if (isGameOver || clearingCells.size > 0) return;
    initAudio();
    const gridEl = document.getElementById('game-grid');
    const gridRect = gridEl.getBoundingClientRect();
    const cellW = (gridRect.width - 28) / GRID_SIZE; // Rough cell size taking gap into account

    setDragState({
      active: true, shape, index,
      startX: e.clientX, startY: e.clientY,
      currentX: e.clientX, currentY: e.clientY,
      gridRect, cellW,
      hoverRow: null, hoverCol: null, isValid: false,
      potentialRows: [], potentialCols: []
    });
  };

  const pointerMove = (e) => {
    if (!dragState.active) return;
    const { shape, cellW, gridRect } = dragState;

    // Position calculation for hover
    const gap = 6;
    const padding = 8;

    const visualWidth = shape.m[0].length * cellW + (shape.m[0].length - 1) * gap;
    const visualHeight = shape.m.length * cellW + (shape.m.length - 1) * gap;

    // Match the -150% transform in UIOverlay exactly
    // visualTop is the top edge of the block
    const visualTop = e.clientY - (visualHeight * 1.5);
    const visualLeft = e.clientX - visualWidth / 2;

    const relX = visualLeft - gridRect.left;
    const relY = visualTop - gridRect.top;

    // Account for padding and calculate cell index
    const row = Math.round((relY - padding) / (cellW + gap));
    const col = Math.round((relX - padding) / (cellW + gap));

    let valid = false;
    let potRows = [];
    let potCols = [];

    if (row >= 0 && row <= GRID_SIZE - shape.m.length && col >= 0 && col <= GRID_SIZE - shape.m[0].length) {
      valid = canPlace(board, shape.m, row, col);
      if (valid) {
        // Simulating the drop to see which lines fill up
        let tempBoard = board.map(r => [...r]);
        for (let r = 0; r < shape.m.length; r++) {
          for (let c = 0; c < shape.m[r].length; c++) {
            if (shape.m[r][c] === 1) tempBoard[row + r][col + c] = shape.c;
          }
        }
        const { rowsToClear, colsToClear } = getClearedLines(tempBoard);
        potRows = rowsToClear;
        potCols = colsToClear;
      }
    }

    setDragState(prev => ({
      ...prev,
      currentX: e.clientX,
      currentY: e.clientY,
      hoverRow: row,
      hoverCol: col,
      isValid: valid,
      potentialRows: potRows,
      potentialCols: potCols
    }));
  };

  const pointerUp = () => {
    if (!dragState.active) return;
    const { isValid, hoverRow, hoverCol, shape, index } = dragState;
    if (isValid) {
      handlePlacement(hoverRow, hoverCol, shape, index);
    } else {
      sounds.invalid();
    }
    setDragState({ active: false });
  };

  const resetGame = () => {
    setBoard(Array(GRID_SIZE).fill(null).map(() => Array(GRID_SIZE).fill(null)));
    setScore(0);
    setAvailableShapes(get3RandomShapes());
    setIsGameOver(false);
    setClearingCells(new Set());
    setComboStreak(0);
    setParticles([]);
  };

  return {
    board, score, highScore, isGameOver, availableShapes, dragState,
    clearingCells, lastPlacedCells, floatingScores, comboMsg, isTense,
    comboStreak, particles,
    pointerDown, pointerMove, pointerUp, resetGame
  };
};

// --- COMPONENTS ---

const Header = () => {
  const { score, highScore, comboStreak } = useGame();
  return (
    <div className="w-full flex flex-col items-center gap-4 mb-8">
      {/* Top Row: Best Score & Settings */}
      <div className="w-full flex items-center justify-between px-2">
        <div className="flex items-center gap-2 bg-white/10 px-4 py-2 rounded-2xl backdrop-blur-sm border border-white/5">
          <Crown size={20} className="text-amber-400 fill-amber-400" />
          <div className="flex flex-col">
            <span className="text-[10px] font-black text-amber-400/80 tracking-widest uppercase leading-none mb-1">BEST SCORE</span>
            <span className="text-white text-xl font-black tabular-nums leading-none">{highScore.toLocaleString()}</span>
          </div>
        </div>

        <button className="p-3 bg-white/10 rounded-2xl backdrop-blur-sm border border-white/5 text-white/60 hover:text-white hover:bg-white/20 transition-all active:scale-90">
          <Settings size={28} />
        </button>
      </div>

      {/* Center Row: Live Score */}
      <div className="flex flex-col items-center justify-center py-2 relative">
        <span className={`text-white text-8xl font-black tabular-nums tracking-tighter transition-all duration-500 
          ${comboStreak > 1 ? 'text-orange-500 drop-shadow-[0_0_35px_rgba(249,115,22,0.8)] scale-110' : 'drop-shadow-[0_0_25px_rgba(255,255,255,0.3)] animate-pulse-slow'}`}>
          {score.toLocaleString()}
        </span>
        {comboStreak > 1 && (
          <div className="absolute -bottom-2 px-3 py-1 bg-orange-600 rounded-full text-[10px] font-bold text-white animate-bounce">
            {comboStreak}X STREAK 🔥
          </div>
        )}
      </div>
    </div>
  );
};

const Grid = () => {
  const { board, clearingCells, lastPlacedCells, dragState, comboMsg } = useGame();
  return (
    <div className="relative w-full aspect-square max-w-[440px] px-2 mb-10">
      <div id="game-grid" className="game-panel grid grid-cols-8 gap-1.5 h-full w-full relative z-10">
        {board.map((rowArr, r) => rowArr.map((cell, c) => {
          const key = `${r},${c}`;
          const isClearing = clearingCells.has(key);
          const isJustPlaced = lastPlacedCells.has(key);

          let isGhost = false;
          if (dragState.active && dragState.hoverRow !== null && dragState.isValid) {
            const dr = r - dragState.hoverRow;
            const dc = c - dragState.hoverCol;
            if (dr >= 0 && dr < dragState.shape.m.length && dc >= 0 && dc < dragState.shape.m[0].length) {
              if (dragState.shape.m[dr][dc] === 1) {
                isGhost = true;
              }
            }
          }

          const isPotentialClear = dragState.active && dragState.isValid && (
            (dragState.potentialRows || []).includes(r) || (dragState.potentialCols || []).includes(c)
          );

          let classes = `w-full h-full ${dragState.active ? '' : 'transition-all duration-200'} `;
          if (isClearing) classes += "animate-clear-flash " + cell + " block-base";
          else if (isGhost) classes += dragState.shape.c + " opacity-40 block-base scale-95 shadow-inner" + (isPotentialClear ? " brightness-150" : "");
          else if (cell) classes += cell + " block-base scale-100 " + (isJustPlaced ? "animate-pop" : "") + (isPotentialClear ? " brightness-125 saturate-150" : "");
          else classes += isPotentialClear ? "bg-white/20 animate-pulse rounded-[4px]" : "grid-cell-empty";

          return <div key={key} className={classes} />;
        }))}
      </div>
      {comboMsg && <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
        <span className="text-5xl font-black text-white italic animate-bounce drop-shadow-xl">{comboMsg}</span>
      </div>}
    </div>
  );
};

const Dock = () => {
  const { availableShapes, dragState, pointerDown } = useGame();
  return (
    <div className="flex justify-center items-center w-full gap-8 h-40">
      {availableShapes.map((shape, i) => {
        if (!shape) return <div key={i} className="w-24" />;
        const isDragging = dragState.active && dragState.index === i;
        return (
          <div key={i}
            onPointerDown={(e) => pointerDown(e, shape, i)}
            className={`cursor-pointer transition-all duration-200 ${isDragging ? 'opacity-0 scale-90' : 'hover:scale-110 active:scale-95'}`}>
            <div className="flex flex-col gap-[2px] transform scale-90 sm:scale-100">
              {shape.m.map((row, ri) => (
                <div key={ri} className="flex gap-[2px]">
                  {row.map((val, ci) => (
                    <div key={ci} className={`w-6 h-6 ${val ? shape.c + ' block-base' : 'bg-transparent'}`} />
                  ))}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const UIOverlay = () => {
  const { dragState, pointerMove, pointerUp, floatingScores, isGameOver, score, resetGame, particles } = useGame();
  return (
    <>
      {dragState.active && (
        <div className="fixed inset-0 z-50 touch-none" onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp}>
          <div style={{ position: 'absolute', left: dragState.currentX, top: dragState.currentY, transform: 'translate(-50%, -150%) scale(1.05)', pointerEvents: 'none', filter: 'brightness(1.1)' }} className="flex flex-col gap-1.5 transition-transform duration-150">
            {dragState.shape.m.map((row, r) => (
              <div key={r} className="flex gap-1.5">
                {row.map((val, c) => (
                  <div key={c} style={{ width: dragState.cellW, height: dragState.cellW }} className={val ? dragState.shape.c + ' block-base shadow-2xl' : 'opacity-0'} />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
      {floatingScores.map(fs => (
        <div key={fs.id} style={{ position: 'fixed', left: fs.x, top: fs.y }} className="pointer-events-none z-[60] animate-float-up">
          <span className="text-3xl font-black text-white drop-shadow-lg">+{fs.points}</span>
        </div>
      ))}

      {particles.map(p => (
        <div key={p.id}
          style={{
            position: 'fixed',
            left: p.x, top: p.y,
            width: 8, height: 8,
            backgroundColor: p.color,
            opacity: p.life,
            transform: `scale(${p.life})`,
            borderRadius: '50%'
          }}
          className="pointer-events-none z-[70] shadow-[0_0_10px_white]"
        />
      ))}
      {isGameOver && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 backdrop-blur-md bg-black/60 animate-in fade-in transition-all duration-700">
          <div className="bg-[#0f172a] p-10 rounded-[2.5rem] shadow-2xl flex flex-col items-center max-w-sm w-full border border-white/5 animate-in zoom-in-95">
            <h2 className="text-4xl font-black text-white mb-2 tracking-tight">Almost There!</h2>
            <p className="text-slate-400 mb-8 font-medium text-center">"You can beat this. One more try?"</p>

            <div className="bg-white/5 w-full rounded-3xl p-6 mb-8 flex flex-col items-center border border-white/5">
              <span className="text-amber-400 text-xs font-black tracking-widest uppercase mb-1 flex items-center gap-2"><Crown size={16} /> FINAL SCORE</span>
              <span className="text-6xl font-black text-white">{score.toLocaleString()}</span>
            </div>

            <button onClick={resetGame} className="w-full flex items-center justify-center gap-3 bg-white text-[#0f172a] text-xl font-bold py-5 rounded-2xl shadow-xl transition-all active:scale-95 hover:scale-[1.02]">
              <RotateCcw size={24} />
              Try Again
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default function App() {
  const game = useGameController();
  const { isTense } = game;
  return (
    <GameContext.Provider value={game}>
      <div className={`min-h-screen flex flex-col items-center justify-center p-4 select-none touch-none relative overflow-hidden transition-colors duration-1000 ${isTense ? 'bg-[#0f172a]' : 'bg-[#5c7cfa]'}`}>
        <div id="game-container" className="relative z-10 w-full max-w-[480px] flex flex-col items-center transition-transform">
          <Header />
          <Grid />
          <Dock />
        </div>
        <UIOverlay />
      </div>
    </GameContext.Provider>
  );
}
