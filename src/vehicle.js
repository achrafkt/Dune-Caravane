// =============================================================================
// Vehicle — Simple Vehicle Model de Craig Reynolds
// -----------------------------------------------------------------------------
// Classe de base de tout ce qui bouge. Une entité ne se déplace QUE par forces :
//   applyForce(f) accumule dans acc, puis update() intègre (Euler) :
//   vel += acc ; vel limitée à maxSpeed ; pos += vel ; acc = 0.
// Chaque comportement retourne une force (p5.Vector) limitée à maxForce :
//   steering = limit(vitesseDésirée − vitesseActuelle, maxForce).
//
// Pas d'allocation dans la boucle : chaque comportement écrit dans un vecteur
// de sortie pré-alloué (paramètre `out`, optionnel). Si une sous-classe appelle
// deux fois le même comportement dans une frame, elle passe son propre `out`.
// =============================================================================

class Vehicle {
  constructor(x, y, options = {}) {
    // --- Modèle de Reynolds ---
    this.pos = createVector(x, y);
    this.vel = createVector(0, 0);
    this.acc = createVector(0, 0);
    this.maxSpeed = options.maxSpeed ?? 3;
    this.maxForce = options.maxForce ?? 0.15;
    this.r = options.r ?? 10;

    // Dernier cap connu (radians). Conservé quand la vitesse est quasi nulle,
    // pour que l'orientation et les points « derrière » ne sautent pas.
    this.heading = options.heading ?? 0;

    // --- Paramètres du wander (cercle projeté devant le véhicule) ---
    this.wanderDist = 60;     // distance du centre du cercle devant le véhicule
    this.wanderRadius = 25;   // rayon du cercle
    this.wanderChange = 0.3;  // variation aléatoire max de l'angle par frame
    this.wanderTheta = random(TWO_PI);
    this.wanderCenter = createVector(); // gardés pour l'affichage debug
    this.wanderTarget = createVector();

    // --- Vecteurs de travail (évitent les allocations) ---
    this._desired = createVector();
    this._fSeek = createVector();
    this._fFlee = createVector();
    this._fArrive = createVector();
    this._fWander = createVector();
    this._fSeparate = createVector();
    this._fBoundaries = createVector();
  }

  // ---------------------------------------------------------------------------
  // Moteur physique
  // ---------------------------------------------------------------------------

  applyForce(force) {
    this.acc.add(force);
  }

  update() {
    this.vel.add(this.acc);
    this.vel.limit(this.maxSpeed);
    this.pos.add(this.vel);
    this.acc.set(0, 0);
    // Mise à jour du cap seulement si on bouge vraiment
    if (this.vel.magSq() > 0.0001) this.heading = this.vel.heading();
  }

  // Formule de Reynolds : out = limit(desired − vel, maxForce)
  _steer(desired, out) {
    return out.set(desired).sub(this.vel).limit(this.maxForce);
  }

  // Distance au carré entre deux p5.Vector, sans allocation ni racine carrée
  static distSq(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return dx * dx + dy * dy;
  }

  // ---------------------------------------------------------------------------
  // Comportements — chacun retourne une force limitée à maxForce
  // ---------------------------------------------------------------------------

  // Seek : fonce vers la cible à vitesse max
  seek(target, out = this._fSeek) {
    this._desired.set(target).sub(this.pos).setMag(this.maxSpeed);
    return this._steer(this._desired, out);
  }

  // Flee : fuit la cible ; ignorée au-delà de `radius` (infini par défaut)
  flee(target, radius = Infinity, out = this._fFlee) {
    const d = this._desired.set(this.pos).sub(target);
    if (d.magSq() > radius * radius) return out.set(0, 0);
    d.setMag(this.maxSpeed);
    return this._steer(d, out);
  }

  // Arrive : comme seek, mais freine linéairement dans la zone `slowRadius`
  arrive(target, slowRadius, out = this._fArrive) {
    const d = this._desired.set(target).sub(this.pos);
    const dSq = d.magSq();
    let speed = this.maxSpeed;
    if (dSq < slowRadius * slowRadius) {
      speed = (this.maxSpeed * Math.sqrt(dSq)) / slowRadius;
    }
    d.setMag(speed);
    return this._steer(d, out);
  }

  // Wander : seek vers un point qui se balade sur un cercle projeté devant
  wander(out = this._fWander) {
    this.wanderTheta += random(-this.wanderChange, this.wanderChange);
    const h = this.heading;
    this.wanderCenter.set(
      this.pos.x + Math.cos(h) * this.wanderDist,
      this.pos.y + Math.sin(h) * this.wanderDist
    );
    const a = this.wanderTheta + h;
    this.wanderTarget.set(
      this.wanderCenter.x + Math.cos(a) * this.wanderRadius,
      this.wanderCenter.y + Math.sin(a) * this.wanderRadius
    );
    return this.seek(this.wanderTarget, out);
  }

  // Separate : s'éloigne des voisins plus proches que `radius`,
  // chaque voisin pesant en 1/distance (d / d² a pour norme 1/d).
  separate(others, radius, out = this._fSeparate) {
    const sum = this._desired.set(0, 0);
    const rSq = radius * radius;
    let count = 0;
    for (const other of others) {
      if (other === this) continue;
      const dx = this.pos.x - other.pos.x;
      const dy = this.pos.y - other.pos.y;
      const dSq = dx * dx + dy * dy;
      if (dSq > 0 && dSq < rSq) {
        sum.x += dx / dSq;
        sum.y += dy / dSq;
        count++;
      }
    }
    if (count === 0) return out.set(0, 0);
    sum.setMag(this.maxSpeed);
    return this._steer(sum, out);
  }

  // Boundaries (« stay within walls » de Reynolds) : à moins de `margin`
  // d'un bord du rectangle [x0,x1]×[y0,y1], vise une vitesse vers l'intérieur.
  boundaries(x0, y0, x1, y1, margin, out = this._fBoundaries) {
    const d = this._desired.set(this.vel);
    let active = false;
    if (this.pos.x < x0 + margin) { d.x = this.maxSpeed; active = true; }
    else if (this.pos.x > x1 - margin) { d.x = -this.maxSpeed; active = true; }
    if (this.pos.y < y0 + margin) { d.y = this.maxSpeed; active = true; }
    else if (this.pos.y > y1 - margin) { d.y = -this.maxSpeed; active = true; }
    if (!active) return out.set(0, 0);
    d.setMag(this.maxSpeed);
    return this._steer(d, out);
  }

  // ---------------------------------------------------------------------------
  // Affichage (à surcharger) et aides debug
  // ---------------------------------------------------------------------------

  show() {
    push();
    translate(this.pos.x, this.pos.y);
    rotate(this.heading);
    noStroke();
    fill(80);
    triangle(this.r, 0, -this.r, -this.r * 0.6, -this.r, this.r * 0.6);
    pop();
  }

  // Vecteur vitesse (multiplié par `scale` pour être visible)
  showVelocity(scale = 12) {
    push();
    stroke(30, 90, 200);
    strokeWeight(1.5);
    line(this.pos.x, this.pos.y,
      this.pos.x + this.vel.x * scale, this.pos.y + this.vel.y * scale);
    pop();
  }

  // Cercle et cible du wander
  showWander() {
    push();
    noFill();
    stroke(120, 60, 160, 160);
    circle(this.wanderCenter.x, this.wanderCenter.y, this.wanderRadius * 2);
    line(this.pos.x, this.pos.y, this.wanderCenter.x, this.wanderCenter.y);
    fill(120, 60, 160);
    noStroke();
    circle(this.wanderTarget.x, this.wanderTarget.y, 5);
    pop();
  }
}
