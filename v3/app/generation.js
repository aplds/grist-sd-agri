// Moteur de génération documentaire v3 (P4) : fusion d'une trame avec
// les données de l'affaire, à la syntaxe des trames v1 éprouvées :
//   - balises de données {{Cle}}.Chemin[.modificateur] ({{Affaire}}.Poursuivi.NOM,
//     {{Affaire_Date_de_saisine}}.date(@long)...) ;
//   - variables {nom} de la feuille de style ({ville}, {mec_nom}, {e}...) ;
//   - {{Corps}} : l'emplacement du texte de la trame dans la feuille du format.
// Les balises et variables qui ne résolvent pas RESTENT ÉCRITES : le
// rédacteur voit ce qui manque au lieu de signer un texte silencieusement
// amputé (choix P4, documenté).
// L'accord au genre est porté par la variable {e} ("" / "e") et par des
// phrases précalculées ({poursuivi_e}) : « convoqué{e} », « l'étudiant{e} ».

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

export function dateLongue(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? (+m[3]) + " " + MOIS[+m[2] - 1] + " " + m[1] : "";
}

export function dateCourte(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? m[3] + "/" + m[2] + "/" + m[1] : "";
}

export function echap(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

// Civilité longue : « Mme » devient « Madame », « M. » devient « Monsieur ».
export function civiliteLongue(c) {
  const s = String(c ?? "").trim().toLowerCase();
  if (s === "mme" || s === "madame") return "Madame";
  if (s === "m" || s === "m." || s === "monsieur") return "Monsieur";
  return String(c ?? "").trim();
}

export function nomComplet(f) {
  return ((f && f.Civilite ? civiliteLongue(f.Civilite) + " " : "") + (f && f.Prenom ? f.Prenom + " " : "") + (f && f.NOM ? f.NOM : "")).trim();
}

// ---- Développement des enregistrements ----
// Le store v3 ne connaît pas le schéma : les références sont déclarées ici.

const REFS = {
  Etablissement: {},
  Sections: { President: "Membres", Vice_president: "Membres", Secretaires: "Secretaires", Etablissements: "Etablissement" },
  Secretaires: {},
  Membres: { Section: "Sections" },
  Personnes: { Etablissement: "Etablissement" },
  Affaires: { Section: "Sections", Poursuivi: "Personnes", Categorie_faits: "Catalogues" },
  Actes: { Affaire: "Affaires", Seance: "Seances" },
  Pieces: { Affaire: "Affaires" },
  Seances: { Section: "Sections", Affaires: "Affaires" },
  Participations: { Seance: "Seances", Membre: "Membres", Affaire: "Affaires" },
  Decisions: { Affaire: "Affaires", Sanction: "Catalogues", Signe_president: "Membres", Signe_secretaire: "Secretaires" },
  Documents: { Affaire: "Affaires", Trame: "Trames", Acte: "Actes", Destinataire_pers: "Personnes", Destinataire_inst: "Destinataires" },
  Catalogues: {},
  Trames: { Format: "Formats" },
  Formats: {},
  Destinataires: { Sections: "Sections" },
};

const AFFICHAGE = {
  Etablissement: (f) => f.Denomination || "",
  Sections: (f) => f.Structure || "",
  Secretaires: (f) => ((f.Prenom || "") + " " + (f.NOM || "")).trim(),
  Membres: (f) => nomComplet(f),
  Personnes: (f) => nomComplet(f),
  Affaires: (f) => f.Numero || "",
  Actes: (f) => f.Type || "",
  Pieces: (f) => f.Designation || "",
  Seances: (f) => f.Type || "",
  Participations: (f) => f.Role || "",
  Decisions: (f) => f.Nature || "",
  Documents: (f) => f.Trame || "",
  Catalogues: (f) => f.Libelle || "",
  Trames: (f) => f.Nom || "",
  Formats: (f) => f.Nom || "",
  Destinataires: (f) => f.Nom_complet || "",
};

// Alias de compatibilité : les 37 trames v1 reprises par le bootstrap
// nomment des colonnes que le modèle v3 ne porte pas telles quelles.
function aliases(table, out, store) {
  if (table === "Affaires") {
    const p = out.Poursuivi && out.Poursuivi.__display !== undefined ? out.Poursuivi : null;
    out.Nom_complet = p ? p.__display : "";
    out.Motif = out.Categorie_faits ? out.Categorie_faits.__display : "";
    out.Adresse = p ? [p.Adresse, p.Code_postal, p.Ville].filter(Boolean).join(", ") : "";
    out.Date_de_saisine = out.Date_enregistrement || null;
  }
  if (table === "Sections") {
    // Appellation du président de la section, accordée au genre : les trames
    // écrivent « {{Affaire_Section}}.Formule_complete, » et attendent
    // « Madame la présidente », pas le nom de la structure.
    const pres = out.President && typeof out.President === "object" ? out.President : null;
    out.Formule_complete = pres
      ? (genreFeminin({ fields: pres }) ? "Madame la présidente" : "Monsieur le président")
      : (out.Structure || "");
  }
}

function expand(store, table, rec, depth = 4, seen = new Set()) {
  if (!rec) return null;
  const key = table + ":" + rec.id;
  if (seen.has(key) || depth <= 0) return { id: rec.id };
  const next = new Set(seen);
  next.add(key);
  const refs = REFS[table] || {};
  const out = { id: rec.id };
  for (const [k, v] of Object.entries(rec.fields || {})) {
    const target = refs[k];
    if (target && typeof v === "number") {
      out[k] = expand(store, target, store.parId(target, v), depth - 1, next);
    } else if (target && Array.isArray(v)) {
      out[k] = v.filter((x) => typeof x === "number")
        .map((id) => expand(store, target, store.parId(target, id), depth - 1, next));
    } else {
      out[k] = v;
    }
  }
  out.__display = (AFFICHAGE[table] || (() => ""))(out);
  aliases(table, out, store);
  return out;
}

// ---- Substitution ----

const TOKEN_RE = /\{\{([A-Za-z0-9_]+)\}\}((?:\.(?:inline|date\([^)]*\)|[A-Za-z0-9_]+))*)/g;
const VARIABLE_RE = /(?<!\{)\{([A-Za-z0-9_]+)\}(?!\})/g;
const VARIABLES_HTML = new Set(["visa_code_rural", "commission_membres"]);

const estListe = (v) => Array.isArray(v);

function enTexte(v) {
  if (estListe(v)) return v.map((x) => valeurAffichee(x)).join("<br>\n");
  return valeurAffichee(v);
}

function valeurAffichee(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") return echap(v.__display ?? "");
  return echap(String(v));
}

function appliqueModif(v, mod) {
  const corps = mod.slice(1);
  if (corps === "inline") return estListe(v) ? v.map((x) => valeurAffichee(x)).join(", ") : valeurAffichee(v);
  if (corps.startsWith("date(")) {
    const fmt = corps.slice(5, -1);
    const f = fmt.includes("court") ? dateCourte : dateLongue;
    return estListe(v) ? v.map((x) => f(x)).join(", ") : f(v);
  }
  const m = /^([A-Za-z0-9_]+)$/.exec(corps);
  if (!m) return enTexte(v);
  const champ = m[1];
  if (estListe(v)) return v.map((r) => (r && typeof r === "object" ? r[champ] ?? null : null));
  if (v && typeof v === "object") return v[champ] ?? null;
  return null;
}

export function rendBalises(html, scope) {
  return String(html ?? "").replace(TOKEN_RE, (brut, cle, mods) => {
    if (!(cle in scope)) return brut; // balise inconnue : laissée visible
    let v = scope[cle];
    if (mods) {
      for (const mod of mods.match(/\.(?:inline|date\([^)]*\)|[A-Za-z0-9_]+)/g) || []) {
        v = appliqueModif(v, mod);
      }
    }
    return enTexte(v);
  });
}

export function rendVariables(html, variables) {
  return String(html ?? "").replace(VARIABLE_RE, (brut, nom) => {
    if (!(nom in variables)) return brut; // variable inconnue : laissée visible
    const v = variables[nom];
    if (v === null || v === undefined) return "";
    return VARIABLES_HTML.has(nom) ? String(v) : echap(String(v));
  });
}

// ---- Palette de l'editeur ----

// Les donnees utiles de l'affaire, resolues : le redacteur cherche une
// donnee (nom, date, numero), la palette en montre la valeur, un clic la
// depose dans le texte a la position du curseur. Les valeurs vides ou non
// resolues ne sont pas proposees : la palette ne propose que du reel.
// La palette depose la valeur en texte (pas en HTML) dans la page
// editable : les entites d'echappement de rendBalises (echap) y
// apparaitraient litteralement (un apostrophe devenant &#39;). On
// redecode cote affichage et insertion.
function decodeEntites(s) {
  return String(s ?? "").replace(/&(amp|lt|gt|quot|#39);/g, (e) => (
    { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" }[e]
  ));
}

export function paletteVariables(store, affaireId, trameId, libres = {}) {
  const ctx = contexte(store, affaireId, trameId, libres);
  if (!ctx) return [];
  const v = ctx.variables;
  const valeur = (gabarit) => {
    let s = rendBalises(rendVariables(gabarit, v), ctx.scope);
    s = String(s).replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "").trim();
    if (s.includes("{{") || /\{[A-Za-z_]/.test(s)) return "";
    return s;
  };
  return [
    { label: "Numéro de l'affaire", texte: valeur("{{Affaire}}.Numero") },
    { label: "Nom du poursuivi", texte: v.mec_nom },
    { label: "Civilité du poursuivi", texte: v.mec_formule },
    { label: "Adresse du poursuivi", texte: v.mec_adresse },
    { label: "Désignation du poursuivi", texte: v.poursuivi_e },
    { label: "Date de saisine", texte: v.date_de_saisine },
    { label: "Résumé des faits reprochés", texte: valeur("{{Affaire}}.Resume_faits") },
    { label: "Date du jour", texte: v.date_formatee },
    { label: "Ville", texte: v.ville },
    { label: "Section disciplinaire", texte: valeur("{{Affaire_Section}}.Formule_complete") },
    { label: "Président de la section", texte: v.section_president },
    { label: "Secrétaire", texte: v.secretaire },
    { label: "Rapporteur", texte: v.rapporteur },
    { label: "Rapporteur adjoint", texte: v.rapporteur_adjoint },
    { label: "Membres de la commission", texte: valeur("{commission_membres}") },
    { label: "Autorité des poursuites", texte: v.autorite_poursuites },
    { label: "Appellation (Madame, Monsieur)", texte: v.mec_appel },
    { label: "Destinataire", texte: [v.formule_destinataire, v.destinataire].filter(Boolean).join(" ") },
    { label: "Adresse du destinataire", texte: v.adresse },
    { label: "Emetteur (formule)", texte: v.f_emetteur },
    { label: "Emetteur (nom)", texte: v.nom_emetteur },
    { label: "Date de la séance d'examen", texte: valeur("{{Seance_d_examen_Date}}.date(@long)") },
    { label: "Heure de passage", texte: valeur("{{Affaire_Heure_de_passage}}") },
    { label: "Lieu de la séance", texte: valeur("{{Seance_d_examen}}.Lieu") },
    { label: "Nature de la décision", texte: valeur("{{Decision}}.Nature") },
    { label: "Sanction prononcée", texte: valeur("{{Decision}}.Sanction") },
    { label: "Secrétariat (adresse)", texte: v.sec_rue },
    { label: "Secrétariat (courriel)", texte: v.mail_sd },
    { label: "Établissement", texte: v.structure_nom_complet },
  ].map((x) => ({ ...x, texte: decodeEntites(x.texte) })).filter((x) => x.texte);
}

// Les balises qu'une trame peut porter, proposées par l'éditeur de trames
// (lot 3C-5) : le propriétaire les dépose au curseur comme les données de
// l'éditeur de documents. Chaque balise vit en texte dans la page A4.
export const BALISES_TRAME = [
  { label: "Numéro de l'affaire", balise: "{{Affaire}}.Numero" },
  { label: "Motif de la saisine", balise: "{{Affaire}}.Motif" },
  { label: "Résumé des faits reprochés", balise: "{{Affaire}}.Resume_faits" },
  { label: "Prénom du poursuivi", balise: "{{Affaire}}.Poursuivi.Prenom" },
  { label: "Nom du poursuivi", balise: "{{Affaire}}.Poursuivi.NOM" },
  { label: "Numéro INE du poursuivi", balise: "{{Affaire}}.Poursuivi.INE" },
  { label: "Date de naissance (en toutes lettres)", balise: "{{Affaire_Date_de_naissance}}.date(@long)" },
  { label: "Date de saisine (en toutes lettres)", balise: "{{Affaire_Date_de_saisine}}.date(@long)" },
  { label: "Section disciplinaire (formule complète)", balise: "{{Affaire_Section}}.Formule_complete" },
  { label: "Objet de la trame", balise: "{{Template}}.Objet" },
  { label: "Date de la séance d'examen (en toutes lettres)", balise: "{{Seance_d_examen_Date}}.date(@long)" },
  { label: "Heure de passage", balise: "{{Affaire_Heure_de_passage}}" },
  { label: "Lieu de la séance", balise: "{{Seance_d_examen}}.Lieu" },
  { label: "Nature de la décision", balise: "{{Decision}}.Nature" },
  { label: "Sanction prononcée", balise: "{{Decision}}.Sanction" },
  { label: "Étudiant ou enseignant poursuivi (accordé)", balise: "{poursuivi_e}" },
  { label: "Accord au genre (e)", balise: "{e}" },
  { label: "Nom du poursuivi", balise: "{mec_nom}" },
  { label: "Civilité du poursuivi", balise: "{mec_formule}" },
  { label: "Adresse du poursuivi", balise: "{mec_adresse}" },
  { label: "Ville de l'établissement", balise: "{ville}" },
  { label: "Date du jour (en toutes lettres)", balise: "{date_formatee}" },
  { label: "Nature de la section (usagers...)", balise: "{nature_section}" },
  { label: "Courriel du secrétariat", balise: "{mail_sd}" },
  { label: "Adresse du secrétariat", balise: "{sec_rue}" },
  { label: "Code postal et ville du secrétariat", balise: "{sec_ville}" },
  { label: "Formule d'appel du destinataire", balise: "{formule_destinataire}" },
  { label: "Nom du destinataire", balise: "{destinataire}" },
  { label: "Adresse du destinataire", balise: "{adresse}" },
  { label: "Formule de l'émetteur", balise: "{f_emetteur}" },
  { label: "Nom de l'émetteur", balise: "{nom_emetteur}" },
  { label: "Établissement (nom complet)", balise: "{structure_nom_complet}" },
  { label: "Président de la section", balise: "{section_president}" },
  { label: "Secrétaire de la section", balise: "{secretaire}" },
  { label: "Rapporteur", balise: "{rapporteur}" },
  { label: "Rapporteur adjoint", balise: "{rapporteur_adjoint}" },
  { label: "Rôle du président (accordé)", balise: "{president_role}" },
  { label: "Rôle du rapporteur (accordé)", balise: "{rapporteur_role}" },
  { label: "Formule du rapporteur (accordée)", balise: "{rapporteur_formule}" },
  { label: "Pronom du rapporteur (accordé)", balise: "{rapporteur_pronom}" },
  { label: "Accord du rapporteur (e)", balise: "{rapporteur_e}" },
  { label: "Formule du secrétaire (accordée)", balise: "{secretaire_formule}" },
  { label: "Membres de la commission (liste)", balise: "{commission_membres}" },
  { label: "Autorité ayant engagé les poursuites", balise: "{autorite_poursuites}" },
  { label: "Appellation du poursuivi (Madame, Monsieur)", balise: "{mec_appel}" },
  { label: "Visa code rural (paragraphe tout fait)", balise: "{visa_code_rural}" },
  { label: "Compléments libres (rempli à la génération)", balise: "{Champ_libre}" },
  { label: "Date libre (remplie à la génération)", balise: "{Date_libre}" },
  { label: "Date butoir d'instruction (remplie à la génération)", balise: "{Date_butoir_instruction}" },
];

// ---- Le contexte d'une génération ----

function secreteDeSection(store, section) {
  const ids = Array.isArray(section.fields.Secretaires) ? section.fields.Secretaires.filter((v) => typeof v === "number") : [];
  return store.parId("Secretaires", ids[0]) || null;
}

function genreFeminin(p) {
  const g = p && p.fields ? String(p.fields.Genre || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") : "";
  const c = p && p.fields ? String(p.fields.Civilite || "").trim().toLowerCase() : "";
  return ["f", "feminin", "femme"].includes(g) || ["mme", "madame"].includes(c);
}

// Le genre du dirigeant : la civilité de la fiche Établissement (Mme / M.),
// à défaut celui que la qualité elle-même laisse lire (directrice générale...).
function dirigeantFeminin(etab) {
  const c = String((etab && etab.Civilite_dirigeant) || "").trim().toLowerCase();
  if (c === "mme" || c === "madame") return true;
  if (c === "m" || c === "m." || c === "monsieur") return false;
  const q = String((etab && etab.Qualite_dirigeant) || "").trim();
  const dernier = q.split(/\s+/).filter(Boolean).pop() || "";
  return /e$/.test(dernier) && !/(eur|if|at|et)$/i.test(dernier);
}

function premiereMinuscule(s) {
  const t = String(s ?? "").trim();
  return t ? t.charAt(0).toLowerCase() + t.slice(1) : "";
}

// Formules du dirigeant accordées au genre : l'émetteur signe
// « La directrice générale », le courrier lui est adressé
// « Madame la directrice générale ».
function formuleDirigeantEmetteur(etab) {
  const q = String((etab && etab.Qualite_dirigeant) || "").trim();
  if (!q) return "Le dirigeant";
  return (dirigeantFeminin(etab) ? "La " : "Le ") + premiereMinuscule(q);
}

function appellationDirigeant(etab) {
  const q = String((etab && etab.Qualite_dirigeant) || "").trim();
  if (!q) return "";
  return (dirigeantFeminin(etab) ? "Madame la " : "Monsieur le ") + premiereMinuscule(q);
}

function auteurDocument(store, section, trame, ctx) {
  // Signataire effectif : le président, ou son vice-président quand il
  // est empêché — durablement (colonne VP de la section) ou pour ce
  // document seul (case de l'espace de rédaction, ctx.vp).
  const vice = store.parId("Membres", section.fields.Vice_president);
  const empeche = !!section.fields.VP || !!(ctx && ctx.vp);
  const presidentBrut = store.parId("Membres", section.fields.President);
  const president = empeche && vice ? vice : presidentBrut;
  const formulePresidence = (suffixe) => {
    if (empeche && vice) return (genreFeminin(vice) ? "La vice-présidente " : "Le vice-président ") + suffixe;
    return (genreFeminin(presidentBrut) ? "La présidente " : "Le président ") + suffixe;
  };
  const secretaire = secreteDeSection(store, section);
  const etab = (store.etablissement() || { fields: {} }).fields;
  const a = trame.fields.Auteur || "";
  if (a === "Secrétaire") {
    return {
      nom: secretaire ? ((secretaire.fields.Prenom || "") + " " + (secretaire.fields.NOM || "")).trim() : "",
      formule: (genreFeminin(secretaire) ? "La secrétaire" : "Le secrétaire") + " de la section disciplinaire",
    };
  }
  if (a === "Rapporteur" || a === "Commission d'instruction") {
    const r = ctx.rapporteur;
    return { nom: r ? nomComplet(r.fields) : "", formule: (r && genreFeminin(r)) ? "La rapporteuse" : "Le rapporteur" };
  }
  if (a === "Autorité ayant engagé les poursuites" || a === "Chef d'établissement") {
    return { nom: etab.Dirigeant || "", formule: formuleDirigeantEmetteur(etab) };
  }
  if (a === "Président de la commission de discipline" || a === "Formation de jugement") {
    return { nom: president ? nomComplet(president.fields) : "", formule: formulePresidence("de la formation de jugement") };
  }
  return { nom: president ? nomComplet(president.fields) : "", formule: formulePresidence("de la section disciplinaire") };
}

function destinataireDocument(store, section, affaire, trame, etab, libres) {
  const d = trame.fields.Destinataire || "";
  const p = store.personne(affaire.fields.Poursuivi);
  const president = store.parId("Membres", section.fields.President);
  if (d === "Victime" || d === "Témoin") {
    // La victime ou le témoin vit dans Affaire_Personnes (liens personne
    // par qualité), pas sur la fiche de l'affaire : la lettre le retrouve
    // par sa qualité ; le plus récent l'emporte si plusieurs existent.
    const liens = (store.table("Affaire_Personnes") || [])
      .filter((x) => x.fields.Affaire === affaire.id && x.fields.Qualite === d && x.fields.Personne);
    const v = liens.length ? store.personne(liens[liens.length - 1].fields.Personne) : null;
    return v ? {
      formule: civiliteLongue(v.fields.Civilite),
      nom: ((v.fields.Prenom || "") + " " + (v.fields.NOM || "")).trim(),
      adresse: [v.fields.Adresse, v.fields.Code_postal, v.fields.Ville].filter(Boolean).join(", "),
    } : { formule: "", nom: "", adresse: "" };
  }
  if (d === "Destinataire libre") {
    // Le nom est saisi à la génération (champ libre L_Destinataire) :
    // justificatif d'absence, courrier sans destinataire type...
    return { formule: "", nom: (libres && libres.L_Destinataire) || "", adresse: "" };
  }
  if (d === "Mis en cause" && p) {
    return { formule: civiliteLongue(p.fields.Civilite), nom: ((p.fields.Prenom || "") + " " + (p.fields.NOM || "")).trim(),
      adresse: [p.fields.Adresse, p.fields.Code_postal, p.fields.Ville].filter(Boolean).join(", ") };
  }
  if ((d === "Autorité ayant engagé les poursuites" || d === "Chef d'établissement")) {
    return { formule: appellationDirigeant(etab), nom: etab.Dirigeant || "",
      adresse: [etab.Adresse, etab.Code_postal, etab.Ville].filter(Boolean).join(", ") };
  }
  if (d === "Autorité de tutelle") {
    // La tutelle : le destinataire dont la qualité désigne le ministre (table
    // Destinataires maintenue par le secrétariat), pas le premier enregistrement
    // venu ; la formule de politesse y est maintenue (« Madame la ministre »),
    // la qualité sert de repli.
    const liste = store.table("Destinataires") || [];
    const t = liste.find((x) => /ministre/i.test(String(x.fields.Qualite || ""))) || liste[0];
    return t ? { formule: t.fields.Formule_de_politesse || t.fields.Qualite || "", nom: t.fields.Nom_complet || "", adresse: t.fields.Adresse || "" }
      : { formule: "", nom: "", adresse: "" };
  }
  if (d === "Président de la section disciplinaire" && president) {
    // Appellation complète du président, accordée au genre ; le nom ne porte
    // plus la civilité courte accolée, la formule l'annonce déjà.
    return {
      formule: genreFeminin(president) ? "Madame la présidente" : "Monsieur le président",
      nom: ((president.fields.Prenom || "") + " " + (president.fields.NOM || "")).trim(),
      adresse: section.fields.Adresse_secreteriat || "",
    };
  }
  return { formule: "", nom: "", adresse: "" };
}

// Champs libres proposés à la génération (saisie unique : ils ne sont
// demandés qu'au moment d'écrire le document, jamais avant).
export const CHAMPS_LIBRES = {
  Champ_libre: { label: "Compléments / considérants libres", type: "texte" },
  Date_libre: { label: "Date à écrire dans le document", type: "date" },
  Date_butoir_instruction: { label: "Date butoir d'instruction", type: "date" },
  // Personne désignée au moment d'écrire le document (remplaçant d'un
  // membre, personne dont le justificatif atteste la présence...) : les
  // trames la notent {{L_Destinataire}} ou la destinent « libre ».
  L_Destinataire: { label: "Personne désignée (remplaçant, destinataire libre)", type: "texte" },
};

export function contexte(store, affaireId, trameId, libres = {}, opts = {}) {
  const affaire = store.affaire(affaireId);
  const trame = store.parId("Trames", trameId);
  if (!affaire || !trame) return null;
  const section = store.parId("Sections", affaire.fields.Section);
  const etab = (store.etablissement() || { fields: {} }).fields;
  const poursuivi = store.personne(affaire.fields.Poursuivi);

  // Séance d'examen : celle de l'acte « Séance » le plus récent de l'affaire.
  const actesSeance = store.actes(affaireId).filter((a) => a.fields.Type === "Séance" && a.fields.Seance);
  // Dernière séance enregistrée (lecture chronologique) : la convocation
  // suit la séance à venir, le renvoi ou le justificatif la séance tenue ;
  // après une reprise en voie ordinaire, la première séance resterait
  // celle, passée, de l'ancienne phase.
  const seance = actesSeance.length ? store.seance(actesSeance[actesSeance.length - 1].fields.Seance) : null;
  const participationsAffaire = store.table("Participations").filter((p) => p.fields.Affaire === affaireId);
  const rapporteurP = participationsAffaire.find((p) => p.fields.Role === "Rapporteur");
  const rapporteur = rapporteurP ? store.parId("Membres", rapporteurP.fields.Membre) : null;
  const rapporteurAdjointP = participationsAffaire.find((p) => p.fields.Role === "Rapporteur adjoint");
  const rapporteurAdjoint = rapporteurAdjointP ? store.parId("Membres", rapporteurAdjointP.fields.Membre) : null;
  // Composition de la commission : les participations de l'affaire, une seule
  // fois par membre, le président d'abord puis le rapporteur et son adjoint.
  const poidsRole = (role) => {
    const i = ["Président", "Rapporteur", "Rapporteur adjoint"].indexOf(String(role || ""));
    return i < 0 ? 99 : i;
  };
  const vusMembres = new Set();
  const commission = participationsAffaire
    .filter((p) => p.fields.Membre && !vusMembres.has(p.fields.Membre) && vusMembres.add(p.fields.Membre))
    .sort((a, b) => poidsRole(a.fields.Role) - poidsRole(b.fields.Role));

  const decisions = store.decisions(affaireId).slice().sort((a, b) =>
    String(b.fields.Date_prononcement || b.fields.Date_seance || "").localeCompare(String(a.fields.Date_prononcement || a.fields.Date_seance || "")));
  const decision = decisions[0] || null;
  // Dernière saisine : une reprise en voie ordinaire ouvre une nouvelle
  // saisine, les visas qui datent la poursuite suivent la phase en cours.
  const acteSaisine = store.actes(affaireId).filter((a) => a.fields.Type === "Saisine").pop();
  const secretaire = secreteDeSection(store, section);

  const auteur = auteurDocument(store, section, trame, { rapporteur, vp: !!opts.vp });
  const destinataire = destinataireDocument(store, section, affaire, trame, etab, libres);
  const feminin = genreFeminin(poursuivi);
  const agri = /agri/i.test(String(etab.Tutelle || ""));
  const dSaisine = acteSaisine ? acteSaisine.fields.Date : null;

  const scope = {
    Affaire: expand(store, "Affaires", affaire),
    Template: expand(store, "Trames", trame),
    Affaire_Section: expand(store, "Sections", section),
    Secretaire: secretaire ? expand(store, "Secretaires", secretaire) : null,
    Decision: decision ? expand(store, "Decisions", decision) : null,
    Seance_d_examen: seance ? expand(store, "Seances", seance) : null,
    Seance_d_examen_Date: seance ? seance.fields.Date : null,
    Affaire_Date_de_saisine: dSaisine,
    Affaire_Date_de_naissance: poursuivi ? poursuivi.fields.Date_naissance : null,
    Affaire_Heure_de_passage: seance ? seance.fields.Heure : null,
    L_Destinataire: libres.L_Destinataire || null,
    Champ_libre: libres.Champ_libre || null,
    Date_libre: libres.Date_libre || null,
    Date_butoir_instruction: libres.Date_butoir_instruction || null,
  };

  // L'adresse du secrétariat arrive souvent complète (rue + code postal +
  // ville) : la feuille de style imprime {sec_rue} puis {sec_ville}, et la
  // lettre se date de la ville du secrétariat, pas du siège de
  // l'établissement (Paris) quand la section siège ailleurs (Rennes).
  const adrSec = String(section.fields.Adresse_secreteriat || "").trim();
  let secRue = adrSec || etab.Adresse || "";
  let secVille = [etab.Code_postal, etab.Ville].filter(Boolean).join(" ");
  let ville = etab.Ville || "";
  const mSec = adrSec.match(/^(.*?)[,\s]*(\d{4,5}\s+\S.*)$/);
  if (mSec) {
    secRue = mSec[1].replace(/[,\s]+$/, "");
    secVille = mSec[2];
    ville = (mSec[2].match(/^\d{4,5}\s+(.+)$/) || [])[1] || ville;
  }

  const variables = {
    ville,
    date_formatee: dateLongue(new Date().toISOString().slice(0, 10)),
    nature_section: String(section.fields.Type || "").toUpperCase(),
    mail_sd: section.fields.Email || "",
    sec_rue: secRue,
    sec_ville: secVille,
    // Personne désignée à la génération (remplaçant, destinataire libre).
    L_Destinataire: libres.L_Destinataire || "",
    formule_destinataire: destinataire.formule,
    destinataire: destinataire.nom,
    adresse: destinataire.adresse,
    mec_nom: poursuivi ? ((poursuivi.fields.Prenom || "") + " " + (poursuivi.fields.NOM || "")).trim() : "",
    mec_formule: poursuivi ? civiliteLongue(poursuivi.fields.Civilite) : "",
    mec_adresse: poursuivi ? [poursuivi.fields.Adresse, poursuivi.fields.Code_postal, poursuivi.fields.Ville].filter(Boolean).join(", ") : "",
    section_president: nomComplet((store.parId("Membres", section.fields.President) || { fields: {} }).fields),
    commission_president: nomComplet((store.parId("Membres", section.fields.President) || { fields: {} }).fields),
    // Rôles accordés au genre (Civilité / Genre de la personne concernée) :
    // le libellé sous un nom dans une liste, la formule qui signe, l'accord
    // d'un participe passé et le pronom sujet d'une phrase de rapport.
    president_role: genreFeminin(store.parId("Membres", section.fields.President)) ? "Présidente" : "Président",
    rapporteur_role: (rapporteur && genreFeminin(rapporteur)) ? "Rapporteuse" : "Rapporteur",
    rapporteur_formule: (rapporteur && genreFeminin(rapporteur)) ? "La rapporteuse" : "Le rapporteur",
    rapporteur_pronom: (rapporteur && genreFeminin(rapporteur)) ? "Elle" : "Il",
    rapporteur_e: (rapporteur && genreFeminin(rapporteur)) ? "e" : "",
    secretaire_formule: genreFeminin(secretaire) ? "La secrétaire" : "Le secrétaire",
    rapporteur: rapporteur ? nomComplet(rapporteur.fields) : "",
    rapporteur_adjoint: rapporteurAdjoint ? nomComplet(rapporteurAdjoint.fields) : "",
    commission_membres: commission
      .map((p) => nomComplet((store.parId("Membres", p.fields.Membre) || { fields: {} }).fields))
      .filter(Boolean).join("<br>"),
    // « la directrice générale Anne-Lucie WACK » : article accordé au genre,
    // qualité en minuscule, puis le nom.
    autorite_poursuites: etab.Qualite_dirigeant
      ? [(dirigeantFeminin(etab) ? "la " : "le ") + premiereMinuscule(etab.Qualite_dirigeant), etab.Dirigeant].filter(Boolean).join(" ")
      : String(etab.Dirigeant || ""),
    mec_appel: feminin ? "Madame" : "Monsieur",
    secretaire: secretaire ? ((secretaire.fields.Prenom || "") + " " + (secretaire.fields.NOM || "")).trim() : "",
    numero: affaire.fields.Numero || "",
    acte_type: trame.fields.Objet || trame.fields.Nom || "",
    f_ouverture: auteur.formule,
    date_de_saisine: dateLongue(dSaisine),
    visa_code_rural: agri
      ? '<p style="text-align: justify;"><strong>Vu</strong> le code rural et de la pêche maritime ;</p>'
      : "",
    f_emetteur: auteur.formule,
    nom_emetteur: auteur.nom,
    emetteur: auteur.nom,
    emetteur_formule: auteur.formule,
    structure_nom_complet: etab.Denomination || "",
    // Accord au genre (P4) : {e} accorde un mot, {poursuivi_e} une phrase.
    e: feminin ? "e" : "",
    // Champs libres (les trames v1 les notent à accolades simples).
    Champ_libre: libres.Champ_libre || "",
    Date_libre: libres.Date_libre || "",
    Date_butoir_instruction: libres.Date_butoir_instruction || "",
    poursuivi_e: poursuivi
      ? (poursuivi.fields.Type === "Personnel"
        ? (feminin ? "l'enseignante-chercheure poursuivie" : "l'enseignant-chercheur poursuivi")
        : (feminin ? "l'étudiante poursuivie" : "l'étudiant poursuivi"))
      : "",
  };

  return { scope, variables, affaire, trame };
}

// ---- Rendu d'un document ----

const FEUILLE_VIERGE = [
  '<p style="text-align:center;margin:0 0 4px;font-size:14pt;"><strong>SECTION DISCIPLINAIRE</strong></p>',
  '<p style="text-align:right;margin:0 0 20px;"><em>{ville}, le {date_formatee}</em></p>',
  "{{Corps}}",
  '<p style="text-align: right; margin: 40px 0 0;"><strong>{f_emetteur},</strong></p>',
  '<p style="text-align: right; margin: 30px 0 0;"><strong>{nom_emetteur}</strong></p>',
].join("\n");

export const CSS_DOCUMENT = [
  'body { font-family: "Segoe UI", system-ui, Arial, sans-serif; color: #161616; max-width: 21cm; margin: 0 auto; padding: 28px 22px; font-size: 11.5pt; line-height: 1.5; background: #fff; }',
  "p { margin: 0 0 10px; }",
  "table { border-collapse: collapse; } td, th { border: 1px solid #929292; padding: 4px 8px; }",
  "p:empty::before { content: \"\\00a0\"; }",
  "p, li { orphans: 2; widows: 2; }",
  "h1, h2, h3 { break-after: avoid; }",
  "table { break-inside: avoid; }",
  ".signature, .signature-container, .signature-block { break-inside: avoid; }",
  ".print-footer { margin-top: 24px; font-size: 9.5pt; color: #666; }",
  "@media print { .print-footer { position: fixed; bottom: 0; left: 0; right: 0; padding: 0 1cm; } }",
  "@media print { body { max-width: none; padding: 0; } }",
].join("\n");

// corpsSurcharge : corps du document retouché à la main dans l'éditeur avant
// figage du brouillon ; il remplace alors le rendu de la trame.
export function rendDocument(store, affaireId, trameId, libres = {}, corpsSurcharge = null, opts = {}) {
  const ctx = contexte(store, affaireId, trameId, libres, opts);
  if (!ctx) return null;
  const format = store.parId("Formats", ctx.trame.fields.Format);
  const feuille = (format && format.fields.Feuille_de_style && format.fields.Feuille_de_style.includes("{{Corps}}"))
    ? format.fields.Feuille_de_style : FEUILLE_VIERGE;

  // L'ordre v1 : les variables du corps, puis ses balises ; la feuille ne
  // reçoit que ses variables, {{Corps}} survivant jusqu'ici.
  const corps = (corpsSurcharge !== null && corpsSurcharge !== undefined && corpsSurcharge !== "")
    ? corpsSurcharge
    : rendBalises(rendVariables(ctx.trame.fields.Template_contenu || "", ctx.variables), ctx.scope);
  const habillee = rendVariables(feuille, ctx.variables);
  // split/join plutôt que replace : le corps peut contenir des « $ ».
  const html = habillee.split("{{Corps}}").join(corps);

  const complet = habille(html, ctx.affaire.fields.Numero || "Document");
  return { html: complet, corps, affaire: ctx.affaire, trame: ctx.trame };
}

// Habillage autonome : un fragment de page devient un document HTML
// complet, ouvrable tel quel (export Word, enregistrement, impression).
export function habille(bodyHtml, titre) {
  return "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>" +
    echap(titre || "Document") + "</title><style>" + CSS_DOCUMENT + "</style></head><body>" +
    bodyHtml + "</body></html>";
}

// Corps de page d'un rendu complet : le fragment entre <body> et </body>,
// tel que l'éditeur l'affiche sur la feuille.
export function corpsDe(html) {
  const source = String(html || "");
  const debut = source.indexOf("<body>");
  const fin = source.lastIndexOf("</body>");
  return debut >= 0 && fin > debut ? source.slice(debut + 6, fin) : source;
}

// Balises libres encore présentes dans un rendu : ce qu'il reste à saisir.
// Les trames v1 les notent indifféremment {Champ_libre} ou {{Champ_libre}}.
export function balisesLibres(html) {
  const restants = new Set();
  for (const cle of Object.keys(CHAMPS_LIBRES)) {
    if (html.includes("{{" + cle + "}}") || html.includes("{" + cle + "}")) restants.add(cle);
  }
  return [...restants];
}

// Export Word : le HTML est ouvert tel quel par Word et LibreOffice.
// Le troisième argument (facultatif) est un téléchargement BRUT — sauvegarde
// JSON, table CSV, classeur Excel — : le nom porte déjà son extension, le
// type MIME fait foi et aucun habillage Word ne lui est ajouté. Sans lui,
// le contenu est un document HTML et le fichier porte l'extension .doc.
// Word, a l'ouverture d'un HTML, ignore frequemment la CSS du bloc
// <style> : les marges entre paragraphes ne passent pas et tout se
// colle. Elles sont donc gravees en style inline sur chaque <p> du
// fichier .doc (10 px = 7,5 pt, la meme valeur que CSS_DOCUMENT).
// Les <p> qui portent deja une marge ou un interligne (en-tetes de
// feuille, signature) gardent la leur : seuls les corps nus sont
// complementes. Les exports bruts (CSV, JSON, xlsx) ne passent pas ici.
const MARGES_WORD = "margin-top:0cm;margin-bottom:7.5pt;margin-left:0cm;margin-right:0cm;line-height:1.5";
function margesInlineWord(html) {
  return String(html).replace(/<p(\s[^>]*)?>/g, (tout, attrs) => {
    attrs = String(attrs || "");
    const m = attrs.match(/style\s*=\s*("([^"]*)"|'([^']*)')/);
    if (!m) return "<p" + (attrs ? " " + attrs : "") + ' style="' + MARGES_WORD + '">';
    const valeurs = m[2] !== undefined ? m[2] : m[3];
    if (/margin|line-height/.test(valeurs)) return tout;
    const avant = attrs.slice(0, m.index).trim();
    const apres = attrs.slice(m.index + m[0].length).trim();
    return "<p" + (avant ? " " + avant : "") + ' style="' + MARGES_WORD + ";" + valeurs + '"' + (apres ? " " + apres : "") + ">";
  });
}
export function telecharge(nomFichier, html, mime) {
  const nom = String(nomFichier).replace(/[\\/:*?"<>|]/g, "-");
  const blob = mime
    ? (html instanceof Blob ? html : new Blob([html], { type: mime }))
    : new Blob(["\ufeff", margesInlineWord(String(html)).replace("<!DOCTYPE html><html><head>",
      '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8">')],
      { type: "application/msword" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = mime ? nom : nom + ".doc";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
