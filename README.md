# Sections disciplinaires — grist-sd-agri

Outil de suivi des sections disciplinaires de l'enseignement supérieur
agricole public (R. 812-24-1 et s. du code rural et de la pêche maritime,
R. 811-11 et s. du code de l'éducation, R. 712-11 et s.) : affaires, actes,
séances, décisions, documents et pièces, dans un document Grist.

L'outil s'appelle **Cérès**. Son logo (un épi de blé) est remplacé par
celui de l'établissement dès qu'une colonne `Logo` de la table
`Etablissement` contient une URL d'image.

> **Version 3 : la seule version du dépôt.** Les versions antérieures (v1/v2)
> sont retirées du code ; leur histoire reste dans git.

**Essai sans installation :** la démo de cette version 3 est publiée à
l'adresse <https://aplds.github.io/grist-sd-agri/v3/>. Elle fonctionne
seule, avec des données d'exemple, dans n'importe quel navigateur.

## Ce qu'il fait

- **File des affaires** par section, triée par prochaine échéance ; le
  secrétaire déclaré titulaire d'affaires (Paramètres, Attribution) ne voit
  que les siennes. Filtres d'état en un clic, recherche par numéro, nom ou
  INE. L'état d'une affaire n'est jamais saisi à la main, il découle du
  dernier acte daté : un renvoi d'examen, un supplément d'instruction ou
  une retombée en voie ordinaire (R. 811-40) ramènent la procédure à
  l'étape visée, et la prochaine action suit.
- **Nouvelle affaire** : une vue entière enregistre l'affaire (numéro
  automatique selon le gabarit de l'établissement, personne poursuivie
  existante ou nouvelle avec son INE et sa
  date de naissance, victime éventuelle choisie dans l'annuaire et rattachée
  d'office), crée l'acte de saisine et, si un fichier est fourni,
  le range dans le dossier Saisine ; la fiche s'ouvre aussitôt.
- **Fiche d'affaire** : chronologie des actes, décisions, et le dossier de
  l'affaire : pièces et documents générés réunis dans une seule arborescence
  de dossiers et sous-dossiers (chemin libre, suggestions des dossiers
  connus), affichée en liste ou en grille au choix ; le dépôt de la version
  signée (PDF) passe le statut à Signé, et le nom d'un document rouvre
  l'éditeur.
  Une carte Contacts écrit en un clic au président de section (ou au
  vice-président si le président est empêché), à toute la commission, aux
  rapporteurs ou au secrétariat ; les adresses manquantes sont nommées.
- **Recours** : les décisions qui prononcent une sanction (ou l'abandon
  des poursuites) se contestent ; la fiche enregistre les recours formés
  (CNESER, tribunal administratif, cour administrative d'appel...), leur
  type, leur date et leur issue. Un recours en cours affiche l'affaire à
  l'état « Appel » et la retient hors des archives tant que la procédure
  n'est pas jugée.
- **Séances** : préparation, quorum et effectifs légaux, commission par
  affaire ; vue agenda (mois ou semaine) ou liste, programmation d'une
  séance en un clic, impression de la feuille de séance, export
  calendrier `.ics`.
- **Génération documentaire** : trames (saisine, convocation, décision...)
  filtrées par voie et public de l'affaire, champs libres, rattachement à
  l'acte appelant. Le président empêché se remplace : un vice-président déclaré
  par section vaut empêchement durable, la case de l'éditeur vaut pour le
  document seul ; la formule d'émetteur et la signature suivent (le
  vice-président signe). L'éditeur est une vue entière : le document se rédige
  sur une feuille A4, directement dans la page (barre d'outils de mise en
  forme, raccourcis du clavier), sans jamais montrer sa mécanique ; les
  retouches ne sont jamais écrasées en silence. Une palette dépose les
  données de l'affaire au curseur (recherche comprise) ; un assistant de
  relecture signale les fautes et répond aux questions sans quitter le
  document. Export PDF (impression, sauts de page maîtrisés) et Word ; les
  brouillons figés se reprennent au crayon depuis la fiche. L'éditeur de
  trames, réservé aux propriétaires, reprend le même système (page A4,
  balises au curseur) pour écrire les modèles.
- **Pièces jointes** : dépôt de fichiers dans le document (bouton ou
  glisser-déposer), nom et taille affichés, téléchargement, limite d'upload
  configurable, corbeille avec restauration, vidage définitif volontaire.
- **Discussion du dossier** : messagerie interne du dossier, en panneau
  latéral repliable sur la fiche de l'affaire, entre le secrétariat et la
  présidence de section.
- **Textes applicables** : le droit de la discipline (code rural et code
  de l'éducation rendu applicable par renvoi), présenté par thème avec
  recherche plein texte ; les adaptations à l'enseignement supérieur
  agricole (ministre chargé de l'agriculture, directeur de l'établissement)
  sont surlignées dans le texte même. Seule l'instruction en première
  instance est couverte.
- **Paramètres** : réglages du document en sous-navigation (Section :
  fiche par section : président et vice-président, empêchement du
  président, composition en tableau (collège, statut, courriel cliquable,
  mandat, fin précalculée, durées paramétrables par catégorie) et boutons
  d'écriture groupés (tous les membres, président, vice-président,
  secrétariat) ; secrétaires, attribution des affaires, personnes (répertoire
  avec recherche plein texte et coordonnées complètes), destinataires ; Bibliothèque : suivi des décisions, trames ;
  Outil : établissement (dont le gabarit de numérotation des affaires,
  avec aperçu du prochain numéro), assistant IA, statistiques, données,
  import, profil). Chaque ligne des listes s'édite (crayon) et se supprime
  (corbeille, confirmation avec détail des liens emportés).
  Les destinataires et le
  profil sont à la main de tous les secrétaires, le reste des
  propriétaires. L'attribution des affaires répartit la file entre
  secrétaires : déclaré titulaire dans Mon profil, un secrétaire ne voit
  que ses affaires. L'en-tête des documents se règle côté établissement
  (logo et nom, logo seul, ou texte seul).
- **Import et export** : la composition d'une section se reprend par CSV
  (modèle téléchargeable, membres reconnus par courriel, à défaut par
  prénom et nom) ; la page Données emporte tout hors de Grist : sauvegarde
  complète JSON, table au choix en CSV, classeur Excel, ou la liste des
  affaires. La sauvegarde JSON se réimporte telle quelle : les lignes
  existantes sont mises à jour, les autres créées, les références
  réécrites.
- **Assistant IA (optionnel)** : une question sur l'affaire, une réponse
  du modèle pour aider à préparer les actes. Branché sur toute API
  compatible OpenAI ; la configuration et la clé sont
  enregistrées dans le document et servent tous ses utilisateurs, et le
  contexte de l'affaire est envoyé à l'API configurée. L'assistant vit
  dans l'onglet **Paramètres**, réservé aux propriétaires du document.
  L'appel part du navigateur : l'API doit autoriser le CORS (Albert le
  refuse ; api.mistral.ai ou OpenAI l'acceptent), sinon un proxy CORS
  se règle dans la configuration (voir ci-dessous) ;
  une fois activé, il apparaît aussi comme carte conversationnelle sur la
  fiche de l'affaire ouverte (secrétariat et présidence), l'historique de
  la conversation vivant le temps de la fiche.
- **Archives** par année, **rôles** : secrétaire, directeur, agent,
  président. La navigation (onglets, bouton nouvelle affaire) vit dans le
  bandeau ; l'outil garde sa marque « Cérès », le logo de l'établissement
  restant réservé à l'en-tête des documents générés.
  Le bandeau affiche en permanence le nom reconnu de l'utilisateur (lu du
  compte Grist, plus jamais choisi à la main), et les actions des tables
  (télécharger, corbeille, restaurer) sont des icônes seules, libellées
  au survol.

### Proxy CORS pour l'assistant IA

Albert (api.etalab) refuse tout appel venant d'un navigateur : aucune
origine n'est autorisée, le preflight échoue. La configuration de
l'assistant offre un champ **Proxy CORS** pour passer par un relais :
un préfixe se terminant par `?url=`, auquel le widget ajoute l'URL de
l'API encodée. Un Worker Cloudflare fait l'affaire en quelques minutes
(compte gratuit, `https://mon-worker.workers.dev/?url=` en préfixe) :

```js
export default {
  async fetch(request) {
    const cible = new URL(request.url).searchParams.get("url");
    if (!cible) return new Response("param url manquant", { status: 400 });
    const rep = await fetch(cible, {
      method: request.method,
      headers: {
        "Content-Type": "application/json",
        Authorization: request.headers.get("Authorization") || "",
      },
      body: request.method === "GET" ? undefined : await request.text(),
    });
    const cors = new Response(rep.body, rep);
    cors.headers.set("Access-Control-Allow-Origin", "*");
    return cors;
  },
};
```

Le worker voit passer la clé API : ne le partager qu'avec les
utilisateurs du document, ou le protéger (Cloudflare Workers accepte
un secret d'application).

## Installation

### Widget principal (secrétariat)

1. Héberger le dossier `v3/app/` en HTTPS (GitHub Pages, serveur interne).
2. Dans un document Grist : **Ajouter au widget → Personnalisé (Custom
   URL)**, coller l'adresse de la page, puis régler l'accès du widget sur
   **Complet (Full access)**.
3. À la première ouverture, cliquer **Initialiser l'établissement** : les
   tables et les données de départ (catalogues, trames, procédures) se créent.
   L'opération est sans risque et peut être relancée : elle ne recrée jamais
   ce qui existe déjà.

### Vue publique (espace des personnes concernées)

La vue publique est une page autonome (`public/`), sans dépendance au
widget principal : elle peut évoluer sans risque pour lui.

1. Héberger le dossier `public/` en HTTPS, à côté du widget principal.
2. Dans le même document Grist : **Ajouter au widget → Personnalisé (Custom
   URL)**, coller l'adresse de la page publique, puis régler l'accès du
   widget sur **Complet (Full access)**. Ce niveau est nécessaire car la vue
   lit quatre tables de publication alors que « Lecture de table » ne donne,
   en Grist 1.7.22, accès qu'à la seule table liée au widget. Le code reste
   strictement lecteur vis-à-vis du plugin API : aucune écriture par lui,
   et le jeton d'accès est exigé en lecture seule (il ne sert qu'aux
   téléchargements et à l'aperçu des fichiers publiés) ; la vraie
   frontière est l'ACL du document. L'unique écriture est le dépôt de
   pièces (point 6), qui passe par un share Grist, jamais par le plugin.
3. Activer le partage public du document en lecture (« toute personne ayant
   le lien ») : les personnes concernées n'ont pas de compte Grist.
4. Depuis la fiche d'une affaire (carte « Suivi en ligne »), le secrétariat
   active le suivi d'un mis en cause ou d'une victime : un lien personnel
   porteur d'un jeton opaque (144 bits, régénéré à chaque activation) est
   généré et affiché pour être transmis par un canal sûr, et les événements
   et documents communicables sont copiés vers les tables de publication
   (`Pub_`), en valeurs figées. Le mis en cause, connu du dossier dès
   la saisine (colonne « Personne poursuivie »), figure d'office dans la
   carte : il n'y a qu'à générer le lien ; la victime, si elle a été
   désignée à l'enregistrement de l'affaire, y figure elle aussi d'office ;
   toute autre personne (victime tardive, conseil, témoin) s'y ajoute en
   un geste.
5. La personne concernée ouvre ce lien sans compte : le paramètre d'URL
   `jeton_` (suffixe souligné, mécanique LinkKey de Grist) ne laisse lire
   que ses lignes actives, en lecture seule (Synthèse, Chronologie,
   Documents, Séance, Mes informations). Le lien porte aussi `embed=true` :
   la page s'ouvre en interface allégée, sans la barre ni les panneaux de
   Grist. La révocation retire l'accès et les lignes publiques, et rend le
   lien inerte.
6. **Dépôt de pièces par les personnes concernées** (mis en cause, victime,
   administration) : dans le document, créer la vue formulaire sur la table
   `Depots` et la publier (partage de document, section formulaire) ; le
   share obtenu ne donne que la création de lignes `Depots`, jamais la
   moindre lecture. Coller ensuite la clé ou l'adresse du formulaire dans
   Paramètres → Dépôts en ligne : la carte « Déposer une pièce » paraît
   dans l'espace des personnes concernées. Le dépôt envoie le fichier au
   share puis crée la ligne dans la même session (le contrôle
   d'attachement de Grist l'exige), avec le jeton du lien personnel en
   paramètre de lien : la pièce arrive en quarantaine, visible du seul
   secrétariat (carte « Dépôts en ligne » de la fiche affaire), qui décide
   de la communiquer au dossier (copie en `Pieces` avec audience de
   publication, puis resynchronisation des suivis) ou de l'écarter. La
   page publique doit partager le domaine de l'instance Grist (le cookie
   de session doit accompagner l'envoi et la création) ; sinon le dépôt
   est refusé avec un message clair.

La sécurité repose sur des ACL en liste blanche, jamais sur la page
elle-même : tout est interdit par défaut aux non-propriétaires et
non-éditeurs, puis ouvert explicitement, table par table, par la formule
`user.LinkKey.jeton == rec.Jeton and rec.Actif and not rec.Expire` ;
les colonnes techniques
sont interdites (courriel de contact partout, jeton sauf sur `Pub_Documents`
où il doit rester lisible : l'URL de téléchargement d'un fichier publié
porte le jeton du lien personnel, que le lecteur tient déjà) et les tables
`Pub_` ne portent aucune référence vers les tables privées : leur seule
formule, `Expire`, autonome (date copiée à la publication + `TODAY()`), est
le filet d'expiration (carte 142) ; les règles d'accès n'ont pas de fonction
de date mais lisent les colonnes formules, et la clause `not rec.Expire`
retranche un lien expiré à la première ouverture du document, même si la
dépublication n'a pas encore joué (la colonne `Expire` reste interdite au
lien, comme les colonnes techniques). La qualité
reste lisible par le lien personnel : c'est le rôle de la personne dans
l'affaire (« Mis en cause », « Victime »...), affiché dans le bandeau de son
espace. La page affiche ce rôle, livre un aperçu intégré des PDF publiés
(moteur de rendu du navigateur), le téléchargement unitaire de chaque
fichier et l'archive « Télécharger le dossier ». Une démonstration fictive
est disponible avec `?demo=1` : elle génère de vrais PDF fictifs,
téléchargeables et prévisualisables comme en production.

### Scrutin du délibéré (vote des membres)

Le scrutin secret du délibéré (R. 811-38 du code de l'éducation, applicable
par renvoi du R. 812-24-1 du code rural) se conduit depuis la carte
**Délibéré** de la fiche de l'affaire (sans onglet dédié de la navigation)
et une page dédiée du membre (`public/vote.html`),
sur la même mécanique que l'espace de suivi : lien personnel à jeton,
ACL en frontière, share pour l'unique écriture.

1. **Tables** : la mise à jour du document (Paramètres → Outil, ou
   « Initialiser l'établissement ») crée les cinq tables du module
   (`Vote_Seances`, `Vote_Membres`, `Vote_Questions`, `Vote_Liens`,
   `Votes`). L'avancement du scrutin (question courante, sanction
   retenue, vote one-shot) est calculé par les formules du document,
   jamais par le code des pages.
2. **Share des bulletins** : dans le document, créer la vue formulaire sur
   la table `Votes` et la publier (partage de document, section
   formulaire), comme pour les dépôts ; coller la clé dans
   Paramètres → Vote du délibéré. Le share ne donne que la création de
   lignes `Votes`, jamais la moindre lecture.
3. **Page du scrutin** : héberger `public/vote.html` (même dossier que la
   vue publique), puis poser le widget sur une page dédiée du document
   (**Ajouter au widget → Personnalisé**, accès **Complet**) et régler le
   numéro de cette page dans Paramètres → Vote du délibéré : les liens de
   vote des membres s'en composent (`?jeton_=…&embed=true`).
4. **ACL** : la règle de lecture du membre, sur le modèle de la zone de
   publication (liste blanche : tout reste interdit par défaut aux
   non-propriétaires et non-éditeurs) :

   ```
   +R  Vote_Liens  si  user.LinkKey.jeton != "" and
                     user.LinkKey.jeton == rec.Jeton and rec.Actif
                     and not rec.Expire
   -R  Vote_Liens:Empreinte, Vote_Liens:Membre, Vote_Liens:Seance,
       Vote_Liens:Present, Vote_Liens:Actif, Vote_Liens:Expire
       (pour les non-propriétaires et non-éditeurs)
   -R  Vote_Liens:Jeton pour les non-propriétaires et non-éditeurs,
       sauf au porteur du jeton de la ligne : l'iframe du widget ne
       reçoit pas le paramètre de l'URL, la page du scrutin relit son
       propre jeton dans sa ligne (même schéma que le lien de suivi
       de l'espace public)
   ```

   Le membre ne lit ainsi que SA ligne, et dans cette ligne que son
   jeton et les colonnes formules qui lui sont exposées (ouverture,
   question courante,
   sel, vote enregistré, résultat, PV). Les tables `Vote_Seances`,
   `Vote_Membres`, `Vote_Questions` et `Votes` restent interdites au
   lien : le scrutin ne révèle jamais les décomptes en cours.
5. **Conduite** : le secrétaire prépare le scrutin par affaire (sanctions
   par sévérité décroissante, composition présente), génère les liens,
   envoie un mail par membre présent (bouton de la carte Délibéré), ouvre puis
   clôture. Les membres votent (pour, contre, abstention : l'abstention
   compte contre l'adoption) ; la première sanction qui réunit la
   majorité des présents est prononcée, la question suivante se pose
   automatiquement. À la clôture, la cohérence des bulletins est
   vérifiée (chaque bulletin porte l'empreinte SHA-256 du jeton et du sel
   de séance d'un lien actif, aucun doublon par question) ; le PV non
   signé est établi, joint à chaque lien actif et classé au dossier de
   l'affaire (audience « Membre de la section » seulement, jamais publié
   dans la zone publique). Une démonstration fictive du scrutin est
   disponible : fiche de l'affaire du widget principal avec `?demo=1`
   (carte Délibéré, puis page du délibéré), page membre avec `?demo=1`
   (états réglables par `?etat=`).
6. **Cycle de vie des liens (carte 142)** : rien n'expire tout seul dans un
   document Grist fermé (le cœur open source n'a pas d'actions planifiées
   par document), le cycle de vie des liens se joue donc en deux étages :
   le **filet** : les règles de lecture portent `and not rec.Expire`,
   colonnes formules autonomes (`Pub_Habilitations.Expire` sur la date
   d'expiration du suivi, `Vote_Liens.Expire` sur l'échéance de purge du
   scrutin) ; recalculées à chaque ouverture du document, elles coupent
   l'accès du lien expiré à la première ouverture suivant l'échéance,
   même sans passage du secrétariat ; la **passe** : à l'ouverture du
   widget puis à chaque cycle (20 s), la passe d'échéancier
   (`v3/app/echeancier.js`) dépublie les suivis expirés (retrait des
   lignes publiques, en-tête neutralisé) et purge les scrutins à
   l'échéance « Purge des bulletins au plus tard le » (réglée dès la
   création du scrutin, six mois après le délibéré par défaut) :
   bulletins retirés, sel du scrutin vidé, liens de vote fermés. Elle ne
   joue que si le rôle actif porte l'écriture, reste idempotente (ce qui
   est fait ne se refait pas) et journalise chaque geste dans
   `Suivi_Journal` (`expiration`, `purge-vote`).

## Utilisation

- Sans document Grist, un mode démonstration s'ouvre en ajoutant `?demo=1`
  à l'adresse (données fictives, rien n'est écrit).
- Le rôle ne se choisit plus : l'identité se lit du compte Grist
  (l'adresse du compte se détecte au chargement et se rattache d'elle-même
  à la ligne de secrétaire ou de membre qui porte ce courriel ; à défaut,
  le profil déclaré dans Paramètres fait foi). Le **secrétaire** mène la
  procédure et écrit ; le **directeur** voit l'avancement et les documents ;
  l'**agent** ne voit que l'état ; le **président** voit les documents
  finalisés de sa section.

## Accessibilité et qualité

- Conformité visée RGAA 4 / WCAG 2.1 AA : navigation clavier complète (onglets,
  modales à focus piégé, Échap pour fermer), libellés explicites associés aux
  champs, annonces d'état en région aria-live, icônes SVG monochromes
  (`v3/app/icons.js`), contrastes calculés en thème clair et sombre, cibles
  tactiles ≥ 24 px.
- Limite d'upload des pièces : `GRIST_MAX_UPLOAD_ATTACHMENT_MB` côté serveur
  Grist, pré-contrôlée côté widget avec un message clair au-delà.
- Auto-audit du code source à chaque push (`.github/workflows/qa.yml` exécute
  `node v3/audit.js`) : syntaxe et imports réels des modules, zéro information
  personnelle, zéro document de développement, cohérence du schéma, aria-labels
  des boutons, contrastes WCAG, taille du bundle.

## Limites

- Le widget exige l'accès **Complet** : sans lui, Grist ne délivre aucun
  jeton et l'outil ne peut ni lire ni écrire.
- Les pièces jointes voyagent avec le document : un dossier riche en PV
  scannés fait un document Grist lourd.
- La suppression d'une pièce passe par la corbeille ; le vidage définitif
  balaie toutes les pièces orphelines du document, jamais une seule.

## Licence

MIT — voir `LICENSE`.
