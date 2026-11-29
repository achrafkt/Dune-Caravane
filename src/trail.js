// =============================================================================
// Trail — la piste laissée par le guide
// -----------------------------------------------------------------------------
// Le guide sème des points tous les `step` px (tampon circulaire, pas
// d'allocation après la construction). La piste est un chemin sans obstacle,
// puisque le guide vient d'y passer en les évitant.
//   • Chameaux en file : le chameau de rang i vise le point de la piste situé à
//     (i + 1) × followDist DERRIÈRE le guide, en distance mesurée le long de la
//     piste. La file épouse donc les virages autour des rochers au lieu de couper.
//   • Chameaux en retour : ils rejoignent le point de piste le plus proche qu'ils
//     VOIENT (nearestVisible), puis path following le long de la piste
//     (projectLocal) jusqu'à la queue de la file.
// Deux repères :
//   • abscisse curviligne s : 0 = position du guide, croissante vers le passé.
//     Elle glisse quand le guide avance (un point fixe voit son s augmenter).
//   • indice ABSOLU d'un point : son numéro de semis (0, 1, 2…), fixe pour
//     toujours. C'est la mémoire des chameaux (point vu, progrès sur la piste).
// =============================================================================

class Trail {
  constructor(capacity, step) {
    this.capacity = capacity;
    this.step = step;
    this.pts = [];
    for (let i = 0; i < capacity; i++) this.pts.push(createVector());
    this.head = 0;   // indice du point le plus récent dans le tampon
    this.count = 0;  // nombre de points valides
    this.pushed = 0; // nombre total de points semés (indice absolu du suivant)
    this.headPos = createVector(); // position courante du guide (s = 0)
  }

  // Tampons de recherche partagés (pas d'allocation pendant le jeu)
  static SAMPLE = 3;      // nearestVisible : un point sur SAMPLE est candidat
  static MAX_TESTS = 24;  // nearestVisible : lignes de vue testées au plus
  static _candD = new Float64Array(2048);
  static _candK = new Int32Array(2048);

  // k = 0 : point le plus récent ; k = count − 1 : le plus ancien
  get(k) {
    return this.pts[(this.head - k + this.capacity) % this.capacity];
  }

  _push(x, y) {
    this.head = (this.head + 1) % this.capacity;
    this.pts[this.head].set(x, y);
    this.count = Math.min(this.count + 1, this.capacity);
    this.pushed++;
  }

  // Piste rectiligne de longueur `length` derrière (x, y) selon `heading`
  reset(x, y, heading, length) {
    this.count = 0;
    this.pushed = 0;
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

  // ---------------------------------------------------------------------------
  // Indices absolus
  // ---------------------------------------------------------------------------

  get newestAbs() { return this.pushed - 1; }
  get oldestAbs() { return this.pushed - this.count; }
  absOfK(k) { return this.pushed - 1 - k; }
  sOfAbs(abs) { return this._s0() + (this.pushed - 1 - abs) * this.step; }
  absOfS(s) { return this.pushed - 1 - (s - this._s0()) / this.step; }
  // Le point d'indice absolu `abs` est-il encore en mémoire ?
  has(abs) { return abs >= this.oldestAbs && abs <= this.newestAbs; }

  // Point d'indice absolu (éventuellement fractionnaire) `abs`, écrit dans `out`
  pointAtAbs(abs, out) {
    return this.pointAt(this.sOfAbs(abs), out);
  }

  // ---------------------------------------------------------------------------
  // Recherches
  // ---------------------------------------------------------------------------

  // Point de piste le plus proche de `pos` qui soit VISIBLE depuis pos (ligne de
  // vue libre de rochers, voir DesertMap.lineOfSight), à moins de maxDist px.
  // Retourne son indice absolu, ou −1. Coût borné : un point sur SAMPLE est
  // candidat, puis on teste la ligne de vue du plus proche au plus loin, au plus
  // MAX_TESTS fois.
  nearestVisible(pos, world, margin, maxDist) {
    const d = Trail._candD;
    const kk = Trail._candK;
    const maxSq = maxDist * maxDist;
    let n = 0;
    for (let k = 0; k < this.count && n < d.length; k += Trail.SAMPLE) {
      const dSq = Vehicle.distSq(pos, this.get(k));
      if (dSq <= maxSq) { d[n] = dSq; kk[n] = k; n++; }
    }
    for (let t = 0; t < Trail.MAX_TESTS; t++) {
      let bi = -1;
      let bd = Infinity;
      for (let i = 0; i < n; i++) if (d[i] < bd) { bd = d[i]; bi = i; }
      if (bi < 0) return -1;
      d[bi] = Infinity;
      const p = this.get(kk[bi]);
      if (world.lineOfSight(pos.x, pos.y, p.x, p.y, margin)) return this.absOfK(kk[bi]);
    }
    return -1;
  }

  // Projection locale (path following) : indice absolu du point de piste le plus
  // proche de `pos`, cherché seulement dans [abs − w, abs + w]. Rester local
  // évite de sauter sur une autre portion de piste à travers un mur.
  projectLocal(pos, abs, w) {
    const lo = Math.max(this.oldestAbs, Math.round(abs) - w);
    const hi = Math.min(this.newestAbs, Math.round(abs) + w);
    let best = Infinity;
    let bestAbs = Math.round(abs);
    for (let a = lo; a <= hi; a++) {
      const dSq = Vehicle.distSq(pos, this.get(this.pushed - 1 - a));
      if (dSq < best) { best = dSq; bestAbs = a; }
    }
    return bestAbs;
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
