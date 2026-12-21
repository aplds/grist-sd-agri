// Écran d'affaires v3 : la file des affaires actives, section par
// section, triée par prochaine échéance. Présentation unique — pas de
// modes ni de densité réglable : filtres d'état, recherche, INE visible,
// et les sections s'étalent sur la largeur disponible.

import { h, badgeEtat, badgeEcheance, joursRestes } from "../ui.js";
import { roleActif, moiSecretaire } from "../roles.js";

const ETATS_EXAMEN = ["Examen", "Audience", "Délibéré"];
const ETATS_NOTIFIER = ["Décision rendue", "Homologation"];
const ETATS_NOTIFIEES = ["Notifiée", "Appel"];

// Filtres d'état : la sélection survit aux re-rendus de la liste (elle
// vit dans le module), et repart de « Toutes » à chaque entrée dans la vue.
let filtreEtat = "tous";
let recherche = "";

function familleFiltre(a) {
  const e = a.fields.Etat || "";
  if (ETATS_EXAMEN.includes(e)) return "examen";
  if (ETATS_NOTIFIER.includes(e)) return "notifier";
  if (ETATS_NOTIFIEES.includes(e)) return "notifiees";
  return "instruire";
}

function passe(a, store) {
  if (filtreEtat !== "tous" && familleFiltre(a) !== filtreEtat) return false;
  if (recherche) {
    const q = recherche.toLowerCase();
    const p = a.fields.Poursuivi ? store.personne(a.fields.Poursuivi) : null;
    const cible = [
      a.fields.Numero || "",
      p ? (p.fields.Prenom || "") + " " + (p.fields.NOM || "") : "",
      p ? String(p.fields.INE || "") : "",
    ].join(" ").toLowerCase();
    if (!cible.includes(q)) return false;
  }
  return true;
}

export function renderAccueil(cont, ctx) {
  const { store } = ctx;
  const sections = ctx.sectionsVisibles;
  if (!sections.length) {
    cont.append(h("p", { class: "vide" }, "Aucune section dans le périmètre de ce rôle."));
    return;
  }
  filtreEtat = "tous";
  recherche = "";

  cont.append(h("div", { class: "page-head" },
    h("div", {},
      h("h1", {}, "Affaires"),
      h("p", { class: "muted" }, "Sections disciplinaires du périmètre, triées par prochaine échéance."))));

  // Barre de filtres : chips d'état + recherche (numéro, nom, INE).
  const champ = h("input", {
    type: "search", id: "affaires-recherche",
    placeholder: "Rechercher : numéro, nom, INE…",
    "aria-label": "Rechercher une affaire",
  });
  champ.addEventListener("input", () => { recherche = champ.value.trim(); dessine(); });

  const chips = h("div", { class: "chips", role: "group", "aria-label": "Filtrer par état" },
    ...[{ id: "tous", libelle: "Toutes" },
      { id: "instruire", libelle: "À instruire" },
      { id: "examen", libelle: "En examen" },
      { id: "notifier", libelle: "À notifier" },
      { id: "notifiees", libelle: "Notifiées" }].map((f) => {
      const b = h("button", {
        class: "chip" + (filtreEtat === f.id ? " actif" : ""),
        "aria-pressed": filtreEtat === f.id ? "true" : "false",
        onclick: () => {
          filtreEtat = f.id;
          for (const c of chips.children) c.classList.remove("actif");
          b.classList.add("actif");
          dessine();
        },
      }, f.libelle);
      return b;
    }));

  cont.append(h("div", { class: "barre-filtres" }, chips, champ));

  const zone = h("div", { id: "zone-affaires" });
  cont.append(zone);

  function dessine() { dessineFile(zone, ctx); }
  dessine();
}

/* ---- File d'affaires, section par section ---- */

// Attribution : un secrétaire déclaré titulaire d'affaires (Paramètres,
// Attribution des affaires) ne voit dans la file que les siennes. Les
// autres rôles, et les secrétaires sans attribution, voient tout leur
// périmètre.
function mesAttribuees(store) {
  if (!roleActif().ecriture || !moiSecretaire()) return null;
  const lignes = store.table("Attributions").filter((t) => t.fields.Secretaire === moiSecretaire());
  return lignes.length ? new Set(lignes.map((t) => t.fields.Affaire)) : null;
}

function actives(store, sectionId) {
  const attribuees = mesAttribuees(store);
  return store
    .affaires()
    .filter((a) => a.fields.Section === sectionId && !a.fields.Archivee && (!attribuees || attribuees.has(a.id)))
    .sort((a, b) => {
      const ea = a.fields.Prochaine_echeance || "9999";
      const eb = b.fields.Prochaine_echeance || "9999";
      return ea.localeCompare(eb) || String(a.fields.Numero || "").localeCompare(String(b.fields.Numero || ""));
    });
}

function dessineFile(zone, ctx) {
  const { store } = ctx;
  const sections = ctx.sectionsVisibles;
  zone.replaceChildren();
  const attribuees = mesAttribuees(store);
  if (attribuees) {
    const nom = store.champ("Secretaires", moiSecretaire(), "NOM");
    zone.append(h("p", { class: "muted petit", id: "note-attribution" },
      "File limitée à vos affaires attribuées (" + attribuees.size + (nom ? " — " + nom : "") + "). " +
      "La répartition se règle dans Paramètres, Attribution des affaires."));
  }
  const boite = h("div", { class: "sections-colonnes" });
  for (const s of sections) boite.append(blocSection(store, s, ctx));
  zone.append(boite);
}

function blocSection(store, section, ctx) {
  const liste = actives(store, section.id).filter((a) => passe(a, store));
  const toutes = actives(store, section.id);
  const aEcheance = toutes.filter((a) => {
    const j = joursRestes(a.fields.Prochaine_echeance);
    return j !== null && j >= 0 && j <= 15;
  }).length;
  const enExamen = toutes.filter((a) => ETATS_EXAMEN.includes(a.fields.Etat)).length;
  const aNotifier = toutes.filter((a) => ETATS_NOTIFIER.includes(a.fields.Etat)).length;

  const corps = h("div", {},
    h("div", { class: "compteurs", style: "margin-bottom:0.8rem" },
      compteur(toutes.length, "affaires actives"),
      compteur(enExamen, "en examen"),
      compteur(aNotifier, "à notifier"),
      compteur(aEcheance, "échéance ≤ 15 jours")));

  if (!toutes.length) {
    corps.append(h("p", { class: "vide" }, "Aucune affaire active : la section est à jour."));
    return carte(section, corps);
  }
  if (!liste.length) {
    corps.append(h("p", { class: "vide" }, "Aucune affaire ne correspond au filtre."));
    return carte(section, corps);
  }
  corps.append(h("div", { class: "file" }, ...liste.map((a) => rangeeFile(a, ctx))));
  return carte(section, corps);
}

function carte(section, corps) {
  return h("section", { class: "carte carte-section" },
    h("h2", { class: "carte-titre" }, section.fields.Structure || "Section"),
    corps);
}

function compteur(n, libelle) {
  return h("div", { class: "compteur" },
    h("div", { class: "compteur-nombre mono" }, String(n)),
    h("div", { class: "compteur-libelle" }, libelle));
}

function ouvre(a, ctx) { ctx.navigue("#/affaire/" + a.id); }

function rangeeFile(a, ctx) {
  const f = a.fields;
  const p = f.Poursuivi ? ctx.store.personne(f.Poursuivi) : null;
  return h("div", {
    class: "file-rangee carte-cliquable",
    onclick: () => ouvre(a, ctx), role: "link", tabindex: "0",
    "aria-label": "Ouvrir l'affaire " + (f.Numero || ""),
    onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ouvre(a, ctx); } },
  },
    h("div", { class: "file-principal" },
      h("div", { class: "file-titre" },
        (f.Numero || "sans numéro") + " — " + ctx.store.nomPersonne(f.Poursuivi)),
      h("div", { class: "file-sous" },
        (p && p.fields.INE ? "INE " + p.fields.INE + " · " : "")
        + (f.Prochaine_action && f.Prochaine_action !== "—" ? f.Prochaine_action : "voie parcourue"))),
    badgeEtat(f.Etat),
    badgeEcheance(f.Prochaine_echeance));
}
