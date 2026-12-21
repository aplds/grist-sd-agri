// Onglet Paramètres v3 : les réglages du document, une page à la fois.
// Sous-navigation groupée en trois familles, sur le modèle de la v1 : ce qui
// décrit la section et ses gens (Section), la bibliothèque des modèles
// (Bibliothèque), et l'outil lui-même (Outil). Réservé aux propriétaires du
// document (rôle SECRÉTAIRE en simulation ; le branchement aux comptes Grist
// lira user.Access et comparera à « owners »), sauf les pages Destinataires
// et Mon profil, qui reviendront à tous les secrétaires.

import { h, modal, alerte, annonce, champLibelle, fmtDate } from "../ui.js";
import { icone } from "../icons.js";
import { moiId, setMoi } from "../roles.js";
import { litConfig, ecritConfig, configUtilisable, appelIA, messagesIA, testConnexion, URL_DEFAUT } from "../ia.js";
import { ENTETES_DOCUMENT, CIVILITES, TYPES_SECTION, PORTEES_SECTION, COLLEGES, STATUTS_MEMBRE, TYPES_PERSONNE, GENRES, AUTEURS_TRAME, DESTINATAIRES_TRAME, PUBLICS, VOIES_TRAME } from "../../schema.js";
import { BALISES_TRAME } from "../generation.js";
import { barreOutils } from "./document.js";

const STYLE_CHAMP_IA = "width:100%;font:inherit;padding:6px 10px;border:1px solid var(--border-strong);border-radius:4px;background:var(--bg);color:var(--ink);margin-top:0.2rem;box-sizing:border-box";

// Les pages des réglages, rangées en trois groupes : la section et ses gens,
// la bibliothèque des modèles, l'outil lui-même.
const SOUS_PAGES = [
  { id: "sections", label: "Sections et membres", groupe: "Section" },
  { id: "personnes", label: "Personnes", groupe: "Section" },
  { id: "secretaires", label: "Secrétaires", groupe: "Section" },
  { id: "destinataires", label: "Destinataires", groupe: "Section" },
  { id: "decisions", label: "Suivi des décisions", groupe: "Bibliothèque" },
  { id: "trames", label: "Trames", groupe: "Bibliothèque" },
  { id: "etablissement", label: "Établissement", groupe: "Outil" },
  { id: "assistant", label: "Assistant IA", groupe: "Outil" },
  { id: "stats", label: "Statistiques", groupe: "Outil" },
  { id: "donnees", label: "Données", groupe: "Outil" },
  { id: "profil", label: "Mon profil", groupe: "Outil" },
];

// En production, ces pages reviennent à tous les secrétaires du document, pas
// à ses seuls propriétaires : les destinataires des courriers se tiennent à
// jour au fil des affaires, et l'identité suivra le compte Grist.
const PARTAGE_SECRETAIRES = new Set(["destinataires", "profil"]);

const PAGES = {
  sections: pageSections,
  personnes: pagePersonnes,
  secretaires: pageSecretaires,
  destinataires: pageDestinataires,
  decisions: pageDecisions,
  trames: pageTrames,
  etablissement: pageEtablissement,
  assistant: pageAssistant,
  stats: pageStats,
  donnees: pageDonnees,
  profil: pageProfil,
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
        ...SOUS_PAGES.filter((p) => p.groupe === g).map((p) =>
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

function listeReglage(entrees) {
  if (!entrees.length) return h("p", { class: "muted petit" }, "Aucune ligne pour l'instant.");
  return h("ul", { class: "liste-reglage" }, ...entrees.map((e) =>
    h("li", { class: "liste-reglage-ligne" },
      h("span", { class: "liste-reglage-principal" }, e.principal),
      e.secondaire ? h("span", { class: "muted petit" }, e.secondaire) : null,
      e.actions ? h("span", { class: "liste-reglage-actions" }, ...e.actions) : null)));
}

// ---- Section : sections et membres ----

function pageSections(ctx) {
  const { store } = ctx;
  const btnSection = h("button", { class: "btn btn-secondaire btn-petit", style: "margin:0.4rem 0 0.8rem", onclick: () => formeAjout(ctx, "Ajouter une section", [
    { cle: "Structure", libelle: "Libellé de la section", requis: true },
    { cle: "Type", libelle: "Type", type: "select", options: TYPES_SECTION.map((t) => [t, t]) },
    { cle: "Portee", libelle: "Portée", type: "select", options: PORTEES_SECTION.map((t) => [t, t]) },
    { cle: "Acronyme", libelle: "Acronyme (numérotation)" },
    { cle: "Active", libelle: "Active", type: "checkbox", defaut: true },
  ], async (v) => { await ctx.api.create("Sections", v); annonce("Section enregistrée."); }) },
    icone("plus"), "Ajouter une section");
  const optionsSections = store.sections().map((s) => [s.id, s.fields.Structure || "Section"]);
  const btnMembre = h("button", { class: "btn btn-secondaire btn-petit", style: "margin:0.4rem 0 0.8rem", onclick: () => formeAjout(ctx, "Ajouter un membre", [
    { cle: "Section", libelle: "Section", type: "select", options: optionsSections, requis: true },
    { cle: "Civilite", libelle: "Civilité", type: "select", options: CIVILITES.map((c) => [c, c]) },
    { cle: "Prenom", libelle: "Prénom", requis: true },
    { cle: "NOM", libelle: "Nom", requis: true },
    { cle: "College", libelle: "Collège", type: "select", options: COLLEGES.map((c) => [c, c]) },
    { cle: "Statut", libelle: "Titulaire ou suppléant", type: "select", options: STATUTS_MEMBRE.map((c) => [c, c]) },
    { cle: "Mandat_debut", libelle: "Début de mandat", type: "date" },
    { cle: "Mandat_fin", libelle: "Fin de mandat", type: "date" },
    { cle: "Email", libelle: "Courriel" },
  ], async (v) => {
    await ctx.api.create("Membres", { ...v, Section: Number(v.Section) });
    annonce("Membre enregistré.");
  }) }, icone("plus"), "Ajouter un membre");
  return panneau("Sections et membres",
    "La ou les sections disciplinaires du document, et leur composition.",
    h("h3", { class: "sous-titre" }, "Sections"),
    btnSection,
    listeReglage(store.sections().map((s) => ({
      principal: s.fields.Structure || "Section",
      secondaire: [s.fields.Type, s.fields.Active ? "active" : "inactive"].filter(Boolean).join(" · ") || "—",
    }))),
    h("h3", { class: "sous-titre" }, "Membres"),
    btnMembre,
    listeReglage(store.table("Membres").map((m) => ({
      principal: nomMembre(m),
      secondaire: [store.structureSection(m.fields.Section), m.fields.College, m.fields.Statut].filter(Boolean).join(" · ") || "—",
    }))));
}

// ---- Section : personnes, secrétaires, destinataires ----

function pagePersonnes(ctx) {
  const { store } = ctx;
  const btn = h("button", { class: "btn btn-secondaire btn-petit", style: "margin:0.4rem 0 0.8rem", onclick: () => formeAjout(ctx, "Ajouter une personne", [
    { cle: "Type", libelle: "Type", type: "select", options: TYPES_PERSONNE.map((t) => [t, t]) },
    { cle: "Civilite", libelle: "Civilité", type: "select", options: CIVILITES.map((c) => [c, c]) },
    { cle: "Prenom", libelle: "Prénom", requis: true },
    { cle: "NOM", libelle: "Nom", requis: true },
    { cle: "Genre", libelle: "Genre", type: "select", options: GENRES.map((g) => [g, g]) },
    { cle: "Date_naissance", libelle: "Date de naissance", type: "date" },
    { cle: "INE", libelle: "INE (usagers)" },
  ], async (v) => { await ctx.api.create("Personnes", v); annonce("Personne enregistrée."); }) }, icone("plus"), "Ajouter une personne");
  return panneau("Personnes",
    "Les personnes poursuivies ou entendues, au fil des affaires.",
    btn,
    listeReglage(store.table("Personnes").map((p) => ({
      principal: nomMembre(p),
      secondaire: [p.fields.Type, p.fields.INE].filter(Boolean).join(" · ") || "—",
    }))));
}

function pageSecretaires(ctx) {
  const { store } = ctx;
  const btn = h("button", { class: "btn btn-secondaire btn-petit", style: "margin:0.4rem 0 0.8rem", onclick: () => formeAjout(ctx, "Ajouter un secrétaire", [
    { cle: "Prenom", libelle: "Prénom", requis: true },
    { cle: "NOM", libelle: "Nom", requis: true },
    { cle: "Email", libelle: "Courriel (compte Grist)" },
    { cle: "Fonction", libelle: "Fonction" },
  ], async (v) => { await ctx.api.create("Secretaires", v); annonce("Secrétaire enregistré."); }) },
    icone("plus"), "Ajouter un secrétaire");
  return panneau("Secrétaires",
    "Les secrétaires de sections, signataires des documents.",
    btn,
    listeReglage(store.table("Secretaires").map((s) => ({
      principal: ((s.fields.Prenom || "") + " " + (s.fields.NOM || "")).trim() || "—",
      secondaire: [s.fields.Email, s.fields.Fonction].filter(Boolean).join(" · ") || "—",
    }))));
}

function pageDestinataires(ctx) {
  const { store } = ctx;
  const optionsSections = store.sections().map((s) => [s.id, s.fields.Structure || "Section"]);
  const btn = h("button", { class: "btn btn-secondaire btn-petit", style: "margin:0.4rem 0 0.8rem", onclick: () => formeAjout(ctx, "Ajouter un destinataire", [
    { cle: "Qualite", libelle: "Qualité", requis: true },
    { cle: "Nom_complet", libelle: "Nom complet", requis: true },
    { cle: "Adresse", libelle: "Adresse" },
    { cle: "Formule_de_politesse", libelle: "Formule de politesse" },
    { cle: "Signature", libelle: "Signature" },
    { cle: "Sections", libelle: "Sections concernées (aucune = toutes)", type: "checkboxes", options: optionsSections },
  ], async (v) => { await ctx.api.create("Destinataires", v); annonce("Destinataire enregistré."); }) },
    icone("plus"), "Ajouter un destinataire");
  return panneau("Destinataires",
    "Les destinataires des courriers, avec leur formule d'appel. Cette liste se tient à jour au fil des affaires : en production, elle revient à tous les secrétaires du document.",
    btn,
    listeReglage(store.table("Destinataires").map((d) => ({
      principal: (d.fields.Qualite ? d.fields.Qualite + " " : "") + (d.fields.Nom_complet || "—"),
      secondaire: (d.fields.Sections || []).length
        ? (d.fields.Sections || []).map((id) => store.structureSection(id)).join(", ")
        : "Toutes sections",
    }))));
}

// ---- Bibliothèque : suivi des décisions, trames ----

function pageDecisions(ctx) {
  const { store } = ctx;
  const decisions = store.table("Decisions");
  return panneau("Suivi des décisions",
    "Les décisions rendues, du prononcé à la fin du délai d'appel.",
    listeReglage(decisions.map((d) => ({
      principal: (store.champ("Affaires", d.fields.Affaire, "Numero") || "Affaire") + " — " + (d.fields.Nature || "décision"),
      secondaire: [
        (d.fields.Sanction && store.champ("Catalogues", d.fields.Sanction, "Libelle")) || d.fields.Autre_issue,
        d.fields.Date_prononcement ? "prononcée le " + fmtDate(d.fields.Date_prononcement) : null,
        d.fields.Date_notification ? "notifiée le " + fmtDate(d.fields.Date_notification) : null,
        d.fields.Fin_delai_appel ? "fin de l'appel le " + fmtDate(d.fields.Fin_delai_appel) : null,
      ].filter(Boolean).join(" · ") || "—",
    }))));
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
  const selFormat = h("select", { "aria-label": "Format de la trame", style: STYLE_CHAMP_IA },
    ...store.table("Formats").map((x) => h("option", { value: String(x.id), selected: x.id === f.Format }, x.fields.Nom || "Format")));
  const selChoix = (label, valeurs, courante) => h("select", { "aria-label": label, style: STYLE_CHAMP_IA },
    h("option", { value: "" }, "—"),
    ...valeurs.map((v) => h("option", { value: v, selected: v === courante }, v)));
  const selAuteur = selChoix("Auteur du document", AUTEURS_TRAME, f.Auteur);
  const selDestinataire = selChoix("Destinataire du document", DESTINATAIRES_TRAME, f.Destinataire);
  const selPublic = selChoix("Public visé", PUBLICS, f.Public);
  const selVoie = selChoix("Voie de procédure", VOIES_TRAME, f.Voie);
  const chkActive = h("input", { type: "checkbox" });
  chkActive.checked = f.Active !== false;
  const chkDecision = h("input", { type: "checkbox" });
  chkDecision.checked = !!f.Decision_definitive;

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
      title: "Insérer : " + b.balise,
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
      Format: Number(selFormat.value) || null,
      Auteur: selAuteur.value,
      Destinataire: selDestinataire.value,
      Public: selPublic.value,
      Voie: selVoie.value,
      Active: chkActive.checked,
      Decision_definitive: chkDecision.checked,
      Template_contenu: page.innerHTML,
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

  return h("div", { class: "doc-editeur trame-editeur" },
    h("aside", { class: "doc-reglages" },
      h("div", { class: "carte" },
        h("h2", { class: "titre-bloc" }, "Réglages de la trame"),
        champLibelle("Nom", inpNom),
        champLibelle("Objet", inpObjet),
        champLibelle("Format", selFormat),
        champLibelle("Auteur", selAuteur),
        champLibelle("Destinataire", selDestinataire),
        champLibelle("Public", selPublic),
        champLibelle("Voie de procédure", selVoie),
        h("label", { style: "display:flex;gap:0.4rem;align-items:center" }, chkActive, "Trame active"),
        h("label", { style: "display:flex;gap:0.4rem;align-items:center" }, chkDecision, "Décision définitive"),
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
      barreOutils(page, "Mise en forme de la trame"),
      h("div", { class: "doc-feuille" }, page)));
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
];

function pageEtablissement(ctx) {
  const { store } = ctx;
  const etab = store.etablissement();
  const controles = {};
  for (const [cle, libelle] of CHAMPS_ETAB) {
    controles[cle] = h("input", { type: "text", value: String((etab && etab.fields[cle]) || ""), style: STYLE_CHAMP_IA, autocomplete: "off" });
  }
  const inpTutelle = h("input", { type: "text", value: String((etab && etab.fields.Tutelle) || "Ministère chargé de l'agriculture"), disabled: true, style: STYLE_CHAMP_IA });
  const selEntete = h("select", { style: STYLE_CHAMP_IA },
    ...ENTETES_DOCUMENT.map((m) => h("option", { value: m, selected: (etab && etab.fields.Entete_documents) === m || null }, m)));
  const btn = h("button", { class: "btn btn-petit", style: "margin-top:0.6rem", onclick: async () => {
    try {
      const valeurs = { Entete_documents: selEntete.value };
      for (const [cle] of CHAMPS_ETAB) valeurs[cle] = controles[cle].value.trim();
      if (!etab) await ctx.api.create("Etablissement", valeurs);
      else await ctx.api.update("Etablissement", etab.id, valeurs);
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
      champLibelle("En-tête des documents", selEntete),
      h("p", { class: "muted petit", style: "margin:0" },
        "« Logo et nom de létablissement » : le logo et la dénomination en tête des documents ; " +
        "« Logo seul » : le logo seul ; « Texte seul » : la dénomination seule."),
      btn));
}

// ---- Outil : statistiques, données, profil ----

function compteCle(entrees) {
  const comptes = {};
  for (const e of entrees) comptes[e] = (comptes[e] || 0) + 1;
  return Object.entries(comptes).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), "fr"));
}

function pageStats(ctx) {
  const { store } = ctx;
  const affaires = store.affaires();
  const parEtat = compteCle(affaires.map((a) => a.fields.Etat || "—"));
  const parAnnee = compteCle(affaires.map((a) => String(a.fields.Annee || "—")));
  const parSection = compteCle(affaires.map((a) => store.structureSection(a.fields.Section)));
  const bloc = (titre, comptes) => h("div", {},
    h("h3", { class: "sous-titre" }, titre),
    listeReglage(comptes.map(([k, n]) => ({
      principal: k,
      secondaire: n + (n > 1 ? " affaires" : " affaire"),
    }))));
  return panneau("Statistiques",
    "Répartition des affaires du document, toutes années comprises.",
    h("div", { style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:1rem" },
      bloc("Par état", parEtat),
      bloc("Par année", parAnnee),
      bloc("Par section", parSection)));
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
  return panneau("Données",
    "Emportez les données du document hors de Grist, sans quitter l'outil.",
    h("div", { style: "display:flex;gap:0.6rem;flex-wrap:wrap" },
      h("button", { class: "btn btn-secondaire btn-petit", onclick: () => {
        const tables = {};
        for (const t of Object.keys(store.donnees)) tables[t] = store.table(t).map((r) => ({ id: r.id, ...r.fields }));
        telecharge("donnees-sections-disciplinaires.json", JSON.stringify(tables, null, 2), "application/json");
        annonce("Export JSON téléchargé.");
      } }, icone("telecharger"), "Sauvegarde complète (JSON)"),
      h("button", { class: "btn btn-secondaire btn-petit", onclick: () => {
        const entetes = ["Numero", "Etat", "Section", "Personne poursuivie", "Procedure", "Enregistrement"];
        const lignes = store.affaires().map((a) => [
          a.fields.Numero, a.fields.Etat, store.structureSection(a.fields.Section),
          store.nomPersonne(a.fields.Poursuivi), a.fields.Procedure, a.fields.Date_enregistrement,
        ]);
        telecharge("affaires.csv", [csv(entetes), ...lignes.map(csv)].join("\r\n"), "text/csv");
        annonce("Export CSV téléchargé.");
      } }, icone("telecharger"), "Affaires (CSV)")));
}

function nomMembre(m) {
  return ((m.fields.Civilite || "") + " " + (m.fields.Prenom || "") + " " + (m.fields.NOM || "")).trim();
}

function pageProfil(ctx) {
  const { store } = ctx;
  const membres = store.table("Membres");
  const sel = h("select", { id: "sel-moi", "aria-label": "Qui suis-je" },
    h("option", { value: "" }, "— non déclaré —"),
    ...membres.map((m) => h("option", { value: String(m.id), selected: moiId() === m.id || null },
      nomMembre(m) + " — " + (store.structureSection(m.fields.Section) || "section ?"))));
  sel.addEventListener("change", () => {
    setMoi(sel.value ? Number(sel.value) : null);
    annonce(sel.value ? "Profil enregistré : vos formulaires partiront pré-remplis." : "Profil effacé.");
  });
  return panneau("Mon profil",
    "Le profil pré-sélectionne votre nom dans les formulaires (participation à une séance). En production, le compte Grist déterminera l'identité : plus rien à choisir.",
    // Label manuel : champLibelle forcerait son propre id et écraserait
    // « sel-moi », que la recette et le futur branchement Grist visent.
    h("div", { class: "champ" }, h("label", { for: "sel-moi" }, "Qui suis-je"), sel));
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

// Modale d'ajout générique : chaque spec décrit un champ (texte, date,
// select, case à cocher, liste de sections). La validation bloque sur les
// champs requis sans fermer la modale.
function formeAjout(ctx, titre, specs, cree) {
  const controles = {};
  const corps = h("div", { style: "display:grid;gap:0.7rem" },
    ...specs.map((sp) => {
      let c;
      if (sp.type === "select") c = h("select", {}, ...sp.options.map((o) => h("option", { value: String(o[0]) }, o[1])));
      else if (sp.type === "date") c = h("input", { type: "date" });
      else if (sp.type === "checkbox") { c = h("input", { type: "checkbox" }); c.checked = sp.defaut !== false; }
      else if (sp.type === "checkboxes") c = h("div", { style: "display:grid;gap:0.2rem" },
        ...sp.options.map((o) => h("label", {}, h("input", { type: "checkbox", value: String(o[0]) }), " " + o[1])));
      else c = h("input", { type: sp.type || "text", autocomplete: "off" });
      controles[sp.cle] = c;
      return champLibelle(sp.libelle, c);
    }));
  modal(titre, corps, [{
    libelle: "Ajouter",
    fait: async () => {
      const valeurs = {};
      for (const sp of specs) {
        const c = controles[sp.cle];
        if (sp.type === "checkboxes") {
          const ids = [...c.querySelectorAll("input:checked")].map((i) => Number(i.value));
          valeurs[sp.cle] = ids.length ? ["L", ids] : null;
        } else if (sp.type === "checkbox") {
          valeurs[sp.cle] = c.checked;
        } else {
          const v = String(c.value || "").trim();
          if (sp.requis && !v) throw new Error(sp.libelle + " est obligatoire.");
          valeurs[sp.cle] = v || null;
        }
      }
      await cree(valeurs);
      await ctx.recharge();
    },
  }]);
}

// Modale de configuration : URL, modèle, clé, instructions, drapeau actif.
// Enregistrer écrit la ligne unique de GristHidden_IA : la configuration
// persiste dans le document et sert tous ses utilisateurs.
function ouvreModaleConfigIA(ctx) {
  litConfig(ctx.api).then((cfg) => {
    const c = cfg || { url: URL_DEFAUT, modele: "", cle: "", instructions: "", actif: false };
    const inUrl = h("input", { type: "text", value: c.url, style: STYLE_CHAMP_IA });
    const inModele = h("input", { type: "text", value: c.modele, placeholder: "ex. openweight-small", style: STYLE_CHAMP_IA });
    const inCle = h("input", { type: "password", value: c.cle, placeholder: "sk-…", autocomplete: "off", style: STYLE_CHAMP_IA });
    const inInstr = h("textarea", { rows: 3, value: c.instructions, style: STYLE_CHAMP_IA + ";resize:vertical" });
    const inActif = h("input", { type: "checkbox" });
    inActif.checked = !!c.actif;
    const corps = h("div", {},
      champLibelle("URL de base de l'API (compatible OpenAI)", inUrl),
      champLibelle("Modèle", inModele),
      champLibelle("Clé API (Bearer)", inCle),
      champLibelle("Instructions système (facultatif)", inInstr),
      champLibelle("Assistant activé", inActif),
      h("p", { class: "muted petit", style: "margin-top:0.6rem" },
        "La clé est enregistrée dans le document (table masquée de l'interface Grist) : " +
        "elle persiste avec lui et sert tous ses utilisateurs. Préférez une clé à quota limité."));
    const litChamps = () => ({
      url: inUrl.value.trim(),
      modele: inModele.value.trim(),
      cle: inCle.value.trim(),
      instructions: inInstr.value.trim(),
      actif: inActif.checked,
    });
    modal("Assistant IA — configuration", corps, [
      { libelle: "Tester la connexion", secondaire: true, ferme: false, fait: async () => {
          const rep = await testConnexion(litChamps());
          annonce("Connexion réussie : " + String(rep).slice(0, 120));
        } },
      { libelle: "Enregistrer", fait: async () => {
          await ecritConfig(ctx.api, litChamps());
          await ctx.recharge();
        } },
    ]);
  }).catch((e) => alerte(document.body, String(e.message || e)));
}
