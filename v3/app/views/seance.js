// Écran séances v3 : la liste des séances, et pour chacune la
// préparation — compositions affaire par affaire, quorum par commission,
// convocations — puis la tenue (participations, présence). Les
// participations s'ajoutent, se corrigent et se suppriment ici : jamais
// besoin d'éditer le document Grist à la main.

import { h, fmtDate, modal, champLibelle, annonce } from "../ui.js";
import { roleActif, moiId, vueSeances, setVueSeances, vueAgendaMode, setVueAgendaMode } from "../roles.js";
import { boutonExportListe } from "../exports.js";
import { construitIcs } from "../ics.js";
import { icone } from "../icons.js";
import { ROLES_PARTICIPATION, ETATS_RECUSATION, TYPES_SEANCE, TYPES_SEANCE_COLLEGE } from "../../schema.js";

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
  // Granularité de l'agenda : le mois pour voir loin, la semaine pour
  // préparer ses audiences.
  const granulo = h("div", { class: "segmente", role: "group", "aria-label": "Granularité de l'agenda" },
    h("button", {
      class: "btn btn-petit " + (vueAgendaMode() === "mois" ? "actif" : "btn-secondaire"),
      onclick: () => { setVueAgendaMode("mois"); ctx.rend(); },
    }, "Mois"),
    h("button", {
      class: "btn btn-petit " + (vueAgendaMode() === "semaine" ? "actif" : "btn-secondaire"),
      onclick: () => { setVueAgendaMode("semaine"); ctx.rend(); },
    }, "Semaine"));
  const btnIcs = h("button", {
    class: "btn btn-secondaire btn-petit", title: "Exporter séances et échéances au format agenda (.ics)",
    onclick: () => exporteIcs(ctx),
  }, icone("telecharger"), "Agenda (.ics)");
  const btnNouvelle = roleActif().ecriture ? h("button", {
    class: "btn btn-petit", id: "btn-nouvelle-seance",
    onclick: () => modalSeance(ctx),
  }, icone("plus"), "Nouvelle séance") : null;
  // Export de la liste : ce qui s'affiche est ce qui part. En vue liste
  // uniquement — l'agenda, lui, a son export .ics.
  const btnExport = vueSeances() === "liste" ? boutonExportListe({
    id: "btn-export-seances",
    titre: "Séances",
    sousTitre: "Séances programmées du périmètre",
    nomFichier: "seances",
    donnees: () => ({
      colonnes: ["Date", "Type", "Section", "Affaires jugées", "Quorum"],
      lignes: seances.map((s) => {
        const affairesJugees = (Array.isArray(s.fields.Affaires) ? s.fields.Affaires : []).filter((v) => typeof v === "number");
        return [
          fmtDate(s.fields.Date),
          s.fields.Type || "",
          store.structureSection(s.fields.Section),
          String(affairesJugees.length),
          TYPES_SEANCE_COLLEGE.includes(s.fields.Type)
            ? (s.fields.Quorum ? "réuni" : "non réuni")
            : "sans quorum",
        ];
      }),
    }),
  }) : null;

  cont.append(h("div", { class: "page-head" },
    h("div", {},
      h("h1", {}, "Séances"),
      h("p", { class: "muted" }, "Séances programmées et échéances des affaires : l'agenda du mois ou de la semaine, la liste, l'export d'agenda.")),
    h("div", { class: "page-head-actions" }, bascule, vueSeances() === "agenda" ? granulo : null, btnExport, btnIcs, btnNouvelle)));

  if (!seances.length && vueSeances() === "liste") {
    cont.append(h("p", { class: "vide" }, "Aucune séance enregistrée."));
    return;
  }
  if (vueSeances() === "agenda") cont.append(vueAgenda(ctx));
  else cont.append(vueListe(seances, ctx));
}

function vueListe(seances, ctx) {
  const { store } = ctx;
  const ecriture = roleActif().ecriture;
  return h("table", { class: "tableau" },
    h("thead", {}, h("tr", {},
      h("th", {}, "Date"), h("th", {}, "Type"), h("th", {}, "Section"),
      h("th", {}, "Affaires"), h("th", {}, "Quorum (séance)"),
      ecriture ? h("th", { class: "sr-only", scope: "col" }, "Actions") : null)),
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
        // Le quorum ne se lit que sur les séances de collège : ailleurs la
        // colonne Bool vaut faux par construction (Grist écrase le vide),
        // c'est le type qui décide, pas la valeur.
        h("td", {}, TYPES_SEANCE_COLLEGE.includes(s.fields.Type)
          ? (s.fields.Quorum
              ? h("span", { class: "badge badge-vert" }, "réuni")
              : h("span", { class: "badge badge-rouge" }, "non réuni"))
          : h("span", { class: "badge badge-neutre" }, "sans quorum")),
        ecriture ? h("td", {},
          h("button", {
            class: "btn btn-petit btn-secondaire btn-icone", type: "button",
            title: "Modifier la séance",
            "aria-label": "Modifier la séance du " + fmtDate(s.fields.Date),
            onclick: (e) => { e.stopPropagation(); modalSeance(ctx, s); },
          }, icone("crayon"))) : null);
    })));
}

/* ---- Agenda : grille du mois, séances et échéances ---- */

// Familles d'événements du calendrier : chaque délai disciplinaire a sa
// couleur. La prescription, elle, se vérifie au dossier (la date de
// connaissance des faits n'est pas suivie dans Cérès) : elle reste un
// contrôle de régularité, pas une date du calendrier.
const FAMILLES_EV = {
  seance: "Séance",
  saisine: "Saisine",
  convocation: "Terme de convocation",
  instruction: "Terme d'instruction",
  recours: "Fin du délai de recours",
  sanction: "Terme de la sanction",
};
const ACTES_INSTRUCTION_AGENDA = ["Désignation du rapporteur", "Commission d'instruction", "Supplément d'instruction"];

// Événements du périmètre, par jour : les séances, puis tous les délais
// des affaires — saisine, terme de convocation, terme d'instruction
// (désignation, commission, supplément), fin du délai de recours et
// terme de la sanction (effacement).
function evenementsDuMois(ctx) {
  const { store } = ctx;
  const ids = ctx.sectionsVisibles.map((s) => s.id);
  const evts = new Map();
  const ajoute = (cle, e) => {
    if (!cle) return;
    if (!evts.has(cle)) evts.set(cle, []);
    evts.get(cle).push(e);
  };
  for (const s of store.seances()) {
    if (!ids.includes(s.fields.Section) || !s.fields.Date) continue;
    ajoute(String(s.fields.Date).slice(0, 10), {
      sorte: "seance", id: s.id,
      titre: s.fields.Type || "Séance",
      heure: s.fields.Heure || "",
      lieu: s.fields.Lieu || "",
      sous: store.structureSection(s.fields.Section),
    });
  }
  for (const a of store.affaires()) {
    if (!ids.includes(a.fields.Section) || a.fields.Archivee) continue;
    const numero = a.fields.Numero || "Affaire";
    for (const acte of store.actes(a.id)) {
      const t = acte.fields.Type;
      if (t === "Saisine" && acte.fields.Date) {
        ajoute(String(acte.fields.Date).slice(0, 10), {
          sorte: "saisine", id: a.id, titre: numero, sous: "Saisine" });
      } else if (t === "Convocation" && acte.fields.Echeance) {
        ajoute(String(acte.fields.Echeance).slice(0, 10), {
          sorte: "convocation", id: a.id, titre: numero, sous: "Terme du délai de convocation" });
      } else if (ACTES_INSTRUCTION_AGENDA.includes(t) && acte.fields.Echeance) {
        ajoute(String(acte.fields.Echeance).slice(0, 10), {
          sorte: "instruction", id: a.id, titre: numero,
          sous: t === "Supplément d'instruction" ? "Terme du supplément d'instruction" : "Terme de l'instruction" });
      }
    }
    for (const d of store.decisions(a.id)) {
      if (d.fields.Fin_delai_appel) {
        ajoute(String(d.fields.Fin_delai_appel).slice(0, 10), {
          sorte: "recours", id: a.id, titre: numero, sous: "Fin du délai de recours" });
      }
      if (d.fields.Effacement_prevu) {
        ajoute(String(d.fields.Effacement_prevu).slice(0, 10), {
          sorte: "sanction", id: a.id, titre: numero, sous: "Effacement de la sanction" });
      }
    }
  }
  return evts;
}

// Légende : une couleur par famille de délai.
function legendeAgenda() {
  return h("div", { class: "agenda-legende" },
    ...Object.entries(FAMILLES_EV).map(([k, v]) => h("span", { class: "agenda-ev agenda-ev-" + k }, v)));
}

// Un événement de l'agenda, le même partout : sa famille dit sa couleur,
// son lien ouvre la séance ou l'affaire.
function boutonEv(e, ctx, avecFamille) {
  return h("button", {
    class: "agenda-ev agenda-ev-" + e.sorte,
    title: e.titre + " — " + e.sous,
    "aria-label": (FAMILLES_EV[e.sorte] || "Événement") + " : " + e.titre + ", " + e.sous,
    onclick: () => ctx.navigue((e.sorte === "seance" ? "#/seance/" : "#/affaire/") + e.id),
  }, avecFamille ? (FAMILLES_EV[e.sorte] || e.sorte) + " · " + e.titre : e.titre);
}

// Détail du jour : tout ce que la journée porte, famille par famille.
function detailJour(ctx, j) {
  const m = j.cle.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const titre = m ? "Journée du " + Number(m[3]) + " " + MOIS[Number(m[2]) - 1] + " " + m[1] : "Journée";
  modal(titre,
    j.evts.length
      ? h("ul", { class: "liste-nue" }, ...j.evts.map((e) => h("li", {}, boutonEv(e, ctx, true))))
      : h("p", { class: "vide" }, "Rien ce jour-là."));
}

// Panneaux du calendrier : ce qui vient (toutes familles, dès
// aujourd'hui) et le récapitulatif du mois affiché, jour par jour.
function panneauxCalendrier(ctx, evts, prefixeMois, libelleMois) {
  const auj = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const cleAujo = auj.getFullYear() + "-" + pad(auj.getMonth() + 1) + "-" + pad(auj.getDate());
  const plats = [];
  for (const [cle, liste] of evts) for (const e of liste) plats.push({ cle, ...e });
  plats.sort((a, b) => a.cle.localeCompare(b.cle) || a.titre.localeCompare(b.titre));
  const ligne = (e) => h("li", {}, h("span", { class: "mono petit" }, fmtDate(e.cle)), " ", boutonEv(e, ctx, true));
  const aVenir = plats.filter((e) => e.cle >= cleAujo).slice(0, 10);
  const ceMois = plats.filter((e) => e.cle.startsWith(prefixeMois));
  return h("div", { class: "agenda-panneaux" },
    h("section", { class: "carte", id: "panneau-a-venir" },
      h("h3", { class: "titre-bloc" }, "À venir"),
      aVenir.length
        ? h("ul", { class: "liste-nue" }, ...aVenir.map(ligne))
        : h("p", { class: "vide" }, "Rien à venir dans le périmètre.")),
    h("section", { class: "carte", id: "panneau-mois" },
      h("h3", { class: "titre-bloc" }, "Ce mois-ci (" + libelleMois + ")"),
      ceMois.length
        ? h("ul", { class: "liste-nue" },
            ...ceMois.slice(0, 40).map(ligne),
            ceMois.length > 40 ? h("li", { class: "muted petit" }, "+ " + (ceMois.length - 40) + " autre(s)") : null)
        : h("p", { class: "vide" }, "Aucune échéance ce mois-ci.")));
}

function vueAgenda(ctx) {
  return vueAgendaMode() === "semaine" ? vueSemaine(ctx) : vueMois(ctx);
}

function vueMois(ctx) {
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
      }, j.evts.length
        ? h("button", {
            class: "agenda-num agenda-num-lien", title: "Détail de la journée",
            "aria-label": "Détails de la journée du " + j.numero + " " + MOIS[curseurMois.mois],
            onclick: () => detailJour(ctx, j),
          }, String(j.numero))
        : h("span", { class: "agenda-num" }, String(j.numero)));
      for (const e of j.evts.slice(0, 3)) cellule.append(boutonEv(e, ctx));
      if (j.evts.length > 3) {
        cellule.append(h("span", { class: "agenda-surplus" }, "+" + (j.evts.length - 3) + " autre" + (j.evts.length - 3 > 1 ? "s" : "")));
      }
      return cellule;
    }))));

  const prefixeMois = curseurMois.annee + "-" + pad(curseurMois.mois + 1);
  return h("div", {},
    h("div", { class: "carte agenda" }, nav, legendeAgenda(), grille),
    panneauxCalendrier(ctx, evts, prefixeMois, libelle));
}

/* ---- Agenda : la semaine, pour préparer ses audiences ---- */

let curseurSemaine = null; // lundi de la semaine affichée

function vueSemaine(ctx) {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  if (!curseurSemaine) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    curseurSemaine = new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7);
  }
  const evts = evenementsDuMois(ctx);
  const cleAujourdhui = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
  const decale = (n) => {
    const d = new Date(curseurSemaine);
    d.setDate(d.getDate() + 7 * n);
    curseurSemaine = d;
    ctx.rend();
  };
  const fin = new Date(curseurSemaine);
  fin.setDate(fin.getDate() + 6);

  const nav = h("div", { class: "agenda-tete" },
    h("button", {
      class: "btn btn-secondaire btn-petit", "aria-label": "Semaine précédente",
      onclick: () => decale(-1),
    }, "‹"),
    h("strong", { class: "agenda-titre" },
      "Semaine du " + curseurSemaine.getDate() + " " + MOIS[curseurSemaine.getMonth()] + " " + curseurSemaine.getFullYear()),
    h("button", {
      class: "btn btn-secondaire btn-petit", "aria-label": "Semaine suivante",
      onclick: () => decale(1),
    }, "›"),
    h("button", {
      class: "btn btn-secondaire btn-petit",
      onclick: () => { curseurSemaine = null; ctx.rend(); },
    }, "Cette semaine"));

  const jours = [];
  const c = new Date(curseurSemaine);
  for (let i = 0; i < 7; i++) {
    const cle = c.getFullYear() + "-" + pad(c.getMonth() + 1) + "-" + pad(c.getDate());
    jours.push({ date: new Date(c), nom: JOURS[i], cle, evts: evts.get(cle) || [] });
    c.setDate(c.getDate() + 1);
  }

  const grille = h("div", { class: "agenda-semaine", role: "list", "aria-label": "Agenda de la semaine" },
    ...jours.map((j) => h("section", {
      class: "agenda-semaine-jour" + (j.cle === cleAujourdhui ? " aujourdhui" : ""),
      role: "listitem", "aria-label": j.nom + " " + j.date.getDate(),
    },
      h("div", { class: "agenda-semaine-tete" },
        h("span", { class: "muted" }, j.nom),
        h("span", { class: "agenda-num" }, String(j.date.getDate())),
        j.cle === cleAujourdhui ? h("span", { class: "badge badge-neutre" }, "aujourd'hui") : null),
      j.evts.length
        ? h("ul", { class: "agenda-semaine-evts" }, ...j.evts.map((e) => h("li", {},
            h("button", {
              class: "agenda-ev agenda-ev-" + e.sorte,
              "aria-label": (FAMILLES_EV[e.sorte] || "Événement") + " : " + e.titre + ", " + e.sous,
              onclick: () => ctx.navigue((e.sorte === "seance" ? "#/seance/" : "#/affaire/") + e.id),
            },
              h("strong", {}, e.titre),
              e.sorte === "seance" && (e.heure || e.lieu)
                ? h("span", { class: "agenda-ev-detail" }, [e.heure, e.lieu].filter(Boolean).join(" · ")) : null,
              h("span", { class: "agenda-ev-detail" }, e.sous)))))
        : h("p", { class: "vide petit" }, "—"))));

  return h("div", { class: "carte agenda" }, nav, legendeAgenda(), grille);
}

/* ---- Séance : programmation et correction par le secrétariat ---- */

// Une seule modale pour créer et modifier : Section, Type, Date, Heure
// et Lieu. Les colonnes dérivées (Appels, Présents, Quorum, Affaires)
// sont des formules du document : elles ne s'écrivent jamais ici.
function modalSeance(ctx, seance = null) {
  const { store } = ctx;
  const sections = ctx.sectionsVisibles.length ? ctx.sectionsVisibles : store.sections();
  if (!seance && !sections.length) { annonce("Aucune section dans le périmètre de ce rôle."); return; }
  // En édition, la section d'origine reste sélectionnable même si le
  // périmètre du rôle a changé depuis la programmation.
  const choixSections = seance && seance.fields.Section && !sections.some((x) => x.id === seance.fields.Section)
    ? [store.parId("Sections", seance.fields.Section), ...sections].filter(Boolean)
    : sections;
  const selSection = h("select", {},
    ...choixSections.map((s) => h("option", { value: String(s.id) }, s.fields.Structure || "Section")));
  // Le type se choisit dans une liste fermée : le catalogue officiel
  // (TYPES_SEANCE) augmenté des types déjà présents dans le document
  // (une valeur héritée d'une version antérieure reste sélectionnable).
  const types = [...new Set([...TYPES_SEANCE, ...store.seances().map((s) => s.fields.Type).filter(Boolean)])].sort();
  if (seance && seance.fields.Type && !types.includes(seance.fields.Type)) types.push(seance.fields.Type);
  const selType = h("select", { required: true },
    ...types.map((t) => h("option", { value: t }, t)));
  // Hors collège de jugement (installation, entretien, instruction...),
  // la séance ne calcule pas de quorum et n'attend pas de composition.
  const noteType = h("p", { class: "muted petit", style: "display:none;margin:0" },
    "Séance sans collège de jugement : pas de quorum, présence facultative.");
  const majNoteType = () => {
    noteType.style.display = selType.value && !TYPES_SEANCE_COLLEGE.includes(selType.value) ? "" : "none";
  };
  selType.addEventListener("change", majNoteType);
  const inpDate = h("input", { type: "date", required: true });
  const inpHeure = h("input", { type: "time" });
  const inpLieu = h("input", { type: "text", autocomplete: "off" });
  if (seance) {
    if (seance.fields.Section) selSection.value = String(seance.fields.Section);
    if (seance.fields.Type) selType.value = seance.fields.Type;
    if (seance.fields.Date) inpDate.value = String(seance.fields.Date).slice(0, 10);
    inpHeure.value = seance.fields.Heure || "";
    inpLieu.value = seance.fields.Lieu || "";
  }
  majNoteType();
  const corps = h("div", { style: "display:grid;gap:0.7rem" },
    champLibelle("Section", selSection),
    champLibelle("Type de séance", selType),
    noteType,
    champLibelle("Date", inpDate),
    champLibelle("Heure", inpHeure),
    champLibelle("Lieu", inpLieu));
  modal(seance ? "Modifier la séance" : "Programmer une séance", corps, [{
    libelle: "Enregistrer",
    fait: async () => {
      if (!inpDate.value) throw new Error("La date de la séance est requise.");
      const champs = {
        Section: Number(selSection.value),
        Type: selType.value,
        Date: inpDate.value,
        Heure: inpHeure.value,
        Lieu: inpLieu.value.trim(),
        // Champ Affaires omis, colonne dérivée par formule (ReferenceList),
        // jamais écrite à la main, au même titre que Etat pour les affaires.
      };
      if (seance) await ctx.api.update("Seances", seance.id, champs);
      else await ctx.api.create("Seances", champs);
      await ctx.recharge();
      annonce("Séance du " + inpDate.value + (seance ? " mise à jour." : " enregistrée."));
    },
  }]);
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
        (seance.fields.Lieu ? ", " + seance.fields.Lieu : ""))),
    h("div", { class: "page-head-actions" },
      role.ecriture ? h("button", {
        class: "btn btn-petit", type: "button",
        title: "Modifier la séance",
        "aria-label": "Modifier la séance du " + fmtDate(seance.fields.Date),
        onclick: () => modalSeance(ctx, seance),
      }, icone("crayon"), "Modifier") : null,
      h("button", {
        class: "btn btn-secondaire btn-petit", title: "Imprimer la feuille de séance",
        onclick: () => window.print(),
      }, icone("imprimer"), "Imprimer"))));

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
  // Une participation vit sous un membre : les coquilles vidées par une
  // suppression sans DELETE serveur ne remontent pas dans la composition.
  const parts = store.participations(seance.id, affaireId).filter((p) => p.fields.Membre);
  const acte = store.acteSeance(affaireId, seance.id);

  const carte = h("section", { class: "carte", style: "margin-bottom:1rem" });
  carte.append(h("div", { style: "display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;margin-bottom:0.6rem" },
    h("h3", { style: "margin-right:auto" }, (f.Numero || "Affaire") + " — " + store.nomPersonne(f.Poursuivi)),
    TYPES_SEANCE_COLLEGE.includes(seance.fields.Type) && acte && acte.fields.Quorum_commission === true ? h("span", { class: "badge badge-vert" }, "quorum réuni") : null,
    TYPES_SEANCE_COLLEGE.includes(seance.fields.Type) && acte && acte.fields.Quorum_commission === false ? h("span", { class: "badge badge-rouge" }, "quorum non réuni") : null,
    acte && acte.fields.Effectif_attendu
      ? h("span", { class: "badge " + (acte.fields.Composition_conforme ? "badge-vert" : "badge-orange") },
          (acte.fields.Commission_effectif ?? "?") + " / " + acte.fields.Effectif_attendu + " membres")
      : null));

  if (parts.length) {
    const ecriture = roleActif().ecriture;
    const ligne = (p) => {
      const nom = nomMembre(store, p.fields.Membre);
      const cellules = [
        h("td", {}, nom),
        h("td", {}, p.fields.Role || "—"),
        h("td", {}, p.fields.Present ? "oui" : "non"),
        h("td", {}, p.fields.Recusation && p.fields.Recusation !== "Non" ? p.fields.Recusation : "—"),
        h("td", {}, p.fields.Remplace ? nomMembre(store, p.fields.Remplace) : "—"),
        h("td", {}, p.fields.Audience_entiere ? "oui" : "—"),
      ];
      if (ecriture) {
        cellules.push(h("td", { style: "white-space:nowrap" },
          h("button", {
            class: "btn btn-petit btn-secondaire btn-icone", type: "button",
            title: "Modifier la participation",
            "aria-label": "Modifier la participation de " + nom,
            onclick: () => formeParticipation(seance, affaireId, ctx, p),
          }, icone("crayon")),
          " ",
          h("button", {
            class: "btn btn-petit btn-secondaire btn-icone", type: "button",
            title: "Supprimer la participation",
            "aria-label": "Supprimer la participation de " + nom,
            onclick: () => supprimeParticipation(ctx, p),
          }, icone("corbeille"))));
      }
      return cellules;
    };
    carte.append(h("table", { class: "tableau" },
      h("thead", {}, h("tr", {},
        h("th", {}, "Membre"), h("th", {}, "Rôle"), h("th", {}, "Présent"),
        h("th", {}, "Récusation"), h("th", {}, "Remplace"), h("th", {}, "Audience entière"),
        ecriture ? h("th", { class: "sr-only", scope: "col" }, "Actions") : null)),
      h("tbody", {}, ...parts.map((p) => h("tr", {}, ...ligne(p))))));
  } else {
    carte.append(h("p", { class: "vide" }, TYPES_SEANCE_COLLEGE.includes(seance.fields.Type)
      ? "Aucune participation enregistrée pour cette affaire."
      : "Aucune participation enregistrée (facultative pour ce type de séance)."));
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

/* ---- Participations : ajouter, corriger, supprimer (secrétariat) ---- */

// Un seul formulaire pour créer et modifier : le rôle, la présence, la
// récusation, le remplacement et l'assistance à toute l'audience s'y règlent
// (R. 712-40 : nul ne délibère s'il n'a assisté à toute l'audience).
export function formeParticipation(seance, affaireId, ctx, participation = null) {
  const { store } = ctx;
  const membres = store.membres(seance.fields.Section);
  const corps = h("form", {});
  const selM = h("select", { name: "membre", required: true },
    h("option", { value: "" }, "— choisir —"),
    ...membres.map((m) => h("option", { value: String(m.id) },
      (m.fields.Civilite || "") + " " + (m.fields.Prenom || "") + " " + (m.fields.NOM || ""))));
  const selR = h("select", { name: "role" },
    ...ROLES_PARTICIPATION.map((r) => h("option", { value: r }, r)));
  const chkP = h("input", { type: "checkbox", name: "present" });
  const selRec = h("select", { name: "recusation" },
    ...ETATS_RECUSATION.map((r) => h("option", { value: r }, r)));
  const selRem = h("select", { name: "remplace" },
    h("option", { value: "" }, "— aucun —"),
    ...membres.map((m) => h("option", { value: String(m.id) },
      (m.fields.Civilite || "") + " " + (m.fields.Prenom || "") + " " + (m.fields.NOM || ""))));
  const chkA = h("input", { type: "checkbox", name: "audience" });
  if (participation) {
    const f = participation.fields;
    if (f.Membre) selM.value = String(f.Membre);
    if (f.Role && ROLES_PARTICIPATION.includes(f.Role)) selR.value = f.Role;
    chkP.checked = !!f.Present;
    if (f.Recusation && ETATS_RECUSATION.includes(f.Recusation)) selRec.value = f.Recusation;
    if (f.Remplace) selRem.value = String(f.Remplace);
    chkA.checked = !!f.Audience_entiere;
  } else {
    // Le profil déclaré dans Paramètres pré-sélectionne « moi » : en
    // production, le compte Grist déterminera l'identité, sans choisir.
    const moi = store.parId("Membres", moiId());
    if (moi && membres.some((m) => m.id === moi.id)) selM.value = String(moi.id);
    selRec.value = "Non";
  }
  corps.append(
    champLibelle("Membre", selM),
    champLibelle("Rôle", selR),
    h("div", { class: "champ" }, h("label", { style: "display:flex;gap:0.5rem;align-items:center;font-weight:400" }, chkP, "Présent à la séance")),
    champLibelle("Récusation", selRec),
    champLibelle("Remplace (membre empêché)", selRem),
    h("div", { class: "champ" }, h("label", { style: "display:flex;gap:0.5rem;align-items:center;font-weight:400" }, chkA, "A assisté à toute l'audience")));
  // Carte 121 : en création, la modale reste ouverte pour enchaîner les
  // membres de la composition ; chaque ajout retire le membre des
  // choix, et une ligne d'état récapitule la composition en cours.
  const deja = participation ? [] : store.participations(seance.id, affaireId)
    .map((p) => p.fields.Membre).filter(Boolean);
  const ligneEtat = h("p", { class: "muted petit", style: "margin:0" },
    deja.length ? "Composition : " + deja.map((id) => nomMembre(store, id)).join(", ")
      : "Aucune participation pour cette affaire.");
  const majChoix = () => {
    for (const o of [...selM.querySelectorAll("option")]) {
      if (o.value && deja.includes(Number(o.value))) o.remove();
    }
  };
  majChoix();
  if (!participation) corps.append(ligneEtat);
  modal(participation ? "Modifier la participation" : "Ajouter une participation", corps, [{
    libelle: participation ? "Enregistrer" : "Ajouter",
    ferme: !!participation,
    fait: async () => {
      if (!selM.value) throw new Error("Choisir un membre.");
      const champs = {
        Membre: Number(selM.value),
        Role: selR.value,
        Present: chkP.checked,
        Recusation: selRec.value,
        Remplace: selRem.value ? Number(selRem.value) : null,
        Audience_entiere: chkA.checked,
      };
      if (participation) {
        await ctx.api.update("Participations", participation.id, champs);
      } else {
        await ctx.api.create("Participations", {
          Seance: seance.id, Affaire: affaireId, ...champs,
        });
        deja.push(champs.Membre);
        ligneEtat.textContent = "Composition : " + deja.map((id) => nomMembre(store, id)).join(", ");
        selM.value = "";
        majChoix();
      }
      await ctx.recharge();
      annonce(participation ? "Participation enregistrée." : "Participation ajoutée.");
    },
  }]);
}

// Suppression d'une participation : le serveur Grist sait en général
// supprimer la ligne ; quand son API ne le permet pas (constat 1.7.22),
// la ligne est vidée de son membre et quitte la composition, comme une
// coquille masquée par l'interface.
export function supprimeParticipation(ctx, participation) {
  const { store } = ctx;
  const nom = nomMembre(store, participation.fields.Membre);
  modal("Supprimer la participation",
    h("div", {},
      h("p", { style: "margin-top:0" },
        "La participation de " + nom + " va être supprimée du document. Cette action est irréversible."),
      h("p", { class: "muted petit" },
        "Si le serveur ne sait pas supprimer la ligne, elle sera vidée et n'apparaîtra plus dans la composition.")),
    [{
      libelle: "Supprimer définitivement",
      fait: async () => {
        if (!await ctx.api.supprime("Participations", participation.id)) {
          await ctx.api.update("Participations", participation.id, {
            Membre: null, Role: "", Present: false,
            Recusation: "", Remplace: null, Audience_entiere: false,
          });
        }
        await ctx.recharge();
        annonce("Participation supprimée.");
      },
    }]);
}
