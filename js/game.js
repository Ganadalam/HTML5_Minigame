// ═══════════════════════════════════════════════════════════════════
// PawQuest — Game Engine v2.0
// Pattern: Module IIFE · Pool pattern · Event delegation · State machine
// ═══════════════════════════════════════════════════════════════════
(function () {
'use strict';

// ── MATH UTILS ──────────────────────────────────────────────────────
const rand    = (a, b) => Math.random() * (b - a) + a;
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const clamp   = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp    = (a, b, t) => a + (b - a) * t;

// ── PERSISTENT STORAGE ─────────────────────────────────────────────
const Store = {
  get(k, d) {
    try { const v = localStorage.getItem('pq2_' + k); return v !== null ? JSON.parse(v) : d; }
    catch { return d; }
  },
  set(k, v) { try { localStorage.setItem('pq2_' + k, JSON.stringify(v)); } catch {} }
};

// ── PET CONFIG ─────────────────────────────────────────────────────
const PETS = {
  hamster: { emoji:'🐹', name:'하미',  hp:3, jumpF:-13.5, djF:-11.0, spdBase:4.8, sizeW:36, sizeH:36, slideH:18 },
  cat:     { emoji:'🐱', name:'냥이',  hp:2, jumpF:-13.0, djF:-10.5, spdBase:5.5, sizeW:34, sizeH:34, slideH:17 },
  bunny:   { emoji:'🐰', name:'토리',  hp:2, jumpF:-15.5, djF:-13.0, spdBase:4.8, sizeW:36, sizeH:36, slideH:18 },
  dog:     { emoji:'🐶', name:'멍이',  hp:4, jumpF:-12.5, djF:-10.0, spdBase:4.2, sizeW:40, sizeH:40, slideH:20 },
};

// ── SHOP CATALOG ────────────────────────────────────────────────────
const SHOP = [
  { id:'cookie',  icon:'🍪', name:'쿠키',      desc:'HP 1 회복',        cost:30  },
  { id:'star',    icon:'⭐', name:'별사탕',    desc:'10초 무적',        cost:60  },
  { id:'magnet',  icon:'🧲', name:'자석',      desc:'8초 코인 흡인',    cost:50  },
  { id:'boots',   icon:'👟', name:'스피드슈즈', desc:'5초 슬로우',       cost:40  },
  { id:'double',  icon:'🔢', name:'콤보하트',  desc:'코인 2배(8초)',    cost:70  },
];

// ── ENEMY TEMPLATES ────────────────────────────────────────────────
const ENEMIES = [
  { id:'cactus',    emoji:'🌵', w:30, h:54, flyH:0,   hp:1, diff:0 },
  { id:'mushroom',  emoji:'🍄', w:32, h:36, flyH:0,   hp:1, diff:0 },
  { id:'bee',       emoji:'🐝', w:30, h:30, flyH:90,  hp:1, diff:1 },
  { id:'ghost',     emoji:'👻', w:34, h:38, flyH:70,  hp:1, diff:1 },
  { id:'boulder',   emoji:'🪨', w:44, h:44, flyH:0,   hp:2, diff:2 },
  { id:'bat',       emoji:'🦇', w:32, h:28, flyH:110, hp:1, diff:2 },
  { id:'spider',    emoji:'🕷️', w:30, h:30, flyH:0,   hp:1, diff:3 },
  { id:'dragon',    emoji:'🐉', w:48, h:48, flyH:60,  hp:3, diff:4 },
];

// ── COLLECTIBLE TEMPLATES ──────────────────────────────────────────
const COLLECTS = [
  { id:'coin',  emoji:'🪙',  pts:5,   coins:1, special:null },
  { id:'gem',   emoji:'💎',  pts:25,  coins:5, special:null },
  { id:'heart', emoji:'❤️',  pts:0,   coins:0, special:'hp' },
  { id:'star',  emoji:'🌟',  pts:15,  coins:3, special:'star' },
  { id:'candy', emoji:'🍬',  pts:10,  coins:2, special:null },
];

// ── ACHIEVEMENTS ───────────────────────────────────────────────────
const ACHIEVEMENTS = [
  { id:'run10',    label:'첫 달리기',    icon:'🏃', check: g => g.elapsed >= 10000 },
  { id:'run60',    label:'1분 생존!',    icon:'⏱️', check: g => g.elapsed >= 60000 },
  { id:'coin50',   label:'코인 부자',    icon:'💰', check: g => g.totalCoins >= 50  },
  { id:'score1k',  label:'1000점 달성',  icon:'🎯', check: g => g.score >= 1000    },
  { id:'score5k',  label:'5000점 달성',  icon:'🏆', check: g => g.score >= 5000    },
  { id:'combo10',  label:'콤보 10!',     icon:'🔥', check: g => g.combo >= 10      },
  { id:'nodamage', label:'무피해 클리어', icon:'🛡️', check: g => g.noDamage && g.elapsed >= 30000 },
];

// ── CANVAS SETUP ───────────────────────────────────────────────────
const canvas = document.getElementById('gameCanvas');
const ctx    = canvas.getContext('2d');
let W, H, GY, DPR;       // GY = ground Y
let game = null;           // declared early (TDZ guard for resize)

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width  = W * DPR;
  canvas.height = H * DPR;
  canvas.style.width  = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(DPR, DPR);
  GY = H * 0.76;
  if (game) game.GY = GY;
}
window.addEventListener('resize', resize);
resize();

// ── FLOATING TEXT POOL ─────────────────────────────────────────────
// Pre-allocated objects, zero garbage per frame during gameplay
class FloatTextPool {
  constructor(cap = 60) {
    this.pool = new Array(cap);
    for (let i = 0; i < cap; i++) {
      this.pool[i] = { alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, text: '', size: 16 };
    }
  }
  emit(x, y, text, { vy = -2.5, vx = 0, life = 50, size = 20 } = {}) {
    const p = this.pool.find(p => !p.alive);
    if (!p) return;
    p.alive = true; p.x = x; p.y = y;
    p.vx = vx + rand(-0.4, 0.4);
    p.vy = vy + rand(-0.5, 0.2);
    p.maxLife = p.life = life; p.text = text; p.size = size;
  }
  tick() {
    for (const p of this.pool) {
      if (!p.alive) continue;
      p.x += p.vx; p.y += p.vy; p.vy += 0.09; p.life--;
      if (p.life <= 0) p.alive = false;
    }
  }
  draw() {
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const p of this.pool) {
      if (!p.alive) continue;
      const t = p.life / p.maxLife;
      ctx.globalAlpha = t;
      ctx.font = `${p.size}px serif`;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}

// ── BACKGROUND LAYER ────────────────────────────────────────────────
// Parallax layers: clouds (slow), scenery (medium)
const BG_DECOR = ['🌸','🌼','🍀','🌿','🌷','🦋','🍃'];

class BgLayer {
  constructor(n, yMin, yMax, spdScale, emojis, sizeRange) {
    this.items = [];
    this.spdScale = spdScale;
    this.emojis = emojis; this.sizeRange = sizeRange;
    this.yMin = yMin; this.yMax = yMax;
    for (let i = 0; i < n; i++) this._spawn(true);
  }
  _spawn(init = false) {
    this.items.push({
      x: init ? rand(0, W) : W + rand(0, 100),
      y: rand(this.yMin, this.yMax),
      emoji: this.emojis[randInt(0, this.emojis.length - 1)],
      size: rand(...this.sizeRange),
      alpha: rand(0.35, 0.8),
      spd: rand(0.4, 1.1),
    });
  }
  tick(gameSpd) {
    for (const it of this.items) {
      it.x -= it.spd * (gameSpd / 5) * this.spdScale;
    }
    this.items = this.items.filter(it => it.x > -60);
    while (this.items.length < 10) this._spawn();
  }
  draw() {
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    for (const it of this.items) {
      ctx.globalAlpha = it.alpha;
      ctx.font = `${it.size}px serif`;
      ctx.fillText(it.emoji, it.x, it.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}

// ── PLAYER ─────────────────────────────────────────────────────────
class Player {
  constructor(petKey, gy) {
    const cfg     = PETS[petKey];
    this.cfg      = cfg;
    this.GY       = gy;
    this.x        = W * 0.15;
    this.y        = gy - cfg.sizeH;
    this.w        = cfg.sizeW;
    this.h        = cfg.sizeH;
    this.normalH  = cfg.sizeH;
    this.vy       = 0;
    this.onGround = true;
    this.canDJ    = false;
    this.sliding  = false;
    this.slideT   = 0;
    this.hp       = cfg.hp;
    this.maxHp    = cfg.hp;
    this.invT     = 0;     // hurt invincibility ms
    this.starT    = 0;     // star item invincibility ms
    this.magnetT  = 0;
    this.slowT    = 0;
    this.doubleT  = 0;     // coin x2 timer
    this.bounceY  = 0;     // visual bounce on land
    this.scaleX   = 1;     // squish/stretch
    this.scaleY   = 1;
    this.frame    = 0;
    this.frameT   = 0;
    this.combo    = 0;
    this.comboT   = 0;
  }

  jump() {
    if (this.sliding) { this.sliding = false; this.h = this.normalH; return null; }
    if (this.onGround) {
      this.vy = this.cfg.jumpF;
      this.onGround = false; this.canDJ = true;
      this.scaleX = 0.72; this.scaleY = 1.3; // squish up
      return 'jump';
    }
    if (this.canDJ) {
      this.vy = this.cfg.djF;
      this.canDJ = false;
      this.scaleX = 1.3; this.scaleY = 0.7;
      return 'dj';
    }
    return null;
  }

  slide() {
    if (this.onGround && !this.sliding) {
      this.sliding = true;
      this.slideT  = 440;
      this.h       = this.cfg.slideH;
      this.y       = this.GY - this.h;
    }
  }

  tick(dt) {
    // Slide timer
    if (this.sliding) {
      this.slideT -= dt;
      if (this.slideT <= 0) { this.sliding = false; this.h = this.normalH; }
    }

    // Gravity
    if (!this.onGround) this.vy += 0.56;
    this.y += this.vy;

    // Ground
    const floor = this.GY - this.h;
    if (this.y >= floor) {
      if (this.vy > 5) { this.bounceY = this.vy * 0.25; } // land squish
      this.y = floor; this.vy = 0;
      this.onGround = true; this.canDJ = false;
    } else {
      this.onGround = false;
    }

    // Visual bounce recovery
    if (this.bounceY > 0.1) {
      this.scaleY = 1 - this.bounceY * 0.04;
      this.scaleX = 1 + this.bounceY * 0.03;
      this.bounceY *= 0.75;
    } else {
      this.bounceY = 0;
    }

    // Squish recovery
    this.scaleX = lerp(this.scaleX, 1, 0.14);
    this.scaleY = lerp(this.scaleY, 1, 0.14);

    // Timers
    if (this.invT    > 0) this.invT    -= dt;
    if (this.starT   > 0) this.starT   -= dt;
    if (this.magnetT > 0) this.magnetT -= dt;
    if (this.slowT   > 0) this.slowT   -= dt;
    if (this.doubleT > 0) this.doubleT -= dt;

    // Combo decay (2.2s idle)
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }

    // Run frame
    this.frameT += dt;
    if (this.frameT > 130) { this.frameT = 0; this.frame ^= 1; }
  }

  // Hit-box (shrunken from visual)
  get rect() {
    const px = 7, py = 5;
    return { x: this.x + px, y: this.y + py, w: this.w - px * 2, h: this.h - py };
  }

  get isInvincible() { return this.invT > 0 || this.starT > 0; }
  get blinkShow()    { return Math.floor(this.invT / 80) % 2 === 0; }

  hurt() { this.invT = 2200; }

  draw() {
    if (this.isInvincible && this.invT > 0 && !this.blinkShow) return;

    const cx = this.x + this.w / 2;
    const cy = this.y + this.h / 2 - (this.onGround ? 0 : 0);
    const sz = this.cfg.sizeW + 4;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(this.scaleX, this.sliding ? 0.5 : this.scaleY);

    // Aura effects
    if (this.starT > 0) {
      ctx.shadowColor = '#ffe080';
      ctx.shadowBlur  = 20 + Math.sin(Date.now() / 120) * 8;
    } else if (this.magnetT > 0) {
      ctx.shadowColor = '#c9b8ff';
      ctx.shadowBlur  = 14;
    } else if (this.doubleT > 0) {
      ctx.shadowColor = '#ffb7d5';
      ctx.shadowBlur  = 12;
    }

    ctx.font = `${sz}px serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.cfg.emoji, 0, 0);

    // Shield ring
    if (this.isInvincible && this.invT <= 0) {
      // Star aura ring
      const r = sz * 0.7;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,224,128,0.7)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    ctx.restore();

    // Ground shadow
    const sFade = clamp(1 - Math.abs(this.y - (this.GY - this.h)) / 160, 0.05, 0.3);
    ctx.save();
    ctx.globalAlpha = sFade;
    ctx.fillStyle = 'rgba(80,40,120,0.35)';
    ctx.beginPath();
    ctx.ellipse(cx, this.GY + 3, this.w * 0.4 * this.scaleX, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ── ENEMY ──────────────────────────────────────────────────────────
class Enemy {
  constructor(tpl, gy) {
    this.tpl     = tpl;
    this.w       = tpl.w; this.h = tpl.h;
    this.x       = W + 50;
    this.y       = tpl.flyH > 0 ? gy - tpl.h - tpl.flyH : gy - tpl.h;
    this.flyBase = this.y;
    this.hp      = tpl.hp;
    this.phase   = rand(0, Math.PI * 2);
    this.dead    = false;
    this.wobble  = 0;
  }

  tick(spd) {
    this.x -= spd;
    this.phase += 0.05;
    if (this.tpl.flyH > 0) this.y = this.flyBase + Math.sin(this.phase) * 13;
    if (this.wobble > 0.1) { this.wobble *= 0.82; }
  }

  get rect() {
    const p = 7;
    return { x: this.x + p, y: this.y + p, w: this.w - p * 2, h: this.h - p };
  }
  get gone() { return this.x + this.w < -10; }

  draw() {
    const cx = this.x + this.w / 2, cy = this.y + this.h / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.wobble * 0.15);
    ctx.font = `${this.w + 4}px serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // Multi-HP enemies glow red
    if (this.tpl.hp > 1) {
      ctx.shadowColor = '#ff4444';
      ctx.shadowBlur  = 10 + Math.sin(this.phase * 2) * 4;
    }
    ctx.fillText(this.tpl.emoji, 0, 0);
    // HP pips
    if (this.tpl.hp > 1 && this.hp < this.tpl.hp) {
      ctx.font = '10px serif';
      for (let i = 0; i < this.hp; i++) {
        ctx.fillText('❤', -8 + i * 10, -this.h / 2 - 6);
      }
    }
    ctx.restore();
  }
}

// ── COLLECTIBLE ────────────────────────────────────────────────────
class Collect {
  constructor(tpl, x, gy) {
    this.tpl   = tpl;
    this.w = 26; this.h = 26;
    const minY = gy - 180, maxY = gy - 36;
    this.baseY = rand(minY, maxY);
    this.y     = this.baseY; this.x = x;
    this.gone  = false;
    this.phase = rand(0, Math.PI * 2);
  }

  tick(spd) {
    this.x -= spd;
    this.phase += 0.065;
    this.y = this.baseY + Math.sin(this.phase) * 6;
  }

  get rect() { return { x: this.x, y: this.y, w: this.w, h: this.h }; }
  get offscreen() { return this.x + this.w < -10; }

  draw() {
    const cx = this.x + this.w / 2, cy = this.y + this.h / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.phase * 0.25);
    ctx.font = `${this.w + 2}px serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(this.tpl.emoji, 0, 0);
    ctx.restore();
  }
}

// ── SPAWN SYSTEM ───────────────────────────────────────────────────
function getRightEdge() {
  if (!game.enemies.length) return -Infinity;
  return Math.max(...game.enemies.map(e => e.x + e.w));
}

function trySpawn() {
  // ms cooldown gate
  if (game.spawnCD > 0) return;
  // pixel gap gate (speed-adaptive)
  const edge = getRightEdge();
  const gap  = 300 + game.speed * 28;
  if (edge > W - gap) return;

  // Filter enemies by current difficulty
  const pool = ENEMIES.filter(e => e.diff <= game.diffLv);
  const tpl  = pool[randInt(0, pool.length - 1)];
  game.enemies.push(new Enemy(tpl, game.GY));

  // Reset spawn cooldown (shrinks as game progresses)
  game.spawnCD = clamp(1700 - game.elapsed * 0.035, 800, 1700);

  // 55% chance: drop a collectible after the enemy
  if (Math.random() < 0.55) {
    const ct = COLLECTS[randInt(0, COLLECTS.length - 1)];
    game.collects.push(new Collect(ct, W + 50 + rand(180, 340), game.GY));
  }
  // 25% bonus solo coin/gem
  if (Math.random() < 0.25) {
    const ct = COLLECTS[randInt(0, 1)];
    game.collects.push(new Collect(ct, W + rand(80, 200), game.GY));
  }
}

// ── AABB ───────────────────────────────────────────────────────────
function hit(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x &&
         a.y < b.y + b.h && a.y + a.h > b.y;
}

// ── COLLISION ──────────────────────────────────────────────────────
function doCollisions() {
  const p  = game.player;
  const pr = p.rect;

  // vs enemies
  for (const e of game.enemies) {
    if (e.dead) continue;
    if (!hit(pr, e.rect)) continue;
    if (p.isInvincible) {
      e.dead = true;
      floats.emit(e.x + e.w / 2, e.y, '✨', { vy: -2, life: 30 });
      game.score += 30;
      continue;
    }
    e.wobble = 6;
    e.hp--;
    if (e.hp <= 0) {
      e.dead = true;
      floats.emit(e.x + e.w / 2, e.y, '💥', { vy: -2.5, life: 35, size: 28 });
    }
    p.hp--;
    p.hurt();
    game.noDamage = false;
    toast(p.hp <= 0 ? '😵 쓰러졌어요!' : '💔 아야!');
    updateHPBar();
    if (p.hp <= 0) { endGame(false); return; }
  }

  // vs collectibles (with magnet pull)
  for (const c of game.collects) {
    if (c.gone) continue;
    const cr = c.rect;

    // Magnet: pull towards player
    if (p.magnetT > 0) {
      const dx = (pr.x + pr.w / 2) - (cr.x + cr.w / 2);
      const dy = (pr.y + pr.h / 2) - (cr.y + cr.h / 2);
      if (Math.abs(dx) < 180 && Math.abs(dy) < 180) {
        c.x   += dx * 0.11;
        c.y   += dy * 0.11;
        c.baseY = c.y;
      }
    }

    if (!hit(pr, c.rect)) continue;
    c.gone = true;
    onCollect(c.tpl, c.x + c.w / 2, c.y + c.h / 2);
  }
}

function onCollect(tpl, cx, cy) {
  const mult = game.player.doubleT > 0 ? 2 : 1;
  game.score    += tpl.pts * mult;
  game.sessionCoins += tpl.coins * mult;
  floats.emit(cx, cy, tpl.emoji, { vy: -2.8, life: 40 });

  if (tpl.special === 'hp') {
    game.player.hp = Math.min(game.player.maxHp, game.player.hp + 1);
    updateHPBar();
    toast('❤️ HP 회복!');
  }
  if (tpl.special === 'star') {
    game.player.starT = 8000;
    toast('⭐ 무적!');
  }

  // Combo system
  const pl = game.player;
  pl.combo++;
  pl.comboT = 2400;
  if (pl.combo > game.combo) game.combo = pl.combo;
  if (pl.combo >= 3) floats.emit(cx, cy + 20, `×${pl.combo}`, { vy: -1.5, life: 35, size: 14 });

  updateHUD();
  checkAchievements();
}

// ── SHOP ITEM USE ──────────────────────────────────────────────────
function useShopItem(id) {
  const p = game.player;
  switch (id) {
    case 'cookie': p.hp = Math.min(p.maxHp, p.hp + 1); updateHPBar(); toast('🍪 HP 회복!'); break;
    case 'star':   p.starT   = 10000; toast('⭐ 무적 10s!'); break;
    case 'magnet': p.magnetT = 8000;  toast('🧲 자석 8s!');  break;
    case 'boots':  p.slowT   = 5000;  toast('👟 슬로우 5s!'); break;
    case 'double': p.doubleT = 8000;  toast('🔢 코인 2배!'); break;
  }
  updatePowerBar();
}

// ── ACHIEVEMENTS ──────────────────────────────────────────────────
function checkAchievements() {
  for (const a of ACHIEVEMENTS) {
    if (game.unlockedAch.has(a.id)) continue;
    if (!a.check(game)) continue;
    game.unlockedAch.add(a.id);
    Store.set('ach', [...game.unlockedAch]);
    toast(`${a.icon} ${a.label}`);
  }
}

// ── DRAW BACKGROUND ────────────────────────────────────────────────
function drawBg() {
  // Sky gradient – shifts slightly based on elapsed time (dusk feel)
  const t   = Math.min(game.elapsed / 120000, 1); // 0→1 over 2min
  const sky = ctx.createLinearGradient(0, 0, 0, GY);
  sky.addColorStop(0, `hsl(${210 - t * 30},${70 - t * 20}%,${90 - t * 15}%)`);
  sky.addColorStop(1, `hsl(${300 - t * 40},${40 - t * 10}%,${95 - t * 10}%)`);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Cloud layer
  cloudLayer.draw();

  // Ground
  const grd = ctx.createLinearGradient(0, GY, 0, H);
  grd.addColorStop(0.00, `hsl(${150 - t * 20},${65 - t * 10}%,${72 - t * 10}%)`);
  grd.addColorStop(0.06, `hsl(${145 - t * 20},${55 - t * 10}%,${58 - t * 8}%)`);
  grd.addColorStop(0.30, `hsl(${140 - t * 20},${48 - t * 8}%,${44 - t * 8}%)`);
  grd.addColorStop(1.00, `hsl(${135 - t * 20},${40 - t * 6}%,${28 - t * 5}%)`);
  ctx.fillStyle = grd;
  ctx.fillRect(0, GY, W, H - GY);

  // Ground highlight
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(0, GY, W, 3);

  // Scrolling ground dots
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  const dot = ((-game.bgOff % 44) + 44) % 44;
  for (let x = dot - 44; x < W + 44; x += 44) {
    ctx.beginPath(); ctx.arc(x, GY + 14, 4.5, 0, Math.PI * 2); ctx.fill();
  }

  // Scenery layer
  sceneLayer.draw();
}

// ── HUD UPDATE ─────────────────────────────────────────────────────
function updateHPBar() {
  const p = game.player; if (!p) return;
  const pct = (p.hp / p.maxHp) * 100;
  document.getElementById('hpBar').style.width = pct + '%';
  document.getElementById('hpBar').closest('[role=progressbar]').setAttribute('aria-valuenow', p.hp);
}

function updateXPBar() {
  const pct = Math.min((game.score % 500) / 500, 1) * 100;
  document.getElementById('xpBar').style.width = pct + '%';
}

function updateHUD() {
  document.getElementById('hudScore').textContent = String(Math.floor(game.score)).padStart(6, '0');
  document.getElementById('hudCoins').textContent = game.sessionCoins;
  document.getElementById('hudLevel').textContent = `LV.${game.diffLv + 1}`;
}

function updatePowerBar() {
  const bar = document.getElementById('powerBar');
  const p   = game.player;
  if (!p) { bar.innerHTML = ''; return; }
  const chips = [];
  if (p.starT   > 0) chips.push(`<div class="pow-chip pow-chip--star">⭐ ${(p.starT   / 1000).toFixed(1)}s</div>`);
  if (p.magnetT > 0) chips.push(`<div class="pow-chip pow-chip--magnet">🧲 ${(p.magnetT / 1000).toFixed(1)}s</div>`);
  if (p.slowT   > 0) chips.push(`<div class="pow-chip pow-chip--slow">👟 ${(p.slowT   / 1000).toFixed(1)}s</div>`);
  if (p.doubleT > 0) chips.push(`<div class="pow-chip pow-chip--star">🔢 ${(p.doubleT / 1000).toFixed(1)}s</div>`);
  bar.innerHTML = chips.join('');
}

// ── TOAST ──────────────────────────────────────────────────────────
let toastTimer = 0;
function toast(msg) {
  clearTimeout(toastTimer);
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

// ── SCREENS ────────────────────────────────────────────────────────
function showScreen(name) {
  ['titleScreen','gameoverScreen','shopScreen'].forEach(id => {
    const el = document.getElementById(id);
    el.classList.toggle('hidden', id !== name);
  });
  document.getElementById('hud').style.display = name ? 'none' : 'flex';
  document.getElementById('mobileHint').style.display = name ? 'none' : 'block';
  document.getElementById('powerBar').innerHTML = '';
}

// ── GLOBAL API (HTML onclick) ───────────────────────────────────────
window.showTitle = () => { showScreen('titleScreen'); };

window.showShop  = () => {
  renderShop();
  showScreen('shopScreen');
};

window.selectPet = el => {
  document.querySelectorAll('.pet-card').forEach(c => {
    c.classList.remove('selected');
    c.setAttribute('aria-checked', 'false');
  });
  el.classList.add('selected');
  el.setAttribute('aria-checked', 'true');
  game.selectedPet = el.dataset.pet;
};

window.startGame = () => {
  cancelAnimationFrame(game.raf);
  const pk  = game.selectedPet || 'hamster';
  const cfg = PETS[pk];

  Object.assign(game, {
    state: 'playing',
    score: 0, sessionCoins: 0,
    speed: cfg.spdBase,
    elapsed: 0, diffLv: 0,
    enemies: [], collects: [],
    spawnCD: 1200,
    GY,
    bgOff: 0,
    combo: 0,
    noDamage: true,
    milestone: 0,
  });

  game.player = new Player(pk, GY);
  cloudLayer  = new BgLayer(6,  H * 0.03, H * 0.35, 0.25, ['☁️','🌤️'], [28, 54]);
  sceneLayer  = new BgLayer(12, GY - 65,  GY - 5,   0.70, BG_DECOR,    [16, 28]);
  floats      = new FloatTextPool(60);

  // HUD init
  document.getElementById('hudAvatar').textContent = cfg.emoji;
  document.getElementById('hudName').textContent   = cfg.name;
  updateHPBar(); updateXPBar(); updateHUD();
  showScreen(null);

  game.lastTS = performance.now();
  game.raf    = requestAnimationFrame(loop);
};

window.buyItem = (id, cost) => {
  if (game.totalCoins < cost) { toast('코인이 부족해요 😢'); return; }
  game.totalCoins -= cost;
  Store.set('coins', game.totalCoins);
  document.getElementById('shopCoins').textContent = game.totalCoins;
  // If mid-game, apply immediately
  if (game.state === 'playing') useShopItem(id);
  else toast(`${SHOP.find(s=>s.id===id).icon} 구매 완료!`);
  renderShop();
};

function renderShop() {
  document.getElementById('shopCoins').textContent = game.totalCoins;
  document.getElementById('shopGrid').innerHTML = SHOP.map(it => `
    <div class="shop-item ${game.totalCoins < it.cost ? 'disabled' : ''}"
         role="listitem"
         onclick="buyItem('${it.id}',${it.cost})"
         aria-label="${it.name} ${it.cost}코인">
      <span class="shop-item__icon">${it.icon}</span>
      <span class="shop-item__name">${it.name}</span>
      <span class="shop-item__desc">${it.desc}</span>
      <span class="shop-item__cost">🪙 ${it.cost}</span>
    </div>`).join('');
}

function endGame(won) {
  game.state = 'dead';
  cancelAnimationFrame(game.raf);

  const fs = Math.floor(game.score);
  const isNew = fs > game.hiscore;
  if (isNew) { game.hiscore = fs; Store.set('hiscore', fs); }

  game.totalCoins += game.sessionCoins;
  Store.set('coins', game.totalCoins);

  const pet = game.player.cfg;
  document.getElementById('resultPet').textContent    = pet.emoji;
  document.getElementById('resultTitle').textContent  = won ? '클리어! 🎉' : '쓰러졌어요... 😢';
  document.getElementById('resultTitle').className    = 'result-title result-title--' + (won ? 'win' : 'lose');
  document.getElementById('rScore').textContent       = String(fs).padStart(6, '0');
  document.getElementById('rCoins').textContent       = game.sessionCoins;
  document.getElementById('rBest').textContent        = game.hiscore;
  const badge = document.getElementById('bestBadge');
  badge.classList.toggle('hidden', !isNew);

  showScreen('gameoverScreen');
}

// ── MAIN LOOP ──────────────────────────────────────────────────────
function loop(ts) {
  if (game.state !== 'playing') return;

  const dt = Math.min(ts - game.lastTS, 50);
  game.lastTS = ts;

  // Speed ramp (slows if player has boots)
  const slowMult = game.player.slowT > 0 ? 0.58 : 1;
  game.speed   = Math.min(game.player.cfg.spdBase + game.elapsed * 0.00055, 13) * slowMult;
  game.elapsed += dt;
  game.diffLv   = Math.floor(game.elapsed / 12000); // level up every 12s
  game.score   += game.speed * 0.032 * (dt / 16);
  game.bgOff   += game.speed;

  // Spawn
  game.spawnCD = Math.max(0, game.spawnCD - dt);
  trySpawn();

  // Tick
  game.player.tick(dt);
  floats.tick();
  cloudLayer.tick(game.speed);
  sceneLayer.tick(game.speed);
  game.enemies.forEach(e => e.tick(game.speed));
  game.collects.forEach(c => c.tick(game.speed));
  game.enemies  = game.enemies.filter(e => !e.gone && !e.dead);
  game.collects = game.collects.filter(c => !c.offscreen && !c.gone);

  doCollisions();

  updateHUD(); updateXPBar(); updatePowerBar();
  checkAchievements();

  // Milestone toasts every 15s
  const ms = Math.floor(game.elapsed / 15000);
  if (ms > game.milestone) {
    game.milestone = ms;
    toast(`🎉 ${ms * 15}초 돌파!`);
  }

  // Draw
  ctx.clearRect(0, 0, W, H);
  drawBg();
  floats.draw();
  game.collects.forEach(c => c.draw());
  game.enemies.forEach(e => e.draw());
  game.player.draw();

  game.raf = requestAnimationFrame(loop);
}

// ── IDLE LOOP (screens) ────────────────────────────────────────────
function idleLoop() {
  if (game.state === 'playing') return;
  ctx.clearRect(0, 0, W, H);
  cloudLayer.tick(3);
  sceneLayer.tick(3);
  game.bgOff += 3;
  drawBg();
  requestAnimationFrame(idleLoop);
}

// ── INPUT ──────────────────────────────────────────────────────────
function onJump() {
  if (game.state !== 'playing') return;
  const r = game.player.jump();
  if (r) floats.emit(game.player.x + game.player.w / 2, game.player.y + game.player.h, '💨', { vy: 0.8, life: 18, size: 14 });
}
function onSlide() { if (game.state === 'playing') game.player.slide(); }

window.addEventListener('keydown', e => {
  if (['Space','ArrowUp','KeyW'].includes(e.code)) { e.preventDefault(); onJump(); }
  if (['ArrowDown','KeyS'].includes(e.code))       { e.preventDefault(); onSlide(); }
});

let _ty = 0, _tt = 0;
window.addEventListener('touchstart', e => { _ty = e.touches[0].clientY; _tt = Date.now(); }, { passive: true });
window.addEventListener('touchend',   e => {
  if (game.state !== 'playing') return;
  const dy = e.changedTouches[0].clientY - _ty;
  Date.now() - _tt < 400 && dy > 35 ? onSlide() : onJump();
}, { passive: true });

// ── SERVICE WORKER ─────────────────────────────────────────────────
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

// ── MODULE-LEVEL VARS (set after game init for TDZ safety) ─────────
let floats     = new FloatTextPool(60);
let cloudLayer = new BgLayer(6,  H * 0.03, H * 0.35, 0.25, ['☁️','🌤️'], [28, 54]);
let sceneLayer = new BgLayer(12, GY - 65,  GY - 5,   0.70, BG_DECOR,    [16, 28]);

// ── INIT ───────────────────────────────────────────────────────────
game = {
  state: 'start',
  score: 0, sessionCoins: 0,
  hiscore: Store.get('hiscore', 0),
  totalCoins: Store.get('coins', 0),
  speed: 5, elapsed: 0, diffLv: 0,
  enemies: [], collects: [],
  player: null,
  spawnCD: 0, bgOff: 0,
  combo: 0, noDamage: true,
  unlockedAch: new Set(Store.get('ach', [])),
  selectedPet: 'hamster',
  GY, lastTS: 0, raf: null,
  milestone: 0,
};

showScreen('titleScreen');
requestAnimationFrame(idleLoop);

})();
