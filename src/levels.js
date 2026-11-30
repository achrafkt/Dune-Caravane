// =============================================================================
// Levels — tableau de configuration des niveaux
// -----------------------------------------------------------------------------
// Une ligne par niveau, lisible et réglable sans toucher au code du jeu.
// La graine fixe la carte : un niveau est toujours le même (si la carte tirée
// n'a pas de chemin de A à B, DesertMap essaie une graine dérivée, toujours la même).
//
// Caravane et temps
//   camels          nombre de chameaux au départ
//   time            chrono (s)
//   breakDist       distance de rupture du lien (px) : grande = tolérante
//   assistGuide     0..1 : à quel point le guide ralentit pour attendre la file
//                   (1 = il attend complètement, 0 = jamais : au joueur de doser)
//   guideSpeedRatio vitesse du guide / vitesse des chameaux
//                   (< 1 : la file suit sans peine ; > 1 : le guide peut la distancer)
//   autoReturn      s au bout desquelles un chameau perdu revient seul vers le
//                   dernier point de piste qu'il a vu (−1 : jamais, il faut crier)
// Carte
//   mapW, mapH      taille du monde (px)
//   walls           murs de rochers à franchir
//   canyons         … dont murs dont le seul passage est un canyon étroit et sinueux
//   forks           … dont murs à deux routes : canyon court / trouée large et longue
//   deadEnds        culs-de-sac (fausses trouées refermées derrière)
//   clusters        massifs de rochers isolés
//   softSand        zones de sable mou (frottement ; dès le niveau 2, la moitié
//                   est posée à l'abord d'un passage)
//   dunes           dunes (obstacles mous : contournées par les chameaux)
// Progression
//   unlockStars     étoiles totales requises pour débloquer le niveau
//   hazards         dangers : null, ou { raiders: n } = n pillards à cheval, chacun
//                   avec son camp près de l'itinéraire (niveaux 4 et 5, voir Raider)
// =============================================================================

class Levels {
  static LIST = [
    { id: 1, name: 'Les premières dunes', seed: 1101,
      camels: 6, time: 100, breakDist: 200, assistGuide: 1.00, guideSpeedRatio: 0.94, autoReturn: 8,
      mapW: 2800, mapH: 2000, walls: 2, canyons: 0, forks: 0, deadEnds: 0, clusters: 25, softSand: 2, dunes: 3,
      unlockStars: 0, hazards: null },
    { id: 2, name: 'La piste des puits', seed: 2202,
      camels: 8, time: 110, breakDist: 185, assistGuide: 0.75, guideSpeedRatio: 0.98, autoReturn: 12,
      mapW: 3200, mapH: 2200, walls: 3, canyons: 1, forks: 0, deadEnds: 1, clusters: 40, softSand: 4, dunes: 5,
      unlockStars: 2, hazards: null },
    { id: 3, name: 'Le col des rochers', seed: 3303,
      camels: 10, time: 130, breakDist: 170, assistGuide: 0.50, guideSpeedRatio: 1.02, autoReturn: 18,
      mapW: 3600, mapH: 2400, walls: 4, canyons: 1, forks: 1, deadEnds: 2, clusters: 55, softSand: 6, dunes: 6,
      unlockStars: 4, hazards: null },
    { id: 4, name: 'Le grand erg', seed: 4404,
      camels: 12, time: 150, breakDist: 160, assistGuide: 0.25, guideSpeedRatio: 1.06, autoReturn: 28,
      mapW: 4000, mapH: 2500, walls: 4, canyons: 2, forks: 1, deadEnds: 3, clusters: 65, softSand: 8, dunes: 8,
      unlockStars: 7, hazards: { raiders: 2 } },
    { id: 5, name: 'La route des caravaniers', seed: 5505,
      camels: 14, time: 160, breakDist: 150, assistGuide: 0.00, guideSpeedRatio: 1.10, autoReturn: -1,
      mapW: 4400, mapH: 2600, walls: 5, canyons: 2, forks: 2, deadEnds: 4, clusters: 80, softSand: 10, dunes: 10,
      unlockStars: 10, hazards: { raiders: 3 } },
  ];

  static get count() {
    return Levels.LIST.length;
  }

  static get(i) {
    return Levels.LIST[i];
  }
}
