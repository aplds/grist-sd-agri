// Écran d'affaires v3 : le pipeline du greffe. Les affaires actives du
// périmètre s'étalent dans quatre colonnes d'état (à instruire, en
// examen, à notifier, notifiées) ; ce qui croupit dans une colonne se
// voit immédiatement. Chaque carte porte son prochain geste et son
// échéancier ; une recherche filtre sur numéro, nom et INE.

import { h, badgeEtat, badgeEcheance } from "../ui.js";
import { roleActif, moiSecretaire } from "../roles.js";

const ETATS_EXAMEN = ["Examen", "Audience", "Délibéré"];
const ETATS_NOTIFIER = ["Décision rendue", "Homologation"];
const ETATS_NOTIFIEES = ["Notifiée", "Appel"];

// Les quatre colonnes du pipeline, dans l'ordre de vie d'une affaire.
const COLONNES = [
  { id: "instruire", libelle: "À instruire", liseré: "neutre" },
  { id: "examen", libelle: "En examen", liseré: "bleu" },
  { id: "notifier", libelle: "À notifier", liseré: "orange" },
  { id: "notifiees", libelle: "Notifiées", liseré: "vert" },
];

// La recherche survit aux re-rendus de la liste (elle vit dans le
// module) et repart à vide à chaque entrée dans la vue.
let recherche = "";

function familleColonne(a) {
  const e = a.fields.Etat || "";
  if (ETATS_EXAMEN.includes(e)) return "examen";
  if (ETATS_NOTIFIER.includes(e)) return "notifier";
  if (ETATS_NOTIFIEES.includes(e)) return "notifiees";
  return "instruire";
}

// Attribution : un secrétaire déclaré titulaire d'affaires (Paramètres,
// Attribution des affaires) ne voit dans le pipeline que les siennes.
// Les autres rôles, et les secrétaires sans attribution, voient tout
// leur périmètre.
function mesAttribuees(store) {
  if (!roleActif().ecriture || !moiSecretaire()) return null;
  const lignes = store.table("Attributions").filter((t) => t.fields.Secretaire === moiSecretaire());
  return lignes.length ? new Set(lignes.map((t) => t.fields.Affaire)) : null;
}

function actives(store, sections) {
  const visibles = new Set(sections.map((s) => s.id));
  const attribuees = mesAttribuees(store);
  return store
    .affaires()
    .filter((a) => visibles.has(a.fields.Section) && !a.fields.Archivee && (!attribuees || attribuees.has(a.id)))
    .sort((a, b) => {
      const ea = a.fields.Prochaine_echeance || "9999";
      const eb = b.fields.Prochaine_echeance || "9999";
      return ea.localeCompare(eb) || String(a.fields.Numero || "").localeCompare(String(b.fields.Numero || ""));
    });
}

function correspond(a, store) {
  if (!recherche) return true;
  const q = recherche.toLowerCase();
  const p = a.fields.Poursuivi ? store.personne(a.fields.Poursuivi) : null;
  const cible = [
    a.fields.Numero || "",
    p ? (p.fields.Prenom || "") + " " + (p.fields.NOM || "") : "",
    p ? String(p.fields.INE || "") : "",
  ].join(" ").toLowerCase();
  return cible.includes(q);
}

function nomSection(a, sections) {
  const s = sections.find((x) => x.id === a.fields.Section);
  return s && s.fields.Structure ? s.fields.Structure : "";
}

export function renderAccueil(cont, ctx) {
  const { store } = ctx;
  const sections = ctx.sectionsVisibles;
  if (!sections.length) {
    cont.append(h("p", { class: "vide" }, "Aucune section dans le périmètre de ce rôle."));
    return;
  }
  recherche = "";

  cont.append(h("div", { class: "page-head" },
    h("div", {},
      h("h1", {}, "Affaires"),
      h("p", { class: "muted" }, "Le pipeline du périmètre : chaque affaire avance en franchissant un acte."))));

  const champ = h("input", {
    type: "search", id: "affaires-recherche",
    placeholder: "Rechercher : numéro, nom, INE…",
    "aria-label": "Rechercher une affaire",
  });
  champ.addEventListener("input", () => { recherche = champ.value.trim(); dessine(); });
  cont.append(h("div", { class: "barre-filtres" }, champ));

  const zone = h("div", { id: "zone-affaires" });
  cont.append(zone);

  function dessine() { dessinePipeline(zone, ctx); }
  dessine();
}

/* ---- Pipeline : quatre colonnes d'état ---- */

function dessinePipeline(zone, ctx) {
  const { store } = ctx;
  const sections = ctx.sectionsVisibles;
  zone.replaceChildren();

  const attribuees = mesAttribuees(store);
  if (attribuees) {
    const nom = store.champ("Secretaires", moiSecretaire(), "NOM");
    zone.append(h("p", { class: "muted petit", id: "note-attribution" },
      "Pipeline limité à vos affaires attribuées (" + attribuees.size + (nom ? " — " + nom : "") + "). " +
      "La répartition se règle dans Paramètres, Attribution des affaires."));
  }

  const toutes = actives(store, sections);
  if (!toutes.length) {
    zone.append(h("p", { class: "vide" }, "Aucune affaire active : le périmètre est à jour."));
    return;
  }
  const liste = toutes.filter((a) => correspond(a, store));
  if (!liste.length) {
    zone.append(h("p", { class: "vide" }, "Aucune affaire ne correspond à la recherche."));
    return;
  }

  const parColonne = new Map(COLONNES.map((c) => [c.id, []]));
  for (const a of liste) parColonne.get(familleColonne(a)).push(a);

  const boite = h("div", { class: "pipeline" });
  for (const c of COLONNES) {
    boite.append(colonnePipeline(c, parColonne.get(c.id), ctx));
  }
  zone.append(boite);
}

function colonnePipeline(col, affaires, ctx) {
  const corps = h("div", { class: "pipeline-corps" },
    ...affaires.map((a) => carteAffaire(a, ctx)));
  if (!affaires.length) {
    corps.append(h("p", { class: "pipeline-vide" }, "Rien par ici."));
  }
  return h("section", {
    class: "pipeline-col liseré-" + col.liseré,
    "aria-label": col.libelle + " : " + affaires.length + " affaire" + (affaires.length > 1 ? "s" : ""),
  },
    h("div", { class: "pipeline-tete" },
      h("span", { class: "pipeline-nom" }, col.libelle),
      h("span", { class: "pipeline-nombre mono" }, String(affaires.length))),
    corps);
}

function carteAffaire(a, ctx) {
  const f = a.fields;
  const p = f.Poursuivi ? ctx.store.personne(f.Poursuivi) : null;
  const section = nomSection(a, ctx.sectionsVisibles);
  const geste = f.Prochaine_action && f.Prochaine_action !== "—" ? f.Prochaine_action : "voie parcourue";
  return h("div", {
    class: "pipeline-carte carte-cliquable",
    onclick: () => ouvre(a, ctx), role: "link", tabindex: "0",
    "aria-label": "Ouvrir l'affaire " + (f.Numero || ""),
    onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ouvre(a, ctx); } },
  },
    h("div", { class: "pipeline-carte-tete" },
      h("span", { class: "pipeline-carte-nom" }, ctx.store.nomPersonne(f.Poursuivi) || f.Numero || "sans numéro"),
      badgeEcheance(f.Prochaine_echeance)),
    h("p", { class: "pipeline-carte-action" },
      geste + " · " + (f.Numero || "sans numéro") + (section ? " · " + section : "")),
    p && p.fields.INE ? h("p", { class: "pipeline-carte-sous" }, "INE " + p.fields.INE) : null,
    badgeEtat(f.Etat));
}

function ouvre(a, ctx) { ctx.navigue("#/affaire/" + a.id); }
