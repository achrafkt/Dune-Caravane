// =============================================================================
// DesertMap — la carte d'un niveau : villes, rochers, sable mou, dunes, décor
// -----------------------------------------------------------------------------
// Génération à partir de la graine du niveau : un niveau est toujours le même.
//   • Ville A à gauche (porte à l'est) : la caravane part en file devant sa porte.
//   • Ville B à droite (porte à l'ouest), à une hauteur tirée au hasard : le but.
//   • Entre les deux, `walls` murs de rochers qui traversent la carte du haut en
//     bas. Chaque mur a un type :
//       - 'passage'  : un ou deux passages ordinaires (150 à 200 px) ;
//       - 'canyon'   : un seul passage, un couloir étroit (≈ 100 px) et sinueux,
//                      long de ≈ 500 px : la file doit y rester bien serrée ;
//       - 'fourche'  : deux routes — un canyon près de la ligne directe (court
//                      mais étroit) et une large trouée loin de là (longue mais large).
//     Un passage est décrit par une ligne brisée (son axe) et une demi-largeur :
//     un rocher de mur est omis s'il touche ce couloir. Les passages sont
//     décalés d'un mur à l'autre pour obliger à zigzaguer.
//   • Culs-de-sac : une fausse trouée dans un mur, refermée derrière par une
//     poche de rochers (vue depuis le départ, elle ressemble à un passage).
//   • Massifs isolés, avec des couloirs d'au moins `LANE` px entre eux.
//   • Sable mou (SoftSand) : frottement, une partie posée à l'abord des passages.
//   • Dunes (Dune) : obstacles mous, évités par les chameaux, traversables par le guide.
// Vérification : un BFS sur grille (NavGrid) doit trouver un chemin de A à B où
// la caravane tient ; sinon on régénère avec une graine dérivée (déterministe).
// Le décor est pré-rendu UNE fois dans un p5.Graphics de la taille du monde.
// =============================================================================

class DesertMap {
  static GAP_MIN = 150;       // largeur des passages ordinaires (px)
  static GAP_MAX = 200;
  static WIDE_MIN = 230;      // largeur de la trouée large d'une fourche (px)
  static WIDE_MAX = 270;
  static CANYON_MIN = 96;     // largeur d'un canyon (px)
  static CANYON_MAX = 110;
  static DEAD_W = 150;        // largeur de l'entrée d'un cul-de-sac (px)
  static LANE = 70;           // couloir minimal entre deux massifs (px)
  static CITY_MARGIN = 50;    // distance ville ↔ bord du monde (px)
  static CITY_CLEAR = 160;    // marge dégagée autour des villes (px)
  static WALL_CLEAR = 350;    // distance mini entre un mur et le départ / la ville B (px)
  static NAV_CELL = 20;       // case de la grille de vérification (px)
  static NAV_CLEAR = 18;      // demi-largeur de ce qui doit passer (chameau + marge, px)
  static MAX_TRIES = 12;      // régénérations au plus si aucun chemin n'existe
  static MINI_W = 220;        // largeur de la mini-carte (px écran)

  // level : ligne de Levels.LIST ; followDist sert à placer la file au départ
  constructor(level, followDist) {
    this.w = level.mapW;
    this.h = level.mapH;
    this.level = level;
    this.bg = null;           // décor pré-rendu (taille du monde)
    this.mini = null;         // décor réduit pour la mini-carte

    // Génération, puis vérification qu'un chemin existe ; sinon autre graine
    for (this.tries = 1; this.tries <= DesertMap.MAX_TRIES; this.tries++) {
      this.seed = level.seed + (this.tries - 1) * 7919;
      randomSeed(this.seed);
      noiseSeed(this.seed);
      this._layout(followDist);
      this._generate();
      if (this._validate()) break;
    }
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
  // Génération
  // ---------------------------------------------------------------------------

  _layout(followDist) {
    const W = this.w;
    const H = this.h;
    const M = DesertMap.CITY_MARGIN;
    this.obstacles = [];
    this.passages = [];       // vrais passages : { type, wall, x, y, hw, path }
    this.gaps = this.passages;
    this.deadEnds = [];       // culs-de-sac : { wall, x, y, hw, depth }
    this.softZones = [];
    this.dunes = [];
    this.cityA = new City(M, H / 2 - City.H / 2, 'east', 'Ville A · départ');
    const by = random(H * 0.3, H * 0.7);
    this.cityB = new City(W - M - City.W, by - City.H / 2, 'west', 'Ville B · arrivée');
    // Départ : la file entière tient entre la porte de A et le guide
    this.start = createVector(this.cityA.gate.x + 80 + (this.level.camels + 1) * followDist, H / 2);
    this.obstacles.push(...this.cityA.makeObstacles(), ...this.cityB.makeObstacles());
  }

  _validate() {
    const grid = new NavGrid(this.w, this.h, DesertMap.NAV_CELL, [this.obstacles], DesertMap.NAV_CLEAR);
    const c = this.cityB.center;
    this.validPath = grid.bfs(this.start.x, this.start.y, c.x, c.y);
    return this.validPath !== null;
  }

  // Distance d'un point à une ligne brisée [{x, y}, …]
  static distToPath(px, py, path) {
    let best = Infinity;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i];
      const b = path[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const L = dx * dx + dy * dy;
      let t = L > 0 ? ((px - a.x) * dx + (py - a.y) * dy) / L : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = a.x + dx * t - px;
      const ey = a.y + dy * t - py;
      best = Math.min(best, ex * ex + ey * ey);
    }
    return Math.sqrt(best);
  }

  // Ordinate d'un passage, assez loin des bords et de `avoid` (liste d'ordonnées)
  _pickY(avoid, minDelta) {
    const H = this.h;
    for (let tries = 0; tries < 60; tries++) {
      const y = random(240, H - 240);
      if (avoid.every((a) => Math.abs(a - y) >= minDelta)) return y;
    }
    return random(240, H - 240);
  }

  _straightPassage(type, k, wallX, y, w) {
    const x = wallX(y);
    return { type, wall: k, x, y, hw: w / 2, path: [{ x: x - 70, y }, { x: x + 70, y }] };
  }

  // Canyon : axe sinueux y(x) = y0 + A sin(2π (x − xA) / L), qui recoupe le mur
  // en son milieu (x = mur, y = y0) ; les bosses sont aux quarts de la longueur.
  // maxLen : un canyon ne doit pas déborder sur le mur voisin
  _canyonPassage(k, wallX, y, maxLen) {
    const x = wallX(y);
    const L = Math.min(random(460, 560), maxLen);
    const A = random(40, 60) * (random() < 0.5 ? -1 : 1);
    const hw = random(DesertMap.CANYON_MIN, DesertMap.CANYON_MAX) / 2;
    const path = [];
    const n = 24;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      path.push({ x: x - L / 2 + u * L, y: y + A * Math.sin(TWO_PI * u) });
    }
    return { type: 'canyon', wall: k, x, y, hw, path };
  }

  _generate() {
    const lv = this.level;
    const W = this.w;
    const H = this.h;
    const walls = lv.walls;
    const x0 = this.start.x + DesertMap.WALL_CLEAR;
    const x1 = this.cityB.x - DesertMap.WALL_CLEAR;

    // Types des murs : fourches et canyons répartis au hasard (graine du niveau)
    const types = new Array(walls).fill('passage');
    const order = [];
    for (let k = 0; k < walls; k++) order.push(k);
    for (let i = order.length - 1; i > 0; i--) {
      const j = floor(random(i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    let o = 0;
    for (let i = 0; i < (lv.forks || 0) && o < walls; i++) types[order[o++]] = 'fourche';
    for (let i = 0; i < (lv.canyons || 0) && o < walls; i++) types[order[o++]] = 'canyon';

    // Passages de chaque mur ; un canyon ne dépasse pas 80 % de l'écart entre murs
    const spacing = walls > 1 ? (x1 - x0) / (walls - 1) : 1000;
    const canyonMax = spacing * 0.8;
    const wallInfo = [];
    let prevY = H / 2; // le premier passage n'est pas en face du départ
    for (let k = 0; k < walls; k++) {
      const baseX = walls === 1 ? (x0 + x1) / 2 : map(k, 0, walls - 1, x0, x1);
      const wallX = (y) => baseX + (noise(k * 10, y * 0.004) - 0.5) * 260;
      const list = [];
      if (types[k] === 'canyon') {
        list.push(this._canyonPassage(k, wallX, this._pickY([prevY], 400), canyonMax));
      } else if (types[k] === 'fourche') {
        // Route courte : canyon près de la ligne directe ; route longue : large trouée loin
        const cy = constrain(prevY + random(-260, 260), 260, H - 260);
        list.push(this._canyonPassage(k, wallX, cy, canyonMax));
        const far = this._pickY([cy], Math.min(700, H * 0.32));
        list.push(this._straightPassage('large', k, wallX, far, random(DesertMap.WIDE_MIN, DesertMap.WIDE_MAX)));
      } else {
        const n = random() < 0.5 ? 1 : 2;
        const ys = [];
        for (let i = 0; i < n; i++) ys.push(this._pickY([prevY, ...ys], i === 0 ? 450 : 500));
        for (const y of ys) list.push(this._straightPassage('passage', k, wallX, y, random(DesertMap.GAP_MIN, DesertMap.GAP_MAX)));
      }
      prevY = list[0].y;
      this.passages.push(...list);
      wallInfo.push({ k, wallX, list, deadEnds: [] });
    }

    // Culs-de-sac : fausse trouée dans un mur, poche fermée derrière (côté B)
    for (let d = 0; d < (lv.deadEnds || 0); d++) {
      for (let tries = 0; tries < 40; tries++) {
        const wi = wallInfo[floor(random(walls))];
        const y = random(260, H - 260);
        const avoid = [...wi.list.map((p) => p.y), ...wi.deadEnds.map((e) => e.y)];
        if (!avoid.every((a) => Math.abs(a - y) >= 400)) continue;
        const de = { wall: wi.k, x: wi.wallX(y), y, hw: DesertMap.DEAD_W / 2, depth: random(220, 300) };
        de.path = [{ x: de.x - 40, y }, { x: de.x + 40, y }];
        wi.deadEnds.push(de);
        this.deadEnds.push(de);
        break;
      }
    }

    // Rochers des murs, sauf dans les couloirs des passages et des fausses trouées
    for (const wi of wallInfo) {
      const corridors = [...wi.list, ...wi.deadEnds];
      const blocksCorridor = (x, y, r) => corridors.some((c) => DesertMap.distToPath(x, y, c.path) < c.hw + r);
      let y = -40;
      while (y < H + 40) {
        const r = random(28, 56);
        const x = wi.wallX(y);
        if (blocksCorridor(x, y, r)) { y += 8; continue; }
        this.obstacles.push(new Obstacle(x, y, r, random() < 0.2));
        // Épaisseur irrégulière : un petit rocher collé de temps en temps
        if (random() < 0.35) {
          const rs = random(14, 26);
          const sx = x + (random() < 0.5 ? -1 : 1) * (r + rs * 0.5);
          const sy = y + random(-r * 0.3, r * 0.3);
          if (!blocksCorridor(sx, sy, rs + 6)) this.obstacles.push(new Obstacle(sx, sy, rs, random() < 0.25));
        }
        y += r * 1.1 + random(0, 8);
      }
      for (const p of wi.list) if (p.type === 'canyon') this._canyonWalls(p);
      for (const de of wi.deadEnds) this._pocketWalls(de);
    }

    this._clusters();
    this._softAndDunes();
  }

  // Parois d'un canyon : deux rangées de rochers le long de l'axe, de part et d'autre
  _canyonWalls(p) {
    const path = p.path;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i];
      const b = path[i + 1];
      const seg = Math.hypot(b.x - a.x, b.y - a.y);
      const nx = -(b.y - a.y) / seg;
      const ny = (b.x - a.x) / seg;
      for (let t = 0; t < seg; t += 26) {
        const px = a.x + ((b.x - a.x) * t) / seg;
        const py = a.y + ((b.y - a.y) * t) / seg;
        for (const s of [-1, 1]) {
          const r = random(22, 32);
          let cx = px + nx * s * (p.hw + r);
          let cy = py + ny * s * (p.hw + r);
          // Dans un virage, la paroi intérieure empiète : on la repousse
          const d = DesertMap.distToPath(cx, cy, path);
          if (d < p.hw + r) {
            const push = p.hw + r - d + 1;
            cx += nx * s * push;
            cy += ny * s * push;
          }
          this.obstacles.push(new Obstacle(cx, cy, r, random() < 0.12));
        }
      }
    }
  }

  // Poche d'un cul-de-sac : deux parois horizontales et un fond, côté B (+x)
  _pocketWalls(de) {
    const rs = 26;
    const side = de.hw + rs;
    // Parois irrégulières (taille et position un peu variables) mais sans trou :
    // le pas (≈ 1,1 rayon) garde les rochers chevauchés
    for (let x = de.x; x <= de.x + de.depth; x += rs * random(0.95, 1.2)) {
      for (const s of [-1, 1]) {
        const r = rs + random(-4, 10);
        this.obstacles.push(new Obstacle(x + random(-5, 5), de.y + s * (de.hw + r) + random(0, 8) * s, r, random() < 0.15));
      }
    }
    const bx = de.x + de.depth + rs;
    for (let y = de.y - side; y <= de.y + side + 1; y += rs * random(0.95, 1.15)) {
      this.obstacles.push(new Obstacle(bx + random(-6, 10), y, rs + random(-2, 12), random() < 0.3));
    }
  }

  // Zones à garder libres (départ, villes, approche de B, abords des passages, poches)
  _isReserved(x, y, r, passageClear) {
    const C = DesertMap.CITY_CLEAR;
    const near = (city, m) => x > city.x - m && x < city.x + city.w + m && y > city.y - m && y < city.y + city.h + m;
    if (x < this.start.x + 250 && Math.abs(y - this.start.y) < 240 + r) return true;
    if (near(this.cityA, C + r) || near(this.cityB, C + r)) return true;
    const gb = this.cityB.gate;
    if (sq(x - (gb.x - 220)) + sq(y - gb.y) < sq(280 + r)) return true;
    for (const p of this.passages) if (DesertMap.distToPath(x, y, p.path) < p.hw + passageClear + r) return true;
    for (const de of this.deadEnds) {
      if (x > de.x - 120 - r && x < de.x + de.depth + 140 + r && Math.abs(y - de.y) < de.hw + 140 + r) return true;
    }
    return false;
  }

  _clusters() {
    const W = this.w;
    const H = this.h;
    let placed = 0;
    for (let tries = 0; placed < this.level.clusters && tries < 4000; tries++) {
      const x = random(80, W - 80);
      const y = random(80, H - 80);
      const r = random(22, 48);
      if (this._isReserved(x, y, r, 160)) continue;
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

  _softAndDunes() {
    const lv = this.level;
    const H = this.h;
    const xMin = this.start.x + 150;
    const xMax = this.cityB.x - 150;
    const overlapsSoft = (x, y, r) => this.softZones.some((s) => Math.hypot(x - s.pos.x, y - s.pos.y) < s.r + r);
    const overlapsDune = (x, y, r) => this.dunes.some((d) => Math.hypot(x - d.pos.x, y - d.pos.y) < d.r + r + 30);
    const onRock = (x, y, m) => this.obstacles.some((o) => Math.hypot(x - o.pos.x, y - o.pos.y) < o.r + m);

    // Sable mou : à partir du niveau 2, la moitié est posée à l'abord d'un passage
    const nSoft = lv.softSand || 0;
    for (let i = 0, tries = 0; i < nSoft && tries < 600; tries++) {
      const r = random(110, 180);
      let x;
      let y;
      if (lv.id > 1 && i % 2 === 0 && this.passages.length) {
        const p = this.passages[floor(random(this.passages.length))];
        const before = random() < 0.5;
        const end = before ? p.path[0] : p.path[p.path.length - 1];
        x = end.x + (before ? -1 : 1) * random(r * 0.7, r + 120);
        y = end.y + random(-80, 80);
      } else {
        x = random(xMin, xMax);
        y = random(160, H - 160);
      }
      if (this._isReserved(x, y, r * 0.4, -10) || overlapsSoft(x, y, r) || onRock(x, y, 30)) continue;
      // Pas dans un canyon (le couloir resterait lisible) ni dans une poche
      if (this.passages.some((p) => p.type === 'canyon' && DesertMap.distToPath(x, y, p.path) < p.hw + r)) continue;
      this.softZones.push(new SoftSand(x, y, r));
      i++;
    }

    // Dunes : loin des passages, sans coller aux rochers (on doit pouvoir les contourner)
    const nDunes = lv.dunes || 0;
    for (let i = 0, tries = 0; i < nDunes && tries < 3000; tries++) {
      const r = random(55, 95);
      const x = random(xMin, xMax);
      const y = random(160, H - 160);
      if (this._isReserved(x, y, r, 150)) continue;
      if (onRock(x, y, r + 30) || overlapsDune(x, y, r) || overlapsSoft(x, y, r)) continue;
      this.dunes.push(new Dune(x, y, r));
      i++;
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

  // ---------------------------------------------------------------------------
  // Requêtes du jeu
  // ---------------------------------------------------------------------------

  // Vrai si le segment (ax, ay) → (bx, by) coupe un disque de `list` agrandi de
  // `margin`. Test segment / cercle avec rejet rapide par boîte englobante.
  static _segmentHits(list, ax, ay, bx, by, margin) {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    const minX = Math.min(ax, bx), maxX = Math.max(ax, bx);
    const minY = Math.min(ay, by), maxY = Math.max(ay, by);
    for (const o of list) {
      const R = o.r + margin;
      const ox = o.pos.x;
      const oy = o.pos.y;
      if (ox + R < minX || ox - R > maxX || oy + R < minY || oy - R > maxY) continue;
      let t = lenSq > 0 ? ((ox - ax) * dx + (oy - ay) * dy) / lenSq : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = ax + dx * t - ox;
      const cy = ay + dy * t - oy;
      if (cx * cx + cy * cy < R * R) return true;
    }
    return false;
  }

  // Ligne de vue : aucun obstacle dur (rochers, remparts, tentes) sur le segment.
  // Les dunes ne cachent pas la vue.
  lineOfSight(ax, ay, bx, by, margin) {
    return !DesertMap._segmentHits(this.obstacles, ax, ay, bx, by, margin);
  }

  // Chemin dégagé pour la caravane : ni obstacle dur, ni dune
  clearPath(ax, ay, bx, by, margin) {
    return this.lineOfSight(ax, ay, bx, by, margin) && !DesertMap._segmentHits(this.dunes, ax, ay, bx, by, margin);
  }

  // Coefficient de frottement au point p : sable mou ou dune (le plus fort)
  dragAt(p, params) {
    let k = 0;
    for (const s of this.softZones) if (s.contains(p)) k = Math.max(k, params.softDrag);
    for (const d of this.dunes) if (d.contains(p)) k = Math.max(k, params.duneDrag);
    return k;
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

    // Sable mou, villes, dunes, puis rochers (ombres, corps, plantes)
    for (const s of this.softZones) s.paint(g);
    this.cityA.paint(g);
    this.cityB.paint(g);
    for (const d of this.dunes) d.paint(g);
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

  // Cercles de collision visibles, axes des passages, culs-de-sac, sable mou, dunes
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
    // Axes des passages (vert) et entrées des culs-de-sac (rouge)
    strokeWeight(2);
    drawingContext.setLineDash([6, 6]);
    stroke(40, 140, 60, 180);
    for (const p of this.passages) {
      beginShape();
      for (const q of p.path) vertex(q.x, q.y);
      endShape();
    }
    stroke(190, 40, 40, 180);
    for (const de of this.deadEnds) rect(de.x, de.y - de.hw, de.depth, de.hw * 2);
    // Sable mou (bleu) et dunes (orange)
    stroke(60, 90, 170, 170);
    for (const s of this.softZones) circle(s.pos.x, s.pos.y, s.r * 2);
    stroke(220, 120, 30, 200);
    for (const d of this.dunes) circle(d.pos.x, d.pos.y, d.r * 2);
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
