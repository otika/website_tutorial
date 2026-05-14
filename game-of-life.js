const canvas = document.getElementById('gameCanvas');
const ctx    = canvas.getContext('2d');

const CELL          = 12;
const FADE_MS       = 350;
const RIPPLE_MS     = 1200;
const RIPPLE_MAX_PX = 14 * CELL;
const MAX_RIPPLES   = 40;

let cols, rows, grid, nextGrid, brightness;
let running      = false;
let speed        = 10;
let isDrawing    = false;
let drawValue    = null;
let lastStepTime = 0;
let lastFrameTs  = 0;

const startBtn    = document.getElementById('startBtn');
const stopBtn     = document.getElementById('stopBtn');
const clearBtn    = document.getElementById('clearBtn');
const randomBtn   = document.getElementById('randomBtn');
const soundBtn    = document.getElementById('soundBtn');
const powerBtn    = document.getElementById('powerBtn');
const unisonBtn   = document.getElementById('unisonBtn');
const speedSlider = document.getElementById('speedSlider');
const sidebar     = document.getElementById('sidebar');
const sidebarToggle = document.getElementById('sidebarToggle');

// ===== Sidebar =====
sidebarToggle.addEventListener('click', () => {
  const collapsed = sidebar.classList.toggle('collapsed');
  sidebarToggle.textContent = collapsed ? '▶' : '◀';
  sidebarToggle.title = collapsed ? 'サイドバーを開く' : 'サイドバーを折りたたむ';
});
sidebar.addEventListener('transitionend', e => {
  if (e.propertyName === 'width') resize();
});

// ===== Sound =====
let audioCtx    = null;
let masterGain  = null;
let soundEnabled = false;
let cachedWaves  = null;
let powerChord   = false;
let unisonMode   = false;

const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
const BASE_FREQ   = 130.81;

function initAudio() {
  if (!audioCtx) {
    audioCtx  = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.65;
    masterGain.connect(audioCtx.destination);
  }
  if (audioCtx.state !== 'running') audioCtx.resume();
}

function buildWaves() {
  if (cachedWaves) return cachedWaves;
  const sawR = new Float32Array(10), sawI = new Float32Array(10);
  for (let i = 1; i <= 9; i++) sawI[i] = (i % 2 ? 1 : -1) / i * 0.85;
  const sawWave = audioCtx.createPeriodicWave(sawR, sawI);
  const sqR = new Float32Array(8), sqI = new Float32Array(8);
  sqI[1] = 1; sqI[3] = 1/3; sqI[5] = 1/5; sqI[7] = 1/7;
  const sqWave = audioCtx.createPeriodicWave(sqR, sqI);
  return (cachedWaves = [null, null, sawWave, sqWave]);
}

function rowToFreq(row) {
  const ni = rows - 1 - row;
  return BASE_FREQ * Math.pow(2, (MAJOR_SCALE[ni % 7] + Math.floor(ni / 7) * 12) / 12);
}

function playNote(row, col) {
  if (!soundEnabled || !audioCtx || audioCtx.state === 'closed') return;
  try {
    const waves   = buildWaves();
    const base    = rowToFreq(row);
    const zone    = Math.min(3, Math.floor(col * 4 / cols));
    const now     = audioCtx.currentTime;
    const dur     = 0.5;
    const freqs   = powerChord ? [base, base * Math.pow(2, 7/12)] : [base];
    const detunes = unisonMode ? [-12, 12] : [0];
    const gainVal = 0.25 / Math.sqrt(freqs.length * detunes.length);
    for (const f of freqs) {
      for (const d of detunes) {
        const osc = audioCtx.createOscillator();
        const g   = audioCtx.createGain();
        if (zone === 0)      osc.type = 'sine';
        else if (zone === 1) osc.type = 'triangle';
        else                 osc.setPeriodicWave(waves[zone]);
        osc.frequency.value = f;
        osc.detune.value    = d;
        g.gain.setValueAtTime(gainVal, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(g); g.connect(masterGain);
        osc.start(now); osc.stop(now + dur + 0.05);
      }
    }
  } catch(e) { console.error('playNote:', e); }
}

soundBtn.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  if (soundEnabled) {
    initAudio();
    const osc = audioCtx.createOscillator();
    const g   = audioCtx.createGain();
    const t   = audioCtx.currentTime;
    osc.frequency.value = 523.25; osc.type = 'sine';
    g.gain.setValueAtTime(0.3, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    osc.connect(g); g.connect(masterGain); osc.start(t); osc.stop(t + 0.3);
    soundBtn.textContent = '音: ON';
    soundBtn.classList.add('active');
  } else {
    soundBtn.textContent = '音: OFF';
    soundBtn.classList.remove('active');
  }
});
powerBtn.addEventListener('click', () => { powerChord = !powerChord; powerBtn.classList.toggle('active', powerChord); });
unisonBtn.addEventListener('click', () => { unisonMode = !unisonMode; unisonBtn.classList.toggle('active', unisonMode); });

// ===== Stars =====
let stars = [];

function generateStars(w, h) {
  stars = [];
  const n = Math.floor(w * h / 1500);
  for (let i = 0; i < n; i++) {
    stars.push({
      x: Math.random() * w,   y: Math.random() * h,
      r: Math.random() * 0.9 + 0.2,
      base:  Math.random() * 0.4 + 0.2,
      phase: Math.random() * Math.PI * 2,
      freq:  Math.random() * 1.5 + 0.4,
    });
  }
}

function drawStars(ts) {
  ctx.fillStyle = '#ffffff';
  for (const s of stars) {
    ctx.globalAlpha = Math.max(0, s.base + Math.sin(ts * 0.001 * s.freq + s.phase) * 0.18);
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ===== Solar system =====
const PLANETS = [
  { rgb: [168,168,168], orbitR: 0.07, size: 2.5, period:   5000, phase: 0.3 },
  { rgb: [230,190,100], orbitR: 0.13, size: 3.5, period:  10000, phase: 1.7 },
  { rgb: [ 60,130,220], orbitR: 0.20, size: 4.0, period:  18000, phase: 0.9, moon: true },
  { rgb: [200, 70, 50], orbitR: 0.27, size: 2.5, period:  30000, phase: 2.5 },
  { rgb: [200,155, 90], orbitR: 0.37, size: 9.0, period:  60000, phase: 0.1 },
  { rgb: [210,180,100], orbitR: 0.49, size: 6.5, period: 120000, phase: 3.8, ring: true },
  { rgb: [120,200,210], orbitR: 0.62, size: 5.0, period: 200000, phase: 5.2 },
  { rgb: [ 50,100,200], orbitR: 0.77, size: 4.5, period: 350000, phase: 1.2 },
];
// Precompute color strings
for (const p of PLANETS) {
  const [r, g, b] = p.rgb;
  p.css  = `rgb(${r},${g},${b})`;
  p.cssA = a => `rgba(${r},${g},${b},${a})`;
}

let sunGlow = null;
function buildSunGlow() {
  const sx = canvas.width / 2, sy = canvas.height / 2;
  sunGlow = ctx.createRadialGradient(sx, sy, 0, sx, sy, 55);
  sunGlow.addColorStop(0,   'rgba(255,248,180,0.95)');
  sunGlow.addColorStop(0.2, 'rgba(255,160, 30,0.70)');
  sunGlow.addColorStop(0.6, 'rgba(255, 70,  0,0.25)');
  sunGlow.addColorStop(1,   'rgba(255, 50,  0,0)');
}

function drawSolarSystem(ts) {
  const sx   = canvas.width  / 2;
  const sy   = canvas.height / 2;
  const maxR = Math.min(canvas.width, canvas.height) * 0.46;

  // Orbit paths
  ctx.lineWidth   = 0.5;
  ctx.strokeStyle = 'rgba(80,110,200,0.14)';
  for (const p of PLANETS) {
    ctx.beginPath();
    ctx.arc(sx, sy, p.orbitR * maxR, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Sun glow
  if (sunGlow) {
    ctx.fillStyle = sunGlow;
    ctx.beginPath(); ctx.arc(sx, sy, 55, 0, Math.PI * 2); ctx.fill();
  }
  // Sun core
  ctx.fillStyle = '#FFF8B0';
  ctx.beginPath(); ctx.arc(sx, sy, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,220,0.55)';
  ctx.beginPath(); ctx.arc(sx - 3, sy - 3, 5, 0, Math.PI * 2); ctx.fill();

  // Planets
  for (const p of PLANETS) {
    const angle = (ts / p.period) * Math.PI * 2 + p.phase;
    const or    = p.orbitR * maxR;
    const px    = sx + Math.cos(angle) * or;
    const py    = sy + Math.sin(angle) * or;

    // Saturn ring
    if (p.ring) {
      ctx.beginPath();
      ctx.ellipse(px, py, p.size * 2.5, p.size * 0.58, 0.25, 0, Math.PI * 2);
      ctx.strokeStyle = p.cssA(0.65);
      ctx.lineWidth   = p.size * 0.75;
      ctx.stroke();
    }

    // Planet body
    ctx.fillStyle = p.css;
    ctx.beginPath(); ctx.arc(px, py, p.size, 0, Math.PI * 2); ctx.fill();

    // Specular highlight
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.arc(px - p.size * 0.28, py - p.size * 0.28, p.size * 0.45, 0, Math.PI * 2);
    ctx.fill();

    // Earth's moon
    if (p.moon) {
      const ma = (ts / 2800) + p.phase;
      const mr = p.size * 3.8;
      ctx.fillStyle = '#b8b8b8';
      ctx.beginPath();
      ctx.arc(px + Math.cos(ma) * mr, py + Math.sin(ma) * mr, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ===== Ripples =====
let ripples = [];

function addRipple(r, c, ts) {
  if (ripples.length >= MAX_RIPPLES) ripples.shift();
  ripples.push({ cx: (c + 0.5) * CELL, cy: (r + 0.5) * CELL, startTs: ts });
}

function drawRipples(ts) {
  for (let i = ripples.length - 1; i >= 0; i--) {
    const rip = ripples[i];
    const age = ts - rip.startTs;
    if (age > RIPPLE_MS) { ripples.splice(i, 1); continue; }
    for (let ring = 0; ring < 3; ring++) {
      const rAge = age - ring * 190;
      if (rAge <= 0 || rAge > RIPPLE_MS) continue;
      const prog   = rAge / RIPPLE_MS;
      const radius = prog * RIPPLE_MAX_PX;
      const alpha  = (1 - prog) * 0.42;
      ctx.beginPath();
      ctx.arc(rip.cx, rip.cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(130,170,255,${alpha.toFixed(3)})`;
      ctx.lineWidth   = 1.8 * (1 - prog) + 0.4;
      ctx.stroke();
    }
  }
}

// ===== Game of Life =====
function makeGrid()       { return Array.from({ length: rows }, () => new Uint8Array(cols)); }
function makeBrightness() { return new Float32Array(rows * cols); }
function cellAt(g, r, c)  { return g[(r + rows) % rows][(c + cols) % cols]; }

function updateBrightness(deltaMs) {
  const rate = Math.min(deltaMs, 50) / FADE_MS;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i   = r * cols + c;
      const cur = brightness[i];
      const tgt = grid[r][c];
      if      (tgt > cur) brightness[i] = Math.min(1, cur + rate);
      else if (tgt < cur) brightness[i] = Math.max(0, cur - rate);
    }
  }
}

function step(ts) {
  const births = [], events = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const n =
        cellAt(grid,r-1,c-1) + cellAt(grid,r-1,c) + cellAt(grid,r-1,c+1) +
        cellAt(grid,r,  c-1)                        + cellAt(grid,r,  c+1) +
        cellAt(grid,r+1,c-1) + cellAt(grid,r+1,c) + cellAt(grid,r+1,c+1);
      const alive     = grid[r][c];
      const nextAlive = (alive ? (n===2||n===3) : n===3) ? 1 : 0;
      nextGrid[r][c]  = nextAlive;
      if (!alive && nextAlive) { births.push([r,c]); events.push([r,c]); }
      else if (alive && !nextAlive) events.push([r,c]);
    }
  }
  [grid, nextGrid] = [nextGrid, grid];

  if (events.length > 0) {
    const MAX_RIPS = 10;
    const toRipple = events.length <= MAX_RIPS
      ? events
      : events.filter(() => Math.random() < MAX_RIPS / events.length);
    for (const [r,c] of toRipple) addRipple(r, c, ts);
  }

  if (soundEnabled && births.length > 0) {
    const MAX = 8;
    const toPlay = births.length <= MAX
      ? births
      : births.filter(() => Math.random() < MAX / births.length);
    for (const [r,c] of toPlay) playNote(r, c);
  }
}

const ZONE_COLORS = [
  [124,106,245],
  [ 86,196,232],
  [ 80,216,144],
  [245,166, 35],
];

function draw(ts) {
  ctx.fillStyle = '#06060e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  drawStars(ts);
  drawSolarSystem(ts);

  // Veil to help cells stand out against background
  ctx.fillStyle = 'rgba(4,4,10,0.32)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Grid lines
  ctx.strokeStyle = '#111124';
  ctx.lineWidth   = 0.5;
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath(); ctx.moveTo(0, r*CELL); ctx.lineTo(canvas.width, r*CELL); ctx.stroke();
  }
  for (let c = 0; c <= cols; c++) {
    ctx.beginPath(); ctx.moveTo(c*CELL, 0); ctx.lineTo(c*CELL, canvas.height); ctx.stroke();
  }

  drawRipples(ts);

  // Cells with brightness fade
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const b = brightness[r * cols + c];
      if (b < 0.01) continue;
      const [cr,cg,cb] = ZONE_COLORS[Math.min(3, Math.floor(c * 4 / cols))];
      ctx.fillStyle = `rgba(${cr},${cg},${cb},${b.toFixed(2)})`;
      ctx.fillRect(c*CELL+1, r*CELL+1, CELL-2, CELL-2);
    }
  }
}

function resize() {
  const wrapper = canvas.parentElement;
  const w = wrapper.clientWidth;
  const h = wrapper.clientHeight;
  if (!w || !h) return;
  canvas.width  = Math.floor(w / CELL) * CELL;
  canvas.height = Math.floor(h / CELL) * CELL;
  cols       = canvas.width  / CELL;
  rows       = canvas.height / CELL;
  grid       = makeGrid();
  nextGrid   = makeGrid();
  brightness = makeBrightness();
  generateStars(canvas.width, canvas.height);
  buildSunGlow();
}

// ===== Animation loop (always running) =====
function loop(ts) {
  const delta = lastFrameTs ? ts - lastFrameTs : 16;
  lastFrameTs = ts;
  updateBrightness(delta);
  if (running && ts - lastStepTime >= 1000 / speed) {
    step(ts);
    lastStepTime = ts;
  }
  draw(ts);
  requestAnimationFrame(loop);
}

// ===== Event handlers =====
function toggleCell(clientX, clientY) {
  const rect  = canvas.getBoundingClientRect();
  const scaleX = canvas.width  / rect.width;
  const scaleY = canvas.height / rect.height;
  const r = Math.floor((clientY - rect.top)  * scaleY / CELL);
  const c = Math.floor((clientX - rect.left) * scaleX / CELL);
  if (r < 0 || r >= rows || c < 0 || c >= cols) return;
  if (drawValue === null) drawValue = grid[r][c] ? 0 : 1;
  grid[r][c] = drawValue;
}

canvas.addEventListener('mousedown', e => { isDrawing = true; drawValue = null; toggleCell(e.clientX, e.clientY); });
canvas.addEventListener('mousemove', e => { if (isDrawing) toggleCell(e.clientX, e.clientY); });
canvas.addEventListener('mouseup',   () => { isDrawing = false; drawValue = null; });
canvas.addEventListener('mouseleave',() => { isDrawing = false; drawValue = null; });

canvas.addEventListener('touchstart', e => {
  e.preventDefault(); isDrawing = true; drawValue = null;
  toggleCell(e.touches[0].clientX, e.touches[0].clientY);
}, { passive: false });
canvas.addEventListener('touchmove', e => {
  e.preventDefault();
  if (isDrawing) toggleCell(e.touches[0].clientX, e.touches[0].clientY);
}, { passive: false });
canvas.addEventListener('touchend', () => { isDrawing = false; drawValue = null; });

startBtn.addEventListener('click', () => {
  running = true; lastStepTime = 0;
  startBtn.disabled = true; stopBtn.disabled = false;
});
stopBtn.addEventListener('click', () => {
  running = false;
  startBtn.disabled = false; stopBtn.disabled = true;
});
clearBtn.addEventListener('click', () => { grid = makeGrid(); brightness = makeBrightness(); });
randomBtn.addEventListener('click', () => {
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      grid[r][c] = Math.random() < 0.3 ? 1 : 0;
});
speedSlider.addEventListener('input', () => { speed = Number(speedSlider.value); });

window.addEventListener('resize', resize);
resize();
requestAnimationFrame(loop);
