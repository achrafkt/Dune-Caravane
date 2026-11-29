// =============================================================================
// Dune — un obstacle « mou »
// -----------------------------------------------------------------------------
// Immobile (pas un Vehicle). Disque de centre `pos` et de rayon `r`, comme un
// rocher pour Vehicle.avoid, mais PAS pour Vehicle.collide : on peut la traverser.
//   • Les chameaux la contournent (avoid sur la liste des dunes).
//   • Le guide peut la traverser, lentement : frottement duneDrag (plus fort
//     que le sable mou). S'il le fait, la file qui suit sa piste doit la
//     contourner : elle s'étire.
// Peinte une fois dans le décor en barkhane vue de dessus : un croissant dont
// le dos (face au vent) monte en pente douce jusqu'à une crête vive ; derrière
// la crête, la face d'avalanche ombrée, et deux cornes qui filent sous le vent.
// =============================================================================

class Dune {
  constructor(x, y, r) {
    this.pos = createVector(x, y);
    this.r = r;
    this.angle = random(-0.4, 0.4) + 0.9; // sens du vent (comme les traînées du décor)
  }

  contains(p) {
    return Vehicle.distSq(p, this.pos) < this.r * this.r;
  }

  // Croissant dans le repère de la dune (vent vers +x) : arc extérieur (dos),
  // puis arc intérieur (creux sous le vent) parcouru en sens inverse
  static _crescent(g, r, inner) {
    g.beginShape();
    for (let i = 0; i <= 24; i++) {
      const a = map(i, 0, 24, HALF_PI * 1.15, HALF_PI * 2.85);
      g.vertex(Math.cos(a) * r, Math.sin(a) * r * 0.92);
    }
    for (let i = 24; i >= 0; i--) {
      const a = map(i, 0, 24, HALF_PI * 1.15, HALF_PI * 2.85);
      g.vertex(r * inner + Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.62);
    }
    g.endShape(CLOSE);
  }

  paint(g) {
    const r = this.r;
    g.push();
    g.translate(this.pos.x, this.pos.y);
    g.rotate(this.angle);
    // Le croissant est décalé sous le vent et agrandi pour remplir le disque
    // de collision (centré sur pos) que les chameaux contournent
    g.translate(r * 0.22, 0);
    g.scale(1.12);
    g.noStroke();
    // Ombre portée (vers le bas à gauche dans le monde)
    g.push();
    g.rotate(-this.angle);
    g.translate(-r * 0.14, r * 0.16);
    g.rotate(this.angle);
    g.fill(105, 78, 100, 45);
    Dune._crescent(g, r * 1.04, 0.42);
    g.pop();
    // Dos de la dune : du pied (sable) vers la crête (plus clair)
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      g.fill(lerp(224, 248, t), lerp(160, 206, t), lerp(100, 146, t), 200);
      Dune._crescent(g, r * (1 - t * 0.12), 0.42 + t * 0.06);
    }
    // Face d'avalanche, ombrée, dans le creux du croissant
    g.fill(188, 118, 70, 150);
    g.beginShape();
    for (let i = 0; i <= 24; i++) {
      const a = map(i, 0, 24, HALF_PI * 1.15, HALF_PI * 2.85);
      g.vertex(r * 0.42 + Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.62);
    }
    for (let i = 24; i >= 0; i--) {
      const a = map(i, 0, 24, HALF_PI * 1.3, HALF_PI * 2.7);
      g.vertex(r * 0.6 + Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.42);
    }
    g.endShape(CLOSE);
    // Crête : ligne claire et nette entre le dos et la face d'avalanche
    g.noFill();
    g.stroke(255, 232, 188, 190);
    g.strokeWeight(2.2);
    g.beginShape();
    for (let i = 2; i <= 22; i++) {
      const a = map(i, 0, 24, HALF_PI * 1.15, HALF_PI * 2.85);
      g.vertex(r * 0.42 + Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.62);
    }
    g.endShape();
    // Rides sur le dos, perpendiculaires au vent
    g.stroke(204, 138, 84, 100);
    g.strokeWeight(1.2);
    for (let i = 0; i < 9; i++) {
      const u = random(-0.85, -0.35) * r;
      const v = random(-0.55, 0.55) * r;
      g.line(u, v - 6, u + 2, v + 6);
    }
    g.pop();
  }
}
