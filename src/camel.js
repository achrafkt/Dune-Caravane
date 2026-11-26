// =============================================================================
// Camel — un chameau de la caravane
// -----------------------------------------------------------------------------
// États :
//   'file'   : suit son leader (guide ou chameau devant). Il fait arrive vers un
//              point situé à `followDist` DERRIÈRE le leader (calculé depuis le
//              cap du leader, donc depuis sa vitesse) + separate.
//   'perdu'  : lien cassé, il erre (wander), reste dans le monde (boundaries).
//   'retour' : après le cri, il fait arrive vers la place libre derrière le
//              dernier chameau de la file (ou derrière le guide si la file est vide).
// Les changements d'état sont gérés par Caravan.
// =============================================================================

class Camel extends Vehicle {
  // Couleurs du debug (cible en file / place visée en retour)
  static DEBUG_FILE = '#288c3c';
  static DEBUG_RETOUR = '#dc7814';

  constructor(x, y, id, heading = 0) {
    super(x, y, { maxSpeed: 3.2, maxForce: 0.15, r: 10, heading });
    this.id = id;
    this.leader = null;      // Vehicle suivi quand state === 'file'
    this.state = 'file';
    this.grace = 0;          // frames restantes pendant lesquelles le lien ne peut pas casser
    this.target = createVector(x, y); // point visé (gardé pour le debug)

    // Errance plus calme que la valeur par défaut
    this.wanderDist = 40;
    this.wanderRadius = 20;
    this.wanderChange = 0.25;
  }

  // Point à `dist` derrière `leader`, selon son dernier cap connu. Écrit dans `out`.
  static behind(leader, dist, out) {
    return out.set(
      leader.pos.x - Math.cos(leader.heading) * dist,
      leader.pos.y - Math.sin(leader.heading) * dist
    );
  }

  applyBehaviors(caravan, params, world) {
    // Paramètres réglables en direct (un chameau perdu erre à mi-vitesse)
    this.maxSpeed = params.camelMaxSpeed * (this.state === 'perdu' ? 0.5 : 1);
    this.maxForce = params.camelMaxForce;

    // Séparation calculée en premier : son vecteur de sortie lui est propre
    const sep = this.separate(caravan.camels, params.sepRadius);

    if (this.state === 'file') {
      Camel.behind(this.leader, params.followDist, this.target);
      this.applyForce(this.arrive(this.target, params.slowRadius).mult(params.wArrive));
    } else if (this.state === 'perdu') {
      this.applyForce(this.wander());
      this.applyForce(this.boundaries(0, 0, world.w, world.h, params.boundaryMargin).mult(2));
    } else if (this.state === 'retour') {
      caravan.tailSlot(params.followDist, this.target);
      this.applyForce(this.arrive(this.target, params.slowRadius).mult(params.wArrive));
      this.applyForce(this.boundaries(0, 0, world.w, world.h, params.boundaryMargin));
    }

    this.applyForce(sep.mult(params.wSep));
  }

  // Corde entre ce chameau et son leader (dessinée sous les corps)
  showRope() {
    if (this.state !== 'file' || !this.leader) return;
    const h = this.heading;
    const lh = this.leader.heading;
    push();
    stroke(95, 65, 35, 170);
    strokeWeight(1.2);
    line(
      this.pos.x + Math.cos(h) * this.r * 2.1, this.pos.y + Math.sin(h) * this.r * 2.1,
      this.leader.pos.x - Math.cos(lh) * this.leader.r, this.leader.pos.y - Math.sin(lh) * this.leader.r
    );
    pop();
  }

  show() {
    const r = this.r;
    // Couleur selon l'état
    let body = '#b07a43';
    let hump = '#8f5f30';
    if (this.state === 'perdu') { body = '#a39276'; hump = '#86765c'; }
    else if (this.state === 'retour') { body = '#c98f4a'; hump = '#a8702f'; }

    push();
    translate(this.pos.x, this.pos.y);
    rotate(this.heading);
    noStroke();
    // Ombre
    fill(0, 0, 0, 40);
    ellipse(3, 4, r * 3, r * 1.7);
    // Cou puis tête (vers l'avant, axe +x)
    stroke(body);
    strokeWeight(r * 0.45);
    line(r * 1.1, 0, r * 1.9, 0);
    noStroke();
    fill(body);
    ellipse(0, 0, r * 2.8, r * 1.5);        // corps
    ellipse(r * 2.15, 0, r * 0.95, r * 0.65); // tête
    fill(hump);
    ellipse(-r * 0.15, 0, r * 1.2, r * 1.0); // bosse
    pop();

    // Point d'interrogation au-dessus d'un chameau perdu (non pivoté)
    if (this.state === 'perdu') {
      push();
      noStroke();
      fill(120, 40, 30);
      textAlign(CENTER, CENTER);
      textSize(14);
      textStyle(BOLD);
      text('?', this.pos.x, this.pos.y - r * 2);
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
    this.showVelocity();
  }
}
