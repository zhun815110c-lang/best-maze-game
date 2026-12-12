'use strict';
/* Lantern Labyrinth — an original maze game.
   Procedural mazes (four generators), a brass key and gate door, gems,
   patrolling sentinels, lantern fog, an explored map that fills in,
   timed and counted runs, stars, seeds and levels. All art is canvas,
   all sound is WebAudio; no assets, no network. */

// ---------- seeded random ----------
function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- levels & themes ----------
const THEMES = [
  { name: 'Ember Halls',   floorA: '#1c2342', floorB: '#171e38', wall: '#39477e', wallTop: '#55659f', glow: '#ffb03d' },
  { name: 'Verdant Deep',  floorA: '#12291f', floorB: '#0e2119', wall: '#245c40', wallTop: '#37845c', glow: '#5df2a6' },
  { name: 'Amethyst Vein', floorA: '#241538', floorB: '#1c102e', wall: '#4b2d78', wallTop: '#6c44a8', glow: '#c39bff' },
  { name: 'Frozen Crypt',  floorA: '#132636', floorB: '#0f1e2c', wall: '#2c5878', wallTop: '#4383ad', glow: '#4de3ff' },
  { name: 'Crimson Court', floorA: '#2b1420', floorB: '#22101a', wall: '#6e2740', wallTop: '#9c3a5c', glow: '#ff8fa3' },
  { name: 'Gilded Vault',  floorA: '#2a2110', floorB: '#211a0c', wall: '#6e5518', wallTop: '#9c7c26', glow: '#ffd94d' },
];
const ALGOS = ['Recursive Backtracker', "Prim's Algorithm", "Kruskal's Algorithm", 'Wilson\'s Algorithm'];
const LEVELS = [];
for (let i = 0; i < 12; i++) {
  LEVELS.push({
    n: i + 1,
    cols: 13 + i * 2 + (i % 2),
    rows: 13 + i * 2,
    sentinels: Math.min(1 + Math.floor(i / 2), 6),
    gems: 4 + i,
    braid: Math.min(0.04 + i * 0.012, 0.16),
    algo: i % ALGOS.length,
    theme: i % THEMES.length,
    sentinelMs: Math.max(520 - i * 28, 240),
  });
}

// ---------- maze generation ----------
// Walls are a bitmask per cell: 1=N 2=E 4=S 8=W.
const DIRS = [
  { dx: 0, dy: -1, bit: 1, opp: 4 },
  { dx: 1, dy: 0, bit: 2, opp: 8 },
  { dx: 0, dy: 1, bit: 4, opp: 1 },
  { dx: -1, dy: 0, bit: 8, opp: 2 },
];
function blankGrid(cols, rows) { return new Uint8Array(cols * rows).fill(15); }
function carve(walls, cols, x, y, d) {
  walls[y * cols + x] &= ~d.bit;
  walls[(y + d.dy) * cols + (x + d.dx)] &= ~d.opp;
}
function neighbours(cols, rows, x, y) {
  const out = [];
  for (const d of DIRS) {
    const nx = x + d.dx, ny = y + d.dy;
    if (nx >= 0 && ny >= 0 && nx < cols && ny < rows) out.push({ x: nx, y: ny, d });
  }
  return out;
}
function genBacktracker(cols, rows, rnd) {
  const walls = blankGrid(cols, rows), seen = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: 0 }]; seen[0] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const opts = neighbours(cols, rows, cur.x, cur.y).filter(c => !seen[c.y * cols + c.x]);
    if (!opts.length) { stack.pop(); continue; }
    const next = opts[Math.floor(rnd() * opts.length)];
    carve(walls, cols, cur.x, cur.y, next.d);
    seen[next.y * cols + next.x] = 1;
    stack.push({ x: next.x, y: next.y });
  }
  return walls;
}
function genPrim(cols, rows, rnd) {
  const walls = blankGrid(cols, rows), inTree = new Uint8Array(cols * rows);
  const frontier = [];
  const addFrontier = (x, y) => {
    for (const c of neighbours(cols, rows, x, y))
      if (!inTree[c.y * cols + c.x]) frontier.push({ fromX: x, fromY: y, ...c });
  };
  inTree[0] = 1; addFrontier(0, 0);
  while (frontier.length) {
    const i = Math.floor(rnd() * frontier.length);
    const e = frontier.splice(i, 1)[0];
    if (inTree[e.y * cols + e.x]) continue;
    carve(walls, cols, e.fromX, e.fromY, e.d);
    inTree[e.y * cols + e.x] = 1;
    addFrontier(e.x, e.y);
  }
  return walls;
}
function genKruskal(cols, rows, rnd) {
  const walls = blankGrid(cols, rows);
  const parent = Array.from({ length: cols * rows }, (_, i) => i);
  const find = a => (parent[a] === a ? a : (parent[a] = find(parent[a])));
  const edges = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++)
    for (const d of [DIRS[1], DIRS[2]]) {
      const nx = x + d.dx, ny = y + d.dy;
      if (nx < cols && ny < rows) edges.push({ x, y, d });
    }
  for (let i = edges.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [edges[i], edges[j]] = [edges[j], edges[i]];
  }
  for (const e of edges) {
    const a = find(e.y * cols + e.x), b = find((e.y + e.d.dy) * cols + (e.x + e.d.dx));
    if (a !== b) { parent[a] = b; carve(walls, cols, e.x, e.y, e.d); }
  }
  return walls;
}
function genWilson(cols, rows, rnd) {
  const walls = blankGrid(cols, rows), inTree = new Uint8Array(cols * rows);
  inTree[Math.floor(rnd() * cols * rows)] = 1;
  let remaining = cols * rows - 1;
  while (remaining > 0) {
    let sx, sy;
    do { sx = Math.floor(rnd() * cols); sy = Math.floor(rnd() * rows); } while (inTree[sy * cols + sx]);
    const path = [{ x: sx, y: sy }], posInPath = new Map([[sy * cols + sx, 0]]);
    let cur = { x: sx, y: sy };
    for (;;) {
      const opts = neighbours(cols, rows, cur.x, cur.y);
      const next = opts[Math.floor(rnd() * opts.length)];
      if (inTree[next.y * cols + next.x]) {
        carve(walls, cols, cur.x, cur.y, next.d);
        for (let i = 0; i < path.length; i++) {
          inTree[path[i].y * cols + path[i].x] = 1; remaining--;
          if (i + 1 < path.length) {
            const a = path[i], b = path[i + 1];
            carve(walls, cols, a.x, a.y, DIRS.find(d => d.dx === b.x - a.x && d.dy === b.y - a.y));
          }
        }
        break;
      }
      const key = next.y * cols + next.x;
      if (posInPath.has(key)) {
        const cut = posInPath.get(key);
        for (let i = cut + 1; i < path.length; i++) posInPath.delete(path[i].y * cols + path[i].x);
        path.length = cut + 1;
        cur = path[cut];
      } else {
        posInPath.set(key, path.length);
        path.push({ x: next.x, y: next.y });
        cur = { x: next.x, y: next.y };
      }
    }
  }
  return walls;
}
const GENERATORS = [genBacktracker, genPrim, genKruskal, genWilson];
function braid(walls, cols, rows, rnd, amount) {
  // Knock out a few walls at dead ends so the maze has loops to escape through.
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const w = walls[y * cols + x];
    const open = DIRS.filter(d => !(w & d.bit)).length;
    if (open === 1 && rnd() < amount * 4) {
      const opts = neighbours(cols, rows, x, y).filter(c => walls[y * cols + x] & c.d.bit);
      if (opts.length) carve(walls, cols, x, y, opts[Math.floor(rnd() * opts.length)].d);
    }
  }
}
// Breadth-first distances + parents from a cell, honouring the locked door.
function bfs(cols, rows, walls, sx, sy, door) {
  const dist = new Int32Array(cols * rows).fill(-1);
  const parent = new Int32Array(cols * rows).fill(-1);
  const queue = [sy * cols + sx]; dist[sy * cols + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const idx = queue[head], x = idx % cols, y = Math.floor(idx / cols);
    for (const d of DIRS) {
      if (walls[idx] & d.bit) continue;
      const nx = x + d.dx, ny = y + d.dy, nIdx = ny * cols + nx;
      if (door && !door.open &&
          ((x === door.x && y === door.y && nx === door.nx && ny === door.ny) ||
           (x === door.nx && y === door.ny && nx === door.x && ny === door.y))) continue;
      if (dist[nIdx] === -1) { dist[nIdx] = dist[idx] + 1; parent[nIdx] = idx; queue.push(nIdx); }
    }
  }
  return { dist, parent };
}
function pathTo(parent, cols, tx, ty) {
  const path = [];
  let idx = ty * cols + tx;
  while (idx !== -1) { path.push({ x: idx % cols, y: Math.floor(idx / cols) }); idx = parent[idx]; }
  return path.reverse();
}

// ---------- game state ----------
const $ = id => document.getElementById(id);
const board = $('board'), bctx = board.getContext('2d');
const minimap = $('minimap'), mctx = minimap.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot'); // start | play | fog | win — deterministic screenshot scenes

const store = {
  get(k, d) { try { const v = localStorage.getItem('lantern-' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('lantern-' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};

const G = {
  level: 1, seed: 'ember-1', cols: 0, rows: 0, walls: null, theme: THEMES[0], algoName: '',
  player: { x: 0, y: 0, px: 0, py: 0, fromX: 0, fromY: 0, t: 1, dir: { dx: 1, dy: 0 } },
  exit: { x: 0, y: 0 }, key: { x: 0, y: 0, taken: false },
  door: null, gems: [], sentinels: [], explored: null, trail: [],
  moves: 0, gemsGot: 0, hearts: 3, startedAt: 0, elapsed: 0, running: false,
  paused: false, finished: false, fog: true, sound: true, invulnUntil: 0,
  parMoves: 0, parTime: 0, held: [], particles: [], shake: 0,
};

function setupLevel(level, seed) {
  const cfg = LEVELS[level - 1];
  const rnd = mulberry32(hashSeed(seed + '|' + level));
  G.level = level; G.seed = seed;
  G.cols = cfg.cols; G.rows = cfg.rows;
  G.theme = THEMES[cfg.theme]; G.algoName = ALGOS[cfg.algo];
  G.walls = GENERATORS[cfg.algo](cfg.cols, cfg.rows, rnd);
  braid(G.walls, cfg.cols, cfg.rows, rnd, cfg.braid);

  const start = { x: 0, y: cfg.rows - 1 };
  const fromStart = bfs(cfg.cols, cfg.rows, G.walls, start.x, start.y, null);
  // Exit: the farthest reachable cell from the start.
  let exit = start, best = -1;
  for (let i = 0; i < fromStart.dist.length; i++)
    if (fromStart.dist[i] > best) { best = fromStart.dist[i]; exit = { x: i % cfg.cols, y: Math.floor(i / cfg.cols) }; }
  G.exit = exit;
  const solution = pathTo(fromStart.parent, cfg.cols, exit.x, exit.y);
  G.parMoves = solution.length - 1;
  G.parTime = Math.max(20, Math.round(G.parMoves * 0.55));

  // Door on the solution path about 62% along; key in a far dead end off that path.
  const doorAt = solution[Math.min(solution.length - 2, Math.floor(solution.length * 0.62))];
  const doorNext = solution[Math.min(solution.length - 1, Math.floor(solution.length * 0.62) + 1)];
  G.door = { x: doorAt.x, y: doorAt.y, nx: doorNext.x, ny: doorNext.y, open: false };
  const onSolution = new Set(solution.map(c => c.y * cfg.cols + c.x));
  const deadEnds = [];
  for (let y = 0; y < cfg.rows; y++) for (let x = 0; x < cfg.cols; x++) {
    const open = DIRS.filter(d => !(G.walls[y * cfg.cols + x] & d.bit)).length;
    if (open === 1 && !(x === start.x && y === start.y) && !(x === exit.x && y === exit.y))
      deadEnds.push({ x, y, dist: fromStart.dist[y * cfg.cols + x], offPath: !onSolution.has(y * cfg.cols + x) });
  }
  deadEnds.sort((a, b) => (b.offPath - a.offPath) || (b.dist - a.dist));
  G.key = { ...(deadEnds[0] || { x: cfg.cols - 1, y: 0 }), taken: false };

  // Gems in other dead ends first, then scattered cells away from the start.
  const gemSpots = deadEnds.slice(1).map(c => ({ x: c.x, y: c.y }));
  let guard = 0;
  while (gemSpots.length < cfg.gems && guard++ < 4000) {
    const x = Math.floor(rnd() * cfg.cols), y = Math.floor(rnd() * cfg.rows);
    if (fromStart.dist[y * cfg.cols + x] < 6) continue;
    if ((x === exit.x && y === exit.y) || (x === G.key.x && y === G.key.y)) continue;
    if (gemSpots.some(g => g.x === x && g.y === y)) continue;
    gemSpots.push({ x, y });
  }
  G.gems = gemSpots.slice(0, cfg.gems).map(g => ({ ...g, taken: false, phase: rnd() * Math.PI * 2 }));

  // Sentinels spawn far from the start and patrol toward the player.
  G.sentinels = [];
  guard = 0;
  while (G.sentinels.length < cfg.sentinels && guard++ < 4000) {
    const x = Math.floor(rnd() * cfg.cols), y = Math.floor(rnd() * cfg.rows);
    if (fromStart.dist[y * cfg.cols + x] < cfg.cols * 0.9) continue;
    if (G.sentinels.some(s => Math.abs(s.x - x) + Math.abs(s.y - y) < 5)) continue;
    G.sentinels.push({ x, y, px: x, py: y, fromX: x, fromY: y, t: 1, nextAt: 0, phase: rnd() * Math.PI * 2 });
  }

  G.player = { x: start.x, y: start.y, px: start.x, py: start.y, fromX: start.x, fromY: start.y, t: 1, dir: { dx: 1, dy: 0 } };
  G.explored = new Uint8Array(cfg.cols * cfg.rows);
  G.trail = [{ x: start.x, y: start.y }];
  G.moves = 0; G.gemsGot = 0; G.hearts = 3; G.elapsed = 0;
  G.running = false; G.paused = false; G.finished = false; G.invulnUntil = 0;
  G.particles = []; G.shake = 0; G.held = [];
  markExplored(start.x, start.y, 3);
  hideOverlay();
  syncHud(); buildLevelButtons();
  $('info-size').textContent = cfg.cols + ' × ' + cfg.rows + ' · ' + G.theme.name;
  $('info-algo').textContent = G.algoName;
  $('info-seed').textContent = seed;
  $('info-par').textContent = G.parMoves + ' moves · ' + fmtTime(G.parTime * 1000);
  const bestTime = store.get('best-' + level, null);
  $('info-best').textContent = bestTime ? fmtTime(bestTime) : '—';
  $('seed-input').value = seed;
  if (!SHOT) history.replaceState(null, '', '#level=' + level + '&seed=' + encodeURIComponent(seed));
}
function markExplored(cx, cy, radius) {
  for (let y = Math.max(0, cy - radius); y <= Math.min(G.rows - 1, cy + radius); y++)
    for (let x = Math.max(0, cx - radius); x <= Math.min(G.cols - 1, cx + radius); x++)
      if (Math.abs(x - cx) + Math.abs(y - cy) <= radius + 1) G.explored[y * G.cols + x] = 1;
}
function fmtTime(ms) {
  const s = ms / 1000, m = Math.floor(s / 60), sec = s - m * 60;
  return m + ':' + (sec < 10 ? '0' : '') + sec.toFixed(1);
}

// ---------- sound (WebAudio, no files) ----------
let audioCtx = null;
function beep(freq, dur, type, gain, slideTo) {
  if (!G.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime, osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.type = type || 'sine'; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain || 0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  } catch { /* audio unavailable */ }
}
const sfx = {
  step: () => beep(220 + Math.random() * 40, 0.05, 'triangle', 0.015),
  bump: () => beep(90, 0.09, 'square', 0.03),
  gem: () => { beep(1180, 0.12, 'sine', 0.05); setTimeout(() => beep(1760, 0.16, 'sine', 0.05), 70); },
  key: () => { beep(740, 0.14, 'triangle', 0.06); setTimeout(() => beep(1108, 0.22, 'triangle', 0.06), 110); },
  door: () => beep(160, 0.45, 'sawtooth', 0.035, 70),
  hurt: () => beep(320, 0.25, 'sawtooth', 0.06, 90),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.28, 'triangle', 0.06), i * 130)),
  lose: () => [392, 330, 262].forEach((f, i) => setTimeout(() => beep(f, 0.3, 'triangle', 0.06), i * 170)),
};

// ---------- movement & rules ----------
function canMove(x, y, d) {
  if (G.walls[y * G.cols + x] & d.bit) return false;
  const nx = x + d.dx, ny = y + d.dy;
  if (G.door && !G.door.open &&
      ((x === G.door.x && y === G.door.y && nx === G.door.nx && ny === G.door.ny) ||
       (x === G.door.nx && y === G.door.ny && nx === G.door.x && ny === G.door.y))) return 'door';
  return true;
}
let toastTimer = 0;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
}
function burst(cx, cy, color, n) {
  for (let i = 0; i < (n || 16); i++) {
    const a = Math.random() * Math.PI * 2, sp = 0.6 + Math.random() * 2.2;
    G.particles.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.6, life: 1, color });
  }
}
function tryStep(dx, dy) {
  if (G.finished || G.paused || G.player.t < 1) return;
  const d = DIRS.find(dd => dd.dx === dx && dd.dy === dy);
  G.player.dir = { dx, dy };
  const ok = canMove(G.player.x, G.player.y, d);
  if (ok === 'door') {
    if (G.key.taken) { G.door.open = true; sfx.door(); toast('The brass key turns — the gate door swings open.'); }
    else { sfx.bump(); toast('Locked. Find the brass key first.'); G.shake = Math.max(G.shake, 3); return; }
  } else if (!ok) { sfx.bump(); G.shake = Math.max(G.shake, 2); return; }
  if (!G.running) { G.running = true; G.startedAt = performance.now() - G.elapsed; }
  G.player.fromX = G.player.x; G.player.fromY = G.player.y;
  G.player.x += dx; G.player.y += dy; G.player.t = 0;
  G.moves++; sfx.step();
  G.trail.push({ x: G.player.x, y: G.player.y });
  if (G.trail.length > 400) G.trail.shift();
  markExplored(G.player.x, G.player.y, 3);
  onEnterCell();
  syncHud();
}
function onEnterCell() {
  const { x, y } = G.player;
  if (!G.key.taken && x === G.key.x && y === G.key.y) {
    G.key.taken = true; sfx.key(); burst(x + 0.5, y + 0.5, '#ffc94d', 22);
    toast('Brass key found! Head for the gate door.');
  }
  for (const gem of G.gems) {
    if (!gem.taken && gem.x === x && gem.y === y) {
      gem.taken = true; G.gemsGot++; sfx.gem(); burst(x + 0.5, y + 0.5, '#4de3ff', 18);
      if (G.gemsGot === G.gems.length) toast('All gems collected — a perfect haul within reach!');
    }
  }
  if (x === G.exit.x && y === G.exit.y) finishLevel(true);
}
function hurtPlayer(now) {
  if (now < G.invulnUntil || G.finished) return;
  G.hearts--; G.invulnUntil = now + 1600; G.shake = 9; sfx.hurt();
  burst(G.player.x + 0.5, G.player.y + 0.5, '#ff5d73', 20);
  syncHud();
  if (G.hearts <= 0) finishLevel(false);
  else toast('A sentinel clipped you! ' + G.hearts + (G.hearts === 1 ? ' heart' : ' hearts') + ' left.');
}
function finishLevel(won) {
  if (G.finished) return;
  G.finished = true; G.running = false;
  const timeMs = G.elapsed;
  if (won) {
    sfx.win();
    burst(G.exit.x + 0.5, G.exit.y + 0.5, '#5df2a6', 42);
    burst(G.exit.x + 0.5, G.exit.y + 0.5, '#ffc94d', 30);
    const unlocked = Math.max(store.get('unlocked', 1), Math.min(LEVELS.length, G.level + 1));
    store.set('unlocked', unlocked);
    const prevBest = store.get('best-' + G.level, null);
    if (!prevBest || timeMs < prevBest) store.set('best-' + G.level, Math.round(timeMs));
    const stars = 1 + (G.moves <= G.parMoves * 1.35 ? 1 : 0) +
      (timeMs <= G.parTime * 1000 && G.gemsGot === G.gems.length ? 1 : 0);
    const prevStars = store.get('stars-' + G.level, 0);
    if (stars > prevStars) store.set('stars-' + G.level, stars);
    showOverlay('Level ' + G.level + ' complete!',
      'Time ' + fmtTime(timeMs) + ' · Moves ' + G.moves + ' (par ' + G.parMoves + ')\n' +
      'Gems ' + G.gemsGot + '/' + G.gems.length + ' · Hearts left ' + G.hearts +
      (prevBest && timeMs < prevBest ? '\nNew best time!' : ''),
      stars, G.level < LEVELS.length ? 'Next level ▸' : 'Play again');
  } else {
    sfx.lose();
    showOverlay('The lantern gutters out…',
      'The sentinels caught you on level ' + G.level + '.\nTime ' + fmtTime(timeMs) +
      ' · Moves ' + G.moves + ' · Gems ' + G.gemsGot + '/' + G.gems.length,
      0, 'Try again');
  }
  buildLevelButtons();
}
function showOverlay(title, body, stars, primary) {
  $('ov-title').textContent = title;
  $('ov-body').textContent = body;
  $('ov-stars').textContent = stars ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '';
  $('ov-primary').textContent = primary;
  $('overlay').classList.remove('hidden');
}
function hideOverlay() { $('overlay').classList.add('hidden'); }

// Sentinels step along the shortest path to the player, but only sense
// the player within a radius; otherwise they drift to random waypoints.
function stepSentinels(now) {
  const cfg = LEVELS[G.level - 1];
  for (const s of G.sentinels) {
    if (s.t < 1 || now < s.nextAt || G.finished || G.paused || !G.running) continue;
    s.nextAt = now + cfg.sentinelMs;
    const sense = Math.abs(s.x - G.player.x) + Math.abs(s.y - G.player.y) <= 9;
    let tx = G.player.x, ty = G.player.y;
    if (!sense) {
      if (!s.waypoint || (s.x === s.waypoint.x && s.y === s.waypoint.y))
        s.waypoint = { x: Math.floor(Math.random() * G.cols), y: Math.floor(Math.random() * G.rows) };
      tx = s.waypoint.x; ty = s.waypoint.y;
    }
    const { parent } = bfs(G.cols, G.rows, G.walls, s.x, s.y, G.door);
    const path = pathTo(parent, G.cols, tx, ty);
    if (path.length > 1) {
      s.fromX = s.x; s.fromY = s.y;
      s.x = path[1].x; s.y = path[1].y; s.t = 0;
    }
  }
  for (const s of G.sentinels)
    if (s.x === G.player.x && s.y === G.player.y) hurtPlayer(now);
}

// ---------- rendering ----------
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function drawBoard(now) {
  const W = board.width, cell = W / Math.max(G.cols, G.rows);
  const ox = (W - cell * G.cols) / 2, oy = (W - cell * G.rows) / 2;
  const th = G.theme;
  bctx.save();
  bctx.fillStyle = '#070a16'; bctx.fillRect(0, 0, W, W);
  if (G.shake > 0.2) {
    bctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
    G.shake *= 0.82;
  }
  // floor tiles with a soft vignette toward the edges
  for (let y = 0; y < G.rows; y++) for (let x = 0; x < G.cols; x++) {
    bctx.fillStyle = (x + y) % 2 ? th.floorA : th.floorB;
    bctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
  }
  // explored trail
  bctx.fillStyle = 'rgba(255,201,77,0.10)';
  for (const c of G.trail) bctx.fillRect(ox + c.x * cell + cell * 0.18, oy + c.y * cell + cell * 0.18, cell * 0.64, cell * 0.64);
  // exit gate: glowing arch
  drawGate(ox + G.exit.x * cell, oy + G.exit.y * cell, cell, now);
  // gems
  for (const gem of G.gems) if (!gem.taken) drawGem(ox + (gem.x + 0.5) * cell, oy + (gem.y + 0.5) * cell, cell, now, gem.phase);
  // key
  if (!G.key.taken) drawKey(ox + (G.key.x + 0.5) * cell, oy + (G.key.y + 0.5) * cell, cell, now);
  // walls: thick rounded strokes, lit from above
  const wallW = Math.max(3, cell * 0.16);
  bctx.lineCap = 'round';
  for (const pass of [0, 1]) {
    bctx.strokeStyle = pass ? th.wallTop : th.wall;
    bctx.lineWidth = pass ? wallW * 0.45 : wallW;
    const lift = pass ? -wallW * 0.22 : 0;
    bctx.beginPath();
    for (let y = 0; y < G.rows; y++) for (let x = 0; x < G.cols; x++) {
      const w = G.walls[y * G.cols + x], px = ox + x * cell, py = oy + y * cell + lift;
      if (w & 1) { bctx.moveTo(px, py); bctx.lineTo(px + cell, py); }
      if (w & 8) { bctx.moveTo(px, py); bctx.lineTo(px, py + cell); }
      if (y === G.rows - 1 && (w & 4)) { bctx.moveTo(px, py + cell); bctx.lineTo(px + cell, py + cell); }
      if (x === G.cols - 1 && (w & 2)) { bctx.moveTo(px + cell, py); bctx.lineTo(px + cell, py + cell); }
    }
    bctx.stroke();
  }
  // locked door across its passage
  if (G.door && !G.door.open) drawDoor(ox, oy, cell, now);
  // sentinels
  for (const s of G.sentinels) drawSentinel(ox + (s.px + 0.5) * cell, oy + (s.py + 0.5) * cell, cell, now, s.phase);
  // player
  drawPlayer(ox + (G.player.px + 0.5) * cell, oy + (G.player.py + 0.5) * cell, cell, now);
  // particles
  for (const p of G.particles) {
    bctx.globalAlpha = Math.max(0, p.life);
    bctx.fillStyle = p.color;
    bctx.beginPath(); bctx.arc(ox + p.x * cell, oy + p.y * cell, cell * 0.07, 0, Math.PI * 2); bctx.fill();
  }
  bctx.globalAlpha = 1;
  // lantern fog: darkness with a warm hole around the player; explored
  // cells stay faintly visible so the maze still reads in screenshots.
  if (G.fog) {
    const px = ox + (G.player.px + 0.5) * cell, py = oy + (G.player.py + 0.5) * cell;
    const flicker = 1 + Math.sin(now / 130) * 0.02 + Math.sin(now / 47) * 0.012;
    const radius = cell * 6.4 * flicker;
    const grad = bctx.createRadialGradient(px, py, cell * 0.6, px, py, radius);
    grad.addColorStop(0, 'rgba(255,190,90,0.10)');
    grad.addColorStop(0.45, 'rgba(4,6,18,0.10)');
    grad.addColorStop(0.8, 'rgba(3,5,16,0.46)');
    grad.addColorStop(1, 'rgba(2,4,14,0.78)');
    bctx.fillStyle = grad; bctx.fillRect(0, 0, W, W);
    // memory glow on explored cells outside the light
    bctx.fillStyle = 'rgba(120,150,255,0.05)';
    for (let y = 0; y < G.rows; y++) for (let x = 0; x < G.cols; x++)
      if (G.explored[y * G.cols + x]) bctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
    // gate beacon so the goal is worth finding even in the dark
    const gx = ox + (G.exit.x + 0.5) * cell, gy = oy + (G.exit.y + 0.5) * cell;
    const pulse = 0.5 + 0.5 * Math.sin(now / 420);
    const bg = bctx.createRadialGradient(gx, gy, 0, gx, gy, cell * (1.1 + pulse * 0.5));
    bg.addColorStop(0, 'rgba(93,242,166,' + (0.35 + pulse * 0.25) + ')');
    bg.addColorStop(1, 'rgba(93,242,166,0)');
    bctx.fillStyle = bg;
    bctx.beginPath(); bctx.arc(gx, gy, cell * 1.7, 0, Math.PI * 2); bctx.fill();
  }
  bctx.restore();
}
function drawGate(px, py, cell, now) {
  const pulse = 0.5 + 0.5 * Math.sin(now / 420);
  bctx.save();
  bctx.shadowColor = '#5df2a6'; bctx.shadowBlur = 18 + pulse * 16;
  bctx.fillStyle = 'rgba(93,242,166,0.20)';
  roundRect(bctx, px + cell * 0.08, py + cell * 0.08, cell * 0.84, cell * 0.84, cell * 0.16); bctx.fill();
  bctx.strokeStyle = '#5df2a6'; bctx.lineWidth = Math.max(2, cell * 0.07);
  bctx.beginPath();
  bctx.moveTo(px + cell * 0.26, py + cell * 0.86);
  bctx.lineTo(px + cell * 0.26, py + cell * 0.42);
  bctx.quadraticCurveTo(px + cell * 0.5, py + cell * 0.1, px + cell * 0.74, py + cell * 0.42);
  bctx.lineTo(px + cell * 0.74, py + cell * 0.86);
  bctx.stroke();
  bctx.fillStyle = '#d8ffe9';
  bctx.font = '700 ' + Math.round(cell * 0.3) + 'px system-ui, sans-serif';
  bctx.textAlign = 'center'; bctx.textBaseline = 'middle';
  bctx.fillText('EXIT', px + cell * 0.5, py + cell * 0.62);
  bctx.restore();
}
function drawGem(cx, cy, cell, now, phase) {
  const bob = Math.sin(now / 380 + phase) * cell * 0.05, r = cell * 0.21;
  bctx.save();
  bctx.translate(cx, cy + bob);
  bctx.shadowColor = '#4de3ff'; bctx.shadowBlur = 13;
  bctx.fillStyle = '#4de3ff';
  bctx.beginPath();
  bctx.moveTo(0, -r); bctx.lineTo(r * 0.75, 0); bctx.lineTo(0, r); bctx.lineTo(-r * 0.75, 0);
  bctx.closePath(); bctx.fill();
  bctx.shadowBlur = 0; bctx.fillStyle = 'rgba(255,255,255,0.85)';
  bctx.beginPath();
  bctx.moveTo(0, -r * 0.55); bctx.lineTo(r * 0.34, 0); bctx.lineTo(0, r * 0.3); bctx.lineTo(-r * 0.34, 0);
  bctx.closePath(); bctx.fill();
  bctx.restore();
}
function drawKey(cx, cy, cell, now) {
  const bob = Math.sin(now / 340) * cell * 0.05, r = cell * 0.17;
  bctx.save();
  bctx.translate(cx, cy + bob); bctx.rotate(-0.6);
  bctx.shadowColor = '#ffc94d'; bctx.shadowBlur = 15;
  bctx.strokeStyle = '#ffc94d'; bctx.lineWidth = Math.max(2.5, cell * 0.09); bctx.lineCap = 'round';
  bctx.beginPath(); bctx.arc(-r * 0.9, 0, r, 0, Math.PI * 2); bctx.stroke();
  bctx.beginPath();
  bctx.moveTo(0, 0); bctx.lineTo(r * 2.1, 0);
  bctx.moveTo(r * 1.55, 0); bctx.lineTo(r * 1.55, r * 0.85);
  bctx.moveTo(r * 2.1, 0); bctx.lineTo(r * 2.1, r * 1.05);
  bctx.stroke();
  bctx.restore();
}
function drawDoor(ox, oy, cell, now) {
  const d = G.door;
  const vertical = d.nx !== d.x;
  const cx = ox + ((d.x + d.nx) / 2 + 0.5) * cell, cy = oy + ((d.y + d.ny) / 2 + 0.5) * cell;
  bctx.save();
  bctx.translate(cx, cy);
  if (!vertical) bctx.rotate(Math.PI / 2);
  const w = cell * 0.2, h = cell * 0.96;
  bctx.shadowColor = '#ffc94d'; bctx.shadowBlur = 10 + Math.sin(now / 300) * 4;
  bctx.fillStyle = '#8a5a1d';
  roundRect(bctx, -w / 2, -h / 2, w, h, 4); bctx.fill();
  bctx.shadowBlur = 0;
  bctx.fillStyle = '#c98a2e';
  for (let i = -1; i <= 1; i++) bctx.fillRect(-w / 2, i * h * 0.3 - 2, w, 4);
  bctx.fillStyle = '#ffe9a8';
  bctx.beginPath(); bctx.arc(0, 0, cell * 0.09, 0, Math.PI * 2); bctx.fill();
  bctx.fillStyle = '#5c3a0d';
  bctx.beginPath(); bctx.arc(0, -cell * 0.02, cell * 0.035, 0, Math.PI * 2); bctx.fill();
  bctx.fillRect(-cell * 0.02, 0, cell * 0.04, cell * 0.07);
  bctx.restore();
}
function drawSentinel(cx, cy, cell, now, phase) {
  const r = cell * 0.34, hover = Math.sin(now / 260 + phase) * cell * 0.045;
  bctx.save();
  bctx.translate(cx, cy + hover);
  bctx.shadowColor = '#ff5d73'; bctx.shadowBlur = 16;
  const grad = bctx.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.2, 0, 0, r * 1.25);
  grad.addColorStop(0, '#ff9db0'); grad.addColorStop(0.55, '#e83a55'); grad.addColorStop(1, '#7d1226');
  bctx.fillStyle = grad;
  bctx.beginPath();
  bctx.moveTo(-r, r * 0.85);
  bctx.quadraticCurveTo(-r * 1.05, -r * 0.7, 0, -r);
  bctx.quadraticCurveTo(r * 1.05, -r * 0.7, r, r * 0.85);
  for (let i = 0; i < 4; i++) {
    const x0 = r - (i * 2 * r) / 4, x1 = r - ((i + 1) * 2 * r) / 4;
    bctx.quadraticCurveTo((x0 + x1) / 2, r * 0.45 + Math.sin(now / 180 + phase + i) * r * 0.12, x1, r * 0.85);
  }
  bctx.closePath(); bctx.fill();
  bctx.shadowBlur = 0;
  // angry eyes tracking the player
  const lookX = Math.sign(G.player.x - (cx / cell)) * r * 0.1;
  bctx.fillStyle = '#fff';
  for (const s of [-1, 1]) {
    bctx.beginPath(); bctx.ellipse(s * r * 0.38, -r * 0.22, r * 0.2, r * 0.26, 0, 0, Math.PI * 2); bctx.fill();
    bctx.fillStyle = '#2a0510';
    bctx.beginPath(); bctx.arc(s * r * 0.38 + lookX, -r * 0.18, r * 0.1, 0, Math.PI * 2); bctx.fill();
    bctx.fillStyle = '#fff';
  }
  bctx.strokeStyle = '#2a0510'; bctx.lineWidth = Math.max(2, cell * 0.05); bctx.lineCap = 'round';
  bctx.beginPath();
  bctx.moveTo(-r * 0.58, -r * 0.62); bctx.lineTo(-r * 0.18, -r * 0.42);
  bctx.moveTo(r * 0.58, -r * 0.62); bctx.lineTo(r * 0.18, -r * 0.42);
  bctx.stroke();
  bctx.restore();
}
function drawPlayer(cx, cy, cell, now) {
  const r = cell * 0.33;
  const blink = now < G.invulnUntil && Math.floor(now / 110) % 2 === 0;
  bctx.save();
  bctx.translate(cx, cy);
  if (blink) bctx.globalAlpha = 0.35;
  // lantern glow carried by the player
  const glow = bctx.createRadialGradient(0, 0, 0, 0, 0, cell * 1.5);
  glow.addColorStop(0, 'rgba(255,201,77,0.34)');
  glow.addColorStop(1, 'rgba(255,201,77,0)');
  bctx.fillStyle = glow;
  bctx.beginPath(); bctx.arc(0, 0, cell * 1.5, 0, Math.PI * 2); bctx.fill();
  // cloak body
  bctx.shadowColor = '#000'; bctx.shadowBlur = 10; bctx.shadowOffsetY = 4;
  const grad = bctx.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.2, 0, 0, r * 1.3);
  grad.addColorStop(0, '#ffe9a8'); grad.addColorStop(0.5, '#ffb03d'); grad.addColorStop(1, '#c96a12');
  bctx.fillStyle = grad;
  bctx.beginPath(); bctx.arc(0, 0, r, 0, Math.PI * 2); bctx.fill();
  bctx.shadowBlur = 0; bctx.shadowOffsetY = 0;
  // hood opening + face toward movement direction
  const fx = G.player.dir.dx * r * 0.22, fy = G.player.dir.dy * r * 0.22;
  bctx.fillStyle = '#fff4dd';
  bctx.beginPath(); bctx.arc(fx, fy - r * 0.08, r * 0.52, 0, Math.PI * 2); bctx.fill();
  bctx.fillStyle = '#33200a';
  for (const s of [-1, 1]) {
    bctx.beginPath();
    bctx.arc(fx + s * r * 0.2 + G.player.dir.dx * r * 0.08, fy - r * 0.14 + G.player.dir.dy * r * 0.08, r * 0.085, 0, Math.PI * 2);
    bctx.fill();
  }
  bctx.strokeStyle = '#33200a'; bctx.lineWidth = Math.max(1.6, cell * 0.035); bctx.lineCap = 'round';
  bctx.beginPath(); bctx.arc(fx, fy + r * 0.08, r * 0.2, 0.25, Math.PI - 0.25); bctx.stroke();
  // tiny lantern in hand
  const lx = r * 0.95, ly = r * 0.55 + Math.sin(now / 300) * r * 0.07;
  bctx.strokeStyle = '#7a4a12'; bctx.lineWidth = Math.max(1.6, cell * 0.04);
  bctx.beginPath(); bctx.moveTo(r * 0.55, r * 0.3); bctx.lineTo(lx, ly - r * 0.3); bctx.stroke();
  bctx.shadowColor = '#ffc94d'; bctx.shadowBlur = 14;
  bctx.fillStyle = '#ffdf8a';
  roundRect(bctx, lx - r * 0.24, ly - r * 0.3, r * 0.48, r * 0.6, r * 0.12); bctx.fill();
  bctx.restore();
}
function drawMinimap() {
  const W = minimap.width, cell = W / Math.max(G.cols, G.rows);
  const ox = (W - cell * G.cols) / 2, oy = (W - cell * G.rows) / 2;
  mctx.fillStyle = '#0a0e20'; mctx.fillRect(0, 0, W, W);
  for (let y = 0; y < G.rows; y++) for (let x = 0; x < G.cols; x++) {
    if (!G.explored[y * G.cols + x]) continue;
    mctx.fillStyle = (x + y) % 2 ? '#232c52' : '#1d2447';
    mctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
  }
  mctx.strokeStyle = '#5a6cb0'; mctx.lineWidth = Math.max(1, cell * 0.14); mctx.lineCap = 'round';
  mctx.beginPath();
  for (let y = 0; y < G.rows; y++) for (let x = 0; x < G.cols; x++) {
    if (!G.explored[y * G.cols + x]) continue;
    const w = G.walls[y * G.cols + x], px = ox + x * cell, py = oy + y * cell;
    if (w & 1) { mctx.moveTo(px, py); mctx.lineTo(px + cell, py); }
    if (w & 8) { mctx.moveTo(px, py); mctx.lineTo(px, py + cell); }
    if (y === G.rows - 1 && (w & 4)) { mctx.moveTo(px, py + cell); mctx.lineTo(px + cell, py + cell); }
    if (x === G.cols - 1 && (w & 2)) { mctx.moveTo(px + cell, py); mctx.lineTo(px + cell, py + cell); }
  }
  mctx.stroke();
  const dot = (x, y, color, r) => {
    mctx.fillStyle = color; mctx.shadowColor = color; mctx.shadowBlur = 7;
    mctx.beginPath(); mctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, r, 0, Math.PI * 2); mctx.fill();
    mctx.shadowBlur = 0;
  };
  if (G.explored[G.exit.y * G.cols + G.exit.x] || SHOT) dot(G.exit.x, G.exit.y, '#5df2a6', cell * 0.34);
  if (!G.key.taken && G.explored[G.key.y * G.cols + G.key.x]) dot(G.key.x, G.key.y, '#ffc94d', cell * 0.28);
  for (const gem of G.gems)
    if (!gem.taken && G.explored[gem.y * G.cols + gem.x]) dot(gem.x, gem.y, '#4de3ff', cell * 0.2);
  for (const s of G.sentinels)
    if (G.explored[s.y * G.cols + s.x]) dot(s.x, s.y, '#ff5d73', cell * 0.26);
  dot(G.player.px, G.player.py, '#ffffff', cell * 0.32);
}

// ---------- HUD & controls ----------
function syncHud() {
  $('hud-level').textContent = G.level;
  $('hud-moves').textContent = G.moves;
  $('hud-gems').textContent = G.gemsGot + '/' + G.gems.length;
  $('hud-hearts').textContent = '♥'.repeat(Math.max(0, G.hearts)) + '♡'.repeat(Math.max(0, 3 - G.hearts));
  $('hud-key').textContent = G.key.taken ? '🗝 held' : '—';
}
function buildLevelButtons() {
  const wrap = $('levels');
  wrap.innerHTML = '';
  const unlocked = SHOT ? LEVELS.length : store.get('unlocked', 1);
  for (const cfg of LEVELS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = cfg.n;
    const stars = store.get('stars-' + cfg.n, 0);
    b.title = 'Level ' + cfg.n + ' · ' + cfg.cols + '×' + cfg.rows + ' · ' + ALGOS[cfg.algo] +
      (stars ? ' · ' + '★'.repeat(stars) : '');
    if (cfg.n === G.level) b.className = 'current';
    else if (stars) b.className = 'done';
    if (cfg.n > unlocked) { b.className = 'locked'; b.disabled = true; }
    b.addEventListener('click', () => setupLevel(cfg.n, G.seed));
    wrap.appendChild(b);
  }
}
function randomSeed() {
  const words = ['ember', 'lantern', 'willow', 'quartz', 'harbor', 'velvet', 'cinder', 'meadow', 'onyx', 'birch'];
  return words[Math.floor(Math.random() * words.length)] + '-' + Math.floor(10 + Math.random() * 90);
}
$('btn-restart').addEventListener('click', () => setupLevel(G.level, G.seed));
$('btn-new').addEventListener('click', () => setupLevel(G.level, randomSeed()));
$('btn-pause').addEventListener('click', togglePause);
$('btn-fog').addEventListener('click', e => {
  G.fog = !G.fog;
  e.currentTarget.textContent = '🏮 Lantern fog: ' + (G.fog ? 'on' : 'off');
  e.currentTarget.setAttribute('aria-pressed', String(G.fog));
});
$('btn-sound').addEventListener('click', e => {
  G.sound = !G.sound;
  e.currentTarget.textContent = '🔊 Sound: ' + (G.sound ? 'on' : 'off');
  e.currentTarget.setAttribute('aria-pressed', String(G.sound));
});
$('btn-seed').addEventListener('click', () => {
  const v = $('seed-input').value.trim();
  if (v) setupLevel(G.level, v);
});
$('seed-input').addEventListener('keydown', e => { if (e.key === 'Enter') $('btn-seed').click(); });
$('ov-primary').addEventListener('click', () => {
  if (G.hearts > 0 && G.finished && G.level < LEVELS.length &&
      G.player.x === G.exit.x && G.player.y === G.exit.y) setupLevel(G.level + 1, G.seed);
  else setupLevel(G.level, G.seed);
});
$('ov-secondary').addEventListener('click', () => setupLevel(G.level, G.seed));
function togglePause() {
  if (G.finished) return;
  G.paused = !G.paused;
  $('btn-pause').textContent = G.paused ? '▶ Resume' : '❚❚ Pause';
  if (G.paused) { if (G.running) G.elapsed = performance.now() - G.startedAt; toast('Paused — press P or Resume to continue.'); }
  else if (G.running) G.startedAt = performance.now() - G.elapsed;
}

// keyboard: arrows / WASD, held keys keep walking
const KEY_DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};
addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.code === 'KeyP' || e.code === 'Escape') { togglePause(); return; }
  if (e.code === 'KeyR') { setupLevel(G.level, G.seed); return; }
  const d = KEY_DIRS[e.code];
  if (!d) return;
  e.preventDefault();
  if (!G.held.some(h => h[0] === d[0] && h[1] === d[1])) G.held.push(d);
  tryStep(d[0], d[1]);
});
addEventListener('keyup', e => {
  const d = KEY_DIRS[e.code];
  if (d) G.held = G.held.filter(h => !(h[0] === d[0] && h[1] === d[1]));
});
// touch swipe on the board + on-screen pad
let touchStart = null;
board.addEventListener('touchstart', e => {
  const t = e.changedTouches[0];
  touchStart = { x: t.clientX, y: t.clientY };
}, { passive: true });
board.addEventListener('touchmove', e => {
  if (!touchStart) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - touchStart.x, dy = t.clientY - touchStart.y;
  if (Math.hypot(dx, dy) < 26) return;
  if (Math.abs(dx) > Math.abs(dy)) tryStep(Math.sign(dx), 0);
  else tryStep(0, Math.sign(dy));
  touchStart = { x: t.clientX, y: t.clientY };
  e.preventDefault();
}, { passive: false });
for (const btn of document.querySelectorAll('#dpad button')) {
  const [dx, dy] = btn.dataset.dir.split(',').map(Number);
  btn.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (!G.held.some(h => h[0] === dx && h[1] === dy)) G.held.push([dx, dy]);
    tryStep(dx, dy);
  });
  const release = () => { G.held = G.held.filter(h => !(h[0] === dx && h[1] === dy)); };
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointerleave', release);
  btn.addEventListener('pointercancel', release);
}

// ---------- main loop ----------
let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(50, now - lastFrame);
  lastFrame = now;
  if (G.running && !G.paused && !G.finished) G.elapsed = now - G.startedAt;
  $('hud-time').textContent = fmtTime(G.elapsed);
  // smooth cell-to-cell movement
  const speed = dt / 115;
  for (const actor of [G.player, ...G.sentinels]) {
    if (actor.t < 1) {
      actor.t = Math.min(1, actor.t + speed);
      const ease = actor.t * actor.t * (3 - 2 * actor.t);
      actor.px = actor.fromX + (actor.x - actor.fromX) * ease;
      actor.py = actor.fromY + (actor.y - actor.fromY) * ease;
    } else { actor.px = actor.x; actor.py = actor.y; }
  }
  if (G.player.t >= 1 && G.held.length && !G.finished && !G.paused) {
    const d = G.held[G.held.length - 1];
    tryStep(d[0], d[1]);
  }
  stepSentinels(now);
  for (const p of G.particles) {
    p.x += p.vx * dt / 320; p.y += p.vy * dt / 320; p.vy += dt / 900; p.life -= dt / 750;
  }
  G.particles = G.particles.filter(p => p.life > 0);
  drawBoard(now);
  drawMinimap();
  requestAnimationFrame(frame);
}

// ---------- deterministic screenshot scenes (?shot=play|fog|win) ----------
function stageShot(kind) {
  // Walk the solution partway so the scene shows real mid-run state:
  // trail, explored map, gems, timer and move counter all populated.
  const start = { x: 0, y: G.rows - 1 };
  const { parent } = bfs(G.cols, G.rows, G.walls, start.x, start.y, null);
  const solution = pathTo(parent, G.cols, G.exit.x, G.exit.y);
  const frac = kind === 'win' ? 1 : kind === 'fog' ? 0.42 : 0.55;
  const upto = Math.max(2, Math.floor(solution.length * frac));
  G.key.taken = kind !== 'play';
  if (G.door && kind === 'win') G.door.open = true;
  for (let i = 1; i < upto; i++) {
    const c = solution[i];
    G.trail.push({ x: c.x, y: c.y });
    markExplored(c.x, c.y, 3);
    for (const gem of G.gems) if (!gem.taken && gem.x === c.x && gem.y === c.y) { gem.taken = true; G.gemsGot++; }
  }
  const here = solution[Math.min(upto, solution.length - 1)];
  const prev = solution[Math.max(0, Math.min(upto, solution.length - 1) - 1)];
  G.player.x = G.player.px = G.player.fromX = here.x;
  G.player.y = G.player.py = G.player.fromY = here.y;
  G.player.dir = { dx: Math.sign(here.x - prev.x) || 1, dy: Math.sign(here.y - prev.y) };
  G.moves = upto - 1 + Math.floor(upto * 0.18);
  G.elapsed = G.moves * 620 + 4200;
  G.running = true; G.startedAt = performance.now() - G.elapsed;
  G.fog = kind === 'fog';
  $('btn-fog').textContent = '🏮 Lantern fog: ' + (G.fog ? 'on' : 'off');
  // park sentinels visibly near the action
  const spots = [0.3, 0.68, 0.85];
  G.sentinels.forEach((s, i) => {
    const c = solution[Math.floor(solution.length * (spots[i] || 0.5))];
    s.x = s.px = s.fromX = c.x; s.y = s.py = s.fromY = c.y; s.t = 1; s.nextAt = Infinity;
    markExplored(c.x, c.y, 2);
  });
  if (kind === 'win') {
    G.gemsGot = Math.max(G.gemsGot, G.gems.length - 1);
    finishLevel(true);
  }
  syncHud();
}

// ---------- init ----------
(function init() {
  const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
  const level = Math.min(LEVELS.length, Math.max(1,
    Number(params.get('level') || hash.get('level') || 1) || 1));
  const seed = params.get('seed') || hash.get('seed') || 'ember-1';
  setupLevel(level, seed);
  if (SHOT) stageShot(SHOT === 'start' ? 'play' : SHOT);
  requestAnimationFrame(frame);
})();
