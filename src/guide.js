// =============================================================================
// Guide — le personnage du joueur
// -----------------------------------------------------------------------------
// Il suit la cible (souris convertie en coordonnées MONDE) avec arrive :
// pleine vitesse au loin, freinage progressif dans `slowRadius`.
// =============================================================================

class Guide extends Vehicle {
  constructor(x, y) {
    super(x, y, { maxSpeed: 3.5, maxForce: 0.25, r: 9 });
    this.target = createVector(x, y); // cible en coordonnées monde
    this.slowRadius = 120;            // zone de freinage de l'arrive
  }

  setTarget(x, y) {
    this.target.set(x, y);
  }

  applyBehaviors() {
    this.applyForce(this.arrive(this.target, this.slowRadius));
  }

  show() {
    const r = this.r;
    push();
    translate(this.pos.x, this.pos.y);
    rotate(this.heading);
    noStroke();
    // Ombre
    fill(0, 0, 0, 45);
    ellipse(2, 3, r * 2.4, r * 2.8);
    // Robe (bleu indigo) vue du dessus : épaules plus larges que profondes
    fill(38, 52, 110);
    ellipse(0, 0, r * 1.9, r * 2.6);
    // Bâton de guide, tenu sur le côté
    stroke(90, 60, 30);
    strokeWeight(2);
    line(r * 0.2, r * 1.1, r * 1.6, r * 1.3);
    // Turban
    noStroke();
    fill(230, 225, 210);
    circle(r * 0.15, 0, r * 1.3);
    pop();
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
    pop();
    this.showVelocity();
  }
}
