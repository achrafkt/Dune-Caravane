// =============================================================================
// Camel — un chameau de la caravane
// -----------------------------------------------------------------------------
// États :
//   'file'   : arrive vers le point de la piste du guide situé à
//              (rang + 1) × followDist derrière le guide, mesuré le long de la piste.
//              La file passe donc où le guide est passé, autour des rochers.
//              Le lien avec le leader (chameau devant) sert à la rupture.
//   'perdu'  : lien cassé. Il forme un petit troupeau avec les autres perdus
//              (cohesion + align + separate) avec un peu de wander, et reste dans
//              le monde (boundaries). Il se souvient du dernier point de piste
//              qu'il a VU (ligne de vue libre de rochers).
//   'volé'   : pris par un pillard. Leader following : arrive vers un point
//              situé derrière le pillard (son leader), au bout de la longe,
//              jusqu'au camp, où il disparaît (Caravan.release).
//   'retour' : après le cri (ou seul, au bout de autoReturn s selon le niveau) :
//              1. 'rejoindre' : seek vers le point de piste le plus proche qu'il
//                 voit ; s'il n'en voit aucun, vers le dernier point vu (mémoire) ;
//              2. 'piste' : path following le long de la piste (projection
//                 locale, voir Trail.projectLocal) jusqu'à la place en queue.
//              Ça évite le chameau qui fonce vers la piste à travers un mur.
// Dans tous les états : evade du pillard le plus proche (niveaux 4 et 5),
// separate (entre chameaux) et avoid (rochers), puis la
// contrainte de non-pénétration (Vehicle.collide), appelée par Caravan.
// Les changements d'état sont gérés par Caravan.
// =============================================================================

class Camel extends Vehicle {
  // Couleurs du debug (cible en file / place visée en retour)
  static DEBUG_FILE = '#288c3c';
  static DEBUG_RETOUR = '#dc7814';
  static SIGHT_EVERY = 20;   // en retour : frames entre deux recherches de ligne de vue
  static MEMORY_EVERY = 30;  // perdu : frames entre deux mises à jour de la mémoire
  static REACH = 30;         // distance à laquelle le point de piste visé est atteint (px)
  static PROJECT_WINDOW = 8; // path following : fenêtre de projection (± points de piste)
  static LEAD_BEHIND = 50; // chameau volé : distance visée derrière le pillard (px)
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
    this._fAvoidDune = createVector();
    this.leader = null;      // Vehicle devant lui quand state === 'file'
    this.rank = 0;           // place dans la file (0 = juste derrière le guide)
    this.state = 'file';
    this.grace = 0;          // frames restantes pendant lesquelles le lien ne peut pas casser
    this.target = createVector(x, y); // point visé (gardé pour le debug)

    // Perdu / retour
    this.lostFrames = 0;           // frames passées perdu (retour autonome)
    this.phase = 'rejoindre';      // en retour : 'rejoindre' puis 'piste'
    this.goalAbs = -1;             // point de piste visé (indice absolu), −1 : aucun
    this.goalSeen = false;         // vrai : point vu à l'instant ; faux : point de mémoire
    this.goal = createVector(x, y);// position visée en phase 'rejoindre'
    this.seenAbs = -1;             // mémoire : dernier point de piste vu (indice absolu)
    this.seenPos = createVector(x, y); // … et sa position (la piste peut l'oublier)
    this.pathAbs = 0;              // progrès sur la piste en phase 'piste' (indice absolu)
    this.sightTimer = 0;           // frames avant la prochaine recherche de ligne de vue

    // Errance plus calme que la valeur par défaut
    this.wanderDist = 40;
    this.wanderRadius = 20;
    this.wanderChange = 0.25;
  }

  applyBehaviors(caravan, params, world, obstacles) {
    if (this.state === 'volé') {
      this._followRaider(params, obstacles);
      return;
    }
    // Paramètres réglables en direct : un perdu erre à mi-vitesse, un chameau
    // qui revient marche à returnSpeed (il hésite, il est fatigué)
    let speed = 1;
    if (this.state === 'perdu') speed = 0.5;
    else if (this.state === 'retour') speed = params.returnSpeed;
    this.maxSpeed = params.camelMaxSpeed * speed;
    this.maxForce = params.camelMaxForce;

    // Séparation et évitement des rochers calculés en premier : leurs vecteurs de
    // sortie leur sont propres. L'évitement des dunes vient après le choix de la
    // cible (il en dépend, voir plus bas).
    const sep = this.separate(caravan.camels, params.sepRadius);
    const avoid = this.avoid(obstacles, params.avoidLookAhead, params.avoidMargin);
    const rockAvoided = this.avoiding;
    const trail = caravan.trail;

    if (this.state === 'file') {
      trail.pointAt((this.rank + 1) * params.followDist, this.target);
      this.applyForce(this.arrive(this.target, params.slowRadius).mult(params.wArrive));
    } else if (this.state === 'perdu') {
      this.lostFrames++;
      // Mémoire : de temps en temps, regarder si on voit la piste
      if (--this.sightTimer <= 0) {
        this.sightTimer = Camel.MEMORY_EVERY;
        const abs = trail.nearestVisible(this.pos, world, this.r * 0.6, params.sightDist);
        if (abs >= 0) this._remember(trail, abs);
      }
      this._herd(caravan.herd, params, world);
    } else if (this.state === 'retour') {
      this._return(caravan, params, world);
      this.applyForce(this.boundaries(0, 0, world.w, world.h, params.boundaryMargin));
    }

    // Dunes : contournées… sauf celle où se trouve la cible. Si le guide a
    // traversé une dune, la place du chameau sur la piste est dedans : il la
    // traverse aussi, freiné par le frottement (sinon il tournerait autour de
    // sa cible sans jamais l'atteindre). Un perdu (sans cible) les contourne toutes.
    if (world.dunes) {
      let targetInDune = false;
      if (this.state !== 'perdu') for (const d of world.dunes) if (d.contains(this.target)) targetInDune = true;
      if (!targetInDune) {
        this.applyForce(this.avoid(world.dunes, params.avoidLookAhead, params.avoidMargin, this._fAvoidDune)
          .mult(params.wAvoidDune));
        if (rockAvoided) this.avoiding = rockAvoided; // le debug montre le rocher en priorité
      }
    }
    this.applyForce(avoid.mult(params.wAvoid));
    this.applyForce(sep.mult(params.wSep));

    // Pillards : evade du plus proche s'il est à moins de camelEvadeDist px
    let raider = null;
    let bestSq = params.camelEvadeDist * params.camelEvadeDist;
    for (const r of caravan.raiders) {
      const dSq = Vehicle.distSq(this.pos, r.pos);
      if (dSq < bestSq) { raider = r; bestSq = dSq; }
    }
    if (raider) this.applyForce(this.evade(raider, Infinity, 20).mult(params.wEvadeRaider));
  }

  // Chameau volé : leader following derrière le pillard (this.leader), tiré un
  // peu plus vite qu'il ne marche, en contournant les rochers
  _followRaider(params, obstacles) {
    const r = this.leader;
    this.maxSpeed = params.camelMaxSpeed * 1.3;
    this.maxForce = params.camelMaxForce * 1.5;
    const h = r.heading;
    this.target.set(r.pos.x - Math.cos(h) * Camel.LEAD_BEHIND, r.pos.y - Math.sin(h) * Camel.LEAD_BEHIND);
    this.applyForce(this.arrive(this.target, params.slowRadius).mult(params.wArrive));
    this.applyForce(this.avoid(obstacles, params.avoidLookAhead, params.avoidMargin).mult(params.wAvoid));
  }

  // Petit troupeau des perdus : cohesion + align entre perdus, un peu de wander
  _herd(herd, params, world) {
    this.applyForce(this.cohesion(herd, params.herdRadius).mult(params.wCohesion));
    this.applyForce(this.align(herd, params.herdRadius).mult(params.wAlign));
    this.applyForce(this.wander().mult(params.wWanderLost));
    this.applyForce(this.boundaries(0, 0, world.w, world.h, params.boundaryMargin).mult(2));
  }

  _remember(trail, abs) {
    this.seenAbs = abs;
    trail.pointAtAbs(abs, this.seenPos);
  }

  // Lien cassé : le chameau était sur la piste à l'indice abs, il s'en souvient
  startLost(trail, abs) {
    this.state = 'perdu';
    this.leader = null;
    this.lostFrames = 0;
    this.sightTimer = Camel.MEMORY_EVERY;
    this._remember(trail, abs);
  }

  // Début du retour. fromMemory : partir d'abord vers le dernier point vu
  // (retour autonome) au lieu de chercher tout de suite la piste des yeux.
  startReturn(fromMemory) {
    this.state = 'retour';
    this.phase = 'rejoindre';
    this.goalAbs = -1;
    this.goalSeen = false;
    this.sightTimer = fromMemory ? 60 : 0;
  }

  _return(caravan, params, world) {
    const trail = caravan.trail;

    if (this.phase === 'rejoindre') {
      // Chercher des yeux le point de piste le plus proche (pas à chaque frame)
      if (--this.sightTimer <= 0) {
        this.sightTimer = Camel.SIGHT_EVERY;
        const abs = trail.nearestVisible(this.pos, world, this.r * 0.6, params.sightDist);
        this.goalSeen = abs >= 0;
        if (this.goalSeen) {
          this.goalAbs = abs;
          this._remember(trail, abs);
        }
      }
      // Où aller : le point vu ; sinon le dernier point vu (mémoire)
      const seen = this.goalSeen && trail.has(this.goalAbs);
      if (seen) trail.pointAtAbs(this.goalAbs, this.goal);
      else this.goal.set(this.seenPos);
      this.target.set(this.goal);
      const atGoal = Vehicle.distSq(this.pos, this.goal) < Camel.REACH * Camel.REACH;
      if (!seen && atGoal && !trail.has(this.seenAbs)) {
        // Rien en vue et mémoire épuisée : explorer (troupeau + wander) jusqu'à voir la piste
        this._herd(caravan.herd, params, world);
        return;
      }
      this.applyForce(this.seek(this.goal).mult(params.wArrive));
      if (atGoal) {
        const abs = seen ? this.goalAbs : this.seenAbs;
        if (trail.has(abs)) {
          this.phase = 'piste';
          this.pathAbs = abs;
        } else {
          this.sightTimer = 0; // point oublié par la piste : regarder autour
        }
      }
      return;
    }

    // Phase 'piste' : path following. Projection locale sur la piste, puis on
    // vise un point trailLookAhead px plus loin en direction de la queue.
    if (!trail.has(this.pathAbs)) {
      this.startReturn(false);
      return;
    }
    this.pathAbs = trail.projectLocal(this.pos, this.pathAbs, Camel.PROJECT_WINDOW);
    const tailAbs = trail.absOfS(caravan.tailArc(params.followDist));
    const look = params.trailLookAhead / trail.step;
    const goalAbs = this.pathAbs < tailAbs
      ? Math.min(tailAbs, this.pathAbs + look)
      : Math.max(tailAbs, this.pathAbs - look);
    trail.pointAtAbs(goalAbs, this.target);
    this.applyForce(this.arrive(this.target, params.slowRadius).mult(params.wArrive));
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
    if ((this.state !== 'file' && this.state !== 'volé') || !this.leader) return;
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
    if (this.state === 'perdu' || this.state === 'retour') {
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

    if (this.state === 'file' || this.state === 'volé' || (this.state === 'retour' && this.phase === 'piste')) {
      // Place dans la file, ou point visé le long de la piste (path following)
      const c = this.state === 'file' ? Camel.DEBUG_FILE : Camel.DEBUG_RETOUR;
      stroke(c);
      strokeWeight(1);
      line(this.pos.x, this.pos.y, this.target.x, this.target.y);
      noStroke();
      fill(c);
      circle(this.target.x, this.target.y, 6);
    } else if (this.state === 'retour') {
      // Ligne de vue vers le point de piste visé : pleine si vu, pointillée si mémoire
      if (this.goalSeen) stroke(40, 150, 70);
      else stroke(200, 110, 30);
      strokeWeight(2);
      if (!this.goalSeen) drawingContext.setLineDash([6, 5]);
      line(this.pos.x, this.pos.y, this.goal.x, this.goal.y);
      drawingContext.setLineDash([]);
      noStroke();
      fill(40, 150, 70);
      circle(this.goal.x, this.goal.y, 8);
    } else if (this.state === 'perdu' && this.seenAbs >= 0) {
      // Mémoire : dernier point de piste vu
      stroke(120, 60, 160, 150);
      strokeWeight(1);
      drawingContext.setLineDash([3, 5]);
      line(this.pos.x, this.pos.y, this.seenPos.x, this.seenPos.y);
      drawingContext.setLineDash([]);
      noStroke();
      fill(120, 60, 160);
      circle(this.seenPos.x, this.seenPos.y, 5);
    }

    // État du chameau au-dessus de lui
    noStroke();
    fill(40);
    textSize(10);
    textAlign(CENTER, BOTTOM);
    let label = this.state;
    if (this.state === 'retour') label += ' · ' + this.phase;
    else if (this.state === 'perdu') label += ' · ' + Math.floor(this.lostFrames / 60) + ' s';
    text(label, this.pos.x, this.pos.y - this.r - 14);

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
