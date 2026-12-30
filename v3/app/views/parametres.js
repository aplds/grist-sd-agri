// Onglet Paramètres v3 : les réglages du document, une page à la fois.
// Sous-navigation groupée en trois familles, sur le modèle de la v1 : ce qui
// décrit la section et ses gens (Section), la bibliothèque des modèles
// (Bibliothèque), et l'outil lui-même (Outil). Réservé aux propriétaires du
// document (rôle SECRÉTAIRE en simulation ; le branchement aux comptes Grist
// lira user.Access et comparera à « owners »), sauf les pages Destinataires
// et Mon profil, qui reviendront à tous les secrétaires.

import { h, modal, alerte, annonce, champLibelle, fmtDate, aujourdhui } from "../ui.js";
import { icone } from "../icons.js";
import { logoCeres } from "../logo.js";
import { moiId, setMoi, moiSecretaire, setMoiSecretaire, identiteGrist, roleActif } from "../roles.js";
import {
  CLE_DUREE_PERSONNEL, CLE_DUREE_USAGER, DUREES_DEFAUT,
  categorieMembre, dureeMandat, finMandatCalculee, finMandatMembre,
} from "../mandats.js";
import { litConfig, ecritConfig, configUtilisable, appelIA, messagesIA, testConnexion, URL_DEFAUT } from "../ia.js";
import { mailtoDe, boutonEcrire, boutonMailLigne, presidentEffectif } from "../contacts.js";
import { ENTETES_DOCUMENT, CIVILITES, TYPES_SECTION, PORTEES_SECTION, COLLEGES, STATUTS_MEMBRE, TYPES_PERSONNE, GENRES, AUTEURS_TRAME, DESTINATAIRES_TRAME, PUBLICS, VOIES_TRAME, ROLES_PARTICIPATION, AUDIENCES_PUB, TABLES } from "../../schema.js";
import { construitClasseur } from "../xlsx.js";
import { BALISES_TRAME, contexte, rendBalises, rendVariables, rendDocument, corpsDe } from "../generation.js";
import { BLOC_MARIANNE } from "../marianne.js";
import { barreOutils } from "./document.js";
import { etatSuivi, depublieSuiviExpire, resynchroniseSuivisActifs } from "./affaire.js";
import { procedure, compositionAttendue, collegeDe, libelleFormation, libelleOrgane, LIBELLES_COLLEGES_V3, REGIME_EC } from "../procedure.js";
import { numeroerActes, registreActes, COLONNES_REGISTRE } from "../registre.js";
import { boutonExportListe } from "../exports.js";
import { pageImportTableur } from "../import-tableur.js";
import { actif, journal, videJournal, serveur, setServeur, diagnostique, effaceEtat, sauveEtat } from "../autonome.js";
import { formatNumero, prochainNumero, normaliseFormatNumero } from "../numero.js";
import { anneauSVG, camembertSVG, colonnesSVG, barresHTML, legendeHTML } from "../graphes.js";

const STYLE_CHAMP_IA = "width:100%;font:inherit;padding:6px 10px;border:1px solid var(--border-strong);border-radius:4px;background:var(--bg);color:var(--ink);margin-top:0.2rem;box-sizing:border-box";

// Les pages des réglages, rangées en trois groupes : la section et ses gens,
// la bibliothèque des modèles, l'outil lui-même.
const SOUS_PAGES = [
  { id: "sections", label: "Sections et membres", groupe: "Section" },
  { id: "personnes", label: "Personnes", groupe: "Section" },
  { id: "secretaires", label: "Secrétaires", groupe: "Section" },
  { id: "attribution", label: "Attribution des affaires", groupe: "Section" },
  { id: "commissions", label: "Commissions de jugement", groupe: "Section" },
  { id: "destinataires", label: "Destinataires", groupe: "Section" },
  { id: "decisions", label: "Suivi des décisions", groupe: "Bibliothèque" },
  { id: "trames", label: "Trames", groupe: "Bibliothèque" },
  { id: "mise-en-page", label: "Mise en page", groupe: "Bibliothèque" },
  { id: "courriels", label: "Courriels types", groupe: "Bibliothèque" },
  { id: "etablissement", label: "Établissement", groupe: "Outil" },
  { id: "assistant", label: "Assistant IA", groupe: "Outil" },
  { id: "depots", label: "Dépôts en ligne", groupe: "Outil" },
  { id: "vote", label: "Vote du délibéré", groupe: "Outil" },
  { id: "espace-public", label: "Espace public", groupe: "Outil" },
  { id: "partages", label: "Partages", groupe: "Outil" },
  { id: "roles-grist", label: "Rôles Grist", groupe: "Outil" },
  { id: "stats", label: "Rapport d'activité", groupe: "Outil" },
  { id: "donnees", label: "Données", groupe: "Outil" },
  { id: "import", label: "Import", groupe: "Outil" },
  { id: "import-tableur", label: "Import de tableur", groupe: "Outil" },
  { id: "profil", label: "Mon profil", groupe: "Outil" },
  { id: "autonome", label: "Mode autonome", groupe: "Outil", demo: true },
];

// En production, ces pages reviennent à tous les secrétaires du document, pas
// à ses seuls propriétaires : les destinataires des courriers se tiennent à
// jour au fil des affaires, et l'identité suivra le compte Grist.
const PARTAGE_SECRETAIRES = new Set(["destinataires", "profil"]);

// La page « Mode autonome » n'existe qu'en démo : en production, l'outil
// vit dans son document Grist et l'édition locale n'a pas de sens.
const DEMO = new URLSearchParams(location.search).has("demo");

const PAGES = {
  sections: pageSections,
  personnes: pagePersonnes,
  secretaires: pageSecretaires,
  attribution: pageAttribution,
  commissions: pageCommissions,
  destinataires: pageDestinataires,
  decisions: pageDecisions,
  trames: pageTrames,
  "mise-en-page": pageMiseEnPage,
  courriels: pageCourriels,
  etablissement: pageEtablissement,
  assistant: pageAssistant,
  depots: pageDepots,
  vote: pageVote,
  "espace-public": pageEspacePublic,
  partages: pagePartages,
  "roles-grist": pageRolesGrist,
  stats: pageStats,
  donnees: pageDonnees,
  import: pageImport,
  "import-tableur": pageImportTableur,
  profil: pageProfil,
  autonome: pageAutonome,
};

export function renderParametres(cont, ctx) {
  const morceaux = location.hash.replace(/^#\//, "").split("/");
  const demande = morceaux[1] || "";
  const page = SOUS_PAGES.some((p) => p.id === demande) ? demande : "sections";
  cont.append(h("div", { class: "page-head" },
    h("div", {},
      h("h1", {}, "Paramètres"),
      h("p", { class: "muted" }, "Les réglages du document, une page à la fois."))));
  cont.append(sousNav(page));
  cont.append(h("div", { class: "reglage-panneau" }, PAGES[page](ctx, morceaux[2] ? Number(morceaux[2]) : null)));
}

// Sous-navigation : les pastilles se rangent sous l'intitulé de leur groupe,
// comme la v1 le faisait pour ses onze entrées de réglages.
function sousNav(active) {
  const groupes = ["Section", "Bibliothèque", "Outil"];
  return h("nav", { class: "sous-nav", "aria-label": "Pages des réglages" },
    ...groupes.map((g) => h("div", { class: "sous-nav-groupe" },
      h("span", { class: "sous-nav-nom" }, g),
      h("ul", { class: "sous-nav-liste" },
        ...SOUS_PAGES.filter((p) => p.groupe === g && (!p.demo || DEMO)).map((p) =>
          h("li", {}, h("a", {
            class: "sous-nav-lien" + (p.id === active ? " actif" : ""),
            href: "#/parametres/" + p.id,
            "aria-current": p.id === active ? "page" : null,
          }, p.label)))))));
}

// Chaque page : un titre, une phrase, puis le contenu. Pas de tableau : les
// listes se lisent comme des lignes d'un registre.
function panneau(titre, texte, ...corps) {
  return h("section", {},
    h("h2", { class: "reglage-titre" }, titre),
    texte ? h("p", { class: "muted" }, texte) : null,
    ...corps);
}

// Les colonnes listes de Grist se lisent avec le marqueur L suivi des ids à plat
// (["L", 1, 2]). Une cellule abîmée (texte d'exception du sandbox) ne donne
// jamais un tableau : elle est ignorée, la page ne casse plus.
function idsListe(v) {
  if (Array.isArray(v) && v[0] === "L" && Array.isArray(v[1])) return v[1].filter((x) => typeof x === "number");
  return Array.isArray(v) ? v.filter((x) => typeof x === "number") : [];
}

function listeReglage(entrees) {
  if (!entrees.length) return h("p", { class: "muted petit" }, "Aucune ligne pour l'instant.");
  return h("ul", { class: "liste-reglage" }, ...entrees.map((e) =>
    h("li", { class: "liste-reglage-ligne" },
      h("span", { class: "liste-reglage-principal" }, e.principal),
      e.secondaire ? h("span", { class: "muted petit" }, e.secondaire) : null,
      e.actions ? h("span", { class: "liste-reglage-actions" }, ...e.actions) : null)));
}

// ---- Section : sections et membres ----

// Champs d'un membre, partagés entre ajout et édition. La fin de mandat
// se précalcule (R. 812-24-20 : début + durée de la catégorie, moins un
// jour) dès que le début ou le collège change — et reste modifiable à la
// main pour les cas particuliers (mandat écourté, prorogation).
function specsMembre(ctx, optionsSections) {
  return [
    { cle: "Section", libelle: "Section", type: "select", options: optionsSections, requis: true },
    { cle: "Civilite", libelle: "Civilité", type: "select", options: CIVILITES.map((c) => [c, c]) },
    { cle: "Prenom", libelle: "Prénom", requis: true },
    { cle: "NOM", libelle: "Nom", requis: true },
    { cle: "College", libelle: "Collège", type: "select", options: COLLEGES.map((c) => [c, c]) },
    { cle: "Statut", libelle: "Titulaire ou suppléant", type: "select", options: STATUTS_MEMBRE.map((c) => [c, c]) },
    { cle: "Mandat_debut", libelle: "Début de mandat", type: "date" },
    { cle: "Mandat_fin", libelle: "Fin de mandat (précalculée, modifiable)", type: "date", auto: {
      depend: ["Mandat_debut", "College"],
      calcule: (v) => finMandatCalculee(v.Mandat_debut,
        dureeMandat(categorieMembre(v.College), ctx.store.table("Parametres"))) || "",
    } },
    { cle: "Email", libelle: "Courriel" },
  ];
}

// Avertissements de suppression d'un membre : les références simples qui
// le visent (président ou vice-président de section, signataire de
// décision) seront détachées par Grist — autant le dire avant le geste.
function avertissementsMembre(store, m) {
  const a = [];
  const sec = store.sections().find((s) => s.fields.President === m.id || s.fields.Vice_president === m.id);
  if (sec) a.push(store.structureSection(sec.id) + " restera sans " +
    (sec.fields.President === m.id ? "président" : "vice-président") + " renseigné.");
  const signees = store.table("Decisions").filter((d) => d.fields.Signe_president === m.id).length;
  if (signees) a.push(signees + " décision" + (signees > 1 ? "s" : "") + " perdront leur signataire.");
  return a;
}

// Champs d'une section, partagés entre ajout et édition.
function specsSection() {
  return [
    { cle: "Structure", libelle: "Libellé de la section", requis: true },
    { cle: "Type", libelle: "Type", type: "select", options: TYPES_SECTION.map((t) => [t, t]) },
    { cle: "Portee", libelle: "Portée", type: "select", options: PORTEES_SECTION.map((t) => [t, t]) },
    { cle: "Acronyme", libelle: "Acronyme (numérotation)" },
    { cle: "Email", libelle: "Courriel du secrétariat" },
    { cle: "Adresse_secreteriat", libelle: "Adresse du secrétariat" },
    { cle: "Active", libelle: "Active", type: "checkbox", defaut: true },
  ];
}

// La fiche d'une section, à la manière de la v1 : désignation,
// présidence (avec l'empêchement du président), secrétariat, et la
// composition en tableau dense — chaque membre s'y écrit d'un clic.
function pageSections(ctx, idSection) {
  const { store } = ctx;
  const btnSection = h("button", { class: "btn btn-secondaire btn-petit", style: "margin:0.4rem 0 0.8rem", onclick: () => formeAjout(ctx, "Ajouter une section", specsSection(), async (v) => { await ctx.api.create("Sections", v); annonce("Section enregistrée."); }) },
    icone("plus"), "Ajouter une section");
  const sections = store.sections();
  if (!sections.length) {
    return panneau("Sections et membres",
      "La ou les sections disciplinaires du document, et leur composition.",
      btnSection,
      h("p", { class: "muted petit" }, "Aucune section pour l'instant : créez la première, sa composition suivra."));
  }

  // Section affichée : celle de l'adresse (#/parametres/sections/<id>),
  // sinon la première. Le sélecteur change l'adresse, la fiche suit.
  const section = sections.find((s) => s.id === idSection) || sections[0];
  const sf = section.fields;
  const selSection = h("select", { id: "sel-section", "aria-label": "Section affichée" },
    ...sections.map((s) => h("option", { value: String(s.id), selected: s.id === section.id || null },
      s.fields.Structure || "Section")));
  selSection.addEventListener("change", () => { ctx.navigue("#/parametres/sections/" + selSection.value); });

  const optionsSections = sections.map((s) => [s.id, s.fields.Structure || "Section"]);
  const specs = specsMembre(ctx, optionsSections);
  const btnMembre = h("button", { class: "btn btn-secondaire btn-petit", onclick: () => forme(ctx, "Ajouter un membre", specs, { bouton: "Ajouter", valeurs: { Section: section.id } }, async (v) => {
    await ctx.api.create("Membres", { ...v, Section: Number(v.Section) });
    annonce("Membre enregistré.");
  }) }, icone("plus"), "Ajouter un membre");
  const btnModifieSection = h("button", { class: "btn btn-secondaire btn-petit", style: "margin:0.4rem 0 0.8rem", onclick: () => formeEdition(ctx, "Modifier la section", specsSection(), section, async (v) => {
    await ctx.api.update("Sections", section.id, v);
    annonce("Section enregistrée.");
  }) }, icone("crayon"), "Modifier la section");
  // Durées de mandat par catégorie : réglages du document (Parametres),
  // préremplis à l'installation, modifiables ci-dessous.
  const dur = {
    personnel: dureeMandat("personnel", store.table("Parametres")),
    usager: dureeMandat("usager", store.table("Parametres")),
  };
  const ans = (n) => n + " an" + (n > 1 ? "s" : "");
  const btnDurees = h("button", { class: "btn btn-secondaire btn-petit", style: "margin:0.4rem 0 0.8rem", onclick: () => modaleDurees(ctx) },
    icone("crayon"), "Modifier les durées");

  // ---- Présidence : président, vice-président, empêchement ----
  const membresSection = store.table("Membres")
    .filter((m) => m.fields.Section === section.id && (m.fields.NOM || m.fields.Prenom));
  const optionsMembres = [[0, "— aucun —"], ...membresSection.map((m) => [m.id, nomMembre(m)])];
  const selPresident = h("select", { id: "sel-president", "aria-label": "Président de la section" },
    ...optionsMembres.map((o) => h("option", { value: String(o[0]), selected: (sf.President || 0) === o[0] || null }, o[1])));
  selPresident.addEventListener("change", async () => {
    await ctx.api.update("Sections", section.id, { President: Number(selPresident.value) || null });
    await ctx.recharge();
    annonce("Président de la section enregistré.");
  });
  const selVice = h("select", { id: "sel-vice", "aria-label": "Vice-président de la section" },
    ...optionsMembres.map((o) => h("option", { value: String(o[0]), selected: (sf.Vice_president || 0) === o[0] || null }, o[1])));
  selVice.addEventListener("change", async () => {
    await ctx.api.update("Sections", section.id, { Vice_president: Number(selVice.value) || null });
    await ctx.recharge();
    annonce("Vice-président de la section enregistré.");
  });
  // Empêchement durable : le vice-président signe toutes les pièces de
  // la section. L'absence brève, le temps d'un document, se règle dans
  // l'espace de rédaction (case propre à ce document).
  const caseEmpeche = h("input", { type: "checkbox", id: "case-empeche" });
  caseEmpeche.checked = !!sf.VP;
  caseEmpeche.addEventListener("change", async () => {
    await ctx.api.update("Sections", section.id, { VP: caseEmpeche.checked });
    await ctx.recharge();
    annonce(caseEmpeche.checked
      ? "Le vice-président signera toutes les pièces de la section."
      : "Le président signe de nouveau les pièces de la section.");
  });
  const signataire = presidentEffectif(store, section);

  // ---- Contacts de la section : écrire, sans quitter la fiche ----
  const sujet = "Section disciplinaire" + (sf.Acronyme ? " " + sf.Acronyme : "") + (sf.Structure ? " — " + sf.Structure : "");
  const gensParId = (id) => {
    const m = id ? store.parId("Membres", id) : null;
    return m ? { nom: nomMembre(m), email: m.fields.Email } : null;
  };
  const boutonsEcrire = [
    boutonEcrire("Écrire à tous les membres", membresSection.map((m) => ({ nom: nomMembre(m), email: m.fields.Email })), sujet),
    boutonEcrire("Écrire au président", [gensParId(sf.President)], sujet),
    boutonEcrire("Écrire au vice-président", [gensParId(sf.Vice_president)], sujet),
    boutonEcrire("Écrire au secrétariat", sf.Email ? [{ nom: "Secrétariat de la section", email: sf.Email }] : [], sujet),
  ].filter(Boolean);

  // Composition en tableau dense, à la manière de la v1 : chaque
  // membre s'y lit d'une ligne — collège, statut, mandat — et s'y
  // écrit d'un clic.
  const tableauComposition = membresSection.length
    ? h("table", { class: "tableau" },
        h("thead", {}, h("tr", {},
          h("th", {}, "Prénom"), h("th", {}, "NOM"), h("th", {}, "Collège"), h("th", {}, "Statut"),
          h("th", {}, "Courriel"), h("th", {}, "Mandat"), h("th", {}, "En fonctions"),
          h("th", {}, "Actions"))),
        h("tbody", {}, ...membresSection.map((m) => h("tr", {},
          h("td", {}, m.fields.Prenom || "—"),
          h("td", {}, m.fields.NOM || "—"),
          h("td", {}, m.fields.College || "—"),
          h("td", {}, m.fields.Statut || "—"),
          h("td", {}, m.fields.Email
            ? h("a", { href: mailtoDe([m.fields.Email], sujet), title: "Écrire à " + nomMembre(m) }, m.fields.Email)
            : h("span", { class: "muted" }, "—")),
          h("td", {}, m.fields.Mandat_debut
            ? fmtDate(m.fields.Mandat_debut) + " → " +
              fmtDate(m.fields.Mandat_fin || finMandatMembre(m, store.table("Parametres")))
            : "—"),
          h("td", {}, m.fields.En_fonctions
            ? h("span", { class: "badge badge-vert" }, "En fonctions")
            : h("span", { class: "muted petit" }, "Mandat échu")),
          h("td", {},
            boutonMailLigne(m.fields.Email, sujet, nomMembre(m)),
            h("button", {
              class: "btn btn-secondaire btn-petit btn-icone", title: "Modifier",
              "aria-label": "Modifier " + nomMembre(m),
              onclick: () => formeEdition(ctx, "Modifier un membre", specsMembre(ctx, optionsSections), m, async (v) => {
                await ctx.api.update("Membres", m.id, { ...v, Section: Number(v.Section) });
                annonce("Membre enregistré.");
              }),
            }, icone("crayon")),
            boutonSupprime(ctx, {
              table: "Membres", id: m.id, titre: "le membre", nom: nomMembre(m),
              texte: "Le membre « " + nomMembre(m) + " » va être supprimé du document. Cette action est irréversible.",
              cascades: [{
                table: "Participations", libelle: "participation(s) à des séances",
                lignes: () => store.table("Participations").filter((p) => p.fields.Membre === m.id).map((p) => p.id),
              }],
              avertissements: avertissementsMembre(store, m),
              vidage: { NOM: "", Prenom: "", Email: "", Mandat_debut: null, Mandat_fin: null },
            }))))))
    : h("p", { class: "muted petit" }, "Aucun membre rattaché à cette section pour l'instant.");

  return panneau("Sections et membres",
    "La ou les sections disciplinaires du document, et leur composition.",
    h("h3", { class: "sous-titre" }, "Section"),
    h("div", { class: "champ" }, h("label", { for: "sel-section" }, "Section affichée"), selSection),
    h("p", { class: "muted petit" },
      [sf.Type, sf.Portee, sf.Acronyme ? "acronyme " + sf.Acronyme : null, sf.Active ? null : "inactive"]
        .filter(Boolean).join(" · ") || "—"),
    h("div", { style: "display:flex;flex-wrap:wrap;gap:0.4rem;margin:0.4rem 0 0.8rem" },
      btnSection, btnModifieSection),
    h("div", { class: "champ" }, h("label", { for: "sel-president" }, "Président"), selPresident),
    h("div", { class: "champ" }, h("label", { for: "sel-vice" }, "Vice-président"), selVice),
    h("p", { class: "muted petit" },
      h("label", { for: "case-empeche", style: "display:inline-flex;gap:0.4rem;align-items:center" }, caseEmpeche,
        "Le président est empêché : le vice-président signe toutes les pièces de la section.")),
    signataire.membre
      ? h("p", { class: "muted petit" },
          "Signataire des courriers : " + nomMembre(signataire.membre) + ", " +
          signataire.role.toLowerCase() + " de la section.")
      : h("p", { class: "muted petit" }, "Aucun signataire : désignez un président dans la composition ci-dessous."),
    (sf.Email || sf.Adresse_secreteriat)
      ? h("p", { class: "muted petit" }, "Secrétariat : " + [sf.Email, sf.Adresse_secreteriat].filter(Boolean).join(" — "))
      : null,
    h("h3", { class: "sous-titre" }, "Composition"),
    h("div", { class: "actions-membres" },
      btnMembre, ...boutonsEcrire),
    tableauComposition,
    blocProcedureComposition(section, membresSection),
    h("h3", { class: "sous-titre" }, "Durées de mandat"),
    h("p", { class: "muted petit" },
      "R. 812-24-20 : la fin d'un mandat suit la catégorie du membre. La fin se précalcule à partir de ces durées (veille de l'anniversaire du début), champ par champ modifiable."),
    listeReglage([
      { principal: "Mandat des personnels", secondaire: ans(dur.personnel) },
      { principal: "Mandat des représentants des usagers", secondaire: ans(dur.usager) },
    ]),
    btnDurees);
}

// Procédure et composition attendue (portage v1) : la confrontation des
// membres saisis aux effectifs attendus par les textes, collège par
// collège, et la formation appelée à juger — selon le grade du poursuivi
// pour les enseignants-chercheurs.
function blocProcedureComposition(section, membresSection) {
  const d = procedure(section);
  const comp = compositionAttendue(section);
  const libelles = LIBELLES_COLLEGES_V3[d.public] || {};
  const compteParCollege = new Map();
  for (const m of membresSection) {
    const cle = collegeDe(m);
    if (cle) compteParCollege.set(cle, (compteParCollege.get(cle) || 0) + 1);
  }
  const lignes = comp.sectionListe.map((poste) => {
    const saisis = compteParCollege.get(poste.cle) || 0;
    const conforme = saisis >= poste.n;
    return h("tr", {},
      h("td", {}, libelles[poste.cle] || poste.label),
      h("td", { class: "mono" }, String(poste.n)),
      h("td", { class: "mono" }, String(saisis)),
      h("td", {}, conforme
        ? h("span", { class: "badge badge-vert" }, "Conforme")
        : h("span", { class: "badge badge-orange" }, "Écart : " + (poste.n - saisis) + " à pourvoir")));
  });
  const grades = comp.formationParGrade
    ? h("ul", { class: "liste-nue petit" },
        h("li", {}, "Professeur ou directeur de recherche poursuivi : " + comp.formationParGrade.professeurs.reduce((s, m) => s + m.n, 0) + " membres."),
        h("li", {}, "Maître de conférences ou chargé de recherche poursuivi : " + comp.formationParGrade.maitres.reduce((s, m) => s + m.n, 0) + " membres."),
        h("li", {}, "Autre personnel exerçant des fonctions d'enseignement poursuivi : " + comp.formationParGrade.enseignants.reduce((s, m) => s + m.n, 0) + " membres."))
    : h("p", { class: "muted petit" }, comp.formation ? libelleFormation(section) + " : " + comp.formation + "." : "");
  return h("div", { id: "bloc-procedure-composition" },
    h("h3", { class: "sous-titre" }, "Procédure et composition attendue"),
    h("p", { class: "muted petit" },
      libelleOrgane(section) + ". " + comp.quorum?.regle || ""),
    h("table", { class: "tableau" },
      h("thead", {}, h("tr", {},
        h("th", {}, "Collège"), h("th", {}, "Attendu"), h("th", {}, "Saisis"), h("th", {}, "Conformité"))),
      h("tbody", {}, ...lignes)),
    h("p", { class: "muted petit" }, comp.note),
    grades);
}

// Réglage des durées de mandat : deux clés dans la table Parametres.
function modaleDurees(ctx) {
  const store = ctx.store;
  const lit = (cle, defaut) => {
    const l = store.table("Parametres").find((p) => p.fields.Cle === cle);
    return l && l.fields.Valeur != null && l.fields.Valeur !== "" ? String(l.fields.Valeur) : String(defaut);
  };
  const inpP = h("input", { type: "number", min: "1", max: "10", step: "1", value: lit(CLE_DUREE_PERSONNEL, DUREES_DEFAUT.personnel) });
  const inpU = h("input", { type: "number", min: "1", max: "10", step: "1", value: lit(CLE_DUREE_USAGER, DUREES_DEFAUT.usager) });
  modal("Durées de mandat",
    h("div", { style: "display:grid;gap:0.7rem" },
      champLibelle("Mandat des personnels (années)", inpP),
      champLibelle("Mandat des représentants des usagers (années)", inpU),
      h("p", { class: "muted petit" },
        "La fin de mandat se calcule comme la veille de l'anniversaire du début : un mandat ouvert le 01/09/2024 pour 3 ans court jusqu'au 31/08/2027.")),
    [{ libelle: "Enregistrer", fait: async () => {
      const vP = Math.round(Number(inpP.value)), vU = Math.round(Number(inpU.value));
      if (!Number.isFinite(vP) || vP < 1 || vP > 10) throw new Error("Durée des personnels invalide (de 1 à 10 ans).");
      if (!Number.isFinite(vU) || vU < 1 || vU > 10) throw new Error("Durée des usagers invalide (de 1 à 10 ans).");
      await ecritParametre(ctx, CLE_DUREE_PERSONNEL, String(vP));
      await ecritParametre(ctx, CLE_DUREE_USAGER, String(vU));
      await ctx.recharge();
      annonce("Durées de mandat enregistrées.");
    } }]);
}

// Écrit un réglage interne (table Parametres) : mise à jour de la ligne,
// ou création si la clé n'existe pas encore.
async function ecritParametre(ctx, cle, valeur) {
  const l = ctx.store.table("Parametres").find((p) => p.fields.Cle === cle);
  if (l) await ctx.api.update("Parametres", l.id, { Valeur: valeur });
  else await ctx.api.create("Parametres", { Cle: cle, Valeur: valeur });
}

// Même geste côté zone publique : la vue publique ne lit que Pub_Parametres
// (les réglages privés lui sont inaccessibles par construction). Sans ce
// pont, un réglage enregistré dans Paramètres n'atteint jamais l'espace
// des personnes concernées.
async function ecritParametrePublic(ctx, cle, valeur) {
  const l = ctx.store.table("Pub_Parametres").find((p) => p.fields.Cle === cle);
  if (l) await ctx.api.update("Pub_Parametres", l.id, { Valeur: valeur });
  else await ctx.api.create("Pub_Parametres", { Cle: cle, Valeur: valeur });
}

// ---- Section : personnes, secrétaires, destinataires ----

// Champs d'une personne, partagés entre ajout et édition.
function specsPersonne() {
  return [
    { cle: "Type", libelle: "Type", type: "select", options: TYPES_PERSONNE.map((t) => [t, t]) },
    { cle: "Civilite", libelle: "Civilité", type: "select", options: CIVILITES.map((c) => [c, c]) },
    { cle: "Prenom", libelle: "Prénom", requis: true },
    { cle: "NOM", libelle: "Nom", requis: true },
    { cle: "Genre", libelle: "Genre", type: "select", options: GENRES.map((g) => [g, g]) },
    { cle: "Date_naissance", libelle: "Date de naissance", type: "date" },
    { cle: "INE", libelle: "INE (usagers)" },
    { cle: "Email", libelle: "Courriel" },
    { cle: "Telephone", libelle: "Téléphone" },
    { cle: "Corps", libelle: "Corps ou grade (personnel)" },
    { cle: "Adresse", libelle: "Adresse" },
    { cle: "Code_postal", libelle: "Code postal" },
    { cle: "Ville", libelle: "Ville" },
  ];
}

function pagePersonnes(ctx) {
  const { store } = ctx;
  const specs = specsPersonne();
  const btn = h("button", { class: "btn btn-secondaire btn-petit", style: "margin:0.4rem 0 0.8rem", onclick: () => formeAjout(ctx, "Ajouter une personne", specs, async (v) => { await ctx.api.create("Personnes", v); annonce("Personne enregistrée."); }) }, icone("plus"), "Ajouter une personne");
  // Le répertoire de la v1 se cherchait par nom, courriel, INE, corps :
  // la v3 le retrouve. Le filtre vit le temps de la page, sans état
  // d'URL — c'est un geste, pas une navigation.
  const inpRecherche = h("input", {
    type: "search", id: "recherche-personnes", placeholder: "Nom, courriel, INE, corps, ville…",
    "aria-label": "Rechercher une personne", style: STYLE_CHAMP_IA,
  });
  const zone = h("div", {});
  const rangee = (p) => ({
    principal: nomMembre(p),
    secondaire: [p.fields.Type, p.fields.Email || "sans courriel", p.fields.INE].filter(Boolean).join(" · ") || "—",
    actions: [
      boutonMailLigne(p.fields.Email, "Section disciplinaire — " + nomMembre(p), nomMembre(p)),
      h("button", {
        class: "btn btn-secondaire btn-petit btn-icone", title: "Modifier",
        "aria-label": "Modifier " + nomMembre(p),
        onclick: () => formeEdition(ctx, "Modifier une personne", specsPersonne(), p, async (v) => {
          await ctx.api.update("Personnes", p.id, v);
          annonce("Personne enregistrée.");
        }),
      }, icone("crayon")),
      boutonSupprime(ctx, {
        table: "Personnes", id: p.id, titre: "la personne", nom: nomMembre(p),
        texte: "La personne « " + nomMembre(p) + " » va être supprimée du document. Cette action est irréversible.",
        cascades: [
          { table: "Affaire_Personnes", libelle: "rattachement(s) à des affaires",
            lignes: () => store.table("Affaire_Personnes").filter((a) => a.fields.Personne === p.id).map((a) => a.id) },
          { table: "Suivi_Acces", libelle: "habilitation(s) de suivi public",
            lignes: () => store.table("Suivi_Acces").filter((a) => a.fields.Personne === p.id).map((a) => a.id) },
        ],
        avertissements: (function () {
          const docs = store.table("Documents").filter((d) => d.fields.Destinataire_pers === p.id).length;
          return docs ? [docs + " document(s) adressé(s) perdront leur destinataire."] : [];
        })(),
        vidage: { NOM: "", Prenom: "", INE: null, Date_naissance: null },
      }),
    ],
  });
  const filtre = () => {
    const q = String(inpRecherche.value || "").trim().toLowerCase();
    const lignes = store.table("Personnes")
      .filter((p) => p.fields.NOM || p.fields.Prenom) // coquilles vidées : masquées
      .filter((p) => !q || [nomMembre(p), p.fields.Email, p.fields.INE, p.fields.Corps, p.fields.Telephone, p.fields.Ville]
        .some((x) => String(x || "").toLowerCase().includes(q)));
    zone.replaceChildren(listeReglage(lignes.map(rangee)));
    if (q && !lignes.length)
      zone.append(h("p", { class: "muted petit" }, "Aucune fiche ne correspond à « " + inpRecherche.value.trim() + " »."));
  };
  inpRecherche.addEventListener("input", filtre);
  filtre();
  return panneau("Personnes",
    "Les personnes poursuivies ou entendues, au fil des affaires. Le courriel sert à les contacter d'un clic depuis les fiches et l'affaire.",
    inpRecherche,
    btn,
    zone);
}

// Champs d'un secrétaire, partagés entre ajout et édition. Le courriel
// sert de clé de rattachement au compte Grist (qui suis-je automatique).
function specsSecretaire() {
  return [
    { cle: "Prenom", libelle: "Prénom", requis: true },
    { cle: "NOM", libelle: "Nom", requis: true },
    { cle: "Email", libelle: "Courriel (compte Grist)" },
    { cle: "Fonction", libelle: "Fonction" },
  ];
}

function pageSecretaires(ctx) {
  const { store } = ctx;
  const btn = h("button", { class: "btn btn-secondaire btn-petit", style: "margin:0.4rem 0 0.8rem", onclick: () => formeAjout(ctx, "Ajouter un secrétaire", specsSecretaire(), async (v) => { await ctx.api.create("Secretaires", v); annonce("Secrétaire enregistré."); }) },
    icone("plus"), "Ajouter un secrétaire");
  return panneau("Secrétaires",
    "Les secrétaires de sections, signataires des documents.",
    btn,
    listeReglage(store.table("Secretaires")
      .filter((s) => s.fields.NOM || s.fields.Prenom) // coquilles vidées : masquées
      .map((s) => ({
        principal: ((s.fields.Prenom || "") + " " + (s.fields.NOM || "")).trim() || "—",
        secondaire: [s.fields.Email, s.fields.Fonction].filter(Boolean).join(" · ") || "—",
        actions: [
          boutonMailLigne(s.fields.Email, "Secrétariat des sections disciplinaires",
            ((s.fields.Prenom || "") + " " + (s.fields.NOM || "")).trim()),
          h("button", {
            class: "btn btn-secondaire btn-petit btn-icone", title: "Modifier",
            "aria-label": "Modifier " + ((s.fields.Prenom || "") + " " + (s.fields.NOM || "")).trim(),
            onclick: () => formeEdition(ctx, "Modifier un secrétaire", specsSecretaire(), s, async (v) => {
              await ctx.api.update("Secretaires", s.id, v);
              annonce("Secrétaire enregistré.");
            }),
          }, icone("crayon")),
          boutonSupprime(ctx, {
            table: "Secretaires", id: s.id, titre: "le secrétaire",
            nom: ((s.fields.Prenom || "") + " " + (s.fields.NOM || "")).trim(),
            texte: "Le secrétaire « " + ((s.fields.Prenom || "") + " " + (s.fields.NOM || "")).trim() + " » va être supprimé du document. Cette action est irréversible.",
            cascades: [{ table: "Attributions", libelle: "attribution(s) d'affaires",
              lignes: () => store.table("Attributions").filter((a) => a.fields.Secretaire === s.id).map((a) => a.id) }],
            avertissements: (function () {
              const secs = store.sections().filter((x) => (x.fields.Secretaires || []).includes(s.id));
              return secs.length ? [secs.map((x) => store.structureSection(x.id)).join(", ") + " perdront ce secrétaire dans leur liste."] : [];
            })(),
            vidage: { Prenom: "", NOM: "", Email: "", Fonction: "" },
          }),
        ],
      }))));
}

// Champs d'un destinataire, partagés entre ajout et édition.
function specsDestinataire(optionsSections) {
  return [
    { cle: "Qualite", libelle: "Qualité", requis: true },
    { cle: "Nom_complet", libelle: "Nom complet", requis: true },
    { cle: "Adresse", libelle: "Adresse" },
    { cle: "Formule_de_politesse", libelle: "Formule de politesse" },
    { cle: "Signature", libelle: "Signature" },
    { cle: "Sections", libelle: "Sections concernées (aucune = toutes)", type: "checkboxes", options: optionsSections },
  ];
}

function pageDestinataires(ctx) {
  const { store } = ctx;
  const optionsSections = store.sections().map((s) => [s.id, s.fields.Structure || "Section"]);
  const btn = h("button", { class: "btn btn-secondaire btn-petit", style: "margin:0.4rem 0 0.8rem", onclick: () => formeAjout(ctx, "Ajouter un destinataire", specsDestinataire(optionsSections), async (v) => { await ctx.api.create("Destinataires", v); annonce("Destinataire enregistré."); }) },
    icone("plus"), "Ajouter un destinataire");
  return panneau("Destinataires",
    "Les destinataires des courriers, avec leur formule d'appel. Cette liste se tient à jour au fil des affaires : en production, elle revient à tous les secrétaires du document.",
    btn,
    listeReglage(store.table("Destinataires")
      .filter((d) => d.fields.Nom_complet || d.fields.Qualite) // coquilles vidées : masquées
      .map((d) => {
        const sectionsDest = idsListe(d.fields.Sections);
        return {
        principal: (d.fields.Qualite ? d.fields.Qualite + " " : "") + (d.fields.Nom_complet || "—"),
        secondaire: sectionsDest.length
          ? sectionsDest.map((id) => store.structureSection(id)).join(", ")
          : "Toutes sections",
        actions: [
          h("button", {
            class: "btn btn-secondaire btn-petit btn-icone", title: "Modifier",
            "aria-label": "Modifier " + (d.fields.Nom_complet || "le destinataire"),
            onclick: () => formeEdition(ctx, "Modifier un destinataire", specsDestinataire(optionsSections), d, async (v) => {
              await ctx.api.update("Destinataires", d.id, v);
              annonce("Destinataire enregistré.");
            }),
          }, icone("crayon")),
          boutonSupprime(ctx, {
            table: "Destinataires", id: d.id, titre: "le destinataire",
            nom: (d.fields.Qualite ? d.fields.Qualite + " " : "") + (d.fields.Nom_complet || "—"),
            texte: "Le destinataire « " + (d.fields.Nom_complet || "—") + " » va être supprimé du document. Cette action est irréversible.",
            avertissements: (function () {
              const docs = store.table("Documents").filter((x) => x.fields.Destinataire_inst === d.id).length;
              return docs ? [docs + " document(s) adressé(s) perdront leur destinataire."] : [];
            })(),
            vidage: { Qualite: "", Nom_complet: "", Adresse: "", Formule_de_politesse: "", Signature: "", Sections: null },
          }),
        ],
        };
      })));
}

// ---- Section : commissions et formations de jugement ----

// Champs d'une commission, partagés entre ajout et édition. Le collège
// ciblé ne sert qu'aux formations EC : la commission proposée suit le
// collège du mis en cause (collegeDuCorps, procedure.js).
function specsCommission(optionsSections) {
  return [
    { cle: "Nom", libelle: "Nom (ex. Commission A, Formation PR)", requis: true },
    { cle: "Section", libelle: "Section", type: "select", options: optionsSections, requis: true },
    { cle: "Public", libelle: "Public", type: "select", options: [["Usagers", "Usagers"], ["Enseignants-chercheurs", "Enseignants-chercheurs"]] },
    { cle: "College_cible", libelle: "Collège ciblé (formations EC, facultatif)", type: "select", options: [["", "Tous collèges"], ["professeurs", "Professeurs"], ["maitres", "Maîtres de conférences"], ["enseignants", "Enseignants"], ["personnels", "Personnels BIATSS"]] },
    { cle: "Actif", libelle: "Active", type: "checkbox", defaut: true },
  ];
}

function pageCommissions(ctx) {
  const { store } = ctx;
  const optionsSections = store.sections().map((s) => [s.id, s.fields.Structure || "Section"]);
  const commissions = store.table("Commissions").filter((c) => c.fields.Nom);
  const btn = h("button", { class: "btn btn-secondaire btn-petit", style: "margin:0.4rem 0 0.8rem", onclick: () => formeAjout(ctx, "Ajouter une commission", specsCommission(optionsSections), async (v) => { await ctx.api.create("Commissions", v); annonce("Commission enregistrée."); }) },
    icone("plus"), "Ajouter une commission");
  if (!commissions.length) {
    return panneau("Commissions de jugement",
      "Les commissions et formations pré-enregistrées, proposées dès l'enregistrement d'une affaire. Une affaire peut aussi se composer librement (ad hoc).",
      btn,
      h("p", { class: "muted petit" }, "Aucune commission pour l'instant : créez la première, sa composition suivra."));
  }
  return panneau("Commissions de jugement",
    "Les commissions et formations pré-enregistrées, proposées dès l'enregistrement d'une affaire. Côté enseignants-chercheurs, la formation suit le collège du mis en cause ; une affaire peut aussi se composer librement (ad hoc).",
    btn,
    listeReglage(commissions.map((c) => {
      const membres = store.table("Commission_Membres").filter((m) => m.fields.Commission === c.id);
      const secondaire = [store.structureSection(c.fields.Section), c.fields.Public || "",
        c.fields.College_cible ? "collège : " + c.fields.College_cible : "",
        membres.length + " membre" + (membres.length > 1 ? "s" : "")].filter(Boolean).join(" · ");
      return {
        principal: c.fields.Nom + (c.fields.Actif === false ? " (inactive)" : ""),
        secondaire,
        actions: [
          h("button", {
            class: "btn btn-secondaire btn-petit", title: "Composer la commission",
            onclick: () => modaleMembresCommission(ctx, c),
          }, icone("liste"), "Membres"),
          h("button", {
            class: "btn btn-secondaire btn-petit btn-icone", title: "Modifier",
            "aria-label": "Modifier " + c.fields.Nom,
            onclick: () => formeEdition(ctx, "Modifier une commission", specsCommission(optionsSections), c, async (v) => {
              await ctx.api.update("Commissions", c.id, v);
              annonce("Commission enregistrée.");
            }),
          }, icone("crayon")),
          boutonSupprime(ctx, {
            table: "Commissions", id: c.id, titre: "la commission", nom: c.fields.Nom,
            texte: "La commission « " + c.fields.Nom + " » va être supprimée du document. Cette action est irréversible.",
            cascades: [{ table: "Commission_Membres", libelle: "membre(s) de la commission",
              lignes: () => membres.map((m) => m.id) }],
            vidage: { Nom: "", Section: null, Actif: false },
          }),
        ],
      };
    })));
}

// Composition d'une commission : la modale reste ouverte pour
// enchaîner les membres, comme la composition d'une séance (carte 121).
function modaleMembresCommission(ctx, commission) {
  const { store } = ctx;
  const membresSection = store.membres(commission.fields.Section);
  const selM = h("select", { "aria-label": "Membre à ajouter" });
  const selR = h("select", { "aria-label": "Rôle" },
    ...ROLES_PARTICIPATION.map((r) => h("option", { value: r }, r)));
  selR.value = "Membre";
  const liste = h("ul", { class: "liste-nue" });
  const dessine = () => {
    const lignes = store.table("Commission_Membres").filter((m) => m.fields.Commission === commission.id);
    const deja = lignes.map((m) => m.fields.Membre).filter(Boolean);
    if (!lignes.length) {
      liste.replaceChildren(h("li", { class: "muted petit", style: "list-style:none;margin:0" }, "Aucun membre pour l'instant."));
    } else {
      liste.replaceChildren(...lignes.map((m) => h("li", { style: "display:flex;gap:0.5rem;align-items:center;margin:0.2rem 0" },
        h("span", { style: "flex:1" }, nomMembre(store.parId("Membres", m.fields.Membre)) + " — " + (m.fields.Role || "Membre")),
        h("button", {
          class: "btn btn-secondaire btn-petit btn-icone", title: "Retirer de la commission",
          "aria-label": "Retirer " + nomMembre(store.parId("Membres", m.fields.Membre)),
          onclick: async () => {
            if (!await ctx.api.supprime("Commission_Membres", m.id)) {
              await ctx.api.update("Commission_Membres", m.id, { Membre: null, Role: "" });
            }
            await ctx.recharge();
            dessine();
          },
        }, icone("corbeille")))));
    }
    selM.replaceChildren(
      h("option", { value: "" }, "— choisir —"),
      ...membresSection.filter((m) => !deja.includes(m.id)).map((m) => h("option", { value: String(m.id) }, nomMembre(m))));
  };
  dessine();
  const btnAjoute = h("button", { class: "btn btn-petit", onclick: async () => {
    if (!selM.value) { selM.focus(); return; }
    await ctx.api.create("Commission_Membres", { Commission: commission.id, Membre: Number(selM.value), Role: selR.value });
    await ctx.recharge();
    annonce("Membre ajouté à la commission.");
    dessine();
  } }, icone("plus"), "Ajouter");
  modal("Membres de " + (commission.fields.Nom || "la commission"),
    h("div", { style: "display:grid;gap:0.7rem" },
      liste,
      h("div", { style: "display:grid;grid-template-columns:2fr 1fr auto;gap:0.5rem;align-items:end" },
        champLibelle("Membre", selM),
        champLibelle("Rôle", selR),
        btnAjoute)),
    []);
}

// ---- Bibliothèque : suivi des décisions, trames ----

function pageDecisions(ctx) {
  const { store } = ctx;
  const { lignes, sansNumero } = registreActes(store);
  const btnNumero = h("button", {
    class: "btn btn-secondaire btn-petit", style: "margin:0.4rem 0 0.8rem",
    onclick: async () => {
      const { attributions, restantes } = numeroerActes(store);
      if (!restantes) { annonce("Toutes les décisions portent déjà leur numéro."); return; }
      for (const a of attributions) {
        await ctx.api.update("Decisions", a.id, { Numero_acte: a.numero });
      }
      await ctx.recharge();
      annonce(attributions.length + " décision(s) numérotée(s) : " +
        attributions.map((a) => a.numero).join(", ") + ".");
    },
  }, icone("check"), "Numéroter les décisions non numérotées");
  // Export du registre : les cinq formats des listes, sur les décisions
  // numérotées.
  const LIBELLES_REGISTRE = {
    Numero_acte: "N° acte", Date: "Date", Section: "Section", Affaire: "Affaire",
    Poursuivi: "Poursuivi", Nature: "Nature", Libelle: "Libellé",
  };
  const btnExportRegistre = lignes.length ? boutonExportListe({
    id: "btn-export-registre",
    titre: "Registre des actes",
    sousTitre: "Décisions numérotées",
    nomFichier: "registre-des-actes",
    donnees: () => ({
      colonnes: COLONNES_REGISTRE.map((c) => LIBELLES_REGISTRE[c] || c),
      lignes: lignes.map((l) => COLONNES_REGISTRE.map((c) => l[c])),
    }),
  }) : null;
  const tableau = lignes.length
    ? h("table", { class: "tableau", id: "tableau-registre" },
        h("thead", {}, h("tr", {},
          h("th", {}, "N° d'acte"), h("th", {}, "Date"), h("th", {}, "Section"),
          h("th", {}, "Affaire"), h("th", {}, "Poursuivi"), h("th", {}, "Nature"),
          h("th", {}, "Sanction ou issue"), h("th", { class: "sr-only", scope: "col" }, "Actions"))),
        h("tbody", {}, ...lignes.map((l) => h("tr", {},
          h("td", { class: "mono" }, l.Numero_acte),
          h("td", {}, l.Date ? fmtDate(l.Date) : "—"),
          h("td", {}, l.Section),
          h("td", {}, h("a", { href: "#/affaire/" + (store.parId("Decisions", l.id)?.fields.Affaire || "") }, l.Affaire)),
          h("td", {}, l.Poursuivi),
          h("td", {}, l.Nature),
          h("td", {}, l.Libelle.replace(/^[^—]*—\s*/, "")),
          h("td", {}, h("button", {
            class: "btn btn-secondaire btn-petit", title: "Ouvrir la fiche et l'atelier de décision",
            onclick: () => ctx.navigue("#/affaire/" + (store.parId("Decisions", l.id)?.fields.Affaire || "")),
          }, icone("crayon"), "Rédiger"))))))
    : h("p", { class: "muted petit" }, "Aucune décision numérotée pour l'instant.");
  return panneau("Registre des actes",
    "Les décisions rendues, numérotées par section et par année : une série continue, vérifiable, exportable. Le numéro suit le prononcé (à défaut, la notification) ; il n'est jamais réutilisé.",
    h("div", { style: "display:flex;flex-wrap:wrap;gap:0.4rem" }, btnNumero, btnExportRegistre),
    sansNumero.length
      ? h("p", { class: "muted petit", id: "note-sans-numero" },
          sansNumero.length + " décision(s) sans numéro : « Numéroter les décisions non numérotées » leur attribue le suivant de leur série.")
      : null,
    tableau);
}

// Suppression d'une trame : le serveur Grist sait en général supprimer la
// ligne ; quand son API ne le permet pas (constat 1.7.22), la ligne est vidée
// et quitte la liste, comme une coquille masquée par l'interface.
function supprimeTrame(ctx, trame, apres) {
  const nom = trame.fields.Nom || "Trame";
  modal("Supprimer la trame",
    h("div", {},
      h("p", { style: "margin-top:0" },
        "La trame « " + nom + " » va être supprimée du document. Cette action est irréversible."),
      h("p", { class: "muted petit" },
        "Si le serveur ne sait pas supprimer la ligne, elle sera vidée et n'apparaîtra plus dans la liste.")),
    [{
      libelle: "Supprimer définitivement",
      fait: async () => {
        if (!await ctx.api.supprime("Trames", trame.id)) {
          await ctx.api.update("Trames", trame.id, {
            Nom: "", Objet: "", Template_contenu: "", Active: false,
          });
        }
        await ctx.recharge();
        annonce("Trame supprimée.");
        if (apres) apres();
      },
    }]);
}

function pageTrames(ctx, idTrame) {
  if (idTrame) return editeurTrame(ctx, idTrame);
  const { store } = ctx;
  // Les coquilles vidées par une suppression sans DELETE serveur ne
  // remontent pas : une trame vit toujours sous un nom.
  const trames = () => store.table("Trames").filter((t) => String(t.fields.Nom || "").trim());
  const btnAjout = h("button", { class: "btn btn-secondaire btn-petit", style: "margin:0.4rem 0 0.8rem", onclick: () => formeAjout(ctx, "Ajouter une trame", [
    { cle: "Nom", libelle: "Nom de la trame", requis: true },
    { cle: "Format", libelle: "Format", type: "select", options: store.table("Formats").map((x) => [x.id, x.fields.Nom || "Format"]) },
    { cle: "Objet", libelle: "Objet" },
  ], async (v) => {
    const id = await ctx.api.create("Trames", { Nom: v.Nom, Format: Number(v.Format), Objet: v.Objet || "", Active: true, Template_contenu: "" });
    annonce("Trame créée.");
    location.hash = "#/parametres/trames/" + id;
  }) }, icone("plus"), "Ajouter une trame");
  const inpRecherche = h("input", {
    type: "search",
    class: "doc-palette-recherche",
    style: "max-width:420px",
    placeholder: "Chercher une trame (nom, auteur, voie)…",
    "aria-label": "Chercher une trame",
  });
  const zoneListe = h("div", {});
  const majListe = () => {
    const q = String(inpRecherche.value || "").trim().toLowerCase();
    const visibles = trames().filter((t) => !q ||
      [t.fields.Nom, t.fields.Voie, t.fields.Auteur,
        store.champ("Formats", t.fields.Format, "Nom")]
        .filter(Boolean).join(" ").toLowerCase().includes(q));
    if (!visibles.length) {
      zoneListe.replaceChildren(h("p", { class: "muted petit" },
        q ? "Aucune trame ne correspond à « " + q + " »." : "Aucune trame pour l'instant."));
      return;
    }
    zoneListe.replaceChildren(listeReglage(visibles.map((t) => ({
      principal: t.fields.Nom || "Trame",
      secondaire: [t.fields.Voie, t.fields.Auteur, t.fields.Active === false ? "désactivée" : null].filter(Boolean).join(" · ") || "—",
      actions: [
        h("button", {
          class: "btn btn-petit btn-secondaire", type: "button",
          "aria-label": "Modifier la trame " + (t.fields.Nom || ""),
          onclick: () => { location.hash = "#/parametres/trames/" + t.id; },
        }, icone("crayon"), "Modifier"),
        h("button", {
          class: "btn btn-petit btn-secondaire btn-icone", type: "button",
          title: "Supprimer la trame",
          "aria-label": "Supprimer la trame " + (t.fields.Nom || ""),
          onclick: () => supprimeTrame(ctx, t, majListe),
        }, icone("corbeille")),
      ],
    }))));
  };
  inpRecherche.addEventListener("input", majListe);
  majListe();
  return panneau("Trames",
    "Les modèles dont partent les documents générés, rangés par voie de procédure. Chaque trame s'ouvre dans l'éditeur, sur sa feuille A4.",
    btnAjout,
    inpRecherche,
    zoneListe);
}

// Combo filtrant (carte 151) : une liste déroulante qui se cherche. Les
// listes longues, formats en tête, imposaient de tout parcourir à la main ;
// le champ de recherche ramène le bon choix à un coup d'œil.
function comboFiltrant(libelle, options, courante, valeurAffichee, surChoix) {
  let choix = courante;
  const bouton = h("button", { type: "button", class: "combo-bouton", "aria-haspopup": "listbox", "aria-expanded": "false", "aria-label": libelle },
    h("span", { class: "combo-valeur" }, valeurAffichee || "—"),
    h("span", { class: "combo-fleche", "aria-hidden": "true" }, "▾"));
  const inp = h("input", { type: "search", class: "combo-recherche", placeholder: "Chercher (" + options.length + " options)…", "aria-label": "Chercher dans " + libelle.toLowerCase() });
  const liste = h("div", { class: "combo-liste", role: "listbox", "aria-label": libelle });
  const voile = h("div", { class: "combo-voile" });
  const panneau = h("div", { class: "combo-panneau" }, inp, liste);
  let ouvert = false;
  const ferme = () => {
    ouvert = false;
    bouton.setAttribute("aria-expanded", "false");
    voile.remove();
    panneau.remove();
  };
  const maj = () => {
    const q = String(inp.value || "").trim().toLowerCase();
    const visibles = options.filter((o) => !q || String(o.libelle).toLowerCase().includes(q));
    liste.replaceChildren(...visibles.map((o) => h("button", {
      type: "button", class: "combo-option" + (o.valeur === choix ? " actif" : ""), role: "option",
      "aria-selected": o.valeur === choix ? "true" : "false",
      onclick: () => {
        const precedent = choix;
        choix = o.valeur;
        ferme();
        bouton.querySelector(".combo-valeur").textContent = o.libelle;
        if (surChoix) surChoix(o.valeur, o.libelle, precedent);
      },
    }, o.libelle)));
    if (!visibles.length) liste.append(h("p", { class: "muted petit", style: "margin:0.2rem" }, "Aucune option ne correspond."));
  };
  voile.addEventListener("click", ferme);
  inp.addEventListener("keydown", (ev) => { if (ev.key === "Escape") ferme(); });
  inp.addEventListener("input", maj);
  bouton.addEventListener("click", () => {
    if (ouvert) { ferme(); return; }
    ouvert = true;
    bouton.setAttribute("aria-expanded", "true");
    bouton.after(voile, panneau);
    inp.value = "";
    maj();
    inp.focus();
  });
  return h("div", { class: "combo" }, bouton);
}

// L'éditeur de trames (3C-5) : la même feuille A4 que l'éditeur de
// documents, mais les balises y restent visibles, puisque c'est un modèle.
// Réservé aux propriétaires du document : la page vit dans les réglages.
function editeurTrame(ctx, idTrame) {
  const { store } = ctx;
  const trame = store.parId("Trames", idTrame);
  if (!trame) return panneau("Trames", null,
    h("p", { class: "vide" }, "Cette trame n'existe plus."),
    h("a", { class: "btn btn-secondaire btn-petit", href: "#/parametres/trames" }, icone("retour"), "Toutes les trames"));
  const f = trame.fields;
  const inpNom = h("input", { type: "text", value: String(f.Nom || ""), style: STYLE_CHAMP_IA, "aria-label": "Nom de la trame" });
  const inpObjet = h("input", { type: "text", value: String(f.Objet || ""), style: STYLE_CHAMP_IA, "aria-label": "Objet de la trame" });
  // Les listes longues deviennent des combos filtrants (carte 151) :
  // format, auteur, destinataire, voie de procédure se cherchent au clavier.
  const optionVide = { valeur: "", libelle: "—" };
  let formatChoisi = f.Format || null;
  let auteurChoisi = f.Auteur || "";
  let destinataireChoisi = f.Destinataire || "";
  let voieChoisi = f.Voie || "";
  const formatCourant = store.table("Formats").find((x) => x.id === f.Format);
  const comboFormat = comboFiltrant("Format de la trame",
    store.table("Formats").map((x) => ({ valeur: x.id, libelle: x.fields.Nom || "Format" })),
    formatChoisi, formatCourant ? (formatCourant.fields.Nom || "Format") : "—",
    (v) => { formatChoisi = Number(v) || null; });
  const comboAuteur = comboFiltrant("Auteur du document",
    [optionVide, ...AUTEURS_TRAME.map((a) => ({ valeur: a, libelle: a }))],
    auteurChoisi, f.Auteur || "—", (v) => { auteurChoisi = v; });
  const comboDestinataire = comboFiltrant("Destinataire du document",
    [optionVide, ...DESTINATAIRES_TRAME.map((d) => ({ valeur: d, libelle: d }))],
    destinataireChoisi, f.Destinataire || "—", (v) => { destinataireChoisi = v; });
  const selPublic = h("select", { "aria-label": "Public visé", style: STYLE_CHAMP_IA },
    h("option", { value: "" }, "—"),
    ...PUBLICS.map((v) => h("option", { value: v, selected: v === f.Public }, v)));
  const comboVoie = comboFiltrant("Voie de procédure",
    [optionVide, ...VOIES_TRAME.map((v) => ({ valeur: v, libelle: v }))],
    voieChoisi, f.Voie || "—", (v) => { voieChoisi = v; });
  const chkActive = h("input", { type: "checkbox" });
  chkActive.checked = f.Active !== false;
  const chkDecision = h("input", { type: "checkbox" });
  chkDecision.checked = !!f.Decision_definitive;
  // Audience par défaut des documents issus de la trame : copiée sur le
  // document à sa création, réglable ensuite document par document.
  const casesAudienceTrame = AUDIENCES_PUB.map((a) => {
    const c = h("input", { type: "checkbox", value: a });
    c.checked = Array.isArray(f.Audience_defaut) && f.Audience_defaut.includes(a);
    return c;
  });

  // La feuille : le contenu de la trame, balises visibles et éditables.
  const page = h("div", {
    class: "doc-page",
    role: "textbox",
    "aria-multiline": "true",
    "aria-label": "Contenu de la trame, texte modifiable",
    spellcheck: "true",
  });
  page.contentEditable = "true";
  page.innerHTML = String(f.Template_contenu || "");

  // Valeurs de démonstration (carte 151) : au survol d'une balise, la
  // palette montre ce qu'elle vaut sur l'affaire de démonstration, pour
  // raccorder le modèle à la réalité sans quitter l'éditeur.
  const affaireDemo = (store.affaires && store.affaires()[0]) || (store.table("Affaires") || [])[0] || null;
  let valeursDemo = {};
  if (affaireDemo) {
    try {
      const c = contexte(store, affaireDemo.id, trame.id);
      for (const b of BALISES_TRAME) {
        try {
          let v = rendBalises(rendVariables(b.balise, c.variables), c.scope);
          v = String(v).replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "").trim();
          if (v === b.balise) v = "";
          valeursDemo[b.balise] = v;
        } catch (e) { valeursDemo[b.balise] = ""; }
      }
    } catch (e) { valeursDemo = {}; }
  }

  // Les balises du modèle, à déposer au curseur comme les données de
  // l'éditeur de documents.
  const inpPalette = h("input", {
    type: "search",
    class: "doc-palette-recherche",
    placeholder: "Chercher une balise (nom, date, numéro)…",
    "aria-label": "Chercher une balise à insérer",
  });
  const zonePalette = h("div", { class: "doc-palette-liste" });
  const insereAuCurseur = (texte) => {
    if (modeAffichage !== "modele") {
      annonce("Revenez au modèle pour insérer une balise.");
      return;
    }
    const selDom = window.getSelection();
    if (!selDom || !selDom.rangeCount || !page.contains(selDom.anchorNode)) {
      const r = document.createRange();
      r.selectNodeContents(page);
      r.collapse(false);
      selDom.removeAllRanges();
      selDom.addRange(r);
    }
    page.focus();
    document.execCommand("insertText", false, texte);
  };
  const majPalette = () => {
    const q = String(inpPalette.value || "").trim().toLowerCase();
    const items = BALISES_TRAME.filter((b) => !q || (b.label + " " + b.balise).toLowerCase().includes(q));
    zonePalette.replaceChildren(...items.map((b) => h("button", {
      class: "doc-palette-item",
      type: "button",
      title: "Insérer : " + b.balise + (valeursDemo[b.balise]
        ? ". Valeur de démonstration : " + valeursDemo[b.balise]
        : ". Valeur remplie à la génération du document."),
      onmousedown: (ev) => { ev.preventDefault(); insereAuCurseur(b.balise); },
    },
      h("span", { class: "doc-palette-label" }, b.label),
      h("span", { class: "doc-palette-valeur" }, b.balise))));
    if (!items.length)
      zonePalette.append(h("p", { class: "muted petit", style: "margin:0" }, "Aucune balise ne correspond."));
  };
  inpPalette.addEventListener("input", majPalette);
  majPalette();

  const btnEnregistrer = h("button", { class: "btn", type: "button", onclick: async () => {
    await ctx.api.update("Trames", trame.id, {
      Nom: inpNom.value.trim() || "Trame",
      Objet: inpObjet.value.trim(),
      Format: formatChoisi,
      Auteur: auteurChoisi,
      Destinataire: destinataireChoisi,
      Public: selPublic.value,
      Voie: voieChoisi,
      Active: chkActive.checked,
      Decision_definitive: chkDecision.checked,
      Audience_defaut: ["L", ...casesAudienceTrame.filter((c) => c.checked).map((c) => c.value)],
      Template_contenu: modeAffichage === "modele" ? page.innerHTML : htmlModele,
    });
    await ctx.recharge();
    annonce("Trame enregistrée.");
  } }, icone("check"), "Enregistrer la trame");

  // La suppression vit dans l'éditeur aussi : action rare, donc discrète,
  // mais toujours à côté de celle qui sauvegarde.
  const btnSupprimer = h("button", {
    class: "btn btn-secondaire btn-petit", type: "button",
    style: "margin-top:0.4rem",
    onclick: () => supprimeTrame(ctx, trame, () => { location.hash = "#/parametres/trames"; }),
  }, icone("corbeille"), "Supprimer la trame");


  // Bascule Modèle / Aperçu (carte 151) : le modèle garde ses balises
  // visibles ; l'aperçu habille la trame avec les données de l'affaire de
  // démonstration et la feuille de style du format, en-tête et pied compris.
  let modeAffichage = "modele";
  let htmlModele = String(f.Template_contenu || "");
  const ongletModele = h("button", { type: "button", class: "trame-mode actif", role: "tab", "aria-selected": "true" }, "Modèle");
  const ongletApercu = h("button", { type: "button", class: "trame-mode", role: "tab", "aria-selected": "false" }, "Aperçu");
  ongletApercu.disabled = !affaireDemo;
  const noteApercu = h("p", { class: "muted petit", style: "display:none;margin:0 0 0.4rem" },
    "Aperçu : la trame remplie avec les données de l'affaire de démonstration. Revenez au modèle pour continuer l'édition.");
  const barre = barreOutils(page, "Mise en forme de la trame");
  const basculeMode = (mode) => {
    if (mode === modeAffichage || !affaireDemo) return;
    if (mode === "apercu") {
      htmlModele = page.innerHTML;
      let corpsApercu = htmlModele;
      try {
        const c = contexte(store, affaireDemo.id, trame.id);
        corpsApercu = rendBalises(rendVariables(htmlModele, c.variables), c.scope);
      } catch (e) { /* sans contexte, l'aperçu retombe sur le modèle brut */ }
      const rendu = rendDocument(store, affaireDemo.id, trame.id, {}, corpsApercu);
      page.innerHTML = rendu ? corpsDe(rendu.html) : htmlModele;
      page.contentEditable = "false";
      page.classList.add("trame-apercu");
      barre.style.display = "none";
      noteApercu.style.display = "";
    } else {
      page.innerHTML = htmlModele;
      page.contentEditable = "true";
      page.classList.remove("trame-apercu");
      barre.style.display = "";
      noteApercu.style.display = "none";
    }
    modeAffichage = mode;
    ongletModele.classList.toggle("actif", mode === "modele");
    ongletModele.setAttribute("aria-selected", mode === "modele" ? "true" : "false");
    ongletApercu.classList.toggle("actif", mode === "apercu");
    ongletApercu.setAttribute("aria-selected", mode === "apercu" ? "true" : "false");
  };
  ongletModele.addEventListener("click", () => basculeMode("modele"));
  ongletApercu.addEventListener("click", () => basculeMode("apercu"));
  const ongletsModes = h("div", { class: "trame-modes", role: "tablist", "aria-label": "Mode d'affichage de la trame" }, ongletModele, ongletApercu);

  return h("div", { class: "doc-editeur trame-editeur" },
    h("aside", { class: "doc-reglages" },
      h("div", { class: "carte" },
        h("h2", { class: "titre-bloc" }, "Réglages de la trame"),
        champLibelle("Nom", inpNom),
        champLibelle("Objet", inpObjet),
        champLibelle("Format", comboFormat),
        champLibelle("Auteur", comboAuteur),
        champLibelle("Destinataire", comboDestinataire),
        champLibelle("Public", selPublic),
        champLibelle("Voie de procédure", comboVoie),
        h("label", { style: "display:flex;gap:0.4rem;align-items:center" }, chkActive, "Trame active"),
        h("label", { style: "display:flex;gap:0.4rem;align-items:center" }, chkDecision, "Décision définitive"),
        champLibelle("Audience par défaut (publication)",
          h("div", { style: "display:flex;flex-wrap:wrap;gap:0.35rem 1rem" },
            ...AUDIENCES_PUB.map((a, i) => h("label", { style: "display:flex;gap:0.35rem;align-items:center" },
              casesAudienceTrame[i], h("span", { class: "petit" }, a))))),
        btnEnregistrer, btnSupprimer),
      h("div", { class: "carte" },
        h("h2", { class: "titre-bloc" }, "Balises du modèle"),
        h("p", { class: "muted petit", style: "margin:0" },
          "Cherchez une balise, cliquez : elle s'insère dans la trame à l'endroit du curseur. " +
          "Au moment de générer, chaque balise prend la valeur de l'affaire."),
        inpPalette,
        zonePalette),
      h("p", { class: "muted petit", style: "margin:0" },
        "La trame se règle à gauche et s'écrit à droite, comme une feuille de papier : " +
        "les balises y restent visibles, puisque c'est un modèle."),
      h("a", { class: "btn btn-secondaire btn-petit", href: "#/parametres/trames" }, icone("retour"), "Toutes les trames")),
    h("div", { class: "doc-zone" },
      ongletsModes,
      barre,
      noteApercu,
      h("div", { class: "doc-feuille" }, page)));
}

// ---- Outil : mise en page des trames (carte 151) ----
// L'atelier de mise en page : modes d'en-tête (dont le bloc-marque),
// tutelle et dénomination de l'établissement, pied de page ancré en bas ou
// à la suite, numérotation, marges en centimètres. Chaque réglage se voit
// aussitôt sur la feuille d'aperçu. Le mode d'en-tête, la dénomination et
// le logo s'enregistrent sur la fiche Établissement (colonne
// Entete_documents) ; les formats portent déjà la feuille de style et la
// numérotation. Le pied et les marges restent des réglages d'aperçu
// locaux, en attendant que les formats gagnent leurs colonnes.
const CLE_MISE_EN_PAGE = "ceres-mise-en-page";
function reglagesMiseEnPage() {
  let v = {};
  try { v = JSON.parse(localStorage.getItem(CLE_MISE_EN_PAGE) || "{}"); } catch (e) { v = {}; }
  const num = (x, defaut) => { const n = Number(x); return n > 0 && n < 6 ? n : defaut; };
  return {
    pied: v.pied === "suite" ? "suite" : "bas",
    numeroter: v.numeroter !== false,
    marges: {
      h: num(v.marges && v.marges.h, 1.6),
      d: num(v.marges && v.marges.d, 1.7),
      b: num(v.marges && v.marges.b, 1.6),
      g: num(v.marges && v.marges.g, 1.7),
    },
  };
}

function pageMiseEnPage(ctx) {
  const { store } = ctx;
  const etab = store.etablissement();
  const r = reglagesMiseEnPage();
  const enteteCourant = String((etab && etab.fields.Entete_documents) || ENTETES_DOCUMENT[0]);
  const inpMarges = {};

  const radiosEntete = ENTETES_DOCUMENT.map((m) => {
    const radio = h("input", { type: "radio", name: "mise-en-page-entete", value: m });
    radio.checked = m === enteteCourant;
    return h("label", { class: "mise-en-page-choix" }, radio, " " + m);
  });
  const inpDenomination = h("input", { type: "text", value: String((etab && etab.fields.Denomination) || ""), style: STYLE_CHAMP_IA, "aria-label": "Dénomination de l'établissement" });
  const inpLogo = h("input", { type: "text", value: String((etab && etab.fields.Logo) || ""), style: STYLE_CHAMP_IA, "aria-label": "Logo de l'établissement (chemin ou URL)" });
  const inpTutelle = h("input", { type: "text", value: String((etab && etab.fields.Tutelle) || "Ministère chargé de l'agriculture"), disabled: true, style: STYLE_CHAMP_IA });
  const radiosPied = [
    { valeur: "bas", libelle: "Ancré en bas de page" },
    { valeur: "suite", libelle: "À la suite du corps du document" },
  ].map((x) => {
    const radio = h("input", { type: "radio", name: "mise-en-page-pied", value: x.valeur });
    radio.checked = r.pied === x.valeur;
    return h("label", { class: "mise-en-page-choix" }, radio, " " + x.libelle);
  });
  const chkNumeroter = h("input", { type: "checkbox" });
  chkNumeroter.checked = !!r.numeroter;
  const marge = (cle, libelle) => {
    const inp = h("input", { type: "number", min: "0.5", max: "5", step: "0.1", value: String(r.marges[cle]), style: STYLE_CHAMP_IA, "aria-label": libelle });
    inpMarges[cle] = inp;
    return champLibelle(libelle, inp);
  };
  const marges = [
    marge("h", "Marge haute (cm)"),
    marge("d", "Marge droite (cm)"),
    marge("b", "Marge basse (cm)"),
    marge("g", "Marge gauche (cm)"),
  ];

  // L'aperçu : la feuille réagit au réglage, comme une page de garde.
  const apercu = h("div", { class: "doc-page mise-en-page-apercu", "aria-label": "Aperçu de la mise en page" });
  function majApercu() {
    const coche = (nom) => document.querySelector("input[name=" + nom + "]:checked");
    const mode = (coche("mise-en-page-entete") || {}).value || ENTETES_DOCUMENT[0];
    const piedMode = (coche("mise-en-page-pied") || {}).value || "bas";
    const denomination = inpDenomination.value.trim();
    const logo = inpLogo.value.trim();
    const entete = h("div", { class: "doc-entete" });
    if (mode === ENTETES_DOCUMENT[0]) {
      if (logo) entete.append(h("img", { src: logo, alt: "" }));
      if (denomination) entete.append(h("div", {}, h("strong", {}, denomination)));
    } else if (mode.includes("Logo seul")) {
      if (logo) entete.append(h("img", { src: logo, alt: "" }));
    } else if (mode.includes("Texte seul")) {
      if (denomination) entete.append(h("div", {}, h("strong", {}, denomination)));
    } else if (mode.includes("Marianne")) {
      entete.classList.add("doc-entete-marianne");
      entete.append(h("img", { class: "bloc-marque", src: BLOC_MARIANNE, alt: "République Française" }));
      if (logo) entete.append(h("img", { class: "logo-etab", src: logo, alt: "" }));
    }
    const ville = String((etab && etab.fields.Ville) || "");
    const pied = h("div", { class: "mise-en-page-pied" + (piedMode === "bas" ? " pied-bas" : "") },
      (denomination || "Établissement") + (ville ? ", " + ville : "") + " \u00b7 " + inpTutelle.value +
      (chkNumeroter.checked ? " \u00b7 page 1/2" : ""));
    const corps = h("div", { class: "mise-en-page-corps" },
      h("p", {}, "Le corps du document vient ici : la trame choisie, remplie à la génération avec les données de l'affaire."),
      h("p", {}, "L'en-tête et le pied de page suivent les réglages de gauche ; la feuille de style du format habille le tout."));
    apercu.replaceChildren();
    if (entete.childNodes.length) apercu.append(entete);
    apercu.append(corps, pied);
    apercu.style.padding = String(Number(inpMarges.h.value) || 1.6) + "cm " +
      String(Number(inpMarges.d.value) || 1.7) + "cm " +
      String(Number(inpMarges.b.value) || 1.6) + "cm " +
      String(Number(inpMarges.g.value) || 1.7) + "cm";
  }
  radiosEntete.forEach((x) => x.querySelector("input").addEventListener("change", majApercu));
  radiosPied.forEach((x) => x.querySelector("input").addEventListener("change", majApercu));
  chkNumeroter.addEventListener("change", majApercu);
  Object.values(inpMarges).forEach((inp) => inp.addEventListener("input", majApercu));
  inpDenomination.addEventListener("input", majApercu);
  inpLogo.addEventListener("input", majApercu);

  const btn = h("button", { class: "btn", style: "margin-top:0.6rem", onclick: async () => {
    try {
      const valeurs = { Denomination: inpDenomination.value.trim(), Logo: inpLogo.value.trim() };
      const modeCoche = document.querySelector("input[name=mise-en-page-entete]:checked");
      if (modeCoche) valeurs.Entete_documents = modeCoche.value;
      if (!etab) await ctx.api.create("Etablissement", valeurs);
      else await ctx.api.update("Etablissement", etab.id, valeurs);
      const reg = {
        pied: (document.querySelector("input[name=mise-en-page-pied]:checked") || {}).value || "bas",
        numeroter: chkNumeroter.checked,
        marges: {
          h: Number(inpMarges.h.value) || 1.6,
          d: Number(inpMarges.d.value) || 1.7,
          b: Number(inpMarges.b.value) || 1.6,
          g: Number(inpMarges.g.value) || 1.7,
        },
      };
      localStorage.setItem(CLE_MISE_EN_PAGE, JSON.stringify(reg));
      await ctx.recharge();
      annonce("Mise en page enregistrée.");
    } catch (e) {
      alerte(document.body, String(e.message || e));
    }
  } }, icone("check"), "Enregistrer");

  majApercu();
  return panneau("Mise en page",
    "L'en-tête, le pied de page et les marges des documents ; chaque réglage se voit aussitôt sur l'aperçu.",
    h("div", { class: "mise-en-page-grille" },
      h("div", { class: "mise-en-page-reglages" },
        h("h2", { class: "titre-bloc" }, "En-tête"),
        ...radiosEntete,
        champLibelle("Dénomination de l'établissement", inpDenomination),
        champLibelle("Tutelle (réglée sur la fiche Établissement)", inpTutelle),
        champLibelle("Logo (chemin ou URL)", inpLogo),
        h("h2", { class: "titre-bloc", style: "margin-top:1rem" }, "Pied de page"),
        ...radiosPied,
        h("label", { class: "mise-en-page-choix" }, chkNumeroter, " Numéroter les pages"),
        h("h2", { class: "titre-bloc", style: "margin-top:1rem" }, "Marges"),
        h("div", { class: "mise-en-page-marges" }, ...marges),
        h("p", { class: "muted petit", style: "margin:0" },
          "Le mode d'en-tête, la dénomination et le logo s'enregistrent sur la fiche Établissement ; " +
          "le pied et les marges restent des réglages d'aperçu locaux, les formats gagneront leurs colonnes plus tard."),
        btn),
      h("div", { class: "doc-feuille mise-en-page-apercu-cadre" }, apercu)));
}

// ---- Outil : établissement ----

const CHAMPS_ETAB = [
  ["Denomination", "Dénomination"],
  ["Acronyme", "Acronyme (numérotation des affaires)"],
  ["Adresse", "Adresse"],
  ["Code_postal", "Code postal"],
  ["Ville", "Ville"],
  ["Telephone", "Téléphone"],
  ["Email", "Courriel"],
  ["Site_web", "Site web"],
  ["Logo", "Logo (chemin ou URL)"],
  ["Dirigeant", "Dirigeant (nom)"],
  ["Qualite_dirigeant", "Qualité du dirigeant"],
  ["Civilite_dirigeant", "Civilité du dirigeant (Mme / M.)"],
];

function pageEtablissement(ctx) {
  const { store } = ctx;
  const etab = store.etablissement();
  const controles = {};
  for (const [cle, libelle] of CHAMPS_ETAB) {
    controles[cle] = h("input", { type: "text", value: String((etab && etab.fields[cle]) || ""), style: STYLE_CHAMP_IA, autocomplete: "off" });
  }
  const inpTutelle = h("input", { type: "text", value: String((etab && etab.fields.Tutelle) || "Ministère chargé de l'agriculture"), disabled: true, style: STYLE_CHAMP_IA });
  // Gabarit de numérotation (Catalogues, Paramètre format_numero) :
  // l'aperçu « Prochain numéro » se recalcule à la frappe, sur le gabarit
  // comme sur l'acronyme.
  const inpFormat = h("input", { type: "text", value: formatNumero(store), style: STYLE_CHAMP_IA, autocomplete: "off" });
  const apercuNumero = h("p", { class: "muted petit", style: "margin:0" }, "");
  const majApercuNumero = () => {
    apercuNumero.textContent = "Prochain numéro : " + prochainNumero(store.affaires(),
      normaliseFormatNumero(inpFormat.value), controles.Acronyme.value.trim(), String(new Date().getFullYear()));
  };
  inpFormat.addEventListener("input", majApercuNumero);
  controles.Acronyme.addEventListener("input", majApercuNumero);
  majApercuNumero();
  const selEntete = h("select", { style: STYLE_CHAMP_IA },
    ...ENTETES_DOCUMENT.map((m) => h("option", { value: m, selected: (etab && etab.fields.Entete_documents) === m || null }, m)));
  const btn = h("button", { class: "btn btn-petit", style: "margin-top:0.6rem", onclick: async () => {
    try {
      const valeurs = { Entete_documents: selEntete.value };
      for (const [cle] of CHAMPS_ETAB) valeurs[cle] = controles[cle].value.trim();
      if (!etab) await ctx.api.create("Etablissement", valeurs);
      else await ctx.api.update("Etablissement", etab.id, valeurs);
      // Le gabarit vit dans Catalogues (Paramètre format_numero) : ligne
      // mise à jour si elle existe, créée sinon (document amorcé avant
      // le paramètre).
      const ligneFormat = store.table("Catalogues")
        .find((r) => r.fields.Categorie === "Paramètre" && r.fields.Cle === "format_numero");
      const valeurFormat = normaliseFormatNumero(inpFormat.value);
      if (ligneFormat) await ctx.api.update("Catalogues", ligneFormat.id, { Valeur: valeurFormat });
      else await ctx.api.create("Catalogues", {
        Categorie: "Paramètre", Libelle: "Format de numérotation des affaires",
        Groupe: "Numérotation", Cle: "format_numero", Valeur: valeurFormat,
      });
      await ctx.recharge();
      annonce("Établissement enregistré.");
    } catch (e) {
      alerte(document.body, String(e.message || e));
    }
  } }, icone("check"), "Enregistrer");
  return panneau("Établissement",
    "L'identité de l'établissement ; l'en-tête des documents générés suit le réglage d'affichage ci-dessous.",
    h("div", { style: "display:grid;gap:0.7rem" },
      champLibelle("Dénomination", controles.Denomination),
      champLibelle("Acronyme (numérotation des affaires)", controles.Acronyme),
      champLibelle("Gabarit des numéros d'affaires", inpFormat),
      apercuNumero,
      champLibelle("Tutelle (verrouillée)", inpTutelle),
      champLibelle("Adresse", controles.Adresse),
      champLibelle("Code postal", controles.Code_postal),
      champLibelle("Ville", controles.Ville),
      champLibelle("Téléphone", controles.Telephone),
      champLibelle("Courriel", controles.Email),
      champLibelle("Site web", controles.Site_web),
      champLibelle("Logo (chemin ou URL)", controles.Logo),
      champLibelle("Dirigeant (nom)", controles.Dirigeant),
      champLibelle("Qualité du dirigeant", controles.Qualite_dirigeant),
      champLibelle("Civilité du dirigeant (Mme / M.)", controles.Civilite_dirigeant),
      champLibelle("En-tête des documents", selEntete),
      h("p", { class: "muted petit", style: "margin:0" },
        "« Logo et nom de létablissement » : le logo et la dénomination en tête des documents ; " +
        "« Logo seul » : le logo seul ; « Texte seul » : la dénomination seule ; " +
        "« Bloc marque Marianne + logo établissement » : bloc-marque officiel de la République " +
        "à gauche, logo de l'établissement à droite (charte institutionnelle)."),
      btn));
}

// ---- Outil : statistiques, données, profil ----

function compteCle(entrees) {
  const comptes = {};
  for (const e of entrees) comptes[e] = (comptes[e] || 0) + 1;
  return Object.entries(comptes).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), "fr"));
}

// Année lue dans le rapport : le temps de la page, elle survit aux re-rendus.
let anneeRapport = null;

function anneeDe(iso) {
  const m = String(iso || "").match(/^(\d{4})/);
  return m ? m[1] : null;
}

function pageStats(ctx) {
  const { store } = ctx;
  const affaires = store.affaires();
  const decisions = store.table("Decisions");
  const MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

  // Années proposées : celles des enregistrements et des décisions.
  const annees = [...new Set([
    ...affaires.map((a) => anneeDe(a.fields.Date_enregistrement)),
    ...decisions.map((d) => anneeDe(d.fields.Date_prononcement || d.fields.Date_notification)),
  ].filter(Boolean))].sort().reverse();
  const courante = String(new Date().getFullYear());
  if (!anneeRapport || !annees.includes(anneeRapport)) {
    anneeRapport = annees.includes(courante) ? courante : (annees[0] || courante);
  }
  const selAnnee = h("select", { id: "sel-annee-rapport", "aria-label": "Année du rapport" },
    ...annees.map((a) => h("option", { value: a }, a)));
  selAnnee.value = anneeRapport;
  selAnnee.addEventListener("change", () => { anneeRapport = selAnnee.value; ctx.rend(); });

  const annee = anneeRapport;
  const enregistrees = affaires.filter((a) => anneeDe(a.fields.Date_enregistrement) === annee);
  const rendues = decisions.filter((d) => anneeDe(d.fields.Date_prononcement || d.fields.Date_notification) === annee);
  const sanctions = rendues.filter((d) => d.fields.Nature === "Sanction");

  // Délai moyen : de l'enregistrement de l'affaire au prononcé.
  const delais = [];
  for (const d of rendues) {
    const aff = d.fields.Affaire ? store.parId("Affaires", d.fields.Affaire) : null;
    const dep = aff && aff.fields.Date_enregistrement;
    if (dep && d.fields.Date_prononcement) {
      delais.push(Math.round((new Date(d.fields.Date_prononcement) - new Date(dep)) / 86400000));
    }
  }
  const delaiMoyen = delais.length ? Math.round(delais.reduce((s, x) => s + x, 0) / delais.length) : null;

  const parMois = MOIS_COURTS.map((m, i) => ({
    label: m,
    valeur: enregistrees.filter((a) => Number(String(a.fields.Date_enregistrement).slice(5, 7)) === i + 1).length,
  }));
  const parNature = compteCle(rendues.map((d) => d.fields.Nature || "—"));
  const parSection = compteCle(enregistrees.map((a) => store.structureSection(a.fields.Section)));
  const parEtat = compteCle(affaires.filter((a) => !a.fields.Archivee).map((a) => a.fields.Etat || "—"));

  const chiffre = (libelle, valeur, sous) => h("div", { class: "tdb-indicateur" },
    h("span", { class: "tdb-nombre mono" }, String(valeur)),
    h("span", { class: "tdb-libelle" }, libelle),
    sous ? h("span", { class: "tdb-sous" }, sous) : null);
  const graphe = (titre, dessin, legende) => h("section", { class: "carte rapport-graphe" },
    h("h3", { class: "titre-bloc" }, titre),
    h("div", { class: "rapport-graphe-corps" }, dessin, legende || null));
  const enParts = (comptes) => comptes.map(([k, n]) => ({ label: k, valeur: n }));

  // Export CSV : les tableaux du rapport, ligne à ligne.
  const btnCsv = h("button", {
    class: "btn btn-secondaire btn-petit",
    onclick: () => {
      const lignes = [["Domaine", "Catégorie", "Nombre"]];
      parMois.forEach((m, i) => lignes.push(["Affaires enregistrées par mois", MOIS_COURTS[i], String(m.valeur)]));
      for (const [k, n] of parNature) lignes.push(["Décisions par nature", k, String(n)]);
      for (const [k, n] of parSection) lignes.push(["Affaires par section", k, String(n)]);
      for (const [k, n] of parEtat) lignes.push(["Affaires actives par état", k, String(n)]);
      lignes.push(["Chiffres", "Affaires enregistrées", String(enregistrees.length)]);
      lignes.push(["Chiffres", "Décisions rendues", String(rendues.length)]);
      lignes.push(["Chiffres", "Sanctions prononcées", String(sanctions.length)]);
      lignes.push(["Chiffres", "Délai moyen (jours)", delaiMoyen === null ? "" : String(delaiMoyen)]);
      const csv = (l) => l.map((c) => '"' + String(c === null || c === undefined ? "" : c).replace(/"/g, '""') + '"').join(";");
      const blob = new Blob(["\ufeff" + lignes.map(csv).join("\r\n")], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = h("a", { href: url, download: "rapport-activite-" + annee + ".csv" });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      annonce("Rapport d'activité " + annee + " exporté (CSV).");
    },
  }, icone("telecharger"), "Exporter (CSV)");
  const btnImprimer = h("button", {
    class: "btn btn-secondaire btn-petit",
    onclick: () => window.print(),
  }, icone("imprimer"), "Imprimer");

  return panneau("Rapport d'activité",
    "Les chiffres de la vie disciplinaire, année par année : affaires enregistrées, décisions rendues, délais, répartitions. L'export CSV emporte les tableaux, l'impression fait le reste.",
    h("div", { style: "display:flex;gap:var(--es-2);flex-wrap:wrap;align-items:center" },
      h("label", { class: "muted petit", for: "sel-annee-rapport" }, "Année"),
      selAnnee, btnCsv, btnImprimer),
    h("div", { class: "tdb-indicateurs", id: "chiffres-rapport" },
      chiffre("Affaires enregistrées", enregistrees.length, "en " + annee),
      chiffre("Décisions rendues", rendues.length, "en " + annee),
      chiffre("Sanctions prononcées", sanctions.length, "parmi les décisions de " + annee),
      chiffre("Délai moyen", delaiMoyen === null ? "—" : delaiMoyen + " j", "de l'enregistrement au prononcé")),
    h("div", { class: "rapport-graphes" },
      graphe("Affaires enregistrées par mois (" + annee + ")", colonnesSVG(parMois)),
      graphe("Décisions par nature (" + annee + ")",
        camembertSVG(enParts(parNature)),
        legendeHTML(enParts(parNature))),
      graphe("Affaires par section (" + annee + ")",
        barresHTML(enParts(parSection), "barres-sections-rapport")),
      graphe("Affaires actives par état (toutes années)",
        anneauSVG(enParts(parEtat)),
        legendeHTML(enParts(parEtat)))));
}

function pageDonnees(ctx) {
  const { store } = ctx;
  const telecharge = (nom, contenu, mime) => {
    const blob = new Blob([contenu], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = h("a", { href: url, download: nom });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  const csv = (ligne) => ligne.map((c) => '"' + String(c === null || c === undefined ? '' : c).replace(/"/g, '""') + '"').join(';');
  // Entêtes et lignes d'une table : les colonnes du schéma (hors formules),
  // à défaut les champs de la première ligne (tables hors schéma).
  const defTable = (t) => TABLES.find((x) => x.id === t) || null;
  const entetesTable = (t) => {
    const def = defTable(t);
    if (def) return def.columns.filter((c) => !c.fields.isFormula).map((c) => c.label || c.id);
    const premiere = store.table(t)[0];
    return premiere ? Object.keys(premiere.fields) : [];
  };
  const lignesTable = (t) => {
    const def = defTable(t);
    const cols = def ? def.columns.filter((c) => !c.fields.isFormula).map((c) => c.id) : null;
    return store.table(t).map((r) => (cols || Object.keys(r.fields)).map((c) => r.fields[c]));
  };
  const nomsTables = () => Object.keys(store.donnees).sort();
  const selTable = h("select", { id: "sel-export-table", "aria-label": "Table à exporter" },
    ...nomsTables().map((t) => h("option", { value: t }, t)));
  const panneauExport = panneau("Données",
    "Emportez les données du document hors de Grist, sans quitter l'outil : sauvegarde complète, table au choix en CSV, ou classeur Excel (une feuille par table).",
    h("div", { style: "display:flex;gap:var(--es-2);flex-wrap:wrap;align-items:center" },
      h("button", { class: "btn btn-secondaire btn-petit", onclick: () => {
        const tables = {};
        for (const t of Object.keys(store.donnees)) tables[t] = store.table(t).map((r) => ({ id: r.id, ...r.fields }));
        telecharge("donnees-sections-disciplinaires.json", JSON.stringify(tables, null, 2), "application/json");
        annonce("Export JSON téléchargé.");
      } }, icone("telecharger"), "Sauvegarde complète (JSON)"),
      h("button", { class: "btn btn-secondaire btn-petit", onclick: () => {
        const t = selTable.value;
        telecharge(t + ".csv", "\ufeff" + [csv(entetesTable(t)), ...lignesTable(t).map(csv)].join("\r\n"), "text/csv");
        annonce("Export CSV de " + t + " téléchargé.");
      } }, icone("telecharger"), "Table (CSV)"),
      selTable,
      h("button", { class: "btn btn-secondaire btn-petit", onclick: () => {
        const feuilles = nomsTables().map((t) => ({ nom: t, lignes: [entetesTable(t), ...lignesTable(t)] }));
        telecharge("donnees-sections-disciplinaires.xlsx", construitClasseur(feuilles), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        annonce("Classeur Excel téléchargé (" + feuilles.length + " feuilles).");
      } }, icone("telecharger"), "Classeur Excel (.xlsx)")),
    h("div", { style: "display:flex;gap:var(--es-2);flex-wrap:wrap" },
      h("button", { class: "btn btn-secondaire btn-petit", onclick: () => {
        const entetes = ["Numero", "Etat", "Section", "Personne poursuivie", "Procedure", "Enregistrement"];
        const lignes = store.affaires().map((a) => [
          a.fields.Numero, a.fields.Etat, store.structureSection(a.fields.Section),
          store.nomPersonne(a.fields.Poursuivi), a.fields.Procedure, a.fields.Date_enregistrement,
        ]);
        telecharge("affaires.csv", "\ufeff" + [csv(entetes), ...lignes.map(csv)].join("\r\n"), "text/csv");
        annonce("Export CSV téléchargé.");
      } }, icone("telecharger"), "Affaires (CSV)")));

  // Mise à jour du document : le bootstrap est idempotent, il ne crée que
  // les tables et colonnes manquantes du schéma et ne touche jamais aux
  // données. C'est le remède aux documents créés avant une évolution de
  // l'outil (colonne Proxy de l'assistant IA, table Depots...) : sans elle,
  // l'enregistrement de la configuration échoue en HTTP 400 (colonne
  // inconnue de Grist). Caché en démonstration : il n'y a pas de document.
  let panneauMaj = null;
  if (!DEMO) {
    const zoneMaj = h("p", { class: "muted petit", role: "status", id: "etat-maj-schema" },
      "Le document est comparé au schéma de l'outil : les tables, colonnes, étapes et paramètres manquants sont créés, les formules et listes périmées sont mises à jour ; seuls les ordres des étapes (configuration) sont recalés, les affaires ne sont jamais modifiées.");
    const btnMaj = h("button", {
      class: "btn btn-secondaire btn-petit", id: "btn-maj-schema",
      onclick: async () => {
        btnMaj.disabled = true;
        btnMaj.textContent = "Mise à jour en cours…";
        try {
          const { bootstrapDoc } = await import("../../bootstrap.js");
          const rapport = await bootstrapDoc(ctx.api);
          const parties = [];
          if (rapport.createdTables.length) parties.push("tables créées : " + rapport.createdTables.join(", "));
          if (rapport.addedColumns.length) parties.push("colonnes ajoutées : " + rapport.addedColumns.join(", "));
          if (rapport.updatedFormulas && rapport.updatedFormulas.length) parties.push("formules mises à jour : " + rapport.updatedFormulas.join(", "));
          if (rapport.addedRows && rapport.addedRows.length) parties.push("lignes de configuration ajoutées : " + rapport.addedRows.join(", "));
          if (rapport.rescaledEtapes) parties.push("ordres des étapes recalés : " + rapport.rescaledEtapes);
          if (rapport.errors && rapport.errors.length) parties.push("erreurs : " + rapport.errors.join(" ; "));
          zoneMaj.textContent = parties.length ? "Document mis à jour — " + parties.join(" · ") : "Document déjà à jour : rien à créer.";
          annonce("Document mis à jour.");
          await ctx.recharge();
        } catch (e) {
          zoneMaj.textContent = "Échec de la mise à jour : " + String(e);
        }
        btnMaj.disabled = false;
        btnMaj.replaceChildren(icone("rafraichir"), "Mettre le document à jour");
      },
    }, icone("rafraichir"), "Mettre le document à jour");
    panneauMaj = panneau("Mise à jour du document",
      "Après une évolution de l'outil, un document plus ancien peut manquer de tables, de colonnes, d'étapes ou de paramètres (l'assistant IA échoue alors à l'enregistrement), ou porter des formules et des listes périmées. La mise à jour crée ce qui manque et rafraîchit les formules ; seuls les ordres des étapes, données de configuration, sont recalés : aucune affaire n'est modifiée ni supprimée, et la relancer ne recrée rien.",
      h("div", { style: "display:flex;gap:var(--es-2);align-items:center;flex-wrap:wrap" }, btnMaj),
      zoneMaj);
  }
  return h("div", {}, panneauExport, panneauMaj);
}

// ---- Outil : dépôts en ligne (formulaire publié sur la table Depots) ----

// Le dépôt depuis l'espace public passe par le formulaire publié sur
// la table Depots : son adresse complète, collée ici, est enregistrée
// dans les réglages (Parametres.depot_formulaire, avec la clé du share
// dans depot_partage) et lue par la vue publique, qui l'ouvre dans un
// onglet neuf. Seul ce formulaire porte la pièce jointe : servi par
// l'instance, il présente la session que Grist exige pour lier
// l'attachement, ce qu'une page hébergée hors instance ne peut pas
// faire. Le share ne donne que la création de lignes Depots, jamais
// la moindre lecture : chaque dépôt reste en quarantaine jusqu'à
// l'examen du secrétariat (carte « Dépôts en ligne » de la fiche
// affaire), qui décide seul de la communication au dossier.
// ---- Outil : vote du délibéré (share sur la table Votes + page du scrutin) ----

// Deux réglages activent le scrutin en ligne : la clé du share publié sur
// la table Votes (création seule : le bulletin part, rien ne se lit) et le
// numéro de la page Grist qui porte le widget du scrutin (public/vote.html),
// nécessaire pour composer les liens de vote des membres. Le share ne
// filtre pas par jeton (les shares contournent les ACL du document) : la
// cohérence se vérifie à la clôture par l'empreinte du bulletin.
function pageVote(ctx) {
  const { store } = ctx;
  const cleActuelle = store.parametre("votes_partage", "") || "";
  const pageActuelle = (store.table("Pub_Parametres").find((r) => r.fields.Cle === "page_vote") || { fields: {} }).fields.Valeur || "";
  const inpCle = h("input", {
    type: "text", value: cleActuelle,
    placeholder: "Clé du share publié sur la table Votes",
    style: "width:100%",
  });
  const inpPage = h("input", {
    type: "text", value: pageActuelle,
    placeholder: "Ex. : 7 (numéro de la page Grist du widget de vote)",
    style: "width:100%",
  });
  const zoneEtat = h("p", { class: "muted petit", role: "status" },
    cleActuelle && pageActuelle
      ? "Scrutin en ligne actif : les liens de vote se composent depuis la vue Vote."
      : "Scrutin en ligne incomplet : sans les deux réglages, les membres ne peuvent pas voter.");
  const bouton = h("button", {
    class: "btn btn-petit",
    onclick: async () => {
      const brut = inpCle.value.trim();
      const m = /forms\/([A-Za-z0-9_-]+)/.exec(brut) || /\/s\/([A-Za-z0-9_-]+)/.exec(brut);
      const cle = brut ? (m ? m[1] : brut) : "";
      if (cle && !/^[A-Za-z0-9_-]+$/.test(cle)) {
        zoneEtat.textContent = "Clé incompréhensible : collez l'adresse du formulaire publié ou la clé du share telle quelle.";
        return;
      }
      await ecritParametre(ctx, "votes_partage", cle);
      await ecritParametrePublic(ctx, "votes_partage", cle);
      const numPage = inpPage.value.replace(/[^0-9]/g, "");
      await ecritParametrePublic(ctx, "page_vote", numPage);
      await ctx.recharge();
      zoneEtat.textContent = cle && numPage
        ? "Scrutin en ligne actif : les liens de vote se composent depuis la vue Vote."
        : "Réglage enregistré ; il manque " + (cle ? "le numéro de page" : "la clé du share") + ".";
      annonce("Réglages du scrutin enregistrés.");
    },
  }, icone("check"), "Enregistrer");
  return panneau("Vote du délibéré",
    "Le scrutin secret du délibéré : chaque membre présent reçoit un lien personnel, vote depuis la page dédiée, et le PV non signé n'est visible que des membres et du secrétariat.",
    h("div", { style: "display:grid;gap:var(--es-3);max-width:40rem" },
      champLibelle("Clé du share (table Votes)", inpCle),
      champLibelle("Page du scrutin (numéro de page Grist)", inpPage),
      h("div", {}, bouton),
      zoneEtat),
    h("p", { class: "muted petit" },
      "Publication du share : dans le document, créer la vue formulaire sur la table Votes et la publier (partage de document, section formulaire), comme pour les dépôts en ligne ; coller ensuite la clé ci-dessus. Le widget du scrutin (public/vote.html) se pose sur une page dédiée du document en accès complet, comme l'espace de suivi."));
}

// ---- Bibliothèque : courriels types ----

// Les courriels types du secrétariat, en pendant des trames : le geste
// « Notifier » d'une pièce signée prépare le message, les variables se
// résolvent ({numero}, {document}, {lien}, {expiration}, {date},
// {signature}) et le courriel générique « Un nouveau document est
// disponible » sert de défaut quand aucun courriel ne correspond au
// document. La signature est l'adresse du secrétariat ; les accusés de
// lecture se règlent ici aussi : la trace des consultations part par le
// share publié sur la table Accuses, le widget la verse au dossier.
function pageCourriels(ctx, idCourriel) {
  const { store } = ctx;
  if (idCourriel) {
    const c = store.parId("Courriels", idCourriel);
    if (c) return editeurCourriel(ctx, c);
  }
  const paramPub = (cle) => {
    const l = store.table("Pub_Parametres").find((x) => x.fields.Cle === cle);
    return l ? String(l.fields.Valeur || "") : "";
  };
  const courriels = store.table("Courriels").filter((c) => String(c.fields.Cle || "").trim());
  const liste = listeReglage(courriels.map((c) => ({
    principal: c.fields.Nom || c.fields.Cle,
    secondaire: "Objet : " + (c.fields.Objet || ""),
    actions: [h("a", {
      class: "btn btn-secondaire btn-petit",
      href: "#/parametres/courriels/" + c.id,
      "aria-label": "Modifier le courriel " + (c.fields.Nom || c.fields.Cle || ""),
    }, icone("crayon"), "Modifier")],
  })));
  const inpAdresse = h("input", {
    type: "email",
    value: store.parametre("adresse_secretariat", "") || "",
    placeholder: "secretaire@iav-valmont.fr",
    style: STYLE_CHAMP_IA + ";max-width:26rem",
  });
  const inpCleAccuses = h("input", {
    type: "text",
    value: paramPub("accuses_partage"),
    placeholder: "Clé du share publié sur la table Accuses",
    style: STYLE_CHAMP_IA + ";max-width:26rem",
  });
  const caseAccuses = h("input", { type: "checkbox" });
  caseAccuses.checked = paramPub("accuses_lecture") !== "0";
  return h("div", {},
    panneau("Courriels types",
      "Chaque geste qui se notifie a son courriel : notification d'une décision définitive, notification d'une pièce mise en ligne, convocation à la séance d'examen. Le courriel générique « Un nouveau document est disponible » s'applique quand aucun courriel ne correspond au document. Le lien du message ouvre le dossier de suivi en ligne de la personne concernée, pas la pièce seule.",
      liste,
      // Carte 169 : la bibliothèque s'enrichit à la main, en pendant
      // des trames de documents.
      h("div", { style: "margin-top:0.6rem" },
        h("button", {
          class: "btn btn-petit", id: "btn-nouveau-courriel",
          onclick: () => formeCourriel(ctx),
        }, icone("plus"), "Nouveau courriel type"))),
    panneau("Signature des courriels",
      "La signature des courriels types ({signature}) : sans adresse du secrétariat, les courriels partent signés du nom du secrétaire qui les prépare.",
      champLibelle("Adresse du secrétariat", inpAdresse),
      h("button", { class: "btn btn-petit", style: "margin-top:0.6rem", onclick: async () => {
        await ecritParametre(ctx, "adresse_secretariat", inpAdresse.value.trim());
        await ctx.recharge();
        annonce("Adresse du secrétariat enregistrée.");
      } }, icone("check"), "Enregistrer")),
    panneau("Accusés de lecture",
      "Chaque consultation d'un document depuis l'espace de suivi (ouverture de l'aperçu, téléchargement) laisse une trace horodatée, versée au dossier en PDF non signé (rubrique « Accusés de lecture ») et publiée dans l'espace de suivi de la personne concernée, qui conserve ainsi sa propre trace. Publiez le share en création seule sur la table Accuses (menu de partage de la table, comme pour les dépôts en ligne) et collez sa clé ici.",
      h("label", { class: "petit", style: "display:flex;gap:0.4rem;align-items:center;margin-bottom:0.4rem" },
        caseAccuses, "Tracer les ouvertures et les téléchargements"),
      champLibelle("Clé du share (table Accuses)", inpCleAccuses),
      h("button", { class: "btn btn-petit", style: "margin-top:0.6rem", onclick: async () => {
        await ecritParametrePublic(ctx, "accuses_lecture", caseAccuses.checked ? "1" : "0");
        await ecritParametrePublic(ctx, "accuses_partage", inpCleAccuses.value.trim());
        await ctx.recharge();
        annonce("Accusés de lecture enregistrés.");
      } }, icone("check"), "Enregistrer")));
}

// Carte 169 : créer un courriel type à la main, en pendant des trames
// de documents. La clé identifie le courriel dans le geste « Notifier » ;
// elle se propose depuis le nom (minuscules, sans accents, tirets) tant
// que le rédacteur n'y a pas touché. Une erreur de validation se lève :
// la modale la montre et reste ouverte.
function formeCourriel(ctx) {
  const { store } = ctx;
  const inpNom = h("input", { type: "text", style: STYLE_CHAMP_IA, placeholder: "Ex. Convocation à l'audition" });
  const inpCle = h("input", { type: "text", style: STYLE_CHAMP_IA, placeholder: "Ex. convocation-audition" });
  const inpObjet = h("input", { type: "text", style: STYLE_CHAMP_IA });
  const zoneCorps = h("textarea", { rows: 10, spellcheck: false,
    style: STYLE_CHAMP_IA + ";font-family:inherit;white-space:pre-wrap" });
  let cleTouchee = false;
  inpCle.addEventListener("input", () => { cleTouchee = true; });
  inpNom.addEventListener("input", () => {
    if (cleTouchee) return;
    inpCle.value = String(inpNom.value || "")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  });
  modal("Nouveau courriel type",
    h("div", {},
      champLibelle("Nom", inpNom),
      champLibelle("Clé (identifie le courriel dans « Notifier »)", inpCle),
      champLibelle("Objet", inpObjet),
      champLibelle("Corps", zoneCorps),
      h("p", { class: "muted petit" },
        "Variables utilisables : {numero}, {document}, {lien}, {expiration}, {date}, {signature}.")),
    [
      { libelle: "Créer le courriel", fait: async () => {
        const nom = String(inpNom.value || "").trim();
        const cle = String(inpCle.value || "").trim();
        if (!nom || !cle) throw new Error("Le nom et la clé sont obligatoires.");
        if (store.table("Courriels").some((c) => String(c.fields.Cle || "") === cle)) {
          throw new Error("Cette clé existe déjà : choisissez-en une autre.");
        }
        const id = await ctx.api.create("Courriels", {
          Cle: cle, Nom: nom, Objet: inpObjet.value, Corps: zoneCorps.value,
        });
        await ctx.recharge();
        annonce("Courriel type créé.");
        location.hash = "#/parametres/courriels/" + id;
      } },
      { libelle: "Annuler", secondaire: true, fait: () => {} },
    ]);
}

// L'éditeur d'un courriel type : nom, clé, objet et corps, variables en
// clair. La modification ne touche ni les trames ni les affaires : le
// courriel se résout au moment du geste « Notifier ».
function editeurCourriel(ctx, c) {
  const inpNom = h("input", { type: "text", value: c.fields.Nom || "", style: STYLE_CHAMP_IA });
  const inpCle = h("input", { type: "text", value: c.fields.Cle || "", style: STYLE_CHAMP_IA });
  const inpObjet = h("input", {
    type: "text",
    value: c.fields.Objet || "",
    style: STYLE_CHAMP_IA,
  });
  const zoneCorps = h("textarea", { rows: 14, spellcheck: false,
    style: STYLE_CHAMP_IA + ";font-family:inherit;white-space:pre-wrap" });
  zoneCorps.value = c.fields.Corps || "";
  return panneau(c.fields.Nom || "Courriel type",
    "Variables : {numero} (dossier), {document} (nom du document), {lien} (dossier de suivi en ligne de la personne), {expiration} (fin de validité du lien), {date} (date du document), {signature} (adresse du secrétariat). Le message reste ajustable au moment de l'envoi.",
    champLibelle("Nom", inpNom),
    champLibelle("Clé", inpCle),
    champLibelle("Objet", inpObjet),
    champLibelle("Corps", zoneCorps),
    h("div", { style: "display:flex;gap:0.5rem;margin-top:0.8rem;flex-wrap:wrap" },
      h("button", { class: "btn btn-secondaire btn-petit", onclick: () => { location.hash = "#/parametres/courriels"; } }, "Retour à la liste"),
      h("button", { class: "btn btn-petit", onclick: async () => {
        const cle = String(inpCle.value || "").trim();
        if (!cle) { alerte(document.body, "La clé est obligatoire."); return; }
        const doublon = ctx.store.table("Courriels")
          .find((x) => String(x.fields.Cle || "") === cle && Number(x.id) !== Number(c.id));
        if (doublon) { alerte(document.body, "Cette clé est déjà portée par un autre courriel."); return; }
        await ctx.api.update("Courriels", c.id, {
          Nom: inpNom.value, Cle: cle, Objet: inpObjet.value, Corps: zoneCorps.value,
        });
        await ctx.recharge();
        annonce("Courriel type enregistré.");
        location.hash = "#/parametres/courriels";
      } }, icone("check"), "Enregistrer"),
      // Carte 169 : retrait d'un courriel type devenu inutile.
      h("button", { class: "btn btn-secondaire btn-petit", onclick: () => {
        modal("Supprimer ce courriel type ?",
          h("p", {}, "« " + (c.fields.Nom || c.fields.Cle) + " » sera retiré de la bibliothèque. Les messages déjà préparés n'y changent rien."),
          [
            { libelle: "Supprimer", fait: async () => {
              // BulkRemoveRecord (liste) : supporté par le /apply réel
              // comme par l'interpréteur démo, contrairement au
              // RemoveRecord scalaire.
              await ctx.api.applique([["BulkRemoveRecord", "Courriels", [c.id]]]);
              await ctx.recharge();
              annonce("Courriel type supprimé.");
              location.hash = "#/parametres/courriels";
            } },
            { libelle: "Annuler", secondaire: true, fait: () => {} },
          ]);
      } }, "Supprimer")));
}

function pageDepots(ctx) {
  const { store } = ctx;
  const actuelle = store.parametre("depot_partage", "") || "";
  // Adresse complète du formulaire publié : c'est elle que la page
  // publique ouvre dans un onglet neuf pour porter la pièce jointe.
  // Elle vit à côté de la clé (depot_partage), qui reste la référence
  // du share dans les réglages et les appels d'API.
  const formActuelle = store.parametre("depot_formulaire", "") || "";
  const inpCle = h("input", {
    type: "text", value: formActuelle || actuelle,
    placeholder: "Clé du share, ou adresse du formulaire publié",
    style: "width:100%",
  });
  const zoneEtat = h("p", { class: "muted petit", role: "status" },
    formActuelle
      ? "Dépôt en ligne actif : le bouton « Envoyer une pièce » de l'espace public ouvre le formulaire dans un onglet neuf ; c'est lui seul qui porte la pièce jointe."
      : actuelle
        ? "Clé enregistrée, mais sans adresse de formulaire la page publique n'offre pas l'envoi de pièce : la clé seule ne peut pas porter une pièce jointe depuis une page hébergée hors instance. Collez l'adresse complète du formulaire publié."
        : "Dépôt en ligne non activé : les personnes concernées ne voient pas la carte de dépôt.");
  const bouton = h("button", {
    class: "btn btn-petit",
    onclick: async () => {
      const brut = inpCle.value.trim();
      if (!brut) { zoneEtat.textContent = "Collez la clé du share ou l'adresse du formulaire publié, ou désactivez le dépôt."; return; }
      const m = /forms\/([A-Za-z0-9_-]+)/.exec(brut) || /\/s\/([A-Za-z0-9_-]+)/.exec(brut);
      const cle = m ? m[1] : brut;
      if (!/^[A-Za-z0-9_-]+$/.test(cle)) {
        zoneEtat.textContent = "Clé incompréhensible : collez l'adresse du formulaire publié ou la clé du share telle quelle.";
        return;
      }
      // L'adresse complète du formulaire est gardée telle quelle quand
      // elle est collée : seule une adresse (pas une clé nue) est ouvrable
      // par le bouton de l'espace public.
      const lien = /^https?:\/\//.test(brut) && /\/forms\//.test(brut) ? brut : "";
      await ecritParametre(ctx, "depot_partage", cle);
      await ecritParametrePublic(ctx, "depot_partage", cle);
      await ecritParametre(ctx, "depot_formulaire", lien);
      await ecritParametrePublic(ctx, "depot_formulaire", lien);
      await ctx.recharge();
      zoneEtat.textContent = lien
        ? "Dépôt en ligne actif : le bouton « Envoyer une pièce » de l'espace public ouvre le formulaire dans un onglet neuf ; c'est lui seul qui porte la pièce jointe."
        : "Clé enregistrée, mais sans adresse de formulaire la page publique n'offre pas l'envoi de pièce : collez l'adresse complète du formulaire publié (menu de partage du formulaire).";
      annonce(lien ? "Dépôt en ligne activé (formulaire)." : "Clé du dépôt enregistrée.");
    },
  }, icone("check"), actuelle ? "Mettre à jour la clé" : "Activer le dépôt en ligne");
  const boutonOff = h("button", {
    class: "btn btn-secondaire btn-petit",
    onclick: async () => {
      await ecritParametre(ctx, "depot_partage", "");
      await ecritParametrePublic(ctx, "depot_partage", "");
      await ecritParametre(ctx, "depot_formulaire", "");
      await ecritParametrePublic(ctx, "depot_formulaire", "");
      await ctx.recharge();
      zoneEtat.textContent = "Dépôt en ligne désactivé : les personnes concernées ne voient plus la carte de dépôt.";
      annonce("Dépôt en ligne désactivé.");
    },
  }, "Désactiver");
  // Dépôts orphelins : numéro d'affaire inconnu, donc rattachés à aucune
  // fiche (le share accepte toute création, la fiche filtre par numéro).
  // Ils restent inertes (jamais publiés) mais doivent rester visibles du
  // secrétariat pour ne pas s'accumuler en silence.
  const numeros = new Set(store.table("Affaires").map((a) => String(a.fields.Numero || "")));
  const orphelins = store.table("Depots")
    .filter((x) => !numeros.has(String(x.fields.Numero || "")))
    .sort((a, b) => b.id - a.id);
  const zoneOrphelins = orphelins.length
    ? h("p", { class: "petit" },
        h("span", { class: "badge badge-orange" },
          orphelins.length + (orphelins.length > 1 ? " dépôts orphelins" : " dépôt orphelin")),
        " numéro d'affaire inconnu, donc visibles sur aucune fiche (dépôts non sollicités : le share accepte toute création). Ils ne sont jamais publiés ; à écarter directement dans le document.",
        h("br"),
        "Derniers : " + orphelins.slice(0, 5)
          .map((x) => (x.fields.Nom || "sans nom") + " (" + (x.fields.Numero || "sans numéro") + ")").join(" "))
    : null;
  return panneau("Dépôts en ligne",
    "Les personnes concernées (mis en cause, victime, administration) déposent leurs pièces depuis leur espace de suivi : le bouton « Envoyer une pièce » ouvre le formulaire Grist publié sur la table Depots dans un onglet neuf, car seul le formulaire, servi par l'instance, porte la pièce jointe. Collez ici l'adresse complète du formulaire publié (menu de partage du formulaire) ; la clé seule ne suffit plus. Chaque dépôt arrive en quarantaine : la fiche affaire le montre aux secrétaires, qui décident seuls de sa communication au dossier.",
    h("div", { style: "display:grid;gap:0.5rem;max-width:36rem" },
      h("label", { class: "petit", for: null }, "Clé du share ou adresse du formulaire publié"),
      inpCle,
      h("div", { style: "display:flex;gap:0.5rem;flex-wrap:wrap" }, bouton, boutonOff),
      zoneEtat,
      zoneOrphelins));
}

// ---- Outil : espace public (bandeau de la vue des personnes concernées) ----

// Le bandeau de la vue publique se règle ici, dans Pub_Parametres (la seule
// table que la vue lit) : nom affiché (clé « nom », « Cérès » par défaut),
// mention sous le nom (clé « mention », « Consultation du dossier » par
// défaut), logo (clé « logo ») et sa version pour thème sombre (clé
// « logo_sombre »). Sans logo, la vue publique trace l'épi de Cérès à
// l'encre du thème : noir en clair, blanc en sombre.
function pageEspacePublic(ctx) {
  const { store } = ctx;
  const peutEcrire = roleActif().ecriture;
  const lecture = (cle) => {
    const l = store.table("Pub_Parametres").find((p) => p.fields.Cle === cle);
    return l ? String(l.fields.Valeur || "") : "";
  };
  const inpNom = h("input", { type: "text", value: lecture("nom"), placeholder: "Cérès", style: "width:100%" });
  const inpMention = h("input", { type: "text", value: lecture("mention"), placeholder: "Consultation du dossier", style: "width:100%" });
  const inpLogo = h("input", { type: "text", value: lecture("logo"), placeholder: "Adresse du fichier (URL) — vide : épi de Cérès", style: "width:100%" });
  const inpLogoSombre = h("input", { type: "text", value: lecture("logo_sombre"), placeholder: "Adresse du logo pour thème sombre (facultatif)", style: "width:100%" });
  // Aperçu : le bandeau tel que la vue publique le rendra, en thème clair
  // puis en thème sombre (la version sombre du logo y prend la place).
  const apercuBandeau = (sombre) => {
    const fond = h("div", {
      style: "display:flex;align-items:center;gap:14px;padding:14px 18px;border-radius:8px;border:1px solid " +
        (sombre ? "#343a46" : "#dddddd") + ";background:" + (sombre ? "#1b1e26" : "#ffffff") +
        ";color:" + (sombre ? "#e9ebf1" : "#161616"),
    });
    const custom = inpLogo.value.trim();
    const sombreCustom = inpLogoSombre.value.trim();
    let marque;
    if (custom) {
      marque = h("img", { src: sombre && sombreCustom ? sombreCustom : custom, alt: "", style: "height:34px;width:auto;max-width:180px;object-fit:contain" });
    } else {
      marque = logoCeres(34);
      marque.style.color = sombre ? "#e9ebf1" : "#161616";
    }
    const nom = inpNom.value.trim() || "Cérès";
    const mention = inpMention.value.trim() || "Consultation du dossier";
    fond.append(marque,
      h("div", {},
        h("p", { style: "margin:0;font-weight:700" }, nom),
        h("p", { style: "margin:0;font-size:13px" }, mention)));
    return fond;
  };
  const zoneClair = h("div");
  const zoneSombre = h("div");
  const majApercu = () => {
    zoneClair.replaceChildren(apercuBandeau(false));
    zoneSombre.replaceChildren(apercuBandeau(true));
  };
  [inpNom, inpMention, inpLogo, inpLogoSombre].forEach((i) => i.addEventListener("input", majApercu));
  majApercu();
  const zoneEtat = h("p", { class: "muted petit", role: "status" });
  const bouton = h("button", {
    class: "btn btn-petit",
    disabled: !peutEcrire || null,
    title: peutEcrire ? null : "Action réservée au secrétariat (rôle en lecture)",
    onclick: async () => {
      try {
        await ecritParametrePublic(ctx, "nom", inpNom.value.trim());
        await ecritParametrePublic(ctx, "mention", inpMention.value.trim());
        await ecritParametrePublic(ctx, "logo", inpLogo.value.trim());
        await ecritParametrePublic(ctx, "logo_sombre", inpLogoSombre.value.trim());
        await ctx.recharge();
        zoneEtat.textContent = "Bandeau enregistré : la vue publique l'affiche à sa prochaine ouverture.";
        annonce("Espace public enregistré.");
      } catch (e) {
        alerte(document.body, String(e.message || e));
      }
    },
  }, icone("check"), "Enregistrer");
  return panneau("Espace public",
    "Le bandeau de l'espace en ligne des personnes concernées : nom affiché, mention, logo et sa version pour thème sombre. Les réglages vivent dans Pub_Parametres, que la vue publique lit seule ; sans réglage, elle affiche « Cérès », la mention « Consultation du dossier » et l'épi de Cérès à l'encre du thème (noir en clair, blanc en sombre).",
    h("div", { style: "display:grid;gap:0.5rem;max-width:36rem" },
      champLibelle("Nom affiché", inpNom),
      champLibelle("Mention sous le nom", inpMention),
      champLibelle("Logo (adresse du fichier)", inpLogo),
      champLibelle("Logo pour thème sombre (facultatif)", inpLogoSombre),
      bouton,
      zoneEtat),
    h("h2", { class: "titre-bloc", style: "margin-top:1rem" }, "Aperçu du bandeau"),
    h("p", { class: "muted petit", style: "margin:0" }, "Thème clair"),
    zoneClair,
    h("p", { class: "muted petit", style: "margin:0.75rem 0 0" }, "Thème sombre"),
    zoneSombre);
}


// ---- Outil : Partages (carte 142) ----

// Vue « Partages » : TOUS les liens de suivi du document, toutes affaires
// confondues. L'état est calculé (actif / révoqué / expiré selon la date
// d'expiration facultative), jamais le fruit d'une révocation automatique :
// l'expiration n'agit pas seule, elle prépare le geste du secrétariat.
// Même verrou que le reste des réglages : le président consulte, le
// secrétariat seul agit (boutons désactivés hors rôle d'écriture).
function pagePartages(ctx) {
  const { store } = ctx;
  const peutEcrire = roleActif().ecriture;
  const acces = store.table("Suivi_Acces").slice().sort((a, b) => b.id - a.id);
  // Carte 142 : les liens expirés sont dépubliés au passage du
  // secrétariat — l'instance Grist n'évalue pas les dates dans ses
  // règles d'accès, la coupure est matérialisée par l'application.
  if (peutEcrire) {
    for (const a of acces) {
      if (etatSuivi(a) === "expire") depublieSuiviExpire(a, ctx).catch(() => {});
    }
  }
  const tableau = acces.length
    ? h("table", { class: "tableau" },
        h("thead", {}, h("tr", {},
          h("th", {}, "Affaire"), h("th", {}, "Personne / qualité"),
          h("th", {}, "Activé le"), h("th", {}, "Retiré le"),
          h("th", {}, "Expiration"), h("th", {}, "État"),
          h("th", { class: "sr-only", scope: "col" }, "Actions"))),
        h("tbody", {}, ...acces.map((a) => rangeePartage(a, ctx, peutEcrire))))
    : h("p", { class: "vide" }, "Aucun lien de partage pour l'instant.");
  return panneau("Partages",
    "Tous les liens de suivi en ligne du document, toutes affaires confondues. L'état est calculé : « expiré » quand la date d'expiration facultative est passée, « révoqué » quand l'accès a été retiré. Révoquer retire l'espace public ; prolonger recule ou efface la date d'expiration.",
    tableau,
    blocRetention(ctx));
}

function nomPartage(store, a) {
  const pers = store.parId("Personnes", a.fields.Personne);
  const nom = pers
    ? ((pers.fields.Civilite || "") + " " + (pers.fields.Prenom || "") + " " + (pers.fields.NOM || "")).trim()
    : "";
  return nom || a.fields.Qualite || "accès";
}

function badgeEtatPartage(a) {
  const e = etatSuivi(a);
  if (e === "actif") return h("span", { class: "badge badge-vert" }, "actif");
  if (e === "expire") return h("span", { class: "badge badge-orange" }, "expiré");
  return h("span", { class: "badge badge-neutre" }, "révoqué");
}

function rangeePartage(a, ctx, peutEcrire) {
  const { store } = ctx;
  const affaire = store.parId("Affaires", a.fields.Affaire);
  const verrou = !peutEcrire ? " — action réservée au secrétariat (rôle en lecture)" : null;
  const actions = [];
  if (etatSuivi(a) !== "revoque") {
    actions.push(
      h("button", {
        class: "btn btn-petit", disabled: !peutEcrire || null,
        title: "Reculer ou effacer la date d'expiration du lien" + (verrou || ""),
        onclick: () => { if (peutEcrire) prolongePartage(ctx, a); },
      }, icone("crayon"), "Prolonger"),
      h("button", {
        class: "btn btn-petit btn-secondaire btn-icone", type: "button",
        disabled: !peutEcrire || null,
        title: "Révoquer le partage" + (verrou || ""),
        "aria-label": "Révoquer le partage de " + nomPartage(store, a) + " (" + ((affaire && affaire.fields.Numero) || "sans affaire") + ")",
        onclick: () => { if (peutEcrire) revoquePartage(ctx, a); },
      }, icone("corbeille")));
  }
  return h("tr", {},
    h("td", {}, affaire
      ? h("a", { href: "#/affaire/" + affaire.id }, affaire.fields.Numero || "—")
      : "—"),
    h("td", {}, nomPartage(store, a),
      a.fields.Qualite ? h("p", { class: "muted petit", style: "margin:2px 0 0" }, a.fields.Qualite) : null),
    h("td", {}, fmtDate(a.fields.Date_activation)),
    h("td", {}, fmtDate(a.fields.Date_retrait)),
    h("td", {}, a.fields.DateExpiration ? fmtDate(a.fields.DateExpiration) : "—"),
    h("td", {}, badgeEtatPartage(a)),
    h("td", { style: "white-space:nowrap" }, ...actions));
}

// Révocation depuis la vue Partages : le même geste que la fiche affaire —
// l'habilitation privée est désactivée (la trace reste), les lignes
// publiques de la clé disparaissent, l'en-tête est neutralisé.
function revoquePartage(ctx, a) {
  const { store } = ctx;
  const numero = ((store.parId("Affaires", a.fields.Affaire) || { fields: {} }).fields.Numero) || "—";
  modal("Révoquer le partage",
    h("p", { style: "margin-top:0" },
      "L'accès de " + nomPartage(store, a) + " (affaire " + numero +
      ") va être révoqué : l'habilitation est désactivée, les lignes publiques disparaissent et le lien devient inerte. Cette action est irréversible."),
    [{
      libelle: "Révoquer le partage",
      fait: async () => {
        const actions = [];
        for (const t of ["Pub_Evenements", "Pub_Documents"]) {
          const ids = store.table(t)
            .filter((r) => r.fields.Cle_habilitation === a.fields.Cle_habilitation)
            .map((r) => r.id);
          if (ids.length) actions.push(["BulkRemoveRecord", t, ids]);
        }
        const hab = store.table("Pub_Habilitations")
          .find((r) => r.fields.Cle_habilitation === a.fields.Cle_habilitation);
        if (hab) actions.push(["UpdateRecord", "Pub_Habilitations", hab.id, { Actif: false, Etape: "" }]);
        if (actions.length) await ctx.api.applique(actions);
        await ctx.api.update("Suivi_Acces", a.id, { Actif: false, Date_retrait: aujourdhui() });
        await ctx.recharge();
        annonce("Partage révoqué : l'espace public est retiré.");
      },
    }]);
}

// Prolongation : la date d'expiration est recopiée côté privé et sur la
// ligne publique (valeur figée, même règle que la publication). Vide =
// plus d'expiration ; une date passée affiche l'état « expiré ».
function prolongePartage(ctx, a) {
  const { store } = ctx;
  const inp = h("input", { type: "date", value: a.fields.DateExpiration || "" });
  modal("Prolonger le partage — " + nomPartage(store, a),
    h("div", {},
      h("p", { style: "margin-top:0" },
        "Nouvelle date d'expiration du lien. Laisser vide pour retirer toute limite de durée ; une date future réactive un accès expiré."),
      champLibelle("Date d'expiration (facultatif)", inp)),
    [{
      libelle: "Enregistrer",
      fait: async () => {
        const valeur = inp.value || null;
        await ctx.api.update("Suivi_Acces", a.id, { DateExpiration: valeur });
        const hab = store.table("Pub_Habilitations")
          .find((r) => r.fields.Cle_habilitation === a.fields.Cle_habilitation);
        if (hab && hab.fields.Actif) {
          await ctx.api.applique([["UpdateRecord", "Pub_Habilitations", hab.id, { DateExpiration: valeur }]]);
        }
        await ctx.recharge();
        // Carte 142 : un lien prolongé après expiration retrouve son
        // espace public, retiré à son passage en état expiré. Le store
        // est rechargé d'abord : la resynchronisation doit lire la
        // nouvelle date, pas l'ancienne.
        const affaire = ctx.store.parId("Affaires", a.fields.Affaire);
        if (affaire && (!valeur || String(valeur).slice(0, 10) >= aujourdhui())) {
          await resynchroniseSuivisActifs(affaire, ctx).catch(() => {});
        }
        annonce("Expiration du partage enregistrée.");
      },
    }]);
}

// Bloc rétention RGPD : les dépôts de plus de six mois, à télécharger puis
// supprimer MANUELLEMENT. Jamais de suppression automatique : la purge est
// un geste du secrétariat, en connaissance de cause (la pièce peut avoir
// été communiquée au dossier entre-temps, auquel cas la copie dans Pieces
// reste, seule la quarantaine est vidée).
function blocRetention(ctx) {
  const { store } = ctx;
  const peutEcrire = roleActif().ecriture;
  const limite = new Date();
  limite.setMonth(limite.getMonth() - 6);
  const p2 = (n) => String(n).padStart(2, "0");
  const limiteIso = limite.getFullYear() + "-" + p2(limite.getMonth() + 1) + "-" + p2(limite.getDate());
  const anciens = store.table("Depots")
    .filter((d) => d.fields.Date && String(d.fields.Date).slice(0, 10) < limiteIso)
    .sort((a, b) => b.id - a.id);
  return h("section", { style: "margin-top:2rem" },
    h("h3", { class: "reglage-titre" }, "Rétention des dépôts (RGPD)"),
    h("p", { class: "muted" },
      "Les pièces déposées depuis l'espace public ne restent pas indéfiniment en quarantaine : au-delà de six mois, téléchargez-les puis supprimez-les. La suppression est toujours manuelle, jamais automatique."),
    anciens.length
      ? h("ul", { class: "liste-reglage" }, ...anciens.map((d) => {
          const ids = store.idsFichier(d);
          return h("li", { class: "liste-reglage-ligne" },
            h("span", { class: "liste-reglage-principal" },
              (d.fields.Nom || "Pièce déposée") + " — " + (d.fields.Numero || "sans numéro") +
              " — déposé le " + fmtDate(d.fields.Date) +
              (d.fields.Qualite ? " par " + d.fields.Qualite : "")),
            h("span", { class: "liste-reglage-actions" },
              ids.length
                ? h("a", {
                    class: "btn btn-petit btn-secondaire",
                    href: ctx.api.urlFichier(ids[0]), target: "_blank", rel: "noopener",
                    title: "Télécharger la pièce avant suppression",
                  }, icone("telecharger"), "Télécharger")
                : null,
              h("button", {
                class: "btn btn-petit btn-secondaire btn-icone", type: "button",
                disabled: !peutEcrire || null,
                title: "Supprimer définitivement ce dépôt" + (!peutEcrire ? " — action réservée au secrétariat" : ""),
                "aria-label": "Supprimer le dépôt " + (d.fields.Nom || "sans nom"),
                onclick: () => { if (peutEcrire) supprimeDepot(ctx, d); },
              }, icone("corbeille"))));
        }))
      : h("p", { class: "muted petit" },
          "Aucun dépôt de plus de six mois : rien à purger pour l'instant."));
}

// Suppression manuelle d'un dépôt périmé : la ligne Depots disparaît, la
// pièce n'est plus référencée (Grist efface les attachements orphelins de
// lui-même). Une copie éventuelle dans Pieces reste au dossier : seule la
// quarantaine est vidée.
function supprimeDepot(ctx, d) {
  modal("Supprimer le dépôt",
    h("p", { style: "margin-top:0" },
      "Le dépôt « " + (d.fields.Nom || "sans nom") + " » (reçu le " + fmtDate(d.fields.Date) +
      ") va être supprimé définitivement. Vérifiez de l'avoir téléchargé ou communiqué au dossier : cette action est irréversible."),
    [{
      libelle: "Supprimer définitivement",
      fait: async () => {
        await ctx.api.applique([["BulkRemoveRecord", "Depots", [d.id]]]);
        await ctx.recharge();
        annonce("Dépôt supprimé.");
      },
    }]);
}

function nomMembre(m) {
  return ((m.fields.Civilite || "") + " " + (m.fields.Prenom || "") + " " + (m.fields.NOM || "")).trim();
}

function pageProfil(ctx) {
  const { store } = ctx;
  // Hors maquette, l'identité ne se déclare plus à la main : le compte
  // Grist se rattache tout seul par son adresse de courriel (roles.js,
  // rattacheIdentite). Les deux selects ne servent qu'en démo, où il
  // n'y a pas de compte derrière.
  const demo = !!window.__SD_DEMO;
  const membres = store.table("Membres");
  const sel = h("select", { id: "sel-moi", "aria-label": "Qui suis-je", disabled: !demo || null },
    h("option", { value: "" }, "— non déclaré —"),
    ...membres.map((m) => h("option", { value: String(m.id), selected: moiId() === m.id || null },
      nomMembre(m) + " — " + (store.structureSection(m.fields.Section) || "section ?"))));
  sel.addEventListener("change", () => {
    setMoi(sel.value ? Number(sel.value) : null);
    annonce(sel.value ? "Profil enregistré : vos formulaires partiront pré-remplis." : "Profil effacé.");
  });
  const secretaires = store.table("Secretaires");
  const selSec = h("select", { id: "sel-moi-secretaire", "aria-label": "Je suis secrétaire", disabled: !demo || null },
    h("option", { value: "" }, "— non déclaré —"),
    ...secretaires.map((s) => h("option", { value: String(s.id), selected: moiSecretaire() === s.id || null },
      ((s.fields.Prenom || "") + " " + (s.fields.NOM || "")).trim())));
  selSec.addEventListener("change", () => {
    setMoiSecretaire(selSec.value ? Number(selSec.value) : null);
    annonce(selSec.value ? "Profil secrétaire enregistré : la file n'affichera que vos affaires attribuées." : "Profil secrétaire effacé.");
  });
  const email = identiteGrist();
  return panneau("Mon profil",
    demo
      ? "Mode maquette : l'identité se déclare ci-dessous, il n'y a pas de compte Grist derrière. Sur un document réel, la reconnaissance est automatique par l'adresse du compte."
      : "Le compte Grist détermine l'identité : son adresse se lit du document au chargement et se rattache d'elle-même à votre ligne de secrétaire (courriel) et, s'il existe, de membre. Rien à déclarer, la reconnaissance est automatique.",
    email ? h("p", { class: "muted petit" }, "Compte détecté : " + email) : null,
    // Label manuel : champLibelle forcerait son propre id et écraserait
    // « sel-moi », que la recette et le futur branchement Grist visent.
    h("div", { class: "champ" }, h("label", { for: "sel-moi" }, "Qui suis-je (membre)" + (demo ? "" : " (maquette uniquement)")), sel),
    h("div", { class: "champ" }, h("label", { for: "sel-moi-secretaire" }, "Je suis secrétaire" + (demo ? "" : " (maquette uniquement)")), selSec));
}

// ---- Outil : assistant IA (moteur : ../ia.js ; configuration : GristHidden_IA) ----

function pageAssistant(ctx) {
  const carte = h("section", {},
    h("h2", { class: "reglage-titre" }, "Assistant IA"),
    h("p", { class: "muted" },
      "Aide à la rédaction et au suivi, question par question, sur une affaire choisie."));
  const etat = h("p", { class: "muted petit" }, "Lecture de la configuration…");
  carte.append(etat);
  litConfig(ctx.api).then((cfg) => {
    etat.remove();
    if (!configUtilisable(cfg)) {
      carte.append(
        h("p", { class: "muted petit" }, "Assistant non configuré : renseignez une clé API puis activez l'assistant."),
        h("button", { class: "btn btn-secondaire btn-petit", onclick: () => ouvreModaleConfigIA(ctx) },
          icone("ia"), "Configurer l'assistant"));
      return;
    }
    carte.append(
      h("p", { class: "muted petit" }, "Modèle : " + cfg.modele),
      h("button", { class: "btn btn-secondaire btn-petit", onclick: () => ouvreModaleConfigIA(ctx) },
        icone("ia"), "Configurer l'assistant"),
      bacDiscussion(cfg, ctx));
  }).catch((e) => {
    etat.remove();
    carte.append(h("p", { class: "muted petit" }, "Configuration illisible : " + String(e.message || e)));
  });
  return carte;
}

// Bac de questions : une affaire, une question, la réponse du modèle.
function bacDiscussion(cfg, ctx) {
  const { store } = ctx;
  const affaires = store.affaires().filter((a) => !a.fields.Archivee);
  if (!affaires.length) return h("p", { class: "muted petit" }, "Aucune affaire active à interroger.");
  const sel = h("select", { "aria-label": "Affaire interrogée" },
    ...affaires.map((a) => h("option", { value: String(a.id) },
      (a.fields.Numero || "Affaire") + " — " + store.nomPersonne(a.fields.Poursuivi))));
  const zone = h("textarea", {
    rows: 3, placeholder: "Poser une question sur cette affaire…",
    "aria-label": "Question à l'assistant IA",
    style: STYLE_CHAMP_IA + ";resize:vertical",
  });
  const reponse = h("div", { class: "ia-reponse", role: "status", "aria-live": "polite" });
  const btn = h("button", { class: "btn btn-petit", style: "margin-top:0.4rem", onclick: async () => {
    const question = zone.value.trim();
    if (!question) { zone.focus(); return; }
    const affaire = store.affaire(Number(sel.value));
    if (!affaire) return;
    btn.disabled = true;
    reponse.replaceChildren();
    reponse.append(h("p", { class: "muted petit", style: "margin:0" }, "Interrogation du modèle…"));
    try {
      const texte = await appelIA(cfg, messagesIA(cfg, affaire, ctx, question));
      reponse.replaceChildren();
      reponse.append(texte);
    } catch (e) {
      reponse.replaceChildren();
      reponse.append(h("p", { class: "muted petit", style: "margin:0" }, String(e.message || e)));
    } finally {
      btn.disabled = false;
    }
  } }, icone("ia"), "Demander");
  return h("div", { style: "margin-top:0.8rem" },
    champLibelle("Affaire", sel),
    zone, btn, reponse,
    h("p", { class: "muted petit", style: "margin:0.4rem 0 0" },
      "Réponse générée par IA, à relire et vérifier : elle ne remplace pas l'analyse juridique. " +
      "Le contexte de l'affaire est envoyé à l'API configurée."));
}

// Bouton de suppression d'une ligne : ouvre la confirmation, qui détaille
// ce qui part avec la ligne (cascades) et ce qui sera détaché (références
// simples). Si le serveur ne sait pas supprimer la ligne (API sans
// DELETE), elle est vidée : les listes la masquent.
function boutonSupprime(ctx, o) {
  return h("button", {
    class: "btn btn-secondaire btn-petit btn-icone", title: "Supprimer",
    "aria-label": "Supprimer " + (o.nom || o.titre || "la ligne"),
    onclick: () => confirmeSuppression(ctx, o),
  }, icone("corbeille"));
}

function confirmeSuppression(ctx, o) {
  const cascades = (o.cascades || []).map((c) => ({ ...c, lignes: c.lignes() }));
  const detail = [];
  detail.push(h("p", { style: "margin-top:0" },
    o.texte || ("« " + (o.nom || "cette ligne") + " » va être supprimé du document. Cette action est irréversible.")));
  const liees = cascades.filter((c) => c.lignes.length);
  if (liees.length) detail.push(h("p", {},
    "Seront également supprimés : " + liees.map((c) => c.lignes.length + " " + (c.libelle || "ligne(s) liée(s)")).join(", ") + "."));
  if (o.avertissements && o.avertissements.length) {
    detail.push(h("p", { class: "muted petit" }, o.avertissements.join(" ")));
  }
  detail.push(h("p", { class: "muted petit" },
    "Si le serveur refuse la suppression, la ligne sera vidée et n'apparaîtra plus dans les listes."));
  modal("Supprimer " + (o.titre || "la ligne"), h("div", {}, ...detail), [{
    libelle: "Supprimer définitivement",
    fait: async () => {
      for (const c of cascades) {
        for (const id of c.lignes) await ctx.api.supprime(c.table, id);
      }
      if (!await ctx.api.supprime(o.table, o.id)) {
        await ctx.api.update(o.table, o.id, o.vidage || {});
      }
      await ctx.recharge();
      annonce((o.titre || "Ligne") + " supprimé.");
    },
  }]);
}

// Modale de formulaire générique : chaque spec décrit un champ (texte,
// date, select, case à cocher, liste de sections). La validation bloque
// sur les champs requis sans fermer la modale. En édition, les contrôles
// partent préremplis des valeurs de la ligne. Une spec peut porter
// « auto » : la valeur du champ se recalcule à partir des champs
// « depend » tant que l'utilisateur ne l'a pas modifiée à la main (fin
// de mandat précalculée depuis le début et la durée de la catégorie).
function forme(ctx, titre, specs, opts, fait) {
  const valeurs0 = (opts && opts.valeurs) || {};
  const controles = {};
  const touches = new Set();
  const corps = h("div", { style: "display:grid;gap:0.7rem" },
    ...specs.map((sp) => {
      let c;
      if (sp.type === "select") c = h("select", {}, ...sp.options.map((o) => h("option", { value: String(o[0]) }, o[1])));
      else if (sp.type === "date") c = h("input", { type: "date" });
      else if (sp.type === "checkbox") { c = h("input", { type: "checkbox" }); c.checked = sp.defaut !== false; }
      else if (sp.type === "checkboxes") c = h("div", { style: "display:grid;gap:0.2rem" },
        ...sp.options.map((o) => h("label", {}, h("input", { type: "checkbox", value: String(o[0]) }), " " + o[1])));
      else c = h("input", { type: sp.type || "text", autocomplete: "off" });
      // Préremplissage (édition) : textes, dates, selects, cases. Les
      // listes Grist viennent encodées ["L", ids].
      const v0 = valeurs0[sp.cle];
      if (sp.type === "checkbox") {
        if (v0 !== undefined && v0 !== null) c.checked = !!v0;
      } else if (sp.type === "checkboxes") {
        let ids = idsListe(v0);
        for (const i of c.querySelectorAll("input")) i.checked = ids.includes(Number(i.value));
      } else if (sp.type === "select") {
        if (v0 !== undefined && v0 !== null) c.value = String(v0);
      } else if (v0 !== undefined && v0 !== null) {
        c.value = String(v0);
      }
      controles[sp.cle] = c;
      return champLibelle(sp.libelle, c);
    }));
  // Champs auto-calculés : recalculés à chaque changement d'une
  // dépendance, jamais après une modification manuelle du champ.
  for (const sp of specs) {
    if (!sp.auto) continue;
    controles[sp.cle].addEventListener("input", () => touches.add(sp.cle));
    const maj = () => {
      if (touches.has(sp.cle)) return;
      const vals = {};
      for (const dep of sp.auto.depend) {
        vals[dep] = String(controles[dep] && controles[dep].value || "").trim();
      }
      controles[sp.cle].value = sp.auto.calcule(vals) || "";
    };
    for (const dep of sp.auto.depend) {
      controles[dep].addEventListener(controles[dep].tagName === "SELECT" ? "change" : "input", maj);
    }
  }
  modal(titre, corps, [{
    libelle: (opts && opts.bouton) || "Ajouter",
    fait: async () => {
      const valeurs = {};
      for (const sp of specs) {
        const c = controles[sp.cle];
        if (sp.type === "checkboxes") {
          const ids = [...c.querySelectorAll("input:checked")].map((i) => Number(i.value));
          // À plat : ["L", 1, 2]. Une liste imbriquée (["L", [1, 2]]) fait
          // lever le sandbox, qui grave son exception EN TEXTE dans la cellule.
          valeurs[sp.cle] = ids.length ? ["L", ...ids] : null;
        } else if (sp.type === "checkbox") {
          valeurs[sp.cle] = c.checked;
        } else {
          const v = String(c.value || "").trim();
          if (sp.requis && !v) throw new Error(sp.libelle + " est obligatoire.");
          valeurs[sp.cle] = v || null;
        }
      }
      await fait(valeurs);
      await ctx.recharge();
    },
  }]);
}

function formeAjout(ctx, titre, specs, cree) {
  forme(ctx, titre, specs, { bouton: "Ajouter" }, cree);
}

// Édition d'une ligne existante : mêmes specs que l'ajout, contrôles
// préremplis, bouton « Enregistrer ». Tous les champs du formulaire sont
// réécrits : vider un champ l'efface dans la table.
function formeEdition(ctx, titre, specs, rec, enregistre) {
  forme(ctx, titre, specs, { bouton: "Enregistrer", valeurs: rec.fields }, enregistre);
}

// Modale de configuration : URL, modèle, clé, instructions, drapeau actif.
// Enregistrer écrit la ligne unique de GristHidden_IA : la configuration
// persiste dans le document et sert tous ses utilisateurs.
// Modèles proposés quand l'URL pointe vers Albert (liste indicative,
// issue du widget grist-aichat : l'offre d'Albert évolue).
const MODELES_ALBERT = [
  "mistralai/Mistral-Small-3.2-24B-Instruct-2506",
  "mistralai/Ministral-3-8B-Instruct-2512",
  "openai/gpt-oss-120b",
  "Qwen/Qwen3-Coder-30B-A3B-Instruct",
];

function ouvreModaleConfigIA(ctx) {
  litConfig(ctx.api).then((cfg) => {
    const c = cfg || { url: URL_DEFAUT, modele: "", cle: "", instructions: "", proxy: "", actif: false };
    const inUrl = h("input", { type: "text", value: c.url, style: STYLE_CHAMP_IA });
    const inModele = h("input", { type: "text", value: c.modele, list: "dl-modeles-ia", placeholder: "ex. mistralai/Mistral-Small-3.2-24B-Instruct-2506", style: STYLE_CHAMP_IA });
    const dlModeles = h("datalist", { id: "dl-modeles-ia" },
      ...MODELES_ALBERT.map((m) => h("option", { value: m })));
    const inCle = h("input", { type: "password", value: c.cle, placeholder: "sk-…", autocomplete: "off", style: STYLE_CHAMP_IA });
    const inInstr = h("textarea", { rows: 3, value: c.instructions, style: STYLE_CHAMP_IA + ";resize:vertical" });
    const inProxy = h("input", { type: "text", value: c.proxy, placeholder: "https://xxx.workers.dev/?url=", style: STYLE_CHAMP_IA });
    const inActif = h("input", { type: "checkbox" });
    inActif.checked = !!c.actif;
    const corps = h("div", {},
      champLibelle("URL de base de l'API (compatible OpenAI)", inUrl),
      h("p", { class: "muted petit" },
        "L'appel part du navigateur : l'API doit autoriser le CORS. Albert le refuse ; " +
        "api.mistral.ai (https://api.mistral.ai/v1) l'accepte."),
      champLibelle("Modèle", inModele),
      dlModeles,
      champLibelle("Clé API (Bearer)", inCle),
      champLibelle("Instructions système (facultatif)", inInstr),
      champLibelle("Proxy CORS (optionnel)", inProxy),
      h("p", { class: "muted petit" },
        "Pour une API qui refuse le navigateur (Albert) : préfixe se terminant par ?url=, " +
        "ex. https://mon-worker.workers.dev/?url= ; l'URL de l'API y est ajoutée encodée. " +
        "Voir le README pour déployer un worker en quelques minutes."),
      champLibelle("Assistant activé", inActif),
      h("p", { class: "muted petit", style: "margin-top:0.6rem" },
        "La clé est enregistrée dans le document (table masquée de l'interface Grist) : " +
        "elle persiste avec lui et sert tous ses utilisateurs. Préférez une clé à quota limité."));
    const litChamps = () => ({
      url: inUrl.value.trim(),
      modele: inModele.value.trim(),
      cle: inCle.value.trim(),
      instructions: inInstr.value.trim(),
      proxy: inProxy.value.trim(),
      actif: inActif.checked,
    });
    modal("Assistant IA — configuration", corps, [
      { libelle: "Tester la connexion", secondaire: true, ferme: false, fait: async () => {
          const rep = await testConnexion(litChamps());
          annonce("Connexion réussie : " + String(rep).slice(0, 120));
        } },
      { libelle: "Enregistrer", fait: async () => {
          try {
            await ecritConfig(ctx.api, litChamps());
          } catch (e) {
            const s = String(e.message || e);
            // Document plus ancien que l'outil : Grist refuse la colonne
            // inconnue (HTTP 400 « Invalid column »). Le remède est la mise
            // à jour du schéma, pas la configuration.
            if (s.includes("400") || s.includes("Invalid column")) {
              throw new Error("Ce document manque une colonne de configuration (document plus ancien que l'outil). Ouvrez Paramètres → Données → « Mettre le document à jour », puis réessayez.");
            }
            throw e;
          }
          await ctx.recharge();
        } },
    ]);
  }).catch((e) => {
    const s = String(e.message || e);
    alerte(document.body,
      s.includes("404") || s.includes("not found")
        ? "La table de configuration de l'assistant manque dans ce document. Ouvrez Paramètres → Données → « Mettre le document à jour », puis réessayez."
        : s);
  });
}

/* ---- Section : Attribution des affaires ---- */

// Le poste de commande de la répartition : chaque affaire active porte
// son titulaire. Un secrétaire déclaré titulaire (Mon profil) ne voit
// dans la file que ses affaires ; les autres rôles voient leur périmètre.
function pageAttribution(ctx) {
  const { store } = ctx;
  const secretaires = store.table("Secretaires");
  if (!secretaires.length) {
    return panneau("Attribution des affaires",
      "La répartition suppose des secrétaires déclarés : commencez par la page Secrétaires.");
  }
  const affaires = store.affaires().filter((a) => !a.fields.Archivee);
  const attributions = store.table("Attributions");
  const parAffaire = new Map(attributions.map((t) => [t.fields.Affaire, t]));
  const compte = new Map();
  for (const t of attributions) compte.set(t.fields.Secretaire, (compte.get(t.fields.Secretaire) || 0) + 1);
  const charge = h("p", { class: "muted petit", id: "charge-attribution" },
    secretaires.map((s) => ((s.fields.Prenom || "") + " " + (s.fields.NOM || "")).trim() + " : " + (compte.get(s.id) || 0)).join(" · ")
    + " · non attribuées : " + affaires.filter((a) => !parAffaire.has(a.id)).length);
  const corps = h("table", { class: "tableau" },
    h("thead", {}, h("tr", {},
      h("th", {}, "Affaire"), h("th", {}, "Section"), h("th", {}, "État"), h("th", {}, "Titulaire"))),
    h("tbody", {}, ...affaires.map((a) => {
      const ligne = parAffaire.get(a.id);
      const sel = h("select", {
        "data-affaire": String(a.id),
        "aria-label": "Titulaire de " + (a.fields.Numero || "l'affaire"),
      },
        h("option", { value: "" }, "— non attribuée —"),
        ...secretaires.map((s) => h("option", { value: String(s.id), selected: (ligne && ligne.fields.Secretaire === s.id) || null },
          ((s.fields.Prenom || "") + " " + (s.fields.NOM || "")).trim())));
      sel.addEventListener("change", async () => {
        try {
          if (!sel.value) {
            if (ligne) await ctx.api.applique([["BulkRemoveRecord", "Attributions", [ligne.id]]]);
          } else if (ligne) {
            await ctx.api.update("Attributions", ligne.id, { Secretaire: Number(sel.value) });
          } else {
            await ctx.api.create("Attributions", { Affaire: a.id, Secretaire: Number(sel.value) });
          }
          await ctx.recharge();
        } catch (err) { alerte(document.body, String(err.message || err)); }
      });
      return h("tr", {},
        h("td", {}, a.fields.Numero || "—"),
        h("td", {}, store.structureSection(a.fields.Section) || "—"),
        h("td", {}, a.fields.Etat || "—"),
        h("td", {}, sel));
    })));
  return panneau("Attribution des affaires",
    "Qui suit quelle affaire. Un secrétaire déclaré titulaire (Mon profil) ne voit dans la file que ses affaires ; sans attribution, chacun voit tout le périmètre.",
    charge, corps);
}

/* ---- Outil : Import (composition CSV d'une section, reprise JSON) ---- */

// Colonnes du fichier de composition, dans l'ordre. La première ligne du
// CSV porte les libellés : l'ordre des colonnes peut varier, la
// reconnaissance se fait par libellé.
const COLONNES_IMPORT_MEMBRES = [
  { id: "Civilite", label: "Civilité" },
  { id: "Prenom", label: "Prénom" },
  { id: "NOM", label: "NOM" },
  { id: "Genre", label: "Genre" },
  { id: "College", label: "Collège" },
  { id: "Statut", label: "Titulaire ou suppléant" },
  { id: "Email", label: "Courriel" },
  { id: "Mandat_debut", label: "Début du mandat" },
  { id: "Mandat_fin", label: "Fin du mandat" },
];

// Analyse CSV : séparateur détecté (« ; » comme Excel en français, « , »
// sinon), champs entre guillemets acceptés (guillemet doublé pour y
// échapper), retours de ligne dans les champs supportés.
function parseCsv(texte) {
  const sep = texte.indexOf(";") >= 0 ? ";" : ",";
  const lignes = [];
  let ligne = [];
  let champ = "";
  let dansQ = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (dansQ) {
      if (c === '"') {
        if (texte[i + 1] === '"') { champ += '"'; i++; }
        else dansQ = false;
      } else champ += c;
    } else if (c === '"') dansQ = true;
    else if (c === sep) { ligne.push(champ); champ = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texte[i + 1] === "\n") i++;
      ligne.push(champ); champ = "";
      if (ligne.some((x) => String(x).trim() !== "")) lignes.push(ligne);
      ligne = [];
    } else champ += c;
  }
  ligne.push(champ);
  if (ligne.some((x) => String(x).trim() !== "")) lignes.push(ligne);
  return lignes;
}

async function appliqueMembresCsv(ctx, sectionId, lignes, entete) {
  const { store } = ctx;
  const idx = {};
  entete.forEach((l, i) => {
    const c = COLONNES_IMPORT_MEMBRES.find((x) =>
      x.label.toLowerCase() === l.trim().toLowerCase() || x.id.toLowerCase() === l.trim().toLowerCase());
    if (c) idx[c.id] = i;
  });
  const existants = store.table("Membres").filter((m) => m.fields.Section === sectionId);
  let crees = 0;
  let maj = 0;
  for (const ligne of lignes) {
    const val = (id) => (idx[id] !== undefined ? String(ligne[idx[id]] || "").trim() : "");
    const prenom = val("Prenom");
    const nom = val("NOM");
    if (!prenom && !nom) continue;
    const champs = {
      Section: sectionId,
      Civilite: val("Civilite"),
      Prenom: prenom,
      NOM: nom.toUpperCase(),
      Genre: val("Genre"),
      College: val("College"),
      Statut: val("Statut"),
      Email: val("Email"),
      Mandat_debut: val("Mandat_debut") || null,
      Mandat_fin: val("Mandat_fin") || null,
    };
    const email = champs.Email.toLowerCase();
    const existant = existants.find((m) =>
      (email && String(m.fields.Email || "").toLowerCase() === email) ||
      (!email && (m.fields.Prenom || "").trim().toLowerCase() === prenom.toLowerCase()
        && (m.fields.NOM || "").trim().toLowerCase() === nom.toLowerCase()));
    if (existant) { await ctx.api.update("Membres", existant.id, champs); maj++; }
    else { await ctx.api.create("Membres", champs); crees++; }
  }
  return { crees, maj };
}

// Reprise JSON (format de la sauvegarde complète, page Données) : les
// lignes existantes sont mises à jour (même id), les autres créées ; les
// références sont réécrites vers les nouveaux identifiants en seconde
// passe. Seules les tables du schéma sont reprises : la zone publique
// (Pub_) et les habilitations de suivi ne se restaurent pas, elles se
// régénèrent par le widget.
async function appliqueReprise(ctx, donnees) {
  const defTable = (t) => TABLES.find((x) => x.id === t) || null;
  const ordre = TABLES.map((t) => t.id).filter((t) => Array.isArray(donnees[t]));
  const colonnesRef = (t) => {
    const def = defTable(t);
    return def ? def.columns.filter((c) => String(c.fields.type || "").startsWith("Reference")) : [];
  };
  const refs = new Map();
  let crees = 0;
  let maj = 0;
  for (const t of ordre) {
    refs.set(t, new Map());
    const def = defTable(t);
    const refIds = new Set(colonnesRef(t).map((c) => c.id));
    const formules = new Set(def ? def.columns.filter((c) => c.fields.isFormula).map((c) => c.id) : []);
    for (const ligne of donnees[t]) {
      const champs = {};
      for (const [c, v] of Object.entries(ligne)) {
        if (c === "id" || refIds.has(c) || formules.has(c)) continue;
        champs[c] = v;
      }
      const existant = ctx.store.parId(t, ligne.id);
      if (existant) {
        await ctx.api.update(t, existant.id, champs);
        maj++;
        refs.get(t).set(ligne.id, existant.id);
      } else {
        const nid = await ctx.api.create(t, champs);
        crees++;
        refs.get(t).set(ligne.id, nid);
      }
    }
  }
  // Les lignes créées doivent exister côté store avant de réécrire les
  // références : un rechargement sépare les deux passes.
  await ctx.recharge();
  for (const t of ordre) {
    const cols = colonnesRef(t);
    if (!cols.length) continue;
    for (const ligne of donnees[t]) {
      const nid = refs.get(t).get(ligne.id);
      const existant = ctx.store.parId(t, nid);
      if (!existant) continue;
      const champs = {};
      let touche = false;
      for (const c of cols) {
        const cible = String(c.fields.type).split(":")[1];
        const map = refs.get(cible);
        const v = ligne[c.id];
        if (String(c.fields.type).startsWith("ReferenceList:")) {
          const liste = Array.isArray(v) ? v : [];
          const nv = liste.map((x) => (map && map.has(x)) ? map.get(x) : x);
          if (JSON.stringify(nv) !== JSON.stringify(liste)) { champs[c.id] = nv; touche = true; }
        } else {
          const nv = (v === null || v === undefined || v === "") ? null : (map && map.has(v)) ? map.get(v) : v;
          if (nv !== v) { champs[c.id] = nv; touche = true; }
        }
      }
      if (touche) await ctx.api.update(t, existant.id, champs);
    }
  }
  return { crees, maj };
}

function pageImport(ctx) {
  const { store } = ctx;
  const telecharge = (nom, contenu, mime) => {
    const url = URL.createObjectURL(new Blob([contenu], { type: mime }));
    const a = h("a", { href: url, download: nom });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  const csvLigne = (ligne) => ligne.map((c) => '"' + String(c === null || c === undefined ? "" : c).replace(/"/g, '""') + '"').join(";");

  // -- Composition d'une section par CSV --
  const selSection = h("select", { id: "import-section", "aria-label": "Section à composer" },
    ...store.sections().map((s) => h("option", { value: String(s.id) }, s.fields.Structure || "Section")));
  const inpCsv = h("input", { type: "file", id: "import-csv-membres", accept: ".csv,text/csv" });
  const etatCsv = h("p", { class: "muted petit", role: "status", id: "etat-import-csv" }, "Aucun fichier choisi.");
  let aImporter = null;
  inpCsv.addEventListener("change", () => {
    const f = inpCsv.files && inpCsv.files[0];
    if (!f) return;
    f.text().then((texte) => {
      const brutes = parseCsv(texte.replace(/^\ufeff/, ""));
      if (!brutes.length) { etatCsv.textContent = "Fichier vide."; aImporter = null; return; }
      aImporter = { entete: brutes[0], lignes: brutes.slice(1) };
      etatCsv.textContent = aImporter.lignes.length + " ligne(s) lue(s). « Importer » crée les membres manquants et met à jour les existants, reconnus par courriel, à défaut par prénom et nom.";
    });
  });
  const btnCsv = h("button", { class: "btn btn-petit", id: "btn-import-membres" }, icone("plus"), "Importer les membres");
  btnCsv.addEventListener("click", async () => {
    if (!aImporter) { alerte(document.body, "Choisir d'abord un fichier CSV."); return; }
    btnCsv.disabled = true;
    try {
      const r = await appliqueMembresCsv(ctx, Number(selSection.value), aImporter.lignes, aImporter.entete);
      await ctx.recharge();
      annonce(r.crees + " membre(s) créé(s), " + r.maj + " mis à jour.");
      aImporter = null;
      inpCsv.value = "";
    } catch (e) {
      alerte(document.body, String(e.message || e));
      btnCsv.disabled = false;
    }
  });
  const btnModele = h("button", { class: "btn btn-secondaire btn-petit", id: "btn-modele-membres" }, icone("telecharger"), "Modèle (CSV)");
  btnModele.addEventListener("click", () => {
    telecharge("composition-modele.csv", "\ufeff" + csvLigne(COLONNES_IMPORT_MEMBRES.map((c) => c.label)) + "\r\n", "text/csv");
    annonce("Modèle CSV téléchargé.");
  });
  const btnComposition = h("button", { class: "btn btn-secondaire btn-petit", id: "btn-export-composition" }, icone("telecharger"), "Composition actuelle (CSV)");
  btnComposition.addEventListener("click", () => {
    const sectionId = Number(selSection.value);
    const lignes = store.table("Membres").filter((m) => m.fields.Section === sectionId)
      .map((m) => COLONNES_IMPORT_MEMBRES.map((c) => m.fields[c.id]));
    telecharge("composition-section.csv",
      "\ufeff" + [csvLigne(COLONNES_IMPORT_MEMBRES.map((c) => c.label)), ...lignes.map(csvLigne)].join("\r\n"),
      "text/csv");
    annonce("Composition téléchargée (" + lignes.length + " membres).");
  });

  // -- Reprise JSON (sauvegarde complète) --
  const inpJson = h("input", { type: "file", id: "import-json", accept: ".json,application/json" });
  const etatJson = h("p", { class: "muted petit", role: "status", id: "etat-import-json" }, "Aucun fichier choisi.");
  let reprise = null;
  inpJson.addEventListener("change", () => {
    const f = inpJson.files && inpJson.files[0];
    if (!f) return;
    f.text().then((texte) => {
      try {
        const donnees = JSON.parse(texte);
        if (!donnees || typeof donnees !== "object" || Array.isArray(donnees)) throw new Error("pas un objet");
        const tables = Object.keys(donnees).filter((t) => TABLES.some((x) => x.id === t) && Array.isArray(donnees[t]));
        if (!tables.length) throw new Error("aucune table du schéma trouvée");
        reprise = donnees;
        const n = tables.reduce((s, t) => s + donnees[t].length, 0);
        etatJson.textContent = "Sauvegarde lue : " + n + " ligne(s) sur " + tables.length + " table(s). « Appliquer » met à jour les lignes existantes et crée les autres, références réécrites.";
      } catch (e) {
        reprise = null;
        etatJson.textContent = "Fichier illisible : " + String(e.message || e);
      }
    });
  });
  const btnJson = h("button", { class: "btn btn-petit", id: "btn-import-json" }, icone("plus"), "Appliquer la reprise");
  btnJson.addEventListener("click", async () => {
    if (!reprise) { alerte(document.body, "Choisir d'abord un fichier JSON."); return; }
    btnJson.disabled = true;
    try {
      const r = await appliqueReprise(ctx, reprise);
      await ctx.recharge();
      annonce("Reprise appliquée : " + r.crees + " ligne(s) créée(s), " + r.maj + " mise(s) à jour.");
      reprise = null;
      inpJson.value = "";
    } catch (e) {
      alerte(document.body, String(e.message || e));
      btnJson.disabled = false;
    }
  });

  return panneau("Import",
    "Reprendre des données en masse, sans saisir fiche par fiche.",
    h("h3", { class: "reglage-titre" }, "Composition d'une section (CSV)"),
    h("p", { class: "muted petit" },
      "Colonnes attendues : " + COLONNES_IMPORT_MEMBRES.map((c) => c.label).join(", ") +
      ". La première ligne porte les libellés ; séparateur « ; » ou « , ». Les membres déjà présents sont reconnus par courriel, à défaut par prénom et nom, et mis à jour ; les autres sont créés."),
    h("div", { style: "display:grid;gap:var(--es-2);max-width:42rem" },
      selSection, inpCsv, etatCsv,
      h("div", { style: "display:flex;gap:var(--es-2);flex-wrap:wrap" }, btnCsv, btnModele, btnComposition)),
    h("h3", { class: "reglage-titre" }, "Reprise de données (JSON)"),
    h("p", { class: "muted petit" },
      "Le format attendu est celui de la sauvegarde complète (page Données). Les lignes existantes sont mises à jour, les autres créées, et les références réécrites vers les nouveaux identifiants. La zone publique et les habilitations de suivi ne se restaurent pas : elles se régénèrent par le widget."),
    h("div", { style: "display:grid;gap:var(--es-2);max-width:42rem" },
      inpJson, etatJson, btnJson));
}

// ---- Mode autonome : l'édition locale, hors de tout serveur Grist ----

// Horodatage lisible d'une entrée de journal : date et heure locales.
function fmtJournal(dateIso) {
  const d = new Date(dateIso);
  return d.toLocaleDateString("fr-FR") + " " + d.toLocaleTimeString("fr-FR");
}

function pageAutonome(ctx) {
  // En production, l'outil vit dans son document Grist.
  if (!DEMO) {
    return panneau("Mode autonome",
      "En production, Cérès vit dans son document Grist : l'édition locale n'existe que dans la démo (?demo=1).");
  }
  // Démo éphémère : un bouton pour basculer en édition persistante.
  if (!actif()) {
    return panneau("Mode autonome",
      "L'édition locale, hors de tout serveur Grist : les saisies restent dans ce navigateur (stockage local), avec le journal des opérations, le diagnostic de connexion et la remise à zéro. La démo, elle, reste éphémère : tout disparaît à la fermeture de l'onglet.",
      h("button", {
        class: "btn", id: "btn-active-autonome",
        onclick: () => {
          const u = new URL(location.href);
          u.searchParams.set("demo", "1");
          u.searchParams.set("autonome", "1");
          u.hash = "#/parametres/autonome";
          location.href = u.href;
        },
      }, icone("parametres"), "Activer le mode autonome"));
  }

  // Mode autonome actif : l'état, le journal, le serveur déclaré,
  // la restauration des exemples et la remise à zéro.
  const operations = journal();

  const btnVideJournal = h("button", {
    class: "btn btn-secondaire btn-petit", id: "btn-vide-journal",
    disabled: !operations.length || null,
    onclick: async () => { videJournal(); await ctx.rend(); annonce("Journal des opérations vidé."); },
  }, icone("corbeille"), "Vider le journal");

  const champServeur = h("input", {
    type: "url", id: "champ-serveur-grist", value: serveur(),
    placeholder: "https://… (adresse du document Grist)",
    style: STYLE_CHAMP_IA,
  });
  const btnServeur = h("button", {
    class: "btn btn-secondaire btn-petit", id: "btn-enregistre-serveur",
    onclick: () => {
      setServeur(champServeur.value);
      annonce("Serveur Grist déclaré : " + (champServeur.value.trim() || "aucun"));
    },
  }, icone("check"), "Déclarer");

  const zoneDiagnostic = h("span", { class: "muted petit", id: "zone-diagnostic" }, "Aucun test lancé.");
  const btnDiagnostic = h("button", {
    class: "btn btn-secondaire btn-petit", id: "btn-diagnostic",
    onclick: async () => {
      const url = champServeur.value.trim();
      if (!url) { zoneDiagnostic.textContent = "Aucune adresse déclarée."; return; }
      zoneDiagnostic.textContent = "Test en cours…";
      const controleur = new AbortController();
      const minuteur = setTimeout(() => controleur.abort(), 5000);
      const resultat = await diagnostique(url, controleur.signal);
      clearTimeout(minuteur);
      zoneDiagnostic.textContent = resultat.ok
        ? "Réponse reçue (statut " + resultat.statut + ") en " + resultat.ms + " ms."
        : "Injoignable : " + (resultat.erreur || "statut " + resultat.statut) + " (" + resultat.ms + " ms).";
    },
  }, icone("rafraichir"), "Tester la connexion");

  const btnExemples = h("button", {
    class: "btn btn-secondaire btn-petit", id: "btn-restaure-exemples",
    onclick: () => modal("Restaurer les exemples",
      h("p", {}, "Les données d'exemple reviennent : tout ce qui a été saisi en mode autonome sera remplacé. Cette action est irréversible."),
      [{ libelle: "Restaurer les exemples", fait: async () => {
        const { demo } = await import("../demo/fixture.js");
        ctx.api.donnees = demo();
        sauveEtat(ctx.api.donnees);
        await ctx.recharge();
        annonce("Exemples restaurés.");
      } }]),
  }, icone("restaurer"), "Restaurer les exemples");

  const btnZero = h("button", {
    class: "btn btn-danger btn-petit", id: "btn-remise-a-zero",
    onclick: () => modal("Remettre à zéro",
      h("p", {}, "Toutes les tables seront vidées : affaires, actes, séances, décisions, pièces, documents, réglages. Le journal des opérations, lui, reste. L'outil reviendra ensuite à son écran d'initialisation : de là, la structure se recrée à vide, ou les données d'exemple se rechargement. Cette action est irréversible."),
      [{ libelle: "Tout remettre à zéro", fait: async () => {
        const vide = {};
        for (const t of Object.keys(ctx.api.donnees)) vide[t] = [];
        ctx.api.donnees = vide;
        sauveEtat(vide);
        await ctx.recharge();
        annonce("Document remis à zéro.");
      } }]),
  }, icone("corbeille"), "Remettre à zéro");

  return panneau("Mode autonome",
    "Édition locale, hors de tout serveur : chaque saisie s'écrit dans le stockage de ce navigateur et s'y retrouve au prochain passage. Rien ne quitte la machine.",
    h("h3", { class: "aide-intertitre" }, "Journal des opérations (" + operations.length + ")"),
    operations.length
      ? h("div", { style: "display:flex;gap:0.4rem;flex-wrap:wrap;margin:0.4rem 0" }, btnVideJournal)
      : null,
    operations.length
      ? h("ul", { class: "liste-reglage", id: "liste-journal" },
          ...operations.slice(0, 30).map((e) => h("li", { class: "liste-reglage-ligne" },
            h("span", { class: "liste-reglage-principal" }, fmtJournal(e.date) + " — " + e.action + ", " + e.table),
            h("span", { class: "muted petit" }, e.detail || ""))))
      : h("p", { class: "muted petit", id: "journal-vide" }, "Aucune opération enregistrée pour l'instant."),
    h("h3", { class: "aide-intertitre" }, "Serveur Grist déclaré"),
    h("p", { class: "muted petit" }, "L'adresse du document auquel revenir le jour où l'édition locale ne suffit plus. Le diagnostic vérifie qu'elle répond."),
    h("div", { style: "display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center" },
      champServeur, btnServeur, btnDiagnostic),
    h("p", { style: "margin:0.4rem 0 0" }, zoneDiagnostic),
    h("h3", { class: "aide-intertitre" }, "Les données"),
    h("div", { style: "display:flex;gap:0.4rem;flex-wrap:wrap" }, btnExemples, btnZero));
}
// ---- Outil : rôles Grist (habilitations du document par règles d'accès) ----

// Les habilitations du document ne se règlent pas seulement dans l'écran
// de partage de Grist : elles vivent dans les règles d'accès (ACL) du
// document, que cette page écrit directement. Les secrétaires (courriels
// de la table Secretaires, rattachés aux sections) deviennent éditeurs du
// document ; les présidences de section (Président et Vice-président de
// chaque section) passent en lecture seule, sauf l'envoi de messages de la
// discussion du dossier. Le propriétaire du document n'a besoin de rien :
// il est propriétaire par ailleurs. Les règles portées par la page sont
// reconnaissables à leur mémo (préfixe ci-dessous) : elle met les siennes
// à jour et ne touche jamais aux autres (liste blanche du portail public
// notamment).
const MEMO_ROLES_GRIST = "Rôles Grist (outil)";
const TABLE_ACL_REGLES = "_grist_ACLRules";
const TABLE_ACL_RESSOURCES = "_grist_ACLResources";
const cheminACL = (table) => "/tables/" + table + "/records";

// Courriel d'une ligne (Secrétaires ou Membres), normalisé en minuscules.
function melLigne(r) {
  return String((r.fields && r.fields.Email) || "").trim().toLowerCase();
}

// Le bureau par section : ses secrétaires (Sections.Secretaires), son
// président et son vice-président. Les secrétaires rattachés à aucune
// section restent éditeurs du document (groupe « Toutes sections »).
function bureauParSection(store) {
  const vus = new Set();
  const groupes = store.sections().map((s) => {
    const f = s.fields;
    const secretaires = (f.Secretaires || [])
      .map((id) => store.parId("Secretaires", id)).filter(Boolean);
    secretaires.forEach((x) => vus.add(x.id));
    const presidents = [f.President, f.Vice_president]
      .filter(Boolean).map((id) => store.parId("Membres", id)).filter(Boolean);
    return { section: s, secretaires, presidents };
  });
  return { groupes, hors: store.table("Secretaires").filter((x) => !vus.has(x.id)) };
}

// Renvoie null si la liste est vide : une règle sans formule vaudrait
// pour tout le monde, on ne la crée donc jamais.
function formuleEmails(emails) {
  const uniques = [...new Set(emails.filter(Boolean))].sort();
  if (!uniques.length) return null;
  return "user.Email in [" + uniques.map((e) => "u'" + e.replace(/'/g, "\'") + "'").join(", ") + "]";
}

// Les règles voulues : une par effet, chacune sur une ressource du doc.
function reglesVoulues(store) {
  const { groupes, hors } = bureauParSection(store);
  const melSecretaires = [];
  for (const g of groupes) for (const s of g.secretaires) melSecretaires.push(melLigne(s));
  for (const s of hors) melSecretaires.push(melLigne(s));
  const melPresidents = [];
  for (const g of groupes) for (const m of g.presidents) melPresidents.push(melLigne(m));
  const voulues = [];
  const fSecretaires = formuleEmails(melSecretaires);
  if (fSecretaires) voulues.push({
    tableId: "*", colIds: "*",
    permissionsText: "+R+C+U+D", aclFormula: fSecretaires,
    memo: MEMO_ROLES_GRIST + " : secrétaires éditeurs",
  });
  const fPresidents = formuleEmails(melPresidents);
  if (fPresidents) {
    voulues.push({
      tableId: "*", colIds: "*",
      permissionsText: "+R", aclFormula: fPresidents,
      memo: MEMO_ROLES_GRIST + " : présidences en lecture seule",
    });
    voulues.push({
      tableId: "Messages", colIds: "*",
      permissionsText: "+C", aclFormula: fPresidents,
      memo: MEMO_ROLES_GRIST + " : envoi de messages (présidences)",
    });
  }
  return voulues;
}

// Application idempotente : les ressources manquantes sont créées, les
// règles de la page mises à jour (ou créées), celles devenues sans objet
// supprimées. Tout passe par l'API d'actions du document, une seule
// écriture par groupe. Les positions des règles portées sont poussées
// au-dessus des règles existantes : elles priment.
async function appliqueRolesGrist(ctx) {
  const api = ctx.api;
  const champ = (r, c) => (r.fields || {})[c] ?? null;
  const lit = async (t) => ((await api.get(cheminACL(t))) || {}).records || [];
  let ressources = await lit(TABLE_ACL_RESSOURCES);
  const regles = await lit(TABLE_ACL_REGLES);
  // Grist garde le joker "*" en chaine vide : on normalise avant de
  // comparer, sinon la ressource par defaut du document parait manquante.
  const normTable = (t) => (t === "" || t === null || t === undefined ? "*" : t);
  const normCols = (c) => (c === "" || c === null || c === undefined ? "*" : c);
  const idRessource = (t, c) => {
    const r = ressources.find((x) => normTable(champ(x, "tableId")) === t && normCols(champ(x, "colIds")) === c);
    return r ? r.id : null;
  };
  const voulues = reglesVoulues(ctx.store);
  // 1. Les ressources des règles voulues (table "*", table Messages).
  const manquantes = [];
  for (const v of voulues) if (!idRessource(v.tableId, v.colIds)) manquantes.push(v);
  if (manquantes.length) {
    const rep = await api.post("/apply",
      manquantes.map((v) => ["AddRecord", TABLE_ACL_RESSOURCES, null, { tableId: v.tableId, colIds: v.colIds }]));
    (rep && rep.retValues || []).forEach((id, i) => {
      const v = manquantes[i];
      ressources.push({ id, fields: { tableId: v.tableId, colIds: v.colIds } });
    });
  }
  // 2. Les règles : les nôtres se reconnaissent à leur mémo.
  const notres = regles.filter((r) => String(champ(r, "memo") || "").startsWith(MEMO_ROLES_GRIST));
  let pos = regles.reduce((m, r) => Math.max(m, Number(champ(r, "rulePos")) || 0), 0);
  const actions = [];
  const gardes = new Set();
  for (const v of voulues) {
    const resId = idRessource(v.tableId, v.colIds);
    const existante = notres.find((r) => champ(r, "memo") === v.memo && !gardes.has(r.id));
    pos += 1;
    if (existante) {
      gardes.add(existante.id);
      actions.push(["UpdateRecord", TABLE_ACL_REGLES, existante.id, {
        resource: resId, permissionsText: v.permissionsText,
        aclFormula: v.aclFormula, memo: v.memo, principals: "[1]", rulePos: pos,
      }]);
    } else {
      actions.push(["AddRecord", TABLE_ACL_REGLES, null, {
        resource: resId, permissionsText: v.permissionsText,
        aclFormula: v.aclFormula, memo: v.memo, principals: "[1]", rulePos: pos,
      }]);
    }
  }
  const caduques = notres.filter((r) => !gardes.has(r.id)).map((r) => r.id);
  if (caduques.length) actions.push(["BulkRemoveRecord", TABLE_ACL_REGLES, caduques]);
  if (actions.length) await api.post("/apply", actions);
  return { regles: voulues.length, supprimees: caduques.length };
}

// L'état réel des règles d'accès du document, telles que Grist les garde.
async function etatACL(ctx) {
  const champ = (r, c) => (r.fields || {})[c] ?? null;
  const normTable = (t) => (t === "" || t === null || t === undefined ? "*" : t);
  const normCols = (c) => (c === "" || c === null || c === undefined ? "*" : c);
  const lit = async (t) => ((await ctx.api.get(cheminACL(t))) || {}).records || [];
  const ressources = await lit(TABLE_ACL_RESSOURCES);
  const regles = await lit(TABLE_ACL_REGLES);
  const libelle = (id) => {
    const r = ressources.find((x) => x.id === id);
    return r ? (normTable(champ(r, "tableId")) + " (" + normCols(champ(r, "colIds")) + ")") : "?" + id;
  };
  return regles
    .slice().sort((a, b) => (Number(champ(a, "rulePos")) || 0) - (Number(champ(b, "rulePos")) || 0))
    .map((r) => ({
      ressource: libelle(champ(r, "resource")),
      permissions: String(champ(r, "permissionsText") || ""),
      formule: String(champ(r, "aclFormula") || ""),
      memo: String(champ(r, "memo") || ""),
      notre: String(champ(r, "memo") || "").startsWith(MEMO_ROLES_GRIST),
    }));
}

function pageRolesGrist(ctx) {
  const { store } = ctx;
  const docPresent = !!(ctx.api && typeof ctx.api.get === "function");
  const { groupes, hors } = bureauParSection(store);
  const nom = (r, civ) => ((civ ? (r.fields[civ] + " ") : "") + (r.fields.Prenom || "") + " " + (r.fields.NOM || "")).trim();
  const lignePersonne = (r, civ, effet) => {
    const mel = melLigne(r);
    return {
      principal: nom(r, civ) + " — " + effet,
      secondaire: mel || "sans courriel : aucune habilitation possible",
    };
  };
  const lignes = [];
  for (const g of groupes) {
    lignes.push({ principal: g.section.fields.Structure || "Section", secondaire: "section" });
    for (const s of g.secretaires) lignes.push(lignePersonne(s, null, "éditeur du document"));
    for (const m of g.presidents) lignes.push(lignePersonne(m, "Civilite", "lecture seule, envoi de messages"));
    if (!g.secretaires.length && !g.presidents.length)
      lignes.push({ principal: "aucun secrétaire ni président déclaré", secondaire: "" });
  }
  if (hors.length) {
    lignes.push({ principal: "Toutes sections", secondaire: "secrétaires non rattachés à une section" });
    for (const s of hors) lignes.push(lignePersonne(s, null, "éditeur du document"));
  }
  const zoneEtat = h("p", { class: "muted petit", role: "status" },
    docPresent
      ? "Les règles d'accès actuelles du document sont lues ci-dessous."
      : "Mode démonstration : sans document Grist, la page montre seulement qui serait habilité.");
  const zoneRegles = h("div", {});
  async function rafraichitEtat() {
    if (!docPresent) return;
    try {
      const regles = await etatACL(ctx);
      zoneRegles.replaceChildren(listeReglage(regles.map((r) => ({
        principal: r.ressource + " — " + r.permissions + (r.notre ? " (géré par cette page)" : ""),
        secondaire: (r.memo ? r.memo + " · " : "") + (r.formule || "sans condition"),
      }))));
      zoneEtat.textContent = regles.length + " règle" + (regles.length > 1 ? "s" : "") +
        " d'accès dans le document, dont " + regles.filter((r) => r.notre).length + " gérée" +
        (regles.filter((r) => r.notre).length > 1 ? "s" : "") + " par cette page.";
    } catch (e) {
      zoneEtat.textContent = "Lecture des règles d'accès impossible : " + String((e && e.message) || e);
      zoneRegles.replaceChildren();
    }
  }
  const btnApplique = h("button", {
    class: "btn btn-petit",
    onclick: async () => {
      btnApplique.disabled = true;
      btnApplique.textContent = "Application en cours…";
      try {
        const res = await appliqueRolesGrist(ctx);
        zoneEtat.textContent = "Règles appliquées : " + res.regles + " règle" + (res.regles > 1 ? "s" : "") +
          " d'habilitation à jour" + (res.supprimees ? ", " + res.supprimees + " supprimée" + (res.supprimees > 1 ? "s" : "") : "") + ".";
        annonce("Rôles Grist appliqués au document.");
        await rafraichitEtat();
      } catch (e) {
        zoneEtat.textContent = "Échec de l'application : " + String((e && e.message) || e) +
          " (les règles d'accès se modifient avec un accès propriétaire au document)";
      }
      btnApplique.disabled = false;
      btnApplique.replaceChildren(icone("check"), "Appliquer les rôles au document");
    },
  }, icone("check"), "Appliquer les rôles au document");
  rafraichitEtat();
  return panneau("Rôles Grist",
    "Le back-office ne sert plus au secrétariat seul : les comptes Grist y entrent selon leur rôle. Les secrétaires deviennent éditeurs du document, les présidences de section passent en lecture seule (l'envoi de messages de la discussion reste ouvert), le propriétaire du document n'a besoin de rien. Les règles vivent dans les règles d'accès du document : un clic les met au pair des personnes déclarées, sans toucher aux autres règles.",
    h("div", { style: "max-width:42rem" },
      listeReglage(lignes),
      h("div", { style: "display:flex;gap:var(--es-2);align-items:center;flex-wrap:wrap;margin-top:0.8rem" },
        docPresent ? btnApplique : null),
      zoneEtat,
      h("h3", { class: "reglage-titre" }, "Règles d'accès du document"),
      zoneRegles));
}
