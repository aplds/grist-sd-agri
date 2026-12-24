// Cérès — scrutin du délibéré : la page de vote du membre de la
// formation de jugement. Page autonome en lecture seule, sur le modèle de
// l'espace de suivi (public/app.js) : aucune dépendance au bundle du
// back-office. Le plugin API ne lit que ce que l'ACL laisse passer : SA
// ligne de Vote_Liens (colonnes formules exposées au membre : ouverture,
// question courante, sel, vote enregistré, résultat, PV) et les paramètres
// publics. L'unique écriture est le bulletin : il part par un share Grist
// publié sur la table Votes (création seule, jamais de lecture), avec
// l'empreinte SHA-256(jeton + sel de séance) calculée dans la page : le
// document marque le vote one-shot (formule A_vote) et la clôture vérifie
// la cohérence. Le scrutin secret ne révèle jamais les décomptes au
// membre : seulement la question courante, puis le PV à la clôture.
// Mode démonstration (?demo=1) : données fictives, bulletin simulé ;
// l'état affiché se règle par ?etat=vote|attente|enregistre|cloture.

"use strict";

const DEMO = new URLSearchParams(location.search).get("demo") === "1";
const ETAT_DEMO = new URLSearchParams(location.search).get("etat") || "vote";
const CHOIX = ["Pour", "Contre", "Abstention"];

/* ---------- outillage DOM (identique à l'espace de suivi) ---------- */

function h(tag, attrs) {
  const el = document.createElement(tag);
  for (const [cle, val] of Object.entries(attrs || {})) {
    if (val === null || val === undefined || val === false) continue;
    if (cle === "class") el.className = val;
    else if (cle === "text") el.textContent = val;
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

/* ---------- icônes vectorielles (aucun emoji) ---------- */

const CHEMINS = {
  vote: "M2.5 6.5h11v7h-11z M5.6 6.5 8 3l2.4 3.5 M8 9.2v2.2",
  check: "M3 8.4l3.3 3.3L13 4.8",
  horloge: "M8 13.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11z M8 5v3l2 1.4",
  info: "M8 13.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11z M8 7.4v3 M8 5v.2",
  telecharger: "M8 2.5v7.2 M5 7l3 3 3-3 M3 11.5v2h10v-2",
  bouclier: "M8 2.4l4.4 1.6v3.4c0 2.8-1.8 4.9-4.4 5.8-2.6-.9-4.4-3-4.4-5.8V4z M6.2 8l1.3 1.3 2.3-2.6",
  fermer: "M4 4l8 8 M12 4l-8 8",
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

// Démo : un scrutin fictif, l'état se règle par ?etat=.
function fixtureDemo(etat) {
  const base = {
    id: 1, Ouverte: true, Question_id: 2,
    Question_texte: "Exclusion de l'établissement pour deux ans",
    Sel: "sel-demo-scrutin", A_vote: false, Cloturee: false, Debouche: "", PV: null, Actif: true,
    Membre_nom: "Mme Claire FONTAINE", Affaire_numero: "26RA-8", Affaire_nom: "Exclusion demandée pour plagiat",
  };
  if (etat === "attente") return { ...base, Ouverte: false, Question_id: null, Question_texte: "" };
  if (etat === "enregistre") return { ...base, A_vote: true };
  if (etat === "cloture") return {
    ...base, Ouverte: false, Cloturee: true, Question_id: null, Question_texte: "",
    Debouche: "Exclusion de l'établissement pour deux ans", PV: ["L", 1],
  };
  return base;
}

let donnees = null;

// normalise() accepte les deux formes de fetchTable (liste de lignes
// ou dictionnaire) et les enregistrements à plat ou sous "fields".
function normalise(rows) {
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
  return plats;
}

async function chargeDonnees() {
  if (DEMO) {
    return {
      liens: [fixtureDemo(ETAT_DEMO)],
      parametres: [
        { Cle: "contact", Valeur: "Secrétariat de la section disciplinaire" },
        { Cle: "courriel", Valeur: "section.disciplinaire@iav-valmont.fr" },
        { Cle: "votes_partage", Valeur: "demo-partage-vote" },
      ],
    };
  }
  const grist = globalThis.grist;
  if (!grist || typeof grist.ready !== "function") throw new Error("plugin API Grist absent");
  // Niveau "full" requis (Grist 1.7.22 ne lit qu'une table en "read
  // table") ; le code reste strictement lecteur, la frontière est l'ACL
  // du document : au membre, elle ne laisse que sa ligne de Vote_Liens.
  await grist.ready({ requiredAccess: "full" });
  const lit = (table) => grist.docApi.fetchTable(table).then(normalise);
  const [liens, parametres] = await Promise.all([
    lit("Vote_Liens"), lit("Pub_Parametres"),
  ]);
  return { liens, parametres };
}

function parametre(cle) {
  const r = (donnees.parametres || []).find((p) => p.Cle === cle);
  return r ? String(r.Valeur || "") : "";
}

// Le jeton du lien de vote, paramètre LinkKey de l'URL (jeton_) : il
// n'apparaît jamais dans la page, l'ACL le vérifie côté serveur.
// Intégré au widget Grist, l'iframe ne reçoit pas le paramètre de
// l'URL : la page relit alors son propre jeton dans sa ligne de
// Vote_Liens (l'ACL ne laisse au porteur que cette ligne, même
// schéma que le lien de suivi de l'espace public).
let jetonRelu = "";
function jetonUrl() {
  return new URLSearchParams(location.search).get("jeton_") || jetonRelu;
}

/* ---------- empreinte du bulletin ---------- */

// SHA-256(jeton + sel de séance), en hexa minuscule : la page calcule
// l'empreinte du membre, le document la confronte aux bulletins déposés
// (vote one-shot) et la clôture vérifie la cohérence. Le sel n'est connu
// que des liens actifs du scrutin : sans lien, aucune empreinte valide.
async function empreinteHex(jeton, sel) {
  const d = new TextEncoder().encode(String(jeton) + String(sel || ""));
  const condense = await crypto.subtle.digest("SHA-256", d);
  return [...new Uint8Array(condense)].map((o) => o.toString(16).padStart(2, "0")).join("");
}

/* ---------- le bulletin : unique écriture, par le share ---------- */

// Le bulletin part au share publié sur la table Votes (création seule),
// comme le dépôt de pièces de l'espace de suivi : les endpoints du share
// vivent à la racine du serveur (/api/s/...), le jeton du lien accompagne
// la création (paramètre jeton_), et le share ne laisse AUCUNE lecture.
async function deposeBulletin(cle, jeton, questionId, choix, emp) {
  const grist = globalThis.grist;
  const tok = await grist.getAccessToken({ readOnly: true });
  let hote = "";
  try { hote = new URL(document.referrer).hostname; } catch { /* page ouverte hors iframe */ }
  const base = tok.baseUrl.replace("0.0.0.0", hote || location.hostname);
  const origine = new URL(base).origin;
  const champs = {
    Question: questionId,
    Choix: choix,
    Empreinte: emp,
    Horodatage: new Date().toISOString(),
  };
  const rep = await fetch(origine + "/api/s/" + encodeURIComponent(cle) + "/tables/Votes/records?jeton_=" + encodeURIComponent(jeton), {
    method: "POST",
    // Sans session : Grist refuse les requêtes crédentiaillées venant d'un
    // domaine non appairé (page publique hébergée hors instance) ; le share
    // autorise par sa clé, l'habilitation porte sur le jeton d'URL, aucun
    // cookie n'accompagne le bulletin.
    credentials: "omit",
    headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
    body: JSON.stringify({ records: [{ fields: champs }] }),
  });
  if (!rep.ok) throw new Error("bulletin refusé (HTTP " + rep.status + ")");
}

/* ---------- PV : téléchargement par la cellule publiée ---------- */

// Identifiant d'une pièce d'attachement, la cellule pouvant arriver
// doublement encodée (["L", id] ou sa forme JSON en chaîne).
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

// URL de téléchargement du PV : Grist vérifie, côté serveur, que le
// lecteur a accès à une cellule d'attachement contenant le fichier ; on
// fournit la cellule publiée du membre (Vote_Liens/PV, rowId de SA ligne)
// et le jeton du lien, sans lequel l'ACL refuse la ligne.
async function urlPv(ligne) {
  const id = idFichier(ligne.PV);
  const grist = globalThis.grist;
  const tok = await grist.getAccessToken({ readOnly: true });
  let hote = "";
  try { hote = new URL(document.referrer).hostname; } catch { /* page ouverte hors iframe */ }
  const base = tok.baseUrl.replace("0.0.0.0", hote || location.hostname);
  const params = new URLSearchParams();
  params.set("jeton_", jetonUrl());
  params.set("tableId", "Vote_Liens");
  params.set("colId", "PV");
  params.set("rowId", String(ligne.id));
  return base + "/attachments/" + id + "/download?" + params.toString();
}

// Démo : un vrai petit PDF, explicitement fictif.
function pdfDemo() {
  const flux = "BT /F1 14 Tf 50 780 Td (Proces-verbal de vote - demonstration) Tj " +
    "/F1 10 Tf 0 -24 Td (Toutes les donnees de cette page sont fictives.) Tj ET";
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

function poseTelechargement(octets, nom) {
  const obj = URL.createObjectURL(new Blob([octets], { type: "application/pdf" }));
  const a = h("a", { href: obj, download: nom });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(obj), 30000);
}

/* ---------- en-tête et pied de page ---------- */

function construisBandeau() {
  const bandeau = document.getElementById("bandeau");
  bandeau.replaceChildren();
  bandeau.append(
    h("span", { class: "logo" }, logoCeres(34)),
    h("div", {},
      h("p", { class: "titre" }, "Cérès"),
      h("p", { class: "sous-titre" }, "Scrutin du délibéré")),
    h("div", { class: "badges" },
      h("span", { class: "vote-identite", id: "vote-identite" }),
      h("span", { class: "badge badge-brand" }, "Membre de la formation")));
  if (DEMO) {
    const barre = document.getElementById("barre-demo");
    if (barre) barre.hidden = false;
  }
}

function construisPied() {
  const contact = parametre("contact") || "Secrétariat de la section disciplinaire";
  const courriel = parametre("courriel");
  const pied = document.getElementById("pied");
  pied.replaceChildren(
    h("span", {}, "Cérès — scrutin secret du délibéré. Votre vote est anonyme : aucune trace nominative n'est conservée."),
    h("span", {}, courriel
      ? h("a", { href: "mailto:" + courriel }, contact)
      : contact));
}

// Identité en haut à droite du bandeau : nom du votant (reçu de la
// ligne du lien) et affaire concernée (numéro et nom), pour que le
// membre sache toujours dans quel dossier il vote.
function poseIdentite(ligne) {
  const zone = document.getElementById("vote-identite");
  if (!zone) return;
  zone.replaceChildren();
  const nom = String(ligne.Membre_nom || "").trim();
  const numero = String(ligne.Affaire_numero || "").trim();
  const titre = String(ligne.Affaire_nom || "").trim();
  if (nom) zone.append(h("span", { class: "vote-identite-nom" }, nom));
  if (numero) zone.append(h("span", { class: "vote-identite-affaire" },
    "Affaire n° " + numero + (titre ? " — " + titre : "")));
}

/* ---------- la page unique : un état à la fois ---------- */

function carteEtat(pastilles, titre, texte, extras) {
  return h("div", { class: "carte-vote" },
    pastilles && pastilles.length ? h("div", { class: "etat-pastilles" },
      ...pastilles.map((p) => h("span", { class: "badge " + p.classe }, p.libelle))) : null,
    h("h2", {}, titre),
    texte ? h("p", { class: "sous" }, texte) : null,
    ...(extras || []));
}

// Le formulaire du bulletin : trois choix, un envoi, une confirmation.
function carteVote(ligne) {
  let choix = null;
  const radios = CHOIX.map((c, i) => {
    const input = h("input", { type: "radio", name: "choix", id: "choix-" + i, value: c });
    input.addEventListener("change", () => { choix = c; bouton.disabled = false; });
    return h("label", { class: "choix", for: "choix-" + i },
      input,
      h("span", {},
        h("span", { class: "nom" }, c),
        c === "Abstention"
          ? h("span", { class: "aide" }, "L'abstention compte contre l'adoption.")
          : h("span", { class: "aide" }, c === "Pour" ? "Adopter la sanction proposée." : "Rejeter la sanction proposée.")));
  });
  const bouton = h("button", { class: "btn", disabled: true }, "Voter");
  bouton.addEventListener("click", async () => {
    if (!choix) return;
    bouton.disabled = true;
    bouton.textContent = "Envoi du bulletin…";
    try {
      if (DEMO) {
        // Démo : aucun appel réel, le scrutin fictif enregistre le vote.
        await new Promise((r) => setTimeout(r, 400));
        donnees.liens[0].A_vote = true;
        toast("Bulletin enregistré (démonstration).");
        rendu();
        return;
      }
      const cle = parametre("votes_partage");
      if (!cle) throw new Error("le scrutin en ligne n'est pas activé");
      const emp = await empreinteHex(jetonUrl(), ligne.Sel);
      await deposeBulletin(cle, jetonUrl(), ligne.Question_id, choix, emp);
      toast("Bulletin enregistré.");
      annonce("Bulletin enregistré pour la question courante.");
      donnees = await chargeDonnees();
      rendu();
    } catch (e) {
      toast(String(e && e.message || e));
      bouton.disabled = false;
      bouton.textContent = "Voter";
    }
  });
  return h("div", { class: "carte-vote" },
    h("div", { class: "etat-pastilles" },
      h("span", { class: "badge badge-brand" }, "Scrutin ouvert"),
      h("span", { class: "badge badge-neutre" }, "Votre vote est secret")),
    h("h2", {}, "Question mise au vote"),
    h("p", { class: "sous" }, String(ligne.Question_texte || "")),
    h("div", { class: "choix-liste" }, ...radios),
    h("div", { class: "actions-vote" }, bouton),
    h("p", { class: "notice-vote" },
      "Un seul bulletin par question. La question suivante paraîtra automatiquement quand celle-ci sera réglée."));
}

function rendu() {
  const contenu = document.getElementById("contenu");
  contenu.replaceChildren();
  const conteneur = h("div", { class: "vote-conteneur" });
  contenu.append(conteneur);

  const lignes = donnees.liens || [];
  // Jeton relu dans sa ligne quand l'iframe ne le porte pas : l'ACL ne
  // laisse au porteur que sa propre ligne, le Jeton lu est donc le sien.
  if (!DEMO && !jetonUrl() && lignes.length) {
    const l = lignes.find((x) => x.Ouverte) || lignes[0];
    jetonRelu = String(l.Jeton || "");
  }
  const jeton = jetonUrl();
  if (!jeton && !DEMO) {
    conteneur.append(carteEtat(
      null, "Lien incomplet",
      "Cette page s'ouvre par le lien personnel transmis par le secrétariat. Si vous l'avez perdu, contactez le secrétariat de la section disciplinaire."));
    return;
  }
  if (!lignes.length) {
    conteneur.append(carteEtat(
      [ { libelle: "Lien invalide", classe: "badge-neutre" } ],
      "Lien de vote invalide ou révoqué",
      "Le scrutin n'est pas accessible depuis ce lien. Contactez le secrétariat de la section disciplinaire si vous devriez pouvoir voter."));
    return;
  }
  // Plusieurs scrutins ouverts pour le même membre : le scrutin ouvert
  // d'abord, sinon le plus récent (l'ACL ne laisse que ses propres
  // lignes, il n'y a jamais de ligne d'un autre membre ici).
  const ligne = lignes.find((l) => l.Ouverte) || lignes[0];
  poseIdentite(ligne);

  if (ligne.Cloturee) {
    // Clôture : résultat et PV, rien d'autre (les décomptes
    // détaillés vivent dans le PV, pas dans la page).
    const extras = [];
    if (ligne.Debouche) {
      extras.push(h("p", { class: "resultat-sanction" }, "Sanction retenue : " + ligne.Debouche));
    } else {
      extras.push(h("p", { class: "resultat-sanction resultat-rejet" }, "Aucune sanction n'a réuni la majorité des présents."));
    }
    if (ligne.PV) {
      const boutonPv = h("button", { class: "btn" }, icone("telecharger"), "Télécharger le PV de vote");
      boutonPv.addEventListener("click", async () => {
        try {
          if (DEMO) { poseTelechargement(pdfDemo(), "pv-vote-demo.pdf"); return; }
          const url = await urlPv(ligne);
          const rep = await fetch(url);
          if (!rep.ok) throw new Error("HTTP " + rep.status);
          poseTelechargement(new Uint8Array(await rep.arrayBuffer()), "pv-vote.pdf");
        } catch (e) { toast("Téléchargement impossible : " + (e && e.message || e)); }
      });
      extras.push(h("div", { class: "ligne-pv" },
        boutonPv,
        h("span", { class: "muted petit" }, "Procès-verbal non signé, diffusion restreinte aux membres et au secrétariat.")));
    } else {
      extras.push(h("p", { class: "muted petit" }, "Le procès-verbal est en préparation par le secrétariat."));
    }
    conteneur.append(carteEtat(
      [ { libelle: "Scrutin clôturé", classe: "badge-neutre" } ],
      "Le scrutin est terminé",
      "Merci d'avoir participé. Le secret du délibéré couvre l'ensemble des échanges de la formation.",
      extras));
    return;
  }

  if (!ligne.Ouverte) {
    conteneur.append(carteEtat(
      [ { libelle: "Scrutin en préparation", classe: "badge-neutre" } ],
      "Le scrutin n'a pas encore été ouvert",
      "Cette page se rafraîchira automatiquement quand le secrétariat ouvrira le scrutin. Vous pouvez la laisser ouverte."));
    return;
  }

  if (ligne.A_vote) {
    conteneur.append(carteEtat(
      [ { libelle: "Bulletin enregistré", classe: "badge-brand" } ],
      "Votre bulletin est enregistré",
      "En attente des autres membres : la question suivante paraîtra automatiquement, cette page se rafraîchit toute seule."));
    return;
  }

  if (ligne.Question_id && ligne.Question_texte) {
    conteneur.append(carteVote(ligne));
    return;
  }

  // Scrutin ouvert, aucune question courante : toutes les questions sont
  // réglées (le scrutin attend sa clôture) ou aucune n'est
  // encore mise au vote.
  conteneur.append(carteEtat(
    [ { libelle: "Scrutin ouvert", classe: "badge-brand" } ],
    "Aucune question en attente de votre vote",
    "Les questions mises au vote sont réglées ou en préparation : cette page se rafraîchit automatiquement."));
}

/* ---------- amorçage et rafraîchissement ---------- */

async function demarre() {
  construisBandeau();
  try {
    donnees = await chargeDonnees();
  } catch (e) {
    donnees = { liens: [], parametres: [] };
    document.getElementById("contenu").replaceChildren(
      h("div", { class: "vote-conteneur" },
        carteEtat(null, "Scrutin inaccessible",
          "La lecture du scrutin a échoué : " + (e && e.message || e) + ". Réessayer, ou contactez le secrétariat.")));
    return;
  }
  construisPied();
  rendu();
  if (!DEMO) {
    // Avancement automatique : la page relit sa ligne périodiquement
    // (question suivante, ouverture, clôture), sans jamais écrire.
    setInterval(async () => {
      if (document.hidden) return;
      try {
        donnees = await chargeDonnees();
        construisPied();
        rendu();
      } catch (e) { /* jeton expiré : le prochain cycle réessaiera */ }
    }, 10000);
  }
}

demarre();
