// Recette automatisée du modèle v3 (phases 1 et 2).
//
// Crée un jeu d'essai complet (sections usagers et enseignants-chercheurs,
// membres, séance, sept affaires dont deux examinées à la même séance,
// commissions par affaire, actes internes d'installation, décisions),
// vérifie que les formules dérivées tiennent leurs promesses — machine à
// états, prochaine action, échéances lues dans Catalogues, quorum par
// commission, effectifs légaux, documents attendus, délai d'appel,
// effacement — puis tente de nettoyer.

import { META, PARTIES } from "./app/textes/discipline.js";
import { litConfig, ecritConfig, appelIA, URL_DEFAUT } from "./app/ia.js";
import { modal, h, annonce, champLibelle } from "./app/ui.js";
import { icone, NOMS_ICONES } from "./app/icons.js";
import { verifieTaille, fmtTaille, LIMITE_PIECE_MO } from "./app/api.js";
import { balisesLibres } from "./app/generation.js";

export async function selfTest(api) {
  const assertions = [];
  const created = {}; // table -> [rowIds]
  const check = (name, ok, expected, got) =>
    assertions.push({ name, ok: !!ok, expected: String(expected), got: String(got) });

  // Grist renvoie les dates en secondes epoch : on normalise tout en ISO.
  const iso = (v) => {
    if (typeof v === "number") return new Date(v * 1000).toISOString().slice(0, 10);
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return String(v).slice(0, 10);
  };
  const day = (offset) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return iso(d);
  };

  try {
    // ---------- jeu d'essai ----------
    const post = async (table, fields) => {
      const res = await api.post("/tables/" + table + "/records", { records: [{ fields }] });
      const rec = res.records[0];
      const id = rec.id ?? rec.fields?.id;
      (created[table] = created[table] || []).push(id);
      return id;
    };

    const etab = (await api.get("/tables/Etablissement/records")).records[0];

    const secretaire = await post("Secretaires", { Prenom: "Sylvie", NOM: "TEST", Email: "sylvie.test@example.fr", Fonction: "Secrétaire" });
    const section = await post("Sections", {
      Structure: "Section disciplinaire des usagers (test)",
      Type: "Usagers", Portee: "Établissement", Acronyme: "TST",
      // Une liste de références se poste encodée : ["L", [ids]].
      Secretaires: ["L", [secretaire]], Active: true,
    });

    const membres = [];
    for (let i = 0; i < 5; i++) {
      membres.push(await post("Membres", {
        Section: section, Civilite: i === 0 ? "Mme" : "M.",
        Prenom: "Membre" + i, NOM: "TEST" + i,
        College: i < 2 ? "Professeur" : i < 4 ? "Représentant des usagers" : "Personnel exerçant des fonctions d'enseignement",
        Statut: "Titulaire", Mandat_debut: day(-400), Mandat_fin: day(400),
      }));
    }
    await api.patch("/tables/Sections/records", {
      records: [{ id: section, fields: { President: membres[0], Vice_president: membres[1] } }],
    });

    const poursuivi = await post("Personnes", {
      Type: "Usager", Civilite: "M.", Prenom: "Jean", NOM: "PLOUFFE",
      Date_naissance: "2000-06-15", INE: "1234567890A",
    });

    const catPlagiat = await findBy(api, "Catalogues", "Libelle", "Plagiat");
    const sanAvertissement = await findBy(api, "Catalogues", "Libelle", "Avertissement");

    const affaireA = await post("Affaires", {
      Numero: "TST-2026-001", Section: section, Procedure: "Ordinaire",
      Poursuivi: poursuivi, Auteur_poursuites: "Dirigeant",
      Categorie_faits: catPlagiat, Resume_faits: "Plagiat de mémoire (test)",
      Date_enregistrement: day(-30),
    });
    const affaireB = await post("Affaires", {
      Numero: "TST-2026-002", Section: section, Procedure: "Ordinaire",
      Poursuivi: poursuivi, Auteur_poursuites: "Dirigeant",
      Categorie_faits: catPlagiat, Resume_faits: "Fraude à l'examen (test)",
      Date_enregistrement: day(-60),
    });
    const affaireC = await post("Affaires", {
      Numero: "TST-2026-003", Section: section, Procedure: "Ordinaire",
      Poursuivi: poursuivi, Auteur_poursuites: "Dirigeant",
      Categorie_faits: catPlagiat, Resume_faits: "Plagiat de rapport (test)",
      Date_enregistrement: day(-20),
    });

    const seance = await post("Seances", {
      Section: section, Type: "Examen (usagers)", Date: day(-5), Heure: "09:00", Lieu: "Salle du conseil (test)",
    });

    const acteSaisineA = await post("Actes", { Affaire: affaireA, Type: "Saisine", Date: day(-30), Objet: "Saisine (test)" });
    const acteConvA = await post("Actes", { Affaire: affaireA, Type: "Convocation", Date: day(-10), Objet: "Convocation commission (test)" });
    await post("Actes", { Affaire: affaireB, Type: "Saisine", Date: day(-60), Objet: "Saisine (test)" });
    const acteSeanceB = await post("Actes", { Affaire: affaireB, Type: "Séance", Date: day(-5), Objet: "Examen au fond (test)", Seance: seance });
    const acteDecisionB = await post("Actes", { Affaire: affaireB, Type: "Décision", Date: day(-5), Objet: "Sanction prononcée (test)" });
    await post("Actes", { Affaire: affaireB, Type: "Notification", Date: day(-3), Objet: "Notification LRAR (test)" });
    // L'affaire C passe à LA MÊME séance que B : plusieurs affaires orales
    // à une seule séance, cas réel (au moins trois affaires en 2027).
    await post("Actes", { Affaire: affaireC, Type: "Saisine", Date: day(-20), Objet: "Saisine (test)" });
    const acteSeanceC = await post("Actes", { Affaire: affaireC, Type: "Séance", Date: day(-5), Objet: "Examen au fond (test)", Seance: seance });

    // Actes internes de la section, hors contentieux : séance
    // d'installation et élections du bureau (renouvellement 2027).
    const seanceInstall = await post("Seances", {
      Section: section, Type: "Installation (section)", Date: day(-10), Heure: "14:00", Lieu: "Salle du conseil (test)",
    });
    const actePresident = await post("Actes", { Type: "Élection du président", Date: day(-10), Objet: "Élection du président (test)", Seance: seanceInstall });
    await post("Actes", { Type: "Élection du vice-président", Date: day(-10), Objet: "Élection du vice-président (test)", Seance: seanceInstall });

    // Commission de discipline de l'affaire B (R. 812-24-6) : elle se
    // compose affaire par affaire, même à séance unique.
    for (let i = 0; i < 5; i++) {
      await post("Participations", {
        Seance: seance, Membre: membres[i], Affaire: affaireB,
        Role: i === 0 ? "Président" : i === 1 ? "Rapporteur" : "Membre",
        Present: i < 4, Audience_entiere: true,
      });
    }
    // Commission restreinte de l'affaire C : le président et un rapporteur,
    // pris parmi les membres déjà présents — un même membre siège dans
    // deux commissions à la même séance et ne compte qu'une fois.
    await post("Participations", {
      Seance: seance, Membre: membres[0], Affaire: affaireC,
      Role: "Président", Present: true, Audience_entiere: true,
    });
    const partC = await post("Participations", {
      Seance: seance, Membre: membres[3], Affaire: affaireC,
      Role: "Rapporteur", Present: true, Audience_entiere: true,
    });

    await post("Decisions", {
      Affaire: affaireB, Seance: seance, Nature: "Sanction",
      Sanction: sanAvertissement, Sursis: false,
      Date_seance: day(-5), Date_prononcement: day(-5), Date_notification: day(-3),
      Signe_president: membres[0], Signe_secretaire: secretaire,
    });
    // Décision spéciale : la commission statue sur une demande de
    // récusation (R. 811-22) — décision interlocutoire, sans sanction.
    await post("Decisions", {
      Affaire: affaireA, Nature: "Récusation (R. 811-22)",
      Autre_issue: "Rejet de la demande de récusation (test)",
      Date_prononcement: day(-15),
    });

    // Affaire E : notifiée il y a 70 jours — le délai d'appel de deux
    // mois est écoulé, l'affaire doit basculer en archives d'elle-même.
    const affaireE = await post("Affaires", {
      Numero: "TST-2026-005", Section: section, Procedure: "Ordinaire",
      Poursuivi: poursuivi, Auteur_poursuites: "Dirigeant",
      Categorie_faits: catPlagiat, Resume_faits: "Fraude ancienne (test)",
      Date_enregistrement: day(-100),
    });
    await post("Actes", { Affaire: affaireE, Type: "Saisine", Date: day(-100), Objet: "Saisine (test)" });
    await post("Actes", { Affaire: affaireE, Type: "Décision", Date: day(-75), Objet: "Avertissement (test)" });
    await post("Actes", { Affaire: affaireE, Type: "Notification", Date: day(-70), Objet: "Notification (test)" });
    await post("Decisions", {
      Affaire: affaireE, Nature: "Sanction", Sanction: sanAvertissement,
      Date_prononcement: day(-75), Date_notification: day(-70),
      Signe_president: membres[0], Signe_secretaire: secretaire,
    });

    // Affaire F : renvoi d'examen (lecture chronologique) — l'examen a eu
    // lieu en séance puis été renvoyé : l'état est « Renvoi d'examen » et
    // la prochaine action reboucle vers l'étape Examen (Retour_vers).
    const affaireF = await post("Affaires", {
      Numero: "TST-2026-006", Section: section, Procedure: "Ordinaire",
      Poursuivi: poursuivi, Auteur_poursuites: "Dirigeant",
      Categorie_faits: catPlagiat, Resume_faits: "Renvoi d'examen (test)",
      Date_enregistrement: day(-30),
    });
    await post("Actes", { Affaire: affaireF, Type: "Saisine", Date: day(-30), Objet: "Saisine (test)" });
    await post("Actes", { Affaire: affaireF, Type: "Séance", Date: day(-5), Objet: "Examen au fond, renvoi demandé (test)" });
    await post("Actes", { Affaire: affaireF, Type: "Renvoi d'examen", Date: day(-4), Objet: "Renvoi de l'examen (test)" });

    // Affaire G : proposition simplifiée refusée (R. 811-40) — l'affaire
    // bascule en procédure ordinaire, l'acte de retombée ramène l'état à
    // « Reprise en voie ordinaire », le prochain geste est la saisine.
    const affaireG = await post("Affaires", {
      Numero: "TST-2026-007", Section: section, Procedure: "Simplifiée (R. 811-40)",
      Poursuivi: poursuivi, Auteur_poursuites: "Dirigeant",
      Categorie_faits: catPlagiat, Resume_faits: "Retombée en voie ordinaire (test)",
      Date_enregistrement: day(-10),
    });
    await post("Actes", { Affaire: affaireG, Type: "Signalement", Date: day(-10), Objet: "Signalement (test)" });
    await post("Actes", { Affaire: affaireG, Type: "Proposition simplifiée", Date: day(-9), Objet: "Proposition de sanction (test)" });
    await post("Actes", { Affaire: affaireG, Type: "Entretien simplifié", Date: day(-5), Objet: "Entretien (test)" });
    await post("Actes", { Affaire: affaireG, Type: "Réponse à la proposition", Date: day(-3), Objet: "Sanction refusée (test)" });
    await api.patch("/tables/Affaires/records", { records: [{ id: affaireG, fields: { Procedure: "Ordinaire" } }] });
    await post("Actes", { Affaire: affaireG, Type: "Retombée en voie ordinaire", Date: day(-2), Objet: "Retombée en voie ordinaire (test)" });

    // ---------- voie enseignants-chercheurs (moteur, phase 2) ----------
    const sectionEC = await post("Sections", {
      Structure: "Section disciplinaire des enseignants-chercheurs (test)",
      Type: "Enseignants-chercheurs", Portee: "Établissement", Acronyme: "TST-EC",
      Active: true,
    });
    const poursuiviEC = await post("Personnes", {
      Type: "Personnel", Civilite: "M.", Prenom: "Alain", NOM: "TESTEC",
      Corps: "Professeur des universités",
    });
    const catManquement = await findBy(api, "Catalogues", "Libelle", "Manquement aux obligations de service");
    const affaireD = await post("Affaires", {
      Numero: "TST-2026-004", Section: sectionEC, Procedure: "Ordinaire",
      Poursuivi: poursuiviEC, Auteur_poursuites: "Dirigeant",
      Categorie_faits: catManquement, Resume_faits: "Manquement au service (test)",
      Date_enregistrement: day(-15),
    });
    const seanceEC = await post("Seances", {
      Section: sectionEC, Type: "Audience (enseignants-chercheurs)", Date: day(-2), Heure: "10:00", Lieu: "Salle du conseil (test)",
    });
    const acteSaisineD = await post("Actes", { Affaire: affaireD, Type: "Saisine", Date: day(-15), Objet: "Saisine (test)" });
    const acteSeanceD = await post("Actes", { Affaire: affaireD, Type: "Séance", Date: day(-2), Objet: "Audience au fond (test)", Seance: seanceEC });

    // ---------- vérifications (les formules se calculent paresseusement) ----------
    const getRecord = async (table, id) => {
      for (let i = 0; i < 10; i++) {
        const res = await api.get("/tables/" + table + "/records");
        const rec = res.records.find((r) => r.id === id);
        if (rec && rec.fields) return rec.fields;
        await new Promise((r) => setTimeout(r, 400));
      }
      throw new Error("enregistrement introuvable : " + table + "/" + id);
    };

    const fa = await getRecord("Affaires", affaireA);
    check("Affaire A — état dérivé (machine à états : saisine, communication non enregistrée)", fa.Etat === "Saisine", "Saisine", fa.Etat);
    check("Affaire A — voie de procédure", fa.Voie_procedure === "Usagers — Ordinaire", "Usagers — Ordinaire", fa.Voie_procedure);
    check("Affaire A — prochaine action (machine à états)", fa.Prochaine_action === "Enregistrer : Communication (Communication)", "Enregistrer : Communication (Communication)", fa.Prochaine_action);
    check("Affaire A — prochaine échéance (convocation J-10 + 15 j)", iso(fa.Prochaine_echeance) === day(5), day(5), iso(fa.Prochaine_echeance));
    check("Affaire A — nombre d'actes", fa.Nb_actes === 2, 2, fa.Nb_actes);
    check("Affaire A — année dérivée", fa.Annee === new Date().getFullYear(), new Date().getFullYear(), fa.Annee);

    const fb = await getRecord("Affaires", affaireB);
    check("Affaire B — état dérivé (notifiée)", fb.Etat === "Notifiée", "Notifiée", fb.Etat);
    check("Affaire B — prochaine action (clôture après le délai d'appel)", fb.Prochaine_action === "Enregistrer : Clôture (Terminée)", "Enregistrer : Clôture (Terminée)", fb.Prochaine_action);

    const se = await getRecord("Seances", seance);
    check("Séance — membres appelés", se.Appelles === 5, 5, se.Appelles);
    check("Séance — membres présents", se.Presents === 4, 4, se.Presents);
    check("Séance — quorum (moitié ≥ 3, président présent)", se.Quorum === true, true, se.Quorum);
    // ReferenceList sérialise en ["L", id, id...] : on ne garde que les ids.
    const affairesJugees = (Array.isArray(se.Affaires) ? se.Affaires : []).filter((v) => typeof v === "number");
    check("Séance — affaires examinées (via actes)", Array.isArray(affairesJugees) && affairesJugees.includes(affaireB), "[" + affaireB + "]", JSON.stringify(affairesJugees));
    check("Séance — deux affaires examinées (multi-affaires)",
      affairesJugees.includes(affaireB) && affairesJugees.includes(affaireC),
      "[" + affaireB + ", " + affaireC + "]", JSON.stringify(affairesJugees));

    const fc = await getRecord("Affaires", affaireC);
    check("Affaire C — état dérivé (examen en séance)", fc.Etat === "Examen", "Examen", fc.Etat);

    const pc = await getRecord("Participations", partC);
    check("Participation — commission par affaire (lien Affaire)", Number(pc.Affaire) === affaireC, affaireC, pc.Affaire);

    const el = await getRecord("Actes", actePresident);
    check("Acte interne — élection du président (sans affaire)",
      el.Type === "Élection du président" && !Number(el.Affaire),
      "Élection du président, sans affaire", el.Type + " (Affaire=" + el.Affaire + ")");

    // Séance d'installation : type hors collège de jugement. Même avec
    // un président et trois membres présents, le quorum ne se calcule pas
    // (une colonne Bool vide se lit « faux » : le discriminateur est que
    // le quorum n'est jamais réuni hors collège, quels que soient les
    // présents).
    await post("Participations", { Seance: seanceInstall, Membre: membres[0], Role: "Président", Present: true });
    await post("Participations", { Seance: seanceInstall, Membre: membres[1], Role: "Membre", Present: true });
    await post("Participations", { Seance: seanceInstall, Membre: membres[2], Role: "Membre", Present: true });
    const seInst = await getRecord("Seances", seanceInstall);
    check("Séance d'installation — sans quorum (type hors collège de jugement)",
      seInst.Quorum !== true, "pas de quorum calculé", seInst.Quorum);

    const dec = await getRecord("Decisions", (created["Decisions"] || [])[0]);
    const notif = new Date(); notif.setDate(notif.getDate() - 3);
    const finAppel = plusMois(notif, 2);
    check("Décision — fin du délai d'appel (2 mois, quantième)", iso(dec.Fin_delai_appel) === finAppel, finAppel, iso(dec.Fin_delai_appel));
    const effacement = plusAnnees(notif, 3);
    check("Décision — effacement prévu (avertissement, 3 ans)", iso(dec.Effacement_prevu) === effacement, effacement, iso(dec.Effacement_prevu));

    const decR = await getRecord("Decisions", (created["Decisions"] || [])[1]);
    check("Décision spéciale — nature récusation (R. 811-22)",
      decR.Nature === "Récusation (R. 811-22)", "Récusation (R. 811-22)", decR.Nature);

    const m0 = await getRecord("Membres", membres[0]);
    check("Membre — en fonctions (mandat en cours)", m0.En_fonctions === true, true, m0.En_fonctions);

    const pers = await getRecord("Personnes", poursuivi);
    check("Personne — majeur (né en 2000)", pers.Mineur === false, false, pers.Mineur);

    // ---------- archivage automatique (fin du délai d'appel) ----------
    const fe = await getRecord("Affaires", affaireE);
    check("Affaire E — état dérivé (notifiée)", fe.Etat === "Notifiée", "Notifiée", fe.Etat);
    check("Affaire E — archivée automatiquement (délai d'appel écoulé)", fe.Archivee === true, true, fe.Archivee);
    check("Affaire B — non archivée (délai d'appel en cours)", fb.Archivee === false, false, fb.Archivee);
    check("Affaire A — non archivée (pas de décision notifiée)", fa.Archivee === false, false, fa.Archivee);

    // ---------- renvoi et retombée (lecture chronologique) ----------
    const ff = await getRecord("Affaires", affaireF);
    check("Affaire F — état dérivé (renvoi d'examen)", ff.Etat === "Renvoi d'examen", "Renvoi d'examen", ff.Etat);
    check("Affaire F — prochaine action (retour vers l'étape Examen)",
      ff.Prochaine_action === "Enregistrer : Séance (Examen)", "Enregistrer : Séance (Examen)", ff.Prochaine_action);
    const fg = await getRecord("Affaires", affaireG);
    check("Affaire G — voie recalculée après bascule", fg.Voie_procedure === "Usagers — Ordinaire", "Usagers — Ordinaire", fg.Voie_procedure);
    check("Affaire G — état dérivé (retombée en voie ordinaire)", fg.Etat === "Reprise en voie ordinaire", "Reprise en voie ordinaire", fg.Etat);
    check("Affaire G — prochaine action (saisine à enregistrer)",
      fg.Prochaine_action === "Enregistrer : Saisine (Saisine)", "Enregistrer : Saisine (Saisine)", fg.Prochaine_action);

    // ---------- moteur procédural (phase 2) ----------

    // Quorum et composition par commission, affaire par affaire : la
    // commission de l'affaire B (5 appelés, 4 présents, président présent)
    // tient le quorum ; celle de l'affaire C (2 présents) ne le tient pas.
    const champB = await getRecord("Actes", acteSeanceB);
    check("Commission B — effectif appelé (affaire par affaire)", champB.Commission_effectif === 5, 5, champB.Commission_effectif);
    check("Commission B — membres présents", champB.Commission_presents === 4, 4, champB.Commission_presents);
    check("Commission B — quorum réuni (moitié ≥ 3, président présent)", champB.Quorum_commission === true, true, champB.Quorum_commission);
    check("Commission B — effectif légal attendu (10, R. 812-24-6)", champB.Effectif_attendu === 10, 10, champB.Effectif_attendu);
    check("Commission B — composition signalée non conforme (5 ≠ 10)", champB.Composition_conforme === false, false, champB.Composition_conforme);
    const champC = await getRecord("Actes", acteSeanceC);
    check("Commission C — quorum non réuni (2 présents < 3)", champC.Quorum_commission === false, false, champC.Quorum_commission);

    // Documents attendus par acte (inventaire de la table Documents_actes).
    const champSaisineA = await getRecord("Actes", acteSaisineA);
    check("Acte de saisine (usagers) — documents attendus",
      String(champSaisineA.Documents_attendus || "").includes("Lettre de saisine"),
      "Lettre de saisine", champSaisineA.Documents_attendus);
    const champDecisionB = await getRecord("Actes", acteDecisionB);
    check("Acte de décision (usagers) — documents attendus",
      String(champDecisionB.Documents_attendus || "").includes("Décision définitive"),
      "Décision définitive", champDecisionB.Documents_attendus);

    // Voie enseignants-chercheurs : états, formation de jugement, documents.
    const fd = await getRecord("Affaires", affaireD);
    check("Affaire D (EC) — voie de procédure", fd.Voie_procedure === "Enseignants-chercheurs — Ordinaire", "Enseignants-chercheurs — Ordinaire", fd.Voie_procedure);
    check("Affaire D (EC) — état dérivé (audience)", fd.Etat === "Audience", "Audience", fd.Etat);
    const champD = await getRecord("Actes", acteSeanceD);
    check("Formation EC — effectif attendu (professeur : 6, R. 812-24-12)", champD.Effectif_attendu === 6, 6, champD.Effectif_attendu);
    const champSaisineD = await getRecord("Actes", acteSaisineD);
    check("Acte de saisine (EC) — documents attendus",
      String(champSaisineD.Documents_attendus || "").includes("Lettre de saisine (enseignants-chercheurs, établissement agricole)"),
      "Lettre de saisine (enseignants-chercheurs, établissement agricole)", champSaisineD.Documents_attendus);

    // ---------- messagerie interne (P6) ----------
    // L'auteur est inscrit par le document à l'écriture (formule
    // déclenchée user.Name) : en accès anonyme il reste vide — l'essentiel
    // est que la ligne vive, se classe et porte son horodatage.
    const msgId = await post("Messages", {
      Affaire: affaireA, Texte: "Message de test (selftest)", Date: new Date().toISOString(),
    });
    const fmsg = await getRecord("Messages", msgId);
    check("Message — créé et relu", fmsg.Texte === "Message de test (selftest)", "Message de test (selftest)", fmsg.Texte);
    check("Message — rattaché à l'affaire", Number(fmsg.Affaire) === affaireA, affaireA, fmsg.Affaire);
    check("Message — horodatage DateTime (epoch)", typeof fmsg.Date === "number", "number", typeof fmsg.Date);
    check("Message — auteur par le compte (vide en accès anonyme)",
      fmsg.Auteur === null || typeof fmsg.Auteur === "string", "null ou texte", JSON.stringify(fmsg.Auteur));

    // ---------- textes applicables (P6b : données vendues) ----------
    // Le corpus embarqué doit être complet et cohérent : c'est la docu-
    // mentation juridique de l'outil, vendue avec le dépôt.
    const tousTextes = PARTIES.flatMap((p) => p.groupes.flatMap((g) => g.articles));
    const refsTextes = new Set(tousTextes.map((a) => a.ref));
    check("Textes — 4 parties thématiques", PARTIES.length === 4, 4, PARTIES.length);
    check("Textes — 63 articles", tousTextes.length === 63, 63, tousTextes.length);
    check("Textes — chaque article a code, référence et texte",
      tousTextes.every((a) => a.code && a.ref && a.texte), "oui",
      tousTextes.filter((a) => !a.code || !a.ref || !a.texte).map((a) => a.ref).join(", ") || "oui");
    check("Textes — articles pivots présents",
      ["R. 812-24-1", "R. 812-24-8", "R. 712-26-1"].every((r) => refsTextes.has(r)),
      "R. 812-24-1, R. 812-24-8, R. 712-26-1", [...refsTextes].join(", "));
    // Le fonctionnement interne du CNESERAAV (composition, greffe, séances)
    // ne concerne pas le travail de la section : il n'est pas reproduit.
    check("Textes — fonctionnement du CNESERAAV non reproduit",
      !refsTextes.has("R. 814-30-2") && !refsTextes.has("R. 814-30-11") && !refsTextes.has("R. 232-26"),
      "R. 814-30-2, R. 814-30-11 et R. 232-26 absents",
      [...refsTextes].filter((r) => r === "R. 814-30-2" || r === "R. 814-30-11" || r === "R. 232-26").join(", ") || "aucun");
    check("Textes — appel et relèvement non reproduits (lot 3C-3)",
      ["R. 712-43", "R. 712-44", "R. 712-45", "R. 814-30-24", "R. 814-30-25", "R. 814-30-26", "R. 814-30-27", "R. 814-30-28"].every((r) => !refsTextes.has(r)) &&
      PARTIES.every((p) => !String(p.titre || "").toLowerCase().includes("appel")),
      "aucun article ni partie sur l'appel ou le relèvement",
      [...refsTextes].filter((r) => r.startsWith("R. 814-30-2") || r === "R. 712-43" || r === "R. 712-44" || r === "R. 712-45").join(", ") ||
      [...PARTIES].filter((p) => String(p.titre || "").toLowerCase().includes("appel")).map((p) => p.titre).join(", ") || "aucun");
    check("Textes — acronyme CNESERAAV",
      JSON.stringify(PARTIES).includes("CNESERAAV") && !JSON.stringify(PARTIES).includes("CNERAAV"),
      "CNESERAAV, jamais CNERAAV", "voir chapeaux et notes");
    check("Textes — date de mise à jour renseignée", typeof META.maj === "string" && META.maj.length === 10 && META.maj.charAt(4) === "-" && META.maj.charAt(7) === "-", "AAAA-MM-JJ", META.maj || "absent");

    // Configuration déclarative : les trois voies et l'inventaire complet.
    // ---------- assistant IA (v3-ia : moteur et configuration) ----------
    // La configuration vit dans GristHidden_IA : persistante avec le
    // document, partagée à ses utilisateurs, masquée des listes Grist.
    // Adaptateur REST : ia.js parle avec l'API du widget (list/update/create),
    // la recette fullrun n'expose que get/post/patch. Le pont :
    const apiIA = {
      list: async (table) => (await api.get('/tables/' + table + '/records')).records,
      update: async (table, id, champs) => api.patch('/tables/' + table + '/records', { records: [{ id, fields: champs }] }),
      create: async (table, champs) => api.post('/tables/' + table + '/records', { records: [{ fields: champs }] }),
    };
    const colsIA = (await api.get("/tables/GristHidden_IA/columns")).columns;
    check("IA — table GristHidden_IA (6 colonnes)", colsIA.length === 6, 6, colsIA.length);
    const cfgIA = await litConfig(apiIA);
    check("IA — ligne de configuration présente", !!cfgIA, "une ligne", cfgIA ? "ok" : "absente");
    await ecritConfig(apiIA, { url: URL_DEFAUT, modele: "modele-test", cle: "cle-test", instructions: "instructions test", actif: true });
    const cfgRelu = await litConfig(apiIA);
    check("IA — configuration relue après écriture",
      cfgRelu && cfgRelu.modele === "modele-test" && cfgRelu.cle === "cle-test" && cfgRelu.actif === true,
      "valeurs relues", JSON.stringify(cfgRelu));
    // Appel : fetch intercepté pour vérifier la forme exacte de la requête
    // (URL jointe, clé en Bearer et nulle part ailleurs, modèle, messages).
    const fetchVrai = globalThis.fetch;
    let captee = null;
    globalThis.fetch = async (url, opts) => {
      captee = { url: String(url), opts };
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: "réponse du modèle" } }] }) };
    };
    try {
      const repIA = await appelIA(cfgRelu, [{ role: "user", content: "question" }]);
      check("IA — appel : URL de base + chat/completions",
        captee && captee.url === URL_DEFAUT + "/chat/completions",
        URL_DEFAUT + "/chat/completions", captee && captee.url);
      check("IA — appel : clé en Bearer, jamais dans le corps",
        captee && captee.opts.headers.Authorization === "Bearer cle-test"
          && !String(captee.opts.body).includes("cle-test"),
        "Authorization seule", captee && captee.opts.headers.Authorization);
      const corpsIA = captee ? JSON.parse(captee.opts.body) : null;
      check("IA — appel : modèle et messages transmis",
        corpsIA && corpsIA.model === "modele-test" && corpsIA.messages.length === 1,
        "modele-test, 1 message", captee && captee.opts.body);
      check("IA — appel : réponse extraite", repIA === "réponse du modèle",
        "réponse du modèle", repIA);
    } finally {
      globalThis.fetch = fetchVrai;
    }
    let erreurIA = null;
    try {
      await appelIA({ url: "http://127.0.0.1:1/v1", modele: "m", cle: "k" }, [{ role: "user", content: "x" }], { delaiMs: 5000 });
    } catch (e) { erreurIA = String(e.message || e); }
    check("IA — API injoignable : message clair (URL, CORS)",
      erreurIA && erreurIA.includes("injoignable"), "message « injoignable »", erreurIA);

    const etapes = (await api.get("/tables/Etapes/records")).records;
    check("Configuration — étapes des trois voies (14 + 8 + 13)", etapes.length === 35, 35, etapes.length);
    const docsActes = (await api.get("/tables/Documents_actes/records")).records;
    check("Configuration — inventaire des écrits (33 + 8 + 26)", docsActes.length === 67, 67, docsActes.length);

    // Délais éditables : la valeur vit dans Catalogues, jamais dans le code.
    // On passe le délai de convocation de 15 à 20 jours et on vérifie que
    // l'échéance de l'acte de convocation de l'affaire A se recalcule.
    const parametres = (await api.get("/tables/Catalogues/records")).records;
    const paramConv = parametres.find((r) => r.fields && r.fields.Cle === "delai_convocation_jours");
    await api.patch("/tables/Catalogues/records", { records: [{ id: paramConv.id, fields: { Valeur: "20" } }] });
    let echModifiee = null;
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const f = await getRecord("Actes", acteConvA);
      if (iso(f.Echeance) === day(10)) { echModifiee = day(10); break; }
    }
    check("Échéance — délai lu dans Catalogues (15 → 20 jours, recalcul)", echModifiee === day(10), day(10), echModifiee || "non recalculé");
    await api.patch("/tables/Catalogues/records", { records: [{ id: paramConv.id, fields: { Valeur: "15" } }] });

    // ---------- accessibilité et outillage embarqués (P7) ----------
    check("Icônes — jeu défini (≥ 10 icônes)", NOMS_ICONES.length >= 10, NOMS_ICONES.length, NOMS_ICONES.length);
    const svg = icone("plus");
    check("Icônes — SVG inline aria-hidden, currentColor, path présent",
      svg.tagName.toLowerCase() === "svg" && svg.getAttribute("aria-hidden") === "true" &&
      svg.getAttribute("stroke") === "currentColor" && !!svg.querySelector("path"),
      "svg aria-hidden currentColor", svg.outerHTML.slice(0, 80));
    check("Icônes — nom inconnu rejeté", (() => { try { icone("inconnue"); return false; } catch { return true; } })(), "throw", "");

    const ferme = modal("Test modale", h("div", {}, h("input", { type: "text", id: "st-inp" }), h("p", {}, "corps de test")));
    const fond = document.querySelector(".modal-fond");
    const dlg = document.querySelector(".modal");
    check("Modale — role dialog + aria-modal + aria-labelledby",
      !!dlg && dlg.getAttribute("role") === "dialog" && dlg.getAttribute("aria-modal") === "true" &&
      !!dlg.getAttribute("aria-labelledby") && !!document.getElementById(dlg.getAttribute("aria-labelledby")),
      "dialog aria-modal", dlg ? dlg.getAttribute("role") : "absente");
    check("Modale — focus initial dans la modale (focus piégé)",
      !!fond && fond.contains(document.activeElement), "focus dans .modal-fond", String(document.activeElement && document.activeElement.tagName));
    const btnX = dlg.querySelector(".btn-icone");
    check("Modale — bouton icône seule avec aria-label", !!btnX && !!btnX.getAttribute("aria-label"), "aria-label", btnX ? btnX.getAttribute("aria-label") : "absent");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    check("Modale — Échap ferme la modale", !document.querySelector(".modal-fond"), "fermée", document.querySelector(".modal-fond") ? "toujours là" : "fermée");
    ferme();

    annonce("annonce de test");
    const live = document.getElementById("sr-live");
    check("aria-live — région role=status présente et remplie",
      !!live && live.getAttribute("aria-live") === "polite" && live.textContent.includes("annonce de test"),
      "role=status polite", live ? live.getAttribute("role") + "/" + live.getAttribute("aria-live") : "absente");

    const inpChamp = h("input", { type: "text" });
    const cChamp = champLibelle("Désignation de test", inpChamp);
    check("Formulaire — label associé au contrôle (for/id)",
      !!cChamp.querySelector("label") && cChamp.querySelector("label").getAttribute("for") === inpChamp.id && !!inpChamp.id,
      "for == id", inpChamp.id);

    // ---------- pièces : limite d'upload et taille ----------
    let msgGros = "";
    try { verifieTaille({ name: "gros.bin", size: (LIMITE_PIECE_MO + 1) * 1048576 }); } catch (e) { msgGros = String(e); }
    check("Pièces — fichier au-delà de la limite rejeté avec message clair (GRIST_MAX_UPLOAD_ATTACHMENT_MB)",
      msgGros.includes("GRIST_MAX_UPLOAD_ATTACHMENT_MB") && msgGros.includes("gros.bin"), "message clair", msgGros.slice(0, 90));
    check("Pièces — fichier sous la limite accepté", verifieTaille({ name: "a.txt", size: 1024 }) === true, "true", "");
    check("Pièces — fmtTaille (o, Ko, Mo)",
      fmtTaille(512) === "512 o" && fmtTaille(1536) === "1,5 Ko" && fmtTaille(2 * 1048576) === "2 Mo",
      "512 o / 1,5 Ko / 2 Mo", fmtTaille(512) + " / " + fmtTaille(1536) + " / " + fmtTaille(2 * 1048576));

    // ---------- schéma : voie des trames, acte appelant des documents ----------
    const colsTrames = (await api.get("/tables/Trames/columns")).columns.map((c) => c.id);
    check("Schéma — Trames.Voie existe", colsTrames.includes("Voie"), "colonne Voie", colsTrames.join(","));
    const colsDocs = (await api.get("/tables/Documents/columns")).columns;
    const colActe = colsDocs.find((c) => c.id === "Acte");
    check("Schéma — Documents.Acte existe (référence Actes)",
      !!colActe && String((colActe.fields && colActe.fields.type) || "").startsWith("Reference"), "Reference", colActe ? colActe.fields.type : "absente");
    const tramesSeed = (await api.get("/tables/Trames/records")).records;
    const voiesOk = tramesSeed.every((t) => !t.fields.Voie || t.fields.Voie === "Toutes" || String(t.fields.Voie).indexOf("—") >= 0);
    check("Schéma — Trames.Voie renseignée et conforme (Toutes ou une voie)", voiesOk && tramesSeed.length > 0,
      "Toutes/voie", tramesSeed.length + " trames");

    // ---------- génération : champs libres détectés ----------
    // ---------- espace du mis en cause : suivi privé et zone Pub_ ----------
    const tablesSuivi = ["Affaire_Personnes", "Suivi_Acces", "Suivi_Journal",
      "Pub_Habilitations", "Pub_Evenements", "Pub_Documents", "Pub_Parametres"];
    const tablesDoc = (await api.get("/tables")).tables.map((t) => t.id);
    check("Schéma — tables de suivi et de publication créées",
      tablesSuivi.every((t) => tablesDoc.includes(t)),
      "7 tables", tablesSuivi.filter((t) => tablesDoc.includes(t)).length + "/7");
    const pubParams = await api.get("/tables/Pub_Parametres/records");
    check("Publication — Pub_Parametres amorcée (contact, mention, aide)",
      (pubParams.records || []).length >= 4, ">= 4 lignes", String((pubParams.records || []).length));
    const pubCols = (await api.get("/tables/Pub_Habilitations/columns")).columns.map((c) => c.id);
    check("Publication — Pub_Habilitations sans référence ni formule (valeurs scalaires)",
      ["Cle_habilitation", "Email_compte", "Jeton", "Qualite", "Actif", "Numero_affaire"].every((c) => pubCols.includes(c)),
      "colonnes scalaires", pubCols.join(","));

    const libres = balisesLibres("<p>{{Champ_libre}}</p><p>{Date_libre}</p><p>rien</p>");
    check("Génération — balises libres détectées ({Champ_libre}, {Date_libre})",
      libres.length === 2 && libres.includes("Champ_libre") && libres.includes("Date_libre"), "2 balises", libres.join(","));
  } catch (e) {
    assertions.push({ name: "exception", ok: false, expected: "", got: String(e) });
  }

  // ---------- nettoyage ----------
  // Constat P1 (16/12/2026) : l'API REST de Grist 1.7.22 n'expose AUCUNE
  // route de suppression (ni /records/{id}, ni /data). Le jeu d'essai reste
  // donc dans le document de test ; les assertions étant fondées sur les ids
  // créés à chaque exécution, cela ne les fausse pas. Point ouvert phase 2 :
  // vérifier si la version cible expose les routes DELETE.
  let cleaned = true;
  let echecNettoyage = "";
  const ordre = ["Messages", "Decisions", "Participations", "Actes", "Seances", "Affaires", "Personnes", "Membres", "Sections", "Secretaires"];
  for (const table of ordre) {
    try {
      await api.del("/tables/" + table + "/data");
    } catch (e) {
      cleaned = false;
      echecNettoyage = table + " — " + e;
      break;
    }
  }

  const ok = assertions.every((a) => a.ok);
  return {
    ok,
    assertions,
    cleaned,
    note: cleaned ? "" : "Suppression non exposée par l'API REST de cette version de Grist : le jeu d'essai reste dans le document de test. Échec : " + echecNettoyage,
  };
}

async function findBy(api, table, field, value) {
  const res = await api.get("/tables/" + table + "/records");
  const rec = res.records.find((r) => r.fields && r.fields[field] === value);
  if (!rec) throw new Error("introuvable dans " + table + " : " + field + "=" + value);
  return rec.id;
}

// Deux mois plus tard, quantième, clampé au dernier jour du mois.
function plusMois(d, n) {
  const m = d.getMonth() + n;
  const y = d.getFullYear() + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  const fin = new Date(y, mm + 1, 0).getDate();
  return iso2(new Date(y, mm, Math.min(d.getDate(), fin)));
}
function plusAnnees(d, n) {
  const fin = new Date(d.getFullYear() + n, d.getMonth() + 1, 0).getDate();
  return iso2(new Date(d.getFullYear() + n, d.getMonth(), Math.min(d.getDate(), fin)));
}
function iso2(d) {
  return d.toISOString().slice(0, 10);
}
