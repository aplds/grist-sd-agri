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
// Les formules marquées « v0 » sont des squelettes fonctionnels : la phase 2
// (moteur procédural) les remplace par la machine à états déclarative complète.

// ---------- Choix structuraux (vocabulaire, pas du contenu éditable) ----------

export const TYPES_ACTE = [
  "Signalement",
  "Mesure conservatoire",
  "Décision de poursuite",
  "Proposition simplifiée",
  "Entretien simplifié",
  "Réponse à la proposition",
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
  "Membre du CNERAAV disciplinaire",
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
export const TYPES_SEANCE = [
  "Installation (section)",
  "Examen (usagers)",
  "Audience (enseignants-chercheurs)",
  "Délibéré",
  "Commission d'instruction",
];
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
export const NULLITES = ["Inscription", "Épreuve", "Session"];
export const STATUTS_DOCUMENT = ["Brouillon", "À signer", "Signé", "Envoyé"];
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
export const CATEGORIES_CATALOGUE = [
  "Sanction usagers",
  "Sanction enseignants-chercheurs",
  "Motif",
  "Paramètre",
];

// ---------- Aides ----------

const choice = (choices) => JSON.stringify({ choices });

// Colonne simple (saisie).
const col = (id, label, fields) => ({ id, label, fields });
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
      col("Dirigeant", "Dirigeant (nom)", { type: "Text" }),
      col("Qualite_dirigeant", "Qualité du dirigeant", { type: "Text" }),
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
      col("Date_enregistrement", "Date d'enregistrement", { type: "Date" }),
      fml("Annee", "Année", "Int", `
        return $Date_enregistrement.year if $Date_enregistrement else None
      `),
      {
        id: "Etat", label: "État (dérivé des actes)",
        fields: {
          type: "Choice", isFormula: true,
          widgetOptions: choice(["Pré-saisine", "Enregistrée", "Instruction", "Examen", "Terminée"]),
          formula: dedent(`
        # v0 — squelette : la phase 2 remplace par la machine à états déclarative
        # (une configuration par type de section et par procédure).
        types = [a.Type for a in Actes.lookupRecords(Affaire=$id)]
        if "Notification" in types:
          return "Terminée"
        if "Séance" in types or "Délibéré" in types:
          return "Examen"
        if "Saisine" in types:
          return "Instruction"
        if "Signalement" in types:
          return "Pré-saisine"
        return "Enregistrée"
        `),
        },
      },
      fml("Prochaine_echeance", "Prochaine échéance", "Date", `
        # v0 — la plus proche des échéances dérivées des actes, si elle est future.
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
        # v0 — délais du plan (section 2.6) en dur ; la phase 2 les déplace
        # dans Catalogues (catégorie Paramètre) pour rester éditables.
        delais = {
          "Convocation": 15,
          "Consultation du dossier": 10,
          "Entretien simplifié": 8,
          "Réponse à la proposition": 15,
          "Renvoi de section": 60,
          "Récusation": 8,
          "Supplément d'instruction": 30,
          "Notification": 60,
          "Rapport d'instruction": 60,
        }
        d = delais.get($Type)
        return $Date + datetime.timedelta(days=d) if ($Date and d) else None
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
      col("Date_piece", "Date de la pièce", { type: "Date" }),
      col("Fichier", "Fichier", { type: "Attachments" }),
      col("Fournie_par", "Fournie par", { type: "Choice", widgetOptions: choice(SOURCES_PIECE) }),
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
        # R. 812-24-21, R. 811-32 : la moitié des membres appelés, au moins
        # trois, président présent. Le quorum par commission (affaire par
        # affaire) relève du moteur procédural (phase 2).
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
      col("Objet", "Objet", { type: "Text" }),
      col("Template_contenu", "Contenu", { type: "Text" }),
      col("Decision_definitive", "Décision définitive", { type: "Bool" }),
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
