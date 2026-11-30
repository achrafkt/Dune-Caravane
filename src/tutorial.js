// =============================================================================
// Tutorial — bulles d'aide du niveau 1
// -----------------------------------------------------------------------------
// Trois bulles, l'une après l'autre, au-dessus du guide (coordonnées ÉCRAN,
// placées via camera.worldToScreen) :
//   1. « La souris guide »  → validée quand le guide s'est éloigné du départ
//   2. « Clic = cri »       → validée au premier cri
//   3. « Maj = sprint »     → validée après ½ s de sprint
// Une bulle passe aussi toute seule au bout de MAX_FRAMES.
// Il n'apparaît qu'à la toute première partie (wasSeen / markSeen).
// =============================================================================

class Tutorial {
  static STEPS = [
    { title: 'La souris guide', hint: 'Déplace la souris : le guide la suit, la file suit le guide.' },
    { title: 'Clic = cri', hint: 'Un chameau perdu ? Clique pour le rappeler.' },
    { title: 'Maj = sprint', hint: 'Maintiens Maj pour aller plus vite… mais la file s\'étire.' },
  ];
  static MAX_FRAMES = 480;   // 8 s au plus par bulle
  static MOVE_DIST = 160;    // distance à parcourir pour valider la 1re bulle (px)
  static STORAGE_KEY = 'duneCaravan.tutorialSeen.v1';
  static _seen = false;      // repli si localStorage est indisponible (vaut pour la session)

  // Le tutoriel ne s'affiche qu'à la toute première partie (mémorisé dans
  // localStorage ; lecture et écriture protégées : le jeu marche sans)
  static wasSeen() {
    if (Tutorial._seen) return true;
    try {
      return localStorage.getItem(Tutorial.STORAGE_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  static markSeen() {
    Tutorial._seen = true;
    try {
      localStorage.setItem(Tutorial.STORAGE_KEY, '1');
    } catch (e) {
      // Stockage indisponible : il ne reviendra pas pendant cette session
    }
  }

  constructor(guide) {
    this.step = 0;
    this.frames = 0;
    this.stepStart = frameCount;
    this.sprintFrames = 0;
    this.start = createVector(guide.pos.x, guide.pos.y);
    this._screen = createVector();
  }

  get active() {
    return this.step < Tutorial.STEPS.length;
  }

  update(game) {
    if (!this.active) return;
    this.frames++;
    let done = false;
    if (this.step === 0) {
      done = Vehicle.distSq(game.guide.pos, this.start) > Tutorial.MOVE_DIST * Tutorial.MOVE_DIST;
    } else if (this.step === 1) {
      done = game.cryFrame > this.stepStart;
    } else if (this.step === 2) {
      if (game.sprinting) this.sprintFrames++;
      done = this.sprintFrames > 30;
    }
    if (done || this.frames > Tutorial.MAX_FRAMES) {
      this.step++;
      this.frames = 0;
      this.stepStart = frameCount;
    }
  }

  draw(camera, guide) {
    if (!this.active) return;
    const s = Tutorial.STEPS[this.step];
    const p = camera.worldToScreen(guide.pos.x, guide.pos.y, this._screen);
    const fade = Math.min(1, this.frames / 15); // apparition en fondu
    push();
    textSize(16);
    textStyle(BOLD);
    const w1 = textWidth(s.title);
    textSize(12);
    textStyle(NORMAL);
    const w2 = textWidth(s.hint);
    const w = Math.max(w1, w2) + 28;
    const h = 52;
    const bx = constrain(p.x - w / 2, 8, width - w - 8);
    const by = Math.max(8, p.y - 60 - h);
    // Bulle et pointe vers le guide
    stroke(240, 180, 92, 255 * fade);
    strokeWeight(2);
    fill(59, 42, 26, 235 * fade);
    rect(bx, by, w, h, 10);
    noStroke();
    triangle(p.x - 8, by + h - 1, p.x + 8, by + h - 1, p.x, by + h + 12);
    // Textes
    fill(240, 180, 92, 255 * fade);
    textAlign(LEFT, TOP);
    textSize(16);
    textStyle(BOLD);
    text(s.title, bx + 14, by + 8);
    fill(243, 230, 204, 255 * fade);
    textSize(12);
    textStyle(NORMAL);
    text(s.hint, bx + 14, by + 30);
    // Progression 1/3
    textAlign(RIGHT, TOP);
    fill(200, 170, 130, 255 * fade);
    text(`${this.step + 1}/${Tutorial.STEPS.length}`, bx + w - 10, by + 9);
    pop();
  }
}
