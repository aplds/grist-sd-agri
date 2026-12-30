// Cérès — vue publique : l'espace de la personne concernée. Page autonome
// en lecture seule, sans dépendance au bundle du back-office : elle peut
// évoluer sans risque pour lui. En mode widget, seule la lecture des
// quatre tables de publication est demandée (requiredAccess "full" : lire
// plusieurs tables exige ce niveau en Grist 1.7.22 ; l ACL reste la frontière
// table"). Aucune écriture par le plugin API : le jeton d'accès est
// exclusivement readOnly (téléchargements et aperçus). Une seule écriture
// existe, le dépôt de pièces par les personnes concernées (mis en cause,
// victime, administration) : elle passe par un share Grist publié sur la
// table Depots, qui ne donne que la création de lignes, jamais la moindre
// lecture. Le jeton du lien personnel accompagne le dépôt (paramètre de
// lien jeton_) : le secrétariat voit chaque pièce en quarantaine et
// décide seul de sa communication au dossier.
// Les ACL du document restent la vraie frontière : cette page n'affiche
// jamais les colonnes techniques (Cle_habilitation, Email_compte, Jeton,
// Actif) ni rien qui sorte des lignes autorisées. La qualité de la personne
// (Qualite : « Mis en cause », « Victime »...) est affichée dans le bandeau :
// c'est son propre rôle dans l'affaire, l'ACL laisse cette colonne lisible
// au lien personnel. Mode démonstration (?demo=1) : données entièrement
// fictives, la page génère de vrais PDF de démonstration, téléchargeables
// et prévisualisables comme en production.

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
    { Cle_habilitation: "S2-P1", Email_compte: "jean.plouffe@iav-valmont.fr", Qualite: "Mis en cause", Actif: true, Numero_affaire: "IAV-2026-002", Prenom: "Jean", NOM: "PLOUFFE", Etape: "Notifiée", Nom_affaire: "Directrice générale c/ PLOUFFE", Section: "Section disciplinaire des usagers", Email_section: "usagers.discipline@iav-valmont.fr", Motif_affaire: "Plagiat", Resume_affaire: "Fraude à l'examen de biologie.", Sens_decision: "Sanction : Avertissement" },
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
    { Cle: "depot_partage", Valeur: "demo" },
    { Cle: "nom", Valeur: "Cérès" },
    { Cle: "mention", Valeur: "Consultation du dossier" },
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

// Courriel de contact dynamique : celui de la section compétente de
// l'affaire affichée (colonne Email_section des lignes publiées), à
// défaut le paramètre global « courriel » du secrétariat.
function courrielContact(g) {
  if (g && g.hab && g.hab.Email_section) return String(g.hab.Email_section);
  return parametre("courriel");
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

function modal(titre, corps, classe) {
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
    h("div", { class: "modal" + (classe ? " " + classe : ""), role: "dialog", "aria-modal": "true", "aria-label": titre },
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
  const mail = courrielContact(donnees ? groupe(etat.cle) : null);
  modal("Aide", h("div", {},
    h("p", { text: texte }),
    h("p", { class: "muted petit" },
      "Contact : " + (parametre("contact") || "le secrétariat de la section disciplinaire") +
      (mail ? " — " + mail : ""))));
}

/* ---------- rendu : bandeau, onglets, pied ---------- */

// Logo de l'espace : celui réglé dans le back office (Pub_Parametres, clé
// « logo ») avec sa déclinaison pour thème sombre (clé « logo_sombre »),
// ou, par défaut, l'épi de Cérès tracé à l'encre du thème : noir en thème
// clair, blanc en thème sombre, comme le back office.
function logoEspace(taille) {
  const custom = parametre("logo");
  if (custom) {
    const sombre = parametre("logo_sombre");
    return h("picture", { class: "logo" },
      sombre ? h("source", { srcset: sombre, media: "(prefers-color-scheme: dark)" }) : null,
      h("img", { class: "logo-img", src: custom, alt: "" }));
  }
  const logo = logoCeres(taille);
  logo.classList.add("logo");
  return logo;
}

// Le bandeau se règle depuis le back office (Pub_Parametres) : nom affiché
// (clé « nom », « Cérès » par défaut) et mention sous le nom (clé
// « mention », « Consultation du dossier » par défaut). Le titre de
// l'onglet suit le nom.
function rendBandeau() {
  const b = document.getElementById("bandeau");
  b.replaceChildren();
  const nom = parametre("nom") || "Cérès";
  const mention = parametre("mention") || "Consultation du dossier";
  document.title = nom + " — Espace du mis en cause";
  b.append(
    logoEspace(34),
    h("div", {},
      h("p", { class: "titre", text: nom }),
      mention ? h("p", { class: "sous-titre", text: mention }) : null),
    h("div", { class: "badges" },
      h("span", {
        class: "badge badge-brand", id: "badge-role",
        title: "Votre rôle dans la procédure disciplinaire",
      }, icone("utilisateur"), "Personne concernée")),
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

// Le badge du bandeau porte le rôle de la personne dans l'affaire (colonne
// Qualite de l'habilitation du dossier affiché) : « Mis en cause »,
// « Victime », « Administration », « Membre de la section »... Il suit le
// dossier sélectionné ; sans dossier ouvert, la mention reste générique.
function majBadgeRole() {
  const el = document.getElementById("badge-role");
  if (!el) return;
  const hab = etat.cle
    ? (donnees.habilitations || []).find((r) => r.Cle_habilitation === etat.cle)
    : null;
  el.replaceChildren(icone("utilisateur"), (hab && hab.Qualite) || "Personne concernée");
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

// Identifiant d'attachement Grist. La référence réelle est ["L", id],
// mais fetchTable peut la livrer doublement encodée (["[\"[2]\"]"], la
// cellule elle-même sérialisée en chaîne) : on redresse toutes les formes
// et l'on extrait le dernier entier, sinon l'URL de téléchargement
// embarque un identifiant invalide (HTTP 400).
function idFichier(fichier) {
  let v = fichier;
  if (Array.isArray(v) && v.length === 1 && typeof v[0] === "string") {
    try { v = JSON.parse(v[0]); } catch (e) { /* garde la forme brute */ }
  }
  if (Array.isArray(v)) return v[v.length - 1];
  if (typeof v === "string") {
    try { const p = JSON.parse(v); if (Array.isArray(p)) return p[p.length - 1]; } catch (e) { /* pas du JSON */ }
    const m = /\d+/.exec(v);
    if (m) return Number(m[0]);
  }
  return v;
}

// URL de téléchargement d'un attachement : jeton d'accès en lecture seule,
// base réelle du document (0.0.0.0 en local devient l'hôte vu du navigateur).
// Grist vérifie, côté serveur, que le lecteur a bien accès à une cellule
// d'attachement contenant le fichier : on lui fournit la cellule publiée
// (tableId/colId/rowId) et le jeton du lien personnel (jeton_), sans
// lequel l'ACL de la ligne refuserait l'accès. Le jeton d'URL est déjà
// connu du lecteur (c'est son lien personnel) : le publier dans l'URL de
// téléchargement ne révèle rien.
async function urlTelechargement(d) {
  const id = idFichier(d.Fichier);
  if (DEMO) return null;
  const grist = globalThis.grist;
  const tok = await grist.getAccessToken({ readOnly: true });
  let hote = "";
  try { hote = new URL(document.referrer).hostname; } catch { /* page ouverte hors iframe */ }
  const base = tok.baseUrl.replace("0.0.0.0", hote || location.hostname);
  const params = new URLSearchParams();
  // Le jeton du lien personnel suffit au serveur (contrôle de la cellule
  // publiée via le linkKey). Le jeton d'accès du widget, lui, peut être
  // refusé pour les attachments en page publique : l'envoyer en même
  // temps que le jeton du lien fait échouer le téléchargement (401)
  // même quand le lien est valide. Il ne reste qu'en repli, pour un
  // document publié sans colonne Jeton lisible.
  if (d.Jeton) params.set("jeton_", String(d.Jeton));
  else params.set("auth", tok.token);
  if (d.id) {
    params.set("tableId", "Pub_Documents");
    params.set("colId", "Fichier");
    params.set("rowId", String(d.id));
  }
  return base + "/attachments/" + id + "/download?" + params.toString();
}

// Nature d'un fichier d'après ses octets d'en-tête : seuls les PDF et les
// images sont prévisualisables dans la modale (moteur du navigateur).
function natureOctets(o) {
  if (o && o.length > 4 && o[0] === 0x25 && o[1] === 0x50 && o[2] === 0x44 && o[3] === 0x46) return "application/pdf";
  if (o && o.length > 8 && o[0] === 0x89 && o[1] === 0x50 && o[2] === 0x4e && o[3] === 0x47) return "image/png";
  if (o && o.length > 3 && o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff) return "image/jpeg";
  return null;
}

// PDF de démonstration : en mode démo, la page produit de vrais fichiers
// (téléchargement, aperçu et archive), au contenu explicitement fictif.
// Chaine PDF : texte échappé, accents convertis en octal WinAnsi (les
// polices Type1 standard n'acceptent pas l'UTF-8).
function chainePdf(s) {
  let out = "";
  for (const ch of String(s || "")) {
    const c = ch.codePointAt(0);
    if (ch === "(" || ch === ")") out += "\\" + ch;
    else if (ch === "\\") out += "\\\\";
    else if (c >= 0x20 && c <= 0x7e) out += ch;
    else if (c >= 0xa0 && c <= 0xff) out += "\\" + c.toString(8).padStart(3, "0");
    else if (c >= 0x100) out += " ";
    else out += " ";
  }
  return out;
}

function pdfDemonstration(titre, sousTitre) {
  // Tout le texte passe par chainePdf : la chaine reste en ASCII pur
  // (accents en octal WinAnsi), sa longueur en caracteres egale sa
  // longueur en octets et les offsets du xref restent justes.
  const flux = "BT /F1 16 Tf 50 780 Td (" + chainePdf(titre) + ") Tj " +
    "/F1 11 Tf 0 -24 Td (" + chainePdf(sousTitre) + ") Tj " +
    "/F1 10 Tf 0 -46 Td (" + chainePdf("Document de démonstration : toutes les données de cette page sont fictives.") + ") Tj " +
    "0 -18 Td (" + chainePdf("Cérès : suivi de dossier disciplinaire.") + ") Tj " +
    "0 -18 Td (" + chainePdf("Généré le " + new Date().toLocaleDateString("fr-FR") + " en mode démonstration.") + ") Tj ET";
  const objets = {
    1: "<< /Type /Catalog /Pages 2 0 R >>",
    2: "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    3: "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    4: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    5: "<< /Length " + flux.length + " >>\nstream\n" + flux + "\nendstream",
  };
  let pdf = "%PDF-1.4\n";
  const offsets = {};
  for (const n of [1, 2, 3, 4, 5]) {
    offsets[n] = pdf.length;
    pdf += n + " 0 obj\n" + objets[n] + "\nendobj\n";
  }
  const xref = pdf.length;
  pdf += "xref\n0 6\n0000000000 65535 f \n";
  for (const n of [1, 2, 3, 4, 5]) pdf += String(offsets[n]).padStart(10, "0") + " 00000 n \n";
  pdf += "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF";
  return new TextEncoder().encode(pdf);
}

// Octets d'un fichier publié : en production, l'attachement Grist de la
// ligne (jeton readOnly) ; en démonstration, un PDF fictif mais réel.
async function octetsFichier(d) {
  if (DEMO) return pdfDemonstration(d.Nom, d.Objet);
  const rep = await fetch(await urlTelechargement(d));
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

async function telechargeFichier(d, g) {
  try {
    const extensionPdf = DEMO || String(d.Statut || "").indexOf("Pièce") !== 0;
    const nom = (d.Nom || "document") + (extensionPdf ? ".pdf" : "");
    const octets = await octetsFichier(d);
    poseTelechargement(new Blob([octets], { type: natureOctets(octets) || "application/octet-stream" }), nom);
    deposeAccuse(g, d, "Téléchargement");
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
    const EXTENSIONS = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg" };
    for (const d of avecFichier) {
      const octets = await octetsFichier(d);
      deposeAccuse(g, d, "Téléchargement");
      const ext = EXTENSIONS[natureOctets(octets)] || "";
      entrees.push({ nom: (d.Nom || "document").replace(/[/]/g, "-") + (ext ? "." + ext : ""), bytes: octets });
    }
    const bordereau = String.fromCharCode(0xfeff) + g.docs.map((d) =>
      [(d.Nom || "").replace(/;/g, ","), (d.Statut || "").replace(/;/g, ","), d.Date || ""].join(";")).join("\r\n");
    entrees.push({ nom: "Bordereau.csv", bytes: new TextEncoder().encode(bordereau) });
    poseTelechargement(construitZip(entrees), "Dossier " + (g.hab.Numero_affaire || "") + ".zip");
    toast("Archive prête : " + entrees.length + " fichiers.");
  } catch (e) {
    toast("Archive impossible (" + String(e) + "). Contactez le secrétariat.");
  }
}

/* ---------- accusés de lecture : trace des gestes du lecteur ---------- */

// Chaque geste qui donne accès au contenu — ouverture de l'aperçu,
// téléchargement d'un document ou de l'archive — laisse une trace pour
// le secrétariat : horodatée, puis versée au dossier en PDF non signé
// (rubrique « Accusés de lecture »). La trace part par le share publié
// sur la table Accuses (création seule, comme le bulletin du scrutin et
// le dépôt de pièces) ; elle reste muette en cas d'échec — le geste du
// lecteur, lui, aboutit toujours. Un garde-fou local évite la mitraille :
// un même geste sur un même document ne se retrace qu'une fois par
// heure et par jeton.
function deposeAccuse(g, d, geste) {
  if (DEMO) return; // la démo porte déjà une trace en attente dans la table
  if (parametre("accuses_lecture") === "0" || !d || !d.Nom) return;
  // L'accusé publié dans l'espace ne se retrace pas : ouvrir son propre
  // accusé ne doit pas engendrer un accusé de l'accusé, sans fin.
  if (/^Accusé de lecture/.test(String(d.Nom))) return;
  const jeton = jetonDepot(g);
  const cleShare = parametre("accuses_partage");
  if (!jeton || !cleShare) return;
  const cle = "ceres-accuse:" + jeton + ":" + geste + ":" + d.Nom;
  try {
    const vu = Number(localStorage.getItem(cle));
    if (vu && Date.now() - vu < 3600e3) return;
    localStorage.setItem(cle, String(Date.now()));
  } catch (e) { /* stockage local refusé : la trace part sans garde-fou */ }
  deposeParShare(cleShare, "Accuses", {
    Jeton: jeton,
    Numero: (g && g.hab && g.hab.Numero_affaire) || "",
    Qualite: (g && g.hab && g.hab.Qualite) || "",
    Nom_piece: String(d.Nom),
    Geste: geste,
    Date: new Date().toISOString(),
  }, jeton).catch(() => {});
}

// Écriture par le share publié (création seule) : les endpoints du share
// vivent à la racine du serveur (/api/s/...), sans session — Grist refuse
// les requêtes crédentiaillées venant d'un domaine non appairé (page
// publique hébergée hors instance) ; le share autorise par sa clé, le
// jeton du lien accompagne la création au cas où le share serait publié
// avec une colonne d'habilitation (linkKey).
async function deposeParShare(cleShare, table, champs, jeton) {
  const grist = globalThis.grist;
  const tok = await grist.getAccessToken({ readOnly: true });
  let hote = "";
  try { hote = new URL(document.referrer).hostname; } catch { /* page ouverte hors iframe */ }
  const origine = new URL(tok.baseUrl.replace("0.0.0.0", hote || location.hostname)).origin;
  const rep = await fetch(origine + "/api/s/" + encodeURIComponent(cleShare) + "/tables/" + table + "/records?jeton_=" + encodeURIComponent(jeton || ""), {
    method: "POST",
    credentials: "omit",
    headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
    body: JSON.stringify({ records: [{ fields: champs }] }),
  });
  if (!rep.ok) throw new Error("partage refusé (HTTP " + rep.status + ")");
}

/* ---------- dépôt de pièces par les personnes concernées ---------- */

// Seules les qualités concernées par la procédure déposent : le mis en
// cause, la victime, l'administration. Les membres de la section
// consultent le dossier, ils ne déposent pas.
const QUALITES_DEPOT = ["Mis en cause", "Victime", "Administration"];

// Le jeton du lien personnel authentifie le dépôt : la page le tient du
// paramètre d'URL (page ouverte en direct) ou de la colonne Jeton des
// lignes publiées (l'ACL ne laisse lire que les lignes du même jeton,
// donc le jeton d'une ligne est celui du lecteur).
function jetonDepot(g) {
  const u = new URLSearchParams(location.search).get("jeton_");
  if (u) return String(u);
  const d = (g.docs || []).find((r) => r.Jeton);
  return d ? String(d.Jeton) : "";
}

// Lien du formulaire de dépôt : le secrétariat publie le formulaire
// Grist de la table Depots et colle son adresse dans les réglages
// (paramètre depot_formulaire) ; le bouton « Envoyer une pièce »
// l'ouvre dans un onglet neuf. Seul ce formulaire porte la pièce
// jointe : servi par l'instance, il présente la session que Grist
// exige pour lier l'attachement téléversé, ce qu'une page hébergée
// hors instance ne peut pas faire (403 « Cannot access attachment »
// constaté sur l'instance en décembre 2026). Le jeton du lien
// personnel, le numéro d'affaire et la qualité partent en paramètres
// d'URL : préremplis par le formulaire quand ses champs acceptent les
// valeurs d'URL (case à cocher de chaque champ), sinon à saisir ; ils
// rattachent le dépôt au dossier, et le secrétariat l'examine en
// quarantaine avant toute communication.
function lienFormulaireDepot(g) {
  const base = parametre("depot_formulaire");
  if (!base) return "";
  let u = null;
  try { u = new URL(base); } catch { return base; }
  const jeton = jetonDepot(g);
  if (jeton) u.searchParams.set("Jeton", jeton);
  if (g.hab && g.hab.Numero_affaire) u.searchParams.set("Numero", String(g.hab.Numero_affaire));
  if (g.hab && g.hab.Qualite) u.searchParams.set("Qualite", String(g.hab.Qualite));
  return u.toString();
}

// Sous-menu d'envoi d'une pièce : ouvert par le bouton « Envoyer une
// pièce » de l'en-tête, visible seulement pour les qualités qui
// déposent. Le dépôt réel passe par le formulaire publié : l'objet
// renvoyé porte alors son lien et le bouton l'ouvre dans un onglet
// neuf, sans sous-menu (c'est le formulaire, servi par l'instance, qui
// porte la pièce jointe). Sans adresse de formulaire (paramètre
// depot_formulaire dans les réglages), la page publique n'offre pas
// l'envoi. En démonstration, l'envoi reste simulé : aucun appel réel,
// le toast l'explique.
function sousMenuDepot(g) {
  const qualite = (g.hab && g.hab.Qualite) || "";
  if (QUALITES_DEPOT.indexOf(qualite) === -1) return null;
  const lien = DEMO ? "" : lienFormulaireDepot(g);
  if (lien) return { url: lien };
  if (!DEMO) return null;
  const inpFichier = h("input", { type: "file", id: "depot-fichier" });
  const inpPrecision = h("textarea", {
    rows: "2", id: "depot-precision",
    placeholder: "Facultatif : une phrase pour le secrétariat (contexte, référence…)…",
  });
  const btn = h("button", { class: "btn", type: "button", id: "btn-depot" },
    icone("telecharger"), "Envoyer la pièce");
  const texteEtat = "La pièce part au secrétariat de la section : elle n'est ni publiée ni communiquée au dossier tant que le secrétariat ne l'a pas examinée. Vous pouvez envoyer plusieurs pièces, l'une après l'autre.";
  const etat = h("p", { class: "muted petit", role: "status" }, texteEtat);
  btn.addEventListener("click", async () => {
    const f = inpFichier.files && inpFichier.files[0];
    if (!f) { toast("Choisissez d'abord un fichier à envoyer."); return; }
    btn.disabled = true;
    etat.textContent = "Envoi en cours…";
    try {
      if (DEMO) {
        await new Promise((r) => setTimeout(r, 600));
        toast("Envoi de démonstration : " + f.name + " (aucun envoi réel en mode démo).");
      }
      inpFichier.value = "";
      inpPrecision.value = "";
      etat.textContent = texteEtat;
    } catch (e) {
      etat.textContent = "L'envoi n'a pas abouti (" + String(e) + "). Vérifiez la taille du fichier, puis réessayez ou contactez le secrétariat.";
      toast("Envoi impossible. Contactez le secrétariat.");
    }
    btn.disabled = false;
  });
  return h("div", { class: "sous-menu depot-formulaire", id: "sous-menu-envoi", hidden: true },
    h("p", { class: "depot-champ" },
      "Transmettre une pièce utile au dossier (écrit de défense, justificatif…). Le secrétariat en prend connaissance avant toute communication aux membres de la section."),
    h("label", { class: "depot-champ", for: "depot-fichier" }, "Fichier à envoyer"),
    inpFichier,
    h("label", { class: "depot-champ", for: "depot-precision" }, "Précision pour le secrétariat (facultatif)"),
    inpPrecision,
    h("div", { class: "depot-actions" }, btn),
    etat);
}

function rendPied() {
  const p = document.getElementById("pied");
  const nom = parametre("nom") || "Cérès";
  p.replaceChildren(
    logoEspace(18),
    h("span", { text: nom + " — suivi de dossier disciplinaire. Espace en lecture seule : il ne remplace pas les courriers officiels." }));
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
    majBadgeRole();
    return;
  }
  if (!etat.cle || !actives.some((r) => r.Cle_habilitation === etat.cle)) {
    etat.cle = actives[0].Cle_habilitation;
  }
  majBadgeRole();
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
  // En-tête de l'affaire (numéro, nom, section, envoi d'une pièce) avec les
  // évènements à venir à droite, puis deux colonnes : Chronologie, Dossier.
  // Sur mobile, les colonnes s'empilent (styles.css).
  cont.append(enTeteAffaire(g, blocEvenements(g)));
  cont.append(h("div", { class: "page-unique" },
    h("div", { class: "col-chronologie" }, blocChronologie(g)),
    h("div", { class: "col-dossier" }, blocDossier(g))));
}

// En-tête de l'affaire : numéro d'affaire, nom de l'affaire (qualité de
// la personne ayant engagé les poursuites c/ nom de la personne
// poursuivie), section compétente et motif des poursuites (libellé du
// catalogue, résumé des faits, publiés avec l'en-tête). Le bouton
// « Envoyer une pièce » ouvre le formulaire de dépôt dans un onglet
// neuf (c'est lui qui porte la pièce jointe, en quarantaine au
// secrétariat) : visible seulement pour les qualités qui déposent et
// quand le dépôt en ligne est activé. La carte porte aussi le bloc des
// évènements (à venir et tenus), à droite de l'identité : partage
// horizontal de la carte, empilé sur mobile (styles.css).
function enTeteAffaire(g, evenements) {
  const panneau = sousMenuDepot(g);
  let btn = null;
  if (panneau && panneau.url) {
    // Le formulaire, servi par l'instance, porte seul la pièce jointe :
    // le bouton est un lien ouvert dans un onglet neuf, pas un sous-menu.
    btn = h("a", {
      class: "btn", id: "btn-envoi-piece", href: panneau.url, target: "_blank",
      rel: "noopener", style: "text-decoration:none",
    }, icone("telecharger"), "Envoyer une pièce");
  } else if (panneau) {
    btn = h("button", {
      class: "btn", type: "button", id: "btn-envoi-piece",
      "aria-expanded": "false", "aria-controls": "sous-menu-envoi",
    }, icone("telecharger"), "Envoyer une pièce");
    const ferme = () => {
      panneau.hidden = true;
      btn.setAttribute("aria-expanded", "false");
      document.removeEventListener("keydown", echap, true);
      document.removeEventListener("pointerdown", dehors, true);
    };
    const echap = (ev) => {
      if (!panneau.isConnected) { ferme(); return; }
      if (ev.key === "Escape") { ev.preventDefault(); ferme(); }
    };
    const dehors = (ev) => {
      if (!panneau.isConnected) { ferme(); return; }
      if (!panneau.contains(ev.target) && !btn.contains(ev.target)) ferme();
    };
    btn.addEventListener("click", () => {
      if (panneau.hidden) {
        panneau.hidden = false;
        btn.setAttribute("aria-expanded", "true");
        document.addEventListener("keydown", echap, true);
        document.addEventListener("pointerdown", dehors, true);
        const champ = panneau.querySelector("input[type=file]");
        if (champ) champ.focus();
      } else {
        ferme();
        btn.focus();
      }
    });
  }
  return h("section", { class: "carte en-tete-affaire", id: "en-tete-affaire" },
    h("div", { class: "entete-gauche" },
      h("div", { class: "entete-texte" },
        h("p", { class: "numero", text: "Affaire " + (g.hab.Numero_affaire || "") }),
        g.hab.Nom_affaire ? h("p", { class: "nom-affaire", text: g.hab.Nom_affaire }) : null,
        g.hab.Section ? h("p", { class: "muted section-affaire", text: g.hab.Section }) : null,
        g.hab.Motif_affaire
          ? h("p", { class: "motif-affaire" },
              "Motif des poursuites : ", h("strong", { text: g.hab.Motif_affaire }))
          : null,
        g.hab.Resume_affaire
          ? h("p", { class: "muted motif-detail", text: g.hab.Resume_affaire })
          : null,
        g.hab.Etape
          ? h("p", { class: "etape-courante" },
              "Étape actuelle : ", h("strong", { text: g.hab.Etape }))
          : null,
        // Carte 175 : sens de la décision, publié avec l'en-tête.
        g.hab.Sens_decision
          ? h("p", { class: "etape-courante" },
              "Sens de la décision : ", h("strong", { text: g.hab.Sens_decision }))
          : null),
      btn ? h("div", { class: "entete-actions" }, btn, panneau && !panneau.url ? panneau : null) : null),
    evenements);
}

// (L'ancienne synthèse à onglets a laissé place à la page unique :
// en-tête de l'affaire avec les évènements à droite, puis deux colonnes,
// Chronologie, Dossier. L'étape courante reste affichée par l'en-tête.)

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
      tous.length
        ? h("button", {
            class: "btn btn-petit", type: "button", id: "btn-zip",
            title: "Télécharger tous les fichiers publiés dans une archive",
            onclick: () => telechargeZip(g),
          }, icone("dossier"), "Télécharger le dossier (.zip)")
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
                  "aria-label": (d.Fichier ? "Aperçu du document " : "Détails du document ") + (d.Nom || ""),
                  onclick: () => modaleApercu(d, g),
                }, icone(d.Fichier ? "doc" : "recherche"), d.Fichier ? "Aperçu" : "Détails"),
                d.Fichier
                  ? h("button", {
                      class: "btn btn-petit", type: "button",
                      "aria-label": "Télécharger " + (d.Nom || "le document"),
                      onclick: () => telechargeFichier(d, g),
                    }, icone("telecharger"), "Télécharger")
                  : null))))
        : h("p", { class: "vide", id: "aucun-doc", text: "Aucun document ne correspond à votre recherche." }))
      : h("p", { class: "vide", text: "Aucun document communicable pour l'instant. Les pièces et actes signés paraîtront ici dès leur publication." }));
}

// Aperçu intégré : le fichier publié est rendu dans la modale par le
// moteur du navigateur (PDF natif, image pour les pièces graphiques),
// avec les métadonnées et le téléchargement. Sans fichier joint, la
// modale reste informative (détails seuls).
async function modaleApercu(d, g) {
  const liste = h("dl", { class: "def-liste" },
    h("dt", { text: "Objet" }), h("dd", { text: d.Objet || "—" }),
    h("dt", { text: "Catégorie" }), h("dd", { text: d.Categorie || "—" }),
    h("dt", { text: "Statut" }), h("dd", { text: d.Statut || "—" }),
    h("dt", { text: "Date" }), h("dd", { text: d.Date ? fmtDate(d.Date) : "—" }));
  if (!d.Fichier) {
    modal("Détails — " + (d.Nom || "Document"), h("div", {},
      liste,
      h("p", { class: "notice" },
        icone("info"), " Aucune copie n'est encore téléchargeable : le document vous est notifié par courrier dès qu'il est signé.")));
    return;
  }
  deposeAccuse(g, d, "Ouverture");
  const cadre = h("div", { class: "apercu-cadre" },
    h("p", { class: "muted apercu-attente", text: "Chargement de l'aperçu…" }));
  modal("Aperçu — " + (d.Nom || "Document"), h("div", {},
    cadre,
    liste,
    h("div", { class: "apercu-actions" },
      h("button", {
        class: "btn", type: "button",
        onclick: () => telechargeFichier(d, g),
      }, icone("telecharger"), "Télécharger"))), "apercu");
  try {
    const octets = await octetsFichier(d);
    const nature = natureOctets(octets);
    if (nature === "application/pdf") {
      cadre.replaceChildren(h("iframe", {
        class: "apercu-pdf",
        title: "Aperçu du document " + (d.Nom || ""),
        src: URL.createObjectURL(new Blob([octets], { type: nature })),
      }));
    } else if (nature) {
      cadre.replaceChildren(h("img", {
        alt: "Aperçu de " + (d.Nom || "la pièce"),
        src: URL.createObjectURL(new Blob([octets], { type: nature })),
      }));
    } else {
      cadre.replaceChildren(h("p", { class: "notice" },
        icone("info"), " Ce format ne peut pas être prévisualisé ici : téléchargez le fichier pour l'ouvrir."));
    }
  } catch (e) {
    cadre.replaceChildren(h("p", { class: "notice" },
      icone("info"), " L'aperçu n'a pas pu être chargé (" + String(e) + "). Téléchargez le fichier ou contactez le secrétariat."));
  }
}

function blocEvenements(g) {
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
  return h("div", { class: "bloc-evenements", id: "evenements" },
    h("h2", { text: "Évènements à venir" }),
    h("p", { class: "muted petit" },
      "Un évènement est un rendez-vous de la procédure disciplinaire : séance d'examen, entretien disciplinaire... Vous êtes convoqué par courrier : les horaires et le lieu notifiés par courrier font foi."),
    bloc("À venir", futures, "Aucun évènement à venir pour l'instant.", "evenements-a-venir"),
    bloc("Tenus", passees, "Aucun évènement tenu pour l'instant.", "evenements-tenus"));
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
