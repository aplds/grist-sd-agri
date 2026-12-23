// Transports de données v3 : le widget Grist en production, une fixture
// locale en mode démo (recette de l'interface, aperçu du guide).
//
// Les deux transports exposent la même interface : list, create, update.
// Le mode démo n'écrit que dans la mémoire de la page : rien ne touche
// un document Grist, et les colonnes dérivées y sont précalculées.

import { roleActif, moiId, auteurDefautDemo } from "./roles.js";
import { TYPES_SEANCE_COLLEGE } from "../schema.js";
import { isoLocale } from "./ui.js";
import { journalise, sauveEtat } from "./autonome.js";

// ---- Limite d'upload des pièces jointes ----
// Le serveur Grist applique GRIST_MAX_UPLOAD_ATTACHMENT_MB (réponse 413 si
// dépassé) ; le widget pré-contrôle la même limite côté client pour un
// message immédiat et clair. Une seule valeur à régler ici quand la limite
// du serveur change.
export const LIMITE_PIECE_MO = 50;

// Taille lisible : « 512 o », « 1,5 Ko », « 12 Mo ».
export function fmtTaille(octets) {
  const n = Number(octets) || 0;
  if (n < 1024) return n + " o";
  if (n < 1048576) return (n / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " Ko";
  return (n / 1048576).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " Mo";
}

// Lève une erreur claire si le fichier dépasse la limite d'upload.
export function verifieTaille(fichier, limiteMo = LIMITE_PIECE_MO) {
  if (fichier && typeof fichier.size === "number" && limiteMo > 0 && fichier.size > limiteMo * 1048576) {
    throw new Error("Fichier trop volumineux : « " + fichier.name + " » fait " + fmtTaille(fichier.size) +
      " — la limite d'upload est de " + limiteMo + " Mo (GRIST_MAX_UPLOAD_ATTACHMENT_MB sur le serveur).");
  }
  return true;
}

export class ApiGrist {
  constructor() {
    this.pret = false;
  }

  async boot() {
    await globalThis.grist.ready();
    const tok = await globalThis.grist.getAccessToken({ readOnly: false });
    if (!tok || !tok.token) throw new Error("token d'accès absent (niveau Full access requis)");
    // Le widget peut etre servi depuis une autre origine que Grist (cas
    // de l hebergement statique github.io) : le hostname du referent, celui
    // de la page Grist hote, est le bon remplacement pour l adresse de
    // dev 0.0.0.0 signalee par le serveur, jamais celui du widget lui-meme.
    let hote = "";
    try { hote = new URL(document.referrer).hostname; } catch (e) { /* referent absent */ }
    this.base = tok.baseUrl.replace("0.0.0.0", hote || location.hostname);
    this.token = tok.token;
    this.pret = true;
  }

  _url(p) {
    return this.base + p + (p.includes("?") ? "&" : "?") + "auth=" + encodeURIComponent(this.token);
  }

  async _json(res) {
    const t = await res.text();
    if (!res.ok) throw new Error("HTTP " + res.status + " : " + t.slice(0, 300));
    try { return JSON.parse(t); } catch { return t; }
  }

  async list(table) {
    const j = await this._json(await fetch(this._url("/tables/" + table + "/records")));
    return (j.records || []).map((r) => ({ id: r.id, fields: r.fields || {} }));
  }

  // Colonnes à formule du document : Grist les recalcule seul et refuse
  // toute écriture directe (400 « Can't save value to formula column »).
  // Le portage JS de la démo écrit ces champs localement (carte 118) ;
  // côté production on les retire de l'envoi, le document les recalcule
  // (Voie_procedure, Etat, Annee, Archivee, Documents_attendus...).
  // Ne retirer que les formules NON VIDES : les colonnes Reference créées
  // par le bootstrap portent isFormula vrai avec formule vide, Grist les
  // accepte en écriture (elles deviennent colonnes de données au premier
  // enregistrement, constat E2E). Les formules déclenchées (isFormula
  // faux, recalcWhen) restent inscriptibles aussi.
  async _colonnesFormule(table) {
    if (!this._formules) this._formules = new Map();
    if (!this._formules.has(table)) {
      const j = await this._json(await fetch(this._url("/tables/" + table + "/columns")));
      this._formules.set(table, new Set((j.columns || [])
        .filter((c) => c.fields && c.fields.isFormula && String(c.fields.formula || "").trim())
        .map((c) => c.id)));
    }
    return this._formules.get(table);
  }

  async _sansFormules(table, fields) {
    const formules = await this._colonnesFormule(table);
    if (!formules.size) return fields;
    const garde = {};
    for (const [cle, val] of Object.entries(fields)) {
      if (!formules.has(cle)) garde[cle] = val;
    }
    return garde;
  }

  async create(table, fields) {
    fields = await this._sansFormules(table, fields);
    const j = await this._json(await fetch(this._url("/tables/" + table + "/records"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ records: [{ fields }] }),
    }));
    return (j.records && j.records[0] && j.records[0].id) || null;
  }

  async update(table, id, fields) {
    fields = await this._sansFormules(table, fields);
    await this._json(await fetch(this._url("/tables/" + table + "/records"), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ records: [{ id, fields }] }),
    }));
  }

  // Transport brut du bootstrap (get/post/patch/del) : l'initialisation
  // depuis l'interface utilise les mêmes routes que la page dédiée
  // widget-init.html (le bouton « Initialiser l'établissement » passe
  // l'instance entière au bootstrap, qui parle en chemins d'API).
  async get(p) { return this._json(await fetch(this._url(p))); }
  async post(p, body) {
    return this._json(await fetch(this._url(p), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }));
  }
  async patch(p, body) {
    return this._json(await fetch(this._url(p), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }));
  }
  async del(p, body) {
    return this._json(await fetch(this._url(p), {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }));
  }

  // Suppression d'une ligne, au mieux-effort : l'API de Grist n'expose
  // aucune route DELETE dans certaines versions (constat 1.7.22). Renvoie
  // true si la ligne a réellement été supprimée, false sinon (l'appelant
  // garde alors la ligne comme coquille vide, masquée par l'interface).
  async supprime(table, id) {
    try {
      const res = await fetch(this._url("/tables/" + table + "/records/" + id), {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  // Double écriture : actions utilisateur groupées (applyUserActions),
  // exécutées avec les droits du compte courant — Editor restreint en
  // production, jamais une session Owner. Un seul appel par geste, sans
  // présumer d'atomicité : l'appelant contrôle le résultat et journalise.
  async applique(actions) {
    return globalThis.grist.docApi.applyUserActions(actions);
  }

  // Adresse du compte Grist courant. Le plugin API ne l'expose pas ; on
  // la lit par effet de bord : les formules déclenchées reçoivent un
  // paramètre « user » (le compte qui écrit), donc en posant un ping
  // (horodatage) sur la ligne « qui_suis_je » de la table Parametres, sa
  // colonne Utilisateur (formule déclenchée « return user.Email ») se
  // recalcule au nom du compte qui écrit — puis on la relit. Renvoie
  // null silencieusement si la table manque, si le compte ne peut pas
  // écrire (lecteur) ou si l'adresse reste anonyme : le profil déclaré
  // (Paramètres, Mon profil) fait alors foi.
  async quiSuisJe() {
    try {
      const j = await this._json(await fetch(this._url("/tables/Parametres/records")));
      const ligne = (j.records || []).find((r) => r.fields && r.fields.Cle === "qui_suis_je");
      if (!ligne) return null;
      await this.applique([["UpdateRecord", "Parametres", ligne.id, { Ping: String(Date.now()) }]]);
      const j2 = await this._json(await fetch(this._url("/tables/Parametres/records")));
      const apres = (j2.records || []).find((r) => r.id === ligne.id);
      const u = apres && apres.fields && apres.fields.Utilisateur;
      if (typeof u !== "string" || !u) return null;
      const v = u.trim().toLowerCase();
      if (v.startsWith("anonymous") || v.startsWith("anon@")) return null;
      return v;
    } catch {
      return null;
    }
  }

  // ---- Pièces jointes (API attachments, éprouvée sur 1.7.22 et sur
  // grist.numerique.gouv.fr via le PoC grist-file-manager) ----

  // Envoie un fichier au document ; renvoie l'identifiant de la pièce,
  // à écrire dans une cellule de colonne Attachments au format ["L", id].
  // Pré-contrôle de la taille (limite client) + message clair si le serveur
  // répond 413 (GRIST_MAX_UPLOAD_ATTACHMENT_MB).
  async envoieFichier(fichier) {
    verifieTaille(fichier);
    const fd = new FormData();
    fd.append("upload", fichier, fichier.name);
    // Piège anti-CSRF : sans cet en-tête, Grist répond 401 même avec jeton.
    const res = await fetch(this._url("/attachments"), {
      method: "POST",
      headers: { "X-Requested-With": "XMLHttpRequest" },
      body: fd,
    });
    if (res.status === 413) {
      throw new Error("Fichier trop volumineux : « " + fichier.name + " » dépasse la limite du serveur " +
        "(GRIST_MAX_UPLOAD_ATTACHMENT_MB).");
    }
    const j = await this._json(res);
    return Array.isArray(j) ? j[0] : null;
  }

  // Métadonnées des pièces du document (nom, taille) : id -> { nom, taille }.
  async metaFichiers() {
    try {
      const j = await this._json(await fetch(this._url("/attachments")));
      const m = {};
      for (const r of (j.records || [])) {
        m[r.id] = { nom: r.fields.fileName, taille: r.fields.fileSize };
      }
      return m;
    } catch {
      return {};
    }
  }

  // Adresse de téléchargement directe (lien href, jeton inclus).
  urlFichier(idPiece) {
    return this._url("/attachments/" + idPiece + "/download");
  }

  // Copie intégrale d'une pièce : téléchargement du blob, puis
  // re-téléversement comme pièce neuve. Un attachement Grist vit tant
  // qu'au moins une cellule le référence : quand la dernière référence
  // disparaît (pièce supprimée, fichier remplacé, retrait des orphelins),
  // il est effacé et toute copie de référence ["L", id] devient
  // pendante — téléchargement 404 pour tout le monde, propriétaire
  // compris (« file not available on site » dans l'interface). Une ligne
  // publiée reçoit donc sa propre copie re-téléversée : elle survit à la
  // disparition de la pièce source, et le lecteur anonyme la télécharge
  // via sa cellule Pub_Documents (jeton + tableId/colId/rowId).
  async copieFichier(idSource) {
    const rep = await fetch(this.urlFichier(idSource));
    if (!rep.ok) {
      throw new Error("Téléchargement impossible de la pièce " + idSource + " (HTTP " + rep.status + ").");
    }
    const meta = await this.metaFichiers();
    const nom = (meta[idSource] && meta[idSource].nom) || ("piece-" + idSource);
    const blob = await rep.blob();
    return this.envoieFichier(new File([blob], nom, { type: blob.type }));
  }

  // Retrait définitif de toutes les pièces qu'aucune cellule ne référence
  // (document entier). C'est la seule suppression exposée par Grist.
  async retirerOrphelins() {
    const res = await fetch(this._url("/attachments/removeUnused"), {
      method: "POST",
      headers: { "X-Requested-With": "XMLHttpRequest" },
    });
    if (res.status === 403 || res.status === 404) {
      throw new Error("cette version de Grist ne permet pas le retrait des pièces orphelines (HTTP " + res.status + ")");
    }
    await this._json(res);
  }
}

// PDF minimal mais valide (xref correct, une page, une ligne de texte)
// pour les fichiers fictifs de la démo : téléchargement et aperçu se
// comportent comme en production, au contenu explicitement fictif.
// Le texte reste ASCII (évité dans la police Type1 standard : les
// accents deviennent des traits d'union bas).
function pdfDemonstration(texte) {
  const ascii = String(texte || "démonstration").replace(/[^ -~]/g, "-")
    .replace(/([()\\])/g, "\\$1");
  const objs = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 340 140]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
  ];
  const contenu = "BT /F1 12 Tf 20 90 Td (" + ascii + ") Tj ET";
  objs.push("<</Length " + contenu.length + ">>stream\n" + contenu + "\nendstream");
  objs.push("<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>");
  let corps = "%PDF-1.4\n";
  const offsets = [];
  objs.forEach((o, i) => { offsets.push(corps.length); corps += (i + 1) + " 0 obj\n" + o + "\nendobj\n"; });
  const xref = corps.length;
  corps += "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n";
  for (const off of offsets) corps += String(off).padStart(10, "0") + " 00000 n \n";
  corps += "trailer\n<</Size " + (objs.length + 1) + "/Root 1 0 R>>\nstartxref\n" + xref + "\n%%EOF";
  return new Blob([corps], { type: "application/pdf" });
}

export class ApiDemo {
  constructor(donnees, opts = {}) {
    this.donnees = donnees;
    // Base plausible (inerte) : les liens de suivi et de vote se composent
    // en démo comme en production, sans jamais pointer vers un document.
    this.base = "https://etablissement.example.fr/o/docs/docs/DEMO";
    // Mode autonome : la démo persistante (?demo=1&autonome=1). Chaque
    // écriture part dans le stockage du navigateur et se journalise.
    this._autonome = !!(opts && opts.autonome);
    this.pret = true;
    this._seq = {};
    this._fichiers = new Map(); // id simulé -> { nom, blob }
    // Pièces déjà référencées par la fixture (Pieces et Depots : les
    // dépôts en ligne portent aussi des fichiers, copiés vers le dossier
    // par « Communiquer ») : on leur donne un contenu fictif en mémoire
    // pour que nom et taille s'affichent comme en prod.
    for (const p of [...this._table("Pieces"), ...this._table("Depots")]) {
      for (const id of p.fields.Fichier || []) {
        if (typeof id === "number" && !this._fichiers.has(id)) {
          this._fichiers.set(id, {
            nom: "piece-" + id + ".pdf",
            blob: pdfDemonstration("Pièce " + id + " — contenu de démonstration (fictif)"),
          });
        }
      }
    }
  }

  async boot() {}

  _table(t) {
    if (!this.donnees[t]) this.donnees[t] = [];
    return this.donnees[t];
  }

  async list(table) {
    return JSON.parse(JSON.stringify(this._table(table)));
  }

  // Mode autonome : chaque écriture part dans le stockage du navigateur
  // et laisse sa trace au journal des opérations. En démo simple, rien
  // ne se passe : la page reste éphémère.
  _noteAutonome(action, table, detail) {
    if (!this._autonome) return;
    journalise({ action, table, detail });
    sauveEtat(this.donnees);
  }

  // Démo : la colonne Affaires des séances est dérivée des actes (colonne
  // à formule côté Grist). Pas de moteur de formules ici : on la recalcule
  // à la main après chaque écriture d'acte, pour que la vue Séances montre
  // ses affaires comme le document le ferait.
  _resyncAffairesSeances() {
    const actes = this._table("Actes");
    for (const s of this._table("Seances")) {
      const ids = [...new Set(actes
        .filter((a) => a.fields.Seance === s.id && a.fields.Affaire)
        .map((a) => a.fields.Affaire))];
      s.fields.Affaires = ["L", ...ids];
    }
  }

  // Démo : portage JS des formules Grist de Seances.Appelles, Presents et
  // Quorum (schema.js). Comme le document, le quorum ne se calcule que
  // pour les séances de collège (formation qui délibère : examen, audience,
  // délibéré) ; pour les autres types la colonne reste vide.
  // Module vote (démo) : recalcul des colonnes formules du document —
  // question courante par sévérité, sanction retenue, participation et
  // vote one-shot par lien, doublons d'empreinte. Même mécanique que les
  // formules Python de v3/schema.js, pour que la démo se conduise comme
  // le document réel.
  _deriveVote(idSeance) {
    const s = this._table("Vote_Seances").find((x) => x.id === idSeance);
    if (!s) return;
    const liens = this._table("Vote_Liens").filter((l) => l.fields.Seance === idSeance);
    const actifs = liens.filter((l) => l.fields.Actif !== false);
    s.fields.Presents = actifs.length;
    const questions = this._table("Vote_Questions")
      .filter((q) => q.fields.Seance === idSeance)
      .sort((a, b) => (a.fields.Severite || 99) - (b.fields.Severite || 99) || a.id - b.id);
    const votes = this._table("Votes");
    const bulletins = (q) => votes.filter((v) => v.fields.Question === q.id);
    for (const q of questions) q.fields.Bulletins = bulletins(q).length;
    const n = actifs.length;
    let courante = null;
    let retenue = "";
    for (const q of questions) {
      const bs = bulletins(q);
      const pour = bs.filter((v) => v.fields.Choix === "Pour").length;
      if (n && pour * 2 > n) { retenue = q.fields.Libelle || ""; break; }
      if (bs.length < n) { courante = q; break; }
    }
    s.fields.Question_Courante = courante ? courante.id : null;
    s.fields.Sanction_retenue = retenue;
    for (const l of liens) {
      const emp = String(l.fields.Empreinte || "");
      l.fields.Ouverte = s.fields.Ouvert === true;
      l.fields.Question_id = courante ? courante.id : null;
      l.fields.Question_texte = courante ? (courante.fields.Libelle || "") : "";
      l.fields.Sel = String(s.fields.Sel_Seance || "");
      l.fields.Cloturee = s.fields.Ouvert !== true;
      l.fields.Debouche = retenue;
      l.fields.A_vote = !!(courante && emp &&
        bulletins(courante).some((v) => String(v.fields.Empreinte || "") === emp));
    }
    for (const v of votes) {
      const emp = String(v.fields.Empreinte || "");
      v.fields.Doublon = !!emp &&
        votes.filter((x) => x.fields.Question === v.fields.Question &&
          String(x.fields.Empreinte || "") === emp).length > 1;
    }
  }

  // Séance(s) de scrutin à recalculer après une écriture du module vote.
  _deriveVoteApres(table, id, fields) {
    if (table === "Vote_Seances") this._deriveVote(id);
    else if (table === "Vote_Questions" || table === "Vote_Liens" || table === "Vote_Membres") {
      if (fields && fields.Seance) this._deriveVote(fields.Seance);
    } else if (table === "Votes") {
      const q = this._table("Vote_Questions").find((x) => x.id === (fields && fields.Question));
      if (q) this._deriveVote(q.fields.Seance);
    }
  }

  _deriveSeance(id) {
    const s = this._table("Seances").find((x) => x.id === id);
    if (!s) return;
    const parts = this._table("Participations").filter((p) => p.fields.Seance === id && p.fields.Membre);
    const appeles = new Set(parts.map((p) => p.fields.Membre));
    const presents = new Set(parts.filter((p) => p.fields.Present).map((p) => p.fields.Membre));
    s.fields.Appelles = appeles.size;
    s.fields.Presents = presents.size;
    if (!TYPES_SEANCE_COLLEGE.includes(s.fields.Type)) {
      s.fields.Quorum = null;
      return;
    }
    let qmin = 3;
    const ligne = this._table("Catalogues").find((r) =>
      r.fields.Categorie === "Paramètre" && r.fields.Cle === "quorum_minimal");
    const v = Number(ligne && ligne.fields.Valeur);
    if (Number.isFinite(v) && v > 0) qmin = Math.trunc(v);
    const president = parts.some((p) => p.fields.Role === "Président" && p.fields.Present);
    s.fields.Quorum = Boolean(president) &&
      presents.size >= Math.max(qmin, Math.ceil(appeles.size / 2));
  }

  // Démo : arithmétique de dates des formules Grist (mois et années
  // ajoutés, quantième borné au dernier jour du mois).
  _plusMois(iso, n) {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const mo = +m[2] + Math.trunc(n) - 1;
    const y = +m[1] + Math.floor(mo / 12);
    const mm = ((mo % 12) + 12) % 12 + 1;
    const fin = new Date(Date.UTC(y, mm, 0)).getUTCDate();
    return y + "-" + String(mm).padStart(2, "0") + "-" + String(Math.min(+m[3], fin)).padStart(2, "0");
  }

  _plusAns(iso, n) {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const y = +m[1] + Math.trunc(n);
    const bissextile = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const max = { 2: bissextile ? 29 : 28 }[+m[2]] || 31;
    return y + "-" + m[2] + "-" + String(Math.min(+m[3], max)).padStart(2, "0");
  }

  // Démo : portage JS des formules Grist de Decisions.Fin_delai_appel et
  // Decisions.Effacement_prevu (schema.js) — deux mois après la
  // notification pour l'appel, trois ans pour l'effacement des
  // sanctions effaçables.
  _deriveDecision(champs) {
    const out = {};
    if (!champs.Date_notification) return out;
    if (!champs.Fin_delai_appel) out.Fin_delai_appel = this._plusMois(champs.Date_notification, 2);
    if (!champs.Effacement_prevu) {
      const sanction = champs.Sanction ? this._table("Catalogues").find((c) => c.id === champs.Sanction) : null;
      if (sanction && sanction.fields.Effacable) out.Effacement_prevu = this._plusAns(champs.Date_notification, 3);
    }
    return out;
  }

  // Démo : portage JS de la formule Grist de Actes.Echeance (schema.js).
  // Les délais vivent dans Catalogues (catégorie Paramètre) ; à défaut,
  // les délais légaux font foi. En production, la colonne à formule
  // recalcule à chaque écriture — ici, le calcul suit create/update.
  _echeanceActe(champs) {
    const JOURS = {
      "Convocation": ["delai_convocation_jours", 15],
      "Consultation du dossier": ["delai_consultation_dossier_jours", null],
      "Entretien simplifié": ["delai_entretien_r811_40_jours", 8],
      "Réponse à la proposition": ["delai_reponse_proposition_jours", null],
      "Récusation": ["delai_recusation_jours", null],
      "Clôture": ["delai_cloture_instruction_jours", null],
    };
    const MOIS = {
      "Renvoi de section": ["delai_decision_renvoi_mois", null],
      "Supplément d'instruction": ["delai_supplement_mois", 2],
      "Notification": ["delai_recours_mois", 2],
    };
    const param = (cle, defaut) => {
      const ligne = this._table("Catalogues").find((r) =>
        r.fields.Categorie === "Paramètre" && r.fields.Cle === cle);
      const v = Number(ligne && ligne.fields.Valeur);
      return Number.isFinite(v) && v > 0 ? v : defaut;
    };
    const plusMois = (iso, n) => this._plusMois(iso, n);
    const decaleJours = (iso, n) => {
      const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (!m) return null;
      return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) + n * 86400000).toISOString().slice(0, 10);
    };
    if (!champs.Date) return null;
    const affaire = champs.Affaire ? this._table("Affaires").find((a) => a.id === champs.Affaire) : null;
    const voie = affaire ? String(affaire.fields.Voie_procedure || "") : "";
    let cle = null, defaut = null, unite = null;
    if (champs.Type === "Désignation du rapporteur" && voie.startsWith("Usagers")) {
      cle = "delai_rapport_usagers_mois"; defaut = 2; unite = "mois";
    } else if (champs.Type === "Commission d'instruction") {
      cle = "delai_rapport_ec_mois"; defaut = 4; unite = "mois";
    } else if (JOURS[champs.Type]) {
      [cle, defaut] = JOURS[champs.Type]; unite = "jours";
    } else if (MOIS[champs.Type]) {
      [cle, defaut] = MOIS[champs.Type]; unite = "mois";
    } else return null;
    const v = param(cle, defaut);
    if (v === null || v === undefined) return null;
    return unite === "jours" ? decaleJours(champs.Date, v) : plusMois(champs.Date, v);
  }

  // Démo : portage JS des formules Grist d'Affaires (schema.js) —
  // Voie_procedure, Etat, Prochaine_action, Archivee, Prochaine_echeance.
  // En production, ce sont des colonnes à formule qui se recalculent
  // seules ; ici, le calcul suit chaque écriture qui peut les changer
  // (carte 118 : le pipeline vit aussi dans la démo et l'export autonome).
  _deriveAffaire(id) {
    const a = this._table("Affaires").find((x) => x.id === id);
    if (!a) return;
    const f = a.fields;
    const section = f.Section ? this._table("Sections").find((s) => s.id === f.Section) : null;
    // Comme la formule Grist (schema.js), la voie se recalcule TOUJOURS
    // depuis le type de section et la procédure ; la valeur stockée n'est
    // qu'un repli quand la section manque (une bascule de procédure doit
    // changer la voie, même si une valeur obsolète traîne).
    const voie = section
      ? (section.fields.Type === "Enseignants-chercheurs"
        ? "Enseignants-chercheurs — Ordinaire"
        : (section.fields.Type || "Usagers") + " — " + (f.Procedure || "Ordinaire"))
      : (f.Voie_procedure || "");
    f.Voie_procedure = voie;
    if (!voie) return;
    const etapes = this._table("Etapes")
      .filter((e) => e.fields.Voie === voie)
      .sort((x, y) => (x.fields.Ordre || 0) - (y.fields.Ordre || 0));
    if (!etapes.length) return;
    const types = new Set(this._table("Actes")
      .filter((x) => x.fields.Affaire === id)
      .map((x) => x.fields.Type));
    // Lecture chronologique, même règle que la formule Etat (schema.js) :
    // l'état vient du DERNIER acte daté dont le type est déclencheur, à
    // égalité de date l'ordre des étapes départage ; le renvoi d'examen
    // reboucle vers l'étape visée par Retour_vers.
    const declencheurs = new Map(etapes.map((e) => [e.fields.Acte_declencheur, e]));
    const ordreDe = (t) => (declencheurs.get(t) || { fields: {} }).fields.Ordre || 0;
    const actesDates = this._table("Actes")
      .filter((x) => x.fields.Affaire === id && x.fields.Date && declencheurs.has(x.fields.Type))
      .sort((x, y) => String(x.fields.Date).localeCompare(String(y.fields.Date)) ||
        ordreDe(x.fields.Type) - ordreDe(y.fields.Type));
    const derniere = actesDates.length ? declencheurs.get(actesDates[actesDates.length - 1].fields.Type) : null;
    const recoursEnCours = this._table("Recours").some((r) =>
      r.fields.Affaire === id && String(r.fields.Issue || "En cours").trim() === "En cours");
    f.Etat = recoursEnCours ? "Appel" : (derniere ? derniere.fields.Libelle : etapes[0].fields.Libelle);
    const cible = derniere && derniere.fields.Retour_vers
      ? etapes.find((e) => e.fields.Libelle === derniere.fields.Retour_vers) : null;
    const suivante = !derniere ? etapes[0] : cible ||
      etapes.find((e) => (e.fields.Ordre || 0) > (derniere.fields.Ordre || 0) && !e.fields.Optionnelle) || null;
    f.Prochaine_action = suivante
      ? "Enregistrer : " + (suivante.fields.Acte_declencheur || "?") + " (" + suivante.fields.Libelle + ")"
      : "—";
    const cejour = isoLocale(new Date()).slice(0, 10);
    const fins = this._table("Decisions")
      .filter((d) => d.fields.Affaire === id && d.fields.Fin_delai_appel)
      .map((d) => String(d.fields.Fin_delai_appel).slice(0, 10));
    f.Archivee = !recoursEnCours &&
      (types.has("Clôture") || (fins.length > 0 && fins.every((x) => x < cejour)));
    const ech = this._table("Actes")
      .filter((x) => x.fields.Affaire === id && x.fields.Echeance)
      .map((x) => String(x.fields.Echeance).slice(0, 10))
      .filter((d) => d > cejour)
      .sort();
    f.Prochaine_echeance = ech.length ? ech[0] : null;
  }

  async create(table, fields) {
    const t = this._table(table);
    const max = t.reduce((m, r) => Math.max(m, r.id), 0);
    const id = max + 1;
    // Démo : pas de document Grist, l'auteur d'un message est la personne
    // au clavier — le profil déclaré dans Paramètres s'il est défini, la
    // personne titulaire du rôle sinon — et l'horodatage est ramené à
    // l'heure locale (en production, c'est le document qui inscrit le
    // compte réel à l'écriture, via la formule déclenchée de la colonne
    // Auteur).
    if (table === "Messages") {
      fields = { ...fields };
      if (!fields.Auteur) fields.Auteur = this.auteurMessage();
      if (typeof fields.Date === "string") fields.Date = isoLocale(new Date(fields.Date));
    }
    if (table === "Actes" && !fields.Echeance) {
      fields = { ...fields, Echeance: this._echeanceActe(fields) || null };
    }
    if (table === "Decisions") {
      const derivees = this._deriveDecision(fields);
      if (Object.keys(derivees).length) fields = { ...fields, ...derivees };
    }
    t.push({ id, fields: { ...fields } });
    if (table === "Actes") this._resyncAffairesSeances();
    if (table === "Seances") this._deriveSeance(id);
    else if (table === "Participations" && fields.Seance) this._deriveSeance(fields.Seance);
    if (table === "Affaires") this._deriveAffaire(id);
    else if ((table === "Actes" || table === "Decisions" || table === "Recours") && fields.Affaire) {
      this._deriveAffaire(fields.Affaire);
    }
    this._deriveVoteApres(table, id, fields);
    this._noteAutonome("création", table, "ligne " + id);
    return id;
  }

  // Personne qui signe les messages en démo : le profil « qui suis-je »
  // s'il est déclaré, sinon la personne titulaire du rôle actif.
  auteurMessage() {
    const moi = Number(moiId());
    if (moi) {
      const m = this._table("Membres").find((x) => x.id === moi);
      if (m) return ((m.fields.Civilite || "") + " " + m.fields.Prenom + " " + m.fields.NOM).trim();
    }
    return auteurDefautDemo();
  }

  async update(table, id, fields) {
    const r = this._table(table).find((x) => x.id === id);
    if (r) {
      Object.assign(r.fields, fields);
      // Démo : l'échéance dérivée suit la date, le type ou l'affaire,
      // comme la formule Grist (sauf échéance fournie à la main).
      if (table === "Actes" && !("Echeance" in fields) &&
          ("Date" in fields || "Type" in fields || "Affaire" in fields)) {
        r.fields.Echeance = this._echeanceActe(r.fields) || null;
      }
      if (table === "Decisions" &&
          ("Date_notification" in fields || "Sanction" in fields)) {
        const derivees = this._deriveDecision(r.fields);
        if (!("Fin_delai_appel" in fields) && derivees.Fin_delai_appel) {
          r.fields.Fin_delai_appel = derivees.Fin_delai_appel;
        }
        if (!("Effacement_prevu" in fields)) {
          r.fields.Effacement_prevu = derivees.Effacement_prevu || null;
        }
      }
    }
    if (table === "Actes") this._resyncAffairesSeances();
    if (table === "Seances") this._deriveSeance(id);
    else if (table === "Participations" && r && r.fields.Seance) this._deriveSeance(r.fields.Seance);
    if (table === "Affaires") this._deriveAffaire(id);
    else if (table === "Actes" || table === "Decisions" || table === "Recours") {
      const aff = (r && r.fields.Affaire) || fields.Affaire;
      if (aff) this._deriveAffaire(aff);
    }
    this._deriveVoteApres(table, id, r ? r.fields : fields);
    this._noteAutonome("modification", table, "ligne " + id + " (" + Object.keys(fields).join(", ") + ")");
  }

  async supprime(table, id) {
    const t = this._table(table);
    const i = t.findIndex((x) => x.id === id);
    const aff = i >= 0 ? t[i].fields.Affaire : null;
    const seance = i >= 0 ? t[i].fields.Seance : null;
    const champsVote = i >= 0 ? { ...t[i].fields } : null;
    if (i >= 0) t.splice(i, 1);
    if (champsVote && table === "Votes") {
      const q = this._table("Vote_Questions").find((x) => x.id === champsVote.Question);
      if (q) this._deriveVote(q.fields.Seance);
    } else if (champsVote && (table === "Vote_Questions" || table === "Vote_Liens" || table === "Vote_Membres")) {
      if (champsVote.Seance) this._deriveVote(champsVote.Seance);
    }
    if (table === "Actes") this._resyncAffairesSeances();
    if (table === "Participations" && seance) this._deriveSeance(seance);
    if ((table === "Actes" || table === "Decisions" || table === "Recours") && aff) {
      this._deriveAffaire(aff);
    }
    this._noteAutonome("suppression", table, "ligne " + id);
    return true;
  }

  // Démo : pas de compte Grist derrière, pas d'identité à détecter —
  // le profil déclaré à la main fait foi.
  async quiSuisJe() {
    return null;
  }

  // Démo : interprétation minimale des actions utilisateur (le même format
  // que grist.docApi.applyUserActions) dans les tables en mémoire.
  async applique(actions) {
    const ids = [];
    for (const a of actions || []) {
      const nom = a[0], table = a[1];
      if (nom === "AddRecord") ids.push(await this.create(table, a[3]));
      else if (nom === "BulkAddRecord") {
        // Format réel Grist : identifiants (null pour la création) puis une
        // carte colonne -> liste de valeurs, convertie ici en lignes.
        const n = (a[2] || []).length;
        for (let i = 0; i < n; i++) {
          const f = {};
          for (const [c, vals] of Object.entries(a[3] || {})) f[c] = vals[i];
          ids.push(await this.create(table, f));
        }
      }
      else if (nom === "UpdateRecord") await this.update(table, a[2], a[3]);
      else if (nom === "BulkRemoveRecord") for (const id of a[2] || []) await this.supprime(table, id);
      else throw new Error("Action inconnue (démo) : " + nom);
    }
    return { ids };
  }

  // Démo : le fichier vit en mémoire dans la page (aucun document Grist).
  // Même pré-contrôle de taille qu'en production (message clair au-delà).
  async envoieFichier(fichier) {
    verifieTaille(fichier);
    const id = (this._seq.fichiers = (this._seq.fichiers || 1000) + 1);
    this._fichiers.set(id, { nom: fichier.name, blob: fichier });
    return id;
  }

  // Démo : métadonnées des fichiers déposés en mémoire.
  async metaFichiers() {
    const m = {};
    for (const [id, f] of this._fichiers) m[id] = { nom: f.nom, taille: f.blob.size };
    return m;
  }

  urlFichier(idPiece) {
    const f = this._fichiers.get(idPiece);
    return f ? URL.createObjectURL(f.blob) : null;
  }

  // Démo : même contrat que l'API réelle — la copie est une pièce neuve
  // du magasin mémoire (nouvel identifiant), jamais la référence copiée
  // depuis la ligne d'origine.
  async copieFichier(idSource) {
    const f = this._fichiers.get(idSource);
    if (!f) throw new Error("Fichier inconnu (démo) : " + idSource);
    return this.envoieFichier(new File([f.blob], f.nom, { type: f.blob.type }));
  }

  // Démo : retire du magasin les fichiers qu'aucune ligne ne référence.
  async retirerOrphelins() {
    const utilises = new Set();
    for (const p of this._table("Pieces")) {
      for (const id of p.fields.Fichier || []) if (typeof id === "number") utilises.add(id);
    }
    for (const id of [...this._fichiers.keys()]) if (!utilises.has(id)) this._fichiers.delete(id);
  }
}
