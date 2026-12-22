// Écran d'accueil v3 : la file des affaires actives, section par
// section, triée par prochaine échéance — plus le tableau de bord
// (les deux lectures).

import { h, badgeEtat, badgeEcheance, fmtDate } from "../ui.js";
import { modeAccueil, setModeAccueil } from "../roles.js";

export function renderAccueil(cont, ctx) {
  const { store } = ctx;
  const sections = ctx.sectionsVisibles;
  if (!sections.length) {
    cont.append(h("p", { class: "vide" }, "Aucune section dans le périmètre de ce rôle."));
    return;
  }
  const bascule = h("div", { class: "segmente" },
    h("button", {
      class: "btn btn-petit " + (modeAccueil() === "file" ? "actif" : "btn-secondaire"),
      onclick: () => { setModeAccueil("file"); ctx.rend(); },
    }, "File d'affaires"),
    h("button", {
      class: "btn btn-petit " + (modeAccueil() === "tableau" ? "actif" : "btn-secondaire"),
      onclick: () => { setModeAccueil("tableau"); ctx.rend(); },
    }, "Tableau de bord"));
  cont.append(h("div", { class: "page-head" },
    h("div", {},
      h("h1", {}, "Affaires"),
      h("p", { class: "muted" }, "Sections disciplinaires du périmètre, triées par prochaine échéance.")),
    h("div", { class: "page-head-actions" }, bascule)));
  for (const s of sections) cont.append(blocSection(store, s, ctx));
}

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

function blocSection(store, section, ctx) {
  const liste = actives(store, section.id);
  const aEcheance = liste.filter((a) => {
    const e = a.fields.Prochaine_echeance;
    return e && new Date(e) - new Date() < 15 * 86400000 && new Date(e) - new Date() > -86400000 * 0;
  }).length;
  const enExamen = liste.filter((a) => ["Examen", "Audience", "Délibéré"].includes(a.fields.Etat)).length;
  const aNotifier = liste.filter((a) => ["Décision rendue", "Homologation"].includes(a.fields.Etat)).length;

  const corps = h("div", {},
    h("div", { class: "compteurs", style: "margin-bottom:0.8rem" },
      compteur(liste.length, "affaires actives", "etat-bleu"),
      compteur(enExamen, "en examen", "etat-orange"),
      compteur(aNotifier, "à notifier", "etat-vert"),
      compteur(aEcheance, "échéance ≤ 15 jours", "etat-rouge")));

  if (!liste.length) {
    corps.append(h("p", { class: "vide" }, "Aucune affaire active : la section est à jour."));
    return carte(section, corps);
  }

  if (modeAccueil() === "tableau") {
    corps.append(h("div", { style: "overflow-x:auto" },
      h("table", { class: "tableau" },
        h("thead", {}, h("tr", {},
          h("th", {}, "Affaire"), h("th", {}, "Poursuivi"), h("th", {}, "État"),
          h("th", {}, "Prochaine action"), h("th", {}, "Échéance"))),
        h("tbody", {}, ...liste.map((a) => rangeeTableau(a, ctx))))));
  } else {
    corps.append(h("div", { class: "file" }, ...liste.map((a) => rangeeFile(a, ctx))));
  }
  return carte(section, corps);
}

function carte(section, corps) {
  return h("section", { class: "carte carte-section" },
    h("h2", { class: "carte-titre" }, section.fields.Structure || "Section"),
    corps);
}

function compteur(n, libelle, etat) {
  return h("div", { class: "compteur" + (etat ? " " + etat : "") },
    h("div", { class: "compteur-nombre mono" }, String(n)),
    h("div", { class: "compteur-libelle" }, libelle));
}

function ouvre(a, ctx) { ctx.navigue("#/affaire/" + a.id); }

function rangeeFile(a, ctx) {
  const f = a.fields;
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
        (f.Prochaine_action && f.Prochaine_action !== "—" ? f.Prochaine_action : "voie parcourue"))),
    badgeEtat(f.Etat),
    badgeEcheance(f.Prochaine_echeance));
}

function rangeeTableau(a, ctx) {
  const f = a.fields;
  return h("tr", {
    style: "cursor:pointer", onclick: () => ouvre(a, ctx),
    tabindex: "0", role: "link", "aria-label": "Ouvrir l'affaire " + (f.Numero || ""),
    onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ouvre(a, ctx); } },
  },
    h("td", { style: "font-weight:700" }, f.Numero || "—"),
    h("td", {}, ctx.store.nomPersonne(f.Poursuivi)),
    h("td", {}, badgeEtat(f.Etat)),
    h("td", {}, h("span", { class: "petit" }, f.Prochaine_action || "—")),
    h("td", {}, badgeEcheance(f.Prochaine_echeance)));
}
