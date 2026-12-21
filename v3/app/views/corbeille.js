// Corbeille v3 : les pièces mises de côté y attendent leur sort.
// « Supprimer » une pièce ne fait que la déréférencer (récupérable tant
// que la corbeille n'est pas vidée) ; « Vider la corbeille » déréférence
// les fichiers puis balaie les pièces orphelines du document : c'est la
// seule suppression définitive que l'API Grist expose, et elle est
// manuelle par construction (jamais automatique, jamais en arrière-plan).

import { h, modal, alerte, fmtDate, aujourdhui } from "../ui.js";
import { roleActif } from "../roles.js";
import { icone } from "../icons.js";
import { fmtTaille } from "../api.js";
import { boutonExportListe } from "../exports.js";

export function renderCorbeille(cont, ctx) {
  const { store } = ctx;
  const role = roleActif();
  const pieces = role.ecriture ? store.corbeille() : [];

  cont.append(h("div", { class: "page-head" },
    h("div", {},
      h("h1", {}, "Corbeille"),
      h("p", { class: "muted" },
        "Pièces mises de côté, restituables tant que la corbeille n'est pas vidée.")),
    h("div", { class: "page-head-actions" },
      pieces.length ? boutonExportListe({
        id: "btn-export-corbeille",
        titre: "Corbeille",
        sousTitre: "Pièces mises de côté",
        nomFichier: "corbeille",
        donnees: () => ({
          colonnes: ["N° bordereau", "Désignation", "Nature", "Dossier", "Affaire", "Mise de côté le"],
          lignes: pieces.map((p) => [
            String(p.fields.Numero_bordereau || ""),
            p.fields.Designation || "",
            p.fields.Nature || "",
            p.fields.Dossier || "",
            p.fields.Affaire ? (store.champ("Affaires", p.fields.Affaire, "Numero") || "Affaire") : "",
            fmtDate(p.fields.Date_corbeille),
          ]),
        }),
      }) : null,
      h("button", {
        class: "btn btn-danger", id: "btn-vider",
        disabled: !pieces.length || null,
        onclick: () => vider(store, ctx),
      }, icone("corbeille"), "Vider la corbeille"))));

  if (!role.ecriture) {
    cont.append(h("p", { class: "vide" }, "La corbeille est réservée au secrétaire."));
    return;
  }

  if (!pieces.length) {
    cont.append(h("p", { class: "vide" }, "La corbeille est vide."));
    return;
  }

  cont.append(h("table", { class: "tableau" },
    h("thead", {}, h("tr", {},
      h("th", {}, "N°"), h("th", {}, "Désignation"), h("th", {}, "Nature"),
      h("th", {}, "Dossier"), h("th", {}, "Affaire"), h("th", {}, "Fichier"),
      h("th", {}, "Mise de côté le"), h("th", {}))),
    h("tbody", {}, ...pieces.map((p) => h("tr", {},
      h("td", { class: "mono" }, String(p.fields.Numero_bordereau || "—")),
      h("td", {}, p.fields.Designation || "—"),
      h("td", {}, p.fields.Nature || "—"),
      h("td", {}, p.fields.Dossier || "—"),
      h("td", {}, p.fields.Affaire
        ? h("a", { href: "#/affaire/" + p.fields.Affaire }, store.champ("Affaires", p.fields.Affaire, "Numero") || "Affaire")
        : "—"),
      h("td", { style: "white-space:nowrap" }, ...liensFichier(p, ctx)),
      h("td", {}, fmtDate(p.fields.Date_corbeille)),
      h("td", {},
        h("button", {
          class: "btn btn-petit btn-secondaire btn-icone",
          title: "Restaurer dans le dossier",
          "aria-label": "Restaurer la pièce « " + (p.fields.Designation || "") + " » dans le dossier",
          onclick: async () => {
            try {
              await ctx.api.update("Pieces", p.id, { En_corbeille: false, Date_corbeille: null });
              await ctx.recharge();
            } catch (e) { alerte(document.body, String(e)); }
          },
        }, icone("restaurer"))))))));

  cont.append(h("p", { class: "muted petit", style: "margin-top:0.8rem" },
    "Vider la corbeille supprime définitivement les fichiers de toutes les pièces ",
    "non référencées du document (bordereau compris). Cette action est manuelle ",
    "et ne se lance jamais d'elle-même."));
}

function liensFichier(p, ctx) {
  const ids = ctx.store.idsFichier(p);
  if (!ids.length) return [h("span", { class: "muted petit" }, "—")];
  return ids.map((id) => {
    const nom = ctx.store.nomFichier(id);
    const taille = ctx.store.tailleFichier(id);
    return h("span", { style: "margin-right:8px;white-space:nowrap" },
      nom ? h("span", { class: "nom-fichier" }, nom) : null,
      (taille !== null && taille !== undefined) ? h("span", { class: "taille-fichier" }, "(" + fmtTaille(taille) + ")") : null,
      h("a", {
        class: "btn btn-petit btn-secondaire btn-icone",
        href: ctx.api.urlFichier(id), target: "_blank", rel: "noopener",
        style: "text-decoration:none",
        title: "Télécharger " + (nom || "le fichier de la pièce"),
        "aria-label": "Télécharger " + (nom || "le fichier de la pièce"),
      }, icone("telecharger")));
  });
}

// Vidage définitif : déréférencer chaque fichier (la ligne devient une
// coquille si l'API ne sait pas supprimer les lignes), tenter la suppression
// réelle de la ligne au passage, puis balayer les orphelines du document.
async function vider(store, ctx) {
  const pieces = store.corbeille();
  if (!pieces.length) { alerte(document.body, "La corbeille est vide."); return; }
  const cejour = aujourdhui();
  const corps = h("div", {},
    h("p", { style: "margin-top:0" },
      pieces.length + " pièce" + (pieces.length > 1 ? "s" : "") + " va" + (pieces.length > 1 ? "ient" : "") +
      " être supprimée" + (pieces.length > 1 ? "s" : "") + " définitivement du document,",
      " fichier" + (pieces.length > 1 ? "s" : "") + " compris. Cette action est irréversible."),
    h("p", { class: "muted petit" },
      "Le retrait balaie toutes les pièces orphelines du document, pas seulement celles de la corbeille."));
  modal("Vider la corbeille", corps, [{
    libelle: "Vider définitivement",
    fait: async () => {
      let lignesSupprimees = 0;
      for (const p of pieces) {
        await ctx.api.update("Pieces", p.id, { Fichier: ["L"], Vide_le: cejour });
        if (await ctx.api.supprime("Pieces", p.id)) lignesSupprimees++;
      }
      try {
        await ctx.api.retirerOrphelins();
      } catch (e) {
        await ctx.recharge();
        throw new Error("Fichiers déréférencés, mais le balayage a échoué : " + e + (lignesSupprimees ? "" : " (les lignes restent en coquille vide)"));
      }
      await ctx.recharge();
    },
  }]);
}
