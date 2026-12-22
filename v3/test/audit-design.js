#!/usr/bin/env node
// Audit design system v2 — garde-fou des échelles et des jetons.
//
// Vérifie que les feuilles de style de v3/app/styles respectent le
// design system arrêté le 22/12/2026 :
//   1. jetons présents  — espacement, hauteurs, rayons, élévation, typo,
//      couleurs de surcharge (thèmes clair et sombre) ;
//   2. élévation        — z-index uniquement via var(--z-*) ;
//   3. couleurs         — aucun hexadécimal hors tokens.css, sauf dans
//      la zone « papier » de document.css (entre les marqueurs) ;
//   4. espacement       — gap (et row/column-gap) dans l'échelle
//      0 / normal / 4 / 8 / 12 / 16 / 24 / 32 px, ou var(--es-*) ;
//   5. typographie      — font-size par jeton var(--t-*), ou relative
//      (em, %), ou pt (papier), ou px >= 13 ; jamais de rem littéral ;
//   6. boutons          — .btn calé sur var(--h-standard) ou
//      var(--h-compact), texte sans retour à la ligne ;
//   8. dérive publique  — les jetons partagés avec public/styles.css
//      gardent exactement la même valeur (la page publique est
//      autonome, l'audit fait foi contre la dérive).
//
// Aucune dépendance : node v3/test/audit-design.js

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const STYLES = join(dirname(fileURLToPath(import.meta.url)), "..", "app", "styles");
const FEUILLES = ["tokens.css", "base.css", "navigation.css", "composants.css", "document.css"];
const ECHELLE_GAP = new Set(["0", "normal", "4px", "8px", "12px", "16px", "24px", "32px"]);

let echecs = 0;
function controle(nom, ok, detail) {
  if (ok) console.log("PASS — " + nom + (detail ? " — " + detail : ""));
  else { console.log("FAIL — " + nom + (detail ? " — " + detail : "")); echecs += 1; }
}
function lire(nom) { return readFileSync(join(STYLES, nom), "utf8"); }
// Commentaires remplacés par des espaces : longueur et sauts de ligne
// conservés, les indices restent valables sur le texte brut.
function sansCommentaires(txt) {
  return txt.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
}
function ligne(txt, idx) { return txt.slice(0, idx).split("\n").length; }

console.log("=== audit design system v2 — " + new Date().toISOString() + " ===");

// ---------- 1. jetons présents ----------
{
  const tokens = lire("tokens.css");
  const attends = [
    "--es-1", "--es-2", "--es-3", "--es-4", "--es-6", "--es-8",
    "--h-mini", "--h-compact", "--h-standard",
    "--rayon-xs", "--rayon-s", "--rayon-m",
    "--z-sticky", "--z-flottant", "--z-modale", "--z-combobox", "--z-toast",
    "--t-2xl", "--texte-inv", "--brand-hover", "--surlignage",
  ];
  const absents = attends.filter((j) => !tokens.includes(j + ":"));
  controle("jetons — échelles, élévation et couleurs de surcharge définis",
    absents.length === 0,
    absents.length ? "manquants : " + absents.join(", ") : attends.length + " jetons vérifiés");
}

// ---------- 2. élévation ----------
{
  const erreurs = [];
  for (const nom of FEUILLES) {
    if (nom === "tokens.css") continue;
    const brut = lire(nom);
    const texte = sansCommentaires(brut);
    for (const m of texte.matchAll(/z-index:\s*([^;}]+)/g)) {
      const val = m[1].trim();
      if (!/^var\(--z-[a-z-]+\)$/.test(val)) {
        erreurs.push(nom + ":" + ligne(brut, m.index) + " z-index: " + val);
      }
    }
  }
  controle("élévation — z-index uniquement via var(--z-*)", erreurs.length === 0, erreurs.join(" | "));
}

// ---------- 3. couleurs ----------
const brutDoc = lire("document.css");
const debutPapier = brutDoc.indexOf("Marqueur papier");
const finPapier = brutDoc.indexOf("/* fin du papier */");
controle("papier — marqueurs de zone présents dans document.css",
  debutPapier !== -1 && finPapier > debutPapier, "");
{
  const reHex = /#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
  const erreurs = [];
  for (const nom of ["base.css", "navigation.css", "composants.css"]) {
    const brut = lire(nom);
    const texte = sansCommentaires(brut);
    for (const m of texte.matchAll(reHex)) {
      erreurs.push(nom + ":" + ligne(brut, m.index) + " " + m[0]);
    }
  }
  const texte = sansCommentaires(brutDoc);
  for (const m of texte.matchAll(reHex)) {
    if (m.index < debutPapier || m.index > finPapier) {
      erreurs.push("document.css:" + ligne(brutDoc, m.index) + " " + m[0] + " hors zone papier");
    }
  }
  controle("couleurs — aucun hexadécimal hors tokens (papier excepté)",
    erreurs.length === 0, erreurs.join(" | "));
}

// ---------- 4. espacement ----------
{
  const erreurs = [];
  for (const nom of FEUILLES) {
    if (nom === "tokens.css") continue;
    const brut = lire(nom);
    const texte = sansCommentaires(brut);
    for (const m of texte.matchAll(/(?:row-gap|column-gap|gap):\s*([^;}]+)/g)) {
      if (nom === "document.css" && m.index > debutPapier && m.index < finPapier) continue;
      for (const val of m[1].trim().split(/[\s,]+/)) {
        if (val === "") continue;
        if (!ECHELLE_GAP.has(val) && !/^var\(--es-[0-9]\)$/.test(val)) {
          erreurs.push(nom + ":" + ligne(brut, m.index) + " gap: " + val);
        }
      }
    }
  }
  controle("espacement — gap dans l'échelle 4-32 px ou var(--es-*)",
    erreurs.length === 0, erreurs.join(" | "));
}

// ---------- 5. typographie ----------
{
  const erreurs = [];
  for (const nom of FEUILLES) {
    if (nom === "tokens.css") continue;
    const brut = lire(nom);
    const texte = sansCommentaires(brut);
    for (const m of texte.matchAll(/font-size:\s*([^;}]+)/g)) {
      const val = m[1].trim();
      let ok = false;
      if (/^var\(--t-/.test(val)) ok = true;
      else if (/rem/.test(val)) ok = false;
      else if (/em/.test(val) || /%/.test(val)) ok = true;
      else if (/pt$/.test(val)) ok = true;
      else if (val === "inherit" || val === "larger" || val === "smaller") ok = true;
      else {
        const px = /^([0-9.]+)px$/.exec(val);
        if (px && parseFloat(px[1]) >= 13) ok = true;
      }
      if (!ok) erreurs.push(nom + ":" + ligne(brut, m.index) + " font-size: " + val);
    }
  }
  controle("typographie — font-size par jeton, relative, pt ou px >= 13",
    erreurs.length === 0, erreurs.join(" | "));
}

// ---------- 6. boutons ----------
{
  const texte = sansCommentaires(lire("composants.css"));
  const m = /\.btn\s*\{[^}]*\}/.exec(texte);
  const ok = !!m
    && /white-space:\s*nowrap/.test(m[0])
    && /min-height:\s*var\(--h-(standard|compact)\)/.test(m[0]);
  controle("boutons — .btn sur var(--h-standard), texte sur une ligne", ok, "");
}

// ---------- 8. dérive publique ----------
{
  const jetonsRacine = (txt) => {
    const m = /:root\s*\{([^}]*)\}/.exec(txt);
    const out = new Map();
    if (!m) return out;
    for (const d of m[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
      out.set(d[1], d[2].trim().replace(/\s+/g, " ").toLowerCase());
    }
    return out;
  };
  const v3 = jetonsRacine(lire("tokens.css"));
  const pub = jetonsRacine(readFileSync(join(STYLES, "..", "..", "..", "public", "styles.css"), "utf8"));
  const derive = [];
  for (const [nom, val] of pub) {
    if (v3.has(nom) && v3.get(nom) !== val) {
      derive.push(nom + " : public " + val + " != v3 " + v3.get(nom));
    }
  }
  controle("dérive publique — jetons partagés identiques dans public/styles.css",
    derive.length === 0, derive.join(" | "));
}

console.log("=== " + (7 + 1) + " contrôles, " + echecs + " échec(s) ===");
if (echecs > 0) process.exit(1);
