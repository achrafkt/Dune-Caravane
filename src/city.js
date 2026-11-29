// =============================================================================
// City — une ville fortifiée (départ A ou arrivée B)
// -----------------------------------------------------------------------------
// Immobile (pas un Vehicle). Vue de dessus : remparts ocre avec créneaux, tours
// d'angle, une porte sur un côté, cour intérieure avec tentes, puits et palmier.
// Elle est peinte UNE fois dans le décor pré-rendu (DesertMap), comme les rochers.
//
// Collision : les remparts et les tentes sont des Obstacle invisibles (cercles)
// alignés le long des murs ; la porte est une ouverture de GATE px. Ils sont
// donc bloquants pour avoid et collide, exactement comme les rochers.
// Le rectangle (x, y, w, h) est l'enceinte, murs compris.
// =============================================================================

class City {
  static WALL = 20;   // épaisseur des remparts (px)
  static GATE = 140;  // largeur de la porte (px)
  static W = 320;
  static H = 360;
  // Toiles de tente : [clair, foncé] (crème/brun, rouge/crème, indigo/crème)
  static TENTS = [[[236, 226, 204], [150, 96, 60]], [[184, 64, 48], [236, 222, 196]],
    [[58, 70, 128], [232, 220, 196]]];

  // side : côté de la porte, 'east' (vers +x) ou 'west' (vers −x)
  constructor(x, y, side, label) {
    this.x = x;
    this.y = y;
    this.w = City.W;
    this.h = City.H;
    this.side = side;
    this.label = label;
    const T = City.WALL;
    const cy = y + this.h / 2;
    // Milieu de la porte, sur l'axe du mur
    this.gate = createVector(side === 'east' ? x + this.w - T / 2 : x + T / 2, cy);
    this.center = createVector(x + this.w / 2, cy);

    // Murs (axe central) : [x1, y1, x2, y2] ; le côté de la porte est coupé en deux
    const l = x + T / 2, r = x + this.w - T / 2, t = y + T / 2, b = y + this.h - T / 2;
    const g0 = cy - City.GATE / 2, g1 = cy + City.GATE / 2;
    const gx = side === 'east' ? r : l;
    const fx = side === 'east' ? l : r;
    this.segments = [[l, t, r, t], [l, b, r, b], [fx, t, fx, b], [gx, t, gx, g0], [gx, g1, gx, b]];

    // Décor de la cour (positions tirées avec la graine de la carte) : côté opposé à la porte
    this.tents = [];
    const slots = [[0.26, 0.2], [0.26, 0.8], [0.55, 0.16], [0.55, 0.84]];
    for (const [u, v] of slots) {
      const px = side === 'east' ? x + T + u * (this.w - 2 * T) : x + this.w - T - u * (this.w - 2 * T);
      this.tents.push({ x: px, y: y + T + v * (this.h - 2 * T), a: random(-0.25, 0.25),
        colors: random(City.TENTS) });
    }
    const wu = 0.2;
    this.well = createVector(side === 'east' ? x + T + wu * (this.w - 2 * T) : x + this.w - T - wu * (this.w - 2 * T), cy);
    this.palm = createVector(this.well.x + (side === 'east' ? 70 : -70), cy - 60);
  }

  // Obstacles invisibles : remparts, tours, tentes, puits
  makeObstacles() {
    const obs = [];
    for (const [x1, y1, x2, y2] of this.segments) {
      const len = Math.hypot(x2 - x1, y2 - y1);
      const n = Math.max(1, Math.ceil(len / 16));
      for (let i = 0; i <= n; i++) {
        obs.push(new Obstacle(lerp(x1, x2, i / n), lerp(y1, y2, i / n), 13, false, true));
      }
    }
    for (const t of this.tents) obs.push(new Obstacle(t.x, t.y, 20, false, true));
    obs.push(new Obstacle(this.well.x, this.well.y, 14, false, true));
    return obs;
  }

  // Le point p est-il dans la cour (à l'intérieur des remparts) ?
  contains(p) {
    const T = City.WALL;
    return p.x > this.x + T && p.x < this.x + this.w - T && p.y > this.y + T && p.y < this.y + this.h - T;
  }

  // ---------------------------------------------------------------------------
  // Peinture dans le décor (une seule fois)
  // ---------------------------------------------------------------------------

  _strokeWalls(g, dx, dy) {
    for (const [x1, y1, x2, y2] of this.segments) g.line(x1 + dx, y1 + dy, x2 + dx, y2 + dy);
  }

  paint(g) {
    const T = City.WALL;
    const { x, y, w, h } = this;

    // Ombre des remparts, vers le bas à gauche comme celle des rochers
    g.noFill();
    g.stroke(105, 78, 100, 75);
    g.strokeWeight(T + 6);
    this._strokeWalls(g, -9, 11);

    // Cour en terre battue, plus claire que le sable
    g.noStroke();
    g.fill(244, 212, 162);
    g.rect(x + T / 2, y + T / 2, w - T, h - T);
    g.fill(226, 180, 120, 90);
    for (let i = 0; i < 40; i++) {
      g.ellipse(random(x + T, x + w - T), random(y + T, y + h - T), random(10, 40), random(6, 20));
    }
    // Chemin damé de la porte vers le centre
    g.fill(232, 192, 136, 160);
    const px0 = this.side === 'east' ? this.center.x : x + T;
    g.rect(px0, this.gate.y - City.GATE * 0.3, w / 2 - T, City.GATE * 0.6, 8);

    this._paintWell(g);
    for (const t of this.tents) this._paintTent(g, t);
    this._paintPalm(g);

    // Remparts : contour foncé, masse ocre, arête claire
    g.strokeCap(SQUARE);
    g.stroke(140, 76, 40);
    g.strokeWeight(T + 4);
    this._strokeWalls(g, 0, 0);
    g.stroke(214, 150, 84);
    g.strokeWeight(T);
    this._strokeWalls(g, 0, 0);
    g.stroke(236, 182, 116);
    g.strokeWeight(4);
    this._strokeWalls(g, 1.5, -1.5);
    g.strokeCap(ROUND);

    // Créneaux : petits merlons clairs le long des murs
    g.stroke(140, 76, 40);
    g.strokeWeight(1);
    g.fill(240, 190, 124);
    for (const [x1, y1, x2, y2] of this.segments) {
      const len = Math.hypot(x2 - x1, y2 - y1);
      const n = Math.floor(len / 15);
      for (let i = 1; i < n; i++) {
        g.rect(lerp(x1, x2, i / n) - 3.5, lerp(y1, y2, i / n) - 3.5, 7, 7, 1);
      }
    }

    // Tours d'angle
    const l = x + T / 2, r = x + w - T / 2, t = y + T / 2, b = y + h - T / 2;
    for (const [cx, cy] of [[l, t], [r, t], [l, b], [r, b]]) this._paintTower(g, cx, cy, 50);

    // Porte : deux tours carrées, seuil sombre, battants de bois ouverts
    const gx = this.gate.x;
    const g0 = this.gate.y - City.GATE / 2;
    const g1 = this.gate.y + City.GATE / 2;
    // Seuil : sol de terre battue (couleur du chemin) pour que la porte se lise ouverte
    g.noStroke();
    g.fill(236, 198, 142);
    g.rect(gx - T / 2 - 2, g0, T + 4, City.GATE);
    g.stroke(200, 150, 96, 150);
    g.strokeWeight(2);
    g.line(gx - T / 2 - 2, this.gate.y - 22, gx + T / 2 + 2, this.gate.y - 22);
    g.line(gx - T / 2 - 2, this.gate.y + 22, gx + T / 2 + 2, this.gate.y + 22);
    const inward = this.side === 'east' ? -1 : 1;
    g.stroke(70, 44, 26);
    g.strokeWeight(1.5);
    g.fill(122, 78, 40);
    g.rect(Math.min(gx, gx + inward * 34), g0 + 2, 34, 8, 2);
    g.rect(Math.min(gx, gx + inward * 34), g1 - 10, 34, 8, 2);
    for (const gy of [g0, g1]) {
      g.stroke(140, 76, 40);
      g.strokeWeight(2);
      g.fill(214, 150, 84);
      g.rect(gx - 19, gy - 19, 38, 38, 3);
      g.noStroke();
      g.fill(236, 182, 116);
      g.rect(gx - 12, gy - 12, 24, 24, 2);
    }

    // Nom de la ville au-dessus des remparts
    g.noStroke();
    g.fill(92, 50, 24);
    g.textAlign(CENTER, BOTTOM);
    g.textStyle(BOLD);
    g.textSize(26);
    g.text(this.label, x + w / 2, y - 18);
  }

  _paintTower(g, cx, cy, d) {
    g.noStroke();
    g.fill(105, 78, 100, 75);
    g.circle(cx - 9, cy + 11, d + 4);
    g.stroke(140, 76, 40);
    g.strokeWeight(2);
    g.fill(214, 150, 84);
    g.circle(cx, cy, d);
    g.fill(236, 184, 118);
    g.circle(cx + 1, cy - 1, d * 0.66);
    g.noStroke();
    g.fill(140, 76, 40);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TWO_PI;
      g.rect(cx + Math.cos(a) * d * 0.41 - 2.5, cy + Math.sin(a) * d * 0.41 - 2.5, 5, 5);
    }
  }

  // Tente vue de dessus : deux pans (clair / ombré) de part et d'autre du faîte
  _paintTent(g, t) {
    const [c1, c2] = t.colors;
    g.push();
    g.translate(t.x, t.y);
    g.rotate(t.a);
    g.noStroke();
    g.fill(105, 78, 100, 70);
    g.rect(-27, -15, 50, 36, 3);
    // Haubans et piquets
    g.stroke(110, 80, 50);
    g.strokeWeight(1);
    for (const [ax, ay] of [[-22, -17], [22, -17], [-22, 17], [22, 17]]) {
      g.line(ax, ay, ax * 1.25, ay * 1.45);
    }
    g.stroke(70, 44, 26);
    g.strokeWeight(1.5);
    g.fill(c1[0], c1[1], c1[2]);
    g.rect(-23, -17, 46, 17, 2, 2, 0, 0);
    g.fill(c1[0] * 0.8, c1[1] * 0.8, c1[2] * 0.8);
    g.rect(-23, 0, 46, 17, 0, 0, 2, 2);
    // Bandes de couleur et faîte
    g.stroke(c2[0], c2[1], c2[2]);
    g.strokeWeight(3);
    for (const sx of [-12, 0, 12]) g.line(sx, -16, sx, 16);
    g.stroke(70, 44, 26);
    g.strokeWeight(2);
    g.line(-24, 0, 24, 0);
    g.pop();
  }

  _paintWell(g) {
    const p = this.well;
    g.noStroke();
    g.fill(105, 78, 100, 75);
    g.circle(p.x - 4, p.y + 5, 30);
    g.stroke(110, 80, 60);
    g.strokeWeight(2);
    g.fill(196, 170, 140);
    g.circle(p.x, p.y, 28);
    g.fill(40, 70, 90);
    g.circle(p.x, p.y, 15);
    g.noStroke();
    g.fill(120, 170, 190, 160);
    g.ellipse(p.x + 2, p.y - 2, 6, 3);
  }

  // Palmier vu de dessus : palmes rayonnantes autour du cœur
  _paintPalm(g) {
    const p = this.palm;
    g.noStroke();
    g.fill(105, 78, 100, 70);
    g.circle(p.x - 10, p.y + 12, 64);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TWO_PI + random(-0.15, 0.15);
      const len = random(26, 34);
      g.push();
      g.translate(p.x, p.y);
      g.rotate(a);
      g.stroke(50, 92, 36);
      g.strokeWeight(1.2);
      g.fill(i % 2 ? 86 : 104, i % 2 ? 146 : 162, i % 2 ? 58 : 70);
      g.ellipse(len / 2, 0, len, 11);
      g.stroke(60, 104, 40);
      g.line(3, 0, len - 2, 0);
      g.pop();
    }
    g.stroke(70, 44, 26);
    g.strokeWeight(1.2);
    g.fill(120, 82, 46);
    g.circle(p.x, p.y, 9);
  }
}
