// Fiche affaire v3 : chronologie des actes, prochaine action, documents
// attendus, décisions et pièces — selon le rôle (l'agent ne voit que
// l'état ; le président ne voit que les documents finalisés).

import { h, badgeEtat, badgeEcheance, fmtDate, modal, alerte } from "../ui.js";
import { roleActif } from "../roles.js";
import { TYPES_ACTE } from "../../schema.js";

export function renderAffaire(cont, ctx) {
  const { store } = ctx;
  const affaire = store.affaire(ctx.params.id);
  if (!affaire) {
    cont.append(h("p", { class: "vide" }, "Affaire introuvable."));
    return;
  }
  const f = affaire.fields;
  const role = roleActif();

  cont.append(entete(affaire, ctx));

  const grille = h("div", { style: "display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:1rem" });
  const colonneGauche = h("div", {});
  const colonneDroite = h("div", {});

  colonneGauche.append(h("h3", { style: "margin-bottom:0.5rem" }, "Chronologie des actes"));
  const actes = store.actes(affaire.id);
  if (!actes.length) colonneGauche.append(h("p", { class: "vide" }, "Aucun acte enregistré."));
  else colonneGauche.append(h("ul", { class: "chrono" }, ...actes.map((a) => rangeeActe(a, ctx))));

  if (role.documents === true) {
    colonneGauche.append(h("h3", { style: "margin:1rem 0 0.5rem" }, "Décisions"));
    const decs = store.decisions(affaire.id);
    if (!decs.length) colonneGauche.append(h("p", { class: "vide" }, "Aucune décision rendue."));
    else colonneGauche.append(h("table", { class: "tableau" },
      h("thead", {}, h("tr", {}, h("th", {}, "Nature"), h("th", {}, "Sanction ou issue"), h("th", {}, "Notifiée le"), h("th", {}, "Fin du délai d'appel"))),
      h("tbody", {}, ...decs.map((d) => h("tr", {},
        h("td", {}, d.fields.Nature || "—"),
        h("td", {}, d.fields.Sanction ? store.libelleCatalogue(d.fields.Sanction) : (d.fields.Autre_issue || "—")),
        h("td", {}, fmtDate(d.fields.Date_notification)),
        h("td", {}, fmtDate(d.fields.Fin_delai_appel)))))));
  }

  if (role.documents === true) {
    colonneDroite.append(h("h3", { style: "margin-bottom:0.5rem" }, "Pièces du dossier"));
    const pieces = store.pieces(affaire.id);
    if (!pieces.length) colonneDroite.append(h("p", { class: "vide" }, "Aucune pièce."));
    else colonneDroite.append(h("table", { class: "tableau" },
      h("thead", {}, h("tr", {}, h("th", {}, "N°"), h("th", {}, "Désignation"))),
      h("tbody", {}, ...pieces.map((p) => h("tr", {},
        h("td", { class: "mono" }, String(p.fields.Numero_bordereau || "—")),
        h("td", {}, p.fields.Designation || "—"))))));
  }

  if (role.documents) {
    colonneDroite.append(h("h3", { style: "margin:1rem 0 0.5rem" }, "Documents générés"));
    const docs = store.documents(affaire.id).filter((d) =>
      role.documents === "finalises" ? d.fields.Statut === "Signé" : true);
    if (!docs.length) colonneDroite.append(h("p", { class: "vide" }, "Aucun document" + (role.documents === "finalises" ? " signé" : "") + "."));
    else colonneDroite.append(h("table", { class: "tableau" },
      h("thead", {}, h("tr", {}, h("th", {}, "Trame"), h("th", {}, "Statut"), h("th", {}, "Date"))),
      h("tbody", {}, ...docs.map((d) => h("tr", {},
        h("td", {}, d.fields.Trame ? store.champ("Trames", d.fields.Trame, "Nom") || "—" : "—"),
        h("td", {}, d.fields.Statut || "—"),
        h("td", {}, fmtDate(d.fields.Date)))))));
  }

  grille.append(colonneGauche, colonneDroite);
  cont.append(grille);

  if (role.ecriture) {
    cont.append(h("div", { style: "margin-top:1rem" },
      h("button", { class: "btn", onclick: () => formeActe(affaire, ctx) }, "Enregistrer un acte")));
  }
}

function entete(affaire, ctx) {
  const f = affaire.fields;
  const role = roleActif();
  return h("section", { class: "carte", style: "margin-bottom:1rem" },
    h("div", { style: "display:flex;flex-wrap:wrap;gap:0.6rem;align-items:center" },
      h("h1", { style: "margin-right:auto" }, f.Numero || "Affaire"),
      badgeEtat(f.Etat),
      f.Voie_procedure ? h("span", { class: "badge badge-neutre" }, f.Voie_procedure) : null,
      badgeEcheance(f.Prochaine_echeance)),
    h("p", { style: "margin-top:0.5rem" },
      "Poursuivi : ", h("strong", {}, ctx.store.nomPersonne(f.Poursuivi)),
      f.Categorie_faits ? h("span", {}, " — motif : " + ctx.store.libelleCatalogue(f.Categorie_faits)) : null),
    f.Resume_faits ? h("p", { class: "muted petit", style: "margin-top:0.3rem" }, f.Resume_faits) : null,
    h("hr", { class: "separateur" }),
    h("p", {},
      h("span", { class: "muted" }, "Prochaine action : "),
      h("strong", {}, f.Prochaine_action && f.Prochaine_action !== "—" ? f.Prochaine_action : "voie parcourue — affaire à clôturer")));
}

function rangeeActe(a, ctx) {
  const f = a.fields;
  const role = roleActif();
  const li = h("li", {},
    h("div", { class: "chrono-date mono" }, fmtDate(f.Date)),
    h("div", {}, h("strong", {}, f.Type || "—"), f.Objet ? " — " + f.Objet : ""));
  if (role.documents === true && f.Documents_attendus) {
    li.append(h("div", { class: "chrono-docs" }, "Écrits : " + f.Documents_attendus));
  }
  return li;
}

function formeActe(affaire, ctx) {
  const corps = h("form", {});
  const selType = h("select", { name: "type", required: true },
    h("option", { value: "" }, "— choisir —"),
    ...TYPES_ACTE.map((t) => h("option", { value: t }, t)));
  const inpDate = h("input", { type: "date", name: "date", required: true, value: new Date().toISOString().slice(0, 10) });
  const inpObjet = h("input", { type: "text", name: "objet", placeholder: "Objet (facultatif)" });
  corps.append(
    h("div", { class: "champ" }, h("label", {}, "Type d'acte"), selType),
    h("div", { class: "champ" }, h("label", {}, "Date"), inpDate),
    h("div", { class: "champ" }, h("label", {}, "Objet"), inpObjet));
  modal("Enregistrer un acte — " + (affaire.fields.Numero || ""), corps, [{
    libelle: "Enregistrer",
    fait: async () => {
      if (!selType.value) throw new Error("Choisir un type d'acte.");
      await ctx.api.create("Actes", {
        Affaire: affaire.id, Type: selType.value, Date: inpDate.value, Objet: inpObjet.value,
      });
      await ctx.recharge();
    },
  }]);
}
