# Journal de passation

## 2026-11-26 — Session 1 : fondations + file de chameaux

### Fait
- Structure statique (sans build) : `index.html`, `style.css`, `src/`, `assets/{images,sounds,fonts}`,
  `CLAUDE.md`, `.gitignore`. p5.js 1.11.1 par jsDelivr.
- `Vehicle` : modèle de Reynolds, avec `seek`, `flee`, `arrive`, `wander`, `separate`, `boundaries`.
  Vecteurs de sortie pré-alloués, donc aucune allocation par frame.
- `Guide` : arrive vers la souris (convertie en coordonnées monde), zone de freinage de 120 px.
- `Camel` : 3 états.
  - `file` : arrive vers le point à `followDist` derrière le leader, plus separate.
  - `perdu` : wander à mi-vitesse, plus boundaries.
  - `retour` : arrive vers la place derrière le dernier chameau de la file, ou derrière le guide si la file est vide.
- `Caravan` : file ordonnée, rupture au-delà de `breakDist`, reconnexion de la file,
  cri (clic) → `retour`, réintégration en queue à moins de `rejoinRadius` de la place visée.
- `Camera` (un `Vehicle`) : séparation monde/écran, suivi en douceur du guide avec la vue
  bornée au monde. Pour l'instant monde = écran, donc elle reste fixe.
- `Ui` : 7 sliders et un bouton « Valeurs par défaut ». Panneau masquable avec `H`
  (le canevas reprend toute la largeur).
- Debug avec `D` :
  - cibles derrière les leaders et liens de la file ;
  - rayons de séparation et de rupture ;
  - vecteurs vitesse ;
  - cercle de wander des perdus ;
  - zone de freinage du guide ;
  - bord du monde.
- HUD : chameaux en file et perdus, message du cri. `R` recommence la partie.

### Décisions
- **Dernier cap connu** (`heading`) : il est mis à jour seulement quand la vitesse n'est pas nulle.
  La cible « derrière le leader » reste donc stable quand le leader s'arrête.
- **Délai de grâce** de 60 frames sans rupture possible. Il s'applique à un chameau qui vient de réintégrer la file
  et à celui qui hérite d'un nouveau leader quand le chameau devant lui casse.
- Le cri ne s'écoute que sur le canevas (`canvas.mousePressed`), pas sur les sliders.
- Le guide a son propre `maxSpeed`, plus rapide que les chameaux par défaut :
  aller trop vite longtemps casse la file. C'est voulu comme mécanique de jeu.

### Paramètres par défaut qui marchent bien (`DEFAULT_PARAMS` dans `sketch.js`)

| Paramètre | Valeur | Slider | Rôle |
|---|---|---|---|
| `followDist` | 40 | oui | distance visée derrière le leader (px) |
| `wArrive` | 1.0 | oui | poids de l'arrive |
| `wSep` | 1.5 | oui | poids de la séparation |
| `camelMaxSpeed` | 3.2 | oui | vitesse max des chameaux |
| `camelMaxForce` | 0.15 | oui | force max des chameaux |
| `breakDist` | 130 | oui | distance de rupture du lien (px) |
| `guideMaxSpeed` | 3.5 | oui | vitesse max du guide |
| `sepRadius` | 30 | non | rayon de séparation (px), à garder < `followDist` |
| `slowRadius` | 40 | non | zone de freinage des chameaux (px) |
| `rejoinRadius` | 25 | non | distance de réintégration (px) |
| `graceFrames` | 60 | non | délai sans rupture (frames) |
| `boundaryMargin` | 50 | non | marge des bords pour les perdus (px) |
| Guide : `maxForce` / `slowRadius` | 0.25 / 120 | non | dans `guide.js` |
| Caméra : `maxSpeed` / `maxForce` / `slowRadius` | 10 / 0.6 / 150 | non | dans `camera.js` |

Mesures en simulation headless (monde 1200×800) :
- En marche normale, les liens restent entre 63 et 66 px, donc la file tient.
- Un sprint aller-retour prolongé casse toute la file.
- Après le cri, guide immobile : toute la file s'est reformée en 3 à 7 s dans 29 essais sur 30.
  Dans le 30e, des chameaux encore en file au moment du cri ont cassé ensuite, et le cri ne les visait pas.

### Limites connues
- **Ruptures en cascade** : quand un lien casse, le chameau suivant hérite d'un leader 2× plus loin.
  Si le guide continue à pleine vitesse, il casse à son tour après la grâce.
- **Demi-tour du guide** : la cible derrière le leader passe de l'autre côté, et les chameaux
  traversent la file (la séparation limite le chevauchement, mais il n'y a pas d'évitement).
- Plusieurs chameaux en `retour` visent la même place. Ils se bousculent un peu, puis s'enchaînent un par un.
- Monde = écran : au redimensionnement, le monde change de taille. C'est provisoire.
- Pas de test automatisé dans le dépôt. La logique a été vérifiée par une simulation Node hors dépôt.
  Le rendu n'a pas été vérifié dans un navigateur pendant cette session.

### Suite proposée
- Monde plus grand que l'écran (ne plus réécrire `world` dans `resizeToContainer`), décor de dunes.
- Soif / oasis (seek), puis pillards (wander → pursue du dernier chameau → flee).
