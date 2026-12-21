// Écran archives v3 : les affaires closes (fin du délai d'appel ou
// clôture), consultables par année — l'archivage est automatique.

import { h, badgeEtat, fmtDate } from "../ui.js";
import { boutonExportListe } from "../exports.js";

export function renderArchives(cont, ctx) {
  const { store } = ctx;
  const archivees = store
    .affaires()
    .filter((a) => a.fields.Archivee && ctx.sectionsVisibles.some((s) => s.id === a.fields.Section));
  cont.append(h("div", { class: "page-head" },
    h("div", {},
      h("h1", {}, "Archives"),
      h("p", { class: "muted" },
        "Une affaire bascule ici d'elle-même à la fin du délai d'appel, ou à l'enregistrement de l'acte de clôture.")),
    h("div", { class: "page-head-actions" },
      archivees.length ? boutonExportListe({
        id: "btn-export-archives",
        titre: "Archives",
        sousTitre: "Affaires archivées du périmètre",
        nomFichier: "archives",
        donnees: () => ({
          colonnes: ["Année", "Affaire", "Poursuivi", "État", "Enregistrée le", "Notifiée le"],
          lignes: archivees.map((a) => [
            String(a.fields.Annee || (a.fields.Date_enregistrement || "").slice(0, 4) || ""),
            a.fields.Numero || "",
            store.nomPersonne(a.fields.Poursuivi),
            a.fields.Etat || "",
            fmtDate(a.fields.Date_enregistrement),
            fmtDate(derniereNotification(store, a.id)),
          ]),
        }),
      }) : null)));
  if (!archivees.length) {
    cont.append(h("p", { class: "vide" }, "Aucune affaire archivée."));
    return;
  }
  const parAnnee = new Map();
  for (const a of archivees) {
    const annee = String(a.fields.Annee || (a.fields.Date_enregistrement || "").slice(0, 4) || "—");
    if (!parAnnee.has(annee)) parAnnee.set(annee, []);
    parAnnee.get(annee).push(a);
  }
  for (const [annee, liste] of [...parAnnee].sort((x, y) => y[0].localeCompare(x[0]))) {
    cont.append(h("section", { class: "carte", style: "margin-bottom:1rem" },
      h("h2", { style: "margin-bottom:0.5rem" }, "Année " + annee),
      h("table", { class: "tableau" },
        h("thead", {}, h("tr", {},
          h("th", {}, "Affaire"), h("th", {}, "Poursuivi"), h("th", {}, "État"),
          h("th", {}, "Enregistrée"), h("th", {}, "Notifiée"))),
        h("tbody", {}, ...liste.map((a) => h("tr", {
          style: "cursor:pointer", onclick: () => ctx.navigue("#/affaire/" + a.id),
          tabindex: "0", role: "link", "aria-label": "Ouvrir l'affaire archivée " + (a.fields.Numero || ""),
          onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ctx.navigue("#/affaire/" + a.id); } },
        },
          h("td", { style: "font-weight:700" }, a.fields.Numero || "—"),
          h("td", {}, store.nomPersonne(a.fields.Poursuivi)),
          h("td", {}, badgeEtat(a.fields.Etat)),
          h("td", { class: "mono" }, fmtDate(a.fields.Date_enregistrement)),
          h("td", { class: "mono" }, fmtDate(derniereNotification(store, a.id)))))))));
  }
}

function derniereNotification(store, affaireId) {
  const decs = store.decisions(affaireId);
  const dates = decs.map((d) => d.fields.Date_notification).filter(Boolean).sort();
  return dates.length ? dates[dates.length - 1] : null;
}
