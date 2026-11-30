// =============================================================================
// Game — boucle de jeu et machine à états
// -----------------------------------------------------------------------------
//   'titre'   → écran titre, avec la démo   (clic / Entrée → 'niveaux')
//               derrière : AutoPilot conduit la caravane du niveau 1
//   'niveaux' → choix du niveau            (clic / 1–5 / Entrée → 'jeu')
//   'jeu'     → partie en cours            (P / Échap → 'pause' ; fin → 'fin')
//   'pause'   → simulation figée           (P / Échap → 'jeu' ; R ; M → 'niveaux')
//   'fin'     → victoire ou défaite        (Entrée → suivant ; R ; M → 'niveaux')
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
// Game possède le monde du niveau (carte, guide, caravane, caméra) et dessine
// tout : le monde en coordonnées MONDE (entre camera.apply et pop), le HUD et
// les écrans en coordonnées ÉCRAN.
// =============================================================================

class Game {
  static CAMEL_POINTS = 100;    // points par chameau arrivé en file
  static TIME_POINTS = 5;       // points par seconde restante
  static NO_CAMEL_LIMIT = 10;   // s sans aucun chameau en file avant la défaite
  static STORAGE_KEY = 'duneCaravan.best.v1';

  constructor(params, ui) {
    this.params = params;
    this.ui = ui;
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
      if (r.stolen) this.say('Un pillard a volé un chameau !');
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
        else if (k === 'm') this.state = 'niveaux';
        break;
      case 'fin':
        if (enter) this.continueAfterEnd();
        else if (k === 'r') this.startLevel(this.levelIndex);
        else if (k === 'm' || esc) this.state = 'niveaux';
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
  }

  // ---------------------------------------------------------------------------
  // Dessin
  // ---------------------------------------------------------------------------

  draw() {
    // Monde (coordonnées monde)
    background(SAND);
    push();
    this.camera.apply();
    this.desert.show(this.camera);
    if (this.debug) this.desert.showDebug(this.camera);
    for (const c of this.camps) Raider.showCamp(c);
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
    fill(59, 42, 26, 200);
    rect(x0 - 4, y0 - 4, mw + 8, mh + 8, 6);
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

  _drawHud() {
    const inFile = this.caravan.members.length;
    push();
    // Niveau et chameaux (haut gauche)
    noStroke();
    fill(59, 42, 26, 210);
    const hudW = this.raiders.length > 0 ? 340 : 290;
    rect(10, 10, hudW, this.debug ? 64 : 48, 6);
    fill(243, 230, 204);
    textAlign(LEFT, CENTER);
    textSize(13);
    textStyle(BOLD);
    text(`Niveau ${this.level.id} · ${this.level.name}`, 20, 24);
    textStyle(NORMAL);
    textSize(14);
    const stolen = this.raiders.length > 0 ? ` · Volés : ${this.caravan.stolen}` : '';
    text(`En file : ${inFile} / ${this.level.camels} · Perdus : ${this.caravan.lost.length}${stolen}`, 20, 44);
    // Cri : prêt, ou secondes avant le prochain
    const wait = this.cryWait();
    textAlign(RIGHT, CENTER);
    textSize(12);
    if (wait > 0) fill(200, 170, 130);
    else fill(150, 210, 120);
    text(wait > 0 ? `Cri : ${Math.ceil(wait / 60)} s` : 'Cri prêt', hudW, 44);
    textAlign(LEFT, CENTER);
    textSize(14);
    fill(243, 230, 204);
    if (this.debug) {
      const base = this.params.camelMaxSpeed * this.params.guideSpeedRatio;
      const pace = Math.round((100 * this.guide.maxSpeed) / base);
      text(`Mode debug (D) · allure du guide ${pace} %`, 20, 62);
    }

    // Chrono (haut centre)
    const t = Math.ceil(this.timeLeft);
    const label = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    fill(59, 42, 26, 210);
    rect(width / 2 - 52, 10, 104, 38, 6);
    if (t <= 20 && frameCount % 60 < 40) fill(240, 110, 80);
    else fill(243, 230, 204);
    textAlign(CENTER, CENTER);
    textStyle(BOLD);
    textSize(24);
    text(label, width / 2, 30);

    // Sprint en cours
    let y = 64;
    if (this.sprinting) {
      fill(240, 150, 60);
      rect(width / 2 - 40, 52, 80, 20, 10);
      fill(59, 42, 26);
      textSize(12);
      text('SPRINT', width / 2, 62);
      y = 86;
    }

    // Alerte : plus aucun chameau en file
    textSize(15);
    if (inFile === 0 && this.noCamelTime > 0) {
      fill(150, 30, 20);
      text(`Aucun chameau en file ! Défaite dans ${Math.ceil(Game.NO_CAMEL_LIMIT - this.noCamelTime)} s`, width / 2, y);
      y += 22;
    }
    textStyle(NORMAL);
    if (frameCount - this.cryFrame < 90) {
      fill(120, 40, 30);
      text(this.cryMessage, width / 2, y);
      y += 22;
    }
    if (frameCount - this.noticeFrame < 90) {
      fill(120, 40, 30);
      text(this.notice, width / 2, y);
    }

    // Aide (bas gauche)
    textAlign(LEFT, BOTTOM);
    textSize(12);
    fill(59, 42, 26, 190);
    text('Clic : cri · Maj : sprint · P : pause · R : recommencer · molette : zoom', 12, height - 10);
    pop();
  }

  // Voile sombre + panneau central ; retourne le haut du panneau
  _panel(w, h) {
    noStroke();
    fill(30, 20, 12, 150);
    rect(0, 0, width, height);
    const x = (width - w) / 2;
    const y = (height - h) / 2;
    fill(59, 42, 26, 235);
    stroke(240, 180, 92);
    strokeWeight(2);
    rect(x, y, w, h, 10);
    noStroke();
    return y;
  }

  _drawStars(n, x, y, size) {
    textAlign(CENTER, CENTER);
    textSize(size);
    for (let i = 0; i < 3; i++) {
      if (i < n) fill(240, 186, 70);
      else fill(120, 96, 72);
      text('★', x + (i - 1) * size * 1.1, y);
    }
  }

  _drawTitle() {
    push();
    const y = this._panel(Math.min(560, width - 40), 300);
    textAlign(CENTER, CENTER);
    fill(240, 180, 92);
    textStyle(BOLD);
    textSize(44);
    text('Dune Caravan', width / 2, y + 60);
    fill(243, 230, 204);
    textStyle(NORMAL);
    textSize(16);
    text('Mène ta caravane de la ville A à la ville B.', width / 2, y + 115);
    textSize(13);
    text('La souris guide le chef de caravane. Va trop vite et la file casse :\n' +
      'clique pour crier et rappeler les chameaux perdus.\n' +
      'Maj : sprint (plus vite, mais la file ne suit plus).\n' +
      'Seuls les chameaux en file à l\'arrivée comptent.', width / 2, y + 172);
    fill(240, 180, 92);
    textStyle(BOLD);
    textSize(16);
    if (frameCount % 70 < 50) text('Clic ou Entrée pour choisir un niveau', width / 2, y + 252);
    pop();
  }

  _drawLevels() {
    push();
    noStroke();
    fill(30, 20, 12, 160);
    rect(0, 0, width, height);
    textAlign(CENTER, CENTER);
    fill(240, 180, 92);
    textStyle(BOLD);
    textSize(30);
    text('Choisis un niveau', width / 2, 60);
    fill(243, 230, 204);
    textStyle(NORMAL);
    textSize(14);
    text(`Étoiles : ${this.totalStars()} / ${Levels.count * 3}${this.debug ? '  (debug : tout est ouvert)' : ''}`, width / 2, 92);

    const n = Levels.count;
    const gap = 16;
    const cw = Math.min(190, (width - 40 - gap * (n - 1)) / n);
    const ch = 240;
    const x0 = (width - (cw * n + gap * (n - 1))) / 2;
    const y0 = Math.max(100, height / 2 - ch / 2);
    for (let i = 0; i < n; i++) {
      const lv = Levels.get(i);
      const c = this.cards[i];
      c.x = x0 + i * (cw + gap);
      c.y = y0;
      c.w = cw;
      c.h = ch;
      const hover = mouseX > c.x && mouseX < c.x + c.w && mouseY > c.y && mouseY < c.y + c.h;
      if (hover) this.selected = i;
      const open = this.isUnlocked(i);
      if (!open) {
        // Carte verrouillée : grisée, cadenas et étoiles requises
        fill(45, 34, 24, 235);
        if (i === this.selected) { stroke(150, 120, 90); strokeWeight(3); }
        else { stroke(90, 70, 50); strokeWeight(1.5); }
        rect(c.x, c.y, c.w, c.h, 10);
        const cx = c.x + cw / 2;
        noStroke();
        fill(150, 125, 95);
        textStyle(BOLD);
        textSize(20);
        text(`Niveau ${lv.id}`, cx, c.y + 28);
        // Cadenas
        noFill();
        stroke(150, 125, 95);
        strokeWeight(4);
        arc(cx, c.y + 92, 30, 34, PI, TWO_PI);
        noStroke();
        fill(150, 125, 95);
        rect(cx - 22, c.y + 92, 44, 36, 5);
        fill(45, 34, 24);
        circle(cx, c.y + 106, 8);
        rect(cx - 2, c.y + 106, 4, 12);
        fill(200, 170, 130);
        textStyle(NORMAL);
        textSize(13);
        text(`${lv.unlockStars} ★ requises`, cx, c.y + 156);
        textSize(12);
        text(`(tu en as ${this.totalStars()})`, cx, c.y + 176);
        continue;
      }
      fill(59, 42, 26, 235);
      if (i === this.selected) { stroke(240, 180, 92); strokeWeight(3); }
      else { stroke(120, 90, 60); strokeWeight(1.5); }
      rect(c.x, c.y, c.w, c.h, 10);
      noStroke();
      const cx = c.x + cw / 2;
      fill(240, 180, 92);
      textStyle(BOLD);
      textSize(20);
      text(`Niveau ${lv.id}`, cx, c.y + 28);
      fill(243, 230, 204);
      textStyle(NORMAL);
      textSize(13);
      textAlign(CENTER, TOP);
      text(lv.name, c.x + 8, c.y + 48, cw - 16, 40);
      textAlign(CENTER, CENTER);
      textSize(12);
      const m = Math.floor(lv.time / 60);
      text(`${lv.camels} chameaux · ${m}:${String(lv.time % 60).padStart(2, '0')}`, cx, c.y + 100);
      text(`${lv.walls} murs · ${lv.canyons + lv.forks} canyons · ${lv.deadEnds} impasses`, cx, c.y + 117);
      text(`Aide du guide : ${Math.round(lv.assistGuide * 100)} %`, cx, c.y + 134);
      text(lv.autoReturn >= 0 ? `Perdus : retour seul en ${lv.autoReturn} s` : 'Perdus : jamais seuls', cx, c.y + 151);
      const nr = lv.hazards ? lv.hazards.raiders || 0 : 0;
      if (nr > 0) {
        fill(240, 140, 100);
        textStyle(BOLD);
        text(`${nr} pillards à cheval`, cx, c.y + 169);
        textStyle(NORMAL);
      }
      const best = this.best[lv.id];
      this._drawStars(best ? best.stars : 0, cx, c.y + 194, 22);
      fill(243, 230, 204);
      textSize(12);
      text(best ? `Record : ${best.score}` : 'Pas encore joué', cx, c.y + 222);
    }
    fill(243, 230, 204);
    textSize(13);
    text('Clic ou touches 1 à 5 pour jouer · ← → puis Entrée · Échap : titre', width / 2, y0 + ch + 36);
    if (frameCount - this.lockFrame < 150) {
      fill(240, 140, 100);
      textStyle(BOLD);
      text(this.lockMessage, width / 2, y0 + ch + 62);
    }
    pop();
  }

  _drawPause() {
    push();
    const y = this._panel(Math.min(420, width - 40), 170);
    textAlign(CENTER, CENTER);
    fill(240, 180, 92);
    textStyle(BOLD);
    textSize(32);
    text('Pause', width / 2, y + 50);
    fill(243, 230, 204);
    textStyle(NORMAL);
    textSize(14);
    text('P ou Échap : reprendre\nR : recommencer le niveau · M : choix du niveau', width / 2, y + 115);
    pop();
  }

  _drawEnd() {
    const r = this.result;
    push();
    const y = this._panel(Math.min(460, width - 40), r.win ? 350 : 220);
    textAlign(CENTER, CENTER);
    if (r.win) fill(240, 180, 92);
    else fill(230, 110, 80);
    textStyle(BOLD);
    textSize(36);
    text(r.win ? 'Victoire !' : 'Défaite', width / 2, y + 45);
    fill(243, 230, 204);
    textStyle(NORMAL);
    textSize(15);
    let reason = r.reason;
    if (r.stolen > 0) reason += `
${r.stolen === 1 ? '1 chameau volé' : r.stolen + ' chameaux volés'} par les pillards.`;
    text(reason, width / 2, y + 85);
    let yy = y + 125;
    if (r.win) {
      textSize(14);
      text(`Chameaux arrivés en file : ${r.arrived} / ${r.total}  (+${r.arrived * Game.CAMEL_POINTS})`, width / 2, yy);
      text(`Bonus de temps : +${r.bonus}`, width / 2, yy + 22);
      textStyle(BOLD);
      textSize(20);
      text(`Score : ${r.score}`, width / 2, yy + 55);
      this._drawStars(r.stars, width / 2, yy + 98, 34);
      fill(243, 230, 204);
      textStyle(NORMAL);
      textSize(13);
      text(r.newBest ? 'Nouveau record !' : `Record : ${r.best}`, width / 2, yy + 136);
      yy += 170;
    } else {
      yy += 10;
    }
    fill(240, 180, 92);
    textSize(13);
    const next = this.levelIndex + 1;
    const hasNext = r.win && next < Levels.count && this.isUnlocked(next);
    text(`${hasNext ? 'Entrée : niveau suivant' : 'Entrée : rejouer'} · R : rejouer · M : niveaux`, width / 2, yy);
    if (r.win && next < Levels.count && !this.isUnlocked(next)) {
      fill(200, 170, 130);
      text(`Niveau ${next + 1} : il faut ${Levels.get(next).unlockStars} ★ (tu en as ${this.totalStars()})`, width / 2, yy + 22);
    }
    pop();
  }
}
