// Framework des rôles v3 (16 décembre 2026) :
//  - le SECRÉTAIRE mène la procédure et voit tout ;
//  - l'ADMINISTRATION se règle PAR SECTION (écoles internes comprises) :
//    le DIRECTEUR voit l'avancement et les documents, l'AGENT ne voit que
//    l'état (ni documents attendus, ni documents générés, ni pièces) ;
//  - le PRÉSIDENT voit toutes les affaires de sa section, sa composition
//    et les documents finalisés (statut Signé) ;
//  - la DISCUSSION du dossier (messagerie interne) est réservée au
//    secrétariat et à la présidence de section, en lecture et en
//    écriture : l'administration (directeur, agent) n'y a pas accès.
//  - l'ASSISTANT IA (optionnel) aide le secrétariat, l'administration
//    et la présidence ; sa configuration (clé API comprise) est réservée
//    au secrétariat et à l'administration.
//
// Le rôle actif et le périmètre sont mémorisés localement (localStorage) :
// le branchement sur les comptes Grist viendra avec la stabilisation.

export const ROLES = {
  secretaire: { libelle: "Secrétaire", ecriture: true, documents: true, perimetre: "tout", messages: true, ia: true, iaConfig: true },
  directeur: { libelle: "Administration — directeur", ecriture: false, documents: true, perimetre: "sections", messages: false, ia: true, iaConfig: true },
  agent: { libelle: "Administration — agent", ecriture: false, documents: false, perimetre: "sections", messages: false },
  president: { libelle: "Président", ecriture: false, documents: "finalises", perimetre: "sections", messages: true, ia: true },
};

const CLE_ROLE = "sd-role";
const CLE_SECTIONS = "sd-sections";
const CLE_THEME = "sd-theme";
const CLE_MODE = "sd-mode-accueil";

export function roleCourant() { return localStorage.getItem(CLE_ROLE) || "secretaire"; }
export function setRole(r) { localStorage.setItem(CLE_ROLE, r); }
export function roleActif() { return ROLES[roleCourant()] || ROLES.secretaire; }

export function themeCourant() { return localStorage.getItem(CLE_THEME) || "clair"; }
export function appliqueTheme() { document.documentElement.dataset.theme = themeCourant() === "sombre" ? "sombre" : "clair"; }
export function basculeTheme() {
  localStorage.setItem(CLE_THEME, themeCourant() === "sombre" ? "clair" : "sombre");
  appliqueTheme();
}

export function modeAccueil() { return localStorage.getItem(CLE_MODE) || "file"; }
export function setModeAccueil(m) { localStorage.setItem(CLE_MODE, m); }

export function sectionsChoisies() {
  try { return JSON.parse(localStorage.getItem(CLE_SECTIONS) || "null"); } catch { return null; }
}
export function setSectionsChoisies(ids) { localStorage.setItem(CLE_SECTIONS, JSON.stringify(ids)); }

// Sections visibles selon le rôle : tout pour le secrétaire, périmètre
// choisi pour l'administration et le président (toutes par défaut).
export function sectionsVisibles(store) {
  const toutes = store.sections();
  if (roleActif().perimetre === "tout") return toutes;
  const choisies = sectionsChoisies();
  if (!choisies || !choisies.length) return toutes;
  return toutes.filter((s) => choisies.includes(s.id));
}
