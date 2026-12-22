// Écrire aux gens du document : liens mailto.
//
// Le geste le plus direct, et le seul qui ne demande ni serveur ni
// compte : le clic ouvre le logiciel de messagerie du poste, déjà
// adressé, le dossier rappelé en objet. Les adresses ne se saisissent
// jamais ici : elles viennent des fiches (membre, personne,
// secrétaire, secrétariat de section) ; sans adresse, le bouton
// n'existe pas — et l'appelant le dit, au lieu de fabriquer une
// adresse plausible.

import { h } from "./ui.js";
import { icone } from "./icons.js";

/** Adresse mailto: vers une ou plusieurs personnes, sujet compris. */
export function mailtoDe(emails, sujet) {
  const mails = [...new Set(emails.map((e) => String(e ?? "").trim()).filter(Boolean))];
  if (!mails.length) return "";
  return "mailto:" + mails.join(",") + "?subject=" + encodeURIComponent(sujet || "");
}

/** Adresses distinctes d'un groupe [{ nom, email }]. */
export function adressesDe(gens) {
  return [...new Set((gens || []).filter(Boolean).map((g) => String(g.email || "").trim()).filter(Boolean))];
}

/** Noms des seuls destinataires qui ont une adresse. */
export function nomsDe(gens) {
  return (gens || []).filter(Boolean).filter((g) => String(g.email || "").trim()).map((g) => g.nom).filter(Boolean);
}

/**
 * Bouton d'écriture d'un groupe : un vrai lien, non une commande — le
 * clic ouvre le logiciel de messagerie. Le nombre de destinataires est
 * porté par l'intitulé, leurs noms par l'infobulle : on voit à qui
 * l'on écrit. Renvoie null quand le groupe n'a aucune adresse.
 */
export function boutonEcrire(label, gens, sujet, opts = {}) {
  const mails = adressesDe(gens);
  if (!mails.length) return null;
  const noms = nomsDe(gens).join(", ");
  const intitule = mails.length > 1 ? label + " (" + mails.length + ")" : label;
  return h("a", {
    class: "btn " + (opts.fort ? "" : "btn-secondaire ") + "btn-petit",
    href: mailtoDe(mails, sujet),
    title: noms ? "Écrire à " + noms : undefined,
  }, icone("mail"), intitule);
}

/**
 * Le bouton d'écriture d'une personne, dans la rangée d'actions d'un
 * tableau ou d'une liste : icône seule, libellée pour les lecteurs
 * d'écran. Renvoie null sans adresse.
 */
export function boutonMailLigne(email, sujet, nom) {
  const mail = String(email || "").trim();
  if (!mail) return null;
  return h("a", {
    class: "btn btn-secondaire btn-petit btn-icone",
    href: mailtoDe([mail], sujet),
    title: "Écrire à " + (nom || "cette personne"),
    "aria-label": "Écrire à " + (nom || "cette personne"),
  }, icone("mail"));
}

/**
 * Le signataire effectif d'une section : son président, ou son
 * vice-président quand le président est empêché (colonne VP de la
 * section, réglée dans Paramètres ; l'absence brève, document par
 * document, se règle dans l'espace de rédaction). Renvoie
 * { membre, role, empêche } pour l'affichage comme pour la signature.
 */
export function presidentEffectif(store, section, vpDocument) {
  const empêche = !!(section && section.fields.VP) || !!vpDocument;
  const vice = section ? store.parId("Membres", section.fields.Vice_president) : null;
  const president = section ? store.parId("Membres", section.fields.President) : null;
  if (empêche && vice) return { membre: vice, role: "Vice-président", empêche: true };
  return { membre: president, role: "Président", empêche: !!president && empêche };
}
