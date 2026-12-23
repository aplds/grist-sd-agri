// Données de départ de la table Catalogues (phase 1).
//
// Sanctions : catalogue ressourcé en phase 0 sur les textes en vigueur
// (usagers : R. 811-13-1 du code de l'éducation transposé ; enseignants-
// chercheurs : L. 952-8 et L. 952-9, l'ancien R. 712-12 étant abrogé).
// Motifs : catégories de faits de R. 812-24-2 et obligations de service.
// Paramètres : les délais du plan v3 (section 2.6) — la phase 2 branchera
// le moteur procédural dessus ; aucun délai ne doit vivre en dehors.

const SANCTIONS = [
  // Libellé, groupe, public, durée max (mois), sursis, effaçable, texte, ordre
  ["Avertissement", "Avertissement et blâme", "Usagers", null, false, true,
    "Article R. 811-13-1, 1° du code de l'éducation (transposé)", 1],
  ["Blâme", "Avertissement et blâme", "Usagers", null, false, true,
    "Article R. 811-13-1, 2° du code de l'éducation (transposé)", 2],
  ["Blâme", "Avertissement et blâme", "Enseignants-chercheurs", null, false, true,
    "Article L. 952-8, 1° du code de l'éducation (effacement : R. 712-42 transposé)", 2],
  ["Mesure de responsabilisation", "Mesure de responsabilisation", "Usagers", null, false, true,
    "Article R. 811-13-1, 3° et II du code de l'éducation (quarante heures au plus)", 3],
  ["Mesure alternative à l'exclusion", "Mesure de responsabilisation", "Usagers", null, false, true,
    "Article R. 811-13-1, III du code de l'éducation (proposée à la place d'une exclusion, quarante heures au plus)", 4],
  ["Exclusion temporaire de l'établissement", "Exclusion temporaire", "Usagers", 60, true, false,
    "Article R. 811-13-1, 4° du code de l'éducation (sursis possible si l'exclusion n'excède pas deux ans)", 5],
  ["Exclusion définitive de l'établissement", "Exclusion définitive", "Usagers", null, false, false,
    "Article R. 811-13-1, 5° du code de l'éducation", 6],
  ["Exclusion temporaire de tout établissement public d'enseignement supérieur", "Exclusion temporaire", "Usagers", 60, false, false,
    "Article R. 811-13-1, 6° du code de l'éducation", 7],
  ["Exclusion définitive de tout établissement public d'enseignement supérieur", "Exclusion définitive", "Usagers", null, false, false,
    "Article R. 811-13-1, 7° du code de l'éducation", 8],
  ["Rappel à l'ordre", "Avertissement et blâme", "Enseignants-chercheurs", null, false, true,
    "Article L. 952-9, 1° du code de l'éducation (autres enseignants ; effacement à trois ans, R. 712-42 transposé)", 1],
  ["Retard à l'avancement d'échelon", "Retard, abaissement et avancement", "Enseignants-chercheurs", 24, false, false,
    "Article L. 952-8, 2° du code de l'éducation (deux ans au maximum)", 3],
  ["Abaissement d'échelon", "Retard, abaissement et avancement", "Enseignants-chercheurs", null, false, false,
    "Article L. 952-8, 3° du code de l'éducation", 4],
  ["Interdiction d'accéder à une classe, grade ou corps supérieurs", "Retard, abaissement et avancement", "Enseignants-chercheurs", 24, false, false,
    "Article L. 952-8, 4° du code de l'éducation (deux ans au maximum)", 5],
  ["Interruption de fonctions dans l'établissement", "Interdiction", "Enseignants-chercheurs", 24, false, false,
    "Article L. 952-9, 2° du code de l'éducation (deux ans au maximum)", 6],
  ["Interdiction d'exercer des fonctions d'enseignement ou de recherche", "Interdiction", "Enseignants-chercheurs", 60, false, false,
    "Article L. 952-8, 5° du code de l'éducation (cinq ans au maximum, avec privation de la moitié ou de la totalité du traitement)", 7],
  ["Exclusion de l'établissement", "Exclusion définitive", "Enseignants-chercheurs", null, false, false,
    "Article L. 952-9, 3° du code de l'éducation", 8],
  ["Interdiction d'exercer des fonctions d'enseignement ou de recherche dans tout établissement public d'enseignement supérieur", "Interdiction", "Enseignants-chercheurs", null, false, false,
    "Article L. 952-9, 4° du code de l'éducation (autres enseignants ; durée déterminée ou définitive)", 9],
  ["Mise à la retraite d'office", "Révocation", "Enseignants-chercheurs", null, false, false,
    "Article L. 952-8, 6° du code de l'éducation", 10],
  ["Révocation", "Révocation", "Enseignants-chercheurs", null, false, false,
    "Article L. 952-8, 7° du code de l'éducation", 11],
  ["Interdiction accessoire d'exercer toute fonction dans un établissement public ou privé", "Interdiction", "Enseignants-chercheurs", null, false, false,
    "Article L. 952-8, dernier alinéa du code de l'éducation (sanction accessoire de la mise à la retraite d'office ou de la révocation)", 12],
];

const MOTIFS = [
  ["Manquement au règlement intérieur ou aux règles de la vie universitaire", "Vie universitaire et règlement intérieur", "Usagers",
    "Article R. 811-11, 1° du code de l'éducation et article R. 812-24-2, 1° du code rural et de la pêche maritime"],
  ["Fraude ou tentative de fraude", "Fraude et plagiat", "Usagers",
    "Article R. 811-11, 2° du code de l'éducation et article R. 812-24-2, 2° du code rural et de la pêche maritime"],
  ["Plagiat", "Fraude et plagiat", "Usagers",
    "Article R. 811-11, 2° du code de l'éducation et article R. 812-24-2, 2° du code rural et de la pêche maritime (le plagiat est une fraude)"],
  ["Usage frauduleux d'un logiciel de triche", "Fraude et plagiat", "Usagers",
    "Article R. 811-11, 2° du code de l'éducation et article R. 812-24-2, 2° du code rural et de la pêche maritime (la fraude à un examen, y compris par un logiciel de triche)"],
  ["Fraude à l'inscription ou à un examen dans un établissement privé", "Fraude et plagiat", "Usagers",
    "Article R. 811-11, dernier alinéa du code de l'éducation et article R. 812-24-2, I, dernier alinéa, du code rural et de la pêche maritime"],
  ["Violences physiques", "Violences et harcèlement", "Les deux",
    "Article R. 811-11, 3° du code de l'éducation et article R. 812-24-2, 3° du code rural et de la pêche maritime ; article L. 121-1 du code général de la fonction publique"],
  ["Violences sexuelles et sexistes", "Violences et harcèlement", "Les deux",
    "Article R. 811-11, 3° du code de l'éducation et article R. 812-24-2, 3° du code rural et de la pêche maritime ; article L. 121-1 du code général de la fonction publique"],
  ["Harcèlement", "Violences et harcèlement", "Les deux",
    "Article R. 811-11, 3° du code de l'éducation et article R. 812-24-2, 3° du code rural et de la pêche maritime ; article L. 121-1 du code général de la fonction publique"],
  ["Harcèlement sexuel", "Violences et harcèlement", "Les deux",
    "Article R. 811-11, 3° du code de l'éducation et article R. 812-24-2, 3° du code rural et de la pêche maritime ; article L. 121-1 du code général de la fonction publique"],
  ["Antisémitisme, racisme, discrimination, incitation à la haine ou à la violence", "Discrimination et haine", "Les deux",
    "Article R. 811-11, 4° du code de l'éducation et article R. 812-24-2, 4° du code rural et de la pêche maritime ; article L. 121-1 du code général de la fonction publique"],
  ["Atteinte à l'ordre, au bon fonctionnement ou à la réputation de l'établissement", "Ordre et fonctionnement de l'établissement", "Usagers",
    "Article R. 811-11, 5° du code de l'éducation et article R. 812-24-2, 5° du code rural et de la pêche maritime"],
  ["Manquement aux obligations de service", "Manquement aux obligations de service", "Enseignants-chercheurs",
    "Décret n° 84-431 du 6 juin 1984 portant statut des enseignants-chercheurs (obligations de service)"],
  ["Manquement à l'obligation de consacrer l'intégralité de son activité professionnelle à ses fonctions", "Manquement aux obligations de service", "Enseignants-chercheurs",
    "Article L. 121-3 du code général de la fonction publique"],
  ["Manquement au devoir de dignité, d'impartialité, d'intégrité ou de probité", "Devoirs et probité des agents publics", "Enseignants-chercheurs",
    "Article L. 121-1 du code général de la fonction publique"],
  ["Manquement à l'obligation de neutralité ou au principe de laïcité", "Devoirs et probité des agents publics", "Enseignants-chercheurs",
    "Article L. 121-2 du code général de la fonction publique"],
  ["Conflit d'intérêts", "Devoirs et probité des agents publics", "Enseignants-chercheurs",
    "Articles L. 121-4 et L. 121-5 du code général de la fonction publique"],
  ["Manquement au secret professionnel ou à l'obligation de discrétion professionnelle", "Devoirs et probité des agents publics", "Enseignants-chercheurs",
    "Articles L. 121-6 et L. 121-7 du code général de la fonction publique"],
  ["Comportement incompatible avec les fonctions", "Comportement", "Les deux",
    "Articles L. 121-1 à L. 121-11 du code général de la fonction publique (devoirs des agents publics)"],
];

// Délais et seuils du plan v3 (section 2.6). La phase 2 y puise ; rien en dur.
const PARAMETRES = [
  ["Format de numérotation des affaires", "format_numero", "Numérotation", "{PREFIXE}-{AAAA}-{NNN}",
    "Gabarit du numéro des nouvelles affaires. Jetons : {PREFIXE} l'acronyme de l'établissement, {AA} l'année sur deux chiffres, {AAAA} l'année complète, {N} la séquence sans zéro de tête, {NN} sur deux chiffres, {NNN} sur trois chiffres. La séquence reprend toujours le plus grand numéro de l'année en cours, jamais un numéro libre."],
  ["Prescription de l'action disciplinaire (personnels)", "prescription_annees", "Prescription", "3",
    "Durée au-delà de laquelle l'action disciplinaire est prescrite pour un personnel, à compter de la date de connaissance des faits (code général de la fonction publique, art. L. 532-2). Ne concerne pas les usagers. Valeur en années."],
  ["Délai minimal avant la séance", "delai_convocation_jours", "Délais", "15",
    "Nombre de jours devant séparer la convocation de la séance : quinze jours pour la commission de discipline (R. 811-31 transposé) comme pour l'audience (R. 712-35 transposé). Valeur en jours."],
  ["Consultation du dossier avant séance", "delai_consultation_dossier_jours", "Délais", "10",
    "Délai de consultation du dossier au secrétariat avant la séance (R. 811-30 transposé). Valeur en jours."],
  ["Délai de convocation à l'entretien (R. 811-40)", "delai_entretien_r811_40_jours", "Délais", "8",
    "Dans la procédure simplifiée, nombre de jours devant séparer la convocation de l'entretien (huit jours au moins). Valeur en jours."],
  ["Délai de réponse à la proposition (R. 811-40)", "delai_reponse_proposition_jours", "Délais", "15",
    "Délai laissé à l'usager pour accepter ou refuser la proposition de sanction (quinze jours). Valeur en jours."],
  ["Demande de renvoi à une autre section", "delai_demande_renvoi_jours", "Délais", "15",
    "Délai dans lequel la demande de renvoi doit être présentée (R. 811-23 et R. 712-27-1 transposés). Valeur en jours."],
  ["Décision sur la demande de renvoi", "delai_decision_renvoi_mois", "Délais", "2",
    "Délai de décision du ministre (R. 811-23) ou du CNESERAAV (R. 712-27-1) sur la demande de renvoi. Valeur en mois."],
  ["Réponse à une demande de récusation", "delai_recusation_jours", "Délais", "8",
    "Délai de réponse à une demande de récusation. Valeur en jours."],
  ["Rapport d'instruction (usagers)", "delai_rapport_usagers_mois", "Délais", "2",
    "Délai de remise du rapport d'instruction pour les affaires d'usagers (R. 811-29 transposé). Valeur en mois."],
  ["Rapport d'instruction (enseignants-chercheurs)", "delai_rapport_ec_mois", "Délais", "4",
    "Délai de remise du rapport de la commission d'instruction (R. 712-33 transposé). Valeur en mois."],
  ["Supplément d'instruction", "delai_supplement_mois", "Délais", "1",
    "Durée du supplément d'instruction décidé avant de juger (R. 811-32, R. 712-37 transposés). Valeur en mois (arrondi à 30 jours)."],
  ["Défaillance du dirigeant (enseignants-chercheurs)", "delai_defaillance_dirigeant_mois", "Délais", "1",
    "Délai au terme duquel le ministre peut saisir la section si le dirigeant n'a pas engagé les poursuites (R. 712-29 transposé). Valeur en mois."],
  ["Transmission du rapport avant l'audience", "delai_transmission_rapport_jours", "Délais", "15",
    "Délai franc avant l'audience auquel le rapport doit être transmis aux membres (R. 712-33 transposé). Valeur en jours."],
  ["Clôture de l'instruction (enseignants-chercheurs)", "delai_cloture_instruction_jours", "Délais", "3",
    "Délai franc avant l'audience au terme duquel l'instruction est close (régime issu du décret n° 2026-79). Valeur en jours."],
  ["Délai de recours", "delai_recours_mois", "Délais", "2",
    "Durée pendant laquelle la personne sanctionnée peut former un recours à compter de la notification (R. 712-43 transposé). Valeur en mois."],
  ["Effacement des sanctions du dossier", "duree_avertissement_blame_annees", "Sanctions", "3",
    "Durée au terme de laquelle certaines sanctions s'effacent du dossier, faute d'une nouvelle sanction : avertissement, blâme et mesure de responsabilisation pour les usagers (R. 811-13-1 transposé) ; blâme et rappel à l'ordre pour les personnels (R. 712-42 transposé). Valeur en années."],
  ["Jours comptés pour un mois d'exclusion", "jours_par_mois", "Sanctions", "30",
    "Conversion utilisée pour calculer le terme d'une exclusion temporaire exprimée en mois. Valeur en jours."],
  ["Quorum minimal", "quorum_minimal", "Juridique", "3",
    "Nombre minimal de membres présents exigé par le quorum, en sus de la moitié des membres appelés (R. 812-24-21, R. 811-32)."],
  ["Effectif de la commission de discipline (usagers)", "effectif_commission_usagers", "Juridique", "10",
    "Nombre de membres de la commission de discipline désignés selon le rôle établi par le président de la section (R. 812-24-6)."],
  ["Formation de jugement : professeur ou directeur de recherche", "effectif_formation_professeur", "Juridique", "6",
    "Nombre de membres de la formation de jugement lorsqu'un professeur ou un directeur de recherche est poursuivi (R. 812-24-12)."],
  ["Formation de jugement : maître de conférences ou chargé de recherche", "effectif_formation_mcf", "Juridique", "8",
    "Nombre de membres de la formation de jugement lorsqu'un maître de conférences ou un chargé de recherche est poursuivi (R. 812-24-13)."],
  ["Formation de jugement : autre enseignant", "effectif_formation_autre_enseignant", "Juridique", "4",
    "Nombre de membres de la formation de jugement lorsqu'un autre personnel exerçant des fonctions d'enseignement est poursuivi (R. 812-24-14)."],
];

export function seedCatalogues() {
  const rows = [];
  for (const [lib, grp, pub, duree, sursis, effacable, texte, ordre] of SANCTIONS) {
    rows.push({
      Categorie: pub === "Usagers" ? "Sanction usagers" : "Sanction enseignants-chercheurs",
      Libelle: lib, Groupe: grp, Public: pub,
      Duree_max_mois: duree, Sursis_possible: sursis, Effacable: effacable,
      Texte_de_reference: texte, Ordre: ordre,
    });
  }
  for (const [lib, grp, pub, texte] of MOTIFS) {
    rows.push({
      Categorie: "Motif", Libelle: lib, Groupe: grp, Public: pub,
      Texte_de_reference: texte,
    });
  }
  for (const [nom, cle, groupe, valeur, desc] of PARAMETRES) {
    rows.push({
      Categorie: "Paramètre", Libelle: nom, Groupe: groupe,
      Cle: cle, Valeur: valeur, Description: desc,
    });
  }
  return rows;
}
