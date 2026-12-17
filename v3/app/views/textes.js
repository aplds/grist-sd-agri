// Textes applicables v3 : le droit de la discipline dans l'enseignement
// supérieur agricole public, présenté par thème (parties), avec chapeaux
// explicatifs, notes d'adaptation et recherche plein texte. La première
// instance d'abord : les voies de recours (CNESERAAV) restent consultables
// mais en retrait — la section instruit avant le tribunal administratif
// et avant le conseil national.

import { h, fmtDate } from "../ui.js";
import { META, PARTIES } from "../textes/discipline.js";

// Ordre de lecture : ce dont la section vit chaque jour d'abord (cadre,
// procédures, sanctions), les voies de recours en dernier.
const ORDRE = ["cadre", "usagers", "ec", "sanctions", "appel"];
// Parties utiles pour mémoire seulement : compétence d'une autre
// juridiction (le CNESERAAV statuant en matière disciplinaire).
const SECONDAIRES = new Set(["appel"]);
const PARTIES_TRIEES = [...PARTIES].sort(
  (a, b) => ORDRE.indexOf(a.id) - ORDRE.indexOf(b.id)
);

// La requête survit aux navigations entre parties (elle vit dans le module).
let requete = "";

// Plage des diacritiques combinants (U+0300 à U+036F), construite sans
// séquence d'échappement pour rester lisible dans le dépôt.
const SANS_DIACRITIQUES = new RegExp("[" + String.fromCharCode(0x0300) + "-" + String.fromCharCode(0x036f) + "]", "g");
const SAUT = String.fromCharCode(10);

const norm = (s) => String(s || "").normalize("NFD").replace(SANS_DIACRITIQUES, "").toLowerCase();

export function renderTextes(cont, ctx) {
  // Toute navigation (changement de hash) repart d'une liste complète :
  // la requête ne survit qu'au fil de la saisie, sans re-rendu global.
  requete = "";
  const idPartie = (location.hash.split("/")[2] || "").split("?")[0];
  const partie = PARTIES_TRIEES.find((p) => p.id === idPartie) || null;

  const champ = h("input", {
    type: "search",
    id: "textes-recherche",
    placeholder: "Rechercher dans les textes…",
    value: requete || null,
    "aria-label": "Recherche plein texte",
  });
  champ.addEventListener("input", () => { requete = champ.value.trim(); dessine(); });

  cont.append(h("div", { class: "page-head" },
    h("div", {},
      h("h1", {}, "Textes applicables"),
      h("p", { class: "muted" },
        "Le droit de la discipline dans l'enseignement supérieur agricole public, présenté par thème. ",
        "Versions en vigueur au " + fmtDate(META.maj) + ", source " + META.source + ".")),
    h("div", { class: "page-head-actions" }, champ)));

  const vaVers = (id) => {
    requete = "";
    champ.value = "";
    location.hash = id ? "#/textes/" + id : "#/textes";
  };

  const nav = h("nav", { class: "textes-nav", "aria-label": "Parties" },
    h("button", {
      class: "textes-nav-item" + (!partie ? " actif" : ""),
      "aria-current": !partie ? "page" : null,
      onclick: () => vaVers(null),
    }, "Sommaire"),
    ...PARTIES_TRIEES.map((p) => h("button", {
      class: "textes-nav-item" + (partie && partie.id === p.id ? " actif" : "") + (SECONDAIRES.has(p.id) ? " textes-nav-secondaire" : ""),
      "aria-current": partie && partie.id === p.id ? "page" : null,
      onclick: () => vaVers(p.id),
    }, p.titre, SECONDAIRES.has(p.id) ? h("small", { class: "muted" }, "pour mémoire") : null)));

  const zone = h("div", { id: "textes-zone" });
  cont.append(h("div", { class: "textes-layout" }, nav, zone));

  function dessine() {
    if (requete) dessineRecherche(zone);
    else if (partie) dessinePartie(zone, partie);
    else dessineSommaire(zone);
  }
  dessine();
}

function dessineSommaire(zone) {
  zone.replaceChildren(
    h("p", { class: "muted petit" }, META.avertissement),
    h("div", { class: "textes-sommaire-grille" },
      ...PARTIES_TRIEES.map((p) => h("section", {
        class: "carte textes-sommaire" + (SECONDAIRES.has(p.id) ? " textes-secondaire" : ""),
      },
        h("div", { style: "display:flex;gap:0.6rem;align-items:baseline;flex-wrap:wrap" },
          h("h2", { style: "margin:0" }, p.titre),
          SECONDAIRES.has(p.id)
            ? h("span", { class: "badge badge-neutre" }, "pour mémoire")
            : null),
        h("p", { class: "textes-chapeau" }, p.chapeau),
        h("button", {
          class: "btn btn-secondaire btn-petit",
          onclick: () => { location.hash = "#/textes/" + p.id; },
        }, "Ouvrir")))));
}

function dessinePartie(zone, partie) {
  zone.replaceChildren(
    h("h2", { class: "textes-titre" }, partie.titre),
    SECONDAIRES.has(partie.id)
      ? h("p", { class: "textes-chapeau" },
          "Pour mémoire : cette partie décrit une compétence exercée par une autre juridiction. ",
          "Elle est consultable mais ne concerne pas l'instruction en première instance.")
      : null,
    h("p", { class: "textes-chapeau" }, partie.chapeau),
    h("p", { class: "muted petit" }, META.avertissement),
    ...partie.groupes.flatMap((g) => [
      h("h3", { class: "textes-groupe" }, g.titre),
      ...g.articles.map((a) => carte(a)),
    ]));
}

function dessineRecherche(zone) {
  const q = norm(requete);
  const resultats = [];
  for (const p of PARTIES_TRIEES) {
    for (const g of p.groupes) {
      for (const a of g.articles) {
        if (norm(a.ref + " " + a.texte + " " + (a.note || "")).includes(q)) resultats.push([p, a]);
      }
    }
  }
  const n = resultats.length;
  zone.replaceChildren(
    h("p", { class: "muted" },
      n + " texte" + (n > 1 ? "s" : "") + " correspond" + (n > 1 ? "ent" : "") + " à « " + requete + " »."),
    ...(n
      ? resultats.map(([p, a]) => carte(a, p.titre))
      : [h("p", { class: "vide" }, "Aucun texte ne correspond.")]));
}

// Carte d'article : badge de code, référence, étiquette de section source,
// texte intégral paragraphe par paragraphe, note d'adaptation le cas échéant.
function carte(a, etiquette) {
  return h("article", { class: "carte textes-article" },
    h("div", { class: "textes-article-tete" },
      h("span", { class: "badge badge-neutre mono" }, a.code),
      h("span", { class: "textes-ref mono" }, a.ref),
      a.section ? h("span", { class: "muted petit" }, a.section) : null,
      etiquette ? h("span", { class: "muted petit", style: "margin-left:auto" }, etiquette) : null),
    h("div", { class: "textes-texte" },
      ...a.texte.split(SAUT).filter(Boolean).map((p) => h("p", {}, p))),
    a.note ? h("p", { class: "textes-note" }, h("strong", {}, "Note. "), a.note) : null);
}
