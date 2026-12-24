// Store v3 : charge les tables une fois par cycle, normalise les dates
// (Grist les renvoie en secondes epoch) et indexe par identifiant.
// La lecture est centralisée ici : les vues ne connaissent jamais l'API.

import { isoLocale } from "./ui.js";

const TABLES = [
  "Etablissement", "Sections", "Secretaires", "Attributions", "Membres", "Personnes",
  "Affaires", "Actes", "Pieces", "Seances", "Participations",
  "Commissions", "Commission_Membres", "Compositions",
  "Decisions", "Recours", "Documents", "Catalogues", "Etapes", "Documents_actes",
  "Trames", "Formats", "Destinataires", "Messages", "GristHidden_IA",
  "Jonctions", "Affaire_Personnes", "Suivi_Acces", "Suivi_Journal", "Parametres",
  "Depots",
  "Pub_Habilitations", "Pub_Evenements", "Pub_Documents", "Pub_Parametres",
  "Vote_Seances", "Vote_Membres", "Vote_Questions", "Vote_Liens", "Votes",
  "Courriels", "Accuses",
];

const COLONNES_DATE = new Set([
  "Date", "Echeance", "Prochaine_echeance", "Fin_delai_appel", "Effacement_prevu",
  "Date_naissance", "Date_piece", "Date_seance", "Date_prononcement",
  "Date_notification", "Date_d_introduction", "Mandat_debut", "Mandat_fin",
  "Date_enregistrement", "Date_activation", "Date_retrait",
  "Date_Seance", "Purge_Le",
]);

const isoDate = (epoch) => new Date(epoch * 1000).toISOString().slice(0, 10);

export class Store {
  constructor(api) {
    this.api = api;
    this.donnees = {};
    this.initialise = false;
    this.chargeLe = null;
  }

  // Le jeton d'accès Grist vit moins longtemps que la page : boot()
  // ne l'obtient qu'une fois au chargement, et quand il expire les
  // rechargements périodiques échouent en rafale. Le comportement voulu :
  // rafraîchir le jeton (re-boot) et retenter une fois ; si l'échec
  // persiste alors que des données sont déjà affichées, remonter
  // l'exception SANS toucher à this.donnees — l'interface garde ses
  // données et la page « Initialisation » ne réapparaît pas (le prochain
  // cycle réessaiera). Au tout premier chargement, on dégrade comme
  // avant (tables vides) : un document réellement vide ou partiel
  // reste affichable.
  async charge(tentative = 0) {
    const res = await Promise.allSettled(TABLES.map((t) => this.api.list(t)));
    const echecs = res.filter((r) => r.status === "rejected");
    if (echecs.length && tentative === 0 && typeof this.api.boot === "function") {
      try { await this.api.boot(); }
      catch { /* jeton inaccessible : la tentative finale tranche */ }
      return this.charge(1);
    }
    if (echecs.length && this.initialise) {
      throw new Error("rechargement impossible (" + echecs.length + " table" + (echecs.length > 1 ? "s" : "") +
        " illisible" + (echecs.length > 1 ? "s" : "") + ") : " + String(echecs[0].reason) +
        " — les données affichées sont conservées");
    }
    const donnees = {};
    res.forEach((r, i) => {
      donnees[TABLES[i]] = r.status === "fulfilled" ? r.value : [];
    });
    for (const table of Object.keys(donnees)) {
      for (const rec of donnees[table]) {
        for (const [k, v] of Object.entries(rec.fields)) {
          // Les messages et les accusés de lecture portent un horodatage
          // complet : leur Date échappe à la normalisation en date simple
          // (traitée juste après).
          if ((table === "Messages" || table === "Accuses") && k === "Date") continue;
          if (COLONNES_DATE.has(k) && typeof v === "number" && v > 0) {
            rec.fields[k] = isoDate(v);
          }
        }
      }
    }
    // Les messages et les accusés de lecture portent un horodatage
    // complet : date et heure, à l'heure locale du lecteur (Grist stocke
    // des instants absolus).
    for (const rec of [...(donnees.Messages || []), ...(donnees.Accuses || [])]) {
      const v = rec.fields.Date;
      if (typeof v === "number" && v > 0) rec.fields.Date = isoLocale(new Date(v * 1000));
    }
    this.donnees = donnees;
    this.initialise = donnees.Affaires.length > 0 || donnees.Sections.length > 0;
    this.chargeLe = new Date();
    // Métadonnées des pièces jointes (nom, taille) du document.
    this.metaF = this.api.metaFichiers ? await this.api.metaFichiers() : {};
    return this;
  }

  // ---- lectures brutes ----
  table(t) { return this.donnees[t] || []; }
  parId(t, id) { return this.table(t).find((r) => r.id === id) || null; }
  champ(t, id, col) { const r = this.parId(t, id); return r ? r.fields[col] : null; }

  etablissement() { return this.table("Etablissement")[0] || null; }
  // Réglage interne du document (table Parametres, clé/valeur) : la
  // valeur brute, ou le défaut si la clé n'existe pas (ou est vide).
  parametre(cle, defaut = null) {
    const ligne = this.table("Parametres").find((p) => p.fields.Cle === cle);
    const v = ligne && ligne.fields.Valeur;
    return v !== undefined && v !== null && v !== "" ? v : defaut;
  }
  sections() { return this.table("Sections"); }
  membres(sectionId) {
    return this.table("Membres").filter((m) => m.fields.Section === sectionId);
  }
  affaires() { return this.table("Affaires"); }
  affaire(id) { return this.parId("Affaires", id); }
  actes(affaireId) {
    return this.table("Actes")
      .filter((a) => a.fields.Affaire === affaireId)
      .sort((a, b) => String(a.fields.Date || "").localeCompare(String(b.fields.Date || "")) || a.id - b.id);
  }
  acteSeance(affaireId, seanceId) {
    return this.table("Actes").find((a) =>
      a.fields.Affaire === affaireId && a.fields.Seance === seanceId && a.fields.Type === "Séance") || null;
  }
  seance(id) { return this.parId("Seances", id); }
  seances() {
    return this.table("Seances").slice().sort((a, b) =>
      String(a.fields.Date || "").localeCompare(String(b.fields.Date || "")));
  }
  participations(seanceId, affaireId) {
    return this.table("Participations").filter((p) =>
      p.fields.Seance === seanceId && (affaireId ? p.fields.Affaire === affaireId : true));
  }
  decisions(affaireId) {
    return this.table("Decisions").filter((d) => d.fields.Affaire === affaireId).sort((a, b) => String(a.fields.Date_prononcement || a.fields.Date_notification || a.fields.Date_seance || "").localeCompare(String(b.fields.Date_prononcement || b.fields.Date_notification || b.fields.Date_seance || "")) || a.id - b.id);
  }
  // Pièces actives du dossier (la corbeille est exclue de la fiche).
  pieces(affaireId) {
    return this.table("Pieces").filter((p) =>
      p.fields.Affaire === affaireId && p.fields.En_corbeille !== true && !p.fields.Vide_le);
  }
  // Corbeille : pièces mises de côté, restituables (les coquilles vidées
  // définitivement restent hors interface ; seule la vue brute les garde).
  corbeille() {
    return this.table("Pieces")
      .filter((p) => p.fields.En_corbeille === true && !p.fields.Vide_le)
      // Carte 154 : la suppression la plus récente en haut — ce qu'on
      // vient de mettre de côté apparaît en premier.
      .sort((a, b) => String(b.fields.Date_corbeille || "").localeCompare(String(a.fields.Date_corbeille || "")) || b.id - a.id);
  }
  // Identifiants de fichiers d'une pièce (colonne Attachments : ["L", id...]).
  idsFichier(piece) {
    const v = piece && piece.fields.Fichier;
    return Array.isArray(v) ? v.filter((x) => typeof x === "number") : [];
  }
  // Métadonnées d'un fichier du document : { nom, taille } ou null.
  metaFichier(id) { return (this.metaF || {})[id] || null; }
  nomFichier(id) { const m = this.metaFichier(id); return m ? m.nom : null; }
  tailleFichier(id) { const m = this.metaFichier(id); return m ? m.taille : null; }
  documents(affaireId) { return this.table("Documents").filter((d) => d.fields.Affaire === affaireId); }
  // Discussion du dossier : messages dans l'ordre chronologique.
  messages(affaireId) {
    return this.table("Messages")
      .filter((m) => m.fields.Affaire === affaireId)
      .sort((a, b) => String(a.fields.Date || "").localeCompare(String(b.fields.Date || "")) || a.id - b.id);
  }
  personne(id) { return this.parId("Personnes", id); }
  nomPersonne(id) {
    const p = this.personne(id);
    return p ? ((p.fields.Civilite || "") + " " + (p.fields.Prenom || "") + " " + (p.fields.Prenom ? "" : "") + (p.fields.NOM || "")).trim() : "—";
  }
  libelleCatalogue(id) { return this.champ("Catalogues", id, "Libelle") || "—"; }
  structureSection(id) { return this.champ("Sections", id, "Structure") || "—"; }
  etapes(voie) {
    return this.table("Etapes")
      .filter((e) => e.fields.Voie === voie)
      .sort((a, b) => (a.fields.Ordre || 0) - (b.fields.Ordre || 0));
  }
  docsActes(voie, acte) {
    return this.table("Documents_actes")
      .filter((d) => d.fields.Voie === voie && d.fields.Acte === acte)
      .sort((a, b) => (a.fields.Ordre || 0) - (b.fields.Ordre || 0));
  }
}
