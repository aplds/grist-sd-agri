// Écran d'affaires v3 : la file et l'aperçu. Les affaires actives du
// périmètre forment une file triée par échéance (colonne de gauche) ;
// celle qui est sélectionnée s'aperçoit à droite, et le bouton « Accéder
// au dossier » ouvre la fiche complète. Une recherche filtre sur numéro,
// nom et INE ; les filtres d'état reprennent les quatre familles de
// l'ancien pipeline. Les affaires archivées restent dans Archives.

import { h, badgeEtat, fmtDate, joursRestes } from "../ui.js";
import { roleActif, moiSecretaire } from "../roles.js";
import { boutonExportListe } from "../exports.js";
import { icone } from "../icons.js";
import { raisonsAffaire } from "../notifs.js";

const ETATS_EXAMEN = ["Examen", "Supplément d'instruction", "Renvoi d'examen", "Audience", "Délibéré"];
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

export function actives(store, sections) {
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

  // Le compte des affaires et de celles qui attendent un geste (pastilles,
  // notifs.js) : rafraîchi à chaque dessin, au fil des rechargements.
  const compte = h("span", { id: "accueil-compte" });
  cont.append(h("div", { class: "page-head" },
    h("div", {},
      h("h1", {}, "Affaires"),
      h("p", { class: "muted" },
        "La file du périmètre à gauche, l'aperçu de l'affaire choisie à droite. ", compte))));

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

  function dessine() {
    const toutes = actives(store, sections);
    const attendues = toutes.filter((a) => raisonsAffaire(store, a).length).length;
    compte.textContent = toutes.length + " affaire" + (toutes.length > 1 ? "s" : "") +
      (attendues ? " · " + attendues + " attendent un geste" : "");
    dessineFile(zone, ctx, dessine);
  }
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
  // Raisons de veille (pastilles, notifs.js) : compteur + libellé,
  // après les badges d'état — le geste attendu se lit sur la ligne,
  // pas seulement sur l'onglet.
  const badges = [badgeEtat(f.Etat), badgeJonctionPour(a, ctx),
    ...raisonsAffaire(ctx.store, a).map((r) => h("span", { class: "rangee-notif" },
      h("span", { class: "notif" }, String(r.n)), r.libelle))].filter(Boolean);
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

  // Même lecture chronologique que la formule Etat : la dernière étape
  // franchie vient du dernier acte daté ; le renvoi d'examen (Retour_vers)
  // ramène la frise à l'étape visée, qui redevient l'étape courante.
  const declencheurs = new Map(etapes.map((e) => [e.fields.Acte_declencheur, e]));
  const ordreDe = (t) => (declencheurs.get(t) || { fields: {} }).fields.Ordre || 0;
  const actesDates = ctx.store.actes(a.id)
    .filter((x) => x.fields.Date && declencheurs.has(x.fields.Type))
    .sort((x, y) => String(x.fields.Date).localeCompare(String(y.fields.Date)) ||
      ordreDe(x.fields.Type) - ordreDe(y.fields.Type));
  const derniere = actesDates.length ? declencheurs.get(actesDates[actesDates.length - 1].fields.Type) : null;
  const cible = derniere && derniere.fields.Retour_vers
    ? etapes.find((e) => e.fields.Libelle === derniere.fields.Retour_vers) : null;

  let ordreFait = 0;
  for (const e of etapes) {
    if (dates.has(e.fields.Acte_declencheur)) ordreFait = Math.max(ordreFait, e.fields.Ordre || 0);
  }
  if (cible) ordreFait = Math.min(ordreFait, cible.fields.Ordre || 0);
  let courantPris = !!cible;
  const lignes = etapes.map((e) => {
    const date = dates.get(e.fields.Acte_declencheur) || null;
    const ordre = e.fields.Ordre || 0;
    let statut = "avenir";
    if (e === cible) statut = "courant";
    else if (date) statut = "fait";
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
