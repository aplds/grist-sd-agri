// Écran séances v3 : la liste des séances, et pour chacune la
// préparation — compositions affaire par affaire, quorum par commission,
// convocations — puis la tenue (participations, présence).

import { h, fmtDate, modal, champLibelle } from "../ui.js";
import { roleActif, moiId } from "../roles.js";
import { icone } from "../icons.js";
import { ROLES_PARTICIPATION } from "../../schema.js";

export function renderSeances(cont, ctx) {
  const { store } = ctx;
  const seances = store.seances().filter((s) => ctx.sectionsVisibles.some((x) => x.id === s.fields.Section));
  cont.append(h("div", { class: "page-head" },
    h("div", {},
      h("h1", {}, "Séances"),
      h("p", { class: "muted" }, "Préparation et tenue : compositions, quorum, convocations, participations."))));
  if (!seances.length) {
    cont.append(h("p", { class: "vide" }, "Aucune séance enregistrée."));
    return;
  }
  cont.append(h("table", { class: "tableau" },
    h("thead", {}, h("tr", {},
      h("th", {}, "Date"), h("th", {}, "Type"), h("th", {}, "Section"),
      h("th", {}, "Affaires"), h("th", {}, "Quorum (séance)"))),
    h("tbody", {}, ...seances.map((s) => {
      const affairesJugees = (Array.isArray(s.fields.Affaires) ? s.fields.Affaires : []).filter((v) => typeof v === "number");
      return h("tr", {
        style: "cursor:pointer", onclick: () => ctx.navigue("#/seance/" + s.id),
        tabindex: "0", role: "link", "aria-label": "Ouvrir la séance du " + fmtDate(s.fields.Date),
        onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ctx.navigue("#/seance/" + s.id); } },
      },
        h("td", { class: "mono" }, fmtDate(s.fields.Date)),
        h("td", {}, s.fields.Type || "—"),
        h("td", {}, store.structureSection(s.fields.Section)),
        h("td", { class: "mono" }, String(affairesJugees.length)),
        h("td", {}, s.fields.Quorum ? h("span", { class: "badge badge-vert" }, "réuni") : h("span", { class: "badge badge-rouge" }, "non réuni")));
    }))));
}

export function renderSeance(cont, ctx) {
  const { store } = ctx;
  const seance = store.seance(ctx.params.id);
  if (!seance) {
    cont.append(h("p", { class: "vide" }, "Séance introuvable."));
    return;
  }
  const role = roleActif();
  const affairesIds = (Array.isArray(seance.fields.Affaires) ? seance.fields.Affaires : []).filter((v) => typeof v === "number");

  cont.append(h("a", { class: "btn-retour", href: "#/seances", "aria-label": "Revenir à la liste des séances" },
    icone("retour"), "Séances"));
  cont.append(h("div", { class: "page-head" },
    h("div", {},
      h("h1", {}, "Séance du " + fmtDate(seance.fields.Date)),
      h("p", { class: "muted" },
        (seance.fields.Type || "—") + " — " + store.structureSection(seance.fields.Section) +
        (seance.fields.Heure ? ", " + seance.fields.Heure : "") +
        (seance.fields.Lieu ? ", " + seance.fields.Lieu : "")))));

  if (!affairesIds.length) {
    cont.append(h("p", { class: "vide" }, "Séance sans affaire (vie de la section : installation, élections)."));
  }
  for (const aid of affairesIds) {
    cont.append(blocCommission(store, seance, aid, ctx));
  }
}

function blocCommission(store, seance, affaireId, ctx) {
  const affaire = store.affaire(affaireId);
  const f = affaire ? affaire.fields : {};
  const parts = store.participations(seance.id, affaireId);
  const acte = store.acteSeance(affaireId, seance.id);

  const carte = h("section", { class: "carte", style: "margin-bottom:1rem" });
  carte.append(h("div", { style: "display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;margin-bottom:0.6rem" },
    h("h3", { style: "margin-right:auto" }, (f.Numero || "Affaire") + " — " + store.nomPersonne(f.Poursuivi)),
    acte && acte.fields.Quorum_commission === true ? h("span", { class: "badge badge-vert" }, "quorum réuni") : null,
    acte && acte.fields.Quorum_commission === false ? h("span", { class: "badge badge-rouge" }, "quorum non réuni") : null,
    acte && acte.fields.Effectif_attendu
      ? h("span", { class: "badge " + (acte.fields.Composition_conforme ? "badge-vert" : "badge-orange") },
          (acte.fields.Commission_effectif ?? "?") + " / " + acte.fields.Effectif_attendu + " membres")
      : null));

  if (parts.length) {
    carte.append(h("table", { class: "tableau" },
      h("thead", {}, h("tr", {}, h("th", {}, "Membre"), h("th", {}, "Rôle"), h("th", {}, "Présent"), h("th", {}, "Récusation"))),
      h("tbody", {}, ...parts.map((p) => h("tr", {},
        h("td", {}, nomMembre(store, p.fields.Membre)),
        h("td", {}, p.fields.Role || "—"),
        h("td", {}, p.fields.Present ? "oui" : "non"),
        h("td", {}, p.fields.Recusation && p.fields.Recusation !== "Non" ? p.fields.Recusation : "—"))))));
  } else {
    carte.append(h("p", { class: "vide" }, "Aucune participation enregistrée pour cette affaire."));
  }

  if (roleActif().ecriture) {
    carte.append(h("div", { style: "margin-top:0.6rem" },
      h("button", { class: "btn btn-secondaire btn-petit", onclick: () => formeParticipation(seance, affaireId, ctx) }, icone("plus"), "Ajouter une participation")));
  }
  return carte;
}

function nomMembre(store, id) {
  const m = store.parId("Membres", id);
  return m ? ((m.fields.Civilite || "") + " " + (m.fields.Prenom || "") + " " + (m.fields.NOM || "")).trim() : "—";
}

function formeParticipation(seance, affaireId, ctx) {
  const { store } = ctx;
  const membres = store.membres(seance.fields.Section);
  const corps = h("form", {});
  const selM = h("select", { name: "membre", required: true },
    h("option", { value: "" }, "— choisir —"),
    ...membres.map((m) => h("option", { value: String(m.id) },
      (m.fields.Civilite || "") + " " + (m.fields.Prenom || "") + " " + (m.fields.NOM || ""))));
  // Le profil déclaré dans Paramètres pré-sélectionne « moi » : en
  // production, le compte Grist déterminera l’identité, sans choisir.
  const moi = store.parId("Membres", moiId());
  if (moi && membres.some((m) => m.id === moi.id)) selM.value = String(moi.id);
  const selR = h("select", { name: "role" },
    ...ROLES_PARTICIPATION.map((r) => h("option", { value: r }, r)));
  const chkP = h("input", { type: "checkbox", name: "present" });
  corps.append(
    champLibelle("Membre", selM),
    champLibelle("Rôle", selR),
    h("div", { class: "champ" }, h("label", { style: "display:flex;gap:0.5rem;align-items:center;font-weight:400" }, chkP, "Présent à la séance")));
  modal("Ajouter une participation", corps, [{
    libelle: "Ajouter",
    fait: async () => {
      if (!selM.value) throw new Error("Choisir un membre.");
      await ctx.api.create("Participations", {
        Seance: seance.id, Membre: Number(selM.value), Affaire: affaireId,
        Role: selR.value, Present: chkP.checked,
      });
      await ctx.recharge();
    },
  }]);
}
