# Gestion des sections disciplinaires — grist-sd-agri

Outil de suivi des sections disciplinaires de l'enseignement supérieur
agricole public : affaires, formations de jugement, séances, décisions,
recours et génération des courriers, dans un document Grist. Suite de
l'outil générique `grist-sd` (gelé en v2.3.2), resserrée à la procédure
agricole (R. 812-24-1 et s. du code rural et de la pêche maritime).

## Ce qu'il fait

- **Suivi des affaires** par section : usagers ou enseignants-chercheurs,
  d'établissement, d'école interne ou communes ; chronologie des actes,
  échéances et délais d'appel.
- **Séances** : convocations, composition, quorum, décisions.
- **Documents** : courriers, convocations, rapports et décisions générés
  depuis des trames ; rédaction libre ; registre des actes.
- **Reprise d'un tableur existant** : les données déjà saisies rejoignent
  l'outil par l'import (Réglages → Import des données).
- **Exports** : listes et données en CSV ou Excel, calendrier `.ics`,
  rapport d'activité.
- **Deux chartes** : neutre (le défaut) ou marque de l'État, à demander
  explicitement (Réglages → Charte graphique).

## Installation

1. Héberger le dépôt en HTTPS. Le plus simple : GitHub Pages
   (Settings → Pages → branche `main`, dossier racine).
2. Dans un document Grist : **Ajouter au widget → Personnalisé (Custom
   URL)**, coller l'adresse de la page, puis régler l'accès du widget sur
   **Complet (Full access)**.
3. À la première ouverture, initialiser l'établissement, puis reprendre les
   données existantes par l'import.

L'outil fonctionne aussi seul dans un onglet de navigateur (stockage local,
export et import JSON), sans document Grist.

## Utilisation

- Le **rôle** se règle dans l'outil : le secrétaire mène la procédure et
  écrit, la direction voit l'avancement, l'agent ne voit que l'état, le
  président voit les documents finalisés de sa section.
- Les données livrées avec l'application sont **fictives**.

## Limites

- Le widget exige l'accès **Complet** : sans lui, l'outil ne peut ni lire
  ni écrire dans le document.
- Les procédures décrites (sections, publics, tutelles) sont celles de
  l'enseignement supérieur agricole public ; hors ce périmètre, voir
  l'outil générique `grist-sd`.

## Licence

MIT — voir `LICENSE`.
