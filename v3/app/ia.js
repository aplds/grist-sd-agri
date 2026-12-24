// Moteur IA v3 : assistant branché sur toute API compatible OpenAI
// (route unique /chat/completions, authentification Bearer). La
// configuration — URL de base, modèle, clé API, instructions système,
// drapeau actif — vit dans la table GristHidden_IA du document : le
// préfixe la retire des listes de l'interface Grist, mais elle persiste
// avec le document et se partage à tous ses utilisateurs.
//
// Choix assumés (documentés au README) :
//  - la clé API est stockée DANS le document : quiconque accède au
//    document peut la lire ; à réserver à une clé à quota limité, en
//    connaissance de cause ;
//  - les appels partent du NAVIGATEUR vers l'API configurée : le
//    contexte de l'affaire quitte le document, et l'API doit autoriser
//    les appels navigateur (CORS) ; un proxy CORS facultatif (champ
//    Proxy, préfixe se terminant par ?url=) relaie les API qui le
//    refusent, comme Albert ;
//  - la clé ne s'affiche jamais dans l'interface, les messages d'erreur
//    ni les journaux.

import { echap } from "./ui.js";

const NL = String.fromCharCode(10);

export const URL_DEFAUT = "https://albert.api.etalab.gouv.fr/v1";

// Instructions systeme par defaut : le document peut fournir les siennes
// (champ Instructions de la configuration), mais a defaut l'assistant doit
// repondre court et structure - les reponses s'affichent dans la fenetre
// de conversation, un pave de prose y est illisible.
export const INSTRUCTIONS_DEFAUT =
  "Tu es l'assistant du secrétariat d'une section disciplinaire. " +
  "Réponds de façon courte et structurée : 10 lignes et 150 mots maximum, " +
  "en points ou liste à puces si c'est plus clair, sans préambule ni formule " +
  "de politesse. Va droit au fait ; si une action précise se dégage, termine " +
  "par une ligne « Action : … » d'une seule phrase.";


// ---- Configuration (table GristHidden_IA, ligne unique) ----

export async function litConfig(api) {
  const lignes = await api.list("GristHidden_IA");
  if (!lignes.length) return null;
  const f = lignes[0].fields || {};
  return {
    id: lignes[0].id,
    url: String(f.Url || "").trim() || URL_DEFAUT,
    modele: String(f.Modele || "").trim(),
    cle: String(f.Cle || "").trim(),
    instructions: String(f.Instructions || "").trim(),
    proxy: String(f.Proxy || "").trim(),
    actif: !!f.Actif,
  };
}

export async function ecritConfig(api, cfg) {
  const actuelle = await litConfig(api);
  const champs = {
    Url: cfg.url,
    Modele: cfg.modele,
    Cle: cfg.cle,
    Instructions: cfg.instructions,
    Proxy: cfg.proxy || "",
    Actif: !!cfg.actif,
  };
  if (actuelle) await api.update("GristHidden_IA", actuelle.id, champs);
  else await api.create("GristHidden_IA", champs);
}

export function configUtilisable(cfg) {
  return !!(cfg && cfg.actif && cfg.url && cfg.modele && cfg.cle);
}

// ---- Appel à l'API (compatible OpenAI, sans streaming) ----

export async function appelIA(cfg, messages, opts = {}) {
  // Mode maquette : pas de réseau, une réponse de démonstration qui
  // reprend la question posée — la conversation reste montrable.
  if (typeof window !== "undefined" && window.__SD_DEMO) {
    await new Promise((r) => setTimeout(r, 700));
    const derniere = messages[messages.length - 1];
    const question = String((derniere && derniere.content) || "").trim();
    // Réponse de démonstration en markdown : elle sert aussi à montrer le
    // rendu (gras, italique, code, puces, titre) sans clé API.
    return "Réponse de démonstration — aucune clé API n'est appelée :" + NL + NL +
      "- **gras** et *italique* rendus ;" + NL +
      "- `code` inline ;" + NL +
      "- puces et titres ci-dessous." + NL + NL +
      "## Aperçu du rendu" + NL + NL +
      "Sur un document réel, l'assistant lirait le contexte de l'affaire et répondrait à : « " +
      question.slice(0, 200) + " »";
  }
  let base = String((cfg && cfg.url) || "").trim();
  while (base.endsWith("/")) base = base.slice(0, -1);
  if (!base) throw new Error("URL de l'API IA non renseignée.");
  if (!cfg.cle) throw new Error("Clé API non renseignée.");
  if (!cfg.modele) throw new Error("Modèle non renseigné.");
  // Proxy CORS facultatif : préfixe se terminant par ?url= suivi de
  // l'URL cible encodée (schéma du widget grist-aichat). Sans proxy,
  // l'appel part en direct — réservé aux API compatibles navigateur.
  const proxy = String((cfg && cfg.proxy) || "").trim();
  const cible = base + "/chat/completions";
  const urlAppel = proxy ? proxy + encodeURIComponent(cible) : cible;
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), opts.delaiMs || 90000);
  let reponse;
  try {
    reponse = await fetch(urlAppel, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + cfg.cle },
      // Pas de temperature : les modeles de raisonnement (mistral-5-nano,
      // mistral-5-flash...) la refusent en HTTP 400 sauf a 1.0 (elle y est
      // pilotee par reasoning_effort). Chaque modele garde son defaut.
      body: JSON.stringify({
        model: cfg.modele,
        messages,
      }),
      signal: controle.signal,
    });
  } catch (e) {
    // L'échec le plus courant n'est pas le réseau mais le CORS : beaucoup
    // d'API (Albert notamment) refusent les appels venus d'un navigateur
    // (preflight rejeté), quand d'autres les acceptent explicitement
    // (api.mistral.ai, OpenAI…). Le message nomme la cause et la parade :
    // un proxy CORS (champ Proxy de la configuration) ou une API
    // compatible navigateur.
    throw new Error("API IA injoignable (" + base + "). Cause la plus fréquente : l'API refuse les appels depuis un navigateur (CORS) — Albert le fait, par exemple. Renseignez un proxy CORS dans la configuration (préfixe se terminant par ?url=), utilisez une API compatible navigateur comme https://api.mistral.ai/v1, ou vérifiez l'URL et la connexion.");
  } finally {
    clearTimeout(minuteur);
  }
  if (!reponse.ok) {
    let detail = "HTTP " + reponse.status;
    try {
      const j = await reponse.json();
      if (j && j.error && j.error.message) detail += " : " + j.error.message;
    } catch (e) { /* corps non JSON : le code HTTP suffit */ }
    if (reponse.status === 401 || reponse.status === 403) throw new Error("Clé API refusée (" + detail + ").");
    if (reponse.status === 429) throw new Error("Quota ou limite de débit atteint sur l'API IA (" + detail + ").");
    throw new Error("Erreur de l'API IA (" + detail + ").");
  }
  let j = null;
  try { j = await reponse.json(); } catch (e) { /* format inattendu */ }
  const brut = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  // Deux formats de reponse : la chaine classique, ou le tableau de
  // fragments des modeles de raisonnement (thinking = raisonnement interne,
  // text = la reponse a montrer).
  const texte = typeof brut === "string" ? brut.trim()
    : Array.isArray(brut)
      ? brut.filter((f) => f && f.type === "text").map((f) => String(f.text || "")).join("\n").trim()
      : "";
  if (!texte) throw new Error("Réponse de l'API IA dans un format inattendu.");
  return texte;
}

// Test de connexion : toute petite demande, réponse courte attendue.
export async function testConnexion(cfg) {
  return appelIA(cfg, [
    { role: "system", content: "Réponds exactement : connexion réussie." },
    { role: "user", content: "Test de connexion." },
  ], { delaiMs: 30000 });
}

// ---- Contexte d'affaire envoyé au modèle ----

// Résumé factuel et compact : le modèle aide sur un dossier précis sans
// en recevoir plus que nécessaire (minimisation des données).
export function contexteAffaire(affaire, ctx) {
  const f = affaire.fields || {};
  const store = ctx.store;
  const lignes = [];
  lignes.push("Dossier disciplinaire n° " + (f.Numero || "?") + ".");
  if (f.Voie_procedure) lignes.push("Voie : " + f.Voie_procedure + ".");
  if (f.Etat) lignes.push("État de la procédure : " + f.Etat + ".");
  if (f.Prochaine_action) lignes.push("Prochaine action attendue : " + f.Prochaine_action + ".");
  const poursuivi = f.Poursuivi ? store.personne(f.Poursuivi) : null;
  if (poursuivi && poursuivi.fields) {
    const identite = [poursuivi.fields.Civilite, poursuivi.fields.Prenom, poursuivi.fields.NOM].filter(Boolean).join(" ");
    if (identite) lignes.push("Personne poursuivie : " + identite + ".");
  }
  const categorie = f.Categorie_faits ? store.champ("Catalogues", f.Categorie_faits, "Libelle") : null;
  if (categorie) lignes.push("Catégorie de faits : " + categorie + ".");
  if (f.Resume_faits) lignes.push("Résumé des faits : " + f.Resume_faits);
  const actes = store.actes(affaire.id);
  if (actes && actes.length) {
    lignes.push("Actes enregistrés (plus récents en dernier) :");
    for (const a of actes.slice(-8)) {
      const af = a.fields || {};
      lignes.push("- " + (af.Type || "acte") + " (" + (af.Date || af.Date_acte || "date inconnue") + ").");
    }
  }
  return lignes.join(NL);
}

// Garde-fou fixe, présent dans tous les appels de l'outil.
const GARDE_FOU =
  "Tu assistes le secrétariat d'une section disciplinaire d'un établissement public d'enseignement supérieur agricole. " +
    "Réponds en français, de façon factuelle et prudente, courte et structurée : " +
    "quelques lignes, des puces si c'est plus clair, sans préambule. " +
    "Ta réponse est une aide à la réflexion : elle ne remplace pas l'analyse juridique ni la décision de la section.";

// Messages complets pour un appel sur une affaire : instructions du
// document (configurables) puis garde-fou fixe puis contexte factuel.
export function messagesIA(cfg, affaire, ctx, question) {
  const systeme = [
    cfg.instructions || INSTRUCTIONS_DEFAUT,
    GARDE_FOU,
    "Contexte du dossier :" + NL + contexteAffaire(affaire, ctx),
  ].filter(Boolean).join(NL + NL);
  return [
    { role: "system", content: systeme },
    { role: "user", content: question },
  ];
}

// Messages pour un appel hors dossier (fenêtre réduite à l'assistant) :
// instructions du document puis garde-fou, sans contexte d'affaire.
export function messagesIAHorsDossier(cfg, question) {
  const systeme = [cfg.instructions || INSTRUCTIONS_DEFAUT, GARDE_FOU].filter(Boolean).join(NL + NL);
  return [
    { role: "system", content: systeme },
    { role: "user", content: question },
  ];
}

// ---- Rendu markdown minimal et sûr ----

// Sous-ensemble volontairement restreint, suffisant pour les réponses d'un
// modèle dans une bulle : **gras**, *italique*, `code`, puces « - »,
// titres ## à ####. Le texte est d'abord ENTIEREMENT échappé : aucune
// balise HTML venant du modèle ne passe jamais ; seuls des éléments que
// ce code crée lui-même entrent dans le DOM (innerHTML ne reçoit que du
// texte échappé plus nos propres balises). Les fragments de code sont
// isolés avant les autres transformations pour que leurs astérisques ne
// soient pas interprétés. Retourne un élément <div class="ia-md">, prêt
// à être inséré dans une bulle.
export function rendMarkdown(texte) {
  const sortie = document.createElement("div");
  sortie.className = "ia-md";
  const enLigne = (t) => {
    const codes = [];
    let x = echap(t).replace(/`([^`]+)`/g, (_, c) => {
      codes.push(c);
      return "\u0000" + (codes.length - 1) + "\u0000";
    });
    x = x.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
    return x.replace(/\u0000(\d+)\u0000/g, (_, i) => "<code>" + codes[Number(i)] + "</code>");
  };
  let para = [];
  let liste = null;
  const ferme = () => {
    if (para.length) {
      const p = document.createElement("p");
      p.innerHTML = enLigne(para.join(" "));
      sortie.append(p);
      para = [];
    }
    liste = null;
  };
  for (const ligne of String(texte || "").split(/\r?\n/)) {
    const l = ligne.trim();
    if (!l) { ferme(); continue; }
    const titre = l.match(/^(#{1,4})\s+(.*)$/);
    if (titre) {
      ferme();
      const niveau = Math.min(6, titre[1].length + 2);
      const hh = document.createElement("h" + niveau);
      hh.innerHTML = enLigne(titre[2]);
      sortie.append(hh);
      continue;
    }
    const puce = l.match(/^[-*•]\s+(.*)$/);
    if (puce) {
      if (para.length) { ferme(); }
      if (!liste) { liste = document.createElement("ul"); sortie.append(liste); }
      const li = document.createElement("li");
      li.innerHTML = enLigne(puce[1]);
      liste.append(li);
      continue;
    }
    if (liste) ferme();
    para.push(l);
  }
  ferme();
  return sortie;
}
