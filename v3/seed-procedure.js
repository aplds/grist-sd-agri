// Configuration procédurale (phase 2) : machine à états déclarative
// et documents attendus par acte.
//
// Les deux tables ci-dessous sont des DONNÉES, pas du code : un établissement
// peut adapter les libellés, l'ordre ou les documents attendus sans toucher
// au moteur. Chaque ligne porte son fondement (décret n° 2026-79 du
// 12 février 2026 : R. 812-24-1 et s. code rural, transposant R. 811-12 et s.
// et R. 712-11 et s. du code de l'éducation).
//
// Voies : trois procédures — ordinaire usagers, simplifiée R. 811-40
// (usagers), ordinaire enseignants-chercheurs. L'appel devant le CNESERAAV
// reste hors périmètre : la voie s'arrête à la transmission du dossier au
// greffe, dernier geste tracé.

export const VOIES = [
  "Usagers — Ordinaire",
  "Usagers — Simplifiée (R. 811-40)",
  "Enseignants-chercheurs — Ordinaire",
];

export const CONDITIONS_DOC = [
  "Toujours",
  "Si fraude au sens de R. 811-12",
  "Si faits 3° à 5°",
  "Si faits 3° ou 4° (victimes)",
  "Si faits de violence, antisémitisme, racisme, discrimination ou haine",
  "Si renvoi demandé",
  "Si récusation demandée",
  "Si membre remplacé",
  "Si abstention d'un membre",
  "Si audition de témoins",
  "Si absence du poursuivi",
  "Si absence justifiée du poursuivi",
  "Si sanction acceptée",
  "Si sanction prononcée",
  "Si mesure de responsabilisation",
  "Si exclusion envisagée",
  "Si exécution immédiate décidée",
  "Si appel",
];

// ---------- Machine à états ----------
// Une ligne par étape : l'état d'une affaire est le libellé de l'étape
// déclenchée par le DERNIER acte daté (lecture chronologique, schema.js) ;
// l'étape initiale sert d'état par défaut quand aucun acte n'existe encore.
// Les étapes marquées optionnelles (l'appel, le supplément, le renvoi)
// sont sautées par « prochaine action » — sauf le renvoi, qui boucle vers
// l'étape visée par son retour (colonne Retour_vers : nouvel examen).
// Les ordres vont de dix en dix : la place entre les étapes permet
// d'insérer sans renuméroter (la colonne Ordre est entière).

const ETAPES_USAGERS_ORDINAIRE = [
  ["Pré-saisine", "Signalement", 10, false,
    "Signalement ou PV de fraude reçu ; l'affaire n'est pas encore portée devant la section. R. 811-12, R. 812-24-2."],
  ["Poursuite décidée", "Décision de poursuite", 20, false,
    "R. 811-25 : décision du dirigeant (ou du ministre, ou du directeur d'école interne, R. 812-24-7)."],
  ["Reprise en voie ordinaire", "Retombée en voie ordinaire", 25, true,
    "R. 811-40 : refus, silence ou rejet d'homologation de la proposition simplifiée — l'affaire, basculée en procédure ordinaire, reprend à la saisine de la section."],
  ["Saisine", "Saisine", 30, false,
    "R. 811-26 : lettre de saisine au président de la section (nom, adresse, qualité, faits) et pièces justificatives."],
  ["Communication", "Communication", 40, false,
    "R. 811-27 : copie de la saisine au poursuivi (et aux responsables légaux si mineur), au dirigeant et au ministre ; information des victimes si faits 3° ou 4°."],
  ["Instruction", "Désignation du rapporteur", 50, false,
    "R. 812-24-6 : rapporteur et rapporteur adjoint désignés au sein de la commission par son président (R. 811-28 écarté par la transposition). Instruction dans les deux mois (R. 811-29)."],
  ["Examen", "Séance", 60, false,
    "R. 811-30 à R. 811-33 : convocation quinze jours au moins avant, quorum, lecture du rapport, observations, témoins, supplément d'instruction éventuel (un mois)."],
  ["Supplément d'instruction", "Supplément d'instruction", 65, true,
    "R. 811-32 : supplément d'instruction ordonné avant de juger (un mois au plus) ; l'examen reprend à son terme."],
  ["Renvoi d'examen", "Renvoi d'examen", 66, true,
    "Renvoi de l'examen (absence justifiée du poursuivi, complément utile) : la procédure revient à l'étape Examen.", "Examen"],
  ["Délibéré", "Délibéré", 70, false,
    "R. 811-38 : scrutin secret, la sanction la plus forte mise aux voix la première ; seuls les membres ayant assisté à toute la séance délibèrent, en présence du secrétaire."],
  ["Décision rendue", "Décision", 80, false,
    "R. 811-13-1, R. 811-39 : décision motivée, signée du président de séance et du secrétaire ; nullités éventuelles."],
  ["Notifiée", "Notification", 90, false,
    "R. 811-39 : notification à date certaine, voies et délais de recours, affichage anonyme ; information des victimes (faits 3° ou 4°)."],
  ["Appel", "Transmission au greffe", 100, true,
    "Si appel : information écrite des personnes et transmission du dossier au greffe (R. 712-44 transposé). Dernier geste tracé, l'appel lui-même est hors périmètre."],
  ["Terminée", "Clôture", 110, false,
    "Fin de suivi : délai d'appel de deux mois écoulé (R. 712-43 transposé) ou dossier transmis."],
];

const ETAPES_USAGERS_SIMPLIFIEE = [
  ["Pré-saisine", "Signalement", 10, false,
    "Signalement ou PV de fraude reçu. R. 811-12, R. 812-24-2."],
  ["Proposition", "Proposition simplifiée", 20, false,
    "R. 811-40 : convocation à l'entretien (huit jours au moins), entretien avec un membre du collège des usagers, proposition de sanction."],
  ["Entretien", "Entretien simplifié", 30, false,
    "R. 811-40 : entretien ; le membre du collège des usagers assistant n'est pas éligible à la commission statuant sur la proposition."],
  ["Réponse", "Réponse à la proposition", 40, false,
    "Quinze jours pour accepter. Refus, silence ou rejet d'homologation : retombée vers la procédure ordinaire — basculer la procédure de l'affaire sur « Ordinaire », le bouton de la fiche enregistre l'acte « Retombée en voie ordinaire »."],
  ["Homologation", "Décision", 50, false,
    "R. 811-40 : la commission statue sur la proposition (homologation ou refus, insusceptible de recours)."],
  ["Notifiée", "Notification", 60, false,
    "Notification de la décision d'homologation, voies et délais de recours."],
  ["Appel", "Transmission au greffe", 70, true,
    "Si appel : transmission du dossier au greffe (R. 712-44 transposé)."],
  ["Terminée", "Clôture", 80, false,
    "Fin de suivi : délai d'appel de deux mois écoulé (R. 712-43 transposé)."],
];

const ETAPES_EC_ORDINAIRE = [
  ["Enregistrée", "Décision de poursuite", 10, false,
    "R. 712-29 : poursuites du dirigeant ; ministre si le dirigeant est poursuivi ; engagement d'office du ministre après un mois de défaillance."],
  ["Saisine", "Saisine", 20, false,
    "R. 712-30 : lettre de saisine au président de la section et pièces recensées dans un bordereau récapitulatif."],
  ["Communication", "Communication", 30, false,
    "R. 712-31 : copie au poursuivi, au dirigeant et au ministre ; échange des mémoires entre parties ; information des personnes lésées (violence, racisme, discrimination, haine)."],
  ["Instruction", "Commission d'instruction", 40, false,
    "R. 812-24-16 : commission d'instruction de deux membres dont le rapporteur ; rapport dans le délai fixé par le président (quatre mois au plus, R. 712-33)."],
  ["Rapport reçu", "Rapport d'instruction", 50, false,
    "R. 712-33 : rapport transmis quinze jours francs avant l'audience ; clôture de l'instruction trois jours francs avant l'audience à défaut de décision."],
  ["Audience", "Séance", 60, false,
    "R. 712-34 à R. 712-37 : audience non publique, convocation quinze jours au moins avant, lecture du rapport, observations, témoins, supplément d'instruction éventuel (un mois)."],
  ["Supplément d'instruction", "Supplément d'instruction", 65, true,
    "R. 712-37 : supplément d'instruction ordonné avant de juger (un mois au plus) ; l'audience reprend à son terme."],
  ["Renvoi d'examen", "Renvoi d'examen", 66, true,
    "Renvoi de l'audience (absence justifiée du poursuivi) : la procédure revient à l'étape Audience.", "Audience"],
  ["Délibéré", "Délibéré", 70, false,
    "R. 712-38, R. 712-40 : scrutin secret, la sanction la plus forte mise aux voix la première ; nul ne délibère s'il n'a assisté à toute l'audience ; le secrétaire assiste."],
  ["Décision rendue", "Décision", 80, false,
    "R. 712-41 : décision motivée aux mentions enrichies (audience non publique, visas, personnes entendues, noms des membres du délibéré), signée du président et du secrétaire."],
  ["Notifiée", "Notification", 90, false,
    "R. 712-41 : notification par LRAR, voies et délais de recours, affichage anonyme sur l'intranet."],
  ["Appel", "Transmission au greffe", 100, true,
    "Si appel : information écrite des personnes et transmission du dossier au greffe du CNESERAAV (R. 712-44). L'appel est suspensif, sauf exécution immédiate décidée par la section (R. 712-45)."],
  ["Terminée", "Clôture", 110, false,
    "Fin de suivi : délai d'appel de deux mois écoulé (R. 712-43)."],
];

export function seedEtapes() {
  const rows = [];
  const pousse = (voie, etapes) => {
    for (const [libelle, declencheur, ordre, optionnelle, desc, retour] of etapes) {
      rows.push({
        Voie: voie,
        Cle: voie + "/" + ordre,
        Libelle: libelle,
        Acte_declencheur: declencheur,
        Ordre: ordre,
        Optionnelle: optionnelle,
        Retour_vers: retour || null,
        Description: desc,
      });
    }
  };
  pousse(VOIES[0], ETAPES_USAGERS_ORDINAIRE);
  pousse(VOIES[1], ETAPES_USAGERS_SIMPLIFIEE);
  pousse(VOIES[2], ETAPES_EC_ORDINAIRE);
  return rows;
}

// ---------- Documents attendus par acte ----------
// Inventaire exhaustif des courriers et écrits de procédure (audit du
// 16 décembre 2026) : [voie, acte, objet, trame, acteur, destinataire,
// formalité, délai, condition, fondement, ordre]. Trame vide : l'écrit
// n'est pas généré par l'outil (pièce entrante) ou la trame reste à
// créer (phase 4).

const DOCS_USAGERS = [
  ["Signalement", "Procès-verbal de fraude (flagrant délit)", "",
    "Surveillant responsable de la salle (contresigné)", "Direction (pièce de la saisine)",
    "Écrit", "", "Si fraude au sens de R. 811-12", "R. 811-12", 1],
  ["Mesure conservatoire", "Interdiction conservatoire d'accès à l'enceinte", "",
    "Dirigeant", "Usager",
    "Jusqu'à l'issue de la procédure, continuité de la formation", "", "Si faits 3° à 5°", "R. 812-24-2", 2],
  ["Désignation de la formation", "Composition de la commission de discipline (rôle établi par le président)",
    "Composition de la commission de discipline (établissement agricole)",
    "Président de la section", "—",
    "", "", "Toujours", "R. 812-24-6", 10],
  ["Saisine", "Lettre de saisine et pièces justificatives", "Lettre de saisine",
    "Dirigeant, directeur d'école interne ou ministre", "Président de la section",
    "Écrit + pièces", "", "Toujours", "R. 811-26, R. 812-24-7", 11],
  ["Communication", "Copie de la saisine et information des droits", "Information concernant la saisine (Mis en cause)",
    "Président de la section", "Poursuivi (et responsables légaux si mineur)",
    "Date certaine, dès réception", "", "Toujours", "R. 811-27", 12],
  ["Communication", "Copie de la saisine (institutionnels)", "Information concernant la saisine (institutionnel)",
    "Président de la section", "Dirigeant, ministre",
    "Date certaine", "", "Toujours", "R. 811-27", 13],
  ["Communication", "Information de l'engagement des poursuites", "Information concernant la saisine (Victime)",
    "Président de la section", "Personnes s'estimant victimes, qui se sont fait connaître",
    "Phases de la procédure, information de l'issue", "", "Si faits 3° ou 4° (victimes)", "R. 811-27, R. 812-24-2", 14],
  ["Communication", "Information des poursuites par la section nouvellement saisie", "",
    "Président de la nouvelle section", "Victimes",
    "", "", "Si faits 3° ou 4° (victimes)", "R. 811-23", 15],
  ["Renvoi de section", "Demande de renvoi à une autre section (motifs précis)", "",
    "Poursuivi, dirigeant ou ministre", "Ministre chargé de l'agriculture",
    "Date certaine ; irrecevable si motifs imprécis", "15 jours", "Si renvoi demandé", "R. 811-23", 20],
  ["Renvoi de section", "Information de la demande de renvoi", "",
    "Ministre", "Président de la section initialement saisie",
    "Dès réception", "", "Si renvoi demandé", "R. 811-23", 21],
  ["Renvoi de section", "Notification de la décision de renvoi", "",
    "Ministre", "Président de la section initiale, poursuivi, demandeur",
    "Immédiate", "Décision dans les 2 mois (ou d'office dans les 15 jours)", "Si renvoi demandé", "R. 811-23", 22],
  ["Récusation", "Demande de récusation d'un membre", "",
    "Poursuivi ou auteur des poursuites", "Président de la section",
    "Pas de formalisme particulier", "", "Si récusation demandée", "R. 811-22", 30],
  ["Récusation", "Remplacement d'un membre (déport obligatoire)", "R.811-21 / Remplacement d'un membre (déport obligatoire)",
    "Président de la section", "—",
    "", "", "Si membre remplacé", "R. 811-21, R. 811-22", 31],
  ["Récusation", "Remplacement d'un membre (déport volontaire)", "R.811-22 / Remplacement d'un membre (déport volontaire)",
    "Président de la section", "—",
    "", "", "Si abstention d'un membre", "R. 811-21", 32],
  ["Récusation", "Décision sur la récusation (acceptation)", "Récusation d'un membre (acceptation)",
    "La commission de discipline", "Demandeur",
    "", "", "Si récusation demandée", "R. 811-22", 33],
  ["Récusation", "Décision sur la récusation (refus)", "Récusation d'un membre (refus)",
    "La commission de discipline", "Demandeur",
    "", "", "Si récusation demandée", "R. 811-22", 34],
  ["Désignation du rapporteur", "Désignation des rapporteurs", "Désignation des rapporteurs (établissement agricole)",
    "Président de la commission", "Rapporteur et rapporteur adjoint",
    "", "", "Toujours", "R. 812-24-6", 40],
  ["Audition", "Convocations et auditions d'instruction", "",
    "Rapporteurs", "Poursuivi ; toute personne utile",
    "", "Instruction : 2 mois", "Toujours", "R. 811-29", 41],
  ["Rapport d'instruction", "Rapport d'instruction", "Rapport d'instruction",
    "Rapporteurs", "Président de la commission ; à disposition du poursuivi, du dirigeant, de leurs conseils et des membres",
    "", "Tenu à disposition 10 jours au moins avant la séance", "Toujours", "R. 811-29", 42],
  ["Convocation", "Convocation des membres de la commission", "",
    "Président de la commission", "Membres de la commission",
    "Écrit", "", "Toujours", "R. 811-30", 43],
  ["Convocation", "Convocation de la personne poursuivie", "Convocation du mis en cause (séance d'examen)",
    "Président de la commission", "Poursuivi",
    "Date certaine", "15 jours au moins avant la séance", "Toujours", "R. 811-31", 44],
  ["Audition", "Convocation des témoins", "",
    "Président de la commission", "Témoins",
    "", "Frais à la charge de l'établissement d'origine en cas de renvoi", "Si audition de témoins", "R. 811-33", 45],
  ["Renvoi d'examen", "Renvoi d'examen de l'affaire (absence du poursuivi)", "Renvoi d'examen de l'affaire",
    "La commission de discipline", "Poursuivi",
    "", "", "Si absence du poursuivi", "R. 811-31", 46],
  ["Supplément d'instruction", "Supplément d'instruction", "Supplément d'instruction",
    "Président de la commission", "Parties",
    "", "1 mois au plus ; nouvelle séance le cas échéant", "Toujours", "R. 811-33", 47],
  ["Supplément d'instruction", "Demande de complément d'instruction (affaire pas en état)", "Complément d'instruction",
    "Président de la commission", "Rapporteurs",
    "", "", "Toujours", "R. 811-29", 48],
  ["Décision", "Décision motivée, signée du président de séance et du secrétaire", "Décision définitive",
    "Président de la section", "(signature)",
    "Signée président + secrétaire ; effet à la notification", "", "Toujours", "R. 811-13-1, R. 811-39", 50],
  ["Décision", "Convention de mesure de responsabilisation", "",
    "Établissement", "Structure d'accueil ; exemplaire remis à l'usager ou à son représentant légal",
    "Clauses types arrêtées", "", "Si mesure de responsabilisation", "R. 811-13-1", 51],
  ["Décision", "Engagement écrit de réaliser la mesure", "",
    "Usager", "(signature)",
    "", "", "Si mesure de responsabilisation", "R. 811-13-1", 52],
  ["Décision", "Proposition de mesure alternative à l'exclusion (40 h au plus)", "",
    "La commission de discipline", "Poursuivi",
    "", "", "Si exclusion envisagée", "R. 811-13-1", 53],
  ["Notification", "Notification de la décision", "Notification de la décision (Mis en cause)",
    "Président de la section", "Poursuivi (date certaine) ; responsables légaux si mineur",
    "Date certaine ; voies et délais de recours", "", "Toujours", "R. 811-39", 54],
  ["Notification", "Notification de la décision (institutionnels)", "Notification de la décision (dest. institutionnel)",
    "Président de la section", "Dirigeant, ministre",
    "Date certaine", "", "Toujours", "R. 811-39", 55],
  ["Notification", "Information de l'issue des poursuites", "",
    "Président de la section", "Victimes",
    "", "Sanction prononcée ou absence de sanction", "Si faits 3° ou 4° (victimes)", "R. 811-39", 56],
  ["Affichage", "Affichage anonyme de la sanction", "",
    "Président de la section", "Lieux de l'établissement",
    "Anonyme", "", "Si sanction prononcée", "R. 811-39", 57],
];

const DOCS_USAGERS_SIMPLIFIEE = [
  ["Signalement", "Procès-verbal de fraude (flagrant délit)", "",
    "Surveillant responsable de la salle (contresigné)", "Direction (pièce de la saisine)",
    "Écrit", "", "Si fraude au sens de R. 811-12", "R. 811-12", 1],
  ["Mesure conservatoire", "Interdiction conservatoire d'accès à l'enceinte", "",
    "Dirigeant", "Usager",
    "Jusqu'à l'issue de la procédure", "", "Si faits 3° à 5°", "R. 812-24-2", 2],
  ["Proposition simplifiée", "Convocation à l'entretien (faits, procédure, sanctions encourues, droit de se taire, conseil, refus possible)", "R.811-40 / Convocation à l'entretien disciplinaire",
    "Dirigeant", "Usager",
    "Date certaine", "8 jours au moins avant l'entretien", "Toujours", "R. 811-40", 10],
  ["Proposition simplifiée", "Désignation du membre du collège des usagers assistant à l'entretien", "R.811-40 / Désignation d'un représentant des usagers (établissement agricole)",
    "Président de la section", "Membre désigné",
    "", "", "Toujours", "R. 811-40", 11],
  ["Proposition simplifiée", "Proposition de sanction et délai d'acceptation", "R.811-40 / Proposition de sanction",
    "Dirigeant", "Usager",
    "", "Réponse sous 15 jours", "Toujours", "R. 811-40", 12],
  ["Saisine", "Saisine en vue de l'homologation", "R.811-40 / Saisine de la section disciplinaire",
    "Dirigeant", "Président de la section",
    "Écrit", "", "Si sanction acceptée", "R. 811-40", 20],
  ["Décision", "Décision d'homologation (ou de rejet, insusceptible de recours)", "Décision définitive",
    "La commission de discipline", "(signature président + secrétaire)",
    "Signée président + secrétaire", "", "Toujours", "R. 811-40", 30],
  ["Notification", "Notification de la décision d'homologation", "Notification de la décision (Mis en cause)",
    "Président de la section", "Poursuivi (date certaine) ; dirigeant, ministre",
    "Date certaine ; voies et délais de recours", "", "Toujours", "R. 811-40", 31],
];

const DOCS_EC = [
  ["Saisine", "Lettre de saisine et bordereau récapitulatif des pièces", "Lettre de saisine (enseignants-chercheurs, établissement agricole)",
    "Dirigeant (ou ministre si le dirigeant est poursuivi)", "Président de la section",
    "Date certaine", "", "Toujours", "R. 712-30", 10],
  ["Communication", "Copie de la saisine et information des droits", "Information concernant la saisine (Mis en cause) — enseignants-chercheurs",
    "Président de la section", "Poursuivi, dirigeant, ministre",
    "Date certaine, dès réception", "", "Toujours", "R. 712-31", 11],
  ["Communication", "Information de l'engagement des poursuites", "Information concernant la saisine (Victime)",
    "Président de la section", "Personnes s'estimant lésées",
    "Phases de la procédure, information de l'issue", "", "Si faits de violence, antisémitisme, racisme, discrimination ou haine", "R. 712-31", 12],
  ["Échange de mémoires", "Communication des mémoires et pièces de chaque partie", "",
    "Secrétariat", "L'autre partie",
    "Date certaine ; consultation au secrétariat si volume", "", "Toujours", "R. 712-31", 13],
  ["Renvoi de section", "Demande de renvoi à une autre section (motifs précis)", "",
    "Poursuivi, dirigeant ou ministre", "CNESERAAV",
    "LRAR ; irrecevable si motifs imprécis", "15 jours", "Si renvoi demandé", "R. 712-27-1", 20],
  ["Récusation", "Demande de récusation d'un membre", "",
    "Poursuivi ou auteur des poursuites", "Président de la section (ou remise au secrétariat, récépissé)",
    "LRAR ou récépissé", "Dès connaissance de la cause, jamais après la fin de l'audience", "Si récusation demandée", "R. 712-26-1", 30],
  ["Récusation", "Communication de la demande au membre récusé", "",
    "Secrétariat", "Membre récusé (copie)",
    "Le membre s'abstient dès communication", "", "Si récusation demandée", "R. 712-26-1", 31],
  ["Récusation", "Réponse du membre récusé (acquiescement ou opposition motivée)", "",
    "Membre récusé", "La section",
    "Écrit", "8 jours", "Si récusation demandée", "R. 712-26-1", 32],
  ["Commission d'instruction", "Désignation de la commission d'instruction (2 membres dont le rapporteur)", "Désignation de la commission d'instruction — enseignants-chercheurs",
    "Président de la section", "Membres de la commission",
    "", "Rapport dans le délai fixé (4 mois au plus)", "Toujours", "R. 812-24-16, R. 712-33", 40],
  ["Audition", "Convocations d'instruction et procès-verbaux d'audition signés", "",
    "Commission d'instruction", "Poursuivi, auteur des poursuites, personnes entendues",
    "PV signé du rapporteur et de la personne entendue", "", "Toujours", "R. 712-33", 41],
  ["Rapport d'instruction", "Rapport d'instruction", "Rapport d'instruction — commission d'instruction",
    "Commission d'instruction", "Membres de la formation ; transmis aux parties",
    "Transmission à date certaine", "15 jours francs avant l'audience", "Toujours", "R. 712-33", 42],
  ["Clôture", "Clôture de l'instruction", "",
    "Président de la section", "Parties",
    "", "3 jours francs avant l'audience à défaut", "Toujours", "R. 712-33", 43],
  ["Désignation de la formation", "Composition de la formation de jugement (tirage au sort pour chaque affaire)", "Composition de la formation de jugement — enseignants-chercheurs",
    "Président de la section", "—",
    "", "", "Toujours", "R. 812-24-15", 44],
  ["Convocation", "Convocation de la formation de jugement", "Convocation à la séance (enseignants-chercheurs)",
    "Président de la section", "Membres de la formation",
    "Écrit", "", "Toujours", "R. 712-34", 45],
  ["Convocation", "Fixation de la date de l'audience", "Date de l'audience — enseignants-chercheurs",
    "Président de la section", "Parties",
    "", "", "Toujours", "R. 712-34", 46],
  ["Convocation", "Convocation des parties à l'audience", "",
    "Président de la section", "Poursuivi, auteur des poursuites",
    "Date certaine", "15 jours au moins avant", "Toujours", "R. 712-35", 47],
  ["Renvoi d'examen", "Renvoi d'examen de l'affaire (absence justifiée)", "Renvoi d'examen de l'affaire — enseignants-chercheurs",
    "La formation de jugement", "Poursuivi",
    "", "", "Si absence justifiée du poursuivi", "R. 712-35", 48],
  ["Supplément d'instruction", "Supplément d'instruction", "Supplément d'instruction",
    "La formation de jugement", "Parties",
    "", "1 mois au plus ; nouvelle audience limitée aux éléments nouveaux", "Toujours", "R. 712-37", 49],
  ["Décision", "Décision motivée aux mentions enrichies, signée du président et du secrétaire", "Décision de la formation de jugement",
    "Président de la section", "(signature)",
    "Signée président + secrétaire", "", "Toujours", "R. 712-41", 50],
  ["Décision", "Exécution immédiate nonobstant appel (mention)", "",
    "La section", "—",
    "", "", "Si exécution immédiate décidée", "R. 712-45", 51],
  ["Notification", "Notification de la décision", "Notification de la décision (enseignants-chercheurs)",
    "Président de la section", "Poursuivi (LRAR)",
    "LRAR ; voies et délais de recours", "", "Toujours", "R. 712-41", 52],
  ["Notification", "Notification de la décision (institutionnels)", "Notification de la décision (dest. institutionnel) — enseignants-chercheurs",
    "Président de la section", "Dirigeant, ministre",
    "", "", "Toujours", "R. 712-41", 53],
  ["Notification", "Information de l'issue des poursuites", "",
    "Président de la section", "Personnes s'estimant lésées",
    "", "Sanction prononcée ou absence de sanction", "Si faits de violence, antisémitisme, racisme, discrimination ou haine", "R. 712-41", 54],
  ["Affichage", "Affichage anonyme (intranet)", "",
    "Président de la section", "Intranet de l'établissement",
    "Anonyme", "", "Si sanction prononcée", "R. 712-41", 55],
  ["Transmission au greffe", "Déclaration d'appel (réception)", "",
    "Poursuivi, dirigeant ou ministre", "Président de la section",
    "", "2 mois à compter de la notification", "Si appel", "R. 712-43", 60],
  ["Transmission au greffe", "Information de l'appel et transmission du dossier au greffe du CNESERAAV", "",
    "Président de la section", "Poursuivi, dirigeant, ministre (par écrit) ; greffe du CNESERAAV (dossier)",
    "Immédiate", "", "Si appel", "R. 712-44", 61],
];

export function seedDocumentsActes() {
  const rows = [];
  const pousse = (voie, docs) => {
    for (const [acte, objet, trame, acteur, dest, formalite, delai, cond, fondement, ordre] of docs) {
      rows.push({
        Voie: voie, Acte: acte, Objet: objet, Trame: trame,
        Acteur: acteur, Destinataire: dest, Formalite: formalite,
        Delai: delai, Condition: cond, Fondement: fondement, Ordre: ordre,
      });
    }
  };
  pousse(VOIES[0], DOCS_USAGERS);
  pousse(VOIES[1], DOCS_USAGERS_SIMPLIFIEE);
  pousse(VOIES[2], DOCS_EC);
  return rows;
}
