// Écran d'affaires v3 : la file des affaires actives, section par
// section (densité de colonnes au choix), ou le tableau de bord de
// l'activité (indicateurs, séances à venir, échéances approchant).
// Dans les deux lectures : filtres d'état, recherche et INE visible.

import { h, badgeEtat, badgeEcheance, fmtDate, joursRestes } from "../ui.js";
import { icone } from "../icons.js";
import { modeAccueil, setModeAccueil, colonnesAccueil, setColonnesAccueil } from "../roles.js";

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

  const bascule = h("div", { class: "segmente", role: "group", "aria-label": "Lecture des affaires" },
    h("button", {
      class: "btn btn-petit " + (modeAccueil() === "file" ? "actif" : "btn-secondaire"),
      onclick: () => { setModeAccueil("file"); ctx.rend(); },
    }, "File d'affaires"),
    h("button", {
      class: "btn btn-petit " + (modeAccueil() === "tableau" ? "actif" : "btn-secondaire"),
      onclick: () => { setModeAccueil("tableau"); ctx.rend(); },
    }, "Tableau de bord"));

  const actions = h("div", { class: "page-head-actions" }, bascule);
  if (modeAccueil() === "file") {
    actions.append(h("div", {
      class: "segmente", role: "group", "aria-label": "Colonnes",
      title: "Densité d'affichage des sections",
    }, ...[1, 2, 3].map((n) => h("button", {
      class: "btn btn-petit " + (colonnesAccueil() === n ? "actif" : "btn-secondaire"),
      "aria-label": n + " colonne" + (n > 1 ? "s" : ""),
      onclick: () => { setColonnesAccueil(n); ctx.rend(); },
    }, String(n)))));
  }

  cont.append(h("div", { class: "page-head" },
    h("div", {},
      h("h1", {}, "Affaires"),
      h("p", { class: "muted" }, "Sections disciplinaires du périmètre" + (modeAccueil() === "tableau" ? " : où en est-on, d'un coup d'œil." : ", triées par prochaine échéance."))),
    actions));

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

  function dessine() {
    if (modeAccueil() === "tableau") dessineTableau(zone, ctx);
    else dessineFile(zone, ctx);
  }
  dessine();
}

/* ---- File d'affaires, section par section ---- */

function actives(store, sectionId) {
  return store
    .affaires()
    .filter((a) => a.fields.Section === sectionId && !a.fields.Archivee)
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
  const boite = h("div", { class: "sections-colonnes colonnes-" + colonnesAccueil() });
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

/* ---- Tableau de bord : indicateurs, séances, échéances, table mixte ---- */

function dessineTableau(zone, ctx) {
  const { store } = ctx;
  const sections = ctx.sectionsVisibles;
  const ids = sections.map((s) => s.id);
  const toutes = store.affaires().filter((a) => ids.includes(a.fields.Section) && !a.fields.Archivee);
  const visible = toutes.filter((a) => passe(a, store));

  const aInstruire = toutes.filter((a) => familleFiltre(a) === "instruire");
  const enExamen = toutes.filter((a) => familleFiltre(a) === "examen");
  const aNotifier = toutes.filter((a) => familleFiltre(a) === "notifier");
  const aEcheance = toutes.filter((a) => {
    const j = joursRestes(a.fields.Prochaine_echeance);
    return j !== null && j >= 0 && j <= 15;
  });

  const aujourdhui = new Date();
  aujourdhui.setHours(0, 0, 0, 0);
  const seances = store.seances()
    .filter((s) => ids.includes(s.fields.Section) && s.fields.Date && new Date(s.fields.Date) >= aujourdhui)
    .sort((a, b) => String(a.fields.Date).localeCompare(String(b.fields.Date)))
    .slice(0, 4);

  const echeances = toutes
    .filter((a) => {
      const j = joursRestes(a.fields.Prochaine_echeance);
      return j !== null && j >= 0 && j <= 30;
    })
    .sort((a, b) => String(a.fields.Prochaine_echeance).localeCompare(String(b.fields.Prochaine_echeance)))
    .slice(0, 6);

  zone.replaceChildren(
    h("div", { class: "compteurs tdb-indicateurs" },
      compteur(toutes.length, "affaires suivies"),
      compteur(aInstruire.length, "à instruire"),
      compteur(enExamen.length, "en examen"),
      compteur(aNotifier.length, "à notifier"),
      compteur(aEcheance.length, "échéance ≤ 15 jours")),

    h("div", { class: "tdb-deux-colonnes" },
      h("section", { class: "carte" },
        h("h2", { class: "carte-titre" }, "Prochaines séances"),
        seances.length
          ? h("ul", { class: "tdb-liste" }, ...seances.map((s) => {
            const n = (Array.isArray(s.fields.Affaires) ? s.fields.Affaires : []).filter((v) => typeof v === "number").length;
            return h("li", {
              class: "tdb-item carte-cliquable", tabindex: "0", role: "link",
              onclick: () => ctx.navigue("#/seance/" + s.id),
              onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ctx.navigue("#/seance/" + s.id); } },
              "aria-label": "Ouvrir la séance du " + fmtDate(s.fields.Date),
            },
              h("span", { class: "mono tdb-date" }, fmtDate(s.fields.Date)),
              h("span", {}, s.fields.Type || "Séance"),
              h("span", { class: "muted petit" }, store.structureSection(s.fields.Section)),
              h("span", { class: "badge badge-neutre mono" }, n + " affaire" + (n > 1 ? "s" : "")));
          }))
          : h("p", { class: "vide" }, "Aucune séance à venir.")),
      h("section", { class: "carte" },
        h("h2", { class: "carte-titre" }, "Échéances approchant"),
        echeances.length
          ? h("ul", { class: "tdb-liste" }, ...echeances.map((a) => {
            return h("li", {
              class: "tdb-item carte-cliquable", tabindex: "0", role: "link",
              onclick: () => ctx.navigue("#/affaire/" + a.id),
              onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ctx.navigue("#/affaire/" + a.id); } },
              "aria-label": "Ouvrir l'affaire " + (a.fields.Numero || ""),
            },
              h("span", { class: "mono tdb-date" }, a.fields.Numero || "—"),
              h("span", {}, ctx.store.nomPersonne(a.fields.Poursuivi)),
              badgeEcheance(a.fields.Prochaine_echeance));
          }))
          : h("p", { class: "vide" }, "Aucune échéance dans les 30 jours."))),

    h("section", { class: "carte" },
      h("h2", { class: "carte-titre" }, "Affaires du périmètre"),
      visible.length
        ? h("div", { style: "overflow-x:auto" },
            h("table", { class: "tableau" },
              h("thead", {}, h("tr", {},
                h("th", {}, "Affaire"), h("th", {}, "Poursuivi"), h("th", {}, "Section"),
                h("th", {}, "État"), h("th", {}, "Prochaine action"), h("th", {}, "Échéance"))),
              h("tbody", {}, ...visible
                .sort((a, b) => String(a.fields.Prochaine_echeance || "9999").localeCompare(String(b.fields.Prochaine_echeance || "9999")))
                .map((a) => rangeeTableau(a, ctx)))))
        : h("p", { class: "vide" }, "Aucune affaire ne correspond au filtre.")));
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

function rangeeTableau(a, ctx) {
  const f = a.fields;
  const p = f.Poursuivi ? ctx.store.personne(f.Poursuivi) : null;
  return h("tr", {
    style: "cursor:pointer", onclick: () => ouvre(a, ctx),
    tabindex: "0", role: "link", "aria-label": "Ouvrir l'affaire " + (f.Numero || ""),
    onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ouvre(a, ctx); } },
  },
    h("td", { style: "font-weight:700" }, f.Numero || "—"),
    h("td", {},
      ctx.store.nomPersonne(f.Poursuivi),
      p && p.fields.INE ? h("div", { class: "petit muted" }, "INE " + p.fields.INE) : null),
    h("td", {}, ctx.store.structureSection(f.Section)),
    h("td", {}, badgeEtat(f.Etat)),
    h("td", {}, h("span", { class: "petit" }, f.Prochaine_action || "—")),
    h("td", {}, badgeEcheance(f.Prochaine_echeance)));
}
