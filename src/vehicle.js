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
    this._fAvoid = createVector();
    this._fCohesion = createVector();
    this._fAlign = createVector();
    this._avg = createVector();
    this._fCollide = createVector();
    this._fFriction = createVector();
    this._fPursue = createVector();
    this._fEvade = createVector();
    this._next = createVector();
    // Point anticipé par le dernier pursue / evade (gardé pour le debug)
    this.predicted = createVector(x, y);

    // --- Évitement d'obstacles (gardés pour l'affichage debug) ---
    this.avoiding = null;  // obstacle évité à cette frame (ou null)
    this.avoidAhead = 0;   // longueur de la zone d'anticipation

    // --- Forme de collision : corps (cercle de rayon r centré sur pos) et,
    //     optionnellement, un « museau » (cercle noseR à noseDist devant) ---
    this.noseDist = options.noseDist ?? 0;
    this.noseR = options.noseR ?? 0;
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

  // Position future de `target` (un Vehicle) écrite dans this.predicted :
  // pos + vel × T, avec T = distance / maxSpeed (temps pour l'atteindre),
  // borné à maxPredict frames (sinon, de loin, on viserait n'importe où).
  _predict(target, maxPredict) {
    const d = Math.sqrt(Vehicle.distSq(this.pos, target.pos));
    const T = Math.min(maxPredict, d / Math.max(this.maxSpeed, 0.01));
    return this.predicted.set(target.pos.x + target.vel.x * T, target.pos.y + target.vel.y * T);
  }

  // Pursue : seek vers la position anticipée de la cible
  pursue(target, maxPredict = 60, out = this._fPursue) {
    return this.seek(this._predict(target, maxPredict), out);
  }

  // Evade : flee de la position anticipée de la cible ; ignorée si la cible
  // (sa position actuelle) est au-delà de `radius`
  evade(target, radius = Infinity, maxPredict = 60, out = this._fEvade) {
    if (Vehicle.distSq(this.pos, target.pos) > radius * radius) return out.set(0, 0);
    return this.flee(this._predict(target, maxPredict), Infinity, out);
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

  // Cohesion (flocking de Reynolds) : seek vers le centre des voisins à moins de `radius`
  cohesion(others, radius, out = this._fCohesion) {
    const c = this._avg.set(0, 0);
    const rSq = radius * radius;
    let count = 0;
    for (const other of others) {
      if (other === this) continue;
      if (Vehicle.distSq(this.pos, other.pos) < rSq) {
        c.x += other.pos.x;
        c.y += other.pos.y;
        count++;
      }
    }
    if (count === 0) return out.set(0, 0);
    c.x /= count;
    c.y /= count;
    return this.seek(c, out);
  }

  // Align (flocking de Reynolds) : vise la vitesse moyenne des voisins à moins de `radius`
  align(others, radius, out = this._fAlign) {
    const v = this._desired.set(0, 0);
    const rSq = radius * radius;
    let count = 0;
    for (const other of others) {
      if (other === this) continue;
      if (Vehicle.distSq(this.pos, other.pos) < rSq) {
        v.x += other.vel.x;
        v.y += other.vel.y;
        count++;
      }
    }
    if (count === 0 || v.magSq() < 1e-6) return out.set(0, 0);
    v.setMag(this.maxSpeed);
    return this._steer(v, out);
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

  // Avoid (« obstacle avoidance » de Reynolds). Les obstacles sont des cercles
  // { pos, r }. On regarde devant soi un couloir de largeur 2 × (r + margin) et
  // de longueur `ahead` (proportionnelle à la vitesse). Pour le premier
  // obstacle qui coupe ce couloir, la vitesse désirée part sur le côté opposé
  // à l'obstacle, et elle est d'autant plus latérale que le contact est proche.
  // Si le véhicule est déjà en contact, il fuit le centre de l'obstacle.
  avoid(obstacles, lookAhead, margin, out = this._fAvoid) {
    const fx = Math.cos(this.heading);
    const fy = Math.sin(this.heading);
    // (maxSpeed peut valoir 0 : véhicule immobilisé → pas d'anticipation, pas de NaN)
    const speedRatio = this.maxSpeed > 0 ? Math.min(1, Math.sqrt(this.vel.magSq()) / this.maxSpeed) : 0;
    const ahead = this.r + lookAhead * speedRatio;
    this.avoidAhead = ahead;
    this.avoiding = null;

    let best = null, bestT = Infinity, bestLy = 0;
    let inside = null, insideDepth = 0;
    for (const o of obstacles) {
      const dx = o.pos.x - this.pos.x;
      const dy = o.pos.y - this.pos.y;
      const dSq = dx * dx + dy * dy;
      const R = o.r + this.r + margin;    // rayon « gonflé » de l'obstacle
      const reach = ahead + R;
      if (dSq > reach * reach) continue;  // trop loin : rejet rapide
      const contact = o.r + this.r;
      if (dSq < contact * contact) {      // déjà en contact
        const depth = contact - Math.sqrt(dSq);
        if (depth > insideDepth) { inside = o; insideDepth = depth; }
        continue;
      }
      // Repère local : lx devant, ly sur la normale gauche n = (−fy, fx)
      const lx = dx * fx + dy * fy;
      if (lx <= 0) continue;              // derrière
      const ly = -dx * fy + dy * fx;
      if (Math.abs(ly) >= R) continue;    // hors du couloir
      const t = lx - Math.sqrt(R * R - ly * ly); // distance avant d'entrer dans R
      if (t > ahead) continue;
      if (t < bestT) { bestT = t; best = o; bestLy = ly; }
    }

    if (inside) {
      this.avoiding = inside;
      return this.flee(inside.pos, Infinity, out);
    }
    if (!best) return out.set(0, 0);
    this.avoiding = best;
    const urgency = 1 - constrain(bestT / ahead, 0, 1);
    const side = bestLy > 0 ? -1 : 1; // obstacle à gauche → on part à droite
    const d = this._desired.set(
      fx * (1 - urgency) - fy * side,
      fy * (1 - urgency) + fx * side
    ).setMag(this.maxSpeed);
    return this._steer(d, out);
  }

  // ---------------------------------------------------------------------------
  // Frottement (sable mou, dunes)
  // ---------------------------------------------------------------------------
  // Force physique opposée à la vitesse : f = −k × vel. Ce n'est pas un
  // comportement de pilotage : le terrain freine, et la vitesse d'équilibre
  // devient ≈ maxForce / k (un véhicule à faible maxForce ralentit davantage).
  friction(k, out = this._fFriction) {
    return out.set(this.vel).mult(-k);
  }

  // ---------------------------------------------------------------------------
  // Contrainte de non-pénétration (réaction des rochers)
  // ---------------------------------------------------------------------------
  // À appeler APRÈS les comportements et juste AVANT update(). Ce n'est pas un
  // comportement de pilotage mais la réaction physique du rocher : une force qui
  // retire exactement la part de la vitesse qui ferait entrer le corps (ou le
  // museau) dans un rocher. Le véhicule glisse le long du bord. Cette force
  // n'est volontairement PAS limitée à maxForce : sinon, en poussant assez fort
  // (arrive + separate…), on pourrait traverser un rocher.
  collide(obstacles) {
    // Vitesse qu'aurait le véhicule à la fin de la frame
    const v = this._next.set(this.vel).add(this.acc).limit(this.maxSpeed);
    // Plusieurs passes : un coin entre deux rochers demande plusieurs corrections,
    // et corriger v fait tourner le véhicule, donc bouge le museau
    for (let pass = 0; pass < 4; pass++) {
      const h = v.magSq() > 0.0001 ? v.heading() : this.heading;
      const nx = Math.cos(h) * this.noseDist;
      const ny = Math.sin(h) * this.noseDist;
      let touched = false;
      for (const o of obstacles) {
        if (this._pushOut(o, 0, 0, this.r, v)) touched = true;
        if (this.noseR > 0 && this._pushOut(o, nx, ny, this.noseR, v)) touched = true;
      }
      if (!touched) break;
    }
    // Force = vitesse corrigée − vitesse qu'on aurait eue sans correction
    this.applyForce(this._fCollide.set(v).sub(this.vel).sub(this.acc));
  }

  // Si le cercle (pos + v + (ox, oy), rad) entre dans le rocher o, corrige v
  // pour qu'il s'arrête pile sur son bord. Retourne vrai s'il y a eu correction.
  _pushOut(o, ox, oy, rad, v) {
    const dx = this.pos.x + v.x + ox - o.pos.x;
    const dy = this.pos.y + v.y + oy - o.pos.y;
    const R = o.r + rad;
    const dSq = dx * dx + dy * dy;
    if (dSq >= R * R) return false;
    const d = Math.sqrt(dSq) || 0.0001;
    const push = R - d;
    v.x += (dx / d) * push;
    v.y += (dy / d) * push;
    return true;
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

  // Zone d'anticipation de l'évitement, et obstacle évité en rouge
  showAvoid() {
    push();
    stroke(200, 50, 40, 150);
    strokeWeight(1);
    const h = this.heading;
    line(this.pos.x, this.pos.y,
      this.pos.x + Math.cos(h) * this.avoidAhead, this.pos.y + Math.sin(h) * this.avoidAhead);
    if (this.avoiding) {
      noFill();
      strokeWeight(2);
      circle(this.avoiding.pos.x, this.avoiding.pos.y, this.avoiding.r * 2);
    }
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
