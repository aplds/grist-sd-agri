// Écran d'affaires v3 : le pipeline du greffe. Les affaires actives du
// périmètre s'étalent dans quatre colonnes d'état (à instruire, en
// examen, à notifier, notifiées) ; ce qui croupit dans une colonne se
// voit immédiatement. Chaque carte porte son prochain geste et son
// échéancier ; une recherche filtre sur numéro, nom et INE.

import { h, badgeEtat, badgeEcheance, fmtDate } from "../ui.js";
import { roleActif, moiSecretaire, vueAccueil, setVueAccueil } from "../roles.js";
import { butoirInstruction } from "../controles.js";
import { suitProcedureR811_40 } from "../procedure.js";
import { barresHTML } from "../graphes.js";
import { boutonExportListe } from "../exports.js";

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
      h("p", { class: "muted" }, "Le pipeline du périmètre : chaque affaire avance en franchissant un acte.")),
    h("div", { class: "page-head-actions" },
      h("div", { class: "segmente", role: "group", "aria-label": "Lecture des affaires" },
        h("button", {
          class: "btn btn-petit " + (vueAccueil() === "pipeline" ? "actif" : "btn-secondaire"),
          onclick: () => { setVueAccueil("pipeline"); ctx.rend(); },
        }, "File des affaires"),
        h("button", {
          class: "btn btn-petit " + (vueAccueil() === "tableau" ? "actif" : "btn-secondaire"),
          onclick: () => { setVueAccueil("tableau"); ctx.rend(); },
        }, "Tableau de bord")))));

  if (vueAccueil() === "tableau") { renderTableauBord(cont, ctx); return; }

  const champ = h("input", {
    type: "search", id: "affaires-recherche",
    placeholder: "Rechercher : numéro, nom, INE…",
    "aria-label": "Rechercher une affaire",
  });
  champ.addEventListener("input", () => { recherche = champ.value.trim(); dessine(); });
  cont.append(h("div", { class: "barre-filtres" }, champ,
    boutonExportListe({
      id: "btn-export-affaires",
      titre: "Affaires",
      sousTitre: "Pipeline des affaires actives",
      nomFichier: "affaires",
      donnees: () => {
        const liste = actives(store, sections).filter((a) => correspond(a, store));
        return {
          colonnes: ["Numéro", "Poursuivi", "INE", "État", "Prochaine action", "Échéance", "Section"],
          lignes: liste.map((a) => {
            const p = a.fields.Poursuivi ? store.personne(a.fields.Poursuivi) : null;
            return [
              a.fields.Numero || "",
              store.nomPersonne(a.fields.Poursuivi),
              p && p.fields.INE ? String(p.fields.INE) : "",
              a.fields.Etat || "",
              a.fields.Prochaine_action || "",
              fmtDate(a.fields.Prochaine_echeance),
              nomSection(a, sections),
            ];
          }),
        };
      },
    })));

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
  // Jonction : badge discret sur la carte (tête ou jointe).
  let badgeJonction = null;
  for (const j of ctx.store.table("Jonctions")) {
    const brutes = j.fields.Affaires_jointes || [];
    const liste = Array.isArray(brutes) ? (brutes[0] === "L" ? brutes.slice(1) : brutes) : [];
    const ids = [Number(j.fields.Affaire_de_tete), ...liste.map(Number)];
    if (ids.includes(Number(a.id))) {
      badgeJonction = h("span", { class: "badge badge-neutre" },
        Number(j.fields.Affaire_de_tete) === Number(a.id) ? "Jonction (tête)" : "Jonction");
      break;
    }
  }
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
    badgeEtat(f.Etat),
    badgeJonction);
}

function ouvre(a, ctx) { ctx.navigue("#/affaire/" + a.id); }

/* ---- Tableau de bord : la synthèse du périmètre, d'un coup d'œil ---- */

function comptePar(entrees) {
  const comptes = {};
  for (const e of entrees) comptes[e] = (comptes[e] || 0) + 1;
  return Object.entries(comptes).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), "fr"));
}

function renderTableauBord(cont, ctx) {
  const { store } = ctx;
  const sections = ctx.sectionsVisibles;
  const ids = sections.map((s) => s.id);
  const toutes = actives(store, sections);
  const annee = new Date().getFullYear();
  const aujourdhui = new Date().toISOString().slice(0, 10);

  const aInstruire = toutes.filter((a) => familleColonne(a) === "instruire");
  const aNotifier = toutes.filter((a) => familleColonne(a) === "notifier");
  const seancesAVenir = store.seances()
    .filter((s) => ids.includes(s.fields.Section) && s.fields.Date && String(s.fields.Date).slice(0, 10) >= aujourdhui)
    .sort((a, b) => String(a.fields.Date).localeCompare(String(b.fields.Date)));
  const decisionsAnnee = store.table("Decisions").filter((d) =>
    String(d.fields.Date_prononcement || d.fields.Date_notification || "").startsWith(String(annee)));

  // Clôtures d'instruction : la date butoir approche (J–15) ou est
  // dépassée. La procédure simplifiée R. 811-40 n'a pas de terme
  // d'instruction à afficher ici.
  const clotures = [];
  for (const a of toutes) {
    if (suitProcedureR811_40(a.fields)) continue;
    const b = butoirInstruction(store, a);
    if (b && b.jours !== null && b.jours <= 15) clotures.push({ affaire: a, butoir: b });
  }
  clotures.sort((a, b) => a.butoir.jours - b.butoir.jours);

  // Délai moyen du jugement : de l'enregistrement au prononcé, sur
  // toutes les décisions du document qui portent les deux dates.
  const delais = [];
  for (const d of store.table("Decisions")) {
    const aff = d.fields.Affaire ? store.parId("Affaires", d.fields.Affaire) : null;
    const dep = aff && aff.fields.Date_enregistrement;
    if (dep && d.fields.Date_prononcement) {
      delais.push(Math.round((new Date(d.fields.Date_prononcement) - new Date(dep)) / 86400000));
    }
  }
  const delaiMoyen = delais.length ? Math.round(delais.reduce((s, x) => s + x, 0) / delais.length) : null;

  // Indicateurs : ce qui se clique ouvre la vue qui permet d'agir.
  const versPipeline = (libelle, nombre, sous) => h("button", {
    class: "tdb-indicateur",
    onclick: () => { setVueAccueil("pipeline"); ctx.rend(); },
  },
    h("span", { class: "tdb-nombre mono" }, String(nombre)),
    h("span", { class: "tdb-libelle" }, libelle),
    sous ? h("span", { class: "tdb-sous" }, sous) : null);
  const indicateur = (libelle, nombre, sous, href) => {
    const corps = [
      h("span", { class: "tdb-nombre mono" }, String(nombre)),
      h("span", { class: "tdb-libelle" }, libelle),
      sous ? h("span", { class: "tdb-sous" }, sous) : null];
    return href
      ? h("a", { class: "tdb-indicateur", href }, ...corps)
      : h("div", { class: "tdb-indicateur" }, ...corps);
  };
  cont.append(h("div", { class: "tdb-indicateurs", id: "tdb-indicateurs" },
    versPipeline("Affaires suivies", toutes.length, "actives dans le périmètre"),
    versPipeline("À instruire", aInstruire.length, "saisine, rapport, instruction"),
    versPipeline("À notifier", aNotifier.length, "décision rendue à notifier"),
    indicateur("Séances à venir", seancesAVenir.length, "programmées", "#/seances"),
    roleActif().parametres
      ? indicateur("Décisions rendues", decisionsAnnee.length, "en " + annee, "#/parametres/decisions")
      : indicateur("Décisions rendues", decisionsAnnee.length, "en " + annee),
    versPipeline("Clôtures d'instruction", clotures.length, "terme à quinze jours ou dépassé"),
    indicateur("Délai moyen", delaiMoyen === null ? "—" : delaiMoyen + " j", "de l'enregistrement au prononcé")));

  const panneauClotures = h("section", { class: "carte", id: "panneau-clotures" },
    h("h3", { class: "titre-bloc" }, "Clôtures d'instruction"),
    clotures.length
      ? h("ul", { class: "liste-nue" }, ...clotures.map(({ affaire, butoir }) => h("li", {},
          h("a", { href: "#/affaire/" + affaire.id }, affaire.fields.Numero || "Affaire"),
          " ", badgeEcheance(butoir.butoir),
          butoir.prolongee ? h("span", { class: "muted petit" }, " (prolongée)") : null)))
      : h("p", { class: "vide" }, "Aucune instruction à clore dans les quinze jours."));

  const panneauSeances = h("section", { class: "carte", id: "panneau-prochaines-seances" },
    h("h3", { class: "titre-bloc" }, "Prochaines séances"),
    seancesAVenir.length
      ? h("ul", { class: "liste-nue" }, ...seancesAVenir.slice(0, 5).map((s) => h("li", {},
          h("a", { href: "#/seance/" + s.id }, fmtDate(s.fields.Date)),
          " — " + (s.fields.Type || "Séance") + " · " + store.structureSection(s.fields.Section))))
      : h("p", { class: "vide" }, "Aucune séance à venir."));

  cont.append(h("div", { class: "agenda-panneaux" }, panneauClotures, panneauSeances));

  const parEtat = comptePar(toutes.map((a) => a.fields.Etat || "—"));
  cont.append(h("section", { class: "carte", id: "panneau-etats" },
    h("h3", { class: "titre-bloc" }, "Répartition par état"),
    barresHTML(parEtat.map(([k, n]) => ({ label: k, valeur: n })), "barres-etats")));
}
