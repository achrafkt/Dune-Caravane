# Dune Caravan

Un jeu où on guide une caravane de chameaux à travers le désert, d'une ville à l'autre, sans les perdre en route. Fait en p5.js pour le cours de Steering Behaviors.

🎮 Jouer : https://achrafkt.github.io/Dune-Caravane/
🎬 Vidéo (1 min) : https://youtu.be/uXXeHAD98rs

![Le jeu](traces/version-final.png)

## Ce qu'il faut regarder en premier

Si vous n'avez que quelques minutes : lancez le niveau 1, faites un sprint avec Maj pour casser la file, puis cliquez pour faire le cri et regardez les chameaux revenir. Ensuite appuyez sur D (mode debug), ça montre tout ce qui se passe derrière. Et si vous avez encore du temps, allez au niveau 4 pour voir les pillards (dans l'écran des niveaux, D débloque tout).

## L'idée

Au début je voulais faire un jeu de chien de berger, mais j'ai vu qu'un collègue avait déjà fait ça, donc j'ai cherché autre chose. J'ai choisi la caravane parce que c'est un groupe qui se déplace d'une façon différente d'un troupeau : les chameaux sont en file, chacun suit celui de devant. Dans l'article de Reynolds il y a le leader following et le path following, et je voulais un jeu où ces comportements sont vraiment la mécanique principale et pas juste de la décoration.

Le principe : on contrôle le guide avec la souris, les chameaux le suivent. Si on va trop vite ou qu'on fait des demi-tours brusques, la file casse et des chameaux se perdent. On peut les rappeler avec un cri (clic), mais il a un temps de recharge. Le but est d'arriver à la ville B avec le plus de chameaux possible avant la fin du chrono. Il y a 5 niveaux, et aux niveaux 4 et 5 il y a des pillards qui essaient de voler des chameaux.

Contrôles : souris = guider, clic = cri, Maj = sprint, D = debug, P = pause, M = son, R = recommencer, H = panneau de réglages.

## Les comportements que j'ai utilisés

Le guide va vers la souris avec arrive (il freine en approchant) et évite les rochers avec avoid.

Les chameaux en file suivent le chemin exact par lequel le guide est passé (une sorte de fil d'Ariane, c'est du path following), avec arrive pour se placer et separate pour ne pas se rentrer dedans. Au début ils visaient juste un point derrière le chameau de devant, mais dans les virages ils coupaient à travers les rochers, donc on est passé au chemin.

Les chameaux perdus errent avec wander, mais ils restent groupés entre eux avec cohesion et align (un petit troupeau). Quand on fait le cri, ils cherchent un point du chemin qu'ils peuvent voir (test de ligne de vue contre les rochers), vont vers ce point avec seek, puis suivent le chemin jusqu'à la queue de la file.

Les pillards font wander autour de leur camp, puis quand une caravane passe ils font pursue sur le chameau le plus facile (un perdu, ou sinon le dernier de la file). Pursue anticipe où le chameau va être, et en mode debug on voit ce point. Quand ils volent un chameau, le chameau est attaché et suit le pillard (leader following) jusqu'au camp. Si le guide s'approche ou crie, le pillard fait evade.

Même la caméra est un Vehicle qui suit le guide avec arrive, pour respecter la règle que tout ce qui bouge se déplace avec des forces.

## Ce qui a été le plus difficile

Le plus gros problème c'était la file qui cassait tout le temps. Dans la première version, même en avançant normalement, tous les chameaux finissaient perdus (voir la capture v0.1). On a compris que le guide allait plus vite que les chameaux (3.5 contre 3.2) et que les demi-tours les faisaient décrocher. On a donc ralenti le guide et ajouté une assistance : le guide ralentit tout seul quand un chameau prend du retard.

Mais là il y a eu un nouveau problème : la file ne cassait plus jamais, donc le jeu n'avait plus aucune tension et le cri servait à rien. Donc j'ai décidé de rendre l'assistance réglable selon le niveau : au niveau 1 le guide attend complètement sa file, et au niveau 5 il n'attend plus du tout et va même plus vite que les chameaux. J'ai aussi ajouté le sprint pour donner un choix au joueur : aller plus vite mais risquer de perdre des chameaux. Avec un joueur qui bouge n'importe comment, on passe de 0 ruptures au niveau 1 à 14 au niveau 5.

Autre problème : les chameaux perdus derrière un mur restaient collés contre le mur au lieu de faire le tour. La solution a été la ligne de vue : ils visent seulement un point du chemin qu'ils voient vraiment. Ça a fait passer les retours réussis de 23/27 à 26/27 dans le cas le plus dur.

Les chameaux perdus s'éparpillaient aussi dans toute la carte (534 px entre eux en moyenne). Avec cohesion et align entre perdus, ils restent groupés (56 px), c'est plus réaliste et plus facile à récupérer.

Le réglage du cri a pris du temps aussi. À 800 px, les pillards volaient toujours en queue de file parce que c'était hors de portée. À 1000 px, c'était trop facile, un seul clic réglait tout. J'ai fini à 650 px, et au niveau 5 on perd 1 à 3 chameaux, ce qui me paraît juste.

Pour tester, on a d'abord fait des simulations dans Node, mais les cartes générées n'étaient pas les mêmes que dans le navigateur, donc les résultats étaient faux (le niveau 2 passait en simulation mais pas dans Chrome). On a fini par tester directement dans Chrome avec un pilote automatique qui joue tout seul. Il gagne les 5 niveaux, et c'est lui qui tourne en démo derrière l'écran titre.

[Ajoute ici ce qui t'a pris le plus de temps à TOI personnellement]

## Les versions intermédiaires

| v0.1 | v0.5 | v0.6 |
|---|---|---|
| ![](traces/v0.1-file.png) | ![](traces/v0.5-niveaux.png) | ![](traces/v0.6-pillards.png) |

v0.1 : juste le guide et les chameaux sur du sable uni, la file cassait tout le temps.
v0.5 : la carte avec les niveaux, canyons, sable mou, dunes et culs-de-sac.
v0.6 : les pillards.

Le mode debug et un pillard en chasse dans la version finale :

![Debug](traces/version-final-debug.png)
![Chasse](traces/version-final-chasse.png)

Chaque étape a un tag git (v0.1-file, v0.5-niveaux, v0.6-pillards, v1.0) si vous voulez tester les anciennes versions.

## Ce dont je suis le plus fier

Je suis surtout fier de la façon dont j'ai géré la difficulté du jeu. À un moment, on a corrigé le problème de la file qui cassait, et techniquement tout marchait parfaitement : les chameaux ne se perdaient plus jamais. Mais en jouant je me suis rendu compte que le jeu était devenu ennuyeux, il n'y avait plus aucun risque et le cri ne servait plus à rien. Au lieu de garder la correction ou de revenir en arrière, j'ai décidé de la rendre réglable par niveau : au début le guide aide le joueur, et plus on avance moins il aide. J'ai compris à ce moment-là qu'un jeu qui marche bien techniquement n'est pas forcément un bon jeu.

Je suis aussi content de voir les chameaux réagir tout seuls, par exemple quand les perdus restent groupés et retrouvent le chemin derrière un mur. Rien n'est scripté, ce sont juste des forces, mais ça donne vraiment l'impression qu'ils sont intelligents.

## Assistants IA utilisés

- Claude Code dans VS Code (modèle Claude Opus 5.5) 


## Lancer en local

python -m http.server 8000 à la racine du projet, puis ouvrir http://localhost:8000
