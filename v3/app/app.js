// Application v3 : amorçage (widget Grist ou démo), bandeau, onglets,
// rôles, navigation par hash, rafraîchissement périodique.
//
// Aucun état métier ne vit ici : tout vient des tables Grist ; le widget
// est une vue (plan v3, section 3.4).

import { ApiGrist, ApiDemo } from "./api.js";
import { Store } from "./store.js";
import { h, annonce } from "./ui.js";
import { icone } from "./icons.js";
import {
  ROLES, roleCourant, setRole, roleActif, appliqueTheme, basculeTheme, themeCourant,
  sectionsChoisies, setSectionsChoisies, sectionsVisibles, moiId,
} from "./roles.js";
import { logoCeres } from "./logo.js";
import { renderAccueil } from "./views/accueil.js";
import { renderAffaire } from "./views/affaire.js";
import { renderNouvelleAffaire } from "./views/nouvelle-affaire.js";
import { renderSeances, renderSeance } from "./views/seance.js";
import { renderArchives } from "./views/archives.js";
import { renderCorbeille } from "./views/corbeille.js";
import { renderTextes } from "./views/textes.js";
import { renderParametres } from "./views/parametres.js";
import { renderDocument } from "./views/document.js";

const DEMO = new URLSearchParams(location.search).has("demo");
const POLL_MS = 20000;

let api, store, ctx;

// Le widget trace ses erreurs : la recette lit window.__sdErreurs.
window.__sdErreurs = [];
window.addEventListener("error", (e) => window.__sdErreurs.push(String(e.message)));

async function main() {
  appliqueTheme();
  const racine = document.getElementById("app");

  if (DEMO) {
    // Mode maquette : l'assistant IA répond sans réseau (voir ia.js),
    // pour montrer la conversation sans clé API.
    window.__SD_DEMO = true;
    const { demo } = await import("./demo/fixture.js");
    api = new ApiDemo(demo());
    // Poignée de recette, mode démo uniquement : la recette lit les
    // tables en mémoire (double écriture Pub_) sans toucher au code.
    window.__SD_API = api;
  } else {
    api = new ApiGrist();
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

  if (!DEMO) {
    setInterval(async () => {
      try { await store.charge(); rend(); } catch (e) { /* le prochain cycle réessaiera */ }
    }, POLL_MS);
  }
}

function construisCoquille(racine) {
  racine.replaceChildren();

  // ---- Outils du bandeau : rôle, périmètre, thème ----
  const selRole = h("select", { id: "sel-role", "aria-label": "Rôle", title: "Rôle" },
    ...Object.entries(ROLES).map(([k, r]) =>
      h("option", { value: k, selected: roleCourant() === k || null }, r.libelle)));
  selRole.addEventListener("change", () => { setRole(selRole.value); rend(); });

  const btnTheme = h("button", {
    class: "btn btn-secondaire btn-petit", id: "btn-theme", title: "Thème clair ou sombre",
    "aria-pressed": themeCourant() === "sombre" ? "true" : "false",
    onclick: () => { basculeTheme(); rend(); },
  }, icone(themeCourant() === "sombre" ? "soleil" : "lune"), themeCourant() === "sombre" ? "Clair" : "Sombre");

  const btnRafraichit = h("button", {
    class: "btn btn-secondaire btn-petit", id: "btn-rafraichit", title: "Recharger les données du document Grist",
    onclick: () => ctx.recharge(),
  }, icone("rafraichir"), "Rafraîchir");

  // Marque : l'outil porte toujours son identité propre (Cérès) ; le logo
  // de l'établissement reste réservé à l'entête des documents générés.
  // Le logo est inline (currentColor) pour suivre le thème sombre.
  const marque = h("div", { class: "bandeau-marque" },
    logoCeres(34),
    h("div", { class: "bandeau-titre" },
      h("span", { class: "bandeau-nom" }, "Cérès"),
      h("small", { class: "bandeau-sous" }, "Gestion des sections disciplinaires")));

  // Identité : qui suis-je (profil déclaré) et sous quel rôle — toujours
  // visible, même quand le sélecteur de rôle est masqué (mode widget).
  const identite = h("span", { class: "bandeau-identite", id: "bandeau-identite" });

  // Enregistrement d'une affaire : un geste depuis n'importe quelle vue,
  // réservé aux rôles qui écrivent (visibilité réglée dans majOnglets).
  const btnNouvelle = h("button", {
    class: "btn btn-petit", id: "btn-nouvelle-affaire",
    onclick: () => ctx.navigue("#/nouvelle-affaire"),
  }, icone("plus"), "Nouvelle affaire");

  racine.append(
    h("header", { class: "bandeau" },
      marque,
      h("nav", { class: "onglets", role: "tablist", "aria-label": "Navigation principale" },
        onglet("#/accueil", "Affaires", "accueil", "accueil"),
        onglet("#/seances", "Séances", "seances", "seances"),
        onglet("#/archives", "Archives", "archives", "archives"),
        onglet("#/corbeille", "Corbeille", "corbeille", "corbeille"),
        onglet("#/textes", "Textes", "textes", "textes"),
        onglet("#/parametres", "Paramètres", "parametres", "parametres")),
      btnNouvelle,
      h("div", { class: "bandeau-outils" }, identite, selRole, perimetre(), btnTheme, btnRafraichit)),
    h("main", { id: "contenu", class: "contenu" }),
    h("footer", { class: "pied" },
      h("span", {}, "Cérès — grist-sd-agri v3"),
      h("span", { id: "pied-charge" }, "")));
}

function perimetre() {
  if (roleActif().perimetre === "tout") return h("span");
  const details = h("details", { style: "position:relative" },
    h("summary", { class: "btn btn-secondaire btn-petit", style: "display:inline-flex;cursor:pointer;list-style:none" }, "Périmètre"));
  const boite = h("div", {
    style: "position:absolute;right:0;top:110%;background:var(--fond-carte);border:1px solid var(--bord);border-radius:var(--rayon);padding:0.6rem 0.9rem;min-width:16rem;z-index:30;box-shadow:var(--ombre)",
  });
  const choisies = sectionsChoisies() || [];
  for (const s of store.sections()) {
    const coche = h("input", { type: "checkbox", checked: choisies.length === 0 || choisies.includes(s.id) || null });
    coche.addEventListener("change", () => {
      const actives = [...boite.querySelectorAll("input:checked")].map((i) => Number(i.dataset.id));
      setSectionsChoisies(actives);
      rend();
    });
    coche.dataset.id = String(s.id);
    boite.append(h("label", { style: "display:flex;gap:0.5rem;align-items:center;margin:0.2rem 0" }, coche, s.fields.Structure || "Section"));
  }
  details.append(boite);
  return details;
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
  else if (route === "document" && param) renderDocument(cont, ctx);
  else if (route === "nouvelle-affaire" && roleActif().ecriture) renderNouvelleAffaire(cont, ctx);
  else if (route === "seances") renderSeances(cont, ctx);
  else if (route === "archives") renderArchives(cont, ctx);
  else if (route === "corbeille") renderCorbeille(cont, ctx);
  else if (route === "textes") renderTextes(cont, ctx);
  else if (route === "parametres" && roleActif().parametres) renderParametres(cont, ctx);
  else renderAccueil(cont, ctx);
  majOnglets(route === "affaire" || route === "document" || route === "nouvelle-affaire" ? "accueil" : route || "accueil");
  const noms = { accueil: "Affaires", seances: "Séances", archives: "Archives", corbeille: "Corbeille", textes: "Textes", parametres: "Paramètres" };
  const libelleVue = route === "affaire" ? "Fiche de l'affaire"
    : route === "document" ? "Éditeur de document"
    : route === "nouvelle-affaire" ? "Nouvelle affaire"
    : route === "seance" ? "Détail de la séance"
    : noms[route] || "Affaires";
  annonce("Vue « " + libelleVue + " » affichée.");
  const pied = document.getElementById("pied-charge");
  if (pied) pied.textContent = "données du " + (store.chargeLe || new Date()).toLocaleTimeString("fr-FR");
}

// Identité du bandeau : nom du profil déclaré (« qui suis-je ») et rôle
// actif. Rester visible même sans sélecteur de rôle (mode widget).
function majIdentite() {
  const boite = document.getElementById("bandeau-identite");
  if (!boite) return;
  const role = roleActif();
  const moi = store.parId("Membres", moiId());
  const nom = moi ? ((moi.fields.Civilite || "") + " " + (moi.fields.Prenom || "") + " " + (moi.fields.NOM || "")).trim() : "";
  // replaceChildren ne filtre pas les nuls : sans profil declare, le
  // bandeau afficherait le mot null avant le role.
  const enfants = [];
  if (nom) enfants.push(h("strong", {}, nom));
  enfants.push(h("span", { class: "muted" }, (nom ? " · " : "") + role.libelle));
  boite.replaceChildren(...enfants);
}

function majOnglets(cle) {
  const corbeilleAutorisee = roleActif().ecriture;
  for (const o of document.querySelectorAll(".onglet")) {
    const actif = o.dataset.vue === cle;
    o.classList.toggle("actif", actif);
    o.setAttribute("aria-selected", actif ? "true" : "false");
    o.tabIndex = actif ? 0 : -1;
    if (o.dataset.vue === "corbeille") o.style.display = corbeilleAutorisee ? "" : "none";
    if (o.dataset.vue === "parametres") o.style.display = roleActif().parametres ? "" : "none";
  }
  const btnNouvelle = document.getElementById("btn-nouvelle-affaire");
  if (btnNouvelle) btnNouvelle.style.display = roleActif().ecriture ? "" : "none";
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
  return boite;
}

main().catch((e) => {
  window.__sdErreurs.push(String(e));
  document.getElementById("app").append(h("div", { class: "alerte" }, "Erreur au démarrage : " + e));
});
