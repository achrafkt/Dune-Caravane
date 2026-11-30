// =============================================================================
// Theme — palette, polices et éléments d'interface dessinés en code
// -----------------------------------------------------------------------------
// Palette désert : sable, ocre, terracotta, brun foncé, crème ; turquoise pour
// l'accent (ce qui est prêt, sélectionné, cliquable) ; or pour les étoiles.
// Polices (Google Fonts, index.html) : Cinzel pour les titres, Nunito pour le texte.
// Toutes les fonctions dessinent en coordonnées ÉCRAN, entre push() et pop().
// Couleurs en tableaux [r, g, b] : pas de color() dans la boucle.
// =============================================================================

class Theme {
  static SAND = [236, 180, 116];
  static OCHRE = [214, 146, 62];
  static TERRA = [184, 86, 52];
  static DARK = [52, 36, 22];
  static CREAM = [246, 234, 210];
  static MUTED = [196, 168, 130];   // texte secondaire
  static TURQ = [52, 182, 170];     // accent
  static GOLD = [246, 192, 64];
  static FONT_TITLE = 'Cinzel';
  static FONT_TEXT = 'Nunito';
  static CAMEL_LEGS = [-0.32, -0.18, 0.1, 0.24]; // pattes de l'icône chameau (× s)

  static fill(c, a = 255) { fill(c[0], c[1], c[2], a); }
  static stroke(c, a = 255) { stroke(c[0], c[1], c[2], a); }

  // Panneau arrondi semi-transparent, liseré ocre et ombre portée
  static panel(x, y, w, h, alpha = 215, border = Theme.OCHRE) {
    push();
    noStroke();
    fill(20, 12, 6, 70);
    rect(x + 3, y + 5, w, h, 14);
    Theme.fill(Theme.DARK, alpha);
    Theme.stroke(border, 200);
    strokeWeight(1.5);
    rect(x, y, w, h, 14);
    pop();
  }

  // Voile sombre sur tout l'écran (menus)
  static veil(alpha = 150) {
    push();
    noStroke();
    fill(30, 18, 10, alpha);
    rect(0, 0, width, height);
    pop();
  }

  // Titre en Cinzel avec une ombre brune
  static title(txt, x, y, size, c = Theme.GOLD) {
    push();
    textFont(Theme.FONT_TITLE);
    textStyle(BOLD);
    textSize(size);
    textAlign(CENTER, CENTER);
    noStroke();
    fill(40, 22, 10, 200);
    text(txt, x + size * 0.05, y + size * 0.07);
    Theme.fill(c);
    text(txt, x, y);
    pop();
  }

  // Texte simple (Nunito) : taille, couleur, alignement horizontal, gras
  static text(txt, x, y, size, c = Theme.CREAM, align = CENTER, bold = false, a = 255) {
    push();
    noStroke();
    textFont(Theme.FONT_TEXT);
    textStyle(bold ? BOLD : NORMAL);
    textSize(size);
    textAlign(align, CENTER);
    Theme.fill(c, a);
    text(txt, x, y);
    pop();
  }

  // Étoile à 5 branches : dorée si pleine, creuse sinon
  static star(x, y, r, filled) {
    push();
    translate(x, y);
    strokeWeight(Math.max(1, r * 0.12));
    if (filled) {
      Theme.fill(Theme.GOLD);
      stroke(150, 96, 20);
    } else {
      fill(80, 60, 40, 200);
      Theme.stroke(Theme.MUTED, 160);
    }
    beginShape();
    for (let i = 0; i < 10; i++) {
      const a = -HALF_PI + (i * PI) / 5;
      const rr = i % 2 === 0 ? r : r * 0.45;
      vertex(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    endShape(CLOSE);
    if (filled) {
      // Reflet
      noStroke();
      fill(255, 240, 190, 150);
      circle(-r * 0.18, -r * 0.2, r * 0.35);
    }
    pop();
  }

  static stars(n, x, y, r) {
    for (let i = 0; i < 3; i++) Theme.star(x + (i - 1) * r * 2.3, y, r, i < n);
  }

  // ---------------------------------------------------------------------------
  // Icônes (s = taille de référence en px)
  // ---------------------------------------------------------------------------

  // Sablier
  static iconTime(x, y, s, c = Theme.CREAM) {
    push();
    translate(x, y);
    Theme.stroke(c);
    strokeWeight(2);
    noFill();
    line(-s * 0.4, -s * 0.5, s * 0.4, -s * 0.5);
    line(-s * 0.4, s * 0.5, s * 0.4, s * 0.5);
    beginShape();
    vertex(-s * 0.32, -s * 0.5);
    vertex(s * 0.32, -s * 0.5);
    vertex(-s * 0.32, s * 0.5);
    vertex(s * 0.32, s * 0.5);
    endShape(CLOSE);
    // Sable qui s'écoule
    noStroke();
    Theme.fill(Theme.SAND);
    triangle(-s * 0.2, s * 0.45, s * 0.2, s * 0.45, 0, s * 0.18);
    triangle(-s * 0.12, -s * 0.38, s * 0.12, -s * 0.38, 0, -s * 0.22);
    pop();
  }

  // Chameau de profil (deux bosses)
  static iconCamel(x, y, s, c = Theme.CREAM) {
    push();
    translate(x, y);
    noStroke();
    Theme.fill(c);
    ellipse(-s * 0.05, s * 0.05, s * 0.8, s * 0.38);       // corps
    circle(-s * 0.2, -s * 0.12, s * 0.3);                 // bosses
    circle(s * 0.12, -s * 0.1, s * 0.28);
    Theme.stroke(c);
    strokeWeight(s * 0.1);
    line(s * 0.3, 0, s * 0.42, -s * 0.3);                 // cou
    line(s * 0.42, -s * 0.3, s * 0.55, -s * 0.28);        // tête
    strokeWeight(s * 0.08);
    for (const lx of Theme.CAMEL_LEGS) line(s * lx, s * 0.15, s * lx, s * 0.48); // pattes
    pop();
  }

  // Cri : bouche et ondes ; anneau de rechargement (progress 0..1)
  static iconCry(x, y, s, progress, ready) {
    push();
    translate(x, y);
    noFill();
    strokeWeight(3);
    Theme.stroke(Theme.CREAM, 50);
    circle(0, 0, s * 1.3);
    Theme.stroke(ready ? Theme.TURQ : Theme.OCHRE);
    if (progress >= 1) circle(0, 0, s * 1.3);
    else if (progress > 0) arc(0, 0, s * 1.3, s * 1.3, -HALF_PI, -HALF_PI + TWO_PI * progress);
    const c = ready ? Theme.TURQ : Theme.MUTED;
    Theme.stroke(c);
    strokeWeight(2);
    arc(-s * 0.12, 0, s * 0.45, s * 0.45, -0.9, 0.9);
    arc(-s * 0.12, 0, s * 0.8, s * 0.8, -0.8, 0.8);
    noStroke();
    Theme.fill(c);
    circle(-s * 0.2, 0, s * 0.2);
    pop();
  }

  // Haut-parleur, barré si coupé
  static iconSound(x, y, s, muted) {
    push();
    translate(x, y);
    noStroke();
    Theme.fill(Theme.CREAM, 220);
    rect(-s * 0.45, -s * 0.16, s * 0.22, s * 0.32);
    triangle(-s * 0.25, -s * 0.16, -s * 0.25, s * 0.16, 0, 0);
    quad(-s * 0.25, -s * 0.16, 0, -s * 0.42, 0, s * 0.42, -s * 0.25, s * 0.16);
    noFill();
    strokeWeight(2);
    if (muted) {
      Theme.stroke(Theme.TERRA);
      line(s * 0.12, -s * 0.2, s * 0.45, s * 0.2);
      line(s * 0.12, s * 0.2, s * 0.45, -s * 0.2);
    } else {
      Theme.stroke(Theme.CREAM, 220);
      arc(0, 0, s * 0.5, s * 0.5, -0.8, 0.8);
      arc(0, 0, s * 0.85, s * 0.85, -0.8, 0.8);
    }
    pop();
  }

  // Touche de clavier dessinée (petit cadre arrondi)
  static key(label, x, y, size = 12) {
    push();
    textFont(Theme.FONT_TEXT);
    textStyle(BOLD);
    textSize(size);
    const w = Math.max(size * 1.6, textWidth(label) + size);
    Theme.fill(Theme.CREAM, 30);
    Theme.stroke(Theme.TURQ, 200);
    strokeWeight(1.2);
    rect(x - w / 2, y - size * 0.85, w, size * 1.7, 5);
    noStroke();
    Theme.fill(Theme.TURQ);
    textAlign(CENTER, CENTER);
    text(label, x, y);
    pop();
    return w;
  }
}
