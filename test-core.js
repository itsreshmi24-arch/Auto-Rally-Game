const C = require('./core.js');
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) { pass++; console.log('PASS ' + name); } else { fail++; console.log('FAIL ' + name + (extra ? ' ' + extra : '')); } }
const near = (a, b, t) => Math.abs(a - b) <= t;

const track = C.makeTrack();
const L = track.length;
ok('track is a loop of sensible length (' + Math.round(L) + ')', L > 4000 && L < 8000);
ok('road points are about 10 apart', track.pts.every((p, i) => { const q = track.pts[(i + 1) % track.pts.length]; return near(Math.hypot(q.x - p.x, q.y - p.y), track.step, 1.5); }));
// Road never comes close to itself, so there are no shortcuts and nearest() is not fooled.
let minGap = Infinity;
for (let i = 0; i < track.pts.length; i++) for (let j = i + 1; j < track.pts.length; j++) {
  const sep = Math.min(j - i, track.pts.length - (j - i)) * track.step;
  if (sep < 400) continue;
  minGap = Math.min(minGap, Math.hypot(track.pts[i].x - track.pts[j].x, track.pts[i].y - track.pts[j].y));
}
ok('far-apart parts of the road are at least 3 road-widths apart (min ' + Math.round(minGap) + ')', minGap > 3 * C.CONST.HALF_WIDTH);

// nearest + pointAt agree, and lateral sign is left-positive
const p = C.pointAt(track, 1234, 30);
const n = C.nearest(track, p.x, p.y);
ok('nearest finds the same place along the road', near(n.s, 1234, track.step));
ok('lateral offset is read back (30)', near(n.lateral, 30, 1.5), n.lateral);
ok('right side is negative', C.nearest(track, C.pointAt(track, 900, -25).x, C.pointAt(track, 900, -25).y).lateral < -20);

// progress and laps
let u = -50, prev = L - 50;
ok('lap 1 before the line', C.lapNumber(u, L) === 1);
u = C.advance(u, prev, 30, L); // crossing the line
ok('crossing the line moves forward 80', near(u, 30, 0.001), u);
let u2 = C.advance(u, 30, L - 20, L); // going backwards over the line
ok('going backwards over the line goes back, not a lap', near(u2, -20, 0.001), u2);
ok('lap number is 2 after one lap', C.lapNumber(L + 5, L) === 2);
ok('lap number never passes 3', C.lapNumber(L * 3.5, L) === 3);
ok('not finished after 2.9 laps', !C.finished(L * 2.9, L));
ok('finished at 3 laps', C.finished(L * 3, L));
// driving a full circle adds exactly one lap
let sum = 0, last = 0;
for (let s = 10; s <= L + 10; s += 50) { const s2 = s % L; sum = C.advance(sum, last, s2, L); last = s2; }
ok('a full circle counts as one lap', near(sum, L + 10 - 0, 60), sum + ' vs ' + L);

// physics
const car = () => ({ x: 0, y: 0, a: 0, v: 0, boost: 0, inv: 0 });
let c = car(); for (let i = 0; i < 600; i++) C.stepCar(c, { steer: 0 }, 1 / 60, true);
ok('auto-gas reaches top speed on the road', near(c.v, C.CONST.MAX_ROAD, 0.5), c.v);
c = car(); for (let i = 0; i < 600; i++) C.stepCar(c, { steer: 0 }, 1 / 60, false);
ok('grass keeps the auto slow', near(c.v, C.CONST.MAX_GRASS, 0.5), c.v);
c = car(); c.boost = 2; for (let i = 0; i < 90; i++) C.stepCar(c, { steer: 0 }, 1 / 60, true);
ok('boost goes beyond normal top speed', c.v > C.CONST.MAX_ROAD + 50, c.v);
c = car(); c.v = 300; for (let i = 0; i < 60; i++) C.stepCar(c, { steer: 0, brake: true }, 1 / 60, true);
ok('brake stops the auto', c.v === 0, c.v);
c = car(); c.v = 200; C.stepCar(c, { steer: 1 }, 0.1, true);
ok('steer right (positive) turns clockwise on screen', c.a > 0, c.a);
c = car(); C.stepCar(c, { steer: 1, brake: true }, 0.1, true);
ok('cannot spin on the spot when stopped', Math.abs(c.a) < 0.001, c.a);
c = car(); c.boost = 2.4; for (let i = 0; i < 200; i++) C.stepCar(c, { steer: 0 }, 1 / 60, true);
ok('boost runs out after its time', c.boost === 0);

// items
const items = C.makeItems(track);
ok('has coins (' + items.coins.length + '), cones (' + items.cones.length + ') and 3 boosts', items.coins.length >= 40 && items.cones.length >= 10 && items.boosts.length === 3);
ok('every item is on the road', [].concat(items.coins, items.cones, items.boosts).every(o => Math.abs(C.nearest(track, o.x, o.y).lateral) < 50));
ok('a cone always leaves room to pass (>= 80 free)', items.cones.every(o => C.CONST.HALF_WIDTH - Math.abs(o.lat) - C.CONST.CONE_R >= 20) && items.cones.every(o => C.CONST.HALF_WIDTH + Math.abs(o.lat) - C.CONST.CONE_R >= 80));
ok('no coin overlaps a cone', items.coins.every(c => items.cones.every(k => Math.hypot(c.x - k.x, c.y - k.y) > 30)));
ok('nothing sits on the start line', [].concat(items.coins, items.cones, items.boosts).every(o => o.s > 150 && o.s < L - 150));
ok('hit() works', C.hit(0, 0, 10, 15, 0, 6) && !C.hit(0, 0, 10, 30, 0, 6));

// a hands-free driver can finish 3 laps without leaving the road much
(function () {
  const start = C.pointAt(track, L - 50, 0);
  const car = { x: start.x, y: start.y, a: start.angle, v: 0, boost: 0, inv: 0 };
  let u = -50, prevS = L - 50, t = 0, offRoadTime = 0, crashes = 0, lapTimes = [], lastLap = 1;
  const taken = { c: new Set(), b: new Set() }; let coins = 0;
  while (!C.finished(u, L) && t < 300) {
    const inp = C.autopilot(track, car, items);
    const nr = C.nearest(track, car.x, car.y);
    const onRoad = Math.abs(nr.lateral) < C.CONST.HALF_WIDTH + C.CONST.KERB;
    if (!onRoad) offRoadTime += 1 / 60;
    C.stepCar(car, inp, 1 / 60, onRoad);
    const n2 = C.nearest(track, car.x, car.y);
    u = C.advance(u, prevS, n2.s, L); prevS = n2.s;
    const lap = C.lapNumber(u, L);
    if (lap !== lastLap) { taken.c.clear(); taken.b.clear(); lastLap = lap; lapTimes.push(t); }
    items.cones.forEach(k => { if (car.inv <= 0 && C.hit(car.x, car.y, C.CONST.CAR_R, k.x, k.y, C.CONST.CONE_R)) { crashes++; car.inv = C.CONST.CRASH_TIME; car.v *= C.CONST.CRASH_KEEP; } });
    items.coins.forEach((k, i) => { if (!taken.c.has(i) && C.hit(car.x, car.y, C.CONST.CAR_R, k.x, k.y, C.CONST.COIN_R)) { taken.c.add(i); coins++; } });
    items.boosts.forEach((k, i) => { if (!taken.b.has(i) && C.hit(car.x, car.y, C.CONST.CAR_R, k.x, k.y, C.CONST.BOOST_R)) { taken.b.add(i); car.boost = C.CONST.BOOST_TIME; } });
    t += 1 / 60;
  }
  ok('hands-free driver finishes 3 laps (' + t.toFixed(1) + ' s, ' + crashes + ' crashes, ' + coins + ' coins)', C.finished(u, L) && t > 30 && t < 120);
  ok('driver stayed on the road (off-road ' + offRoadTime.toFixed(2) + ' s)', offRoadTime < 1);
})();

// time text
ok('formatTime 48.3 s', C.formatTime(48300) === '0:48.3');
ok('formatTime 1 min 5.9 s', C.formatTime(65940) === '1:05.9', C.formatTime(65940));
ok('formatTime empty', C.formatTime(null) === '--:--.-');

// best time storage
const mem = { d: {}, getItem(k) { return k in this.d ? this.d[k] : null; }, setItem(k, v) { this.d[k] = String(v); } };
ok('no best time at first', C.loadBest(mem) === null);
ok('first time is saved', C.saveBest(mem, 52000) === true && C.loadBest(mem) === 52000);
ok('a slower time does not replace it', C.saveBest(mem, 60000) === false && C.loadBest(mem) === 52000);
ok('a faster time replaces it', C.saveBest(mem, 49500) === true && C.loadBest(mem) === 49500);
mem.d[C.BEST_KEY] = 'garbage'; ok('bad saved data is ignored', C.loadBest(mem) === null);
ok('broken storage does not crash', C.loadBest({ getItem() { throw new Error('x'); } }) === null && C.saveBest({ getItem() { throw 1; }, setItem() { throw 1; } }, 1) === false);

console.log('\n' + (fail ? fail + ' FAILED, ' : '') + pass + ' passed');
process.exit(fail ? 1 : 0);
