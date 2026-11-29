// =============================================================================
// Caravan — la file ordonnée des chameaux
// -----------------------------------------------------------------------------
// members : la file, dans l'ordre (members[0] suit le guide).
// lost    : les chameaux détachés ('perdu' ou 'retour').
// camels  : tous les chameaux (pour la séparation), ordre fixe.
//
// Rupture : si un chameau est à plus de breakDist de son leader, il sort de la
//   file et passe en 'perdu' ; celui qui le suivait prend son leader (la file se
//   reconnecte) et reçoit un délai de grâce pour ne pas casser aussitôt.
// Cri : les perdus passent en 'retour'. Réintégration en queue quand ils sont à
//   moins de rejoinRadius de la place libre en queue de file.
// Piste : le guide laisse une piste (Trail). La place du chameau de rang i est
//   le point de piste à (i + 1) × followDist derrière le guide.
// Allure : pace() indique au guide de ralentir quand un chameau prend du retard ;
//   guideMaxSpeed() en tire la vitesse du guide (assistance, ratio, sprint).
// =============================================================================

class Caravan {
  static TRAIL_CAPACITY = 800; // points de piste mémorisés (× trailStep px)

  constructor(guide, count, params) {
    this.guide = guide;
    this.members = [];
    this.lost = [];
    this.camels = [];
    this._slot = createVector();
    this.maxLag = 0;           // retard max d'un chameau en file sur sa place (px)
    this.trail = new Trail(Caravan.TRAIL_CAPACITY, params.trailStep);
    this.trail.reset(guide.pos.x, guide.pos.y, guide.heading, (count + 2) * params.followDist);

    // Placement initial sur la piste, derrière le guide
    for (let i = 0; i < count; i++) {
      this.trail.pointAt((i + 1) * params.followDist, this._slot);
      const camel = new Camel(this._slot.x, this._slot.y, i + 1, guide.heading);
      this.members.push(camel);
      this.camels.push(camel);
    }
    this.relink();
  }

  // Chaque chameau a pour leader celui qui est devant lui ; le premier, le guide
  relink() {
    for (let i = 0; i < this.members.length; i++) {
      this.members[i].leader = i === 0 ? this.guide : this.members[i - 1];
      this.members[i].rank = i;
    }
  }

  tailLeader() {
    const n = this.members.length;
    return n > 0 ? this.members[n - 1] : this.guide;
  }

  // Abscisse (le long de la piste) de la place libre en queue de file
  tailArc(followDist) {
    return (this.members.length + 1) * followDist;
  }

  // Place libre en queue de file, écrite dans `out`
  tailSlot(followDist, out) {
    return this.trail.pointAt(this.tailArc(followDist), out);
  }

  update(params, world, obstacles) {
    this.trail.record(this.guide.pos);
    this._checkBreaks(params);
    this._checkRejoins(params);
    for (const camel of this.camels) camel.applyBehaviors(this, params, world, obstacles);
    for (const camel of this.camels) {
      camel.collide(obstacles); // les rochers bloquent : jamais traversés
      camel.update();
    }
    // Retard du chameau le plus en retard sur sa place dans la file (px)
    this.maxLag = 0;
    for (const camel of this.members) {
      this.maxLag = Math.max(this.maxLag, Math.sqrt(Vehicle.distSq(camel.pos, camel.target)));
    }
  }

  // Le guide attend sa caravane : facteur (0..1] à appliquer à sa vitesse max.
  // 1 tant que le plus en retard est à moins de waitStart px de sa place, puis
  // décroît linéairement jusqu'à waitMinFactor à waitFull px. Comme waitFull
  // est bien inférieur à breakDist, le guide ralentit AVANT que la file casse.
  pace(params) {
    const t = constrain((this.maxLag - params.waitStart) / (params.waitFull - params.waitStart), 0, 1);
    return lerp(1, params.waitMinFactor, t);
  }

  // Vitesse max du guide pour cette frame :
  //   base   = vitesse des chameaux × guideSpeedRatio (réglé par le niveau)
  //   normal : base × attente, l'attente étant dosée par assistGuide
  //            (1 : pace() appliqué en entier ; 0 : le guide n'attend jamais)
  //   sprint : base × sprintBoost, sans aucune attente (risqué pour la file)
  guideMaxSpeed(params, sprint) {
    const base = params.camelMaxSpeed * params.guideSpeedRatio;
    if (sprint) return base * params.sprintBoost;
    return base * lerp(1, this.pace(params), params.assistGuide);
  }

  _checkBreaks(params) {
    const breakSq = params.breakDist * params.breakDist;
    for (let i = 0; i < this.members.length; i++) {
      const camel = this.members[i];
      if (camel.grace > 0) { camel.grace--; continue; }
      if (Vehicle.distSq(camel.pos, camel.leader.pos) > breakSq) {
        this._detach(i, params);
        i--; // le suivant a pris l'indice i : on le revisite
      }
    }
  }

  _detach(i, params) {
    const camel = this.members.splice(i, 1)[0];
    camel.state = 'perdu';
    camel.leader = null;
    this.lost.push(camel);
    this.relink();
    // Le chameau qui suivait vient de changer de leader : délai de grâce
    if (i < this.members.length) this.members[i].grace = params.graceFrames;
  }

  _checkRejoins(params) {
    const rejoinSq = params.rejoinRadius * params.rejoinRadius;
    for (let j = this.lost.length - 1; j >= 0; j--) {
      const camel = this.lost[j];
      if (camel.state !== 'retour') continue;
      this.tailSlot(params.followDist, this._slot);
      if (Vehicle.distSq(camel.pos, this._slot) < rejoinSq) {
        this.lost.splice(j, 1);
        camel.state = 'file';
        camel.leader = this.tailLeader();
        camel.rank = this.members.length;
        camel.grace = params.graceFrames;
        this.members.push(camel);
      }
    }
  }

  // Le cri du guide : retourne le nombre de chameaux appelés
  call() {
    let n = 0;
    for (const camel of this.lost) {
      if (camel.state === 'perdu') { camel.state = 'retour'; n++; }
    }
    return n;
  }

  show() {
    for (const camel of this.camels) camel.showRope();
    for (const camel of this.camels) camel.show();
  }

  showDebug(params) {
    this.trail.showDebug();
    for (const camel of this.camels) camel.showDebug(params);
  }
}
