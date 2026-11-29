// =============================================================================
// Guide — le personnage du joueur
// -----------------------------------------------------------------------------
// Il suit la cible (souris convertie en coordonnées MONDE) avec arrive :
// pleine vitesse au loin, freinage progressif dans `slowRadius`.
// Il contourne les rochers (avoid) : le joueur indique la direction, le guide
// glisse le long des obstacles. Les rochers le bloquent (Vehicle.collide).
// Apparence : bédouin vu de dessus (keffieh blanc et agal noir, bisht brun sur
// une thobe blanche, bâton), tenant la corde du premier chameau.
// =============================================================================

class Guide extends Vehicle {
  constructor(x, y) {
    super(x, y, { maxSpeed: 3.5, maxForce: 0.25, r: 15 }); // r couvre la cape et le bâton
    this.target = createVector(x, y); // cible en coordonnées monde
    this.slowRadius = 120;            // zone de freinage de l'arrive
    this.stride = 0;                  // phase de la marche
    this.stuckFrames = 0;             // frames depuis la dernière mesure de progrès
    this.stuckFrom = createVector(x, y); // position du guide lors de cette mesure
    this.unstick = 0;                 // frames de wander restantes pour se décoincer
  }

  update() {
    super.update();
    this.stride += Math.sqrt(this.vel.magSq()) * 0.3;
  }

  // La main qui tient la corde du premier chameau (repère monde)
  ropeAnchor(out) {
    const c = Math.cos(this.heading);
    const s = Math.sin(this.heading);
    return out.set(this.pos.x + 6.5 * c - 13.5 * s, this.pos.y + 6.5 * s + 13.5 * c);
  }

  setTarget(x, y) {
    this.target.set(x, y);
  }

  applyBehaviors(obstacles, params) {
    this.applyForce(this.arrive(this.target, this.slowRadius));
    this.applyForce(this.avoid(obstacles, params.avoidLookAhead, params.avoidMargin).mult(params.wAvoid));

    // Décoinçage. Toutes les stuckDelay frames (1 s), on mesure le progrès vers
    // la cible : de combien le guide s'en est rapproché depuis la mesure
    // précédente. Cible loin et progrès < stuckProgress → il est coincé : soit
    // immobile, soit (cas le plus courant, mesuré) il fait des allers-retours
    // le long du fond d'un creux entre rochers. On ajoute alors un peu de wander
    // pendant unstickFrames frames pour l'en faire glisser.
    if (++this.stuckFrames >= params.stuckDelay) {
      const dNow = Math.sqrt(Vehicle.distSq(this.pos, this.target));
      const dBefore = Math.sqrt(Vehicle.distSq(this.stuckFrom, this.target));
      if (dNow > params.stuckTargetDist && dBefore - dNow < params.stuckProgress && this.unstick === 0) {
        this.unstick = params.unstickFrames;
      }
      this.stuckFrom.set(this.pos);
      this.stuckFrames = 0;
    }
    if (this.unstick > 0) {
      this.unstick--;
      this.applyForce(this.wander().mult(params.wUnstick));
    }
  }

  // Vu de dessus, tourné vers +x (les épaules sont sur l'axe y)
  show() {
    const h = this.heading;

    // Ombre dans le repère monde, vers le bas à gauche comme celle des rochers
    push();
    translate(this.pos.x - 4, this.pos.y + 5);
    rotate(h);
    noStroke();
    fill(105, 78, 100, 75);
    ellipse(0, 0, 22, 34);
    pop();

    push();
    translate(this.pos.x, this.pos.y);
    rotate(h);
    stroke(60, 36, 20);
    strokeWeight(1.3);

    // Sandales qui dépassent devant la robe, un pied puis l'autre
    const s = Math.sin(this.stride) * 4;
    fill(96, 58, 30);
    ellipse(7 + s, -4, 7, 3.6);
    ellipse(7 - s, 4, 7, 3.6);

    // Thobe blanche, visible devant par l'ouverture du bisht
    fill(242, 238, 228);
    ellipse(2, 0, 16, 19);

    // Bisht brun : cape sur les épaules, ouverte devant
    fill(116, 66, 30);
    Guide._shape(Guide.BISHT);
    // Plis qui partent des épaules vers le dos
    noFill();
    stroke(86, 46, 18);
    strokeWeight(1);
    line(-3, -13, -10, -9);
    line(-3, 13, -10, 9);
    line(0, -15, -7, -14);
    line(0, 15, -7, 14);

    // Bras (manches du bisht), main droite qui tient le bâton et la corde
    stroke(60, 36, 20);
    strokeWeight(1.3);
    fill(116, 66, 30);
    ellipse(3, -13.5, 9, 5.5);
    ellipse(3, 13.5, 9, 5.5);
    stroke(110, 72, 38);
    strokeWeight(2.4);
    line(3, 14.5, 17, 17);
    stroke(60, 36, 20);
    strokeWeight(1.1);
    fill(176, 124, 86);
    circle(6.5, 13.5, 4);
    fill(110, 72, 38);
    circle(17, 17, 3);

    // Keffieh : pan qui retombe dans le dos, puis le dessus de la tête
    stroke(60, 36, 20);
    strokeWeight(1.3);
    fill(246, 244, 238);
    Guide._shape(Guide.KEFFIEH);
    stroke(200, 194, 184);
    strokeWeight(0.9);
    line(-11, -3, -4, -4);
    line(-11, 3, -4, 4);
    line(-12, 0, -5, 0);
    // Barbe : le croissant sombre qui dépasse devant le keffieh
    noStroke();
    fill(48, 32, 22);
    ellipse(6.3, 0, 6, 8.5);
    stroke(60, 36, 20);
    strokeWeight(1.3);
    fill(246, 244, 238);
    circle(0.5, 0, 12);
    // Plis du keffieh, de l'avant vers l'arrière
    stroke(200, 194, 184);
    strokeWeight(0.9);
    line(5, -2.5, -4.5, -4);
    line(5.5, 0.5, -5, 0.5);
    line(5, 3, -4.5, 4);
    // Agal : cordelette sombre posée en arrière du sommet
    noFill();
    stroke(45, 38, 36);
    strokeWeight(1.3);
    ellipse(-1, 0, 6.5, 8);
    pop();
  }

  // Cape (bisht) vue de dessus, ouverte devant (encoche en +x)
  static BISHT = [[6, -11], [1, -16], [-8, -15], [-12.5, -8], [-13, 0], [-12.5, 8], [-8, 15],
    [1, 16], [6, 11], [2.5, 6], [1, 0], [2.5, -6]];
  // Pan du keffieh qui couvre la nuque et le haut du dos
  static KEFFIEH = [[2, -6], [-4, -8], [-11, -7], [-14, 0], [-11, 7], [-4, 8], [2, 6]];

  static _shape(pts) {
    const n = pts.length;
    beginShape();
    for (let i = 0; i < n + 3; i++) curveVertex(pts[i % n][0], pts[i % n][1]);
    endShape(CLOSE);
  }

  showDebug() {
    push();
    noFill();
    stroke(38, 52, 110, 140);
    drawingContext.setLineDash([4, 6]);
    circle(this.target.x, this.target.y, this.slowRadius * 2);
    drawingContext.setLineDash([]);
    // Croix sur la cible
    const t = this.target;
    line(t.x - 6, t.y, t.x + 6, t.y);
    line(t.x, t.y - 6, t.x, t.y + 6);
    // Décoinçage en cours : cercle et cible du wander
    if (this.unstick > 0) {
      noStroke();
      fill(160, 40, 40);
      textAlign(CENTER, BOTTOM);
      textSize(11);
      text('décoinçage', this.pos.x, this.pos.y - this.r - 6);
    }
    pop();
    if (this.unstick > 0) this.showWander();
    this.showAvoid();
    this.showVelocity();
  }
}
