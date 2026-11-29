// =============================================================================
// SoftSand — une zone de sable mou
// -----------------------------------------------------------------------------
// Immobile (pas un Vehicle). Disque de centre `pos` et de rayon `r`.
// Tout véhicule dont le centre est dedans subit une force de FROTTEMENT
// opposée à sa vitesse (Vehicle.friction, appliquée par applyForce) :
//   f = −softDrag × vel
// À l'équilibre, la force de pilotage (≤ maxForce) compense le frottement :
// vitesse ≈ maxForce / softDrag. Les chameaux (maxForce 0,15) ralentissent
// donc plus que le guide (0,25) : une file qui traverse s'étire, et risque de
// casser. C'est voulu.
// Peinte une fois dans le décor : sable plus sombre et rides parallèles.
// =============================================================================

class SoftSand {
  constructor(x, y, r) {
    this.pos = createVector(x, y);
    this.r = r;
    this.angle = random(TWO_PI); // orientation des rides
  }

  contains(p) {
    return Vehicle.distSq(p, this.pos) < this.r * this.r;
  }

  paint(g) {
    const { x, y } = this.pos;
    const r = this.r;
    g.noStroke();
    // Tache sombre aux bords fondus : disques concentriques transparents
    for (let i = 6; i >= 1; i--) {
      g.fill(196, 128, 78, 18);
      g.ellipse(x + random(-6, 6), y + random(-6, 6), (r * 2 * (0.7 + i * 0.06)), (r * 2 * (0.62 + i * 0.06)));
    }
    g.fill(214, 150, 98, 60);
    g.ellipse(x, y, r * 1.6, r * 1.45);
    // Rides : petites vagues parallèles, sombres avec un liseré clair
    const ca = Math.cos(this.angle);
    const sa = Math.sin(this.angle);
    g.noFill();
    for (let i = 0; i < Math.floor(r * 0.35); i++) {
      const d = Math.sqrt(random()) * r * 0.85;
      const a = random(TWO_PI);
      const cx = x + Math.cos(a) * d;
      const cy = y + Math.sin(a) * d;
      const len = random(18, 34);
      for (const [dy, col] of [[0, [176, 108, 62, 110]], [2, [252, 222, 176, 90]]]) {
        g.stroke(col[0], col[1], col[2], col[3]);
        g.strokeWeight(1.6);
        g.beginShape();
        for (let t = -1; t <= 1.001; t += 0.25) {
          const u = t * len * 0.5;
          const v = Math.sin(t * Math.PI) * 2.5 + dy;
          g.vertex(cx + ca * u - sa * v, cy + sa * u + ca * v);
        }
        g.endShape();
      }
    }
  }
}
