// Contrôles de régularité (portage v1, modèle v3).
//
// Les points à vérifier avant de tenir une séance ou de notifier une
// décision. La connaissance juridique — organes, composition, instruction,
// délais, prescription — vit dans procedure.js ; ce module en tire ce qui
// se vérifie affaire par affaire. Tous les contrôles sont indicatifs : ils
// signalent, ils ne bloquent jamais. Un contrôle a l'un de ces statuts :
//
//  - ok : la condition est remplie ;
//  - alerte : une règle paraît méconnue (à corriger) ;
//  - manquant : la donnée nécessaire n'est pas renseignée ;
//  - info : remarque de contexte, sans incidence sur la régularité.

import { fmtDate, joursRestes } from "./ui.js";
import { estSusceptibleDeRecours, TYPES_SEANCE_COLLEGE } from "../schema.js";
import {
  procedure,
  compositionAttendue,
  collegeDe,
  collegeDuCorps,
  libelleFormation,
  juridictionRecours,
  suitProcedureR811_40,
  REGIME_EC,
} from "./procedure.js";

export const STATUTS = { ok: "ok", alerte: "alerte", manquant: "manquant", info: "info" };

export const LIBELLE_STATUT_CONTROLE = {
  ok: "Conforme",
  alerte: "À corriger",
  manquant: "À compléter",
  info: "Pour information",
};

/** Couleur de pastille d'un statut (classes badge existantes). */
export const CLASSE_STATUT_CONTROLE = {
  ok: "controle-ok",
  alerte: "controle-alerte",
  manquant: "controle-manquant",
  info: "controle-info",
};

function controle(code, libelle, statut, detail) {
  return { code, libelle, statut, detail };
}

/** Compte des contrôles non satisfaits (alertes et données manquantes). */
export function controlesEnDefaut(controles) {
  return controles.filter((x) => x.statut === STATUTS.alerte || x.statut === STATUTS.manquant).length;
}

/** Seuil réglable : table Catalogues, catégorie Paramètre, repli défaut. */
export function parametreNumerique(store, cle, defaut) {
  const ligne = store.table("Catalogues").find((r) =>
    r.fields.Categorie === "Paramètre" && r.fields.Cle === cle);
  const v = Number(ligne && ligne.fields.Valeur);
  return Number.isFinite(v) && v > 0 ? v : defaut;
}

/* ------------------------------------------------------------------ */
/* Échéance d'instruction (date butoir)                                 */
/* ------------------------------------------------------------------ */

// Les actes qui ouvrent ou prolongent l'instruction : la désignation des
// rapporteurs (usagers, R.812-24-6 / R.811-29), la désignation de la
// commission d'instruction (enseignants-chercheurs, R.712-33 transposé),
// le supplément d'instruction. Chacun porte une échéance dérivée (colonne
// Echeance) : la plus récente prime — un supplément d'instruction recule
// le terme, quelle que soit la voie.
const ACTES_INSTRUCTION = ["Désignation du rapporteur", "Commission d'instruction", "Supplément d'instruction"];
const ACTES_OUVERTURE = ["Désignation du rapporteur", "Commission d'instruction"];

/**
 * La date butoir de l'instruction d'une affaire : l'échéance dérivée de
 * l'acte qui l'a ouverte ou prolongée en dernier lieu. Renvoie
 * { butoir, origine, jours } ou null si aucune instruction n'est ouverte.
 */
export function butoirInstruction(store, affaire) {
  const actes = store.actes(affaire.id)
    .filter((a) => ACTES_INSTRUCTION.includes(a.fields.Type) && a.fields.Echeance)
    .sort((a, b) => String(b.fields.Date || "").localeCompare(String(a.fields.Date || "")) || b.id - a.id);
  if (!actes.length) return null;
  const origine = actes[0];
  return {
    butoir: origine.fields.Echeance,
    origine,
    prolongee: origine.fields.Type === "Supplément d'instruction",
    jours: joursRestes(origine.fields.Echeance),
  };
}

/** L'instruction est-elle ouverte (désignation produite) ? */
export function instructionOuverte(store, affaire) {
  return store.actes(affaire.id).some((a) => ACTES_OUVERTURE.includes(a.fields.Type));
}

/* ------------------------------------------------------------------ */
/* États d'avancement                                                  */
/* ------------------------------------------------------------------ */

const ETATS_AVANCES = [
  "Instruction", "Examen", "Délibéré", "Décision rendue", "Homologation",
  "Notifiée", "Audience", "Rapport reçu", "Appel", "Terminée",
];

function estAvancee(affaire) {
  return ETATS_AVANCES.includes(affaire.fields.Etat);
}

/* ------------------------------------------------------------------ */
/* Contrôles                                                           */
/* ------------------------------------------------------------------ */

/**
 * Les points à vérifier avant de tenir une séance ou de notifier une
 * décision. Les seuils vivent dans Catalogues (Paramètre) ; la composition
 * attendue et les délais viennent de procedure.js, donc de la section de
 * l'affaire.
 */
export function controlesRegularite(store, affaire) {
  if (!affaire) return [];
  const f = affaire.fields;
  const section = f.Section ? store.parId("Sections", f.Section) : null;
  const d = procedure(section);
  const comp = compositionAttendue(section);
  const r811 = suitProcedureR811_40(affaire);
  const out = [];

  // 1. Prescription — ou son absence.
  if (!d.prescription.applicable) {
    out.push(controle("prescription", "Prescription", STATUTS.info,
      "Les poursuites engagées à l'égard d'un usager ne sont pas soumises à prescription. Le délai de trois ans n'efface que certaines sanctions du dossier : " +
      d.effacement.sanctions.toLowerCase() + "."));
  } else {
    out.push(controle("prescription", "Prescription", STATUTS.info,
      "L'action disciplinaire se prescrit par " + d.prescription.annees + " ans " + d.prescription.base +
      " (" + d.prescription.texte + "). Les poursuites pénales interrompent ce délai. La date de connaissance des faits n'est pas suivie dans Cérès : la prescription se vérifie au dossier."));
  }

  // 2. Composition de la formation appelée à juger (participations de
  // l'affaire, toutes séances d'examen confondues).
  const participations = store.table("Participations")
    .filter((p) => p.fields.Affaire === affaire.id && p.fields.Membre);
  const nomDe = (p) => {
    const m = store.parId("Membres", p.fields.Membre);
    return m ? ((m.fields.Civilite || "") + " " + (m.fields.Prenom || "") + " " + (m.fields.NOM || "")).trim() : "—";
  };
  if (!participations.length) {
    out.push(estAvancee(affaire)
      ? controle("composition", libelleFormation(section), STATUTS.manquant,
        "Aucun membre n'est désigné pour juger cette affaire. Composition attendue : " + (comp.formation || comp.section) + ".")
      : controle("composition", libelleFormation(section), STATUTS.info,
        "La formation n'est pas encore composée. Composition attendue : " + (comp.formation || comp.section) + "."));
  } else {
    const presidents = participations.filter((p) => p.fields.Role === "Président");
    const rapporteurs = participations.filter((p) => p.fields.Role === "Rapporteur");
    if (!presidents.length) {
      out.push(controle("president", "Présidence de la formation", STATUTS.alerte,
        "Aucun président de la formation n'est désigné."));
    } else {
      out.push(controle("president", "Présidence de la formation", STATUTS.ok,
        "Présidence : " + presidents.map(nomDe).join(", ") + "."));
    }

    // L'instruction : un rapporteur pour les usagers (avec un adjoint,
    // membre du collège des usagers), une commission d'instruction de deux
    // membres pour les enseignants-chercheurs. La désignation ouvre aussi le
    // délai d'instruction (voir le contrôle « Échéance d'instruction »).
    if (d.instruction.mode === "commission") {
      const designee = instructionOuverte(store, affaire);
      if (!designee) {
        out.push(estAvancee(affaire)
          ? controle("rinstruction", d.instruction.libelle, STATUTS.manquant,
            "La commission d'instruction n'est pas désignée : l'instruction est confiée à une commission de deux membres, dont l'un est rapporteur. Enregistrez l'acte « Commission d'instruction » pour ouvrir l'instruction et son délai.")
          : controle("rinstruction", d.instruction.libelle, STATUTS.info,
            "L'instruction sera confiée à une commission de deux membres, dont l'un est rapporteur. Elle se désignera par l'acte « Commission d'instruction »."));
      } else {
        out.push(controle("rinstruction", d.instruction.libelle, STATUTS.ok,
          "Commission d'instruction désignée : le rapport est remis dans un délai de quatre mois à compter de la désignation."));
      }
    } else if (!r811) {
      const designe = instructionOuverte(store, affaire) || rapporteurs.length > 0;
      if (!designe) {
        out.push(estAvancee(affaire)
          ? controle("rapporteur", "Rapport", STATUTS.alerte,
            "Aucun rapporteur n'est désigné : enregistrez l'acte « Désignation du rapporteur » pour ouvrir l'instruction et son délai.")
          : controle("rapporteur", "Rapport", STATUTS.info,
            "L'affaire sera instruite par un rapporteur, assisté d'un rapporteur adjoint (membre du collège des usagers)."));
      } else {
        out.push(controle("rapporteur", "Rapport", STATUTS.ok,
          "Rapporteur désigné : l'instruction ne peut excéder deux mois à compter de la désignation."));
      }
    }

    // Qui préside n'instruit pas : devant la commission de discipline, le
    // président ne peut être rapporteur de l'affaire (R.811-28) ; devant la
    // section d'enseignants-chercheurs, les membres de la formation de
    // jugement ne peuvent siéger dans la commission d'instruction
    // (R.712-32). Indicatif.
    if (d.instruction.mode !== "commission" && !r811) {
      const idsPresident = new Set(presidents.map((p) => p.fields.Membre));
      const doubles = rapporteurs.filter((p) => idsPresident.has(p.fields.Membre));
      if (doubles.length) {
        out.push(controle("president-rapporteur", "Président et rapport", STATUTS.alerte,
          doubles.map(nomDe).join(", ") + " : la personne qui préside la commission de discipline ne peut pas être rapporteur de l'affaire."));
      }
    }

    // Effectif de la formation : colonnes dérivées de l'acte « Séance »
    // (Commission_effectif, Effectif_attendu, Composition_conforme,
    // Quorum_commission), calculées par le document Grist. Seules les
    // séances de collège (formation qui délibère) portent composition et
    // quorum : un entretien R. 811-40 ou une séance d'instruction ne
    // relève pas de ces contrôles, même si l'affaire y est liée.
    const acteSeance = store.actes(affaire.id)
      .filter((a) => a.fields.Type === "Séance")
      .filter((a) => {
        const s = a.fields.Seance ? store.seance(a.fields.Seance) : null;
        return s && TYPES_SEANCE_COLLEGE.includes(s.fields.Type);
      })
      .pop() || null;
    if (acteSeance) {
      const attendu = acteSeance.fields.Effectif_attendu;
      const appeles = acteSeance.fields.Commission_effectif;
      if (attendu && appeles != null) {
        if (acteSeance.fields.Composition_conforme === false) {
          out.push(controle("effectif", "Effectif de la formation", STATUTS.alerte,
            appeles + " membre(s) appelé(s) à juger pour " + attendu + " attendu(s) — " + (comp.formation || comp.note)));
        } else if (acteSeance.fields.Composition_conforme === true) {
          out.push(controle("effectif", "Effectif de la formation", STATUTS.ok,
            appeles + " membre(s) appelé(s) à juger : conforme à la composition attendue (" + attendu + ")."));
        } else {
          out.push(controle("effectif", "Effectif de la formation", STATUTS.info,
            "L'effectif légal attendu n'est pas déterminé : le corps de la personne poursuivie n'est pas renseigné."));
        }
      }
      // Quorum, séance tenue : la moitié des membres appelés au moins,
      // président présent (R.812-24-21, R.811-32).
      const seance = acteSeance.fields.Seance ? store.seance(acteSeance.fields.Seance) : null;
      const passee = seance && seance.fields.Date && joursRestes(seance.fields.Date) < 0;
      if (passee && acteSeance.fields.Quorum_commission === false) {
        out.push(controle("quorum", "Quorum", STATUTS.alerte,
          "Le quorum n'était pas réuni à la séance du " + fmtDate(seance.fields.Date) + " : " + (comp.quorum?.regle || "").toLowerCase()));
      } else if (passee && acteSeance.fields.Quorum_commission === true) {
        out.push(controle("quorum", "Quorum", STATUTS.ok,
          "Quorum réuni à la séance du " + fmtDate(seance.fields.Date) + "."));
      }
    }

    // Mandats échus parmi les membres de la formation : un membre dont le
    // mandat est expiré reste en fonctions jusqu'à désignation des
    // successeurs (R.812-24-20), mais l'échéance se signale.
    const echus = [];
    const vus = new Set();
    for (const p of participations) {
      if (vus.has(p.fields.Membre)) continue;
      vus.add(p.fields.Membre);
      const m = store.parId("Membres", p.fields.Membre);
      if (m && m.fields.En_fonctions === false) echus.push(nomDe(p));
    }
    if (echus.length) {
      out.push(controle("mandat", "Mandat des membres", STATUTS.alerte,
        "Mandat échu : " + echus.join(", ") + ". Les membres restent en fonctions jusqu'à désignation des successeurs (R.812-24-20)."));
    }

    out.push(controle("composition-attendue", "Composition réglementaire", STATUTS.info,
      (libelleFormation(section) + " : " + (comp.formation || comp.section) + ". " + (comp.quorum?.regle || "")).trim()));
  }

  // 3. Voie de traitement : la procédure simplifiée de l'article R.811-40
  // est réservée aux usagers (R.812-24-1, 3°).
  if (r811) {
    if (d.public === REGIME_EC) {
      out.push(controle("voie", "Voie de traitement", STATUTS.alerte,
        "La procédure de l'article R.811-40 n'est pas prévue ici : elle est réservée aux sections compétentes à l'égard des usagers. Choisissez la procédure ordinaire, ou changez de section."));
    } else {
      out.push(controle("voie", "Voie de l'article R.811-40", STATUTS.info,
        "Procédure de reconnaissance des faits : elle tient lieu d'instruction, qui n'existe pas dans cette voie. La formation se prononce sur la proposition de sanction, sans rapport d'instruction ni audition de témoins."));
    }
  }

  // 4. L'instruction et son échéance : le délai court à compter de la
  // décision de désignation — deux mois devant les sections d'usagers,
  // quatre mois devant celles d'enseignants-chercheurs. Un supplément
  // d'instruction fixe une nouvelle date butoir, qui prime sur l'échéance
  // de la procédure.
  if (!r811) {
    const butoir = butoirInstruction(store, affaire);
    if (butoir) {
      const quand = fmtDate(butoir.butoir);
      const origine = butoir.prolongee ? ", prolongée par le supplément d'instruction" : "";
      const reste = butoir.jours;
      if (reste !== null && reste < 0) {
        out.push(controle("instruction", "Échéance d'instruction", STATUTS.alerte,
          "L'instruction devait être close le " + quand + origine + " : le délai est dépassé de " + (-reste) + " jour(s). Un supplément d'instruction fixe une nouvelle date butoir."));
      } else if (reste !== null && reste <= 15) {
        out.push(controle("instruction", "Échéance d'instruction", STATUTS.info,
          "L'instruction doit être close le " + quand + origine + " — dans " + reste + " jour(s). Un supplément d'instruction en fixe une plus lointaine si le rapport n'est pas en état."));
      } else {
        out.push(controle("instruction", "Échéance d'instruction", STATUTS.ok,
          ("Instruction à clore le " + quand + (reste !== null ? " — dans " + reste + " jour(s)" : "") + origine + ". " + d.instruction.delaiTexte).trim()));
      }
    } else if (estAvancee(affaire) && !instructionOuverte(store, affaire)) {
      out.push(controle("instruction", "Ouverture de l'instruction", STATUTS.manquant,
        "L'instruction n'est pas ouverte : le délai court à compter de la décision de désignation " + d.instruction.delaiDesignation + ", qui n'a pas été produite. Enregistrez l'acte de désignation pour que l'échéance se calcule."));
    }
  }

  // 5. Convocation et délai avant la séance.
  const acteSeanceExam = store.actes(affaire.id).filter((a) => a.fields.Type === "Séance").pop() || null;
  const seanceExam = acteSeanceExam && acteSeanceExam.fields.Seance ? store.seance(acteSeanceExam.fields.Seance) : null;
  const entretien = r811 && String(seanceExam?.fields.Type || "").includes("R. 811-40");
  const minimum = entretien
    ? parametreNumerique(store, "delai_entretien_r811_40_jours", 8)
    : parametreNumerique(store, "delai_convocation_jours", 15);
  const convocations = store.actes(affaire.id).filter((a) => a.fields.Type === "Convocation" && a.fields.Date);
  const convocation = convocations.length ? convocations[convocations.length - 1] : null;
  if (!seanceExam) {
    out.push(controle("convocation", "Convocation", STATUTS.info,
      "Aucune séance n'est encore planifiée : la convocation se dattera lorsqu'elle le sera."));
  } else if (!convocation) {
    out.push(controle("convocation", "Convocation", STATUTS.manquant,
      "L'affaire est inscrite à la séance du " + fmtDate(seanceExam.fields.Date) + ", mais aucune convocation n'est datée."));
  } else {
    const delai = Math.round((new Date(seanceExam.fields.Date) - new Date(convocation.fields.Date)) / 86400000);
    const libelle = entretien ? "Délai de l'entretien" : "Délai de convocation";
    if (delai < minimum) {
      out.push(controle("convocation", libelle, STATUTS.alerte,
        delai + " jour(s) entre la convocation et la séance : le minimum réglé est de " + minimum + " jours."));
    } else {
      out.push(controle("convocation", libelle, STATUTS.ok,
        delai + " jour(s) entre la convocation et la séance (minimum : " + minimum + ")."));
    }
  }

  // 6. Décision définitive — une seule par affaire. Les décisions avant
  // dire droit (report, supplément d'instruction, expertise) se saisissent
  // avec la nature « Décision interlocutoire » et ne comptent pas ici.
  const decisions = store.decisions(affaire.id);
  const definitives = decisions.filter((x) => x.fields.Nature === "Sanction" || x.fields.Nature === "Issue de procédure");
  if (definitives.length > 1) {
    out.push(controle("decision-unique", "Décision définitive", STATUTS.alerte,
      definitives.length + " décisions tranchant le fond sont enregistrées : une affaire ne peut comporter qu'une seule décision définitive. Les décisions avant dire droit (report, supplément d'instruction) se saisissent avec la nature « Décision interlocutoire »."));
  }

  // 7. Notification de la décision définitive.
  const definitive = definitives[0] || null;
  if (definitive) {
    if (!definitive.fields.Date_notification) {
      out.push(controle("notification", "Notification", STATUTS.info,
        "La décision est rendue mais non notifiée : la notification s'enregistre à la décision (date de notification), et l'acte « Notification » la trace dans la chronologie."));
    } else {
      out.push(controle("notification", "Notification", STATUTS.ok,
        "Décision notifiée le " + fmtDate(definitive.fields.Date_notification) + "."));
    }
  }

  // 8. Délai de recours — il ne court que contre la décision qui ouvre un
  // recours : une sanction, ou l'abandon des poursuites.
  const recours = store.table("Recours").filter((r) => r.fields.Affaire === affaire.id);
  if (definitive && estSusceptibleDeRecours(definitive.fields)) {
    const limite = definitive.fields.Fin_delai_appel;
    const enCours = recours.filter((r) => (r.fields.Issue || "En cours") === "En cours");
    if (enCours.length) {
      out.push(controle("recours", "Recours", STATUTS.info,
        recours.length + " recours formé(s), dont " + enCours.length + " en cours. L'affaire reste dans la file jusqu'à leur issue."));
    } else if (limite && joursRestes(limite) < 0) {
      out.push(controle("recours", "Délai de recours", STATUTS.ok,
        "Délai de recours expiré le " + fmtDate(limite) + " : aucun recours formé."));
    } else if (limite) {
      out.push(controle("recours", "Délai de recours", STATUTS.info,
        "Recours possible jusqu'au " + fmtDate(limite) + ", devant " + juridictionRecours(section).devant + "."));
    }
  }
  // Un recours ne se forme que contre la décision qui prononce une sanction
  // ou l'abandon des poursuites : aucune autre décision, et aucune
  // ordonnance, n'est susceptible de recours.
  const recoursSurNonSusceptible = decisions
    .filter((x) => !estSusceptibleDeRecours(x.fields))
    .filter((x) => recours.some((r) => r.fields.Decision === x.id));
  if (recoursSurNonSusceptible.length) {
    out.push(controle("recours-preparatoire", "Recours", STATUTS.alerte,
      "Un recours est enregistré contre une décision qui n'y ouvre pas droit : seules une décision prononçant une sanction ou l'abandon des poursuites peut être contestée. Aucune autre décision, et aucune ordonnance, n'est susceptible de recours."));
  }

  // 9. Les actes rendus — leurs visas. Une décision comme une ordonnance
  // visent les codes applicables et la saisine de la section : le contrôle
  // cherche « Vu » dans la feuille de style, la trame et le texte figé.
  const sansBalisage = (texte) => String(texte || "").replace(/<[^>]*>/g, " ");
  const actesRendus = store.documents(affaire.id).filter((doc) => {
    const trame = doc.fields.Trame ? store.parId("Trames", doc.fields.Trame) : null;
    const format = trame && trame.fields.Format ? store.parId("Formats", trame.fields.Format) : null;
    return ["Décision", "Ordonnance"].includes(String(format?.fields.Categorie || ""));
  });
  if (actesRendus.length) {
    const sansVisa = actesRendus.filter((doc) => {
      const trame = doc.fields.Trame ? store.parId("Trames", doc.fields.Trame) : null;
      const format = trame && trame.fields.Format ? store.parId("Formats", trame.fields.Format) : null;
      const texte = sansBalisage([format?.fields.Feuille_de_style, trame?.fields.Template_contenu, doc.fields.Contenu].join(" "));
      return texte.trim() && !/\bVu\b/.test(texte);
    });
    if (sansVisa.length) {
      const noms = sansVisa.map((doc) => {
        const trame = doc.fields.Trame ? store.parId("Trames", doc.fields.Trame) : null;
        return trame?.fields.Nom || "document";
      });
      out.push(controle("visas", "Visas de l'acte", STATUTS.alerte,
        [...new Set(noms)].join(", ") + " : l'acte rendu ne vise aucun texte. Une ordonnance comme une décision visent le code rural et de la pêche maritime dans un établissement agricole (ou le code de l'éducation transposé), et la saisine de la section."));
    } else {
      out.push(controle("visas", "Visas de l'acte", STATUTS.ok,
        actesRendus.length > 1 ? "Les " + actesRendus.length + " actes rendus portent leurs visas." : "L'acte rendu porte ses visas."));
    }
  }

  return out;
}
