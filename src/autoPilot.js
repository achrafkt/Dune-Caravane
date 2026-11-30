// =============================================================================
// AutoPilot — pilote automatique du guide (mode démo de l'écran titre, tests)
// -----------------------------------------------------------------------------
// Il remplace la souris : il ne fait que choisir la CIBLE du guide, le guide se
// déplace ensuite par ses propres forces (arrive + avoid + collide), comme en jeu.
// Itinéraire : planifié une fois sur une grille d'occupation (NavGrid, BFS)
// depuis le départ jusqu'au centre de la cour de B, en traitant les dunes comme
// des obstacles (le guide pourrait les traverser, mais la file s'y étirerait),
// puis lissé (« tirer la ficelle ») avec des segments dégagés : la suite de
// points de passage obtenue franchit canyons et fourches, et ne s'engage jamais
// dans un cul-de-sac.
// Suivi : path following de Reynolds sur le segment en cours (point précédent →
// point suivant). On projette le guide sur le segment et on vise LOOKAHEAD px
// plus loin : après une dérive (arrêt, évitement), il revient sur sa route au
// lieu de viser le point en ligne droite — ce qui l'enverrait dans une impasse.
// Prudence, comme un bon joueur :
//   • si un chameau de la file prend plus de LAG_STOP px de retard sur sa place
//     (canyon, sable mou…), il s'arrête et ne repart que sous LAG_GO px, ou au
//     bout de HOLD_MAX frames. Dans ce cas la file est coincée (bouchon dans un
//     passage étroit) : attendre n'aide pas, avancer la dégage. Il marche alors
//     au moins HOLD_COOLDOWN frames avant de pouvoir s'arrêter de nouveau ;
//   • s'il y a des chameaux perdus, il crie toutes les CRY_EVERY frames et
//     reste sur place pour les attendre (au plus WAIT_MAX frames d'affilée) ;
//   • pillards : dès qu'un pillard chasse à portée du cri (RAIDER_CRY × cryRadius
//     autour du guide), il crie (le pillard détale), sans attendre de perdus.
// =============================================================================

class AutoPilot {
  static REACH = 40;          // distance à laquelle un point de passage est atteint (px)
  static LOOKAHEAD = 80;      // path following : avance visée le long du segment (px)
  static PLAN_CELL = 20;      // case de la grille de planification (px)
  static PLAN_CLEAR = 26;     // demi-largeur gardée libre autour du chemin (px)
  static SMOOTH_CLEAR = 22;   // marge des segments du chemin lissé (px)
  static CRY_EVERY = 240;     // frames entre deux cris (≥ délai de récupération du cri)
  static WAIT_MAX = 600;      // attente maximale des perdus (frames)
  static STUCK_FRAMES = 1800; // sans atteindre le point suivant → bloqué
  static LAG_STOP = 55;       // retard (px) d'un chameau en file qui fait s'arrêter
  static LAG_GO = 30;         // retard (px) sous lequel on repart
  static HOLD_MAX = 180;      // arrêt le plus long pour laisser la file se reformer (frames)
  static HOLD_COOLDOWN = 300; // marche minimale après un arrêt trop long (frames)
  static RAIDER_CRY = 0.9;    // fraction de la portée du cri où un pillard qui chasse déclenche le cri

  constructor(desert) {
    this.desert = desert;
    this.waypoints = AutoPilot.plan(desert);
    this.index = 0;
    this.since = 0;        // frames depuis le dernier point atteint
    this.waited = 0;       // frames d'attente des perdus
    this.cryCooldown = 0;
    this.holding = false;  // arrêté pour laisser la file se reformer
    this.held = 0;         // frames d'arrêt d'affilée
    this.holdCooldown = 0; // frames avant de pouvoir s'arrêter de nouveau
    this.target = createVector(desert.start.x, desert.start.y);
    this.origin = { x: desert.start.x, y: desert.start.y }; // début du segment en cours
  }

  // Points de passage [{x, y}] du départ au centre de B (planification sur grille)
  static plan(desert) {
    const c = desert.cityB.center;
    const s = desert.start;
    const tries = [
      [[desert.obstacles, desert.dunes], AutoPilot.PLAN_CLEAR, true],
      [[desert.obstacles], AutoPilot.PLAN_CLEAR, false],          // dunes traversées
      [[desert.obstacles], DesertMap.NAV_CLEAR, false],           // marge minimale
    ];
    for (const [blockers, clear, avoidDunes] of tries) {
      const grid = new NavGrid(desert.w, desert.h, AutoPilot.PLAN_CELL, blockers, clear);
      const path = grid.bfs(s.x, s.y, c.x, c.y);
      if (!path) continue;
      const m = AutoPilot.SMOOTH_CLEAR;
      const ok = avoidDunes
        ? (a, b) => desert.clearPath(a.x, a.y, b.x, b.y, m)
        : (a, b) => desert.lineOfSight(a.x, a.y, b.x, b.y, m);
      const pts = NavGrid.simplify(path, ok);
      pts.shift(); // le premier point est le départ
      pts.push({ x: c.x, y: c.y });
      return pts;
    }
    // Aucun chemin (ne devrait pas arriver : la carte est vérifiée à la génération)
    return [{ x: c.x, y: c.y }];
  }

  get done() {
    return this.index >= this.waypoints.length;
  }

  get stuck() {
    return this.since > AutoPilot.STUCK_FRAMES;
  }

  // Met à jour this.target pour cette frame ; retourne vrai s'il faut crier
  update(guide, caravan, params, raiders = []) {
    let cry = false;
    let lostWandering = false;
    for (const c of caravan.lost) if (c.state === 'perdu') lostWandering = true;
    // Un pillard qui chasse à portée du cri ?
    let threat = false;
    const rr = params.cryRadius * AutoPilot.RAIDER_CRY;
    for (const r of raiders) {
      if (r.state === 'chasse' && Vehicle.distSq(r.pos, guide.pos) < rr * rr) threat = true;
    }
    if (this.cryCooldown > 0) this.cryCooldown--;
    if ((lostWandering || threat) && this.cryCooldown === 0) {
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

    // Laisser la file se reformer (hystérésis : on s'arrête à LAG_STOP, on repart
    // à LAG_GO). Après HOLD_MAX frames d'arrêt, la file est coincée : on repart
    // et on marche au moins HOLD_COOLDOWN frames avant tout nouvel arrêt.
    if (this.holdCooldown > 0) this.holdCooldown--;
    if (caravan.maxLag < AutoPilot.LAG_GO) { this.holding = false; this.held = 0; }
    else if (caravan.maxLag > AutoPilot.LAG_STOP && this.holdCooldown === 0) this.holding = true;
    if (this.holding) {
      if (++this.held >= AutoPilot.HOLD_MAX) {
        this.holding = false;
        this.held = 0;
        this.holdCooldown = AutoPilot.HOLD_COOLDOWN;
      }
      this.target.set(guide.pos);
      return cry;
    }

    if (this.done) return cry;
    const a = this.origin;
    const b = this.waypoints[this.index];
    if (Vehicle.distSq(guide.pos, b) < AutoPilot.REACH * AutoPilot.REACH) {
      this.origin = b;
      this.index++;
      this.since = 0;
      return cry;
    }
    this.since++;
    // Path following : projection du guide sur [a, b], puis LOOKAHEAD px plus loin
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const L = Math.hypot(dx, dy) || 1;
    const t = ((guide.pos.x - a.x) * dx + (guide.pos.y - a.y) * dy) / (L * L);
    const u = Math.min(1, Math.max(0, t) + AutoPilot.LOOKAHEAD / L);
    this.target.set(a.x + dx * u, a.y + dy * u);
    this.desert.pushOutside(this.target, guide.r + params.avoidMargin);
    return cry;
  }
}
