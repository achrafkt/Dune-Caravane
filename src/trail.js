// =============================================================================
// Trail — la piste laissée par le guide
// -----------------------------------------------------------------------------
// Le guide sème des points tous les `step` px (tampon circulaire, pas
// d'allocation après la construction). La piste est un chemin sans obstacle,
// puisque le guide vient d'y passer en les évitant.
//   • Chameaux en file : le chameau de rang i vise le point de la piste situé à
//     (i + 1) × followDist DERRIÈRE le guide, en distance mesurée le long de la
//     piste. La file épouse donc les virages autour des rochers au lieu de couper.
//   • Chameaux en retour : path following. Ils rejoignent le point de piste le
//     plus proche, puis avancent le long de la piste jusqu'à la queue de la file.
// Abscisse curviligne s : 0 = position du guide, croissante vers le passé.
// =============================================================================

class Trail {
  constructor(capacity, step) {
    this.capacity = capacity;
    this.step = step;
    this.pts = [];
    for (let i = 0; i < capacity; i++) this.pts.push(createVector());
    this.head = 0;   // indice du point le plus récent dans le tampon
    this.count = 0;  // nombre de points valides
    this.headPos = createVector(); // position courante du guide (s = 0)
  }

  // k = 0 : point le plus récent ; k = count − 1 : le plus ancien
  get(k) {
    return this.pts[(this.head - k + this.capacity) % this.capacity];
  }

  _push(x, y) {
    this.head = (this.head + 1) % this.capacity;
    this.pts[this.head].set(x, y);
    this.count = Math.min(this.count + 1, this.capacity);
  }

  // Piste rectiligne de longueur `length` derrière (x, y) selon `heading`
  reset(x, y, heading, length) {
    this.count = 0;
    const n = Math.min(this.capacity, Math.ceil(length / this.step) + 1);
    const cx = Math.cos(heading);
    const cy = Math.sin(heading);
    for (let i = n; i >= 1; i--) this._push(x - cx * i * this.step, y - cy * i * this.step);
    this.headPos.set(x, y);
  }

  // À appeler à chaque frame avec la position du guide
  record(pos) {
    this.headPos.set(pos);
    let last = this.get(0);
    let d = Math.sqrt(Vehicle.distSq(pos, last));
    // Points espacés exactement de `step` (plusieurs si le guide va vite)
    while (d >= this.step) {
      const f = this.step / d;
      this._push(last.x + (pos.x - last.x) * f, last.y + (pos.y - last.y) * f);
      last = this.get(0);
      d -= this.step;
    }
  }

  // Abscisse du point le plus récent (distance guide → premier point)
  _s0() {
    return Math.sqrt(Vehicle.distSq(this.headPos, this.get(0)));
  }

  get length() {
    return this._s0() + (this.count - 1) * this.step;
  }

  // Point de la piste à l'abscisse s, écrit dans `out`
  pointAt(s, out) {
    const s0 = this._s0();
    const p0 = this.get(0);
    if (s <= s0) {
      const f = s0 > 0 ? Math.max(0, s) / s0 : 0;
      return out.set(lerp(this.headPos.x, p0.x, f), lerp(this.headPos.y, p0.y, f));
    }
    const k = (s - s0) / this.step;
    const i = Math.floor(k);
    if (i >= this.count - 1) return out.set(this.get(this.count - 1)); // bout de la piste
    const a = this.get(i);
    const b = this.get(i + 1);
    const f = k - i;
    return out.set(lerp(a.x, b.x, f), lerp(a.y, b.y, f));
  }

  // Abscisse du point de piste le plus proche de `pos`
  closestArc(pos) {
    let best = Vehicle.distSq(pos, this.headPos);
    let bestK = -1;
    for (let k = 0; k < this.count; k++) {
      const dSq = Vehicle.distSq(pos, this.get(k));
      if (dSq < best) { best = dSq; bestK = k; }
    }
    return bestK < 0 ? 0 : this._s0() + bestK * this.step;
  }

  showDebug() {
    push();
    noFill();
    stroke(60, 40, 120, 120);
    strokeWeight(1);
    drawingContext.setLineDash([2, 5]);
    beginShape();
    vertex(this.headPos.x, this.headPos.y);
    for (let k = 0; k < this.count; k++) {
      const p = this.get(k);
      vertex(p.x, p.y);
    }
    endShape();
    drawingContext.setLineDash([]);
    pop();
  }
}
