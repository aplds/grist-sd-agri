// Bootstrap v3 (phase 1) : crée sur un document Grist vierge (ou déjà
// amorcé) les 16 tables du modèle, leurs colonnes, formules et données de
// départ. C'est le moteur derrière « Initialiser l'établissement ».
//
// Connaissances du spike P0 (journal, 16/12/2026) :
//  - le token du widget se passe en paramètre ?auth=, pas en Bearer ;
//  - la formule va DANS fields d'une colonne : {columns:[{id, fields:{...}}]} ;
//  - Grist renomme automatiquement en cas de conflit d'id : le bootstrap
//    vérifie donc l'état existant (GET /tables) et ne crée que le manquant —
//    il est idempotent et reprend un document déjà initialisé.
//
// L'argument api est un transport { get, post, patch, del } : widget (token)
// en production, clé API en test. Le module ne dépend de rien d'autre.

import { TABLES, passes } from "./schema.js";
import { seedCatalogues } from "./seed-catalogues.js";
import { seedFormats, seedTrames } from "./seed-trames.js";
import { seedEtapes, seedDocumentsActes } from "./seed-procedure.js";

// Données de départ, en ordre de dépendance (Formats avant Trames).
// Etapes et Documents_actes (phase 2) : la machine à états et l'inventaire
// des courriers attendus sont des données, pas du code.
export const SEEDS = [
  { table: "Etablissement", rows: [{}], key: null },
  { table: "Formats", rows: seedFormats(), key: "Nom" },
  { table: "Catalogues", rows: seedCatalogues(), key: "Libelle" },
  { table: "Trames", rows: seedTrames(), key: "Nom" },
  { table: "Etapes", rows: seedEtapes(), key: null },
  { table: "Documents_actes", rows: seedDocumentsActes(), key: null },
  // Assistant IA : une ligne de configuration, masquée dans l'interface
  // Grist (préfixe GristHidden_), Albert par défaut, inactif tant que
  // la clé n'est pas renseignée.
  { table: "GristHidden_IA", rows: [{ Url: "https://albert.api.etalab.gouv.fr/v1", Actif: false }], key: null },
  // Réglages internes du document : durées de mandat des membres, par
  // catégorie (R. 812-24-20 : les mandats expirent aux dates des
  // catégories au conseil d'administration ; chaque établissement règle
  // les siennes). Le widget précalcule la fin de mandat avec. La ligne
  // « qui_suis_je » est le miroir d'identité : le widget y pose un ping,
  // la formule déclenchée de la colonne Utilisateur (paramètre « user »)
  // révèle le compte courant.
  { table: "Parametres", rows: [
    { Cle: "duree_mandat_personnel", Valeur: "3" },
    { Cle: "duree_mandat_usager", Valeur: "2" },
    { Cle: "qui_suis_je", Valeur: "" },
    // Courriels types : l'adresse du secrétariat qui signe (facultative,
    // sans elle les courriels partent depuis la messagerie du secrétaire).
    { Cle: "adresse_secretariat", Valeur: "" },
  ], key: "Cle" },
  // Courriels types du secrétariat : un par geste qui se notifie, plus le
  // générique qui s'applique quand aucun courriel ne correspond au
  // document. Les variables ({numero}, {document}, {lien}, {expiration},
  // {date}, {signature}) se résolvent au geste « Notifier » de la fiche ;
  // tout reste éditable dans Paramètres.
  { table: "Courriels", rows: [
    { Cle: "decision", Nom: "Notification d'une décision définitive",
      Objet: "Dossier {numero} : notification de la décision",
      Corps: "Bonjour,\n\nLa section disciplinaire a rendu sa décision dans le dossier n° {numero}.\n\nLe dossier en ligne, où la décision est disponible, est consultable à cette adresse, valable jusqu'au {expiration} :\n{lien}\n\nLa décision peut être déférée à la juridiction administrative dans les deux mois de sa notification (article R. 421-1 du code de justice administrative).\n\nBien cordialement,\n{signature}" },
    { Cle: "piece", Nom: "Notification d'une pièce mise en ligne",
      Objet: "Dossier {numero} : un nouveau document est disponible",
      Corps: "Bonjour,\n\nUn nouveau document vient d'être ajouté au dossier disciplinaire n° {numero} : {document}.\n\nLe dossier en ligne est consultable à cette adresse, valable jusqu'au {expiration} :\n{lien}\n\nBien cordialement,\n{signature}" },
    { Cle: "seance", Nom: "Convocation à la séance d'examen",
      Objet: "Dossier {numero} : convocation à la séance du {date}",
      Corps: "Bonjour,\n\nVous êtes convoqué(e) à la séance d'examen du dossier disciplinaire n° {numero}, qui se tiendra le {date}.\n\nLe dossier en ligne est consultable à cette adresse, valable jusqu'au {expiration} :\n{lien}\n\nBien cordialement,\n{signature}" },
    { Cle: "generique", Nom: "Un nouveau document est disponible (générique)",
      Objet: "Dossier {numero} : un nouveau document est disponible",
      Corps: "Bonjour,\n\nUn nouveau document est disponible dans le dossier disciplinaire n° {numero} : {document}.\n\nLe dossier en ligne est consultable à cette adresse, valable jusqu'au {expiration} :\n{lien}\n\nBien cordialement,\n{signature}" },
  ], key: "Cle" },
  // Suivi des personnes concernées : paramètres publics de la vue de
  // suivi. Le secrétariat les adapte (contact, courriel, numéro de la page
  // publique « page_suivi », nécessaire pour composer les liens
  // personnels) ; la vue publique les lit tels quels, sans jamais toucher
  // aux tables privées.
  { table: "Pub_Parametres", rows: [
    { Cle: "contact", Valeur: "Secrétariat de la section disciplinaire" },
    { Cle: "courriel", Valeur: "" },
    { Cle: "mention_synthese", Valeur: "Cette synthèse ne remplace pas les courriers officiels : seules les notifications écrites font foi." },
    { Cle: "aide", Valeur: "Cet espace présente l'avancement de la procédure disciplinaire vous concernant. Il est en lecture seule : pour toute question ou modification de vos coordonnées, contactez le secrétariat." },
    { Cle: "page_suivi", Valeur: "" },
    // Module vote : numéro de la page Grist qui porte le widget du scrutin
    // (public/vote.html), pour composer les liens de vote des membres.
    { Cle: "page_vote", Valeur: "" },
    // Accusés de lecture : la trace (ouverture, téléchargement) part par
    // le share publié sur la table Accuses — « 0 » éteint la trace,
    // l'absence de clé la laisse silencieuse sans erreur.
    { Cle: "accuses_lecture", Valeur: "1" },
    { Cle: "accuses_partage", Valeur: "" },
  ], key: "Cle" },
];

export async function bootstrapDoc(api, log = () => {}) {
  const report = { createdTables: [], addedColumns: [], updatedFormulas: [], seeded: {}, addedRows: [], rescaledEtapes: 0, errors: [] };
  const { structure, references, formules } = passes();

  // 1. État existant.
  const existing = new Set((await api.get("/tables")).tables.map((t) => t.id));

  // 2. Tables manquantes, créées avec leurs colonnes simples (ni références
  //    — leur cible doit exister — ni formules, évaluées paresseusement).
  const toCreate = TABLES.filter((t) => !existing.has(t.id));
  // Une table sans aucune colonne simple (ex. Attributions : deux références
  // seulement) ne peut pas être créée vide : l'API POST /tables exige au
  // moins une colonne. On la crée avec une colonne éphémère, supprimée dès
  // que la table existe (les références sont posées à la passe suivante).
  const colonnesSimples = (t) =>
    t.columns
      .filter((c) => !c.fields.isFormula && !String(c.fields.type || "").startsWith("Reference"))
      .map((c) => ({ id: c.id, fields: c.fields }));
  const ephemerres = toCreate.filter((t) => !colonnesSimples(t).length);
  if (toCreate.length) {
    await api.post("/tables", {
      tables: toCreate.map((t) => {
        const cols = colonnesSimples(t);
        return { id: t.id, columns: cols.length ? cols : [{ id: "tmp_bootstrap", fields: { type: "Any" } }] };
      }),
    });
    for (const t of ephemerres) await api.del("/tables/" + t.id + "/columns/tmp_bootstrap");
    report.createdTables = toCreate.map((t) => t.id);
    log("tables créées : " + report.createdTables.join(", "));
  }

  // 3. Colonnes manquantes, en trois passes (structure, références, formules) :
  //    chaque passe ne crée que ce qui manque — reprise sur document partiel.
  for (const bucket of [
    { name: "structure", cols: structure },
    { name: "références", cols: references },
    { name: "formules", cols: formules },
  ]) {
    const byTable = new Map();
    for (const { table, column } of bucket.cols) {
      if (!byTable.has(table)) byTable.set(table, []);
      byTable.get(table).push({ id: column.id, fields: column.fields });
    }
    for (const [table, columns] of byTable) {
      const have = new Set((await api.get("/tables/" + table + "/columns")).columns.map((c) => c.id));
      const missing = columns.filter((c) => !have.has(c.id));
      if (!missing.length) continue;
      await api.post("/tables/" + table + "/columns", { columns: missing });
      report.addedColumns.push(...missing.map((c) => table + "." + c.id));
    }
    log("pass " + bucket.name + " : +" + report.addedColumns.length + " colonnes (cumul)");
  }

  // 3bis. Formules périmées : un document amorcé par une version antérieure
  //       du schéma garde ses anciennes formules (le bootstrap ne crée que
  //       le manquant). Chaque colonne formule est comparée au schéma et
  //       seule celle qui diffère est réécrite — les formules sont du code,
  //       jamais des données : les lignes existantes ne sont pas touchées,
  //       elles se recalculent comme à chaque écriture.
  const normalise = (s) => String(s || "").replace(/\r/g, "").split("\n")
    .map((l) => l.replace(/[ \t]+$/, "")).join("\n").trim();
  const formulesParTable = new Map();
  for (const { table, column } of formules) {
    if (!formulesParTable.has(table)) formulesParTable.set(table, []);
    formulesParTable.get(table).push(column);
  }
  for (const [table, columns] of formulesParTable) {
    let docCols;
    try { docCols = (await api.get("/tables/" + table + "/columns")).columns; }
    catch { continue; }
    for (const column of columns) {
      const docCol = docCols.find((c) => c.id === column.id);
      if (!docCol) continue; // colonne manquante : créée ci-dessus, ou erreur déjà signalée
      if (normalise(docCol.fields && docCol.fields.formula) === normalise(column.fields.formula)) continue;
      const action = ["ModifyColumn", table, column.id, { formula: column.fields.formula }];
      try {
        if (typeof api.applique === "function") await api.applique([action]);
        else await api.post("/apply", [action]);
        report.updatedFormulas.push(table + "." + column.id);
      } catch (e) {
        report.errors.push("formule non mise à jour : " + table + "." + column.id +
          " (" + String((e && e.message) || e).slice(0, 120) + ")");
      }
    }
  }
  if (report.updatedFormulas.length) log("formules mises à jour : " + report.updatedFormulas.join(", "));

  // 3ter. Listes de choix périmées : comme les formules, les listes
  //       (choices des colonnes Choice) ne sont écrites qu'à la création.
  //       Un document amorcé avant une évolution garde donc ses anciens
  //       états et types d'actes : chaque liste du schéma est comparée,
  //       la colonne du document est alignée si elle diffère.
  for (const t of TABLES) {
    let docCols;
    try { docCols = (await api.get("/tables/" + t.id + "/columns")).columns; }
    catch { continue; }
    for (const col of t.columns) {
      let veut;
      try { veut = JSON.parse(col.fields.widgetOptions || "{}").choices; } catch { continue; }
      if (!veut) continue;
      const docCol = docCols.find((c) => c.id === col.id);
      if (!docCol) continue;
      let actuel = {};
      try { actuel = JSON.parse((docCol.fields && docCol.fields.widgetOptions) || "{}"); } catch { /* illisible : on réécrit */ }
      if (JSON.stringify(actuel.choices) === JSON.stringify(veut)) continue;
      const action = ["ModifyColumn", t.id, col.id, { widgetOptions: JSON.stringify({ ...actuel, choices: veut }) }];
      try {
        if (typeof api.applique === "function") await api.applique([action]);
        else await api.post("/apply", [action]);
        report.updatedFormulas.push(t.id + "." + col.id + " (liste)");
      } catch (e) {
        report.errors.push("liste non mise à jour : " + t.id + "." + col.id +
          " (" + String((e && e.message) || e).slice(0, 120) + ")");
      }
    }
  }

  // 4. Données de départ. Idempotent : une table déjà remplie est ignorée
  //    (reprise sur document initialisé).
  const index = {}; // table -> Map(valeur de la clé -> rowId)
  for (const seed of SEEDS) {
    const existingRecords = (await api.get("/tables/" + seed.table + "/records")).records;
    if (existingRecords.length) {
      report.seeded[seed.table] = "déjà rempli (" + existingRecords.length + "), ignoré";
      index[seed.table] = buildIndex(seed, existingRecords);
      continue;
    }
    const created = [];
    for (let i = 0; i < seed.rows.length; i += 10) {
      const chunk = seed.rows.slice(i, i + 10).map((row) => ({ fields: resolveRefs(row, index) }));
      const res = await api.post("/tables/" + seed.table + "/records", { records: chunk });
      for (const rec of res.records || []) created.push(rec);
    }
    // La réponse de création ne contient que les ids : on relit pour indexer.
    const fresh = (await api.get("/tables/" + seed.table + "/records")).records;
    index[seed.table] = buildIndex(seed, fresh);
    report.seeded[seed.table] = created.length + " lignes";
    log("seed " + seed.table + " : " + created.length);
  }

  // 5. Étapes et paramètres : données de configuration qui évoluent
  //    avec l'outil, mais que la passe 4 ignore sur un document déjà
  //    rempli. Les ordres de l'ancienne échelle (1, 2, 3...) sont recalés
  //    de dix en dix (10, 20, 30...) ; puis les étapes et paramètres
  //    manquants sont ajoutés. Aucune ligne existante n'est modifiée
  //    au-delà de l'ordre et de la clé, aucune affaire n'est touchée.
  try {
    const etapesDoc = (await api.get("/tables/Etapes/records")).records;
    if (etapesDoc.some((r) => (r.fields.Ordre || 0) > 0 && (r.fields.Ordre || 0) < 10)) {
      const aRecaler = etapesDoc.filter((r) => {
        const m = String(r.fields.Cle || "").match(/^(.*)\/(\d+)$/);
        return m && Number(m[2]) > 0 && Number(m[2]) < 10;
      }).map((r) => {
        const m = String(r.fields.Cle || "").match(/^(.*)\/(\d+)$/);
        const n = Number(m[2]) * 10;
        return { id: r.id, fields: { Ordre: n, Cle: m[1] + "/" + n } };
      });
      for (let i = 0; i < aRecaler.length; i += 10) {
        await api.patch("/tables/Etapes/records", { records: aRecaler.slice(i, i + 10) });
      }
      report.rescaledEtapes = aRecaler.length;
      if (aRecaler.length) log("étapes recalées : " + aRecaler.length);
    }
    const clesEtapes = new Set((await api.get("/tables/Etapes/records")).records
      .map((r) => String(r.fields.Cle || "")));
    const etapesManquantes = seedEtapes().filter((r) => !clesEtapes.has(r.Cle));
    if (etapesManquantes.length) {
      for (let i = 0; i < etapesManquantes.length; i += 10) {
        await api.post("/tables/Etapes/records", { records: etapesManquantes.slice(i, i + 10).map((r) => ({ fields: r })) });
      }
      report.addedRows.push(...etapesManquantes.map((r) => "Etapes/" + r.Cle));
      log("étapes ajoutées : " + etapesManquantes.map((r) => r.Cle).join(", "));
    }
    const clesCatalogues = new Set((await api.get("/tables/Catalogues/records")).records
      .map((r) => String(r.fields.Cle || "")));
    const paramsManquants = seedCatalogues().filter((r) => r.Categorie === "Paramètre" && !clesCatalogues.has(r.Cle));
    if (paramsManquants.length) {
      for (let i = 0; i < paramsManquants.length; i += 10) {
        await api.post("/tables/Catalogues/records", { records: paramsManquants.slice(i, i + 10).map((r) => ({ fields: r })) });
      }
      report.addedRows.push(...paramsManquants.map((r) => "Catalogues/" + r.Cle));
      log("paramètres ajoutés : " + paramsManquants.map((r) => r.Cle).join(", "));
    }
  } catch (e) {
    report.errors.push("étapes/paramètres non mis à jour : " + String((e && e.message) || e).slice(0, 120));
  }

  return report;
}

// Index des lignes créées pour résoudre les références des seeds suivants.
function buildIndex(seed, records) {
  const map = new Map();
  if (!seed.key) {
    for (const r of records) map.set(r.id, r.id);
    return map;
  }
  for (const r of records) {
    const v = r.fields ? r.fields[seed.key] : r[seed.key];
    if (v != null && !map.has(v)) map.set(v, r.id);
  }
  return map;
}

// Remplace les { $ref, $match } par des rowIds déjà créés.
function resolveRefs(row, index) {
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    if (v && typeof v === "object" && v.$ref) {
      const idx = index[v.$ref];
      if (!idx) throw new Error("référence non résolvable : " + v.$ref + " (table non encore créée)");
      const matchValue = Object.values(v.$match)[0];
      const id = idx.get(matchValue);
      if (id == null) throw new Error("cible introuvable dans " + v.$ref + " : " + JSON.stringify(v.$match));
      out[k] = id;
    } else {
      out[k] = v;
    }
  }
  return out;
}
