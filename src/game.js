// =============================================================================
// Game — boucle de jeu et machine à états
// -----------------------------------------------------------------------------
//   'titre'   → écran titre, avec la démo   (clic / Entrée → 'niveaux')
//               derrière : AutoPilot conduit la caravane du niveau 1
//   'niveaux' → choix du niveau            (clic / 1–5 / Entrée → 'jeu')
//   'jeu'     → partie en cours            (P / Échap → 'pause' ; fin → 'fin')
//   'pause'   → simulation figée           (P / Échap → 'jeu' ; R ; N → 'niveaux')
//   'fin'     → victoire ou défaite        (Entrée → suivant ; R ; N → 'niveaux')
// (M coupe le son dans tous les états : voir sketch.js et Sound)
//
// Une partie : le guide mène la caravane de la ville A à la ville B.
//   Victoire : le guide entre dans la cour de B avec au moins un chameau en file.
//              Seuls les chameaux EN FILE à ce moment comptent.
//   Score    : chameaux arrivés × 100 + secondes restantes × 5 ; 1 à 3 étoiles.
//   Défaite  : chrono écoulé, ou plus aucun chameau en file pendant > 10 s.
// Vitesse du guide : réglée par le niveau (guideSpeedRatio, assistGuide, voir
// Caravan.guideMaxSpeed). Maj maintenu = sprint (+30 %, sans attendre la file).
// Le cri a un délai de récupération (params.cryCooldown). Les niveaux se
// débloquent avec les étoiles (Levels.unlockStars) ; en debug, tout est ouvert.
// Niveau 1 : bulles d'aide (Tutorial), à la toute première partie seulement.
// Niveaux 4 et 5 : pillards (Raider), un par camp ; le cri les fait fuir s'ils
// sont à moins de params.cryRadius du guide. Un chameau volé est perdu pour de bon.
// Le meilleur score (et les étoiles) de chaque niveau est gardé dans
// localStorage (lecture et écriture protégées : le jeu marche sans).
//
// Interface : styles communs dans Theme. Sons (Sound) seulement en partie
// (pas pendant la démo). Effets : poussière (Dust) et tremblement de l'écran
// quand un pillard vole un chameau (décalage du dessin, la caméra ne bouge pas).
//
// Game possède le monde du niveau (carte, guide, caravane, caméra) et dessine
// tout : le monde en coordonnées MONDE (entre camera.apply et pop), le HUD et
// les écrans en coordonnées ÉCRAN.
// =============================================================================

class Game {
  static CAMEL_POINTS = 100;    // points par chameau arrivé en file
  static TIME_POINTS = 5;       // points par seconde restante
  static NO_CAMEL_LIMIT = 10;   // s sans aucun chameau en file avant la défaite
  static STORAGE_KEY = 'duneCaravan.best.v1';

  static SHAKE_FRAMES = 28;      // durée du tremblement après un vol
  static SHAKE_AMP = 9;         // amplitude au départ (px écran)

  constructor(params, ui, sound) {
    this.params = params;
    this.ui = ui;
    this.sound = sound;
    this.dust = new Dust();
    this.shake = 0;               // frames de tremblement restantes
    this._lastBreaks = 0;         // ruptures déjà sonorisées
    this._lostSoundFrame = -1000;
    this.state = 'titre';
    this.debug = false;
    this.levelIndex = 0;
    this.selected = 0;            // niveau surligné dans l'écran de choix
    this.level = null;
    this.desert = null;
    this.guide = null;
    this.caravan = null;
    this.camera = new Camera(0, 0, width, height, CAMERA_ZOOM);
    this.compass = new Compass();
    this.mouseWorld = createVector();
    this.mouseHasMoved = false;   // le guide attend que la souris bouge
    this.timeLeft = 0;
    this.noCamelTime = 0;
    this.cryFrame = -1000;
    this.cryMessage = '';
    this.notice = '';             // message ponctuel (ex. « il faut un chameau »)
    this.noticeFrame = -1000;
    this.result = null;
    this.sprinting = false;       // Maj maintenu pendant la partie
    this.autopilot = null;        // pilote de la démo (écran titre)
    this.tutorial = null;         // bulles d'aide (niveau 1)
    this.camps = [];              // camps des pillards (fixés par la carte)
    this.raiders = [];            // pillards de la partie
    this.lockMessage = '';        // « il faut N étoiles » (écran des niveaux)
    this.lockFrame = -1000;
    this.best = Game.loadBest();
    // Cartes cliquables de l'écran des niveaux (positions calculées au dessin)
    this.cards = Levels.LIST.map(() => ({ x: 0, y: 0, w: 0, h: 0 }));
    this.vignette = null;
    this.titleShade = null;       // dégradé de l'écran titre (pré-rendu)
    this.buildVignette();
    this.loadLevel(0); // le niveau 1 sert de décor aux menus et de démo
    this.startDemo();
  }

  // ---------------------------------------------------------------------------
  // Meilleurs scores (localStorage protégé)
  // ---------------------------------------------------------------------------

  static loadBest() {
    try {
      const raw = localStorage.getItem(Game.STORAGE_KEY);
      const data = raw ? JSON.parse(raw) : {};
      return data && typeof data === 'object' ? data : {};
    } catch (e) {
      return {};
    }
  }

  static saveBest(best) {
    try {
      localStorage.setItem(Game.STORAGE_KEY, JSON.stringify(best));
    } catch (e) {
      // Stockage indisponible (navigation privée…) : le record vit le temps de la session
    }
  }

  totalStars() {
    let n = 0;
    for (const id in this.best) n += this.best[id].stars || 0;
    return n;
  }

  // Niveau i ouvert ? (assez d'étoiles, ou mode debug)
  isUnlocked(i) {
    return this.debug || this.totalStars() >= Levels.get(i).unlockStars;
  }

  // Demande de jeu depuis un menu : refusée (avec message) si le niveau est verrouillé
  tryStartLevel(i) {
    if (this.isUnlocked(i)) {
      this.startLevel(i);
      return true;
    }
    const need = Levels.get(i).unlockStars;
    this.lockMessage = `Niveau ${i + 1} verrouillé : il faut ${need} ★ (tu en as ${this.totalStars()}).`;
    this.lockFrame = frameCount;
    this.selected = i;
    this.state = 'niveaux';
    return false;
  }

  static starsFor(arrived, total) {
    if (arrived <= 0) return 0;
    const ratio = arrived / total;
    if (ratio >= 1) return 3;
    if (ratio >= 0.6) return 2;
    return 1;
  }

  // ---------------------------------------------------------------------------
  // Niveaux et parties
  // ---------------------------------------------------------------------------

  // Génère la carte du niveau i (coûteux : seulement au changement de niveau)
  loadLevel(i) {
    this.levelIndex = i;
    this.selected = i;
    this.level = Levels.get(i);
    // Paramètres imposés par le niveau (sliders mis à jour ; « Valeurs par défaut » y revient)
    const lv = this.level;
    this.ui.overrides = { breakDist: lv.breakDist, assistGuide: lv.assistGuide,
      guideSpeedRatio: lv.guideSpeedRatio, autoReturn: lv.autoReturn };
    for (const key in this.ui.overrides) this.ui.setValue(key, this.ui.overrides[key]);
    if (this.desert) this.desert.dispose();
    this.desert = new DesertMap(this.level, this.params.followDist);
    const nRaiders = this.level.hazards ? this.level.hazards.raiders || 0 : 0;
    this.camps = Raider.campSites(this.desert, nRaiders);
    this.resetRun();
  }

  // Remet guide et caravane au départ, sans régénérer la carte
  resetRun() {
    this.guide = new Guide(this.desert.start.x, this.desert.start.y);
    this.caravan = new Caravan(this.guide, this.level.camels, this.params);
    this.raiders = this.camps.map((c, i) => new Raider(c.x, c.y, i + 1));
    this.caravan.raiders = this.raiders;
    this.dust.clear();
    this.shake = 0;
    this._lastBreaks = 0;
    this.timeLeft = this.level.time;
    this.noCamelTime = 0;
    this.cryFrame = -1000;
    this.noticeFrame = -1000;
    this.mouseHasMoved = false;
    this.result = null;
    this.resetCamera();
  }

  startLevel(i) {
    if (i !== this.levelIndex || !this.desert) this.loadLevel(i);
    else this.resetRun();
    this.autopilot = null;
    // Tutoriel : seulement à la toute première partie du niveau 1
    this.tutorial = null;
    if (i === 0 && !Tutorial.wasSeen()) {
      this.tutorial = new Tutorial(this.guide);
      Tutorial.markSeen();
    }
    this.state = 'jeu';
  }

  // Démo de l'écran titre : la caravane du niveau 1 conduite par AutoPilot
  startDemo() {
    if (this.levelIndex !== 0) this.loadLevel(0);
    else this.resetRun();
    this.autopilot = new AutoPilot(this.desert);
  }

  goTitle() {
    this.state = 'titre';
    if (!this.autopilot || this.autopilot.desert !== this.desert) this.startDemo();
  }

  finish(win, reason) {
    const arrived = win ? this.caravan.members.length : 0;
    const total = this.level.camels;
    const bonus = win ? Math.floor(this.timeLeft) * Game.TIME_POINTS : 0;
    const score = arrived * Game.CAMEL_POINTS + bonus;
    const stars = win ? Game.starsFor(arrived, total) : 0;
    const prev = this.best[this.level.id] || { score: 0, stars: 0 };
    const newBest = win && score > prev.score;
    if (win) {
      this.best[this.level.id] = { score: Math.max(prev.score, score), stars: Math.max(prev.stars, stars) };
      Game.saveBest(this.best);
    }
    if (win) this.sound.victory();
    else this.sound.defeat();
    this.result = { win, reason, arrived, total, bonus, score, stars, best: Math.max(prev.score, score), newBest,
      stolen: this.caravan.stolen };
    this.state = 'fin';
  }

  // ---------------------------------------------------------------------------
  // Simulation ('jeu', et 'titre' pour la démo)
  // ---------------------------------------------------------------------------

  // Un pas de simulation : forces → contrainte des rochers → intégration
  _stepWorld(sprint) {
    const p = this.params;
    const obstacles = this.desert.obstacles;
    this.sprinting = sprint;
    this.guide.maxSpeed = this.caravan.guideMaxSpeed(p, sprint);
    this.guide.applyBehaviors(obstacles, p);
    const k = this.desert.dragAt(this.guide.pos, p); // sable mou, dunes
    if (k > 0) this.guide.applyForce(this.guide.friction(k));
    this.guide.collide(obstacles);
    this.guide.update();
    this.caravan.update(p, this.desert, obstacles);
    // Pillards : forces → sable mou → rochers → intégration ; un vol est annoncé
    for (const r of this.raiders) r.applyBehaviors(this.caravan, this.guide, p, this.desert, obstacles);
    for (const r of this.raiders) {
      const k = this.desert.dragAt(r.pos, p);
      if (k > 0) r.applyForce(r.friction(k));
      r.collide(obstacles);
      r.update();
      if (r.stolen) {
        this.say('Un pillard a volé un chameau !');
        if (this.state === 'jeu') {
          this.sound.stolen();
          this.shake = Game.SHAKE_FRAMES;
        }
      }
      if (r.alerted && this.state === 'jeu') this.sound.raider();
    }
    // Poussière : chameaux qui courent, chevaux au galop
    const d = this.dust;
    for (const c of this.caravan.camels) d.emitFrom(c, p.camelMaxSpeed * 0.7, 7, c.id);
    for (const c of this.caravan.captives) d.emitFrom(c, p.camelMaxSpeed * 0.7, 6, c.id);
    for (const r of this.raiders) d.emitFrom(r, 2.8, 5, r.id);
    d.update();
    if (this.shake > 0) this.shake--;
    // Un chameau vient de se perdre : blatèrement (au plus un par seconde)
    if (this.caravan.breaks > this._lastBreaks) {
      this._lastBreaks = this.caravan.breaks;
      if (this.state === 'jeu' && frameCount - this._lostSoundFrame > 60) {
        this.sound.lost();
        this._lostSoundFrame = frameCount;
      }
    }
    this.camera.follow(this.guide.pos, this.desert);
    this.camera.update();
  }

  // Démo : le pilote choisit la cible ; arrivée à B ou blocage → on recommence
  _updateDemo() {
    const ap = this.autopilot;
    if (ap.update(this.guide, this.caravan, this.params, this.raiders)) this.cry();
    this.guide.setTarget(ap.target.x, ap.target.y);
    this._stepWorld(false);
    if (ap.done || ap.stuck || this.desert.cityB.contains(this.guide.pos)) this.startDemo();
  }

  update() {
    if (this.state === 'titre' && this.autopilot) {
      this._updateDemo();
      return;
    }
    if (this.state !== 'jeu') return;
    const p = this.params;
    const dt = Math.min(deltaTime, 100) / 1000; // s, borné si l'onglet a été caché

    // Entrées : la souris (écran) devient la cible du guide (monde)
    if (this.mouseHasMoved && mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height) {
      const m = this.camera.screenToWorld(mouseX, mouseY, this.mouseWorld);
      m.set(constrain(m.x, 0, this.desert.w), constrain(m.y, 0, this.desert.h));
      // Une cible dans un rocher est ramenée sur son bord (sinon le guide s'y cogne)
      this.desert.pushOutside(m, this.guide.r + p.avoidMargin);
      this.guide.setTarget(m.x, m.y);
    }

    // Maj maintenu : sprint
    this._stepWorld(keyIsDown(SHIFT));
    if (this.tutorial) this.tutorial.update(this);

    // Chrono et conditions de fin
    this.timeLeft -= dt;
    if (this.caravan.members.length === 0) this.noCamelTime += dt;
    else this.noCamelTime = 0;

    if (this.desert.cityB.contains(this.guide.pos)) {
      if (this.caravan.members.length > 0) {
        this.finish(true, 'La caravane est arrivée à la ville B.');
        return;
      }
      this.say('Il faut au moins un chameau en file pour entrer dans B !');
    }
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.finish(false, 'Le temps est écoulé.');
    } else if (this.noCamelTime > Game.NO_CAMEL_LIMIT) {
      this.finish(false, 'La caravane s\'est dispersée dans le désert.');
    }
  }

  say(message) {
    if (frameCount - this.noticeFrame > 90 || this.notice !== message) this.noticeFrame = frameCount;
    this.notice = message;
  }

  // ---------------------------------------------------------------------------
  // Entrées (relayées par sketch.js)
  // ---------------------------------------------------------------------------

  mouseMoved() {
    if (this.state === 'jeu') this.mouseHasMoved = true;
  }

  mousePressed() {
    if (this.state === 'titre') this.state = 'niveaux';
    else if (this.state === 'niveaux') {
      for (let i = 0; i < this.cards.length; i++) {
        const c = this.cards[i];
        if (mouseX > c.x && mouseX < c.x + c.w && mouseY > c.y && mouseY < c.y + c.h) {
          this.tryStartLevel(i);
          return;
        }
      }
    } else if (this.state === 'jeu') this.cry();
    else if (this.state === 'fin') this.continueAfterEnd();
  }

  keyPressed(key, keyCode) {
    const k = key.toLowerCase();
    const esc = keyCode === ESCAPE;
    const enter = keyCode === ENTER || keyCode === RETURN;
    switch (this.state) {
      case 'titre':
        if (enter || key === ' ') this.state = 'niveaux';
        break;
      case 'niveaux': {
        const d = parseInt(key, 10);
        if (d >= 1 && d <= Levels.count) this.tryStartLevel(d - 1);
        else if (keyCode === LEFT_ARROW) this.selected = (this.selected + Levels.count - 1) % Levels.count;
        else if (keyCode === RIGHT_ARROW) this.selected = (this.selected + 1) % Levels.count;
        else if (enter) this.tryStartLevel(this.selected);
        else if (esc) this.goTitle();
        break;
      }
      case 'jeu':
        if (k === 'p' || esc) this.state = 'pause';
        else if (k === 'r') this.startLevel(this.levelIndex);
        break;
      case 'pause':
        if (k === 'p' || esc) this.state = 'jeu';
        else if (k === 'r') this.startLevel(this.levelIndex);
        else if (k === 'n') this.state = 'niveaux';
        break;
      case 'fin':
        if (enter) this.continueAfterEnd();
        else if (k === 'r') this.startLevel(this.levelIndex);
        else if (k === 'n' || esc) this.state = 'niveaux';
        break;
    }
  }

  // Après une victoire : niveau suivant s'il existe et qu'il est ouvert ;
  // sinon (ou après une défaite) : on rejoue
  continueAfterEnd() {
    const next = this.levelIndex + 1;
    if (this.result && this.result.win && next < Levels.count && this.isUnlocked(next)) this.startLevel(next);
    else this.startLevel(this.levelIndex);
  }

  // Frames restantes avant de pouvoir crier à nouveau
  cryWait() {
    return Math.max(0, this.params.cryCooldown * 60 - (frameCount - this.cryFrame));
  }

  // Le cri du guide (refusé tant que le guide reprend son souffle)
  cry() {
    if (this.cryWait() > 0) {
      this.say('Le guide reprend son souffle…');
      return;
    }
    this.cryFrame = frameCount;
    if (this.state === 'jeu') this.sound.cry();
    const n = this.caravan.call();
    if (n === 0) this.cryMessage = this.caravan.lost.length ? 'Ils arrivent déjà…' : 'Toute la caravane est là.';
    else this.cryMessage = n === 1 ? 'Hé ho ! 1 chameau revient.' : `Hé ho ! ${n} chameaux reviennent.`;
    // Les pillards à portée du cri détalent
    const rSq = this.params.cryRadius * this.params.cryRadius;
    let scared = 0;
    for (const r of this.raiders) {
      if (Vehicle.distSq(r.pos, this.guide.pos) < rSq) { r.scare(this.params); scared++; }
    }
    if (scared > 0) this.cryMessage += scared === 1 ? ' Le pillard détale !' : ' Les pillards détalent !';
  }

  // ---------------------------------------------------------------------------
  // Caméra et écran
  // ---------------------------------------------------------------------------

  resetCamera() {
    const c = this.camera;
    c.reset(
      Camera.clampAxis(this.guide.pos.x, c.worldViewW, this.desert.w),
      Camera.clampAxis(this.guide.pos.y, c.worldViewH, this.desert.h)
    );
  }

  onResize() {
    this.camera.setView(width, height);
    this.buildVignette();
    this.resetCamera();
  }

  // Bords de l'écran légèrement assombris (rose violacé), comme une peinture
  buildVignette() {
    if (this.vignette) this.vignette.remove();
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.vignette = createGraphics(w, h);
    this.vignette.pixelDensity(1);
    const ctx = this.vignette.drawingContext;
    const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.6);
    grad.addColorStop(0, 'rgba(120, 60, 80, 0)');
    grad.addColorStop(1, 'rgba(120, 60, 80, 0.35)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Écran titre : sombre en haut et en bas, voile plus dense derrière le texte
    if (this.titleShade) this.titleShade.remove();
    this.titleShade = createGraphics(w, h);
    this.titleShade.pixelDensity(1);
    const tctx = this.titleShade.drawingContext;
    const tg = tctx.createLinearGradient(0, 0, 0, h);
    tg.addColorStop(0, 'rgba(30, 18, 10, 0.8)');
    tg.addColorStop(0.1, 'rgba(30, 18, 10, 0.45)');
    tg.addColorStop(0.2, 'rgba(30, 18, 10, 0.6)');
    tg.addColorStop(0.42, 'rgba(30, 18, 10, 0.6)');
    tg.addColorStop(0.6, 'rgba(30, 18, 10, 0.25)');
    tg.addColorStop(1, 'rgba(30, 18, 10, 0.8)');
    tctx.fillStyle = tg;
    tctx.fillRect(0, 0, w, h);
  }

  // ---------------------------------------------------------------------------
  // Dessin
  // ---------------------------------------------------------------------------

  draw() {
    // Monde (coordonnées monde)
    background(SAND);
    push();
    if (this.shake > 0) {
      // Tremblement : simple décalage du dessin, qui s'amortit
      const a = (Game.SHAKE_AMP * this.shake) / Game.SHAKE_FRAMES;
      translate(random(-a, a), random(-a, a));
    }
    this.camera.apply();
    this.desert.show(this.camera);
    if (this.debug) this.desert.showDebug(this.camera);
    for (const c of this.camps) Raider.showCamp(c);
    this.dust.show();
    this.caravan.show();
    for (const r of this.raiders) r.show();
    this.guide.show();
    this._drawCry();
    if (this.debug) {
      this.caravan.showDebug(this.params);
      for (const r of this.raiders) r.showDebug(this.params);
      this.guide.showDebug();
      if (this.raiders.length > 0) {
        // Portée du cri sur les pillards
        push();
        noFill();
        stroke(120, 40, 30, 90);
        drawingContext.setLineDash([10, 8]);
        circle(this.guide.pos.x, this.guide.pos.y, this.params.cryRadius * 2);
        drawingContext.setLineDash([]);
        pop();
      }
    }
    pop();
    image(this.vignette, 0, 0, width, height);

    // HUD et écrans (coordonnées écran)
    const s = this.state;
    if (s === 'jeu' || s === 'pause') {
      this._drawMinimap();
      this.compass.show(this.camera, this.desert.cityB.gate, this.guide.pos);
      this._drawHud();
      if (this.tutorial && s === 'jeu') this.tutorial.draw(this.camera, this.guide);
    }
    if (s === 'titre') this._drawTitle();
    else if (s === 'niveaux') this._drawLevels();
    else if (s === 'pause') this._drawPause();
    else if (s === 'fin') this._drawEnd();
  }

  // Onde du cri autour du guide pendant 40 frames
  _drawCry() {
    const t = frameCount - this.cryFrame;
    if (t > 40) return;
    push();
    noFill();
    stroke(120, 40, 30, map(t, 0, 40, 220, 0));
    strokeWeight(2);
    circle(this.guide.pos.x, this.guide.pos.y, t * 10);
    pop();
  }

  // Mini-carte en bas à droite : décor réduit, chameaux, guide, vue de la caméra
  _drawMinimap() {
    const mini = this.desert.mini;
    const mw = mini.width;
    const mh = mini.height;
    const x0 = width - mw - 12;
    const y0 = height - mh - 12;
    const s = mw / this.desert.w;
    const cam = this.camera;
    push();
    noStroke();
    Theme.panel(x0 - 5, y0 - 5, mw + 10, mh + 10, 210);
    image(mini, x0, y0);
    noFill();
    stroke(243, 230, 204, 200);
    rect(x0 + cam.left * s, y0 + cam.top * s, cam.worldViewW * s, cam.worldViewH * s);
    // Ville B : anneau qui pulse
    const b = this.desert.cityB.center;
    stroke(240, 180, 92);
    strokeWeight(2);
    circle(x0 + b.x * s, y0 + b.y * s, 14 + 4 * Math.sin(frameCount * 0.1));
    noStroke();
    for (const camel of this.caravan.camels) {
      if (camel.state === 'file') fill(90, 50, 20);
      else fill(240, 240, 235);
      circle(x0 + camel.pos.x * s, y0 + camel.pos.y * s, 4);
    }
    // Pillards (rouge) et leurs camps
    fill(150, 30, 20);
    for (const c of this.camps) rect(x0 + c.x * s - 3, y0 + c.y * s - 3, 6, 6);
    fill(220, 50, 40);
    for (const r of this.raiders) circle(x0 + r.pos.x * s, y0 + r.pos.y * s, 5);
    fill(38, 52, 110);
    circle(x0 + this.guide.pos.x * s, y0 + this.guide.pos.y * s, 6);
    pop();
  }

  // HUD : un panneau arrondi en haut au centre (chrono · chameaux · cri),
  // le nom du niveau en haut à gauche, les messages sous le panneau
  _drawHud() {
    const T = Theme;
    const inFile = this.caravan.members.length;
    const raiders = this.raiders.length > 0;
    push();

    // Nom du niveau (haut gauche)
    const name = `Niveau ${this.level.id} · ${this.level.name}`;
    textFont(T.FONT_TEXT);
    textStyle(BOLD);
    textSize(13);
    const nw = textWidth(name) + 24;
    T.panel(12, 12, nw, 30, 190);
    T.text(name, 24, 27, 13, T.CREAM, LEFT, true);
    if (this.debug) {
      const base = this.params.camelMaxSpeed * this.params.guideSpeedRatio;
      const pace = Math.round((100 * this.guide.maxSpeed) / base);
      T.text(`Debug (D) · allure du guide ${pace} %`, 16, 56, 12, T.DARK, LEFT, true);
    }

    // Panneau principal : trois cases
    const cw = 150;
    const pw = cw * 3;
    const px = width / 2 - pw / 2;
    const py = 10;
    const ph = 58;
    T.panel(px, py, pw, ph, 205);
    T.stroke(T.OCHRE, 90);
    strokeWeight(1);
    line(px + cw, py + 10, px + cw, py + ph - 10);
    line(px + cw * 2, py + 10, px + cw * 2, py + ph - 10);

    // 1. Chrono
    const t = Math.ceil(this.timeLeft);
    const urgent = t <= 20;
    const blink = urgent && frameCount % 60 < 30;
    T.iconTime(px + 30, py + ph / 2, 22, urgent ? T.TERRA : T.CREAM);
    T.text(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, px + 54, py + 26, 24,
      blink ? T.TERRA : T.CREAM, LEFT, true);
    T.text('temps', px + 55, py + 46, 11, T.MUTED, LEFT);

    // 2. Chameaux en file (+ perdus, volés)
    const x2 = px + cw;
    T.iconCamel(x2 + 28, py + ph / 2 - 2, 30, inFile === 0 ? T.TERRA : T.CREAM);
    T.text(`${inFile}/${this.level.camels}`, x2 + 54, py + 26, 24, T.CREAM, LEFT, true);
    let sub = `perdus ${this.caravan.lost.length}`;
    if (raiders) sub += ` · volés ${this.caravan.stolen}`;
    T.text(sub, x2 + 55, py + 46, 11, this.caravan.lost.length > 0 ? T.SAND : T.MUTED, LEFT);

    // 3. Cri
    const x3 = px + cw * 2;
    const wait = this.cryWait();
    const total = this.params.cryCooldown * 60;
    const ready = wait === 0;
    T.iconCry(x3 + 30, py + ph / 2, 26, 1 - wait / total, ready);
    T.text(ready ? 'Cri prêt' : `Cri ${Math.ceil(wait / 60)} s`, x3 + 58, py + 24, 17, ready ? T.TURQ : T.SAND, LEFT, true);
    T.text(ready ? 'clic' : 'recharge', x3 + 58, py + 44, 11, T.MUTED, LEFT);

    // Sous le panneau : sprint, alerte, messages
    let y = py + ph + 20;
    if (this.sprinting) {
      noStroke();
      T.fill(T.OCHRE);
      rect(width / 2 - 42, y - 11, 84, 22, 11);
      T.text('SPRINT', width / 2, y, 12, T.DARK, CENTER, true);
      y += 28;
    }
    if (inFile === 0 && this.noCamelTime > 0) {
      this._pill(`Aucun chameau en file ! Défaite dans ${Math.ceil(Game.NO_CAMEL_LIMIT - this.noCamelTime)} s`, y, T.TERRA);
      y += 30;
    }
    if (frameCount - this.cryFrame < 90) {
      this._pill(this.cryMessage, y, T.TURQ);
      y += 30;
    }
    if (frameCount - this.noticeFrame < 90) this._pill(this.notice, y, T.SAND);

    // Son (bas gauche) et aide
    this._drawSoundIcon();
    T.text('Clic : cri · Maj : sprint · P : pause · R : recommencer · M : son · molette : zoom',
      42, height - 16, 12, T.DARK, LEFT, true, 210);
    pop();
  }

  // Message en pastille centrée (fond brun, texte coloré)
  _pill(msg, y, c) {
    push();
    textFont(Theme.FONT_TEXT);
    textStyle(BOLD);
    textSize(14);
    const w = textWidth(msg) + 28;
    noStroke();
    Theme.fill(Theme.DARK, 200);
    rect(width / 2 - w / 2, y - 13, w, 26, 13);
    pop();
    Theme.text(msg, width / 2, y, 14, c, CENTER, true);
  }

  // Haut-parleur en bas à gauche (touche M)
  _drawSoundIcon() {
    push();
    noStroke();
    Theme.fill(Theme.DARK, 190);
    circle(22, height - 16, 26);
    Theme.iconSound(22, height - 16, 18, this.sound.muted);
    pop();
  }

  // Grand panneau centré (menus) ; retourne le haut du panneau
  _panel(w, h) {
    const x = (width - w) / 2;
    const y = (height - h) / 2;
    Theme.panel(x, y, w, h, 235);
    return y;
  }

  // Écran titre : la démo tourne derrière, assombrie en haut et en bas
  _drawTitle() {
    const T = Theme;
    push();
    image(this.titleShade, 0, 0, width, height);
    const cy = height * 0.25;
    const big = Math.min(96, width / 8);
    T.title('Dune Caravan', width / 2, cy, big);
    // Filet décoratif sous le titre : deux traits ocre, un losange turquoise
    const ly = cy + big * 0.62;
    const lw = Math.min(260, width * 0.3);
    T.stroke(T.OCHRE, 220);
    strokeWeight(2);
    line(width / 2 - lw, ly, width / 2 - 14, ly);
    line(width / 2 + 14, ly, width / 2 + lw, ly);
    noStroke();
    T.fill(T.TURQ);
    quad(width / 2, ly - 7, width / 2 + 7, ly, width / 2, ly + 7, width / 2 - 7, ly);
    T.text('Mène ta caravane de chameaux de la ville A à la ville B', width / 2, ly + 34, 18, T.CREAM, CENTER, true);
    T.text('La souris guide le chef de caravane · clic : cri pour rappeler les perdus · Maj : sprint',
      width / 2, ly + 62, 14, T.SAND, CENTER);
    // Appel à l'action qui respire
    const a = 170 + 85 * Math.sin(frameCount * 0.08);
    const by = height * 0.72;
    textFont(T.FONT_TEXT);
    textStyle(BOLD);
    textSize(20);
    const bw = textWidth('Cliquer pour jouer') + 56;
    T.fill(T.TURQ, a * 0.35);
    T.stroke(T.TURQ, a);
    strokeWeight(2);
    rect(width / 2 - bw / 2, by - 24, bw, 48, 24);
    T.text('Cliquer pour jouer', width / 2, by, 20, T.CREAM, CENTER, true);
    this._drawSoundIcon();
    T.text('M : son', 42, height - 16, 12, T.CREAM, LEFT, true, 200);
    pop();
  }

  _drawLevels() {
    const T = Theme;
    push();
    T.veil(170);
    T.title('Choisis un niveau', width / 2, 62, Math.min(40, width / 16));
    T.star(width / 2 - 70, 104, 9, true);
    T.text(`${this.totalStars()} / ${Levels.count * 3}${this.debug ? '   (debug : tout est ouvert)' : ''}`,
      width / 2 - 54, 104, 15, T.CREAM, LEFT, true);

    const n = Levels.count;
    const gap = 16;
    const cw = Math.min(196, (width - 40 - gap * (n - 1)) / n);
    const ch = 250;
    const x0 = (width - (cw * n + gap * (n - 1))) / 2;
    const y0 = Math.max(130, height / 2 - ch / 2);
    for (let i = 0; i < n; i++) {
      const lv = Levels.get(i);
      const c = this.cards[i];
      c.x = x0 + i * (cw + gap);
      c.y = y0;
      c.w = cw;
      c.h = ch;
      const hover = mouseX > c.x && mouseX < c.x + c.w && mouseY > c.y && mouseY < c.y + c.h;
      if (hover) this.selected = i;
      const sel = i === this.selected;
      const open = this.isUnlocked(i);
      const cx = c.x + cw / 2;
      const cy = c.y + (sel ? -6 : 0); // la carte choisie se soulève
      T.panel(c.x, cy, cw, ch, open ? 235 : 200, sel ? T.TURQ : open ? T.OCHRE : T.MUTED);
      if (sel) {
        noFill();
        T.stroke(T.TURQ, 120);
        strokeWeight(4);
        rect(c.x - 3, cy - 3, cw + 6, ch + 6, 16);
      }
      // Bandeau du numéro
      noStroke();
      T.fill(open ? T.TERRA : T.MUTED, open ? 230 : 120);
      rect(c.x, cy, cw, 44, 14, 14, 0, 0);
      T.title(`Niveau ${lv.id}`, cx, cy + 22, 20, open ? T.CREAM : T.DARK);
      if (!open) {
        // Verrouillé : cadenas et étoiles requises
        noFill();
        T.stroke(T.MUTED);
        strokeWeight(4);
        arc(cx, cy + 100, 30, 34, PI, TWO_PI);
        noStroke();
        T.fill(T.MUTED);
        rect(cx - 22, cy + 100, 44, 36, 5);
        T.fill(T.DARK);
        circle(cx, cy + 114, 8);
        rect(cx - 2, cy + 114, 4, 12);
        T.star(cx - 40, cy + 168, 8, true);
        T.text(`${lv.unlockStars} requises`, cx - 28, cy + 168, 13, T.SAND, LEFT, true);
        T.text(`(tu en as ${this.totalStars()})`, cx, cy + 192, 12, T.MUTED);
        continue;
      }
      T.text(lv.name, cx, cy + 62, 14, T.GOLD, CENTER, true);
      const m = Math.floor(lv.time / 60);
      T.text(`${lv.camels} chameaux · ${m}:${String(lv.time % 60).padStart(2, '0')}`, cx, cy + 90, 12, T.CREAM);
      T.text(`${lv.walls} murs · ${lv.canyons + lv.forks} canyons · ${lv.deadEnds} impasses`, cx, cy + 108, 12, T.CREAM);
      T.text(`Aide du guide : ${Math.round(lv.assistGuide * 100)} %`, cx, cy + 126, 12, T.CREAM);
      T.text(lv.autoReturn >= 0 ? `Perdus : retour seul en ${lv.autoReturn} s` : 'Perdus : jamais seuls', cx, cy + 144, 12, T.CREAM);
      const nr = lv.hazards ? lv.hazards.raiders || 0 : 0;
      if (nr > 0) T.text(`${nr} pillards à cheval`, cx, cy + 164, 12, T.TERRA, CENTER, true);
      const best = this.best[lv.id];
      T.stars(best ? best.stars : 0, cx, cy + 198, 11);
      T.text(best ? `Record : ${best.score}` : 'Pas encore joué', cx, cy + 228, 12, T.MUTED);
    }
    T.text('Clic ou touches 1 à 5 pour jouer · ← → puis Entrée · Échap : titre', width / 2, y0 + ch + 36, 13, T.CREAM, CENTER, true);
    if (frameCount - this.lockFrame < 150) {
      T.text(this.lockMessage, width / 2, y0 + ch + 62, 14, T.TERRA, CENTER, true);
    }
    this._drawSoundIcon();
    pop();
  }

  _drawPause() {
    const T = Theme;
    push();
    T.veil(150);
    const y = this._panel(Math.min(440, width - 40), 200);
    T.title('Pause', width / 2, y + 52, 38);
    T.text('P ou Échap : reprendre', width / 2, y + 106, 15, T.TURQ, CENTER, true);
    T.text('R : recommencer le niveau · N : choix du niveau', width / 2, y + 134, 14, T.CREAM);
    T.text('M : son', width / 2, y + 160, 13, T.MUTED);
    this._drawSoundIcon();
    pop();
  }

  _drawEnd() {
    const T = Theme;
    const r = this.result;
    push();
    T.veil(160);
    const h = r.win ? 414 : 240;
    const y = this._panel(Math.min(480, width - 40), h);
    T.title(r.win ? 'Victoire !' : 'Défaite', width / 2, y + 50, 42, r.win ? T.GOLD : T.TERRA);
    T.text(r.reason, width / 2, y + 96, 15, T.CREAM, CENTER, true);
    let yy = y + 120;
    if (r.stolen > 0) {
      T.text(`${r.stolen === 1 ? '1 chameau volé' : r.stolen + ' chameaux volés'} par les pillards`, width / 2, yy, 13, T.TERRA, CENTER, true);
    }
    yy += 30;
    if (r.win) {
      T.iconCamel(width / 2 - 150, yy, 22, T.SAND);
      T.text(`Chameaux arrivés : ${r.arrived} / ${r.total}`, width / 2 - 130, yy, 14, T.CREAM, LEFT);
      T.text(`+${r.arrived * Game.CAMEL_POINTS}`, width / 2 + 150, yy, 14, T.SAND, RIGHT, true);
      T.iconTime(width / 2 - 150, yy + 26, 16, T.SAND);
      T.text('Bonus de temps', width / 2 - 130, yy + 26, 14, T.CREAM, LEFT);
      T.text(`+${r.bonus}`, width / 2 + 150, yy + 26, 14, T.SAND, RIGHT, true);
      T.stroke(T.OCHRE, 120);
      strokeWeight(1);
      line(width / 2 - 160, yy + 46, width / 2 + 160, yy + 46);
      T.text(`Score : ${r.score}`, width / 2, yy + 72, 24, T.CREAM, CENTER, true);
      T.stars(r.stars, width / 2, yy + 120, 20);
      T.text(r.newBest ? 'Nouveau record !' : `Record : ${r.best}`, width / 2, yy + 158, 13, r.newBest ? T.GOLD : T.MUTED, CENTER, true);
      yy += 192;
    } else {
      yy += 10;
    }
    const next = this.levelIndex + 1;
    const hasNext = r.win && next < Levels.count && this.isUnlocked(next);
    T.text(hasNext ? 'Entrée : niveau suivant' : 'Entrée : rejouer', width / 2, yy, 15, T.TURQ, CENTER, true);
    T.text('R : rejouer · N : niveaux', width / 2, yy + 24, 13, T.CREAM);
    if (r.win && next < Levels.count && !this.isUnlocked(next)) {
      T.text(`Niveau ${next + 1} : il faut ${Levels.get(next).unlockStars} étoiles (tu en as ${this.totalStars()})`,
        width / 2, yy + 46, 12, T.MUTED);
    }
    this._drawSoundIcon();
    pop();
  }
}
