// =============================================================================
// Levels — tableau de configuration des niveaux
// -----------------------------------------------------------------------------
// Une ligne par niveau, lisible et réglable sans toucher au code du jeu.
// La graine fixe la carte : un niveau est toujours le même.
//
//   camels      nombre de chameaux au départ
//   time        chrono (s)
//   mapW, mapH  taille du monde (px)
//   walls       murs de rochers à franchir (chacun a 1 ou 2 passages)
//   clusters    massifs de rochers isolés
//   breakDist   distance de rupture du lien (px) : grande = tolérante
//   assistGuide 0..1 : à quel point le guide ralentit pour attendre la file
//               (1 = il attend complètement, 0 = jamais : au joueur de doser)
//   guideSpeedRatio  vitesse du guide / vitesse des chameaux
//               (< 1 : la file suit sans peine ; > 1 : le guide peut la distancer)
//   autoReturn  s au bout desquelles un chameau perdu revient seul vers le
//               dernier point de piste qu'il a vu (−1 : jamais, il faut crier)
//   unlockStars étoiles totales requises pour débloquer le niveau (étape C)
//
// Prévu pour la suite (niveaux 6 et plus) : un champ `hazards`, par exemple
//   hazards: { thirst: …, oases: …, raiders: …, storm: … }
// que le jeu ignorera tant qu'il n'est pas géré.
// =============================================================================

class Levels {
  static LIST = [
    { id: 1, name: 'Les premières dunes', seed: 1101, camels: 6, time: 90,
      mapW: 2800, mapH: 2000, walls: 3, clusters: 35, breakDist: 200,
      assistGuide: 1.00, guideSpeedRatio: 0.94, autoReturn: 6, unlockStars: 0 },
    { id: 2, name: 'La piste des puits', seed: 2202, camels: 8, time: 100,
      mapW: 3200, mapH: 2200, walls: 4, clusters: 50, breakDist: 180,
      assistGuide: 0.75, guideSpeedRatio: 0.98, autoReturn: 10, unlockStars: 2 },
    { id: 3, name: 'Le col des rochers', seed: 3303, camels: 10, time: 110,
      mapW: 3600, mapH: 2400, walls: 4, clusters: 65, breakDist: 170,
      assistGuide: 0.50, guideSpeedRatio: 1.02, autoReturn: 15, unlockStars: 4 },
    { id: 4, name: 'Le grand erg', seed: 4404, camels: 12, time: 120,
      mapW: 4000, mapH: 2500, walls: 5, clusters: 80, breakDist: 160,
      assistGuide: 0.25, guideSpeedRatio: 1.06, autoReturn: 25, unlockStars: 7 },
    { id: 5, name: 'La route des caravaniers', seed: 5505, camels: 14, time: 130,
      mapW: 4400, mapH: 2600, walls: 5, clusters: 95, breakDist: 150,
      assistGuide: 0.00, guideSpeedRatio: 1.10, autoReturn: -1, unlockStars: 10 },
  ];

  static get count() {
    return Levels.LIST.length;
  }

  static get(i) {
    return Levels.LIST[i];
  }
}
