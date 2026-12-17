// Onglet Paramètres v3 : les réglages du document, réservés à ses
// propriétaires (rôle SECRÉTAIRE en simulation ; le branchement aux
// comptes Grist lira user.Access et comparera à « owners »).
// Deux réglages aujourd'hui :
//  - MON PROFIL : la personne au clavier, qui pré-sélectionne les
//    formulaires (participation à une séance) ;
//  - L'ASSISTANT IA : configuration (clé API comprise) et usage —
//    question libre sur une affaire choisie, réponse du modèle.

import { h, modal, alerte, annonce, champLibelle } from "../ui.js";
import { icone } from "../icons.js";
import { moiId, setMoi } from "../roles.js";
import { litConfig, ecritConfig, configUtilisable, appelIA, messagesIA, testConnexion, URL_DEFAUT } from "../ia.js";

const STYLE_CHAMP_IA = "width:100%;font:inherit;padding:6px 10px;border:1px solid var(--border-strong);border-radius:4px;background:var(--bg);color:var(--ink);margin-top:0.2rem;box-sizing:border-box";

export function renderParametres(cont, ctx) {
  cont.append(h("div", { class: "page-head" },
    h("div", {},
      h("h1", {}, "Paramètres"),
      h("p", { class: "muted" }, "Réglages du document, réservés à ses propriétaires."))));
  cont.append(carteProfil(ctx));
  cont.append(carteAssistant(ctx));
}

// ---- Mon profil ----

function nomMembre(m) {
  return ((m.fields.Civilite || "") + " " + (m.fields.Prenom || "") + " " + (m.fields.NOM || "")).trim();
}

function carteProfil(ctx) {
  const { store } = ctx;
  const membres = store.table("Membres");
  const sel = h("select", { id: "sel-moi", "aria-label": "Qui suis-je" },
    h("option", { value: "" }, "— non déclaré —"),
    ...membres.map((m) => h("option", { value: String(m.id), selected: moiId() === m.id || null },
      nomMembre(m) + " — " + (store.structureSection(m.fields.Section) || "section ?"))));
  sel.addEventListener("change", () => {
    setMoi(sel.value ? Number(sel.value) : null);
    annonce(sel.value ? "Profil enregistré : vos formulaires partiront pré-remplis." : "Profil effacé.");
  });
  return h("section", { class: "carte" },
    h("h2", { class: "carte-titre" }, "Mon profil"),
    // Label manuel : champLibelle forcerait son propre id et écraserait
    // « sel-moi », que la recette et le futur branchement Grist visent.
    h("div", { class: "champ" }, h("label", { for: "sel-moi" }, "Qui suis-je"), sel),
    h("p", { class: "muted petit", style: "margin-top:0.6rem" },
      "Le profil pré-sélectionne votre nom dans les formulaires (participation à une séance). " +
      "En production, le compte Grist déterminera l'identité : plus rien à choisir."));
}

// ---- Assistant IA (moteur : ../ia.js ; configuration : GristHidden_IA) ----

function carteAssistant(ctx) {
  const carte = h("section", { class: "carte" },
    h("h2", { class: "carte-titre" }, "Assistant IA"),
    h("p", { class: "muted" },
      "Aide à la rédaction et au suivi, question par question, sur une affaire choisie."));
  const etat = h("p", { class: "muted petit" }, "Lecture de la configuration…");
  carte.append(etat);
  litConfig(ctx.api).then((cfg) => {
    etat.remove();
    if (!configUtilisable(cfg)) {
      carte.append(
        h("p", { class: "muted petit" }, "Assistant non configuré : renseignez une clé API puis activez l'assistant."),
        h("button", { class: "btn btn-secondaire btn-petit", onclick: () => ouvreModaleConfigIA(ctx) },
          icone("ia"), "Configurer l'assistant"));
      return;
    }
    carte.append(
      h("p", { class: "muted petit" }, "Modèle : " + cfg.modele),
      h("button", { class: "btn btn-secondaire btn-petit", onclick: () => ouvreModaleConfigIA(ctx) },
        icone("ia"), "Configurer l'assistant"),
      bacDiscussion(cfg, ctx));
  }).catch((e) => {
    etat.remove();
    carte.append(h("p", { class: "muted petit" }, "Configuration illisible : " + String(e.message || e)));
  });
  return carte;
}

// Bac de questions : une affaire, une question, la réponse du modèle.
function bacDiscussion(cfg, ctx) {
  const { store } = ctx;
  const affaires = store.affaires().filter((a) => !a.fields.Archivee);
  if (!affaires.length) return h("p", { class: "muted petit" }, "Aucune affaire active à interroger.");
  const sel = h("select", { "aria-label": "Affaire interrogée" },
    ...affaires.map((a) => h("option", { value: String(a.id) },
      (a.fields.Numero || "Affaire") + " — " + store.nomPersonne(a.fields.Poursuivi))));
  const zone = h("textarea", {
    rows: 3, placeholder: "Poser une question sur cette affaire…",
    "aria-label": "Question à l'assistant IA",
    style: STYLE_CHAMP_IA + ";resize:vertical",
  });
  const reponse = h("div", { class: "ia-reponse", role: "status", "aria-live": "polite" });
  const btn = h("button", { class: "btn btn-petit", style: "margin-top:0.4rem", onclick: async () => {
    const question = zone.value.trim();
    if (!question) { zone.focus(); return; }
    const affaire = store.affaire(Number(sel.value));
    if (!affaire) return;
    btn.disabled = true;
    reponse.replaceChildren();
    reponse.append(h("p", { class: "muted petit", style: "margin:0" }, "Interrogation du modèle…"));
    try {
      const texte = await appelIA(cfg, messagesIA(cfg, affaire, ctx, question));
      reponse.replaceChildren();
      reponse.append(texte);
    } catch (e) {
      reponse.replaceChildren();
      reponse.append(h("p", { class: "muted petit", style: "margin:0" }, String(e.message || e)));
    } finally {
      btn.disabled = false;
    }
  } }, icone("ia"), "Demander");
  return h("div", { style: "margin-top:0.8rem" },
    champLibelle("Affaire", sel),
    zone, btn, reponse,
    h("p", { class: "muted petit", style: "margin:0.4rem 0 0" },
      "Réponse générée par IA, à relire et vérifier : elle ne remplace pas l'analyse juridique. " +
      "Le contexte de l'affaire est envoyé à l'API configurée."));
}

// Modale de configuration : URL, modèle, clé, instructions, drapeau actif.
// Enregistrer écrit la ligne unique de GristHidden_IA : la configuration
// persiste dans le document et sert tous ses utilisateurs.
function ouvreModaleConfigIA(ctx) {
  litConfig(ctx.api).then((cfg) => {
    const c = cfg || { url: URL_DEFAUT, modele: "", cle: "", instructions: "", actif: false };
    const inUrl = h("input", { type: "text", value: c.url, style: STYLE_CHAMP_IA });
    const inModele = h("input", { type: "text", value: c.modele, placeholder: "ex. openweight-small", style: STYLE_CHAMP_IA });
    const inCle = h("input", { type: "password", value: c.cle, placeholder: "sk-…", autocomplete: "off", style: STYLE_CHAMP_IA });
    const inInstr = h("textarea", { rows: 3, value: c.instructions, style: STYLE_CHAMP_IA + ";resize:vertical" });
    const inActif = h("input", { type: "checkbox" });
    inActif.checked = !!c.actif;
    const corps = h("div", {},
      champLibelle("URL de base de l'API (compatible OpenAI)", inUrl),
      champLibelle("Modèle", inModele),
      champLibelle("Clé API (Bearer)", inCle),
      champLibelle("Instructions système (facultatif)", inInstr),
      champLibelle("Assistant activé", inActif),
      h("p", { class: "muted petit", style: "margin-top:0.6rem" },
        "La clé est enregistrée dans le document (table masquée de l'interface Grist) : " +
        "elle persiste avec lui et sert tous ses utilisateurs. Préférez une clé à quota limité."));
    const litChamps = () => ({
      url: inUrl.value.trim(),
      modele: inModele.value.trim(),
      cle: inCle.value.trim(),
      instructions: inInstr.value.trim(),
      actif: inActif.checked,
    });
    modal("Assistant IA — configuration", corps, [
      { libelle: "Tester la connexion", secondaire: true, ferme: false, fait: async () => {
          const rep = await testConnexion(litChamps());
          annonce("Connexion réussie : " + String(rep).slice(0, 120));
        } },
      { libelle: "Enregistrer", fait: async () => {
          await ecritConfig(ctx.api, litChamps());
          await ctx.recharge();
        } },
    ]);
  }).catch((e) => alerte(document.body, String(e.message || e)));
}
