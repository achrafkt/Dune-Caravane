// =============================================================================
// AutoPilot — pilote automatique du guide (mode démo de l'écran titre, tests)
// -----------------------------------------------------------------------------
// Il remplace la souris : il ne fait que choisir la CIBLE du guide, le guide se
// déplace ensuite par ses propres forces (arrive + avoid + collide), comme en jeu.
// Itinéraire : pour chaque mur de rochers, le passage le plus proche du
// précédent, abordé par trois points (avant, milieu, après), puis l'approche
// de la porte de B, la porte et le centre de la cour.
// Prudence : s'il y a des chameaux perdus, il crie toutes les CRY_EVERY frames
// et reste sur place pour les attendre (au plus WAIT_MAX frames d'affilée).
// =============================================================================

class AutoPilot {
  static REACH = 40;          // distance à laquelle un point de passage est atteint (px)
  static APPROACH = 170;      // recul avant / après chaque passage (px)
  static CRY_EVERY = 180;     // frames entre deux cris
  static WAIT_MAX = 600;      // attente maximale des perdus (frames)
  static STUCK_FRAMES = 1800; // sans atteindre le point suivant → bloqué

  constructor(desert) {
    this.desert = desert;
    this.waypoints = [];
    let cy = desert.start.y;
    for (let k = 0; k < desert.level.walls; k++) {
      let best = null;
      for (const g of desert.gaps) {
        if (g.wall === k && (!best || Math.abs(g.y - cy) < Math.abs(best.y - cy))) best = g;
      }
      const A = AutoPilot.APPROACH;
      this.waypoints.push([best.x - A, best.y], [best.x, best.y], [best.x + A, best.y]);
      cy = best.y;
    }
    const gb = desert.cityB.gate;
    const cb = desert.cityB.center;
    this.waypoints.push([gb.x - 220, gb.y], [gb.x, gb.y], [cb.x, cb.y]);

    this.index = 0;
    this.since = 0;        // frames depuis le dernier point atteint
    this.waited = 0;       // frames d'attente des perdus
    this.cryCooldown = 0;
    this.target = createVector(desert.start.x, desert.start.y);
  }

  get done() {
    return this.index >= this.waypoints.length;
  }

  get stuck() {
    return this.since > AutoPilot.STUCK_FRAMES;
  }

  // Met à jour this.target pour cette frame ; retourne vrai s'il faut crier
  update(guide, caravan, params) {
    let cry = false;
    let lostWandering = false;
    for (const c of caravan.lost) if (c.state === 'perdu') lostWandering = true;
    if (this.cryCooldown > 0) this.cryCooldown--;
    if (lostWandering && this.cryCooldown === 0) {
      cry = true;
      this.cryCooldown = AutoPilot.CRY_EVERY;
    }

    // Attendre les perdus sur place (pas indéfiniment)
    if (caravan.lost.length > 0 && this.waited < AutoPilot.WAIT_MAX) {
      this.waited++;
      this.target.set(guide.pos);
      return cry;
    }
    if (caravan.lost.length === 0) this.waited = 0;

    if (this.done) return cry;
    const w = this.waypoints[this.index];
    this.target.set(w[0], w[1]);
    this.desert.pushOutside(this.target, guide.r + params.avoidMargin);
    if (Vehicle.distSq(guide.pos, this.target) < AutoPilot.REACH * AutoPilot.REACH) {
      this.index++;
      this.since = 0;
    } else {
      this.since++;
    }
    return cry;
  }
}
