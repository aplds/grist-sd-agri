// Assistant d'import : reprendre des données existantes — export JSON
// de l'outil, classeur Excel (.xlsx), fichier délimité (.csv, .tsv) —
// et les verser dans les tables Cérès, en six temps : la source, le
// rapprochement des tables, l'analyse des colonnes, les avertissements,
// le mode d'application (compléter ou remplacer) et le rapport.
// Rien ne s'écrit avant la confirmation, et « compléter » n'ajoute que
// ce qui manque : les doublons connus restent en place.
//
// Les fichiers .grist sont des bases SQLite : aucun navigateur ne les
// lit sans bibliothèque. L'assistant le dit et propose l'export JSON de
// la page Données, qui porte exactement les mêmes informations.

import { TABLES } from "../schema.js";
import { h, modal, annonce } from "./ui.js";
import { icone } from "./icons.js";

function plie(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

// Les colonnes d'import d'une table : celles du schéma, hors formules
// (une colonne à formule se recalcule, on ne l'écrit jamais).
function colonnesImportables(tableId) {
  const def = TABLES.find((t) => t.id === tableId);
  return def ? def.columns.filter((c) => !c.fields.isFormula) : [];
}

// Une entête de colonne rejoint l'id d'une colonne : par l'id, par le
// libellé, ou par pliement (accents et casse ignorés).
function colonneDe(nomEntete, tableId) {
  const cible = plie(nomEntete);
  for (const c of colonnesImportables(tableId)) {
    if (c.id === nomEntete || plie(c.id) === cible || plie(c.label) === cible) return c.id;
  }
  return null;
}

// ---- Lecture des sources ----

// Un zip lu en mémoire : chaque entrée, stockée ou déflatée.
// (Le writer maison écrit toujours STORE ; Excel et LibreOffice écrivent
// deflate : les deux se lisent.)
async function litZip(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let i = bytes.length - 22;
  while (i >= 0 && dv.getUint32(i, true) !== 0x06054b50) i--;
  if (i < 0) throw new Error("archive zip illisible");
  const nb = dv.getUint16(i + 10, true);
  let off = dv.getUint32(i + 16, true);
  const fichiers = new Map();
  for (let k = 0; k < nb; k++) {
    if (off + 46 > bytes.length || dv.getUint32(off, true) !== 0x02014b50) break;
    const methode = dv.getUint16(off + 10, true);
    const tailleCompresse = dv.getUint32(off + 20, true);
    const longNom = dv.getUint16(off + 28, true);
    const longExtra = dv.getUint16(off + 30, true);
    const longComm = dv.getUint16(off + 32, true);
    const debLocal = dv.getUint32(off + 42, true);
    const nom = new TextDecoder().decode(bytes.slice(off + 46, off + 46 + longNom));
    const longNomL = dv.getUint16(debLocal + 26, true);
    const longExtraL = dv.getUint16(debLocal + 28, true);
    const debutDonnees = debLocal + 30 + longNomL + longExtraL;
    const brut = bytes.slice(debutDonnees, debutDonnees + tailleCompresse);
    let contenu;
    if (methode === 0) contenu = brut;
    else if (methode === 8) {
      const flux = brut.stream().pipeThrough(new DecompressionStream("deflate-raw"));
      contenu = new Uint8Array(await new Response(flux).arrayBuffer());
    } else {
      throw new Error("compression non lue (m\u00e9thode " + methode + ")");
    }
    fichiers.set(nom, contenu);
    off += 46 + longNom + longExtra + longComm;
  }
  return fichiers;
}

// Un classeur .xlsx : une table par feuille, première ligne = entêtes.
async function litXlsx(bytes) {
  const fichiers = await litZip(bytes);
  const texte = (nom) => {
    const b = fichiers.get(nom);
    return b ? new TextDecoder().decode(b) : "";
  };
  const partages = [];
  const sst = texte("xl/sharedStrings.xml");
  if (sst) {
    for (const m of sst.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
      partages.push([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(""));
    }
  }
  const wb = texte("xl/workbook.xml");
  const rels = texte("xl/_rels/workbook.xml.rels");
  const cible = {};
  for (const m of rels.matchAll(/<Relationship [^>]*Id="(rId\d+)"[^>]*Target="([^"]*)"/g)) {
    cible[m[1]] = m[2].replace(/^\/?xl\//, "").replace(/^worksheets\//, "worksheets/");
  }
  const tables = [];
  for (const m of wb.matchAll(/<sheet [^>]*name="([^"]*)"[^>]*r:id="(rId\d+)"/g)) {
    const chemin = "xl/" + (cible[m[2]] || "");
    const xml = texte(chemin);
    if (!xml) continue;
    const lignes = [];
    for (const rm of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      const cellules = {};
      let maxCol = 0;
      let vide = true;
      for (const cm of rm[1].matchAll(/<c([^>]*)>([\s\S]*?)<\/c>/g)) {
        const attrs = cm[1];
        const ref = (attrs.match(/\br="([A-Z]+)\d+"/) || [])[1];
        const t = (attrs.match(/\bt="([^"]*)"/) || [])[1];
        let val = null;
        if (t === "s") {
          const idx = Number((cm[2].match(/<v>(\d+)<\/v>/) || [])[1]);
          val = partages[idx] !== undefined ? partages[idx] : null;
        } else if (t === "inlineStr") {
          val = [...cm[2].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join("");
        } else {
          const v = (cm[2].match(/<v>([\s\S]*?)<\/v>/) || [])[1];
          val = v === undefined ? null : v;
        }
        if (ref) {
          let col = 0;
          for (const ch of ref) col = col * 26 + (ch.charCodeAt(0) - 64);
          cellules[col - 1] = val;
          if (val !== null && val !== "") vide = false;
          maxCol = Math.max(maxCol, col);
        }
      }
      if (vide) continue;
      const ligne = [];
      for (let c = 0; c < maxCol; c++) ligne.push(cellules[c] === undefined ? null : cellules[c]);
      lignes.push(ligne);
    }
    if (lignes.length) tables.push({ nom: m[1], lignes });
  }
  return tables;
}

// Un fichier délimité : point-virgule ou virgule, au plus fréquent ;
// guillemets doublés ; une seule table, la première ligne porte les entêtes.
function litDelimite(brut, nomFichier) {
  const s = String(brut).replace(/^\ufeff/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const premiere = s.split("\n")[0] || "";
  const delim = (premiere.match(/;/g) || []).length >= (premiere.match(/,/g) || []).length ? ";" : ",";
  const lignes = [];
  let cur = [], cellule = "", dansQ = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (dansQ) {
      if (ch === '"') {
        if (s[i + 1] === '"') { cellule += '"'; i++; }
        else dansQ = false;
      } else cellule += ch;
    } else if (ch === '"') dansQ = true;
    else if (ch === delim) { cur.push(cellule); cellule = ""; }
    else if (ch === "\n") { cur.push(cellule); lignes.push(cur); cur = []; cellule = ""; }
    else cellule += ch;
  }
  if (cellule !== "" || cur.length) { cur.push(cellule); lignes.push(cur); }
  const nom = nomFichier.replace(/\.[^.]+$/, "");
  return [{ nom, lignes: lignes.filter((l) => l.some((c) => c !== null && c !== "")) }];
}

// Un export JSON : { Table: [ { champ: valeur, ... } ] } (le format de
// la page Données). Les identifiants ne se reprennent pas : l'import
// recrée les lignes, les références se rétablissent à la main.
function litJson(brut) {
  const data = JSON.parse(brut);
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("JSON illisible : un objet par table est attendu");
  }
  const tables = [];
  for (const [nom, lignes] of Object.entries(data)) {
    if (!Array.isArray(lignes) || !lignes.length) continue;
    const entetes = [];
    for (const l of lignes) {
      if (l && typeof l === "object") {
        for (const k of Object.keys(l)) if (k !== "id" && !entetes.includes(k)) entetes.push(k);
      }
    }
    const converties = lignes
      .filter((l) => l && typeof l === "object")
      .map((l) => entetes.map((c) => (l[c] === undefined ? null : l[c])));
    if (converties.length) tables.push({ nom, lignes: [entetes, ...converties] });
  }
  return tables;
}

// Toutes les sources aboutissent au même format : des tables nommées,
// la première ligne porte les entêtes.
export async function litSource(fichier) {
  const nom = fichier.name;
  if (/\.grist$/i.test(nom)) {
    throw new Error("Un fichier .grist est une base SQLite : aucun navigateur ne la lit telle quelle. Exportez plutôt le document depuis la page Données (Sauvegarde complète, JSON) ou en classeur depuis Grist, puis reprenez le fichier ici.");
  }
  if (/\.json$/i.test(nom)) {
    return { format: "JSON", tables: litJson(await fichier.text()) };
  }
  if (/\.(csv|tsv|txt)$/i.test(nom)) {
    return { format: "fichier d\u00e9limit\u00e9", tables: litDelimite(await fichier.text(), nom) };
  }
  if (/\.xlsx$/i.test(nom)) {
    return { format: "classeur Excel", tables: await litXlsx(new Uint8Array(await fichier.arrayBuffer())) };
  }
  if (/\.(xls|ods)$/i.test(nom)) {
    throw new Error("Les anciens formats " + nom.slice(nom.lastIndexOf(".")) + " ne se lisent pas ici : enregistrez le classeur en .xlsx et reprenez-le.");
  }
  throw new Error("Format non reconnu : .json, .csv, .tsv ou .xlsx.");
}

// ---- Analyse, avertissements, application ----

// La clé naturelle d'une table : deux lignes qui la partagent sont le
// même enregistrement. Les tables sans clé certaine n'en déclarent pas.
const CLES = {
  Affaires: (f) => String(f.Numero || "").trim(),
  Personnes: (f) => String(f.INE || "").trim() || plie((f.Prenom || "") + " " + (f.NOM || "")),
  Membres: (f) => String(f.Email || "").trim().toLowerCase() || plie((f.Prenom || "") + " " + (f.NOM || "")),
  Sections: (f) => plie(f.Structure || f.Acronyme || ""),
  Secretaires: (f) => plie((f.Prenom || "") + " " + (f.NOM || "")),
  Trames: (f) => plie(f.Nom || ""),
  Destinataires: (f) => plie(f.Nom_complet || ""),
  Catalogues: (f) => plie(f.Libelle || ""),
  Textes: (f) => plie(f.Titre || ""),
};

// Les champs d'une ligne source : les colonnes reconnues, converties
// selon leur type (références en nombres, listes, dates au format ISO).
function champsDe(ligne, entetes, tableId) {
  const def = TABLES.find((t) => t.id === tableId);
  const champs = {};
  const notes = [];
  for (let i = 0; i < entetes.length; i++) {
    const idCol = colonneDe(entetes[i], tableId);
    if (!idCol) continue;
    let val = ligne[i];
    if (val === null || val === undefined || val === "") { champs[idCol] = ""; continue; }
    const type = (def.columns.find((c) => c.id === idCol) || { fields: {} }).fields.type || "Text";
    if (/^ReferenceList/.test(type)) {
      if (Array.isArray(val)) champs[idCol] = val;
      else {
        try {
          const parse = JSON.parse(val);
          champs[idCol] = Array.isArray(parse) ? parse : [parse];
        } catch (e) {
          const n = Number(val);
          champs[idCol] = Number.isFinite(n) ? [n] : val;
        }
      }
    } else if (/^Reference/.test(type)) {
      const n = Number(val);
      champs[idCol] = Number.isFinite(n) ? n : val;
    } else if (type === "Date") {
      const m = String(val).match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (m) champs[idCol] = m[1] + "-" + m[2] + "-" + m[3];
      else {
        const j = String(val).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (j) {
          champs[idCol] = j[3] + "-" + j[2].padStart(2, "0") + "-" + j[1].padStart(2, "0");
          notes.push(idCol + " convertie du format jj/mm/aaaa");
        } else {
          champs[idCol] = val;
          notes.push(idCol + " : date non reconnue (" + val + ")");
        }
      }
    } else {
      champs[idCol] = val;
    }
  }
  return { champs, notes };
}

// L'analyse complète d'une table appariée : lignes converties,
// avertissements (doublons dans le fichier, doublons avec l'existant,
// dates douteuses), et ce qui resterait à importer en mode compléter.
export function analyseTable(tableSource, tableId, existantes) {
  const entetes = tableSource.lignes[0] || [];
  const corps = tableSource.lignes.slice(1);
  const reconnues = entetes.filter((e) => colonneDe(e, tableId));
  const inconnues = entetes.filter((e) => !colonneDe(e, tableId));
  const cle = CLES[tableId] || null;
  const vuesCles = new Set((existantes || []).map((r) => (cle ? cle(r.fields) : "")).filter(Boolean));
  const lignes = [];
  const avertissements = [];
  const vuesFichier = new Set();
  corps.forEach((ligne, i) => {
    const { champs, notes } = champsDe(ligne, entetes, tableId);
    for (const n of notes) avertissements.push("ligne " + (i + 2) + " : " + n);
    if (cle) {
      const k = cle(champs);
      if (k) {
        if (vuesFichier.has(k)) {
          avertissements.push("ligne " + (i + 2) + " : doublon dans le fichier, ignor\u00e9e");
          lignes.push({ champs, doublonFichier: true });
          return;
        }
        vuesFichier.add(k);
        if (vuesCles.has(k)) {
          lignes.push({ champs, existe: true });
          return;
        }
      }
    }
    lignes.push({ champs, nouveau: true });
  });
  return { entetes, reconnues, inconnues, lignes, avertissements };
}

// L'application : créer les lignes nouvelles (compléter) ou remplacer
// la table entière. Le rapport dit tout, table par table.
export async function appliqueImport(ctx, plan) {
  const rapport = [];
  for (const etape of plan) {
    const { tableId, analyse, mode } = etape;
    if (!tableId || !analyse) continue;
    let supprimees = 0;
    if (mode === "remplacer") {
      for (const r of ctx.store.table(tableId)) {
        await ctx.api.supprime(tableId, r.id);
        supprimees++;
      }
    }
    let importees = 0;
    let ignorees = 0;
    const erreurs = [];
    for (const l of analyse.lignes) {
      if (mode === "completer") {
        if (l.existe || l.doublonFichier) { ignorees++; continue; }
      } else if (l.doublonFichier) { ignorees++; continue; }
      try {
        await ctx.api.create(tableId, l.champs);
        importees++;
      } catch (e) {
        erreurs.push(String(e && e.message ? e.message : e));
      }
    }
    rapport.push({ tableId, lues: analyse.lignes.length, importees, ignorees, supprimees, erreurs });
  }
  return rapport;
}

// ---- La page : six temps, dans l'ordre, sur une seule page ----
// L'état de l'assistant vit dans le module : il survit aux re-rendus
// (chaque import recharge les données), et le bouton « Retirer la
// source » remet tout à zéro.

let source = null;      // { nomFichier, format, tables: [{ nom, lignes }] }
let erreurSource = null;
let appariements = {};  // nom de table source -> id de table Cérès ("" = ignorer)
let modes = {};         // id de table Cérès -> "completer" | "remplacer"
let rapport = null;

export function pageImportTableur(ctx) {
  const input = h("input", {
    type: "file", id: "import-tableur-fichier",
    accept: ".json,.csv,.tsv,.txt,.xlsx", style: "display:none",
    "aria-label": "Fichier à importer",
  });
  input.addEventListener("change", async () => {
    const f = input.files && input.files[0];
    if (!f) return;
    erreurSource = null; rapport = null; appariements = {}; modes = {};
    try {
      const lu = await litSource(f);
      source = { nomFichier: f.name, format: lu.format, tables: lu.tables };
      for (const t of lu.tables) {
        const exact = TABLES.find((x) => x.id === t.nom);
        const plieNom = TABLES.find((x) => plie(x.id) === plie(t.nom));
        appariements[t.nom] = (exact || plieNom || {}).id || "";
      }
    } catch (e) {
      source = null;
      erreurSource = String(e && e.message ? e.message : e);
    }
    await ctx.rend();
  });

  const analyses = [];
  if (source) {
    for (const t of source.tables) {
      const cible = appariements[t.nom];
      if (!cible) { analyses.push({ source: t, tableId: null }); continue; }
      analyses.push({
        source: t, tableId: cible,
        analyse: analyseTable(t, cible, ctx.store.table(cible)),
      });
    }
  }

  const blocs = [];

  // 1. La source.
  const btnChoisir = h("button", {
    class: "btn", id: "btn-choisir-import",
    onclick: () => input.click(),
  }, icone("telecharger"), "Choisir un fichier");
  blocs.push(h("h3", { class: "aide-intertitre" }, "1. La source"));
  blocs.push(h("div", { style: "display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center" },
    btnChoisir, input,
    source ? h("button", {
      class: "btn btn-secondaire btn-petit", id: "btn-retire-source",
      onclick: async () => { source = null; erreurSource = null; rapport = null; appariements = {}; modes = {}; await ctx.rend(); },
    }, icone("fermer"), "Retirer la source") : null));
  if (erreurSource) blocs.push(h("div", { class: "alerte", id: "alerte-import" }, erreurSource));
  if (source) {
    const totalLignes = source.tables.reduce((n, t) => n + Math.max(0, t.lignes.length - 1), 0);
    blocs.push(h("p", { class: "muted petit", id: "source-import" },
      "Source retenue : " + source.nomFichier + " (" + source.format + ") — " +
      source.tables.length + " table(s), " + totalLignes + " ligne(s)."));
  }

  if (!source) {
    blocs.push(h("p", { class: "muted" },
      "Formats lus : export JSON de la page Données, classeur Excel (.xlsx), fichier délimité (.csv, .tsv). " +
      "Un fichier .grist est une base SQLite : exportez-le d'abord en JSON ou en classeur. " +
      "Rien ne s'écrit avant la confirmation du dernier temps."));
    return panneauImport(blocs);
  }

  // 2. Le rapprochement.
  blocs.push(h("h3", { class: "aide-intertitre" }, "2. Le rapprochement des tables"));
  blocs.push(h("p", { class: "muted petit" },
    "Chaque table du fichier rejoint une table de l'outil — la proposition vient du nom, elle reste modifiable."));
  for (const a of analyses) {
    const sel = h("select", { "aria-label": "Table qui reçoit " + a.source.nom, id: "sel-table-" + a.source.nom },
      h("option", { value: "" }, "— ignorer —"),
      ...TABLES.map((t) => h("option", { value: t.id, selected: appariements[a.source.nom] === t.id || null }, t.id)));
    sel.addEventListener("change", async () => {
      appariements[a.source.nom] = sel.value;
      rapport = null;
      await ctx.rend();
    });
    const selMode = h("select", { "aria-label": "Mode pour " + a.source.nom, id: "sel-mode-" + a.source.nom },
      h("option", { value: "completer", selected: (modes[appariements[a.source.nom]] || "completer") === "completer" || null }, "compléter"),
      h("option", { value: "remplacer", selected: modes[appariements[a.source.nom]] === "remplacer" || null }, "remplacer"));
    selMode.addEventListener("change", async () => {
      modes[appariements[a.source.nom]] = selMode.value;
      await ctx.rend();
    });
    blocs.push(h("div", { class: "liste-reglage-ligne", style: "display:flex;gap:var(--es-2);flex-wrap:wrap;align-items:center" },
      h("strong", {}, a.source.nom),
      h("span", { class: "muted petit" }, Math.max(0, a.source.lignes.length - 1) + " ligne(s)"),
      h("span", { class: "muted petit" }, "vers"),
      sel, selMode));
  }

  // 3-4. L'analyse et les avertissements.
  blocs.push(h("h3", { class: "aide-intertitre" }, "3. L'analyse"));
  let avertissements = [];
  for (const a of analyses) {
    if (!a.tableId) continue;
    const an = a.analyse;
    const nouvelles = an.lignes.filter((l) => l.nouveau).length;
    blocs.push(h("p", { class: "muted petit", style: "margin:0.2rem 0" },
      a.source.nom + " → " + a.tableId + " : " + an.lignes.length + " ligne(s), " + nouvelles + " nouvelle(s) ; colonnes reconnues : " +
      (an.reconnues.join(", ") || "aucune") +
      (an.inconnues.length ? " ; ignorées : " + an.inconnues.join(", ") : "") + "."));
    avertissements = avertissements.concat(an.avertissements.map((x) => a.tableId + " " + x));
  }
  blocs.push(h("h3", { class: "aide-intertitre" }, "4. Les avertissements"));
  if (!avertissements.length) {
    blocs.push(h("p", { class: "muted petit", id: "avertissements-import" }, "Aucun avertissement : les lignes se convertissent sans histoire."));
  } else {
    blocs.push(h("ul", { class: "muted petit", id: "avertissements-import", style: "padding-left:1.4rem" },
      ...avertissements.slice(0, 20).map((x) => h("li", {}, x)),
      avertissements.length > 20 ? h("li", {}, "… et " + (avertissements.length - 20) + " autre(s).") : null));
  }

  // 5. L'application.
  blocs.push(h("h3", { class: "aide-intertitre" }, "5. L'application"));
  const btnImporte = h("button", {
    class: "btn", id: "btn-importe",
    onclick: () => {
      const plan = analyses.filter((a) => a.tableId).map((a) => ({
        tableId: a.tableId,
        analyse: a.analyse,
        mode: modes[a.tableId] || "completer",
      }));
      if (!plan.length) { annonce("Aucune table appariée : rien à importer."); return; }
      const nouvelles = plan.reduce((n, p) => n + p.analyse.lignes.filter((l) => l.nouveau).length, 0);
      const remplace = plan.filter((p) => p.mode === "remplacer");
      modal("Importer " + nouvelles + " ligne(s) ?",
        h("div", {},
          h("p", {}, plan.map((p) => p.tableId + " (" + p.mode + ")").join(", ") + "."),
          remplace.length
            ? h("p", { class: "alerte" }, "Mode remplacer : " + remplace.map((p) => p.tableId).join(", ") + " sera vidée(s) d'abord — les lignes existantes disparaissent.")
            : null,
          h("p", { class: "muted petit" }, "Les lignes déjà connues ne sont pas reprises en mode compléter ; les doublons internes au fichier sont ignorés dans tous les cas.")),
        [{ libelle: "Importer", fait: async () => {
          rapport = await appliqueImport(ctx, plan);
          await ctx.recharge();
          annonce("Import appliqué : " + rapport.reduce((n, r) => n + r.importees, 0) + " ligne(s) créée(s).");
        } }]);
    },
  }, icone("check"), "Importer");
  blocs.push(h("div", {}, btnImporte));

  // 6. Le rapport.
  if (rapport) {
    blocs.push(h("h3", { class: "aide-intertitre" }, "6. Le rapport"));
    blocs.push(h("ul", { id: "rapport-import", class: "liste-reglage" },
      ...rapport.map((r) => h("li", { class: "liste-reglage-ligne" },
        h("span", { class: "liste-reglage-principal" },
          r.tableId + " : " + r.importees + " ligne(s) créée(s)" +
          (r.ignorees ? ", " + r.ignorees + " ignorée(s)" : "") +
          (r.supprimees ? ", " + r.supprimees + " supprimée(s)" : "") + "."),
        r.erreurs && r.erreurs.length
          ? h("span", { class: "muted petit" }, "Erreurs : " + r.erreurs.slice(0, 3).join(" ; "))
          : null))));
  }

  return panneauImport(blocs);
}

// L'enveloppe de la page : le panneau des réglages.
function panneauImport(blocs) {
  return h("section", {},
    h("h2", { class: "reglage-titre" }, "Import de tableur"),
    h("p", { class: "muted" },
      "Reprendre des données existantes — export JSON de l'outil, classeur Excel, fichier délimité — et les verser dans les tables, en six temps : source, rapprochement, analyse, avertissements, application, rapport. Rien ne s'écrit avant la confirmation."),
    ...blocs);
}
