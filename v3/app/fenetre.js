// Fenêtre de conversation : petit dock en bas à droite, à la manière des
// messageries. Dans une affaire : onglets Discussion du dossier et
// Assistant IA (s'il est activé aux réglages). Hors d'une affaire :
// l'Assistant IA seul. Chaque message est horodaté ; les siens se
// modifient et se suppriment au survol.
//
// La fenêtre vit dans la coquille (app.js), hors du contenu des vues :
// rend() la met à jour après chaque vue, elle ne défile pas avec la page.
// Le brouillon en cours et la position de lecture traversent les
// rechargements périodiques (capture avant reconstruction, restitution
// après).

import { h, alerte } from "./ui.js";
import { roleActif, moiId, auteurDefautDemo } from "./roles.js";
import { icone } from "./icons.js";
import { litConfig, configUtilisable, appelIA, messagesIA, messagesIAHorsDossier, rendMarkdown } from "./ia.js";
import { messagesNonLus, marqueVuee } from "./notifs.js";

const CLE_FENETRE_OUVERTE = "sd-fenetre-ouverte";
const CLE_FENETRE_ONGLET = "sd-fenetre-onglet";

// Messages modifiés pendant la session : la marque « modifié » est un
// indice de travail, la table Messages ne garde que le texte (la date
// reste celle de l'envoi).
const modifiesSession = new Set();

// Fils de conversation de l'assistant, par contexte : « affaire-<id> »
// quand une affaire est ouverte, « hors-dossier » sinon. Le fil vit hors
// du DOM (le rechargement périodique recrée la vue) et se rejoue à chaque
// affichage ; la réponse en cours y est inscrite dès la question, puis
// comblée à l'arrivée. Les fils sont conservés dans le localStorage du
// widget : les réponses restent lisibles pendant une journée, y compris
// après rechargement de la page ; au-delà, le fil est oublié.
const CLE_FILS_IA = "sd-fils-ia";
const DUREE_FIL_MS = 24 * 3600 * 1000;

function chargeFilsIA() {
  const fils = new Map();
  try {
    const brut = JSON.parse(localStorage.getItem(CLE_FILS_IA) || "{}");
    const maintenant = Date.now();
    for (const [cle, etat] of Object.entries(brut || {})) {
      if (!etat || !Array.isArray(etat.messages)) continue;
      if (maintenant - (etat.t || 0) > DUREE_FIL_MS) continue;
      fils.set(cle, { messages: etat.messages.slice(-50), t: etat.t });
    }
  } catch (e) { /* localStorage indisponible : fils volatils, comme avant */ }
  return fils;
}

function sauveFilsIA() {
  try {
    const maintenant = Date.now();
    const obj = {};
    for (const [cle, etat] of filsIA) {
      if (maintenant - (etat.t || 0) > DUREE_FIL_MS) continue;
      obj[cle] = { messages: etat.messages.slice(-50), t: etat.t };
    }
    localStorage.setItem(CLE_FILS_IA, JSON.stringify(obj));
  } catch (e) { /* quota ou indisponibilité : on perd la persistance, pas l'appli */ }
}

const filsIA = chargeFilsIA();

// Configuration de l'assistant : lecture asynchrone, gardée un cycle de
// rechargement (20 s) pour ne pas solliciter le document à chaque rendu.
let cacheConfig = { t: 0, cfg: null };
function litConfigCache(api) {
  const maintenant = Date.now();
  if (maintenant - cacheConfig.t < 20000) return Promise.resolve(cacheConfig.cfg);
  cacheConfig.t = maintenant;
  return litConfig(api)
    .then((cfg) => { cacheConfig.cfg = cfg; return cfg; })
    .catch(() => { cacheConfig.cfg = null; return null; });
}

function nomMembre(m) {
  return ((m.fields.Civilite || "") + " " + (m.fields.Prenom || "") + " " + (m.fields.NOM || "")).trim();
}

// Initiales d'avatar : première lettre des deux derniers mots du nom
// (Mme Sylvie BERTRAND -> SB) ; les noms d'un seul mot en gardent deux.
function initiales(nom) {
  const mots = String(nom || "").trim().split(/\s+/).filter(Boolean);
  if (!mots.length) return "?";
  if (mots.length === 1) return mots[0].slice(0, 2).toUpperCase();
  return (mots[mots.length - 2][0] + mots[mots.length - 1][0]).toUpperCase();
}

function heure(iso) {
  const d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

function jourLong(iso) {
  const d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

// Brouillons et positions de lecture : pris avant reconstruction, rendus
// après, pour que le rechargement périodique ne vide pas une saisie en
// cours ni ne ramène en bas d'un fil qu'on relisait plus haut.
function capture(racine) {
  const souvenir = { brouillons: {}, lecture: {} };
  for (const z of racine.querySelectorAll("[data-composeur]")) {
    const t = z.querySelector("textarea");
    if (t && t.value) souvenir.brouillons[z.getAttribute("data-composeur")] = t.value;
  }
  for (const f of racine.querySelectorAll("[data-fil]")) {
    if (f.scrollTop > 0) souvenir.lecture[f.getAttribute("data-fil")] = f.scrollTop;
  }
  return souvenir;
}

// Met à jour la fenêtre pour le contexte courant (app.js appelle après
// chaque rendu de vue). Sans habilitation « messages », la fenêtre
// disparaît ; hors d'une affaire, l'assistant seul reste, s'il est activé.
export function majFenetre(ctx) {
  const racine = document.getElementById("chat-dock");
  if (!racine) return;
  const souvenir = capture(racine);
  const parties = (location.hash || "#/accueil").replace(/^#\//, "").split("/");
  const affaire = parties[0] === "affaire" && parties[1] ? ctx.store.affaire(Number(parties[1])) : null;
  litConfigCache(ctx.api).then((cfg) => rendFenetre(racine, ctx, affaire, cfg, souvenir));
}

function rendFenetre(racine, ctx, affaire, cfg, souvenir) {
  const role = roleActif();
  const assistantActif = !!(cfg && configUtilisable(cfg));
  if (!role.messages || (!affaire && !assistantActif)) {
    racine.replaceChildren();
    return;
  }
  const dessine = () => {
    const ouvert = localStorage.getItem(CLE_FENETRE_OUVERTE) !== "0";
    // Fenêtre ouverte sur un dossier : la discussion se lit au fil de
    // l'eau, ses messages ne sont plus « nouveaux » (notifs.js).
    if (ouvert && affaire) marqueVuee(affaire.id);
    racine.replaceChildren(ouvert
      ? fenetreOuverte(ctx, affaire, cfg, souvenir, dessine)
      : lanceur(!!affaire, dessine,
        // Pastille du lanceur : les messages reçus depuis la dernière
        // visite de la fiche ou de la discussion (notifs.js).
        affaire ? messagesNonLus(ctx.store, affaire.id) : 0));
  };
  dessine();
}

function lanceur(enDossier, bascule, nbNonLus = 0) {
  return h("button", {
    class: "chat-lanceur",
    "aria-label": "Ouvrir la fenêtre de conversation" + (nbNonLus ? " (" + nbNonLus + " non lu" + (nbNonLus > 1 ? "s" : "") + ")" : ""),
    onclick: () => { localStorage.setItem(CLE_FENETRE_OUVERTE, "1"); bascule(); },
  }, icone("message"), h("span", {}, enDossier ? "Discussion" : "Assistant IA"),
    nbNonLus ? h("span", { class: "notif", title: nbNonLus + " message" + (nbNonLus > 1 ? "s" : "") + " non lu" + (nbNonLus > 1 ? "s" : "") }, String(nbNonLus)) : null);
}

function fenetreOuverte(ctx, affaire, cfg, souvenir, bascule) {
  const assistantActif = !!(cfg && configUtilisable(cfg));
  const fermer = h("button", {
    class: "chat-fermer", title: "Réplier la fenêtre",
    "aria-label": "Réplier la fenêtre de conversation",
    onclick: () => { localStorage.setItem(CLE_FENETRE_OUVERTE, "0"); bascule(); },
  }, icone("chevron"));

  const fenetre = h("section", { class: "chat-fenetre", "aria-label": "Fenêtre de conversation" });
  if (!affaire) {
    // Hors dossier : pas d'onglets, l'assistant seul.
    fenetre.append(
      h("header", { class: "chat-entete" },
        h("span", { class: "chat-titre" }, "Assistant IA"), fermer),
      pageAssistant(ctx, null, cfg));
  } else {
    const pages = [["discussion", pageDiscussion(affaire, ctx)]];
    if (assistantActif) pages.push(["assistant", pageAssistant(ctx, affaire, cfg)]);
    const ongletInitial = localStorage.getItem(CLE_FENETRE_ONGLET) === "assistant" && assistantActif ? "assistant" : "discussion";
    const boutons = new Map();
    const affiche = (id) => {
      localStorage.setItem(CLE_FENETRE_ONGLET, id);
      for (const [pid, page] of pages) page.hidden = pid !== id;
      for (const [bid, b] of boutons) {
        b.classList.toggle("actif", bid === id);
        b.setAttribute("aria-selected", bid === id ? "true" : "false");
      }
    };
    const onglets = h("div", { class: "chat-onglets", role: "tablist", "aria-label": "Rubriques de la conversation" });
    for (const [id, page] of pages) {
      page.hidden = id !== ongletInitial;
      const b = h("button", {
        class: "chat-onglet" + (id === ongletInitial ? " actif" : ""), role: "tab",
        "aria-selected": id === ongletInitial ? "true" : "false",
        onclick: () => affiche(id),
      }, id === "discussion" ? "Discussion" : "Assistant IA");
      boutons.set(id, b);
    }
    onglets.append(...boutons.values());
    fenetre.append(h("header", { class: "chat-entete" }, onglets, fermer));
    for (const [, page] of pages) fenetre.append(page);
  }
  restaure(fenetre, souvenir);
  return fenetre;
}

// Restitue ce que la capture avait sauvegardé : brouillons du composeur,
// position de lecture des fils (après le retour en bas automatique).
function restaure(fenetre, souvenir) {
  if (!souvenir) return;
  for (const z of fenetre.querySelectorAll("[data-composeur]")) {
    const t = z.querySelector("textarea");
    const val = souvenir.brouillons[z.getAttribute("data-composeur")];
    if (t && val) {
      t.value = val;
      t.style.height = "auto";
      t.style.height = Math.min(t.scrollHeight, 110) + "px";
    }
  }
  requestAnimationFrame(() => {
    for (const f of fenetre.querySelectorAll("[data-fil]")) {
      const s = souvenir.lecture[f.getAttribute("data-fil")];
      if (s) f.scrollTop = s;
    }
  });
}

// ---- Discussion du dossier ----

function pageDiscussion(affaire, ctx) {
  const messages = ctx.store.messages(affaire.id);
  const moi = ctx.store.parId("Membres", moiId());
  const nomMoi = moi ? nomMembre(moi) : auteurDefautDemo();

  const fil = h("div", {
    class: "chat-fil", "data-fil": "discussion", role: "log",
    "aria-label": "Messages du dossier",
  });
  if (!messages.length) {
    fil.append(h("p", { class: "vide" }, "Aucun message pour l'instant."));
  } else {
    let jour = null;
    for (const m of messages) {
      const d = jourLong(m.fields.Date);
      if (d && d !== jour) { jour = d; fil.append(h("div", { class: "chat-jour" }, d)); }
      fil.append(bulleMessage(m, nomMoi, ctx));
    }
  }

  const page = h("div", { class: "chat-page", id: "chat-page-discussion" },
    h("p", { class: "chat-contexte" },
      "Secrétariat et présidence de section · périmètre du dossier " + (affaire.fields.Numero || "")),
    fil);

  const zone = h("textarea", {
    rows: 1, placeholder: "Écrire au secrétariat et à la présidence…",
    "aria-label": "Message à envoyer au dossier",
  });
  const envoi = h("button", {
    class: "chat-envoyer", title: "Envoyer", "aria-label": "Envoyer le message",
    onclick: async () => {
      const texte = zone.value.trim();
      if (!texte) { zone.focus(); return; }
      envoi.disabled = true;
      // Le composeur se vide avant l'envoi : le brouillon capturé au
      // rechargement suivant ne doit pas ressusciter le message parti.
      zone.value = "";
      zone.style.height = "";
      try {
        await ctx.api.create("Messages", { Affaire: affaire.id, Texte: texte, Date: new Date().toISOString() });
        await ctx.recharge();
      } catch (e) {
        envoi.disabled = false;
        alerte(page, String(e.message || e));
      }
    },
  }, icone("envoyer"));
  page.append(h("div", { class: "chat-composeur", "data-composeur": "discussion" },
    h("div", { class: "chat-zone" }, zone), envoi));
  brancheZone(zone, () => envoi.click());

  requestAnimationFrame(() => { fil.scrollTop = fil.scrollHeight; });
  return page;
}

function bulleMessage(m, nomMoi, ctx) {
  const mien = !!(m.fields.Auteur && m.fields.Auteur === nomMoi);
  const bulle = h("div", { class: "chat-bulle" }, m.fields.Texte || "");
  const meta = h("div", { class: "chat-meta" },
    h("span", { class: "chat-heure" }, heure(m.fields.Date)));
  if (!mien) {
    return h("div", { class: "chat-msg" },
      h("span", { class: "chat-avatar", "aria-hidden": "true" }, initiales(m.fields.Auteur)),
      h("div", { class: "chat-corps" },
        h("span", { class: "chat-auteur" }, m.fields.Auteur || "-"),
        bulle, meta));
  }
  if (modifiesSession.has(m.id)) {
    meta.append(h("span", { class: "chat-modifie" }, "modifié"));
  }
  const msg = h("div", { class: "chat-msg chat-msg-mien" },
    h("div", { class: "chat-corps" }, bulle, meta));
  const actions = h("span", { class: "chat-actions" },
    h("button", {
      class: "chat-action", title: "Modifier le message", "aria-label": "Modifier le message",
      onclick: () => editeMessage(msg, m, ctx),
    }, icone("crayon")),
    h("button", {
      class: "chat-action chat-supprimer", title: "Supprimer le message",
      "aria-label": "Supprimer le message",
      onclick: () => confirmeSuppression(msg, m, ctx),
    }, icone("corbeille")));
  meta.prepend(actions);
  return msg;
}

// Édition sur place : le texte se corrige dans la bulle, la marque
// « modifié » suit (en session), l'horodatage d'origine ne bouge pas.
function editeMessage(msg, m, ctx) {
  if (msg.querySelector(".chat-edition")) return;
  const bulle = msg.querySelector(".chat-bulle");
  const edition = h("div", { class: "chat-edition" });
  const ta = h("textarea", { "aria-label": "Texte corrigé du message" });
  ta.value = m.fields.Texte || "";
  const enregistrer = h("button", { class: "btn btn-petit", onclick: async () => {
    const texte = ta.value.trim();
    if (!texte) { ta.focus(); return; }
    enregistrer.disabled = true;
    try {
      await ctx.api.update("Messages", m.id, { Texte: texte });
      modifiesSession.add(m.id);
      await ctx.recharge();
    } catch (e) {
      enregistrer.disabled = false;
      alerte(msg, String(e.message || e));
    }
  } }, "Enregistrer");
  edition.append(ta, h("div", { class: "chat-edition-actions" },
    enregistrer,
    h("button", { class: "btn btn-petit btn-secondaire", onclick: () => edition.remove() }, "Annuler")));
  bulle.after(edition);
  ta.focus();
}

// Suppression en deux temps : la confirmation se joue dans la bulle, pas
// dans une modale par-dessus la fenêtre. Si le serveur ne sait pas
// supprimer (API sans DELETE), le message reste et l'erreur s'affiche.
function confirmeSuppression(msg, m, ctx) {
  const existante = msg.querySelector(".chat-edition");
  if (existante) existante.remove();
  const confirme = h("div", { class: "chat-edition" },
    h("p", { class: "chat-confirmation" }, "Supprimer ce message ?"),
    h("div", { class: "chat-edition-actions" },
      h("button", { class: "btn btn-petit", onclick: async () => {
        try {
          const ok = await ctx.api.supprime("Messages", m.id);
          if (!ok) throw new Error("le serveur a refusé la suppression");
          await ctx.recharge();
        } catch (e) {
          alerte(msg, "Suppression impossible : " + String(e.message || e));
        }
      } }, "Supprimer"),
      h("button", { class: "btn btn-petit btn-secondaire", onclick: () => confirme.remove() }, "Annuler")));
  msg.querySelector(".chat-bulle").after(confirme);
}

// ---- Assistant IA ----

function pageAssistant(ctx, affaire, cfg) {
  const cle = affaire ? "affaire-" + affaire.id : "hors-dossier";
  const etat = filsIA.get(cle) || { messages: [] };
  filsIA.set(cle, etat);
  const fil = h("div", {
    class: "chat-fil", id: "chat-fil-assistant", "data-fil": cle, role: "log",
    "aria-label": "Conversation avec l'assistant",
  });
  // Rejoue tout l'historique dans le fil affiché : au montage, à chaque
  // réponse et après chaque reconstruction de la fenêtre (le fil du DOM
  // courant est retrouvé par id, que le rendu l'ait recréé ou non).
  const rejoue = () => {
    const courant = document.getElementById("chat-fil-assistant") || fil;
    courant.replaceChildren(...etat.messages.flatMap(bullesAssistant));
    courant.scrollTop = courant.scrollHeight;
  };
  rejoue();

  const page = h("div", { class: "chat-page", id: "chat-page-assistant" },
    h("p", { class: "chat-contexte" }, affaire
      ? "Question libre sur cette affaire ; réponse à relire et vérifier, elle ne remplace pas l'analyse juridique."
      : "Question libre sur la procédure ; réponse à relire et vérifier, elle ne remplace pas l'analyse juridique."),
    fil);

  const zone = h("textarea", {
    rows: 1, placeholder: affaire ? "Interroger l'assistant sur ce dossier…" : "Interroger l'assistant…",
    "aria-label": "Question à l'assistant IA",
  });
  const envoi = h("button", {
    class: "chat-envoyer", title: "Envoyer", "aria-label": "Envoyer la question",
    onclick: async () => {
      const question = zone.value.trim();
      if (!question) { zone.focus(); return; }
      envoi.disabled = true;
      zone.value = "";
      zone.style.height = "";
      etat.messages.push({ q: question, t: Date.now() });
      if (etat.messages.length > 50) etat.messages.splice(0, etat.messages.length - 50);
      etat.t = Date.now();
      sauveFilsIA();
      rejoue();
      const tour = etat.messages[etat.messages.length - 1];
      try {
        const messages = affaire
          ? messagesIA(cfg, affaire, ctx, question)
          : messagesIAHorsDossier(cfg, question);
        tour.r = await appelIA(cfg, messages);
      } catch (e) {
        tour.erreur = String(e.message || e);
      } finally {
        envoi.disabled = false;
        etat.t = Date.now();
        sauveFilsIA();
        rejoue();
      }
    },
  }, icone("envoyer"));
  page.append(h("div", { class: "chat-composeur", "data-composeur": cle },
    h("div", { class: "chat-zone" }, zone), envoi));
  brancheZone(zone, () => envoi.click());
  return page;
}

// Un tour de conversation : la question en bulle à soi, la réponse de
// l'assistant rendue en markdown sûr (rendMarkdown échappe tout le HTML).
function bullesAssistant(m) {
  const bulles = [h("div", { class: "chat-msg chat-msg-mien" },
    h("div", { class: "chat-corps" }, h("div", { class: "chat-bulle" }, m.q)))];
  if (m.erreur) {
    bulles.push(h("div", { class: "chat-msg" },
      h("span", { class: "chat-avatar", "aria-hidden": "true" }, icone("ia", 14)),
      h("div", { class: "chat-corps" },
        h("div", { class: "chat-bulle chat-erreur" }, m.erreur))));
  } else if (m.r) {
    const b = h("div", { class: "chat-bulle" });
    b.append(rendMarkdown(m.r));
    bulles.push(h("div", { class: "chat-msg" },
      h("span", { class: "chat-avatar", "aria-hidden": "true" }, icone("ia", 14)),
      h("div", { class: "chat-corps" }, b)));
  } else {
    bulles.push(h("div", { class: "chat-msg" },
      h("div", { class: "chat-corps" },
        h("div", { class: "chat-bulle muted" }, "L'assistant prépare sa réponse…"))));
  }
  return bulles;
}

// Entrée pour envoyer, Maj+Entrée pour un retour à la ligne ; la zone
// suit la saisie (jusqu'à 110 px) comme les messageries.
function brancheZone(zone, envoie) {
  zone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); envoie(); }
  });
  zone.addEventListener("input", () => {
    zone.style.height = "auto";
    zone.style.height = Math.min(zone.scrollHeight, 110) + "px";
  });
}
