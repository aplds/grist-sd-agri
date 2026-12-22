#!/usr/bin/env node
// audit.js — auto-audit du code source, SANS instance Grist ni navigateur.
//
// Usage : node v3/audit.js   (depuis la racine du dépôt, ou n'importe où :
// le script retrouve la racine via son propre chemin)
//
// Sortie : PASS/FAIL par contrôle, puis un récap ; code de retour non nul
// si au moins un contrôle échoue. Le dépôt étant PUBLIC, cet audit est le
// garde-fou permanent, exécuté par la GitHub Action .github/workflows/qa.yml
// à chaque push.
//
// Contrôles :
//   1. syntaxe-et-imports  — syntaxe (node --check) du vendor et des pilotes
//      de test ; IMPORT RÉEL de tous les modules applicatifs (stubs DOM :
//      un import cassé ou un export manquant fait échouer le contrôle).
//   2. zero-info-perso     — aucun nom, mail ou établissement réel dans l'arbre
//      suivi par git (domaines fictifs de la fixture autorisés).
//   3. zero-doc-dev        — aucun document de développement (journal,
//      SPEC, audit, AGENTS.md...) dans l'arbre git.
//   4. schema-coherence    — tables/colonnes déclarées dans v3/schema.js vs
//      utilisées dans le code (vues, store, bootstrap, seeds, REFS).
//   5. aria-boutons       — tout bouton composé d'une seule icône porte un
//      aria-label (boutons à texte visibles exemptés).
//   6. contraste           — ratios WCAG calculés depuis tokens.css, thème
//      clair ET sombre (texte ≥ 4,5:1, focus ≥ 3:1).
//   7. taille-bundle      — taille totale de v3/app et plus gros fichier.

import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync, writeFileSync, mkdtempSync, existsSync } from "node:fs";
import { join, relative, extname, basename } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const MOI = "v3/audit.js";
const RACINE = join(fileURLToPath(import.meta.url), "..", "..");
const V3 = join(RACINE, "v3");

const resultats = [];
function controle(nom, ok, detail = "") {
  resultats.push({ nom, ok: !!ok });
  console.log((ok ? "PASS" : "FAIL") + " — " + nom + (detail ? "  [" + String(detail).slice(0, 400) + "]" : ""));
}
function walk(dir, out = []) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
function listeSuivis() {
  try {
    return execFileSync("git", ["ls-files"], { cwd: RACINE, encoding: "utf8" })
      .split("\n").map((s) => s.trim()).filter(Boolean);
  } catch {
    // Hors git (CI sans git, export zip...) : on parcourt l'arbre sans .git.
    return walk(RACINE).map((p) => relative(RACINE, p)).filter((p) => !p.startsWith(".git/"));
  }
}

// ---------- 1. syntaxe + imports réels ----------
async function controleSyntaxe() {
  const erreurs = [];
  const tous = walk(V3).map((p) => relative(RACINE, p));
  const modules = tous.filter((p) => p.endsWith(".js") && !p.includes("/vendor/") && !p.includes("/test/") && p !== MOI);
  const scripts = tous.filter((p) => p.includes("/vendor/") || p.includes("/test/"));

  // Syntaxe des scripts non ESM-standards (vendor UMD, pilotes .mjs).
  const tmp = mkdtempSync(join(tmpdir(), "audit-"));
  for (const p of scripts) {
    try {
      const cible = join(tmp, basename(p).replace(/\.js$/, ".mjs"));
      writeFileSync(cible, readFileSync(join(RACINE, p)));
      execFileSync(process.execPath, ["--check", cible], { stdio: "pipe" });
    } catch (e) {
      erreurs.push(p + " : " + String(e.stderr || e.message).split("\n")[0]);
    }
  }

  // Stubs DOM minimaux : assez pour exécuter les modules sans navigateur.
  const g = globalThis;
  const pose = (nom, val) => { try { Object.defineProperty(g, nom, { value: val, configurable: true, writable: true }); } catch { /* getter-only (navigator...) : on garde la valeur Node */ } };
  pose("window", g);
  pose("self", g);
  pose("addEventListener", () => {});
  pose("removeEventListener", () => {});
  const elVide = () => ({
    setAttribute() {}, getAttribute: () => null, append() {}, prepend() {}, remove() {},
    addEventListener() {}, removeEventListener() {}, style: {}, dataset: {},
    classList: { add() {}, remove() {}, toggle() {} }, querySelector: () => null, querySelectorAll: () => [],
  });
  pose("document", {
    documentElement: { dataset: {}, setAttribute() {} },
    body: { append() {}, prepend() {}, remove() {} },
    getElementById: () => null,
    createElement: elVide,
    createElementNS: elVide,
    createTextNode: (t) => ({ texte: t }),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {}, removeEventListener() {},
  });
  pose("localStorage", { getItem: () => null, setItem() {}, removeItem() {} });
  pose("location", { href: "http://localhost/", search: "", hash: "", hostname: "localhost" });
  pose("grist", { ready: async () => {}, getAccessToken: async () => ({ token: "audit", baseUrl: "http://localhost/api/docs/audit" }) });
  pose("fetch", async () => ({ ok: true, status: 200, text: async () => '{"records":[]}', json: async () => ({ records: [] }) }));
  process.on("unhandledRejection", () => {});

  for (const p of modules) {
    try {
      await import(pathToFileURL(join(RACINE, p)).href);
    } catch (e) {
      erreurs.push(p + " : " + String(e && e.message ? e.message : e).split("\n")[0]);
    }
  }
  controle("syntaxe-et-imports — tous les modules v3 importés pour de vrai, vendor et pilotes vérifiés (node --check)",
    erreurs.length === 0, erreurs.join(" | "));
}

// ---------- 2. zéro info personnelle ----------
function controlePerso() {
  // Domaines fictifs de la fixture de démo et des jeux de test (autorisés).
  const fictifs = ["iav-valmont.fr", "etudiant.iav-valmont.fr", "etu.iav-valmont.fr", "etu.isav.fr",
    "doctorat.iav-valmont.fr", "ei-valmont.fr", "barreau-valmont.fr", "valmont.fr", "isav.fr",
    "univ-clairval.fr", "example.fr", "example.com", "example.org", "users.noreply.github.com", "localhost"];
  // Motifs construits par concaténation : le source de cet audit ne doit pas
  // se détecter lui-même (ce fichier est exclu du scan de toute façon).
  const motifs = [
    ["nom de personne", new RegExp("\\b(" + ["Ar", "no"].join("") + "|Pil" + "lods" + ")\\b", "i")],
    ["domaine de messagerie personnelle", new RegExp("(icloud|nb" + "ys)\\.(com|eu)", "i")],
    ["établissement réel", new RegExp("\\bInstitut Agro\\b|Vet" + "Agro|AgroCampus|AgroParisTech|SupAgro", "i")],
  ];
  const reMail = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
  const extTexte = new Set([".js", ".mjs", ".html", ".css", ".md", ".json", ".yml", ".yaml", ".svg", ".txt", ".mjs", ".nojekyll", ".gitignore"]);
  const hits = [];
  for (const p of listeSuivis()) {
    if (p === MOI) continue;
    const ext = extname(p);
    if (!extTexte.has(ext) && p !== ".gitignore" && p !== ".nojekyll") continue;
    let src;
    try { src = readFileSync(join(RACINE, p), "utf8"); } catch { continue; }
    for (const [label, re] of motifs) {
      const m = re.exec(src);
      if (m) hits.push(p + " : " + label + " (« " + m[0] + " » ligne " + (src.slice(0, m.index).split("\n").length) + ")");
    }
    for (const m of src.matchAll(reMail)) {
      const domaine = m[0].slice(m[0].indexOf("@") + 1).toLowerCase();
      if (!fictifs.includes(domaine)) hits.push(p + " : adresse mail hors domaines fictifs (" + m[0] + ")");
    }
  }
  controle("zero-info-perso — aucun nom, mail ou établissement réel dans l'arbre git", hits.length === 0, hits.join(" | "));
}

// ---------- 3. zéro document de dev ----------
function controleDocsDev() {
  const whitelist = new Set([MOI, ".github/workflows/qa.yml"]);
  const reInterdit = /(^|\/)(AGENTS\.md|SKILL\.md|SPEC|EXIGENCES|SECURITE|CHANGELOG|UI-AUDIT|AGENT_JOURNAL)/i;
  const reRepAudit = /(^|\/)audit\//i;
  const reExtension = /\.(log|tmp|bak|orig|swp)$/i;
  const reJournal = /(^|\/)journal[^/]*$/i;
  const hits = [];
  for (const p of listeSuivis()) {
    if (whitelist.has(p)) continue;
    if (reInterdit.test(p) || reRepAudit.test(p) || reExtension.test(p) || reJournal.test(basename(p))) {
      hits.push(p);
    }
  }
  controle("zero-doc-dev — aucun journal/SPEC/audit/AGENTS.md dans l'arbre git", hits.length === 0, hits.join(" | "));
}

// ---------- 4. cohérence du schéma ----------
function parseSchema() {
  const src = readFileSync(join(V3, "schema.js"), "utf8");
  const tables = new Map(); // id -> Set(colonnes)
  let courante = null;
  for (const ligne of src.split("\n")) {
    const t = /^\s*id:\s*"(\w+)",\s*$/.exec(ligne);
    if (t) { courante = t[1]; tables.set(courante, new Set()); continue; }
    const c = /(?:col|ref|fml)\(\s*"(\w+)"/.exec(ligne);
    if (c && courante) tables.get(courante).add(c[1]);
  }
  return tables;
}
function controleSchema() {
  const tables = parseSchema();
  const erreurs = [];
  const fichiersCode = walk(join(V3, "app")).map((p) => relative(RACINE, p))
    .filter((p) => p.endsWith(".js") && !p.includes("/vendor/"))
    .concat(["v3/selftest.js", "v3/bootstrap.js", "v3/seed-trames.js", "v3/seed-catalogues.js", "v3/seed-procedure.js"]);
  const utilisees = new Set();
  // Tables référencées par un LITTÉRAL (chaîne) : /tables/"X", .table("X"),
  // create("X"...), table: "X" (SEEDS). Les appels à variable sont ignorés.
  const reTable = [
    /\/tables\/(\w+)/g,
    /\.(?:table|parId|champ)\("(\w+)"/g,
    /(?:create|update|supprime)\("(\w+)"/g,
    /table:\s*"(\w+)"/g,
  ];
  for (const p of fichiersCode) {
    if (p === MOI) continue;
    const src = readFileSync(join(RACINE, p), "utf8");
    for (const re of reTable) {
      for (const m of src.matchAll(re)) {
        const t = m[1];
        if (t === "_grist_Attachments" || ["tables", "columns", "records", "data"].includes(t)) continue;
        utilisees.add(t);
        if (!tables.has(t)) erreurs.push(p + " : table inconnue « " + t + " »");
      }
    }
    // Champs des appels create/update littéraux : create("T", { ... }) /
    // update("T", id, { ... }). L'objet littéral doit suivre directement
    // l'appel : passé par variable il n'est pas vérifiable, et un motif trop
    // large collait parfois l'appel à un objet { class: ... } d'un helper
    // DOM situé plus loin dans le source.
    const reAppel = /(?:create|update)\(\s*"(\w+)"\s*(?:,\s*[^,;(){}]{1,60}\s*)?,\s*\{/g;
    for (const m of src.matchAll(reAppel)) {
      const t = m[1];
      if (!tables.has(t)) continue;
      // accolade ouvrante à la fin du match : on équilibre jusqu'à la fermeture
      let i = m.index + m[0].length - 1, prof = 0, dansChaine = null;
      for (; i < src.length; i++) {
        const ch = src[i];
        if (dansChaine) { if (ch === dansChaine && src[i - 1] !== "\\") dansChaine = null; continue; }
        if (ch === '"' || ch === "'" || ch === "`") { dansChaine = ch; continue; }
        if (ch === "{") prof++;
        else if (ch === "}") { prof--; if (prof === 0) break; }
      }
      const bloc = src.slice(m.index + m[0].length - 1, i + 1);
      // Seules les clés de premier niveau de l'objet littéral sont des champs
      // Grist : celles des objets imbriqués (helpers DOM, enveloppe
      // { fields: ... } des enregistrements) n'en sont pas.
      const BT = String.fromCharCode(96);
      let prof2 = 0, chaine = null, buf = "";
      for (let k = 1; k < bloc.length; k++) {
        const ch = bloc[k];
        if (chaine) { if (ch === chaine && bloc[k - 1] !== "\\") chaine = null; continue; }
        if (ch === "" || ch === "'" || ch === BT) { chaine = ch; buf = ""; continue; }
        if (ch === "{" || ch === "(" || ch === "[") { prof2++; buf = ""; continue; }
        if (ch === "}" || ch === ")" || ch === "]") { prof2--; buf = ""; continue; }
        if (ch === ",") { buf = ""; continue; }
        if (ch === ":" && prof2 === 1 && /^[A-Za-z_]\w*$/.test(buf)) {
          if (!tables.get(t).has(buf)) erreurs.push(p + " : champ « " + buf + " » inconnu de la table « " + t + " » (déclaré dans v3/schema.js)");
          buf = "";
          continue;
        }
        if (/[A-Za-z0-9_$]/.test(ch)) { buf += ch; continue; }
        buf = "";
      }
    }
  }
  // Références déclarées du moteur de génération (REFS) : cibles existantes.
  const srcGen = readFileSync(join(V3, "app", "generation.js"), "utf8");
  const blocRefs = /REFS\s*=\s*\{([\s\S]*?)\n\};/.exec(srcGen);
  if (blocRefs) {
    for (const m of blocRefs[1].matchAll(/"(\w+)":\s*"(\w+)"/g)) {
      if (!tables.has(m[2])) erreurs.push("generation.js REFS : cible « " + m[2] + " » non déclarée dans le schéma");
    }
  }
  // Le store ne doit lister que des tables déclarées.
  const srcStore = readFileSync(join(V3, "app", "store.js"), "utf8");
  const blocTables = /const TABLES = \[([\s\S]*?)\];/.exec(srcStore);
  if (blocTables) {
    for (const m of blocTables[1].matchAll(/"(\w+)"/g)) {
      if (!tables.has(m[1])) erreurs.push("store.js TABLES : « " + m[1] + " » non déclarée dans le schéma");
    }
  }
  controle("schema-coherence — tables/colonnes déclarées (v3/schema.js) vs utilisées dans le code", erreurs.length === 0, erreurs.slice(0, 12).join(" | "));
}

// ---------- 5. aria-labels sur les boutons ----------
function equilibreAccolades(src, i) {
  // i = index de l'accolade ouvrante ; retourne l'index de la fermante.
  let prof = 0, dansChaine = null;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (dansChaine) { if (ch === dansChaine && src[i - 1] !== "\\") dansChaine = null; continue; }
    if (ch === '"' || ch === "'" || ch === "`") { dansChaine = ch; continue; }
    if (ch === "{") prof++;
    else if (ch === "}") { prof--; if (prof === 0) return i; }
  }
  return -1;
}
function controleAria() {
  const fichiers = walk(join(V3, "app")).map((p) => relative(RACINE, p))
    .filter((p) => p.endsWith(".js") || p.endsWith(".html"))
    .concat(existsSync(join(RACINE, "public")) ? walk(join(RACINE, "public"))
      .map((p) => relative(RACINE, p)).filter((p) => (p.endsWith(".js") || p.endsWith(".html")) && !p.includes("/vendor/")) : []);
  const erreurs = [];
  for (const p of fichiers) {
    const src = readFileSync(join(RACINE, p), "utf8");
    for (const m of src.matchAll(/h\("button"/g)) {
      const iAcc = src.indexOf("{", m.index);
      if (iAcc < 0) continue;
      const iFin = equilibreAccolades(src, iAcc);
      if (iFin < 0) continue;
      const attrs = src.slice(iAcc, iFin + 1);
      const aAria = /aria-label|aria-labelledby/.test(attrs);
      const enfants = src.slice(iFin + 1, iFin + 500).replace(/icone\([^)]*\)/g, "");
      const aTexte = /"[^"\\]{2,}[A-Za-zÀ-ÿ]|'[^'\\]{2,}[A-Za-zÀ-ÿ]/.test(enfants);
      const aIdent = /[A-Za-z_$][\w$]*\s*[),]/.test(enfants.replace(/^\s*,/, ""));
      if (!aAria && !aTexte && !aIdent) {
        erreurs.push(p + " ligne " + src.slice(0, m.index).split("\n").length + " : bouton sans texte ni aria-label (icône seule ?)");
      }
    }
  }
  controle("aria-boutons — tout bouton icône-seule porte un aria-label", erreurs.length === 0, erreurs.slice(0, 12).join(" | "));
}

// ---------- 6. contraste WCAG depuis les tokens ----------
function hexVersRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function luminance(h) {
  const [r, g, b] = hexVersRgb(h).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contraste(h1, h2) {
  const l1 = luminance(h1), l2 = luminance(h2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
function parseTokens() {
  const src = readFileSync(join(V3, "app", "styles", "tokens.css"), "utf8");
  const themes = {};
  const reBloc = /(:root|\[data-theme="sombre"\])\s*\{([\s\S]*?)\n\}/g;
  for (const m of src.matchAll(reBloc)) {
    const nom = m[1] === ":root" ? "clair" : "sombre";
    // Fusionner les blocs :root (le second ne contient que des alias var()).
    themes[nom] = themes[nom] || {};
    for (const v of m[2].matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) themes[nom][v[1]] = v[2];
  }
  return themes;
}
function controleContraste() {
  const themes = parseTokens();
  const erreurs = [];
  if (!themes.clair || !themes.sombre) return controle("contraste — tokens.css lisible (clair + sombre)", false, "blocs :root / [data-theme=sombre] introuvables");
  const pairesTexte = [
    ["--ink", "--bg"], ["--ink", "--bg-alt"], ["--ink-muted", "--bg"], ["--ink-muted", "--bg-alt"],
    ["--ink-2", "--bg-contrast"], ["--brand", "--bg"], ["--brand", "--bg-alt"], ["--brand", "--brand-soft"],
    ["--error", "--bg"], ["--error", "--error-bg"], ["--warning", "--warning-bg"], ["--info", "--info-bg"],
  ];
  for (const theme of ["clair", "sombre"]) {
    const t = themes[theme];
    for (const [a, b] of pairesTexte) {
      if (!t[a] || !t[b]) { erreurs.push(theme + " : jeton manquant " + a + " ou " + b); continue; }
      const r = contraste(t[a], t[b]);
      if (r < 4.5) erreurs.push(theme + " : " + a + " sur " + b + " = " + r.toFixed(2) + ":1 (< 4,5:1)");
    }
    // Badges : couleurs de texte dédiées.
    const badgeVert = theme === "clair" ? "#1b5e2c" : t["--success"];
    if (!t["--success-bg"]) erreurs.push(theme + " : --success-bg manquant");
    else {
      const r = contraste(badgeVert, t["--success-bg"]);
      if (r < 4.5) erreurs.push(theme + " : badge vert = " + r.toFixed(2) + ":1 (< 4,5:1)");
    }
    // Bouton primaire : texte sur fond brand.
    const couleurBtn = theme === "clair" ? "#ffffff" : "#14161d";
    if (!t["--brand"]) erreurs.push(theme + " : --brand manquant");
    else {
      const r = contraste(couleurBtn, t["--brand"]);
      if (r < 4.5) erreurs.push(theme + " : bouton primaire " + r.toFixed(2) + ":1 (< 4,5:1)");
    }
    // Indicateur de focus : contraste non textuel ≥ 3:1.
    if (!t["--focus"] || !t["--bg"]) erreurs.push(theme + " : --focus ou --bg manquant");
    else {
      const r = contraste(t["--focus"], t["--bg"]);
      if (r < 3) erreurs.push(theme + " : focus sur fond = " + r.toFixed(2) + ":1 (< 3:1)");
    }
  }
  controle("contraste — ratios WCAG calculés depuis tokens.css (clair et sombre, texte ≥ 4,5:1, focus ≥ 3:1)",
    erreurs.length === 0, erreurs.slice(0, 12).join(" | "));
}

// ---------- 7. taille du bundle ----------
function controleTaille() {
  const fichiers = walk(join(V3, "app"));
  let total = 0, max = { p: "", o: 0 };
  for (const f of fichiers) {
    const o = statSync(f).size;
    total += o;
    if (o > max.o) max = { p: relative(RACINE, f), o };
  }
  const LIMITE_TOTAL = 2.5 * 1024 * 1024;
  const LIMITE_FICHIER = 1024 * 1024;
  const ok = total <= LIMITE_TOTAL && max.o <= LIMITE_FICHIER;
  controle("taille-bundle — v3/app ≤ 2,5 Mo au total, ≤ 1 Mo par fichier",
    ok, "total " + (total / 1048576).toFixed(2) + " Mo, plus gros : " + max.p + " (" + (max.o / 1024).toFixed(0) + " Ko)");
}

// ---------- 8. vue publique (public/) : autonome, dépôt par share ----------
// La vue publique du mis en cause vit sous public/ sans dépendance au
// bundle du back-office : syntaxe vérifiée sans import réel (effets DOM),
// autonomie vis-à-vis de v3, aucune écriture par le plugin API (niveau
// full exigé par la lecture multi-tables, jeton d'accès limité à
// readOnly pour les téléchargements). L'unique écriture est le dépôt de
// pièces : elle passe par un share Grist publié sur la table Depots
// (création seule, jamais de lecture) et reste en quarantaine jusqu'à
// l'examen du secrétariat. Aucun emoji dans l'interface.
function controlePublic() {
  const erreurs = [];
  const BS = String.fromCharCode(92);
  const attendus = ["public/index.html", "public/styles.css", "public/app.js", "public/vendor/grist-plugin-api.js"];
  for (const f of attendus) {
    if (!existsSync(join(RACINE, f))) erreurs.push("fichier manquant : " + f);
  }
  if (erreurs.length) {
    controle("vue-publique — page autonome, lecture seule, sans emoji", false, erreurs.join(" | "));
    return;
  }
  try {
    execFileSync(process.execPath, ["--check", join(RACINE, "public", "app.js")], { stdio: "pipe" });
  } catch (e) {
    erreurs.push("syntaxe public/app.js : " + String(e.stderr || e));
  }
  const src = readFileSync(join(RACINE, "public", "app.js"), "utf8");
  if (/\.\.\/v3|v3\/app/.test(src)) erreurs.push("public/app.js dépend du bundle du back-office (référence v3)");
  if (!src.includes('requiredAccess: "full"')) erreurs.push("requiredAccess full absent : le niveau read table de Grist 1.7.22 ne lit que la table liee a la section, insuffisant pour les quatre tables Pub_ ; la frontiere reste l ACL");
  // Le jeton d'accès sert uniquement aux URL de téléchargement des pièces et
  // actes publiés : il est exigé readOnly, toute écriture reste interdite.
  if (/applyUserActions|allowSelectBy/.test(src) || /getAccessToken(?!\s*\(\s*\{\s*readOnly\s*:\s*true\s*\}\s*\))/.test(src)) erreurs.push("écriture ou jeton d'accès non readOnly dans la vue publique");
  const reEmoji = new RegExp("[" + BS + "u{1F300}-" + BS + "u{1FAFF}" + BS + "u{2600}-" + BS + "u{27BF}" + BS + "u{FE0F}]", "u");
  for (const f of walk(join(RACINE, "public"))) {
    const rel = relative(RACINE, f);
    if (rel.includes("/vendor/")) continue;
    if (!/\.(js|html|css)$/.test(rel)) continue;
    const c = readFileSync(f, "utf8");
    const m = reEmoji.exec(c);
    if (m) erreurs.push(rel + " : emoji dans l'interface (" + m[0] + ")");
  }
  controle("vue-publique — page autonome, lecture seule, sans emoji", erreurs.length === 0, erreurs.join(" | "));
}

// ---------- main ----------
async function main() {
  console.log("=== audit grist-sd-agri v3 — " + new Date().toISOString() + " ===");
  await controleSyntaxe();
  controlePerso();
  controleDocsDev();
  controleSchema();
  controleAria();
  controleContraste();
  controleTaille();
  controlePublic();
  const echoues = resultats.filter((r) => !r.ok);
  console.log("=== " + resultats.length + " contrôles, " + echoues.length + " échec(s) ===");
  process.exit(echoues.length ? 1 : 0);
}

main().catch((e) => { console.error("AUDIT EN ERREUR : " + (e && e.stack || e)); process.exit(2); });
