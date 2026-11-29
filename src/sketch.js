// =============================================================================
// sketch.js — point d'entrée p5 (chargé en dernier)
// -----------------------------------------------------------------------------
// Boucle : entrées → forces → update → caméra → dessin (monde puis HUD écran).
// Coordonnées : tout le jeu vit en coordonnées MONDE ; seule la souris et le HUD
// sont en coordonnées ÉCRAN. La conversion passe par Camera.
// Le monde (WORLD_W × WORLD_H) est plus grand que l'écran : la caméra défile.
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
  breakDist: 170,      // au-delà, le lien avec le leader casse (px)
  guideMaxSpeed: 3.5,
  // Non exposés dans le panneau
  sepRadius: 40,       // rayon de séparation entre chameaux (px)
  slowRadius: 40,      // zone de freinage de l'arrive des chameaux (px)
  rejoinRadius: 25,    // distance de réintégration à la place en queue (px)
  graceFrames: 60,     // délai sans rupture après un changement de leader
  boundaryMargin: 50,  // marge des bords du monde pour les perdus (px)
  avoidMargin: 4,      // marge ajoutée au rayon des rochers pour l'évitement (px)
  trailStep: 8,        // espacement des points de la piste du guide (px)
  trailLookAhead: 60,  // avance le long de la piste en retour (px)
});

const CAMEL_COUNT = 8;
const SAND = '#ecb474';
const WORLD_W = 3200;
const WORLD_H = 2200;
const MAP_SEED = 7;    // graine de la première carte (N en tire une nouvelle)
const CAMERA_ZOOM = 1.4; // zoom de départ (molette, + et − pour le changer)
const ZOOM_STEP = 1.1;   // facteur par cran de molette ou appui sur + / −

const params = { ...DEFAULT_PARAMS };
const world = { w: WORLD_W, h: WORLD_H };

let guide, caravan, camera, ui, gameContainer, desert;
let vignette = null;         // assombrissement des bords, pré-rendu à la taille de l'écran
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

  desert = new DesertMap(world.w, world.h, MAP_SEED);
  camera = new Camera(world.w / 2, world.h / 2, width, height, CAMERA_ZOOM);
  buildVignette();
  startGame();
}

function startGame() {
  guide = new Guide(desert.start.x, desert.start.y);
  caravan = new Caravan(guide, CAMEL_COUNT, params);
  resetCamera();
  mouseHasMoved = false;
  cryFrame = -1000;
}

// Nouvelle carte (touche N) : génération et peinture du décor, puis nouvelle partie
function newMap() {
  desert = new DesertMap(world.w, world.h, floor(random(1e6)));
  startGame();
}

function draw() {
  // --- Entrées : la souris (écran) devient la cible du guide (monde) ---
  if (mouseHasMoved && mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height) {
    camera.screenToWorld(mouseX, mouseY, mouseWorld);
    mouseWorld.set(constrain(mouseWorld.x, 0, world.w), constrain(mouseWorld.y, 0, world.h));
    // Une cible dans un rocher est ramenée sur son bord (sinon le guide s'y cogne)
    desert.pushOutside(mouseWorld, guide.r + params.avoidMargin);
    guide.setTarget(mouseWorld.x, mouseWorld.y);
  }

  // --- Simulation ---
  guide.maxSpeed = params.guideMaxSpeed;
  guide.applyBehaviors(desert.obstacles, params);
  guide.collide(desert.obstacles); // les rochers bloquent : jamais traversés
  guide.update();
  caravan.update(params, world, desert.obstacles);
  camera.follow(guide.pos, world);
  camera.update();

  // --- Dessin en coordonnées monde ---
  background(SAND);
  push();
  camera.apply();
  desert.show(camera);
  if (debug) desert.showDebug(camera);
  caravan.show();
  guide.show();
  drawCry();
  if (debug) {
    caravan.showDebug(params);
    guide.showDebug();
  }
  pop();

  // --- HUD en coordonnées écran ---
  if (vignette) image(vignette, 0, 0, width, height);
  drawMinimap();
  drawHud();
}

// Bords de l'écran légèrement assombris (rose violacé), comme une peinture
function buildVignette() {
  if (vignette) vignette.remove();
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  vignette = createGraphics(w, h);
  vignette.pixelDensity(1);
  const ctx = vignette.drawingContext;
  const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.6);
  grad.addColorStop(0, 'rgba(120, 60, 80, 0)');
  grad.addColorStop(1, 'rgba(120, 60, 80, 0.35)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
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

// Mini-carte en bas à droite : décor réduit, chameaux, guide, vue de la caméra
function drawMinimap() {
  const mini = desert.mini;
  const mw = mini.width;
  const mh = mini.height;
  const x0 = width - mw - 12;
  const y0 = height - mh - 12;
  const s = mw / world.w;
  push();
  noStroke();
  fill(59, 42, 26, 200);
  rect(x0 - 4, y0 - 4, mw + 8, mh + 8, 6);
  image(mini, x0, y0);
  // Vue de la caméra
  noFill();
  stroke(243, 230, 204, 200);
  rect(x0 + camera.left * s, y0 + camera.top * s, camera.worldViewW * s, camera.worldViewH * s);
  // Chameaux (perdus en gris) puis guide
  noStroke();
  for (const camel of caravan.camels) {
    if (camel.state === 'file') fill(90, 50, 20);
    else fill(240, 240, 235);
    circle(x0 + camel.pos.x * s, y0 + camel.pos.y * s, 4);
  }
  fill(38, 52, 110);
  circle(x0 + guide.pos.x * s, y0 + guide.pos.y * s, 6);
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

// Molette sur le canevas : zoom (sur le panneau, la molette fait défiler le panneau)
function mouseWheel(event) {
  if (mouseX < 0 || mouseX > width || mouseY < 0 || mouseY > height) return;
  camera.zoomBy(event.delta > 0 ? 1 / ZOOM_STEP : ZOOM_STEP);
  return false; // empêche la page de défiler
}

function keyPressed() {
  const k = key.toLowerCase();
  if (k === 'd') debug = !debug;
  else if (k === 'h') { ui.toggle(); resizeToContainer(); }
  else if (k === 'r') startGame();
  else if (k === 'n') newMap();
  else if (key === '+' || key === '=') camera.zoomBy(ZOOM_STEP);
  else if (key === '-' || key === '_') camera.zoomBy(1 / ZOOM_STEP);
}

function windowResized() {
  resizeToContainer();
}

// Le canevas occupe le conteneur (plein écran moins le panneau s'il est visible).
// Le monde garde sa taille : seule la vue de la caméra change.
function resizeToContainer() {
  resizeCanvas(gameContainer.elt.clientWidth, gameContainer.elt.clientHeight);
  camera.setView(width, height);
  buildVignette();
  resetCamera();
}

// Place la caméra directement sur le guide (bornée au monde)
function resetCamera() {
  camera.reset(
    Camera.clampAxis(guide.pos.x, camera.worldViewW, world.w),
    Camera.clampAxis(guide.pos.y, camera.worldViewH, world.h)
  );
}
