// Passe d'échéancier (carte 142, cycle de vie des liens). Le cœur open
// source de Grist n'a pas d'actions planifiées par document : ce qui est
// dû à une date (expiration d'un suivi, purge d'un scrutin) ne peut pas
// être évalué document fermé. Le cycle de vie se joue donc en deux
// étages complémentaires :
//   1. le filet (schema.js) : les colonnes formules « Expire » sont lues
//      par les règles d'accès (clause « and not rec.Expire »), qui
//      coupent la lecture à la première ouverture du document suivant
//      l'échéance, même sans passage du secrétariat ;
//   2. la passe (ce module) : au chargement du widget puis à chaque
//      cycle de rechargement, les suivis expirés se dépublient
//      (affaire.js) et les scrutins échus se purgent : bulletins
//      retirés, sel vidé, liens de vote fermés, geste journalisé dans
//      Suivi_Journal.
// La passe ne joue que si le rôle actif porte l'écriture ; elle est
// idempotente par état (une purge déjà faite ne se rejoue pas, l'échéance
// Purge_Le reste comme trace) et silencieuse : une passe qui échoue ne
// casse jamais l'ouverture, le prochain cycle réessaiera. Un scrutin
// ouvert n'est jamais purgé (garde absolue).

import { etatSuivi, depublieSuiviExpire } from "./views/affaire.js";
import { roleActif } from "./roles.js";
import { aujourdhui } from "./ui.js";

// L'échéance est réglée « au plus tard le J » : la passe joue dès J (ou à
// la première ouverture suivant J). Le filet ACL, lui, compare
// strictement (accès coupé le lendemain de J) : une purge jamais jouée
// ne laisse jamais les bulletins lisibles au-delà de J + 1.
function echue(date) {
  return !!(date && String(date).slice(0, 10) <= aujourdhui());
}

// Renvoie true si la passe a agi (l'appelant en profite pour rafraîchir
// le cache du store avant le rendu).
export async function passeEcheancier(ctx) {
  const role = roleActif();
  if (!ctx || !ctx.store || !ctx.api || !role || !role.ecriture) return false;
  const { store } = ctx;
  let agie = false;
  try {
    for (const acces of store.table("Suivi_Acces")) {
      if (etatSuivi(acces) === "expire") {
        if (await depublieSuiviExpire(acces, ctx).catch(() => false)) agie = true;
      }
    }
  } catch { /* silencieux : le prochain cycle réessaiera */ }
  try {
    for (const scrutin of store.table("Vote_Seances")) {
      if (scrutin.fields.Ouvert) continue;
      if (!echue(scrutin.fields.Purge_Le)) continue;
      if (await purgeScrutin(scrutin, ctx).catch(() => false)) agie = true;
    }
  } catch { /* silencieux : le prochain cycle réessaiera */ }
  return agie;
}

// Purge d'un scrutin échu (fermé, jamais ouvert en cours de purge) :
// les bulletins partent, le sel du scrutin est vidé (l'empreinte
// SHA-256 ne se recalcule plus), les liens de vote se ferment. Le
// scrutin reste comme trace (dates, résultat, PV archivé au dossier),
// l'échéance Purge_Le reste. Renvoie false si tout était déjà fait.
async function purgeScrutin(scrutin, ctx) {
  const { store, api } = ctx;
  const questions = new Set(store.table("Vote_Questions")
    .filter((q) => q.fields.Seance === scrutin.id).map((q) => q.id));
  const bulletins = store.table("Votes")
    .filter((v) => questions.has(v.fields.Question)).map((v) => v.id);
  const liens = store.table("Vote_Liens")
    .filter((l) => l.fields.Seance === scrutin.id && l.fields.Actif !== false);
  const actions = [];
  if (bulletins.length) actions.push(["BulkRemoveRecord", "Votes", bulletins]);
  for (const l of liens) actions.push(["UpdateRecord", "Vote_Liens", l.id, { Actif: false }]);
  if (String(scrutin.fields.Sel_Seance || "")) {
    actions.push(["UpdateRecord", "Vote_Seances", scrutin.id, { Sel_Seance: "" }]);
  }
  if (!actions.length) return false;
  await api.applique(actions);
  try {
    await api.create("Suivi_Journal", {
      Date: new Date().toISOString(), Action: "purge-vote",
      Cle_habilitation: "", Succes: true,
      Detail: "Scrutin du " + String(scrutin.fields.Date_Seance || "") +
        " purgé à l'échéance (" + String(scrutin.fields.Purge_Le).slice(0, 10) +
        ") : " + bulletins.length + " bulletin(s) retiré(s), " +
        liens.length + " lien(s) de vote fermé(s), sel vidé.",
    });
  } catch { /* la journalisation ne doit jamais casser le geste */ }
  return true;
}
