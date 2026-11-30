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

## 2026-11-29 — Session 2 : carte peinte, rochers, évitement, piste du guide

### Fait
- **Monde 3200×2200** plus grand que l'écran ; la caméra défile. `resizeToContainer` ne touche plus `world`.
- `DesertMap` (`desertMap.js`) : génération par graine.
  - 4 murs de rochers qui traversent la carte, avec 1 ou 2 passages chacun, décalés d'un mur à l'autre
    pour forcer un zigzag.
  - Environ 55 massifs isolés, avec des couloirs d'au moins 70 px ; départ et abords des passages dégagés.
  - Le décor peint est rendu une seule fois dans un `p5.Graphics` (densité 1) : fond sable, taches
    aquarelle, traînées de vent selon un champ de flux de Perlin, gravillons, rochers avec ombre
    gris-violet, plantes. `show()` ne copie que la partie visible.
  - Mini-carte pré-réduite.
- `Obstacle` (`obstacle.js`) : rocher circulaire `{pos, r}` pour la physique, galet irrégulier
  (contenu dans le cercle) pour le dessin.
- `Vehicle.avoid(obstacles, lookAhead, margin)` (obstacle avoidance de Reynolds).
  - Couloir devant le véhicule, d'une longueur proportionnelle à la vitesse.
  - Le premier obstacle qui coupe ce couloir provoque une vitesse désirée latérale, d'autant plus forte
    que le contact est proche.
  - En cas de contact, le véhicule fuit le centre du rocher.
  - Utilisé par le guide et par tous les chameaux.
- `Trail` (`trail.js`) : piste du guide, tampon circulaire de 800 points espacés de 8 px.
  - **En file** : le chameau de rang i vise le point de piste à (i+1)×followDist derrière le guide,
    mesuré le long de la piste. La file épouse donc les virages autour des rochers.
  - **En retour** (path following) : point de piste le plus proche, puis avance de `trailLookAhead`
    le long de la piste vers la place en queue.
- Une cible souris dans un rocher est ramenée sur son bord (`DesertMap.pushOutside`).
- Vignette rose-violet sur les bords de l'écran (pré-rendue).
- Touche `N` : nouvelle carte. Sliders ajoutés : poids évitement, anticipation évitement.
- Debug : cercles de collision des rochers visibles, passages, piste, couloir d'évitement et rocher évité.

### Décisions
- **La file suit la piste du guide** et non plus un point derrière le leader selon son cap. Avec
  des rochers, l'ancienne cible tombait dans les rochers dans les virages. Le lien avec le leader
  sert toujours à la rupture (`breakDist`). `Camel.behind` est supprimé.
- Rochers peints dans le décor (statique) : aucun coût de dessin par frame.
- Les murs touchent les bords haut et bas : il n'y a pas de contournement, il faut trouver les passages.

### Paramètres ajoutés (`DEFAULT_PARAMS`)
| Paramètre | Valeur | Slider | Rôle |
|---|---|---|---|
| `wAvoid` | 3.0 | oui | poids de l'évitement |
| `avoidLookAhead` | 60 | oui | longueur d'anticipation à vitesse max (px) |
| `avoidMargin` | 4 | non | marge ajoutée au rayon des rochers (px) |
| `trailStep` | 8 | non | espacement des points de piste (px) |
| `trailLookAhead` | 60 | non | avance le long de la piste en retour (px) |
| `WORLD_W` / `WORLD_H` / `MAP_SEED` | 3200 / 2200 / 7 | non | constantes de `sketch.js` |
| `DesertMap.WALLS` / `GAP_MIN..MAX` / `CLUSTERS` / `LANE` | 4 / 150..200 / 55 / 70 | non | génération |

Mesures en simulation Node headless (p5 bouchonné, bruit de Perlin remplacé par des sinus, donc les
cartes diffèrent de celles du navigateur). 10 graines, guide en pilote automatique à travers les
4 murs :
- Guide à 3.0 : il arrive au bout dans 10 cas sur 10, avec 0 rupture et aucune pénétration dans un
  rocher (au plus 0,3 px).
- Guide à 3.5 (> vitesse des chameaux) en continu : des cascades de ruptures, comme prévu. Après le cri,
  tous reviennent en 7 à 25 s via la piste dans 9 cas sur 10. Dans le 10e, un chameau a recassé après
  le cri (limite déjà connue).
- Rendu vérifié par capture Chrome headless (1400×900).

### Limites connues
- **Pas de planification** : un chameau perdu loin derrière un mur peut avoir son point de piste le
  plus proche de l'autre côté du mur. Il glisse alors le long du mur sans le franchir. On peut
  l'atténuer en limitant le wander des perdus, ou ajouter plus tard une recherche de chemin.
- Le guide peut se coincer dans un creux concave entre rochers. C'est le joueur qui l'en sort.
- Évitement à un seul obstacle à la fois : entre deux rochers proches, léger zigzag possible.
- Le décor est flou sur les écrans haute densité (calque en densité 1, choix pour la mémoire).
- Pas de ville d'arrivée ni d'objectif : on traverse la carte.

### Suite proposée
- Ville de départ et ville d'arrivée (objectif, score), puis oasis et soif (seek).
- Pillards (wander → pursue du dernier chameau → flee).

## 2026-11-29 — Session 3 : rochers infranchissables, chameaux et guide réalistes

### Fait
- **Contrainte de non-pénétration** `Vehicle.collide(obstacles)`.
  - Appelée après les comportements et avant `update()`, pour le guide et pour chaque chameau.
  - Elle calcule la vitesse de fin de frame, puis corrige cette vitesse pour que le corps (rayon `r`)
    et le museau (`noseR` à `noseDist` devant) s'arrêtent sur le bord du rocher. Le véhicule glisse
    le long du rocher.
  - Jusqu'à 4 passes, avec le museau recalculé à chaque passe : une correction fait tourner le
    véhicule, donc bouger sa tête.
  - La force appliquée vaut vitesse corrigée − (vel + acc).
- Rochers dessinés plus « pleins » (rayons 0,9 à 1 et allongement 0,86 à 1) : ce qu'on voit
  correspond à ce qui bloque.
- **Chameau de Bactriane** vu de dessus, contour brun foncé dans le style des références :
  - corps en poire et cou épais ;
  - tête allongée, oreilles, yeux, naseaux ;
  - deux bosses ombrées avec poils clairs ;
  - couverture de selle rayée à franges (rouge, indigo, vert ou ocre selon le chameau) et deux outres ;
  - pattes à l'amble (les deux pattes d'un côté ensemble) animées selon la distance parcourue ;
  - queue qui balance, ombre portée gris-violet comme les rochers ;
  - robe légèrement différente pour chaque chameau ;
  - `?` au-dessus d'un perdu, `!` au-dessus d'un chameau en retour.
- **Guide bédouin** vu de dessus : keffieh blanc avec plis et pan dans le dos, agal sombre, barbe,
  bisht brun ouvert sur une thobe blanche, sandales animées, bâton tenu à droite.
- **Corde** légèrement détendue, du museau de chaque chameau à la croupe du chameau devant
  (`ropeAnchor`), et à la main du guide pour le premier.

### Décisions
- `collide` n'est **pas limitée à `maxForce`**. C'est la réaction physique du rocher et non un
  comportement : limitée, elle pourrait être vaincue par arrive + separate. L'exception est notée dans CLAUDE.md.
- Rayons de collision agrandis pour englober le dessin : chameau `r = 14`, tête `noseR = 7` à 31 px ;
  guide `r = 15`.
- Les chameaux mesurent maintenant environ 65 px : `followDist` passe de 40 à 68, `sepRadius` de 30 à 40 et
  `breakDist` de 130 à 170. Le curseur « Distance de suivi » va de 45 à 120.
- Départ déplacé à x = 700 (la file fait environ 550 px), murs entre 0,33 et 0,88 de la largeur, zone de départ
  dégagée de 400 px.

### Mesures (simulation Node headless, mêmes réserves qu'en session 2)
- Guide à 3.0, 10 graines : il traverse les 4 murs à chaque fois, avec 0 rupture et 0 px de pénétration
  (corps et tête).
- Guide à 3.5 (défaut), 5 graines : 0 px de pénétration. Ruptures sur 2 cartes (guide plus rapide que
  les chameaux, voulu).
- Test extrême (évitement coupé `wAvoid = 0`, guide à 6, chameaux à 5) : les rochers tiennent seuls.
  Résidu maximal de 2 px sur une frame, invisible puisque le dessin du rocher est un peu plus petit que son cercle.
- Rendu vérifié par captures Chrome headless (taille réelle et zoom ×4).

### Limites connues
- **Pénétration résiduelle** : la limite `maxSpeed` appliquée dans `update()` peut rogner une correction
  déjà en contact, d'où un résidu de 2 px au plus dans les cas extrêmes.
- **Bâton du guide** : sa pointe dépasse le rayon de collision et peut mordre un peu sur un rocher.
- **Chameaux entre eux** : ils ne se bloquent pas, ils se repoussent seulement par la séparation.
- **Cri** : un chameau qui recasse après le cri n'est pas rappelé (limite de la session 1, toujours là).
- **Taille** : à l'échelle 1, les chameaux restent assez petits sur un grand écran. Un zoom de caméra
  serait facile à ajouter.

## 2026-11-29 — Session 3 (suite) : zoom de caméra

### Fait
- `Camera` gère un zoom.
  - Projection : écran = (monde − pos) × zoom + centre de l'écran. `apply()` fait `translate` (arrondi) puis `scale(zoom)`.
  - `screenToWorld` applique l'inverse.
  - Nouveaux accesseurs `worldViewW/H` (taille de la vue en px monde) et `left/top` (coin de la vue). Ils sont
    utilisés par le bornage de la vue, le décor (copie de la partie visible), le debug et la mini-carte.
- Contrôles : molette sur le canevas (sur le panneau, elle fait toujours défiler le panneau) et touches `+` / `-`.
  Le zoom est borné de 0,6 à 2,5, part de 1,4 (`CAMERA_ZOOM`) et change par pas de 1,1 (`ZOOM_STEP`).

### Décisions
- Le zoom n'est pas une position : il rejoint `zoomTarget` par lissage (15 % de l'écart par frame),
  et non par des forces. La position de la caméra reste un `Vehicle` en arrive.
- Le zoom reste centré sur le guide, pas sur le curseur, pour ne pas lutter avec le suivi.

### Limites
- Le décor est rendu en densité 1 : au zoom 2,5 il devient flou. Le rendre en densité plus haute
  coûterait environ 28 Mo × densité².
- Zoom vérifié par capture headless (1,4). La molette n'a pas été testée à la main.

## 2026-11-29 — Étape A : objectif et boucle de jeu

### Fait
- **`City`** (`city.js`) : ville fortifiée vue de dessus, peinte une fois dans le décor.
  - Remparts ocre crénelés, 4 tours d'angle, porte de 140 px entre deux tours, seuil en terre battue.
  - Cour avec 4 tentes rayées, puits et palmier.
  - Collision : remparts, tentes et puits sont des `Obstacle` invisibles (nouveau drapeau `hidden`),
    donc bloquants pour `avoid` et `collide` comme les rochers.
  - Ville A à gauche (porte à l'est) ; la file part devant sa porte. Ville B à droite (porte à
    l'ouest), à une hauteur tirée avec la graine.
- **`DesertMap`** est construit à partir d'une ligne de niveau. Les murs se placent entre le départ
  et B (à 350 px au moins de chacun). Les abords des villes, la ligne de départ et l'approche de B
  sont dégagés. Le premier passage n'est jamais en face du départ. `dispose()` libère les calques.
- **`Compass`** (`compass.js`) : disque fléché au bord de l'écran, sur la droite centre → porte de B,
  avec la distance. Il est caché quand la porte est à l'écran.
  `Camera.worldToScreen()` est ajouté pour ce calcul.
- **`Game`** (`game.js`) : états `titre → niveaux → jeu ⇄ pause → fin`. Il possède la carte, le guide,
  la caravane, la caméra, la vignette, le HUD et les écrans. `sketch.js` ne fait plus que relayer p5.
  - Victoire : le guide entre dans la cour de B avec au moins 1 chameau en file. Sinon, un message
    l'indique et la partie continue.
  - Score : chameaux en file × 100, plus les secondes restantes × 5. Étoiles : 3 si tous les chameaux
    arrivent, 2 si au moins 60 %, 1 sinon.
  - Défaite : chrono à 0, ou 0 chameau en file pendant plus de 10 s (compte à rebours affiché).
  - Record par niveau `{score, stars}` dans `localStorage` (clé `duneCaravan.best.v1`),
    lecture et écriture dans des try/catch.
  - HUD : niveau, chameaux en file / total et perdus, chrono (clignote en rouge sous 20 s),
    alertes, mini-carte (anneau pulsant sur B).
- **`Levels`** (`levels.js`) : 5 niveaux **provisoires**, l'étape C les complétera.
  Champs : `seed`, `camels`, `time`, `mapW/H`, `walls`, `clusters`, `breakDist`, `unlockStars`.
  Un champ `hazards` est prévu pour la soif, les pillards et la tempête.
  Au début d'un niveau, son `breakDist` est imposé au slider (`Ui.setValue`, `Ui.overrides`).
- **Guide coincé** (`Guide.applyBehaviors`) : toutes les 60 frames, on mesure de combien le guide
  s'est rapproché de sa cible. Si la cible est à plus de 100 px et qu'il a progressé de moins de 20 px,
  on ajoute du `wander` (poids 2) pendant 45 frames. En debug, « décoinçage » s'affiche.
- Touche `N` (nouvelle carte) **retirée** : chaque niveau a sa graine fixe.

### Décisions
- **Critère du guide coincé** : « peu de progrès vers la cible » et non « vitesse presque nulle »
  comme dans la demande. Dans un creux, la simulation montre que le guide fait des allers-retours
  le long du fond à environ 1 px/frame : le critère de vitesse ne se déclenchait jamais.
  Le nouveau critère couvre aussi le guide immobile.
- La victoire exige au moins un chameau en file : sinon, entrer seul dans B finirait le niveau à 0.
- Le chrono utilise `deltaTime`, plafonné à 100 ms par frame, pour qu'un onglet masqué ne vide pas le chrono.
- Les écrans sont dessinés sur le canevas, sans DOM : le style viendra dans la passe UI.

### Paramètres ajoutés (`DEFAULT_PARAMS`)
| Paramètre | Valeur | Rôle |
|---|---|---|
| `stuckProgress` | 20 | progrès minimal vers la cible par période (px) |
| `stuckTargetDist` | 100 | distance à la cible en dessous de laquelle on ne teste pas (px) |
| `stuckDelay` | 60 | période de mesure (frames) |
| `unstickFrames` | 45 | durée du wander de décoinçage (frames) |
| `wUnstick` | 2.0 | poids de ce wander |
| `Game.CAMEL_POINTS` / `TIME_POINTS` / `NO_CAMEL_LIMIT` | 100 / 5 / 10 s | score et défaite |

### Mesures (simulation Node headless, bruit de Perlin remplacé)
- Le pilote automatique gagne les 5 niveaux (guide à 3.0) avec tous les chameaux, sans pénétrer
  rochers ni remparts, en 23 à 35 s. Chronos réglés à 90, 100, 110, 120 et 130 s, soit environ 3,5 à 4
  fois ce temps (un joueur cherche les passages et crie).
- À 3.5 en continu, le niveau 4 perd tous ses chameaux en route. Le pilote, qui ne crie pas, arrive
  seul à B et la règle « au moins un chameau » bloque bien la victoire.
- Décoinçage, dans un creux de 100 px de profondeur et sur 20 essais : le guide sort 18 fois avec,
  0 fois sans. Dans un U de 260 px, il ne sort pas : c'est au joueur de reculer. Sur les 5 niveaux,
  il se déclenche une seule fois.
- Écrans vérifiés par captures Chrome headless : titre, niveaux, jeu (HUD et boussole), fin, villes.

### Limites
- Les chronos et le barème sont à valider en jouant : le pilote connaît le chemin.
- Tous les niveaux sont jouables dès le début : le verrouillage par étoiles est prévu à l'étape C.
- Les chameaux perdus restent « bêtes » (wander) jusqu'à l'étape B.

### Tester
1. `python -m http.server 8000` puis http://localhost:8000 (ou la page GitHub Pages après le push).
2. Titre → clic → choisir le niveau 1. Suivre la boussole jusqu'à B.
3. Victoire : entrer dans la cour de B avec la file. Vérifier le score, les étoiles et le record
   (recharger la page : le record doit rester).
4. Défaite : attendre la fin du chrono, ou casser toute la file en allant vite et attendre 10 s.
5. `P` ou `Échap` pendant la partie : pause, puis `R` (recommencer) ou `M` (niveaux).
6. Coincer le guide dans un creux entre deux rochers, souris loin derrière : avec `D`, « décoinçage » s'affiche.

## 2026-11-29 — Correctif : le guide attend sa caravane

### Problème
Le guide allait trop vite et les chameaux se perdaient sans cesse. Deux causes ont été mesurées :
1. **Vitesse** : le guide allait à 3.5 et les chameaux à 3.2 au plus. Chaque chameau vise un point
   de la piste qui avance à la vitesse du guide, donc ils prenaient tous du retard jusqu'à la rupture.
2. **Demi-tours** : quand le joueur revient sur ses pas, chaque chameau doit faire demi-tour.
   Avec `maxForce = 0.15`, il ralentit d'abord (0,4 à 1,7 px/frame au moment des ruptures mesurées).
   Pendant ce temps, le guide et le chameau devant, qui a déjà tourné, s'éloignent. Aucune de ces
   ruptures n'implique un rocher ou un bouchon.

### Fait
- `guideMaxSpeed` par défaut : 3.5 → **3.0**, en dessous des chameaux (3.2).
- **Le guide attend sa caravane** : `Caravan.maxLag` mesure le plus grand écart entre un chameau en
  file et sa place sur la piste. `Caravan.pace(params)` en tire un facteur : 1 jusqu'à `waitStart`,
  puis une baisse linéaire jusqu'à `waitMinFactor` à `waitFull`. `Game` fait
  `guide.maxSpeed = guideMaxSpeed × pace`. En debug, le HUD affiche « allure du guide xx % ».
- Bug corrigé dans `Vehicle.avoid` : avec `maxSpeed = 0`, une division par zéro donnait une
  position NaN.

### Paramètres (`DEFAULT_PARAMS`)
| Paramètre | Valeur | Rôle |
|---|---|---|
| `guideMaxSpeed` | 3.0 | vitesse normale du guide (< `camelMaxSpeed`) |
| `waitStart` | 15 | retard (px) à partir duquel le guide ralentit |
| `waitFull` | 60 | retard (px) auquel il marche au plus lent (toujours < `breakDist`, de 150 à 200) |
| `waitMinFactor` | 0.1 | fraction de vitesse au plus lent |

### Mesures (simulation Node headless)
- Pilote automatique : les 5 niveaux sont gagnés avec tous les chameaux et 0 rupture, en 28 à 44 s.
  Sans l'attente, le niveau 4 perdait ses 12 chameaux, même à 3.0.
- Joueur erratique (cible au hasard toutes les 0,75 s, demi-tours compris, 60 s par niveau) :
  - avant : 5 à 14 ruptures par niveau ;
  - réglage 25/90/0.3 : 0 à 9 ;
  - réglage retenu 15/60/0.1 : 0 sur les niveaux 1 à 4, 0 ou 1 sur le niveau 5 selon le tirage ;
  - guide poussé à 5 : 0 à 2.

### Limites
- On peut encore casser la file en zigzaguant violemment ou en poussant le slider de vitesse au
  maximum : la mécanique du cri reste utile.
- Le guide ralentit tout seul ; un indicateur visible (hors debug) pourrait l'expliquer au joueur
  pendant la passe UI.

### Tester
Niveau 1, avancer normalement : la file suit sans casser. Faire des demi-tours brusques : le guide
ralentit (avec `D`, « allure du guide » descend vers 10 %) puis repart quand la file est reformée.

## 2026-11-29 — Tension réglable par niveau, sprint, pilote automatique

### Demande
Avec l'attente du guide, la file ne cassait plus et le jeu perdait sa tension. On garde le correctif,
mais il devient réglable par niveau. On ajoute un sprint, et le pilote automatique sert au mode démo.

### Fait
- `levels.js` : deux champs par niveau.
  - `assistGuide` : 1.00 / 0.75 / 0.50 / 0.25 / 0.00.
  - `guideSpeedRatio` : 0.94 / 0.98 / 1.02 / 1.06 / 1.10.
- `Caravan.guideMaxSpeed(params, sprint)`.
  - Base : `camelMaxSpeed × guideSpeedRatio`.
  - Hors sprint : base × `lerp(1, pace(), assistGuide)`.
  - Sprint : base × `sprintBoost` (1,3), sans attente.
  - `guideMaxSpeed` disparaît de `DEFAULT_PARAMS` : la vitesse du guide dérive de celle des chameaux.
- **Sprint** : `Maj` maintenu (`keyIsDown(SHIFT)`) ; pastille « SPRINT » sous le chrono.
- Sliders : « maxSpeed guide » est remplacé par « Vitesse guide / chameaux » et « Assistance du guide ».
  Le niveau impose les deux, comme `breakDist` (`Ui.overrides`).
- Carte de niveau : « Aide du guide : xx % ».
- **`AutoPilot`** (`autoPilot.js`).
  - Il choisit seulement la cible du guide ; le guide bouge par ses forces.
  - Itinéraire : par mur, le passage le plus proche du précédent (avant, milieu, après), puis la porte
    et la cour de B.
  - Prudence : il crie toutes les 3 s s'il y a des perdus, et les attend sur place 10 s au plus.
  - `done` et `stuck` sont exposés.
- **Démo de l'écran titre** : `Game._updateDemo()` fait jouer `AutoPilot` sur le niveau 1 derrière
  le panneau titre. Elle recommence à l'arrivée ou en cas de blocage. `goTitle()` la relance si le
  niveau a changé.
  - `Game._stepWorld(sprint)` est le pas de simulation commun au jeu et à la démo.
- Les simulations utilisent désormais la vraie classe `AutoPilot`.

### Réglage de l'attente
`waitStart` passe de 15 à **40** et `waitFull` de 60 à **85** (`waitMinFactor` reste 0.1). Mesure :
un chameau qui suit en `arrive` (`slowRadius` 40) se stabilise à environ 37 px de sa place quand le guide
va à 3.0. Avec un seuil à 15, l'assistance freinait donc en permanence : le guide plafonnait vers 75 %
en ligne droite, et le pilote se bloquait 1 fois sur 10 au niveau 1. Avec 40/85 : 10 victoires sur 10
en 23 s, contre 28 à 32 s avant, et le joueur erratique sous assistance complète casse aussi peu
(0 ou 1 rupture par niveau).

### Mesures (simulation Node headless, réglages de chaque niveau)
| Profil | Niv. 1 | Niv. 2 | Niv. 3 | Niv. 4 | Niv. 5 |
|---|---|---|---|---|---|
| Pilote prudent (crie, attend) | 23 s, 6/6 | 26 s, 8/8 | 26 s, 10/10 | 32 s, 12/12 | 39 s, 14/14 |
| Pressé (n'attend ni ne crie) | 6/6 | 8/8 | 10/10 | 12/12 | **6/14** |
| Sprint permanent | dispersée | dispersée | dispersée | dispersée | dispersée |
| Erratique, 60 s : ruptures | 0 | 3 | 7 | 12 | 14 |

La tension monte avec les niveaux. Un sprint permanent est fatal, il faut le doser.
Vérifié dans Chrome headless : aucune erreur JS, la démo avance, le niveau 5 impose ses réglages
(guide à 3.52), et le retour au titre relance la démo du niveau 1.

### Limites
- La démo n'a pas été regardée image par image : la boucle d'affichage ne tourne pas dans Chrome
  headless. Elle a été vérifiée par appels directs à `update()`.
- Le pilote attend les perdus sur place : en démo, une file très étirée peut patienter jusqu'à 10 s.

### Tester
- Écran titre : la caravane du niveau 1 avance seule derrière le panneau.
- Niveau 1 : la file suit même en zigzaguant. Niveau 5 : le guide distance sa caravane si on va
  droit à pleine vitesse.
- `Maj` maintenu : « SPRINT » s'affiche, le guide accélère et la file s'étire puis casse.
- Panneau (`H`) : les sliders « Vitesse guide / chameaux » et « Assistance du guide » prennent les
  valeurs du niveau.

## 2026-11-29 — Étape B : des chameaux plus malins

### Fait
- **Ligne de vue** : `DesertMap.lineOfSight(ax, ay, bx, by, margin)`. Test segment / cercle contre tous les
  obstacles (rochers, remparts, tentes), avec rejet rapide par boîte englobante.
- **Mémoire de la piste** (`Trail`).
  - Chaque point semé a un **indice absolu** fixe (`pushed`, `absOfS`, `sOfAbs`, `pointAtAbs`, `has`).
    L'abscisse `s` glisse quand le guide avance ; l'indice absolu, non. C'est ce que retiennent les chameaux.
  - `nearestVisible(pos, world, margin, maxDist)` : un point sur 3 est candidat, puis on teste la ligne de
    vue du plus proche au plus loin, 24 tests au plus.
  - `projectLocal(pos, abs, w)` : projection sur la piste limitée à ±w points. Elle ne saute pas sur une
    autre portion de piste à travers un mur.
  - Capacité : 800 → 1500 points (12 km).
- **Retour en deux phases** (`Camel._return`).
  - `rejoindre` : toutes les 20 frames, recherche du point de piste visible le plus proche (portée
    `sightDist` 900 px), puis seek. S'il n'en voit aucun : seek vers le dernier point vu (mémoire).
    Si la mémoire est épuisée : il explore (troupeau + wander) jusqu'à voir la piste.
  - `piste` : path following (projection locale, cible `trailLookAhead` px plus loin vers la queue,
    arrive), jusqu'à la réintégration.
- **Troupeau des perdus** : nouveaux comportements `Vehicle.cohesion` et `Vehicle.align` (flocking de
  Reynolds, limités à `maxForce`), appliqués seulement entre perdus (`Caravan.herd`), plus un wander
  affaibli. Un perdu met sa mémoire à jour toutes les 30 frames s'il voit la piste. Au moment de la
  rupture, il retient sa place dans la file.
- **Retour autonome** : au bout de `autoReturn` s (par niveau : 6 / 10 / 15 / 25 / jamais), un perdu
  repart seul, d'abord vers le dernier point vu. Les cartes de niveau l'affichent.
- **Cri prolongé** : `Caravan.CALL_WINDOW` = 120 frames. Un chameau qui casse dans les 2 s après le cri
  part directement en retour.
- **Debug** : au-dessus de chaque chameau, son état (`file`, `perdu · 4 s`, `retour · rejoindre`,
  `retour · piste`). Ligne de vue vers le point visé, pleine si le point est vu, pointillée si c'est
  la mémoire. Pour un perdu : sa mémoire.

### Paramètres ajoutés (`DEFAULT_PARAMS`)
| Paramètre | Valeur | Rôle |
|---|---|---|
| `sightDist` | 900 | portée de la vue d'un chameau (px) |
| `herdRadius` | 160 | voisinage du troupeau (px) |
| `wCohesion` / `wAlign` / `wWanderLost` | 0.8 / 0.6 / 0.6 | poids du troupeau |
| `autoReturn` | 6 | s avant retour seul (−1 : jamais), imposé par le niveau |
| `Camel.SIGHT_EVERY` / `MEMORY_EVERY` / `REACH` / `PROJECT_WINDOW` | 20 / 30 / 30 px / ±8 | rythme et seuils |

### Mesures (simulation Node headless)
- **Piège du mur** (le guide longe l'autre côté d'un mur, chameau perdu juste en face, mémoire
  effacée, 27 placements valides sur les 5 niveaux) : 26/27 revenus en 45 s, médiane 5 s. Avec
  l'ancien choix du « point le plus proche, même à travers le mur » : 23/27. Les 4 échecs de l'ancien
  sont des chameaux plaqués contre le mur, qui visent un point de l'autre côté.
- **Troupeau** : 5 perdus dispersés, 15 s plus tard l'écart moyen est de 56 px, contre 534 px avec
  l'ancien wander seul.
- **Retour autonome** (3 perdus, sans cri, 40 s) : 11-12/12 sur les niveaux 1 à 4, 0/12 au niveau 5.
- **Fenêtre du cri** : une rupture 1 s après le cri donne `retour`, puis la réintégration en 5 frames.
- **Non-régression** : pilote prudent, 5 niveaux gagnés avec tous les chameaux (une rupture au
  niveau 5, rattrapée). Pénétration 0 px. Chrome : aucune erreur, debug dessiné.

### Limites
- Un chameau coincé dans un creux au bord de la carte, sans piste en vue, peut explorer longtemps
  (1 échec sur 27 dans le piège du mur).
- La ligne de vue ne tient pas compte des autres chameaux : un troupeau peut se gêner dans un passage.
- `nearestVisible` coûte jusqu'à 24 lignes de vue × ~600 obstacles par chameau en recherche, toutes
  les 20 frames, ce qui est fluide en simulation. Si besoin, une grille spatiale des obstacles réglerait ça.

### Tester
- Niveau 2 ou 3, `D` activé. Casser la file (`Maj` en ligne droite) : les perdus restent groupés
  (`perdu · x s`), avec un trait violet vers leur dernier point de piste vu.
- Crier (clic) : `retour · rejoindre` avec un trait vert vers la piste visible (orange pointillé s'il
  part de mémoire), puis `retour · piste` le long du chemin.
- Ne pas crier au niveau 1 : les perdus reviennent seuls après environ 6 s. Au niveau 5, jamais.
- Crier puis casser la file juste après : les nouveaux perdus reviennent aussi.

## 2026-11-29 — Étape C : niveaux et carte plus complexe (+ rééquilibrage du retour)

### Retour de jeu pris en compte
« Un peu trop facile : les chameaux perdus retrouvent le guide trop vite. » On vise un juste milieu :
- un chameau qui revient marche à **75 %** de sa vitesse (`returnSpeed`), et sa vue porte à
  **600 px** au lieu de 900 (`sightDist`) ;
- le cri a un **délai de récupération de 4 s** (`cryCooldown`), affiché dans le HUD (« Cri prêt »
  ou « Cri : 3 s ») ;
- les retours autonomes sont plus lents : 8 / 12 / 18 / 28 s / jamais.

Mesure : 3 perdus à 250-500 px, un cri, guide immobile. Médiane pour qu'ils soient tous revenus :
**5,4 s → 8,5 s**.

### Fait
- **`NavGrid`** (`navGrid.js`) : grille d'occupation (case de 20 px, une case est bloquée à moins de
  r + clearance d'un obstacle) et BFS 8-connexe, sans couper les coins entre deux rochers.
  `simplify()` lisse le chemin (« tirer la ficelle »).
- **`DesertMap`** réécrit autour de passages décrits par une ligne brisée et une demi-largeur. Un
  rocher de mur est omis s'il touche un couloir.
  - Types de murs : `passage` (1 ou 2 trouées de 150 à 200 px), `canyon` (couloir de 96 à 110 px,
    sinueux, long au plus de 80 % de l'écart entre murs, avec ses deux parois de rochers) et
    `fourche` (un canyon près de la ligne directe, plus une large trouée de 230 à 270 px loin de là).
  - **Culs-de-sac** : fausse trouée refermée côté B par une poche (deux parois et un fond irréguliers).
  - **Sable mou** (`SoftSand`) : frottement `f = −softDrag × vel` (0,1) par `applyForce`. La vitesse
    d'équilibre vaut environ maxForce / k : les chameaux (0,15) ralentissent plus que le guide (0,25),
    donc la file s'étire. À partir du niveau 2, la moitié des zones est posée à l'abord d'un passage.
  - **Dunes** (`Dune`) : obstacles mous, contournés par les chameaux (`avoid`, poids `wAvoidDune`)
    mais absents de `collide`. Le guide les traverse avec un frottement de 0,2. Si la place d'un
    chameau sur la piste est dans une dune, il ne l'évite pas : il la traverse aussi (sinon il
    tournerait autour de sa cible). Dessin : barkhane (croissant, crête, face d'avalanche).
  - **Vérification** : un BFS depuis le départ jusqu'à la cour de B, avec une demi-largeur de 18 px
    (un chameau et sa marge). S'il échoue, on régénère avec la graine + 7919 × essai, ce qui reste
    déterministe.
  - `clearPath()` (rochers et dunes), `dragAt()`, `lineOfSight()` factorisés via `_segmentHits`.
- **`Vehicle.friction(k)`** : force physique (comme `collide`), appliquée au guide dans
  `Game._stepWorld` et aux chameaux dans `Caravan.update`, avant `collide`.
- **`AutoPilot`** reprogrammé.
  - Itinéraire planifié sur `NavGrid` (demi-largeur de 26 px, dunes bloquantes, avec des replis),
    puis lissé.
  - **Path following** sur le segment en cours : projection du guide plus 80 px d'avance.
  - Il s'arrête si un chameau en file a plus de 55 px de retard et repart sous 30 px. Au bout de 3 s
    d'arrêt, la file est coincée : il repart et marche au moins 5 s.
  - Il crie toutes les 4 s s'il y a des perdus et les attend 10 s au plus.
- **`Levels`** : tableau complet (caravane, temps, carte, progression, `hazards: null` pour la
  suite). Le niveau 1 est le tutoriel : 2 murs, ni canyon ni cul-de-sac.
- **Déblocage** : un niveau s'ouvre avec le total d'étoiles (0 / 2 / 4 / 7 / 10). Les cartes
  verrouillées sont grisées, avec un cadenas et les étoiles requises ; un message s'affiche si on
  insiste. L'écran de fin propose le niveau suivant seulement s'il est ouvert. **En debug (`D`), tout
  est ouvert.**
- **`Tutorial`** (`tutorial.js`), niveau 1 : trois bulles au-dessus du guide, « La souris guide »,
  « Clic = cri », « Maj = sprint ». Chacune est validée par l'action (s'éloigner de 160 px, crier,
  sprinter ½ s), ou passe toute seule au bout de 8 s.

### Paramètres
| Paramètre | Valeur | Rôle |
|---|---|---|
| `returnSpeed` | 0.75 | vitesse d'un chameau qui revient |
| `sightDist` | 600 | portée de la vue (px), 900 avant |
| `cryCooldown` | 4 | s entre deux cris |
| `softDrag` / `duneDrag` | 0.1 / 0.2 | frottement du sable mou / d'une dune |
| `wAvoidDune` | 2.0 | poids de l'évitement des dunes |
| `DesertMap.NAV_CELL` / `NAV_CLEAR` | 20 / 18 px | grille de vérification |
| `AutoPilot.PLAN_CLEAR` / `LOOKAHEAD` | 26 / 80 px | planification, suivi |
| `AutoPilot.LAG_STOP` / `LAG_GO` / `HOLD_MAX` / `HOLD_COOLDOWN` | 55 / 30 px / 180 / 300 frames | arrêts |

Niveaux (`levels.js`) :

| Niveau | Chameaux | Chrono | Murs (canyons / fourches) | Culs-de-sac | Sable / dunes | Étoiles requises |
|---|---|---|---|---|---|---|
| 1 | 6 | 100 s | 2 (0 / 0) | 0 | 2 / 3 | 0 |
| 2 | 8 | 110 s | 3 (1 / 0) | 1 | 4 / 5 | 2 |
| 3 | 10 | 130 s | 4 (1 / 1) | 2 | 6 / 6 | 4 |
| 4 | 12 | 150 s | 4 (2 / 1) | 3 | 8 / 8 | 7 |
| 5 | 14 | 160 s | 5 (2 / 2) | 4 | 10 / 10 | 10 |

### Mesures
- **Pilote automatique dans Chrome**, vrai p5 et vrai bruit de Perlin, donc les vraies cartes :
  **15 parties sur 15 gagnées** (5 niveaux × 3), tous les chameaux, 0 rupture, en 24 / 37 / 30 / 39 /
  57 s. Trois défauts ont été corrigés en route :
  1. chameau qui tournait autour de sa place située dans une dune ;
  2. pilote figé en attendant une file coincée ;
  3. pilote qui dérivait dans un cul-de-sac (d'où le path following).
- **Simulation Node** (cartes différentes, bruit remplacé) : 5 niveaux gagnés, 0 px de
  pénétration. Profils :
  - prudent : ★★★ partout ;
  - moyen (crie, ne regroupe pas la file) : ★★★, ★★★, ★★★, dispersée, ★★★ ;
  - pressé : ★★★, ★★★, ★, dispersée, dispersée.
- Génération : moins de 50 ms en simulation (hors peinture du décor).
- Captures : cartes des niveaux 3 et 5 avec l'itinéraire du pilote, vignettes canyon / cul-de-sac /
  sable mou / dune, écran des niveaux verrouillés, bulle du tutoriel.

### Limites
- **Simulation et navigateur** : les cartes de la simulation Node ne sont pas celles du jeu (bruit
  remplacé). Pour la démo, seule la vérification dans Chrome fait foi.
- **Culs-de-sac** : leur géométrie reste assez rectiligne.
- **Dunes** : le croissant dessiné ne remplit pas tout le disque de collision.
- **Bouchons** : dans un canyon, une file de 14 chameaux peut se gêner (le pilote le gère en repartant).
- **Chronos** : environ 3 à 4 fois le temps du pilote, à confirmer en jouant.
- **Tutoriel** : il réapparaît à chaque partie du niveau 1 (R compris).

### Tester
1. Niveau 1 : les 3 bulles. Victoire pour gagner des étoiles, puis le niveau 2 s'ouvre.
2. `D` sur l'écran des niveaux ouvre tout. `D` en jeu montre les axes des passages (vert), les
   culs-de-sac (rouge), le sable mou (bleu) et les dunes (orange).
3. Niveau 3 ou plus : prendre un canyon (file serrée) ou la large trouée (plus long) ; ne pas se
   faire piéger par une fausse trouée.
4. Traverser du sable mou : la file s'étire. Traverser une dune avec le guide : les chameaux suivent,
   lentement.
5. Crier deux fois de suite : « Le guide reprend son souffle… ».

## 2026-11-30 — Pillards (niveaux 4 et 5) + tutoriel une seule fois

### Fait
- **`Vehicle.pursue(target, maxPredict)` et `Vehicle.evade(target, radius, maxPredict)`** :
  seek / flee vers la position anticipée `pos + vel × T`, avec T = distance / maxSpeed, borné.
  Le point anticipé est gardé dans `this.predicted` (affiché en debug).
- **`Raider`** (`raider.js`) : un cavalier sur un cheval bai, au litham indigo et armé d'une lance,
  dessiné dans le style du guide. C'est un `Vehicle` : forces seulement, puis avoid + frottement du
  sable mou + collide.
  - **rôde** : wander lent ; arrive vers le camp s'il en sort (`campRadius`). Après 3 s de repos, si un
    chameau passe à moins de `raiderDetect` (X), il passe en chasse.
  - **chasse** : pursue du chameau le plus vulnérable, c'est-à-dire le perdu le plus proche (à
    1,5 × X), sinon le dernier de la file. Il change de cible toutes les ½ s. Il abandonne à plus de
    `raiderLeash` du camp ou au bout de 15 s.
  - **vol** : au contact, `Caravan.remove()` retire le chameau (de la file, des perdus et du
    troupeau ; la file se reconnecte avec un délai de grâce), puis il rentre au camp en arrive, avec
    son « butin ».
  - **fuite** : le guide à moins de `raiderFleeDist` (Y), ou un cri à moins de `cryRadius` du guide,
    déclenche un evade du guide pendant `raiderFleeTime` (2 s). Il rentre ensuite au camp, puis rôde.
  - **Camps** : `Raider.campSites()` les place de façon déterministe le long de l'itinéraire vérifié
    (`desert.validPath`), entre 30 % et 80 % du trajet, sur le côté (180 à 380 px), en alternant les
    côtés. Chaque camp est sur un endroit libre qui voit l'itinéraire, à plus de 600 px du départ et
    de B. La génération de la carte n'a pas changé.
  - Dessin du camp : tente noire, haubans, feu qui vacille.
- **Chameaux** : evade du pillard le plus proche à moins de `camelEvadeDist`.
- **`Levels`** : `hazards: { raiders: 2 }` au niveau 4 et `{ raiders: 3 }` au niveau 5. La carte du
  niveau affiche « N pillards à cheval ».
- **`Game`** : camps calculés au chargement du niveau, pillards recréés à chaque partie. Un vol
  affiche « Un pillard a volé un chameau ! ». Le cri ajoute « Le pillard détale ! ».
  - HUD : « Volés : n » (le cadre s'élargit) ; mini-carte : camps (carrés) et pillards (points rouges).
  - Écran de fin : nombre de chameaux volés. Score et étoiles inchangés (seuls les chameaux en file
    comptent).
- **Debug (`D`)** :
  - par pillard : état (avec repos ou secondes de fuite), rayon de détection (plus marqué quand il
    peut chasser), rayon de peur Y, zone du camp, cible, point anticipé, wander ;
  - autour du guide : portée du cri.
- **`AutoPilot`** : il crie aussi (cri prêt) dès qu'un pillard en chasse est à moins de
  0,9 × `cryRadius`.
- **Correctif du tutoriel** : `Tutorial.wasSeen()` et `markSeen()` utilisent localStorage
  (`duneCaravan.tutorialSeen.v1`), avec try/catch et un repli en mémoire pour la session. Il ne
  s'affiche qu'à la toute première partie du niveau 1 (R compris).

### Paramètres (`DEFAULT_PARAMS`)
| Paramètre | Valeur | Rôle |
|---|---|---|
| `raiderDetect` (X) | 300 px | chameau proche → chasse |
| `raiderFleeDist` (Y) | 170 px | guide proche → fuite |
| `cryRadius` | 1000 px | portée du cri sur les pillards (une file de 14 mesure environ 950 px) |
| `raiderFleeTime` | 2 s | durée de la fuite |
| `raiderWalk` / `raiderSpeed` / `raiderFleeSpeed` | 1.3 / 3.7 / 4.4 | allures (chameaux : 3.2) |
| `raiderForce` | 0.22 | maxForce du cheval |
| `campRadius` / `raiderLeash` | 140 / 1100 px | zone du camp, abandon de la chasse |
| `camelEvadeDist` / `wEvadeRaider` | 130 px / 1.2 | evade des chameaux |
| `Raider.REST_FRAMES` / `CHASE_MAX` | 180 / 900 frames | repos au camp, chasse maximale |

### Mesures (Chrome sans interface, vraies cartes, pilote automatique)
- Avec `cryRadius` à 800 : tout gagné, mais 1 à 2 chameaux volés par partie aux niveaux 4 et 5. Les
  vols avaient lieu en queue de file, à 750–910 px du guide, donc hors de portée du cri. D'où les
  1000 px.
- Avec `cryRadius` à 1000 : **9 parties sur 9 gagnées** (niveaux 1 à 3 une fois, niveaux 4 et 5 trois
  fois chacun), 0 rupture.
  - Niveaux 1 à 3 inchangés : 24 / 37 / 30 s.
  - Niveau 4 : 39 s, 12/12 chameaux (3 fois).
  - Niveau 5 : 57–59 s, 14/14, 14/14 et 13/14 (un vol sur trois parties).
  - Entre 2 et 6 chasses et autant de cris par partie.
- Captures : pillard en chasse (avec et sans debug), camp, écran des niveaux.

### Limites
- Le cri, à 1000 px, est très efficace : un joueur attentif ne perd presque rien. Pour durcir,
  baisser `cryRadius`, ou laisser le pillard rechasser pendant son retour.
- Un pillard ne contourne pas les dunes (le frottement le ralentit) et peut se coincer derrière un
  mur pendant une chasse. Les limites de 15 s de chasse et de 20 s de retour l'en sortent.
- Le chameau volé disparaît sans animation (seule l'étiquette « butin » au-dessus du pillard le
  signale).
- Pas de soif ni de tempête (hors du périmètre de cette session).

### Tester
1. Niveau 4 (`D` sur l'écran des niveaux pour l'ouvrir) : un camp est visible près de l'itinéraire.
   Passer à côté : le pillard chasse le dernier chameau. Crier : il détale (2 s), puis rentre.
2. S'approcher d'un pillard avec le guide : il fuit.
3. Laisser faire : le chameau est volé, « Volés : 1 » s'affiche et le pillard rentre avec son butin.
4. `D` en jeu : état, détection, cible, point anticipé, portée du cri.
5. Niveau 1 : le tutoriel apparaît la première fois, plus ensuite (même après R ou en rechargeant
   la page).

### Suite
- Soif et oasis (seek), tempête de sable (force de vent), sons, passe UI.

## 2026-11-30 (suite) — Portée du cri réduite, animation du vol

### Fait
- **`cryRadius` : 1000 → 650 px** (décision de l'auteur). La queue d'une longue file est hors de
  portée du cri : il faut y penser. Le pilote automatique peut perdre des chameaux au niveau 5, et
  c'est accepté du moment qu'il gagne.
- **Animation du vol** : le chameau volé ne disparaît plus d'un coup. Il suit le pillard jusqu'au
  camp en **leader following**, puis disparaît.
  - Nouvel état de `Camel` : `'volé'`. Il fait un arrive vers un point situé `Camel.LEAD_BEHIND`
    (50 px) derrière le pillard et contourne les rochers (avoid, puis collide).
  - Allure : 1,3 × la vitesse d'un chameau, avec 1,5 × sa maxForce (il est tiré).
  - Une longe le relie à la croupe du cheval (`Raider.ropeAnchor`).
  - `Caravan.remove(camel, params, raider)` le met dans `caravan.captives`, qui sont mis à jour et
    dessinés à part (hors file, hors séparation, jamais ciblés).
  - `Caravan.release(camel)` le fait disparaître quand le pillard arrive au camp (ou abandonne au
    bout de 20 s).
  - S'il fuit après un cri, le pillard emmène le chameau, qui reste perdu.
  - L'étiquette « butin » est supprimée : on voit le chameau partir.

### Mesures (Chrome sans interface, pilote automatique)
- **13 parties sur 13 gagnées** : niveaux 1 à 3 une fois chacun, niveaux 4 et 5 cinq fois chacun.
  - Niveaux 1 à 3 : inchangés.
  - Niveau 4 : 11/12 chameaux à chaque partie (1 vol), 39–40 s.
  - Niveau 5 : 11 à 13/14 chameaux (1 à 3 vols), 58–69 s.
- Aucun chameau captif ne reste en route en fin de partie. Le chameau tenu en longe a été vérifié
  par capture, avec et sans debug.

### Limites
- Juste après le vol, quand le cheval fait demi-tour, le chameau passe un instant devant lui avant de
  se replacer derrière.
- Au niveau 5, le pilote perd parfois 3 chameaux (un peu plus que les 1 ou 2 acceptés), mais il gagne
  toujours.

## 2026-11-30 (fin) — Passe finale : interface et son

Aucune nouvelle mécanique. Trois nouveaux fichiers, chargés avec les gestionnaires (avant `game.js`) :
`theme.js`, `sound.js`, `dust.js`.

### Fait
- **`Theme`** : palette, polices et éléments dessinés en code.
  - Palette : sable, ocre, terracotta, brun foncé, crème ; turquoise pour l'accent (prêt, sélectionné,
    cliquable) ; or pour les étoiles. Couleurs en tableaux, pas de `color()` dans la boucle.
  - Polices Google Fonts : **Cinzel** (titres) et **Nunito** (texte). Elles sont demandées dès le
    `setup` (`document.fonts.load`) ; le panneau HTML les utilise aussi.
  - Éléments : panneau arrondi semi-transparent avec ombre, titre ombré, étoiles dorées dessinées
    (polygone à 10 sommets, reflet), icônes (sablier, chameau, cri avec anneau de recharge,
    haut-parleur), voile.
- **Écran titre** :
  - grand titre « Dune Caravan » avec un filet ocre et un losange turquoise ;
  - la démo tourne derrière, sous un dégradé pré-rendu (`titleShade`, refait au redimensionnement) ;
  - bouton « Cliquer pour jouer » qui respire.
- **HUD** :
  - un panneau en haut au centre à trois cases : temps (sablier, qui clignote en terracotta sous
    20 s), chameaux en file (avec perdus et volés), cri (anneau de recharge, turquoise quand il est
    prêt) ;
  - le nom du niveau dans une pastille en haut à gauche, les messages en pastilles sous le panneau ;
  - la mini-carte dans le même panneau.
- **Écrans des niveaux, de pause et de fin** dans le même style.
  - Niveaux : cartes avec bandeau terracotta ; la carte choisie se soulève, avec un liseré turquoise.
  - Fin : détail du score avec icônes, étoiles dorées.
- **Panneau des sliders caché au départ** (`class="hidden"` dans le HTML, pour que le canevas prenne
  toute la largeur dès le `setup`). `H` l'affiche.
- **`Sound`**, Web Audio, sans fichier :
  - les sons : cri (« Hé-ho », deux notes glissées), chameau perdu (blatèrement grave avec vibrato),
    pillard qui passe en chasse (galop sourd), chameau volé (deux notes dissonantes qui tombent),
    victoire (arpège majeur), défaite (descente mineure) ;
  - vent continu : bruit filtré, avec un filtre et un volume qui ondulent ;
  - le contexte audio est créé au premier clic ou à la première touche, comme l'exige le
    navigateur ; sans Web Audio, rien ne se passe ;
  - aucun son pendant la démo (seulement en partie) ; un blatèrement par seconde au plus ;
  - **`M`** coupe ou rétablit le son, partout, avec mémorisation (localStorage avec try/catch) ;
    haut-parleur barré en bas à gauche.
- **Touche du choix de niveau** : `M` en pause et en fin devient **`N`**, puisque `M` sert au son.
  HUD, panneau, écrans et CLAUDE.md sont à jour.
- **Poussière (`Dust`)** :
  - quand ils courent (plus de 70 % de leur vitesse max), les chameaux laissent une bouffée sous les
    pattes arrière ; les chameaux volés et les chevaux au galop aussi ;
  - les bouffées ne bougent pas (ce ne sont donc pas des Vehicle), elles grossissent et s'effacent ;
  - réserve fixe de 220 bouffées réutilisées en anneau : aucune allocation par frame.
- **Tremblement de l'écran** au vol d'un chameau : 28 frames, de 9 px au départ, en s'amortissant. Le
  dessin du monde est décalé, la caméra (Vehicle) ne bouge pas.

### Vérifications (Chrome sans interface)
- Pilote automatique après la passe : 9 parties sur 9 gagnées, aucune erreur JS.
  - Niveaux 1 à 3 inchangés (24 / 37 / 30 s, tous les chameaux).
  - Niveau 4 : 11/12 ; niveau 5 : 12 à 13/14.
- Sons : contexte « running », les 6 sons joués sans erreur, `M` coupe et rétablit.
- Parcours au clavier sans erreur : titre → Entrée → niveaux → 1 → partie (tutoriel à la 1re partie
  seulement) → P → N → fin → N ; niveau 5 en debug dessiné.
- Captures relues : titre, niveaux, HUD, vol avec tremblement, pause, victoire. Corrigés en route : les
  bandes du dégradé du titre, le texte du titre qui passait sur la démo, le texte du cri qui
  débordait du HUD.
- Poussière : jusqu'à 10 bouffées en même temps au seuil de 80 %, d'où le passage à 70 %.

### Limites
- Les sons n'ont été vérifiés qu'en l'absence d'erreur, pas à l'oreille : volumes et timbres à
  ajuster en jouant (`Sound.VOLUME`, gains dans chaque méthode).
- La poussière reste discrète quand la file marche au pas : elle se voit surtout quand un chameau
  rattrape, revient ou est volé.
- La bulle du tutoriel et la boussole gardent leur style d'avant (proche, mais pas `Theme`).
- Sans réseau, les polices Google ne se chargent pas : le texte passe en police de repli.

### Tester
1. Écran titre : la démo derrière, « Cliquer pour jouer ». Un clic lance le vent.
2. Jouer : crier (son et anneau du cri), casser la file (blatèrement), niveau 4 ou 5 près d'un camp
   (galop, puis vol : tremblement et deux notes).
3. `M` partout : haut-parleur barré, silence ; le choix est gardé au rechargement.
4. `H` : le panneau des sliders apparaît.
5. Victoire et défaite : écrans, étoiles, sons.
