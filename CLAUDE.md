# Dune Caravan — règles du projet

Jeu p5.js de caravane dans le désert, basé sur les **Steering Behaviors de Craig Reynolds**.
Projet d'examen (Master IA, cours de steering behaviors). Hébergé sur **GitHub Pages**.

## Organisation

- Site statique **sans build** : `index.html` à la racine, p5.js par CDN (version figée).
- `src/` : **une classe par fichier**, nom de fichier en camelCase → classe en PascalCase
  (`camel.js` → `class Camel`, `sandStorm.js` → `class SandStorm`).
- `assets/` : `images/`, `sounds/`, `fonts/`.
- Chemins **relatifs** uniquement (le site est servi depuis un sous-chemin GitHub Pages).
- Ordre de chargement dans `index.html` : `vehicle.js` en premier, puis les sous-classes,
  puis les gestionnaires, `sketch.js` **en dernier**. Tout nouveau fichier y est ajouté
  à la bonne place.
- **Ne pas créer** `README.md` ni `JOURNAL.md` : l'auteur les écrit lui-même.
- À chaque fin de session : ajouter une **entrée datée** dans `HANDOFF.md`
  (fait, décisions, paramètres, limites, suite).

## Modèle physique (non négociable)

- **Simple Vehicle Model** de Reynolds : `pos, vel, acc, maxSpeed, maxForce, r`.
- **Steering = limit(vitesseDésirée − vitesseActuelle, maxForce)**.
- Tout ce qui bouge ou peut bouger est un `Vehicle` ou une sous-classe, et se déplace
  **uniquement par forces** : `applyForce()` puis `update()`
  (Euler : `vel += acc`, limit `maxSpeed`, `pos += vel`, `acc = 0`).
- **Pas de modification directe de `pos`** sauf à l'initialisation / ré-initialisation
  (nouvelle partie, redimensionnement : voir `Camera.reset`).
- Les comportements (`seek, flee, arrive, pursue, evade, wander, separate, avoid, follow…`)
  **retournent un `p5.Vector` limité à `maxForce`**. `applyBehaviors()` les combine avec des poids.
- La caméra elle-même est un `Vehicle` (elle suit le guide en arrive).
- Seule exception au plafond `maxForce` : `Vehicle.collide(obstacles)`, la **réaction des rochers**
  (contrainte de non-pénétration). Ce n'est pas un comportement : elle est appelée après
  `applyBehaviors()` et juste avant `update()`, et retire la part de vitesse qui entrerait
  dans un rocher. Les rochers ne sont donc jamais traversés.

## Conventions p5 / performance

- Toujours `push()` / `pop()` autour des changements de style ou de repère.
- **Pas d'allocation de vecteurs inutile dans `draw()`** : vecteurs de travail pré-alloués
  dans les constructeurs ; chaque comportement accepte un vecteur de sortie `out` optionnel.
  Pas de `createVector()`, `p5.Vector.sub()` statique ni `color()` dans la boucle.
- `magSq()` / `Vehicle.distSq(a, b)` plutôt que `dist()` ; comparer à `rayon²`.
- Coordonnées : tout le jeu est en **coordonnées monde**. Seuls la souris et le HUD sont
  en coordonnées écran ; conversion via `camera.screenToWorld()`. Le dessin du monde se
  fait entre `push(); camera.apply(); … pop();`.

## Style

- Code **commenté en français**, interface **en français**.
- Paramètres réglables regroupés dans `DEFAULT_PARAMS` (`sketch.js`) ; les sliders
  écrivent dans l'objet `params` partagé (`Ui.DEFINITIONS`).
- Ce qui change d'un niveau à l'autre va dans `Levels.LIST` (`levels.js`), pas dans le code.
- États du jeu et écrans : `Game` (`game.js`). `sketch.js` ne fait que relayer p5 → `Game`.

## Contrôles actuels

- Souris : cible du guide · Clic (sur le canevas) : cri, appelle les chameaux perdus
- Molette (sur le canevas) ou `+` / `-` : zoom de la caméra (0,6 à 2,5 ; départ 1,4)
- `Maj` maintenu : sprint (+30 % de vitesse, le guide n'attend plus la file)
- `P` / `Échap` : pause · `R` : recommencer le niveau · `N` (pause, fin) : choix du niveau
- `M` : couper / rétablir le son (partout, mémorisé)
- Écran des niveaux : clic, `1`–`5`, ou `←` `→` puis `Entrée`
- `D` : debug (ouvre aussi tous les niveaux) · `H` : afficher le panneau des sliders (caché au départ)
- Le cri a un délai de récupération de 4 s (`cryCooldown`) ; il fait aussi fuir les pillards
  à moins de `cryRadius` (650 px) du guide

## Vision (feuille de route)

Le joueur est un guide qui mène une caravane de chameaux d'une ville à une autre.
Déjà là : carte qui défile, rochers (avoid + collide), piste du guide (path following),
villes A et B, boussole, états du jeu, chrono, score et étoiles.
Étape B faite : ligne de vue, troupeau des perdus (cohesion + align), retour autonome.
Étape C faite : canyons, fourches, culs-de-sac, sable mou (frottement), dunes (obstacles
mous), vérification BFS (NavGrid), 5 niveaux à débloquer, tutoriel du niveau 1.
Pillards faits (niveaux 4 et 5, `Raider`) : rôde (wander + arrive au camp), chasse
(pursue du plus vulnérable), vol, fuite (evade du guide) ; les chameaux font evade.
Le pilote automatique (démo) doit gagner les 5 niveaux : à revérifier après tout
changement de génération ou de comportement, dans le navigateur (vrai bruit de Perlin).
Passe finale faite : interface (`Theme` : palette désert, Cinzel + Nunito, icônes en code),
sons Web Audio (`Sound`), poussière (`Dust`), tremblement de l'écran au vol.
À venir (niveaux 6+) : soif et oasis (seek), tempête de sable (force de vent). Mode démo : `AutoPilot` (déjà
utilisé derrière l'écran titre).

## Tester

`python -m http.server 8000` à la racine puis http://localhost:8000, ou Live Server (VS Code).
