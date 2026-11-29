// =============================================================================
// Obstacle — un rocher du désert
// -----------------------------------------------------------------------------
// Immobile : ce n'est donc pas un Vehicle. Pour l'évitement (Vehicle.avoid) et la
// collision (Vehicle.collide), un rocher est un CERCLE de centre `pos` et de
// rayon `r`. Sa forme dessinée est un galet irrégulier qui remplit presque ce cercle.
// Le rocher est peint une seule fois dans le décor pré-rendu (DesertMap) :
// il ne coûte rien pendant la boucle de jeu.
// =============================================================================

class Obstacle {
  // hidden : obstacle invisible (ex. remparts d'une ville, dessinés par City)
  constructor(x, y, r, plant = false, hidden = false) {
    this.pos = createVector(x, y);
    this.r = r;
    this.plant = plant;
    this.hidden = hidden;
    // Forme : rayon irrégulier par sommet, allongement, orientation, teinte
    this.jag = [];
    // Le galet remplit presque tout le cercle de collision : ce qu'on voit bloque
    for (let i = 0; i < 11; i++) this.jag.push(random(0.9, 1.0));
    this.aspect = random(0.86, 1.0);
    this.angle = random(TWO_PI);
    this.tint = random();
  }

  // Galet irrégulier centré en (cx, cy), à l'échelle s du rayon, dans le graphique g
  _blob(g, cx, cy, s) {
    const n = this.jag.length;
    const c = Math.cos(this.angle);
    const sn = Math.sin(this.angle);
    g.beginShape();
    // n + 3 sommets : le premier et les deux derniers ferment la courbe
    for (let i = 0; i < n + 3; i++) {
      const k = i % n;
      const a = (k / n) * TWO_PI;
      const rr = this.r * s * this.jag[k];
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr * this.aspect;
      g.curveVertex(cx + px * c - py * sn, cy + px * sn + py * c);
    }
    g.endShape(CLOSE);
  }

  // Ombre portée gris-violet, vers le bas à gauche (lumière en haut à droite)
  paintShadow(g) {
    if (this.hidden) return;
    g.noStroke();
    g.fill(105, 78, 100, 75);
    this._blob(g, this.pos.x - this.r * 0.32, this.pos.y + this.r * 0.38, 1.04);
  }

  // Corps du rocher : bord sombre, masse orangée, reflet, coups de pinceau
  paintBody(g) {
    if (this.hidden) return;
    const r = this.r;
    const x = this.pos.x;
    const y = this.pos.y;
    g.noStroke();
    g.fill(146, 78, 42);
    this._blob(g, x, y, 1.0);
    g.fill(lerp(214, 236, this.tint), lerp(128, 160, this.tint), lerp(62, 88, this.tint));
    this._blob(g, x + r * 0.03, y - r * 0.05, 0.86);
    g.fill(250, 196, 120, 130);
    this._blob(g, x + r * 0.16, y - r * 0.2, 0.5);
    // Petites touches sombres (texture de la pierre)
    g.stroke(170, 92, 48, 110);
    g.strokeWeight(2);
    for (let i = 0; i < 5; i++) {
      const a = random(TWO_PI);
      const d = random(0.15, 0.6) * r;
      const px = x + Math.cos(a) * d;
      const py = y + Math.sin(a) * d * this.aspect;
      const l = random(3, 7);
      g.line(px, py, px + l, py + random(-2, 2));
    }
    // Gravillons au pied du rocher
    g.noStroke();
    g.fill(150, 75, 45, 170);
    for (let i = 0; i < 7; i++) {
      const a = random(TWO_PI);
      const d = r * random(1.05, 1.45);
      g.circle(x + Math.cos(a) * d, y + Math.sin(a) * d, random(1.5, 3.5));
    }
  }

  // Touffe de feuilles vertes posée sur le rocher
  paintPlant(g) {
    if (!this.plant || this.hidden) return;
    const a0 = random(TWO_PI);
    const cx = this.pos.x + Math.cos(a0) * this.r * 0.45;
    const cy = this.pos.y + Math.sin(a0) * this.r * 0.45;
    const n = floor(random(6, 10));
    for (let i = 0; i < n; i++) {
      const a = random(TWO_PI);
      const len = random(9, 17);
      const ex = cx + Math.cos(a) * len;
      const ey = cy + Math.sin(a) * len;
      g.stroke(60, 105, 40);
      g.strokeWeight(1.5);
      g.line(cx, cy, ex, ey);
      g.noStroke();
      const shade = random();
      g.fill(lerp(70, 135, shade), lerp(125, 185, shade), lerp(40, 75, shade));
      g.push();
      g.translate(ex, ey);
      g.rotate(a);
      g.ellipse(0, 0, random(10, 14), random(5, 7));
      g.pop();
    }
  }
}
