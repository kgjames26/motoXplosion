# MotoXplosion

PWA de **motocross** en 2,5D (scène 3D WebGL vue de côté), jouable sur smartphone **en mode paysage uniquement** : une balade
contemplative dans de grands paysages peints, un vrai défi de pilotage grâce à une physique de moto exigeante, quatre modes de jeu,
sept motos à gagner au garage.

## Écran de lancement et accueil

- **Écran de lancement** : l'affiche du jeu (`public/res/splash.webp`, tirée de l'image fournie, bouton et engrenage peints effacés) apparaît en fondu depuis le noir avec un lent zoom ; le pilote et sa moto vibrent avec le moteur, de la poussière jaillit de la roue arrière et un reflet balaie le logo. Sur tous les formats d'écran l'image est montrée en entier, une copie floue remplit les côtés (ou le haut et le bas). Boutons **JOUER** (néon orange et turquoise, comme sur l'affiche) et options.
- **Plein écran** : le jeu passe en plein écran dès le premier toucher sur l'écran de lancement (les navigateurs l'interdisent sans un toucher) et à chaque départ de partie. Un bouton sur l'accueil (en haut à droite, à côté des options) et une ligne **Plein écran** dans les paramètres (aussi depuis la pause) permettent de l'activer ou de le quitter. Hors plein écran, l'interface garde une petite marge sur les bords pour éviter les boutons coupés. (Sur iPhone, Safari ne permet pas le plein écran d'une page : le bouton est alors masqué ; installer le jeu sur l'écran d'accueil donne un affichage sans barre.)
- En revenant d'une partie au menu, l'affiche réapparaît **1,5 s** sans boutons, avec un fondu au noir à l'entrée et à la sortie.
- **Accueil** : à gauche, trois boutons néon empilés — **MODE**, **MONDE** (avec leur icône) et, un peu plus bas, **Garage** (icône de garage avec clé). Un toucher sur Mode ou Monde ouvre le choix en cartes ; en bas à droite le gros bouton **JOUER** ; au centre la phrase du mode et, en cruising, les boutons de difficulté/météo. Le pseudo s'affiche à côté du porte-monnaie.

## Icône du jeu

- Quand on installe le jeu (écran d'accueil du téléphone), l'icône reprend le pilote orange et blanc de l'affiche, détouré, en plein saut devant un grand **X** orange et turquoise (celui du logo), sur un coucher de soleil avec des rayons, des montagnes et une piste en terre. Une version « maskable » (pilote un peu plus petit) remplit les icônes rondes d'Android sans rien couper ; icône Apple 180 px et favicon 48 px. Sources en 1024 px dans `art/source/icon-1024.png` et `icon-maskable-1024.png`.

## Progression et déblocages (v2.60)

- **Mondes** : au départ, seules les **Alpes** sont ouvertes. Chaque monde suivant (Grande Forêt → Canyon → Désert → San Francisco) s'ouvre quand on a **terminé 8 circuits** (trial, enduro et course comptent ensemble, quelle que soit la météo) dans le monde précédent. Sur l'accueil, un monde fermé est grisé avec un cadenas et sa progression (« 🔒 5/8 ») ; un toucher explique ce qu'il reste à faire.
- **Circuit de cross 3D** (style MXGP) : celui de chaque monde s'ouvre après **3 circuits terminés** dans ce monde.
- **Circuits** : comme avant, terminer un circuit ouvre le suivant, et sur chaque circuit Facile ouvre Moyen, puis Moyen ouvre Difficile.
- **Motos, pièces, pneus, tenues** : à acheter au garage avec les pièces gagnées (le cruising rapporte le plus).
- Le **cruising** (qui traverse tous les mondes) et le **multijoueur** restent ouverts à tous.
- L'écran de fin annonce les nouveaux mondes et circuits de cross débloqués.
- **Mode développeur** (Paramètres, en bas) : mot de passe `Ludogo` (majuscules indifférentes). Il ouvre tous les mondes, circuits, météos et circuits de cross, donne toutes les motos, tenues, pneus et le régulateur, et 999 999 pièces. La partie d'avant est mise de côté : **Désactiver** la remet telle quelle.

## Album d'autocollants (v2.82, 96 autocollants v2.83)
- **96 autocollants « L'épopée du motocross »** choisis parmi les 140 des **7 affiches** (`art/source/stickers-vol1..7.jpg`) : doublons, marques visibles (kit déco, tapis de stand, camelbak), la chute et le champagne écartés. La liste, l'ordre, les noms et les petites phrases sont dans `src/stickers.json` ; `tools/build_stickers.py` découpe chaque image en pleine résolution (`public/res/stickers/NN.webp`, pour l'agrandissement) et en vignette carrée de 220 px (`tNN.webp`).
- **Un autocollant toutes les 5 médailles de bronze** : niveaux 5, 10, 15, 20, 25 et 30 de chaque mode (Trial, Enduro, Course) dans chacun des 5 mondes = 90, plus 6 en Fuite = 96 = **4 doubles pages de 24**. Chaque ligne de 6 a son thème (équipement, protections, commandes, terrain, figures, transmission, moteur, atelier, équipe, grand jour…), la toute dernière en Course à San Francisco est **La victoire**, la dernière de Fuite **Le coucher de soleil**. L'Envol ne donne plus d'autocollant. Rien n'est ajouté à la sauvegarde.
- **Choix des épreuves** : la grille fait 6 lignes de **5 niveaux suivis de l'autocollant** qu'ils rapportent, grisé (avec un 🎁) tant qu'il n'est pas gagné, en couleurs avec un liseré doré qui pulse une fois gagné. Toucher un autocollant gagné l'agrandit ; un autocollant grisé dit quel niveau finir.
- **L'album est un livre** : couverture en cuir, pages crème, reliure au milieu, 12 emplacements par page (4 × 3) avec le titre des lignes (« Alpes · Trial / Alpes · Enduro »). Les autocollants collés sont blancs et un peu de travers ; les manquants sont des cases en pointillés avec l'image en filigrane et le niveau à faire (les toucher mène à ce niveau). On tourne les pages avec les flèches ou **au doigt** : la feuille suit le doigt, avec son ombre, et finit de tourner (ou retombe) au lâcher.
- **Agrandissement** : toucher un autocollant gagné (album ou choix des épreuves) l'affiche aussi grand que sa résolution le permet (au plus 1,35× ses pixels), toujours avec une marge autour ; le toucher le **retourne** (nom, volume, description, niveau où on le gagne), le toucher encore le remet à l'endroit, toucher à côté ou ✕ ferme.
- **Au moment du gain** : un cadeau en 3D remplit l'écran. Chaque tapotement le fait tourner plus vite (il ralentit tout seul) ; après environ 3 tours et demi il s'ouvre : le couvercle s'envole, l'autocollant jaillit devant des rayons dorés, avec un feu d'artifice et une petite fanfare. Plusieurs autocollants gagnés d'un coup s'ouvrent l'un après l'autre.

## Multijoueur (2 à 4 pilotes, gratuit)

- Dans le choix du mode, la carte **Multijoueur** ouvre l'écran des salons : **Créer un salon** (un code de 5 lettres s'affiche) ou **Rejoindre** avec ce code (on peut aussi ouvrir le jeu avec `?salon=CODE`).
- **Pair à pair** (WebRTC via PeerJS) : le serveur public gratuit de PeerJS ne sert qu'à se présenter, ensuite tout passe directement entre les navigateurs. Pas de serveur à payer, quel que soit le nombre de joueurs (chaque salon ne dépend que de ses 4 navigateurs). Le créateur du salon est **l'hôte** : il tient le salon et le championnat et relaie les positions de chacun (~12 fois par seconde).
- **Salon** : liste des pilotes (couleur, moto, statut, couronne de l'hôte, victoires et points), et le panneau **« Programme la manche 1 / N »** de l'hôte : il choisit d'abord le **nombre de manches** (1 à 8), puis le mode, le monde, le circuit et la météo de la première manche.
- **Une seule moto en multijoueur** : l'**Arena 300 R**, créée pour ce mode (cross 4 temps de performance moyenne, blanc nacré, violet et touches dorées : jantes or, fourche dorée, plaque turquoise). Tout le monde roule avec elle, donc à armes égales ; chacun garde **la tenue achetée en solo**.
- **Rejoindre à tout moment** : pendant une épreuve, un nouveau pilote entre directement s'il arrive dans les 8 premières secondes, sinon il regarde le classement en direct depuis le salon et court à l'épreuve suivante.
- **Modes proposés en multijoueur** : trial, enduro et course (pas de cruising).
- **Pendant l'épreuve**, tout le monde roule sur la même piste (même circuit, même graine) et voit les autres pilotes (avec leur nom). Panneau en direct à droite : en course et en enduro les **positions et écarts** (en secondes) ; en trial la **zone, les chutes et le chrono** de chacun ; en cruising la distance. Pas d'IA en multijoueur.
- **Fin d'épreuve** : en course et enduro, les autres ont 45 s / 60 s après le premier arrivé ; en **trial tout le monde attend que tous aient fini** (écran d'attente avec les performances de chacun ; l'hôte peut clore l'étape) ; en cruising (balade libre, sans chrono) l'hôte termine l'étape quand il veut.
- **Récapitulatif obligatoire après chaque épreuve** : classement de l'épreuve (temps, chutes, points 10 / 6 / 4 / 2, trophée au vainqueur) et classement général (victoires puis points). Des flèches ▲▼ montrent qui gagne ou perd des places au fil du championnat. Sur ce même écran, l'hôte **programme la manche suivante** (mode, monde, circuit, météo), une manche à la fois. Après la dernière manche : **animation de victoire** avec une **coupe d'or, d'argent ou de bronze** (ou une coupe en bois au-delà) selon la place finale de chacun, confettis et podium, puis le classement final ; l'hôte peut lancer un nouveau championnat.
- Pour tester en local : `node` + le paquet `peer` en dépendance de dev (serveur de signalisation local), puis ouvrir le jeu avec `?peer=127.0.0.1:9000`.

## Modes de jeu

| Mode | Règles | Gains |
| --- | --- | --- |
| **Cruising** | balade infinie et libre, **le mode qui rapporte le plus** (c'est ici qu'on débloque tout) : plus d'essence ni d'eau à gérer (le bonus de longue balade fait tout l'intérêt). Dans la pause, **J'ARRÊTE** termine la balade et affiche le résumé (distance, bonus, gains) ; **Accueil** enregistre aussi les gains, sans résumé. Tous les **1 000 m**, le fond passe en **fondu lent (5 s)** à un autre panorama tiré au hasard parmi les 12 du monde. Tracé **+5 %** plus relevé qu'avant. **Météo automatique** : on ne la choisit pas, elle démarre au hasard et change tous les **2 000 m** dans un ordre libre, mais avec des transitions logiques (il pleut d'abord, puis le sol devient humide ; la neige tombe, puis couvre le sol peu à peu ; elle fond en laissant le sol mouillé avant le soleil ou la pluie). L'adhérence suit l'état du sol et les pneus achetés se montent tout seuls. **Jamais de neige dans le Désert** (surtout du soleil, une averse de temps en temps). **Régulateur de vitesse** (si acheté) : bouton « CRUISE » au-dessus du frein (ou touche C) | distance × **bonus de longue balade** + pièces ramassées + sauts |
| **Trial** | **30 circuits par monde** de **gros obstacles** (pneus de chantier empilés, blocs béton, rochers, épaves, troncs géants, conteneurs, tourets, murs de palettes, pyramides de fûts, meules de foin…), de 4 à 10 zones. Le but : **arriver au bout le plus vite possible**, chaque **chute ajoute 15 secondes** et fait reprendre la zone | prime de fin de circuit + médailles |
| **Enduro** | **30 circuits par monde** avec une **ligne d'arrivée** (1,3 à 2,8 km) : **grosses collines** à monter et à descendre sans tomber (6 à 20 m, types mélangés, souvent un passage plus raide dès les premiers circuits, bosses sur les pentes), racines, troncs, gués ; chrono (plus d'essence ni d'eau) | prime de fin de circuit + médailles |
| **Course** | **30 circuits par monde** contre **7 pilotes**, chacun jouable en **Facile, Moyen ou Difficile**. Tracés **35 % plus relevés** qu'en cruising (sauts, doubles, berms, whoops), départ arrêté (3-2-1-GO), classement en direct | prix selon la place × circuit × difficulté + médailles |

### v2.102 — images par seconde, un seul gameplay
- **Images par seconde** dans les Paramètres : Auto (par défaut : 60, ou 30 sur un appareil moins puissant), 60 ou 30. Auto passe à 30 d'emblée sur un petit appareil (4 cœurs et 3 Go ou moins), ou après 12 s de course sous ~42 images/s ; c'est retenu sur l'appareil. La résolution automatique (`renderer.adapt`) se règle sur la limite choisie.
- **Ancien gameplay retiré** (et son réglage) : le circuit 3D n'a plus que le gameplay pneus/appui/contre-braquage. Le modèle cinématique ne sert plus que quand le jeu conduit la moto à la place du joueur (`mxGuided`).

### v2.98 — protection de la version web
- Protection de la version web (comme Mecha Shark) : ouvert depuis un site, le jeu affiche « Disponible sur Google Play » avec le lien vers sa fiche ; débloqué pour de bon par le lancement depuis l'appli (android-app://paquet), l'adresse ?source=twa ou le code développeur « ludogo » (appui long sur l'icône) ; toujours libre en local ; script en tête de `index.html`.

### v2.93 — le fantôme de ton meilleur passage
- En **Enduro** (chaque circuit, chaque monde, chaque difficulté) et en **contre-la-montre du circuit motocross** (chaque circuit), en solo : ton meilleur passage est enregistré (10 poses par seconde) et rejoué par une **moto transparente bleutée** étiquetée « 👻 Fantôme » avec son temps. Il ne touche rien et ne gêne rien : il montre seulement où tu étais, à la même seconde du chrono, lors de ton meilleur passage. Battu à l'arrivée → « FANTÔME BATTU ! » et ton nouveau passage devient le fantôme.
- Code : `src/ghost.ts` (enregistrement, lecture interpolée, stockage compact dans le téléphone, 40 fantômes au plus, les circuits joués il y a le plus longtemps partent en premier), branché dans `Game.setupGhost` / `stepGhost` / `saveGhost` ; rendu transparent dans `glRenderer.ts` (`ghostLook`). Jamais en multijoueur ni en course.

### v2.62 — cruising sans piège
- Le **saut à fenêtre de vitesse** (tremplin, trou, longue réception raide puis petit creux en bas) est retiré du cruising : trop piégeux pour une balade. Le cruising reprend exactement le tracé de l'enduro (grosses collines, sections techniques, montées et descentes, gués, tables, doubles, gaps) et garde ses grands sauts doux couverts de pièces.

### v2.61 — aide au pilotage discrète sur le circuit 3D
- En solo sur le circuit de cross 3D (time attack et course), une aide très légère accompagne le joystick : elle ajoute environ un quart de l'inclinaison que demande le virage, et au bord de la piste, quand la moto s'en va vers l'extérieur, elle la ramène un peu vers le milieu. Elle s'efface quand on braque fort (le joueur a toujours le dernier mot), ne fait rien en ligne droite au milieu de la piste ni en l'air, et marche avec les deux gameplays (nouveau et ancien). Pas d'aide en multijoueur.

### v2.58 — atterrissages plus vivants (balade, trial, enduro)
- À l'atterrissage, la gerbe sous les roues suit maintenant le sol et la météo : **poudre blanche** sur la neige, **éclaboussures** dans l'eau, moins de poussière sur sol mouillé.
- Un atterrissage franc projette en plus quelques **mottes** (terre, boue ou neige) de chaque côté des roues ; un simple contact ne soulève que de la poussière. Coût négligeable (quelques particules, plafond du système inchangé).

### v2.57 — décor du circuit 3D nettement plus riche
Tout est dans `src/mx/scenery.ts` ; chaque élément est isolé (s'il échoue, le circuit se charge quand même).
- **Ciel** : un dôme prolonge le panorama peint (plus de bande de couleur unie au-dessus), avec le **soleil et son halo** là d'où vient la lumière ; le haut du panorama se fond dans le ciel.
- **Relief au loin** : le sol n'est plus une plaque plate. Il reste plat près de la piste puis ondule en **collines** (forêt 10 m, Alpes 16 m, canyon 9 m, désert 7 m, ville : plat) qui cachent le pied du panorama ; de grandes taches claires et sombres cassent l'effet de carrelage de la texture. Arbres et décors lointains sont posés sur ce relief.
- **Touffes d'herbe en 3D** le long de la piste (dégagement et derrière le talus), qui **bougent au vent** ; herbe sèche et clairsemée au canyon et au désert, aucune en ville. Leur nombre suit le réglage de qualité.
- **Ombre douce au pied de chaque arbre**, étirée à l'opposé du soleil et inclinée avec la pente.
- **Terre en relief** : mottes et cailloux accrochent la lumière (normal map tirée de la texture de terre).
- **Drapeaux-plumes** qui flottent des deux côtés de la ligne droite de départ.
- **Qualité basse** (sans ombres portées) : une ombre douce sous chaque moto, couchée sur la pente.

### v2.27 — les sauts sont les vraies pièces du kit, décor simplifié
- **Les bosses du circuit sont désormais les pièces du kit lui-même** (`tools/build_mx_kit.py` mesure chaque module — longueur, largeur, hauteur, profil de roulage le long de son grand axe — dans `src/mx/kitData.ts`). Le tracé (`src/mx/track.ts`) choisit parmi les modules de terre pure et pose **la vraie pièce 3D** à chaque saut ; la physique roule sur le **profil mesuré de cette pièce précise**, redimensionné exactement comme elle est affichée. Fini le profil générique : ce qu'on voit est ce sur quoi on roule.
- **Décor épuré comme demandé** : autour du circuit, plus de modules du kit géants éparpillés au hasard — juste une texture de terre simple (celle du reste du jeu), les **arbres 2D de la Grande Forêt** déjà dessinés (sprites plantés en bordure, plus denses en s'éloignant de la piste), et un **panorama forestier déjà peint** au loin en cylindre à 360°.
- Vérifié au bot : time attack, figures et course tournent sans chute sur les sauts reconstruits.

### v2.26 — Circuit de cross en 3D
- **Un monde à part, en vraie 3D** : une boucle de 928 m façon MXGP (ligne droite de départ, deux épingles, des esses, une grande courbe, tables, doubles, whoops, bosses en série), vue par une **caméra à la troisième personne** qui suit la moto en douceur (elle ne prend pas les chocs, suit les sauts mollement) et regarde très légèrement vers le virage suivant. Poussière soulevée par la roue arrière, plus dense à l'accélération et en glisse.
- **Kit de décor** : `public/low-poly_dirt_park_modular_kit.glb` (« Low-Poly Dirt Park Modular Kit », FlunkedPunk, licence Sketchfab Standard). Le fichier est une planche de pièces fusionnées par matière ; `src/mx/scene.ts` la redécoupe en modules au chargement (composantes connexes, puis regroupement des pièces qui se touchent) et pose **tous les modules** autour du tracé (virages relevés, quarter-pipes, tremplins, pyramides, rails, bunkers béton, buttes) ; ses textures de terre et d'herbe habillent la piste et le sol. La piste elle-même est générée (`src/mx/track.ts`) pour coller exactement à la physique.
- **Commandes** : sur ce monde, la barre de balance devient un **joystick à gauche** — haut / bas = poids vers l'avant / l'arrière, gauche / droite = on se penche et la moto tourne (clavier : flèches). Gaz et frein inchangés.
- **Physique des virages** (`Game.mxStep`) : toute la physique existante est gardée le long de la piste (moteur, suspensions, sauts, tangage) ; s'y ajoute le latéral : la moto penchée tourne à **g·tan(inclinaison) / vitesse** (même angle = virage serré à basse vitesse, large à haute vitesse), l'adhérence latérale est limitée (au-delà, la moto élargit en glissant et perd de la vitesse), les virages relevés tiennent un peu mieux, rester penché coûte un peu de motricité (il faut redresser pour relancer), sortir de la trajectoire fait perdre de la distance, l'herbe freine et la clôture renvoie.
- **En cruising** : le circuit a une **entrée et une sortie** obligatoires (voie d'entrée de 70 m, un tour plus la ligne droite, voie de sortie). À l'entrée et à la sortie, la caméra pivote de la vue de côté à la vue arrière (et inversement) avec un fondu, les commandes passent de la barre au joystick au même moment, et la moto **se pilote seule** pendant la bascule.
- **Trois épreuves** quand on choisit « Circuit de cross » au menu : **Time attack** (un tour, départ arrêté ; or sous 1:02, argent sous 1:10, bronze sous 1:25), **Figures** (un demi-tour : chaque salto posé compte, doubles et triples comptent 2 et 3, un salto raté en enlève 2 ; or 6, argent 4, bronze 2) et **Course** (2 tours contre 7 pilotes de niveaux variés qui freinent avant les virages selon leur niveau, prennent la corde et se penchent).

### v2.25 — cruising à travers tous les mondes, circuit de cross, nouveau menu
- **Cruising** : on ne choisit plus le monde. Le voyage traverse **tous les mondes au hasard** : un nouveau sous-monde (environnement du monde en cours) tous les **1 000 m**, un nouveau monde tous les **2 000 m**, avec un passage **progressif sur 1 000 m** (des parcelles du monde suivant, de plus en plus denses ; sol, décor et panorama suivent). Le terrain est bâti comme les **premiers circuits d'enduro** (collines avec une portion raide, sections techniques, gros sauts) et ses grands sauts doux à pièces (les sauts à fenêtre de vitesse ont été retirés en v2.62). **Gains +20 %** (pièces et sauts ×3,6, distance ×4,32). Un seul record, tous mondes confondus.
- **Nouveau monde : Circuit de cross** — un terrain de motocross outdoor : tables, doubles, whoops, bosses en série, appuis, très peu de plat, la vitesse y est difficile à tenir. Les **pièces sont en l'air**, sur la trajectoire idéale de chaque saut. Jouable en trial, enduro et course (30 circuits chacun). En cruising il surgit **d'un coup** pour **1 000 m**, puis on repart tout aussi net dans le monde suivant.
- **Menu principal** refait : les **modes en une rangée de cartes** en bas à gauche (Cruising, Trial, Enduro, Course, Multijoueur, avec l'avancement), les **mondes en pastilles** juste au-dessus pour les modes à circuits (« Tous les mondes, au hasard » en cruising), description et record à droite au-dessus de **JOUER** ; un seul toucher pour tout choisir. **Garage** plus bas à gauche. Les descriptions des modes ne citent plus le nombre de circuits.
- **Écran de lancement** : toucher **n'importe où** sur l'affiche vaut JOUER.
- **Mon parcours** : toucher les pièces du menu ouvre les statistiques — temps de jeu, pièces récoltées au total, kilomètres, record de cruising, et **ce qu'il reste à accomplir** (circuits finis et médailles d'or par mode et par monde, motos, tenues, pièces, équipement) en barres de progression.
- **Minuteur parents** (Paramètres) : 15 min à 1 h 30. Une petite pastille « lune » discrète affiche les minutes restantes (elle pulse les 2 dernières minutes). À la fin, le joueur peut **finir son niveau en cours**, puis l'écran **« Le pilote dort maintenant »** bloque les nouvelles parties. Une fois lancé, le minuteur ne se change plus qu'en **gardant appuyé 3 s** le bouton de remise à zéro.
- **Commandes** : il ne reste que **Droitier** ou **Gaucher**.
- **Multijoueur** : un écran rappelle d'abord que tous les joueurs doivent être sur le **même Wi-Fi privé** (ou le partage de connexion Wi-Fi d'un même appareil) ; **OK** ouvre ensuite le menu créer / rejoindre.
- **Enduro** : plus d'essence ni d'eau (jauges et bidons supprimés).

### v2.23 — motard, motos et tenues en haute qualité
- **Colonne vertébrale** : le squelette du motard a maintenant **5 vertèbres dans le torse et 2 cervicales**. Le dos ne bascule plus comme une planche : l'inclinaison se répartit le long des vertèbres et le dos s'arrondit quand les suspensions se tassent, sur les réceptions et en position d'attaque, puis se redresse en l'air (`src/gl/rider3d.ts`). Une petite bosse par vertèbre se devine sous le maillot, avec une ceinture lombaire.
- **Motard** (géométrie environ 3 × plus dense) : membres galbés, gants avec quatre doigts et pouce autour de la poignée, coques de genoux et de coudes nervurées, bottes à quatre boucles, plaque de tibia, semelle crantée et embout, pare-pierres avec nervures, épaulières, minerve, casque de cross complet (calotte, mentonnière, aérations, visière à arête, spoiler, masque à écran miroir bombé, sangle).
- **Tenues** (`src/gl/gear.ts`) : textures deux fois plus fines (maillot 1024 × 512), cinq coupes de graphismes selon la tenue (flèches, chevrons, bicolore dentelé, barres de vitesse, bandes), panneaux latéraux en maille aérée, empiècement d'épaules, passepoils, col, ourlet, coutures, nom et gros numéro ombrés dans le dos, logo, petit numéro et sponsors devant ; manches (bande, logo, soufflet de coude, poignet) et pantalon (bande latérale avec la marque, logo de cuisse, genou extensible côtelé, renfort intérieur) ont leur propre texture ; relief de tissu tissé ; casque décoré (bandes, flammes latérales, numéro) et verni.
- **Motos** : roues refaites (carcasse fine, crampons en trois rangées, jante à profil, **36 vrais rayons** avec écrous, moyeu à flasques, **disques de frein ajourés** à bord ondulé, **couronne dentée**), chaîne à deux brins avec guide, étriers avant et arrière, durite, protège-fourche, leviers et commodos, câbles, mousse de guidon, repose-pieds crantés, pédale de frein, sélecteur, kick, ailettes de cylindre, couvre-culasse, bougie, vis de carter, carburateur, pignon de sortie, **radiateurs** à ailettes avec durites ; plastiques **vernis** avec **kit déco imprimé** (flèches aux couleurs de la moto, nom du modèle), selle striée ; tubes et carénages lissés.
- **Performances** : les pièces fixes sont fusionnées par matière (une moto = bien moins d'appels de dessin) et les adversaires utilisent une version allégée (géométrie deux fois moins dense, sans les petites pièces). En course à 8 : 985 appels de dessin et 277 000 triangles (au lieu de 2 450 et 600 000 sans ces optimisations).

### v2.22
- **Météo du cruising** : à chaque tronçon de 2 000 m (et au départ), **10 % de neige** (jamais dans le Désert), **25 % de pluie**, le reste au **sec** ; transitions toujours logiques.
- **Moins de chutes de trop haut** en cruising : réception 10 % plus tolérante et fenêtres de vitesse des sauts 10 % plus larges.
- **Multijoueur réparé** : relais **TURN** gratuits de PeerJS ajoutés (sans eux, deux téléphones sur réseau mobile ou derrière une box stricte ne se connectent jamais) ; l'hôte **se reconnecte tout seul** au serveur de mise en relation quand il revient sur le jeu (aller envoyer le code par message suffisait à faire disparaître le salon) et garde l'écran allumé ; l'ami fait jusqu'à **6 tentatives** (« Recherche du salon… essai n/6 ») ; bouton **PARTAGER LE LIEN** (lien `?salon=CODE`) pour l'hôte ; plus de pilote compté deux fois après une nouvelle tentative.

### v2.21 — cruising à piloter, relief du parcours
- **Cruising** : plus question de rester à fond. Des **sauts à fenêtre de vitesse** (tremplin, trou, réception en pente de longueur limitée, puis un replat bien plus bas) ne se passent qu'à la bonne vitesse : trop lent, on retombe dans le trou ; trop vite, on survole la réception et on s'écrase sur le replat. Chaque saut a sa propre fenêtre (de 38–62 à 62–86 km/h environ, plus étroite au fil des kilomètres), annoncée **130 m avant** par un panneau sous le compteur (« ⤴ 45–67 km/h », **vert** dans la fenêtre, **rouge** trop vite). En cruising, une réception trop violente (à plat de haut, ou très de travers) fait **chuter**. Un **régulateur** réglé une fois pour toutes ne suffit donc plus : il faut l'ajuster saut par saut. Bot : rester à fond = 0,7 à 2 chutes/km, régulateur figé à 70 km/h = 0,6 à 0,9 chute/km, pilote qui respecte les fenêtres = 0 à 0,3 chute/km.
- **Gains du cruising doublés** (pièces et sauts ×3, distance ×3,6).
- **Météo de départ** du cruising : sèche 70 % du temps.
- Le jeu s'ouvre **toujours sur Cruising, monde Alpes**.
- **Trial** : une chute coûte **25 s** de pénalité.
- **Enduro** : circuits **20 % plus durs** (collines plus hautes et plus raides, portions raides et sections techniques accentuées, sauts plus gros).
- **30 circuits** par monde et par mode (progression des motos attendues étalée sur les 30).
- **Mini-relief** au-dessus de la barre de progression : un trait sobre qui dessine tout le circuit (trial, enduro, course) ou le kilomètre en cours (cruising), pour voir ce qui arrive.

### Plus difficile (v2.18) — réglé pour un adulte
- **Trial** : obstacles nettement plus gros dès le début (rochers jusqu'à ~0,1 m sous ce que la moto attendue peut franchir), **45 gros modules** (caisses géantes, gros blocs béton, piles de pneus de tracteur, 1,05 à 1,8 m) ; les marches des structures montent jusqu'à ce que la moto franchit sur un module (table mesurée moto par moto et météo par météo, `MODULE_CLIMB`), sommets jusqu'à ~3 m ; parfois un **module géant** seul, à la limite de la moto. Temps cibles resserrés de 8 %.
- **Enduro** : plus aucun petit obstacle posé au sol. Collines plus hautes (9 à 25 m) et plus raides, **toujours une portion très raide** (50 à 70 %) dans la montée, et une nouvelle **section technique** : enchaînement de courtes pentes raides en montée et en descente, rocailleuses et bosselées, avec de petits paliers. Mélange avec de **gros sauts** (tables, doubles, gaps).
- **Course** : rivaux plus forts dès le circuit 1 (niveau moyen 3 en Facile, 4,5 en Moyen, 6 en Difficile, jusqu'à 10) et pistes plus relevées.
- La balance du pilote est **20 % moins puissante** qu'en v2.17 (plus fine à doser).
- **Réception parfaite** après un saut de plus de 1,5 s : petit bonus de 8 pièces (tous les modes sauf multijoueur).

### Difficultés et météo (tous les modes)
Chaque niveau se joue en **Facile, Moyen ou Difficile**, et chaque difficulté a sa **météo** :

| Difficulté | Météo | Effets |
| --- | --- | --- |
| Facile | ☀ Sec | conditions de base |
| Moyen | 🌧 Pluie | pluie qui tombe, bruit de pluie, ciel gris, sol sombre et mouillé, flaques de boue ; adhérence terre −12 %, herbe −20 %, rochers −12 %, bois −18 % (le sable se tasse : +5 %) |
| Difficile | ❄ Neige | flocons qui tombent, fin manteau neigeux sur tout le décor mais obstacles bien visibles, piste **à moitié déneigée** avec deux traces de roues boueuses qui montrent la voie ; glissant et boueux (terre −20 %, herbe −26 %, rochers −20 %, bois −24 %) |

- On débloque les difficultés une par une : sur chaque circuit, finir en Facile ouvre Moyen, finir en Moyen ouvre Difficile. Après un niveau terminé, l'écran de fin propose **REJOUER sous une autre météo** (celles déjà débloquées sur ce circuit).
- **Personne ne reste bloqué à cause de la météo** : par mauvais temps les tracés sont adoucis (obstacles de trial −10 % sous la pluie et −18 % dans la neige, collines d'enduro −5 % / −12 %, cruising et course un peu moins relevés), les zones de trial gardent une terre tassée, et la hauteur des rochers ne dépasse jamais ce que grimpe la moto attendue à ce circuit dans cette météo. Vérifié avec un pilote automatique sur les circuits durs, sous la pluie et la neige.
- Les gains sont multipliés par 1,25 en Moyen et 1,5 en Difficile ; les temps cibles sont un peu plus larges par mauvais temps. Records et médailles sont gardés par difficulté.

### Objectifs calés sur une moto qu'on peut se payer
Les temps à battre, la hauteur des rochers et la force des rivaux sont réglés pour la moto qu'un joueur est censé avoir pu acheter à ce stade (et non la moto de départ, sauf pour les tout premiers circuits) : Explorer pour les circuits 1-2, Sprint 3-6, puis Trailblazer (ou Ridge en trial) 7-11, Fury 12-16, Volt 17-21, Dakar 22-25. Il faut donc **cruiser** pour gagner l'argent des meilleures motos et de leurs améliorations.

### Modules de trial (v2.12)
- **200 modules** qui s'imbriquent comme dans un vrai parc de trial : caisses en bois, blocs béton, plateaux acier à bords jaunes et noirs, rampes montantes et descendantes, tourets, modules de pneus, de palettes, escaliers, pierres taillées, en hauteurs standard (0,3 / 0,45 / 0,6 / 0,9 m) pour s'emboîter.
- Le générateur les assemble en **structures** dès les premiers circuits : escaliers, pyramides, tour (un bloc posé sur une large base, avec un palier de chaque côté), table (rampe, plateau, rampe), doubles, touret entre deux caisses. Chaque marche fait au plus une hauteur de module (0,3 m au début, jusqu'à 0,5 m), les blocs voisins se chevauchent pour ne laisser aucun piège entre eux.
- **100 supports** (v2.14) : grands socles plats qui servent de base aux autres modules — socle bois, socle béton à bord jaune, châssis acier en treillis, base de palettes, socle en pierre taillée ; 0,3 / 0,45 / 0,6 / 0,9 / 1,2 m de haut et 3 / 4 / 5 / 6 m de large. Nouvelle structure **plateforme** : on monte sur le support marche par marche, on y trouve une caisse, deux blocs ou un second socle plus étroit, parfois un second support voisin plus haut ou plus bas (grande structure), puis on redescend marche par marche. Chaque marche reste franchissable (au moins 0,3 m permis, jamais plus que la marche du circuit), et les blocs s'enchaînent sans creux entre leurs chanfreins. Vérifié au bot sur les 375 circuits de trial (5 mondes × 25 × sec / pluie / neige).
- **Peu de temps morts** : liaisons courtes entre les zones, avec une petite structure de modules au passage ; seules de courtes respirations restent (élan avant un obstacle, portes de zone).

### Rochers et obstacles de trial
- Le trial est **plus technique** : chaque zone mélange rochers, **mobilier** crédible (pneus de tracteur, escaliers de traverses, buses béton, tourets, poutres IPN, palettes, cuves IBC, fûts couchés, séparateurs, palettes de briques, big bags, bottes de foin, abreuvoirs et charrettes, bancs, bacs, escaliers de bordures, madriers sur tréteaux) et **éléments naturels** (troncs couchés, souches déracinées, souches, dalles en escalier, paires de rochers, marches rocheuses, tas de rondins, talus à racines, éboulis, arbres morts, gués de pierres, troncs posés sur rochers), enchaînés en lignes : paires serrées, escaliers d'obstacles, obstacle posé sur une montée, obstacle suivi d'une marche descendante. Les objets hauts ont une rampe d'accès (planche, sacs ou terre) dessinée exactement sur la pente que suit la roue.
- On voit tout de suite que ce n'est pas du décor : chaque obstacle a un **halo clair** et une ombre de contact sur la piste, les zones sont sur une **terre tassée plus claire**, bordées d'une **rubalise rouge et blanche** sur piquets, avec des fanions de part et d'autre de chaque obstacle ; les abords de la piste sont dégagés en trial (moins de décor au premier plan).
- **Temps cibles** du trial resserrés (v2.9) : l'or demande une montée propre et rapide, un pilote prudent obtient l'argent.
- **Ressenti** : quand une roue tape un obstacle, la moto le transmet — vibration proportionnelle au choc, bruit sourd, petite secousse de caméra.
- **300 rochers** (granit, moussus, grès rouge, ocre ; bloc, dôme, dalle ; 0,5 à 2,5 m) qui grandissent avec les circuits. La face à monter se raidit avec la taille (40° → 58°) : c'est la physique (couple, poids, adhérence) qui décide si la moto passe. Une moto trop faible glisse ; l'écran des circuits le signale (« il faut une Fury 450 ») et, en jeu, un message le rappelle après trois essais ratés. Hauteur max des motos d'origine (sec / pluie / neige) : Explorer 1,33 / 1,25 / 1,17 m ; Sprint 1,5 / 1,33 / 1,25 ; Trailblazer 2,0 / 1,5 / 1,33 ; Fury 2,17 / 1,5 / 1,42 ; Dakar 2,0 / 1,83 / 1,42 ; Volt 2,5 / 2,0 / 1,42 ; Ridge 2,5 / 2,33 / 1,42 (neige remesurée en v2.13 : la terre enneigée est plus glissante, l'élan compte). Les améliorations et les pneus font monter ces chiffres (le garage les recalcule avec la physique).

### Enduro et cruising : les collines
- **Enduro** : des collines de types mélangés sur chaque circuit — classique, double bosse, terrasses, courte et raide, longue et douce, vallon à traverser, crête avec des bosses — avec des bosses sur les pentes. Difficiles à passer sans tomber, mais jamais du trial : uniquement des pentes, pas de murs.
- **Cruising** : un voyage plutôt qu'un piège. Grandes collines aux pentes changeantes (2 à 4 tronçons de 7 à 24 %), plateaux, **longues descentes variées** ; si la route est déjà haute, elle redescend.

### Circuits et médailles
- Chaque circuit est toujours le même (graine fixe par mode, monde et numéro) et devient plus dur avec son numéro : obstacles plus gros en trial, collines plus hautes en enduro, rivaux plus forts et piste plus longue en course.
- Écran de choix : grille de **6 × 5** circuits (30 par monde et par mode depuis la v2.21) (numéro, médaille, meilleur temps ou meilleure place, cadenas). Terminer un circuit débloque le suivant ; le panneau de droite donne les objectifs.
- **Médailles** : en trial et enduro, Or et Argent sous des temps cibles, Bronze en arrivant au bout ; en course, Or/Argent/Bronze pour la 1re/2e/3e place. Une médaille obtenue pour la première fois rapporte un bonus unique (Bronze 20, Argent 45, Or 90).
- En fin de circuit : **REJOUER**, **SUIVANT** (circuit d'après), GARAGE ou ACCUEIL.

### Course : IA et difficulté
- Les 7 rivaux roulent sur **de vraies motos simulées** (même physique que le joueur). Chacun a son **niveau de 1 à 10**, affiché au-dessus de lui (« Léo Niv.7 »), qui règle sa vitesse visée, sa discipline avant les sauts, sa précision d'équilibre en l'air, son temps de réaction et ses hésitations. Les meilleurs pilotes ont aussi les meilleures motos.
- Le niveau moyen du plateau dépend du **numéro du circuit** et de la **difficulté** choisie (Facile reste gagnable jusqu'au circuit 25, Difficile finit avec des pilotes presque parfaits) ; autour, les niveaux sont étalés.

## Garage et économie

Le **garage** (la boutique) est accessible depuis l'accueil et depuis l'écran de fin de partie. Quatre onglets :
- **MOTOS** : vitrine 3D qui tourne (on la fait pivoter du doigt), caractéristiques **en chiffres** (puissance en ch, couple, vitesse max, poids, suspensions, adhérence, freins, agilité, autonomie, hauteur de rocher franchissable) avec les améliorations déjà montées, et un repère blanc qui montre la moto que tu as ; achat et choix.
- **PIÈCES** : 7 améliorations par moto, 3 niveaux chacune, chacune dit exactement ce qu'elle apporte : préparation moteur (+5 % de puissance, +4 % de couple par niveau), échappement sport (+3 % de puissance, +2,5 % de vitesse), transmission courte (+6 % de couple), suspensions réglables (+7 % de fermeté, +5 % de débattement), freins gros disque (+10 %), allègement carbone (−4 % de poids, +4 % d'agilité), grand réservoir/batterie (−8 % de consommation). Toucher une pièce montre en **vert** ce que le niveau suivant change sur chaque barre (et sur la hauteur de rocher, recalculée avec la physique) ; un repère blanc montre la **moto suivante d'origine** pour comparer. Une moto bien améliorée dépasse la suivante d'origine ; la suivante a besoin de quelques améliorations pour reprendre l'avantage. Prix selon la moto (150 → 3 150 pièces par niveau).
- **PNEUS** : Pneus Sec (+7 % d'adhérence sur le sec, 1 200), Pneus Pluie (+12 % sous la pluie, 2 200), Pneus Neige (+20 % dans la neige, 3 200), pour toutes les motos, montés tout seuls quand leur météo arrive.
- **ÉQUIPEMENT** (v2.15) : l'onglet des pneus propose aussi le **régulateur de vitesse** (7 500 pièces, toutes les motos, **cruising seulement**). On se met à la vitesse voulue, on touche le bouton **CRUISE** (au-dessus du frein, touche **C** au clavier) : il passe au vert avec la vitesse tenue (« 36 km/h ») et la moto la garde toute seule dans les montées et les descentes. Accélérer davantage reste possible ; un coup de frein, une chute ou un nouveau toucher l'arrête. Idéal pour les longues balades qui remplissent la tirelire.
- La boutique de pièces est en **cartes colorées** (une couleur par pièce, grosse pastille, badge « +5 % PUISSANCE », étoiles de niveau, prix bien visible, petite animation à l'achat) et les chiffres sont écrits en grand.
- **TENUES** : 10 tenues de pilote de couleurs différentes (400 à 4 000), plus la tenue offerte aux couleurs de la moto.

| Moto | Style | Prix | Points forts |
| --- | --- | --- | --- |
| Explorer 98 | scrambler vintage | offerte | douce et lourde, idéale en balade |
| Sprint 125 | cross 2 temps (jaune/bleu) | 1 600 | légère, tourne vite en l'air, boit plus |
| Ridge T300 | trial (rouge/blanc) | 3 800 | très légère, gros couple, pneus collants ; lente (77 km/h) |
| Trailblazer 250 | enduro (bleu/blanc, phare) | 6 000 | confortable, sobre, polyvalente |
| Fury 450 | cross 4 temps (orange/noir) | 9 500 | puissante, suspensions de course |
| Volt X | électrique (turquoise/noir) | 13 500 | couple instantané, sifflement électrique, autonomie correcte |
| Dakar 690 | rallye-raid (blanc/rouge/bleu, tête de fourche) | 20 000 | la plus rapide (125 km/h), énorme autonomie, lourde en l'air |

Chaque moto change vraiment la physique (puissance, couple, rupteur, masse, raideur et débattement des suspensions, adhérence, contrôle aérien, consommation, freins).

**Gagner des pièces** sans que ce soit rébarbatif : des pièces dorées sont posées en lignes et en arcs **au-dessus des sauts** (il faut sauter pour les attraper), les beaux sauts rapportent (« BIG AIR » +3 au-delà d'1,1 s de vol, réception « PARFAIT » +2), et chaque partie paie selon le mode.

**L'astuce du cruising** : la distance paie de plus en plus. Chaque kilomètre fait monter le **bonus de longue balade** de ×0,25 (×1 au départ, jusqu'à ×4 au 12e km), affiché en haut à droite ; une chute fait redescendre d'un cran. Les circuits rapportent environ 90 à 120 pièces par minute, alors que le cruising démarre à ce niveau puis dépasse largement (environ 2 300 pièces pour 10 minutes de balade sans chute) : **c'est le mode qui rapporte le plus, à condition de cruiser longtemps**. Depuis la v2.14 le cruising paie encore plus (pièces et sauts ×1,5, distance ×1,8 : environ 3 800 pièces pour 10 minutes sans chute) et tout coûte un peu plus cher au garage (motos, pièces, pneus, tenues) ; les gains des autres modes ne changent pas : ils servent d'appoint et de défi. Les gains d'une partie arrêtée depuis la pause sont gardés, ainsi que le record.

Chaque partie (niveau) se déroule dans **une région**, dont on traverse les différents environnements :

| Région | Environnements | Ponts |
| --- | --- | --- |
| **Alpes** | alpages, forêts de pins, montagne rocheuse, gorges et rivières | bois, pierre, fer, viaducs |
| **Grande Forêt** | sous-bois, rivières, clairières | surtout bois et pierre |
| **Canyon** | mesas, sable rouge, roche, oued | treillis en fer, viaducs |
| **Désert** | grandes dunes, oueds secs, oasis à palmiers, dalles de grès (et un peu de canyon) | bois, fer |

Le **Désert** a son propre jeu de décor (saguaros, palmiers, buissons secs, arbres morts, boules d'herbe sèche, blocs de grès, texture de sable ridé par le vent, panorama de dunes) et ses propres structures, générées au hasard selon des règles qui gardent la partie juste :

- **dunes** asymétriques : longue montée douce (pente 12 à 17 %), crête arrondie, redescente sous le vent ≤ 32 % ;
- **oued sec** : berges en pente douce (≤ 28 %) vers un lit caillouteux de 0,9 à 1,5 m de profondeur, jamais un trou ;
- **oasis** : gué peu profond entouré de palmiers, terre tassée autour ;
- **dalles de grès** : 2 ou 3 marches de 35 à 60 cm avec rampes, puis une longue descente ;
- pas de gaps ni de ponts au-dessus de l'eau ; la chaleur fait baisser l'énergie du pilote 45 % plus vite : il faut viser les bouteilles d'eau.

Sur la piste : sauts, tabletops, doubles, gaps, step-ups, drops, whoops, berms, gués, troncs, pierriers, montées
et descentes, et des ponts **en bois** (pont de corde), **en pierre** (arches, dos d'âne), **en fer** (treillis riveté)
ou de grands **viaducs** au-dessus d'une vallée. Le record est gardé pour chaque mode et chaque région.

But du jeu : **aller le plus loin possible** en gérant deux énergies :

| Jauge | Se vide… | Se recharge avec… |
| --- | --- | --- |
| ⛽ Essence (moto) | en continu, plus vite quand on accélère | les **bidons d'essence** rouges |
| 💧 Énergie du pilote | avec le temps, les terrains cassants, les atterrissages durs et les chutes | les **bouteilles d'eau** |

Quand l'une des deux jauges tombe à zéro, la partie est terminée. Le record est enregistré dans le navigateur.

## Mondes et panoramas

- **5 mondes** : Alpes, Grande Forêt, Canyon, Désert et **San Francisco** (rues très pentues en asphalte avec ligne blanche, maisons victoriennes, boutiques, tours au loin, collines couvertes de petites maisons, **ponts urbains** en béton avec rambardes et lampadaires, supporters qui sautent et applaudissent au bord de la rue dans tous les modes, voitures garées à franchir en trial).
- **100 panoramas peints** (20 par monde, v2.20) qui se relaient en fondu pendant qu'on roule. **Alpes** et **Grande Forêt** : 10 tirés des peintures de référence (`tools/build_panoramas.py` : cadrage, ciel détouré et ré-éclairé, saisons) + 10 **inventés**. **Canyon**, **Désert**, **San Francisco** : 20 décors **inventés** chacun. Les décors inventés sont peints par `tools/paint_worlds.py` dans le style des références : ciels peints (nuages des références, teintés selon l'heure : midi, matin, doré, couchant, crépuscule, gris, orage, nuit étoilée), montagnes en pyramides avec face au soleil et face à l'ombre, ravines et neige au-dessus d'une ligne déchirée ; buttes et mesas à strates avec roche de couverture, corniche et talus, rivières au fond des canyons, cheminées de fée ; mers de dunes à crête vive avec côté au soleil et côté à l'ombre, ondulations, oasis à palmiers, cactus ; baie avec pont suspendu rouge, quartier de tours (fenêtres allumées le soir et la nuit), collines couvertes de petites maisons et d'arbres, brouillard ; rideaux de forêts (dont automnales) dans la brume. Perspective atmosphérique, filet d'encre sur les crêtes proches. Les images (≈ 70 Ko) se chargent à la demande.

## Contrôles

- **Balance ARRIÈRE / AVANT** (en bas à gauche) : déplace le poids du pilote. Au sol, elle change le centre de gravité (balance à moitié en arrière = wheelie, tout en arrière plein gaz = on se retourne). En l'air, elle fait tourner la moto pour préparer l'atterrissage. Elle revient au centre quand on la lâche.
- **Disque de frein** (juste à gauche de l'accélérateur) : freins avant + arrière.
- **Poignée d'accélérateur** (à droite, 30 % plus étroite depuis la v2.14) : faire glisser vers le bas pour accélérer (plus c'est bas, plus ça pousse). On relâche : gaz coupés, frein moteur.
- **Marche arrière** : à l'arrêt, garder le frein appuyé 1 seconde : la moto recule et atteint **5 km/h** en une seconde environ.
- **Figures (v2.17)** : la balance du pilote pèse davantage. Au sol, tirer vers ARRIÈRE en accélérant lève la roue avant (**wheeling**) ; en l'air, tirer la balance **à fond** fait tourner la moto (**salto arrière** vers ARRIÈRE, **salto avant** vers AVANT), puis on la ramène pour se poser à plat. Une balance à moitié reste douce et précise.
- **Gains des figures** (tous les modes, sauf en multijoueur) : un wheeling d'au moins 1 s rapporte 2 pièces par seconde × un multiplicateur qui grandit avec la durée (×1,25 par seconde tenue, jusqu'à ×6), affiché en direct (« WHEELING 4 s ×2 ») ; un salto posé rapporte 15 pièces, un double salto 45 (×1,5), un triple 90 (×2). Passer la **ligne d'arrivée en wheeling** ajoute **+10 %** à toutes les pièces de la partie. Une chute pendant le wheeling le fait perdre. Ligne « Figures (wheelings, saltos) » sur l'écran de fin (×1,5 en cruising comme les autres pièces).
- **Pause** en haut à droite. Le menu pause a son propre bouton **PLEIN ÉCRAN** (pas besoin d'aller dans les paramètres). Compteur de vitesse en haut à gauche, progression vers le prochain drapeau (tous les 1 000 m) en haut au centre.
- **Options** (accueil et menu pause) : **pseudo** (affiché sur l'accueil, au-dessus de ta moto et dans le classement en course), volume de la musique, volume du moteur et des effets, disposition des commandes (*Balance à gauche* par défaut, *Balance au centre*, *Gaucher* en miroir), **qualité graphique** (*Haute* : pleine définition, ombres 2048, forêts denses ; *Moyenne* ; *Basse* : définition 1×, sans ombres portées, moins d'arbres), vibrations.
- Le numéro de version est affiché en tout petit en bas à gauche de l'accueil (`public/version.json`, incrémenté automatiquement, voir CLAUDE.md).
- **Au clavier** : **Espace** pour accélérer, **Ctrl** ou **Alt Gr** pour freiner, **flèches ← →** pour la balance du pilote (arrière / avant) ; P/Échap pause.

## Développement

```bash
npm install
npm run dev       # serveur de dev Vite (http://localhost:5173)
npm run build     # vérification TypeScript + build de production dans dist/
npm run preview   # sert dist/ en local (pour tester le service worker)
```

Node 18 ou plus récent. Aucune dépendance d'exécution : seulement TypeScript et Vite en dev.

## Déploiement sur Vercel

Le projet est un build Vite standard, sans configuration particulière :

1. Importer le dépôt GitHub dans Vercel.
2. Laisser les réglages détectés : *Framework* Vite, *Build command* `npm run build`, *Output directory* `dist`.
3. Chaque push sur `main` déclenche un déploiement. Aucune variable d'environnement n'est nécessaire.

`vercel.json` ajoute seulement des en-têtes de cache : `sw.js` jamais mis en cache, assets hashés immuables.

## PWA

- `public/manifest.webmanifest` : plein écran, orientation `landscape`, icônes 192/512 (dont une maskable) et une icône SVG.
- `public/sw.js` : réseau d'abord pour la page (avec repli hors ligne), cache d'abord pour le code hashé, les images de `public/res/` et les icônes. Après une première visite, le jeu fonctionne hors ligne (sans la musique, qui est diffusée en streaming). **Penser à changer `CACHE` dans `sw.js` quand un fichier de `public/res/` change.**
- Le jeu se joue **en paysage uniquement** : au lancement il demande le plein écran et le verrouillage paysage quand la plateforme le permet ; en portrait, un écran « Tournez votre téléphone » recouvre le jeu et la partie se met en pause.
- La musique d'accueil démarre dès l'ouverture du jeu ; si le navigateur bloque la lecture automatique, elle démarre au premier toucher. Elle revient à chaque retour dans les menus.

## Retour haptique (Android)

Vibrations à l'atterrissage (proportionnelles à l'impact), au talonnage des suspensions, aux chutes, aux bidons, pièces et cascades, aux fautes et zones réussies en trial, au compte à rebours et à l'arrivée d'une course. Réglables dans les Options. (Les navigateurs iPhone ne permettent pas la vibration.)

## Argent

Les pièces sont représentées partout par une **vraie pièce d'or** (bord, étoile en relief, reflet qui passe) ; le porte-monnaie de l'accueil et du jeu est plus grand, encadré d'or et lumineux.

## Confort visuel

Ce qui fatiguait les yeux, c'était le premier plan qui défile très vite. Plutôt qu'un flou de mouvement (coûteux et qui donne mal au cœur sur téléphone), le jeu imite la **profondeur de champ** d'une caméra : les plantes et objets du premier plan et le sol devant la piste sont légèrement **floutés** et moins nombreux. La piste, la moto et le décor du fond restent nets. Les panoramas sont plus riches : rayons du soleil, oiseaux, brume entre les plans, reflets de lumière sur les crêtes, ravines sur les montagnes, petits villages et champs sur les collines.

## Revêtements de route

La piste est plus vivante : taches de couleur le long de la route, voie usée plus sombre là où roulent les motos, et un décor de détails par-dessus — ornières et traces de crampons, gravillons, cailloux, touffes d'herbe et feuilles mortes (mondes verts), brindilles sèches (canyon, désert), fissures, rustines de goudron et plaques d'égout (San Francisco), flaques brillantes sous la pluie. En **neige**, la route est blanche sur toute sa largeur, avec deux ornières de neige fondue boueuse et une trace grise piétinée entre elles ; la moto patine davantage et la roue arrière projette de la neige boueuse. À San Francisco, hors trial, les décors de rue sont un peu reculés pour défiler moins vite.

## Son

- Le moteur ne s'entend **qu'en jeu** : il est coupé sur l'accueil et dans tous les menus. Les rapports virtuels sont calés sur la vitesse max de chaque moto : à fond, le moteur chante en haut du 5e rapport au lieu de s'étouffer.
- Sous la pluie, un bruit de pluie (bruit filtré) accompagne la course ; plus léger par temps nuageux.
- **Pause** : la musique et tous les sons s'arrêtent, ils reprennent au retour en jeu.
- **Musiques** : `public/audio/music-menu.mp3` (accueil, pause, fin de partie) et `music-game.mp3` (en course, en boucle). La boucle saute le silence du début et de la fin et enchaîne avec un fondu de 4 s, sans coupure. Les musiques passent de l'une à l'autre en fondu.
- **Moteur** : synthétisé en temps réel (AudioWorklet, `src/audio/engineWorklet.ts`), modèle d'un monocylindre 4 temps de cross : une explosion tous les deux tours, avec des irrégularités aléatoires, excitant deux résonateurs (échappement et carter). S'y ajoutent le claquement de combustion sous charge et des pétarades à la décélération, puis un filtre passe-bas qui donne un son un peu sourd.

## Catalogue d'assets (7 447 éléments)

Tous les décors et obstacles sont dessinés par le code (`src/catalog/`), en familles paramétrées : chaque élément est une variante distincte (espèce, taille, saison, couleur, forme), dessinée au premier usage puis mise en cache.

| Groupe | Nombre | Exemples |
| --- | --- | --- |
| Cartes (Alpes, Forêt, partagés) | 204 | épicéas, mélèzes, bouleaux, feuillus d'automne, sapins, pins sylvestres, buissons, fleurs, fougères, champignons, rochers moussus, chalets, granges, bottes de foin, chapelle, refuges, vaches, chèvres, cerfs, randonneurs… |
| Cartes (Canyon) | 92 | cheminées de fée, buttes, arches, falaises striées, genévriers, peupliers, yuccas, wagonnets, château d'eau, chariots, rochers gravés… |
| Cartes (Désert) | 111 | saguaros, cactus tonneaux, agaves, arbres de Josué, palmiers, dromadaires, tentes nomades, maisons en adobe, ruines, 4x4, balises de rallye… |
| Trial | 101 | 85 obstacles physiques (la piste suit exactement leur forme) + portes de zone, juges, tableau des points, spectateurs, conteneurs… |
| Enduro | 103 | racines, arbres tombés, pierriers, troncs moussus (physiques) + flèches, contrôles, commissaires, ravitaillement, bornes kilométriques… |
| v2.6 — Alpes | 60 | pylônes de télésiège, cabanes à drapeau, marmottes, bouquetins, névés, blocs erratiques, fontaines, fromageries, téléphériques, croix de sommet, paravalanches, rhododendrons, guirlandes de fanions… |
| v2.6 — Grande Forêt | 55 | rochers moussus géants, troncs à champignons, souches au lierre, miradors, cabanes de bûcheron, chouettes, renards, sangliers, écureuils, cabane dans l'arbre, balançoire, passerelles… |
| v2.6 — Canyon | 55 | mouflons, coyotes, géocoucous, façades de saloon, pont ferroviaire en bois, chevalement de mine, épaves, station-service, dômes de grès, ruines troglodytes, yuccas… |
| v2.6 — Désert | 55 | caravanes de dromadaires, mares d'oasis, étals de marché, poteries, tapis, feux de camp, fennecs, piliers de roche, acacias, fort en ruine, obélisques, camions de rallye… |
| v2.6 — Trial | 80 | 64 **gros obstacles** physiques (0,4 à 1,3 m) avec rampes de terre tassée + arches de chrono, banderoles, fanions, spectateurs, mécaniciens |
| v2.6 — Enduro | 70 | grosses racines, marches en rondins et en pierre (physiques), drapeaux et panneaux de colline, rochers de crête, arbres penchés, arches d'arrivée, photographes, quad de secours… |
| v2.12 — Modules de trial | 200 | caisses, blocs béton, plateaux acier, rampes, tourets, pneus, palettes, escaliers, pierres taillées, empilables |
| v2.8 — Obstacles techniques de trial | 350 | 189 mobilier + 161 nature (voir « Rochers et obstacles de trial ») |
| v2.8 — Décors des 4 mondes | 2 000 | 500 par monde : arbres des espèces locales (5 tailles, 4 teintes, 3 formes), buissons, plantes, maisons et dépendances dans le style local, clôtures, mobilier (bidons de lait, ruches, roues de chariot, jarres, puits, lanternes…), rochers |
| v2.8 — San Francisco | 3 500 | 864 maisons victoriennes, 720 immeubles et tours, 288 boutiques, 180 entrepôts, garages et casernes, 96 maisons de colline, 100 murs peints, 100 panneaux publicitaires, 200 meubles urbains, 60 lampadaires, 120 voitures garées, 48 food trucks, 24 cable cars/trams/bus, 60 bateaux, 50 arbres de rue, 60 massifs, 288 **supporters animés**, 96 passants, 16 animaux, 30 vélos, et 100 obstacles de trial (**voitures garées à franchir**, bennes, bacs, bancs, escaliers de rue) |
| v2.7 — Rochers de trial | 300 | 4 roches × 3 formes × 25 hauteurs de 0,5 à 2,5 m, physiques (face raide, dessus, descente plus douce), fissures, strates, lichens, mousse |
| Course | 111 | arche d'arrivée, grille de départ, banderoles de sponsors inventés, tribunes, tentes et camions d'équipe, murs de pneus, foule, tours TV… |

Le générateur tire une « palette » d'une vingtaine d'éléments tous les 100 à 150 m : chaque portion de route a son caractère et le décor ne se répète jamais à l'identique.

## Graphismes et ressources

Moteur : **Three.js (WebGL)**. La version précédente dessinait tout en Canvas 2D sur le processeur, ce qui saccadait sur téléphone (en plus, le son programmait 6 automatisations audio par image, qui s'accumulaient). Tout passe maintenant par la carte graphique.

- **Moto « Explorer 98 »** : modèle 3D procédural d'après les planches fournies (cadre double berceau et réservoir laiton/olive à flancs verts, selle cuir marron, plaques « 98 », roues à rayons et pneus à crampons, échappement haut, fourche télescopique, deux amortisseurs arrière à ressorts dorés). Les roues, les fourreaux de fourche (qui coulissent sur les tubes chromés), le bras oscillant (qui pivote sur le cadre) et les deux amortisseurs (qui se compriment entre cadre et bras) suivent la physique.
- **Pilote** : un vrai motard équipé — maillot (panneaux verts et marron, liserés dorés, « 98 » et « EXPLORER » dans le dos), pantalon de cross, genouillères, bottes hautes à boucles et coques, coudières, gants à coques, pare-pierres, minerve, casque cross texturé avec visière, mentonnière et masque à verre orange. Squelette articulé (bassin, colonne, tête, cuisses, tibias, bras, avant-bras). Le bassin et le buste sont des masses sur ressorts qui réagissent aux accélérations de la moto (poussés en arrière à l'accélération, tassés à l'atterrissage) et à la balance (assis reculé ↔ debout penché sur le guidon). Bras et jambes sont résolus en cinématique inverse : mains sur les poignées, bottes sur les repose-pieds, la tête garde l'horizon. En cas de chute, le pilote est éjecté.
- **Collines** basses et qui s'abaissent au loin, arbres proches et lointains limités en hauteur : le relief du fond (montagnes, mesas, dunes) reste toujours visible.
- **Décor 3D** : piste texturée, champ, collines et forêts en vraie profondeur (perspective), arbres et rochers en billboards instanciés, ponts 3D (pont de corde, arches de pierre, treillis riveté sur piles, viaducs), rivières, brouillard de distance, ombres portées, fond peint très lointain. L'accueil montre la scène en direct, à l'heure dorée, avec la moto qui roule seule.
- **Ressources** : `python3 tools/build_backdrops.py` (numpy, scipy, Pillow) produit le fond peint et les textures sans couture de `public/res/` à partir de `art/source/`.
- **Sécurité de fluidité** : si l'appareil descend sous ~45 images/s pendant 2 s, la définition baisse d'un cran, puis remonte quand la marge revient.

## Architecture

```
src/
  main.ts                 boucle de jeu, écrans, modes, garage, gains, haptique, PWA
  modes.ts                modes de jeu et leurs constantes
  circuits.ts             30 circuits par mode et par monde : graines, longueurs, temps cibles, médailles
  outfits.ts              tenues du pilote vendues au garage
  weather.ts              météo par difficulté (sec, pluie, neige) : adhérence, pneus, adoucissement des tracés
  net/multi.ts            multijoueur pair à pair (PeerJS) : salon, états, championnat
  ui/multiplayer.ts       écrans du multijoueur (salon, direct, attente, récapitulatif)
  upgrades.ts             pièces d'amélioration des motos et chiffres du comparateur
  climb.ts                hauteur de rocher franchissable mesurée avec la physique (motos améliorées)
  gl/panoramas.ts         60 panoramas peints par le code et leur rotation
  bikes.ts                les 7 motos : style, couleurs, caractéristiques, prix
  profile.ts              progression sauvegardée : pièces, motos, tenues, records, circuits et médailles
  ai.ts                   pilotes IA de la course (niveaux 1-10)
  catalog/                catalogue d'assets procéduraux (nature, trial, enduro, course, extra v2.6, rochers, obstacles techniques, décors, San Francisco)
  ui/garage.ts            garage avec vitrine 3D (motos et tenues)
  settings.ts             paramètres enregistrés (volumes, disposition, région, vibrations)
  assets.ts               chargement des images et métadonnées (public/res)
  game.ts                 règles : énergies, bidons/bouteilles, chutes, relance, fin de partie, effets
  core/math.ts            PRNG déterministe, bruit 1D (value noise, fbm, ridged), utilitaires
  physics/bike.ts         physique de la moto (voir plus bas)
  world/
    types.ts              types partagés, surfaces et leurs propriétés physiques
    world.ts              champ de hauteur infini par chunks, requêtes de collision cercle/polyligne
    regions.ts            régions (niveaux) : environnements, types de ponts, fonds
    generator.ts          génération procédurale : environnements puis structures de cross, ponts, décor, bonus
  render/
  gl/
    glRenderer.ts         scène Three.js : caméra, lumières, qualité, fond, streaming des chunks, bonus, particules
    terrain.ts            maillages par chunk : piste, champ, collines, sol avant, billboards instanciés
    bridges.ts            ponts 3D : bois, pierre (arches), fer (treillis), viaducs
    bike3d.ts             moto 3D Explorer 98 + pilote articulé (ressorts, cinématique inverse)
    textures.ts           textures du sol et des sprites
  render/
    background.ts         panorama procédural du canyon
    sprites.ts            sprites pré-rendus (pins peints, rochers, herbes, fleurs, nuages, bidons, bouteilles)
    particles.ts          particules en pool (poussière, mottes de terre, éclaboussures, étincelles)
    palette.ts            palettes par biome et fondus entre biomes
  ui/controls.ts          contrôles tactiles multi-touch (poignée, balance, frein) et clavier
  ui/hud.ts               compteur, jauges, progression
  audio/audio.ts          musiques en boucle, volumes, vent et effets
  audio/engineWorklet.ts  synthèse du moteur 4 temps (AudioWorklet)
tools/                    scripts de préparation des images (atlas des poses, fond, textures)
art/source/               fichiers originaux fournis (poses, peintures, musiques)
```


### Physique (pas fixe de 300 Hz)

Valeurs mesurées sur le modèle actuel (banc d'essai hors navigateur) :

| Mesure | Résultat |
| --- | --- |
| Masse | 178 kg de moto + pilote (+ 2 roues de 11 kg) : une scrambler lourde |
| Répartition statique avant / arrière | 888 N / 1 050 N ; balance avant 1 394 / 547 N, arrière 389 / 1 545 N |
| Enfoncement statique (sag) | 20 % avant, 23 % arrière |
| Chute de 1 m / 3 m sur le plat | 73 % / 94 % de débattement utilisé, sans talonner, stabilisé en ~1 s |
| 0 → 50 km/h | terre 2,2 s, herbe 2,2 s, sable 2,4 s, boue 2,6 s (patinage fort dans la boue) |
| Vitesse max | ~97 km/h (rupteur) |
| Rotation en l'air (1 s) | 0° sans action, ±53° balance à fond |
| Sauts | tremplins à ~14°, réceptions longues : la plupart des vols durent moins de 1,2 s |

- **Châssis rigide** (moto + pilote, masse, inertie en tangage). Le **centre de gravité se déplace** avec la balance du pilote, avec un transfert de poids progressif.
- **Deux roues indépendantes** : chacune est une masse qui coulisse sur l'axe de sa suspension (fourche avec angle de chasse, axe arrière incliné comme un bras oscillant), avec **ressort progressif + précharge**, **amortissement séparé en compression et en détente**, butée de détente et **butée de fin de course progressive**. Un talonnage transmet le choc au châssis.
- **Pneus** : contact pénalisé contre la polyligne du terrain (amortissement selon la surface) et **adhérence basée sur le glissement** ; chaque roue a sa propre rotation. Le patinage, le blocage des freins, les **wheelies dus au couple moteur** et les stoppies découlent directement du modèle.
- **Moteur** : couple limité par la puissance, rupteur, frein moteur, régime simulé (rapports virtuels) pour le son.
- **Surfaces** : terre, herbe, boue, sable, roche, bois, eau, chacune avec son adhérence, sa résistance au roulement et son rebond.
- **Contrôle aérien** : la balance applique un couple en l'air ; donner des gaz en l'air relève l'avant, freiner le fait plonger.
- **Réflexe du pilote** : au sol, un wheelie ou un stoppie involontaire est rattrapé (comme le ferait un vrai pilote) ; tirer franchement la balance permet de les faire exprès.
- **Atterrissages** : la vitesse d'impact perpendiculaire à la pente (plus un talonnage) et le désalignement avec la pente coûtent de l'énergie au pilote. Atterrir dans la pente de réception est doux, à plat c'est dur. Si le casque ou le dos touche le sol, c'est la chute : le pilote est éjecté, puis repart un peu plus loin. Une moto coincée (fond de gap, retournée) est relancée automatiquement.

### Génération procédurale

1. **Paysage** : suite de biomes (forêt, prairie, montagne, canyon, rivière) avec leur relief de base (bruit fractal, tendance de pente bornée), leurs surfaces et leur décor.
2. **Structures de cross** posées sur le relief selon des poids par biome : tabletops, petits doubles franchissables même trop court, step-ups doux, drops modestes, whoops, rollers, berms, ponts, gués, montées, descentes, petits troncs, pierriers bas. Pas de gaps ni de crevasses : rien ne piège le pilote. La difficulté (hauteur des sauts, longueur des gaps, consommation) augmente avec la distance.
3. Les **bidons et bouteilles** sont placés à intervalles aléatoires mais réguliers, jamais au fond d'un gap ni sur un pont.

Le terrain est produit par chunks de 128 m devant le joueur et supprimé derrière lui.
