const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const CELL = 12;
let cols, rows, grid, nextGrid;
let running = false;
let animId = null;
let speed = 10;
let isDrawing = false;
let drawValue = null;

const startBtn   = document.getElementById('startBtn');
const stopBtn    = document.getElementById('stopBtn');
const clearBtn   = document.getElementById('clearBtn');
const randomBtn  = document.getElementById('randomBtn');
const powerBtn   = document.getElementById('powerBtn');
const unisonBtn  = document.getElementById('unisonBtn');
const soundBtn   = document.getElementById('soundBtn');
const speedSlider = document.getElementById('speedSlider');
const sidebar    = document.getElementById('sidebar');
const sidebarToggle = document.getElementById('sidebarToggle');

// ===== Sidebar toggle =====
sidebarToggle.addEventListener('click', () => {
  const collapsed = sidebar.classList.toggle('collapsed');
  sidebarToggle.textContent = collapsed ? '▶' : '◀';
  sidebarToggle.title = collapsed ? 'サイドバーを開く' : 'サイドバーを折りたたむ';
});

sidebar.addEventListener('transitionend', e => {
  if (e.propertyName === 'width') resize();
});

// ===== Sound system =====
let audioCtx    = null;
let masterGain  = null;
let soundEnabled = false;
let cachedWaves  = null;
let powerChord   = false; // root + perfect fifth
let unisonMode   = false; // 2 oscillators detuned ±12 cents

// Cメジャースケール (半音オフセット)
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
const BASE_FREQ = 130.81; // C3

function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.65;
    masterGain.connect(audioCtx.destination);
  }
  // iOS WebKit requires resume() to be called synchronously inside a user gesture.
  // Do NOT await here — the gesture context would be lost across the microtask boundary.
  if (audioCtx.state !== 'running') audioCtx.resume();
}

function buildWaves() {
  if (cachedWaves) return cachedWaves;

  // ゾーン2: 柔らかいのこぎり波 (奇数・偶数倍音、符号交互)
  const sawR = new Float32Array(10);
  const sawI = new Float32Array(10);
  for (let i = 1; i <= 9; i++) sawI[i] = (i % 2 ? 1 : -1) / i * 0.85;
  const sawWave = audioCtx.createPeriodicWave(sawR, sawI);

  // ゾーン3: 柔らかい矩形波 (奇数倍音のみ)
  const sqR = new Float32Array(8);
  const sqI = new Float32Array(8);
  sqI[1] = 1; sqI[3] = 1/3; sqI[5] = 1/5; sqI[7] = 1/7;
  const sqWave = audioCtx.createPeriodicWave(sqR, sqI);

  cachedWaves = [null, null, sawWave, sqWave];
  return cachedWaves;
}

// 行 → 周波数 (下の行が低音、Cメジャースケール)
function rowToFreq(row) {
  const noteIndex = rows - 1 - row;
  const octave = Math.floor(noteIndex / 7);
  const degree = noteIndex % 7;
  return BASE_FREQ * Math.pow(2, (MAJOR_SCALE[degree] + octave * 12) / 12);
}

function playNote(row, col) {
  // Allow 'suspended'/'interrupted' too — notes will play once context resumes.
  if (!soundEnabled || !audioCtx || audioCtx.state === 'closed') return;

  try {
    const waves    = buildWaves();
    const baseFreq = rowToFreq(row);
    const zone     = Math.min(3, Math.floor(col * 4 / cols));
    const now      = audioCtx.currentTime;
    const dur      = 0.5;

    // パワーコード: ルート + 完全5度 (7半音上)
    const freqs   = powerChord ? [baseFreq, baseFreq * Math.pow(2, 7/12)] : [baseFreq];
    // ユニゾン: ±12セントずらした2オシレーター
    const detunes = unisonMode ? [-12, 12] : [0];

    // 音量をオシレーター数に応じてスケール (知覚音量≈sqrt則)
    const gainVal = 0.25 / Math.sqrt(freqs.length * detunes.length);

    for (const f of freqs) {
      for (const d of detunes) {
        const osc  = audioCtx.createOscillator();
        const gain = audioCtx.createGain();

        if (zone === 0)      osc.type = 'sine';
        else if (zone === 1) osc.type = 'triangle';
        else                 osc.setPeriodicWave(waves[zone]);

        osc.frequency.value = f;
        osc.detune.value    = d;
        gain.gain.setValueAtTime(gainVal, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

        osc.connect(gain);
        gain.connect(masterGain);
        osc.start(now);
        osc.stop(now + dur + 0.05);
      }
    }
  } catch (e) { console.error('playNote:', e); }
}

soundBtn.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  if (soundEnabled) {
    initAudio(); // synchronous — resume() must be called inside the gesture handler
    // 確認用テストビープ (context が起動中でなければ resume 後に自動再生される)
    const osc = audioCtx.createOscillator();
    const g   = audioCtx.createGain();
    const t   = audioCtx.currentTime;
    osc.frequency.value = 523.25; // C5
    osc.type = 'sine';
    g.gain.setValueAtTime(0.3, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    osc.connect(g); g.connect(masterGain);
    osc.start(t); osc.stop(t + 0.3);
    soundBtn.textContent = '音: ON';
    soundBtn.classList.add('active');
  } else {
    soundBtn.textContent = '音: OFF';
    soundBtn.classList.remove('active');
  }
});

powerBtn.addEventListener('click', () => {
  powerChord = !powerChord;
  powerBtn.classList.toggle('active', powerChord);
});

unisonBtn.addEventListener('click', () => {
  unisonMode = !unisonMode;
  unisonBtn.classList.toggle('active', unisonMode);
});

// ===== Game of Life =====
function resize() {
  const wrapper = canvas.parentElement; // .canvas-wrapper
  const w = wrapper.clientWidth;
  const h = wrapper.clientHeight;
  if (!w || !h) return;

  canvas.width  = Math.floor(w / CELL) * CELL;
  canvas.height = Math.floor(h / CELL) * CELL;
  cols = canvas.width  / CELL;
  rows = canvas.height / CELL;
  grid     = makeGrid();
  nextGrid = makeGrid();
  draw();
}

function makeGrid() {
  return Array.from({ length: rows }, () => new Uint8Array(cols));
}

function cellAt(g, r, c) {
  return g[(r + rows) % rows][(c + cols) % cols];
}

function step() {
  const births = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const n =
        cellAt(grid, r-1, c-1) + cellAt(grid, r-1, c) + cellAt(grid, r-1, c+1) +
        cellAt(grid, r,   c-1)                         + cellAt(grid, r,   c+1) +
        cellAt(grid, r+1, c-1) + cellAt(grid, r+1, c) + cellAt(grid, r+1, c+1);
      const alive    = grid[r][c];
      const nextAlive = (alive ? (n === 2 || n === 3) : n === 3) ? 1 : 0;
      nextGrid[r][c] = nextAlive;
      if (soundEnabled && !alive && nextAlive) births.push([r, c]);
    }
  }
  [grid, nextGrid] = [nextGrid, grid];

  if (births.length > 0) {
    const MAX = 8;
    const toPlay = births.length <= MAX
      ? births
      : births.filter(() => Math.random() < MAX / births.length);
    toPlay.forEach(([r, c]) => playNote(r, c));
  }
}

function draw() {
  ctx.fillStyle = '#0f0f1a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // グリッド線
  ctx.strokeStyle = '#1a1a30';
  ctx.lineWidth = 0.5;
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath(); ctx.moveTo(0, r * CELL); ctx.lineTo(canvas.width, r * CELL); ctx.stroke();
  }
  for (let c = 0; c <= cols; c++) {
    ctx.beginPath(); ctx.moveTo(c * CELL, 0); ctx.lineTo(c * CELL, canvas.height); ctx.stroke();
  }

  // 生きているセル (音色ゾーンごとに色分け)
  const zoneColors = ['#7c6af5', '#56c4e8', '#50d890', '#f5a623'];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c]) {
        const zone = Math.min(3, Math.floor(c * 4 / cols));
        ctx.fillStyle = zoneColors[zone];
        ctx.fillRect(c * CELL + 1, r * CELL + 1, CELL - 2, CELL - 2);
      }
    }
  }
}

let lastTime = 0;
function loop(ts) {
  if (!running) return;
  if (ts - lastTime >= 1000 / speed) {
    step();
    draw();
    lastTime = ts;
  }
  animId = requestAnimationFrame(loop);
}

function getCell(e) {
  const rect = canvas.getBoundingClientRect();
  return [
    Math.floor((e.clientY - rect.top)  / CELL),
    Math.floor((e.clientX - rect.left) / CELL),
  ];
}

function toggleCell(e) {
  const [r, c] = getCell(e);
  if (r < 0 || r >= rows || c < 0 || c >= cols) return;
  if (drawValue === null) drawValue = grid[r][c] ? 0 : 1;
  grid[r][c] = drawValue;
  draw();
}

canvas.addEventListener('mousedown', e => { isDrawing = true; drawValue = null; toggleCell(e); });
canvas.addEventListener('mousemove', e => { if (isDrawing) toggleCell(e); });
canvas.addEventListener('mouseup',   () => { isDrawing = false; drawValue = null; });
canvas.addEventListener('mouseleave',() => { isDrawing = false; drawValue = null; });

startBtn.addEventListener('click', () => {
  running = true;
  startBtn.disabled = true;
  stopBtn.disabled  = false;
  lastTime = 0;
  animId = requestAnimationFrame(loop);
});

stopBtn.addEventListener('click', () => {
  running = false;
  cancelAnimationFrame(animId);
  startBtn.disabled = false;
  stopBtn.disabled  = true;
});

clearBtn.addEventListener('click',  () => { grid = makeGrid(); draw(); });
randomBtn.addEventListener('click', () => {
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      grid[r][c] = Math.random() < 0.3 ? 1 : 0;
  draw();
});

speedSlider.addEventListener('input', () => { speed = Number(speedSlider.value); });

window.addEventListener('resize', resize);
resize();
