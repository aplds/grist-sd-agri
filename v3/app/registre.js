// Registre des actes — numérotation des décisions (portage v1).
//
// Seule l'affaire portait un numéro (Affaires.Numero). Les décisions,
// elles, n'en avaient aucun : une décision disciplinaire ne pouvait être
// citée que par sa date et son affaire, et rien ne permettait de vérifier
// qu'une série était complète. Ce module tient la numérotation :
//
//  - prefixeActes — le préfixe d'une section (son acronyme, « SD » à
//    défaut) ;
//  - prochainNumeroActe — le numéro suivant, séquence par section et par
//    année (par exemple « UDA-2026-007 ») ; la séquence ne réutilise
//    jamais un numéro déjà attribué ;
//  - numeroerActes — calcule les numéros manquants, dans l'ordre
//    chronologique des décisions (prononcé, à défaut notification) ;
//  - registreActes — le registre chronologique, pour la consultation et
//    l'export.
//
// Pur : rien ici n'écrit dans le document. L'action de l'interface
// applique, et annonce numéro par numéro.

/** Préfixe des actes d'une section : son acronyme, ou « SD » à défaut. */
export function prefixeActes(section) {
  const acronyme = String(section?.fields?.Acronyme || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  return acronyme || "SD";
}

/** Numéro d'acte : PREFIXE-ANNEE-RANG, rang sur trois chiffres. */
export function numeroActe(prefixe, annee, rang) {
  return prefixe + "-" + annee + "-" + String(Math.max(1, Number(rang) || 1)).padStart(3, "0");
}

/** Échappe un littéral dans une expression régulière. */
function echapper(v) {
  return String(v).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Numéro suivant dans la séquence d'une section pour une année, d'après
 * les numéros déjà attribués. Le rang est le plus grand rang utilisé,
 * plus un : une suppression ne fait donc jamais rejouer un numéro.
 */
export function prochainNumeroActe(numeros, prefixe, annee) {
  const motif = new RegExp("^" + echapper(prefixe) + "-" + echapper(annee) + "-(\\d+)$");
  let max = 0;
  for (const numero of numeros) {
    const m = motif.exec(String(numero || "").trim());
    if (m) max = Math.max(max, Number(m[1]));
  }
  return numeroActe(prefixe, annee, max + 1);
}

/** Année d'une décision : celle du prononcé, à défaut de la notification. */
export function anneeDeLActe(decision) {
  const d = decision?.fields?.Date_prononcement || decision?.fields?.Date_notification || decision?.fields?.Date_seance;
  const m = String(d || "").match(/^(\d{4})/);
  return m ? Number(m[1]) : null;
}

/** Date d'une décision, pour l'ordre chronologique du registre. */
function dateDeLActe(decision) {
  return String(decision?.fields?.Date_prononcement || decision?.fields?.Date_notification || decision?.fields?.Date_seance || "");
}

/**
 * Attribue un numéro aux décisions qui n'en ont pas : par section et par
 * année, dans l'ordre chronologique, ce qui fait du registre une série
 * continue et vérifiable. Renvoie { attributions, restantes } — sans
 * rien écrire : l'interface applique ensuite, décision par décision.
 */
export function numeroerActes(store) {
  const decisions = store.table("Decisions");
  const existants = decisions.map((d) => String(d.fields.Numero_acte || "").trim()).filter(Boolean);
  const aNumeroter = decisions
    .filter((d) => !String(d.fields.Numero_acte || "").trim())
    .sort((a, b) => dateDeLActe(a).localeCompare(dateDeLActe(b)) || a.id - b.id);
  const suivants = new Map();
  const attributions = [];
  for (const decision of aNumeroter) {
    const affaire = decision.fields.Affaire ? store.parId("Affaires", decision.fields.Affaire) : null;
    const section = affaire && affaire.fields.Section ? store.parId("Sections", affaire.fields.Section) : null;
    const prefixe = prefixeActes(section);
    const an = anneeDeLActe(decision) || new Date().getFullYear();
    const cle = prefixe + "-" + an;
    if (!suivants.has(cle)) suivants.set(cle, prochainNumeroActe(existants, prefixe, an));
    const numero = suivants.get(cle);
    suivants.set(cle, numeroActe(prefixe, an, Number(numero.slice(-3)) + 1));
    attributions.push({ id: decision.id, numero, prefixe, annee: an });
  }
  return { attributions, restantes: aNumeroter.length };
}

/**
 * Registre chronologique des actes : une ligne par décision, triée par
 * numéro puis par date. Les décisions non numérotées sont signalées à
 * part (sansNumero), pour que la page invite à les numéroter.
 */
export function registreActes(store) {
  const nomPersonne = (id) => {
    const p = id ? store.parId("Personnes", id) : null;
    return p ? ((p.fields.Civilite || "") + " " + (p.fields.Prenom || "") + " " + (p.fields.NOM || "")).trim() : "—";
  };
  const libelle = (d) => {
    const sanction = d.fields.Sanction ? store.libelleCatalogue(d.fields.Sanction) : "";
    return (d.fields.Nature || "Décision") + (sanction ? " — " + sanction : d.fields.Autre_issue ? " — " + d.fields.Autre_issue : "");
  };
  const ligne = (d) => {
    const affaire = d.fields.Affaire ? store.parId("Affaires", d.fields.Affaire) : null;
    const section = affaire && affaire.fields.Section ? store.parId("Sections", affaire.fields.Section) : null;
    return {
      Numero_acte: String(d.fields.Numero_acte || ""),
      Date: dateDeLActe(d),
      Section: section ? (section.fields.Acronyme || section.fields.Structure || "—") : "—",
      Affaire: affaire ? (affaire.fields.Numero || "—") : "—",
      Poursuivi: affaire ? nomPersonne(affaire.fields.Poursuivi) : "—",
      Nature: d.fields.Nature || "—",
      Libelle: libelle(d),
      id: d.id,
    };
  };
  const lignes = [];
  const sansNumero = [];
  for (const d of store.table("Decisions")) {
    const l = ligne(d);
    if (l.Numero_acte) lignes.push(l);
    else sansNumero.push(l);
  }
  lignes.sort((a, b) => a.Numero_acte.localeCompare(b.Numero_acte) || a.Date.localeCompare(b.Date));
  sansNumero.sort((a, b) => a.Date.localeCompare(b.Date) || a.id - b.id);
  return { lignes, sansNumero };
}

/** En-têtes du registre des actes, dans l'ordre des colonnes. */
export const COLONNES_REGISTRE = ["Numero_acte", "Date", "Section", "Affaire", "Poursuivi", "Nature", "Libelle"];
