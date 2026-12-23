// La procédure disciplinaire : ce que les textes prévoient (portage v1).
//
// Source de vérité de tout ce qui dépend de la procédure : nom des organes,
// composition attendue (collèges et effectifs), instruction, autorités
// compétentes, délais, sanctions, prescription et effacement. Les contrôles
// de régularité (controles.js), la fiche de section (parametres.js) et
// l'aide intégrée (aide.js) lisent tous ici, de sorte qu'une correction
// juridique n'a qu'un seul endroit à toucher.
//
// L'outil est resserré sur l'enseignement supérieur agricole public : les
// établissements mentionnés à l'article D.812-1 du code rural et de la
// pêche maritime. Deux étages à ne pas confondre :
//
//  1. la **procédure** dépend du public (usagers / enseignants-chercheurs).
//     Le code rural renvoie au code de l'éducation :
//       - usagers : l'article R.812-24-1 vise les articles R.811-12 à
//         R.811-40 du code de l'éducation, à l'exception notamment des
//         articles R.811-13-2, R.811-14 à R.811-20 et R.811-28, sous
//         réserve des adaptations qu'il énumère ;
//       - enseignants-chercheurs : l'article R.812-24-8 vise les articles
//         R.712-11 à R.712-45 du code de l'éducation, hors les articles
//         qu'il écarte ;
//  2. la **composition** relève du ministère chargé de l'agriculture :
//       - R.812-24-3 à R.812-24-7 (usagers) ;
//       - R.812-24-9 à R.812-24-16 (enseignants-chercheurs).
//
// Les voies de recours ne sont décrites ici que par leur nom, le corps
// devant lequel se forme le recours d'une décision : le juge administratif
// pour les usagers, le CNESERAAV pour les enseignants-chercheurs. Ce que
// l'outil produit, ce sont des actes de premier ressort.

export const REGIME_USAGERS = "Usagers";
export const REGIME_EC = "Enseignants-chercheurs";

export const PORTEE_ETABLISSEMENT = "Établissement";
export const PORTEE_ECOLE_INTERNE = "École interne";
export const PORTEE_COMMUNE = "Commune";
export const PORTEES = [PORTEE_ETABLISSEMENT, PORTEE_ECOLE_INTERNE, PORTEE_COMMUNE];

/* ------------------------------------------------------------------ */
/* Voies de recours                                                    */
/* ------------------------------------------------------------------ */

export const RECOURS_CNESERAAV = "CNESERAAV";
export const RECOURS_TRIBUNAL_ADMINISTRATIF = "Tribunal administratif";

export const JURIDICTIONS_RECOURS = {
  [RECOURS_CNESERAAV]: {
    court: "CNESERAAV",
    nom: "Conseil national de l'enseignement supérieur et de la recherche agricole, alimentaire et vétérinaire",
    devant: "le Conseil national de l'enseignement supérieur et de la recherche agricole, alimentaire et vétérinaire (CNESERAAV)",
  },
  [RECOURS_TRIBUNAL_ADMINISTRATIF]: {
    court: "Tribunal administratif",
    nom: "tribunal administratif compétent dans le ressort duquel se trouve le siège de l'établissement",
    devant: "le tribunal administratif compétent dans le ressort duquel se trouve le siège de l'établissement",
  },
};

/**
 * La juridiction devant laquelle se forme le recours contre une décision de
 * la section. Elle suit le public : tribunal administratif pour un usager,
 * CNESERAAV pour un enseignant-chercheur. Le recours ne se forme que contre
 * la décision qui y ouvre droit : une sanction ou l'abandon des poursuites
 * (voir estSusceptibleDeRecours, schema.js). Aucune autre décision, ni
 * aucune ordonnance du président, n'est susceptible de recours.
 */
export function juridictionRecours(section) {
  const d = procedure(section);
  const cle = d.recours;
  const j = JURIDICTIONS_RECOURS[cle] || JURIDICTIONS_RECOURS[RECOURS_TRIBUNAL_ADMINISTRATIF];
  return { cle, ...j };
}

/* ------------------------------------------------------------------ */
/* Collèges                                                            */
/* ------------------------------------------------------------------ */

/**
 * Les collèges nommés par les textes. Les clés sont celles qu'emploient les
 * compositions attendues ; les libellés sont ceux de la colonne
 * Membres.College du modèle v3.
 */
export const COLLEGES = {
  professeurs: { label: "Professeurs", agri: "professeurs de l'enseignement supérieur agricole ou directeurs de recherche" },
  maitres: { label: "Maîtres de conférences", agri: "maîtres de conférences de l'enseignement supérieur agricole ou chargés de recherche" },
  enseignants: { label: "Autres personnels exerçant des fonctions d'enseignement", agri: "personnels exerçant des fonctions d'enseignement" },
  personnels: { label: "Personnels administratifs et techniques", agri: "représentants BIATSS et de recherche" },
  usagers: { label: "Usagers", agri: "usagers" },
};

/** Clé de collège d'après le libellé porté par Membres.College (v3). */
const COLLEGE_PAR_LIBELLE = {
  "Professeur": "professeurs",
  "Professeur ou directeur de recherche": "professeurs",
  "Maître de conférences ou chargé de recherche": "maitres",
  "Personnel exerçant des fonctions d'enseignement": "enseignants",
  "Représentant BIATSS et recherche": "personnels",
  "Représentant des usagers": "usagers",
};

/** Collège d'un membre de section, d'après son libellé de collège. */
export function collegeDe(membre) {
  const label = String(membre?.fields?.College || membre?.College || "").trim();
  return COLLEGE_PAR_LIBELLE[label] || null;
}

/**
 * Libellés v3 (Membres.College) des collèges attendus, par régime : la
 * confrontation de la fiche de section affiche les intitulés que les
 * textes emploient pour chaque public.
 */
export const LIBELLES_COLLEGES_V3 = {
  [REGIME_USAGERS]: {
    professeurs: "Professeur",
    enseignants: "Personnel exerçant des fonctions d'enseignement",
    personnels: "Représentant BIATSS et recherche",
    usagers: "Représentant des usagers",
  },
  [REGIME_EC]: {
    professeurs: "Professeur ou directeur de recherche",
    maitres: "Maître de conférences ou chargé de recherche",
    enseignants: "Personnel exerçant des fonctions d'enseignement",
  },
};

/** Collège d'une personne mise en cause, déduit de son corps. */
export function collegeDuCorps(corps) {
  const c = String(corps || "").toLowerCase();
  if (!c) return null;
  if (c.includes("professeur des universités") || c.includes("professeur de l'enseignement supérieur agricole") || c.includes("directeur de recherche")) return "professeurs";
  if (c.includes("maître de conférences") || c.includes("maitre de conferences") || c.includes("chargé de recherche") || c.includes("charge de recherche")) return "maitres";
  if (c.startsWith("professeur agrégé") || c.startsWith("professeur certifié") || c.includes("enseignant associé") || c.includes("ingénieur")) return "enseignants";
  if (c.includes("administratif") || c.includes("bibliothèque") || c.includes("biatss")) return "personnels";
  return null;
}

/* ------------------------------------------------------------------ */
/* Composition                                                         */
/* ------------------------------------------------------------------ */

const membres = (n, label) => ({ n, label });

function composition({ section, formation, formationParGrade = null, note = "" }) {
  return { section, formation, formationParGrade, note };
}

/* ------------------------------------------------------------------ */
/* Textes                                                              */
/* ------------------------------------------------------------------ */

const T = {
  usagersA: "Article R.811-11 et suivants du code de l'éducation",
  usagersSanctions: "Article R.811-13-1 du code de l'éducation",
  ecProcedure: "Articles R.712-11 à R.712-45 du code de l'éducation",
  ecSanctions: "Articles L.952-8 et L.952-9 du code de l'éducation",
  agriUsagers: "Article R.812-24-1 du code rural et de la pêche maritime",
  agriUsagersManquements: "Article R.812-24-2 du code rural et de la pêche maritime",
  agriUsagersComposition: "Articles R.812-24-3 à R.812-24-7 du code rural et de la pêche maritime",
  agriEc: "Article R.812-24-8 du code rural et de la pêche maritime",
  agriEcComposition: "Articles R.812-24-9 à R.812-24-16 du code rural et de la pêche maritime",
  cgfp: "Article L.532-2 du code général de la fonction publique",
};

/** Ce que chaque texte fonde, en quelques mots. */
const OBJET_DES_TEXTES = {
  [T.usagersA]: "Champ de la procédure et manquements des usagers",
  [T.usagersSanctions]: "Sanctions applicables aux usagers, et effacement",
  [T.ecProcedure]: "Champ de la procédure applicable aux enseignants-chercheurs",
  [T.ecSanctions]: "Sanctions applicables aux enseignants-chercheurs",
  [T.agriUsagers]: "Champ de la procédure dans les établissements agricoles",
  [T.agriUsagersManquements]: "Manquements des usagers, établissements agricoles",
  [T.agriUsagersComposition]: "Composition de la commission de discipline, établissements agricoles",
  [T.agriEc]: "Champ de la procédure applicable aux enseignants-chercheurs, établissements agricoles",
  [T.agriEcComposition]: "Composition de la section, établissements agricoles",
  [T.cgfp]: "Prescription de l'action disciplinaire",
};

/** L'objet d'un texte de référence, ou "" s'il n'est pas catalogué. */
export function objetDuTexte(ref) {
  return OBJET_DES_TEXTES[ref] || "";
}

/* ------------------------------------------------------------------ */
/* Descripteurs                                                        */
/* ------------------------------------------------------------------ */

function baseUsagers() {
  return {
    code: "agri-usagers",
    public: REGIME_USAGERS,
    organe: "Section disciplinaire du conseil d'administration",
    formation: "Commission de discipline",
    instruction: {
      mode: "rapporteur",
      libelle: "Rapport d'instruction",
      rapporteur: "Désigné par le président de la section parmi les trois premiers collèges",
      rapporteurAdjoint: "Membre du collège des usagers",
      // L'instruction ne peut excéder deux mois, à compter de la décision de
      // désignation des rapporteurs, c'est la désignation qui ouvre
      // l'instruction.
      delaiMois: 2,
      delaiDepuis: "designation",
      delaiDesignation: "des rapporteurs",
      delaiTexte: "L'instruction ne peut excéder deux mois ; ce délai court à compter de la date de la décision de désignation des rapporteurs.",
      texte: T.agriUsagersComposition,
    },
    composition: composition({
      section: [membres(4, "professeurs"), membres(4, "personnels exerçant des fonctions d'enseignement"), membres(2, "personnels administratifs et techniques"), membres(10, "usagers")],
      formation: [membres(2, "professeurs"), membres(2, "personnels exerçant des fonctions d'enseignement"), membres(1, "personnels administratifs et techniques"), membres(5, "usagers")],
      note: "La commission de discipline comprend dix membres : le président de la section, qui la préside, un membre du collège des professeurs, deux du collège des enseignants, un du collège des personnels et cinq usagers.",
    }),
    quorum: {
      regle: "La commission délibère si la moitié au moins de ses membres est présente.",
      detail: "Le nombre de représentants des usagers ne peut être supérieur à celui des représentants des enseignants.",
    },
    // Le plafond des représentants des usagers est celui de l'article
    // R.811-32. Il ne vaut pas pour la commission de discipline des
    // établissements agricoles, dont la composition (R.812-24-6) comprend
    // cinq usagers pour quatre enseignants : le code rural tient cette
    // composition de son propre texte.
    quotaUsagers: false,
    autorites: {
      poursuites: "Le directeur général ou le directeur de l'établissement",
      notification: "Le président de la section disciplinaire",
      copie: "Le ministre chargé de l'agriculture (en lieu et place du recteur de région académique)",
    },
    delais: { convocationJours: 15, consultationDossierJours: 10, entretienJours: 8, reponseJours: 15 },
    voieR81140: true,
    recours: RECOURS_TRIBUNAL_ADMINISTRATIF,
    prescription: { applicable: false, annees: 0, texte: "", base: "" },
    effacement: {
      annees: 3,
      sanctions: "L'avertissement, le blâme et la mesure de responsabilisation",
      texte: T.usagersSanctions,
      detail: "Sans nouvelle sanction pendant trois ans, ces sanctions sont effacées du dossier.",
    },
    sanctionsTexte: T.usagersSanctions,
    manquementsTexte: T.agriUsagersManquements,
    textes: [T.agriUsagers, T.agriUsagersComposition, T.usagersA, T.usagersSanctions],
  };
}

function baseEC() {
  return {
    code: "agri-ec",
    public: REGIME_EC,
    organe: "Section disciplinaire du conseil d'administration",
    formation: "Formation de jugement",
    instruction: {
      mode: "commission",
      libelle: "Commission d'instruction",
      membres: 2,
      rapporteur: "L'un des deux membres de la commission d'instruction",
      rapporteurAdjoint: "",
      // Le rapport est remis dans un délai de quatre mois à compter de la
      // décision de désignation de la commission d'instruction, c'est elle
      // qui ouvre l'instruction, et non la saisine.
      delaiMois: 4,
      delaiDepuis: "designation",
      delaiDesignation: "de la commission d'instruction",
      delaiTexte: "Le rapport d'instruction est remis dans un délai de quatre mois à compter de la date de la décision de désignation de la commission d'instruction.",
      texte: T.agriEcComposition,
    },
    composition: composition({
      section: [membres(6, "professeurs ou directeurs de recherche"), membres(4, "maîtres de conférences ou chargés de recherche"), membres(2, "personnels exerçant des fonctions d'enseignement")],
      formation: null,
      formationParGrade: {
        professeurs: [membres(6, "professeurs ou directeurs de recherche")],
        maitres: [membres(4, "professeurs ou directeurs de recherche"), membres(4, "maîtres de conférences ou chargés de recherche")],
        enseignants: [membres(1, "professeur (présidence)"), membres(1, "maître de conférences ou chargé de recherche"), membres(2, "personnels exerçant des fonctions d'enseignement")],
      },
      note: "La formation de jugement dépend du corps de la personne poursuivie : six membres pour un professeur ou un directeur de recherche, huit pour un maître de conférences ou un chargé de recherche, quatre pour un autre enseignant.",
    }),
    quorum: {
      regle: "La formation délibère si trois au moins de ses membres, dont le président, sont présents.",
      detail: "Le quorum se mesure sur les membres appelés à siéger.",
    },
    autorites: {
      poursuites: "Le directeur général ou le directeur de l'établissement",
      notification: "Le président de la section disciplinaire",
      copie: "Le ministre chargé de l'agriculture (en lieu et place du recteur de région académique)",
    },
    delais: { convocationJours: 15, consultationDossierJours: 0, entretienJours: 0, reponseJours: 0 },
    voieR81140: false,
    recours: RECOURS_CNESERAAV,
    prescription: {
      applicable: true,
      annees: 3,
      texte: T.cgfp,
      base: "à compter du jour où l'administration a eu une connaissance effective des faits",
      detail: "Les poursuites pénales interrompent ce délai jusqu'à la décision définitive de classement, de non-lieu ou d'acquittement.",
    },
    effacement: {
      annees: 3,
      sanctions: "Le blâme et le rappel à l'ordre",
      texte: T.ecProcedure,
      detail: "L'effacement est automatique au bout de trois ans, si aucune autre sanction n'est intervenue.",
    },
    sanctionsTexte: T.ecSanctions,
    manquementsTexte: "",
    textes: [T.agriEc, T.agriEcComposition, T.ecProcedure, T.ecSanctions],
  };
}

/**
 * Descripteur de procédure applicable à une section v3 : le régime suit
 * Sections.Type (Usagers / Enseignants-chercheurs), la portée suit
 * Sections.Portee (Établissement / École interne / Commune, Établissement
 * par défaut). Une section incomplète est lue comme une section
 * d'établissement d'usagers.
 */
export function procedure(section) {
  const public_ = section?.fields?.Type === REGIME_EC || section?.Type === REGIME_EC ? REGIME_EC : REGIME_USAGERS;
  let portee = section?.fields?.Portee || section?.Portee || PORTEE_ETABLISSEMENT;
  if (!PORTEES.includes(portee)) portee = PORTEE_ETABLISSEMENT;
  const d = public_ === REGIME_EC ? baseEC() : baseUsagers();
  d.portee = portee;
  // La section disciplinaire est instituée auprès du conseil de
  // l'établissement ; dans une école interne, auprès du conseil de l'école
  // interne : c'est lui que nomme l'organe compétent.
  if (portee === PORTEE_ECOLE_INTERNE) {
    d.organe = "Section disciplinaire du conseil d'école interne";
  }
  // Les textes prévoient qu'une section soit instituée au sein d'une école
  // interne, ou commune à plusieurs établissements : la composition
  // affichée reste alors celle de la section d'établissement, que le texte
  // instituant la section peut adapter.
  if (portee === PORTEE_ECOLE_INTERNE || portee === PORTEE_COMMUNE) {
    d.composition.note = d.composition.note + " La section relève d'un texte propre (école interne ou section commune) : la composition retenue ici est celle de la section d'établissement, à adapter s'il en dispose autrement.";
  }
  return d;
}

/** Libellé de l'organe disciplinaire d'une section. */
export function libelleOrgane(section) {
  return procedure(section).organe;
}

/** Nom de la formation appelée à juger, dans le vocabulaire de la procédure. */
export function libelleFormation(section) {
  return procedure(section).formation;
}

/** L'affaire suit-elle la procédure simplifiée de l'article R.811-40 ? */
export function suitProcedureR811_40(affaire) {
  return (affaire?.fields?.Procedure || affaire?.Procedure) === "Simplifiée (R. 811-40)";
}

/* ------------------------------------------------------------------ */
/* Aide à la lecture de la composition                                 */
/* ------------------------------------------------------------------ */

function libelleCollege(cle) {
  const c = COLLEGES[cle];
  return c ? (c.agri || c.label) : cle;
}

function phraseComposition(liste) {
  const parties = (liste || []).map((m) => libelleCollege(cleCollegeAttendu(m.label) || m.label) + " (" + m.n + ")");
  if (parties.length <= 1) return parties.join("");
  return parties.slice(0, -1).join(", ") + " et " + parties.slice(-1)[0];
}

/** Clé de collège d'un poste de composition, par mot-clé, dans l'ordre. */
const COLLEGE_PAR_MOTIF = [
  [/magistrat/i, "magistrat"],
  [/personnalité extérieure/i, "exterieur"],
  [/représentants? de l'administration/i, "administration"],
  [/exerçant des fonctions d'enseignement/i, "enseignants"],
  [/personnels? administratifs?|biatss/i, "personnels"],
  [/usagers?/i, "usagers"],
  [/maîtres? de conférences?|chargés? de recherche/i, "maitres"],
  [/professeurs?/i, "professeurs"],
];

function cleCollegeAttendu(label) {
  for (const [re, cle] of COLLEGE_PAR_MOTIF) if (re.test(String(label))) return cle;
  return null;
}

/**
 * Composition attendue, en clair, pour une section donnée : les phrases
 * que l'interface affiche (fiche de section, contrôles), les listes
 * structurées que la confrontation lit (attendu par collège), et la
 * formation selon le grade pour les enseignants-chercheurs.
 */
export function compositionAttendue(section) {
  const d = procedure(section);
  const c = d.composition;
  const avecCle = (liste) => (liste || []).map((m) => ({ n: m.n, label: m.label, cle: cleCollegeAttendu(m.label) }));
  return {
    section: c.section ? phraseComposition(c.section) : "",
    sectionListe: avecCle(c.section),
    formation: c.formation ? phraseComposition(c.formation) : "",
    formationListe: avecCle(c.formation),
    formationParGrade: c.formationParGrade || null,
    note: c.note || "",
    quorum: d.quorum,
  };
}

/** Effectif total attendu pour la formation appelée à juger une affaire. */
export function effectifFormation(section, collegeMisEnCause) {
  const d = procedure(section);
  const c = d.composition;
  if (c.formation) return c.formation.reduce((s, m) => s + m.n, 0);
  if (c.formationParGrade) {
    const liste = c.formationParGrade[collegeMisEnCause] || c.formationParGrade.enseignants;
    return (liste || []).reduce((s, m) => s + m.n, 0);
  }
  return 0;
}

/* ------------------------------------------------------------------ */
/* Notice de procédure                                                 */
/* ------------------------------------------------------------------ */

/**
 * Explication de la procédure applicable, prête à afficher : les mêmes
 * blocs servent à la page Aide et au rappel affiché dans une affaire.
 * Les textes cités sont ceux qui fondent chaque point.
 */
export function noticeProcedure(section) {
  const d = procedure(section);
  const comp = compositionAttendue(section);
  const blocs = [];

  blocs.push({
    titre: "Organes",
    items: [
      "Section compétente : " + d.organe + ".",
      "Formation appelée à juger : " + d.formation + ".",
      "Composition de la section : " + comp.section + ".",
      comp.formation ? "Composition de la formation : " + comp.formation + "." : comp.note,
    ],
  });

  blocs.push({
    titre: "Instruction",
    items: d.instruction.mode === "commission"
      ? [
          "L'affaire est instruite par une " + d.instruction.libelle.toLowerCase() + " de " + d.instruction.membres + " membres, dont l'un est le rapporteur.",
          d.instruction.rapporteur + ".",
          "Le rapport est remis dans un délai de quatre mois à compter de la décision de désignation de la commission d'instruction ; il est transmis aux parties quinze jours francs au moins avant l'audience.",
        ]
      : [
          "L'affaire est instruite par un rapporteur, assisté d'un rapporteur adjoint.",
          "Rapporteur : " + d.instruction.rapporteur + ".",
          "Rapporteur adjoint : " + d.instruction.rapporteurAdjoint + ".",
          "L'instruction ne peut excéder deux mois à compter de la décision de désignation des rapporteurs ; le rapport et les pièces sont tenus à disposition pendant au moins dix jours avant la séance.",
        ],
  });

  blocs.push({
    titre: "Saisine et poursuites",
    items: [
      "Engage les poursuites : " + d.autorites.poursuites + ".",
      "Notifie la décision : " + d.autorites.notification + ".",
      "Copie : " + d.autorites.copie + ".",
    ],
  });

  blocs.push({
    titre: "Délais",
    items: [
      "Convocation à la séance : " + d.delais.convocationJours + " jours au moins avant la date.",
      d.delais.consultationDossierJours ? "Consultation du dossier et du rapport : " + d.delais.consultationDossierJours + " jours au moins avant la séance." : "",
      d.delais.entretienJours ? "Procédure de l'article R.811-40 : convocation à l'entretien " + d.delais.entretienJours + " jours au moins avant, puis " + d.delais.reponseJours + " jours pour accepter ou refuser la proposition." : "",
      d.prescription.applicable
        ? "Prescription : " + d.prescription.annees + " ans " + d.prescription.base + " (" + d.prescription.texte + "). " + d.prescription.detail
        : "Aucune prescription : l'action disciplinaire peut être engagée à tout moment, même plusieurs années après les faits. Ce qui s'efface au bout de trois ans, c'est la sanction elle-même lorsqu'elle figure parmi celles que la loi vise.",
      "Effacement : " + d.effacement.sanctions + ", " + d.effacement.detail.toLowerCase(),
    ].filter(Boolean),
  });

  blocs.push({
    titre: "Voies de traitement",
    items: [
      d.voieR81140
        ? "Deux voies : la procédure devant la section (avec instruction), ou la procédure de l'article R.811-40, une alternative à l'instruction, sans rapporteur ni rapport."
        : "Une seule voie : la procédure devant la section, avec instruction. L'article R.811-40 n'est pas applicable aux sections d'enseignants-chercheurs.",
    ],
  });

  const recours = juridictionRecours(section);
  blocs.push({
    titre: "Voies de recours",
    items: [
      "Recours contre la décision : devant " + recours.devant + ", dans un délai de deux mois à compter de la notification.",
      "Seule une décision prononçant une sanction ou l'abandon des poursuites peut faire l'objet d'un recours. Aucune autre décision (un classement, une relaxe, une mesure avant dire droit : report, supplément d'instruction, expertise) et aucune ordonnance du président, acte préparatoire, ne peut être contestée.",
    ],
  });

  blocs.push({
    titre: "Textes de référence",
    items: d.textes.map((ref) => {
      const objet = objetDuTexte(ref);
      return objet ? objet + " : " + ref : ref;
    }),
  });

  return {
    code: d.code,
    titre: (d.public === REGIME_EC ? "Enseignants-chercheurs" : "Usagers") + ", établissement agricole" +
      (d.portee === PORTEE_ECOLE_INTERNE ? " — section d'école interne" : d.portee === PORTEE_COMMUNE ? " — section commune à plusieurs établissements" : ""),
    sousTitre: d.organe,
    blocs,
  };
}

/** Les deux procédures, pour la page Aide. */
export function noticesProcedures() {
  const sections = [
    { fields: { Type: REGIME_USAGERS, Portee: PORTEE_ETABLISSEMENT } },
    { fields: { Type: REGIME_EC, Portee: PORTEE_ETABLISSEMENT } },
  ];
  return sections.map((s) => {
    const n = noticeProcedure(s);
    n.groupe = s.fields.Type === REGIME_EC ? "Enseignants-chercheurs" : "Usagers";
    return n;
  });
}
