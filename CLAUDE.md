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

## Contrôles actuels

- Souris : cible du guide · Clic (sur le canevas) : cri, appelle les chameaux perdus
- `D` : debug · `H` : masquer le panneau · `R` : recommencer

## Vision (feuille de route)

Le joueur est un guide qui mène une caravane de chameaux d'une ville à une autre.
À venir : soif et oasis (seek), pillards (wander → pursue du dernier chameau → flee),
tempête de sable (force de vent), carte plus grande que l'écran qui défile (la caméra
est prête), obstacles (avoid), piste (path following), score, niveaux, mode démo, sons.

## Tester

`python -m http.server 8000` à la racine puis http://localhost:8000, ou Live Server (VS Code).
