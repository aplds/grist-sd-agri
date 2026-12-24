// Application v3 : amorçage (widget Grist ou démo), bandeau, onglets,
// rôles, navigation par hash, rafraîchissement périodique.
//
// Aucun état métier ne vit ici : tout vient des tables Grist ; le widget
// est une vue (plan v3, section 3.4).

import { ApiGrist, ApiDemo } from "./api.js";
import { Store } from "./store.js";
import { h, annonce, modal } from "./ui.js";
import { icone } from "./icons.js";
import {
  roleActif, appliqueTheme, prefTheme, regleTheme, noteThemeGrist, sectionsVisibles, moiId,
  rattacheIdentite, identiteGrist,
} from "./roles.js";
import { logoCeres } from "./logo.js";
import { passeEcheancier } from "./echeancier.js";
import { compteAffaires } from "./notifs.js";
import { traiteAccuses } from "./accuse.js";
import { renderAccueil, actives as affairesDuPerimetre } from "./views/accueil.js";
import { renderAffaire } from "./views/affaire.js";
import { renderNouvelleAffaire } from "./views/nouvelle-affaire.js";
import { renderSeances, renderSeance } from "./views/seance.js";
import { renderVote } from "./views/vote.js";
import { renderArchives } from "./views/archives.js";
import { renderCorbeille } from "./views/corbeille.js";
import { renderTextes } from "./views/textes.js";
import { renderParametres } from "./views/parametres.js";
import { renderAide } from "./views/aide.js";
import { renderDocument } from "./views/document.js";
import { brancheSelectsRecherche } from "./select-recherche.js";
import { majFenetre } from "./fenetre.js";

const DEMO = new URLSearchParams(location.search).has("demo");
const POLL_MS = 20000;

let api, store, ctx;

// Le widget trace ses erreurs : la recette lit window.__sdErreurs.
window.__sdErreurs = [];
window.addEventListener("error", (e) => window.__sdErreurs.push(String(e.message)));

async function main() {
  appliqueTheme();
  // Sans réglage personnel, l'apparence suit le système en direct
  // (l'ancien bouton Sombre du bandeau disparaît ; sous Grist, c'est
  // noteThemeGrist, branché plus loin, qui mène).
  try {
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
      if (!prefTheme()) appliqueTheme();
    });
  } catch (e) { /* rien */ }
  brancheSelectsRecherche();
  const racine = document.getElementById("app");

  if (DEMO) {
    // Mode maquette : l'assistant IA répond sans réseau (voir ia.js),
    // pour montrer la conversation sans clé API.
    window.__SD_DEMO = true;
    const { demo } = await import("./demo/fixture.js");
    // Mode autonome : la démo persistante, activée depuis les
    // Paramètres. L'état sauvegardé dans le navigateur reprend la
    // main sur la fixture ; sans lui, la démo reste éphémère.
    const AUTO = new URLSearchParams(location.search).has("autonome");
    let donnees = demo();
    if (AUTO) {
      const { chargeEtat } = await import("./autonome.js");
      donnees = chargeEtat() || demo();
    }
    api = new ApiDemo(donnees, { autonome: AUTO });
    // Poignée de recette, mode démo uniquement : la recette lit les
    // tables en mémoire (double écriture Pub_) sans toucher au code.
    window.__SD_API = api;
  } else {
    api = new ApiGrist();
    // Grist annonce son apparence (clair/sombre) : sans réglage
    // personnel, l'outil la suit, comme le reste du document.
    if (globalThis.grist?.onThemeChange) globalThis.grist.onThemeChange((t) => noteThemeGrist(t?.appearance));
    try {
      await api.boot();
    } catch (e) {
      racine.append(h("div", { class: "alerte" }, "Accès au document impossible : " + e +
        " (le widget exige le niveau d'accès « Full access »)."));
      return;
    }
  }

  store = new Store(api);
  await store.charge();

  ctx = {
    api, store,
    params: {},
    get sectionsVisibles() { return sectionsVisibles(store); },
    navigue: (hash) => { location.hash = hash; },
    rend: () => rend(),
    recharge: async () => { await store.charge(); rend(); },
  };

  construisCoquille(racine);
  window.addEventListener("hashchange", rend);
  rend();

  // Cycle de vie des liens (carte 142) : la passe d'échéancier joue à
  // l'ouverture puis à chaque cycle de rechargement — dépublication des
  // suivis expirés, purge des scrutins à l'échéance (echeancier.js).
  // Elle ne fait rien sans rôle d'écriture (la gate vit dans la passe)
  // et se rejoue sans casse : ce qui est déjà fait ne se refait pas.
  const passe = async () => {
    if (!await passeEcheancier(ctx).catch(() => false)) return false;
    await store.charge().catch(() => {});
    return true;
  };
  if (DEMO) window.__SD_PASSE = passe; // poignée de recette, démo seule
  passe().then(async (agie) => {
    if (await traiteAccuses(ctx) > 0) await store.charge();
    if (agie) rend();
  }).catch(() => {});

  if (!DEMO) {
    // Qui suis-je : l'adresse du compte Grist se lit du document (ping
    // sur Parametres, voir api.js) puis se rattache d'elle-même aux tables —
    // secrétaire, membre. Silencieux si rien ne correspond : le profil
    // déclaré (Paramètres, Mon profil) reste le secours.
    api.quiSuisJe().then((email) => {
      if (email) { rattacheIdentite(store, email); rend(); }
    }).catch(() => {});
    setInterval(async () => {
      try { await store.charge(); await passe(); if (await traiteAccuses(ctx) > 0) await store.charge(); rend(); } catch (e) {
        // Le rechargement a échoué mais les données affichées sont
        // conservées (store.charge ne vide rien) : on le dit au pied
        // plutôt que d'avaler l'erreur en silence, le prochain cycle
        // réessaiera avec un jeton rafraîchi.
        const pied = document.getElementById("pied");
        if (pied) pied.title = "Rechargement impossible — données affichées conservées, nouvelle tentative au prochain cycle";
      }
    }, POLL_MS);
  }
}

function construisCoquille(racine) {
  racine.replaceChildren();

  // ---- Réglages personnels : l'apparence vit sur l'identité ----
  // Le bouton Sombre disparaît du bandeau : par défaut l'outil suit
  // l'apparence de Grist (noteThemeGrist) et chacun règle la sienne en
  // cliquant sur son nom. Le bouton Rafraîchir disparaît aussi : les
  // données se relisent toutes les 20 secondes (POLL_MS dans main()).
  const libelleApparence = (v) =>
    v === "suivre" ? (DEMO ? "Suivre le système" : "Suivre Grist") :
    v === "clair" ? "Clair" : "Sombre";
  const majPopApparence = () => {
    for (const b of menuApparence.querySelectorAll(".bandeau-pop-item")) {
      const v = b.dataset.valeur;
      const actif = v === "suivre" ? !prefTheme() : prefTheme() === v;
      b.setAttribute("aria-checked", actif ? "true" : "false");
      b.querySelector(".bandeau-pop-check").replaceChildren(actif ? icone("check", 14) : "");
    }
  };
  // Bandeau allégé (retenu le 24/12) : Archives, Corbeille et
  // Paramètres quittent les onglets pour ce menu, qui garde son réglage
  // d'apparence en tête — le menu existant s'étend, il n'est pas refait.
  // La visibilité suit les rôles, comme les onglets d'avant (majOnglets).
  const itemNavigation = (hash, libelle, cle) => h("button", {
    class: "bandeau-pop-item", type: "button", role: "menuitem", "data-vue": cle,
    onclick: () => { fermePop(); location.hash = hash; },
  }, h("span", { class: "bandeau-pop-check", "aria-hidden": "true" }), libelle);
  const menuApparence = h("div", {
    class: "bandeau-pop", id: "pop-compte", role: "menu",
    "aria-label": "Réglages personnels et navigation", hidden: "",
  },
    h("p", { class: "bandeau-pop-titre" }, "Apparence"),
    ...["suivre", "clair", "sombre"].map((v) => h("button", {
      class: "bandeau-pop-item", type: "button", role: "menuitemradio", "data-valeur": v,
      "aria-checked": "false",
      onclick: () => { regleTheme(v === "suivre" ? "" : v); majPopApparence(); },
    }, h("span", { class: "bandeau-pop-check" }), libelleApparence(v))),
    h("div", { class: "bandeau-pop-sep" }),
    h("p", { class: "bandeau-pop-titre" }, "Navigation"),
    itemNavigation("#/archives", "Archives", "archives"),
    itemNavigation("#/corbeille", "Corbeille", "corbeille"),
    itemNavigation("#/parametres", "Paramètres", "parametres"));
  majPopApparence();

  // Marque : l'outil porte toujours son identité propre (Cérès), sur
  // une seule ligne avec le reste du bandeau ; le logo de l'établissement
  // reste réservé à l'entête des documents générés. Le logo est inline
  // (currentColor) pour suivre le thème sombre.
  const marque = h("div", { class: "bandeau-marque", title: "Cérès, gestion des sections disciplinaires" },
    logoCeres(22),
    h("span", { class: "bandeau-nom" }, "Cérès"));

  // Identité : qui suis-je (profil déclaré) et sous quel rôle — toujours
  // visible. Cliquer dessus ouvre les réglages personnels (apparence).
  const identite = h("button", {
    class: "bandeau-identite", id: "bandeau-identite", type: "button",
    title: "Réglages personnels", "aria-haspopup": "menu", "aria-expanded": "false",
    "aria-controls": "pop-compte",
  });
  const fermePop = () => {
    menuApparence.hidden = true;
    identite.setAttribute("aria-expanded", "false");
    document.removeEventListener("keydown", echapPop, true);
    document.removeEventListener("pointerdown", horsPop, true);
  };
  const echapPop = (ev) => {
    if (ev.key === "Escape") { ev.preventDefault(); fermePop(); identite.focus(); }
  };
  const horsPop = (ev) => {
    if (!menuApparence.contains(ev.target) && !identite.contains(ev.target)) fermePop();
  };
  identite.addEventListener("click", () => {
    if (menuApparence.hidden) {
      majPopApparence();
      menuApparence.hidden = false;
      identite.setAttribute("aria-expanded", "true");
      document.addEventListener("keydown", echapPop, true);
      document.addEventListener("pointerdown", horsPop, true);
    } else fermePop();
  });

  // Enregistrement d'une affaire : un geste depuis n'importe quelle vue,
  // réservé aux rôles qui écrivent (visibilité réglée dans majOnglets).
  const btnNouvelle = h("button", {
    class: "btn btn-petit", id: "btn-nouvelle-affaire",
    onclick: () => ctx.navigue("#/nouvelle-affaire"),
  }, icone("plus"), "Nouvelle affaire");

  // Onglets du bandeau (retenu le 24/12) : Affaires, Séances, Textes
  // et Aide restent en direct — les vues du quotidien — ; Archives,
  // Corbeille et Paramètres vivent dans le menu de l'identité. Les
  // icônes restent : la pastille de l'onglet Affaires compte les
  // affaires qui attendent un geste (notifs.js), elle retombe quand la
  // fiche a été vue.
  const ongletAffaires = onglet("#/accueil", "Affaires", "accueil", "accueil");
  ongletAffaires.append(h("span", { class: "notif", id: "notif-affaires", title: "Affaires à voir", hidden: "" }));

  racine.append(
    h("header", { class: "bandeau" },
      marque,
      h("nav", { class: "onglets", role: "tablist", "aria-label": "Navigation principale" },
        ongletAffaires,
        onglet("#/seances", "Séances", "seances", "seances"),
        onglet("#/textes", "Textes", "textes", "textes"),
        onglet("#/aide", "Aide", "aide", "doc")),
      btnNouvelle,
      h("div", { class: "bandeau-outils" }, identite, menuApparence)),
    h("main", { id: "contenu", class: "contenu" }),
    h("footer", { class: "pied", id: "pied" },
      h("button", { class: "pied-lien", id: "btn-apropos", onclick: ouvrirApropos }, "Cérès v3")),
    h("div", { class: "chat-dock", id: "chat-dock" }));
}

// Modale « À propos » : les livrables visibles du cahier des charges v3.
function ouvrirApropos() {
  const points = [
    "Accessibilité : navigation clavier, contrastes vérifiés en clair et en sombre.",
    "Thème clair / sombre.",
    "Pièces au glisser-déposer ; dépôts en ligne en quarantaine avant communication.",
    "Documents générés depuis les trames, avec la palette des données de l'affaire.",
    "Suivi public des personnes concernées, par liens révocables et expirables.",
    "Vote du délibéré : scrutin secret, procès-verbal automatique.",
    "Textes applicables embarqués, corbeille avec restauration.",
    "Auto-audits qualité et design, intégration continue.",
  ];
  modal("À propos de Cérès",
    h("div", {},
      h("ul", { style: "margin:0;padding-left:1.1rem;display:grid;gap:0.4rem;font-size:var(--t-sm)" },
        ...points.map((p) => h("li", {}, p))),
      h("p", { class: "muted", style: "font-size:var(--t-sm);margin:0.8rem 0 0" },
        "Widget Grist et page de démonstration. Dépôt public : aucune donnée personnelle.")));
}
// Onglet de navigation : rôle « tab », focus au clavier par flèches
// (gauche/droite, début/fin), activation par Entrée ou clic.
function onglet(hash, libelle, cle, nomIcone) {
  const b = h("button", {
    class: "onglet", role: "tab", id: "onglet-" + cle, "data-vue": cle, "data-hash": hash,
    "aria-selected": "false", tabindex: "-1",
    onclick: () => { location.hash = hash; },
  }, icone(nomIcone), libelle);
  b.addEventListener("keydown", (ev) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(ev.key)) return;
    ev.preventDefault();
    const onglets = [...document.querySelectorAll(".onglet")];
    let i = onglets.indexOf(b);
    if (ev.key === "Home") i = 0;
    else if (ev.key === "End") i = onglets.length - 1;
    else i = (i + (ev.key === "ArrowRight" ? 1 : onglets.length - 1)) % onglets.length;
    onglets[i].focus();
    location.hash = onglets[i].getAttribute("data-hash");
  });
  return b;
}

function rend() {
  const cont = document.getElementById("contenu");
  if (!cont) return;
  if (!store.initialise) {
    cont.replaceChildren(panelInitialisation());
    majOnglets("");
    const dock = document.getElementById("chat-dock");
    if (dock) dock.replaceChildren();
    return;
  }
  const hash = location.hash || "#/accueil";
  const parties = hash.replace(/^#\//, "").split("/");
  const route = parties[0];
  const param = parties[1];
  cont.replaceChildren();
  document.body.classList.remove("disc-ouverte", "disc-presente", "vue-document");
  majIdentite();
  ctx.params = { id: param ? Number(param) : null, second: parties[2] ? Number(parties[2]) : null };
  if (route === "affaire" && param) renderAffaire(cont, ctx);
  else if (route === "seance" && param) renderSeance(cont, ctx);
  else if (route === "vote" && param) renderVote(cont, ctx);
  else if (route === "document" && param) renderDocument(cont, ctx);
  else if (route === "nouvelle-affaire" && roleActif().ecriture) renderNouvelleAffaire(cont, ctx);
  else if (route === "seances") renderSeances(cont, ctx);
  else if (route === "archives") renderArchives(cont, ctx);
  else if (route === "corbeille") renderCorbeille(cont, ctx);
  else if (route === "textes") renderTextes(cont, ctx);
  else if (route === "parametres" && roleActif().parametres) renderParametres(cont, ctx);
  else if (route === "aide") renderAide(cont, ctx);
  else renderAccueil(cont, ctx);
  majOnglets(route === "affaire" || route === "document" || route === "nouvelle-affaire" || route === "vote" ? "accueil" : route || "accueil");
  const noms = { accueil: "Affaires", seances: "Séances", archives: "Archives", corbeille: "Corbeille", textes: "Textes", parametres: "Paramètres" };
  const libelleVue = route === "affaire" ? "Fiche de l'affaire"
    : route === "document" ? "Éditeur de document"
    : route === "nouvelle-affaire" ? "Nouvelle affaire"
    : route === "seance" ? "Détail de la séance"
    : route === "vote" && ctx.params.id ? "Délibéré de l'affaire"
    : noms[route] || "Affaires";
  annonce("Vue « " + libelleVue + " » affichée.");
  const pied = document.getElementById("pied");
  if (pied) pied.title = "Données du " + (store.chargeLe || new Date()).toLocaleTimeString("fr-FR");
  majFenetre(ctx);
}

// Identité du bandeau : nom du profil reconnu (« qui suis-je », lu du
// compte Grist dès que l'adresse correspond à une ligne du document) et
// libellé du rôle actif. Aucun sélecteur : le bandeau constate, il ne
// choisit plus.
function majIdentite() {
  const boite = document.getElementById("bandeau-identite");
  if (!boite) return;
  const role = roleActif();
  const moi = store.parId("Membres", moiId());
  const nom = moi ? ((moi.fields.Civilite || "") + " " + (moi.fields.Prenom || "") + " " + (moi.fields.NOM || "")).trim() : "";
  const email = identiteGrist();
  // Deux lignes (retenu le 24/12) : le nom, puis le rôle — et l'adresse
  // du compte — en dessous. La qualité se lit d'un coup d'œil, sans
  // attendre l'infobulle.
  const enfants = [
    h("span", { class: "identite-texte" },
      nom ? h("strong", {}, nom) : null,
      h("span", { class: "identite-role" }, role.libelle + (email ? " · " + email : ""))),
    // Chevron : l'identité est aussi le bouton des réglages personnels.
    h("span", { class: "bandeau-identite-chevron" }, icone("chevron", 12)),
  ];
  boite.replaceChildren(...enfants);
}

function majOnglets(cle) {
  const role = roleActif();
  for (const o of document.querySelectorAll(".onglet")) {
    const actif = o.dataset.vue === cle;
    o.classList.toggle("actif", actif);
    o.setAttribute("aria-selected", actif ? "true" : "false");
    o.tabIndex = actif ? 0 : -1;
  }
  const btnNouvelle = document.getElementById("btn-nouvelle-affaire");
  if (btnNouvelle) btnNouvelle.style.display = role.ecriture ? "" : "none";
  // Menu de l'identité : mêmes règles de visibilité que les onglets
  // d'avant — la Corbeille aux rôles qui écrivent, les Paramètres aux
  // rôles qui règlent.
  for (const b of document.querySelectorAll(".bandeau-pop-item[data-vue]")) {
    if (b.dataset.vue === "corbeille") b.style.display = role.ecriture ? "" : "none";
    if (b.dataset.vue === "parametres") b.style.display = role.parametres ? "" : "none";
  }
  // Pastille de l'onglet Affaires : le compte des affaires du périmètre
  // qui attendent au moins un geste (messages non lus, dépôts en ligne,
  // délais d'appel échus) — même file que la vue Accueil.
  const pastille = document.getElementById("notif-affaires");
  if (pastille) {
    const n = compteAffaires(store, affairesDuPerimetre(store, ctx.sectionsVisibles));
    pastille.textContent = n ? String(n) : "";
    if (n) pastille.removeAttribute("hidden");
    else pastille.setAttribute("hidden", "");
    pastille.title = n === 1 ? "1 affaire attend un geste" : n + " affaires attendent un geste";
  }
}

function panelInitialisation() {
  const boite = h("section", { class: "carte", style: "max-width:34rem;margin:2rem auto" },
    h("h1", {}, "Bienvenue"),
    h("p", { style: "margin:0.6rem 0" },
      "Ce document Grist n'est pas encore initialisé. L'initialisation crée les tables de l'outil ",
      "(affaires, actes, séances, catalogues, configuration procédurale) et les données de départ. ",
      "Elle est sans risque : relancer l'initialisation sur un document déjà amorcé ne recrée rien."),
    h("button", { class: "btn", id: "btn-init", onclick: async () => {
      const btn = document.getElementById("btn-init");
      btn.disabled = true;
      btn.textContent = "Initialisation en cours…";
      try {
        const { bootstrapDoc } = await import("../bootstrap.js");
        await bootstrapDoc(api);
        await ctx.recharge();
      } catch (e) {
        window.__sdErreurs.push(String(e));
        btn.disabled = false;
        btn.textContent = "Réessayer";
        boite.prepend(h("div", { class: "alerte" }, "Échec de l'initialisation : " + e));
      }
    } }, "Initialiser l'établissement"));
  // Mode autonome : les données d'exemple se rechargent d'un clic, sans
  // passer par l'initialisation à vide.
  if (new URLSearchParams(location.search).has("autonome")) {
    boite.append(h("button", {
      class: "btn btn-secondaire", id: "btn-exemples-autonome", style: "margin-top:0.6rem",
      onclick: async () => {
        const btn = document.getElementById("btn-exemples-autonome");
        btn.disabled = true;
        const { demo } = await import("./demo/fixture.js");
        const { sauveEtat } = await import("./autonome.js");
        api.donnees = demo();
        sauveEtat(api.donnees);
        await ctx.recharge();
      },
    }, icone("restaurer"), "Recharger les données d'exemple"));
  }
  return boite;
}

main().catch((e) => {
  window.__sdErreurs.push(String(e));
  document.getElementById("app").append(h("div", { class: "alerte" }, "Erreur au démarrage : " + e));
});
