// =============================================================================
// sketch.js — point d'entrée p5 (chargé en dernier)
// -----------------------------------------------------------------------------
// Boucle : entrées → forces → update → caméra → dessin (monde puis HUD écran).
// Coordonnées : tout le jeu vit en coordonnées MONDE ; seule la souris et le HUD
// sont en coordonnées ÉCRAN. La conversion passe par Camera.
// =============================================================================

// Valeurs par défaut des paramètres (voir HANDOFF.md)
const DEFAULT_PARAMS = Object.freeze({
  followDist: 40,      // distance visée derrière le leader (px)
  wArrive: 1.0,        // poids de l'arrive vers la cible
  wSep: 1.5,           // poids de la séparation
  camelMaxSpeed: 3.2,
  camelMaxForce: 0.15,
  breakDist: 130,      // au-delà, le lien avec le leader casse (px)
  guideMaxSpeed: 3.5,
  // Non exposés dans le panneau
  sepRadius: 30,       // rayon de séparation entre chameaux (px)
  slowRadius: 40,      // zone de freinage de l'arrive des chameaux (px)
  rejoinRadius: 25,    // distance de réintégration à la place en queue (px)
  graceFrames: 60,     // délai sans rupture après un changement de leader
  boundaryMargin: 50,  // marge des bords du monde pour les perdus (px)
});

const CAMEL_COUNT = 8;
const SAND = '#e6cf9f';

const params = { ...DEFAULT_PARAMS };
const world = { w: 0, h: 0 }; // pour l'instant : monde = taille de l'écran

let guide, caravan, camera, ui, gameContainer;
let mouseWorld;              // souris en coordonnées monde (pré-alloué)
let mouseHasMoved = false;   // tant que la souris n'a pas bougé, le guide reste sur place
let debug = false;
let cryFrame = -1000;        // frame du dernier cri
let cryMessage = '';

function setup() {
  gameContainer = select('#game');
  const canvas = createCanvas(gameContainer.elt.clientWidth, gameContainer.elt.clientHeight);
  canvas.parent('game');
  // Le cri ne se déclenche que sur le canevas (pas en cliquant sur un slider)
  canvas.mousePressed(onCanvasPressed);

  ui = new Ui(params, DEFAULT_PARAMS);
  mouseWorld = createVector();

  world.w = width;
  world.h = height;
  camera = new Camera(world.w / 2, world.h / 2, width, height);
  startGame();
}

function startGame() {
  guide = new Guide(world.w * 0.65, world.h / 2);
  caravan = new Caravan(guide, CAMEL_COUNT, params);
  resetCamera();
  mouseHasMoved = false;
  cryFrame = -1000;
}

function draw() {
  // --- Entrées : la souris (écran) devient la cible du guide (monde) ---
  if (mouseHasMoved && mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height) {
    camera.screenToWorld(mouseX, mouseY, mouseWorld);
    guide.setTarget(constrain(mouseWorld.x, 0, world.w), constrain(mouseWorld.y, 0, world.h));
  }

  // --- Simulation ---
  guide.maxSpeed = params.guideMaxSpeed;
  guide.applyBehaviors();
  guide.update();
  caravan.update(params, world);
  camera.follow(guide.pos, world);
  camera.update();

  // --- Dessin en coordonnées monde ---
  background(SAND);
  push();
  camera.apply();
  drawWorld();
  caravan.show();
  guide.show();
  drawCry();
  if (debug) {
    caravan.showDebug(params);
    guide.showDebug();
  }
  pop();

  // --- HUD en coordonnées écran ---
  drawHud();
}

function drawWorld() {
  push();
  noStroke();
  fill(SAND);
  rect(0, 0, world.w, world.h);
  if (debug) {
    noFill();
    stroke(120, 80, 40);
    rect(0, 0, world.w, world.h);
  }
  pop();
}

// Onde du cri autour du guide pendant 40 frames
function drawCry() {
  const t = frameCount - cryFrame;
  if (t > 40) return;
  push();
  noFill();
  stroke(120, 40, 30, map(t, 0, 40, 220, 0));
  strokeWeight(2);
  circle(guide.pos.x, guide.pos.y, t * 10);
  pop();
}

function drawHud() {
  push();
  noStroke();
  fill(59, 42, 26, 200);
  rect(10, 10, 270, debug ? 46 : 28, 6);
  fill(243, 230, 204);
  textSize(14);
  textAlign(LEFT, CENTER);
  text(`En file : ${caravan.members.length} / ${CAMEL_COUNT}    Perdus : ${caravan.lost.length}`, 20, 24);
  if (debug) text('Mode debug (D)', 20, 42);

  if (frameCount - cryFrame < 90) {
    fill(120, 40, 30);
    textAlign(CENTER, TOP);
    textSize(16);
    text(cryMessage, width / 2, 16);
  }
  pop();
}

function onCanvasPressed() {
  cryFrame = frameCount;
  const n = caravan.call();
  if (n === 0) cryMessage = caravan.lost.length ? 'Ils arrivent déjà…' : 'Toute la caravane est là.';
  else cryMessage = n === 1 ? 'Hé ho ! 1 chameau revient.' : `Hé ho ! ${n} chameaux reviennent.`;
}

function mouseMoved() { mouseHasMoved = true; }
function mouseDragged() { mouseHasMoved = true; }

function keyPressed() {
  const k = key.toLowerCase();
  if (k === 'd') debug = !debug;
  else if (k === 'h') { ui.toggle(); resizeToContainer(); }
  else if (k === 'r') startGame();
}

function windowResized() {
  resizeToContainer();
}

// Le canevas occupe le conteneur (plein écran moins le panneau s'il est visible)
function resizeToContainer() {
  resizeCanvas(gameContainer.elt.clientWidth, gameContainer.elt.clientHeight);
  // Provisoire : monde = écran. Quand la carte sera plus grande, ne plus toucher world ici.
  world.w = width;
  world.h = height;
  camera.setView(width, height);
  resetCamera();
}

// Place la caméra directement sur le guide (bornée au monde)
function resetCamera() {
  camera.reset(
    Camera.clampAxis(guide.pos.x, camera.viewW, world.w),
    Camera.clampAxis(guide.pos.y, camera.viewH, world.h)
  );
}
