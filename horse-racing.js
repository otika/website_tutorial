// Horse Racing Prediction Tool

const TRACK_CONDITIONS = ['良', '稍重', '重', '不良'];
const DISTANCE_TYPES = ['短距離', 'マイル', '中距離', '長距離'];

function distanceType(m) {
  if (m <= 1400) return '短距離';
  if (m <= 1800) return 'マイル';
  if (m <= 2200) return '中距離';
  return '長距離';
}

// Score each horse based on weighted factors
function scoreHorse(horse, raceDistance, raceTrack) {
  let score = 0;
  const factors = {};

  // 1. Odds score (inverted, lower odds = more favored by market)
  const oddsScore = horse.odds > 0 ? Math.max(0, 100 - Math.log(horse.odds) * 20) : 0;
  factors.odds = oddsScore;
  score += oddsScore * 0.25;

  // 2. Win rate from past performances
  const totalRaces = horse.races || 0;
  const wins = horse.wins || 0;
  const places = horse.places || 0; // 2nd or 3rd
  const winRate = totalRaces > 0 ? wins / totalRaces : 0;
  const placeRate = totalRaces > 0 ? (wins + places) / totalRaces : 0;
  const perfScore = (winRate * 60 + placeRate * 40);
  factors.performance = perfScore;
  score += perfScore * 0.25;

  // 3. Jockey score
  const jockeyScore = Math.min(100, (horse.jockeyWinRate || 0) * 10);
  factors.jockey = jockeyScore;
  score += jockeyScore * 0.15;

  // 4. Weight change score (±5kg is ideal, bigger change = worse)
  const weightChange = Math.abs(horse.weightChange || 0);
  const weightScore = Math.max(0, 100 - weightChange * 4);
  factors.weight = weightScore;
  score += weightScore * 0.10;

  // 5. Track condition preference
  const trackPref = horse.trackPref || '良';
  const trackScore = trackPref === raceTrack ? 100
    : Math.abs(TRACK_CONDITIONS.indexOf(trackPref) - TRACK_CONDITIONS.indexOf(raceTrack)) === 1 ? 60 : 20;
  factors.track = trackScore;
  score += trackScore * 0.15;

  // 6. Distance preference
  const horseDist = horse.distancePref || 'マイル';
  const raceDist = distanceType(raceDistance);
  const distScore = horseDist === raceDist ? 100
    : Math.abs(DISTANCE_TYPES.indexOf(horseDist) - DISTANCE_TYPES.indexOf(raceDist)) === 1 ? 55 : 20;
  factors.distance = distScore;
  score += distScore * 0.10;

  return { score: Math.round(score * 10) / 10, factors };
}

function predict(horses, raceDistance, raceTrack) {
  const results = horses.map(h => {
    const { score, factors } = scoreHorse(h, raceDistance, raceTrack);
    return { ...h, score, factors };
  });
  results.sort((a, b) => b.score - a.score);
  return results;
}

// ===== UI =====

let horses = [];
let horseIdCounter = 0;

function init() {
  document.getElementById('addHorseBtn').addEventListener('click', addHorseRow);
  document.getElementById('predictBtn').addEventListener('click', runPrediction);
  document.getElementById('clearBtn').addEventListener('click', clearAll);
  document.getElementById('sampleBtn').addEventListener('click', loadSample);
  document.getElementById('sidebarToggle').addEventListener('click', toggleSidebar);

  loadSample();
}

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const btn = document.getElementById('sidebarToggle');
  sidebar.classList.toggle('collapsed');
  btn.textContent = sidebar.classList.contains('collapsed') ? '▶' : '◀';
}

function addHorseRow(data = {}) {
  const id = ++horseIdCounter;
  horses.push(id);

  const list = document.getElementById('horseList');
  const row = document.createElement('div');
  row.className = 'horse-row';
  row.id = `horse-${id}`;
  row.innerHTML = `
    <div class="horse-row-header">
      <span class="horse-num">#${horses.length}</span>
      <input class="horse-name" placeholder="馬名" value="${data.name || ''}" />
      <button class="remove-btn" onclick="removeHorse(${id})">✕</button>
    </div>
    <div class="horse-fields">
      <label>オッズ<input type="number" class="f-odds" min="1" step="0.1" placeholder="例: 5.2" value="${data.odds || ''}"></label>
      <label>出走数<input type="number" class="f-races" min="0" placeholder="例: 20" value="${data.races || ''}"></label>
      <label>勝利数<input type="number" class="f-wins" min="0" placeholder="例: 5" value="${data.wins || ''}"></label>
      <label>連対数<input type="number" class="f-places" min="0" placeholder="例: 8" value="${data.places || ''}"></label>
      <label>騎手勝率(%)<input type="number" class="f-jockey" min="0" max="100" step="0.1" placeholder="例: 15" value="${data.jockeyWinRate || ''}"></label>
      <label>馬体重変化(kg)<input type="number" class="f-weight" min="-30" max="30" placeholder="例: -2" value="${data.weightChange !== undefined ? data.weightChange : ''}"></label>
      <label>得意馬場
        <select class="f-trackpref">
          ${TRACK_CONDITIONS.map(t => `<option value="${t}" ${data.trackPref === t ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
      </label>
      <label>得意距離
        <select class="f-distpref">
          ${DISTANCE_TYPES.map(d => `<option value="${d}" ${data.distancePref === d ? 'selected' : ''}>${d}</option>`).join('')}
        </select>
      </label>
    </div>
  `;
  list.appendChild(row);
}

function removeHorse(id) {
  horses = horses.filter(h => h !== id);
  document.getElementById(`horse-${id}`)?.remove();
  renumberHorses();
}

function renumberHorses() {
  document.querySelectorAll('.horse-num').forEach((el, i) => {
    el.textContent = `#${i + 1}`;
  });
}

function getHorseData() {
  return [...document.querySelectorAll('.horse-row')].map(row => ({
    name: row.querySelector('.horse-name').value || '馬名未入力',
    odds: parseFloat(row.querySelector('.f-odds').value) || 0,
    races: parseInt(row.querySelector('.f-races').value) || 0,
    wins: parseInt(row.querySelector('.f-wins').value) || 0,
    places: parseInt(row.querySelector('.f-places').value) || 0,
    jockeyWinRate: parseFloat(row.querySelector('.f-jockey').value) || 0,
    weightChange: parseFloat(row.querySelector('.f-weight').value) || 0,
    trackPref: row.querySelector('.f-trackpref').value,
    distancePref: row.querySelector('.f-distpref').value,
  }));
}

function runPrediction() {
  const horseData = getHorseData();
  if (horseData.length < 2) {
    showError('馬を2頭以上入力してください。');
    return;
  }

  const raceDistance = parseInt(document.getElementById('raceDistance').value) || 1600;
  const raceTrack = document.getElementById('raceTrack').value;

  const ranked = predict(horseData, raceDistance, raceTrack);
  renderResults(ranked, raceDistance, raceTrack);
}

function renderResults(ranked, raceDistance, raceTrack) {
  const section = document.getElementById('resultSection');
  const maxScore = ranked[0].score;

  const medalMap = { 0: '🥇', 1: '🥈', 2: '🥉' };

  const rows = ranked.map((h, i) => {
    const barPct = maxScore > 0 ? (h.score / maxScore) * 100 : 0;
    const medal = medalMap[i] || `${i + 1}位`;
    const confidence = h.score >= 70 ? '◎' : h.score >= 55 ? '○' : h.score >= 40 ? '▲' : '△';
    return `
      <div class="result-row rank-${i < 3 ? i + 1 : 'other'}">
        <div class="result-rank">${medal}</div>
        <div class="result-main">
          <div class="result-name-line">
            <span class="result-mark">${confidence}</span>
            <span class="result-name">${h.name}</span>
            <span class="result-score">${h.score}点</span>
          </div>
          <div class="result-bar-wrap">
            <div class="result-bar" style="width:${barPct.toFixed(1)}%"></div>
          </div>
          <div class="result-factors">
            <span title="オッズ評価">市場:${Math.round(h.factors.odds)}</span>
            <span title="過去成績">成績:${Math.round(h.factors.performance)}</span>
            <span title="騎手勝率">騎手:${Math.round(h.factors.jockey)}</span>
            <span title="馬体重変化">馬体:${Math.round(h.factors.weight)}</span>
            <span title="馬場適性">馬場:${Math.round(h.factors.track)}</span>
            <span title="距離適性">距離:${Math.round(h.factors.distance)}</span>
          </div>
        </div>
        <div class="result-odds">${h.odds > 0 ? h.odds.toFixed(1) + '倍' : '-'}</div>
      </div>`;
  }).join('');

  const topThree = ranked.slice(0, 3).map(h => h.name).join(' → ');

  section.innerHTML = `
    <h3 class="result-title">予想結果 <small>${raceDistance}m / 馬場:${raceTrack}</small></h3>
    <div class="result-summary">
      <div class="summary-box">
        <div class="summary-label">◎ 本命</div>
        <div class="summary-value">${ranked[0].name}</div>
      </div>
      <div class="summary-box">
        <div class="summary-label">○ 対抗</div>
        <div class="summary-value">${ranked[1]?.name || '-'}</div>
      </div>
      <div class="summary-box">
        <div class="summary-label">▲ 単穴</div>
        <div class="summary-value">${ranked[2]?.name || '-'}</div>
      </div>
      <div class="summary-box wide">
        <div class="summary-label">推奨馬連</div>
        <div class="summary-value">${ranked[0].name} - ${ranked[1]?.name || '-'}</div>
      </div>
    </div>
    <div class="result-list">${rows}</div>
    <p class="result-note">※ スコアは入力データに基づく統計的推定値です。実際のレース結果を保証するものではありません。</p>
  `;
  section.style.display = 'block';
  section.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function showError(msg) {
  const section = document.getElementById('resultSection');
  section.innerHTML = `<p class="error-msg">${msg}</p>`;
  section.style.display = 'block';
}

function clearAll() {
  horses = [];
  horseIdCounter = 0;
  document.getElementById('horseList').innerHTML = '';
  document.getElementById('resultSection').style.display = 'none';
}

function loadSample() {
  clearAll();
  const sampleHorses = [
    { name: 'ディープサンダー', odds: 3.2, races: 18, wins: 6, places: 4, jockeyWinRate: 18, weightChange: 2, trackPref: '良', distancePref: 'マイル' },
    { name: 'ゴールドストーム', odds: 5.8, races: 22, wins: 7, places: 6, jockeyWinRate: 14, weightChange: -4, trackPref: '良', distancePref: '中距離' },
    { name: 'サクラフラッシュ', odds: 12.0, races: 15, wins: 3, places: 5, jockeyWinRate: 10, weightChange: 0, trackPref: '稍重', distancePref: 'マイル' },
    { name: 'ブルーオーシャン', odds: 8.5, races: 20, wins: 4, places: 7, jockeyWinRate: 12, weightChange: -2, trackPref: '重', distancePref: '短距離' },
    { name: 'シルバーウィング', odds: 22.0, races: 12, wins: 2, places: 3, jockeyWinRate: 8, weightChange: 6, trackPref: '良', distancePref: 'マイル' },
    { name: 'ファイアドラゴン', odds: 6.5, races: 25, wins: 8, places: 7, jockeyWinRate: 16, weightChange: -1, trackPref: '良', distancePref: '中距離' },
  ];
  sampleHorses.forEach(h => addHorseRow(h));
}

document.addEventListener('DOMContentLoaded', init);
