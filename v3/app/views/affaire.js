// Fiche affaire v3 : chronologie des actes, prochaine action, documents
// attendus, décisions et pièces — selon le rôle (le président ne voit
// que les documents finalisés).

import { h, badgeEtat, badgeEcheance, fmtDate, modal, alerte, annonce, aujourdhui, champLibelle } from "../ui.js";
import { roleActif } from "../roles.js";
import { icone } from "../icons.js";
import { TYPES_ACTE, TYPES_SEANCE, TYPES_SEANCE_COLLEGE, STATUTS_DOCUMENT, NATURES_PIECE, QUALITES_AFFAIRE, JURIDICTIONS, TYPES_RECOURS, ISSUES_RECOURS, ROLES_PARTICIPATION, AUDIENCES_PUB, AUDIENCES_DEFAUT, STATUTS_DEPOT, estSusceptibleDeRecours } from "../../schema.js";
import { formeParticipation, supprimeParticipation } from "./seance.js";
import { rendDocument, telecharge, nomComplet } from "../generation.js";
import { mailtoDe, boutonEcrire, presidentEffectif } from "../contacts.js";
import { verifieTaille, fmtTaille, LIMITE_PIECE_MO } from "../api.js";
import { construitZip } from "../zip.js";
import { controlesRegularite, controlesEnDefaut, LIBELLE_STATUT_CONTROLE, CLASSE_STATUT_CONTROLE, butoirInstruction } from "../controles.js";
import { ouvreAtelier } from "../atelier.js";
import { carteDelibere } from "./vote.js";
import { suitProcedureR811_40 } from "../procedure.js";
import { marqueVuee } from "../notifs.js";

// Onglet de rubrique de la fiche affaire : le choix survit aux
// rechargements périodiques, comme celui de la fenêtre de conversation.
const CLE_ONGLET_FICHE = "sd-fiche-onglet";

export function renderAffaire(cont, ctx) {
  const { store } = ctx;
  const affaire = store.affaire(ctx.params.id);
  if (!affaire) {
    cont.append(h("p", { class: "vide" }, "Affaire introuvable."));
    return;
  }
  const f = affaire.fields;
  const role = roleActif();

  // La fiche vient d'être ouverte : les messages plus anciens ne sont
  // plus « nouveaux », la pastille de l'affaire retombe (notifs.js).
  marqueVuee(affaire.id);

  cont.append(
    h("a", { class: "btn-retour", href: "#/accueil", "aria-label": "Revenir à la liste des affaires" },
      icone("retour"), "Affaires"));
  cont.append(entete(affaire, ctx));

  // Bandeau d'échéance d'instruction : la date butoir portée par l'acte de
  // désignation (ou le supplément d'instruction qui la prolonge) prime sur
  // le délai légal. Le bandeau n'apparaît que lorsqu'elle approche ou
  // qu'elle est dépassée ; le contrôle « Échéance d'instruction » dit
  // toujours d'où elle vient.
  if (!suitProcedureR811_40(f)) {
    const butoir = butoirInstruction(store, affaire);
    if (butoir && butoir.jours !== null && butoir.jours <= 15) {
      const depassee = butoir.jours < 0;
      cont.append(h("div", {
        class: "bandeau-echeance" + (depassee ? " depassee" : ""), role: "status", id: "bandeau-instruction",
      }, icone("alerte"),
        depassee
          ? "Instruction à clore le " + fmtDate(butoir.butoir) + " : délai dépassé de " + (-butoir.jours) +
            " jour(s). Un supplément d'instruction fixe une nouvelle date butoir."
          : "Instruction à clore le " + fmtDate(butoir.butoir) + " (J–" + butoir.jours + ")."));
    }
  }

  // Onglets de la fiche (maquette validée) : la fiche se lit par rubrique,
  // une seule à la fois, le choix gardé d'un rechargement à l'autre.
  const panneauDeroule = h("div", { class: "fiche-panneau" });
  const panneauJugement = h("div", { class: "fiche-panneau" });
  let panneauDossier = null;
  let nbDossier = 0;

  // Chronologie : carte à part entière (maquette fiche), frise verticale.
  const carteChrono = h("section", { class: "carte", id: "carte-chronologie" },
    h("h3", { class: "titre-bloc" }, "Chronologie des actes"));
  const actes = store.actes(affaire.id);
  if (!actes.length) carteChrono.append(h("p", { class: "vide" }, "Aucun acte enregistré."));
  else carteChrono.append(h("ul", { class: "chrono" }, ...actes.map((a) => rangeeActe(a, ctx, affaire))));
  panneauDeroule.append(carteChrono);

  // Jugement : composer la formation qui examinera l'affaire et la
  // rattacher à une séance, le délibéré (scrutin secret des sanctions,
  // R. 811-38 par renvoi du R. 812-24-1 du code rural), les décisions,
  // les recours, puis la jonction d'affaires.
  panneauJugement.append(carteCommission(affaire, ctx), carteDelibere(affaire, ctx));

  if (role.documents === true) {
    const carteDecisions = h("section", { class: "carte", id: "carte-decisions" },
      h("h3", { class: "titre-bloc" }, "Décisions"));
    // Affaire jointe : elle lit la décision commune de son affaire de tête.
    const jonctionDec = jonctionDeAffaire(store, affaire);
    const teteJonction = jonctionDec && Number(jonctionDec.fields.Affaire_de_tete) !== Number(affaire.id)
      ? affairesDeJonctionV3(store, jonctionDec)[0] : null;
    const decs = teteJonction ? store.decisions(teteJonction.id) : store.decisions(affaire.id);
    if (teteJonction) carteDecisions.append(h("p", { class: "muted petit", style: "margin:0.2rem 0 0.6rem" },
      "Décision commune rendue par l’affaire de tête n° " + (teteJonction.fields.Numero || teteJonction.id) +
      " — cette affaire est jointe. Rien ne s’enregistre ici : la décision se rédige depuis l’affaire de tête."));
    if (role.ecriture && !teteJonction) carteDecisions.append(h("div", { style: "margin-bottom:0.6rem" },
      h("button", {
        class: "btn btn-petit", id: "btn-nouvelle-decision",
        onclick: () => ouvreAtelier(affaire, ctx),
      }, icone("plus"), "Rendre une décision")));
    if (!decs.length) carteDecisions.append(h("p", { class: "vide" }, "Aucune décision rendue."));
    else carteDecisions.append(h("table", { class: "tableau" },
      h("thead", {}, h("tr", {},
        h("th", {}, "N°"), h("th", {}, "Nature"), h("th", {}, "Sanction ou issue"), h("th", {}, "Notifiée le"),
        h("th", {}, "Fin du délai d'appel"), h("th", {}, "Statut"),
        role.ecriture ? h("th", { class: "sr-only", scope: "col" }, "Actions") : null)),
      h("tbody", {}, ...decs.map((d) => h("tr", {},
        h("td", { class: "mono" }, d.fields.Numero_acte || "—"),
        h("td", {}, d.fields.Nature || "—"),
        h("td", {}, d.fields.Sanction ? store.libelleCatalogue(d.fields.Sanction) : (d.fields.Autre_issue || "—")),
        h("td", {}, fmtDate(d.fields.Date_notification)),
        h("td", {}, fmtDate(d.fields.Fin_delai_appel)),
        h("td", {}, badgeStatutDecision(d, store)),
        (role.ecriture && !teteJonction) ? h("td", {},
          h("button", {
            class: "btn btn-secondaire btn-petit btn-icone", title: "Ouvrir l'atelier de décision",
            "aria-label": "Ouvrir l'atelier pour cette décision",
            onclick: () => ouvreAtelier(affaire, ctx, d),
          }, icone("crayon"))) : null)))));
    // Carte 175 : sens de la décision affiché dans l'espace public de
    // suivi — calculé depuis la décision définitive, surchargeable à la
    // main par le secrétariat (colonne Sens_decision de l'affaire).
    const sensAuto = sensDecisionAuto(store, affaire);
    const sensCourant = sensDecision(store, affaire);
    if (role.ecriture && !teteJonction) {
      const inpSens = h("input", {
        type: "text", id: "champ-sens-decision",
        value: String(affaire.fields.Sens_decision || ""),
        placeholder: sensAuto || "Ex. Sanction : blâme",
        style: STYLE_CHAMP_NOTIF,
      });
      carteDecisions.append(h("div", { style: "margin-top:0.6rem" },
        champLibelle("Sens de la décision (espace de suivi public)", inpSens),
        h("p", { class: "muted petit" }, sensAuto
          ? "Calculé automatiquement : « " + sensAuto + " ». Laissez le champ vide pour garder le calcul, saisissez un texte pour le remplacer."
          : "Aucune décision rendue : saisissez le sens à la main, ou laissez vide tant que la décision n'est pas rendue."),
        h("button", {
          class: "btn btn-petit", id: "btn-sens-decision",
          onclick: async () => {
            await ctx.api.update("Affaires", affaire.id, { Sens_decision: inpSens.value.trim() });
            await ctx.recharge();
          },
        }, "Enregistrer le sens")));
    } else if (sensCourant) {
      carteDecisions.append(h("p", { class: "muted petit", style: "margin-top:0.6rem" },
        "Sens de la décision (espace public) : ", h("strong", {}, sensCourant)));
    }
    panneauJugement.append(carteDecisions, carteRecours(affaire, ctx));
  }

  // Jonction : plusieurs affaires jugées par une même décision, l'affaire
  // de tête portant la décision commune. Réversible à tout moment.
  panneauJugement.append(carteJonction(affaire, ctx));

  // Dossier : l'explorateur unique (pièces, documents générés), recherche,
  // dossiers repliables et export .zip (sauvegarde hors Grist), puis les
  // dépôts en ligne : les pièces déposées depuis l'espace public arrivent
  // en quarantaine (table Depots), le secrétariat seul décide de la
  // communication au dossier.
  if (role.documents) {
    panneauDossier = h("div", { class: "fiche-panneau" });
    const pieces = role.documents === true ? store.pieces(affaire.id) : [];
    const docs = store.documents(affaire.id).filter((d) =>
      role.documents === "finalises" ? d.fields.Statut === "Signé" : true);
    nbDossier = pieces.length + docs.length;
    panneauDossier.append(dossierAffaire(affaire, ctx, role, pieces, docs));
    if (role.ecriture) panneauDossier.append(carteDepots(affaire, ctx));
  }

  // Régularité : les contrôles indicatifs de la procédure (composition,
  // instruction et son échéance, convocation, décision, recours, visas).
  const panneauRegularite = h("div", { class: "fiche-panneau" }, carteRegularite(affaire, ctx));
  const defautsReg = controlesEnDefaut(controlesRegularite(store, affaire));

  // Communication : le suivi en ligne des personnes concernées (mis en
  // cause, victimes) : habilitation privée et double écriture vers la
  // zone publique (tables Pub_), accès par lien personnel sans compte
  // (LinkKey). Réservé au secrétariat : toute validation ou tout retrait
  // passe par le widget, jamais par une édition directe. Puis les
  // contacts : qui joindre sur cette affaire, et d'un clic (liens
  // mailto, le dossier rappelé en objet).
  const panneauCommunication = h("div", { class: "fiche-panneau" });
  if (role.ecriture) panneauCommunication.append(carteSuivi(affaire, ctx));
  const carteContactsAffaire = carteContacts(affaire, ctx);
  if (carteContactsAffaire) panneauCommunication.append(carteContactsAffaire);

  // Seules les rubriques qui ont du contenu paraissent ; Dossier porte
  // le nombre de ses éléments, Régularité le nombre de points à revoir.
  const rubriques = [
    ["deroule", "Déroulé", panneauDeroule, null],
    ["jugement", "Jugement", panneauJugement, null],
  ];
  if (panneauDossier) rubriques.push(["dossier", "Dossier", panneauDossier,
    nbDossier ? h("span", { class: "badge badge-neutre" }, String(nbDossier)) : null]);
  rubriques.push(["regularite", "Régularité", panneauRegularite,
    defautsReg ? h("span", { class: "badge badge-orange" }, String(defautsReg)) : null]);
  if (panneauCommunication.childElementCount) rubriques.push(
    ["communication", "Communication", panneauCommunication, null]);

  // La navigation d'onglets reprend le geste de la fenêtre de conversation
  // (fenetre.js) : l'onglet actif souligné, le choix gardé en mémoire.
  const panneaux = new Map(rubriques.map((r) => [r[0], r[2]]));
  let actif = localStorage.getItem(CLE_ONGLET_FICHE);
  if (!panneaux.has(actif)) actif = "deroule";
  const boutons = new Map();
  const affiche = (id) => {
    localStorage.setItem(CLE_ONGLET_FICHE, id);
    for (const [pid, p] of panneaux) p.hidden = pid !== id;
    for (const [bid, b] of boutons) {
      b.classList.toggle("actif", bid === id);
      b.setAttribute("aria-selected", bid === id ? "true" : "false");
    }
  };
  for (const [id, libelle, panneau, badge] of rubriques) {
    panneau.hidden = id !== actif;
    boutons.set(id, h("button", {
      class: "fiche-onglet" + (id === actif ? " actif" : ""), role: "tab", type: "button",
      "aria-selected": id === actif ? "true" : "false",
      onclick: () => affiche(id),
    }, libelle, badge));
  }
  cont.append(h("nav", { class: "fiche-onglets", role: "tablist", "aria-label": "Rubriques de la fiche" },
    ...boutons.values()));
  // Les actions de la fiche vivent dans l'en-tête (maquette validée) :
  // visibles dès l'ouverture, plus de rangée de boutons en bas de page.
  const principal = h("div", { class: "fiche-principal" }, ...panneaux.values());

  // La conversation du dossier vit dans la fenêtre flottante, commune à
  // toutes les vues (fenetre.js, mise à jour par rend() de app.js) : la
  // fiche occupe toute la largeur.
  cont.append(principal);
  // Resynchronisation silencieuse des suivis actifs : la copie publique
  // suit la vie du dossier (actes, documents, pièces) sans geste à réclamer.
  if (role.ecriture) resynchroniseSuivisActifs(affaire, ctx).catch(() => {});
}


// Partie des Textes applicables correspondant à la voie de la affaire.
function partieTextes(f) {
  const v = String(f.Voie_procedure || "");
  if (v.startsWith("Usagers")) return "usagers";
  if (v.startsWith("Enseignants")) return "ec";
  return "";
}

// Contacts de l'affaire : présidence effective de la section (le
// vice-président quand le président est empêché), commission de
// l'affaire (ses participations), rapporteurs, secrétariat, et les
// personnes liées qui ont une adresse. Les boutons ne paraissent que
// si l'adresse existe ; les gens sans adresse sont nommés, c'est leur
// fiche qu'il faut compléter.
function carteContacts(affaire, ctx) {
  const { store } = ctx;
  const f = affaire.fields;
  const section = store.parId("Sections", f.Section);
  if (!section) return null;
  const sujet = "Dossier " + (f.Numero || "sans numéro") + " — " + store.nomPersonne(f.Poursuivi);
  const signataire = presidentEffectif(store, section);
  const participations = store.table("Participations").filter((p) => p.fields.Affaire === affaire.id);
  const gensDe = (p) => {
    const m = store.parId("Membres", p.fields.Membre);
    return m ? { nom: nomComplet(m.fields), email: m.fields.Email, role: p.fields.Role || "" } : null;
  };
  const commission = participations.map(gensDe).filter(Boolean);
  const rapporteurs = commission.filter((g) => g.role === "Rapporteur" || g.role === "Rapporteur adjoint");
  const boutons = [
    signataire.membre
      ? boutonEcrire("Écrire au " + signataire.role.toLowerCase() + " de la section",
          [{ nom: nomComplet(signataire.membre.fields), email: signataire.membre.fields.Email }], sujet)
      : null,
    boutonEcrire("Écrire à la commission", commission, sujet),
    boutonEcrire("Écrire aux rapporteurs", rapporteurs, sujet),
    boutonEcrire("Écrire au secrétariat",
      section.fields.Email ? [{ nom: "Secrétariat de la section", email: section.fields.Email }] : [], sujet),
  ].filter(Boolean);
  // Personnes liées à l'affaire : chacune s'écrit depuis son nom.
  const rattachees = store.table("Affaire_Personnes").filter((l) => l.fields.Affaire === affaire.id);
  const gensPers = rattachees
    .map((l) => {
      const p = store.personne(l.fields.Personne);
      return p
        ? { nom: nomComplet(p.fields) + (l.fields.Qualite ? " (" + l.fields.Qualite.toLowerCase() + ")" : ""), email: p.fields.Email }
        : null;
    })
    .filter(Boolean);
  const sansAdresse = gensPers.filter((g) => !String(g.email || "").trim()).map((g) => g.nom);
  const liens = gensPers.filter((g) => String(g.email || "").trim())
    .map((g) => h("a", { href: mailtoDe([g.email], sujet) }, g.nom));
  return h("section", { class: "carte", id: "carte-contacts" },
    h("h3", { class: "titre-bloc" }, "Contacts"),
    boutons.length
      ? h("div", { style: "display:flex;flex-wrap:wrap;gap:0.4rem" }, ...boutons)
      : h("p", { class: "muted petit" },
          "Aucune adresse à joindre : le courriel se renseigne dans les fiches (membres, personnes, section)."),
    liens.length
      ? h("p", { class: "muted petit" },
          ...liens.flatMap((l, i) => (i ? [", ", l] : [l])), " — personnes de l'affaire.")
      : null,
    sansAdresse.length
      ? h("p", { class: "muted petit" }, "Adresses manquantes : " + sansAdresse.join(", ") + ".")
      : null,
    h("p", { class: "muted petit" },
      "Ces liens ouvrent votre logiciel de messagerie, le dossier déjà rappelé en objet."));
}

function entete(affaire, ctx) {
  const f = affaire.fields;
  const role = roleActif();
  return h("section", { class: "carte carte-entete" },
    h("div", { class: "entete-ligne" },
      h("h1", {}, f.Numero || "Affaire"),
      badgeEtat(f.Etat),
      f.Voie_procedure ? h("span", { class: "badge badge-neutre" }, f.Voie_procedure) : null,
      badgeEcheance(f.Prochaine_echeance),
      h("a", {
        class: "btn btn-petit btn-secondaire",
        href: "#/textes/" + partieTextes(f),
        title: "Ouvrir les textes applicables à la voie de procédure",
        style: "text-decoration:none",
      }, icone("textes"), "Textes applicables")),
    h("p", { style: "margin-top:0.5rem" },
      "Poursuivi : ", h("strong", {}, ctx.store.nomPersonne(f.Poursuivi)),
      f.Categorie_faits ? h("span", {}, " · motif : " + ctx.store.libelleCatalogue(f.Categorie_faits)) : null),
    f.Resume_faits ? h("p", { class: "muted petit", style: "margin-top:0.3rem" }, f.Resume_faits) : null,
    h("hr", { class: "separateur" }),
    h("p", {},
      h("span", { class: "muted" }, "Prochaine action : "),
      h("strong", {}, f.Prochaine_action && f.Prochaine_action !== "—" ? f.Prochaine_action : "voie parcourue — affaire à clôturer")),
    actionsEntete(affaire, ctx));
}

// Actions de la fiche dans l'en-tête (maquette validée) : le secrétariat
// agit dès l'ouverture, sans chercher les boutons en bas de page.
function actionsEntete(affaire, ctx) {
  if (!roleActif().ecriture) return null;
  const boutons = [
    h("button", { class: "btn", id: "btn-nouvel-acte", onclick: () => formeActe(affaire, ctx) }, icone("doc"), "Enregistrer un acte"),
    h("button", { class: "btn btn-secondaire", id: "btn-nouveau-document", onclick: () => ctx.navigue("#/document/" + affaire.id) }, icone("doc"), "Générer un document"),
    h("button", { class: "btn btn-secondaire", id: "btn-nouvelle-piece", onclick: () => formePiece(affaire, ctx) }, icone("plus"), "Ajouter une pièce"),
    // Carte 153 : composer la commission dès l'ouverture de la fiche,
    // sans chercher la carte Commission en bas de page.
    h("button", {
      class: "btn btn-secondaire", id: "btn-composer-commission",
      title: "Désigner les membres de la formation qui examinera l'affaire",
      onclick: () => composeCommissionDepuisEntete(affaire, ctx),
    }, icone("plus"), "Composer la commission"),
  ];
  // Carte 122 : l'affaire simplifiée (R. 811-40) peut retomber dans la
  // voie ordinaire à la main (refus, rejet ou silence sur l'homologation).
  if (suitProcedureR811_40(affaire.fields)) boutons.push(
    h("button", {
      class: "btn btn-secondaire", id: "btn-bascule-ordinaire",
      title: "R. 811-40 : refus, rejet ou silence sur l'homologation",
      onclick: () => confirmeBasculeOrdinaire(affaire, ctx),
    }, icone("retour"), "Basculer vers la voie ordinaire"));
  return h("div", { class: "entete-actions" }, ...boutons);
}

// Carte 153 : depuis l'en-tête de la fiche (le pipeline de l'affaire et
// sa prochaine action), composer directement la commission — composition
// prévue tant qu'aucune séance n'est programmée, composition effective de
// la dernière séance d'examen sinon. Même geste que la carte Commission,
// réservé au rôle d'écriture (actionsEntete rend null sinon).
function composeCommissionDepuisEntete(affaire, ctx) {
  const seances = seancesExamen(affaire, ctx.store);
  if (seances.length) formeParticipation(seances[seances.length - 1], affaire.id, ctx);
  else formeCompositionPrevue(affaire, ctx);
}

// Bascule manuelle R. 811-40 : l'affaire quitte la procédure simplifiée
// et reprend son cours dans la voie ordinaire, dans le même dossier.
function confirmeBasculeOrdinaire(affaire, ctx) {
  modal("Basculer vers la voie ordinaire", h("div", {},
    h("p", { style: "margin-top:0" },
      "L'affaire quitte la procédure simplifiée (R. 811-40) et reprend son cours dans la voie ordinaire, dans le même dossier. Les actes déjà enregistrés sont conservés."),
    h("p", { class: "muted petit" },
      "Cas visé : refus, rejet ou silence sur l'homologation de la proposition de sanction.")), [{
    libelle: "Basculer l'affaire",
    fait: async () => {
      // Voie_procedure est une colonne formule : le document la recalcule
      // depuis Section et Procedure, on n'écrit que la procédure.
      await ctx.api.update("Affaires", affaire.id, { Procedure: "Ordinaire" });
      // L'acte daté porte la retombée : sans lui, l'état resterait figé sur
      // la dernière étape de la voie simplifiée (lecture chronologique).
      await ctx.api.create("Actes", {
        Affaire: affaire.id,
        Type: "Retombée en voie ordinaire",
        Date: aujourdhui(),
        Objet: "Refus, rejet ou silence sur l'homologation : retombée en voie ordinaire (R. 811-40).",
      });
      await ctx.recharge();
      annonce("Affaire basculée dans la voie ordinaire.");
    },
  }]);
}

function rangeeActe(a, ctx, affaire) {
  const f = a.fields;
  const role = roleActif();
  const li = h("li", {},
    h("div", { class: "chrono-date mono" }, fmtDate(f.Date)),
    h("div", {}, h("strong", {}, f.Type || "—"), f.Objet ? " — " + f.Objet : ""));
  if (role.documents === true && f.Documents_attendus) {
    li.append(h("div", { class: "chrono-docs" }, "Écrits : " + f.Documents_attendus));
  }
  // La chronologie se corrige à la main : une erreur de date, de type ou
  // d'objet se répare sur place, un acte enregistré par erreur se retire.
  if (role.ecriture) {
    li.append(h("div", { style: "display:flex;gap:6px;margin-top:0.35rem" },
      h("button", {
        class: "btn btn-petit btn-secondaire btn-icone", type: "button",
        title: "Corriger l'acte",
        "aria-label": "Corriger l'acte " + (f.Type || "") + " du " + fmtDate(f.Date),
        onclick: () => formeActe(affaire, ctx, a),
      }, icone("crayon")),
      " ",
      h("button", {
        class: "btn btn-petit btn-secondaire btn-icone", type: "button",
        title: "Retirer l'acte de la chronologie",
        "aria-label": "Retirer l'acte " + (f.Type || "") + " du " + fmtDate(f.Date),
        onclick: () => supprimeActe(affaire, ctx, a),
      }, icone("corbeille"))));
  }
  return li;
}

// ---- Génération documentaire (P4) ----

function telechargeDocument(doc, affaire, ctx) {
  const store = ctx.store;
  let html = doc.fields.Contenu;
  if (!html) {
    const r = rendDocument(store, affaire.id, doc.fields.Trame, {});
    if (!r) { alerte(document.body, "Document sans contenu figé et sans trame."); return; }
    html = r.html;
  }
  const nomTrame = store.champ("Trames", doc.fields.Trame, "Nom") || "document";
  telecharge((affaire.fields.Numero || "document") + " — " + nomTrame, html);
}

// ---- Pièces jointes (P5) ----

// Nom, taille et lien de téléchargement d'une pièce (un fichier par cellule
// en pratique ; la colonne Attachments peut en porter plusieurs). Le nom et
// la taille viennent des métadonnées du document (table des pièces jointes).
function liensFichier(p, ctx) {
  const ids = ctx.store.idsFichier(p);
  if (!ids.length) return [h("span", { class: "muted petit" }, "—")];
  return ids.map((id) => {
    const nom = ctx.store.nomFichier(id);
    const taille = ctx.store.tailleFichier(id);
    return h("span", { style: "margin-right:8px;white-space:nowrap" },
      nom ? h("span", { class: "nom-fichier" }, nom) : null,
      (taille !== null && taille !== undefined) ? h("span", { class: "taille-fichier" }, "(" + fmtTaille(taille) + ")") : null,
      boutonApercuFichier(ctx, id, nom || "le fichier de la pièce"),
      h("a", {
        class: "btn btn-petit btn-secondaire btn-icone",
        href: ctx.api.urlFichier(id), target: "_blank", rel: "noopener",
        style: "text-decoration:none",
        title: "Télécharger " + (nom || "le fichier de la pièce"),
        "aria-label": "Télécharger " + (nom || "le fichier de la pièce"),
      }, icone("telecharger")));
  });
}


// Nature d'un fichier par ses premiers octets (signature binaire) : PDF
// ou image, seuls formats prévisualisables sans lecteur dédié. Le même
// test que la vue publique (public/app.js).
function natureOctets(o) {
  if (o && o.length > 4 && o[0] === 0x25 && o[1] === 0x50 && o[2] === 0x44 && o[3] === 0x46) return "application/pdf";
  if (o && o.length > 8 && o[0] === 0x89 && o[1] === 0x50 && o[2] === 0x4e && o[3] === 0x47) return "image/png";
  if (o && o.length > 3 && o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff) return "image/jpeg";
  return null;
}

// Aperçu d'un fichier du document (modale, motif de la vue publique) :
// le fichier est téléchargé avec le jeton courant puis transformé en
// objet URL locale — les PDF s'affichent dans une iframe blob, les
// images en <img>, les autres formats renvoient au téléchargement.
function ouvreApercuFichier(ctx, idPiece, nom) {
  const cadre = h("div", { class: "apercu-cadre" },
    h("p", { class: "muted apercu-attente" }, "Chargement de l'aperçu…"));
  modal("Aperçu — " + (nom || "pièce"), h("div", {},
    cadre,
    h("div", { class: "apercu-actions" },
      h("a", {
        class: "btn btn-secondaire btn-petit", style: "text-decoration:none",
        href: ctx.api.urlFichier(idPiece), target: "_blank", rel: "noopener",
      }, icone("telecharger"), "Télécharger"))), [], { large: true });
  (async () => {
    try {
      const rep = await fetch(ctx.api.urlFichier(idPiece));
      if (!rep.ok) throw new Error("HTTP " + rep.status);
      const octets = new Uint8Array(await rep.arrayBuffer());
      const nature = natureOctets(octets);
      if (!nature) {
        cadre.replaceChildren(h("p", { class: "apercu-notice" },
          "Ce format ne peut pas être prévisualisé ici : téléchargez le fichier pour l'ouvrir."));
        return;
      }
      const obj = URL.createObjectURL(new Blob([octets], { type: nature }));
      if (nature === "application/pdf") {
        cadre.replaceChildren(h("iframe", {
          class: "apercu-pdf",
          title: "Aperçu de " + (nom || "la pièce"),
          src: obj,
        }));
      } else {
        cadre.replaceChildren(h("img", {
          alt: "Aperçu de " + (nom || "la pièce"),
          src: obj,
        }));
      }
    } catch (e) {
      cadre.replaceChildren(h("p", { class: "apercu-notice" },
        "L'aperçu n'a pas pu être chargé (" + String(e) + "). Téléchargez le fichier ou réessayez."));
    }
  })();
}

function boutonApercuFichier(ctx, idPiece, nom) {
  return h("button", {
    class: "btn btn-petit btn-secondaire btn-icone",
    title: "Aperçu de " + (nom || "la pièce"),
    "aria-label": "Aperçu de " + (nom || "la pièce"),
    onclick: () => ouvreApercuFichier(ctx, idPiece, nom),
  }, icone("oeil"));
}

// Arborescence des pièces : chaque pièce porte un chemin de dossier libre
// (« Dirigeant/Rapports ») ; les niveaux s'imbriquent et les pièces sans
// chemin restent à la racine, dans l'ordre du bordereau.
function arbrePieces(pieces) {
  const racine = { nom: "", enfants: new Map(), pieces: [] };
  for (const p of pieces) {
    const chemin = String(p.fields.Dossier || "").trim();
    if (!chemin) { racine.pieces.push(p); continue; }
    let noeud = racine;
    for (const part of chemin.split("/").map((s) => s.trim()).filter(Boolean)) {
      if (!noeud.enfants.has(part)) noeud.enfants.set(part, { nom: part, enfants: new Map(), pieces: [] });
      noeud = noeud.enfants.get(part);
    }
    noeud.pieces.push(p);
  }
  return racine;
}

function rangeePiece(p, profondeur, affaire, ctx, role) {
  return h("div", { class: "piece-rangee", style: "padding-left:" + (14 + profondeur * 18) + "px" },
    h("span", { class: "mono petit muted" }, String(p.fields.Numero_bordereau || "—")),
    h("span", { class: "piece-nom" }, p.fields.Designation || "—"),
    h("span", { class: "muted petit" },
      [p.fields.Nature, p.fields.Date_piece ? fmtDate(p.fields.Date_piece) : null].filter(Boolean).join(" · ") || "—"),
    h("span", { class: "piece-actions" },
      boutonAudience(p, "Pieces", ctx, role),
      ...liensFichier(p, ctx),
      boutonCorbeillePiece(p, ctx, role)));
}

// ---- Explorateur du dossier : pièces et actes, export .zip ----

// Onglet actif et dossiers repliés : mémorisés d'une fois sur l'autre.
// Par défaut tout est déplié ; seuls les dossiers refermés se retiennent.
const CLE_ONGLET_DOSSIER = "sd-dossier-onglet";
const CLE_FERMES_DOSSIER = "sd-dossier-fermes";

function litFerme() {
  try { return new Set(JSON.parse(localStorage.getItem(CLE_FERMES_DOSSIER) || "[]")); }
  catch { return new Set(); }
}

function sauveFerme(fermes) {
  try { localStorage.setItem(CLE_FERMES_DOSSIER, JSON.stringify([...fermes])); } catch {}
}

// Recherche : une pièce répond si sa désignation, sa nature, son dossier,
// son numéro de bordereau ou le nom de son fichier contient le terme.
function pieceCorrespond(p, q, ctx) {
  const champs = [
    p.fields.Designation, p.fields.Nature, p.fields.Dossier, p.fields.Numero_bordereau,
    ...ctx.store.idsFichier(p).map((id) => ctx.store.nomFichier(id)),
  ].filter(Boolean).map(String);
  return champs.some((c) => c.toLowerCase().includes(q));
}

function docCorrespond(d, q, ctx) {
  const champs = [
    nomDoc(d, ctx.store), d.fields.Statut, cheminDocument(d, ctx),
    d.fields.Acte ? ctx.store.champ("Actes", d.fields.Acte, "Type") : null,
    d.fields.Date ? fmtDate(d.fields.Date) : null,
  ].filter(Boolean);
  return champs.some((c) => String(c).toLowerCase().includes(q));
}

// Carte dossier : en-tête (compteurs, recherche, export, ajout), onglets
// Pièces / Actes, arborescence repliable. Le président ne voit que les
// documents finalisés, sans onglets.
function dossierAffaire(affaire, ctx, role, pieces, docs) {
  const avecOnglets = role.documents === true;
  const deposable = role.ecriture && avecOnglets;
  const carte = h("div", { class: "dossier-carte", id: "zone-depot-pieces" });
  const etat = {
    onglet: avecOnglets
      ? (localStorage.getItem(CLE_ONGLET_DOSSIER) === "documents" ? "documents" : "pieces")
      : "documents",
    recherche: "",
    fermes: litFerme(),
    toutOuvert: false,
    rend: null,
  };
  const inpRecherche = h("input", {
    type: "search", class: "dossier-recherche", id: "dossier-recherche",
    placeholder: "Rechercher…", "aria-label": "Rechercher dans le dossier",
    oninput: (e) => { etat.recherche = e.target.value.trim().toLowerCase(); etat.rend(); },
  });
  const btnExport = h("button", {
    class: "btn btn-petit btn-secondaire", id: "btn-export-zip",
    title: "Télécharger tout le dossier (pièces, actes, bordereau) dans une archive .zip",
    onclick: () => exporteZip(affaire, ctx, pieces, docs, btnExport),
  }, icone("zip"), "Exporter (.zip)");
  const btnAjout = role.ecriture && avecOnglets
    ? h("button", { class: "btn btn-petit", onclick: () => formePiece(affaire, ctx) }, icone("plus"), "Ajouter une pièce")
    : null;
  const compteurs = (avecOnglets
    ? pieces.length + " pièce" + (pieces.length > 1 ? "s" : "") + " · "
    : "") + docs.length + " act" + (docs.length > 1 ? "es" : "e");
  const corps = h("div", { class: "dossier-corps", id: "dossier-corps", role: "tabpanel" });

  const ongletPieces = h("button", {
    class: "dossier-onglet", role: "tab", id: "onglet-dossier-pieces",
    "aria-selected": String(etat.onglet === "pieces"), "aria-controls": "dossier-corps",
    onclick: () => choisitOnglet("pieces"),
  }, "Pièces", h("span", { class: "dossier-nb" }, String(pieces.length)));
  const ongletDocs = h("button", {
    class: "dossier-onglet", role: "tab", id: "onglet-dossier-documents",
    "aria-selected": String(etat.onglet === "documents"), "aria-controls": "dossier-corps",
    onclick: () => choisitOnglet("documents"),
  }, "Actes", h("span", { class: "dossier-nb" }, String(docs.length)));

  function choisitOnglet(onglet) {
    if (etat.onglet === onglet) return;
    etat.onglet = onglet;
    try { localStorage.setItem(CLE_ONGLET_DOSSIER, onglet); } catch {}
    majOnglets();
    etat.rend();
  }
  function majOnglets() {
    ongletPieces.classList.toggle("actif", etat.onglet === "pieces");
    ongletPieces.setAttribute("aria-selected", String(etat.onglet === "pieces"));
    ongletDocs.classList.toggle("actif", etat.onglet === "documents");
    ongletDocs.setAttribute("aria-selected", String(etat.onglet === "documents"));
  }

  etat.rend = () => {
    const q = etat.recherche;
    etat.toutOuvert = !!q;
    let enfants;
    if (avecOnglets && etat.onglet === "pieces") {
      const vues = q ? pieces.filter((p) => pieceCorrespond(p, q, ctx)) : pieces;
      enfants = [
        h("div", { class: "dossier-arbre" },
          ...arbrePlie(arbrePieces(vues), 0, "", etat, "pièce",
            (p, prof) => rangeePiece(p, prof, affaire, ctx, role))),
        vues.length ? null : h("p", { class: "vide" },
          q ? "Aucune pièce ne correspond à la recherche." : "Dossier vide."),
        deposable ? h("p", { class: "zone-depot-hint" },
          "Déposez un fichier ici pour l'ajouter au dossier — ou « Ajouter une pièce ». Limite : " +
          LIMITE_PIECE_MO + " Mo par fichier.") : null,
      ];
    } else {
      const vues = q ? docs.filter((d) => docCorrespond(d, q, ctx)) : docs;
      enfants = [
        h("div", { class: "dossier-arbre" },
          ...arbrePlie(arbreDocuments(vues, ctx), 0, "", etat, "acte",
            (d, prof) => rangeeDocument(d, prof, affaire, ctx, role))),
        vues.length ? null : h("p", { class: "vide" },
          q ? "Aucun acte ne correspond à la recherche." : "Aucun acte enregistré."),
      ];
    }
    corps.replaceChildren(...enfants.filter(Boolean));
  };

  majOnglets();
  etat.rend();
  carte.append(...[
    h("div", { class: "dossier-entete" },
      h("div", {},
        h("h3", { class: "titre-bloc" }, "Dossier de l'affaire"),
        h("p", { class: "dossier-compteurs" }, compteurs)),
      h("div", { class: "dossier-outils" }, inpRecherche, btnExport, btnAjout)),
    avecOnglets
      ? h("div", { class: "dossier-onglets", role: "tablist", "aria-label": "Sections du dossier" }, ongletPieces, ongletDocs)
      : null,
    corps,
  ].filter(Boolean));

  if (deposable) {
    // Zone de dépôt : le glisser-déposer d'un fichier sur le dossier ouvre le
    // formulaire de pièce pré-rempli (le bouton reste la voie clavier).
    carte.addEventListener("dragover", (e) => { e.preventDefault(); carte.classList.add("survol"); });
    carte.addEventListener("dragleave", () => carte.classList.remove("survol"));
    carte.addEventListener("drop", (e) => {
      e.preventDefault();
      carte.classList.remove("survol");
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) formePiece(affaire, ctx, f);
    });
  }
  return carte;
}

// Arborescence repliable : chaque dossier est un bouton (chevron, nom,
// effectif) ; refermé d'une fois sur l'autre, tout est déplié par défaut.
// Pendant une recherche, tout se déplie pour montrer les résultats.
function arbrePlie(noeud, profondeur, chemin, etat, unite, rangee) {
  const cont = [];
  for (const enfant of [...noeud.enfants.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr"))) {
    const cheminEnfant = chemin ? chemin + "/" + enfant.nom : enfant.nom;
    const ouvert = etat.toutOuvert || !etat.fermes.has(cheminEnfant);
    const nb = nbPiecesArbre(enfant);
    cont.push(h("button", {
      class: "dossier-titre",
      style: "padding-left:" + (10 + profondeur * 18) + "px",
      "aria-expanded": String(ouvert),
      onclick: () => {
        if (etat.fermes.has(cheminEnfant)) etat.fermes.delete(cheminEnfant);
        else etat.fermes.add(cheminEnfant);
        sauveFerme(etat.fermes);
        etat.rend();
      },
    },
      h("span", { class: "chevron-pli" + (ouvert ? " ouvert" : "") }, icone("chevron", 12)),
      icone("dossier"),
      enfant.nom,
      h("span", { class: "dossier-nb" }, nb + " " + unite + (nb > 1 ? "s" : ""))));
    if (ouvert) cont.push(...arbrePlie(enfant, profondeur + 1, cheminEnfant, etat, unite, rangee));
  }
  for (const p of noeud.pieces) cont.push(rangee(p, profondeur));
  return cont;
}

// Structure par défaut des actes du dossier : les décisions de la section
// d'un côté, les courriers émis de l'autre (structure par défaut, 21/12/2026).
function cheminDocument(d, ctx) {
  const type = d.fields.Acte ? ctx.store.champ("Actes", d.fields.Acte, "Type") : "";
  return (type && type.toLowerCase().includes("décision")) ? "Décisions de la section" : "Courriers émis";
}

function arbreDocuments(docs, ctx) {
  const racine = { nom: "", enfants: new Map(), pieces: [] };
  for (const d of docs) {
    let noeud = racine;
    for (const part of cheminDocument(d, ctx).split("/")) {
      if (!noeud.enfants.has(part)) noeud.enfants.set(part, { nom: part, enfants: new Map(), pieces: [] });
      noeud = noeud.enfants.get(part);
    }
    noeud.pieces.push(d);
  }
  return racine;
}

function nbPiecesArbre(noeud) {
  let n = noeud.pieces.length;
  for (const e of noeud.enfants.values()) n += nbPiecesArbre(e);
  return n;
}

// Export .zip du dossier : pièces, actes et bordereau récapitulatif.
// C'est la sauvegarde complète d'une affaire, autonome et hors Grist.
async function exporteZip(affaire, ctx, pieces, docs, bouton) {
  bouton.disabled = true;
  try {
    const entrees = [];
    for (const p of pieces) {
      const chemin = String(p.fields.Dossier || "").trim()
        .split("/").map((s) => s.trim()).filter(Boolean);
      for (const id of ctx.store.idsFichier(p)) {
        const rep = await fetch(ctx.api.urlFichier(id));
        if (!rep.ok) throw new Error("le fichier " + (ctx.store.nomFichier(id) || id) + " est inaccessible");
        const octets = new Uint8Array(await rep.arrayBuffer());
        const nomF = (ctx.store.nomFichier(id) || "piece-" + id).replace(/[\/]/g, "-");
        entrees.push({ nom: ["Pièces", ...chemin, nomF].join("/"), bytes: octets });
      }
    }
    for (const d of docs) {
      let html = d.fields.Contenu;
      if (!html) {
        const r = rendDocument(ctx.store, affaire.id, d.fields.Trame, {});
        if (r) html = r.html;
      }
      if (!html) continue;
      entrees.push({
        nom: "Actes/" + nomDoc(d, ctx.store).replace(/[\/]/g, "-") + ".html",
        bytes: html,
      });
    }
    entrees.push({ nom: "Bordereau.csv", bytes: "﻿" + bordereauCsv(affaire, ctx, pieces, docs) });
    const blob = construitZip(entrees);
    const url = URL.createObjectURL(blob);
    const a = h("a", { href: url, download: (affaire.fields.Numero || "affaire") + " - dossier.zip" });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (e) {
    alerte(document.body, "Export du dossier impossible : " + String(e.message || e));
  } finally {
    bouton.disabled = false;
  }
}

// Bordereau récapitulatif du zip : une ligne par pièce et par document
// (séparateur point-virgule, UTF-8 avec BOM pour les tableurs).
function bordereauCsv(affaire, ctx, pieces, docs) {
  const esc = (v) => {
    const s = String(v ?? "");
    return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lignes = [
    ["Affaire", affaire.fields.Numero || "", affaire.fields.Objet || ""],
    [],
    ["Type", "Numéro", "Désignation", "Nature", "Date", "Dossier", "Statut", "Fichier"],
  ];
  for (const p of pieces) lignes.push([
    "Pièce", p.fields.Numero_bordereau || "", p.fields.Designation || "",
    p.fields.Nature || "", p.fields.Date_piece ? fmtDate(p.fields.Date_piece) : "",
    p.fields.Dossier || "", "",
    ctx.store.idsFichier(p).map((id) => ctx.store.nomFichier(id) || "").join(", "),
  ]);
  for (const d of docs) lignes.push([
    "Acte", "", nomDoc(d, ctx.store),
    d.fields.Acte ? ctx.store.champ("Actes", d.fields.Acte, "Type") || "" : "",
    d.fields.Date ? fmtDate(d.fields.Date) : "", "", d.fields.Statut || "", "",
  ]);
  return lignes.map((l) => l.map(esc).join(";")).join("\r\n");
}

function nomDoc(d, store) {
  return d.fields.Trame ? store.champ("Trames", d.fields.Trame, "Nom") || "Document" : "Document";
}

function badgeStatutDocument(statut) {
  const teinte = statut === "Signé" ? "badge-vert"
    : statut === "À signer" ? "badge-orange"
    : statut === "Envoyé" ? "badge-bleu" : "badge-neutre";
  return h("span", { class: "badge " + teinte }, statut || "—");
}

// Audience d'une pièce ou d'un document : le contrôle ACL de la
// publication, réglé ligne par ligne (bouclier). Sans réglage propre,
// le défaut s'applique (tout sauf la victime pour une pièce, le défaut
// de la trame pour un document).
function boutonAudience(ligne, table, ctx, role) {
  if (!role || !role.ecriture) return null;
  const nom = table === "Pieces" ? (ligne.fields.Designation || "pièce") : nomDoc(ligne, ctx.store);
  return h("button", {
    class: "btn btn-petit btn-secondaire btn-icone",
    title: "Audience de publication (visible de qui dans l'espace de suivi)",
    "aria-label": "Audience de " + nom,
    onclick: () => formeAudience(ligne, table, ctx),
  }, icone("bouclier"));
}

function formeAudience(ligne, table, ctx) {
  const nom = table === "Pieces" ? (ligne.fields.Designation || "pièce") : nomDoc(ligne, ctx.store);
  const actuelles = Array.isArray(ligne.fields.Audience) ? ligne.fields.Audience : [];
  const cases = AUDIENCES_PUB.map((a) => {
    const c = h("input", { type: "checkbox", value: a });
    c.checked = actuelles.length ? actuelles.includes(a) : AUDIENCES_DEFAUT.includes(a);
    return c;
  });
  const corps = h("form", {},
    champLibelle("Visible dans l'espace de suivi de…", h("div", { style: "display:grid;gap:0.35rem" },
      ...AUDIENCES_PUB.map((a, i) => h("label", { style: "display:flex;gap:0.35rem;align-items:center" },
        cases[i], h("span", {}, a))))),
    h("p", { class: "muted petit", style: "margin:0.4rem 0 0" },
      "Sans réglage propre, le défaut s'applique : mis en cause, administration et membres de la section. " +
      "La victime ne voit que les pièces et documents explicitement ouverts."));
  modal("Audience — " + nom, corps, [{
    libelle: "Enregistrer",
    fait: async () => {
      await ctx.api.update(table, ligne.id, { Audience: ["L", ...cases.filter((c) => c.checked).map((c) => c.value)] });
      await ctx.recharge();
    },
  }]);
}

function boutonCorbeillePiece(p, ctx, role) {
  if (!role.ecriture) return null;
  return h("button", {
    class: "btn btn-petit btn-secondaire btn-icone",
    title: "Mettre à la corbeille (récupérable)",
    "aria-label": "Mettre la pièce « " + (p.fields.Designation || "") + " » à la corbeille (récupérable)",
    onclick: async () => {
      try {
        await ctx.api.update("Pieces", p.id, { En_corbeille: true, Date_corbeille: aujourdhui() });
        await ctx.recharge();
      } catch (e) { alerte(document.body, String(e)); }
    },
  }, icone("corbeille"));
}

function selectStatutDocument(d, ctx, role) {
  if (!role.ecriture) return null;
  return h("select", {
    class: "select-petit",
    "aria-label": "Statut du document",
    onchange: async (ev) => {
      try { await ctx.api.update("Documents", d.id, { Statut: ev.target.value }); await ctx.recharge(); }
      catch (e) { alerte(document.body, String(e)); }
    },
  }, ...STATUTS_DOCUMENT.map((s) => h("option", { value: s, selected: s === d.fields.Statut }, s)));
}

function actionsDocument(d, affaire, ctx, role) {
  const nom = nomDoc(d, ctx.store);
  return [
    boutonAudience(d, "Documents", ctx, role),
    h("button", {
      class: "btn btn-petit btn-secondaire btn-icone",
      title: "Télécharger le document",
      "aria-label": "Télécharger le document " + nom,
      onclick: () => telechargeDocument(d, affaire, ctx),
    }, icone("telecharger")),
    boutonVersionSignee(d, ctx, role),
    selectStatutDocument(d, ctx, role),
    boutonNotifier(d, affaire, ctx, role),
  ].filter(Boolean);
}

function rangeeDocument(d, profondeur, affaire, ctx, role) {
  const nom = nomDoc(d, ctx.store);
  return h("div", { class: "piece-rangee doc-rangee", style: "padding-left:" + (14 + profondeur * 18) + "px" },
    h("button", {
      class: "piece-nom btn-doc",
      title: "Ouvrir dans l'éditeur",
      "aria-label": "Ouvrir le document " + nom + " dans l'éditeur",
      onclick: () => ctx.navigue("#/document/" + affaire.id + "/" + d.id),
    }, icone("doc"), nom),
    h("span", { class: "muted petit" }, d.fields.Acte ? (ctx.store.champ("Actes", d.fields.Acte, "Type") || "—") : "—"),
    badgeStatutDocument(d.fields.Statut),
    h("span", { class: "muted petit" }, fmtDate(d.fields.Date)),
    h("span", { class: "piece-actions" }, ...actionsDocument(d, affaire, ctx, role)));
}

// ---- Notifier un document (courriel type) ----

// Le geste « Notifier » prépare le courriel qui prévient une personne
// concernée qu'un document est disponible dans son dossier de suivi en
// ligne. mailto n'attache rien : le lien du message ouvre le dossier de
// suivi (onglet Communication de l'espace public), pas la pièce seule ;
// la pièce se colle depuis le presse-papiers dans la messagerie du
// secrétaire. Les courriels types vivent dans Paramètres ; le générique
// « Un nouveau document est disponible » s'applique quand aucun ne
// correspond au document.
function boutonNotifier(d, affaire, ctx, role) {
  if (!role.ecriture || (d.fields.Statut !== "Signé" && d.fields.Statut !== "Envoyé")) return null;
  return h("button", {
    class: "btn btn-petit btn-secondaire btn-icone",
    title: "Notifier par courriel",
    "aria-label": "Notifier le document " + nomDoc(d, ctx.store),
    onclick: () => modaleNotifier(d, affaire, ctx),
  }, icone("mail"));
}

// Destinataires notifiables : les personnes liées à l'affaire qui ont
// une adresse, avec l'état de leur suivi — le lien du courriel ne se
// résout que pour un suivi actif.
function gensNotifiables(affaire, ctx) {
  const { store } = ctx;
  return store.table("Affaire_Personnes")
    .filter((l) => l.fields.Affaire === affaire.id)
    .map((l) => {
      const p = store.personne(l.fields.Personne);
      if (!p || !String(p.fields.Email || "").trim()) return null;
      const acces = store.table("Suivi_Acces")
        .find((x) => x.fields.Affaire === affaire.id && x.fields.Personne === l.fields.Personne);
      return {
        nom: nomComplet(p.fields) + (l.fields.Qualite ? " (" + l.fields.Qualite.toLowerCase() + ")" : ""),
        email: String(p.fields.Email).trim(),
        acces: acces || null,
      };
    })
    .filter(Boolean);
}

const STYLE_CHAMP_NOTIF = "width:100%;font:inherit;padding:6px 10px;border:1px solid var(--border-strong);border-radius:4px;background:var(--bg);color:var(--ink);box-sizing:border-box";

function modaleNotifier(d, affaire, ctx) {
  const { store } = ctx;
  const numero = String(affaire.fields.Numero || "");
  const nom = nomDoc(d, store);
  const gens = gensNotifiables(affaire, ctx);
  if (!gens.length) {
    alerte(document.body, "Aucune personne liée à l'affaire n'a d'adresse de courriel : complétez la carte Contacts.");
    return;
  }
  const courriels = store.table("Courriels").filter((c) => String(c.fields.Cle || "").trim());
  // Courriel par défaut : décision définitive si le document suit la
  // trame d'une décision définitive, générique sinon.
  const decision = Boolean(d.fields.Trame) && Boolean(store.champ("Trames", d.fields.Trame, "Decision_definitive"));
  const defaut = courriels.find((c) => c.fields.Cle === (decision ? "decision" : "generique")) || courriels[0];

  const selGens = h("select", { style: STYLE_CHAMP_NOTIF });
  for (const g of gens) selGens.append(h("option", { value: g.email }, g.nom));
  const selCourriel = h("select", { style: STYLE_CHAMP_NOTIF });
  for (const c of courriels) selCourriel.append(h("option", { value: String(c.fields.Cle) }, c.fields.Nom || c.fields.Cle));
  selCourriel.value = defaut ? String(defaut.fields.Cle) : "";
  const inpObjet = h("input", { type: "text", style: STYLE_CHAMP_NOTIF });
  const zoneCorps = h("textarea", { rows: 12, spellcheck: false,
    style: STYLE_CHAMP_NOTIF + ";font-family:inherit;white-space:pre-wrap" });
  const zoneNote = h("p", { class: "muted petit" });

  // Résolution des variables : le lien est celui du dossier de suivi de
  // la personne choisie (jeton personnel), l'expiration celle de son
  // accès, la signature l'adresse du secrétariat. Sans suivi actif, les
  // marqueurs {lien} et {expiration} restent en clair : le message se
  // règle à la main ou le suivi s'active d'abord.
  const resout = () => {
    const g = gens[selGens.selectedIndex] || gens[0];
    const c = courriels.find((x) => String(x.fields.Cle) === selCourriel.value) || defaut || { fields: {} };
    const acces = g.acces;
    const lien = acces && etatSuivi(acces) === "actif" ? lienSuivi(ctx, acces.fields.Jeton) : null;
    const expiration = acces && acces.fields.DateExpiration ? fmtDate(acces.fields.DateExpiration) : "au retrait de l'accès";
    const pubCourriel = store.table("Pub_Parametres").find((x) => x.fields.Cle === "courriel");
    const signature = String(store.parametre("adresse_secretariat", "") || "")
      || (pubCourriel ? String(pubCourriel.fields.Valeur || "") : "");
    const resous = (texte) => String(texte || "")
      .split("{numero}").join(numero)
      .split("{document}").join(nom)
      .split("{lien}").join(lien || "{lien}")
      .split("{expiration}").join(lien ? expiration : "{expiration}")
      .split("{date}").join(fmtDate(d.fields.Date))
      .split("{signature}").join(signature);
    inpObjet.value = resous(c.fields.Objet);
    zoneCorps.value = resous(c.fields.Corps);
    zoneNote.replaceChildren(lien
      ? "Le lien est personnel (suivi de la personne concernée) : ne le partagez pas."
      : "Le suivi de cette personne n'est pas actif : les marqueurs {lien} et {expiration} restent en clair, à régler avant l'envoi (onglet Communication).");
  };
  selGens.addEventListener("change", resout);
  selCourriel.addEventListener("change", resout);
  resout();

  const corps = h("div", {},
    champLibelle("Destinataire", selGens),
    champLibelle("Courriel type", selCourriel),
    champLibelle("Objet", inpObjet),
    champLibelle("Corps", zoneCorps),
    zoneNote,
    h("p", { class: "muted petit" },
      "mailto n'attache pas de fichier : « Copier la pièce » met le fichier au presse-papiers (navigateurs récents), à coller dans votre messagerie. Le lien du message ouvre le dossier de suivi de la personne, pas la pièce seule."));
  modal("Notifier — " + nom, corps, [
    {
      libelle: "Préparer le mail",
      fait: async () => {
        const g = gens[selGens.selectedIndex] || gens[0];
        location.href = "mailto:" + g.email + "?subject=" + encodeURIComponent(inpObjet.value)
          + "&body=" + encodeURIComponent(zoneCorps.value);
      },
      // La modale reste ouverte : la pièce peut encore se copier.
      ferme: false,
    },
    {
      libelle: "Copier la pièce",
      secondaire: true,
      ferme: false,
      fait: async () => { await copiePiecePressePapiers(d, ctx); },
    },
  ]);
}

// Copie de la pièce au presse-papiers : le secrétaire colle le fichier
// dans sa messagerie (Gmail, Outlook web). Le presse-papiers fichier
// reste inégalement supporté par les navigateurs : l'échec se dit
// honnêtement, le téléchargement manuel reste la voie de repli.
async function copiePiecePressePapiers(d, ctx) {
  const ids = ctx.store.idsFichier(d);
  if (!ids.length) throw new Error("Ce document n'a pas de fichier joint : générez-le ou déposez la version signée.");
  const rep = await fetch(ctx.api.urlFichier(ids[0]));
  if (!rep.ok) throw new Error("Téléchargement impossible (HTTP " + rep.status + ").");
  const blob = await rep.blob();
  if (!navigator.clipboard || !navigator.clipboard.write || typeof ClipboardItem === "undefined") {
    throw new Error("Ce navigateur ne copie pas un fichier au presse-papiers : téléchargez le document et joignez-le manuellement.");
  }
  await navigator.clipboard.write([new ClipboardItem({ [blob.type || "application/octet-stream"]: blob })]);
  annonce("Pièce copiée : collez-la dans votre messagerie.");
}

// Version signée d'un document : le PDF signé se redépose sur la ligne du
// document (téléchargé, signé, redéposé) ; le statut passe à Signé et le
// fichier se télécharge depuis la même ligne.
function boutonVersionSignee(d, ctx, role) {
  const ids = ctx.store.idsFichier(d);
  const inp = h("input", { type: "file", accept: "application/pdf", style: "display:none" });
  inp.addEventListener("change", async () => {
    const f = inp.files && inp.files[0];
    if (!f) return;
    try {
      const id = await ctx.api.envoieFichier(f);
      await ctx.api.update("Documents", d.id, { Fichier: ["L", id], Statut: "Signé" });
      await ctx.recharge();
    } catch (e) { alerte(document.body, String(e)); }
  });
  return h("span", { style: "white-space:nowrap" },
    ids.length ? boutonApercuFichier(ctx, ids[0], "la version signée du document") : null,
    ids.length ? h("a", {
      class: "btn btn-petit btn-secondaire btn-icone",
      href: ctx.api.urlFichier(ids[0]), target: "_blank", rel: "noopener",
      style: "text-decoration:none",
      title: "Télécharger la version signée",
      "aria-label": "Télécharger la version signée du document",
    }, icone("telecharger")) : null,
    role.ecriture ? h("button", {
      class: "btn btn-petit btn-secondaire btn-icone",
      title: "Déposer la version signée (PDF)",
      "aria-label": "Déposer la version signée du document",
      onclick: () => inp.click(),
    }, icone("depose")) : null,
    inp);
}

// Dépôt d'une pièce : le fichier part dans le document Grist (table interne
// des pièces), puis la ligne Pieces référence son identifiant. Sans fichier,
// la ligne est simplement inscrite au bordereau. fichierInitial : pièce
// déposée par glisser-déposer sur la fiche.
function formePiece(affaire, ctx, fichierInitial = null) {
  const inpDesignation = h("input", { type: "text", required: true, placeholder: "Ex. : PV d'audition" });
  const selNature = h("select", {},
    h("option", { value: "" }, "—"),
    ...NATURES_PIECE.map((n) => h("option", { value: n }, n)));
  const inpNumero = h("input", { type: "number", min: "1", placeholder: "Facultatif" });
  const inpDate = h("input", { type: "date", value: aujourdhui() });
  const inpFichier = h("input", { type: "file" });
  // Audience de la pièce : qui la voit dans l'espace de suivi. Défaut
  // retenu : tout sauf la victime, réglable pièce par pièce.
  const casesAudience = AUDIENCES_PUB.map((a) => {
    const c = h("input", { type: "checkbox", value: a });
    c.checked = AUDIENCES_DEFAUT.includes(a);
    return c;
  });
  const zoneAudience = h("div", { style: "display:flex;flex-wrap:wrap;gap:0.35rem 1rem" },
    ...AUDIENCES_PUB.map((a, i) => h("label", { style: "display:flex;gap:0.35rem;align-items:center" },
      casesAudience[i], h("span", { class: "petit" }, a))));
  const dossiersConnus = [...new Set(ctx.store.table("Pieces")
    .map((p) => String(p.fields.Dossier || "").trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "fr"));
  const inpDossier = h("input", { type: "text", list: "liste-dossiers", placeholder: "Ex. : Dirigeant/Rapports" });
  const listeDossiers = h("datalist", { id: "liste-dossiers" },
    ...dossiersConnus.map((d) => h("option", { value: d })));
  const zoneEtat = h("p", { class: "muted petit", role: "status", style: "margin:0.4rem 0 0" },
    "Le fichier est déposé dans le document Grist : la sauvegarde du document l'embarque. " +
    "Limite : " + LIMITE_PIECE_MO + " Mo par fichier (GRIST_MAX_UPLOAD_ATTACHMENT_MB sur le serveur).");

  // Pré-contrôle de la taille dès la sélection : message clair immédiat.
  // Le fichier reste sélectionné : si l'utilisateur tente quand même l'envoi,
  // il est refusé avec le même message (et la modale reste ouverte).
  const preCheck = (f) => {
    try {
      verifieTaille(f);
      zoneEtat.textContent = f.name + " — " + fmtTaille(f.size) + ", prêt à être déposé.";
    } catch (e) {
      zoneEtat.textContent = String(e);
    }
  };
  inpFichier.addEventListener("change", () => {
    const f = inpFichier.files && inpFichier.files[0];
    if (f) preCheck(f);
  });
  if (fichierInitial) {
    const dt = new DataTransfer();
    dt.items.add(fichierInitial);
    inpFichier.files = dt.files;
    preCheck(fichierInitial);
  }

  const corps = h("form", {},
    champLibelle("Désignation", inpDesignation),
    champLibelle("Nature", selNature),
    champLibelle("Dossier (chemin libre, « / » pour un sous-dossier)", inpDossier),
    listeDossiers,
    champLibelle("N° au bordereau", inpNumero),
    champLibelle("Date de la pièce", inpDate),
    champLibelle("Fichier", inpFichier),
    champLibelle("Audience (visible dans l'espace de suivi)", zoneAudience),
    zoneEtat);
  modal("Ajouter une pièce — " + (affaire.fields.Numero || ""), corps, [{
    libelle: "Ajouter",
    fait: async () => {
      if (!inpDesignation.value.trim()) throw new Error("La désignation est obligatoire.");
      let fichier = null;
      const f = inpFichier.files && inpFichier.files[0];
      if (f) {
        zoneEtat.textContent = "Dépôt du fichier en cours…";
        // Lève une erreur claire si le fichier dépasse la limite (contrôle
        // client, ou 413 du serveur : GRIST_MAX_UPLOAD_ATTACHMENT_MB).
        fichier = await ctx.api.envoieFichier(f);
      }
      await ctx.api.create("Pieces", {
        Affaire: affaire.id,
        Designation: inpDesignation.value.trim(),
        Nature: selNature.value || null,
        Dossier: inpDossier.value.trim() || null,
        Numero_bordereau: inpNumero.value ? Number(inpNumero.value) : null,
        Date_piece: inpDate.value || null,
        Fichier: fichier ? ["L", fichier] : null,
        Audience: ["L", ...casesAudience.filter((c) => c.checked).map((c) => c.value)],
      });
      await ctx.recharge();
    },
  }]);
}

// Enregistrer un acte, ou corriger un acte existant (acte = la ligne à
// corriger) : la chronologie d'une affaire se répare à la main, erreur de
// saisie, de date ou de type. Les colonnes dérivées (Échéance, Écrits
// attendus) se recalculent seules côté document, comme à l'enregistrement.
function formeActe(affaire, ctx, acte = null) {
  const corps = h("form", {});
  const selType = h("select", { name: "type", required: true },
    h("option", { value: "" }, "— choisir —"),
    ...TYPES_ACTE.map((t) => h("option", { value: t }, t)));
  const inpDate = h("input", { type: "date", name: "date", required: true, value: new Date().toISOString().slice(0, 10) });
  const inpObjet = h("input", { type: "text", name: "objet", placeholder: "Objet (facultatif)" });
  // Un acte de type « Séance » rattache l'affaire à une séance : sans ce
  // lien, la séance ignore ses affaires (colonne Affaires dérivée des
  // actes) et la commission ne peut pas se composer.
  const selSeance = h("select", { name: "seance" },
    h("option", { value: "" }, "— choisir une séance —"),
    ...seancesDeSection(affaire.fields.Section, ctx.store).map((s) =>
      h("option", { value: String(s.id) },
        "Séance du " + fmtDate(s.fields.Date) + (s.fields.Type ? " — " + s.fields.Type : ""))));
  const champSeance = champLibelle("Séance", selSeance);
  champSeance.style.display = "none";
  selType.addEventListener("change", () => {
    champSeance.style.display = selType.value === "Séance" ? "" : "none";
  });
  // Correction : l'acte existant pré-remplit le formulaire.
  if (acte) {
    if (acte.fields.Type) selType.value = acte.fields.Type;
    if (acte.fields.Date) inpDate.value = String(acte.fields.Date).slice(0, 10);
    inpObjet.value = acte.fields.Objet || "";
    if (acte.fields.Seance) selSeance.value = String(acte.fields.Seance);
  }
  champSeance.style.display = selType.value === "Séance" ? "" : "none";
  corps.append(
    champLibelle("Type d'acte", selType),
    champLibelle("Date", inpDate),
    champSeance,
    champLibelle("Objet", inpObjet));
  modal((acte ? "Corriger un acte — " : "Enregistrer un acte — ") + (affaire.fields.Numero || ""), corps, [{
    libelle: acte ? "Enregistrer la correction" : "Enregistrer",
    fait: async () => {
      if (!selType.value) throw new Error("Choisir un type d'acte.");
      const champs = { Type: selType.value, Date: inpDate.value, Objet: inpObjet.value };
      if (selType.value === "Séance") {
        if (!selSeance.value) throw new Error("Choisir la séance à laquelle l'affaire est examinée.");
        champs.Seance = Number(selSeance.value);
      } else if (acte && acte.fields.Seance) {
        // Le lien vers une séance ne vaut que pour un acte « Séance » :
        // changer de type détache l'affaire de la séance.
        champs.Seance = null;
      }
      if (acte) await ctx.api.update("Actes", acte.id, champs);
      else await ctx.api.create("Actes", { Affaire: affaire.id, ...champs });
      await ctx.recharge();
      annonce(acte ? "Acte corrigé : la chronologie est à jour." : "Acte enregistré.");
    },
  }]);
}

// Retirer un acte enregistré par erreur : le serveur sait en général
// supprimer la ligne ; quand son API ne le permet pas (constat 1.7.22),
// l'acte est détaché de l'affaire — il disparaît de la chronologie sans
// être détruit, comme une pièce mise en corbeille.
function supprimeActe(affaire, ctx, acte) {
  const f = acte.fields;
  modal("Retirer l'acte",
    h("div", {},
      h("p", { style: "margin-top:0" },
        "L'acte « " + (f.Type || "—") + " » du " + fmtDate(f.Date) +
        " va être retiré de la chronologie de " + (affaire.fields.Numero || "l'affaire") + "."),
      h("p", { class: "muted petit" },
        "L'échéancier et les contrôles se recalculent. Si le serveur ne sait pas supprimer la ligne, elle sera seulement détachée de l'affaire.")),
    [{
      libelle: "Retirer l'acte",
      fait: async () => {
        if (!await ctx.api.supprime("Actes", acte.id)) {
          await ctx.api.update("Actes", acte.id, { Affaire: null, Seance: null });
        }
        await ctx.recharge();
        annonce("Acte retiré de la chronologie.");
      },
    }]);
}



/* ---- Suivi des personnes concernées : habilitation privée, double écriture Pub_ ---- */

// La carte de suivi : personnes de l'affaire (qualités) et, pour chaque
// personne concernée (mis en cause ou victime), l'habilitation de son
// espace public. Le mis en cause est connu du dossier dès la saisine
// (colonne Poursuivi de l'affaire) : il apparaît d'office ici, sans
// rattachement à créer — il n'y a qu'à générer le lien. La personne
// n'a pas de compte : elle ouvre un lien personnel porteur d'un jeton
// opaque (LinkKey Grist). La zone Pub_ est une copie figée de valeurs
// scalaires, jamais une fenêtre vive sur les tables privées ; les ACL
// restent la vraie frontière de sécurité.
function carteSuivi(affaire, ctx) {
  const { store } = ctx;
  const carte = h("section", { class: "carte", id: "espace-mis-en-cause" });
  carte.append(h("h3", { class: "titre-bloc" }, "Suivi en ligne"));
  carte.append(h("p", { class: "muted petit" },
    "Suivi en ligne des personnes concernées (mis en cause, victimes) et accès génériques (administration, membres de la section). Sans compte : la validation génère le lien à transmettre et publie les seules données communicables, en un seul geste journalisé."));

  // Personnes déjà connues du dossier : le mis en cause (colonne
  // Poursuivi, renseignée à la saisine) figure d'office — ligne
  // synthétique, rattachée à l'affaire au moment de l'activation —
  // puis les personnes rattachées (victime, conseil, témoin...).
  const rattachees = store.table("Affaire_Personnes").filter((l) => l.fields.Affaire === affaire.id);
  const lignes = [];
  const poursuiviId = affaire.fields.Poursuivi;
  if (poursuiviId && !rattachees.some((l) => l.fields.Personne === poursuiviId)) {
    lignes.push({ id: null, synthetique: true,
      fields: { Affaire: affaire.id, Personne: poursuiviId, Qualite: "Mis en cause" } });
  }
  lignes.push(...rattachees);
  // Accès génériques : deux liens d'affaire sans personne rattachée, à
  // transmettre à l'administration ou aux membres de la section (commission
  // de jugement). Le jeton reste opaque et révocable comme les autres.
  lignes.push({ id: null, synthetique: true, generique: "Administration",
    cle: "S" + affaire.id + "-ADMIN",
    fields: { Affaire: affaire.id, Personne: null, Qualite: "Administration" } });
  lignes.push({ id: null, synthetique: true, generique: "Membre de la section",
    cle: "S" + affaire.id + "-MEMB",
    fields: { Affaire: affaire.id, Personne: null, Qualite: "Membre de la section" } });
  if (!lignes.length) {
    carte.append(h("p", { class: "vide" }, "Aucune personne rattachée à l'affaire."));
  } else {
    carte.append(h("table", { class: "tableau" },
      h("thead", {}, h("tr", {},
        h("th", {}, "Personne"), h("th", {}, "Qualité"), h("th", {}, "Suivi en ligne"),
        h("th", { class: "sr-only", scope: "col" }, "Actions"))),
      h("tbody", {}, ...lignes.map((l) => rangeeSuivi(affaire, l, ctx)))));
  }
  carte.append(h("div", { style: "margin-top:0.6rem" },
    h("button", {
      class: "btn btn-secondaire btn-petit", id: "btn-ajouter-personne",
      title: "Victime, conseil, témoin… Le mis en cause figure d'office.",
      onclick: () => formePersonneAffaire(affaire, null, ctx),
    }, icone("plus"), "Ajouter une autre personne")));
  return carte;
}

function nomPersonneAffaire(store, ligne) {
  const p = store.parId("Personnes", ligne.fields.Personne);
  return p ? ((p.fields.Civilite || "") + " " + (p.fields.Prenom || "") + " " + (p.fields.NOM || "")).trim() : "—";
}

function rangeeSuivi(affaire, ligne, ctx) {
  const { store } = ctx;
  const nom = ligne.generique || nomPersonneAffaire(store, ligne);
  // Piège Grist : une référence vide se lit 0 via l'API (jamais null) ;
  // les lignes génériques (Administration, Membre) n'ont pas de personne
  // rattachée, leur habilitation se reconnaît donc à un champ Personne faux
  // (0, null ou undefined) et à la qualité.
  // Des doublons peuvent subsister d'avant le correctif (un clic = une
  // habilitation) : la plus récente (id le plus haut) est celle dont le
  // jeton vit dans la publication.
  const acces = store.table("Suivi_Acces").filter((s) =>
    s.fields.Affaire === affaire.id &&
    (ligne.fields.Personne
      ? s.fields.Personne === ligne.fields.Personne
      : (!s.fields.Personne && s.fields.Qualite === ligne.fields.Qualite))).pop();
  const cellules = [
    h("td", {}, nom),
    h("td", {}, ligne.fields.Qualite || "—"),
    h("td", {}, acces && etatSuivi(acces) === "actif"
      ? h("span", { class: "badge badge-vert" }, ligne.generique ? "suivi actif — lien générique" : "suivi actif — lien personnel")
      : acces && etatSuivi(acces) === "expire"
        ? h("span", { class: "badge badge-orange" }, "suivi expiré le " + fmtDate(acces.fields.DateExpiration))
        : acces && !acces.fields.Actif
        ? h("span", { class: "badge badge-neutre" }, "retiré" + (acces.fields.Date_retrait ? " le " + fmtDate(acces.fields.Date_retrait) : ""))
        : "—"),
  ];
  const actions = [];
  if (SUIVABLES.includes(ligne.fields.Qualite)) {
    if (acces && acces.fields.Actif) {
      actions.push(
        h("button", {
          class: "btn btn-petit btn-secondaire", id: "btn-lien-suivi",
          title: "Afficher le lien personnel à transmettre",
          onclick: () => modaleLien(affaire, acces.fields.Jeton, ctx),
        }, icone("lien"), "Lien"),
        h("button", {
          class: "btn btn-petit btn-secondaire", id: "btn-resynchroniser",
          title: "Recopier les événements et documents vers la zone publique",
          onclick: () => resynchronise(affaire, ligne, acces, ctx),
        }, icone("rafraichir"), "Resynchroniser"),
        h("button", {
          class: "btn btn-petit btn-secondaire btn-icone", type: "button",
          title: "Révoquer le suivi",
          "aria-label": "Révoquer le suivi de " + nom,
          onclick: () => revoqueSuivi(affaire, ligne, acces, ctx),
        }, icone("corbeille")));
    } else {
      actions.push(h("button", {
        class: "btn btn-petit", id: "btn-activer-suivi",
        onclick: () => activeSuivi(affaire, ligne, acces, ctx),
      }, icone("check"), acces ? "Réactiver le suivi" : "Activer le suivi"));
    }
  }
  // La ligne synthétique du mis en cause (issue de la colonne Poursuivi,
  // pas d'un rattachement) ne s'édite ni ne se retire d'ici : son état
  // civil vit avec le dossier, le rattachement se matérialise à
  // l'activation du suivi.
  if (!ligne.synthetique) actions.push(
    h("button", {
      class: "btn btn-petit btn-secondaire",
      "aria-label": "Modifier " + nom,
      onclick: () => formePersonneAffaire(affaire, ligne, ctx),
    }, icone("crayon"), "Modifier"),
    h("button", {
      class: "btn btn-petit btn-secondaire btn-icone", type: "button",
      title: "Retirer la personne de l'affaire",
      "aria-label": "Retirer " + nom + " de l'affaire",
      onclick: () => supprimePersonneAffaire(affaire, ligne, ctx),
    }, icone("corbeille")));
  cellules.push(h("td", { style: "white-space:nowrap" }, ...actions));
  return h("tr", {}, ...cellules);
}

function formePersonneAffaire(affaire, ligne, ctx) {
  const { store } = ctx;
  const personnes = store.table("Personnes");
  const selP = h("select", { name: "personne", required: true },
    h("option", { value: "" }, "— choisir —"),
    ...personnes.map((p) => h("option", { value: String(p.id) },
      ((p.fields.Civilite || "") + " " + (p.fields.Prenom || "") + " " + (p.fields.NOM || "")).trim())));
  const selQ = h("select", { name: "qualite" },
    ...QUALITES_AFFAIRE.map((q) => h("option", { value: q }, q)));
  if (ligne) {
    if (ligne.fields.Personne) selP.value = String(ligne.fields.Personne);
    if (ligne.fields.Qualite && QUALITES_AFFAIRE.includes(ligne.fields.Qualite)) selQ.value = ligne.fields.Qualite;
  }
  const corps = h("form", {},
    champLibelle("Personne", selP),
    champLibelle("Qualité", selQ));
  modal(ligne ? "Modifier la personne" : "Ajouter une personne", corps, [{
    libelle: ligne ? "Enregistrer" : "Ajouter",
    fait: async () => {
      if (!selP.value) throw new Error("Choisir une personne.");
      const champs = { Affaire: affaire.id, Personne: Number(selP.value), Qualite: selQ.value };
      if (ligne) await ctx.api.update("Affaire_Personnes", ligne.id, champs);
      else await ctx.api.create("Affaire_Personnes", champs);
      await ctx.recharge();
      annonce(ligne ? "Personne enregistrée." : "Personne ajoutée.");
    },
  }]);
}

function supprimePersonneAffaire(affaire, ligne, ctx) {
  const { store } = ctx;
  const nom = nomPersonneAffaire(store, ligne);
  modal("Retirer la personne",
    h("p", { style: "margin-top:0" },
      nom + " va être retiré des personnes de l'affaire " + (affaire.fields.Numero || "") + ". Cette action est irréversible."),
    [{
      libelle: "Retirer définitivement",
      fait: async () => {
        await ctx.api.applique([["BulkRemoveRecord", "Affaire_Personnes", [ligne.id]]]);
        await ctx.recharge();
        annonce("Personne retirée.");
      },
    }]);
}

// Les qualités et accès ouvrant droit au suivi en ligne : le mis en cause
// et la victime reçoivent chacun un lien personnel, sans compte Grist ;
// l'administration et les membres de la section reçoivent un lien générique
// d'affaire, sans personne rattachée.
const SUIVABLES = ["Mis en cause", "Victime", "Administration", "Membre de la section"];

// État calculé d'un accès de suivi (carte 142) : « revoque » si désactivé,
// « expire » si la date d'expiration facultative est passée, « actif »
// sinon. L'expiration ne révoque rien toute seule : elle éclaire le geste
// du secrétariat (vue Partages : prolongation ou révocation manuelles).
export function etatSuivi(acces) {
  if (!acces) return null;
  if (!acces.fields.Actif) return "revoque";
  const d = acces.fields.DateExpiration;
  return d && String(d).slice(0, 10) < aujourdhui() ? "expire" : "actif";
}

// Carte 142 : dépublication d'un suivi expiré. Les règles d'accès du
// document n'ont pas de fonction de date, mais elles lisent les colonnes
// formules : la clause « not rec.Expire » (colonne autonome de schema.js)
// retranche déjà la ligne expirée à chaque requête publique (filet). La
// dépublication reste nécessaire au ménage visible — la passe
// d'échéancier (echeancier.js) la joue au chargement du widget.
// Les lignes publiques de la
// clé disparaissent et l'en-tête est neutralisé ; l'habilitation
// privée reste telle quelle (l'état « expiré » se lit dans la vue
// Partages, la prolongation reste possible). Renvoie true si des
// actions ont été nécessaires, false si la coupure était déjà faite.
export async function depublieSuiviExpire(acces, ctx) {
  const cle = acces && acces.fields.Cle_habilitation;
  if (!cle) return false;
  const actions = [];
  for (const t of ["Pub_Evenements", "Pub_Documents"]) {
    const ids = (await ctx.api.list(t))
      .filter((r) => r.fields.Cle_habilitation === cle).map((r) => r.id);
    if (ids.length) actions.push(["BulkRemoveRecord", t, ids]);
  }
  const hab = (await ctx.api.list("Pub_Habilitations"))
    .find((r) => r.fields.Cle_habilitation === cle);
  if (hab && hab.fields.Actif) {
    actions.push(["UpdateRecord", "Pub_Habilitations", hab.id, { Actif: false, Etape: "" }]);
  }
  if (!actions.length) return false;
  await ctx.api.applique(actions);
  try {
    await ctx.api.create("Suivi_Journal", {
      Date: new Date().toISOString(), Action: "expiration",
      Cle_habilitation: cle, Succes: true,
      Detail: "Lien expiré : espace public retiré automatiquement.",
    });
  } catch { /* la journalisation ne doit jamais casser le geste */ }
  return true;
}

// Audience effective d'une pièce ou d'un document : la valeur propre
// d'abord, sinon le défaut de la trame (documents), sinon le défaut retenu
// (tout sauf la victime, qui ne voit que ce qui lui est explicitement
// destiné).
function audienceEffective(champs, defautTrame) {
  if (Array.isArray(champs.Audience) && champs.Audience.length) return champs.Audience;
  if (Array.isArray(defautTrame) && defautTrame.length) return defautTrame;
  return AUDIENCES_DEFAUT;
}

// Jeton opaque du lien personnel : 18 octets aléatoires en base64url
// (144 bits, non devinable). La clé d'habilitation, elle, reste interne.
function genereJeton() {
  const octets = new Uint8Array(18);
  crypto.getRandomValues(octets);
  let binaire = "";
  for (let i = 0; i < octets.length; i++) binaire += String.fromCharCode(octets[i]);
  let jeton = btoa(binaire);
  while (jeton.endsWith("=")) jeton = jeton.slice(0, -1);
  return jeton.split("+").join("-").split("/").join("_");
}

// Le lien personnel : origine du document (le référent de la page Grist
// hôte, déjà résolue par l'API au démarrage) + page publique dont le numéro
// vit dans Pub_Parametres (clé « page_suivi ») + jeton en paramètre LinkKey
// (suffixe souligné : jeton_) + embed=true (interface Grist allégée, sans
// barre ni panneau latéral). Null si le numéro de page n'est pas réglé.
function lienSuivi(ctx, jeton) {
  const p = ctx.store.table("Pub_Parametres").find((r) => r.fields.Cle === "page_suivi");
  const numPage = p && p.fields.Valeur ? String(p.fields.Valeur).replace(new RegExp("[^0-9]", "g"), "") : "";
  if (!numPage || !jeton) return null;
  try {
    const u = new URL(ctx.api.base);
    const parties = u.pathname.replace(new RegExp("/+$"), "").split("/");
    const docId = parties.pop();
    const org = parties.length > 2 && parties[1] === "o" ? parties[2] : "docs";
    return u.origin + "/o/" + org + "/doc/" + docId + "/p/" + numPage + "?jeton_=" + encodeURIComponent(jeton) + "&embed=true";
  } catch (e) { return null; }
}

function copieTexte(texte) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(texte).then(
      () => annonce("Lien copié."),
      () => annonce("Copie impossible : sélectionner le lien manuellement."));
  }
  annonce("Copie impossible : sélectionner le lien manuellement.");
  return Promise.resolve();
}

// Modale du lien personnel : à transmettre à la personne concernée par un
// canal sûr ; il porte l'accès, aucune identification n'est demandée.
function modaleLien(affaire, jeton, ctx) {
  const lien = lienSuivi(ctx, jeton);
  const corps = h("div", {},
    h("p", { style: "margin-top:0" },
      "Lien personnel en lecture seule, valable tant que le suivi est actif. À transmettre par un canal sûr : la personne concernée ouvre son espace sans compte."),
    lien
      ? h("div", {},
          h("input", { readonly: true, value: lien, id: "champ-lien-suivi", style: "width:100%", onclick: (ev) => ev.target.select() }),
          h("p", { class: "muted petit" }, "Toute personne disposant de ce lien voit l'espace : ne pas l'afficher publiquement."))
      : h("p", { class: "alerte" }, "Le paramètre « page_suivi » (numéro de la page publique) manque dans Pub_Parametres : le lien ne peut pas être composé. Régler la valeur, puis rouvrir la modale."));
  modal("Lien de suivi — " + (affaire.fields.Numero || ""), corps, lien
    ? [{ libelle: "Copier le lien", ferme: false, fait: async () => { await copieTexte(lien); } }]
    : []);
}

function activeSuivi(affaire, ligne, acces, ctx) {
  const { store } = ctx;
  const nom = ligne.generique || nomPersonneAffaire(store, ligne);
  const inpMail = h("input", { type: "email", name: "courriel", value: (acces && acces.fields.Email_compte) || "" });
  const inpExpiration = h("input", { type: "date", name: "expiration", value: (acces && acces.fields.DateExpiration) || "" });
  modal((acces ? "Réactiver" : "Activer") + " le suivi — " + nom,
    h("div", {},
      h("p", { style: "margin-top:0" },
        (ligne.generique
          ? "Accès " + ligne.generique + " de l'affaire " + (affaire.fields.Numero || "") + " : un lien générique en lecture seule, à transmettre aux destinataires concernés."
          : (ligne.fields.Qualite || "La personne") + " suivra l'affaire " + (affaire.fields.Numero || "") +
        " sans compte : un lien personnel en lecture seule lui sera transmis.") +
        " L'espace est en lecture seule."),
      champLibelle("Courriel de contact (facultatif)", inpMail),
      champLibelle("Date d'expiration (facultatif)", inpExpiration),
      h("p", { class: "muted petit" },
        "La validation enregistre l'habilitation, publie les données communicables et affiche le lien.")),
    [{
      libelle: (acces ? "Réactiver" : "Activer") + " le suivi",
      fait: async () => {
        const mail = inpMail.value.trim();
        if (mail && mail.indexOf("@") < 1) throw new Error("Courriel de contact invalide.");
        await publieSuivi(affaire, ligne, acces, ctx, mail, true, inpExpiration.value || null);
      },
    }]);
}

function revoqueSuivi(affaire, ligne, acces, ctx) {
  modal("Révoquer le suivi",
    h("p", { style: "margin-top:0" },
      "L'accès au suivi en ligne va être retiré : l'habilitation est désactivée, les lignes publiques disparaissent et le lien personnel devient inerte. Cette action est irréversible."),
    [{
      libelle: "Révoquer le suivi",
      fait: async () => { await publieSuivi(affaire, ligne, acces, ctx, acces.fields.Email_compte || "", false); },
    }]);
}

async function resynchronise(affaire, ligne, acces, ctx) {
  await publieSuivi(affaire, ligne, acces, ctx, acces.fields.Email_compte || "", true);
}

// Double écriture : validation privée d'abord, puis copie Pub_ en un seul
// groupe d'actions (applyUserActions, droits de l'Editor courant). Sans
// présumer d'atomicité : le résultat est contrôlé, l'écart signalé et
// journalisé (Suivi_Journal), la reprise possible par un nouveau geste.
// Le jeton du lien : conservé tant que le suivi reste actif (le lien de la
// personne ne change pas à la resynchronisation), régénéré à chaque
// (ré)activation pour que les liens retirés deviennent inertes.
async function publieSuivi(affaire, ligne, acces, ctx, mail, actif, expiration) {
  const { store } = ctx;
  const personne = store.parId("Personnes", ligne.fields.Personne) || { fields: {} };
  const cle = ligne.cle || ("S" + affaire.id + "-P" + (ligne.fields.Personne || 0));
  const jeton = (actif && acces && acces.fields.Actif && acces.fields.Jeton)
    ? acces.fields.Jeton
    : genereJeton();
  const auj = aujourdhui();
  // Carte 142 : expiration facultative du lien. Non fournie (resync,
  // révocation) : celle de l'habilitation existante est conservée.
  const expirationVoulue = expiration !== undefined ? (expiration || null)
    : ((acces && acces.fields.DateExpiration) || null);
  const journal = async (action, succes, detail) => {
    try {
      await ctx.api.create("Suivi_Journal", {
        Date: new Date().toISOString(), Action: action, Cle_habilitation: cle,
        Succes: succes, Detail: String(detail || "").slice(0, 500),
      });
    } catch { /* la journalisation ne doit jamais casser le geste */ }
  };
  try {
    // 0. Le mis en cause affiché d'office (ligne synthétique, colonne
    // Poursuivi) est rattaché à l'affaire à l'activation : le « qui est
    // quoi » du dossier reste complet, sans saisie à refaire.
    if (ligne.synthetique && actif && ligne.fields.Personne) {
      try {
        await ctx.api.create("Affaire_Personnes", {
          Affaire: affaire.id, Personne: ligne.fields.Personne,
          Qualite: ligne.fields.Qualite || "Mis en cause",
        });
      } catch { /* déjà rattaché entre-temps : sans conséquence */ }
    }
    // 1. Validation privée : l'habilitation, créée ou réactivée.
    if (acces) {
      const champs = {
        Qualite: ligne.fields.Qualite || "", Email_compte: mail, Cle_habilitation: cle,
        Jeton: jeton, Actif: actif,
      };
      champs.Date_activation = actif ? (acces.fields.Date_activation || auj) : acces.fields.Date_activation;
      champs.Date_retrait = actif ? null : auj;
      champs.DateExpiration = actif ? expirationVoulue : (acces.fields.DateExpiration || null);
      await ctx.api.update("Suivi_Acces", acces.id, champs);
    } else {
      const champs = {
        Affaire: affaire.id, Personne: ligne.fields.Personne,
        Qualite: ligne.fields.Qualite || "", Email_compte: mail, Cle_habilitation: cle,
        Jeton: jeton, Actif: actif, DateExpiration: actif ? expirationVoulue : null,
      };
      champs.Date_activation = actif ? auj : null;
      champs.Date_retrait = actif ? null : auj;
      await ctx.api.create("Suivi_Acces", champs);
    }
    // 2. Zone publique : un seul groupe d'actions, contrôle au retour.
    const actions = await actionsPubliques(store, affaire, personne,
      { cle, jeton, mail, qualite: ligne.fields.Qualite || "", actif,
        expiration: actif ? expirationVoulue : null }, ctx.api);
    await ctx.api.applique(actions);
    await journal(actif ? "activation" : "revocation", true, actions.length + " action(s)");
    await ctx.recharge();
    if (actif) {
      annonce("Suivi actif : l'espace de la personne est publié.");
      modaleLien(affaire, jeton, ctx);
    } else {
      annonce("Suivi révoqué : l'espace public est retiré.");
    }
  } catch (e) {
    await journal(actif ? "activation" : "revocation", false, e);
    await ctx.recharge();
    alerte(document.body, "Échec de la " + (actif ? "publication" : "révocation") + " : " + e +
      " — l'habilitation privée est enregistrée, la zone publique peut être incohérente. Refaire le geste pour reprendre.");
  }
}

// La copie publique : valeurs scalaires figées, jamais de référence ni de
// formule vers les tables privées. À l'activation : remplacement des lignes
// de la clé (applyUserActions sait supprimer, lui) puis recopie complète ;
// à la révocation : retrait des lignes, habilitation désactivée (la trace
// reste). Le courriel du secrétariat suit, pour la vue publique. Le jeton
// accompagne chaque ligne : l'ACL publique compare user.LinkKey.jeton à
// rec.Jeton, sans lookup.
// Grist attend des actions orientées colonnes (colonne -> liste de
// valeurs) : c'est le format réel de applyUserActions, respecté aussi par
// l'interpréteur de démonstration.
function enColonnes(lignes) {
  const cols = {};
  const cles = [...new Set(lignes.flatMap((l) => Object.keys(l)))];
  for (const c of cles) cols[c] = lignes.map((l) => (c in l ? l[c] : null));
  return cols;
}

async function actionsPubliques(store, affaire, personne, { cle, jeton, mail, qualite, actif, expiration }, api) {
  const actions = [];
  const idsCle = (table) => store.table(table)
    .filter((r) => r.fields.Cle_habilitation === cle).map((r) => r.id);
  const hab = store.table("Pub_Habilitations").find((r) => r.fields.Cle_habilitation === cle);

  for (const table of ["Pub_Evenements", "Pub_Documents"]) {
    const ids = idsCle(table);
    if (ids.length) actions.push(["BulkRemoveRecord", table, ids]);
  }

  if (!actif) {
    if (hab) actions.push(["UpdateRecord", "Pub_Habilitations", hab.id, { Actif: false, Etape: "" }]);
    return actions;
  }

  // En-tête de la vue publique : le nom de l'affaire (désignation réelle de
  // l'auteur des poursuites c/ nom de la personne poursuivie), la section
  // compétente et son courriel (mail de contact dynamique de l'espace de
  // suivi). « Dirigeant » ou « Ministre » sont des étiquettes de saisie :
  // l'affichage porte la désignation portée par les données (qualité du
  // dirigeant de l'établissement d'origine, ex. « Directeur de l'école »).
  const section = store.parId("Sections", affaire.fields.Section);
  const poursuivi = store.parId("Personnes", affaire.fields.Poursuivi);
  const nomPoursuivi = poursuivi ? poursuivi.fields.NOM || "" : "";
  const designationAuteur = (auteur) => {
    if (auteur === "Ministre") return "Ministre de l'agriculture";
    if (auteur === "Dirigeant") {
      const ids = section && Array.isArray(section.fields.Etablissements)
        ? section.fields.Etablissements.filter((v) => typeof v === "number") : [];
      const etab = ids.length ? store.parId("Etablissement", ids[0]) : null;
      return (etab && etab.fields.Qualite_dirigeant) || auteur;
    }
    return auteur;
  };
  const champsHab = {
    Cle_habilitation: cle, Jeton: jeton, Email_compte: mail, Qualite: qualite, Actif: true,
    Numero_affaire: affaire.fields.Numero || "",
    Prenom: (personne && personne.fields.Prenom) || "", NOM: (personne && personne.fields.NOM) || "",
    Etape: affaire.fields.Etat || "",
    Nom_affaire: [designationAuteur(affaire.fields.Auteur_poursuites || ""), nomPoursuivi].filter(Boolean).join(" c/ "),
    Section: section ? section.fields.Structure || "" : "",
    Email_section: section ? section.fields.Email || "" : "",
    // Motif des poursuites de l'en-tête public : libellé du catalogue
    // « Motif » et résumé des faits, copiés comme le reste de la zone.
    Motif_affaire: (affaire.fields.Categorie_faits
      ? store.champ("Catalogues", affaire.fields.Categorie_faits, "Libelle") : "") || "",
    Resume_affaire: affaire.fields.Resume_faits || "",
    // Carte 175 : sens de la décision de l'en-tête public (main ou calcul).
    Sens_decision: sensDecision(store, affaire),
    // Carte 142 : l'expiration accompagne la ligne publique (valeur figée).
    DateExpiration: expiration || null,
  };
  if (hab) actions.push(["UpdateRecord", "Pub_Habilitations", hab.id, champsHab]);
  else actions.push(["AddRecord", "Pub_Habilitations", null, champsHab]);

  // Lignes voulues : la même source (etatPublicSuivi) sert la publication
  // et la resynchronisation silencieuse — pas de divergence entre gestes.
  const audience = AUDIENCES_PUB.includes(qualite) ? qualite : "Mis en cause";
  const { evts, docs } = etatPublicSuivi(store, affaire, personne, { cle, jeton, mail, audience });
  // Piège Grist 1.7 : un attachement vit tant qu'une cellule le
  // référence ; la dernière référence disparue (pièce supprimée,
  // fichier remplacé, retrait des orphelins), il est effacé et toute
  // copie de référence ["L", id] devient pendante — téléchargement 404
  // pour tout le monde, propriétaire compris (« file not available on
  // site » dans l'interface). Chaque ligne Pub_Documents reçoit donc une
  // copie fraîchement téléversée, indépendante de la pièce source.
  // Limite assumée : un fichier source remplacé sans autre changement
  // de ligne n'est rattrapé que par la vérification de validité de la
  // resynchronisation (verifieFichiersPublies) ou par la
  // resynchronisation manuelle.
  for (const doc of docs) {
    if (Array.isArray(doc.Fichier) && typeof doc.Fichier[1] === "number") {
      doc.Fichier = ["L", await api.copieFichier(doc.Fichier[1])];
    }
  }
  if (evts.length) actions.push(["BulkAddRecord", "Pub_Evenements", evts.map(() => null), enColonnes(evts)]);
  if (docs.length) actions.push(["BulkAddRecord", "Pub_Documents", docs.map(() => null), enColonnes(docs)]);

  // Courriel du secrétariat : repli global de la vue publique (le courriel
  // spécifique à la section suit chaque ligne d'habilitation).
  const courriel = section ? section.fields.Email || "" : "";
  if (courriel) {
    const ligne = store.table("Pub_Parametres").find((r) => r.fields.Cle === "courriel");
    if (ligne) actions.push(["UpdateRecord", "Pub_Parametres", ligne.id, { Valeur: courriel }]);
    else actions.push(["AddRecord", "Pub_Parametres", null, { Cle: "courriel", Valeur: courriel }]);
  }
  return actions;
}

// Lignes publiques voulues pour une habilitation : les événements (étapes
// de la voie, actes, séances) et les documents communicables — les actes
// au moins signés ET les pièces actives du dossier (le PV de fraude, les
// pièces du dirigeant...), chacun filtré par son audience (la victime ne
// voit que ce qui lui est explicitement destiné). Le fichier suit la
// ligne : téléchargeable dans l'espace. Publication et resynchronisation
// lisent la même source : chacun voit toujours ce que la copie dit.
const CLES_LIGNE_EVT = ["Cle_habilitation", "Jeton", "Email_compte", "Actif", "Date", "Titre", "Detail", "Etape", "Type", "Ordre"];
// « Fichier » est exclu de la comparaison de resynchronisation : la
// publication re-téléverse une copie fraîche à chaque geste (nouvel
// identifiant d'attachement à chaque fois), comparer les identifiants
// ferait boucler la resync à chaque ouverture de fiche. La santé des
// fichiers publiés se vérifie à part (verifieFichiersPublies).
const CLES_LIGNE_DOC = ["Cle_habilitation", "Jeton", "Email_compte", "Actif", "Nom", "Objet", "Categorie", "Statut", "Date"];

// Alignement des représentations pour la comparaison de resynchronisation :
// le store normalise les dates en ISO (« 2026-12-03 »), la relecture REST
// les renvoie en secondes écoulées (1796256000). Sans cet alignement, la
// signature d'une ligne datée ne converge jamais : la resync trouvait un
// écart à chaque passage et republicait en boucle tant que la fiche restait
// ouverte — nouvelles copies de fichiers à chaque tour, lignes publiques
// remplacées en continu, et l'espace public voyait ses références devenir
// caduques en quelques secondes (aperçus et téléchargements en 404).
function valeurComparable(cle, v) {
  if (cle === "Date" && typeof v === "number" && v > 0) {
    return new Date(v * 1000).toISOString().slice(0, 10);
  }
  return v === undefined ? null : v;
}

function etatPublicSuivi(store, affaire, personne, { cle, jeton, mail, audience }) {
  // Événements : les étapes de la voie (le chemin), les actes (le parcouru),
  // les séances de l'affaire (l'audience, tenue ou à venir).
  const voie = affaire.fields.Voie_procedure;
  const etapes = store.table("Etapes").filter((e) => e.fields.Voie === voie)
    .sort((a, b) => (a.fields.Ordre || 0) - (b.fields.Ordre || 0));
  const etapeDeclenchee = (type) => {
    const m = etapes.filter((e) => e.fields.Acte_declencheur === type);
    return m.length ? m[m.length - 1] : null;
  };
  const evts = [];
  for (const e of etapes) {
    evts.push({ Cle_habilitation: cle, Jeton: jeton, Email_compte: mail, Actif: true, Date: null,
      Titre: e.fields.Libelle || "", Detail: "", Etape: e.fields.Libelle || "",
      Type: "etape", Ordre: e.fields.Ordre || 0 });
  }
  for (const a of store.actes(affaire.id)) {
    const eta = etapeDeclenchee(a.fields.Type);
    evts.push({ Cle_habilitation: cle, Jeton: jeton, Email_compte: mail, Actif: true, Date: a.fields.Date || null,
      Titre: a.fields.Type || "", Detail: a.fields.Objet || "",
      Etape: eta ? eta.fields.Libelle : "", Type: "acte", Ordre: eta ? eta.fields.Ordre : 999 });
  }
  for (const s of store.seances().filter((s) =>
    Array.isArray(s.fields.Affaires) && s.fields.Affaires.includes(affaire.id))) {
    const eta = etapeDeclenchee("Séance");
    evts.push({ Cle_habilitation: cle, Jeton: jeton, Email_compte: mail, Actif: true, Date: s.fields.Date || null,
      Titre: "Séance d'examen",
      Detail: [s.fields.Heure, s.fields.Lieu].filter(Boolean).join(" — "),
      Etape: eta ? eta.fields.Libelle : "", Type: "seance", Ordre: eta ? eta.fields.Ordre : 500 });
  }
  // Documents communicables : les actes au moins signés (Signé, Envoyé)
  // dont l'audience couvre l'accès, puis les pièces actives du dossier
  // relevant de la même audience. Le fichier suit chaque ligne : le
  // téléchargement vit dans l'espace, la frontière reste l'audience,
  // réglée pièce par pièce ou document par document.
  const docs = store.documents(affaire.id)
    .filter((d) => ["Signé", "Envoyé"].includes(d.fields.Statut))
    .map((d) => {
      const trame = store.parId("Trames", d.fields.Trame) || { fields: {} };
      const format = store.parId("Formats", trame.fields.Format) || { fields: {} };
      return {
        Cle_habilitation: cle, Jeton: jeton, Email_compte: mail, Actif: true,
        Nom: trame.fields.Nom || "Document", Objet: trame.fields.Objet || "",
        Categorie: format.fields.Nom || "", Statut: d.fields.Statut || "", Date: d.fields.Date || null,
        Fichier: d.fields.Fichier || null,
        audiences: audienceEffective(d.fields, trame.fields.Audience_defaut),
      };
    })
    .filter((d) => d.audiences.includes(audience))
    .map(({ audiences, ...d }) => d);
  for (const p of store.pieces(affaire.id)) {
    if (!audienceEffective(p.fields, null).includes(audience)) continue;
    docs.push({
      Cle_habilitation: cle, Jeton: jeton, Email_compte: mail, Actif: true,
      Nom: p.fields.Designation || "Pièce",
      Objet: "Pièce du dossier" + (p.fields.Dossier ? " — " + p.fields.Dossier : ""),
      Categorie: p.fields.Nature || "Pièce",
      Statut: "Pièce du dossier",
      Date: p.fields.Date_piece || null,
      Fichier: p.fields.Fichier || null,
    });
  }
  return { evts, docs };
}

// Resynchronisation silencieuse : à l'ouverture de la fiche, chaque suivi
// actif de l'affaire se compare à sa copie publique (événements, documents,
// pièces, étape) et se république à l'identique si un écart existe — sans
// modale ni annonce. Le geste manuel (« Resynchroniser ») reste possible.
export async function resynchroniseSuivisActifs(affaire, ctx) {
  const { store } = ctx;
  for (const acces of store.table("Suivi_Acces")
      .filter((a) => a.fields.Affaire === affaire.id && a.fields.Actif && a.fields.Jeton)) {
    // Carte 142 : un suivi expiré ne se re-publie pas — son espace
    // public est retiré au lieu d'être resynchronisé.
    if (etatSuivi(acces) === "expire") {
      await depublieSuiviExpire(acces, ctx).catch(() => {});
      continue;
    }
    const cle = acces.fields.Cle_habilitation;
    const jeton = acces.fields.Jeton;
    const personne = store.parId("Personnes", acces.fields.Personne) || { fields: {} };
    const audience = AUDIENCES_PUB.includes(acces.fields.Qualite) ? acces.fields.Qualite : "Mis en cause";
    const voulu = etatPublicSuivi(store, affaire, personne,
      { cle, jeton, mail: acces.fields.Email_compte || "", audience });
    // La comparaison se fait sur les lignes réelles de l'API, pas sur le
    // cache du store : applique ne recharge pas le store, et le cache
    // resterait périmé d'une ouverture à l'autre (la resync se serait
    // rejouée à chaque ouverture de fiche).
    // Les deux côtés sont normalisés sur les mêmes clés (les lignes
    // voulues portent le champ Fichier source, jamais comparé — cf.
    // CLES_LIGNE_DOC) : sans cela, un objet plus riche d'un côté que de
    // l'autre ferait diverger la comparaison à chaque ouverture.
    const pareil = async (table, lignes, cles) => {
      const sig = (l) => JSON.stringify(Object.fromEntries(
        cles.map((c) => [c, valeurComparable(c, l[c])])));
      const attendu = lignes.map(sig).sort().join("|");
      const existant = (await ctx.api.list(table))
        .filter((r) => r.fields.Cle_habilitation === cle)
        .map((r) => sig(r.fields))
        .sort().join("|");
      return attendu === existant;
    };
    const hab = (await ctx.api.list("Pub_Habilitations")).find((r) => r.fields.Cle_habilitation === cle);
    // L'en-tête public porte aussi le motif des poursuites : un libellé
    // ou un résumé modifié dans l'affaire déclenche la republication.
    const motifVoulu = (affaire.fields.Categorie_faits
      ? store.champ("Catalogues", affaire.fields.Categorie_faits, "Libelle") : "") || "";
    const habOk = hab && hab.fields.Actif === true &&
      String(hab.fields.Etape || "") === String(affaire.fields.Etat || "") &&
      String(hab.fields.Motif_affaire || "") === String(motifVoulu) &&
      String(hab.fields.Resume_affaire || "") === String(affaire.fields.Resume_faits || "") &&
      String(hab.fields.Sens_decision || "") === String(sensDecision(store, affaire));
    if (await pareil("Pub_Evenements", voulu.evts, CLES_LIGNE_EVT) &&
        await pareil("Pub_Documents", voulu.docs, CLES_LIGNE_DOC) && habOk) {
      // Lignes identiques : reste la validité des fichiers publiés, gérée
      // à part car la comparaison ignore le champ Fichier (identifiants
      // neufs à chaque publication).
      const reparation = await verifieFichiersPublies(ctx, cle, voulu.docs).catch(() => "republier");
      if (reparation !== "republier") {
        if (reparation === "repare") {
          try {
            await ctx.api.create("Suivi_Journal", {
              Date: new Date().toISOString(), Action: "resynchronisation",
              Cle_habilitation: cle, Succes: true,
              Detail: "Fichier publié inaccessible : copie refaite à l'ouverture de la fiche.",
            });
          } catch { /* la journalisation ne doit jamais casser le geste */ }
        }
        continue;
      }
    }
    await ctx.api.applique(await actionsPubliques(store, affaire, personne,
      { cle, jeton, mail: acces.fields.Email_compte || "", qualite: acces.fields.Qualite || "", actif: true,
        expiration: acces.fields.DateExpiration || null }, ctx.api));
    try {
      await ctx.api.create("Suivi_Journal", {
        Date: new Date().toISOString(), Action: "resynchronisation",
        Cle_habilitation: cle, Succes: true,
        Detail: "Mise à jour automatique à l'ouverture de la fiche.",
      });
    } catch { /* la journalisation ne doit jamais casser le geste */ }
  }
}

// Validité des fichiers publiés : chaque ligne Pub_Documents de la clé
// qui porte un fichier doit rester téléchargeable (fetch HEAD sur l'URL
// de téléchargement de SA pièce). La comparaison de lignes ignore le
// champ Fichier, donc la santé des attachements se vérifie ici. En cas
// d'échec : re-téléversement d'une copie depuis la source repérée par
// la signature de la ligne, puis UpdateRecord de la ligne seule — pas
// de republication complète. Renvoie "ok" (rien à faire), "repare" (au
// moins une copie refaite) ou "republier" (une ligne ne correspond plus
// à aucune source : la republication complète la recréera avec une
// copie fraîche). Limite assumée : un fichier source remplacé sans
// autre changement de ligne n'est détecté que si l'ancienne copie cesse
// d'être téléchargeable, ou par la resynchronisation manuelle.
async function verifieFichiersPublies(ctx, cle, docsVoulus) {
  const sigDoc = (d) => JSON.stringify(Object.fromEntries(
    CLES_LIGNE_DOC.map((c) => [c, valeurComparable(c, d[c])])));
  const sources = new Map();
  for (const d of docsVoulus) {
    const k = sigDoc(d);
    if (!sources.has(k) && Array.isArray(d.Fichier) && typeof d.Fichier[1] === "number") {
      sources.set(k, d.Fichier[1]);
    }
  }
  let etat = "ok";
  const existantes = (await ctx.api.list("Pub_Documents"))
    .filter((r) => r.fields.Cle_habilitation === cle);
  for (const r of existantes) {
    const ids = Array.isArray(r.fields.Fichier)
      ? r.fields.Fichier.filter((v) => typeof v === "number") : [];
    for (const id of ids) {
      const url = ctx.api.urlFichier(id);
      let sain = false;
      if (url) {
        // HEAD d'abord (léger) ; les URL blob: du mode démo rejettent la
        // méthode HEAD (« Failed to fetch ») : repli GET sans lecture du
        // corps, qui vérifie la même téléchargeabilité.
        try { sain = (await fetch(url, { method: "HEAD" })).ok; }
        catch {
          try {
            const rep = await fetch(url);
            sain = rep.ok;
            if (rep.body) await rep.body.cancel().catch(() => {});
          } catch { sain = false; }
        }
      }
      if (sain) continue;
      const idSource = sources.get(sigDoc(r.fields));
      if (typeof idSource !== "number") return "republier";
      const nouveau = await ctx.api.copieFichier(idSource);
      await ctx.api.applique([["UpdateRecord", "Pub_Documents", r.id,
        { Fichier: ["L", nouveau] }]]);
      etat = "repare";
    }
  }
  return etat;
}

/* ---- Dépôts en ligne : la quarantaine du secrétariat ---- */

// Les pièces déposées depuis l'espace public arrivent dans la table
// Jetons des suivis actifs de l'affaire. Le share du dépôt en ligne
// accepte toute création : les règles ACL du document sont inertes pour
// les accès par share (constaté d'implémentation, carte 141), la
// quarantaine back-office est donc le vrai filtre. Ce test signale les
// dépôts faits hors d'un lien de suivi valide (jeton forgé, suivi
// révoqué depuis) : ils restent communicables, mais en connaissance
// de cause.
function jetonsSuivisActifs(affaire, ctx) {
  return new Set(ctx.store.table("Suivi_Acces")
    .filter((s) => s.fields.Affaire === affaire.id && s.fields.Actif && s.fields.Jeton && etatSuivi(s) === "actif")
    .map((s) => String(s.fields.Jeton)));
}

// Depots : le share publié ne donne que la création de lignes, jamais
// la lecture, et cette carte est la seule porte. Le secrétariat examine
// chaque dépôt puis décide : communiquer la pièce au dossier (copie en
// Pieces avec audience de publication, puis resynchronisation des
// suivis actifs) ou l'écarter. Rien ne paraît dans l'espace des
// personnes concernées tant que la communication n'a pas eu lieu.
function carteDepots(affaire, ctx) {
  const { store } = ctx;
  const numero = String(affaire.fields.Numero || "");
  const depots = store.table("Depots")
    .filter((d) => String(d.fields.Numero || "") === numero)
    .sort((a, b) => b.id - a.id);
  const carte = h("section", { class: "carte", id: "carte-depots" });
  carte.append(h("h3", { class: "titre-bloc" }, "Dépôts en ligne"));
  carte.append(h("p", { class: "muted petit" },
    "Pièces reçues depuis l'espace public. Chaque dépôt reste en quarantaine : rien ne rejoint le dossier sans votre geste."));
  if (!depots.length) {
    carte.append(h("p", { class: "vide" }, "Aucun dépôt pour cette affaire."));
    return carte;
  }
  carte.append(h("table", { class: "tableau" },
    h("thead", {}, h("tr", {},
      h("th", {}, "Pièce"), h("th", {}, "Déposé par"), h("th", {}, "Reçu le"),
      h("th", {}, "Statut"), h("th", { class: "sr-only", scope: "col" }, "Actions"))),
    h("tbody", {}, ...depots.map((d) => rangeeDepot(affaire, d, ctx)))));
  return carte;
}

function rangeeDepot(affaire, d, ctx) {
  const { store } = ctx;
  const f = d.fields;
  const jetonConnu = jetonsSuivisActifs(affaire, ctx).has(String(f.Jeton || ""));
  const ids = store.idsFichier(d);
  const enAttente = String(f.Statut || "") === STATUTS_DEPOT[0] || !f.Statut;
  const badge = String(f.Statut || "") === "Communiquée"
    ? h("span", { class: "badge badge-vert" }, "communiquée")
    : String(f.Statut || "") === "Écartée"
      ? h("span", { class: "badge badge-neutre" }, "écartée")
      : h("span", { class: "badge badge-bleu" }, "à examiner");
  const cellules = [
    h("td", {},
      h("p", { style: "margin:0" }, f.Nom || "Pièce déposée"),
      ids.length
        ? h("a", {
            class: "muted petit",
            href: ctx.api.urlFichier(ids[0]), target: "_blank", rel: "noopener",
          }, "ouvrir le fichier" + (store.tailleFichier(ids[0]) ? " (" + store.tailleFichier(ids[0]) + ")" : ""))
        : null,
      f.Commentaire ? h("p", { class: "muted petit", style: "margin:2px 0 0" }, f.Commentaire) : null),
    h("td", {}, f.Qualite || "—",
      jetonConnu ? null : h("span", {
        class: "badge badge-orange", style: "margin-left:0.5rem",
        title: "Le jeton de ce dépôt ne correspond à aucun suivi actif de l'affaire : dépôt fait hors d'un lien de suivi valide (ou suivi révoqué depuis). Vérifiez avant de communiquer.",
      }, "jeton non reconnu")),
    h("td", {}, fmtDate(f.Date)),
    h("td", {}, badge),
  ];
  const actions = [];
  if (enAttente) {
    actions.push(
      h("button", {
        class: "btn btn-petit",
        title: "Copier la pièce au dossier et la publier aux audiences choisies",
        onclick: () => communiqueDepot(affaire, d, ctx),
      }, icone("check"), "Communiquer"),
      h("button", {
        class: "btn btn-petit btn-secondaire",
        title: "Écarter le dépôt (journal interne, sans publication)",
        onclick: () => ecarteDepot(affaire, d, ctx),
      }, icone("corbeille"), "Écarter"));
  }
  cellules.push(h("td", {}, ...actions));
  return h("tr", {}, ...cellules);
}

// Communication au dossier : la pièce devient une ligne Pieces (même
// fichier, dossier « Dépôts en ligne ») avec l'audience de publication
// choisie ; le dépôt passe à « Communiquée » et les suivis actifs sont
// resynchronisés pour publier la pièce aux audiences concernées.
function communiqueDepot(affaire, d, ctx) {
  const casesAudience = AUDIENCES_PUB.map((a) => {
    const c = h("input", { type: "checkbox", value: a });
    c.checked = a === "Membre de la section";
    return c;
  });
  const zoneAudience = h("div", { style: "display:flex;flex-wrap:wrap;gap:0.35rem 1rem" },
    ...AUDIENCES_PUB.map((a, i) => h("label", { style: "display:flex;gap:0.35rem;align-items:center" },
      casesAudience[i], h("span", { class: "petit" }, a))));
  const inpDesignation = h("input", { type: "text", value: d.fields.Nom || "" });
  const jetonConnu = jetonsSuivisActifs(affaire, ctx).has(String(d.fields.Jeton || ""));
  modal("Communiquer le dépôt — " + (d.fields.Nom || ""), h("form", {},
    champLibelle("Désignation au bordereau", inpDesignation),
    champLibelle("Audience (visible dans l'espace de suivi)", zoneAudience),
    jetonConnu ? null : h("p", { class: "petit" },
      h("span", { class: "badge badge-orange" }, "jeton non reconnu"),
      " Le jeton de ce dépôt ne correspond à aucun suivi actif de l'affaire : ce dépôt n'a pas été fait depuis un lien de suivi valide. Vérifiez la pièce avant de la communiquer."),
    h("p", { class: "muted petit" },
      "La pièce rejoint le dossier (dossier « Dépôts en ligne ») et paraît dans l'espace de suivi des audiences cochées, après resynchronisation.")), [{
    libelle: "Communiquer",
    fait: async () => {
      const audiences = casesAudience.filter((c) => c.checked).map((c) => c.value);
      if (!audiences.length) throw new Error("Choisissez au moins une audience.");
      // Copie fraîche du fichier du dépôt : la pièce communiquée
      // doit posséder son propre attachement, indépendant de la ligne
      // Depots (sinon la suppression du dépôt entraînerait celle du
      // fichier, et 404 pour les lecteurs publics une fois publiée,
      // « file not available on site » dans l'interface).
      const refSource = d.fields.Fichier;
      const idSource = Array.isArray(refSource) && typeof refSource[1] === "number" ? refSource[1] : null;
      await ctx.api.create("Pieces", {
        Affaire: affaire.id,
        Designation: inpDesignation.value.trim() || d.fields.Nom || "Pièce déposée en ligne",
        Dossier: "Dépôts en ligne",
        Date_piece: d.fields.Date || aujourdhui(),
        Fichier: idSource ? ["L", await ctx.api.copieFichier(idSource)] : null,
        Audience: ["L", ...audiences],
      });
      await ctx.api.update("Depots", d.id, { Statut: "Communiquée" });
      await ctx.recharge();
      await resynchroniseSuivisActifs(affaire, ctx).catch(() => {});
      annonce("Dépôt communiqué au dossier et publié aux audiences choisies.");
    },
  }]);
}

// Écartement : le dépôt reste tracé (statut « Écartée », note
// facultative) mais n'est ni copié au dossier ni publié.
function ecarteDepot(affaire, d, ctx) {
  const inpNote = h("textarea", { rows: "2", placeholder: "Facultatif : motif de l'écartement (journal interne)." });
  modal("Écarter le dépôt — " + (d.fields.Nom || ""), h("form", {},
    champLibelle("Note", inpNote),
    h("p", { class: "muted petit" },
      "Le dépôt n'est ni copié au dossier ni publié. Il reste visible ici pour la traçabilité.")), [{
    libelle: "Écarter",
    fait: async () => {
      await ctx.api.update("Depots", d.id, {
        Statut: "Écartée",
        Commentaire: inpNote.value.trim() || d.fields.Commentaire || null,
      });
      await ctx.recharge();
      annonce("Dépôt écarté.");
    },
  }]);
}

/* ---- Recours : les recours formés contre les décisions définitives ---- */

// Seules les décisions qui prononcent une sanction ou l'abandon des
// poursuites se contestent (estSusceptibleDeRecours) : ni un classement,
// ni une relaxe, ni une décision interlocutoire, ni une ordonnance. Un
// recours en cours maintient l'affaire dans la file (état « Appel ») et
// suspend l'archivage automatique (formules du schéma).
function carteRecours(affaire, ctx) {
  const { store } = ctx;
  const role = roleActif();
  const recours = store.table("Recours").filter((r) => r.fields.Affaire === affaire.id);
  const recourables = store.decisions(affaire.id).filter((d) => estSusceptibleDeRecours(d.fields));
  const carte = h("section", { class: "carte", id: "carte-recours" });
  carte.append(h("h3", { class: "titre-bloc" }, "Recours"));
  if (!recours.length) {
    carte.append(h("p", { class: "muted petit" }, recourables.length
      ? "Aucun recours formé. La décision qui prononce une sanction (ou l'abandon des poursuites) peut être déférée au CNESER ou au juge administratif."
      : "Aucun recours ouvert : classement, relaxe et décision interlocutoire ne se contestent pas."));
  } else {
    carte.append(h("table", { class: "tableau" },
      h("thead", {}, h("tr", {},
        h("th", {}, "Juridiction"), h("th", {}, "Type"), h("th", {}, "Introduit le"), h("th", {}, "Issue"),
        h("th", { class: "sr-only", scope: "col" }, "Actions"))),
      h("tbody", {}, ...recours.map((r) => rangeeRecours(affaire, r, ctx)))));
  }
  if (role.ecriture && recourables.length) {
    carte.append(h("div", { style: "margin-top:0.6rem" },
      h("button", {
        class: "btn btn-secondaire btn-petit", id: "btn-nouveau-recours",
        title: "Enregistrer un recours formé contre la décision",
        onclick: () => formeRecours(affaire, null, ctx),
      }, icone("plus"), "Enregistrer un recours")));
  }
  return carte;
}

// Statut d'une décision, en badge : « Définitive » quand elle n'est plus
// susceptible de recours (délai d'appel écoulé sans recours, ou recours
// jugé), « Non définitive » sinon. Une décision non susceptible (relaxe,
// classement, interlocutoire) est définitive d'emblée.
function badgeStatutDecision(d, store) {
  if (!estSusceptibleDeRecours(d.fields)) return h("span", { class: "badge badge-vert" }, "Définitive");
  // Carte 117 : le formulaire écrit « En cours » (et une ligne ancienne
  // peut laisser l'issue vide) — les deux maintiennent la décision non
  // définitive. Dès qu'un recours est jugé (issue autre qu'« En cours »),
  // la décision devient définitive, sans attendre la fin du délai d'appel.
  const recours = store.table("Recours").filter((r) => r.fields.Decision === d.id);
  const enCours = recours.some((r) => String(r.fields.Issue || "En cours").trim() === "En cours");
  if (enCours) return h("span", { class: "badge badge-orange" }, "Non définitive");
  if (recours.length) return h("span", { class: "badge badge-vert" }, "Définitive");
  const fin = String(d.fields.Fin_delai_appel || "").slice(0, 10);
  return fin && fin <= aujourdhui()
    ? h("span", { class: "badge badge-vert" }, "Définitive")
    : h("span", { class: "badge badge-orange" }, "Non définitive");
}

// Carte 175 : sens de la décision montré dans l'espace public de suivi.
// Calculé depuis la dernière décision qui juge le fond (sanction ou issue
// de procédure) ; une affaire jointe lit la décision de son affaire de
// tête, comme la carte Décisions.
export function sensDecisionAuto(store, affaire) {
  const jonction = jonctionDeAffaire(store, affaire);
  const tete = jonction ? affairesDeJonctionV3(store, jonction)[0] : null;
  const source = tete && Number(tete.id) !== Number(affaire.id) ? tete : affaire;
  const decs = store.decisions(source.id);
  if (!decs.length) return "";
  const deFond = decs.filter((d) => d.fields.Nature === "Sanction" || d.fields.Nature === "Issue de procédure");
  const retenue = deFond.length ? deFond : decs;
  const d = retenue[retenue.length - 1];
  if (d.fields.Nature === "Sanction") {
    const sanction = d.fields.Sanction ? store.libelleCatalogue(d.fields.Sanction) : (d.fields.Autre_issue || "");
    return ("Sanction" + (sanction ? " : " + sanction : ""))
      + (d.fields.Duree_sanction ? " (" + d.fields.Duree_sanction + ")" : "")
      + (d.fields.Sursis ? ", avec sursis" : "");
  }
  if (d.fields.Nature === "Issue de procédure") return d.fields.Autre_issue || "Issue de procédure";
  return libelleDecision(store, d);
}

// Le sens publié : la main du secrétaire (colonne Sens_decision de
// l'affaire) prime sur le calcul automatique.
export function sensDecision(store, affaire) {
  return String(affaire.fields.Sens_decision || "").trim() || sensDecisionAuto(store, affaire);
}

function libelleDecision(store, d) {
  const sanction = d.fields.Sanction ? store.libelleCatalogue(d.fields.Sanction) : "";
  return (d.fields.Nature || "Décision") + (sanction ? " — " + sanction : d.fields.Autre_issue ? " — " + d.fields.Autre_issue : "");
}

function rangeeRecours(affaire, r, ctx) {
  const role = roleActif();
  const actions = [];
  if (role.ecriture) actions.push(
    h("button", {
      class: "btn btn-petit btn-secondaire",
      "aria-label": "Modifier le recours",
      onclick: () => formeRecours(affaire, r, ctx),
    }, icone("crayon"), "Modifier"),
    h("button", {
      class: "btn btn-petit btn-secondaire btn-icone", type: "button",
      title: "Supprimer ce recours",
      "aria-label": "Supprimer ce recours",
      onclick: () => supprimeRecours(r, ctx),
    }, icone("corbeille")));
  return h("tr", {},
    h("td", {}, r.fields.Juridiction || "—"),
    h("td", {}, r.fields.Type_de_recours || "—"),
    h("td", {}, fmtDate(r.fields.Date_d_introduction)),
    h("td", {}, r.fields.Issue || "En cours"),
    h("td", { style: "white-space:nowrap" }, ...actions));
}

function formeRecours(affaire, recours, ctx) {
  const { store } = ctx;
  const recourables = store.decisions(affaire.id).filter((d) => estSusceptibleDeRecours(d.fields));
  const selDecision = h("select", { name: "decision", required: true },
    h("option", { value: "" }, "— choisir —"),
    ...recourables.map((d) => h("option", { value: String(d.id) }, libelleDecision(store, d))));
  const selJuridiction = h("select", { name: "juridiction" },
    ...JURIDICTIONS.map((j) => h("option", { value: j }, j)));
  const selType = h("select", { name: "type" },
    ...TYPES_RECOURS.map((t) => h("option", { value: t }, t)));
  const inpDate = h("input", { type: "date", name: "date", value: aujourdhui() });
  const selIssue = h("select", { name: "issue" },
    ...ISSUES_RECOURS.map((i) => h("option", { value: i }, i)));
  const inpObs = h("textarea", { name: "observations", rows: "2", style: "width:100%" });
  if (recours) {
    if (recours.fields.Decision) selDecision.value = String(recours.fields.Decision);
    if (recours.fields.Juridiction && JURIDICTIONS.includes(recours.fields.Juridiction)) selJuridiction.value = recours.fields.Juridiction;
    if (recours.fields.Type_de_recours && TYPES_RECOURS.includes(recours.fields.Type_de_recours)) selType.value = recours.fields.Type_de_recours;
    inpDate.value = recours.fields.Date_d_introduction || aujourdhui();
    if (recours.fields.Issue && ISSUES_RECOURS.includes(recours.fields.Issue)) selIssue.value = recours.fields.Issue;
    inpObs.value = recours.fields.Observations || "";
  }
  const corps = h("form", {},
    champLibelle("Décision contestée", selDecision),
    champLibelle("Juridiction", selJuridiction),
    champLibelle("Type de recours", selType),
    champLibelle("Date d'introduction", inpDate),
    champLibelle("Issue", selIssue),
    champLibelle("Observations", inpObs));
  modal(recours ? "Modifier le recours" : "Enregistrer un recours", corps, [{
    // Audit ergonomie : meme libelle en creation et en edition.
    libelle: "Enregistrer le recours",
    fait: async () => {
      if (!selDecision.value) throw new Error("Choisir la décision contestée.");
      const champs = {
        Affaire: affaire.id,
        Decision: Number(selDecision.value),
        Juridiction: selJuridiction.value,
        Type_de_recours: selType.value,
        Date_d_introduction: inpDate.value || null,
        Issue: selIssue.value,
        Observations: inpObs.value.trim(),
      };
      if (recours) await ctx.api.update("Recours", recours.id, champs);
      else await ctx.api.create("Recours", champs);
      await ctx.recharge();
      annonce(recours ? "Recours enregistré." : "Recours enregistré : l'affaire vit son appel.");
    },
  }]);
}

function supprimeRecours(recours, ctx) {
  modal("Supprimer le recours",
    h("p", { style: "margin-top:0" },
      "Le recours " + (recours.fields.Type_de_recours || "") + " devant " + (recours.fields.Juridiction || "la juridiction saisie") +
      " va être supprimé de l'affaire. Cette action est irréversible."),
    [{
      libelle: "Supprimer définitivement",
      fait: async () => {
        await ctx.api.applique([["BulkRemoveRecord", "Recours", [recours.id]]]);
        await ctx.recharge();
        annonce("Recours supprimé.");
      },
    }]);
}

/* ---- Commission de l'affaire : composer la formation, la rattacher à une séance ---- */

// Séances d'examen de l'affaire : celles que les actes relient (un acte
// porteur de séance vaut rattachement au rôle de la séance). Ordre
// passé → futur, la règle des files chronologiques.
function seancesExamen(affaire, store) {
  const ids = new Set();
  for (const a of store.actes(affaire.id)) {
    if (a.fields.Seance) ids.add(a.fields.Seance);
  }
  return [...ids].map((id) => store.seance(id)).filter(Boolean)
    .sort((x, y) => String(x.fields.Date || "").localeCompare(String(y.fields.Date || "")));
}

function seancesDeSection(sectionId, store) {
  return store.seances().filter((s) => s.fields.Section === sectionId);
}

function nomMembreCommission(store, id) {
  const m = store.parId("Membres", id);
  return m ? ((m.fields.Civilite || "") + " " + (m.fields.Prenom || "") + " " + (m.fields.NOM || "")).trim() : "—";
}

function carteCommission(affaire, ctx) {
  const { store } = ctx;
  const role = roleActif();
  const carte = h("section", { class: "carte", id: "carte-commission" });
  carte.append(h("h3", { class: "titre-bloc" }, "Commission"));
  const seances = seancesExamen(affaire, store);
  if (!seances.length) {
    carte.append(blocCompositionPrevue(affaire, ctx));
    carte.append(h("p", { class: "vide" },
      "Aucune séance d'examen : sa programmation reprend la composition prévue et règle la composition effective."));
    if (role.ecriture) {
      carte.append(h("button", {
        class: "btn btn-secondaire btn-petit", id: "btn-seance-examen",
        onclick: () => modalSeanceExamen(affaire, ctx),
      }, icone("plus"), "Programmer la séance d'examen"));
    }
    return carte;
  }
  for (const s of seances) carte.append(blocCommissionAffaire(affaire, s, ctx));
  if (role.ecriture) {
    const derniere = seances[seances.length - 1];
    carte.append(h("div", { style: "display:flex;gap:0.5rem;flex-wrap:wrap;margin-top:0.6rem" },
      h("button", {
        class: "btn btn-secondaire btn-petit", id: "btn-ajouter-membre",
        title: "Ajouter un membre à la commission de la séance du " + fmtDate(derniere.fields.Date),
        onclick: () => formeParticipation(derniere, affaire.id, ctx),
      }, icone("plus"), "Ajouter un membre à la commission"),
      h("button", {
        class: "btn btn-secondaire btn-petit",
        onclick: () => modalSeanceExamen(affaire, ctx),
      }, icone("plus"), "Programmer une autre séance")));
  }
  return carte;
}

// Composition prévue (table Compositions) : la commission de jugement
// se compose dès l'enregistrement de l'affaire, depuis une commission
// pré-enregistrée ou ad hoc. Elle reste modifiable tant qu'aucune séance
// n'est programmée ; la séance la matérialise en participations.
function blocCompositionPrevue(affaire, ctx) {
  const { store } = ctx;
  const role = roleActif();
  const lignes = store.table("Compositions").filter((c) => c.fields.Affaire === affaire.id && c.fields.Membre);
  const bloc = h("div", { id: "composition-prevue" });
  bloc.append(h("div", { style: "display:flex;align-items:baseline;gap:var(--es-2);margin:0.4rem 0;flex-wrap:wrap" },
    h("h4", { class: "titre-bloc", style: "margin:0" }, "Composition prévue"),
    lignes.length ? h("span", { class: "badge badge-neutre" },
      lignes.length + " membre" + (lignes.length > 1 ? "s" : "")) : null,
    lignes.length && lignes[0].fields.Source
      ? h("span", { class: "muted petit" }, "source : " + lignes[0].fields.Source) : null));
  if (!lignes.length) {
    bloc.append(h("p", { class: "muted petit", style: "margin:0.2rem 0" },
      "La composition se règle à l'enregistrement de l'affaire ou ci-dessous."));
  } else {
    bloc.append(h("table", { class: "tableau" },
      h("thead", {}, h("tr", {},
        h("th", {}, "Membre"), h("th", {}, "Rôle"),
        role.ecriture ? h("th", { class: "sr-only", scope: "col" }, "Actions") : null)),
      h("tbody", {}, ...lignes.map((c) => h("tr", {},
        h("td", {}, nomMembreCommission(store, c.fields.Membre)),
        h("td", {}, c.fields.Role || "—"),
        role.ecriture
          ? h("td", { style: "display:flex;gap:6px;justify-content:flex-end" },
              h("button", {
                class: "btn btn-petit btn-secondaire btn-icone", type: "button",
                title: "Retirer de la composition prévue",
                "aria-label": "Retirer " + nomMembreCommission(store, c.fields.Membre) + " de la composition prévue",
                onclick: async () => {
                  if (!await ctx.api.supprime("Compositions", c.id)) {
                    await ctx.api.update("Compositions", c.id, { Membre: null });
                  }
                  await ctx.recharge();
                },
              }, icone("corbeille")))
          : h("td", {}))))));
  }
  if (role.ecriture) {
    bloc.append(h("button", {
      class: "btn btn-secondaire btn-petit", style: "margin-top:0.4rem", id: "btn-ajouter-composition",
      onclick: () => formeCompositionPrevue(affaire, ctx),
    }, icone("plus"), "Ajouter un membre à la composition prévue"));
  }
  return bloc;
}

// Ajout d'une ligne à la composition prévue : la modale reste ouverte
// pour enchaîner les membres, comme la composition d'une séance.
function formeCompositionPrevue(affaire, ctx) {
  const { store } = ctx;
  const membresSection = store.membres(affaire.fields.Section);
  const deja = store.table("Compositions")
    .filter((c) => c.fields.Affaire === affaire.id)
    .map((c) => c.fields.Membre).filter(Boolean);
  const selM = h("select", { "aria-label": "Membre" },
    h("option", { value: "" }, "— choisir —"),
    ...membresSection.filter((m) => !deja.includes(m.id))
      .map((m) => h("option", { value: String(m.id) }, nomMembreCommission(store, m.id))));
  const selR = h("select", { "aria-label": "Rôle" },
    ...ROLES_PARTICIPATION.map((r) => h("option", { value: r }, r)));
  selR.value = "Membre";
  modal("Composition prévue — " + (affaire.fields.Numero || "affaire"),
    h("div", { style: "display:grid;gap:var(--es-2)" },
      champLibelle("Membre", selM),
      champLibelle("Rôle", selR),
      h("p", { class: "muted petit", style: "margin:0" },
        "La composition prévue précède la séance : programmer la séance la reprend telle quelle.")),
    [{
      libelle: "Ajouter",
      ferme: false,
      fait: async () => {
        if (!selM.value) throw new Error("Choisir un membre.");
        await ctx.api.create("Compositions", {
          Affaire: affaire.id, Membre: Number(selM.value), Role: selR.value, Source: "Ad hoc",
        });
        deja.push(Number(selM.value));
        selM.value = "";
        for (const o of [...selM.querySelectorAll("option")]) {
          if (o.value && deja.includes(Number(o.value))) o.remove();
        }
        await ctx.recharge();
        annonce("Membre ajouté à la composition prévue.");
      },
    }]);
}

function blocCommissionAffaire(affaire, seance, ctx) {
  const { store } = ctx;
  const role = roleActif();
  const parts = store.participations(seance.id, affaire.id).filter((p) => p.fields.Membre);
  const tete = h("div", { style: "display:flex;align-items:baseline;gap:var(--es-2);margin:0.9rem 0 0.4rem" },
    h("a", { href: "#/seance/" + seance.id },
      "Séance du " + fmtDate(seance.fields.Date) + (seance.fields.Type ? " — " + seance.fields.Type : "")),
    h("span", { class: "badge badge-neutre" },
      String(parts.length) + " membre" + (parts.length > 1 ? "s" : "")));
  const corps = h("div", {});
  if (!parts.length) {
    corps.append(h("p", { class: "vide" }, TYPES_SEANCE_COLLEGE.includes(seance.fields.Type)
      ? "Aucun membre : la commission n'est pas composée pour cette séance."
      : "Séance sans collège de jugement : la présence y est facultative."));
  } else {
    corps.append(h("table", { class: "tableau" },
      h("thead", {}, h("tr", {},
        h("th", {}, "Membre"), h("th", {}, "Rôle"), h("th", {}, "Présent"),
        h("th", {}, "Récusation"), h("th", { class: "sr-only", scope: "col" }, "Actions"))),
      h("tbody", {}, ...parts.map((p) => {
        const nom = nomMembreCommission(store, p.fields.Membre);
        return h("tr", {},
          h("td", {}, nom + (p.fields.Remplace
            ? " (remplace " + nomMembreCommission(store, p.fields.Remplace) + ")" : "")),
          h("td", {}, p.fields.Role || "—"),
          h("td", {}, p.fields.Present ? "oui" : "non"),
          h("td", {}, p.fields.Recusation || "—"),
          role.ecriture
            ? h("td", { style: "display:flex;gap:6px;justify-content:flex-end" },
              h("button", {
                class: "btn btn-petit btn-secondaire btn-icone", type: "button",
                title: "Modifier la participation",
                "aria-label": "Modifier la participation de " + nom,
                onclick: () => formeParticipation(seance, affaire.id, ctx, p),
              }, icone("crayon")),
              h("button", {
                class: "btn btn-petit btn-secondaire btn-icone", type: "button",
                title: "Supprimer la participation",
                "aria-label": "Supprimer la participation de " + nom,
                onclick: () => supprimeParticipation(ctx, p),
              }, icone("corbeille")))
            : h("td", {}));
      }))));
  }
  return h("div", {}, tete, corps);
}

/* ---- Jonction d'affaires : une décision commune à plusieurs dossiers ---- */

// La jonction à laquelle appartient une affaire (tête ou jointe), ou null.
function jonctionDeAffaire(store, affaire) {
  for (const j of store.table("Jonctions")) {
    if (affairesDeJonctionV3(store, j).some((a) => Number(a.id) === Number(affaire.id))) return j;
  }
  return null;
}

// Les affaires d'une jonction : la tête d'abord, puis les jointes, sans
// doublon. RefList Grist : ["L", id, id...] ; un tableau nu est accepté.
function affairesDeJonctionV3(store, jonction) {
  const brutes = jonction.fields.Affaires_jointes || [];
  const liste = Array.isArray(brutes) ? (brutes[0] === "L" ? brutes.slice(1) : brutes) : [];
  const ids = [Number(jonction.fields.Affaire_de_tete), ...liste.map(Number)];
  const vues = new Set();
  const out = [];
  for (const id of ids) {
    if (vues.has(id)) continue;
    vues.add(id);
    const a = store.parId("Affaires", id);
    if (a) out.push(a);
  }
  return out;
}

function carteJonction(affaire, ctx) {
  const { store } = ctx;
  const role = roleActif();
  const carte = h("section", { class: "carte", id: "carte-jonction" });
  carte.append(h("h3", { class: "titre-bloc" }, "Jonction d'affaires"));
  const jonction = jonctionDeAffaire(store, affaire);
  if (!jonction) {
    carte.append(h("p", { class: "vide" }, "Cette affaire est jugée seule."));
    if (role.ecriture) {
      carte.append(h("button", {
        class: "btn btn-secondaire btn-petit", id: "btn-joindre-affaire",
        onclick: () => modalJoindreAffaire(affaire, ctx),
      }, icone("lien"), "Joindre une affaire"));
    }
    return carte;
  }
  const groupe = affairesDeJonctionV3(store, jonction);
  const estTete = Number(jonction.fields.Affaire_de_tete) === Number(affaire.id);
  carte.append(h("p", { style: "margin:0.4rem 0 0.2rem" },
    estTete
      ? "Cette affaire est l'affaire de tête : la décision qu'elle porte juge aussi les affaires jointes."
      : "Cette affaire est jointe : elle est jugée par la décision commune, que rend l'affaire de tête."));
  const quand = jonction.fields.Date_de_la_jonction ? " — jonction du " + fmtDate(jonction.fields.Date_de_la_jonction) : "";
  const motif = jonction.fields.Motif ? " (" + jonction.fields.Motif + ")" : "";
  carte.append(h("p", { class: "muted petit", style: "margin:0 0 0.5rem" },
    "Affaires du groupe : " + groupe.map((a) => a.fields.Numero || "#" + a.id).join(", ") + quand + motif));
  const autres = groupe.filter((a) => Number(a.id) !== Number(affaire.id));
  if (autres.length) {
    carte.append(h("ul", { style: "list-style:none;padding:0;margin:0.3rem 0;display:grid;gap:4px" },
      ...autres.map((a) => h("li", { style: "display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap" },
        h("a", { href: "#/affaire/" + a.id },
          (a.fields.Numero || "#" + a.id) + " — " + (store.nomPersonne(a.fields.Poursuivi) || "poursuivi non renseigné")),
        (role.ecriture && estTete)
          ? h("button", {
              class: "btn btn-petit btn-secondaire", type: "button",
              title: "Déjoindre cette affaire",
              onclick: () => dejoigneAffaire(a, jonction, ctx),
            }, icone("fermer"), "Déjoindre")
          : null))));
  }
  if (role.ecriture) {
    carte.append(h("div", { style: "display:flex;gap:0.5rem;flex-wrap:wrap;margin-top:0.6rem" },
      estTete ? h("button", {
        class: "btn btn-secondaire btn-petit",
        onclick: () => modalJoindreAffaire(affaire, ctx),
      }, icone("lien"), "Joindre une autre affaire") : null,
      h("button", {
        class: "btn btn-secondaire btn-petit",
        onclick: () => defaitJonction(jonction, ctx),
      }, icone("corbeille"), "Défaire la jonction")));
  }
  return carte;
}

// Joindre une affaire : candidates de la même section, actives, libres
// (une affaire n'appartient qu'à une jonction à la fois).
function modalJoindreAffaire(affaire, ctx) {
  const { store } = ctx;
  const f = affaire.fields;
  const prises = new Set();
  for (const j of store.table("Jonctions")) {
    for (const a of affairesDeJonctionV3(store, j)) prises.add(Number(a.id));
  }
  const candidates = store.affaires().filter((a) =>
    Number(a.id) !== Number(affaire.id) &&
    !prises.has(Number(a.id)) &&
    a.fields.Section === f.Section &&
    !a.fields.Archivee);
  if (!candidates.length) {
    modal("Joindre une affaire",
      h("p", { style: "margin-top:0" },
        "Aucune autre affaire active de la même section n'est disponible pour une jonction."),
      []);
    return;
  }
  const sel = h("select", { required: true },
    ...candidates.map((a) => h("option", { value: String(a.id) },
      (a.fields.Numero || "#" + a.id) + " — " + (store.nomPersonne(a.fields.Poursuivi) || "sans nom"))));
  const inpDate = h("input", { type: "date", required: true });
  inpDate.value = aujourdhui();
  const inpMotif = h("input", { type: "text", autocomplete: "off", placeholder: "facultatif" });
  modal("Joindre une affaire",
    h("div", { style: "display:grid;gap:0.7rem" },
      h("p", { style: "margin:0" },
        "Les affaires seront jugées par une même décision, rendue par la présente affaire (affaire de tête). " +
        "La jonction est réversible : la défaire rend à chaque affaire son indépendance, la notification reste affaire par affaire."),
      champLibelle("Affaire à joindre", sel),
      champLibelle("Date de la jonction", inpDate),
      champLibelle("Motif", inpMotif)),
    [{
      libelle: "Joindre",
      fait: async () => {
        const cible = Number(sel.value);
        const existante = jonctionDeAffaire(store, affaire);
        if (existante) {
          const ids = affairesDeJonctionV3(store, existante).map((a) => Number(a.id));
          await ctx.api.update("Jonctions", existante.id, {
            Affaires_jointes: ["L", ...new Set([...ids, cible])],
          });
        } else {
          await ctx.api.create("Jonctions", {
            Affaire_de_tete: Number(affaire.id),
            Affaires_jointes: ["L", Number(affaire.id), cible],
            Date_de_la_jonction: inpDate.value || null,
            Motif: inpMotif.value || "",
          });
        }
        await ctx.recharge();
        annonce("Affaire jointe : une décision commune jugera les dossiers du groupe.");
      },
    }]);
}

// Déjoindre une affaire : elle quitte le groupe ; s'il ne reste que la
// tête, la jonction disparaît d'elle-même.
function dejoigneAffaire(a, jonction, ctx) {
  modal("Déjoindre " + (a.fields.Numero || "l'affaire"),
    h("p", { style: "margin-top:0" },
      "Cette affaire reprend son indépendance : elle ne sera plus jugée par la décision commune du groupe."),
    [{
      libelle: "Déjoindre",
      fait: async () => {
        const groupe = affairesDeJonctionV3(ctx.store, jonction).map((x) => Number(x.id));
        const restants = groupe.filter((id) => id !== Number(a.id));
        if (restants.length <= 1) {
          await ctx.api.supprime("Jonctions", jonction.id);
        } else {
          await ctx.api.update("Jonctions", jonction.id, { Affaires_jointes: ["L", ...restants] });
        }
        await ctx.recharge();
        annonce("Affaire déjointe.");
      },
    }]);
}

// Défaire la jonction : le groupe entier se dissout, chaque affaire
// reprend son indépendance (les décisions de la tête redeviennent siennes).
function defaitJonction(jonction, ctx) {
  modal("Défaire la jonction",
    h("div", {},
      h("p", { style: "margin-top:0" },
        "Le groupe se dissout : chaque affaire reprend son indépendance et ses décisions lui appartiennent à nouveau."),
      h("p", { class: "muted petit" },
        "La décision commune enregistrée reste à l'affaire de tête ; les affaires jointes repartent sans décision propre.")),
    [{
      libelle: "Défaire la jonction",
      fait: async () => {
        await ctx.api.supprime("Jonctions", jonction.id);
        await ctx.recharge();
        annonce("Jonction défaite.");
      },
    }]);
}

// Programmer la séance d'examen depuis la fiche : crée la séance, puis
// l'acte « Séance » qui rattache l'affaire (sans ce lien, la séance
// ignore ses affaires), puis ouvre la composition de la commission.
function modalSeanceExamen(affaire, ctx) {
  const { store } = ctx;
  const f = affaire.fields;
  const typeDefaut = partieTextes(f) === "ec"
    ? "Audience (enseignants-chercheurs)"
    : "Examen (usagers)";
  const types = [...new Set([...TYPES_SEANCE, ...store.seances().map((s) => s.fields.Type).filter(Boolean)])].sort();
  const selType = h("select", { required: true }, ...types.map((t) => h("option", { value: t }, t)));
  selType.value = typeDefaut;
  const inpDate = h("input", { type: "date", required: true });
  const inpHeure = h("input", { type: "time" });
  const inpLieu = h("input", { type: "text", autocomplete: "off" });
  const corps = h("div", { style: "display:grid;gap:0.7rem" },
    champLibelle("Type de séance", selType),
    champLibelle("Date", inpDate),
    champLibelle("Heure", inpHeure),
    champLibelle("Lieu", inpLieu));
  modal("Programmer la séance d'examen — " + (f.Numero || ""), corps, [{
    libelle: "Programmer et composer",
    fait: async () => {
      if (!inpDate.value) throw new Error("La date de la séance est requise.");
      const idSeance = await ctx.api.create("Seances", {
        Section: f.Section, Type: selType.value, Date: inpDate.value,
        Heure: inpHeure.value, Lieu: inpLieu.value.trim(),
      });
      await ctx.api.create("Actes", {
        Affaire: affaire.id, Type: "Séance", Date: inpDate.value,
        Seance: idSeance, Objet: "Examen de l'affaire",
      });
      // La composition prévue à l'enregistrement devient la composition
      // effective : chaque ligne Compositions devient une participation.
      for (const c of store.table("Compositions").filter((x) => x.fields.Affaire === affaire.id && x.fields.Membre)) {
        await ctx.api.create("Participations", {
          Seance: idSeance, Affaire: affaire.id,
          Membre: c.fields.Membre, Role: c.fields.Role || "Membre",
        });
      }
      await ctx.recharge();
      annonce("Séance du " + inpDate.value + " programmée : l'affaire y est examinée.");
      const seance = ctx.store.seance(idSeance);
      if (seance) formeParticipation(seance, affaire.id, ctx);
    },
  }]);
}


// Régularité de l'affaire : la carte des contrôles (portage v1). Chaque
// contrôle porte sa pastille de statut — conforme, à corriger, à
// compléter, pour information — et son explication en clair, avec les
// textes qui fondent la règle. Les contrôles signalent, ils ne bloquent
// jamais.
function carteRegularite(affaire, ctx) {
  const controles = controlesRegularite(ctx.store, affaire);
  const defauts = controlesEnDefaut(controles);
  const carte = h("section", { class: "carte", id: "carte-regularite" },
    h("h3", { class: "titre-bloc" }, "Régularité",
      defauts
        ? h("span", { class: "badge badge-orange", style: "margin-left:0.5rem" },
            defauts + " point" + (defauts > 1 ? "s" : "") + " à revoir")
        : h("span", { class: "badge badge-vert", style: "margin-left:0.5rem" }, "Rien à signaler")));
  const liste = h("ul", { class: "controles" });
  for (const c of controles) {
    liste.append(h("li", { class: "controle " + CLASSE_STATUT_CONTROLE[c.statut] },
      h("span", { class: "controle-pastille", "aria-hidden": "true" }),
      h("div", {},
        h("p", { class: "controle-titre" },
          c.libelle,
          " ",
          h("span", { class: "controle-statut" }, LIBELLE_STATUT_CONTROLE[c.statut])),
        h("p", { class: "controle-detail" }, c.detail))));
  }
  carte.append(liste);
  return carte;
}
