const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const CELL = 12;
let cols, rows, grid, nextGrid;
let running = false;
let animId = null;
let speed = 10;
let isDrawing = false;
let drawValue = null;

const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const clearBtn = document.getElementById('clearBtn');
const randomBtn = document.getElementById('randomBtn');
const speedSlider = document.getElementById('speedSlider');

function resize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const availH = rect.height - canvas.offsetTop - 16;
  const availW = rect.width;
  canvas.width = Math.floor(availW / CELL) * CELL;
  canvas.height = Math.floor(Math.max(availH, CELL * 10) / CELL) * CELL;
  cols = canvas.width / CELL;
  rows = canvas.height / CELL;
  grid = makeGrid();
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
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const n =
        cellAt(grid, r - 1, c - 1) + cellAt(grid, r - 1, c) + cellAt(grid, r - 1, c + 1) +
        cellAt(grid, r,     c - 1)                            + cellAt(grid, r,     c + 1) +
        cellAt(grid, r + 1, c - 1) + cellAt(grid, r + 1, c) + cellAt(grid, r + 1, c + 1);
      const alive = grid[r][c];
      nextGrid[r][c] = (alive ? (n === 2 || n === 3) : n === 3) ? 1 : 0;
    }
  }
  [grid, nextGrid] = [nextGrid, grid];
}

function draw() {
  ctx.fillStyle = '#0f0f1a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#7c6af5';
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c]) {
        ctx.fillRect(c * CELL + 1, r * CELL + 1, CELL - 2, CELL - 2);
      }
    }
  }
  ctx.strokeStyle = '#1e1e3a';
  ctx.lineWidth = 0.5;
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath(); ctx.moveTo(0, r * CELL); ctx.lineTo(canvas.width, r * CELL); ctx.stroke();
  }
  for (let c = 0; c <= cols; c++) {
    ctx.beginPath(); ctx.moveTo(c * CELL, 0); ctx.lineTo(c * CELL, canvas.height); ctx.stroke();
  }
}

let lastTime = 0;
function loop(ts) {
  if (!running) return;
  const interval = 1000 / speed;
  if (ts - lastTime >= interval) {
    step();
    draw();
    lastTime = ts;
  }
  animId = requestAnimationFrame(loop);
}

function getCell(e) {
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  return [Math.floor(y / CELL), Math.floor(x / CELL)];
}

function toggleCell(e) {
  const [r, c] = getCell(e);
  if (r < 0 || r >= rows || c < 0 || c >= cols) return;
  if (drawValue === null) drawValue = grid[r][c] ? 0 : 1;
  grid[r][c] = drawValue;
  draw();
}

canvas.addEventListener('mousedown', e => {
  isDrawing = true;
  drawValue = null;
  toggleCell(e);
});
canvas.addEventListener('mousemove', e => { if (isDrawing) toggleCell(e); });
canvas.addEventListener('mouseup', () => { isDrawing = false; drawValue = null; });
canvas.addEventListener('mouseleave', () => { isDrawing = false; drawValue = null; });

startBtn.addEventListener('click', () => {
  running = true;
  startBtn.disabled = true;
  stopBtn.disabled = false;
  lastTime = 0;
  animId = requestAnimationFrame(loop);
});

stopBtn.addEventListener('click', () => {
  running = false;
  cancelAnimationFrame(animId);
  startBtn.disabled = false;
  stopBtn.disabled = true;
});

clearBtn.addEventListener('click', () => {
  grid = makeGrid();
  draw();
});

randomBtn.addEventListener('click', () => {
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      grid[r][c] = Math.random() < 0.3 ? 1 : 0;
  draw();
});

speedSlider.addEventListener('input', () => { speed = Number(speedSlider.value); });

window.addEventListener('resize', resize);
resize();
