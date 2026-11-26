// =============================================================================
// Camera — passage coordonnées MONDE ↔ ÉCRAN
// -----------------------------------------------------------------------------
// La caméra est elle-même un Vehicle : sa position `pos` est le CENTRE de la vue
// en coordonnées monde, et elle suit sa cible (le guide) en douceur avec arrive.
// La cible est d'abord bornée pour que la vue ne sorte jamais du monde ; si le
// monde est plus petit que l'écran sur un axe, la vue est centrée sur cet axe.
// Aujourd'hui monde = écran, donc la caméra reste fixe ; dès que le monde sera
// plus grand (carte qui défile), le suivi fonctionnera sans rien changer.
// =============================================================================

class Camera extends Vehicle {
  constructor(x, y, viewW, viewH) {
    super(x, y, { maxSpeed: 10, maxForce: 0.6, r: 0 });
    this.viewW = viewW;
    this.viewH = viewH;
    this.slowRadius = 150;
    this._goal = createVector(x, y);
    this.offsetX = 0; // translation écran appliquée (arrondie, évite le flou)
    this.offsetY = 0;
    this._updateOffset();
  }

  setView(w, h) {
    this.viewW = w;
    this.viewH = h;
  }

  // Ré-initialisation (redimensionnement, nouvelle partie) : seul cas où l'on
  // place `pos` directement, comme à la construction.
  reset(x, y) {
    this.pos.set(x, y);
    this.vel.set(0, 0);
    this._updateOffset();
  }

  // Centre de vue souhaité sur un axe, borné aux limites du monde
  static clampAxis(v, view, size) {
    if (size <= view) return size / 2;
    return constrain(v, view / 2, size - view / 2);
  }

  follow(target, world) {
    this._goal.set(
      Camera.clampAxis(target.x, this.viewW, world.w),
      Camera.clampAxis(target.y, this.viewH, world.h)
    );
    this.applyForce(this.arrive(this._goal, this.slowRadius));
  }

  update() {
    super.update();
    this._updateOffset();
  }

  _updateOffset() {
    this.offsetX = Math.round(this.viewW / 2 - this.pos.x);
    this.offsetY = Math.round(this.viewH / 2 - this.pos.y);
  }

  // À appeler entre push() et pop() : tout ce qui suit est dessiné en coordonnées monde
  apply() {
    translate(this.offsetX, this.offsetY);
  }

  // Écran → monde (même arrondi que apply(), pour que la souris tombe juste)
  screenToWorld(sx, sy, out) {
    return out.set(sx - this.offsetX, sy - this.offsetY);
  }
}
