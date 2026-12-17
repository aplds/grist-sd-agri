// Onglet Paramètres v3 : les réglages du document, réservés à ses
// propriétaires (rôle SECRÉTAIRE en simulation ; le branchement aux
// comptes Grist lira user.Access et comparera à « owners »).
// Cartes : établissement (dont l'en-tête des documents), sections,
// membres, secrétaires, personnes, destinataires, suivi des décisions,
// statistiques, export des données, mon profil, assistant IA.

import { h, modal, alerte, annonce, champLibelle, fmtDate } from "../ui.js";
import { icone } from "../icons.js";
import { moiId, setMoi } from "../roles.js";
import { litConfig, ecritConfig, configUtilisable, appelIA, messagesIA, testConnexion, URL_DEFAUT } from "../ia.js";
import { ENTETES_DOCUMENT, CIVILITES, TYPES_SECTION, PORTEES_SECTION, COLLEGES, STATUTS_MEMBRE, TYPES_PERSONNE, GENRES } from "../../schema.js";

const STYLE_CHAMP_IA = "width:100%;font:inherit;padding:6px 10px;border:1px solid var(--border-strong);border-radius:4px;background:var(--bg);color:var(--ink);margin-top:0.2rem;box-sizing:border-box";

export function renderParametres(cont, ctx) {
  cont.append(h("div", { class: "page-head" },
    h("div", {},
      h("h1", {}, "Paramètres"),
      h("p", { class: "muted" }, "Réglages du document, réservés à ses propriétaires."))));
  cont.append(carteEtablissement(ctx));
  cont.append(carteSections(ctx));
  cont.append(carteMembres(ctx));
  cont.append(carteSecretaires(ctx));
  cont.append(cartePersonnes(ctx));
  cont.append(carteDestinataires(ctx));
  cont.append(carteDecisions(ctx));
  cont.append(carteStats(ctx));
  cont.append(carteExport(ctx));
  cont.append(carteProfil(ctx));
  cont.append(carteAssistant(ctx));
}

// ---- Établissement ----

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

function carteEtablissement(ctx) {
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
  return h("section", { class: "carte" },
    h("h2", { class: "carte-titre" }, "Établissement"),
    h("p", { class: "muted" }, "L'en-tête des documents générés suit le réglage ci-dessous."),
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
        "« Marianne et logo » : la mention République française, le logo et la dénomination ; " +
        "« Logo seul » : le logo seul ; « Texte seul » : la dénomination seule."),
      btn));
}

// ---- Listes : sections, membres, secrétaires, personnes, destinataires ----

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

function carteTable(titre, sousTitre, entetes, lignes, bouton) {
  return h("section", { class: "carte" },
    h("h2", { class: "carte-titre" }, titre),
    sousTitre ? h("p", { class: "muted" }, sousTitre) : null,
    bouton,
    lignes.length
      ? h("table", { class: "tableau" },
          h("thead", {}, h("tr", {}, ...entetes.map((e) => h("th", {}, e)))),
          h("tbody", {}, ...lignes.map((l) => h("tr", {}, ...l.map((c) => h("td", {}, c))))))
      : h("p", { class: "muted petit" }, "Aucune ligne pour l'instant."));
}

function carteSections(ctx) {
  const { store } = ctx;
  const sections = store.sections();
  const lignes = sections.map((s) => [
    s.fields.Structure || "—",
    s.fields.Type || "—",
    (s.fields.President && store.champ("Membres", s.fields.President, "NOM")) || "—",
    s.fields.Active ? "Active" : "Inactive",
  ]);
  const btn = h("button", { class: "btn btn-secondaire btn-petit", style: "margin:0.4rem 0 0.8rem", onclick: () => formeAjout(ctx, "Ajouter une section", [
    { cle: "Structure", libelle: "Libellé de la section", requis: true },
    { cle: "Type", libelle: "Type", type: "select", options: TYPES_SECTION.map((t) => [t, t]) },
    { cle: "Portee", libelle: "Portée", type: "select", options: PORTEES_SECTION.map((t) => [t, t]) },
    { cle: "Acronyme", libelle: "Acronyme (numérotation)" },
    { cle: "Active", libelle: "Active", type: "checkbox", defaut: true },
  ], async (v) => { await ctx.api.create("Sections", v); annonce("Section enregistrée."); }) },
    icone("plus"), "Ajouter une section");
  return carteTable("Sections", "Les sections disciplinaires du document.",
    ["Libellé", "Type", "Président", "État"], lignes, btn);
}

function carteMembres(ctx) {
  const { store } = ctx;
  const membres = store.table("Membres");
  const lignes = membres.map((m) => [
    store.structureSection(m.fields.Section),
    ((m.fields.Civilite || "") + " " + (m.fields.Prenom || "") + " " + (m.fields.NOM || "")).trim(),
    m.fields.College || "—",
    m.fields.Statut || "—",
  ]);
  const optionsSections = store.sections().map((s) => [s.id, s.fields.Structure || "Section"]);
  const btn = h("button", { class: "btn btn-secondaire btn-petit", style: "margin:0.4rem 0 0.8rem", onclick: () => formeAjout(ctx, "Ajouter un membre", [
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
  return carteTable("Membres des sections", "La composition des sections, mandats compris.",
    ["Section", "Nom", "Collège", "Statut"], lignes, btn);
}

function carteSecretaires(ctx) {
  const { store } = ctx;
  const secretaires = store.table("Secretaires");
  const lignes = secretaires.map((s) => [
    ((s.fields.Prenom || "") + " " + (s.fields.NOM || "")).trim(),
    s.fields.Email || "—",
    s.fields.Fonction || "—",
  ]);
  const btn = h("button", { class: "btn btn-secondaire btn-petit", style: "margin:0.4rem 0 0.8rem", onclick: () => formeAjout(ctx, "Ajouter un secrétaire", [
    { cle: "Prenom", libelle: "Prénom", requis: true },
    { cle: "NOM", libelle: "Nom", requis: true },
    { cle: "Email", libelle: "Courriel (compte Grist)" },
    { cle: "Fonction", libelle: "Fonction" },
  ], async (v) => { await ctx.api.create("Secretaires", v); annonce("Secrétaire enregistré."); }) },
    icone("plus"), "Ajouter un secrétaire");
  return carteTable("Secrétaires", "Les secrétaires de sections, signataires des documents.",
    ["Nom", "Courriel", "Fonction"], lignes, btn);
}

function cartePersonnes(ctx) {
  const { store } = ctx;
  const personnes = store.table("Personnes");
  const lignes = personnes.map((p) => [
    p.fields.Type || "—",
    ((p.fields.Civilite || "") + " " + (p.fields.Prenom || "") + " " + (p.fields.NOM || "")).trim(),
    p.fields.INE || "—",
  ]);
  const btn = h("button", { class: "btn btn-secondaire btn-petit", style: "margin:0.4rem 0 0.8rem", onclick: () => formeAjout(ctx, "Ajouter une personne", [
    { cle: "Type", libelle: "Type", type: "select", options: TYPES_PERSONNE.map((t) => [t, t]) },
    { cle: "Civilite", libelle: "Civilité", type: "select", options: CIVILITES.map((c) => [c, c]) },
    { cle: "Prenom", libelle: "Prénom", requis: true },
    { cle: "NOM", libelle: "Nom", requis: true },
    { cle: "Genre", libelle: "Genre", type: "select", options: GENRES.map((g) => [g, g]) },
    { cle: "Date_naissance", libelle: "Date de naissance", type: "date" },
    { cle: "INE", libelle: "INE (usagers)" },
  ], async (v) => { await ctx.api.create("Personnes", v); annonce("Personne enregistrée."); }) },
    icone("plus"), "Ajouter une personne");
  return carteTable("Personnes", "Les personnes poursuivies ou entendues, au fil des affaires.",
    ["Type", "Nom", "INE"], lignes, btn);
}

function carteDestinataires(ctx) {
  const { store } = ctx;
  const destinataires = store.table("Destinataires");
  const lignes = destinataires.map((d) => [
    d.fields.Qualite || "—",
    d.fields.Nom_complet || "—",
    (d.fields.Sections || []).length ? (d.fields.Sections || []).map((id) => store.structureSection(id)).join(", ") : "Toutes sections",
  ]);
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
  return carteTable("Destinataires", "Les destinataires des courriers, avec leur formule d'appel.",
    ["Qualité", "Nom", "Sections"], lignes, btn);
}

// ---- Suivi des décisions ----

function carteDecisions(ctx) {
  const { store } = ctx;
  const decisions = store.table("Decisions");
  const lignes = decisions.map((d) => [
    store.champ("Affaires", d.fields.Affaire, "Numero") || "—",
    d.fields.Nature || "—",
    (d.fields.Sanction && store.champ("Catalogues", d.fields.Sanction, "Libelle")) || d.fields.Autre_issue || "—",
    d.fields.Date_prononcement ? fmtDate(d.fields.Date_prononcement) : "—",
    d.fields.Date_notification ? fmtDate(d.fields.Date_notification) : "—",
    d.fields.Fin_delai_appel ? fmtDate(d.fields.Fin_delai_appel) : "—",
  ]);
  return h("section", { class: "carte" },
    h("h2", { class: "carte-titre" }, "Suivi des décisions"),
    h("p", { class: "muted" }, "Les décisions rendues, du prononcé à la fin du délai d'appel."),
    decisions.length
      ? h("table", { class: "tableau" },
          h("thead", {}, h("tr", {}, ...["Affaire", "Nature", "Issue", "Prononcé", "Notifiée", "Fin de l'appel"].map((e) => h("th", {}, e)))),
          h("tbody", {}, ...lignes.map((l) => h("tr", {}, ...l.map((c) => h("td", {}, c))))))
      : h("p", { class: "muted petit" }, "Aucune décision rendue pour l'instant."));
}

// ---- Statistiques ----

function compteCle(entrées) {
  const comptes = {};
  for (const e of entrées) comptes[e] = (comptes[e] || 0) + 1;
  return Object.entries(comptes).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), "fr"));
}

function carteStats(ctx) {
  const { store } = ctx;
  const affaires = store.affaires();
  const parEtat = compteCle(affaires.map((a) => a.fields.Etat || "—"));
  const parAnnee = compteCle(affaires.map((a) => String(a.fields.Annee || "—")));
  const parSection = compteCle(affaires.map((a) => store.structureSection(a.fields.Section)));
  const bloc = (titre, comptes) => h("div", {},
    h("h3", { class: "sous-titre" }, titre),
    ...comptes.map(([k, n]) => h("p", { class: "muted petit", style: "margin:0.15rem 0" }, k + " : " + n + (n > 1 ? " affaires" : " affaire"))));
  return h("section", { class: "carte" },
    h("h2", { class: "carte-titre" }, "Statistiques"),
    h("p", { class: "muted" }, "Répartition des affaires du document, toutes années comprises."),
    h("div", { style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:1rem" },
      bloc("Par état", parEtat),
      bloc("Par année", parAnnee),
      bloc("Par section", parSection)));
}

// ---- Export des données ----

function carteExport(ctx) {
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
  return h("section", { class: "carte" },
    h("h2", { class: "carte-titre" }, "Export des données"),
    h("p", { class: "muted" }, "Emportez les données du document hors de Grist, sans quitter l'outil."),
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

// ---- Mon profil ----

function nomMembre(m) {
  return ((m.fields.Civilite || "") + " " + (m.fields.Prenom || "") + " " + (m.fields.NOM || "")).trim();
}

function carteProfil(ctx) {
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
  return h("section", { class: "carte" },
    h("h2", { class: "carte-titre" }, "Mon profil"),
    // Label manuel : champLibelle forcerait son propre id et écraserait
    // « sel-moi », que la recette et le futur branchement Grist visent.
    h("div", { class: "champ" }, h("label", { for: "sel-moi" }, "Qui suis-je"), sel),
    h("p", { class: "muted petit", style: "margin-top:0.6rem" },
      "Le profil pré-sélectionne votre nom dans les formulaires (participation à une séance). " +
      "En production, le compte Grist déterminera l'identité : plus rien à choisir."));
}

// ---- Assistant IA (moteur : ../ia.js ; configuration : GristHidden_IA) ----

function carteAssistant(ctx) {
  const carte = h("section", { class: "carte" },
    h("h2", { class: "carte-titre" }, "Assistant IA"),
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
