/* Small deterministic physics core. Browser global + CommonJS for dependency-free tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DecisionPhysics = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const WIDTH = 900, HEIGHT = 720, FINISH_Y = 650, RADIUS = 12;
  const COLORS = ['#d5fb68', '#bba4ff', '#ff9d75', '#77d9f5', '#ff8fbc', '#ffdc7e', '#73e7bb', '#9badff', '#e7b7ff', '#f1b794', '#b6e2a1', '#b9dbe9'];
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  function seededRandom(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = Math.imul(s ^ s >>> 15, 1 | s);
      t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function validateChoices(choices) {
    if (!Array.isArray(choices) || choices.length < 2 || choices.length > 12) return '放入 2～12 个选项，就能开始啦。';
    const normalized = choices.map(c => typeof c === 'string' ? c.trim() : '');
    if (normalized.some(c => !c)) return '还有空选项，填好它再出发吧。';
    if (normalized.some(c => Array.from(c).length > 24)) return '每个选项最多 24 个字，短一点更好认。';
    if (new Set(normalized).size !== normalized.length) return '有重复的选项，换一个才更有悬念。';
    return '';
  }
  function createPegs() {
    const pegs = [];
    for (let row = 0; row < 10; row++) {
      for (let col = 0; col < 18; col++) {
        const x = 64 + col * 45.4 + (row % 2 ? 22.7 : 0);
        if (x < 844) pegs.push({x, y: 200 + row * 43, r: 4.5, hit: -10});
      }
    }
    return pegs;
  }
  class MarbleRace {
    constructor() {
      this.pegs = createPegs();
      this.balls = [];
      this.mode = 'idle';
      this.time = 0;
      this.winner = null;
      this.onHit = null;
    }
    preview(choices) {
      this.mode = 'idle'; this.time = 0; this.winner = null;
      this.pegs.forEach(p => { p.hit = -10; });
      this.balls = choices.map((label, id) => ({id, label, color: COLORS[id], x: 100 + (id + .5) * 700 / choices.length, y: 111, vx: 0, vy: 0, r: RADIUS, trail: [], stuck: 0, bestY: 111, tie: id}));
    }
    start(choices, seed) {
      const error = validateChoices(choices);
      if (error) throw new Error(error);
      this.preview(choices.map(c => c.trim()));
      this.random = seededRandom(seed);
      const slots = this.balls.map((_, i) => i);
      for (let i = slots.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [slots[i], slots[j]] = [slots[j], slots[i]];
      }
      this.balls.forEach((b, i) => {
        b.x = 100 + (slots[i] + .5) * 700 / slots.length + (this.random() - .5) * 8;
        b.vx = (this.random() - .5) * 110;
        b.vy = 10; b.tie = this.random();
      });
      this.mode = 'running';
    }
    step(dt) {
      if (this.mode !== 'running') return;
      if (!Number.isFinite(dt) || dt <= 0 || dt > 1 / 30) throw new Error('Physics requires a fixed positive step of at most 1/30 second.');
      this.time += dt;
      const oldY = this.balls.map(b => b.y);
      for (const b of this.balls) {
        b.vy += 940 * dt;
        b.vx *= Math.exp(-.22 * dt);
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.x < 43 + b.r) { b.x = 43 + b.r; b.vx = Math.abs(b.vx) * .72; }
        if (b.x > 857 - b.r) { b.x = 857 - b.r; b.vx = -Math.abs(b.vx) * .72; }
        for (const peg of this.pegs) {
          const dx = b.x - peg.x, dy = b.y - peg.y, radius = b.r + peg.r;
          if (Math.abs(dx) >= radius || Math.abs(dy) >= radius) continue;
          const distance = Math.hypot(dx, dy);
          if (distance >= radius) continue;
          const nx = distance > .0001 ? dx / distance : 1;
          const ny = distance > .0001 ? dy / distance : 0;
          b.x += nx * (radius - distance + .01); b.y += ny * (radius - distance + .01);
          const speed = b.vx * nx + b.vy * ny;
          if (speed < 0) {
            b.vx -= 1.64 * speed * nx; b.vy -= 1.64 * speed * ny;
            peg.hit = this.time;
            if (this.onHit && Math.abs(speed) > 45) this.onHit(Math.abs(speed), b.id);
          }
        }
        // A tiny horizontal tap frees a marble balanced on top of a peg.
        if (b.y > b.bestY + 8) { b.bestY = b.y; b.stuck = 0; }
        else b.stuck += dt;
        if (b.stuck > .85) { b.vx += (this.random() < .5 ? -1 : 1) * (45 + this.random() * 40); b.stuck = 0; }
      }
      for (let i = 0; i < this.balls.length; i++) {
        for (let j = i + 1; j < this.balls.length; j++) {
          const a = this.balls[i], b = this.balls[j];
          const dx = b.x - a.x, dy = b.y - a.y, radius = a.r + b.r;
          if (Math.abs(dx) > radius || Math.abs(dy) > radius) continue;
          const dist = Math.hypot(dx, dy);
          if (dist >= radius) continue;
          const nx = dist > .0001 ? dx / dist : 1, ny = dist > .0001 ? dy / dist : 0;
          const overlap = (radius - dist + .01) * .5;
          a.x -= nx * overlap; a.y -= ny * overlap; b.x += nx * overlap; b.y += ny * overlap;
          const relative = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (relative < 0) {
            const impulse = -.86 * relative;
            a.vx -= impulse * nx; a.vy -= impulse * ny; b.vx += impulse * nx; b.vy += impulse * ny;
          }
        }
      }
      const crossings = [];
      this.balls.forEach((b, i) => {
        b.x = clamp(b.x, 43 + b.r, 857 - b.r);
        b.trail.push({x: b.x, y: b.y}); if (b.trail.length > 20) b.trail.shift();
        if (b.y >= FINISH_Y) crossings.push({ball: b, fraction: clamp((FINISH_Y - oldY[i]) / Math.max(.001, b.y - oldY[i]), 0, 1)});
      });
      if (crossings.length) {
        crossings.sort((a, b) => a.fraction - b.fraction || a.ball.tie - b.ball.tie);
        this.winner = crossings[0].ball;
        this.time -= dt * (1 - crossings[0].fraction);
        this.mode = 'finished';
      } else if (this.time >= 30) this.mode = 'timeout';
    }
  }
  return {MarbleRace, seededRandom, validateChoices, WIDTH, HEIGHT, FINISH_Y, COLORS};
});
