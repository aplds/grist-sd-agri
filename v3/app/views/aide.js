// Écran d'aide v3 : le guide de l'outil, court et à portée de clic.
// Quatre familles de réponses : l'interface (où est quoi), les rôles
// (qui voit quoi), la procédure disciplinaire (que faire, quand) et les
// documents (variables de trame, génération, exports). Une recherche
// filtre les sections à la frappe, accents et casse ignorés ; le
// dictionnaire des variables est recensé en bas, depuis generation.js.

import { h } from "../ui.js";
import { icone } from "../icons.js";
import { BALISES_TRAME, CHAMPS_LIBRES } from "../generation.js";

// Recherche pliée : accents et casse ignorés (même pliage que les
// sélecteurs à recherche).
function plie(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// Le guide. Chaque section : { id, titre, icone, blocs }. Chaque bloc :
// { t: intertitre, p: [paragraphes] } ou { t, ul: [items] }.
// Le bloc { dictionnaire: true } rend la table des variables.
const GUIDE = [
  {
    id: "prise", titre: "Prise en main", icone: "accueil",
    blocs: [
      { t: "L'écran", p: [
        "Le bandeau tient sur une ligne : la marque, les onglets (Affaires, Séances, Archives, Corbeille, Textes, Paramètres, Aide), le bouton Nouvelle affaire et votre identité. L'apparence suit Grist par défaut ; cliquez sur votre nom pour la régler (suivre Grist, clair ou sombre), réglage personnel gardé par votre navigateur. Les données du document se relisent toutes les vingt secondes : il n'y a plus de bouton Rafraîchir.",
      ] },
      { t: "Enregistrement immédiat", p: [
        "Tout ce qui se saisit s'enregistre dès la validation du champ : il n'y a pas de bouton Enregistrer, et rien ne se perd en changeant d'onglet.",
      ] },
      { t: "Les listes et la recherche", p: [
        "Le pipeline des affaires se filtre à la frappe : numéro, nom, INE.",
        "Les menus déroulants chargés (personnes, affaires, sections, trames) s'ouvrent sur un champ de recherche : tapez quelques lettres, les accents et la casse ne comptent pas ; les flèches désignent, Entrée choisit, Échap referme. Sous une douzaine de valeurs, le menu reste ordinaire.",
      ] },
      { t: "Les exports", p: [
        "Chaque liste porte un bouton Exporter : ce qui s'affiche est ce qui part, filtres compris. Cinq formats : CSV, Excel, PDF (impression), Word, OpenDocument.",
      ] },
      { t: "La démo", p: [
        "L'adresse avec ?demo=1 ouvre l'outil sur des données d'exemple, en mémoire : rien n'est écrit, tout disparaît à la fermeture de l'onglet.",
      ] },
    ],
  },
  {
    id: "roles", titre: "Les rôles", icone: "grille",
    blocs: [
      { t: "Secrétaire", p: [
        "Le secrétariat écrit tout : affaires, actes, séances, documents, réglages. C'est le seul rôle qui voit la corbeille et les Paramètres.",
      ] },
      { t: "Administration", p: [
        "L'administration (directeur, agent) ne passe plus par le back-office : chaque affaire lui ouvre le portail public, à un lien privé qui ne montre que son dossier.",
      ] },
      { t: "Président", p: [
        "La présidence lit les affaires de ses sections, ouvre les documents finalisés et participe à la messagerie du dossier.",
      ] },
      { t: "Le périmètre", p: [
        "Chaque rôle ne voit que les sections qui lui sont ouvertes. L'attribution des affaires (Paramètres) peut de plus restreindre le pipeline d'un secrétaire à ses seules affaires.",
      ] },
    ],
  },
  {
    id: "procedure", titre: "La procédure disciplinaire, de bout en bout", icone: "doc",
    blocs: [
      { t: "1. Enregistrer la saisine", p: [
        "Bouton Nouvelle affaire : le poursuivi, le motif, la section. L'affaire reçoit son numéro, sa première échéance, et rejoint la colonne À instruire du pipeline.",
      ] },
      { t: "2. Instruire", p: [
        "Sur la fiche, la chronologie porte chaque acte (désignation du rapporteur, commission d'instruction, supplément d'instruction...) : le passé en haut, le futur en bas ; en cas d'erreur, chaque acte se corrige ou se retire sur place. Les pièces se déposent dans le dossier ; les contrôles de régularité signalent ce qui manque ; l'échéancier se recalcule à chaque acte.",
      ] },
      { t: "3. Préparer la séance", p: [
        "Onglet Séances, ou bouton Programmer la séance d'examen sur la fiche : date, type, lieu. La composition se tient sur la fiche de l'affaire : membres, rôles, présences, récusations, remplacements ; le quorum se calcule de lui-même sur les séances de jugement (examen, audience, délibéré) ; les convocations s'impriment depuis la séance.",
      ] },
      { t: "4. Juger", p: [
        "L'atelier de décision, sur la fiche, rédige la décision : nature, sanction, motifs, énoncés. Plusieurs affaires jugées ensemble se joignent (carte Jonction) : la décision commune se rend depuis l'affaire de tête, et les jointes la mentionnent.",
      ] },
      { t: "5. Notifier", p: [
        "La décision rendue, l'acte de notification fait passer l'affaire en À notifier, puis en Notifiée. Le délai de recours court ; à son terme, l'affaire bascule seule dans les Archives.",
      ] },
      { t: "6. Les textes", p: [
        "L'onglet Textes garde à portée le droit applicable : décret, règlement intérieur, code, charte.",
      ] },
    ],
  },
  {
    id: "dossier", titre: "Le dossier d'affaire", icone: "dossier",
    blocs: [
      { t: "La fiche", p: [
        "Cinq rubriques en onglets : Déroulé (la chronologie des actes), Jugement (commission, délibéré, décisions, recours, jonction), Dossier (pièces et documents, dépôts en ligne), Régularité (les contrôles), Communication (suivi en ligne, contacts). La discussion du dossier vit dans la fenêtre flottante, en bas de l'écran.",
      ] },
      { t: "Les pièces", p: [
        "Chaque pièce se dépose avec sa nature et sa date. Mise de côté, elle rejoint la corbeille : récupérable tant que la corbeille n'est pas vidée. Le vidage, seul geste définitif, ne se fait jamais tout seul.",
      ] },
      { t: "Les documents", p: [
        "Générés depuis les trames, relus et corrigés sur place, exportés en Word, OpenDocument ou PDF, anonymisables pour les commissions d'appel.",
      ] },
      { t: "La messagerie", p: [
        "La fenêtre de discussion, en bas à droite, relie le secrétariat et la présidence le temps du dossier. Chaque message est horodaté ; les vôtres se modifient et se suppriment au survol. Hors d'un dossier, la fenêtre devient l'assistant IA.",
      ] },
    ],
  },
  {
    id: "documents", titre: "Documents et trames", icone: "doc",
    blocs: [
      { t: "Générer un document", p: [
        "Sur la fiche, bouton Document : la trame choisie, les champs libres demandés le cas échéant, et le document s'ouvre dans l'éditeur.",
      ] },
      { t: "Les variables", p: [
        "Les trames s'écrivent avec des balises, recensées dans le dictionnaire plus bas. Elles se remplissent à la génération avec l'affaire, la séance, la décision et l'établissement.",
      ] },
      { t: "Les champs libres", p: [
        "Trois champs ne se remplissent qu'au moment d'écrire le document : les compléments libres, la date à écrire et la date butoir d'instruction.",
      ] },
      { t: "L'anonymat", p: [
        "À l'export, la case Anonymisé remplace le poursuivi et ses proches par des pseudonymes (A. B., B. C.) ; le secrétariat, lui, reste nommé.",
      ] },
    ],
  },
  {
    id: "variables", titre: "Dictionnaire des variables de trame", icone: "variable",
    blocs: [
      { t: null, p: [
        "Chaque balise s'écrit dans le corps d'une trame ; la génération la remplace par sa valeur, prise dans l'affaire, la séance, la décision ou l'établissement.",
      ], dictionnaire: true },
    ],
  },
  {
    id: "reglages", titre: "Réglages et données", icone: "parametres",
    blocs: [
      { t: "Les réglages", p: [
        "Paramètres, une page à la fois : sections et membres, personnes, secrétaires, attribution des affaires, destinataires, suivi des décisions, trames, établissement, rapport d'activité, données, import, profil.",
      ] },
      { t: "Le registre des actes", p: [
        "Les décisions numérotées par section et par année : une série continue, vérifiable, exportable. Le numéro suit le prononcé ; il n'est jamais réutilisé.",
      ] },
      { t: "Sauvegarder", p: [
        "Page Données : export complet du document (JSON, classeur Excel, CSV table par table) et import pour restaurer ou compléter.",
      ] },
    ],
  },
];

// La table du dictionnaire : les balises de trame, puis les champs libres.
function tableDictionnaire() {
  const libres = Object.entries(CHAMPS_LIBRES).map(([cle, spec]) => ({ balise: "{" + cle + "}", label: spec.label + " (rempli à la génération)" }));
  const toutes = [...BALISES_TRAME, ...libres];
  return h("table", { class: "tableau", id: "tableau-variables" },
    h("thead", {}, h("tr", {}, h("th", {}, "Balise"), h("th", {}, "Ce qu'elle écrit"))),
    h("tbody", {}, ...toutes.map((b) => h("tr", {},
      h("td", { class: "mono", style: "white-space:nowrap" }, b.balise),
      h("td", {}, b.label)))));
}

// Le corps d'une section : intertitres, paragraphes, listes, dictionnaire.
function corpsDe(section) {
  const out = [];
  for (const b of section.blocs) {
    if (b.t) out.push(h("h3", { class: "aide-intertitre" }, b.t));
    for (const p of (b.p || [])) out.push(h("p", {}, p));
    if (b.dictionnaire) out.push(tableDictionnaire());
  }
  return out;
}

// La recherche de l'aide survit aux re-rendus et repart à vide à chaque
// entrée dans la vue, comme celle du pipeline.
let recherche = "";

export function renderAide(cont, ctx) {
  recherche = "";
  cont.append(h("div", { class: "page-head" },
    h("div", {},
      h("h1", {}, "Aide"),
      h("p", { class: "muted" },
        "Le guide de Cérès : l'interface, les rôles, la procédure disciplinaire et les documents. La recherche filtre les sections, accents et casse ignorés."))));

  const champ = h("input", {
    type: "search", id: "aide-recherche",
    placeholder: "Rechercher dans l'aide…",
    "aria-label": "Rechercher dans l'aide",
  });
  champ.addEventListener("input", () => { recherche = champ.value.trim(); dessine(); });
  cont.append(h("div", { class: "barre-filtres" }, champ));

  const zone = h("div", { id: "aide-sections" });
  cont.append(zone);

  function dessine() {
    zone.replaceChildren();
    const q = plie(recherche);
    let visibles = 0;
    for (const section of GUIDE) {
      const corps = h("div", { class: "aide-corps" }, ...corpsDe(section));
      const details = h("details", { class: "aide-sec", id: "aide-sec-" + section.id },
        h("summary", {},
          icone(section.icone),
          h("span", {}, section.titre),
          h("span", { class: "aide-chev", "aria-hidden": "true" }, icone("chevron"))),
        corps);
      if (q) {
        const texte = plie(details.textContent || "");
        if (!texte.includes(q)) { details.style.display = "none"; continue; }
        details.open = true;
      }
      visibles += 1;
      zone.append(details);
    }
    if (q && !visibles) {
      zone.append(h("p", { class: "vide", id: "aide-vide" },
        "Aucune section ne répond à cette recherche."));
    }
  }
  dessine();
}
