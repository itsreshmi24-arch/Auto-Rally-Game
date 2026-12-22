// Auto Rally: the screen, controls and sound. The rules live in core.js.
(function () {
  'use strict';
  const C = RallyCore, K = C.CONST;
  const $ = id => document.getElementById(id);
  const canvas = $('stage'), ctx = canvas.getContext('2d');
  const mini = $('mini'), mctx = mini.getContext('2d');

  const track = C.makeTrack();
  const L = track.length;
  const items = C.makeItems(track);
  const trackPath = new Path2D();
  track.pts.forEach((p, i) => i ? trackPath.lineTo(p.x, p.y) : trackPath.moveTo(p.x, p.y));
  trackPath.closePath();

  // ---------- small helpers ----------
  const store = (function () { try { localStorage.setItem('_t', '1'); localStorage.removeItem('_t'); return localStorage; } catch (e) { return { getItem() { return null; }, setItem() {} }; } })();
  function rng(seed) { return function () { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }

  // ---------- scenery (made once) ----------
  const bushes = [];
  (function () {
    const r = rng(7);
    for (let i = 0; i < 900 && bushes.length < 260; i++) {
      const x = -1500 + r() * 3000, y = -1100 + r() * 2200;
      if (C.nearest(track, x, y).dist < K.HALF_WIDTH + K.KERB + 40) continue;
      bushes.push({ x, y, r: 12 + r() * 20, tone: r() });
    }
  })();
  const grass = (function () {
    const c = document.createElement('canvas'); c.width = c.height = 160; const g = c.getContext('2d'), r = rng(3);
    g.fillStyle = '#7ec96b'; g.fillRect(0, 0, 160, 160);
    for (let i = 0; i < 90; i++) { g.fillStyle = r() < .5 ? 'rgba(60,140,70,.35)' : 'rgba(170,230,120,.35)'; g.beginPath(); g.arc(r() * 160, r() * 160, 2 + r() * 5, 0, 7); g.fill(); }
    return ctx.createPattern(c, 'repeat');
  })();

  // ---------- sound (made with code, no files) ----------
  const sfx = {
    ac: null, master: null, eng: null, engGain: null, muted: store.getItem('autorally.mute') === '1',
    init() {
      if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ac = new AC(); this.master = this.ac.createGain(); this.master.gain.value = this.muted ? 0 : 0.6; this.master.connect(this.ac.destination);
    },
    setMuted(m) { this.muted = m; store.setItem('autorally.mute', m ? '1' : '0'); if (this.master) this.master.gain.value = m ? 0 : 0.6; },
    tone(f, d, type, vol, slide, delay) {
      if (!this.ac || this.muted) return; const t = this.ac.currentTime + (delay || 0);
      const o = this.ac.createOscillator(), g = this.ac.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d);
      g.gain.setValueAtTime(vol || .2, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + d + .02);
    },
    coin() { this.tone(880, .09, 'square', .09); this.tone(1320, .14, 'square', .09, null, .07); },
    boost() { this.tone(200, .5, 'sawtooth', .16, 900); },
    crash() {
      if (!this.ac || this.muted) return; const n = this.ac.sampleRate * .25, b = this.ac.createBuffer(1, n, this.ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = this.ac.createBufferSource(), g = this.ac.createGain(); s.buffer = b; g.gain.value = .35; s.connect(g); g.connect(this.master); s.start(); this.tone(120, .25, 'square', .18, 50);
    },
    beep(high) { this.tone(high ? 880 : 440, high ? .45 : .18, 'square', .14); },
    lap() { [660, 880, 1100].forEach((f, i) => this.tone(f, .14, 'triangle', .16, null, i * .1)); },
    fanfare() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, .22, 'triangle', .2, null, i * .13)); },
    engineStart() {
      if (!this.ac || this.eng) return;
      const o = this.ac.createOscillator(), f = this.ac.createBiquadFilter(), g = this.ac.createGain();
      o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0; o.connect(f); f.connect(g); g.connect(this.master); o.start();
      this.eng = o; this.engGain = g;
    },
    engineSet(v, on) { if (!this.eng) return; const t = this.ac.currentTime; this.eng.frequency.setTargetAtTime(48 + v * .26, t, .06); this.engGain.gain.setTargetAtTime(on && !this.muted ? .05 : 0, t, .08); }
  };
  const muteBtn = $('muteBtn');
  const ICON_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
  const ICON_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
  function paintMute() { muteBtn.innerHTML = sfx.muted ? ICON_OFF : ICON_ON; muteBtn.setAttribute('aria-pressed', String(sfx.muted)); muteBtn.title = sfx.muted ? 'Sound is off (M)' : 'Sound is on (M)'; }
  function toggleMute() { sfx.setMuted(!sfx.muted); paintMute(); }
  muteBtn.addEventListener('click', () => { sfx.init(); toggleMute(); });
  paintMute();

  // ---------- state ----------
  const S = {
    mode: 'menu',            // menu | countdown | race | finished
    car: null, unwrapped: 0, prevS: 0, lap: 1, elapsed: 0, coins: 0, crashes: 0, lapTimes: [], lapStart: 0,
    got: { c: new Set(), b: new Set() }, cd: 0, cdShown: 4, best: C.loadBest(store), t: 0,
    cam: { x: 0, y: 0 }, shake: 0, parts: [], timeScale: 1, autoRace: false, toastT: 0
  };
  function resetCar() {
    const p = C.pointAt(track, L - 50, 0);
    S.car = { x: p.x, y: p.y, a: p.angle, v: 0, boost: 0, inv: 0 };
    S.unwrapped = -50; S.prevS = L - 50; S.lap = 1; S.elapsed = 0; S.coins = 0; S.crashes = 0; S.lapTimes = []; S.lapStart = 0;
    S.got.c.clear(); S.got.b.clear(); S.cam.x = S.car.x; S.cam.y = S.car.y;
  }
  resetCar();

  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); S.toastT = 1.4; }
  function say(txt) { const b = $('big'); if (!txt) { b.style.display = 'none'; return; } b.textContent = txt; b.style.display = 'block'; }

  // ---------- input ----------
  const keys = { l: false, r: false, b: false };
  const touch = { l: new Set(), r: new Set(), b: new Set() };
  const KEYMAP = { ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowDown: 'b', s: 'b', S: 'b', ' ': 'b' };
  addEventListener('keydown', e => {
    if (e.key === 'm' || e.key === 'M') { sfx.init(); toggleMute(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && (S.mode === 'menu' || S.mode === 'finished')) { e.preventDefault(); startRace(); return; }
    const k = KEYMAP[e.key]; if (k) { keys[k] = true; e.preventDefault(); }
  });
  addEventListener('keyup', e => { const k = KEYMAP[e.key]; if (k) keys[k] = false; });
  addEventListener('blur', () => { keys.l = keys.r = keys.b = false; });
  [['btnL', 'l'], ['btnR', 'r'], ['btnB', 'b']].forEach(([id, k]) => {
    const el = $(id);
    const down = e => { e.preventDefault(); touch[k].add(e.pointerId); el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (x) {} };
    const up = e => { touch[k].delete(e.pointerId); if (!touch[k].size) el.classList.remove('on'); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
    el.addEventListener('contextmenu', e => e.preventDefault());
  });
  function readInput() {
    const l = keys.l || touch.l.size > 0, r = keys.r || touch.r.size > 0;
    return { steer: (r ? 1 : 0) - (l ? 1 : 0), brake: keys.b || touch.b.size > 0 };
  }

  // ---------- race flow ----------
  function startRace() {
    sfx.init(); sfx.engineStart();
    resetCar(); S.mode = 'countdown'; S.cd = 0; S.cdShown = 4;
    $('startScreen').classList.remove('show'); $('finishScreen').classList.remove('show');
    $('hud').hidden = false; $('mini').hidden = false;
  }
  $('startBtn').addEventListener('click', startRace);
  $('againBtn').addEventListener('click', startRace);

  function finishRace() {
    S.mode = 'finished'; sfx.fanfare();
    const isNew = C.saveBest(store, S.elapsed * 1000);
    S.best = C.loadBest(store);
    $('finTime').textContent = C.formatTime(S.elapsed * 1000); $('finBest').textContent = C.formatTime(S.best);
    $('finCoins').textContent = S.coins; $('finCrashes').textContent = S.crashes; $('newBest').hidden = !isNew;
    $('finLaps').textContent = 'Laps: ' + S.lapTimes.map(t => C.formatTime(t * 1000)).join('  |  ');
    $('bestStart').textContent = C.formatTime(S.best);
    say(''); setTimeout(() => { if (S.mode === 'finished') $('finishScreen').classList.add('show'); }, 900);
  }

  function spawn(x, y, n, color, spd) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = (spd || 80) * (.4 + Math.random()); S.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: .5 + Math.random() * .3, max: .8, color }); }
  }

  // ---------- one physics step ----------
  function step(dt) {
    S.t += dt;
    const racing = S.mode === 'race', demo = S.mode === 'menu' || S.mode === 'finished';
    if (S.mode === 'countdown') {
      S.cd += dt; const n = 3 - Math.floor(S.cd / .8);
      if (n !== S.cdShown) { S.cdShown = n; if (n > 0) { say(String(n)); sfx.beep(false); } else { say('GO!'); sfx.beep(true); S.mode = 'race'; setTimeout(() => { if (S.mode === 'race') say(''); }, 700); } }
      return;
    }
    const car = S.car;
    let input = racing ? (S.autoRace ? C.autopilot(track, car, items) : readInput()) : demo ? C.autopilot(track, car, items) : { steer: 0 };
    const nr = C.nearest(track, car.x, car.y);
    const onRoad = Math.abs(nr.lateral) < K.HALF_WIDTH + K.KERB;
    C.stepCar(car, input, dt, onRoad);
    const n2 = C.nearest(track, car.x, car.y);
    S.unwrapped = C.advance(S.unwrapped, S.prevS, n2.s, L); S.prevS = n2.s;

    if (racing) {
      S.elapsed += dt;
      const lap = C.lapNumber(S.unwrapped, L);
      if (lap > S.lap) { S.lapTimes.push(S.elapsed - S.lapStart); S.lapStart = S.elapsed; S.lap = lap; S.got.c.clear(); S.got.b.clear(); sfx.lap(); toast('Lap ' + lap + ' of ' + K.LAPS); }
      if (C.finished(S.unwrapped, L)) { S.lapTimes.push(S.elapsed - S.lapStart); finishRace(); return; }
    }
    // things on the road
    items.cones.forEach(k => {
      if (car.inv <= 0 && C.hit(car.x, car.y, K.CAR_R, k.x, k.y, K.CONE_R)) {
        const d = Math.hypot(car.x - k.x, car.y - k.y) || 1, nx = (car.x - k.x) / d, ny = (car.y - k.y) / d;
        car.x = k.x + nx * (K.CAR_R + K.CONE_R + 2); car.y = k.y + ny * (K.CAR_R + K.CONE_R + 2);
        car.v *= K.CRASH_KEEP; car.inv = K.CRASH_TIME; car.boost = 0;
        if (racing) { S.crashes++; sfx.crash(); S.shake = .35; if (navigator.vibrate) navigator.vibrate(40); }
        spawn(k.x, k.y, 12, k.kind === 'barrel' ? '#3b82f6' : '#ff8a1f', 160);
      }
    });
    items.coins.forEach((k, i) => {
      if (!S.got.c.has(i) && C.hit(car.x, car.y, K.CAR_R, k.x, k.y, K.COIN_R)) { S.got.c.add(i); if (racing) { S.coins++; sfx.coin(); } spawn(k.x, k.y, 6, '#ffd23f', 90); }
    });
    items.boosts.forEach((k, i) => {
      if (!S.got.b.has(i) && C.hit(car.x, car.y, K.CAR_R, k.x, k.y, K.BOOST_R)) { S.got.b.add(i); car.boost = K.BOOST_TIME; if (racing) { sfx.boost(); toast('Boost!'); } spawn(k.x, k.y, 14, '#2dd4bf', 200); }
    });
    // lost far from the road: put back on it
    if (n2.dist > K.LOST_DIST) {
      const p = C.pointAt(track, n2.s, 0); car.x = p.x; car.y = p.y; car.a = p.angle; car.v = 0; car.inv = 1; toast('Back on the road!');
    }
    // dust and flames
    if ((!onRoad && car.v > 40) || car.boost > 0) {
      const bx = car.x - Math.cos(car.a) * 18, by = car.y - Math.sin(car.a) * 18;
      S.parts.push({ x: bx, y: by, vx: (Math.random() - .5) * 40, vy: (Math.random() - .5) * 40, life: .35, max: .35, color: car.boost > 0 ? '#ffa31a' : '#b99b6b' });
    }
    sfx.engineSet(car.v, racing);
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt);
    for (let i = S.parts.length - 1; i >= 0; i--) { const p = S.parts[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; if (p.life <= 0) S.parts.splice(i, 1); }
    if (S.toastT > 0) { S.toastT -= dt; if (S.toastT <= 0) $('toast').classList.remove('show'); }
    // camera
    const lx = car.x + Math.cos(car.a) * car.v * .28, ly = car.y + Math.sin(car.a) * car.v * .28, k = 1 - Math.pow(.0005, dt);
    S.cam.x += (lx - S.cam.x) * k; S.cam.y += (ly - S.cam.y) * k;
  }

  // ---------- drawing ----------
  let W = 0, H = 0, DPR = 1;
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  }
  addEventListener('resize', resize); resize();

  function drawCar(g, car, t) {
    g.save(); g.translate(car.x, car.y); g.rotate(car.a);
    if (car.inv > 0 && Math.floor(t * 14) % 2) g.globalAlpha = .45;
    g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(2, 3, 20, 13, 0, 0, 7); g.fill();
    if (car.boost > 0) { g.fillStyle = '#ff9f1c'; g.beginPath(); g.moveTo(-17, -6); g.lineTo(-17 - 14 - Math.random() * 10, 0); g.lineTo(-17, 6); g.fill(); g.fillStyle = '#fff1a8'; g.beginPath(); g.moveTo(-17, -3); g.lineTo(-17 - 8 - Math.random() * 5, 0); g.lineTo(-17, 3); g.fill(); }
    g.fillStyle = '#111'; g.fillRect(-14, -14, 11, 5); g.fillRect(-14, 9, 11, 5);       // rear wheels
    g.fillRect(12, -3, 8, 6);                                                              // front wheel
    g.fillStyle = '#1f2937'; rr(g, -17, -10, 33, 20, 7); g.fill();                         // body
    g.fillStyle = '#f9b81a'; rr(g, -15, -9, 22, 18, 6); g.fill();                          // roof
    g.fillStyle = 'rgba(255,255,255,.35)'; rr(g, -12, -7, 8, 5, 2); g.fill();
    g.fillStyle = '#e8590c'; g.fillRect(-15, -1.5, 22, 3);                                 // stripe
    g.fillStyle = '#fff6b0'; g.beginPath(); g.arc(15, -5, 2.4, 0, 7); g.arc(15, 5, 2.4, 0, 7); g.fill(); // lights
    g.restore();
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  function draw() {
    const sc = Math.max(.55, Math.min(W, H) / 430) * DPR;
    let cx = S.cam.x, cy = S.cam.y;
    if (S.shake > 0) { cx += (Math.random() - .5) * 12 * S.shake * 3; cy += (Math.random() - .5) * 12 * S.shake * 3; }
    const g = ctx; g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#7ec96b'; g.fillRect(0, 0, canvas.width, canvas.height);
    g.setTransform(sc, 0, 0, sc, canvas.width / 2 - cx * sc, canvas.height / 2 - cy * sc);
    const vw = canvas.width / sc, vh = canvas.height / sc, x0 = cx - vw / 2, y0 = cy - vh / 2;
    g.fillStyle = grass; g.fillRect(x0, y0, vw, vh);
    // bushes
    bushes.forEach(b => {
      if (b.x < x0 - 40 || b.x > x0 + vw + 40 || b.y < y0 - 40 || b.y > y0 + vh + 40) return;
      g.fillStyle = 'rgba(0,0,0,.14)'; g.beginPath(); g.arc(b.x + 4, b.y + 5, b.r, 0, 7); g.fill();
      g.fillStyle = b.tone < .5 ? '#2f9e57' : '#3fae5a'; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.arc(b.x - b.r * .3, b.y - b.r * .3, b.r * .45, 0, 7); g.fill();
    });
    // road
    g.lineJoin = 'round'; g.lineCap = 'butt';
    g.lineWidth = 2 * (K.HALF_WIDTH + K.KERB); g.strokeStyle = '#e5484d'; g.setLineDash([]); g.stroke(trackPath);
    g.strokeStyle = '#fff'; g.setLineDash([22, 22]); g.stroke(trackPath);
    g.lineWidth = 2 * K.HALF_WIDTH; g.strokeStyle = '#454a57'; g.setLineDash([]); g.stroke(trackPath);
    g.lineWidth = 4; g.strokeStyle = 'rgba(255,214,64,.85)'; g.setLineDash([26, 26]); g.stroke(trackPath); g.setLineDash([]);
    // start line
    const sp = C.pointAt(track, 0, 0); g.save(); g.translate(sp.x, sp.y); g.rotate(sp.angle);
    for (let r = 0; r < 14; r++) for (let c = 0; c < 2; c++) { g.fillStyle = (r + c) % 2 ? '#fff' : '#111'; g.fillRect(-8 + c * 8, -K.HALF_WIDTH + r * 10, 8, 10); }
    g.restore();
    // items
    const pulse = Math.sin(S.t * 6);
    items.coins.forEach((k, i) => {
      if (S.got.c.has(i) || Math.abs(k.x - cx) > vw / 2 + 20 || Math.abs(k.y - cy) > vh / 2 + 20) return;
      const w = Math.max(.25, Math.abs(Math.cos(S.t * 4 + i)));
      g.save(); g.translate(k.x, k.y); g.scale(w, 1);
      g.fillStyle = '#b07500'; g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fill();
      g.fillStyle = '#ffc928'; g.beginPath(); g.arc(0, 0, 8, 0, 7); g.fill();
      g.fillStyle = '#ffe680'; g.beginPath(); g.arc(-2, -2, 4, 0, 7); g.fill(); g.restore();
    });
    items.cones.forEach(k => {
      if (Math.abs(k.x - cx) > vw / 2 + 30 || Math.abs(k.y - cy) > vh / 2 + 30) return;
      g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.arc(k.x + 3, k.y + 4, 13, 0, 7); g.fill();
      if (k.kind === 'barrel') { g.fillStyle = '#2563eb'; g.beginPath(); g.arc(k.x, k.y, 13, 0, 7); g.fill(); g.strokeStyle = '#dbeafe'; g.lineWidth = 3; g.beginPath(); g.arc(k.x, k.y, 8, 0, 7); g.stroke(); g.fillStyle = '#1e40af'; g.beginPath(); g.arc(k.x, k.y, 3.5, 0, 7); g.fill(); }
      else { g.fillStyle = '#ff7a1a'; g.beginPath(); g.arc(k.x, k.y, 13, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(k.x, k.y, 8.5, 0, 7); g.fill(); g.fillStyle = '#ff7a1a'; g.beginPath(); g.arc(k.x, k.y, 4.5, 0, 7); g.fill(); }
    });
    items.boosts.forEach((k, i) => {
      if (S.got.b.has(i) || Math.abs(k.x - cx) > vw / 2 + 40 || Math.abs(k.y - cy) > vh / 2 + 40) return;
      g.save(); g.translate(k.x, k.y);
      g.fillStyle = 'rgba(45,212,191,' + (.25 + .15 * pulse) + ')'; g.beginPath(); g.arc(0, 0, 26 + 3 * pulse, 0, 7); g.fill();
      g.fillStyle = '#0f9f94'; g.beginPath(); g.arc(0, 0, 16, 0, 7); g.fill(); g.fillStyle = '#2dd4bf'; g.beginPath(); g.arc(0, 0, 13.5, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(3, -10); g.lineTo(-7, 2); g.lineTo(-1, 2); g.lineTo(-3, 10); g.lineTo(7, -3); g.lineTo(1, -3); g.closePath(); g.fill(); g.restore();
    });
    // particles and the car
    S.parts.forEach(p => { g.globalAlpha = Math.max(0, p.life / p.max); g.fillStyle = p.color; g.beginPath(); g.arc(p.x, p.y, 4 * (p.life / p.max) + 1.5, 0, 7); g.fill(); }); g.globalAlpha = 1;
    drawCar(g, S.car, S.t);
    drawMini();
  }

  // little map in the corner
  const mm = (function () { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; track.pts.forEach(p => { a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.y); d = Math.max(d, p.y); }); return { x0: a, x1: b, y0: c, y1: d }; })();
  function drawMini() {
    if (mini.hidden) return;
    const w = mini.width, h = mini.height, pad = 16, s = Math.min((w - pad * 2) / (mm.x1 - mm.x0), (h - pad * 2) / (mm.y1 - mm.y0));
    const ox = (w - (mm.x1 - mm.x0) * s) / 2 - mm.x0 * s, oy = (h - (mm.y1 - mm.y0) * s) / 2 - mm.y0 * s;
    mctx.clearRect(0, 0, w, h); mctx.lineJoin = 'round';
    mctx.beginPath(); track.pts.forEach((p, i) => { const x = p.x * s + ox, y = p.y * s + oy; i ? mctx.lineTo(x, y) : mctx.moveTo(x, y); }); mctx.closePath();
    mctx.lineWidth = 11; mctx.strokeStyle = '#9aa3b2'; mctx.stroke(); mctx.lineWidth = 7; mctx.strokeStyle = '#454a57'; mctx.stroke();
    const sp = track.pts[0]; mctx.fillStyle = '#fff'; mctx.fillRect(sp.x * s + ox - 5, sp.y * s + oy - 2, 10, 4);
    mctx.fillStyle = '#ff9f1c'; mctx.strokeStyle = '#fff'; mctx.lineWidth = 3; mctx.beginPath(); mctx.arc(S.car.x * s + ox, S.car.y * s + oy, 7, 0, 7); mctx.stroke(); mctx.fill();
  }

  function hud() {
    $('coins').textContent = S.coins; $('lap').textContent = S.lap + '/' + K.LAPS; $('time').textContent = C.formatTime(S.elapsed * 1000);
  }

  // ---------- main loop ----------
  let last = performance.now(), acc = 0;
  function frame(now) {
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    if (!document.hidden) {
      acc += dt * S.timeScale;
      let n = 0; while (acc >= 1 / 60 && n++ < 600) { step(1 / 60); acc -= 1 / 60; }
      hud(); draw();
    }
    requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) sfx.engineSet(0, false); });
  $('bestStart').textContent = C.formatTime(S.best);
  requestAnimationFrame(frame);

  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});

  // handles for the automatic tests
  window.__rally = { S, C, track, items, setTimeScale(v) { S.timeScale = v; }, setAutopilot(v) { S.autoRace = !!v; } };
})();
