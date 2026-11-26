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
//   moins de rejoinRadius de la place derrière le dernier chameau (ou le guide).
// =============================================================================

class Caravan {
  constructor(guide, count, params) {
    this.guide = guide;
    this.members = [];
    this.lost = [];
    this.camels = [];
    this._slot = createVector();

    // Placement initial en ligne derrière le guide
    const h = guide.heading;
    for (let i = 0; i < count; i++) {
      const d = (i + 1) * params.followDist;
      const camel = new Camel(
        guide.pos.x - Math.cos(h) * d,
        guide.pos.y - Math.sin(h) * d,
        i + 1, h
      );
      this.members.push(camel);
      this.camels.push(camel);
    }
    this.relink();
  }

  // Chaque chameau suit celui qui est devant lui ; le premier suit le guide
  relink() {
    for (let i = 0; i < this.members.length; i++) {
      this.members[i].leader = i === 0 ? this.guide : this.members[i - 1];
    }
  }

  tailLeader() {
    const n = this.members.length;
    return n > 0 ? this.members[n - 1] : this.guide;
  }

  // Place libre en queue de file, écrite dans `out`
  tailSlot(followDist, out) {
    return Camel.behind(this.tailLeader(), followDist, out);
  }

  update(params, world) {
    this._checkBreaks(params);
    this._checkRejoins(params);
    for (const camel of this.camels) camel.applyBehaviors(this, params, world);
    for (const camel of this.camels) camel.update();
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
    for (const camel of this.camels) camel.showDebug(params);
  }
}
