// Fixture de démonstration v3 : un établissement fictif (Valmont, déjà
// utilisé par la v1 pour ses captures), deux sections, huit affaires dans
// tous les états de la machine, des séances, participations et décisions.
// Les colonnes dérivées y sont précalculées au chargement : le mode démo
// ne touche jamais un document Grist, et l'API démo recalcule les
// colonnes dérivées à chaque écriture (api.js, _deriveAffaire).
//
// Les dates sont relatives au jour d'ouverture : la démonstration est
// toujours vivante (échéances proches, délais d'appel en cours).

import { isoLocale } from "../ui.js";

const jour = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
};
const jourHeure = (n, he, mi) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(he, mi, 0, 0);
  return isoLocale(d);
};
const mois = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n * 30);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
};

const LOGO_ETAB = "data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%20120%2060'%3E%3Crect%20width='120'%20height='60'%20rx='8'%20fill='%231a7a4a'/%3E%3Ctext%20x='60'%20y='40'%20font-family='Arial'%20font-size='26'%20font-weight='bold'%20fill='%23fff'%20text-anchor='middle'%3EIAV%3C/text%3E%3C/svg%3E";

export function demo() {
  return {
    Etablissement: [{ id: 1, fields: {
      Denomination: "Institut agronomique de Valmont (démo)", Acronyme: "IAV",
      Logo: LOGO_ETAB,
      Tutelle: "Ministère chargé de l'agriculture", Ville: "Valmont",
      Adresse: "1 place de l'Institut", Code_postal: "35000",
      Dirigeant: "Camille FABRE", Qualite_dirigeant: "Directrice générale", Civilite_dirigeant: "Mme",
      Entete_documents: "Bloc marque Marianne + logo établissement",
    } }],
    Secretaires: [{ id: 1, fields: { Civilite: "Mme", Prenom: "Sylvie", NOM: "BERTRAND", Fonction: "Secrétaire de section" } }],
    GristHidden_IA: [{ id: 1, fields: { Url: "https://albert.api.etalab.gouv.fr/v1", Modele: "openweight-small", Cle: "demo", Instructions: "", Actif: true } }],
    Sections: [
      { id: 1, fields: { Structure: "Section disciplinaire des usagers", Type: "Usagers", Portee: "Établissement", Acronyme: "SDU", Active: true, Secretaires: ["L", 1], President: 1, Vice_president: 2, Email: "section.disciplinaire@valmont.fr", Adresse_secreteriat: "1 place de l'Institut" } },
      { id: 2, fields: { Structure: "Section disciplinaire des enseignants-chercheurs", Type: "Enseignants-chercheurs", Portee: "Établissement", Acronyme: "SDEC", Active: true, President: 6 } },
    ],
    Membres: [
      { id: 1, fields: { Section: 1, Civilite: "Mme", Prenom: "Hélène", NOM: "DUPONT", College: "Professeur", Statut: "Titulaire", Mandat_debut: jour(-400), Mandat_fin: jour(400), Email: "helene.dupont@valmont.fr" } },
      { id: 2, fields: { Section: 1, Civilite: "M.", Prenom: "Marc", NOM: "LEFEBVRE", College: "Professeur", Statut: "Titulaire", Mandat_debut: jour(-400), Mandat_fin: jour(400), Email: "marc.lefebvre@valmont.fr" } },
      { id: 3, fields: { Section: 1, Civilite: "M.", Prenom: "Karim", NOM: "BENALI", College: "Représentant des usagers", Statut: "Titulaire", Mandat_debut: jour(-400), Mandat_fin: jour(400), Email: "karim.benali@valmont.fr" } },
      { id: 4, fields: { Section: 1, Civilite: "Mme", Prenom: "Julie", NOM: "MOREL", College: "Représentant des usagers", Statut: "Titulaire", Mandat_debut: jour(-400), Mandat_fin: jour(400), Email: "julie.morel@valmont.fr" } },
      { id: 5, fields: { Section: 1, Civilite: "M.", Prenom: "Paul", NOM: "GIRAUD", College: "Personnel exerçant des fonctions d'enseignement", Statut: "Titulaire", Mandat_debut: jour(-400), Mandat_fin: jour(400) } },
      { id: 6, fields: { Section: 2, Civilite: "Mme", Prenom: "Anne", NOM: "ROUSSEL", College: "Professeur ou directeur de recherche", Statut: "Titulaire", Mandat_debut: jour(-400), Mandat_fin: jour(400), Email: "anne.roussel@valmont.fr" } },
      { id: 7, fields: { Section: 2, Civilite: "M.", Prenom: "Luc", NOM: "FABRE", College: "Maître de conférences ou chargé de recherche", Statut: "Titulaire", Mandat_debut: jour(-400), Mandat_fin: jour(400) } },
    ],
    Personnes: [
      { id: 1, fields: { Type: "Usager", Civilite: "M.", Prenom: "Jean", NOM: "PLOUFFE", Date_naissance: "2004-06-15", INE: "1234567890A", Email: "jean.plouffe@etu.iav-valmont.fr", Telephone: "06 12 34 56 78", Ville: "Valmont" } },
      { id: 2, fields: { Type: "Personnel", Civilite: "M.", Prenom: "Alain", NOM: "TERMIER", Corps: "Professeur des universités", Email: "alain.termier@valmont.fr", Ville: "Valmont" } },
      { id: 3, fields: { Type: "Usager", Civilite: "Mme", Prenom: "Léa", NOM: "MARCHAND", Email: "lea.marchand@etu.iav-valmont.fr" } },
    ],
    // Machine a etats des trois voies (conforme au seed de procedure) :
    // la demo affiche le vrai chemin, etapes comprises (carte 120).
    Etapes: [
      { id: 1, fields: { Voie: "Usagers — Ordinaire", Cle: "Usagers — Ordinaire/10", Libelle: "Pré-saisine", Acte_declencheur: "Signalement", Ordre: 10 } },
      { id: 2, fields: { Voie: "Usagers — Ordinaire", Cle: "Usagers — Ordinaire/20", Libelle: "Poursuite décidée", Acte_declencheur: "Décision de poursuite", Ordre: 20 } },
      { id: 3, fields: { Voie: "Usagers — Ordinaire", Cle: "Usagers — Ordinaire/30", Libelle: "Saisine", Acte_declencheur: "Saisine", Ordre: 30 } },
      { id: 4, fields: { Voie: "Usagers — Ordinaire", Cle: "Usagers — Ordinaire/40", Libelle: "Communication", Acte_declencheur: "Communication", Ordre: 40 } },
      { id: 5, fields: { Voie: "Usagers — Ordinaire", Cle: "Usagers — Ordinaire/50", Libelle: "Instruction", Acte_declencheur: "Désignation du rapporteur", Ordre: 50 } },
      { id: 6, fields: { Voie: "Usagers — Ordinaire", Cle: "Usagers — Ordinaire/60", Libelle: "Examen", Acte_declencheur: "Séance", Ordre: 60 } },
      { id: 7, fields: { Voie: "Usagers — Ordinaire", Cle: "Usagers — Ordinaire/70", Libelle: "Délibéré", Acte_declencheur: "Délibéré", Ordre: 70 } },
      { id: 8, fields: { Voie: "Usagers — Ordinaire", Cle: "Usagers — Ordinaire/80", Libelle: "Décision rendue", Acte_declencheur: "Décision", Ordre: 80 } },
      { id: 9, fields: { Voie: "Usagers — Ordinaire", Cle: "Usagers — Ordinaire/90", Libelle: "Notifiée", Acte_declencheur: "Notification", Ordre: 90 } },
      { id: 10, fields: { Voie: "Usagers — Ordinaire", Cle: "Usagers — Ordinaire/100", Libelle: "Appel", Acte_declencheur: "Transmission au greffe", Ordre: 100, Optionnelle: true } },
      { id: 11, fields: { Voie: "Usagers — Ordinaire", Cle: "Usagers — Ordinaire/110", Libelle: "Terminée", Acte_declencheur: "Clôture", Ordre: 110 } },
      { id: 12, fields: { Voie: "Usagers — Simplifiée (R. 811-40)", Cle: "Usagers — Simplifiée (R. 811-40)/10", Libelle: "Pré-saisine", Acte_declencheur: "Signalement", Ordre: 10 } },
      { id: 13, fields: { Voie: "Usagers — Simplifiée (R. 811-40)", Cle: "Usagers — Simplifiée (R. 811-40)/20", Libelle: "Proposition", Acte_declencheur: "Proposition simplifiée", Ordre: 20 } },
      { id: 14, fields: { Voie: "Usagers — Simplifiée (R. 811-40)", Cle: "Usagers — Simplifiée (R. 811-40)/30", Libelle: "Entretien", Acte_declencheur: "Entretien simplifié", Ordre: 30 } },
      { id: 15, fields: { Voie: "Usagers — Simplifiée (R. 811-40)", Cle: "Usagers — Simplifiée (R. 811-40)/40", Libelle: "Réponse", Acte_declencheur: "Réponse à la proposition", Ordre: 40 } },
      { id: 16, fields: { Voie: "Usagers — Simplifiée (R. 811-40)", Cle: "Usagers — Simplifiée (R. 811-40)/50", Libelle: "Homologation", Acte_declencheur: "Décision", Ordre: 50 } },
      { id: 17, fields: { Voie: "Usagers — Simplifiée (R. 811-40)", Cle: "Usagers — Simplifiée (R. 811-40)/60", Libelle: "Notifiée", Acte_declencheur: "Notification", Ordre: 60 } },
      { id: 18, fields: { Voie: "Usagers — Simplifiée (R. 811-40)", Cle: "Usagers — Simplifiée (R. 811-40)/70", Libelle: "Appel", Acte_declencheur: "Transmission au greffe", Ordre: 70, Optionnelle: true } },
      { id: 19, fields: { Voie: "Usagers — Simplifiée (R. 811-40)", Cle: "Usagers — Simplifiée (R. 811-40)/80", Libelle: "Terminée", Acte_declencheur: "Clôture", Ordre: 80 } },
      { id: 20, fields: { Voie: "Enseignants-chercheurs — Ordinaire", Cle: "Enseignants-chercheurs — Ordinaire/10", Libelle: "Enregistrée", Acte_declencheur: "Décision de poursuite", Ordre: 10 } },
      { id: 21, fields: { Voie: "Enseignants-chercheurs — Ordinaire", Cle: "Enseignants-chercheurs — Ordinaire/20", Libelle: "Saisine", Acte_declencheur: "Saisine", Ordre: 20 } },
      { id: 22, fields: { Voie: "Enseignants-chercheurs — Ordinaire", Cle: "Enseignants-chercheurs — Ordinaire/30", Libelle: "Communication", Acte_declencheur: "Communication", Ordre: 30 } },
      { id: 23, fields: { Voie: "Enseignants-chercheurs — Ordinaire", Cle: "Enseignants-chercheurs — Ordinaire/40", Libelle: "Instruction", Acte_declencheur: "Commission d'instruction", Ordre: 40 } },
      { id: 24, fields: { Voie: "Enseignants-chercheurs — Ordinaire", Cle: "Enseignants-chercheurs — Ordinaire/50", Libelle: "Rapport reçu", Acte_declencheur: "Rapport d'instruction", Ordre: 50 } },
      { id: 25, fields: { Voie: "Enseignants-chercheurs — Ordinaire", Cle: "Enseignants-chercheurs — Ordinaire/60", Libelle: "Audience", Acte_declencheur: "Séance", Ordre: 60 } },
      { id: 26, fields: { Voie: "Enseignants-chercheurs — Ordinaire", Cle: "Enseignants-chercheurs — Ordinaire/70", Libelle: "Délibéré", Acte_declencheur: "Délibéré", Ordre: 70 } },
      { id: 27, fields: { Voie: "Enseignants-chercheurs — Ordinaire", Cle: "Enseignants-chercheurs — Ordinaire/80", Libelle: "Décision rendue", Acte_declencheur: "Décision", Ordre: 80 } },
      { id: 28, fields: { Voie: "Enseignants-chercheurs — Ordinaire", Cle: "Enseignants-chercheurs — Ordinaire/90", Libelle: "Notifiée", Acte_declencheur: "Notification", Ordre: 90 } },
      { id: 29, fields: { Voie: "Enseignants-chercheurs — Ordinaire", Cle: "Enseignants-chercheurs — Ordinaire/100", Libelle: "Appel", Acte_declencheur: "Transmission au greffe", Ordre: 100, Optionnelle: true } },
      { id: 30, fields: { Voie: "Enseignants-chercheurs — Ordinaire", Cle: "Enseignants-chercheurs — Ordinaire/110", Libelle: "Terminée", Acte_declencheur: "Clôture", Ordre: 110 } },
      { id: 31, fields: { Voie: "Usagers — Ordinaire", Cle: "Usagers — Ordinaire/25", Libelle: "Reprise en voie ordinaire", Acte_declencheur: "Retombée en voie ordinaire", Ordre: 25, Optionnelle: true } },
      { id: 32, fields: { Voie: "Usagers — Ordinaire", Cle: "Usagers — Ordinaire/65", Libelle: "Supplément d'instruction", Acte_declencheur: "Supplément d'instruction", Ordre: 65, Optionnelle: true } },
      { id: 33, fields: { Voie: "Usagers — Ordinaire", Cle: "Usagers — Ordinaire/66", Libelle: "Renvoi d'examen", Acte_declencheur: "Renvoi d'examen", Ordre: 66, Optionnelle: true, Retour_vers: "Examen" } },
      { id: 34, fields: { Voie: "Enseignants-chercheurs — Ordinaire", Cle: "Enseignants-chercheurs — Ordinaire/65", Libelle: "Supplément d'instruction", Acte_declencheur: "Supplément d'instruction", Ordre: 65, Optionnelle: true } },
      { id: 35, fields: { Voie: "Enseignants-chercheurs — Ordinaire", Cle: "Enseignants-chercheurs — Ordinaire/66", Libelle: "Renvoi d'examen", Acte_declencheur: "Renvoi d'examen", Ordre: 66, Optionnelle: true, Retour_vers: "Audience" } },
    ],
    Catalogues: [
      { id: 14, fields: { Categorie: "Paramètre", Libelle: "Format de numérotation des affaires", Groupe: "Numérotation", Cle: "format_numero", Valeur: "{PREFIXE}-{AAAA}-{NNN}", Description: "Gabarit du numéro des nouvelles affaires. Jetons : {PREFIXE} l'acronyme de l'établissement, {AA} l'année sur deux chiffres, {AAAA} l'année complète, {N} la séquence sans zéro de tête, {NN} sur deux chiffres, {NNN} sur trois chiffres. La séquence reprend toujours le plus grand numéro de l'année en cours, jamais un numéro libre." } },
      { id: 1, fields: { Categorie: "Motif", Libelle: "Plagiat", Public: "Usagers" } },
      { id: 2, fields: { Categorie: "Sanction usagers", Libelle: "Avertissement", Public: "Usagers", Effacable: true } },
      { id: 3, fields: { Categorie: "Motif", Libelle: "Manquement aux obligations de service", Public: "Enseignants-chercheurs" } },
      // Sanctions enseignants-chercheurs (miroir du seed-catalogues,
      // carte 120) : l'atelier de décision les propose côté EC.
      { id: 20, fields: { Categorie: "Sanction enseignants-chercheurs", Libelle: "Rappel à l'ordre", Public: "Enseignants-chercheurs", Effacable: true } },
      { id: 21, fields: { Categorie: "Sanction enseignants-chercheurs", Libelle: "Blâme", Public: "Enseignants-chercheurs", Effacable: true } },
      { id: 22, fields: { Categorie: "Sanction enseignants-chercheurs", Libelle: "Retard à l'avancement d'échelon", Public: "Enseignants-chercheurs" } },
      { id: 23, fields: { Categorie: "Sanction enseignants-chercheurs", Libelle: "Abaissement d'échelon", Public: "Enseignants-chercheurs" } },
      { id: 24, fields: { Categorie: "Sanction enseignants-chercheurs", Libelle: "Interdiction d'accéder à une classe, grade ou corps supérieurs", Public: "Enseignants-chercheurs" } },
      { id: 25, fields: { Categorie: "Sanction enseignants-chercheurs", Libelle: "Interruption de fonctions dans l'établissement", Public: "Enseignants-chercheurs" } },
      { id: 26, fields: { Categorie: "Sanction enseignants-chercheurs", Libelle: "Interdiction d'exercer des fonctions d'enseignement ou de recherche", Public: "Enseignants-chercheurs" } },
      { id: 27, fields: { Categorie: "Sanction enseignants-chercheurs", Libelle: "Exclusion de l'établissement", Public: "Enseignants-chercheurs" } },
      { id: 28, fields: { Categorie: "Sanction enseignants-chercheurs", Libelle: "Interdiction d'exercer dans tout établissement public d'enseignement supérieur", Public: "Enseignants-chercheurs" } },
      { id: 29, fields: { Categorie: "Sanction enseignants-chercheurs", Libelle: "Mise à la retraite d'office", Public: "Enseignants-chercheurs" } },
      { id: 30, fields: { Categorie: "Sanction enseignants-chercheurs", Libelle: "Révocation", Public: "Enseignants-chercheurs" } },
      { id: 31, fields: { Categorie: "Sanction enseignants-chercheurs", Libelle: "Interdiction accessoire d'exercer toute fonction dans un établissement public ou privé", Public: "Enseignants-chercheurs" } },
      // Considérants de principe : le répertoire cherchable de l'atelier
      // de décision (la version réelle s'enrichit au fil des affaires).
      { id: 10, fields: { Categorie: "Considérant", Libelle: "Le principe de la légalité des sanctions disciplinaires impose de fonder la décision sur des dispositions en vigueur à la date des faits reprochés." } },
      { id: 11, fields: { Categorie: "Considérant", Libelle: "La procédure disciplinaire garantit à la personne mise en cause le droit de présenter sa défense, d'être assistée d'un conseil de son choix et de consulter son dossier." } },
      { id: 12, fields: { Categorie: "Considérant", Libelle: "Les faits reprochés sont établis par les pièces du dossier et les explications recueillies de la personne mise en cause." } },
      { id: 13, fields: { Categorie: "Considérant", Libelle: "La sanction doit être proportionnée à la gravité des faits et tenir compte du comportement général de la personne mise en cause." } },
    ],
    Trames: [
      { id: 1, fields: { Nom: "Lettre de saisine", Active: true, Format: 1, Auteur: "Autorité ayant engagé les poursuites", Destinataire: "Président de la section disciplinaire", Public: "Usagers", Voie: "Toutes", Objet: "Saisine de la section disciplinaire", Template_contenu: '<p style="text-align:justify;"><u>Objet :</u> {{Template}}.Objet</p>\n<p>{{Affaire_Section}}.Formule_complete,</p>\n<p><br /></p>\n<p style="text-align:justify;">Conform&eacute;ment aux dispositions des articles R.&nbsp;812-24-1 du code rural et de la p&ecirc;che maritime et R.&nbsp;811-25 du code de l&rsquo;&eacute;ducation, j&rsquo;ai l&rsquo;honneur de vous informer que je saisis la section disciplinaire que vous pr&eacute;sidez, afin d&rsquo;instruire l&rsquo;affaire :</p>\n<p><br /></p>\n<p style="text-align:justify;"><strong>Nom, pr&eacute;nom de l&rsquo;usager mis en cause : </strong>{{Affaire}}.Poursuivi.Prenom {{Affaire}}.Poursuivi.NOM</p>\n<p style="text-align:justify;"><strong>N&eacute;{e} le :</strong> {{Affaire_Date_de_naissance}}.date(@long)</p>\n<p style="text-align:justify;"><strong>Num&eacute;ro INE : </strong>{{Affaire}}.Poursuivi.INE</p>\n<p><br /></p>\n<p style="text-align:justify;"><strong>Motifs :</strong></p>\n<p style="text-align:justify;"><strong>{{Affaire}}.Motif</strong></p>\n<p><br /></p>\n<p style="text-align:justify;">Vous trouverez joint au pr&eacute;sent courrier l&rsquo;ensemble des &eacute;l&eacute;ments justifiant cette saisine.</p>' } },
      { id: 2, fields: { Nom: "Décision définitive", Active: true, Format: 2, Auteur: "Formation de jugement", Destinataire: "Mis en cause", Public: "Les deux", Voie: "Toutes", Objet: "Décision sur les poursuites", Decision_definitive: true, Template_contenu: '<p style="text-align:justify;"><strong>Vu</strong> la saisine de la section disciplinaire en date du {{Affaire_Date_de_saisine}}.date(@long) ;</p>\n<p style="text-align:justify;"><strong>Vu</strong> le rapport du rapporteur et les pi&egrave;ces du dossier ;</p>\n<p style="text-align:justify;">Apr&egrave;s en avoir d&eacute;lib&eacute;r&eacute; en s&eacute;ance du {{Seance_d_examen_Date}}.date(@long), la formation de jugement rend la d&eacute;cision suivante :</p>\n<p><br /></p>\n<p style="text-align:justify;"><strong>D&Eacute;CIDE</strong></p>\n<p><br /></p>\n<p style="text-align:justify;">{{Decision}}.Nature &mdash; {{Decision}}.Sanction</p>\n<p><br /></p>\n{Champ_libre}' } },
      { id: 4, fields: { Nom: "Lettre de saisine (enseignants-chercheurs)", Active: true, Format: 1, Auteur: "Autorité ayant engagé les poursuites", Destinataire: "Président de la section disciplinaire", Public: "Enseignants-chercheurs", Voie: "Toutes", Objet: "Saisine de la section disciplinaire (voie enseignants-chercheurs)", Template_contenu: '<p style=\"text-align:justify;\"><u>Objet :</u> {{Template}}.Objet</p><p style=\"text-align:justify;\">Saisine de la section disciplinaire compétente à l\'égard des enseignants-chercheurs — affaire n°{{Affaire}}.Numero.</p>' } },
      { id: 3, fields: { Nom: "Convocation à la séance d'examen", Active: true, Format: 1, Auteur: "Secrétaire", Destinataire: "Mis en cause", Public: "Usagers", Voie: "Toutes", Objet: "Convocation à la séance d'examen", Template_contenu: '<p style="text-align:justify;"><u>Objet :</u> convocation &agrave; la s&eacute;ance d&rsquo;examen &mdash; affaire n&deg;{{Affaire}}.Numero</p>\n<p style="text-align:justify;">Madame, Monsieur,</p>\n<p><br /></p>\n<p style="text-align:justify;">En ma qualit&eacute; de secr&eacute;taire de la section disciplinaire, j&rsquo;ai l&rsquo;honneur de vous informer que {poursuivi_e}, vous &ecirc;tes convoqu&eacute;{e} &agrave; la s&eacute;ance d&rsquo;examen de la section disciplinaire, qui se tiendra le {{Seance_d_examen_Date}}.date(@long) &agrave; {{Seance_d_examen}}.Heure, {{Seance_d_examen}}.Lieu.</p>\n<p><br /></p>\n<p style="text-align:justify;">Vous pouvez vous faire assister par un conseil de votre choix et disposez du droit de consulter votre dossier au secr&eacute;tariat de la section.</p>\n<p><br /></p>\n<p style="text-align:justify;">Je vous prie d&rsquo;agr&eacute;er, Madame, Monsieur, l&rsquo;expression de ma consid&eacute;ration distingu&eacute;e.</p>' } },
      { id: 5, fields: { Nom: "Justificatif d'absence", Active: true, Format: 1, Auteur: "Secrétaire", Destinataire: "Destinataire libre", Public: "Les deux", Voie: "Toutes", Objet: "Justificatif d'absence", Template_contenu: '<p><u>Objet :</u> Justificatif d&#39;absence {{Champ_libre}}</p><p style="text-align:justify;">Je soussigné, {secretaire}, secrétaire de la section disciplinaire, atteste que la présence de <strong>{formule_destinataire} {destinataire}</strong> était indispensable au bon déroulé de la séance d&#39;examen de la section disciplinaire de l&#39;{{Affaire_Section}}.Structure le {{Seance_d_examen_Date}}.date(@long) à {{Affaire_Heure_de_passage}}.</p><p style="text-align:right;"><strong>Le secrétaire de la section disciplinaire,</strong></p><p style="text-align:right;"><strong>{secretaire}</strong></p>' } },
    ],
    Formats: [
      { id: 1, fields: { Nom: "Courrier", Categorie: "Courrier", Feuille_de_style: '<div style="display:flex;width:100%;margin:0 0 20px 0;">\n  <div style="width:60%;text-align:left;">\n    <p style="margin:0;font-size:14pt;line-height:1.2;"><strong>SECTION DISCIPLINAIRE<br />COMP&Eacute;TENTE &Agrave; L&rsquo;&Eacute;GARD<br />DES {nature_section}</strong></p>\n    <p style="margin:0;">Secr&eacute;tariat<br />{sec_rue}<br />{sec_ville}<br /><a href="mailto:{mail_sd}">{mail_sd}</a>&nbsp;</p>\n  </div>\n  <div style="width:40%;text-align:right;">\n    <div><em>{ville}, le {date_formatee}</em></div>\n    <div style="margin-bottom:20px;"></div>\n    <div>{formule_destinataire}<br /><strong>{destinataire}</strong></div>\n    <div>{adresse}</div>\n  </div>\n</div>\n\n{{Corps}}\n\n<div style="text-align:right;margin-top:40px;">\n  <p style="margin:0;"><strong>{f_emetteur},</strong></p>\n  <br /><br /><br />\n  <p style="margin:0;"><strong>{nom_emetteur}</strong></p>\n</div>\n<div style="margin-top:24px;font-size:9.5pt;color:#666;">{structure_nom_complet}</div>' } },
      { id: 2, fields: { Nom: "Décision de la formation de jugement", Categorie: "Décision", Organe: "Formation de jugement", Feuille_de_style: '<div style="display:flex;width:100%;margin:0 0 20px 0;">\n  <div style="width:60%;text-align:left;">\n    <p style="margin:0;font-size:14pt;line-height:1.2;"><strong>SECTION DISCIPLINAIRE<br />COMP&Eacute;TENTE &Agrave; L&rsquo;&Eacute;GARD<br />DES {nature_section}</strong></p>\n    <p style="margin:6px 0 0;"><strong>{section_president},</strong><br />Pr&eacute;sident</p>\n    <p style="margin:6px 0 0;"><strong>{secretaire},</strong><br />Secr&eacute;taire</p>\n  </div>\n  <div style="width:40%;text-align:right;">\n    <div><strong>D&eacute;cision du {date_formatee}</strong></div>\n    <div style="margin-bottom:10px;">Affaire n&deg;{numero}</div>\n  </div>\n</div>\n\n{{Corps}}\n\n<div style="display:flex;justify-content:space-between;margin-top:50px;">\n  <div style="width:48%;text-align:center;"><strong>{f_emetteur},</strong><br /><br /><br /><strong>{nom_emetteur}</strong></div>\n  <div style="width:48%;text-align:center;"><strong>Le secr&eacute;taire,</strong><br /><br /><br /><strong>{secretaire}</strong></div>\n</div>' } },
    ],
    Destinataires: [
      { id: 1, fields: { Qualite: "Madame la Ministre", Nom_complet: "Ministre chargé de l'agriculture", Adresse: "78 rue de Varenne, 75007 Paris" } },
    ],
    Affaires: [
      { id: 1, fields: { Numero: "IAV-2026-001", Section: 1, Procedure: "Ordinaire", Poursuivi: 1, Auteur_poursuites: "Dirigeant", Categorie_faits: 1, Resume_faits: "Plagiat de mémoire de fin d'études.", Date_enregistrement: jour(-30), Annee: new Date().getFullYear(), Voie_procedure: "Usagers — Ordinaire", Etat: "Saisine", Prochaine_action: "Enregistrer : Communication (Communication)", Prochaine_echeance: jour(5), Archivee: false } },
      { id: 2, fields: { Numero: "IAV-2026-002", Section: 1, Procedure: "Ordinaire", Poursuivi: 1, Auteur_poursuites: "Dirigeant", Categorie_faits: 1, Resume_faits: "Fraude à l'examen de biologie.", Date_enregistrement: jour(-60), Annee: new Date().getFullYear(), Voie_procedure: "Usagers — Ordinaire", Etat: "Notifiée", Prochaine_action: "Enregistrer : Clôture (Terminée)", Prochaine_echeance: mois(2), Archivee: false } },
      { id: 3, fields: { Numero: "IAV-2026-003", Section: 1, Procedure: "Ordinaire", Poursuivi: 3, Auteur_poursuites: "Dirigeant", Categorie_faits: 1, Resume_faits: "Plagiat de rapport de stage.", Date_enregistrement: jour(-20), Annee: new Date().getFullYear(), Voie_procedure: "Usagers — Ordinaire", Etat: "Supplément d'instruction", Prochaine_action: "Enregistrer : Délibéré (Délibéré)", Prochaine_echeance: jour(28), Archivee: false } },
      { id: 4, fields: { Numero: "IAV-2026-004", Section: 2, Procedure: "Ordinaire", Poursuivi: 2, Auteur_poursuites: "Dirigeant", Categorie_faits: 3, Resume_faits: "Manquement aux obligations de service.", Date_enregistrement: jour(-15), Annee: new Date().getFullYear(), Voie_procedure: "Enseignants-chercheurs — Ordinaire", Etat: "Audience", Prochaine_action: "Enregistrer : Délibéré (Délibéré)", Prochaine_echeance: null, Archivee: false } },
      { id: 5, fields: { Numero: "IAV-2025-017", Section: 1, Procedure: "Ordinaire", Poursuivi: 3, Auteur_poursuites: "Dirigeant", Categorie_faits: 1, Resume_faits: "Fraude à l'examen (affaire close).", Date_enregistrement: jour(-400), Annee: new Date().getFullYear() - 1, Voie_procedure: "Usagers — Ordinaire", Etat: "Notifiée", Prochaine_action: "Enregistrer : Clôture (Terminée)", Prochaine_echeance: null, Archivee: true } },
      { id: 6, fields: { Numero: "IAV-2026-006", Section: 1, Procedure: "Simplifiée (R. 811-40)", Poursuivi: 1, Auteur_poursuites: "Dirigeant", Categorie_faits: 1, Resume_faits: "Fraude reconnue, procédure simplifiée.", Date_enregistrement: jour(-8), Annee: new Date().getFullYear(), Voie_procedure: "Usagers — Simplifiée (R. 811-40)", Etat: "Réponse", Prochaine_action: "Enregistrer : Décision (Homologation)", Prochaine_echeance: jour(14), Archivee: false } },
      { id: 7, fields: { Numero: "IAV-2026-007", Section: 1, Procedure: "Ordinaire", Poursuivi: 1, Auteur_poursuites: "Dirigeant", Categorie_faits: 1, Resume_faits: "Fraude au contrôle continu : proposition simplifiée refusée, retombée en voie ordinaire.", Date_enregistrement: jour(-25), Annee: new Date().getFullYear(), Voie_procedure: "Usagers — Ordinaire", Etat: "Reprise en voie ordinaire", Prochaine_action: "Enregistrer : Saisine (Saisine)", Prochaine_echeance: null, Archivee: false } },
      { id: 8, fields: { Numero: "IAV-2026-008", Section: 2, Procedure: "Ordinaire", Poursuivi: 2, Auteur_poursuites: "Dirigeant", Categorie_faits: 3, Resume_faits: "Manquement aux obligations de service : audience renvoyée (absence justifiée).", Date_enregistrement: jour(-45), Annee: new Date().getFullYear(), Voie_procedure: "Enseignants-chercheurs — Ordinaire", Etat: "Renvoi d'examen", Prochaine_action: "Enregistrer : Séance (Audience)", Prochaine_echeance: null, Archivee: false } },
    ],
    Actes: [
      { id: 1, fields: { Affaire: 1, Type: "Saisine", Date: jour(-30), Objet: "Saisine du président de section", Documents_attendus: "Lettre de saisine" } },
      { id: 2, fields: { Affaire: 1, Type: "Convocation", Date: jour(-10), Objet: "Convocation de la commission", Echeance: jour(5), Documents_attendus: "Convocation des membres de la commission ; Convocation de la personne poursuivie (Convocation du mis en cause (séance d'examen))" } },
      { id: 3, fields: { Affaire: 2, Type: "Saisine", Date: jour(-60), Objet: "Saisine du président de section", Documents_attendus: "Lettre de saisine" } },
      { id: 4, fields: { Affaire: 2, Type: "Séance", Date: jour(-5), Objet: "Examen au fond", Seance: 1, Quorum_commission: true, Commission_effectif: 5, Commission_presents: 4, Effectif_attendu: 10, Composition_conforme: false } },
      { id: 5, fields: { Affaire: 2, Type: "Décision", Date: jour(-5), Objet: "Avertissement", Documents_attendus: "Décision définitive ; Convention de mesure de responsabilisation (Si mesure de responsabilisation) ; Engagement écrit de réaliser la mesure (Si mesure de responsabilisation)" } },
      { id: 6, fields: { Affaire: 2, Type: "Notification", Date: jour(-3), Objet: "Notification LRAR", Echeance: mois(2), Documents_attendus: "Notification de la décision (Mis en cause) ; Notification de la décision (institutionnels)" } },
      { id: 7, fields: { Affaire: 3, Type: "Saisine", Date: jour(-20), Objet: "Saisine du président de section", Documents_attendus: "Lettre de saisine" } },
      { id: 8, fields: { Affaire: 3, Type: "Séance", Date: jour(-5), Objet: "Examen au fond", Seance: 1, Quorum_commission: false, Commission_effectif: 2, Commission_presents: 2, Effectif_attendu: 10, Composition_conforme: false } },
      { id: 9, fields: { Affaire: 4, Type: "Saisine", Date: jour(-15), Objet: "Saisine et bordereau des pièces", Documents_attendus: "Lettre de saisine (enseignants-chercheurs, établissement agricole)" } },
      { id: 10, fields: { Affaire: 4, Type: "Rapport d'instruction", Date: jour(-6), Objet: "Rapport de la commission d'instruction", Documents_attendus: "Rapport d'instruction — commission d'instruction" } },
      { id: 11, fields: { Affaire: 4, Type: "Séance", Date: jour(-2), Objet: "Audience", Seance: 2, Quorum_commission: false, Commission_effectif: 2, Commission_presents: 2, Effectif_attendu: 6, Composition_conforme: false } },
      { id: 12, fields: { Affaire: 5, Type: "Saisine", Date: jour(-400), Objet: "Saisine", Documents_attendus: "Lettre de saisine" } },
      { id: 13, fields: { Affaire: 5, Type: "Décision", Date: jour(-370), Objet: "Avertissement" } },
      { id: 14, fields: { Affaire: 5, Type: "Notification", Date: jour(-365), Objet: "Notification" } },
      { id: 15, fields: { Affaire: 5, Type: "Clôture", Date: jour(-300), Objet: "Fin de suivi" } },
      { id: 16, fields: { Affaire: 6, Type: "Signalement", Date: jour(-8), Objet: "PV de fraude" } },
      { id: 17, fields: { Affaire: 6, Type: "Proposition simplifiée", Date: jour(-8), Objet: "Convocation et proposition (R. 811-40)" } },
      { id: 18, fields: { Affaire: 6, Type: "Entretien simplifié", Date: jour(-4), Objet: "Entretien avec représentant des usagers" } },
      { id: 19, fields: { Affaire: 6, Type: "Réponse à la proposition", Date: jour(-1), Objet: "Sanction acceptée", Echeance: jour(14) } },
      { id: 20, fields: { Affaire: 3, Type: "Supplément d'instruction", Date: jour(-3), Objet: "Supplément d'instruction ordonné avant de juger (un mois au plus)", Echeance: jour(28) } },
      { id: 21, fields: { Affaire: 7, Type: "Signalement", Date: jour(-25), Objet: "PV de fraude au contrôle continu" } },
      { id: 22, fields: { Affaire: 7, Type: "Proposition simplifiée", Date: jour(-24), Objet: "Convocation à l'entretien et proposition de sanction (R. 811-40)" } },
      { id: 23, fields: { Affaire: 7, Type: "Entretien simplifié", Date: jour(-18), Objet: "Entretien avec un représentant du collège des usagers" } },
      { id: 24, fields: { Affaire: 7, Type: "Réponse à la proposition", Date: jour(-10), Objet: "Sanction refusée" } },
      { id: 25, fields: { Affaire: 7, Type: "Retombée en voie ordinaire", Date: jour(-9), Objet: "Refus de la proposition : retombée en voie ordinaire (R. 811-40)." } },
      { id: 26, fields: { Affaire: 8, Type: "Signalement", Date: jour(-50), Objet: "Signalement du dirigeant" } },
      { id: 27, fields: { Affaire: 8, Type: "Décision de poursuite", Date: jour(-46), Objet: "Engagement des poursuites disciplinaires" } },
      { id: 28, fields: { Affaire: 8, Type: "Saisine", Date: jour(-45), Objet: "Saisine du président de section et bordereau des pièces" } },
      { id: 29, fields: { Affaire: 8, Type: "Communication", Date: jour(-40), Objet: "Copie de la saisine au poursuivi, au dirigeant et au ministre" } },
      { id: 30, fields: { Affaire: 8, Type: "Commission d'instruction", Date: jour(-35), Objet: "Commission d'instruction désignée (deux membres dont le rapporteur)" } },
      { id: 31, fields: { Affaire: 8, Type: "Séance", Date: jour(-12), Objet: "Audience : absence justifiée du poursuivi" } },
      { id: 32, fields: { Affaire: 8, Type: "Renvoi d'examen", Date: jour(-11), Objet: "Renvoi de l'audience (absence justifiée) : retour à l'étape Audience." } },
    ],
    Seances: [
      { id: 1, fields: { Section: 1, Type: "Examen (usagers)", Date: jour(-5), Heure: "09:00", Lieu: "Salle du conseil", Appelles: 5, Presents: 4, Quorum: true, Affaires: ["L", 2, 3] } },
      { id: 2, fields: { Section: 2, Type: "Audience (enseignants-chercheurs)", Date: jour(-2), Heure: "10:00", Lieu: "Salle du conseil", Appelles: 2, Presents: 2, Quorum: false, Affaires: ["L", 4] } },
      { id: 3, fields: { Section: 1, Type: "Installation (section)", Date: jour(-10), Heure: "14:00", Lieu: "Salle du conseil", Appelles: 5, Presents: 5, Quorum: null, Affaires: [] } },
    ],
    Participations: [
      { id: 1, fields: { Seance: 1, Membre: 1, Affaire: 2, Role: "Président", Present: true, Audience_entiere: true } },
      { id: 2, fields: { Seance: 1, Membre: 2, Affaire: 2, Role: "Rapporteur", Present: true, Audience_entiere: true } },
      { id: 3, fields: { Seance: 1, Membre: 3, Affaire: 2, Role: "Membre", Present: true, Audience_entiere: true } },
      { id: 4, fields: { Seance: 1, Membre: 4, Affaire: 2, Role: "Membre", Present: true, Audience_entiere: true } },
      { id: 5, fields: { Seance: 1, Membre: 5, Affaire: 2, Role: "Membre", Present: false } },
      { id: 6, fields: { Seance: 1, Membre: 1, Affaire: 3, Role: "Président", Present: true, Audience_entiere: true } },
      { id: 7, fields: { Seance: 1, Membre: 4, Affaire: 3, Role: "Rapporteur", Present: true, Audience_entiere: true } },
      { id: 8, fields: { Seance: 2, Membre: 6, Affaire: 4, Role: "Président", Present: true, Audience_entiere: true } },
      { id: 9, fields: { Seance: 2, Membre: 7, Affaire: 4, Role: "Rapporteur", Present: true, Audience_entiere: true } },
    ],
    Affaire_Personnes: [
      { id: 1, fields: { Affaire: 2, Personne: 1, Qualite: "Mis en cause" } },
      { id: 2, fields: { Affaire: 3, Personne: 3, Qualite: "Mis en cause" } },
      { id: 3, fields: { Affaire: 7, Personne: 1, Qualite: "Mis en cause" } },
      { id: 4, fields: { Affaire: 8, Personne: 2, Qualite: "Mis en cause" } },
    ],
    Attributions: [],
    // Commissions et formations pré-enregistrées (démo) : deux côté
    // usagers, deux côté enseignants-chercheurs selon le collège du
    // poursuivi, proposées dès l'enregistrement d'une affaire.
    Commissions: [
      { id: 1, fields: { Section: 1, Nom: "Commission A", Public: "Usagers", Actif: true } },
      { id: 2, fields: { Section: 1, Nom: "Commission B", Public: "Usagers", Actif: true } },
      { id: 3, fields: { Section: 2, Nom: "Formation PR", Public: "Enseignants-chercheurs", College_cible: "professeurs", Actif: true } },
      { id: 4, fields: { Section: 2, Nom: "Formation MC", Public: "Enseignants-chercheurs", College_cible: "maitres", Actif: true } },
    ],
    Commission_Membres: [
      { id: 1, fields: { Commission: 1, Membre: 1, Role: "Président" } },
      { id: 2, fields: { Commission: 1, Membre: 2, Role: "Rapporteur" } },
      { id: 3, fields: { Commission: 1, Membre: 3, Role: "Membre" } },
      { id: 4, fields: { Commission: 1, Membre: 4, Role: "Membre" } },
      { id: 5, fields: { Commission: 2, Membre: 2, Role: "Président" } },
      { id: 6, fields: { Commission: 2, Membre: 3, Role: "Rapporteur" } },
      { id: 7, fields: { Commission: 2, Membre: 5, Role: "Membre" } },
      { id: 8, fields: { Commission: 3, Membre: 6, Role: "Président" } },
      { id: 9, fields: { Commission: 4, Membre: 7, Role: "Rapporteur" } },
    ],
    Compositions: [],
    Recours: [],
    // Carte 142 : trois liens de démonstration pour la vue Partages —
    // actif sans expiration, actif expiré (date passée), révoqué.
    Suivi_Acces: [
      { id: 1, fields: { Affaire: 1, Personne: 1, Qualite: "Mis en cause", Cle_habilitation: "S1-P1", Jeton: "demo-jeton", Actif: true, Date_activation: jour(-30), Date_retrait: null, DateExpiration: mois(2) } },
      { id: 2, fields: { Affaire: 2, Personne: null, Qualite: "Administration", Cle_habilitation: "S2-ADMIN", Jeton: "demo-jeton-admin", Actif: true, Date_activation: jour(-40), Date_retrait: null, DateExpiration: jour(-3) } },
      { id: 3, fields: { Affaire: 3, Personne: null, Qualite: "Membre de la section", Cle_habilitation: "S3-MEMB", Jeton: "demo-jeton-membre", Actif: false, Date_activation: jour(-60), Date_retrait: jour(-10), DateExpiration: null } },
    ],
    Suivi_Journal: [],
    Depots: [
      { id: 1, fields: { Nom: "Note-de-defense.pdf", Jeton: "demo-jeton", Numero: "IAV-2026-001", Qualite: "Mis en cause", Date: jour(-1), Statut: "À examiner", Fichier: ["L", 9004] } },
      { id: 2, fields: { Nom: "Mémoire-annexe.pdf", Jeton: "demo-jeton-admin", Numero: "IAV-2026-002", Qualite: "Administration", Date: jour(-220), Statut: "Communiquée", Fichier: ["L", 9002] } },
    ],
    // Module vote du délibéré (scrutin en cours, données fictives) :
    // affaire IAV-2026-003, formation présente de cinq membres, trois
    // sanctions par sévérité décroissante. La question 1 est réglée sans
    // majorité (rejet : 2 pour, 2 contre, 1 abstention), la question 2
    // est courante (3 bulletins sur 5).
    Vote_Seances: [
      { id: 1, fields: { Dossier: 3, Date_Seance: jour(0), Ouvert: true, Sel_Seance: "sel-demo-scrutin", Presents: 5, Question_Courante: 2, Sanction_retenue: "", Resultat: "", PV_Genere: false } },
      // Second délibéré (appel) en préparation : permet de régler les
      // sanctions avant ouverture (formulaire avec préréglage du catalogue).
      { id: 2, fields: { Dossier: 3, Date_Seance: jour(30), Ouvert: false, Sel_Seance: "sel-demo-appel", Presents: 0, Question_Courante: null, Sanction_retenue: "", Resultat: "", PV_Genere: false } },
    ],
    Vote_Membres: [
      { id: 1, fields: { Seance: 1, Membre: 1, Role: "Président", Present: true } },
      { id: 2, fields: { Seance: 1, Membre: 2, Role: "Rapporteur", Present: true } },
      { id: 3, fields: { Seance: 1, Membre: 3, Role: "Membre", Present: true } },
      { id: 4, fields: { Seance: 1, Membre: 4, Role: "Membre", Present: true } },
      { id: 5, fields: { Seance: 1, Membre: 5, Role: "Membre", Present: true } },
    ],
    Vote_Questions: [
      { id: 1, fields: { Seance: 1, Libelle: "Exclusion définitive de l'établissement", Severite: 1, Type: "Sanction", Bulletins: 5 } },
      { id: 2, fields: { Seance: 1, Libelle: "Exclusion de l'établissement pour deux ans", Severite: 2, Type: "Sanction", Bulletins: 3 } },
      { id: 3, fields: { Seance: 1, Libelle: "Avertissement", Severite: 3, Type: "Sanction", Bulletins: 0 } },
    ],
    Vote_Liens: [
      { id: 1, fields: { Seance: 1, Membre: 1, Jeton: "demo-lien-vote-1", Empreinte: "emp-demo-1", Present: true, Actif: true, Ouverte: true, Question_id: 2, Question_texte: "Exclusion de l'établissement pour deux ans", Sel: "sel-demo-scrutin", Cloturee: false, Debouche: "", A_vote: true, A_vote_tout: true, Membre_nom: "Mme Hélène DUPONT", Affaire_numero: "IAV-2026-003", Affaire_nom: "" } },
      { id: 2, fields: { Seance: 1, Membre: 2, Jeton: "demo-lien-vote-2", Empreinte: "emp-demo-2", Present: true, Actif: true, Ouverte: true, Question_id: 2, Question_texte: "Exclusion de l'établissement pour deux ans", Sel: "sel-demo-scrutin", Cloturee: false, Debouche: "", A_vote: true, A_vote_tout: true, Membre_nom: "M. Marc LEFEBVRE", Affaire_numero: "IAV-2026-003", Affaire_nom: "" } },
      { id: 3, fields: { Seance: 1, Membre: 3, Jeton: "demo-lien-vote-3", Empreinte: "emp-demo-3", Present: true, Actif: true, Ouverte: true, Question_id: 2, Question_texte: "Exclusion de l'établissement pour deux ans", Sel: "sel-demo-scrutin", Cloturee: false, Debouche: "", A_vote: true, A_vote_tout: true, Membre_nom: "M. Karim BENALI", Affaire_numero: "IAV-2026-003", Affaire_nom: "" } },
      { id: 4, fields: { Seance: 1, Membre: 4, Jeton: "demo-lien-vote-4", Empreinte: "emp-demo-4", Present: true, Actif: true, Ouverte: true, Question_id: 2, Question_texte: "Exclusion de l'établissement pour deux ans", Sel: "sel-demo-scrutin", Cloturee: false, Debouche: "", A_vote: false, A_vote_tout: true, Membre_nom: "Mme Julie MOREL", Affaire_numero: "IAV-2026-003", Affaire_nom: "" } },
      { id: 5, fields: { Seance: 1, Membre: 5, Jeton: "demo-lien-vote-5", Empreinte: "emp-demo-5", Present: true, Actif: true, Ouverte: true, Question_id: 2, Question_texte: "Exclusion de l'établissement pour deux ans", Sel: "sel-demo-scrutin", Cloturee: false, Debouche: "", A_vote: false, A_vote_tout: true, Membre_nom: "M. Paul GIRAUD", Affaire_numero: "IAV-2026-003", Affaire_nom: "" } },
    ],
    Votes: [
      { id: 1, fields: { Question: 1, Choix: "Pour", Empreinte: "emp-demo-1", Horodatage: jourHeure(0, 10, 12), Doublon: false } },
      { id: 2, fields: { Question: 1, Choix: "Contre", Empreinte: "emp-demo-2", Horodatage: jourHeure(0, 10, 13), Doublon: false } },
      { id: 3, fields: { Question: 1, Choix: "Contre", Empreinte: "emp-demo-3", Horodatage: jourHeure(0, 10, 13), Doublon: false } },
      { id: 4, fields: { Question: 1, Choix: "Pour", Empreinte: "emp-demo-4", Horodatage: jourHeure(0, 10, 14), Doublon: false } },
      { id: 5, fields: { Question: 1, Choix: "Abstention", Empreinte: "emp-demo-5", Horodatage: jourHeure(0, 10, 15), Doublon: false } },
      { id: 6, fields: { Question: 2, Choix: "Pour", Empreinte: "emp-demo-1", Horodatage: jourHeure(0, 10, 22), Doublon: false } },
      { id: 7, fields: { Question: 2, Choix: "Contre", Empreinte: "emp-demo-2", Horodatage: jourHeure(0, 10, 23), Doublon: false } },
      { id: 8, fields: { Question: 2, Choix: "Pour", Empreinte: "emp-demo-3", Horodatage: jourHeure(0, 10, 24), Doublon: false } },
    ],
    // Courriels types du secrétariat (en pendant des trames) et trace
    // d'accusé de lecture en attente de versement au dossier.
    Courriels: [
      { id: 1, fields: { Cle: "decision", Nom: "Notification d'une décision définitive", Objet: "Dossier {numero} : notification de la décision", Corps: "Bonjour,\n\nLa section disciplinaire a rendu sa décision dans le dossier n° {numero}.\n\nLe dossier en ligne, où la décision est disponible, est consultable à cette adresse, valable jusqu'au {expiration} :\n{lien}\n\nLa décision peut être déférée à la juridiction administrative dans les deux mois de sa notification (article R. 421-1 du code de justice administrative).\n\nBien cordialement,\n{signature}" } },
      { id: 2, fields: { Cle: "piece", Nom: "Notification d'une pièce mise en ligne", Objet: "Dossier {numero} : un nouveau document est disponible", Corps: "Bonjour,\n\nUn nouveau document vient d'être ajouté au dossier disciplinaire n° {numero} : {document}.\n\nLe dossier en ligne est consultable à cette adresse, valable jusqu'au {expiration} :\n{lien}\n\nBien cordialement,\n{signature}" } },
      { id: 3, fields: { Cle: "seance", Nom: "Convocation à la séance d'examen", Objet: "Dossier {numero} : convocation à la séance du {date}", Corps: "Bonjour,\n\nVous êtes convoqué(e) à la séance d'examen du dossier disciplinaire n° {numero}, qui se tiendra le {date}.\n\nLe dossier en ligne est consultable à cette adresse, valable jusqu'au {expiration} :\n{lien}\n\nBien cordialement,\n{signature}" } },
      { id: 4, fields: { Cle: "generique", Nom: "Un nouveau document est disponible (générique)", Objet: "Dossier {numero} : un nouveau document est disponible", Corps: "Bonjour,\n\nUn nouveau document est disponible dans le dossier disciplinaire n° {numero} : {document}.\n\nLe dossier en ligne est consultable à cette adresse, valable jusqu'au {expiration} :\n{lien}\n\nBien cordialement,\n{signature}" } },
    ],
    Accuses: [
      { id: 1, fields: { Jeton: "demo-jeton", Numero: "IAV-2026-001", Qualite: "Mis en cause", Nom_piece: "Avertissement.pdf", Geste: "Ouverture", Date: jourHeure(-1, 9, 14), Traite: false } },
    ],
    Parametres: [
      { id: 1, fields: { Cle: "depot_partage", Valeur: "demo-partage" } },
      { id: 2, fields: { Cle: "votes_partage", Valeur: "demo-partage-vote" } },
      { id: 3, fields: { Cle: "adresse_secretariat", Valeur: "section.disciplinaire@iav-valmont.fr" } },
    ],
    Pub_Habilitations: [],
    Pub_Evenements: [],
    Pub_Documents: [],
    Pub_Parametres: [
      { id: 1, fields: { Cle: "contact", Valeur: "Secrétariat de la section disciplinaire" } },
      { id: 2, fields: { Cle: "courriel", Valeur: "section.disciplinaire@iav-valmont.fr" } },
      { id: 3, fields: { Cle: "mention_synthese", Valeur: "Cette synthèse ne remplace pas les courriers officiels : seules les notifications écrites font foi." } },
      { id: 4, fields: { Cle: "aide", Valeur: "Cet espace présente l'avancement de la procédure disciplinaire vous concernant. Il est en lecture seule : pour toute question, contactez le secrétariat." } },
      { id: 5, fields: { Cle: "nom", Valeur: "Cérès" } },
      { id: 6, fields: { Cle: "mention", Valeur: "Consultation du dossier" } },
      { id: 7, fields: { Cle: "page_vote", Valeur: "7" } },
      { id: 8, fields: { Cle: "votes_partage", Valeur: "demo-partage-vote" } },
      { id: 9, fields: { Cle: "accuses_lecture", Valeur: "1" } },
      { id: 10, fields: { Cle: "accuses_partage", Valeur: "demo-partage-accuses" } },
    ],
    Decisions: [
      { id: 1, fields: { Affaire: 2, Nature: "Sanction", Sanction: 2, Sursis: false, Date_seance: jour(-5), Date_prononcement: jour(-5), Date_notification: jour(-3), Fin_delai_appel: mois(2), Effacement_prevu: mois(36), Signe_president: 1, Signe_secretaire: 1 } },
      { id: 2, fields: { Affaire: 5, Nature: "Sanction", Sanction: 2, Sursis: false, Date_prononcement: jour(-370), Date_notification: jour(-365), Fin_delai_appel: jour(-305), Effacement_prevu: mois(-305 + 1095), Signe_president: 1, Signe_secretaire: 1 } },
    ],
    Documents: [
      { id: 1, fields: { Affaire: 2, Trame: 2, Acte: 5, Statut: "Signé", Date: jour(-5), Destinataire_pers: 1 } },
      { id: 2, fields: { Affaire: 1, Trame: 1, Statut: "Brouillon", Date: jour(-30), Fichier: ["L", 9002] } },
    ],
    Pieces: [
      { id: 1, fields: { Affaire: 1, Numero_bordereau: 1, Designation: "PV de fraude", Nature: "PV", Dossier: "Dirigeant/PV", Fichier: ["L", 9001], Audience: ["L", "Mis en cause", "Administration", "Membre de la section"] } },
      { id: 2, fields: { Affaire: 1, Numero_bordereau: 2, Designation: "Copie du mémoire", Nature: "Pièce du dirigeant", Dossier: "Dirigeant/Mémoire", Audience: ["L", "Mis en cause", "Administration", "Membre de la section", "Victime"] } },
      { id: 3, fields: { Affaire: 1, Numero_bordereau: 3, Designation: "Rapport retiré du dossier", Nature: "Rapport", Dossier: "Usager/Rapports", En_corbeille: true, Date_corbeille: jour(-3), Fichier: ["L", 9003] } },
    ],
    Messages: [
      { id: 1, fields: { Affaire: 1, Texte: "Le dossier est complet, la convocation de la commission part demain.", Auteur: "Mme Sylvie BERTRAND", Date: jourHeure(-2, 10, 15) } },
      { id: 2, fields: { Affaire: 1, Texte: "Bien reçu. Je confirme ma disponibilité pour la séance d'examen.", Auteur: "Mme Hélène DUPONT", Date: jourHeure(-1, 18, 42) } },
    ],
  };
}
