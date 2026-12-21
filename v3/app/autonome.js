// Mode autonome : l'édition locale, hors de tout serveur Grist.
// La démo (?demo=1) reste éphémère, en mémoire, pour les maquettes et
// les recettes ; le mode autonome (?demo=1&autonome=1) ajoute la
// persistance : les tables vivent dans le stockage du navigateur
// (localStorage), chaque écriture y est reportée et inscrite au
// journal des opérations. Rien ne quitte la machine : pas de compte,
// pas de réseau, pas de serveur — et le jour où l'on veut rentrer dans
// un vrai document Grist, l'adresse s'écrit ici et le diagnostic
// vérifie qu'elle répond.

const CLE_ETAT = "sd3-autonome-etat";
const CLE_JOURNAL = "sd3-autonome-journal";
const CLE_SERVEUR = "sd3-autonome-serveur";
const MAX_JOURNAL = 200;

// Le mode autonome : la démo, persistante. Il ne s'active que
// explicitement (bouton des Paramètres), jamais tout seul.
export function actif() {
  const q = new URLSearchParams(location.search);
  return q.has("demo") && q.has("autonome");
}

// L'état des tables : tout le document (this.donnees d'ApiDemo), en
// une seule chaîne. Les pièces jointes ne s'y trouvent pas : seules
// leurs références y figurent, le contenu reste en mémoire.
export function chargeEtat() {
  try {
    const brut = localStorage.getItem(CLE_ETAT);
    return brut ? JSON.parse(brut) : null;
  } catch (e) {
    return null;
  }
}

export function sauveEtat(donnees) {
  try {
    localStorage.setItem(CLE_ETAT, JSON.stringify(donnees));
    return true;
  } catch (e) {
    return false;
  }
}

export function effaceEtat() {
  try { localStorage.removeItem(CLE_ETAT); } catch (e) { /* rien */ }
}

// Le journal des opérations : la plus récente en tête.
export function journal() {
  try {
    return JSON.parse(localStorage.getItem(CLE_JOURNAL) || "[]");
  } catch (e) {
    return [];
  }
}

export function journalise(entree) {
  const j = journal();
  j.unshift({ date: new Date().toISOString(), ...entree });
  try {
    localStorage.setItem(CLE_JOURNAL, JSON.stringify(j.slice(0, MAX_JOURNAL)));
  } catch (e) { /* quota : le journal est le premier à céder */ }
}

export function videJournal() {
  try { localStorage.removeItem(CLE_JOURNAL); } catch (e) { /* rien */ }
}

// Le serveur Grist déclaré : l'adresse du document auquel revenir le
// jour où l'autonome ne suffit plus.
export function serveur() {
  try { return localStorage.getItem(CLE_SERVEUR) || ""; } catch (e) { return ""; }
}

export function setServeur(url) {
  try { localStorage.setItem(CLE_SERVEUR, String(url || "").trim()); } catch (e) { /* rien */ }
}

// Diagnostic de connexion : mesure la réponse du serveur déclaré.
// Le mode autonome vit hors réseau : l'échec (CORS, hors ligne,
// adresse fausse) est une information, pas une erreur.
export async function diagnostique(url, signal) {
  const debut = Date.now();
  try {
    const reponse = await fetch(url, { method: "GET", signal });
    return { ok: reponse.ok, statut: reponse.status, ms: Date.now() - debut };
  } catch (e) {
    return { ok: false, erreur: String(e && e.message ? e.message : e), ms: Date.now() - debut };
  }
}
