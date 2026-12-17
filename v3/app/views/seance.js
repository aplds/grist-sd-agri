// Écran séances v3 : la liste des séances, et pour chacune la
// préparation — compositions affaire par affaire, quorum par commission,
// convocations — puis la tenue (participations, présence).

import { h, fmtDate, modal, champLibelle, annonce } from "../ui.js";
import { roleActif, moiId, vueSeances, setVueSeances } from "../roles.js";
import { construitIcs } from "../ics.js";
import { icone } from "../icons.js";
import { ROLES_PARTICIPATION } from "../../schema.js";

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const JOURS = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];

// Mois affiché par l'agenda : mémorisé le temps de la vue (module).
let curseurMois = null;

export function renderSeances(cont, ctx) {
  const { store } = ctx;
  const seances = store.seances().filter((s) => ctx.sectionsVisibles.some((x) => x.id === s.fields.Section));

  const bascule = h("div", { class: "segmente", role: "group", "aria-label": "Lecture des séances" },
    h("button", {
      class: "btn btn-petit " + (vueSeances() === "agenda" ? "actif" : "btn-secondaire"),
      onclick: () => { setVueSeances("agenda"); ctx.rend(); },
    }, "Agenda"),
    h("button", {
      class: "btn btn-petit " + (vueSeances() === "liste" ? "actif" : "btn-secondaire"),
      onclick: () => { setVueSeances("liste"); ctx.rend(); },
    }, "Liste"));
  const btnIcs = h("button", {
    class: "btn btn-secondaire btn-petit", title: "Exporter séances et échéances au format agenda (.ics)",
    onclick: () => exporteIcs(ctx),
  }, icone("telecharger"), "Agenda (.ics)");

  cont.append(h("div", { class: "page-head" },
    h("div", {},
      h("h1", {}, "Séances"),
      h("p", { class: "muted" }, "Séances programmées et échéances des affaires : la grille du mois, la liste, l'export d'agenda.")),
    h("div", { class: "page-head-actions" }, bascule, btnIcs)));

  if (!seances.length && vueSeances() === "liste") {
    cont.append(h("p", { class: "vide" }, "Aucune séance enregistrée."));
    return;
  }
  if (vueSeances() === "agenda") cont.append(vueAgenda(ctx));
  else cont.append(vueListe(seances, ctx));
}

function vueListe(seances, ctx) {
  const { store } = ctx;
  return h("table", { class: "tableau" },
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
    })));
}

/* ---- Agenda : grille du mois, séances et échéances ---- */

// Événements du périmètre, par jour : séances et échéances d'affaires.
function evenementsDuMois(ctx) {
  const { store } = ctx;
  const ids = ctx.sectionsVisibles.map((s) => s.id);
  const evts = new Map();
  const ajoute = (cle, e) => {
    if (!evts.has(cle)) evts.set(cle, []);
    evts.get(cle).push(e);
  };
  for (const s of store.seances()) {
    if (!ids.includes(s.fields.Section) || !s.fields.Date) continue;
    ajoute(String(s.fields.Date).slice(0, 10), {
      sorte: "seance", id: s.id,
      titre: s.fields.Type || "Séance",
      sous: store.structureSection(s.fields.Section),
    });
  }
  for (const a of store.affaires()) {
    if (!ids.includes(a.fields.Section) || a.fields.Archivee || !a.fields.Prochaine_echeance) continue;
    ajoute(String(a.fields.Prochaine_echeance).slice(0, 10), {
      sorte: "echeance", id: a.id,
      titre: a.fields.Numero || "Affaire",
      sous: a.fields.Prochaine_action || "Échéance",
    });
  }
  return evts;
}

function vueAgenda(ctx) {
  const now = new Date();
  if (!curseurMois) curseurMois = { annee: now.getFullYear(), mois: now.getMonth() };
  const evts = evenementsDuMois(ctx);
  const pad = (n) => String(n).padStart(2, "0");
  const cleAujourdhui = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
  const libelle = MOIS[curseurMois.mois][0].toUpperCase() + MOIS[curseurMois.mois].slice(1) + " " + curseurMois.annee;

  const decale = (n) => {
    let m = curseurMois.mois + n;
    let a = curseurMois.annee;
    if (m < 0) { m = 11; a -= 1; }
    if (m > 11) { m = 0; a += 1; }
    curseurMois = { annee: a, mois: m };
    ctx.rend();
  };

  const nav = h("div", { class: "agenda-tete" },
    h("button", {
      class: "btn btn-secondaire btn-petit", "aria-label": "Mois précédent",
      onclick: () => decale(-1),
    }, "‹"),
    h("strong", { class: "agenda-titre" }, libelle),
    h("button", {
      class: "btn btn-secondaire btn-petit", "aria-label": "Mois suivant",
      onclick: () => decale(1),
    }, "›"),
    h("button", {
      class: "btn btn-secondaire btn-petit",
      onclick: () => { curseurMois = null; ctx.rend(); },
    }, "Aujourd'hui"));

  // Grille : six semaines au plus, commençant le lundi ; les jours hors
  // du mois restent affichés (grisés) pour garder la grille continue.
  const premier = new Date(curseurMois.annee, curseurMois.mois, 1);
  const decalage = (premier.getDay() + 6) % 7;
  const curseur = new Date(curseurMois.annee, curseurMois.mois, 1 - decalage);
  const semaines = [];
  do {
    const jours = [];
    for (let i = 0; i < 7; i++) {
      const cle = curseur.getFullYear() + "-" + pad(curseur.getMonth() + 1) + "-" + pad(curseur.getDate());
      jours.push({ numero: curseur.getDate(), cle, horsMois: curseur.getMonth() !== curseurMois.mois, evts: evts.get(cle) || [] });
      curseur.setDate(curseur.getDate() + 1);
    }
    semaines.push(jours);
  } while (curseur.getMonth() === curseurMois.mois);

  const grille = h("table", { class: "agenda-grille" },
    h("caption", { class: "sr-only" }, "Agenda : " + libelle),
    h("thead", {}, h("tr", {}, ...JOURS.map((j) => h("th", { scope: "col", abbr: j }, j)))),
    ...semaines.map((sem) => h("tr", {}, ...sem.map((j) => {
      const cellule = h("td", {
        class: "agenda-jour" + (j.horsMois ? " hors-mois" : "") + (j.cle === cleAujourdhui ? " aujourdhui" : ""),
      }, h("span", { class: "agenda-num" }, String(j.numero)));
      for (const e of j.evts.slice(0, 3)) {
        cellule.append(h("button", {
          class: "agenda-ev " + (e.sorte === "seance" ? "agenda-ev-seance" : "agenda-ev-echeance"),
          title: e.titre + " — " + e.sous,
          "aria-label": (e.sorte === "seance" ? "Séance : " : "Échéance : ") + e.titre + ", " + e.sous,
          onclick: () => ctx.navigue((e.sorte === "seance" ? "#/seance/" : "#/affaire/") + e.id),
        }, e.titre));
      }
      if (j.evts.length > 3) {
        cellule.append(h("span", { class: "agenda-surplus" }, "+" + (j.evts.length - 3) + " autre" + (j.evts.length - 3 > 1 ? "s" : "")));
      }
      return cellule;
    }))));

  return h("div", { class: "carte agenda" }, nav, h("div", { class: "agenda-legende" },
    h("span", { class: "agenda-ev agenda-ev-seance" }, "Séance"),
    h("span", { class: "agenda-ev agenda-ev-echeance" }, "Échéance d'affaire")), grille);
}

/* ---- Export .ics : séances et échéances du périmètre ---- */

function exporteIcs(ctx) {
  const { store } = ctx;
  const ids = ctx.sectionsVisibles.map((s) => s.id);
  const evenements = [];
  for (const s of store.seances()) {
    if (!ids.includes(s.fields.Section) || !s.fields.Date) continue;
    evenements.push({
      date: String(s.fields.Date).slice(0, 10), heure: s.fields.Heure || "",
      titre: "Séance — " + (s.fields.Type || ""),
      lieu: s.fields.Lieu || "",
      resume: store.structureSection(s.fields.Section),
      categorie: "Séance",
    });
  }
  for (const a of store.affaires()) {
    if (!ids.includes(a.fields.Section) || a.fields.Archivee || !a.fields.Prochaine_echeance) continue;
    evenements.push({
      date: String(a.fields.Prochaine_echeance).slice(0, 10),
      titre: "Échéance — " + (a.fields.Numero || "affaire"),
      resume: a.fields.Prochaine_action || "",
      categorie: "Échéance",
    });
  }
  const ics = construitIcs(evenements, "Cérès — sections disciplinaires");
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "ceres-agenda.ics";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  annonce(evenements.length + " événement(s) exporté(s) : séances et échéances du périmètre.");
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
