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
  ROLES, roleCourant, setRole, roleActif, appliqueTheme, basculeTheme, themeCourant,
  sectionsChoisies, setSectionsChoisies, sectionsVisibles,
} from "./roles.js";
import { renderAccueil } from "./views/accueil.js";
import { renderAffaire } from "./views/affaire.js";
import { renderSeances, renderSeance } from "./views/seance.js";
import { renderArchives } from "./views/archives.js";
import { renderCorbeille } from "./views/corbeille.js";
import { renderTextes } from "./views/textes.js";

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
    const { demo } = await import("./demo/fixture.js");
    api = new ApiDemo(demo());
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
  const etab = store.etablissement();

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
    class: "btn btn-secondaire btn-petit", id: "btn-rafraichit", title: "Rafraîchir les données",
    onclick: () => ctx.recharge(),
  }, icone("rafraichir"), "Rafraîchir");

  racine.append(
    h("header", { class: "bandeau" },
      h("div", { class: "bandeau-marque" },
        h("img", { src: "../../../assets/bloc-marque.svg", alt: "Bloc marque Marianne", height: "40" }),
        h("div", { class: "bandeau-titre" },
          (etab && etab.fields.Denomination) || "Sections disciplinaires",
          h("small", {}, "Enseignement supérieur agricole public" + (DEMO ? " — démonstration" : "")))),
      h("div", { class: "bandeau-outils" }, selRole, perimetre(), btnTheme, btnRafraichit)),
    h("nav", { class: "onglets", role: "tablist", "aria-label": "Navigation principale" },
      onglet("#/accueil", "Affaires", "accueil", "accueil"),
      onglet("#/seances", "Séances", "seances", "seances"),
      onglet("#/archives", "Archives", "archives", "archives"),
      onglet("#/corbeille", "Corbeille", "corbeille", "corbeille"),
      onglet("#/textes", "Textes", "textes", "textes")),
    h("main", { id: "contenu", class: "contenu" }),
    h("footer", { class: "pied" },
      h("span", {}, "grist-sd-agri v3"),
      h("button", { class: "pied-lien", id: "btn-apropos", onclick: ouvrirApropos }, "À propos de la v3"),
      h("span", { id: "pied-charge" }, "")));
}

// Modale « À propos » : rend visibles les livrables du cahier des charges v3.
function ouvrirApropos() {
  const points = [
    "Accessibilité RGAA / WCAG 2.1 AA : onglets sémantiques, navigation clavier, annonces aria-live, contrastes calculés en clair comme en sombre.",
    "Icônes SVG intégrées et double thème clair / sombre.",
    "Pièces du dossier : nom et taille du fichier affichés, dépôt par glisser-déposer, limite de taille (GRIST_MAX_UPLOAD_ATTACHMENT_MB).",
    "Génération de documents : éditeur du corps avant figage, acte appelant, trames filtrées par voie et par public.",
    "Chronologie des actes, messagerie interne du dossier, corbeille avec restauration.",
    "Textes applicables embarqués, avec recherche et sommaire.",
    "Qualité : auto-audit v3/audit.js (7 contrôles) + action GitHub qa.yml à chaque push + recettes automatisées du widget (124 contrôles en démo).",
  ];
  modal("À propos de grist-sd-agri v3",
    h("div", {},
      h("ul", { style: "margin:0;padding-left:1.1rem;display:grid;gap:0.4rem;font-size:var(--t-sm)" },
        ...points.map((p) => h("li", {}, p))),
      h("p", { class: "muted", style: "font-size:var(--t-sm);margin:0.8rem 0 0" },
        "Widget Grist et page de démonstration hors ligne. Dépôt public : aucune donnée personnelle, aucun document de développement versionné.")));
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
  const [route, param] = hash.replace(/^#\//, "").split("/");
  cont.replaceChildren();
  ctx.params = { id: param ? Number(param) : null };
  if (route === "affaire" && param) renderAffaire(cont, ctx);
  else if (route === "seance" && param) renderSeance(cont, ctx);
  else if (route === "seances") renderSeances(cont, ctx);
  else if (route === "archives") renderArchives(cont, ctx);
  else if (route === "corbeille") renderCorbeille(cont, ctx);
  else if (route === "textes") renderTextes(cont, ctx);
  else renderAccueil(cont, ctx);
  majOnglets(route === "affaire" ? "accueil" : route || "accueil");
  const noms = { accueil: "Affaires", seances: "Séances", archives: "Archives", corbeille: "Corbeille", textes: "Textes" };
  const libelleVue = route === "affaire" ? "Fiche de l'affaire"
    : route === "seance" ? "Détail de la séance"
    : noms[route] || "Affaires";
  annonce("Vue « " + libelleVue + " » affichée.");
  const pied = document.getElementById("pied-charge");
  if (pied) pied.textContent = "données du " + (store.chargeLe || new Date()).toLocaleTimeString("fr-FR");
}

function majOnglets(cle) {
  const corbeilleAutorisee = roleActif().ecriture;
  for (const o of document.querySelectorAll(".onglet")) {
    const actif = o.dataset.vue === cle;
    o.classList.toggle("actif", actif);
    o.setAttribute("aria-selected", actif ? "true" : "false");
    o.tabIndex = actif ? 0 : -1;
    if (o.dataset.vue === "corbeille") o.style.display = corbeilleAutorisee ? "" : "none";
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
  return boite;
}

main().catch((e) => {
  window.__sdErreurs.push(String(e));
  document.getElementById("app").append(h("div", { class: "alerte" }, "Erreur au démarrage : " + e));
});
