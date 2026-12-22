// Cérès — vue publique : l'espace du mis en cause. Page autonome en
// lecture seule, sans dépendance au bundle du back-office : elle peut
// évoluer sans risque pour lui. En mode widget, seule la lecture des
// quatre tables de publication est demandée (requiredAccess "full" : lire
// plusieurs tables exige ce niveau en Grist 1.7.22 ; l ACL reste la frontière
// table") : aucune écriture, aucun jeton d'accès, aucun sélecteur de
// rôle. Les ACL du document restent la vraie frontière : cette page
// n'affiche jamais les colonnes techniques (Cle_habilitation,
// Email_compte, Qualite, Actif) ni rien qui sorte des lignes autorisées.
// Mode démonstration (?demo=1) : données entièrement fictives, sans réseau.

"use strict";

const DEMO = new URLSearchParams(location.search).get("demo") === "1";
const AUJOURDHUI = new Date().toISOString().slice(0, 10);

/* ---------- outillage DOM ---------- */

function h(tag, attrs) {
  const el = document.createElement(tag);
  for (const [cle, val] of Object.entries(attrs || {})) {
    if (val === null || val === undefined || val === false) continue;
    if (cle === "class") el.className = val;
    else if (cle === "text") el.textContent = val;
    else if (cle === "html") el.innerHTML = val;
    else if (cle.indexOf("on") === 0 && typeof val === "function") {
      el.addEventListener(cle.slice(2), val);
    } else el.setAttribute(cle, val === true ? "" : String(val));
  }
  for (let i = 2; i < arguments.length; i++) ajoute(el, arguments[i]);
  return el;
}

function ajoute(parent, enfant) {
  if (enfant === null || enfant === undefined || enfant === false) return;
  if (Array.isArray(enfant)) { enfant.forEach((e) => ajoute(parent, e)); return; }
  parent.appendChild(typeof enfant === "string" ? document.createTextNode(enfant) : enfant);
}

function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function annonce(message) {
  const zone = document.getElementById("sr-live");
  if (zone) { zone.textContent = ""; zone.textContent = message; }
}

let toastDelai = null;
function toast(message) {
  document.querySelectorAll(".toast").forEach((t) => t.remove());
  const el = h("div", { class: "toast", role: "status" }, message);
  document.body.append(el);
  if (toastDelai) clearTimeout(toastDelai);
  toastDelai = setTimeout(() => el.remove(), 4000);
}

/* ---------- icônes vectorielles (aucun emoji dans l'interface) ---------- */

const CHEMINS = {
  doc: "M4 2.5h4.6L12 5.9v7.6H4z M8.6 2.5v3.4H12 M6 8.2h4 M6 10.6h4",
  calendrier: "M3 5.5h10v7.5H3z M3 8h10 M5.5 3.5v3 M10.5 3.5v3",
  recherche: "M7 12.4a5.4 5.4 0 1 0 0-10.8 5.4 5.4 0 0 0 0 10.8z M10.9 10.9l2.6 2.6",
  fermer: "M4 4l8 8 M12 4l-8 8",
  aide: "M5.6 6a2.4 2.4 0 1 1 3.5 2.2c-.7.4-1.1.9-1.1 1.7 M8 12.4v.3",
  check: "M3 8.4l3.3 3.3L13 4.8",
  utilisateur: "M8 8a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2z M3.4 13.4c.5-2.3 2.4-3.4 4.6-3.4s4.1 1.1 4.6 3.4",
  bouclier: "M8 2.4l4.4 1.6v3.4c0 2.8-1.8 4.9-4.4 5.8-2.6-.9-4.4-3-4.4-5.8V4z M6.2 8l1.3 1.3 2.3-2.6",
  copie: "M6 3.5h6.5v6.5H6z M3.5 6v6.5H10",
  horloge: "M8 13.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11z M8 5v3l2 1.4",
  info: "M8 13.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11z M8 7.4v3 M8 5v.2",
  dossier: "M2.5 4.5h4l1.2 1.6h5.8v6.4h-11z",
  telecharger: "M8 2.5v7.2 M5 7l3 3 3-3 M3 11.5v2h10v-2",
};

function icone(nom, taille) {
  const t = taille || 16;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", t);
  svg.setAttribute("height", t);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.6");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", CHEMINS[nom] || "");
  svg.append(path);
  return svg;
}

/* ---------- logo Cérès (épi de blé, validé en maquette) ---------- */

function logoCeres(taille) {
  const t = taille || 34;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 32 32");
  svg.setAttribute("width", t);
  svg.setAttribute("height", t);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2.2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  for (const d of ["M16 29V14", "M9.8 17 16 11.4 22.2 17", "M9.8 11.6 16 6 22.2 11.6", "M16 2.6V5.4"]) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

/* ---------- données ---------- */

// Démo : dates relatives pour que la démonstration vive toujours au présent.
function jour(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

// Fixture fictive : ce que le secrétariat publierait pour un dossier de
// démonstration (Jean PLOUFFE, IAV Valmont). Aucune donnée réelle.
const FIXTURE = {
  habilitations: [
    { Cle_habilitation: "S2-P1", Email_compte: "jean.plouffe@iav-valmont.fr", Qualite: "Mis en cause", Actif: true, Numero_affaire: "IAV-2026-002", Prenom: "Jean", NOM: "PLOUFFE", Etape: "Notifiée" },
  ],
  evenements: [
    { Cle_habilitation: "S2-P1", Type: "etape", Ordre: 1, Titre: "Pré-saisine", Date: null, Etape: "Pré-saisine", Detail: "" },
    { Cle_habilitation: "S2-P1", Type: "etape", Ordre: 2, Titre: "Poursuite décidée", Date: null, Etape: "Poursuite décidée", Detail: "" },
    { Cle_habilitation: "S2-P1", Type: "etape", Ordre: 3, Titre: "Saisine", Date: null, Etape: "Saisine", Detail: "" },
    { Cle_habilitation: "S2-P1", Type: "etape", Ordre: 4, Titre: "Communication", Date: null, Etape: "Communication", Detail: "" },
    { Cle_habilitation: "S2-P1", Type: "etape", Ordre: 5, Titre: "Instruction", Date: null, Etape: "Instruction", Detail: "" },
    { Cle_habilitation: "S2-P1", Type: "etape", Ordre: 6, Titre: "Examen", Date: null, Etape: "Examen", Detail: "" },
    { Cle_habilitation: "S2-P1", Type: "etape", Ordre: 7, Titre: "Délibéré", Date: null, Etape: "Délibéré", Detail: "" },
    { Cle_habilitation: "S2-P1", Type: "etape", Ordre: 8, Titre: "Décision rendue", Date: null, Etape: "Décision rendue", Detail: "" },
    { Cle_habilitation: "S2-P1", Type: "etape", Ordre: 9, Titre: "Notifiée", Date: null, Etape: "Notifiée", Detail: "" },
    { Cle_habilitation: "S2-P1", Type: "etape", Ordre: 10, Titre: "Appel", Date: null, Etape: "Appel", Detail: "" },
    { Cle_habilitation: "S2-P1", Type: "etape", Ordre: 11, Titre: "Terminée", Date: null, Etape: "Terminée", Detail: "" },
    { Cle_habilitation: "S2-P1", Type: "acte", Ordre: 3, Titre: "Saisine", Date: jour(-60), Etape: "Saisine", Detail: "Saisine du président de section" },
    { Cle_habilitation: "S2-P1", Type: "acte", Ordre: 6, Titre: "Séance", Date: jour(-5), Etape: "Examen", Detail: "Examen au fond de l'affaire" },
    { Cle_habilitation: "S2-P1", Type: "acte", Ordre: 8, Titre: "Décision", Date: jour(-5), Etape: "Décision rendue", Detail: "Avertissement" },
    { Cle_habilitation: "S2-P1", Type: "acte", Ordre: 9, Titre: "Notification", Date: jour(-3), Etape: "Notifiée", Detail: "Notification LRAR" },
    { Cle_habilitation: "S2-P1", Type: "seance", Ordre: 6, Titre: "Séance d'examen", Date: jour(-5), Etape: "Examen", Detail: "09:00 — Salle du conseil" },
  ],
  documents: [
    { Cle_habilitation: "S2-P1", Nom: "Décision définitive", Objet: "Décision sur les poursuites", Categorie: "Décision", Statut: "Signé", Date: jour(-5), Fichier: ["L", 9001] },
    { Cle_habilitation: "S2-P1", Nom: "PV de fraude", Objet: "Pièce du dossier — Dirigeant/PV", Categorie: "PV", Statut: "Pièce du dossier", Date: jour(-60), Fichier: ["L", 9002] },
  ],
  parametres: [
    { Cle: "contact", Valeur: "Secrétariat de la section disciplinaire" },
    { Cle: "courriel", Valeur: "section.disciplinaire@iav-valmont.fr" },
    { Cle: "mention_synthese", Valeur: "Cette synthèse ne remplace pas les courriers officiels : seules les notifications écrites font foi." },
    { Cle: "aide", Valeur: "Cet espace présente l'avancement de la procédure disciplinaire vous concernant. Il est en lecture seule : pour toute question, contactez le secrétariat." },
  ],
};

// Mode widget : lecture seule des quatre tables de publication. La
// normalise() accepte les deux formes de fetchTable (liste de lignes
// ou dictionnaire) et les enregistrements à plat ou sous "fields".
function normalise(rows) {
  // fetchTable renvoie un dictionnaire orienté colonnes {colonne: [valeurs]} :
  // on le transpose en liste d enregistrements à plat (le format attendu
  // par le reste de la vue, qui accepte aussi des lignes {id, fields}).
  if (rows && !Array.isArray(rows) && typeof rows === "object") {
    const colonnes = Object.keys(rows);
    const n = (rows.id || []).length;
    const lignes = [];
    for (let i = 0; i < n; i++) {
      const r = {};
      for (const c of colonnes) r[c] = rows[c][i];
      lignes.push(r);
    }
    rows = lignes;
  }
  const plats = (rows || [])
    .map((r) => (r && typeof r === "object" && r.fields) ? r.fields : r)
    .filter((r) => r && typeof r === "object");
  // Grist livre les dates en secondes écoulées : la vue travaille en ISO.
  for (const r of plats) {
    if (typeof r.Date === "number" && r.Date > 0) {
      r.Date = new Date(r.Date * 1000).toISOString().slice(0, 10);
    }
  }
  return plats;
}

async function chargeDonnees() {
  if (DEMO) return FIXTURE;
  // Le plugin API est un bundle UMD charge en script classique par
  // index.html (il definit window.grist) : un import ESM n expose rien.
  const grist = globalThis.grist;
  if (!grist || typeof grist.ready !== "function") throw new Error("plugin API Grist absent");
  // Niveau "full" requis : en Grist 1.7.22, le niveau "read table" ne
  // donne acces qu a la table liee a la section (API View), or cette vue
  // lit quatre tables Pub_. Le code reste strictement lecteur : aucune
  // ecriture, aucun jeton d acces ; la vraie frontiere est l ACL
  // du document, qui ne laisse a chaque compte que ses propres lignes.
  await grist.ready({ requiredAccess: "full" });
  const lit = (table) => grist.docApi.fetchTable(table).then(normalise);
  const [habilitations, evenements, documents, parametres] = await Promise.all([
    lit("Pub_Habilitations"), lit("Pub_Evenements"), lit("Pub_Documents"), lit("Pub_Parametres"),
  ]);
  return { habilitations, evenements, documents, parametres };
}

/* ---------- état et lectures groupées ---------- */

const etat = { cle: null, q: "" };
let donnees = null;

function parametre(cle) {
  const r = (donnees.parametres || []).find((p) => p.Cle === cle);
  return r ? String(r.Valeur || "") : "";
}

function habilitationsActives() {
  return (donnees.habilitations || []).filter((r) => r.Actif === true);
}

function groupe(cle) {
  const hab = (donnees.habilitations || []).find((r) => r.Cle_habilitation === cle) || {};
  const evts = (donnees.evenements || []).filter((r) => r.Cle_habilitation === cle);
  const docs = (donnees.documents || []).filter((r) => r.Cle_habilitation === cle);
  return { hab, evts, docs };
}

function etapes(g) {
  return g.evts.filter((e) => e.Type === "etape")
    .sort((a, b) => (a.Ordre || 0) - (b.Ordre || 0));
}

function actes(g) {
  return g.evts.filter((e) => e.Type === "acte")
    .sort((a, b) => String(a.Date || "").localeCompare(String(b.Date || "")));
}

function seances(g) {
  return g.evts.filter((e) => e.Type === "seance")
    .sort((a, b) => String(a.Date || "").localeCompare(String(b.Date || "")));
}

// Une étape est franchie quand un acte (ou une séance) de cette étape
// porte une date passée ; la première non franchie est l'étape courante.
function etapesFranchies(g) {
  const faites = new Set();
  for (const e of g.evts) {
    if ((e.Type === "acte" || e.Type === "seance") && e.Etape && e.Date && String(e.Date) <= AUJOURDHUI) {
      faites.add(e.Etape);
    }
  }
  return faites;
}

/* ---------- modale (accessible : Échap, focus, retour) ---------- */

function modal(titre, corps) {
  const precedent = document.activeElement;
  const ferme = () => {
    const fond = document.querySelector(".modal-fond");
    if (fond) fond.remove();
    document.removeEventListener("keydown", auClavier, true);
    if (precedent && typeof precedent.focus === "function") precedent.focus();
  };
  const btnX = h("button", {
    class: "btn btn-secondaire btn-icone", type: "button",
    "aria-label": "Fermer la fenêtre", title: "Fermer (Échap)",
    onclick: ferme,
  }, icone("fermer"));
  const fond = h("div", {
    class: "modal-fond",
    onclick: (ev) => { if (ev.target === fond) ferme(); },
  },
    h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": titre },
      h("div", { class: "modal-titre" }, h("h3", { text: titre }), btnX),
      corps));
  function auClavier(ev) {
    if (ev.key === "Escape") { ev.preventDefault(); ferme(); }
  }
  document.addEventListener("keydown", auClavier, true);
  document.body.append(fond);
  const premier = fond.querySelector("button");
  if (premier) premier.focus();
  return ferme;
}

function modaleAide() {
  const texte = parametre("aide") ||
    "Cet espace présente l'avancement de la procédure disciplinaire vous concernant. Il est en lecture seule.";
  modal("Aide", h("div", {},
    h("p", { text: texte }),
    h("p", { class: "muted petit" },
      "Contact : " + (parametre("contact") || "le secrétariat de la section disciplinaire") +
      (parametre("courriel") ? " — " + parametre("courriel") : ""))));
}

/* ---------- rendu : bandeau, onglets, pied ---------- */

function rendBandeau() {
  const b = document.getElementById("bandeau");
  b.replaceChildren();
  const logo = logoCeres(34);
  logo.classList.add("logo");
  b.append(
    logo,
    h("div", {},
      h("p", { class: "titre", text: "Cérès : suivi de dossier" }),
      h("p", { class: "sous-titre", text: "Espace réservé aux personnes concernées, en lecture seule" })),
    h("div", { class: "badges" },
      h("span", { class: "badge badge-brand" }, icone("utilisateur"), "Espace personnel"),
      h("span", { class: "badge badge-neutre" }, icone("bouclier"), "Lecture seule")),
    h("div", { class: "actions-aide" },
      h("button", {
        class: "btn btn-secondaire btn-petit", type: "button", id: "btn-aide",
        "aria-label": "Ouvrir l'aide", onclick: modaleAide,
      }, icone("aide"), "Aide")));
  if (DEMO) {
    const barre = document.getElementById("barre-demo");
    barre.hidden = false;
  }
}

/* ---------- téléchargements : le fichier suit la ligne publiée ---------- */

// L'ACL reste la vraie frontière : la page ne voit que les lignes de la
// clé d'habilitation (filtre côté serveur par jeton), donc le téléchargement
// unitaire comme l'archive ne contiennent, par construction, que les
// fichiers des lignes autorisées.

const TABLE_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(octets) {
  let c = 0xffffffff;
  for (let i = 0; i < octets.length; i++) c = TABLE_CRC[(c ^ octets[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dateDos(d = new Date()) {
  const annee = Math.max(1980, d.getFullYear());
  const date = ((annee - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const heure = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  return { date, heure };
}

// Archive .zip minimale, méthode STORE, noms UTF-8 (recopiée du module zip
// du back-office : la page publique reste autonome, sans bundle).
function construitZip(entrees) {
  const enc = new TextEncoder();
  const { date, heure } = dateDos();
  const locales = [];
  const centrales = [];
  let offset = 0;
  for (const e of entrees) {
    const nom = enc.encode(e.nom);
    const donnees = e.bytes instanceof Uint8Array ? e.bytes : enc.encode(String(e.bytes));
    const crc = crc32(donnees);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, heure, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, donnees.length, true);
    local.setUint32(22, donnees.length, true);
    local.setUint16(26, nom.length, true);
    local.setUint16(28, 0, true);
    locales.push(new Uint8Array(local.buffer), nom, donnees);
    const centrale = new DataView(new ArrayBuffer(46));
    centrale.setUint32(0, 0x02014b50, true);
    centrale.setUint16(4, 20, true);
    centrale.setUint16(6, 20, true);
    centrale.setUint16(8, 0x0800, true);
    centrale.setUint16(10, 0, true);
    centrale.setUint16(12, heure, true);
    centrale.setUint16(14, date, true);
    centrale.setUint32(16, crc, true);
    centrale.setUint32(20, donnees.length, true);
    centrale.setUint32(24, donnees.length, true);
    centrale.setUint16(28, nom.length, true);
    centrale.setUint32(42, offset, true);
    centrales.push(new Uint8Array(centrale.buffer), nom);
    offset += 30 + nom.length + donnees.length;
  }
  const tailleCentrale = centrales.reduce((n, b) => n + b.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true);
  fin.setUint16(8, entrees.length, true);
  fin.setUint16(10, entrees.length, true);
  fin.setUint32(12, tailleCentrale, true);
  fin.setUint32(16, offset, true);
  return new Blob([...locales, ...centrales, new Uint8Array(fin.buffer)], { type: "application/zip" });
}

// Identifiant d'attachement Grist : ["L", id] ou id selon la forme lue.
function idFichier(fichier) {
  if (Array.isArray(fichier)) return fichier[fichier.length - 1];
  return fichier;
}

// URL de téléchargement d'un attachement : jeton d'accès en lecture seule,
// base réelle du document (0.0.0.0 en local devient l'hôte vu du navigateur).
async function urlTelechargement(fichier) {
  const id = idFichier(fichier);
  if (DEMO) return null;
  const grist = globalThis.grist;
  const tok = await grist.getAccessToken({ readOnly: true });
  let hote = "";
  try { hote = new URL(document.referrer).hostname; } catch { /* page ouverte hors iframe */ }
  const base = tok.baseUrl.replace("0.0.0.0", hote || location.hostname);
  return base + "/attachments/" + id + "/download?auth=" + encodeURIComponent(tok.token);
}

async function octetsFichier(fichier, nom) {
  if (DEMO) return new TextEncoder().encode("Fichier de démonstration : " + nom);
  const rep = await fetch(await urlTelechargement(fichier));
  if (!rep.ok) throw new Error("HTTP " + rep.status);
  return new Uint8Array(await rep.arrayBuffer());
}

function poseTelechargement(blob, nom) {
  const obj = URL.createObjectURL(blob);
  const a = h("a", { href: obj, download: nom });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(obj), 30000);
}

async function telechargeFichier(d) {
  try {
    const nom = (d.Nom || "document") + (String(d.Statut || "").indexOf("Pièce") === 0 ? "" : ".pdf");
    if (DEMO) { toast("Téléchargement simulé en démonstration : " + nom); return; }
    poseTelechargement(new Blob([await octetsFichier(d.Fichier, d.Nom)], { type: "application/octet-stream" }), nom);
    toast("Téléchargement lancé : " + nom);
  } catch (e) {
    toast("Téléchargement impossible (" + String(e) + "). Contactez le secrétariat.");
  }
}

// Le dossier complet en une archive : uniquement les lignes de la clé
// (donc de l'ACL) qui portent un fichier, plus un bordereau récapitulatif.
async function telechargeZip(g) {
  try {
    const avecFichier = g.docs.filter((d) => d.Fichier);
    if (!avecFichier.length) { toast("Aucun fichier téléchargeable pour l'instant."); return; }
    const entrees = [];
    for (const d of avecFichier) {
      entrees.push({ nom: (d.Nom || "document").replace(/[/]/g, "-"), bytes: await octetsFichier(d.Fichier, d.Nom) });
    }
    const bordereau = String.fromCharCode(0xfeff) + g.docs.map((d) =>
      [(d.Nom || "").replace(/;/g, ","), (d.Statut || "").replace(/;/g, ","), d.Date || ""].join(";")).join("\r\n");
    entrees.push({ nom: "Bordereau.csv", bytes: new TextEncoder().encode(bordereau) });
    poseTelechargement(construitZip(entrees), "Dossier " + (g.hab.Numero_affaire || "") + ".zip");
    if (DEMO) toast("Archive de démonstration : " + entrees.length + " entrées.");
    else toast("Archive prête : " + entrees.length + " fichiers.");
  } catch (e) {
    toast("Archive impossible (" + String(e) + "). Contactez le secrétariat.");
  }
}

function rendPied() {
  const p = document.getElementById("pied");
  p.replaceChildren(
    logoCeres(18),
    h("span", { text: "Cérès — suivi de dossier disciplinaire. Espace en lecture seule : il ne remplace pas les courriers officiels." }));
}

/* ---------- rendu : contenu ---------- */

function rendContenu() {
  const cont = document.getElementById("contenu");
  const actives = habilitationsActives();
  if (!actives.length) {
    cont.replaceChildren(
      h("section", { class: "carte" },
        h("h2", { text: "Aucun dossier accessible" }),
        h("p", {},
          "Aucun dossier ne vous est actuellement ouvert. Si vous attendez un accès, contactez " +
          (parametre("contact") || "le secrétariat de la section disciplinaire") + "."),
        parametre("courriel")
          ? h("p", { class: "muted petit", text: "Courriel : " + parametre("courriel") })
          : null));
    return;
  }
  if (!etat.cle || !actives.some((r) => r.Cle_habilitation === etat.cle)) {
    etat.cle = actives[0].Cle_habilitation;
  }
  cont.replaceChildren();
  if (actives.length > 1) {
    const sel = h("select", {
      "aria-label": "Choisir le dossier à afficher",
      onchange: (ev) => { etat.cle = ev.target.value; rendContenu(); },
    }, actives.map((r) => h("option", {
      value: r.Cle_habilitation,
      selected: r.Cle_habilitation === etat.cle ? true : null,
    }, "Dossier " + (r.Numero_affaire || ""))));
    cont.append(h("div", { class: "selecteur-dossier" },
      h("label", { class: "petit muted", for: null, text: "Dossier :" }), sel));
  }
  const g = groupe(etat.cle);
  // Page unique : la chronologie de l'affaire à gauche, le dossier à
  // droite. Pas d'onglets : tout tient sur un écran.
  cont.append(h("div", { class: "page-unique" },
    h("div", { class: "col-chronologie" },
      carteAffaire(g),
      blocChronologie(g),
      blocSeances(g)),
    h("div", { class: "col-dossier" },
      blocDossier(g))));
}

function carteAffaire(g) {
  const nom = [g.hab.Prenom, g.hab.NOM].filter(Boolean).join(" ");
  return h("section", { class: "carte carte-affaire", id: "carte-affaire" },
    h("div", { class: "ligne-titre" },
      h("span", { class: "numero", text: "Dossier " + (g.hab.Numero_affaire || "") }),
      nom ? h("span", { class: "muted", text: nom }) : null),
    g.hab.Etape
      ? h("p", { class: "etape-courante" },
          "Étape actuelle : ", h("strong", { text: g.hab.Etape }))
      : null);
}

// (L'ancienne synthèse à onglets a laissé place à la page unique :
// chronologie à gauche, dossier à droite. L'étape courante reste
// affichée par la carte d'affaire.)

function blocChronologie(g) {
  const liste = actes(g);
  return h("section", { class: "carte", id: "carte-chronologie" },
    h("h2", { text: "Chronologie de la procédure" }),
    liste.length
      ? h("ul", { class: "timeline", id: "timeline" },
          liste.map((a) => h("li", {},
            h("span", { class: "tl-date", text: fmtDate(a.Date) }),
            h("p", { class: "titre-evt", text: a.Titre || "Acte" }),
            a.Detail ? h("p", { class: "detail", text: a.Detail }) : null)))
      : h("p", { class: "vide", text: "Aucun acte publié pour l'instant." }));
}

// Le dossier : les pièces et actes publiés, chacun téléchargeable quand le
// fichier suit la ligne, plus l'archive complète (uniquement les fichiers
// des lignes autorisées par l'ACL de la clé).
function blocDossier(g) {
  const tous = g.docs;
  const q = etat.q.trim().toLowerCase();
  const visibles = tous.filter((d) =>
    !q || ((d.Nom || "") + " " + (d.Objet || "")).toLowerCase().includes(q));
  const telechargeurs = tous.filter((d) => d.Fichier).length;
  return h("section", { class: "carte", id: "carte-documents" },
    h("h2", { text: "Dossier" }),
    h("div", { class: "outils-docs" },
      h("input", {
        type: "search", id: "recherche-doc", placeholder: "Rechercher dans le dossier…",
        "aria-label": "Rechercher dans le dossier",
        value: etat.q,
        oninput: (ev) => {
          etat.q = ev.target.value;
          // La recherche rafraîchit la seule colonne dossier, sans
          // perdre le focus du champ.
          const col = document.querySelector(".col-dossier");
          if (col) col.replaceChildren(blocDossier(g));
          const inp = document.getElementById("recherche-doc");
          if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
        },
      }),
      telechargeurs
        ? h("button", {
            class: "btn btn-petit", type: "button", id: "btn-zip",
            title: "Télécharger tous les fichiers autorisés dans une archive",
            onclick: () => telechargeZip(g),
          }, icone("dossier"), "Tout télécharger (.zip)")
        : null),
    tous.length
      ? (visibles.length
        ? h("ul", { class: "liste-docs", id: "liste-docs" },
            visibles.map((d) => h("li", {},
              h("span", { class: "marque" }, icone(d.Fichier ? "doc" : "horloge")),
              h("div", { class: "corps" },
                h("p", { class: "nom-doc", text: d.Nom || "Document" }),
                d.Objet ? h("p", { class: "muted petit", text: d.Objet }) : null,
                h("div", { class: "meta" },
                  d.Categorie ? h("span", { class: "badge badge-brand", text: d.Categorie }) : null,
                  d.Statut ? h("span", { class: "badge badge-neutre", text: d.Statut }) : null,
                  d.Date ? h("span", { class: "muted petit", text: fmtDate(d.Date) }) : null)),
              h("div", { class: "actions-doc" },
                h("button", {
                  class: "btn btn-secondaire btn-petit", type: "button",
                  "aria-label": "Détails du document " + (d.Nom || ""),
                  onclick: () => modaleApercu(d),
                }, icone("recherche"), "Détails"),
                d.Fichier
                  ? h("button", {
                      class: "btn btn-petit", type: "button",
                      "aria-label": "Télécharger " + (d.Nom || "le document"),
                      onclick: () => telechargeFichier(d),
                    }, icone("telecharger"), "Télécharger")
                  : null))))
        : h("p", { class: "vide", id: "aucun-doc", text: "Aucun document ne correspond à votre recherche." }))
      : h("p", { class: "vide", text: "Aucun document communicable pour l'instant. Les pièces et actes signés paraîtront ici dès leur publication." }));
}

function modaleApercu(d) {
  modal("Aperçu — " + (d.Nom || "Document"), h("div", {},
    h("dl", { class: "def-liste" },
      h("dt", { text: "Objet" }), h("dd", { text: d.Objet || "—" }),
      h("dt", { text: "Catégorie" }), h("dd", { text: d.Categorie || "—" }),
      h("dt", { text: "Statut" }), h("dd", { text: d.Statut || "—" }),
      h("dt", { text: "Date" }), h("dd", { text: d.Date ? fmtDate(d.Date) : "—" })),
    d.Fichier
      ? h("button", {
          class: "btn", type: "button",
          onclick: () => telechargeFichier(d),
        }, icone("telecharger"), "Télécharger")
      : h("p", { class: "notice" },
          icone("info"), " Aucune copie n'est encore téléchargeable : le document vous est notifié par courrier dès qu'il est signé.")));
}

function blocSeances(g) {
  const toutes = seances(g);
  const passees = toutes.filter((s) => s.Date && String(s.Date) <= AUJOURDHUI);
  const futures = toutes.filter((s) => !s.Date || String(s.Date) > AUJOURDHUI);
  const bloc = (titre, liste, videTexte, idBloc) => h("div", {},
    h("h3", { text: titre }),
    liste.length
      ? h("ul", { class: "timeline", id: idBloc },
          liste.map((s) => h("li", {},
            h("span", { class: "marque" }, icone("calendrier")),
            h("div", {},
              h("p", { class: "titre-evt", text: s.Titre || "Séance" }),
              s.Detail ? h("p", { class: "detail", text: s.Detail }) : null),
            h("span", { class: "date", text: fmtDate(s.Date) }))))
      : h("p", { class: "vide", text: videTexte }));
  return h("section", { class: "carte bloc-seances", id: "carte-seance" },
    h("h2", { text: "Séance d'examen" }),
    h("p", { class: "muted petit" },
      "La séance est l'audience au cours de laquelle la section examine l'affaire. Vous avez été convoqué par courrier : les horaires et le lieu notifiés par courrier font foi."),
    bloc("Séances à venir", futures, "Aucune séance programmée pour l'instant.", "seances-futures"),
    bloc("Séances tenues", passees, "Aucune séance tenue pour l'instant.", "seances-passees"));
}

// (Les informations personnelles et la confidentialité vivent désormais
// dans la carte d'affaire et la modale d'aide : la page reste unique.)

/* ---------- amorçage ---------- */

async function demarre() {
  try {
    donnees = await chargeDonnees();
  } catch (e) {
    const cont = document.getElementById("contenu");
    cont.replaceChildren(
      h("section", { class: "carte" },
        h("h2", { text: "Espace indisponible" }),
        h("p", {}, "Le dossier n'a pas pu être chargé. Réouvrez la page depuis votre espace Grist ou contactez le secrétariat."),
        h("p", { class: "muted petit", text: String(e) })));
    return;
  }
  rendBandeau();
  rendContenu();
  rendPied();
}

demarre();
