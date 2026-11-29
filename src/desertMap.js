// =============================================================================
// DesertMap — la carte d'un niveau : villes, rochers (obstacles) et décor peint
// -----------------------------------------------------------------------------
// Génération à partir de la graine du niveau : un niveau est toujours le même.
//   • Ville A à gauche (porte à l'est) : la caravane part en file devant sa porte.
//   • Ville B à droite (porte à l'ouest), à une hauteur tirée au hasard : le but.
//   • Entre les deux, `walls` murs de rochers qui traversent la carte du haut en
//     bas. Chaque mur a un ou deux passages, décalés d'un mur à l'autre pour
//     obliger à zigzaguer.
//   • Massifs isolés (un gros rocher et quelques petits) entre les murs. On garde
//     des couloirs d'au moins `LANE` px entre eux pour que la caravane passe.
//   • Abords des villes, ligne de départ et abords des passages dégagés.
// Le décor (sable peint, traînées de vent, gravillons, villes, rochers, plantes)
// est pré-rendu UNE fois dans un p5.Graphics de la taille du monde. draw() n'en
// copie que la partie visible.
// =============================================================================

class DesertMap {
  static GAP_MIN = 150;       // largeur des passages (px)
  static GAP_MAX = 200;
  static LANE = 70;           // couloir minimal entre deux massifs (px)
  static CITY_MARGIN = 50;    // distance ville ↔ bord du monde (px)
  static CITY_CLEAR = 160;    // marge dégagée autour des villes (px)
  static WALL_CLEAR = 350;    // distance mini entre un mur et le départ / la ville B (px)
  static MINI_W = 220;        // largeur de la mini-carte (px écran)

  // level : ligne de Levels.LIST ; followDist sert à placer la file au départ
  constructor(level, followDist) {
    this.w = level.mapW;
    this.h = level.mapH;
    this.seed = level.seed;
    this.level = level;
    this.obstacles = [];
    this.gaps = [];           // passages : { x, y, w, wall }
    this.bg = null;           // décor pré-rendu (taille du monde)
    this.mini = null;         // décor réduit pour la mini-carte

    randomSeed(level.seed);
    noiseSeed(level.seed);
    const W = this.w;
    const H = this.h;
    const M = DesertMap.CITY_MARGIN;
    this.cityA = new City(M, H / 2 - City.H / 2, 'east', 'Ville A · départ');
    const by = random(H * 0.3, H * 0.7);
    this.cityB = new City(W - M - City.W, by - City.H / 2, 'west', 'Ville B · arrivée');
    // Départ : la file entière tient entre la porte de A et le guide
    this.start = createVector(this.cityA.gate.x + 80 + (level.camels + 1) * followDist, H / 2);

    this.obstacles.push(...this.cityA.makeObstacles(), ...this.cityB.makeObstacles());
    this._generate();
    this._paint();
    // Le reste du jeu (wander…) retrouve un aléatoire non reproductible
    randomSeed(Math.floor(Math.random() * 1e9));
  }

  // Libère les grands calques (changement de niveau)
  dispose() {
    if (this.bg) this.bg.remove();
    if (this.mini) this.mini.remove();
    this.bg = this.mini = null;
  }

  // ---------------------------------------------------------------------------
  // Génération des obstacles
  // ---------------------------------------------------------------------------

  _generate() {
    const W = this.w;
    const H = this.h;
    const walls = this.level.walls;
    const x0 = this.start.x + DesertMap.WALL_CLEAR;
    const x1 = this.cityB.x - DesertMap.WALL_CLEAR;
    let prevGapY = H / 2; // le premier passage n'est pas en face du départ

    for (let k = 0; k < walls; k++) {
      const baseX = walls === 1 ? (x0 + x1) / 2 : map(k, 0, walls - 1, x0, x1);
      const wallX = (y) => baseX + (noise(k * 10, y * 0.004) - 0.5) * 260;

      // Passages du mur, loin des bords et décalés du mur précédent
      const wallGaps = [];
      const n = random() < 0.5 ? 1 : 2;
      for (let tries = 0; wallGaps.length < n && tries < 50; tries++) {
        const gy = random(220, H - 220);
        if (Math.abs(gy - prevGapY) < 450) continue;
        if (wallGaps.some((g) => Math.abs(g.y - gy) < 500)) continue;
        wallGaps.push({ x: wallX(gy), y: gy, w: random(DesertMap.GAP_MIN, DesertMap.GAP_MAX), wall: k });
      }
      if (wallGaps.length === 0) wallGaps.push({ x: wallX(H / 2), y: H / 2, w: DesertMap.GAP_MAX, wall: k });
      prevGapY = wallGaps[0].y;
      this.gaps.push(...wallGaps);

      // Rochers qui se chevauchent le long du mur, sauf dans les passages
      let y = -40;
      while (y < H + 40) {
        const r = random(28, 56);
        if (wallGaps.some((g) => Math.abs(y - g.y) < g.w / 2 + r)) { y += 8; continue; }
        const x = wallX(y);
        this.obstacles.push(new Obstacle(x, y, r, random() < 0.2));
        // Épaisseur irrégulière : un petit rocher collé de temps en temps
        if (random() < 0.35) {
          const rs = random(14, 26);
          const side = random() < 0.5 ? -1 : 1;
          const sy = y + random(-r * 0.3, r * 0.3);
          if (!wallGaps.some((g) => Math.abs(sy - g.y) < g.w / 2 + rs + 10)) {
            this.obstacles.push(new Obstacle(x + side * (r + rs * 0.5), sy, rs, random() < 0.25));
          }
        }
        y += r * 1.1 + random(0, 8);
      }
    }

    // Massifs isolés
    const C = DesertMap.CITY_CLEAR;
    const near = (city, x, y, m) =>
      x > city.x - m && x < city.x + city.w + m && y > city.y - m && y < city.y + city.h + m;
    const gb = this.cityB.gate;
    let placed = 0;
    for (let tries = 0; placed < this.level.clusters && tries < 4000; tries++) {
      const x = random(80, W - 80);
      const y = random(80, H - 80);
      const r = random(22, 48);
      // Ligne de départ (de la porte de A jusqu'un peu devant le guide)
      if (x < this.start.x + 250 && Math.abs(y - this.start.y) < 240 + r) continue;
      if (near(this.cityA, x, y, C + r) || near(this.cityB, x, y, C + r)) continue;
      // Approche de la porte de B
      if (sq(x - (gb.x - 220)) + sq(y - gb.y) < sq(280 + r)) continue;
      if (this.gaps.some((g) => sq(x - g.x) + sq(y - g.y) < sq(230 + r))) continue;
      if (!this._isFree(x, y, r, DesertMap.LANE, null)) continue;
      const main = new Obstacle(x, y, r, random() < 0.3);
      this.obstacles.push(main);
      placed++;
      // Petits rochers satellites, collés au massif
      const sats = floor(random(0, 4));
      for (let i = 0; i < sats; i++) {
        const rs = random(10, r * 0.6);
        const a = random(TWO_PI);
        const d = r + rs * 0.6;
        const sx = x + Math.cos(a) * d;
        const sy = y + Math.sin(a) * d;
        if (this._isFree(sx, sy, rs, DesertMap.LANE - 25, main)) {
          this.obstacles.push(new Obstacle(sx, sy, rs, random() < 0.2));
        }
      }
    }
  }

  // Vrai si un rocher (x, y, r) laisse au moins `clearance` px avec les autres
  // (le rocher `except` est ignoré : c'est le massif auquel il se colle)
  _isFree(x, y, r, clearance, except) {
    for (const o of this.obstacles) {
      if (o === except) continue;
      if (sq(x - o.pos.x) + sq(y - o.pos.y) < sq(o.r + r + clearance)) return false;
    }
    return true;
  }

  // Ligne de vue : vrai si le segment (ax, ay) → (bx, by) ne coupe aucun obstacle
  // (rochers, remparts, tentes) agrandi de `margin`. Test segment / cercle :
  // distance du centre au segment comparée au rayon, avec rejet rapide par boîte.
  lineOfSight(ax, ay, bx, by, margin) {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    const minX = Math.min(ax, bx), maxX = Math.max(ax, bx);
    const minY = Math.min(ay, by), maxY = Math.max(ay, by);
    for (const o of this.obstacles) {
      const R = o.r + margin;
      const ox = o.pos.x;
      const oy = o.pos.y;
      if (ox + R < minX || ox - R > maxX || oy + R < minY || oy - R > maxY) continue;
      // Point du segment le plus proche du centre
      let t = lenSq > 0 ? ((ox - ax) * dx + (oy - ay) * dy) / lenSq : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = ax + dx * t - ox;
      const cy = ay + dy * t - oy;
      if (cx * cx + cy * cy < R * R) return false;
    }
    return true;
  }

  // Si `p` est dans un rocher (agrandi de `clearance`), le repousse sur son bord.
  // Sert à ne pas donner au guide une cible inatteignable.
  pushOutside(p, clearance) {
    for (let pass = 0; pass < 2; pass++) {
      for (const o of this.obstacles) {
        const R = o.r + clearance;
        const dSq = Vehicle.distSq(p, o.pos);
        if (dSq < R * R) {
          const d = Math.sqrt(dSq) || 1;
          p.set(o.pos.x + ((p.x - o.pos.x) / d) * R, o.pos.y + ((p.y - o.pos.y) / d) * R);
        }
      }
    }
    return p;
  }

  // ---------------------------------------------------------------------------
  // Décor peint (une seule fois)
  // ---------------------------------------------------------------------------

  _paint() {
    const W = this.w;
    const H = this.h;
    const g = createGraphics(W, H);
    g.pixelDensity(1); // grand calque : densité 1 pour la mémoire
    this.bg = g;

    // Fond de sable
    g.background(236, 180, 116);

    // Grandes taches de couleur, très transparentes (effet aquarelle)
    g.noStroke();
    for (let i = 0; i < 650; i++) {
      const x = random(W);
      const y = random(H);
      const t = noise(x * 0.0015, y * 0.0015);
      if (t > 0.5) g.fill(250, 216, 162, random(14, 26));
      else if (random() < 0.15) g.fill(226, 148, 128, random(8, 16)); // nuance rosée
      else g.fill(222, 146, 86, random(12, 22));
      g.ellipse(x, y, random(120, 420), random(90, 320));
    }

    // Traînées de vent qui suivent un champ de flux (bruit de Perlin)
    const flow = (x, y) => 0.9 + (noise(x * 0.0016 + 50, y * 0.0016 + 50) - 0.5) * 3.4;
    g.noFill();
    const streak = (len, wMin, wMax, light, aMin, aMax) => {
      let x = random(-100, W + 100);
      let y = random(-100, H + 100);
      if (light) g.stroke(253, 230, 188, random(aMin, aMax));
      else g.stroke(198, 116, 62, random(aMin, aMax));
      g.strokeWeight(random(wMin, wMax));
      g.beginShape();
      g.curveVertex(x, y);
      for (let s = 0; s < len; s++) {
        g.curveVertex(x, y);
        const a = flow(x, y);
        x += Math.cos(a) * 14;
        y += Math.sin(a) * 14;
      }
      g.curveVertex(x, y);
      g.endShape();
    };
    for (let i = 0; i < 170; i++) streak(floor(random(20, 60)), 25, 60, random() < 0.55, 8, 16);
    for (let i = 0; i < 750; i++) streak(floor(random(10, 45)), 2, 9, random() < 0.6, 30, 70);
    for (let i = 0; i < 260; i++) streak(floor(random(4, 12)), 1, 2, false, 50, 90); // fines craquelures

    // Gravillons en traînées (brun rouge ou gris vert)
    g.noStroke();
    for (let i = 0; i < 90; i++) {
      const cx = random(W);
      const cy = random(H);
      const a = flow(cx, cy);
      const greenish = random() < 0.4;
      const n = floor(random(15, 45));
      for (let j = 0; j < n; j++) {
        const along = randomGaussian(0, 40);
        const across = randomGaussian(0, 12);
        const px = cx + Math.cos(a) * along - Math.sin(a) * across;
        const py = cy + Math.sin(a) * along + Math.cos(a) * across;
        if (greenish) g.fill(125, 135, 105, random(120, 200));
        else g.fill(150, 70, 42, random(120, 200));
        g.circle(px, py, random(1.5, 4));
      }
    }

    // Rochers : toutes les ombres d'abord, puis les corps, puis les plantes
    // Villes (avant les rochers : elles n'en touchent aucun)
    this.cityA.paint(g);
    this.cityB.paint(g);

    for (const o of this.obstacles) o.paintShadow(g);
    for (const o of this.obstacles) o.paintBody(g);
    for (const o of this.obstacles) o.paintPlant(g);

    // Mini-carte : copie réduite du décor
    const mw = DesertMap.MINI_W;
    const mh = Math.round((mw * H) / W);
    this.mini = createGraphics(mw, mh);
    this.mini.pixelDensity(1);
    this.mini.image(g, 0, 0, mw, mh);
  }

  // ---------------------------------------------------------------------------
  // Affichage
  // ---------------------------------------------------------------------------

  // Copie la partie visible du décor (coordonnées monde, entre camera.apply et pop)
  // (vue en px monde, élargie d'un pixel et arrondie pour éviter les liserés au zoom)
  show(camera) {
    const x0 = Math.max(0, Math.floor(camera.left) - 1);
    const y0 = Math.max(0, Math.floor(camera.top) - 1);
    const w = Math.min(this.w, Math.ceil(camera.left + camera.worldViewW) + 1) - x0;
    const h = Math.min(this.h, Math.ceil(camera.top + camera.worldViewH) + 1) - y0;
    if (w > 0 && h > 0) image(this.bg, x0, y0, w, h, x0, y0, w, h);
  }

  // Cercles de collision des rochers visibles et passages
  showDebug(camera) {
    const x0 = camera.left;
    const y0 = camera.top;
    const x1 = x0 + camera.worldViewW;
    const y1 = y0 + camera.worldViewH;
    push();
    noFill();
    stroke(90, 30, 30, 140);
    strokeWeight(1);
    for (const o of this.obstacles) {
      const p = o.pos;
      if (p.x + o.r < x0 || p.x - o.r > x1 || p.y + o.r < y0 || p.y - o.r > y1) continue;
      circle(p.x, p.y, o.r * 2);
    }
    stroke(40, 140, 60, 160);
    drawingContext.setLineDash([6, 6]);
    for (const g of this.gaps) circle(g.x, g.y, g.w);
    drawingContext.setLineDash([]);
    noStroke();
    fill(120, 80, 40);
    rect(0, 0, this.w, 2);
    rect(0, this.h - 2, this.w, 2);
    rect(0, 0, 2, this.h);
    rect(this.w - 2, 0, 2, this.h);
    pop();
  }
}
