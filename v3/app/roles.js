// Framework des rôles v3 (16 décembre 2026, revu le 22 décembre 2026) :
//  - le SECRÉTAIRE mène la procédure et voit tout ;
//  - le PRÉSIDENT voit toutes les affaires de sa section, sa composition
//    et les documents finalisés (statut Signé) ;
//  - la DISCUSSION du dossier (panneau latéral, messagerie interne) est
//    réservée au secrétariat et à la présidence de section, en lecture et
//    en écriture ;
//  - l'ADMINISTRATION (directeur, agent) ne passe plus par le back-office :
//    chaque affaire lui donne accès par le portail public, à un lien privé
//    qui ne montre que son dossier ;
//  - l’ASSISTANT IA vit dans l’onglet PARAMÈTRES, réservé aux
//    propriétaires du document — configuration et usage, clé API comprise.
//    En attendant le branchement aux comptes Grist (qui lira user.Access),
//    le rôle SECRÉTAIRE reste le rôle par défaut.
//
// Rôle et identité automatiques (21 décembre 2026) : le sélecteur de
// rôle a disparu de l’interface — le rôle ne se choisit plus, il se
// constate. L’identité (« qui suis-je ») se lit du compte Grist au
// chargement (api.js, quiSuisJe : ping sur Parametres, formule
// déclenchée « user.Email ») et se
// rattache d’elle-même aux lignes du document — secrétaire, membre. Le
// localStorage ne garde qu’un souvenir (secours si le compte n’est pas
// reconnu) ; il pré-sélectionne la personne au clavier dans les
// formulaires (séance).

export const ROLES = {
  secretaire: { libelle: "Secrétaire", ecriture: true, documents: true, perimetre: "tout", messages: true, parametres: true },
  president: { libelle: "Président", ecriture: false, documents: "finalises", perimetre: "sections", messages: true },
};

const CLE_ROLE = "sd-role";
const CLE_SECTIONS = "sd-sections";
const CLE_THEME = "sd-theme";
const CLE_MOI = "sd-moi";

export function roleCourant() { return localStorage.getItem(CLE_ROLE) || "secretaire"; }
export function setRole(r) { localStorage.setItem(CLE_ROLE, r); }
export function roleActif() { return ROLES[roleCourant()] || ROLES.secretaire; }

// Démo : personne titulaire du rôle actif quand aucun profil n'est
// déclaré dans Paramètres — les messages s'affichent au nom des
// personnes, pas des rôles. En production, l'auteur est le compte
// réel, inscrit par la formule déclenchée de la colonne Auteur.
const AUTEURS_DEMO = {
  secretaire: "Mme Sylvie BERTRAND",
  president: "Mme Hélène DUPONT",
};
export function auteurDefautDemo() {
  return AUTEURS_DEMO[roleCourant()] || roleActif().libelle;
}

// Profil local : identifiant (table Membres) de la personne au clavier.
// Nul tant qu’elle ne s’est pas déclarée dans l’onglet Paramètres.
export function moiId() {
  const v = Number(localStorage.getItem(CLE_MOI));
  return Number.isFinite(v) && v > 0 ? v : null;
}
export function setMoi(id) { localStorage.setItem(CLE_MOI, id ? String(id) : ""); }

// Profil secrétaire : identifiant (table Secretaires) de la personne au
// clavier, pour l'attribution des affaires. Nul tant qu'elle ne s'est pas
// déclarée dans Paramètres, Mon profil.
const CLE_MOI_SECRETAIRE = "sd-moi-secretaire";
export function moiSecretaire() {
  const v = Number(localStorage.getItem(CLE_MOI_SECRETAIRE));
  return Number.isFinite(v) && v > 0 ? v : null;
}
export function setMoiSecretaire(id) { localStorage.setItem(CLE_MOI_SECRETAIRE, id ? String(id) : ""); }

// Identité du compte Grist courant : adresse détectée au chargement du
// widget (voir api.js, quiSuisJe) et rattachée aux tables du document.
// Le sélecteur de rôle a disparu de l'interface : l'identité ne se
// déclare plus à la main, elle se lit du compte.
let identiteAuto = null;
export function identiteGrist() { return identiteAuto; }

// Rattachement automatique : l'adresse du compte désigne le secrétaire
// (Secretaires.Email) et, s'il existe, le membre (Membres.Email). La
// détection prend le dessus sur le profil déclaré ; sans correspondance
// (compte sans ligne, table absente, lecture seule), le profil déclaré
// reste. Renvoie ce qui a été reconnu, pour l'afficher.
export function rattacheIdentite(store, email) {
  identiteAuto = email || null;
  if (!email) return null;
  const sec = store.table("Secretaires")
    .find((s) => String(s.fields.Email || "").trim().toLowerCase() === email);
  if (sec) setMoiSecretaire(sec.id);
  const mem = store.table("Membres")
    .find((m) => String(m.fields.Email || "").trim().toLowerCase() === email);
  if (mem) setMoi(mem.id);
  return { secretaire: sec || null, membre: mem || null };
}

// Apparence de l'outil. Sans réglage personnel (CLE_THEME vide), le back
// office suit l'apparence envoyée par Grist (noteThemeGrist) ; hors Grist
// (démo, file://), il suit le réglage système. Un réglage personnel
// (Clair/Sombre, choisi sur son identité) prime sur tout.
let apparenceGrist = null; // "light" | "dark" | null (rien reçu)

export function noteThemeGrist(appearance) {
  apparenceGrist = appearance === "dark" ? "dark" : appearance === "light" ? "light" : null;
  appliqueTheme();
}

export function prefTheme() {
  try { return localStorage.getItem(CLE_THEME) || ""; } catch (e) { return ""; }
}

export function themeCourant() {
  const pref = prefTheme();
  if (pref === "sombre" || pref === "clair") return pref;
  if (apparenceGrist) return apparenceGrist === "dark" ? "sombre" : "clair";
  try { return window.matchMedia("(prefers-color-scheme: dark)").matches ? "sombre" : "clair"; }
  catch (e) { return "clair"; }
}

export function appliqueTheme() { document.documentElement.dataset.theme = themeCourant() === "sombre" ? "sombre" : "clair"; }

export function regleTheme(valeur) {
  try {
    if (valeur === "sombre" || valeur === "clair") localStorage.setItem(CLE_THEME, valeur);
    else localStorage.removeItem(CLE_THEME);
  } catch (e) { /* stockage indisponible : le réglage tient le temps de la page */ }
  appliqueTheme();
}

// Vue de l'onglet Séances : grille d'agenda ou liste.
const CLE_VUE_SEANCES = "sd-vue-seances";
const CLE_VUE_AGENDA = "sd-agenda-vue";
export function vueSeances() { return localStorage.getItem(CLE_VUE_SEANCES) || "agenda"; }
export function setVueSeances(v) { localStorage.setItem(CLE_VUE_SEANCES, v === "liste" ? "liste" : "agenda"); }

// Granularité de l'agenda : mois (défaut) ou semaine.
export function vueAgendaMode() { return localStorage.getItem(CLE_VUE_AGENDA) || "mois"; }
export function setVueAgendaMode(v) { localStorage.setItem(CLE_VUE_AGENDA, v === "semaine" ? "semaine" : "mois"); }

// Vue de l'onglet Affaires : le pipeline du greffe (défaut) ou le
// tableau de bord de synthèse.
const CLE_VUE_ACCUEIL = "sd-vue-accueil";
export function vueAccueil() { return localStorage.getItem(CLE_VUE_ACCUEIL) || "pipeline"; }
export function setVueAccueil(v) { localStorage.setItem(CLE_VUE_ACCUEIL, v === "tableau" ? "tableau" : "pipeline"); }

export function sectionsChoisies() {
  try { return JSON.parse(localStorage.getItem(CLE_SECTIONS) || "null"); } catch { return null; }
}
export function setSectionsChoisies(ids) { localStorage.setItem(CLE_SECTIONS, JSON.stringify(ids)); }

// Sections visibles selon le rôle : tout pour le secrétaire, périmètre
// choisi pour le président (toutes par défaut).
export function sectionsVisibles(store) {
  const toutes = store.sections();
  if (roleActif().perimetre === "tout") return toutes;
  const choisies = sectionsChoisies();
  if (!choisies || !choisies.length) return toutes;
  return toutes.filter((s) => choisies.includes(s.id));
}
