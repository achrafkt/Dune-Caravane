// =============================================================================
// Dust — poussière soulevée par les chameaux qui courent (effet visuel)
// -----------------------------------------------------------------------------
// Chaque bouffée est posée au sol, derrière les pattes arrière : elle ne se
// déplace pas (ce n'est donc pas un Vehicle), elle grossit et s'efface.
// Réserve fixe de bouffées réutilisées en anneau : aucune allocation par frame.
// Coordonnées MONDE (dessinée entre camera.apply et pop, sous les chameaux).
// =============================================================================

class Dust {
  static SIZE = 220;     // bouffées en réserve
  static BEHIND = 18;    // distance derrière le centre du véhicule (px)

  constructor() {
    this.puffs = [];
    for (let i = 0; i < Dust.SIZE; i++) this.puffs.push({ x: 0, y: 0, r: 0, age: 0, life: 0 });
    this.next = 0;
  }

  clear() {
    for (const p of this.puffs) p.life = 0;
  }

  emit(x, y, r, life) {
    const p = this.puffs[this.next];
    this.next = (this.next + 1) % Dust.SIZE;
    p.x = x;
    p.y = y;
    p.r = r;
    p.age = 0;
    p.life = life;
  }

  // Une bouffée toutes les `every` frames si le véhicule va plus vite que minSpeed
  // (phase décalée par `id` pour que toute la file ne fume pas en même temps)
  emitFrom(v, minSpeed, every, id) {
    if (v.vel.magSq() < minSpeed * minSpeed) return;
    if ((frameCount + id * 3) % every !== 0) return;
    const h = v.heading;
    const side = random(-6, 6);
    this.emit(v.pos.x - Math.cos(h) * Dust.BEHIND - Math.sin(h) * side,
      v.pos.y - Math.sin(h) * Dust.BEHIND + Math.cos(h) * side,
      random(7, 11), random(28, 42));
  }

  update() {
    for (const p of this.puffs) {
      if (p.life <= 0) continue;
      if (++p.age >= p.life) p.life = 0;
    }
  }

  show() {
    push();
    noStroke();
    for (const p of this.puffs) {
      if (p.life <= 0) continue;
      const t = p.age / p.life;
      fill(196, 148, 92, 135 * (1 - t));
      circle(p.x, p.y, p.r * (1 + 1.6 * t));
    }
    pop();
  }
}
