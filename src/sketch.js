// =============================================================================
// sketch.js — point d'entrée p5 (chargé en dernier)
// -----------------------------------------------------------------------------
// Fin relais entre p5 et Game : setup crée le canevas, le panneau et le jeu ;
// draw fait update puis draw ; les événements souris / clavier sont transmis.
// Coordonnées : tout le jeu vit en coordonnées MONDE ; seule la souris et le HUD
// sont en coordonnées ÉCRAN. La conversion passe par Camera.
// =============================================================================

// Valeurs par défaut des paramètres (voir HANDOFF.md)
const DEFAULT_PARAMS = Object.freeze({
  followDist: 68,      // distance visée derrière le leader, le long de la piste (px)
  wArrive: 1.0,        // poids de l'arrive vers la cible
  wSep: 1.5,           // poids de la séparation
  wAvoid: 3.0,         // poids de l'évitement des rochers
  avoidLookAhead: 60,  // anticipation de l'évitement à vitesse max (px)
  camelMaxSpeed: 3.2,
  camelMaxForce: 0.15,
  breakDist: 170,      // au-delà, le lien avec le leader casse (px) — imposé par le niveau
  // Vitesse du guide = camelMaxSpeed × guideSpeedRatio (Caravan.guideMaxSpeed).
  // guideSpeedRatio et assistGuide sont imposés par le niveau (levels.js).
  guideSpeedRatio: 0.94, // < 1 : les chameaux peuvent rattraper leur retard
  assistGuide: 1.0,    // 0..1 : dosage de l'attente de la file (1 = attend complètement)
  sprintBoost: 1.3,    // Maj maintenu : vitesse × 1,3, sans attendre la file
  // Le guide attend sa caravane (Caravan.pace)
  waitStart: 40,       // retard (px) à partir duquel le guide ralentit (> ~37 px : écart
                       // naturel d'un chameau qui suit en arrive à pleine vitesse)
  waitFull: 85,        // retard (px) auquel il marche au plus lent (bien < breakDist)
  waitMinFactor: 0.1,  // fraction de sa vitesse au plus lent (presque arrêté)
  // Non exposés dans le panneau
  sepRadius: 40,       // rayon de séparation entre chameaux (px)
  slowRadius: 40,      // zone de freinage de l'arrive des chameaux (px)
  rejoinRadius: 25,    // distance de réintégration à la place en queue (px)
  graceFrames: 60,     // délai sans rupture après un changement de leader
  boundaryMargin: 50,  // marge des bords du monde pour les perdus (px)
  avoidMargin: 4,      // marge ajoutée au rayon des rochers pour l'évitement (px)
  trailStep: 8,        // espacement des points de la piste du guide (px)
  trailLookAhead: 60,  // avance le long de la piste en retour (px)
  sightDist: 600,      // portée de la vue d'un chameau qui cherche la piste (px)
  returnSpeed: 0.75,   // vitesse d'un chameau qui revient (fraction de camelMaxSpeed)
  cryCooldown: 4,      // s entre deux cris (le guide reprend son souffle)
  // Terrain : frottement f = −k × vel (vitesse d'équilibre ≈ maxForce / k)
  softDrag: 0.1,       // sable mou
  duneDrag: 0.2,       // dune (traversée par le guide seulement)
  wAvoidDune: 2.0,     // poids de l'évitement des dunes par les chameaux
  // Petit troupeau des perdus (cohesion + align entre perdus, un peu de wander)
  herdRadius: 160,     // rayon de voisinage du troupeau (px)
  wCohesion: 0.8,
  wAlign: 0.6,
  wWanderLost: 0.6,
  // Pillards (niveaux 4 et 5, voir Raider et Levels.LIST : hazards.raiders)
  raiderDetect: 300,   // X : un chameau à moins de X px d'un pillard au repos → chasse
  raiderFleeDist: 170, // Y : le guide à moins de Y px → le pillard fuit
  cryRadius: 650,      // portée du cri sur les pillards, autour du guide (px) : la queue d'une
                       // longue file est hors de portée, il faut y penser
  raiderFleeTime: 2,   // durée de la fuite (s)
  raiderWalk: 1.3,     // vitesse quand il rôde
  raiderSpeed: 3.7,    // vitesse de chasse (chameaux : 3,2)
  raiderFleeSpeed: 4.4,// vitesse de fuite
  raiderForce: 0.22,   // maxForce du cheval
  campRadius: 140,     // rayon de la zone où il rôde autour du camp (px)
  raiderLeash: 1100,   // au-delà de cette distance du camp, il abandonne la chasse (px)
  camelEvadeDist: 130, // un chameau fait evade d'un pillard à moins de … px
  wEvadeRaider: 1.2,   // poids de cet evade
  autoReturn: 6,       // s avant qu'un perdu revienne seul (−1 : jamais) — imposé par le niveau
  // Guide coincé : ne se rapproche plus de la souris alors qu'elle est loin → un peu de wander
  stuckProgress: 20,   // progrès minimal vers la cible par période de mesure (px)
  stuckTargetDist: 100,// distance à la cible au-delà de laquelle il devrait avancer (px)
  stuckDelay: 60,      // période de mesure du progrès (frames, 1 s)
  unstickFrames: 45,   // durée du wander de décoinçage (frames)
  wUnstick: 2.0,       // poids de ce wander
});

const SAND = '#ecb474';
const CAMERA_ZOOM = 1.4; // zoom de départ (molette, + et − pour le changer)
const ZOOM_STEP = 1.1;   // facteur par cran de molette ou appui sur + / −

const params = { ...DEFAULT_PARAMS };

let game, ui, sound, gameContainer;

function setup() {
  gameContainer = select('#game');
  const canvas = createCanvas(gameContainer.elt.clientWidth, gameContainer.elt.clientHeight);
  canvas.parent('game');
  // Les clics de jeu ne viennent que du canevas (pas des sliders du panneau)
  canvas.mousePressed(() => {
    sound.unlock(); // le son n'est permis qu'après un geste de l'utilisateur
    game.mousePressed();
  });
  textFont(Theme.FONT_TEXT);
  // Les polices Google ne sont chargées qu'à la demande : on les demande tout de suite
  try {
    document.fonts.load('700 40px Cinzel');
    document.fonts.load('400 14px Nunito');
    document.fonts.load('700 14px Nunito');
  } catch (e) {
    // Polices de repli du navigateur
  }

  sound = new Sound();
  ui = new Ui(params, DEFAULT_PARAMS);
  game = new Game(params, ui, sound);
}

function draw() {
  game.update();
  game.draw();
}

function mouseMoved() { game.mouseMoved(); }
function mouseDragged() { game.mouseMoved(); }

// Molette sur le canevas : zoom (sur le panneau, la molette fait défiler le panneau)
function mouseWheel(event) {
  if (mouseX < 0 || mouseX > width || mouseY < 0 || mouseY > height) return;
  game.camera.zoomBy(event.delta > 0 ? 1 / ZOOM_STEP : ZOOM_STEP);
  return false; // empêche la page de défiler
}

function keyPressed() {
  sound.unlock();
  const k = key.toLowerCase();
  // Touches valables dans tous les états
  if (k === 'm') sound.toggleMute();
  else if (k === 'd') game.debug = !game.debug;
  else if (k === 'h') { ui.toggle(); resizeToContainer(); }
  else if (key === '+' || key === '=') game.camera.zoomBy(ZOOM_STEP);
  else if (key === '-' || key === '_') game.camera.zoomBy(1 / ZOOM_STEP);
  else game.keyPressed(key, keyCode);
  if (keyCode === ESCAPE) return false;
}

function windowResized() {
  resizeToContainer();
}

// Le canevas occupe le conteneur (plein écran moins le panneau s'il est visible).
// Le monde garde sa taille : seule la vue de la caméra change.
function resizeToContainer() {
  resizeCanvas(gameContainer.elt.clientWidth, gameContainer.elt.clientHeight);
  game.onResize();
}
