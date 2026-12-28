import { getLocalDateString } from './utils.js';

const canvas = document.getElementById('confetti-canvas');
if (!canvas) module.exports = {}; // skip on non-dashboard pages

let ctx = canvas.getContext('2d');
let particles = [];
let animId;

const colors = ['#4f7cff', '#ff6b6b', '#51cf8a', '#ffb86b', '#9ac8ff'];

class Particle {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.vx = (Math.random() - 0.5) * 8;
    this.vy = (Math.random() - 0.5) * 8 - 3;
    this.gravity = 0.15;
    this.life = 80 + Math.random() * 40;
    this.maxLife = this.life;
    this.color = colors[Math.floor(Math.random() * colors.length)];
    this.size = 4 + Math.random() * 4;
    this.rotation = Math.random() * Math.PI * 2;
    this.spin = (Math.random() - 0.5) * 0.15;
  }
  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.vy += this.gravity;
    this.life--;
    this.rotation += this.spin;
  }
  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rotation);
    ctx.globalAlpha = Math.max(0, this.life / this.maxLife);
    ctx.fillStyle = this.color;
    ctx.fillRect(-this.size / 2, -this.size / 2, this.size, this.size);
    ctx.restore();
  }
}

function startConfetti(count = 50) {
  cancelAnimationFrame(animId);
  particles = [];
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  for (let i = 0; i < count; i++) {
    particles.push(new Particle(canvas.width / 2, canvas.height / 3));
  }
  function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => { p.update(); p.draw(ctx); });
    particles = particles.filter(p => p.life > 0 && p.y < canvas.height + 50);
    if (particles.length > 0) animId = requestAnimationFrame(animate);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  animate();

  // Auto stop after ~2 seconds
  setTimeout(() => {
    cancelAnimationFrame(animId);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles = [];
  }, 2000);
}

export { startConfetti };