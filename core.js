// Auto Rally: game logic with no screen code, so it can be tested with node.
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrapAngle = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };

  const CONST = {
    LAPS: 3,
    HALF_WIDTH: 70,        // road is 140 wide
    KERB: 10,
    CAR_R: 13,
    MAX_ROAD: 330, MAX_GRASS: 120, MAX_BOOST: 470,
    ACCEL_ROAD: 240, ACCEL_GRASS: 150, ACCEL_BOOST: 620,
    BRAKE: 560, OVER_DRAG: 420,
    TURN: 2.7,
    BOOST_TIME: 2.4, CRASH_TIME: 1.3, CRASH_KEEP: 0.35,
    COIN_R: 11, CONE_R: 13, BOOST_R: 16,
    LOST_DIST: 300
  };

  // Closed bean-shaped road, drawn through these points with a smooth curve.
  const TRACK_POINTS = [
    [0, -600], [500, -650], [950, -350], [1000, 150], [650, 450], [250, 300],
    [-100, 550], [-600, 500], [-950, 150], [-850, -350], [-450, -600]
  ];

  function catmull(p0, p1, p2, p3, t) {
    const t2 = t * t, t3 = t2 * t;
    return [0, 1].map(k => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t +
      (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
      (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3));
  }

  function makeTrack(points, step) {
    points = points || TRACK_POINTS; step = step || 10;
    const n = points.length, dense = [];
    for (let i = 0; i < n; i++) {
      const p0 = points[(i + n - 1) % n], p1 = points[i], p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
      for (let k = 0; k < 60; k++) dense.push(catmull(p0, p1, p2, p3, k / 60));
    }
    // arc length of the dense curve
    const cum = [0];
    for (let i = 1; i <= dense.length; i++) {
      const a = dense[i - 1], b = dense[i % dense.length];
      cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    const total = cum[cum.length - 1];
    const count = Math.round(total / step), L = total, d = L / count;
    const pts = [];
    let j = 0;
    for (let i = 0; i < count; i++) {
      const target = i * d;
      while (cum[j + 1] < target) j++;
      const f = (target - cum[j]) / (cum[j + 1] - cum[j]);
      const a = dense[j], b = dense[(j + 1) % dense.length];
      pts.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, s: target });
    }
    for (let i = 0; i < count; i++) {
      const a = pts[(i + count - 1) % count], b = pts[(i + 1) % count];
      const tx = b.x - a.x, ty = b.y - a.y, m = Math.hypot(tx, ty);
      pts[i].tx = tx / m; pts[i].ty = ty / m;   // direction of travel
      pts[i].nx = -pts[i].ty; pts[i].ny = pts[i].tx; // left-hand side
    }
    return { pts, length: L, step: d, halfWidth: CONST.HALF_WIDTH };
  }

  // Nearest road point to (x, y). lateral > 0 means left of the direction of travel.
  function nearest(track, x, y) {
    let best = 0, bd = Infinity;
    const p = track.pts;
    for (let i = 0; i < p.length; i++) {
      const dx = x - p[i].x, dy = y - p[i].y, dd = dx * dx + dy * dy;
      if (dd < bd) { bd = dd; best = i; }
    }
    const q = p[best];
    const along = (x - q.x) * q.tx + (y - q.y) * q.ty;
    const lateral = (x - q.x) * q.nx + (y - q.y) * q.ny;
    return { i: best, dist: Math.sqrt(bd), lateral, s: (q.s + along + track.length) % track.length };
  }

  function pointAt(track, s, lateral) {
    const L = track.length, n = track.pts.length;
    s = ((s % L) + L) % L;
    const f = s / track.step, i = Math.floor(f) % n, fr = f - Math.floor(f);
    const a = track.pts[i], b = track.pts[(i + 1) % n];
    const x = a.x + (b.x - a.x) * fr, y = a.y + (b.y - a.y) * fr;
    const tx = a.tx + (b.tx - a.tx) * fr, ty = a.ty + (b.ty - a.ty) * fr, m = Math.hypot(tx, ty);
    const ux = tx / m, uy = ty / m, nx = -uy, ny = ux, lat = lateral || 0;
    return { x: x + nx * lat, y: y + ny * lat, tx: ux, ty: uy, angle: Math.atan2(uy, ux) };
  }

  // Keeps a running distance driven. Going backwards makes it smaller, so no cheating.
  function advance(unwrapped, sPrev, sNew, L) {
    let d = sNew - sPrev;
    if (d > L / 2) d -= L;
    if (d < -L / 2) d += L;
    return unwrapped + d;
  }
  function lapNumber(unwrapped, L, laps) {
    laps = laps || CONST.LAPS;
    return clamp(Math.floor(unwrapped / L) + 1, 1, laps);
  }
  function finished(unwrapped, L, laps) { return unwrapped >= L * (laps || CONST.LAPS); }

  // One physics step. Auto-gas is always on; the player steers and brakes.
  function stepCar(car, input, dt, onRoad) {
    const boosting = car.boost > 0;
    const maxV = !onRoad ? CONST.MAX_GRASS : boosting ? CONST.MAX_BOOST : CONST.MAX_ROAD;
    const accel = !onRoad ? CONST.ACCEL_GRASS : boosting ? CONST.ACCEL_BOOST : CONST.ACCEL_ROAD;
    if (input.brake) car.v = Math.max(0, car.v - CONST.BRAKE * dt);
    else if (car.v < maxV) car.v = Math.min(maxV, car.v + accel * dt);
    else car.v = Math.max(maxV, car.v - CONST.OVER_DRAG * dt);
    const steer = clamp(input.steer || 0, -1, 1);
    const grip = clamp(car.v / 90, 0, 1) / (1 + car.v / 520);
    car.a = wrapAngle(car.a + steer * CONST.TURN * grip * dt * 1.6);
    car.x += Math.cos(car.a) * car.v * dt;
    car.y += Math.sin(car.a) * car.v * dt;
    car.boost = Math.max(0, car.boost - dt);
    car.inv = Math.max(0, car.inv - dt);
    return car;
  }

  // Fixed items on the road: same every lap, so a race is fair and repeatable.
  function makeItems(track) {
    const L = track.length, coins = [], cones = [], boosts = [];
    const avoid = [];                       // s positions of cones and boosts
    for (let s = 520, k = 0; s < L - 300; s += 270, k++) {
      const lat = (k % 2 ? -1 : 1) * 36;
      cones.push({ s, lat, kind: k % 3 === 2 ? 'barrel' : 'cone' });
      avoid.push(s);
    }
    [0.2, 0.5, 0.8].forEach(f => { boosts.push({ s: f * L, lat: 0 }); avoid.push(f * L); });
    for (let s = 300, g = 0; s < L - 200; s += 330, g++) {
      for (let c = 0; c < 5; c++) {
        const cs = s + c * 30;
        if (avoid.some(a => Math.abs(a - cs) < 60)) continue;
        coins.push({ s: cs, lat: 40 * Math.sin(g * 1.7 + c * 0.25) });
      }
    }
    const place = a => a.map(o => { const p = pointAt(track, o.s, o.lat); return Object.assign({}, o, { x: p.x, y: p.y }); });
    return { coins: place(coins), cones: place(cones), boosts: place(boosts) };
  }

  function hit(ax, ay, ar, bx, by, br) { return Math.hypot(ax - bx, ay - by) < ar + br; }

  // Hands-free driver (used for the demo on the start screen and for tests).
  function autopilot(track, car, items) {
    const near = nearest(track, car.x, car.y);
    const look = 60 + car.v * 0.28;
    let lat = clamp(-near.lateral * 0.0, -1, 1);
    for (const c of items.cones) {
      let ds = c.s - near.s; if (ds < -track.length / 2) ds += track.length; if (ds > track.length / 2) ds -= track.length;
      if (ds > 20 && ds < 170) { lat = c.lat > 0 ? -34 : 34; break; }
    }
    const p = pointAt(track, near.s + look, lat);
    const want = Math.atan2(p.y - car.y, p.x - car.x);
    return { steer: clamp(wrapAngle(want - car.a) * 2.6, -1, 1), brake: false };
  }

  function formatTime(ms) {
    if (typeof ms !== 'number' || !(ms >= 0)) return '--:--.-';
    const t = Math.floor(ms / 100), tenths = t % 10, sec = Math.floor(t / 10) % 60, min = Math.floor(t / 600);
    return min + ':' + String(sec).padStart(2, '0') + '.' + tenths;
  }

  const BEST_KEY = 'autorally.best.v1';
  function loadBest(storage) {
    try { const v = Number(storage.getItem(BEST_KEY)); return v > 0 && isFinite(v) ? v : null; } catch (e) { return null; }
  }
  function saveBest(storage, ms) {
    const old = loadBest(storage);
    if (old !== null && ms >= old) return false;
    try { storage.setItem(BEST_KEY, String(Math.round(ms))); return true; } catch (e) { return false; }
  }

  const api = { CONST, TRACK_POINTS, makeTrack, nearest, pointAt, advance, lapNumber, finished, stepCar,
    makeItems, hit, autopilot, formatTime, loadBest, saveBest, BEST_KEY, clamp, wrapAngle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RallyCore = api;
})(typeof self !== 'undefined' ? self : this);
