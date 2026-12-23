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
  ], key: "Cle" },
];

export async function bootstrapDoc(api, log = () => {}) {
  const report = { createdTables: [], addedColumns: [], updatedFormulas: [], seeded: {}, errors: [] };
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
