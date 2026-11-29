// =============================================================================
// Camera — passage coordonnées MONDE ↔ ÉCRAN, avec zoom
// -----------------------------------------------------------------------------
// La caméra est elle-même un Vehicle : sa position `pos` est le CENTRE de la vue
// en coordonnées monde, et elle suit sa cible (le guide) en douceur avec arrive.
// La cible est d'abord bornée pour que la vue ne sorte jamais du monde ; si le
// monde est plus petit que la vue sur un axe, la vue est centrée sur cet axe.
//
// Zoom : écran = (monde − pos) × zoom + centre de l'écran. La vue couvre donc
// (viewW / zoom) × (viewH / zoom) px du monde. Le zoom n'est pas une position :
// il rejoint en douceur `zoomTarget` (molette, touches + et −).
// =============================================================================

class Camera extends Vehicle {
  static ZOOM_MIN = 0.6;
  static ZOOM_MAX = 2.5;
  static ZOOM_EASE = 0.15; // fraction de l'écart rattrapée à chaque frame

  constructor(x, y, viewW, viewH, zoom = 1) {
    super(x, y, { maxSpeed: 10, maxForce: 0.6, r: 0 });
    this.viewW = viewW;  // taille de la vue en px ÉCRAN
    this.viewH = viewH;
    this.zoom = zoom;
    this.zoomTarget = zoom;
    this.slowRadius = 150;
    this._goal = createVector(x, y);
    this.offsetX = 0; // translation écran appliquée avant scale (arrondie, évite le flou)
    this.offsetY = 0;
    this._updateOffset();
  }

  setView(w, h) {
    this.viewW = w;
    this.viewH = h;
  }

  // Taille de la vue en px MONDE
  get worldViewW() { return this.viewW / this.zoom; }
  get worldViewH() { return this.viewH / this.zoom; }

  // Coin haut-gauche de la vue en coordonnées monde
  get left() { return -this.offsetX / this.zoom; }
  get top() { return -this.offsetY / this.zoom; }

  // Zoom par facteur multiplicatif (molette, touches), borné
  zoomBy(factor) {
    this.zoomTarget = constrain(this.zoomTarget * factor, Camera.ZOOM_MIN, Camera.ZOOM_MAX);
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
      Camera.clampAxis(target.x, this.worldViewW, world.w),
      Camera.clampAxis(target.y, this.worldViewH, world.h)
    );
    this.applyForce(this.arrive(this._goal, this.slowRadius));
  }

  update() {
    this.zoom += (this.zoomTarget - this.zoom) * Camera.ZOOM_EASE;
    if (Math.abs(this.zoomTarget - this.zoom) < 0.001) this.zoom = this.zoomTarget;
    super.update();
    this._updateOffset();
  }

  _updateOffset() {
    this.offsetX = Math.round(this.viewW / 2 - this.pos.x * this.zoom);
    this.offsetY = Math.round(this.viewH / 2 - this.pos.y * this.zoom);
  }

  // À appeler entre push() et pop() : tout ce qui suit est dessiné en coordonnées monde
  apply() {
    translate(this.offsetX, this.offsetY);
    scale(this.zoom);
  }

  // Monde → écran (boussole, repères du HUD)
  worldToScreen(wx, wy, out) {
    return out.set(wx * this.zoom + this.offsetX, wy * this.zoom + this.offsetY);
  }

  // Écran → monde (même transformation que apply(), pour que la souris tombe juste)
  screenToWorld(sx, sy, out) {
    return out.set((sx - this.offsetX) / this.zoom, (sy - this.offsetY) / this.zoom);
  }
}
