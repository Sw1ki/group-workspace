(function () {
  'use strict';
  const {WIDTH, HEIGHT, FINISH_Y} = DecisionPhysics;
  class BoardRenderer {
    constructor(canvas, race, onFrame) {
      this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.race = race;
      this.onFrame = onFrame; this.lastTime = null; this.accumulator = 0; this.speed = 1;
      this.particles = []; this.reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.resize = this.resize.bind(this); this.frame = this.frame.bind(this);
      this.observer = new ResizeObserver(this.resize); this.observer.observe(canvas.parentElement);
      this.resize(); requestAnimationFrame(this.frame);
      document.addEventListener('visibilitychange', () => { this.lastTime = null; this.accumulator = 0; });
    }
    resize() {
      const rect = this.canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(rect.width * dpr); this.canvas.height = Math.round(rect.height * dpr);
      this.pixelWidth = this.canvas.width; this.pixelHeight = this.canvas.height;
    }
    celebrate(color) {
      if (this.reduceMotion) return;
      this.particles = Array.from({length: 70}, (_, i) => ({x: WIDTH / 2, y: HEIGHT * .38, vx: (Math.random() - .5) * 550, vy: -80 - Math.random() * 360, life: 1.5 + Math.random(), color: i % 3 ? color : '#fff', spin: Math.random() * 6}));
    }
    frame(timestamp) {
      const dt = this.lastTime === null ? 0 : Math.min((timestamp - this.lastTime) / 1000, .05);
      this.lastTime = timestamp;
      if (this.race.mode === 'running') {
        this.accumulator += dt * this.speed;
        while (this.accumulator >= 1 / 120 && this.race.mode === 'running') { this.race.step(1 / 120); this.accumulator -= 1 / 120; }
      } else this.accumulator = 0;
      for (const p of this.particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 330 * dt; p.spin += dt * 5; }
      this.particles = this.particles.filter(p => p.life > 0);
      this.draw(timestamp / 1000); this.onFrame(); requestAnimationFrame(this.frame);
    }
    draw(time) {
      const c = this.ctx, scale = Math.min(this.pixelWidth / WIDTH, this.pixelHeight / HEIGHT);
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.pixelWidth, this.pixelHeight);
      c.translate((this.pixelWidth - WIDTH * scale) / 2, (this.pixelHeight - HEIGHT * scale) / 2); c.scale(scale, scale);
      // Dotted circuit-board ground and a soft pool of light.
      const glow = c.createRadialGradient(450, 340, 20, 450, 340, 500);
      glow.addColorStop(0, '#1c253538'); glow.addColorStop(1, '#11151e00'); c.fillStyle = glow; c.fillRect(0, 0, WIDTH, HEIGHT);
      c.fillStyle = '#ffffff08';
      for (let y = 22; y < HEIGHT; y += 22) for (let x = 22; x < WIDTH; x += 22) { c.beginPath(); c.arc(x, y, 1, 0, Math.PI * 2); c.fill(); }
      c.strokeStyle = '#3d465552'; c.lineWidth = 1;
      c.beginPath(); c.roundRect(42, 37, 816, 662, 23); c.stroke();
      c.fillStyle = '#8b96a8'; c.font = '11px Consolas, monospace'; c.textAlign = 'center';
      c.fillText('D R O P   Z O N E', 450, 65);
      c.strokeStyle = '#d5fb6820'; c.setLineDash([4, 7]); c.beginPath(); c.moveTo(66, 155); c.lineTo(834, 155); c.stroke(); c.setLineDash([]);
      // Pins have a small cast shadow and illuminate when touched.
      for (const p of this.race.pegs) {
        const hot = Math.max(0, 1 - (this.race.time - p.hit) * 4);
        if (hot > 0) { c.fillStyle = `rgba(213,251,104,${hot * .13})`; c.beginPath(); c.arc(p.x, p.y, 15 * hot + 6, 0, Math.PI * 2); c.fill(); }
        c.fillStyle = '#00000050'; c.beginPath(); c.arc(p.x, p.y + 3, p.r + 1, 0, Math.PI * 2); c.fill();
        const pin = c.createLinearGradient(p.x, p.y - 5, p.x, p.y + 5); pin.addColorStop(0, hot ? '#edffbf' : '#697581'); pin.addColorStop(1, hot ? '#9fcf48' : '#303a49');
        c.fillStyle = pin; c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#ffffff45'; c.beginPath(); c.arc(p.x - 1.2, p.y - 1.6, 1.1, 0, Math.PI * 2); c.fill();
      }
      // Finish tape.
      c.fillStyle = '#d5fb680b'; c.fillRect(57, FINISH_Y - 12, 786, 36);
      for (let x = 61, i = 0; x < 839; x += 10, i++) { c.fillStyle = i % 2 ? '#d5fb6860' : '#d5fb681b'; c.fillRect(x, FINISH_Y + 4, 10, 6); c.fillStyle = i % 2 ? '#d5fb681b' : '#d5fb6860'; c.fillRect(x, FINISH_Y + 10, 10, 6); }
      c.fillStyle = '#95a776'; c.font = '10px Consolas, monospace'; c.fillText('F I R S T   O N E   H E R E   W I N S', 450, 686);
      for (const b of this.race.balls) {
        const idle = this.race.mode === 'idle', y = b.y + (idle && !this.reduceMotion ? Math.sin(time * 1.7 + b.id * 1.1) * 3 : 0);
        if (!idle && !this.reduceMotion && b.trail.length) {
          c.strokeStyle = b.color + '28'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); b.trail.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.stroke();
        }
        c.shadowColor = b.color + '66'; c.shadowBlur = 15;
        const fill = c.createRadialGradient(b.x - 4, y - 5, 1, b.x, y, b.r + 2); fill.addColorStop(0, '#ffffff'); fill.addColorStop(.23, b.color); fill.addColorStop(1, b.color + '90');
        c.fillStyle = fill; c.beginPath(); c.arc(b.x, y, b.r, 0, Math.PI * 2); c.fill(); c.shadowBlur = 0;
        c.strokeStyle = '#ffffff50'; c.lineWidth = 1; c.stroke();
        c.fillStyle = '#18202b'; c.font = 'bold 11px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(b.id + 1), b.x, y + 1); c.textBaseline = 'alphabetic';
        if (idle) {
          const label = Array.from(b.label); const short = label.length > 6 ? label.slice(0, 5).join('') + '…' : b.label;
          c.fillStyle = '#bbc3cd'; c.font = '12px "Microsoft YaHei", sans-serif'; c.fillText(short || '待填写', b.x, y + 32);
        }
      }
      for (const p of this.particles) { c.save(); c.globalAlpha = Math.min(p.life, 1); c.translate(p.x, p.y); c.rotate(p.spin); c.fillStyle = p.color; c.fillRect(-3, -5, 6, 10); c.restore(); }
    }
  }
  window.BoardRenderer = BoardRenderer;
})();
