// =============================================================================
// Compass — boussole au bord de l'écran, qui pointe vers la ville B
// -----------------------------------------------------------------------------
// HUD (coordonnées ÉCRAN). On projette la porte de B à l'écran : si elle est
// visible, la boussole est cachée. Sinon, on trace la demi-droite du centre de
// l'écran vers B et on place la boussole là où elle coupe un cadre intérieur
// (à MARGIN px des bords), avec une flèche orientée et la distance restante.
// =============================================================================

class Compass {
  static MARGIN = 46;   // distance au bord de l'écran (px)
  static RADIUS = 24;   // rayon du disque de la boussole (px)

  constructor() {
    this._screen = createVector(); // cible projetée à l'écran (pré-alloué)
  }

  // target : point monde visé ; from : point monde de départ de la distance (le guide)
  show(camera, target, from) {
    const p = camera.worldToScreen(target.x, target.y, this._screen);
    const m = Compass.MARGIN;
    if (p.x > m && p.x < width - m && p.y > m && p.y < height - m) return; // B est visible

    // Intersection de [centre → cible] avec le cadre intérieur
    const cx = width / 2;
    const cy = height / 2;
    const dx = p.x - cx;
    const dy = p.y - cy;
    const tx = dx !== 0 ? (cx - m) / Math.abs(dx) : Infinity;
    const ty = dy !== 0 ? (cy - m) / Math.abs(dy) : Infinity;
    const t = Math.min(tx, ty);
    const x = cx + dx * t;
    const y = cy + dy * t;
    const a = Math.atan2(dy, dx);
    const R = Compass.RADIUS;
    const dist = Math.sqrt(Vehicle.distSq(target, from));

    push();
    // Disque
    stroke(243, 230, 204);
    strokeWeight(2);
    fill(59, 42, 26, 220);
    circle(x, y, R * 2);
    // Flèche
    translate(x, y);
    push();
    rotate(a);
    noStroke();
    fill(240, 180, 92);
    triangle(R * 0.75, 0, -R * 0.35, -R * 0.45, -R * 0.35, R * 0.45);
    fill(59, 42, 26);
    circle(-R * 0.1, 0, R * 0.35);
    pop();
    // Distance, du côté intérieur de l'écran
    noStroke();
    fill(59, 42, 26, 220);
    const label = `B · ${Math.round(dist / 10) * 10} m`;
    textSize(12);
    textStyle(BOLD);
    const tw = textWidth(label) + 12;
    const ly = y > height / 2 ? -R - 16 : R + 16;
    const lx = constrain(0, tw / 2 + 4 - x, width - tw / 2 - 4 - x); // reste dans l'écran
    rect(lx - tw / 2, ly - 9, tw, 18, 9);
    fill(243, 230, 204);
    textAlign(CENTER, CENTER);
    text(label, lx, ly);
    pop();
  }
}
