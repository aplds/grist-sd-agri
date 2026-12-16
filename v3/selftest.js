// Recette automatisée du modèle v3 (phase 1).
//
// Crée un jeu d'essai complet (section, membres, séance, trois affaires
// dont deux examinées à la même séance, commissions par affaire, actes
// internes d'installation, décisions), vérifie que les formules dérivées
// tiennent leurs promesses — état dérivé des actes, échéances, quorum,
// délai d'appel, effacement — puis tente de nettoyer.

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

    await post("Actes", { Affaire: affaireA, Type: "Saisine", Date: day(-30), Objet: "Saisine (test)" });
    await post("Actes", { Affaire: affaireA, Type: "Convocation", Date: day(-10), Objet: "Convocation commission (test)" });
    await post("Actes", { Affaire: affaireB, Type: "Saisine", Date: day(-60), Objet: "Saisine (test)" });
    await post("Actes", { Affaire: affaireB, Type: "Séance", Date: day(-5), Objet: "Examen au fond (test)", Seance: seance });
    await post("Actes", { Affaire: affaireB, Type: "Décision", Date: day(-5), Objet: "Sanction prononcée (test)" });
    await post("Actes", { Affaire: affaireB, Type: "Notification", Date: day(-3), Objet: "Notification LRAR (test)" });
    // L'affaire C passe à LA MÊME séance que B : plusieurs affaires orales
    // à une seule séance, cas réel (au moins trois affaires en 2027).
    await post("Actes", { Affaire: affaireC, Type: "Saisine", Date: day(-20), Objet: "Saisine (test)" });
    await post("Actes", { Affaire: affaireC, Type: "Séance", Date: day(-5), Objet: "Examen au fond (test)", Seance: seance });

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
    check("Affaire A — état dérivé (saisine, pas de séance)", fa.Etat === "Instruction", "Instruction", fa.Etat);
    check("Affaire A — prochaine échéance (convocation J-10 + 15 j)", iso(fa.Prochaine_echeance) === day(5), day(5), iso(fa.Prochaine_echeance));
    check("Affaire A — nombre d'actes", fa.Nb_actes === 2, 2, fa.Nb_actes);
    check("Affaire A — année dérivée", fa.Annee === new Date().getFullYear(), new Date().getFullYear(), fa.Annee);

    const fb = await getRecord("Affaires", affaireB);
    check("Affaire B — état dérivé (notifiée)", fb.Etat === "Terminée", "Terminée", fb.Etat);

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
  } catch (e) {
    assertions.push({ name: "exception", ok: false, expected: "", got: String(e) });
  }

  // ---------- nettoyage ----------
  // Constat P1 (16/12/2026) : l'API REST de Grist 1.7.22 n'expose AUCUNE
  // route de suppression (ni /records/{id}, ni /data). Le jeu d'essai reste
  // donc dans le document de test ; les assertions étant fondées sur les ids
  // créés à chaque exécution, cela ne les fausse pas. Point ouvert phase 2 :
  // vérifier si instance de test (version cible) expose les routes DELETE.
  let cleaned = true;
  const ordre = ["Decisions", "Participations", "Actes", "Seances", "Affaires", "Personnes", "Membres", "Sections", "Secretaires"];
  for (const table of ordre) {
    try {
      await api.del("/tables/" + table + "/data");
    } catch (e) {
      cleaned = false;
      break;
    }
  }

  const ok = assertions.every((a) => a.ok);
  return {
    ok,
    assertions,
    cleaned,
    note: cleaned ? "" : "Suppression non exposée par l'API REST de cette version de Grist : le jeu d'essai reste dans le document de test.",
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
