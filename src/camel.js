// =============================================================================
// Camel — un chameau de la caravane
// -----------------------------------------------------------------------------
// États :
//   'file'   : arrive vers le point de la piste du guide situé à
//              (rang + 1) × followDist derrière le guide, mesuré le long de la piste.
//              La file passe donc où le guide est passé, autour des rochers.
//              Le lien avec le leader (chameau devant) sert à la rupture.
//   'perdu'  : lien cassé, il erre (wander), reste dans le monde (boundaries).
//   'retour' : après le cri, path following le long de la piste : il vise un
//              point de piste un peu plus loin que son point le plus proche, en
//              direction de la place libre en queue de file.
// Dans tous les états : separate (entre chameaux) et avoid (rochers), puis la
// contrainte de non-pénétration (Vehicle.collide), appelée par Caravan.
// Les changements d'état sont gérés par Caravan.
// =============================================================================

class Camel extends Vehicle {
  // Couleurs du debug (cible en file / place visée en retour)
  static DEBUG_FILE = '#288c3c';
  static DEBUG_RETOUR = '#dc7814';
  static SNOUT = 37; // distance centre → bout du museau (px), le chameau mesure ~65 px
  // Couvertures de selle (rouge, indigo, vert, ocre), une par chameau
  static BLANKETS = [[168, 48, 40], [46, 62, 120], [34, 110, 96], [196, 140, 40]];

  constructor(x, y, id, heading = 0) {
    // Collision : corps r = 14 (sacs et pieds compris) et tête (cercle de 7 px à 31 px devant)
    super(x, y, { maxSpeed: 3.2, maxForce: 0.15, r: 14, heading, noseDist: 31, noseR: 7 });
    this.id = id;
    // Robe : chaque chameau a une teinte un peu différente
    const t = (id * 0.618) % 1;
    this.coat = [lerp(192, 216, t), lerp(136, 164, t), lerp(80, 106, t)];
    this.blanket = Camel.BLANKETS[id % Camel.BLANKETS.length];
    this.stride = random(TWO_PI); // phase de la marche
    this._anchor = createVector();
    this.leader = null;      // Vehicle devant lui quand state === 'file'
    this.rank = 0;           // place dans la file (0 = juste derrière le guide)
    this.state = 'file';
    this.grace = 0;          // frames restantes pendant lesquelles le lien ne peut pas casser
    this.target = createVector(x, y); // point visé (gardé pour le debug)

    // Errance plus calme que la valeur par défaut
    this.wanderDist = 40;
    this.wanderRadius = 20;
    this.wanderChange = 0.25;
  }

  applyBehaviors(caravan, params, world, obstacles) {
    // Paramètres réglables en direct (un chameau perdu erre à mi-vitesse)
    this.maxSpeed = params.camelMaxSpeed * (this.state === 'perdu' ? 0.5 : 1);
    this.maxForce = params.camelMaxForce;

    // Séparation et évitement calculés en premier : leurs vecteurs de sortie leur sont propres
    const sep = this.separate(caravan.camels, params.sepRadius);
    const avoid = this.avoid(obstacles, params.avoidLookAhead, params.avoidMargin);
    const trail = caravan.trail;

    if (this.state === 'file') {
      trail.pointAt((this.rank + 1) * params.followDist, this.target);
      this.applyForce(this.arrive(this.target, params.slowRadius).mult(params.wArrive));
    } else if (this.state === 'perdu') {
      this.applyForce(this.wander());
      this.applyForce(this.boundaries(0, 0, world.w, world.h, params.boundaryMargin).mult(2));
    } else if (this.state === 'retour') {
      // Path following : on avance le long de la piste vers la place en queue
      const sTail = caravan.tailArc(params.followDist);
      const sMe = trail.closestArc(this.pos);
      const s = sMe > sTail
        ? Math.max(sTail, sMe - params.trailLookAhead)
        : Math.min(sTail, sMe + params.trailLookAhead);
      trail.pointAt(s, this.target);
      this.applyForce(this.arrive(this.target, params.slowRadius).mult(params.wArrive));
      this.applyForce(this.boundaries(0, 0, world.w, world.h, params.boundaryMargin));
    }

    this.applyForce(avoid.mult(params.wAvoid));
    this.applyForce(sep.mult(params.wSep));
  }

  update() {
    super.update();
    // La marche avance avec la distance parcourue
    this.stride += Math.sqrt(this.vel.magSq()) * 0.22;
  }

  // Point d'attache de la corde du chameau qui suit : la croupe (repère monde)
  ropeAnchor(out) {
    const h = this.heading;
    return out.set(this.pos.x - Math.cos(h) * 19, this.pos.y - Math.sin(h) * 19);
  }

  // Corde (légèrement détendue) du museau de ce chameau à son leader
  showRope() {
    if (this.state !== 'file' || !this.leader) return;
    const h = this.heading;
    const ax = this.pos.x + Math.cos(h) * Camel.SNOUT;
    const ay = this.pos.y + Math.sin(h) * Camel.SNOUT;
    const b = this.leader.ropeAnchor(this._anchor);
    // Point de contrôle : milieu décalé sur le côté (la corde pend un peu)
    const mx = (ax + b.x) / 2 + 3;
    const my = (ay + b.y) / 2 + 4;
    push();
    noFill();
    stroke(70, 44, 26, 220);
    strokeWeight(1.6);
    beginShape();
    vertex(ax, ay);
    quadraticVertex(mx, my, b.x, b.y);
    endShape();
    pop();
  }

  // Silhouette du corps vue de dessus (en poire : épaules larges, croupe plus fine)
  static BODY = [[-21, 0], [-18, -7], [-9, -10.5], [3, -10], [13, -8], [19, -4.5], [21, 0],
    [19, 4.5], [13, 8], [3, 10], [-9, 10.5], [-18, 7]];

  static _shape(pts) {
    const n = pts.length;
    beginShape();
    for (let i = 0; i < n + 3; i++) curveVertex(pts[i % n][0], pts[i % n][1]);
    endShape(CLOSE);
  }

  // Patte : de l'épaule (ou la hanche) vers le pied, décalée de `sw` par la marche
  static _leg(lx, side, sw, c) {
    const fx = lx + sw;
    const fy = side * 13.5;
    stroke(70, 44, 26);
    strokeWeight(5.4);
    line(lx, side * 6, fx, fy);
    stroke(c[0] * 0.85, c[1] * 0.85, c[2] * 0.85);
    strokeWeight(3.2);
    line(lx, side * 6, fx, fy);
    noStroke();
    fill(70, 44, 26);
    ellipse(fx, fy, 5, 4);
  }

  // Bosse ombrée avec sa touffe de poils clairs
  static _hump(x, r, c) {
    noStroke();
    fill(c[0] * 0.86, c[1] * 0.86, c[2] * 0.86);
    circle(x, 0, r * 2);
    fill(c[0] * 1.05, c[1] * 1.05, c[2] * 1.05);
    circle(x + 0.8, -0.8, r * 1.55);
    // Poils hirsutes au sommet : petites mèches couchées vers l'arrière
    fill(232, 196, 140);
    ellipse(x + 0.5, -1.2, r * 0.95, r * 0.75);
    stroke(210, 168, 110);
    strokeWeight(1);
    line(x - 1.5, -2.5, x - 3.5, -2.8);
    line(x - 1, 0, x - 3.5, 0.2);
    line(x - 1.5, 2, x - 3.2, 2.6);
    line(x + 2, -1.5, x, -1.8);
  }

  // Chameau de Bactriane vu de dessus, tourné vers +x
  show() {
    const h = this.heading;
    const ph = this.stride;
    const c = this.coat;
    const k = this.blanket;
    const OUT_R = 70, OUT_G = 44, OUT_B = 26; // contour brun foncé

    // Ombre dans le repère monde, vers le bas à gauche comme celle des rochers
    push();
    translate(this.pos.x - 5, this.pos.y + 6);
    rotate(h);
    noStroke();
    fill(105, 78, 100, 70);
    ellipse(0, 0, 44, 22);
    ellipse(25, 0, 24, 9);
    pop();

    push();
    translate(this.pos.x, this.pos.y);
    rotate(h);

    // Pattes à l'amble (les deux pattes d'un même côté avancent ensemble) :
    // elles dépassent du corps et balancent d'avant en arrière
    const sL = Math.sin(ph) * 5;
    Camel._leg(12, -1, sL, c);
    Camel._leg(-12, -1, sL, c);
    Camel._leg(12, 1, -sL, c);
    Camel._leg(-12, 1, -sL, c);

    // Queue qui balance
    const tw = Math.sin(ph * 0.5) * 3;
    stroke(OUT_R, OUT_G, OUT_B);
    strokeWeight(1.6);
    line(-20, 0, -27, tw);
    noStroke();
    fill(OUT_R, OUT_G, OUT_B);
    ellipse(-28, tw, 5, 3);

    // Cou : trait épais avec contour (deux passes)
    const bob = Math.sin(ph * 2) * 0.8;
    const hx = 31 + bob;
    stroke(OUT_R, OUT_G, OUT_B);
    strokeWeight(9.5);
    line(15, 0, hx - 3, 0);
    stroke(c[0], c[1], c[2]);
    strokeWeight(7);
    line(15, 0, hx - 3, 0);

    // Corps
    stroke(OUT_R, OUT_G, OUT_B);
    strokeWeight(1.4);
    fill(c[0], c[1], c[2]);
    Camel._shape(Camel.BODY);

    // Tête allongée, oreilles pointues, museau plus sombre
    fill(c[0] * 0.88, c[1] * 0.88, c[2] * 0.88);
    ellipse(hx - 4.5, -4.6, 3.6, 2.6);
    ellipse(hx - 4.5, 4.6, 3.6, 2.6);
    fill(c[0], c[1], c[2]);
    ellipse(hx, 0, 13, 8.5);
    noStroke();
    fill(c[0] * 0.78, c[1] * 0.78, c[2] * 0.78);
    ellipse(hx + 4.5, 0, 5.5, 6.5);
    fill(35, 25, 20);
    circle(hx - 0.5, -3.4, 1.9);
    circle(hx - 0.5, 3.4, 1.9);
    circle(hx + 6, -1.3, 1.1);
    circle(hx + 6, 1.3, 1.1);

    // Couverture de selle rayée posée en travers, avec franges
    stroke(OUT_R, OUT_G, OUT_B);
    strokeWeight(1.2);
    fill(k[0], k[1], k[2]);
    rect(-6, -12, 9, 24, 1.5);
    stroke(236, 220, 180);
    strokeWeight(1.1);
    line(-4, -11, -4, 11);
    line(1, -11, 1, 11);
    stroke(k[0] * 0.7, k[1] * 0.7, k[2] * 0.7);
    strokeWeight(1);
    for (let fx = -5; fx <= 2; fx += 1.75) {
      line(fx, -12, fx, -13.8);
      line(fx, 12, fx, 13.8);
    }

    // Sacs de charge (outres de cuir) sur les flancs, avec leur sangle
    stroke(OUT_R, OUT_G, OUT_B);
    strokeWeight(1.2);
    fill(150, 100, 58);
    ellipse(-2, -13.5, 11, 5.5);
    ellipse(-2, 13.5, 11, 5.5);
    stroke(110, 70, 38);
    line(-2, -11, -2, -16);
    line(-2, 11, -2, 16);

    // Deux bosses ombrées
    Camel._hump(-10, 7, c);
    Camel._hump(7, 6.5, c);
    pop();

    // Signe au-dessus de la tête (non pivoté) : ? perdu, ! a entendu le cri
    if (this.state !== 'file') {
      push();
      noStroke();
      fill(120, 40, 30);
      textAlign(CENTER, CENTER);
      textSize(15);
      textStyle(BOLD);
      text(this.state === 'perdu' ? '?' : '!', this.pos.x, this.pos.y - 26);
      pop();
    }
  }

  showDebug(params) {
    push();
    // Rayon de séparation
    noFill();
    stroke(200, 60, 60, 90);
    circle(this.pos.x, this.pos.y, params.sepRadius * 2);

    if (this.state === 'file' && this.leader) {
      // Lien de la file
      stroke(40, 140, 60);
      strokeWeight(1.5);
      line(this.pos.x, this.pos.y, this.leader.pos.x, this.leader.pos.y);
      // Rayon de rupture autour du leader (discret)
      strokeWeight(1);
      stroke(40, 140, 60, 50);
      drawingContext.setLineDash([3, 6]);
      circle(this.leader.pos.x, this.leader.pos.y, params.breakDist * 2);
      drawingContext.setLineDash([]);
    }

    if (this.state === 'file' || this.state === 'retour') {
      // Cible derrière le leader (ou place en queue de file)
      const c = this.state === 'file' ? Camel.DEBUG_FILE : Camel.DEBUG_RETOUR;
      stroke(c);
      strokeWeight(1);
      line(this.pos.x, this.pos.y, this.target.x, this.target.y);
      noStroke();
      fill(c);
      circle(this.target.x, this.target.y, 6);
    }

    // Numéro du chameau
    noStroke();
    fill(40);
    textSize(10);
    textAlign(CENTER, CENTER);
    text(this.id, this.pos.x, this.pos.y + this.r * 1.8);
    pop();

    if (this.state === 'perdu') this.showWander();
    this.showAvoid();
    this.showVelocity();
  }
}
