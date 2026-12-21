// Mandats des membres (R. 812-24-20) : la fin d'un mandat se calcule a
// partir de son debut et d'une duree qui depend de la categorie du membre
// -- les mandats des representants des usagers expirent aux dates des
// mandats de cette categorie au conseil d'administration, ceux des
// personnels aux dates des personnels. Les durees (en annees) sont des
// reglages du document (table Parametres), pas des constantes du code.
// Module pur : aucune dependance au DOM ni a l'API, testable au clavier.

export const CLE_DUREE_PERSONNEL = "duree_mandat_personnel";
export const CLE_DUREE_USAGER = "duree_mandat_usager";
export const DUREES_DEFAUT = { personnel: 3, usager: 2 };

// Categorie de mandat d'un membre, deduite de son college : seul le
// college « Representant des usagers » exprime les usagers ; tous les
// autres colleges (professeurs, personnels, enseignants-chercheurs)
// relevent des personnels.
export function categorieMembre(college) {
  return String(college || "").toLowerCase().includes("usager") ? "usager" : "personnel";
}

// Duree (annees) d'une categorie, lue dans les lignes { Cle, Valeur } de
// la table Parametres ; valeur par defaut si absente ou illisible.
export function dureeMandat(categorie, lignesParametres) {
  const cle = categorie === "usager" ? CLE_DUREE_USAGER : CLE_DUREE_PERSONNEL;
  const ligne = (lignesParametres || []).find((p) => p && p.fields && p.fields.Cle === cle);
  const v = Number(ligne && ligne.fields.Valeur);
  return Number.isFinite(v) && v >= 1 && v <= 20 ? Math.round(v) : (DUREES_DEFAUT[categorie] || 3);
}

// Fin de mandat : veille de l'anniversaire du debut, N annees plus tard
// (un mandat ouvert le 01/09/2024 pour 3 ans court jusqu'au 31/08/2027).
// Calcul en UTC sur la date ISO : aucun decalage d'heure d'ete.
export function finMandatCalculee(debutIso, annees) {
  if (!debutIso || !/^\d{4}-\d{2}-\d{2}$/.test(String(debutIso))) return null;
  const n = Number(annees);
  if (!Number.isFinite(n) || n < 1) return null;
  const d = new Date(String(debutIso) + "T00:00:00Z");
  d.setUTCFullYear(d.getUTCFullYear() + Math.round(n));
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// Fin de mandat d'un membre : calculee a partir de son debut et de la
// duree de sa categorie, telle que reglee dans le document.
export function finMandatMembre(membre, lignesParametres) {
  const f = membre && membre.fields ? membre.fields : null;
  if (!f) return null;
  return finMandatCalculee(f.Mandat_debut, dureeMandat(categorieMembre(f.College), lignesParametres));
}
