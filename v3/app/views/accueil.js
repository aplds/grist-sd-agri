// Écran d'affaires v3 : la file et l'aperçu. Les affaires actives du
// périmètre forment une file triée par échéance (colonne de gauche) ;
// celle qui est sélectionnée s'aperçoit à droite, et le bouton « Accéder
// au dossier » ouvre la fiche complète. Une recherche filtre sur numéro,
// nom et INE ; les filtres d'état reprennent les quatre familles de
// l'ancien pipeline. Les affaires archivées restent dans Archives.

import { h, badgeEtat, badgeEcheance, fmtDate, joursRestes } from "../ui.js";
import { roleActif, moiSecretaire, vueAccueil, setVueAccueil } from "../roles.js";
import { butoirInstruction } from "../controles.js";
import { suitProcedureR811_40 } from "../procedure.js";
import { barresHTML } from "../graphes.js";
import { boutonExportListe } from "../exports.js";
import { icone } from "../icons.js";

const ETATS_EXAMEN = ["Examen", "Audience", "Délibéré"];
const ETATS_NOTIFIER = ["Décision rendue", "Homologation"];
const ETATS_NOTIFIEES = ["Notifiée", "Appel"];

// Les filtres d'état de la file : les quatre familles de l'ancien
// pipeline, plus « Toutes ».
const FILTRES = [
  { id: "toutes", libelle: "Toutes" },
  { id: "instruire", libelle: "À instruire" },
  { id: "examen", libelle: "En examen" },
  { id: "notifier", libelle: "À notifier" },
  { id: "notifiees", libelle: "Notifiées" },
];

// La recherche, le filtre et la sélection survivent aux re-rendus de la
// zone (ils vivent dans le module) et repartent à vide à chaque entrée
// dans la vue.
let recherche = "";
let filtre = "toutes";
let selection = null;

function familleColonne(a) {
  const e = a.fields.Etat || "";
  if (ETATS_EXAMEN.includes(e)) return "examen";
  if (ETATS_NOTIFIER.includes(e)) return "notifier";
  if (ETATS_NOTIFIEES.includes(e)) return "notifiees";
  return "instruire";
}

// Attribution : un secrétaire déclaré titulaire d'affaires (Paramètres,
// Attribution des affaires) ne voit dans la file que les siennes.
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

// Date courte pour la frise : JJ/MM l'année courante, JJ/MM/AAAA sinon.
function fmtDateCourte(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return fmtDate(iso);
  return m[1] === String(new Date().getFullYear()) ? m[3] + "/" + m[2] : m[3] + "/" + m[2] + "/" + m[1];
}

// Badge d'échéance de la file et de l'aperçu : même lecture que
// badgeEcheance (ui.js), sans la police à chasse fixe.
function badgeEcheanceFile(iso) {
  if (!iso) return null;
  const j = joursRestes(iso);
  const cls = j < 0 || j <= 7 ? "badge-rouge" : j <= 15 ? "badge-orange" : "badge-neutre";
  const suffixe = j < 0 ? " (échéue)" : j <= 30 ? " (J–" + j + ")" : "";
  return h("span", { class: "badge " + cls }, fmtDate(iso) + suffixe);
}

// La liste affichée, tous filtres confondus (recherche + état) : c'est
// aussi celle que l'export embarque.
function listeFiltree(store, sections) {
  return actives(store, sections).filter(
    (a) => correspond(a, store) && (filtre === "toutes" || familleColonne(a) === filtre));
}

export function renderAccueil(cont, ctx) {
  const { store } = ctx;
  const sections = ctx.sectionsVisibles;
  if (!sections.length) {
    cont.append(h("p", { class: "vide" }, "Aucune section dans le périmètre de ce rôle."));
    return;
  }
  recherche = "";
  filtre = "toutes";
  selection = null;

  cont.append(h("div", { class: "page-head" },
    h("div", {},
      h("h1", {}, "Affaires"),
      h("p", { class: "muted" }, "La file du périmètre à gauche, l'aperçu de l'affaire choisie à droite.")),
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
      sousTitre: "File des affaires actives",
      nomFichier: "affaires",
      donnees: () => {
        const liste = listeFiltree(store, sections);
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

  function dessine() { dessineFile(zone, ctx, dessine); }
  dessine();
}

/* ---- La file et l'aperçu : deux colonnes, un tiers / deux tiers ---- */

function dessineFile(zone, ctx, redessine) {
  const { store } = ctx;
  const sections = ctx.sectionsVisibles;
  zone.replaceChildren();

  const toutes = actives(store, sections);
  const liste = listeFiltree(store, sections);
  const courante = (selection && liste.find((a) => Number(a.id) === Number(selection))) || liste[0] || null;
  if (courante) selection = courante.id;

  zone.append(h("div", { class: "accueil-deux-colonnes" },
    colonneFile(toutes, liste, courante, ctx, redessine),
    courante
      ? apercuAffaire(courante, ctx)
      : h("section", { class: "apercu apercu-vide", id: "apercu-affaire" },
        h("p", { class: "muted" }, toutes.length
          ? "Aucune affaire ne correspond aux filtres."
          : "Aucune affaire active : le périmètre est à jour."))));
}

function colonneFile(toutes, liste, courante, ctx, redessine) {
  const boite = h("aside", { class: "accueil-file", "aria-label": "File des affaires" });

  const attribuees = mesAttribuees(ctx.store);
  if (attribuees) {
    const nom = ctx.store.champ("Secretaires", moiSecretaire(), "NOM");
    boite.append(h("p", { class: "muted petit", id: "note-attribution" },
      "File limitée à vos affaires attribuées (" + attribuees.size + (nom ? " · " + nom : "") + "). " +
      "La répartition se règle dans Paramètres, Attribution des affaires."));
  }

  boite.append(h("div", { class: "chips", role: "group", "aria-label": "Filtrer par état" },
    ...FILTRES.map((f) => h("button", {
      type: "button",
      class: "chip" + (filtre === f.id ? " actif" : ""),
      "aria-pressed": filtre === f.id ? "true" : "false",
      onclick: () => { filtre = f.id; redessine(); },
    }, f.libelle))));

  boite.append(h("div", { class: "file-affaires" },
    h("div", { class: "file-affaires-tete" },
      h("span", {}, liste.length + " affaire" + (liste.length > 1 ? "s" : "") +
        " active" + (liste.length > 1 ? "s" : "")),
      h("span", {}, toutes.length ? "triées par échéance" : "")),
    h("div", { class: "file-affaires-corps" },
      !toutes.length
        ? h("p", { class: "file-affaires-vide" }, "Aucune affaire active : le périmètre est à jour.")
        : !liste.length
          ? h("p", { class: "file-affaires-vide" }, "Aucune affaire ne correspond.")
          : liste.map((a) => rangeeAffaire(a, courante, ctx, redessine))),
    h("div", { class: "file-affaires-pied" }, "Les affaires archivées restent dans Archives.")));
  return boite;
}

function badgeJonctionPour(a, ctx) {
  for (const j of ctx.store.table("Jonctions")) {
    const brutes = j.fields.Affaires_jointes || [];
    const jointes = Array.isArray(brutes) ? (brutes[0] === "L" ? brutes.slice(1) : brutes) : [];
    const ids = [Number(j.fields.Affaire_de_tete), ...jointes.map(Number)];
    if (ids.includes(Number(a.id))) {
      return h("span", { class: "badge badge-neutre" },
        Number(j.fields.Affaire_de_tete) === Number(a.id) ? "Jonction (tête)" : "Jonction");
    }
  }
  return null;
}

function rangeeAffaire(a, courante, ctx, redessine) {
  const f = a.fields;
  const actif = courante && Number(courante.id) === Number(a.id);
  const nom = ctx.store.nomPersonne(f.Poursuivi) || f.Numero || "sans numéro";
  const sous = [f.Numero || "sans numéro", nomSection(a, ctx.sectionsVisibles), f.Resume_faits]
    .filter(Boolean).join(" · ");
  const badges = [badgeEtat(f.Etat), badgeJonctionPour(a, ctx)].filter(Boolean);
  return h("button", {
    type: "button",
    class: "rangee-affaire" + (actif ? " selectionnee" : ""),
    "aria-pressed": actif ? "true" : "false",
    "aria-label": "Afficher l'aperçu de " + (f.Numero || "l'affaire sans numéro") + ", " + nom,
    onclick: () => { selection = a.id; redessine(); },
  },
    h("div", { class: "rangee-affaire-tete" },
      h("span", { class: "rangee-affaire-nom" }, nom),
      badgeEcheanceFile(f.Prochaine_echeance) || h("span", { class: "muted petit" }, "pas d'échéance")),
    h("p", { class: "rangee-affaire-sous" }, sous),
    badges.length ? h("div", { class: "rangee-affaire-badges" }, ...badges) : null);
}

/* ---- L'aperçu : ce que le greffe lit avant d'ouvrir le dossier ---- */

function apercuAffaire(a, ctx) {
  const store = ctx.store;
  const f = a.fields;
  const p = f.Poursuivi ? store.personne(f.Poursuivi) : null;
  const section = nomSection(a, ctx.sectionsVisibles);

  const identite = [
    ["Poursuivi", [store.nomPersonne(f.Poursuivi) || "—", p && p.fields.Type, p && p.fields.Corps]
      .filter(Boolean).join(" · ")],
    p && p.fields.INE ? ["INE", String(p.fields.INE)] : null,
    ["Section", section || "—"],
    ["Voie de procédure", f.Voie_procedure || "—"],
    ["Auteur des poursuites", f.Auteur_poursuites || "—"],
    ["Enregistrée le", fmtDate(f.Date_enregistrement)],
  ].filter(Boolean);

  const nbActes = f.Nb_actes || 0;
  return h("section", {
    class: "apercu", id: "apercu-affaire",
    "aria-label": "Aperçu de l'affaire " + (f.Numero || "sans numéro"),
  },
    h("div", { class: "apercu-tete" },
      h("div", {},
        h("div", { class: "apercu-identite" },
          h("span", { class: "apercu-numero" }, f.Numero || "sans numéro"),
          badgeEtat(f.Etat),
          badgeEcheanceFile(f.Prochaine_echeance)),
        h("p", { class: "apercu-nom" }, store.nomPersonne(f.Poursuivi) || "Poursuivi non renseigné")),
      h("button", {
        type: "button", class: "btn", id: "btn-acceder-dossier",
        onclick: () => ouvre(a, ctx),
      }, icone("dossier"), "Accéder au dossier")),
    h("section", { class: "carte", id: "apercu-identite-saisine" },
      h("h3", { class: "titre-bloc" }, "Identité et saisine"),
      h("dl", { class: "apercu-lignes" },
        ...identite.flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]))),
    h("section", { class: "carte", id: "apercu-faits" },
      h("h3", { class: "titre-bloc" }, "Faits reprochés"),
      f.Categorie_faits
        ? h("p", { class: "apercu-faits-categorie" }, store.libelleCatalogue(f.Categorie_faits)) : null,
      f.Resume_faits
        ? h("p", { class: "apercu-faits-texte" }, f.Resume_faits)
        : h("p", { class: "vide" }, "Résumé des faits non renseigné.")),
    h("section", { class: "carte", id: "apercu-avancement" },
      h("h3", { class: "titre-bloc" }, "Avancement de la procédure"),
      friseAffaire(a, ctx)),
    h("section", { class: "carte", id: "apercu-prochain-geste" },
      h("h3", { class: "titre-bloc" }, "Prochain geste"),
      h("p", { class: "apercu-geste" },
        f.Prochaine_action && f.Prochaine_action !== "—"
          ? f.Prochaine_action
          : "Voie parcourue : l'affaire attend sa clôture."),
      h("p", { class: "apercu-geste-sous muted" },
        nbActes + " acte" + (nbActes > 1 ? "s" : "") + " enregistré" + (nbActes > 1 ? "s" : "") +
        " · prochaine échéance : " + (f.Prochaine_echeance ? fmtDate(f.Prochaine_echeance) : "aucune"))));
}

/* La frise raconte la voie : chaque étape porte la date de l'acte qui
   l'a franchie, rien d'autre. L'étape en cours est celle qu'attend le
   greffe (première non optionnelle après la dernière franchie, même
   lecture que la formule Prochaine_action) ; une étape dépassée sans
   acte dédié se marque sans date, les suivantes restent muettes. */
function friseAffaire(a, ctx) {
  const etapes = ctx.store.etapes(a.fields.Voie_procedure || "");
  if (!etapes.length) return h("p", { class: "vide" }, "Aucune étape déclarée pour cette voie.");

  // La plus ancienne date par type d'acte : c'est elle qui franchit l'étape.
  const dates = new Map();
  for (const acte of ctx.store.actes(a.id)) {
    const t = acte.fields.Type;
    const d = String(acte.fields.Date || "");
    if (d && (!dates.has(t) || d < dates.get(t))) dates.set(t, d);
  }

  let ordreFait = 0;
  for (const e of etapes) {
    if (dates.has(e.fields.Acte_declencheur)) ordreFait = Math.max(ordreFait, e.fields.Ordre || 0);
  }
  let courantPris = false;
  const lignes = etapes.map((e) => {
    const date = dates.get(e.fields.Acte_declencheur) || null;
    const ordre = e.fields.Ordre || 0;
    let statut = "avenir";
    if (date) statut = "fait";
    else if (ordre < ordreFait) statut = "sautee";
    else if (!courantPris && !e.fields.Optionnelle) { statut = "courant"; courantPris = true; }
    return { libelle: e.fields.Libelle || "?", date, statut };
  });

  const parcourue = (l) => l.statut === "fait" || l.statut === "sautee";
  const franchies = lignes.filter((l) => l.statut === "fait").length;
  const enCours = lignes.find((l) => l.statut === "courant");
  return h("div", {
    class: "frise", role: "img",
    "aria-label": "Avancement : " + franchies + " étape" + (franchies > 1 ? "s" : "") +
      " franchie" + (franchies > 1 ? "s" : "") + " sur " + lignes.length +
      (enCours ? ", en cours : " + enCours.libelle : ""),
  },
    ...lignes.map((l, i) => {
      const avant = i > 0 && parcourue(lignes[i - 1]) && (parcourue(l) || l.statut === "courant");
      const apres = i < lignes.length - 1 && parcourue(l) && (parcourue(lignes[i + 1]) || lignes[i + 1].statut === "courant");
      return h("div", { class: "frise-etape" },
        h("div", { class: "frise-ligne" },
          h("span", { class: "frise-segment" + (i === 0 ? " cache" : avant ? " passe" : "") }),
          h("span", { class: "frise-point " + l.statut },
            l.statut === "fait" ? h("span", { class: "frise-coeur" }) : null),
          h("span", { class: "frise-segment" + (i === lignes.length - 1 ? " cache" : apres ? " passe" : "") })),
        h("div", { class: "frise-texte" },
          h("span", { class: "frise-libelle" + (l.statut === "avenir" || l.statut === "sautee" ? " discret" : "") }, l.libelle),
          h("span", { class: "frise-date" }, l.date ? fmtDateCourte(l.date) : "\u00a0")));
    }));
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

