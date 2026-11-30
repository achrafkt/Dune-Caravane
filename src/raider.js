// =============================================================================
// Raider — pillard à cheval (niveaux 4 et 5)
// -----------------------------------------------------------------------------
// Machine à états :
//   'rôde'   : wander près de son camp ; s'il s'en éloigne de plus de
//              campRadius, arrive vers le camp. Au bout de son repos, si un
//              chameau passe à moins de raiderDetect px → 'chasse'.
//   'chasse' : pursue (avec anticipation) du chameau le plus vulnérable :
//              un perdu proche, sinon le dernier de la file. Abandon s'il
//              s'éloigne trop du camp (raiderLeash) ou au bout de CHASE_MAX.
//              Au contact : le chameau est volé (retiré de la partie) → 'vol'.
//   'vol'    : rentre au camp (arrive) ; le chameau volé le suit en longe
//              (leader following, voir Camel 'volé') et disparaît au camp.
//   'fuite'  : le guide est à moins de raiderFleeDist px, ou il a crié dans
//              cryRadius → evade du guide pendant raiderFleeTime s, puis 'retour'.
//   'retour' : rentre au camp bredouille (arrive), puis 'rôde'.
// Comme tout Vehicle : forces seulement (avoid des rochers, frottement du sable
// mou, puis collide juste avant update : les rochers ne sont jamais traversés).
// Les camps sont placés près de l'itinéraire, à côté (campSites).
// =============================================================================

class Raider extends Vehicle {
  static REST_FRAMES = 180;   // repos au camp avant de pouvoir chasser (3 s)
  static RETARGET = 30;       // frames entre deux choix de victime
  static CHASE_MAX = 900;     // chasse la plus longue (15 s)
  static HOME_MAX = 1200;     // retour le plus long (20 s), au-delà il rôde où il est
  static HOME_REACH = 40;     // distance au camp à laquelle il est rentré (px)
  static PREDICT_MAX = 40;    // anticipation maximale du pursue (frames)
  static CONTACT = 8;         // marge de contact pour le vol (px)

  constructor(x, y, id) {
    // Collision : corps du cheval (r = 14) et tête (cercle de 7 px à 22 px devant)
    super(x, y, { maxSpeed: 1.3, maxForce: 0.22, r: 14, noseDist: 22, noseR: 7, heading: random(TWO_PI) });
    this.id = id;
    this.camp = createVector(x, y);
    this.state = 'rôde';
    this.timer = 0;                    // frames passées dans l'état courant
    this.rest = Raider.REST_FRAMES;    // repos restant (pas de chasse)
    this.fleeFrames = 0;
    this.target = null;                // chameau poursuivi
    this.loot = false;                 // emmène un chameau volé
    this.captive = null;               // ce chameau (il suit en longe)
    this.stolen = null;                // chameau volé à cette frame (lu par Game)
    this.alerted = false;              // vient de passer en chasse (lu par Game : son)
    this.stride = random(TWO_PI);
    this._fCamp = createVector();
    this._fGo = createVector();
    // Errance tranquille autour du camp
    this.wanderDist = 50;
    this.wanderRadius = 25;
    this.wanderChange = 0.3;
  }

  _setState(s) {
    this.state = s;
    this.timer = 0;
  }

  // Peur : le guide est trop près, ou il a crié à portée
  scare(params) {
    if (this.state !== 'fuite') this._setState('fuite');
    this.fleeFrames = params.raiderFleeTime * 60;
    this.target = null;
  }

  // Un chameau à moins de `radius` px ?
  _sees(camels, radius) {
    const rSq = radius * radius;
    for (const c of camels) if (Vehicle.distSq(this.pos, c.pos) < rSq) return true;
    return false;
  }

  // Victime la plus vulnérable : le perdu le plus proche (à portée de vue
  // élargie), sinon le dernier de la file, sinon n'importe quel perdu
  _pickVictim(caravan, params) {
    let best = null;
    let bestSq = (params.raiderDetect * 1.5) ** 2;
    for (const c of caravan.lost) {
      const dSq = Vehicle.distSq(this.pos, c.pos);
      if (dSq < bestSq) { best = c; bestSq = dSq; }
    }
    if (best) return best;
    if (caravan.members.length > 0) return caravan.members[caravan.members.length - 1];
    bestSq = Infinity;
    for (const c of caravan.lost) {
      const dSq = Vehicle.distSq(this.pos, c.pos);
      if (dSq < bestSq) { best = c; bestSq = dSq; }
    }
    return best;
  }

  applyBehaviors(caravan, guide, params, world, obstacles) {
    this.stolen = null;
    this.alerted = false;
    this.timer++;
    this.maxForce = params.raiderForce;

    // Le guide approche : on détale (sauf si on fuit déjà)
    const fleeSq = params.raiderFleeDist * params.raiderFleeDist;
    if (this.state !== 'fuite' && Vehicle.distSq(this.pos, guide.pos) < fleeSq) this.scare(params);

    const homeSq = Vehicle.distSq(this.pos, this.camp);
    switch (this.state) {
      case 'rôde': {
        this.maxSpeed = params.raiderWalk;
        if (this.rest > 0) this.rest--;
        this.applyForce(this.wander());
        if (homeSq > params.campRadius * params.campRadius) {
          this.applyForce(this.arrive(this.camp, 80, this._fCamp).mult(1.5));
        }
        if (this.rest === 0 && this._sees(caravan.camels, params.raiderDetect)) {
          this.target = this._pickVictim(caravan, params);
          if (this.target) {
            this._setState('chasse');
            this.alerted = true;
          }
        }
        break;
      }
      case 'chasse': {
        this.maxSpeed = params.raiderSpeed;
        // Victime disparue (volée par un autre) ou nouveau choix périodique
        if (!this.target || !caravan.camels.includes(this.target) || this.timer % Raider.RETARGET === 0) {
          this.target = this._pickVictim(caravan, params);
        }
        const leashSq = params.raiderLeash * params.raiderLeash;
        if (!this.target || homeSq > leashSq || this.timer > Raider.CHASE_MAX) {
          this.target = null;
          this._setState('retour');
          break;
        }
        this.applyForce(this.pursue(this.target, Raider.PREDICT_MAX, this._fGo));
        const contact = this.r + this.target.r + Raider.CONTACT;
        if (Vehicle.distSq(this.pos, this.target.pos) < contact * contact) {
          caravan.remove(this.target, params, this);
          this.stolen = this.target;
          this.captive = this.target;
          this.target = null;
          this.loot = true;
          this._setState('vol');
        }
        break;
      }
      case 'vol':
      case 'retour': {
        this.maxSpeed = params.raiderSpeed * 0.8;
        this.applyForce(this.arrive(this.camp, 100, this._fGo));
        if (homeSq < Raider.HOME_REACH * Raider.HOME_REACH || this.timer > Raider.HOME_MAX) {
          // Arrivé au camp : le chameau volé disparaît
          if (this.captive) caravan.release(this.captive);
          this.captive = null;
          this.loot = false;
          this.rest = Raider.REST_FRAMES;
          this._setState('rôde');
        }
        break;
      }
      case 'fuite': {
        this.maxSpeed = params.raiderFleeSpeed;
        this.applyForce(this.evade(guide, Infinity, 30, this._fGo));
        if (--this.fleeFrames <= 0) this._setState(this.loot ? 'vol' : 'retour');
        break;
      }
    }

    // Rochers : évitement (puis Vehicle.collide, appelé par Game) ; bords du monde
    this.applyForce(this.avoid(obstacles, params.avoidLookAhead, params.avoidMargin).mult(params.wAvoid));
    this.applyForce(this.boundaries(0, 0, world.w, world.h, params.boundaryMargin).mult(2));
  }

  update() {
    super.update();
    this.stride += Math.sqrt(this.vel.magSq()) * 0.25;
  }

  // ---------------------------------------------------------------------------
  // Placement des camps : près de l'itinéraire vérifié de la carte (BFS), sur le
  // côté, à un endroit libre qui voit l'itinéraire (ligne de vue sans rocher).
  // Déterministe : même carte → mêmes camps.
  // ---------------------------------------------------------------------------
  static OFFSETS = [300, 260, 340, 220, 380, 180];
  static CITY_CLEAR = 600;   // pas de camp à moins de 600 px du départ ou de B

  static campSites(desert, n) {
    const path = desert.validPath;
    const sites = [];
    if (!path || path.length < 3 || n <= 0) return sites;
    const b = desert.cityB.center;
    for (let k = 0; k < n; k++) {
      const f = 0.3 + (0.5 * (k + 0.5)) / n;    // réparti entre 30 % et 80 % du trajet
      let site = null;
      for (let shift = 0; shift < 6 && !site; shift++) {
        const i = constrain(Math.floor(path.length * f) + shift * 4, 1, path.length - 2);
        const p = path[i];
        const dx = path[i + 1].x - path[i - 1].x;
        const dy = path[i + 1].y - path[i - 1].y;
        const L = Math.hypot(dx, dy) || 1;
        const side = k % 2 === 0 ? 1 : -1;       // un camp d'un côté, le suivant de l'autre
        for (const d of Raider.OFFSETS) {
          for (const s of [side, -side]) {
            const x = p.x - (dy / L) * d * s;
            const y = p.y + (dx / L) * d * s;
            if (x < 80 || y < 80 || x > desert.w - 80 || y > desert.h - 80) continue;
            if (Math.hypot(x - desert.start.x, y - desert.start.y) < Raider.CITY_CLEAR) continue;
            if (Math.hypot(x - b.x, y - b.y) < Raider.CITY_CLEAR) continue;
            if (!desert._isFree(x, y, 30, 20)) continue;
            if (!desert.lineOfSight(p.x, p.y, x, y, 16)) continue;
            if (sites.some((q) => Math.hypot(q.x - x, q.y - y) < 400)) continue;
            site = { x, y };
            break;
          }
          if (site) break;
        }
      }
      if (site) sites.push(site);
    }
    return sites;
  }

  // ---------------------------------------------------------------------------
  // Dessin
  // ---------------------------------------------------------------------------

  // Camp : tente noire en poils de chèvre, feu, pierres
  static showCamp(c) {
    push();
    translate(c.x, c.y);
    noStroke();
    fill(105, 78, 100, 60);
    ellipse(-6, 8, 84, 46);
    // Tente (vue de dessus) : toit en deux pans, haubans
    stroke(40, 28, 22);
    strokeWeight(1.3);
    line(-40, -22, -30, -14);
    line(40, -22, 30, -14);
    line(-40, 22, -30, 14);
    line(40, 22, 30, 14);
    fill(52, 40, 36);
    rect(-30, -16, 60, 32, 3);
    fill(70, 56, 48);
    rect(-30, -16, 60, 16, 3, 3, 0, 0);
    stroke(110, 90, 70);
    line(-30, 0, 30, 0);
    // Feu de camp entouré de pierres, flamme qui vacille
    const fx = 0, fy = 34;
    noStroke();
    fill(120, 110, 100);
    for (let a = 0; a < 6; a++) circle(fx + Math.cos(a * 1.047) * 9, fy + Math.sin(a * 1.047) * 7, 5);
    const flick = 1 + 0.15 * Math.sin(frameCount * 0.4);
    fill(230, 120, 40);
    ellipse(fx, fy, 11 * flick, 9 * flick);
    fill(250, 210, 90);
    ellipse(fx, fy, 5 * flick, 4 * flick);
    pop();
  }

  // Corps du cheval vu de dessus (tourné vers +x)
  static HORSE = [[-19, 0], [-16, -6.5], [-6, -8.5], [6, -8], [14, -5.5], [17, 0],
    [14, 5.5], [6, 8], [-6, 8.5], [-16, 6.5]];

  static _shape(pts) {
    const n = pts.length;
    beginShape();
    for (let i = 0; i < n + 3; i++) curveVertex(pts[i % n][0], pts[i % n][1]);
    endShape(CLOSE);
  }

  // Cheval bai monté par un pillard au litham indigo, lance à la main
  show() {
    const h = this.heading;
    const ph = this.stride;
    // Ombre
    push();
    translate(this.pos.x - 5, this.pos.y + 6);
    rotate(h);
    noStroke();
    fill(105, 78, 100, 75);
    ellipse(2, 0, 50, 22);
    pop();

    push();
    translate(this.pos.x, this.pos.y);
    rotate(h);
    stroke(60, 36, 20);
    strokeWeight(1.3);

    // Pattes au galop : antérieurs et postérieurs en opposition
    const s = Math.sin(ph) * 5;
    stroke(50, 30, 18);
    strokeWeight(3.4);
    line(10, -5, 14 + s, -9);
    line(10, 5, 14 + s, 9);
    line(-12, -5, -16 - s, -9);
    line(-12, 5, -16 - s, 9);
    // Queue noire qui flotte
    strokeWeight(3);
    const tw = Math.sin(ph * 0.5) * 3;
    line(-18, 0, -27, tw);

    // Corps, encolure et tête
    stroke(60, 36, 20);
    strokeWeight(1.3);
    fill(122, 70, 38);
    Raider._shape(Raider.HORSE);
    strokeWeight(7.5);
    line(14, 0, 22, 0);
    stroke(122, 70, 38);
    strokeWeight(5.2);
    line(14, 0, 22, 0);
    stroke(60, 36, 20);
    strokeWeight(1.3);
    fill(122, 70, 38);
    ellipse(25, 0, 12, 7);
    fill(90, 50, 28);
    ellipse(29.5, 0, 4.5, 5.5);
    // Oreilles et crinière noire
    fill(50, 30, 18);
    noStroke();
    triangle(20, -2.5, 23, -1.5, 19, -5);
    triangle(20, 2.5, 23, 1.5, 19, 5);
    stroke(30, 20, 14);
    strokeWeight(2.2);
    line(7, 0, 19, 0);

    // Tapis de selle rouge
    stroke(60, 36, 20);
    strokeWeight(1.1);
    fill(150, 36, 32);
    rect(-9, -9.5, 13, 19, 2);

    // Cavalier : burnous indigo, jambes de part et d'autre
    fill(36, 40, 72);
    ellipse(-2, -9, 8, 5);
    ellipse(-2, 9, 8, 5);
    Raider._shape(Raider.RIDER);
    // Bras droit et lance (hampe claire, fer sombre)
    stroke(110, 80, 44);
    strokeWeight(2);
    line(-14, 12, 22, 12);
    stroke(70, 70, 76);
    strokeWeight(2.6);
    line(22, 12, 28, 12);
    stroke(60, 36, 20);
    strokeWeight(1.1);
    fill(36, 40, 72);
    ellipse(1, 10, 8, 5);
    // Tête : litham indigo foncé (turban et voile)
    fill(28, 30, 52);
    circle(-1, 0, 11.5);
    stroke(70, 80, 130);
    strokeWeight(0.9);
    line(3.5, -2.5, -5, -3.5);
    line(4, 0.5, -5.5, 0.5);
    line(3.5, 3, -5, 3.5);
    pop();

  }

  // Point d'attache de la longe du chameau volé : la croupe du cheval
  ropeAnchor(out) {
    const h = this.heading;
    return out.set(this.pos.x - Math.cos(h) * 17, this.pos.y - Math.sin(h) * 17);
  }

  // Burnous du cavalier vu de dessus (épaules sur l'axe y)
  static RIDER = [[4, -6], [0, -9], [-6, -8.5], [-9, -4], [-9.5, 0], [-9, 4], [-6, 8.5], [0, 9], [4, 6]];

  // Debug : état, rayon de détection, cible et point anticipé par pursue, camp
  showDebug(params) {
    push();
    noFill();
    // Zone du camp
    stroke(150, 40, 40, 110);
    strokeWeight(1);
    drawingContext.setLineDash([4, 6]);
    circle(this.camp.x, this.camp.y, params.campRadius * 2);
    line(this.pos.x, this.pos.y, this.camp.x, this.camp.y);
    drawingContext.setLineDash([]);
    // Rayon de détection (plein quand il peut chasser) et rayon de peur du guide
    stroke(200, 40, 40, this.state === 'rôde' && this.rest === 0 ? 170 : 70);
    strokeWeight(1.5);
    circle(this.pos.x, this.pos.y, params.raiderDetect * 2);
    stroke(38, 52, 110, 90);
    strokeWeight(1);
    circle(this.pos.x, this.pos.y, params.raiderFleeDist * 2);
    // Chasse : ligne vers la victime, point anticipé par pursue
    if (this.state === 'chasse' && this.target) {
      stroke(200, 40, 40);
      strokeWeight(1.5);
      line(this.pos.x, this.pos.y, this.target.pos.x, this.target.pos.y);
      drawingContext.setLineDash([3, 4]);
      line(this.target.pos.x, this.target.pos.y, this.predicted.x, this.predicted.y);
      drawingContext.setLineDash([]);
      noFill();
      circle(this.target.pos.x, this.target.pos.y, 40);
      fill(200, 40, 40);
      noStroke();
      circle(this.predicted.x, this.predicted.y, 8);
    }
    // État
    noStroke();
    fill(150, 30, 20);
    textSize(11);
    textAlign(CENTER, BOTTOM);
    let label = this.state;
    if (this.state === 'fuite') label += ' · ' + (this.fleeFrames / 60).toFixed(1) + ' s';
    else if (this.state === 'rôde' && this.rest > 0) label += ' · repos';
    text(label, this.pos.x, this.pos.y - this.r - 16);
    pop();
    if (this.state === 'rôde') this.showWander();
    this.showAvoid();
    this.showVelocity();
  }
}
