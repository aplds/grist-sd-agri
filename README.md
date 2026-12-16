# Sections disciplinaires — grist-sd-agri

Outil de suivi des sections disciplinaires de l'enseignement supérieur
agricole public (R. 812-24-1 et s. du code rural et de la pêche maritime,
R. 811-11 et s. du code de l'éducation, R. 712-11 et s.) : affaires, actes,
séances, décisions, documents et pièces, dans un document Grist.

> **Version 3, en développement, sur cette branche.** La version 2, en usage
> au quotidien, vit sur la branche `main`.

## Ce qu'il fait

- **File des affaires** par section, triée par prochaine échéance ; l'état
  d'une affaire n'est jamais saisi à la main, il découle des actes.
- **Fiche d'affaire** : chronologie des actes, décisions, documents générés,
  pièces du dossier.
- **Séances** : préparation, quorum et effectifs légaux, commission par
  affaire.
- **Génération documentaire** : trames (saisine, convocation, décision...),
  aperçu en direct, champs libres, export Word, brouillons figés.
- **Pièces jointes** : dépôt de fichiers dans le document, téléchargement,
  corbeille avec restauration, vidage définitif volontaire.
- **Discussion du dossier** : messagerie interne au fil de chaque affaire,
  entre le secrétariat et la présidence de section.
- **Textes applicables** : le droit de la discipline (code rural et code
  de l'éducation rendu applicable par renvoi), présenté par thème avec
  notes d'adaptation et recherche plein texte.
- **Archives** par année, **rôles** : secrétaire, directeur, agent,
  président.

## Installation

1. Héberger le dossier `v3/app/` en HTTPS (GitHub Pages, serveur interne).
2. Dans un document Grist : **Ajouter au widget → Personnalisé (Custom
   URL)**, coller l'adresse de la page, puis régler l'accès du widget sur
   **Complet (Full access)**.
3. À la première ouverture, cliquer **Initialiser l'établissement** : les
   tables et les données de départ (catalogues, trames, procédures) se créent.
   L'opération est sans risque et peut être relancée : elle ne recrée jamais
   ce qui existe déjà.

## Utilisation

- Sans document Grist, un mode démonstration s'ouvre en ajoutant `?demo=1`
  à l'adresse (données fictives, rien n'est écrit).
- Le rôle se choisit dans le bandeau : le **secrétaire** mène la procédure et
  écrit ; le **directeur** voit l'avancement et les documents ; l'**agent**
  ne voit que l'état ; le **président** voit les documents finalisés de sa
  section.

## Limites

- Le widget exige l'accès **Complet** : sans lui, Grist ne délivre aucun
  jeton et l'outil ne peut ni lire ni écrire.
- Les pièces jointes voyagent avec le document : un dossier riche en PV
  scannés fait un document Grist lourd.
- La suppression d'une pièce passe par la corbeille ; le vidage définitif
  balaie toutes les pièces orphelines du document, jamais une seule.

## Licence

MIT — voir `LICENSE`.
