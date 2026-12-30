// Schéma v3 — modèle de données procédural (phase 1 du plan v3).
//
// Principes (plan v3, section 3.1) :
//  1. Une affaire est une chronologie d'actes : la table Actes est la colonne
//     vertébrale ; l'état d'une affaire n'est jamais saisi à la main, il est
//     dérivé des actes (formules Etat, Prochaine_echeance).
//  2. Les catalogues (sanctions, motifs, paramètres) sont des données, pas du
//     code : ils vivent dans la table Catalogues et restent éditables.
//  3. Les documents suivent les actes : chaque ligne de Documents se rattache
//     à l'acte qui l'appelle (P4 branchera le moteur de génération dessus).
//
// Vocabulaire juridique : décret n° 2026-79 du 12 février 2026 —
// R. 812-24-1 et s. code rural (sections), R. 811-12 et s. code de
// l'éducation (usagers, transposés), R. 712-11 et s. (enseignants-chercheurs,
// transposés), L. 952-8 / L. 952-9 (sanctions EC).
//
// Phase 2 (moteur procédural) : les formules lisent la configuration
// déclarative des tables Etapes (machine à états) et Documents_actes
// (courriers attendus), et les délais vivent dans Catalogues (Paramètres).

import { VOIES, CONDITIONS_DOC } from "./seed-procedure.js";

// ---------- Choix structuraux (vocabulaire, pas du contenu éditable) ----------

export const TYPES_ACTE = [
  "Signalement",
  "Mesure conservatoire",
  "Décision de poursuite",
  "Proposition simplifiée",
  "Entretien simplifié",
  "Réponse à la proposition",
  "Retombée en voie ordinaire",
  "Saisine",
  "Communication",
  "Échange de mémoires",
  "Renvoi de section",
  "Désignation de la formation",
  "Désignation du rapporteur",
  "Commission d'instruction",
  "Rapport d'instruction",
  "Consultation du dossier",
  "Convocation",
  "Séance",
  "Supplément d'instruction",
  "Renvoi d'examen",
  "Audition",
  "Récusation",
  "Délibéré",
  "Décision",
  "Notification",
  "Affichage",
  "Transmission au greffe",
  "Clôture",
  // Actes internes de la section, hors contentieux : vie de la section
  // (installation, élections du bureau), pilotés par le secrétaire.
  "Élection du président",
  "Élection du vice-président",
];

export const TYPES_SECTION = ["Usagers", "Enseignants-chercheurs"];
export const PORTEES_SECTION = ["Établissement", "École interne", "Commune"];
export const PROCEDURES = ["Ordinaire", "Simplifiée (R. 811-40)"];
export const AUTEURS_POURSUITES = ["Dirigeant", "Ministre", "Directeur d'école interne"];
export const COLLEGES = [
  // Section usagers (R. 812-24-3) : 4 collèges
  "Professeur",
  "Personnel exerçant des fonctions d'enseignement",
  "Représentant BIATSS et recherche",
  "Représentant des usagers",
  // Section enseignants-chercheurs (R. 812-24-9) : 3 collèges
  "Professeur ou directeur de recherche",
  "Maître de conférences ou chargé de recherche",
  "Personnel exerçant des fonctions d'enseignement",
];
export const STATUTS_MEMBRE = ["Titulaire", "Suppléant"];
export const INCOMPATIBILITES = [
  "Dirigeant de l'établissement",
  "Membre du CNESERAAV disciplinaire",
  "Autre",
];
export const TYPES_PERSONNE = ["Usager", "Personnel", "Tiers"];
export const CIVILITES = ["M.", "Mme"];
export const GENRES = ["F", "M", "N/A"];
export const NATURES_PIECE = [
  "PV",
  "Courrier",
  "Note",
  "Pièce du poursuivi",
  "Pièce de la victime",
  "Pièce du dirigeant",
  "Autre",
];
export const SOURCES_PIECE = ["Dirigeant", "Poursuivi", "Victime", "Tiers", "Secrétariat"];
export const ENTETES_DOCUMENT = [
  "Logo et nom de létablissement",
  "Logo seul",
  "Texte seul",
  "Bloc marque Marianne + logo établissement",
];
export const TYPES_SEANCE = [
  "Installation (section)",
  "Examen (usagers)",
  "Entretien disciplinaire (R. 811-40)",
  "Audience (enseignants-chercheurs)",
  "Instruction (rapporteurs)",
  "Commission d'instruction",
  "Délibéré",
];
// Séances de collège : seules les formations qui délibèrent au fond
// (R. 812-24-21, R. 811-32) calculent un quorum et attendent une
// composition affaire par affaire. Les autres types restent des
// étiquettes : la présence s'y enregistre librement, le quorum ne
// s'y calcule pas (colonne vide, badge « sans quorum »).
export const TYPES_SEANCE_COLLEGE = [
  "Examen (usagers)",
  "Audience (enseignants-chercheurs)",
  "Délibéré",
];
// La même liste, prête à insérer dans les formules Python du document
// (source unique : schema.js alimente et le code JS et les formules).
const COLLEGE_PY = TYPES_SEANCE_COLLEGE.map((t) => '"' + t + '"').join(", ");
export const ROLES_PARTICIPATION = [
  "Président",
  "Rapporteur",
  "Rapporteur adjoint",
  "Membre",
  "Assesseur",
];
export const ETATS_RECUSATION = ["Non", "Demandée", "Acceptée", "Rejetée"];
export const NATURES_DECISION = [
  "Sanction",
  "Issue de procédure",
  "Décision interlocutoire",
  // Décisions spéciales : la commission de discipline statue sur la
  // récusation (R. 811-22) et sur l'homologation de la sanction proposée
  // (R. 811-40 : homologation ou refus).
  "Récusation (R. 811-22)",
  "Homologation (R. 811-40)",
];
// Décisions avant dire droit : les mesures qu'une décision
// interlocutoire peut ordonner sans juger le fond. Plusieurs
// interlocutoires peuvent se succéder dans une même affaire.
export const MESURES_AVANT_DIRE_DROIT = [
  "Report de l'examen",
  "Supplément d'instruction",
  "Expertise",
  "Audition de témoins",
];
export const NULLITES = ["Inscription", "Épreuve", "Session"];
// Recours : seules les décisions qui prononcent une sanction ou l'abandon
// des poursuites se contestent (ni un classement, ni une relaxe, ni une
// décision interlocutoire, ni une ordonnance). Le prédicat ci-dessous
// commande l'offre de recours dans la fiche de l'affaire.
export const JURIDICTIONS = [
  "CNESER",
  "CNESERAAV",
  "Tribunal administratif",
  "Cour administrative d'appel",
  "Conseil d'État",
  "Autre",
];
export const TYPES_RECOURS = [
  "Recours gracieux",
  "Recours hiérarchique",
  "Recours contentieux",
  "Appel",
  "Pourvoi en cassation",
];
export const ISSUES_RECOURS = ["En cours", "Rejeté", "Annulé", "Réformé", "Désistement", "Irrecevable"];

// Audiences de la publication : qui voit une pièce ou un document dans
// l'espace de suivi en ligne. « Membre de la section » sert le lien
// générique d'affaire transmis aux membres de la commission de jugement.
export const AUDIENCES_PUB = ["Mis en cause", "Victime", "Administration", "Membre de la section"];

// Statuts d une piece deposee depuis l espace public : quarantaine a la
// reception, puis decision du secretariat (communication au dossier ou
// ecartement). La communication copie la piece dans Pieces avec son
// audience ; l ecartement laisse la ligne en quarantaine definitive.
export const STATUTS_DEPOT = ["À examiner", "Communiquée", "Écartée"];
// Accusés de lecture : le geste du lecteur de l'espace public (ouverture
// de l'aperçu ou téléchargement), tracé puis versé au dossier en PDF.
export const GESTES_ACCUSE = ["Ouverture", "Téléchargement"];
// Module vote du délibéré : choix du bulletin (scrutin secret) et nature
// des questions mises au vote (sanctions par sévérité décroissante,
// questions annexes : révocation du sursis, confusion...).
export const CHOIX_VOTE = ["Pour", "Contre", "Abstention"];
export const TYPES_QUESTION_VOTE = ["Sanction", "Question annexe"];
// Défaut retenu : tout sauf la victime, qui ne voit que ce qui lui est
// explicitement destiné (pièce par pièce, document par document).
export const AUDIENCES_DEFAUT = ["Mis en cause", "Administration", "Membre de la section"];
export function estSusceptibleDeRecours(fields) {
  if (!fields) return false;
  if (fields.Nature === "Sanction") return true;
  if (fields.Nature !== "Issue de procédure") return false;
  return String(fields.Autre_issue || "").trim().toLowerCase() === "abandon des poursuites";
}
export const STATUTS_DOCUMENT = ["Brouillon", "À signer", "Signé", "Envoyé"];
export const QUALITES_AFFAIRE = [
  "Mis en cause",
  "Victime",
  "Auteur des poursuites",
  "Conseil",
  "Témoin",
];
export const AUTEURS_TRAME = [
  "Président de la section disciplinaire",
  "Président de la commission de discipline",
  "Formation de jugement",
  "Autorité ayant engagé les poursuites",
  "Secrétaire",
  "Rapporteur",
  "Commission d'instruction",
];
export const DESTINATAIRES_TRAME = [
  "Mis en cause",
  "Victime",
  "Témoin",
  "Autorité ayant engagé les poursuites",
  "Chef d'établissement",
  "Autorité de tutelle",
  "Président de la section disciplinaire",
  "Destinataire libre",
];
export const PUBLICS = ["Usagers", "Enseignants-chercheurs", "Les deux"];
// Voies de procédure auxquelles une trame peut être réservée ("Toutes" = sans restriction).
export const VOIES_TRAME = ["Toutes", ...VOIES];
export const CATEGORIES_CATALOGUE = [
  "Sanction usagers",
  "Sanction enseignants-chercheurs",
  "Motif",
  "Paramètre",
  "Considérant",
];

// ---------- Aides ----------

const choice = (choices) => JSON.stringify({ choices });

// Types de colonnes réellement acceptés par l'API Grist. Le modèle décrit
// les colonnes au plus près de l'usage à l'écran : « LongText » pour un
// texte long, « Link » pour une adresse web. Ces deux-là n'existent pas
// dans Grist (constat v1, grist-backend.js) et feraient échouer tout le
// lot d'actions ; un texte Grist n'ayant pas de longueur maximale, le
// remapping ne perd rien.
const GRIST_TYPES = { LongText: "Text", Link: "Text" };

// Colonne simple (saisie).
const col = (id, label, fields) => {
  const f = { ...fields };
  if (f.type && GRIST_TYPES[f.type]) f.type = GRIST_TYPES[f.type];
  return { id, label, fields: f };
};
// Colonne formule. Les formules sont écrites indentées dans les template
// literals : on retire l'indentation commune, sinon le sandbox Python jette
// une IndentationError (constat P1, 16/12/2026).
const dedent = (s) => {
  const lines = s.replace(/^\n/, "").split("\n");
  const corps = lines.filter((l) => l.trim());
  const min = corps.length ? Math.min(...corps.map((l) => l.match(/^ */)[0].length)) : 0;
  return lines.map((l) => l.slice(min)).join("\n").trim();
};
const fml = (id, label, type, formula) => ({
  id, label,
  fields: { type, isFormula: true, formula: dedent(formula) },
});
// Colonne formule déclenchée : une colonne de données (isFormula false)
// munie d'une formule par défaut, recalculée à chaque création de ligne et
// à chaque mise à jour manuelle (recalcWhen 2, MANUAL_UPDATES). Seul ce
// genre de colonne reçoit le paramètre « user » (le compte qui écrit) :
// les formules classiques ne le connaissent pas, et USER() n'existe que
// dans les règles d'accès (constat sandbox grist-core 1.7.22).
const trg = (id, label, type, formula) => ({
  id, label,
  fields: { type, isFormula: false, formula: dedent(formula), recalcWhen: 2 },
});
// Référence simple ou liste. Découverte P1 (sonde du 16/12/2026) : via REST,
// la table cible se porte DANS la chaîne de type (« Reference:Table »,
// « ReferenceList:Table ») ; un targetTableId séparé est refusé par le sandbox
// (ReferenceList.__init__() missing 'table_id').
const ref = (id, label, target, visibleCol, multiple = false) => ({
  id, label,
  fields: {
    type: (multiple ? "ReferenceList:" : "Reference:") + target,
    visibleCol,
  },
});

// ---------- Le modèle ----------

export const TABLES = [

  // 1. Établissement : une ligne, identité de l'établissement support.
  {
    id: "Etablissement",
    columns: [
      col("Denomination", "Dénomination", { type: "Text" }),
      col("Acronyme", "Acronyme", { type: "Text" }),
      col("Tutelle", "Tutelle", { type: "Text" }), // verrouillée : « Ministère chargé de l'agriculture »
      col("Adresse", "Adresse", { type: "Text" }),
      col("Code_postal", "Code postal", { type: "Text" }),
      col("Ville", "Ville", { type: "Text" }),
      col("Telephone", "Téléphone", { type: "Text" }),
      col("Email", "Courriel", { type: "Text" }),
      col("Site_web", "Site web", { type: "Text" }),
      col("Logo", "Logo (chemin ou URL)", { type: "Text" }),
      col("Entete_documents", "En-tête des documents", { type: "Choice", widgetOptions: choice(ENTETES_DOCUMENT) }),
      col("Dirigeant", "Dirigeant (nom)", { type: "Text" }),
      col("Qualite_dirigeant", "Qualité du dirigeant", { type: "Text" }),
      col("Civilite_dirigeant", "Civilité du dirigeant", { type: "Choice", widgetOptions: choice(["Mme", "M."]) }),
    ],
    seed: [{}], // une ligne vide, prête à renseigner
  },

  // 2. Sections : plusieurs par document (usagers, EC, écoles internes, commune).
  {
    id: "Sections",
    columns: [
      col("Structure", "Libellé de la section", { type: "Text" }),
      col("Type", "Type", { type: "Choice", widgetOptions: choice(TYPES_SECTION) }),
      col("Portee", "Portée", { type: "Choice", widgetOptions: choice(PORTEES_SECTION) }),
      ref("Etablissements", "Établissements d'origine", "Etablissement", "Acronyme", true),
      col("Acronyme", "Acronyme (numérotation)", { type: "Text" }),
      ref("President", "Président", "Membres", "NOM"),
      ref("Vice_president", "Vice-président", "Membres", "NOM"),
      ref("Secretaires", "Secrétaires", "Secretaires", "NOM", true),
      col("Email", "Courriel du secrétariat", { type: "Text" }),
      col("Adresse_secreteriat", "Adresse du secrétariat", { type: "Text" }),
      col("Logo", "Logo (chemin ou URL)", { type: "Text" }),
      col("Active", "Active", { type: "Bool" }),
      // Président empêché : le vice-président signe toutes les pièces de
      // la section (remplacement durable). L'absence brève, le temps
      // d'un document, se règle document par document (colonne VP de
      // Documents, case dans l'espace de rédaction).
      col("VP", "Président empêché (le vice-président signe)", { type: "Bool" }),
    ],
  },

  // 3. Secretaires : les utilisateurs de l'outil (R. 712-28 : indépendance).
  {
    id: "Secretaires",
    columns: [
      col("Prenom", "Prénom", { type: "Text" }),
      col("NOM", "Nom", { type: "Text" }),
      col("Email", "Courriel (compte Grist)", { type: "Text" }),
      col("Fonction", "Fonction", { type: "Text" }),
    ],
  },

  // Attributions : qui suit quelle affaire. Le poste de commande vit dans
  // les Paramètres (sous-page Attribution) ; un secrétaire déclaré comme
  // titulaire d'affaires ne voit, dans la file, que les siennes.
  {
    id: "Attributions",
    columns: [
      ref("Affaire", "Affaire", "Affaires", "Numero"),
      ref("Secretaire", "Secrétaire titulaire", "Secretaires", "NOM"),
    ],
  },

  // 4. Membres : composition des sections, mandats, incompatibilités.
  {
    id: "Membres",
    columns: [
      ref("Section", "Section", "Sections", "Structure"),
      col("Civilite", "Civilité", { type: "Choice", widgetOptions: choice(CIVILITES) }),
      col("Prenom", "Prénom", { type: "Text" }),
      col("NOM", "Nom", { type: "Text" }),
      col("Genre", "Genre", { type: "Choice", widgetOptions: choice(GENRES) }),
      col("College", "Collège", { type: "Choice", widgetOptions: choice(COLLEGES) }),
      col("Statut", "Titulaire ou suppléant", { type: "Choice", widgetOptions: choice(STATUTS_MEMBRE) }),
      col("Mandat_debut", "Début de mandat", { type: "Date" }),
      col("Mandat_fin", "Fin de mandat", { type: "Date" }),
      col("Email", "Courriel", { type: "Text" }),
      col("Incompatibilites", "Incompatibilités", { type: "ChoiceList", widgetOptions: choice(INCOMPATIBILITES) }),
      col("Note", "Note", { type: "Text" }),
      fml("En_fonctions", "En fonctions", "Bool", `
        # R. 812-24-20 : les membres restent en fonctions jusqu'à désignation des successeurs.
        return not $Mandat_fin or $Mandat_fin >= TODAY()
      `),
    ],
  },

  // 5. Personnes : poursuivis, victimes, témoins.
  {
    id: "Personnes",
    columns: [
      col("Type", "Type", { type: "Choice", widgetOptions: choice(TYPES_PERSONNE) }),
      col("Civilite", "Civilité", { type: "Choice", widgetOptions: choice(CIVILITES) }),
      col("Prenom", "Prénom", { type: "Text" }),
      col("NOM", "Nom", { type: "Text" }),
      col("Genre", "Genre", { type: "Choice", widgetOptions: choice(GENRES) }),
      col("Date_naissance", "Date de naissance", { type: "Date" }),
      col("INE", "INE (usagers)", { type: "Text" }),
      col("Corps", "Corps ou grade (personnel)", { type: "Text" }),
      col("Email", "Courriel", { type: "Text" }),
      col("Telephone", "Téléphone", { type: "Text" }),
      col("Adresse", "Adresse", { type: "Text" }),
      col("Code_postal", "Code postal", { type: "Text" }),
      col("Ville", "Ville", { type: "Text" }),
      ref("Etablissement", "Établissement", "Etablissement", "Acronyme"),
      fml("Mineur", "Mineur", "Bool", `
        # Responsables légaux à convoquer si mineur (R. 811-27).
        return $Date_naissance is not None and TODAY().year - $Date_naissance.year - ((TODAY().month, TODAY().day) < ($Date_naissance.month, $Date_naissance.day)) < 18
      `),
    ],
  },

  // 6. Affaires : dossier vu par la section. L'état est dérivé, jamais saisi.
  {
    id: "Affaires",
    columns: [
      col("Numero", "Numéro d'affaire", { type: "Text" }),
      ref("Section", "Section compétente", "Sections", "Structure"),
      col("Procedure", "Procédure", { type: "Choice", widgetOptions: choice(PROCEDURES) }),
      ref("Poursuivi", "Personne poursuivie", "Personnes", "NOM"),
      col("Auteur_poursuites", "Auteur des poursuites", { type: "Choice", widgetOptions: choice(AUTEURS_POURSUITES) }),
      ref("Categorie_faits", "Catégorie de faits", "Catalogues", "Libelle"),
      col("Resume_faits", "Résumé des faits", { type: "Text" }),
      // Carte 175 : sens de la décision montré dans l'espace public de
      // suivi. Vide = calculé automatiquement depuis la décision
      // définitive ; saisi = prime sur le calcul (main du secrétaire).
      col("Sens_decision", "Sens de la décision (vue publique)", { type: "Text" }),
      col("Date_enregistrement", "Date d'enregistrement", { type: "Date" }),
      fml("Annee", "Année", "Int", `
        return $Date_enregistrement.year if $Date_enregistrement else None
      `),
      fml("Voie_procedure", "Voie de procédure", "Text", `
        # Phase 2 : la voie combine le type de section et la procédure ;
        # c'est la clé de la machine à états (table Etapes). La procédure
        # simplifiée R. 811-40 ne concerne que les usagers.
        if not $Section:
          return None
        if $Section.Type == "Enseignants-chercheurs":
          return "Enseignants-chercheurs — Ordinaire"
        return ($Section.Type or "Usagers") + " — " + ($Procedure or "Ordinaire")
      `),
      {
        id: "Etat", label: "État (dérivé des actes)",
        fields: {
          type: "Choice", isFormula: true,
          widgetOptions: choice(["Pré-saisine", "Poursuite décidée", "Reprise en voie ordinaire", "Enregistrée", "Saisine", "Communication", "Instruction", "Examen", "Supplément d'instruction", "Renvoi d'examen", "Délibéré", "Décision rendue", "Homologation", "Notifiée", "Audience", "Rapport reçu", "Appel", "Terminée"]),
          formula: dedent(`
        # Machine à états déclarative (phase 2) : la lecture est
        # CHRONOLOGIQUE — l'état est le libellé de l'étape déclenchée par
        # le dernier acte daté ; à égalité de date, l'étape la plus haute
        # l'emporte. Les boucles de la procédure (renvoi d'examen,
        # retombée en voie ordinaire après bascule) sont ainsi suivies ;
        # à défaut d'acte, c'est l'état de la première étape de la voie.
        voie = $Voie_procedure
        if not voie:
          return None
        etapes = sorted(Etapes.lookupRecords(Voie=voie), key=lambda e: e.Ordre)
        if not etapes:
          return None
        declencheurs = {e.Acte_declencheur: e for e in etapes}
        actes = sorted([a for a in Actes.lookupRecords(Affaire=$id)
                        if a.Date and a.Type in declencheurs],
                       key=lambda a: (a.Date, declencheurs[a.Type].Ordre))
        etat = declencheurs[actes[-1].Type].Libelle if actes else etapes[0].Libelle
        # Un recours en cours suspend le cycle : l'affaire vit son appel,
        # même après la notification de la décision.
        recours = [r for r in Recours.lookupRecords(Affaire=$id) if (r.Issue or "En cours") == "En cours"]
        return "Appel" if recours else etat
        `),
        },
      },
      fml("Prochaine_action", "Prochaine action", "Text", `
        # Le geste suivant : enregistrer l'acte déclencheur de la prochaine
        # étape non optionnelle — lecture chronologique, comme Etat. Une
        # étape de boucle (Renvoi d'examen) ramène à l'étape visée par
        # Retour_vers : c'est elle, le prochain geste. « — » quand la voie
        # est parcourue.
        voie = $Voie_procedure
        if not voie:
          return None
        etapes = sorted(Etapes.lookupRecords(Voie=voie), key=lambda e: e.Ordre)
        declencheurs = {e.Acte_declencheur: e for e in etapes}
        actes = sorted([a for a in Actes.lookupRecords(Affaire=$id)
                        if a.Date and a.Type in declencheurs],
                       key=lambda a: (a.Date, declencheurs[a.Type].Ordre))
        if not actes:
          suivante = etapes[0] if etapes else None
        else:
          derniere = declencheurs[actes[-1].Type]
          if getattr(derniere, "Retour_vers", None):
            suivante = next((e for e in etapes if e.Libelle == derniere.Retour_vers), None)
          else:
            suivante = next((e for e in etapes if e.Ordre > derniere.Ordre and not e.Optionnelle), None)
        if suivante is None:
          return "—"
        return "Enregistrer : " + (suivante.Acte_declencheur or "?") + " (" + suivante.Libelle + ")"
      `),
      fml("Archivee", "Archivée", "Bool", `
        # Archivage (16 décembre 2026) : une affaire close
        # bascule en archives à la fin du délai d'appel — deux mois après la
        # notification — ou dès l'acte de clôture enregistré. Un recours
        # en cours suspend la bascule : l'affaire reste dans la file
        # jusqu'à son issue. Les archives restent consultables par année.
        recours = [r for r in Recours.lookupRecords(Affaire=$id) if (r.Issue or "En cours") == "En cours"]
        if recours:
          return False
        types = set(a.Type for a in Actes.lookupRecords(Affaire=$id))
        if "Clôture" in types:
          return True
        fins = [d.Fin_delai_appel for d in Decisions.lookupRecords(Affaire=$id) if d.Fin_delai_appel]
        return bool(fins) and max(fins) < TODAY()
      `),
      fml("Prochaine_echeance", "Prochaine échéance", "Date", `
        # La plus proche des échéances dérivées des actes, si elle est future.
        ech = [a.Echeance for a in Actes.lookupRecords(Affaire=$id) if a.Echeance]
        futurs = [e for e in ech if e > TODAY()]
        return min(futurs) if futurs else None
      `),
      fml("Nb_actes", "Nombre d'actes", "Int", `
        return len(Actes.lookupRecords(Affaire=$id))
      `),
    ],
  },

  // 7. Actes : la colonne vertébrale. Un geste daté = une ligne.
  {
    id: "Actes",
    columns: [
      ref("Affaire", "Affaire", "Affaires", "Numero"),
      col("Type", "Type d'acte", { type: "Choice", widgetOptions: choice(TYPES_ACTE) }),
      col("Date", "Date", { type: "Date" }),
      col("Auteur", "Auteur (compte)", { type: "Text" }),
      col("Objet", "Objet", { type: "Text" }),
      ref("Seance", "Séance", "Seances", "Date"),
      ref("Pieces", "Pièces liées", "Pieces", "Designation", true),
      col("Commentaire", "Commentaire", { type: "Text" }),
      fml("Echeance", "Échéance dérivée", "Date", `
        # Phase 2 : les délais vivent dans Catalogues (catégorie Paramètre) ;
        # la formule ne fait que lire la clé correspondant au type d'acte.
        def _param(cle):
          for r in Catalogues.lookupRecords(Categorie="Paramètre", Cle=cle):
            try:
              return float(r.Valeur)
            except Exception:
              pass
          return None
        def _plus_mois(d, n):
          m = d.month + int(n)
          y = d.year + (m - 1) // 12
          m = (m - 1) % 12 + 1
          fin = datetime.date(y, m, 1) + datetime.timedelta(days=31)
          fin = datetime.date(fin.year, fin.month, 1) - datetime.timedelta(days=1)
          return datetime.date(y, m, min(d.day, fin.day))
        JOURS = {
          "Convocation": "delai_convocation_jours",
          "Consultation du dossier": "delai_consultation_dossier_jours",
          "Entretien simplifié": "delai_entretien_r811_40_jours",
          "Réponse à la proposition": "delai_reponse_proposition_jours",
          "Récusation": "delai_recusation_jours",
          "Clôture": "delai_cloture_instruction_jours",
        }
        MOIS = {
          "Renvoi de section": "delai_decision_renvoi_mois",
          "Supplément d'instruction": "delai_supplement_mois",
          "Notification": "delai_recours_mois",
        }
        if not $Date:
          return None
        voie = $Affaire.Voie_procedure if $Affaire else None
        # Le délai de remise du rapport court depuis la désignation :
        # rapporteurs désignés par le président de la commission (usagers,
        # R. 812-24-6 / R. 811-29) ou commission d'instruction (EC, R. 712-33).
        if $Type == "Désignation du rapporteur" and voie and voie.startswith("Usagers"):
          cle, unite = "delai_rapport_usagers_mois", "mois"
        elif $Type == "Commission d'instruction":
          cle, unite = "delai_rapport_ec_mois", "mois"
        elif $Type in JOURS:
          cle, unite = JOURS[$Type], "jours"
        elif $Type in MOIS:
          cle, unite = MOIS[$Type], "mois"
        else:
          return None
        v = _param(cle)
        if v is None:
          return None
        if unite == "jours":
          return $Date + datetime.timedelta(days=int(v))
        return _plus_mois($Date, v)
      `),
      fml("Commission_effectif", "Commission : membres appelés", "Int", `
        # Composition de la commission / formation pour CETTE affaire à CETTE
        # séance (R. 812-24-6, R. 812-24-15) : les commissions se composent
        # affaire par affaire, même quand plusieurs affaires passent à la
        # même séance.
        if $Type != "Séance" or not $Seance or not $Affaire or $Seance.Type not in (${COLLEGE_PY}):
          return None
        parts = Participations.lookupRecords(Seance=$Seance, Affaire=$Affaire)
        return len(set(p.Membre for p in parts if p.Membre))
      `),
      fml("Commission_presents", "Commission : membres présents", "Int", `
        if $Type != "Séance" or not $Seance or not $Affaire or $Seance.Type not in (${COLLEGE_PY}):
          return None
        parts = Participations.lookupRecords(Seance=$Seance, Affaire=$Affaire)
        return len(set(p.Membre for p in parts if p.Present and p.Membre))
      `),
      fml("Quorum_commission", "Quorum de la commission", "Bool", `
        # Quorum affaire par affaire (R. 812-24-21, R. 811-32) : moitié des
        # membres appelés pour cette affaire, au moins trois, président
        # présent. Seuil éditable dans Catalogues (quorum_minimal). Hors
        # séance de collège (entretien, instruction...), pas de quorum.
        if $Type != "Séance" or not $Seance or not $Affaire or $Seance.Type not in (${COLLEGE_PY}):
          return None
        parts = Participations.lookupRecords(Seance=$Seance, Affaire=$Affaire)
        appeles = set(p.Membre for p in parts if p.Membre)
        presents = set(p.Membre for p in parts if p.Present and p.Membre)
        president_present = any(p.Role == "Président" and p.Present for p in parts)
        qmin = 3
        for r in Catalogues.lookupRecords(Categorie="Paramètre", Cle="quorum_minimal"):
          try:
            qmin = int(float(r.Valeur))
          except Exception:
            pass
        return bool(president_present) and len(presents) >= max(qmin, (len(appeles) + 1) // 2)
      `),
      fml("Effectif_attendu", "Effectif légal attendu", "Int", `
        # Usagers : commission de discipline de dix membres (R. 812-24-6).
        # EC : formation de jugement selon le corps poursuivi — six membres
        # pour un professeur ou directeur de recherche (R. 812-24-12), huit
        # pour un maître de conférences ou chargé de recherche (R. 812-24-13),
        # quatre pour un autre enseignant (R. 812-24-14). Effectifs éditables
        # dans Catalogues.
        if $Type != "Séance" or not $Affaire:
          return None
        if $Seance and $Seance.Type not in (${COLLEGE_PY}):
          return None
        def _param(cle):
          for r in Catalogues.lookupRecords(Categorie="Paramètre", Cle=cle):
            try:
              return int(float(r.Valeur))
            except Exception:
              pass
          return None
        voie = $Affaire.Voie_procedure or ""
        if voie.startswith("Usagers"):
          return _param("effectif_commission_usagers")
        corps = ($Affaire.Poursuivi.Corps or "").lower() if $Affaire.Poursuivi else ""
        if not corps:
          return None
        if "directeur de recherche" in corps or corps.startswith("professeur"):
          return _param("effectif_formation_professeur")
        if "maître de conférences" in corps or "maitre de conferences" in corps or "chargé de recherche" in corps or "charge de recherche" in corps:
          return _param("effectif_formation_mcf")
        return _param("effectif_formation_autre_enseignant")
      `),
      fml("Composition_conforme", "Composition conforme", "Bool", `
        # Contrôle de composition : l'effectif de la commission pour cette
        # affaire doit égaler l'effectif légal.
        if $Type != "Séance" or not $Seance or not $Affaire or $Effectif_attendu is None:
          return None
        return $Commission_effectif == $Effectif_attendu
      `),
      fml("Documents_attendus", "Documents attendus", "Text", `
        # Les écrits appelés par cet acte, selon la voie de procédure :
        # inventaire exhaustif dans la table Documents_actes (éditable).
        # Les écrits conditionnels portent leur condition entre parenthèses.
        if not $Affaire:
          return None
        voie = $Affaire.Voie_procedure
        if not voie:
          return None
        rows = sorted(Documents_actes.lookupRecords(Voie=voie, Acte=$Type), key=lambda d: d.Ordre or 0)
        out = []
        for d in rows:
          label = d.Trame or d.Objet
          if d.Condition and d.Condition != "Toujours":
            label = label + " (" + d.Condition + ")"
          out.append(label)
        return " ; ".join(out) if out else None
      `),
    ],
  },

  // 8. Pieces : bordereau récapitulatif (R. 712-30, R. 811-26).
  {
    id: "Pieces",
    columns: [
      ref("Affaire", "Affaire", "Affaires", "Numero"),
      col("Numero_bordereau", "N° au bordereau", { type: "Int" }),
      col("Designation", "Désignation", { type: "Text" }),
      col("Nature", "Nature", { type: "Choice", widgetOptions: choice(NATURES_PIECE) }),
      col("Dossier", "Dossier", { type: "Text" }),
      col("Date_piece", "Date de la pièce", { type: "Date" }),
      col("Fichier", "Fichier", { type: "Attachments" }),
      col("Fournie_par", "Fournie par", { type: "Choice", widgetOptions: choice(SOURCES_PIECE) }),
      col("Audience", "Audience (publication)", { type: "ChoiceList", widgetOptions: choice(AUDIENCES_PUB) }),
      // Corbeille : la suppression est un déréférencement réversible ; le
      // vidage définitif déréférence le fichier puis balaie les orphelins
      // (l'API Grist n'expose pas de suppression d'une pièce individuelle).
      col("En_corbeille", "En corbeille", { type: "Bool" }),
      col("Date_corbeille", "Mise en corbeille le", { type: "Date" }),
      col("Vide_le", "Vidée le (définitif)", { type: "Date" }),
    ],
  },

  // 9. Seances : préparation et tenue. Le quorum est dérivé des participations.
  {
    id: "Seances",
    columns: [
      ref("Section", "Section", "Sections", "Structure"),
      col("Type", "Type de séance", { type: "Choice", widgetOptions: choice(TYPES_SEANCE) }),
      col("Date", "Date", { type: "Date" }),
      col("Heure", "Heure", { type: "Text" }),
      col("Lieu", "Lieu", { type: "Text" }),
      fml("Appelles", "Membres appelés", "Int", `
        # Membres DISTINCTS : une séance peut examiner plusieurs affaires
        # et un même membre siéger dans plusieurs commissions (une
        # participation par affaire) ; il ne compte qu'une fois.
        return len(set(p.Membre for p in Participations.lookupRecords(Seance=$id) if p.Membre))
      `),
      fml("Presents", "Membres présents", "Int", `
        return len(set(p.Membre for p in Participations.lookupRecords(Seance=$id) if p.Present and p.Membre))
      `),
      fml("Quorum", "Quorum réuni", "Bool", `
        # Seules les séances de collège (formation qui délibère : examen,
        # audience, délibéré) calculent un quorum (R. 812-24-21, R. 811-32).
        # Les autres types (installation, entretien, instruction...) n'en
        # relèvent pas : colonne vide, la présence y reste libre.
        if $Type not in (${COLLEGE_PY}):
          return None
        # La moitié des membres appelés, au moins trois, président présent.
        # Le quorum par commission (affaire par affaire) relève du moteur
        # procédural (phase 2).
        parts = Participations.lookupRecords(Seance=$id)
        appeles = set(p.Membre for p in parts if p.Membre)
        presents = set(p.Membre for p in parts if p.Present and p.Membre)
        president = [p for p in parts if p.Role == "Président" and p.Present]
        return bool(president) and len(presents) >= max(3, (len(appeles) + 1) // 2)
      `),
      {
        id: "Affaires", label: "Affaires examinées",
        fields: {
          type: "ReferenceList:Affaires", isFormula: true,
          formula: "return [a.Affaire for a in Actes.lookupRecords(Seance=$id) if a.Affaire]",
        },
      },
    ],
  },

  // 10. Participations : qui siège, avec quel rôle, pour quelle séance —
  // et pour quelle affaire quand la séance en examine plusieurs : la
  // commission de discipline (R. 812-24-6) et la formation de jugement
  // (R. 812-24-15) se composent affaire par affaire. Vide = siège pour
  // toute la séance (actes internes, délibéré hors affaire).
  {
    id: "Participations",
    columns: [
      ref("Seance", "Séance", "Seances", "Date"),
      ref("Membre", "Membre", "Membres", "NOM"),
      ref("Affaire", "Affaire (commission)", "Affaires", "Numero"),
      col("Role", "Rôle", { type: "Choice", widgetOptions: choice(ROLES_PARTICIPATION) }),
      col("Present", "Présent", { type: "Bool" }),
      ref("Remplace", "Remplace (membre empêché)", "Membres", "NOM"),
      col("Recusation", "Récusation", { type: "Choice", widgetOptions: choice(ETATS_RECUSATION) }),
      col("Audience_entiere", "A assisté à toute l'audience", { type: "Bool" }),
    ],
  },

  // 11. Decisions : sanctions, nullités, dates légales, effacement.
  {
    id: "Decisions",
    columns: [
      ref("Affaire", "Affaire", "Affaires", "Numero"),
      ref("Seance", "Séance", "Seances", "Date"),
      col("Nature", "Nature", { type: "Choice", widgetOptions: choice(NATURES_DECISION) }),
      ref("Sanction", "Sanction", "Catalogues", "Libelle"),
      col("Autre_issue", "Issue (si non sanction)", { type: "Text" }),
      col("Sursis", "Sursis", { type: "Bool" }),
      col("Duree_sanction", "Durée prononcée", { type: "Text" }),
      col("Nullites", "Nullités", { type: "ChoiceList", widgetOptions: choice(NULLITES) }),
      col("Vote", "Scrutin secret (résultats)", { type: "Text" }),
      col("Date_seance", "Date de séance", { type: "Date" }),
      col("Date_prononcement", "Date du prononcé", { type: "Date" }),
      col("Date_notification", "Date de notification", { type: "Date" }),
      ref("Signe_president", "Signée par (président)", "Membres", "NOM"),
      ref("Signe_secretaire", "Signée par (secrétaire)", "Secretaires", "NOM"),
      // Registre des actes : numéro séquentiel par section et par année,
      // attribué par la page Décisions, jamais réutilisé.
      col("Numero_acte", "N° d'acte", { type: "Text" }),
      fml("Fin_delai_appel", "Fin du délai d'appel (2 mois)", "Date", `
        # R. 712-43 transposé : deux mois à compter de la notification,
        # quantième reporté au dernier jour du mois si besoin.
        d = $Date_notification
        if not d:
          return None
        m = d.month + 2
        y = d.year + (m - 1) // 12
        m = (m - 1) % 12 + 1
        fin = datetime.date(y, m, 1) + datetime.timedelta(days=31)
        fin = datetime.date(fin.year, fin.month, 1) - datetime.timedelta(days=1)
        return datetime.date(y, m, min(d.day, fin.day))
      `),
      fml("Effacement_prevu", "Effacement prévu (3 ans)", "Date", `
        # R. 811-13-1 (usagers 1° à 3°) et R. 712-42 (EC : blâme, rappel à l'ordre).
        d = $Date_notification
        if $Sanction and $Sanction.Effacable and d:
          try:
            return datetime.date(d.year + 3, d.month, d.day)
          except ValueError:
            return datetime.date(d.year + 3, 3, 1)
        return None
      `),
    ],
  },

  // Recours : les recours formés contre les décisions définitives. Un
  // recours en cours maintient l'affaire dans la file (état « Appel »,
  // pas d'archivage automatique à la fin du délai d'appel).
  {
    id: "Recours",
    columns: [
      ref("Affaire", "Affaire", "Affaires", "Numero"),
      ref("Decision", "Décision contestée", "Decisions", "Nature"),
      col("Juridiction", "Juridiction", { type: "Choice", widgetOptions: choice(JURIDICTIONS) }),
      col("Type_de_recours", "Type de recours", { type: "Choice", widgetOptions: choice(TYPES_RECOURS) }),
      col("Date_d_introduction", "Date d'introduction", { type: "Date" }),
      col("Issue", "Issue", { type: "Choice", widgetOptions: choice(ISSUES_RECOURS) }),
      col("Observations", "Observations", { type: "LongText" }),
    ],
  },

  // Jonctions : plusieurs affaires jugées par une même décision. Rien
  // n'est fusionné : une affaire jointe lit la décision de son affaire de
  // tête, et défaire la jonction (supprimer la ligne) rend à chaque affaire
  // son indépendance — c'est ce qui rend l'opération réversible.
  {
    id: "Jonctions",
    columns: [
      ref("Affaire_de_tete", "Affaire de tête", "Affaires", "Numero"),
      ref("Affaires_jointes", "Affaires jointes", "Affaires", "Numero", true),
      col("Date_de_la_jonction", "Date de la jonction", { type: "Date" }),
      col("Motif", "Motif", { type: "Text" }),
      col("Observations", "Observations", { type: "LongText" }),
    ],
  },

  // 12. Documents : chaque document généré, rattaché à l'acte qui l'appelle.
  {
    id: "Documents",
    columns: [
      ref("Affaire", "Affaire", "Affaires", "Numero"),
      ref("Trame", "Trame", "Trames", "Nom"),
      ref("Acte", "Acte appelant", "Actes", "Type"),
      col("Statut", "Statut", { type: "Choice", widgetOptions: choice(STATUTS_DOCUMENT) }),
      col("Version", "Version", { type: "Int" }),
      col("Date", "Date", { type: "Date" }),
      ref("Destinataire_pers", "Destinataire (personne)", "Personnes", "NOM"),
      ref("Destinataire_inst", "Destinataire (institutionnel)", "Destinataires", "Nom_complet"),
      col("Contenu", "Contenu figé", { type: "Text" }),
      col("Fichier", "Version signée", { type: "Attachments" }),
      col("Audience", "Audience (publication)", { type: "ChoiceList", widgetOptions: choice(AUDIENCES_PUB) }),
      // Absence brève du président : ce document seul est signé par le
      // vice-président (voir contacts.js, presidentEffectif).
      col("VP", "Signé par le vice-président", { type: "Bool" }),
    ],
  },

  // 13. Trames : contenu de départ (37 trames v1 reprises), éditables ensuite.
  {
    id: "Trames",
    columns: [
      col("Nom", "Nom", { type: "Text" }),
      ref("Format", "Format", "Formats", "Nom"),
      col("Auteur", "Auteur", { type: "Choice", widgetOptions: choice(AUTEURS_TRAME) }),
      col("Destinataire", "Destinataire", { type: "Choice", widgetOptions: choice(DESTINATAIRES_TRAME) }),
      col("Public", "Public", { type: "Choice", widgetOptions: choice(PUBLICS) }),
      col("Voie", "Voie de procédure", { type: "Choice", widgetOptions: choice(VOIES_TRAME) }),
      col("Objet", "Objet", { type: "Text" }),
      col("Template_contenu", "Contenu", { type: "Text" }),
      col("Decision_definitive", "Décision définitive", { type: "Bool" }),
      col("Audience_defaut", "Audience par défaut (publication)", { type: "ChoiceList", widgetOptions: choice(AUDIENCES_PUB) }),
      col("Active", "Active", { type: "Bool" }),
    ],
  },

  // 14. Formats : feuilles de style des documents (Courrier, Décision...).
  {
    id: "Formats",
    columns: [
      col("Nom", "Nom", { type: "Text" }),
      col("Categorie", "Catégorie", { type: "Text" }),
      col("Organe", "Organe", { type: "Text" }),
      col("Feuille_de_style", "Feuille de style", { type: "Text" }),
    ],
  },

  // 15. Catalogues : sanctions, motifs, paramètres. Éditables, jamais dans le code.
  {
    id: "Catalogues",
    columns: [
      col("Categorie", "Catégorie", { type: "Choice", widgetOptions: choice(CATEGORIES_CATALOGUE) }),
      col("Libelle", "Libellé", { type: "Text" }),
      col("Groupe", "Groupe", { type: "Text" }),
      col("Public", "Public", { type: "Choice", widgetOptions: choice(PUBLICS) }),
      col("Duree_max_mois", "Durée maximale (mois)", { type: "Int" }),
      col("Sursis_possible", "Sursis possible", { type: "Bool" }),
      col("Effacable", "Effaçable (3 ans)", { type: "Bool" }),
      col("Texte_de_reference", "Texte de référence", { type: "Text" }),
      col("Cle", "Clé (paramètre)", { type: "Text" }),
      col("Valeur", "Valeur (paramètre)", { type: "Text" }),
      col("Description", "Description", { type: "Text" }),
      col("Ordre", "Ordre (gravité)", { type: "Int" }),
    ],
  },

  // 16. Destinataires : correspondants institutionnels (ministre, médiateur...).
  {
    id: "Destinataires",
    columns: [
      ref("Sections", "Sections concernées", "Sections", "Structure", true),
      col("Qualite", "Qualité", { type: "Text" }),
      col("Nom_complet", "Nom complet", { type: "Text" }),
      col("Adresse", "Adresse", { type: "Text" }),
      col("Formule_de_politesse", "Formule de politesse", { type: "Text" }),
      col("Signature", "Signature", { type: "Text" }),
    ],
  },

  // 17. Etapes : la machine à états déclarative (phase 2). Une ligne par
  // étape de chaque voie de procédure ; l'état d'une affaire est le libellé
  // de la dernière étape dont l'acte déclencheur est enregistré. Éditable :
  // un établissement adapte libellés, ordre ou déclencheurs sans toucher
  // au code.
  {
    id: "Etapes",
    columns: [
      col("Voie", "Voie", { type: "Choice", widgetOptions: choice(VOIES) }),
      col("Cle", "Clé", { type: "Text" }),
      col("Libelle", "État affiché", { type: "Text" }),
      col("Acte_declencheur", "Acte déclencheur", { type: "Choice", widgetOptions: choice(TYPES_ACTE) }),
      col("Ordre", "Ordre", { type: "Int" }),
      col("Optionnelle", "Étape optionnelle", { type: "Bool" }),
      // Boucles : une étape de renvoi ramène la procédure à l'étape visée
      // (libellé exact) : « prochaine action » désigne alors son acte.
      col("Retour_vers", "Retour vers (état)", { type: "Text" }),
      col("Description", "Description (fondement)", { type: "Text" }),
    ],
  },

  // 18. Documents_actes : les documents attendus par acte et par voie
  // (inventaire exhaustif des courriers et écrits de procédure, audit du
  // 16 décembre 2026). Chaque ligne : l'écrit, son acteur, son destinataire,
  // sa formalité, son délai, sa condition et son fondement. La phase 4
  // branchera la génération documentaire sur la colonne Trame.
  {
    id: "Documents_actes",
    columns: [
      col("Voie", "Voie", { type: "Choice", widgetOptions: choice(VOIES) }),
      col("Acte", "Acte", { type: "Choice", widgetOptions: choice(TYPES_ACTE) }),
      col("Objet", "Écrit", { type: "Text" }),
      col("Trame", "Trame (nom)", { type: "Text" }),
      col("Acteur", "Acteur", { type: "Text" }),
      col("Destinataire", "Destinataire", { type: "Text" }),
      col("Formalite", "Formalité", { type: "Text" }),
      col("Delai", "Délai", { type: "Text" }),
      col("Condition", "Condition", { type: "Choice", widgetOptions: choice(CONDITIONS_DOC) }),
      col("Fondement", "Fondement", { type: "Text" }),
      col("Ordre", "Ordre", { type: "Int" }),
    ],
  },

  // 19. Messages : discussion interne du dossier, réservée au secrétariat
  // et à la présidence de section (rôles de l'interface) ; le périmètre
  // suit la section, comme le reste du dossier. L'auteur est inscrit par
  // le document lui-même : la formule se déclenche à l'écriture
  // (recalcWhen ; éprouvé sur Grist 1.7.22 le 16/12/2026 — déclenche à la
  // création comme à la modification, et recalcDeps n'est pas assignable
  // par l'API REST, qui n'accepte que des valeurs simples) et lit le
  // compte Grist de l'auteur du geste. En accès anonyme, user.* lève :
  // la formule reste défensive et l'auteur paraît vide.
  {
    id: "Messages",
    columns: [
      ref("Affaire", "Affaire", "Affaires", "Numero"),
      col("Texte", "Message", { type: "Text" }),
      {
        id: "Auteur", label: "Auteur (compte)",
        fields: {
          type: "Text", isFormula: true, recalcWhen: 1,
          formula: dedent(`
            try:
              return user.Name or user.Email or None
            except Exception:
              return None
          `),
        },
      },
      col("Date", "Date", { type: "DateTime" }),
    ],
  },

  // 20. GristHidden_IA : configuration de l'assistant IA. Le préfixe
  // GristHidden_ retire la table des listes de l'interface Grist, mais
  // elle vit dans le document : configuration et clé API persistent
  // avec lui et se partagent à tous ses utilisateurs. Une seule ligne.
  {
    id: "GristHidden_IA",
    columns: [
      col("Url", "URL de base de l'API", { type: "Text" }),
      col("Modele", "Modèle", { type: "Text" }),
      col("Cle", "Clé API", { type: "Text" }),
      col("Instructions", "Instructions système", { type: "Text" }),
      col("Proxy", "Proxy CORS (optionnel)", { type: "Text" }),
      col("Actif", "Assistant activé", { type: "Bool" }),
    ],
  },

  // 21. Affaire_Personnes : qui est quoi dans l'affaire (qualité renseignée
  // par le secrétariat) — le point de départ de l'espace du mis en cause.
  {
    id: "Affaire_Personnes",
    columns: [
      ref("Affaire", "Affaire", "Affaires", "Numero"),
      ref("Personne", "Personne", "Personnes", "NOM"),
      col("Qualite", "Qualité", { type: "Choice", widgetOptions: choice(QUALITES_AFFAIRE) }),
    ],
  },

  // 22. Suivi_Acces : les habilitations de suivi, côté privé (gestion,
  // audit, reprise). Les personnes concernées n'ont pas de compte : l'accès
  // passe par un lien personnel portant un jeton opaque (LinkKey Grist,
  // paramètre d'URL « jeton_ »), généré à l'activation et recopié dans les
  // tables Pub_ par le widget. Le courriel n'est qu'une coordonnée de contact.
  {
    id: "Suivi_Acces",
    columns: [
      ref("Affaire", "Affaire", "Affaires", "Numero"),
      ref("Personne", "Personne", "Personnes", "NOM"),
      col("Qualite", "Qualité", { type: "Text" }),
      col("Email_compte", "Courriel de contact", { type: "Text" }),
      col("Cle_habilitation", "Clé d'habilitation", { type: "Text" }),
      col("Jeton", "Jeton d'accès (lien)", { type: "Text" }),
      col("Actif", "Actif", { type: "Bool" }),
      col("Date_activation", "Date d'activation", { type: "Date" }),
      col("Date_retrait", "Date de retrait", { type: "Date" }),
      // Carte 142 : expiration facultative du lien de partage. Vide = pas
      // d'expiration ; une date passée rend l'accès expiré (état calculé,
      // jamais de révocation automatique : le geste reste au secrétariat).
      col("DateExpiration", "Date d'expiration", { type: "Date" }),
    ],
  },

  // 23. Suivi_Journal : réussites et échecs de la double écriture, zone
  // privée. Le widget y trace chaque geste de publication.
  {
    id: "Suivi_Journal",
    columns: [
      col("Date", "Date", { type: "DateTime" }),
      col("Action", "Action", { type: "Text" }),
      col("Cle_habilitation", "Clé d'habilitation", { type: "Text" }),
      col("Succes", "Succès", { type: "Bool" }),
      col("Detail", "Détail", { type: "Text" }),
    ],
  },

  // 24. Parametres : réglages internes du document, en clé/valeur. Les
  // durées de mandat y vivent (R. 812-24-20 : la fin d'un mandat suit la
  // catégorie du membre, chaque établissement règle ses durées) ; le
  // widget les lit pour précalculer la fin de mandat. La ligne
  // « qui_suis_je » sert de miroir d'identité : le widget y pose un ping
  // (horodatage), ce qui recalcule la formule déclenchée de la colonne
  // Utilisateur dans le contexte du compte qui écrit (paramètre « user »
  // des formules déclenchées) — c'est ainsi que le widget connaît
  // l'adresse du compte Grist courant, que le plugin API n'expose pas.
  {
    id: "Parametres",
    columns: [
      col("Cle", "Clé", { type: "Text" }),
      col("Valeur", "Valeur", { type: "Text" }),
      col("Ping", "Ping (interne)", { type: "Text" }),
      trg("Utilisateur", "Utilisateur (compte)", "Text", 'return user.Email or ""'),
    ],
  },

  // 24 bis. Commissions : commissions et formations de jugement
  // pré-enregistrées (Commission A, Commission B côté usagers ;
  // Formation PR, Formation MC côté enseignants-chercheurs, selon le
  // collège du mis en cause), composées à l'avance et proposées dès
  // l'enregistrement d'une affaire. Une affaire peut aussi se composer
  // ad hoc : les lignes Compositions retiennent la composition prévue,
  // qu'elle vienne d'une commission nommée ou d'une composition libre.
  {
    id: "Commissions",
    columns: [
      ref("Section", "Section", "Sections", "Structure"),
      col("Nom", "Nom", { type: "Text" }),
      col("Public", "Public", { type: "Choice", widgetOptions: choice(["Usagers", "Enseignants-chercheurs"]) }),
      col("College_cible", "Collège ciblé (formations EC)", { type: "Choice", widgetOptions: choice(["professeurs", "maitres", "enseignants", "personnels"]) }),
      col("Actif", "Actif", { type: "Bool" }),
    ],
  },
  {
    id: "Commission_Membres",
    columns: [
      ref("Commission", "Commission", "Commissions", "Nom"),
      ref("Membre", "Membre", "Membres", "NOM"),
      col("Role", "Rôle", { type: "Choice", widgetOptions: choice(ROLES_PARTICIPATION) }),
    ],
  },
  {
    id: "Compositions",
    columns: [
      ref("Affaire", "Affaire", "Affaires", "Numero"),
      ref("Membre", "Membre", "Membres", "NOM"),
      col("Role", "Rôle", { type: "Choice", widgetOptions: choice(ROLES_PARTICIPATION) }),
      col("Source", "Source (commission ou ad hoc)", { type: "Text" }),
    ],
  },

  // 29. Depots : pieces deposees depuis l espace public par les personnes
  // concernees (mis en cause, victime, administration). Le depot passe par
  // un share Grist (formulaire publie sur cette table) : la cle du share
  // ne donne QUE la creation de lignes ici, jamais la moindre lecture, le
  // reste du document reste interdit au share par les regles par defaut
  // de Grist. Le depot est en quarantaine : seul le secretariat l examine
  // (carte Depots de la fiche) et decide de sa communication au dossier,
  // copie en Pieces avec audience puis publication vers les personnes
  // concernees par le mecanisme habituel, ou son ecartement.
  {
    id: "Depots",
    columns: [
      col("Fichier", "Fichier", { type: "Attachments" }),
      col("Nom", "Nom du fichier", { type: "Text" }),
      col("Jeton", "Jeton du déposant", { type: "Text" }),
      col("Numero", "N° de dossier", { type: "Text" }),
      col("Qualite", "Déposé par (qualité)", { type: "Text" }),
      col("Date", "Déposé le", { type: "Date" }),
      col("Statut", "Statut", { type: "Choice", widgetOptions: choice(STATUTS_DEPOT) }),
      col("Commentaire", "Note du secrétariat", { type: "Text" }),
    ],
  },

  // 30. Courriels : les courriels types du secrétariat, en pendant des
  // trames. Chaque document qui se notifie a son courriel : l'objet et
  // le corps portent des variables ({numero}, {document}, {lien},
  // {expiration}, {date}, {signature}) résolues au geste « Notifier »
  // de la fiche. La clé « generique » sert de défaut quand aucun
  // courriel ne correspond au document.
  {
    id: "Courriels",
    columns: [
      col("Cle", "Clé", { type: "Text" }),
      col("Nom", "Nom", { type: "Text" }),
      col("Objet", "Objet", { type: "Text" }),
      col("Corps", "Corps", { type: "Text" }),
    ],
  },

  // 31. Accuses : traces d'ouverture et de téléchargement des documents
  // depuis l'espace public de suivi, écrites par le share publié sur la
  // table (création seule, comme les dépôts et les bulletins de vote).
  // L'horodatage du geste fait foi ; le widget transforme chaque trace
  // en accusé de lecture PDF (non signé) versé au dossier de l'affaire,
  // puis marque Traite.
  {
    id: "Accuses",
    columns: [
      col("Jeton", "Jeton du lecteur", { type: "Text" }),
      col("Numero", "N° de dossier", { type: "Text" }),
      col("Qualite", "Lu par (qualité)", { type: "Text" }),
      col("Nom_piece", "Document ouvert ou téléchargé", { type: "Text" }),
      col("Geste", "Geste", { type: "Choice", widgetOptions: choice(GESTES_ACCUSE) }),
      col("Date", "Horodatage du geste", { type: "DateTime" }),
      col("Traite", "Versé au dossier", { type: "Bool" }),
    ],
  },

  // 25-28. Tables Pub_ : la zone de publication. Des valeurs scalaires
  // copiées par le widget au moment de la validation, jamais reliées aux
  // tables privées. Seule exception (carte 142) : la colonne formule
  // « Expire », autonome (date copiée + TODAY()), sans la moindre
  // référence privée : les règles d'accès n'ont pas de fonction de date
  // mais lisent les colonnes formules (constat éprouvé sur grist-core
  // 1.7.23), et c'est ce filet qui retranche un lien expiré même si la
  // dépublication n'a pas encore joué. Les ACL sont la vraie
  // frontière (le widget n'est jamais une frontière de sécurité), en
  // logique whitelist : tout est interdit par défaut aux non-Owner/Editor,
  // puis chaque ligne des tables de données n'est lisible que par le lien
  // personnel qui porte son jeton (user.LinkKey.jeton == rec.Jeton, lignes
  // actives seulement). Email_compte est interdit aux lecteurs ; le Jeton
  // reste interdit sur Pub_Habilitations et Pub_Evenements mais lisible sur
  // Pub_Documents : Grist vérifie l'accès aux attachements par la cellule
  // publiée, et l'URL de téléchargement doit porter le jeton du lien
  // personnel (jeton_) — que le lecteur tient déjà dans son lien, rien
  // n'est donc dévoilé. Cle_habilitation et Actif restent lisibles au
  // widget (regroupement et filtre, jamais affichés). Qualite est lisible
  // par le lien personnel : c'est le rôle de la personne dans l'affaire
  // (« Mis en cause », « Victime »...), affiché dans l'espace de suivi.
  // Les fichiers publiés (Fichier, type Attachments) sont téléchargeables
  // et prévisualisables par le lien, via le jeton readOnly du widget.
  {
    id: "Pub_Habilitations",
    columns: [
      col("Cle_habilitation", "Clé d'habilitation", { type: "Text" }),
      col("Jeton", "Jeton d'accès (lien)", { type: "Text" }),
      col("Email_compte", "Compte Grist (courriel)", { type: "Text" }),
      col("Qualite", "Qualité", { type: "Text" }),
      col("Actif", "Actif", { type: "Bool" }),
      col("Numero_affaire", "Affaire", { type: "Text" }),
      col("Prenom", "Prénom", { type: "Text" }),
      col("NOM", "Nom", { type: "Text" }),
      col("Etape", "Étape de la procédure", { type: "Text" }),
      // Carte 142 : la date d'expiration du lien est copiée ici à la
      // publication (valeur scalaire figée, comme le reste de la zone).
      col("DateExpiration", "Date d'expiration", { type: "Date" }),
      // Filet d'expiration (carte 142) : comparaison stricte, cohérente
      // avec etatSuivi (affaire.js) : le lien meurt le lendemain de sa
      // date d'expiration. Vide = jamais expiré (garde absolue). Les
      // règles d'accès portent « and not rec.Expire ».
      fml("Expire", "Lien expiré (filet ACL)", "Bool", `
        return bool($DateExpiration and str($DateExpiration) < TODAY().isoformat())
      `),
      // En-tête de la vue publique : nom de l'affaire (qualité de l'auteur
      // des poursuites c/ nom de la personne poursuivie), section
      // compétente et courriel de contact de cette section (mail dynamique
      // de l'espace de suivi, le paramètre « courriel » reste le repli).
      col("Nom_affaire", "Nom de l'affaire", { type: "Text" }),
      col("Section", "Section compétente", { type: "Text" }),
      col("Email_section", "Courriel de la section", { type: "Text" }),
      // Motif des poursuites de l'en-tête public : libellé du catalogue
      // « Motif » et résumé des faits, copiés à la publication.
      col("Motif_affaire", "Motif des poursuites", { type: "Text" }),
      col("Resume_affaire", "Motif (description)", { type: "Text" }),
      // Carte 175 : sens de la décision, copié à la publication (calculé
      // depuis la décision définitive ou saisi à la main sur la fiche).
      col("Sens_decision", "Sens de la décision", { type: "Text" }),
    ],
  },
  {
    id: "Pub_Evenements",
    columns: [
      col("Cle_habilitation", "Clé d'habilitation", { type: "Text" }),
      col("Jeton", "Jeton d'accès (lien)", { type: "Text" }),
      col("Email_compte", "Compte Grist (courriel)", { type: "Text" }),
      col("Actif", "Actif", { type: "Bool" }),
      col("Date", "Date", { type: "Date" }),
      col("Titre", "Événement", { type: "Text" }),
      col("Detail", "Détail", { type: "Text" }),
      col("Etape", "Étape", { type: "Text" }),
      col("Type", "Type", { type: "Text" }),
      col("Ordre", "Ordre", { type: "Int" }),
    ],
  },
  {
    id: "Pub_Documents",
    columns: [
      col("Cle_habilitation", "Clé d'habilitation", { type: "Text" }),
      col("Jeton", "Jeton d'accès (lien)", { type: "Text" }),
      col("Email_compte", "Compte Grist (courriel)", { type: "Text" }),
      col("Actif", "Actif", { type: "Bool" }),
      col("Nom", "Document", { type: "Text" }),
      col("Objet", "Objet", { type: "Text" }),
      col("Categorie", "Catégorie", { type: "Text" }),
      col("Statut", "Statut", { type: "Text" }),
      col("Date", "Date", { type: "Date" }),
      col("Fichier", "Fichier téléchargeable", { type: "Attachments" }),
    ],
  },
  {
    id: "Pub_Parametres",
    columns: [
      col("Cle", "Clé", { type: "Text" }),
      col("Valeur", "Valeur", { type: "Text" }),
    ],
  },

  // 29-33. Module vote du délibéré (scrutin secret, R. 811-38 du code de
  // l'éducation, applicable par renvoi du R. 812-24-1 du code rural) :
  // cinq tables closes sur elles-mêmes, sans formule ni référence vers la
  // zone de publication. Le membre de la formation vote depuis une page
  // dédiée (public/vote.html) ouverte par un lien personnel à jeton, comme
  // l'espace de suivi : l'ACL ne laisse à chaque lien que SA ligne de
  // Vote_Liens (colonnes formules exposées au membre), jamais les tables
  // voisines. Le bulletin part par un share Grist publié sur la table
  // Votes (création seule, jamais de lecture) ; le share ne filtre pas par
  // jeton (les shares contournent les règles d'accès du document), d'où
  // l'empreinte SHA-256(jeton + sel de séance) portée par chaque bulletin,
  // vérifiée à la clôture, et la détection des doublons. L'avancement du
  // scrutin (question courante) est une formule du document, jamais du
  // code de la page : la plus forte sanction (Sévérité 1) ayant réuni la
  // majorité des présents est prononcée, l'abstention défavorise, sans
  // majorité la question suivante est mise au vote.
  {
    id: "Vote_Seances",
    columns: [
      ref("Dossier", "Affaire", "Affaires", "Numero"),
      col("Date_Seance", "Date du délibéré", { type: "Date" }),
      col("Ouvert", "Scrutin ouvert", { type: "Bool" }),
      col("Sel_Seance", "Sel du scrutin", { type: "Text" }),
      fml("Presents", "Votants prévus (liens actifs)", "Int", `
        return len([l for l in Vote_Liens.lookupRecords(Seance=$id) if l.Actif])
      `),
      fml("Question_Courante", "Question courante (n° de ligne)", "Int", `
        # Première question non réglée, par sévérité croissante (1 = la
        # plus forte). Réglée : adoptée (strictement plus de la moitié des
        # présents votant pour) ou tous les bulletins déposés. Une adoption
        # arrête le scrutin : plus aucune question n'est courante.
        questions = Vote_Questions.lookupRecords(Seance=$id)
        if not questions:
          return None
        presents = len([l for l in Vote_Liens.lookupRecords(Seance=$id) if l.Actif])
        for q in sorted(questions, key=lambda x: (x.Severite or 99, x.id)):
          bulletins = Votes.lookupRecords(Question=q.id)
          pour = len([b for b in bulletins if b.Choix == "Pour"])
          if presents and pour * 2 > presents:
            return None
          if len(bulletins) < presents:
            return q.id
        return None
      `),
      fml("Sanction_retenue", "Sanction retenue", "Text", `
        # La plus forte sanction adoptée ; vide si aucune ne réunit la
        # majorité des présents (rejet) ou si le scrutin n'a pas abouti.
        presents = len([l for l in Vote_Liens.lookupRecords(Seance=$id) if l.Actif])
        if not presents:
          return ""
        for q in sorted(Vote_Questions.lookupRecords(Seance=$id), key=lambda x: (x.Severite or 99, x.id)):
          pour = len([b for b in Votes.lookupRecords(Question=q.id) if b.Choix == "Pour"])
          if pour * 2 > presents:
            return q.Libelle
        return ""
      `),
      col("Resultat", "Résultat (texte du PV)", { type: "Text" }),
      col("PV", "PV de vote (PDF)", { type: "Attachments" }),
      col("PV_Genere", "PV généré", { type: "Bool" }),
      col("Purge_Le", "Purge des bulletins au plus tard le", { type: "Date" }),
    ],
  },
  {
    id: "Vote_Membres",
    columns: [
      ref("Seance", "Scrutin", "Vote_Seances", "Date_Seance"),
      ref("Membre", "Membre", "Membres", "NOM"),
      col("Role", "Rôle", { type: "Choice", widgetOptions: choice(ROLES_PARTICIPATION) }),
      col("Present", "Présent", { type: "Bool" }),
    ],
  },
  {
    id: "Vote_Questions",
    columns: [
      ref("Seance", "Scrutin", "Vote_Seances", "Date_Seance"),
      col("Libelle", "Sanction ou question mise au vote", { type: "Text" }),
      col("Severite", "Sévérité (1 = la plus forte)", { type: "Int" }),
      col("Type", "Type", { type: "Choice", widgetOptions: choice(TYPES_QUESTION_VOTE) }),
      fml("Bulletins", "Bulletins déposés", "Int", `
        return len(Votes.lookupRecords(Question=$id))
      `),
    ],
  },
  {
    id: "Vote_Liens",
    columns: [
      ref("Seance", "Scrutin", "Vote_Seances", "Date_Seance"),
      ref("Membre", "Membre", "Membres", "NOM"),
      col("Jeton", "Jeton du lien de vote", { type: "Text" }),
      col("Empreinte", "Empreinte attendue (SHA-256 jeton + sel)", { type: "Text" }),
      col("Present", "Présent", { type: "Bool" }),
      col("Actif", "Actif", { type: "Bool" }),
      // Filet de purge (carte 142) : l'échéance vit sur le scrutin, le
      // lookup vit ici ; la règle d'accès ne fait que lire
      // « and not rec.Expire ». Strict : l'accès du membre coupe le
      // lendemain de l'échéance ; la passe du widget (echeancier.js)
      // purge le jour même ou à la première ouverture suivante.
      // Purge_Le vide = le lien ne meurt jamais par le filet.
      fml("Expire", "Lien expiré (filet ACL)", "Bool", `
        return bool($Seance and $Seance.Purge_Le and str($Seance.Purge_Le) < TODAY().isoformat())
      `),
      // Le PV est recopié dans chaque lien actif à la clôture (même pièce,
      // référence partagée) : le téléchargement passe par la cellule publiée
      // du membre (tableId/colId/rowId + jeton du lien), comme les fichiers
      // de l'espace de suivi.
      col("PV", "PV de vote (PDF, copie pour le lien)", { type: "Attachments" }),
      fml("A_vote", "A voté (question courante)", "Bool", `
        # Vrai dès qu'un bulletin porte l'empreinte attendue de ce lien sur
        # la question courante : le vote est one-shot par question, la page
        # le vérifie avant d'afficher le formulaire du bulletin.
        q = $Seance.Question_Courante if $Seance else None
        if not q or not $Empreinte:
          return False
        return any(b.Empreinte == $Empreinte for b in Votes.lookupRecords(Question=q))
      `),
      fml("Ouverte", "Scrutin ouvert", "Bool", `
        return bool($Seance and $Seance.Ouvert)
      `),
      fml("Question_id", "Question courante (n°)", "Int", `
        return $Seance.Question_Courante if $Seance else None
      `),
      fml("Question_texte", "Question courante", "Text", `
        q = $Seance.Question_Courante if $Seance else None
        if not q:
          return ""
        for r in Vote_Questions.lookupRecords(Seance=$Seance):
          if r.id == q:
            return r.Libelle
        return ""
      `),
      fml("Sel", "Sel du scrutin", "Text", `
        return $Seance.Sel_Seance if $Seance else ""
      `),
      fml("Cloturee", "Scrutin clôturé", "Bool", `
        return bool($Seance and not $Seance.Ouvert)
      `),
      fml("Debouche", "Résultat du scrutin", "Text", `
        return $Seance.Sanction_retenue if $Seance else ""
      `),
      // A_vote ne porte que la question courante : quand une sanction se
      // dégage (question courante vide), elle repasse à faux pour tout le
      // monde. A_vote_tout couvre TOUTES les questions du scrutin et sert
      // au badge « a voté » du secrétariat, qui sinon marquait tout le
      // monde « pas encore voté » dès qu'une sanction se dégageait.
      fml("A_vote_tout", "A voté (au moins une question)", "Bool", `
        if not $Empreinte:
          return False
        for q in Vote_Questions.lookupRecords(Seance=$Seance):
          if any(b.Empreinte == $Empreinte for b in Votes.lookupRecords(Question=q.id)):
            return True
        return False
      `),
      // Identité du votant et affaire, lisibles par le porteur du lien :
      // les colonnes Membre/Seance sont masquées aux externes (ressource
      // ACL 12), ces formules en exposent une version sûre en haut à
      // droite de la page de vote.
      fml("Membre_nom", "Nom du membre (lisible par le lien)", "Text", `
        return " ".join(x for x in [$Membre.Civilite, $Membre.Prenom, $Membre.NOM] if x) if $Membre else ""
      `),
      fml("Affaire_numero", "Numéro de l'affaire (lisible par le lien)", "Text", `
        return $Seance.Dossier.Numero if $Seance else ""
      `),
      fml("Affaire_nom", "Nom de l'affaire (lisible par le lien)", "Text", `
        return $Seance.Dossier.Nom_affaire if $Seance else ""
      `),
    ],
  },
  {
    id: "Votes",
    columns: [
      ref("Question", "Question", "Vote_Questions", "Libelle"),
      col("Choix", "Choix", { type: "Choice", widgetOptions: choice(CHOIX_VOTE) }),
      col("Empreinte", "Empreinte (SHA-256 jeton + sel)", { type: "Text" }),
      col("Horodatage", "Déposé le", { type: "DateTime" }),
      fml("Doublon", "Doublon", "Bool", `
        # Deux bulletins de même empreinte sur la MÊME question : le lien
        # a voté deux fois (ou un bulletin forgé recopie une empreinte lue
        # ailleurs). Un lien vote à chaque question mise au vote : seules
        # les répétitions sur une même question comptent. La clôture
        # refuse de valider un scrutin qui en compte.
        return bool($Empreinte) and len(Votes.lookupRecords(Empreinte=$Empreinte, Question=$Question)) > 1
      `),
    ],
  },
];

// Graphe de création : les références ne peuvent viser une table absente,
// donc les tables sont créées vides, puis les colonnes en trois passes.
export function passes() {
  const structure = [];  // colonnes sans référence ni formule
  const references = [];  // colonnes Reference / ReferenceList
  const formules = [];    // colonnes formules (évaluées paresseusement)
  for (const t of TABLES) {
    for (const c of t.columns) {
      const bucket = c.fields.isFormula ? formules
        : String(c.fields.type || "").startsWith("Reference") ? references
        : structure;
      bucket.push({ table: t.id, column: c });
    }
  }
  return { structure, references, formules };
}
