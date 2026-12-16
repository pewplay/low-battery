/* Low Battery — PewPlay original. Slide the plug, mind your own cable.
   Zero-bar HUD on a warm evening desk: mode top-left, big battery /
   moves / score top-centre, red fullscreen + pause/sound top-right
   (also in the menu), spare-piece tray and Undo/Hint/Restart/Levels
   in a dock under the board. Touch is direct: swipe or tap in line
   with the plug, tap dashed mounts for spare pieces. Single player,
   so no online mode and no ping. */
(function () {
  'use strict';

  var DIRS = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] };
  var DIR_NAME = { U: 'up', D: 'down', L: 'left', R: 'right' };
  var ARROW_CH = { '^': 'U', 'v': 'D', '<': 'L', '>': 'R' };

  var LEVELS = [
    { name: 'Desk Drawer', par: 3, tray: {}, tip: 'Slide the plug: it stops only when something blocks it.',
      rows: ['.......', '.P..#..', '....#..', '.....S.', '......#'] },
    { name: 'Sofa Gap', par: 4, tray: {}, tip: 'Walls are brakes. Plan where each slide will stop.',
      rows: ['.........', '.P....##.', '.....#S..', '....###..', '........#'] },
    { name: 'First Bend', par: 3, tray: {}, tip: 'Chevron tiles turn the plug as it passes.',
      rows: ['......v..', '.#.......', '.#...#S#.', '.#.......', '.P.......'] },
    { name: 'Spare Block', par: 3, tray: { block: 1 }, tip: 'Place the spare block on the dashed mount to brake the plug.',
      rows: ['.........', '.P....#..', '.....#S#.', '....##...', '.......o.'] },
    { name: 'Spare Arrow', par: 3, tray: { arrow: 1 }, tip: 'Place the spare arrow on the mount, pointing at the socket.',
      rows: ['.........', '.P#...#..', '.#S#..#..', '.#.......', '..o......'] },
    { name: 'Crate Expectations', par: 3, tray: {}, tip: 'A crate brakes the plug once, then breaks.',
      rows: ['..........', '.P...##...', '......C...', '.#........', '....#S#...'] },
    { name: 'Faulty Outlet', par: 5, tray: {}, tip: 'Never touch the crossed faulty outlet: it shorts the plug.',
      rows: ['..........', '.P....#...', '.....#S#..', '.#.....#..', '..X.#..#..'] },
    { name: 'Recycle Bin', par: 4, tray: {}, tip: 'Your cable blocks you. The recycler pad clears it away.',
      rows: ['.......#..', '....#..R..', '.P......#.', '....#S#...', '...#.##...', '....#.....'] },
    { name: 'Breaker Switch', par: 3, tray: {}, tip: 'Slide over the bolt switch to open the gates.',
      rows: ['..........', '.P...G#S#.', '..#..G....', '..W..G..#.', '.#...G....'] },
    { name: 'Tangle', par: 5, tray: { arrow: 1 }, tip: 'Crate brake, then a placed arrow. Mind the faulty outlet.',
      rows: ['###########', '#P.....C###', '######.####', '####...#S##', '####.###.##', '####....oX#', '###########'] },
    { name: 'Under the Rug', par: 11, tray: { block: 1 }, tip: 'Switch, recycler, spare block — then untangle your way back.',
      rows: ['###########', '#P....G...#', '#####..##S#', '###W..#####', '###.#######', '###..Ro.###', '###########'] },
    { name: 'Full Charge', par: 8, tray: { arrow: 1, block: 1 }, tip: 'Everything at once. The last room before full charge.',
      rows: ['############', '#P......C..#', '#######.##G#', '#####W.o.#S#', '#####.##.###', '#####..R.oX#', '############'] }
  ];

  var MODES = {
    gentle:  { label: 'Gentle',  slack: 4, undos: Infinity, hints: Infinity, mult: 1 },
    classic: { label: 'Classic', slack: 2, undos: 5,        hints: 3,        mult: 1 },
    surge:   { label: 'Surge',   slack: 1, undos: 2,        hints: 1,        mult: 1.5 }
  };

  function $(id) { return document.getElementById(id); }
  function store(k, v) {
    try {
      if (v === undefined) return localStorage.getItem('low-battery:' + k);
      localStorage.setItem('low-battery:' + k, v);
    } catch (e) { return null; }
  }
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- audio ----------
  var AC = null, muted = store('muted') === '1';
  function tone(f, dur, type, gain, slideTo, delay) {
    if (muted) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === 'suspended') AC.resume();
      var t = AC.currentTime + (delay || 0);
      var o = AC.createOscillator(), g = AC.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
      g.gain.setValueAtTime(gain || 0.08, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(AC.destination);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* no audio */ }
  }
  var sfx = {
    slide: function () { tone(300, 0.16, 'sine', 0.045, 520); },
    stop: function () { tone(150, 0.09, 'triangle', 0.09, 90); },
    invalid: function () { tone(130, 0.12, 'square', 0.04, 90); },
    crate: function () { tone(220, 0.1, 'square', 0.07, 60); tone(90, 0.14, 'triangle', 0.09, 50, 0.02); },
    recycler: function () { tone(400, 0.28, 'sine', 0.07, 980); },
    switchOn: function () { tone(660, 0.09, 'square', 0.05); tone(990, 0.14, 'square', 0.05, null, 0.09); },
    place: function () { tone(520, 0.07, 'triangle', 0.07, 700); },
    remove: function () { tone(700, 0.07, 'triangle', 0.06, 420); },
    win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.09, null, i * 0.11); }); },
    fail: function () { tone(220, 0.4, 'sawtooth', 0.08, 55); }
  };

  // ---------- level parsing ----------
  function parseLevel(def) {
    var L = { name: def.name, par: def.par, tray: def.tray || {}, tip: def.tip,
      W: def.rows[0].length, H: def.rows.length,
      walls: {}, crates: {}, gates: {}, mounts: [], arrows: {}, faulty: {},
      recyclers: {}, switches: {}, start: null, socket: null };
    def.rows.forEach(function (row, y) {
      row.split('').forEach(function (ch, x) {
        var k = x + ',' + y;
        if (ch === '#') L.walls[k] = 1;
        else if (ch === 'C') L.crates[k] = 1;
        else if (ch === 'G') L.gates[k] = 1;
        else if (ch === 'o') L.mounts.push([x, y]);
        else if (ARROW_CH[ch]) L.arrows[k] = ARROW_CH[ch];
        else if (ch === 'X') L.faulty[k] = 1;
        else if (ch === 'R') L.recyclers[k] = 1;
        else if (ch === 'W') L.switches[k] = 1;
        else if (ch === 'P') L.start = [x, y];
        else if (ch === 'S') L.socket = [x, y];
      });
    });
    return L;
  }

  function freshState(L) {
    return { x: L.start[0], y: L.start[1], cable: [L.start[0] + ',' + L.start[1]],
      broken: {}, gatesOpen: false, placed: {}, facing: 'R' };
  }
  function cloneState(st) {
    var placed = {};
    Object.keys(st.placed).forEach(function (k) { placed[k] = { kind: st.placed[k].kind, dir: st.placed[k].dir }; });
    var broken = {};
    Object.keys(st.broken).forEach(function (k) { broken[k] = 1; });
    return { x: st.x, y: st.y, cable: st.cable.slice(), broken: broken,
      gatesOpen: st.gatesOpen, placed: placed, facing: st.facing };
  }

  // Pure slide: returns {kind, path:[[x,y]...entered], events:[{t,x,y}], state}
  function computeSlide(L, st0, dir) {
    var st = cloneState(st0);
    var cableSet = {};
    st.cable.forEach(function (k) { cableSet[k] = 1; });
    var path = [], events = [], moved = false, broke = false, d = dir;
    while (true) {
      var nx = st.x + DIRS[d][0], ny = st.y + DIRS[d][1], k = nx + ',' + ny;
      if (nx < 0 || ny < 0 || nx >= L.W || ny >= L.H) break;
      if (L.walls[k]) break;
      if (L.gates[k] && !st.gatesOpen) break;
      if (cableSet[k]) break;
      if (st.placed[k] && st.placed[k].kind === 'block') break;
      if (L.crates[k] && !st.broken[k]) {
        st.broken[k] = 1; broke = true;
        events.push({ t: 'crate', x: nx, y: ny });
        break;
      }
      st.x = nx; st.y = ny; st.facing = d; moved = true;
      st.cable.push(k); cableSet[k] = 1;
      path.push([nx, ny]);
      if (nx === L.socket[0] && ny === L.socket[1])
        return { kind: 'win', path: path, events: events, state: st };
      if (L.faulty[k]) {
        events.push({ t: 'faulty', x: nx, y: ny });
        return { kind: 'fail', path: path, events: events, state: st };
      }
      if (L.recyclers[k]) {
        st.cable = [k]; cableSet = {}; cableSet[k] = 1;
        events.push({ t: 'recycler', x: nx, y: ny });
      }
      if (L.switches[k] && !st.gatesOpen) {
        st.gatesOpen = true;
        events.push({ t: 'switch', x: nx, y: ny });
      }
      var nd = null;
      if (st.placed[k] && st.placed[k].kind === 'arrow') nd = st.placed[k].dir;
      else if (L.arrows[k]) nd = L.arrows[k];
      if (nd && nd !== d) { events.push({ t: 'arrow', x: nx, y: ny }); d = nd; }
      else if (nd) d = nd;
    }
    if (!moved && !broke) return { kind: 'noop', path: [], events: [], state: st0 };
    return { kind: 'ok', path: path, events: events, state: st };
  }

  // ---------- BFS solver (hints + par check) ----------
  function placements(L, st) {
    var cableSet = {};
    st.cable.forEach(function (k) { cableSet[k] = 1; });
    var fixed = {}, usedA = 0, usedB = 0;
    Object.keys(st.placed).forEach(function (k) {
      if (cableSet[k]) { fixed[k] = st.placed[k]; if (st.placed[k].kind === 'arrow') usedA++; else usedB++; }
    });
    var free = L.mounts.filter(function (m) { return !cableSet[m[0] + ',' + m[1]]; });
    var out = [];
    (function rec(i, chosen, na, nb) {
      if (i === free.length) {
        var p = {};
        Object.keys(fixed).forEach(function (k) { p[k] = fixed[k]; });
        chosen.forEach(function (c) { p[c[0]] = c[1]; });
        out.push(p); return;
      }
      var k = free[i][0] + ',' + free[i][1];
      rec(i + 1, chosen, na, nb);
      if (nb + usedB < (L.tray.block || 0)) rec(i + 1, chosen.concat([[k, { kind: 'block', dir: '' }]]), na, nb + 1);
      if (na + usedA < (L.tray.arrow || 0))
        ['U', 'D', 'L', 'R'].forEach(function (d) { rec(i + 1, chosen.concat([[k, { kind: 'arrow', dir: d }]]), na + 1, nb); });
    })(0, [], 0, 0);
    return out;
  }
  function stateKey(st) {
    var cable = st.cable.slice().sort().join(';');
    var broken = Object.keys(st.broken).sort().join(';');
    var placed = Object.keys(st.placed).sort().map(function (k) {
      return k + st.placed[k].kind[0] + st.placed[k].dir;
    }).join(';');
    return st.x + ',' + st.y + '|' + cable + '|' + broken + '|' + (st.gatesOpen ? 1 : 0) + '|' + placed;
  }
  function solve(L, st0, cap, maxDepth) {
    cap = cap || 300000;
    var start = cloneState(st0);
    var seen = {}, queue = [start], depths = [0], qHead = 0, seenCount = 1;
    seen[stateKey(start)] = null;
    var parent = {};
    while (qHead < queue.length) {
      if (seenCount > cap) return null;
      var st = queue[qHead], depth = depths[qHead]; qHead++;
      if (maxDepth && depth >= maxDepth) continue;
      var configs = placements(L, st);
      for (var ci = 0; ci < configs.length; ci++) {
        var st2 = cloneState(st); st2.placed = configs[ci];
        for (var di = 0; di < 4; di++) {
          var d = 'UDLR'[di];
          var r = computeSlide(L, st2, d);
          if (r.kind === 'win') {
            var path = [{ placed: configs[ci], dir: d }], cur = st;
            while (seen[stateKey(cur)]) {
              path.push(parent[stateKey(cur)]);
              cur = seen[stateKey(cur)];
            }
            return path.reverse();
          }
          if (r.kind === 'ok' && !seen[stateKey(r.state)]) {
            seenCount++;
            seen[stateKey(r.state)] = st;
            parent[stateKey(r.state)] = { placed: configs[ci], dir: d };
            queue.push(r.state); depths.push(depth + 1);
          }
        }
      }
    }
    return null;
  }


  // ---------- endless generated rooms (solver-verified) ----------
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function generateEndlessDef(room, seed) {
    var lo = Math.min(3 + Math.floor((room - 1) / 2), 7), hi = lo + 4;
    for (var attempt = 0; attempt < 400; attempt++) {
      var rng = mulberry32((seed + attempt * 2654435761) | 0);
      var W = Math.min(11, 8 + Math.floor((room - 1) / 3));
      var H = Math.min(7, 5 + Math.floor((room - 1) / 4));
      var density = Math.min(0.34, 0.16 + room * 0.01);
      var grid = [], x, y;
      for (y = 0; y < H; y++) {
        var row = [];
        for (x = 0; x < W; x++)
          row.push(x === 0 || y === 0 || x === W - 1 || y === H - 1 || rng() < density ? '#' : '.');
        grid.push(row);
      }
      var start = [1, 1 + Math.floor(rng() * (H - 2))];
      var socket = [W - 2, 1 + Math.floor(rng() * (H - 2))];
      grid[start[1]][start[0]] = 'P';
      grid[socket[1]][socket[0]] = 'S';
      if (grid[socket[1]][socket[0] - 1] === '#') grid[socket[1]][socket[0] - 1] = '.';
      if (grid[start[1]][start[0] + 1] === '#') grid[start[1]][start[0] + 1] = '.';
      var gx = room >= 7 ? Math.floor(W / 2) : -1;
      if (gx > 0) {
        var gateY = 1 + Math.floor(rng() * (H - 2));
        for (y = 1; y < H - 1; y++) grid[y][gx] = y === gateY ? 'G' : '#';
      }
      function freeCell(maxX) {
        for (var i = 0; i < 60; i++) {
          var fx = 1 + Math.floor(rng() * (W - 2)), fy = 1 + Math.floor(rng() * (H - 2));
          if (maxX !== undefined && fx >= maxX) continue;
          if (fx === gx) continue;
          if (grid[fy][fx] === '.') return [fx, fy];
        }
        return null;
      }
      function put(ch, maxX) { var c = freeCell(maxX); if (c) grid[c[1]][c[0]] = ch; return !!c; }
      var tray = {};
      if (room >= 2) { var nch = room >= 9 ? 2 : 1; for (var ci = 0; ci < nch; ci++) put('^v<>'[Math.floor(rng() * 4)]); }
      if (room >= 3) {
        if (put('o')) { if (rng() < 0.5) tray.block = 1; else tray.arrow = 1; }
        if (room >= 8 && put('o')) { tray.block = 1; tray.arrow = 1; }
      }
      if (room >= 4) { put('C'); if (room >= 10) put('C'); }
      if (room >= 5) { put('X'); if (room >= 11) put('X'); }
      if (room >= 6) put('R');
      if (gx > 0) put('W', gx);
      var def = { name: 'Endless room ' + room, par: 0, tray: tray, generated: true,
        tip: 'A fresh generated room. Par is solver-checked; the rooms never run out.',
        rows: grid.map(function (r) { return r.join(''); }) };
      var Lv = parseLevel(def);
      var sol = solve(Lv, freshState(Lv), 20000, hi);
      if (sol && sol.length >= lo && sol.length <= hi) { def.par = sol.length; return def; }
    }
    // safety net (never expected): reuse a campaign room, still endless progression
    var fb = LEVELS[(room - 1) % LEVELS.length];
    return { name: 'Endless room ' + room, par: fb.par, tray: fb.tray, generated: false,
      tip: fb.tip, rows: fb.rows };
  }

  // ---------- game state ----------
  var canvas = $('game'), ctx = canvas.getContext('2d');
  var mode = MODES[store('mode')] ? store('mode') : 'classic';
  var unlocked = Math.max(1, Math.min(13, parseInt(store('unlocked') || '1', 10) || 1));
  var score = parseInt(store('score') || '0', 10) || 0;
  var best = {};
  try { best = JSON.parse(store('best') || '{}') || {}; } catch (e) { best = {}; }

  var levelIdx = 0, L = null, st = null, moves = 0, budget = 0;
  var endless = false, endlessRoom = 0, endlessSeed = 0, endlessDef = null, endlessScore = 0;
  var endlessBest = { score: 0, rooms: 0 };
  try { var eb = JSON.parse(store('endlessBest') || 'null'); if (eb) endlessBest = eb; } catch (e) { /* fresh */ }
  function saveEndlessBest() { store('endlessBest', JSON.stringify(endlessBest)); }
  function endlessBattery(room) { return Math.min(100, 4 + (room - 1) * 8); }
  function roomsLabel(n) { return n + (n === 1 ? ' room' : ' rooms'); }
  var undosLeft = 0, hintsLeft = 0, history = [], playing = false, animating = false;
  var selectedPiece = null, arrowDir = 'U', hintMark = null, flash = {};
  var plugPx = null; // animated pixel position {x,y} in cell units

  function batteryFor(idx) { return 4 + idx * 8; }
  function save() {
    store('mode', mode); store('unlocked', String(unlocked));
    store('score', String(score)); store('best', JSON.stringify(best));
    store('muted', muted ? '1' : '0');
  }
  function log(msg) { $('log').textContent = msg; }
  function banner(msg) {
    var b = $('banner'); b.textContent = msg; b.classList.add('show');
    setTimeout(function () { b.classList.remove('show'); }, reduced ? 500 : 1100);
  }

  function trayRemaining(kind) {
    var used = 0;
    Object.keys(st.placed).forEach(function (k) { if (st.placed[k].kind === kind) used++; });
    return (L.tray[kind] || 0) - used;
  }

  function updateHud() {
    $('hud-mode-name').textContent = MODES[mode].label + (endless ? ' · Endless ∞' : '');
    $('stat-level').textContent = endless ? 'Room ' + endlessRoom + ' · par ' + L.par
      : 'Level ' + (levelIdx + 1) + ' / 12 · ' + L.name;
    var pct = endless ? endlessBattery(endlessRoom) : batteryFor(levelIdx);
    $('stat-battery').textContent = pct + '%';
    var fill = $('battery-fill');
    fill.style.width = pct + '%';
    fill.style.background = pct < 25 ? '#e2483a' : pct < 60 ? '#e8a13c' : '#0e9b84';
    $('stat-moves').textContent = String(Math.max(0, budget - moves));
    $('stat-score').textContent = String(endless ? endlessScore : score);
    $('tray-none').textContent = endless ? 'none in this room' : 'none on this level';
    var hasBlock = (L.tray.block || 0) > 0, hasArrow = (L.tray.arrow || 0) > 0;
    $('tray-block').classList.toggle('hidden', !hasBlock);
    $('tray-arrow').classList.toggle('hidden', !hasArrow);
    $('tray-none').classList.toggle('hidden', hasBlock || hasArrow);
    $('arrow-dir').classList.toggle('hidden', !(hasArrow && selectedPiece === 'arrow'));
    if (hasBlock) {
      $('tray-block-n').textContent = '× ' + trayRemaining('block');
      $('tray-block').disabled = trayRemaining('block') <= 0 && selectedPiece !== 'block';
      $('tray-block').setAttribute('aria-pressed', selectedPiece === 'block' ? 'true' : 'false');
    }
    if (hasArrow) {
      $('tray-arrow-n').textContent = '× ' + trayRemaining('arrow');
      $('tray-arrow').disabled = trayRemaining('arrow') <= 0 && selectedPiece !== 'arrow';
      $('tray-arrow').setAttribute('aria-pressed', selectedPiece === 'arrow' ? 'true' : 'false');
    }
    Array.prototype.forEach.call($('arrow-dir').querySelectorAll('button'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-dir') === arrowDir ? 'true' : 'false');
    });
    $('btn-undo').style.opacity = history.length && undosLeft > 0 ? '1' : '0.45';
    $('btn-hint').style.opacity = hintsLeft > 0 ? '1' : '0.45';
    $('btn-sound').setAttribute('aria-pressed', muted ? 'false' : 'true');
    $('btn-sound').setAttribute('aria-label', muted ? 'Sound off' : 'Sound on');
  }

  // ---------- rendering ----------
  function palette() {
    var light = document.documentElement.getAttribute('data-theme') !== 'dark';
    return light ? {
      floorA: '#f7ead2', floorB: '#efdcba', wall: '#8a5a33', wallTop: '#a97c50',
      cable: '#0e9b84', cableEdge: '#08755f', plug: '#0e9b84', plugFace: '#ffffff',
      socket: '#e8a13c', socketSlot: '#6b4208', crate: '#c98f52', crateLine: '#7a4a22',
      gate: '#9a8468', faulty: '#e2483a', recycler: '#0e9b84', switchPad: '#d98a1f',
      mount: '#8a6a44', arrowTile: '#e06a2c', placed: '#0e9b84', blockPiece: '#8a6a44',
      hint: '#d98a1f', grid: 'rgba(122,74,34,.22)'
    } : {
      floorA: '#1d4542', floorB: '#173c3a', wall: '#6b4a2f', wallTop: '#8a6238',
      cable: '#2fd3b4', cableEdge: '#0e8a73', plug: '#14b598', plugFace: '#123332',
      socket: '#f0b04a', socketSlot: '#5c3a05', crate: '#b57c40', crateLine: '#5d3f22',
      gate: '#b8a888', faulty: '#ff7a6b', recycler: '#2fd3b4', switchPad: '#e8a13c',
      mount: '#c9b48c', arrowTile: '#f08a4c', placed: '#14b598', blockPiece: '#a98a5f',
      hint: '#ffd166', grid: 'rgba(247,234,210,.16)'
    };
  }
  var CELL = 80;
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function chevron(cx, cy, dir, s, color, width) {
    var v = DIRS[dir], px = -v[1], py = v[0];
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - v[0] * s * 0.4 + px * s * 0.55, cy - v[1] * s * 0.4 + py * s * 0.55);
    ctx.lineTo(cx + v[0] * s * 0.55, cy + v[1] * s * 0.55);
    ctx.lineTo(cx - v[0] * s * 0.4 - px * s * 0.55, cy - v[1] * s * 0.4 - py * s * 0.55);
    ctx.stroke();
  }
  function draw() {
    if (!L) return;
    var P = palette();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    var x, y, k, cx, cy;
    for (y = 0; y < L.H; y++) for (x = 0; x < L.W; x++) {
      ctx.fillStyle = (x + y) % 2 ? P.floorA : P.floorB;
      ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
    }
    ctx.strokeStyle = P.grid; ctx.lineWidth = 1;
    for (x = 1; x < L.W; x++) { ctx.beginPath(); ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, L.H * CELL); ctx.stroke(); }
    for (y = 1; y < L.H; y++) { ctx.beginPath(); ctx.moveTo(0, y * CELL); ctx.lineTo(L.W * CELL, y * CELL); ctx.stroke(); }

    // mounts
    L.mounts.forEach(function (m) {
      cx = m[0] * CELL + CELL / 2; cy = m[1] * CELL + CELL / 2;
      ctx.strokeStyle = P.mount; ctx.lineWidth = 3; ctx.setLineDash([7, 6]);
      ctx.beginPath(); ctx.arc(cx, cy, CELL * 0.34, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = P.mount;
      ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
    });
    // arrow tiles
    Object.keys(L.arrows).forEach(function (kk) {
      var p = kk.split(','); cx = +p[0] * CELL + CELL / 2; cy = +p[1] * CELL + CELL / 2;
      chevron(cx - DIRS[L.arrows[kk]][0] * 9, cy - DIRS[L.arrows[kk]][1] * 9, L.arrows[kk], 26, P.arrowTile, 9);
      chevron(cx + DIRS[L.arrows[kk]][0] * 13, cy + DIRS[L.arrows[kk]][1] * 13, L.arrows[kk], 26, P.arrowTile, 9);
    });
    // recycler / switch / faulty pads
    Object.keys(L.recyclers).forEach(function (kk) {
      var p = kk.split(','); cx = +p[0] * CELL + CELL / 2; cy = +p[1] * CELL + CELL / 2;
      ctx.strokeStyle = P.recycler; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx, cy, 20, -0.4, Math.PI * 1.45); ctx.stroke();
      var a = Math.PI * 1.45, hx = cx + Math.cos(a) * 20, hy = cy + Math.sin(a) * 20;
      ctx.fillStyle = P.recycler;
      ctx.beginPath(); ctx.moveTo(hx + 12, hy + 2); ctx.lineTo(hx - 8, hy - 8); ctx.lineTo(hx - 4, hy + 12); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
    });
    Object.keys(L.switches).forEach(function (kk) {
      var p = kk.split(','); cx = +p[0] * CELL + CELL / 2; cy = +p[1] * CELL + CELL / 2;
      ctx.fillStyle = P.switchPad;
      rr(cx - 26, cy - 26, 52, 52, 12); ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(cx + 6, cy - 20); ctx.lineTo(cx - 10, cy + 4); ctx.lineTo(cx - 1, cy + 4);
      ctx.lineTo(cx - 6, cy + 20); ctx.lineTo(cx + 11, cy - 5); ctx.lineTo(cx + 1, cy - 5);
      ctx.closePath(); ctx.fill();
    });
    Object.keys(L.faulty).forEach(function (kk) {
      var p = kk.split(','); cx = +p[0] * CELL + CELL / 2; cy = +p[1] * CELL + CELL / 2;
      ctx.strokeStyle = P.faulty; ctx.lineWidth = 3; ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.arc(cx, cy, 27, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 14, cy - 14); ctx.lineTo(cx + 14, cy + 14);
      ctx.moveTo(cx + 14, cy - 14); ctx.lineTo(cx - 14, cy + 14);
      ctx.stroke();
    });
    // socket
    cx = L.socket[0] * CELL + CELL / 2; cy = L.socket[1] * CELL + CELL / 2;
    ctx.strokeStyle = P.cable; ctx.lineWidth = 4; ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = P.socket; rr(cx - 24, cy - 24, 48, 48, 12); ctx.fill();
    ctx.fillStyle = P.socketSlot;
    rr(cx - 13, cy - 11, 8, 22, 4); ctx.fill();
    rr(cx + 5, cy - 11, 8, 22, 4); ctx.fill();
    // gates
    Object.keys(L.gates).forEach(function (kk) {
      var p = kk.split(','); x = +p[0] * CELL; y = +p[1] * CELL;
      ctx.globalAlpha = st.gatesOpen ? 0.25 : 1;
      ctx.fillStyle = P.gate;
      [-22, -8, 6, 20].forEach(function (off) { rr(x + CELL / 2 + off - 4, y + 7, 8, CELL - 14, 4); ctx.fill(); });
      rr(x + 6, y + CELL / 2 - 5, CELL - 12, 10, 5); ctx.fill();
      ctx.globalAlpha = 1;
    });
    // crates
    Object.keys(L.crates).forEach(function (kk) {
      if (st.broken[kk]) return;
      var p = kk.split(','); x = +p[0] * CELL; y = +p[1] * CELL;
      ctx.fillStyle = P.crate; rr(x + 7, y + 7, CELL - 14, CELL - 14, 9); ctx.fill();
      ctx.strokeStyle = P.crateLine; ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x + 12, y + CELL - 12); ctx.lineTo(x + CELL - 12, y + 12);
      ctx.moveTo(x + 12, y + 34); ctx.lineTo(x + 34, y + 12);
      ctx.moveTo(x + CELL - 34, y + CELL - 12); ctx.lineTo(x + CELL - 12, y + CELL - 34);
      ctx.stroke();
      rr(x + 7, y + 7, CELL - 14, CELL - 14, 9); ctx.stroke();
    });
    // walls
    Object.keys(L.walls).forEach(function (kk) {
      var p = kk.split(','); x = +p[0] * CELL; y = +p[1] * CELL;
      ctx.fillStyle = P.wall; rr(x + 3, y + 3, CELL - 6, CELL - 6, 10); ctx.fill();
      ctx.fillStyle = P.wallTop; rr(x + 3, y + 3, CELL - 6, 16, 8); ctx.fill();
    });
    // placed pieces
    Object.keys(st.placed).forEach(function (kk) {
      var p = kk.split(','); cx = +p[0] * CELL + CELL / 2; cy = +p[1] * CELL + CELL / 2;
      var piece = st.placed[kk];
      if (piece.kind === 'block') {
        ctx.fillStyle = P.blockPiece; rr(cx - 27, cy - 27, 54, 54, 10); ctx.fill();
        ctx.strokeStyle = P.floorA; ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(cx - 9, cy - 27); ctx.lineTo(cx - 9, cy + 27);
        ctx.moveTo(cx + 9, cy - 27); ctx.lineTo(cx + 9, cy + 27);
        ctx.moveTo(cx - 27, cy - 9); ctx.lineTo(cx + 27, cy - 9);
        ctx.moveTo(cx - 27, cy + 9); ctx.lineTo(cx + 27, cy + 9);
        ctx.stroke();
      } else {
        ctx.fillStyle = P.placed;
        ctx.beginPath(); ctx.arc(cx, cy, 29, 0, Math.PI * 2); ctx.fill();
        chevron(cx, cy, piece.dir, 30, '#ffffff', 11);
      }
    });
    // cable
    if (st.cable.length > 1) {
      var pts = st.cable.map(function (kk) {
        var p = kk.split(','); return [+p[0] * CELL + CELL / 2, +p[1] * CELL + CELL / 2];
      });
      if (plugPx) pts.push([plugPx.x * CELL + CELL / 2, plugPx.y * CELL + CELL / 2]);
      [['#00000055', 17], [P.cableEdge, 14], [P.cable, 9]].forEach(function (layer) {
        ctx.strokeStyle = layer[0]; ctx.lineWidth = layer[1];
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();
      });
    }
    // hint mark
    if (hintMark) {
      if (hintMark.type === 'slide') {
        var v = DIRS[hintMark.dir];
        chevron(st.x * CELL + CELL / 2 + v[0] * 30, st.y * CELL + CELL / 2 + v[1] * 30,
          hintMark.dir, 34, P.hint, 13);
      } else if (hintMark.x !== undefined) {
        ctx.strokeStyle = P.hint; ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(hintMark.x * CELL + CELL / 2, hintMark.y * CELL + CELL / 2, 36, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // flashes
    Object.keys(flash).forEach(function (kk) {
      var p = kk.split(',');
      ctx.fillStyle = flash[kk];
      ctx.globalAlpha = 0.45;
      rr(+p[0] * CELL + 4, +p[1] * CELL + 4, CELL - 8, CELL - 8, 12); ctx.fill();
      ctx.globalAlpha = 1;
    });
    // plug
    var px = (plugPx ? plugPx.x : st.x) * CELL + CELL / 2;
    var py = (plugPx ? plugPx.y : st.y) * CELL + CELL / 2;
    var f = DIRS[st.facing] || [1, 0];
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.atan2(f[1], f[0]));
    ctx.fillStyle = '#c8cede';
    rr(16, -15, 20, 8, 4); ctx.fill();
    rr(16, 7, 20, 8, 4); ctx.fill();
    ctx.fillStyle = P.plug;
    rr(-26, -24, 46, 48, 14); ctx.fill();
    ctx.strokeStyle = P.cableEdge; ctx.lineWidth = 4; rr(-26, -24, 46, 48, 14); ctx.stroke();
    ctx.fillStyle = P.plugFace;
    ctx.beginPath(); ctx.arc(2, -9, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(2, 9, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ---------- flow ----------
  function setupRoom(def) {
    L = parseLevel(def);
    st = freshState(L);
    moves = 0;
    budget = L.par + MODES[mode].slack;
    undosLeft = MODES[mode].undos;
    hintsLeft = MODES[mode].hints;
    history = []; selectedPiece = null; hintMark = null; flash = {}; plugPx = null;
    animating = false; playing = true;
    canvas.width = L.W * CELL; canvas.height = L.H * CELL;
    canvas.style.setProperty('--ar', String(L.W / L.H));
    canvas.style.width = '';
    hideOverlay();
    document.body.classList.add('in-game');
    $('start').classList.add('hidden');
    $('play').classList.remove('hidden');
    $('hud-mode').classList.remove('hidden');
    $('scoreboard').classList.remove('hidden');
    updateHud(); draw();
  }
  function startLevel(idx, keepScore) {
    endless = false;
    levelIdx = idx;
    setupRoom(LEVELS[idx]);
    log('Level ' + (idx + 1) + ' — ' + L.name + '. ' + L.tip);
    updateHud(); draw();
  }
  function startEndlessRoom(room) {
    endless = true;
    endlessRoom = room;
    endlessDef = generateEndlessDef(room, (endlessSeed ^ Math.imul(room, 0x9e3779b9)) | 0);
    setupRoom(endlessDef);
    log('Endless ∞ room ' + room + ' — generated fresh, par ' + L.par +
      ' (' + MODES[mode].label + ' budget ' + budget + '). ' + L.tip);
    updateHud(); draw();
  }
  function startEndless(seed) {
    endlessSeed = seed || (Date.now() & 0x7fffffff);
    endlessScore = 0;
    startEndlessRoom(1);
  }
  function restartCurrent() {
    if (!L) return;
    if (endless) { setupRoom(endlessDef); log('Endless ∞ room ' + endlessRoom + ' restarted. Par ' + L.par + '.'); updateHud(); draw(); }
    else startLevel(levelIdx, true);
  }
  function backToStart() {
    hideOverlay(); playing = false; endless = false;
    document.body.classList.remove('in-game');
    $('play').classList.add('hidden');
    $('hud-mode').classList.add('hidden');
    $('scoreboard').classList.add('hidden');
    $('start').classList.remove('hidden');
    refreshStart();
  }

  function showOverlay(eyebrow, title, text, mainLabel, altLabel) {
    $('ov-title').textContent = eyebrow;
    $('ov-name').textContent = title;
    $('ov-text').textContent = text;
    $('ov-levels').classList.add('hidden');
    $('ov-main').textContent = mainLabel;
    $('ov-main').classList.remove('hidden');
    if (altLabel) { $('ov-alt').textContent = altLabel; $('ov-alt').classList.remove('hidden'); }
    else $('ov-alt').classList.add('hidden');
    $('overlay').classList.remove('hidden');
  }
  function hideOverlay() { $('overlay').classList.add('hidden'); }
  var overlayAction = null, overlayAltAction = null;

  function showLevels() {
    $('ov-title').textContent = 'Low Battery';
    $('ov-name').textContent = 'Choose a level';
    $('ov-text').textContent = 'Battery starts at 4% and gains 8% per room. Locked rooms open as you charge.';
    var grid = $('ov-levels');
    grid.innerHTML = '';
    LEVELS.forEach(function (def, i) {
      var b = document.createElement('button');
      b.type = 'button';
      var locked = i + 1 > unlocked;
      b.disabled = locked;
      if (!endless && playing && i === levelIdx) b.className = 'current';
      b.innerHTML = (locked ? '🔒 ' : '') + (i + 1) + '. ' + def.name +
        '<small>' + batteryFor(i) + '% → ' + batteryFor(i + 1) + '% · par ' + def.par + '</small>';
      b.addEventListener('click', function () { startLevel(i, true); });
      grid.appendChild(b);
    });
    grid.classList.remove('hidden');
    $('ov-main').classList.add('hidden');
    $('ov-alt').classList.add('hidden');
    $('overlay').classList.remove('hidden');
  }

  function endWin() {
    playing = false;
    if (endless) {
      var gainedE = Math.round((400 + 60 * Math.max(0, budget - moves) + 25 * endlessRoom) * MODES[mode].mult);
      endlessScore += gainedE;
      endlessBest.score = Math.max(endlessBest.score, endlessScore);
      endlessBest.rooms = Math.max(endlessBest.rooms, endlessRoom);
      saveEndlessBest(); updateHud(); sfx.win();
      var pctE = endlessBattery(endlessRoom + 1);
      banner('Plugged in! Room ' + endlessRoom + ' cleared');
      showOverlay('Endless ∞', 'Room ' + endlessRoom + ' cleared — ' + pctE + '%',
        'Solved in ' + moves + ' of ' + budget + ' moves (par ' + L.par + '). +' + gainedE +
        ' points. Endless score ' + endlessScore + ' · best ' + endlessBest.score +
        ' (' + roomsLabel(endlessBest.rooms) + '). The next room is generated fresh.',
        'Next room', 'End run');
      overlayAction = function () { startEndlessRoom(endlessRoom + 1); };
      overlayAltAction = backToStart;
      log('Plugged in! Endless room ' + endlessRoom + ' cleared. Score ' + endlessScore + '.');
      return;
    }
    var gained = Math.round((400 + 60 * Math.max(0, budget - moves)) * MODES[mode].mult);
    score += gained;
    if (!best[mode] || score > best[mode]) best[mode] = score;
    unlocked = Math.max(unlocked, Math.min(13, levelIdx + 2));
    save(); updateHud();
    sfx.win();
    var pct = batteryFor(levelIdx + 1);
    if (levelIdx === 11) {
      banner('100% — fully charged!');
      showOverlay('Low Battery', 'Fully charged! 🔋',
        'Every room solved and the phone is at 100%. Final score ' + score +
        ' on ' + MODES[mode].label + ' (best ' + best[mode] + ').',
        'Play again', 'Choose a level');
      overlayAction = function () { score = 0; save(); startLevel(0, false); };
      overlayAltAction = showLevels;
    } else {
      banner('Plugged in! ' + pct + '%');
      showOverlay('Level ' + (levelIdx + 1) + ' solved', L.name + ' — ' + pct + '%',
        'Solved in ' + moves + ' of ' + budget + ' moves (par ' + L.par + '). +' + gained +
        ' points. Score ' + score + '. Next room: ' + LEVELS[levelIdx + 1].name + '.',
        'Next level', 'Replay level');
      overlayAction = function () { startLevel(levelIdx + 1, true); };
      overlayAltAction = function () { startLevel(levelIdx, true); };
    }
    log('Plugged in! Battery ' + pct + '%.');
  }

  function endFail(reason) {
    playing = false;
    sfx.fail();
    if (!reduced) { $('stage').classList.add('shake'); setTimeout(function () { $('stage').classList.remove('shake'); }, 360); }
    var canUndo = history.length && undosLeft > 0;
    showOverlay(endless ? 'Endless ∞ room ' + endlessRoom : 'Level ' + (levelIdx + 1) + ' — ' + L.name,
      reason === 'short' ? 'Short circuit! ⚡' : 'Out of moves',
      reason === 'short'
        ? 'The plug touched a faulty outlet. Undo the slide or retry the room — placed pieces stay where you put them on undo.'
        : 'The move budget ran out with the socket still out of reach. Undo a slide or retry the room.',
      canUndo ? 'Undo slide' : 'Retry room', canUndo ? 'Retry room' : (endless ? 'End run' : null));
    overlayAction = canUndo ? function () { hideOverlay(); doUndo(true); } : restartCurrent;
    overlayAltAction = canUndo ? restartCurrent : (endless ? backToStart : null);
    log(reason === 'short' ? 'Short circuit! The faulty outlet got you.' : 'Out of moves.');
  }

  function applyResult(r, instant) {
    history.push({ st: cloneState(st), moves: moves });
    if (history.length > 60) history.shift();
    moves++;
    hintMark = null;
    var finish = function () {
      st = r.state; plugPx = null; animating = false;
      updateHud(); draw();
      if (r.kind === 'win') endWin();
      else if (r.kind === 'fail') endFail('short');
      else if (moves >= budget) endFail('moves');
      else log('Moves left: ' + (budget - moves) + '.');
    };
    if (instant || reduced || !r.path.length) {
      r.events.forEach(function (e) { fireEvent(e); });
      finish();
      return;
    }
    animating = true;
    sfx.slide();
    var pts = [[st.x, st.y]].concat(r.path);
    var total = pts.length - 1, stepMs = Math.max(45, Math.min(110, 700 / Math.max(1, total)));
    var t0 = performance.now(), fired = {};
    var frame = function (now) {
      var t = Math.max(0, Math.min(1, (now - t0) / (stepMs * total)));
      var pos = t * total, i = Math.min(total - 1, Math.floor(pos)), frac = pos - i;
      plugPx = { x: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * frac,
                 y: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * frac };
      st.facing = pts[i + 1][0] > pts[i][0] ? 'R' : pts[i + 1][0] < pts[i][0] ? 'L' :
                  pts[i + 1][1] > pts[i][1] ? 'D' : 'U';
      // grow cable as we pass cells
      var upto = Math.floor(pos);
      st.cable = r.state.cable.slice(0, Math.max(1, r.state.cable.length - (total - upto)));
      r.events.forEach(function (e, ei) {
        var idx = r.path.findIndex(function (p) { return p[0] === e.x && p[1] === e.y; });
        if (!fired[ei] && pos >= idx + 0.6) { fired[ei] = 1; fireEvent(e); }
      });
      draw();
      if (t < 1) requestAnimationFrame(frame);
      else { sfx.stop(); finish(); }
    };
    requestAnimationFrame(frame);
  }
  function fireEvent(e) {
    var k = e.x + ',' + e.y;
    if (e.t === 'crate') { sfx.crate(); flash[k] = '#e8a13c'; log('The crate brakes the plug and breaks.'); }
    if (e.t === 'recycler') { sfx.recycler(); flash[k] = '#0e9b84'; log('Recycler: cable cleared.'); }
    if (e.t === 'switch') { sfx.switchOn(); flash[k] = '#ffd166'; log('Breaker switch: gates open!'); }
    if (e.t === 'faulty') { flash[k] = '#e2483a'; }
    setTimeout(function () { delete flash[k]; draw(); }, 450);
  }

  function trySlide(dir) {
    if (!playing || animating) return;
    var r = computeSlide(L, st, dir);
    if (r.kind === 'noop') {
      sfx.invalid();
      log('Blocked — the plug cannot slide ' + DIR_NAME[dir] + ' from here.');
      if (!reduced) { $('stage').classList.add('shake'); setTimeout(function () { $('stage').classList.remove('shake'); }, 360); }
      return;
    }
    applyResult(r, false);
  }

  function doUndo(fromFail) {
    if (animating || !history.length) { if (!fromFail) log('Nothing to undo.'); return; }
    if (undosLeft <= 0) { log('No undos left on ' + MODES[mode].label + '. Restart the level instead.'); sfx.invalid(); return; }
    var h = history.pop();
    st = h.st; moves = h.moves;
    if (undosLeft !== Infinity) undosLeft--;
    playing = true; hintMark = null; plugPx = null;
    log('Undone. Moves left: ' + (budget - moves) + (undosLeft === Infinity ? '.' : ' · undos left: ' + undosLeft + '.'));
    updateHud(); draw();
  }

  function doHint() {
    if (!playing || animating) return;
    if (hintsLeft <= 0) { log('No hints left on ' + MODES[mode].label + '.'); sfx.invalid(); return; }
    var sol = solve(L, st);
    if (!sol || !sol.length) {
      log('No route to the socket from here — undo or restart the level.');
      sfx.invalid();
      return;
    }
    if (hintsLeft !== Infinity) hintsLeft--;
    var first = sol[0];
    // placement difference?
    var diff = null;
    var keys = {};
    Object.keys(st.placed).forEach(function (k) { keys[k] = 1; });
    Object.keys(first.placed).forEach(function (k) { keys[k] = 1; });
    Object.keys(keys).forEach(function (k) {
      var a = st.placed[k], b = first.placed[k];
      if (JSON.stringify(a) !== JSON.stringify(b) && !diff) diff = { k: k, from: a, to: b };
    });
    if (diff) {
      var p = diff.k.split(',');
      hintMark = { type: 'mount', x: +p[0], y: +p[1] };
      if (!diff.to) log('Hint: take the piece off the highlighted mount. (' + sol.length + ' slides to go)');
      else if (diff.to.kind === 'block') log('Hint: put the spare block on the highlighted mount. (' + sol.length + ' slides to go)');
      else log('Hint: put the spare arrow on the highlighted mount, pointing ' + DIR_NAME[diff.to.dir] + '. (' + sol.length + ' slides to go)');
    } else {
      hintMark = { type: 'slide', dir: first.dir };
      log('Hint: slide ' + DIR_NAME[first.dir] + '. (' + sol.length + ' slides to go)');
    }
    tone(880, 0.12, 'sine', 0.06);
    updateHud(); draw();
  }

  // ---------- placement ----------
  function tapMount(x, y) {
    var k = x + ',' + y;
    var cableSet = {};
    st.cable.forEach(function (c) { cableSet[c] = 1; });
    if (cableSet[k] && st.placed[k]) { log('That piece is under the cable — recycle or undo to reach it.'); sfx.invalid(); return; }
    if (st.placed[k]) {
      if (st.placed[k].kind === 'arrow' && selectedPiece !== 'block') {
        var order = ['U', 'R', 'D', 'L'];
        st.placed[k].dir = order[(order.indexOf(st.placed[k].dir) + 1) % 4];
        sfx.place();
        log('Arrow now points ' + DIR_NAME[st.placed[k].dir] + '. Tap again to rotate, or pick it up from the tray.');
      } else {
        delete st.placed[k];
        sfx.remove();
        log('Piece back in the tray.');
      }
      hintMark = null; updateHud(); draw();
      return;
    }
    if (!selectedPiece) {
      log('Pick a spare piece in the tray below first, then tap a dashed mount.');
      sfx.invalid();
      return;
    }
    if (trayRemaining(selectedPiece) <= 0) { log('No spare ' + selectedPiece + ' left.'); sfx.invalid(); return; }
    st.placed[k] = { kind: selectedPiece, dir: selectedPiece === 'arrow' ? arrowDir : '' };
    sfx.place();
    log(selectedPiece === 'arrow'
      ? 'Arrow placed, pointing ' + DIR_NAME[arrowDir] + '. Tap it to rotate.'
      : 'Block placed. It will brake the plug like a wall.');
    if (trayRemaining(selectedPiece) <= 0) selectedPiece = null;
    hintMark = null; updateHud(); draw();
  }

  // ---------- input ----------
  var pointerStart = null;
  canvas.addEventListener('pointerdown', function (e) {
    pointerStart = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointerup', function (e) {
    if (!playing || animating || !pointerStart) return;
    var dx = e.clientX - pointerStart.x, dy = e.clientY - pointerStart.y;
    pointerStart = null;
    if (Math.hypot(dx, dy) > 26) {
      trySlide(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U'));
      return;
    }
    var rect = canvas.getBoundingClientRect();
    var cx = Math.floor((e.clientX - rect.left) / rect.width * L.W);
    var cy = Math.floor((e.clientY - rect.top) / rect.height * L.H);
    if (cx < 0 || cy < 0 || cx >= L.W || cy >= L.H) return;
    var isMount = L.mounts.some(function (m) { return m[0] === cx && m[1] === cy; });
    if (isMount && (selectedPiece || st.placed[cx + ',' + cy])) { tapMount(cx, cy); return; }
    if (cx === st.x && cy === st.y) { log('That is the plug. Swipe or tap in line with it.'); return; }
    if (cy === st.y) trySlide(cx > st.x ? 'R' : 'L');
    else if (cx === st.x) trySlide(cy > st.y ? 'D' : 'U');
    else if (isMount) tapMount(cx, cy);
    else log('Tap a cell in the same row or column as the plug, or swipe.');
  });

  document.addEventListener('keydown', function (e) {
    var overlayOpen = !$('overlay').classList.contains('hidden');
    if (e.key === 'Escape' && fsElement()) return; // Esc exits fullscreen, no pause
    if (e.key === 'Escape') {
      if (overlayOpen) { hideOverlay(); return; }
      if (playing) pauseGame();
      return;
    }
    if (overlayOpen) return;
    if (e.key === 'm' || e.key === 'M') { toggleMute(); return; }
    if (!playing) return;
    var k = e.key;
    if (k === 'ArrowUp' || k === 'w' || k === 'W') { e.preventDefault(); trySlide('U'); }
    else if (k === 'ArrowDown' || k === 's' || k === 'S') { e.preventDefault(); trySlide('D'); }
    else if (k === 'ArrowLeft' || k === 'a' || k === 'A') { e.preventDefault(); trySlide('L'); }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') { e.preventDefault(); trySlide('R'); }
    else if (k === 'u' || k === 'U') doUndo(false);
    else if (k === 'h' || k === 'H') doHint();
    else if (k === 'r' || k === 'R') restartCurrent();
    else if (k === 'p' || k === 'P') pauseGame();
    else if (k === '1') selectPiece('block');
    else if (k === '2') selectPiece('arrow');
    else if (k === 'q' || k === 'Q' || k === 'e' || k === 'E') {
      var order = ['U', 'R', 'D', 'L'];
      var step = (k === 'q' || k === 'Q') ? 3 : 1;
      arrowDir = order[(order.indexOf(arrowDir) + step) % 4];
      updateHud();
    }
  });

  function selectPiece(kind) {
    if (!L || (L.tray[kind] || 0) <= 0) return;
    selectedPiece = selectedPiece === kind ? null : kind;
    if (selectedPiece) log(kind === 'arrow'
      ? 'Arrow selected, pointing ' + DIR_NAME[arrowDir] + '. Tap a dashed mount to place it.'
      : 'Block selected. Tap a dashed mount to place it.');
    updateHud();
  }
  $('tray-block').addEventListener('click', function () { selectPiece('block'); });
  $('tray-arrow').addEventListener('click', function () { selectPiece('arrow'); });
  Array.prototype.forEach.call($('arrow-dir').querySelectorAll('button'), function (b) {
    b.addEventListener('click', function () { arrowDir = b.getAttribute('data-dir'); updateHud(); });
  });

  function toggleMute() {
    muted = !muted; save(); updateHud();
    log(muted ? 'Sound off.' : 'Sound on.');
  }
  function pauseGame() {
    if (!playing) return;
    showOverlay('Paused', endless ? 'Endless ∞ room ' + endlessRoom : L.name,
      endless
        ? 'Endless room ' + endlessRoom + ' · battery ' + endlessBattery(endlessRoom) + '% · ' +
          (budget - moves) + ' moves left · endless score ' + endlessScore +
          ' · best ' + endlessBest.score + ' (' + roomsLabel(endlessBest.rooms) + ').'
        : 'Level ' + (levelIdx + 1) + ' of 12 · battery ' + batteryFor(levelIdx) + '% · ' +
          (budget - moves) + ' moves left · score ' + score + '.',
      'Resume', 'Restart room');
    overlayAction = hideOverlay;
    overlayAltAction = restartCurrent;
  }
  $('btn-undo').addEventListener('click', function () { doUndo(false); });
  $('btn-hint').addEventListener('click', doHint);
  $('btn-restart').addEventListener('click', restartCurrent);
  $('btn-levels').addEventListener('click', showLevels);
  $('btn-pause').addEventListener('click', pauseGame);
  $('btn-sound').addEventListener('click', toggleMute);
  /* fullscreen: red button in-game and in the menu; hidden on iPhone
     Safari (no element fullscreen) and if a request is refused. */
  var btnFs = $('btn-fullscreen');
  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function fsSupported() {
    var el = document.documentElement;
    return !!((document.fullscreenEnabled || document.webkitFullscreenEnabled) &&
              (el.requestFullscreen || el.webkitRequestFullscreen));
  }
  function syncFs() { btnFs.setAttribute('aria-label', fsElement() ? 'Exit fullscreen' : 'Enter fullscreen'); }
  if (!fsSupported()) btnFs.classList.add('hidden');
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('webkitfullscreenchange', syncFs);
  btnFs.addEventListener('click', function (e) {
    e.currentTarget.blur();
    try {
      var el = document.documentElement, pr;
      if (fsElement()) pr = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen();
      else pr = el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen();
      if (pr && pr.catch) pr.catch(function () { btnFs.classList.add('hidden'); });
    } catch (err) { btnFs.classList.add('hidden'); }
  });
  $('ov-main').addEventListener('click', function () { if (overlayAction) overlayAction(); });
  $('ov-alt').addEventListener('click', function () { if (overlayAltAction) overlayAltAction(); });
  $('ov-menu').addEventListener('click', backToStart);

  // ---------- start screen ----------
  function refreshStart() {
    Array.prototype.forEach.call(document.querySelectorAll('.pp-seg button'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-mode') === mode ? 'true' : 'false');
      b.classList.toggle('on', b.getAttribute('data-mode') === mode);
    });
    var rec = [];
    if (unlocked > 1 && unlocked <= 12) rec.push('Continue at level ' + unlocked + ' (' + batteryFor(unlocked - 1) + '%).');
    if (unlocked > 12) rec.push('Phone fully charged once already — play again for a better score.');
    ['gentle', 'classic', 'surge'].forEach(function (m) {
      if (best[m]) rec.push(MODES[m].label + ' best ' + best[m] + '.');
    });
    if (endlessBest.score) rec.push('Endless ∞ best ' + endlessBest.score + ' (' + roomsLabel(endlessBest.rooms) + ').');
    $('btn-endless').textContent = 'Endless ∞ — generated rooms' +
      (endlessBest.score ? ' · best ' + endlessBest.score : '');
    $('record').textContent = rec.join(' ');
    $('btn-play').textContent = unlocked > 1 && unlocked <= 12
      ? 'Continue — level ' + unlocked
      : 'Charge the phone!';
  }
  Array.prototype.forEach.call(document.querySelectorAll('.pp-seg button'), function (b) {
    b.addEventListener('click', function () {
      mode = b.getAttribute('data-mode'); save(); refreshStart();
    });
  });
  $('btn-play').addEventListener('click', function () {
    if (unlocked > 12) { score = 0; unlocked = 1; save(); startLevel(0, false); }
    else startLevel(unlocked - 1, true);
  });
  $('btn-start-levels').addEventListener('click', showLevels);
  $('btn-endless').addEventListener('click', function () { startEndless(); });

  // theme changes redraw
  new MutationObserver(function () { draw(); }).observe(document.documentElement,
    { attributes: true, attributeFilter: ['data-theme'] });

  refreshStart();
  // draw a backdrop board behind start for arrange/tests
  L = parseLevel(LEVELS[9]); st = freshState(L);
  canvas.width = L.W * CELL; canvas.height = L.H * CELL;
  draw();

  // ---------- test / screenshot hooks ----------
  function instantSlide(dir) {
    var r = computeSlide(L, st, dir);
    if (r.kind !== 'noop') { history.push({ st: cloneState(st), moves: moves }); moves++; st = r.state; }
    return r.kind;
  }
  window.LowBattery = {
    arrange: function (kind) {
      if (kind === 'rug') {
        startLevel(10, true);
        st.placed['6,5'] = { kind: 'block', dir: '' };
        instantSlide('R'); instantSlide('D'); instantSlide('L'); instantSlide('D');
        log('Level 11 — Under the Rug. Switch hit; now the recycler and the spare block.');
      } else if (kind === 'finale') {
        startLevel(11, true);
        st.placed['7,3'] = { kind: 'arrow', dir: 'U' };
        st.placed['9,5'] = { kind: 'block', dir: '' };
        instantSlide('R'); instantSlide('D'); instantSlide('L'); instantSlide('D'); instantSlide('R');
        log('Level 12 — Full Charge. Cable recycled; the placed arrow points home.');
      } else if (kind === 'win') {
        startLevel(11, true);
        var sol = solve(L, st);
        sol.forEach(function (step) { st.placed = step.placed; instantSlide(step.dir); });
        endWin();
      } else {
        startLevel(9, true);
        st.placed['8,5'] = { kind: 'arrow', dir: 'U' };
        instantSlide('R'); instantSlide('D');
        log('Level 10 — Tangle. Crate brake spent; the placed arrow points at the socket.');
      }
      updateHud(); draw();
    },
    debug: function () {
      return { level: levelIdx + 1, moves: moves, budget: budget, score: score,
        x: st.x, y: st.y, cable: st.cable.length, gatesOpen: st.gatesOpen,
        placed: JSON.parse(JSON.stringify(st.placed)), playing: playing,
        undosLeft: undosLeft, hintsLeft: hintsLeft, unlocked: unlocked, mode: mode,
        endless: endless, endlessRoom: endlessRoom, endlessScore: endlessScore,
        endlessBest: JSON.parse(JSON.stringify(endlessBest)), par: L ? L.par : null,
        generated: endlessDef ? !!endlessDef.generated : null };
    },
    solvePar: function (i) {
      var Lv = parseLevel(LEVELS[i]);
      var sol = solve(Lv, freshState(Lv));
      return sol ? sol.length : null;
    },
    pars: LEVELS.map(function (d) { return d.par; }),
    generateEndless: function (room, seed) {
      var def = generateEndlessDef(room, seed | 0);
      return { par: def.par, generated: !!def.generated, tray: def.tray, rows: def.rows };
    },
    startEndless: function (seed) { startEndless(seed); },
    finishRoom: function () {
      var sol = solve(L, st);
      if (!sol) return null;
      sol.forEach(function (step) { st.placed = step.placed; instantSlide(step.dir); });
      playing = true; endWin();
      return sol.length;
    },
    slide: function (d) { trySlide(d); },
    hint: doHint,
    undo: function () { doUndo(false); }
  };
})();
