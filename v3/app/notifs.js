// Pastilles de notification : ce qui attend un geste, par affaire.
//
// Les raisons se calculent sur les tables du cycle — messages reçus
// depuis la dernière visite de la fiche, dépôts en ligne en quarantaine,
// délais d'appel échus — et la marque « vu » reste locale au poste de
// consultation (localStorage) : rien ne s'écrit dans le document, la
// pastille est une aide de lecture, pas un état métier.

import { estSusceptibleDeRecours } from "../schema.js";
import { isoLocale, aujourdhui } from "./ui.js";

const CLE_VU = "sd-affaire-vu-";

// La fiche ou sa discussion vient d'être ouverte : les messages plus
// anciens que cet instant ne sont plus « nouveaux ». Même format
// qu'isoLocale (AAAA-MM-JJTHH:MM) : la comparaison reste lexicographique.
export function marqueVuee(affaireId) {
  try { localStorage.setItem(CLE_VU + affaireId, isoLocale(new Date())); } catch (e) { /* stockage indisponible */ }
}

function vuLe(affaireId) {
  try { return localStorage.getItem(CLE_VU + affaireId) || ""; } catch (e) { return ""; }
}

// Messages non lus : postés après la dernière visite. L'horodatage des
// messages est complet (date et heure), la pastille vit donc à la
// minute près. (Exporté pour la pastille de la fenêtre de discussion.)
export function messagesNonLus(store, affaireId) {
  const vu = vuLe(affaireId);
  return store.messages(affaireId)
    .filter((m) => !vu || String(m.fields.Date || "") > vu).length;
}

// Dépôts en ligne en quarantaine : ils attendent un geste du secrétariat
// (communiquer ou écarter) tant que leur statut est « À examiner ».
// La table Depots porte le numéro du dossier en texte, pas une référence.
function depotsAExaminer(store, affaire) {
  const numero = String(affaire.fields.Numero || "");
  if (!numero) return 0;
  return store.table("Depots").filter((d) =>
    d.fields.Statut === "À examiner" && String(d.fields.Numero || "") === numero).length;
}

// Délais d'appel échus : une décision susceptible de recours dont le
// délai est passé devient définitive — un point à constater, pas un
// simple bruit. Un recours en cours l'efface (la décision reste
// suspendue).
function delaisEchus(store, affaire) {
  return store.decisions(affaire.id).filter((d) => {
    if (!estSusceptibleDeRecours(d.fields)) return false;
    const fin = String(d.fields.Fin_delai_appel || "").slice(0, 10);
    if (!fin || fin > aujourdhui()) return false;
    const recours = store.table("Recours").filter((r) => r.fields.Decision === d.id);
    return !recours.some((r) => String(r.fields.Issue || "En cours").trim() === "En cours");
  }).length;
}

// Les raisons de veiller sur une affaire : [{ n, libelle }]. Le compte
// des raisons n'est pas leur somme : une affaire qui attend deux
// messages et un dépôt porte deux raisons, la pastille de l'onglet
// compte une affaire.
export function raisonsAffaire(store, affaire) {
  const raisons = [];
  const msgs = messagesNonLus(store, affaire.id);
  if (msgs > 0) raisons.push({ n: msgs, libelle: msgs > 1 ? "nouveaux messages" : "nouveau message" });
  const dep = depotsAExaminer(store, affaire);
  if (dep > 0) raisons.push({ n: dep, libelle: dep > 1 ? "dépôts en ligne à examiner" : "dépôt en ligne à examiner" });
  const del = delaisEchus(store, affaire);
  if (del > 0) raisons.push({ n: del, libelle: del > 1 ? "délais d'appel échus" : "délai d'appel échu" });
  return raisons;
}

// Compte à porter sur la pastille de l'onglet Affaires : le nombre
// d'affaires qui attendent au moins un geste (borné à 99 — la pastille
// n'est pas un registre). Renvoie 0 quand la file est calme.
export function compteAffaires(store, affaires) {
  let n = 0;
  for (const a of affaires) if (raisonsAffaire(store, a).length) n += 1;
  return Math.min(n, 99);
}
