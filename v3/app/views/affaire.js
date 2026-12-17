// Fiche affaire v3 : chronologie des actes, prochaine action, documents
// attendus, décisions et pièces — selon le rôle (l'agent ne voit que
// l'état ; le président ne voit que les documents finalisés).

import { h, badgeEtat, badgeEcheance, fmtDate, fmtDateHeure, familleEtat, modal, alerte, annonce, aujourdhui, champLibelle } from "../ui.js";
import { roleActif, moiId } from "../roles.js";
import { icone } from "../icons.js";
import { TYPES_ACTE, STATUTS_DOCUMENT, NATURES_PIECE, AUTEURS_POURSUITES, PROCEDURES } from "../../schema.js";
import { rendDocument, balisesLibres, CHAMPS_LIBRES, telecharge } from "../generation.js";
import { verifieTaille, fmtTaille, LIMITE_PIECE_MO } from "../api.js";

export function renderAffaire(cont, ctx) {
  const { store } = ctx;
  const affaire = store.affaire(ctx.params.id);
  if (!affaire) {
    cont.append(h("p", { class: "vide" }, "Affaire introuvable."));
    return;
  }
  const f = affaire.fields;
  const role = roleActif();

  cont.append(
    h("a", { class: "btn-retour", href: "#/accueil", "aria-label": "Revenir à la liste des affaires" },
      icone("retour"), "Affaires"));
  cont.append(entete(affaire, ctx));

  const grille = h("div", { class: "grille-fiche" });
  const colonneGauche = h("div", {});
  const colonneDroite = h("div", {});

  colonneGauche.append(h("h3", { class: "titre-bloc" }, "Chronologie des actes"));
  const actes = store.actes(affaire.id);
  if (!actes.length) colonneGauche.append(h("p", { class: "vide" }, "Aucun acte enregistré."));
  else colonneGauche.append(h("ul", { class: "chrono" }, ...actes.map((a) => rangeeActe(a, ctx))));

  if (role.documents === true) {
    colonneGauche.append(h("h3", { class: "titre-bloc" }, "Décisions"));
    const decs = store.decisions(affaire.id);
    if (!decs.length) colonneGauche.append(h("p", { class: "vide" }, "Aucune décision rendue."));
    else colonneGauche.append(h("table", { class: "tableau" },
      h("thead", {}, h("tr", {}, h("th", {}, "Nature"), h("th", {}, "Sanction ou issue"), h("th", {}, "Notifiée le"), h("th", {}, "Fin du délai d'appel"))),
      h("tbody", {}, ...decs.map((d) => h("tr", {},
        h("td", {}, d.fields.Nature || "—"),
        h("td", {}, d.fields.Sanction ? store.libelleCatalogue(d.fields.Sanction) : (d.fields.Autre_issue || "—")),
        h("td", {}, fmtDate(d.fields.Date_notification)),
        h("td", {}, fmtDate(d.fields.Fin_delai_appel)))))));
  }


  if (role.documents === true) {
    colonneDroite.append(h("h3", { class: "titre-bloc" }, "Pièces du dossier"));
    const pieces = store.pieces(affaire.id);
    const tableauPieces = pieces.length
      ? h("table", { class: "tableau" },
          h("thead", {}, h("tr", {},
            h("th", {}, "N°"), h("th", {}, "Désignation"), h("th", {}, "Nature"),
            h("th", {}, "Date"), h("th", {}, "Fichier"), h("th", {}))),
          h("tbody", {}, ...pieces.map((p) => h("tr", {},
            h("td", { class: "mono" }, String(p.fields.Numero_bordereau || "—")),
            h("td", {}, p.fields.Designation || "—"),
            h("td", {}, p.fields.Nature || "—"),
            h("td", {}, fmtDate(p.fields.Date_piece)),
            h("td", { style: "white-space:nowrap" }, ...liensFichier(p, ctx)),
            h("td", { style: "white-space:nowrap" },
              role.ecriture ? h("button", {
                class: "btn btn-petit btn-secondaire btn-icone",
                title: "Mettre à la corbeille (récupérable)",
                "aria-label": "Mettre la pièce « " + (p.fields.Designation || "") + " » à la corbeille (récupérable)",
                onclick: async () => {
                  try {
                    await ctx.api.update("Pieces", p.id, { En_corbeille: true, Date_corbeille: aujourdhui() });
                    await ctx.recharge();
                  } catch (e) { alerte(document.body, String(e)); }
                },
              }, icone("corbeille")) : null)))))
      : h("p", { class: "vide" }, "Aucune pièce.");
    if (role.ecriture) {
      // Zone de dépôt : le glisser-déposer d'un fichier sur la fiche ouvre le
      // formulaire de pièce pré-rempli (le bouton reste la voie clavier).
      const zone = h("div", { class: "zone-depot", id: "zone-depot-pieces" },
        tableauPieces,
        h("p", { class: "zone-depot-hint" },
          "Déposez un fichier ici pour l'ajouter au dossier — ou « Ajouter une pièce ». Limite : " +
          LIMITE_PIECE_MO + " Mo par fichier."));
      zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.classList.add("survol"); });
      zone.addEventListener("dragleave", () => zone.classList.remove("survol"));
      zone.addEventListener("drop", (e) => {
        e.preventDefault();
        zone.classList.remove("survol");
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) formePiece(affaire, ctx, f);
      });
      colonneDroite.append(zone);
    } else {
      colonneDroite.append(tableauPieces);
    }
  }

  if (role.documents) {
    colonneDroite.append(h("h3", { class: "titre-bloc" }, "Documents générés"));
    const docs = store.documents(affaire.id).filter((d) =>
      role.documents === "finalises" ? d.fields.Statut === "Signé" : true);
    if (!docs.length) colonneDroite.append(h("p", { class: "vide" }, "Aucun document" + (role.documents === "finalises" ? " signé" : "") + "."));
    else colonneDroite.append(h("table", { class: "tableau" },
      h("thead", {}, h("tr", {}, h("th", {}, "Trame"), h("th", {}, "Acte appelant"), h("th", {}, "Statut"), h("th", {}, "Date"), h("th", {}))),
      h("tbody", {}, ...docs.map((d) => h("tr", {},
        h("td", {}, d.fields.Trame ? store.champ("Trames", d.fields.Trame, "Nom") || "—" : "—"),
        h("td", {}, d.fields.Acte ? (store.champ("Actes", d.fields.Acte, "Type") || "—") : "—"),
        h("td", {}, d.fields.Statut || "—"),
        h("td", {}, fmtDate(d.fields.Date)),
        h("td", { style: "white-space:nowrap" },
          h("button", {
            class: "btn btn-petit btn-secondaire btn-icone",
            title: "Télécharger le document",
            "aria-label": "Télécharger le document " + (d.fields.Trame ? store.champ("Trames", d.fields.Trame, "Nom") || "" : ""),
            onclick: () => telechargeDocument(d, affaire, ctx),
          }, icone("telecharger")),
          role.ecriture ? h("select", {
            class: "select-petit",
            "aria-label": "Statut du document",
            onchange: async (ev) => {
              try { await ctx.api.update("Documents", d.id, { Statut: ev.target.value }); await ctx.recharge(); }
              catch (e) { alerte(document.body, String(e)); }
            },
          }, ...STATUTS_DOCUMENT.map((s) => h("option", { value: s, selected: s === d.fields.Statut }, s))) : null))))));
  }

  grille.append(colonneGauche, colonneDroite);
  cont.append(grille);

  if (role.messages) cont.append(panneauDiscussion(affaire, ctx));

  if (role.ecriture) {
    cont.append(h("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-top:1rem" },
      h("button", { class: "btn", onclick: () => formeActe(affaire, ctx) }, icone("doc"), "Enregistrer un acte"),
      h("button", { class: "btn btn-secondaire", onclick: () => formeDocument(affaire, ctx) }, icone("doc"), "Générer un document"),
      h("button", { class: "btn btn-secondaire", onclick: () => formePiece(affaire, ctx) }, icone("plus"), "Ajouter une pièce")));
  }
}

// Partie des Textes applicables correspondant à la voie de la affaire.
function partieTextes(f) {
  const v = String(f.Voie_procedure || "");
  if (v.startsWith("Usagers")) return "usagers";
  if (v.startsWith("Enseignants")) return "ec";
  return "";
}

function entete(affaire, ctx) {
  const f = affaire.fields;
  const role = roleActif();
  return h("section", { class: "carte carte-entete etat-" + familleEtat(f.Etat) },
    h("div", { style: "display:flex;flex-wrap:wrap;gap:0.6rem;align-items:center" },
      h("h1", { style: "margin-right:auto" }, f.Numero || "Affaire"),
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
      f.Categorie_faits ? h("span", {}, " — motif : " + ctx.store.libelleCatalogue(f.Categorie_faits)) : null),
    f.Resume_faits ? h("p", { class: "muted petit", style: "margin-top:0.3rem" }, f.Resume_faits) : null,
    h("hr", { class: "separateur" }),
    h("p", {},
      h("span", { class: "muted" }, "Prochaine action : "),
      h("strong", {}, f.Prochaine_action && f.Prochaine_action !== "—" ? f.Prochaine_action : "voie parcourue — affaire à clôturer")));
}

// ---- Discussion du dossier : panneau latéral repliable, façon messagerie ----

// Bande à droite de la fiche : le fil du dossier s'y déroule en bulles, la
// saisie reste en bas, le panneau se replie sur son onglet vertical.
// Réservé au secrétariat et à la présidence de section (rôles), dans le
// périmètre du dossier. L'auteur est inscrit par le document Grist à
// l'écriture (compte réel via formule déclenchée) ; en accès anonyme il
// reste vide et l'interface affiche « — ». En démo, le rôle actif signe
// (api.js) et le profil déclaré dans Paramètres distingue « moi ».
const CLE_DISC = "sd-disc-ouvert";

function nomMembre(m) {
  return ((m.fields.Civilite || "") + " " + (m.fields.Prenom || "") + " " + (m.fields.NOM || "")).trim();
}

function panneauDiscussion(affaire, ctx) {
  const role = roleActif();
  const messages = ctx.store.messages(affaire.id);
  const ouvert = localStorage.getItem(CLE_DISC) !== "0";
  document.body.classList.toggle("disc-ouverte", ouvert);
  // Le panneau existe (ouvert ou replié) : le contenu se dégage du rail.
  document.body.classList.add("disc-presente");

  // Le panneau commence sous le bandeau (sticky, hauteur variable).
  const bandeau = document.querySelector(".bandeau");
  const haut = bandeau ? Math.round(bandeau.getBoundingClientRect().bottom) : 0;

  // « Moi » : le profil déclaré dans Paramètres, sinon le rôle actif
  // (c'est lui qui signe en démo) — les bulles s'en distinguent.
  const moi = ctx.store.parId("Membres", moiId());
  const nomMoi = moi ? nomMembre(moi) : role.libelle;

  const fil = h("div", { class: "disc-fil", role: "log", "aria-label": "Messages du dossier" });
  if (!messages.length) {
    fil.append(h("p", { class: "vide disc-vide" }, "Aucun message pour l'instant."));
  } else {
    for (const m of messages) {
      fil.append(h("div", {
        class: "disc-bulle" + (m.fields.Auteur && m.fields.Auteur === nomMoi ? " disc-mien" : ""),
      },
        h("div", { class: "disc-tete" },
          h("strong", {}, m.fields.Auteur || "—"),
          h("span", { class: "muted petit" }, fmtDateHeure(m.fields.Date))),
        h("div", { class: "disc-texte" }, m.fields.Texte || "")));
    }
  }

  const zone = h("textarea", {
    rows: 2, placeholder: "Écrire au dossier…",
    "aria-label": "Écrire un message au dossier",
  });
  const envoi = h("button", {
    class: "btn btn-petit",
    onclick: async () => {
      const texte = zone.value.trim();
      if (!texte) return;
      envoi.disabled = true;
      try {
        await ctx.api.create("Messages", { Affaire: affaire.id, Texte: texte, Date: new Date().toISOString() });
        await ctx.recharge();
      } catch (e) {
        envoi.disabled = false;
        alerte(document.body, String(e));
      }
    },
  }, icone("message"), "Envoyer");

  const aside = h("aside", {
    class: "discussion" + (ouvert ? "" : " ferme"),
    "aria-label": "Discussion du dossier",
    style: "top:" + haut + "px",
  });
  const bascule = h("button", {
    class: "disc-bascule",
    "aria-expanded": ouvert ? "true" : "false",
    "aria-controls": "disc-corps",
    onclick: () => {
      const ferme = aside.classList.toggle("ferme");
      localStorage.setItem(CLE_DISC, ferme ? "0" : "1");
      bascule.setAttribute("aria-expanded", ferme ? "false" : "true");
      document.body.classList.toggle("disc-ouverte", !ferme);
    },
  },
    icone("message"),
    h("span", { class: "disc-bascule-texte" }, "Discussion du dossier"),
    messages.length ? h("span", { class: "disc-compte" }, String(messages.length)) : null);

  aside.append(bascule,
    h("div", { class: "disc-corps", id: "disc-corps" },
      h("p", { class: "disc-note muted petit" },
        "Secrétariat et présidence de section, dans le périmètre du dossier."),
      fil,
      h("div", { class: "disc-composeur" }, zone, envoi)));
  requestAnimationFrame(() => { fil.scrollTop = fil.scrollHeight; });
  return aside;
}
function rangeeActe(a, ctx) {
  const f = a.fields;
  const role = roleActif();
  const li = h("li", {},
    h("div", { class: "chrono-date mono" }, fmtDate(f.Date)),
    h("div", {}, h("strong", {}, f.Type || "—"), f.Objet ? " — " + f.Objet : ""));
  if (role.documents === true && f.Documents_attendus) {
    li.append(h("div", { class: "chrono-docs" }, "Écrits : " + f.Documents_attendus));
  }
  return li;
}

// ---- Génération documentaire (P4) ----

// Public de l'affaire déduit de sa voie de procédure.
function publicAffaire(f) {
  return String(f.Voie_procedure || "").startsWith("Enseignants") ? "Enseignants-chercheurs" : "Usagers";
}

function formeDocument(affaire, ctx) {
  const store = ctx.store;
  const f = affaire.fields;
  // Trames proposées : actives, avec contenu, et filtrées par voie et par
  // public de l'affaire (une trame « Les deux » ou de la bonne voie ; une
  // trame réservée à une autre voie de procédure est exclue).
  const publicA = publicAffaire(f);
  const trames = store.table("Trames").filter((t) =>
    t.fields.Active !== false && t.fields.Template_contenu &&
    (!t.fields.Public || t.fields.Public === "Les deux" || t.fields.Public === publicA) &&
    (!t.fields.Voie || t.fields.Voie === "Toutes" || t.fields.Voie === f.Voie_procedure));
  if (!trames.length) {
    alerte(document.body, "Aucune trame active ne correspond à la voie et au public de cette affaire.");
    return;
  }
  const sel = h("select", {},
    ...trames.map((t) => h("option", { value: String(t.id) }, t.fields.Nom)));
  const actes = store.actes(affaire.id);
  const selActe = h("select", {},
    h("option", { value: "" }, "— aucun —"),
    ...actes.map((a) => h("option", { value: String(a.id) },
      (a.fields.Type || "Acte") + (a.fields.Date ? " du " + fmtDate(a.fields.Date) : ""))));
  const zoneLibres = h("div", {});
  const cadre = h("iframe", {
    title: "Aperçu du document",
    style: "width:100%;height:380px;border:1px solid var(--border);border-radius:4px;background:#fff",
  });
  const libres = {};
  let corpsEdite = null; // null = pas de retouche manuelle du corps
  const editeurCorps = h("textarea", {
    rows: 8,
    "aria-label": "Corps du document, retouchable avant figage du brouillon",
    style: "width:100%;font:inherit;min-height:36px;padding:6px 10px;border:1px solid var(--border-strong);border-radius:4px;background:var(--bg);color:var(--ink);font-family:var(--font-mono);font-size:var(--t-xs)",
  });

  const rendApercu = () => {
    const r = rendDocument(store, affaire.id, Number(sel.value), libres, corpsEdite);
    if (r) {
      cadre.srcdoc = r.html;
      if (corpsEdite === null) editeurCorps.value = r.corps;
    }
  };
  const majChampsLibres = () => {
    const trame = store.parId("Trames", Number(sel.value));
    zoneLibres.replaceChildren();
    for (const cle of balisesLibres(String((trame && trame.fields.Template_contenu) || ""))) {
      const spec = CHAMPS_LIBRES[cle];
      const inp = spec.type === "date"
        ? h("input", { type: "date", value: aujourdhui() })
        : h("textarea", { rows: 4, style: "width:100%;font:inherit;min-height:36px;padding:6px 10px;border:1px solid var(--border-strong);border-radius:4px;background:var(--bg);color:var(--ink)" });
      inp.addEventListener("input", () => {
        libres[cle] = inp.value;
        // Un champ libre alimente le corps : la retouche manuelle est
        // recalculée (le corps redevient le rendu de la trame).
        corpsEdite = null;
        rendApercu();
      });
      zoneLibres.append(champLibelle(spec.label, inp));
    }
  };
  sel.addEventListener("change", () => {
    for (const k of Object.keys(libres)) delete libres[k];
    corpsEdite = null;
    majChampsLibres();
    rendApercu();
  });
  editeurCorps.addEventListener("input", () => {
    corpsEdite = editeurCorps.value;
    rendApercu();
  });
  majChampsLibres();
  rendApercu();

  const corps = h("form", {},
    champLibelle("Trame", sel),
    zoneLibres,
    champLibelle("Acte appelant (facultatif)", selActe),
    champLibelle("Corps du document — retouchable avant figage", editeurCorps),
    h("div", { class: "champ" }, h("label", {}, "Aperçu"), cadre));
  modal("Générer un document — " + (affaire.fields.Numero || ""), corps, [
    {
      libelle: "Télécharger",
      secondaire: true,
      ferme: false,
      fait: async () => {
        const r = rendDocument(store, affaire.id, Number(sel.value), libres, corpsEdite);
        if (r) telecharge((affaire.fields.Numero || "document") + " — " + r.trame.fields.Nom, r.html);
      },
    },
    {
      libelle: "Enregistrer le brouillon",
      fait: async () => {
        const r = rendDocument(store, affaire.id, Number(sel.value), libres, corpsEdite);
        if (!r) throw new Error("Trame introuvable.");
        await ctx.api.create("Documents", {
          Affaire: affaire.id, Trame: Number(sel.value),
          Acte: selActe.value ? Number(selActe.value) : null,
          Statut: "Brouillon",
          Date: aujourdhui(), Contenu: r.html,
        });
        await ctx.recharge();
      },
    },
  ]);
}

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
      h("a", {
        class: "btn btn-petit btn-secondaire btn-icone",
        href: ctx.api.urlFichier(id), target: "_blank", rel: "noopener",
        style: "text-decoration:none",
        title: "Télécharger " + (nom || "le fichier de la pièce"),
        "aria-label": "Télécharger " + (nom || "le fichier de la pièce"),
      }, icone("telecharger")));
  });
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
    champLibelle("N° au bordereau", inpNumero),
    champLibelle("Date de la pièce", inpDate),
    champLibelle("Fichier", inpFichier),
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
        Numero_bordereau: inpNumero.value ? Number(inpNumero.value) : null,
        Date_piece: inpDate.value || null,
        Fichier: fichier ? ["L", fichier] : null,
      });
      await ctx.recharge();
    },
  }]);
}

function formeActe(affaire, ctx) {
  const corps = h("form", {});
  const selType = h("select", { name: "type", required: true },
    h("option", { value: "" }, "— choisir —"),
    ...TYPES_ACTE.map((t) => h("option", { value: t }, t)));
  const inpDate = h("input", { type: "date", name: "date", required: true, value: new Date().toISOString().slice(0, 10) });
  const inpObjet = h("input", { type: "text", name: "objet", placeholder: "Objet (facultatif)" });
  corps.append(
    champLibelle("Type d'acte", selType),
    champLibelle("Date", inpDate),
    champLibelle("Objet", inpObjet));
  modal("Enregistrer un acte — " + (affaire.fields.Numero || ""), corps, [{
    libelle: "Enregistrer",
    fait: async () => {
      if (!selType.value) throw new Error("Choisir un type d'acte.");
      await ctx.api.create("Actes", {
        Affaire: affaire.id, Type: selType.value, Date: inpDate.value, Objet: inpObjet.value,
      });
      await ctx.recharge();
    },
  }]);
}


/* ------------------------------------------------------------------ */
/* Enregistrement d'une affaire (bouton « Nouvelle affaire » du bandeau) */
/* ------------------------------------------------------------------ */

export function modalNouvelleAffaire(ctx) {
  const { store } = ctx;
  const sections = ctx.sectionsVisibles.length ? ctx.sectionsVisibles : store.sections();
  if (!sections.length) { annonce("Aucune section dans le périmètre de ce rôle."); return; }

  const selSection = h("select", { id: "na-section" },
    ...sections.map((s) => h("option", { value: String(s.id) }, s.fields.Structure || "Section")));
  const selPoursuivi = h("select", { id: "na-poursuivi" },
    h("option", { value: "__nouvelle" }, "Nouvelle personne"),
    ...store.table("Personnes").map((p) =>
      h("option", { value: String(p.id) }, (p.fields.Prenom || "") + " " + (p.fields.NOM || ""))));
  const selCivilite = h("select", { id: "na-civilite" },
    h("option", { value: "M." }, "M."), h("option", { value: "Mme" }, "Mme"));
  const inpPrenom = h("input", { type: "text", id: "na-prenom", autocomplete: "off" });
  const inpNOM = h("input", { type: "text", id: "na-nom", autocomplete: "off" });
  const inpINE = h("input", { type: "text", id: "na-ine", autocomplete: "off" });
  const selAuteur = h("select", { id: "na-auteur" },
    ...AUTEURS_POURSUITES.map((a) => h("option", { value: a }, a)));
  const selProcedure = h("select", { id: "na-procedure" },
    ...PROCEDURES.map((p) => h("option", { value: p }, p)));
  const motifs = store.table("Catalogues").filter((c) => c.fields.Categorie === "Motif");
  const selMotif = h("select", { id: "na-motif" },
    h("option", { value: "" }, "À déterminer"),
    ...motifs.map((m) => h("option", { value: String(m.id) }, m.fields.Libelle || "Motif")));
  const inpResume = h("textarea", { id: "na-resume", rows: "3", style: "width:100%" });

  const zonePersonne = h("div", { id: "na-personne", hidden: true },
    champLibelle("Civilité", selCivilite),
    champLibelle("Prénom", inpPrenom),
    champLibelle("Nom", inpNOM),
    champLibelle("INE (usagers)", inpINE));
  selPoursuivi.addEventListener("change", () => {
    zonePersonne.hidden = selPoursuivi.value !== "__nouvelle";
  });

  const corps = h("div", { style: "display:grid;gap:0.7rem" },
    champLibelle("Section compétente", selSection),
    champLibelle("Personne poursuivie", selPoursuivi),
    zonePersonne,
    champLibelle("Auteur des poursuites", selAuteur),
    champLibelle("Procédure", selProcedure),
    champLibelle("Catégorie de faits", selMotif),
    champLibelle("Résumé des faits", inpResume));

  modal("Enregistrer une nouvelle affaire", corps, [{
    libelle: "Enregistrer",
    fait: async () => {
      const section = sections.find((s) => s.id === Number(selSection.value)) || sections[0];
      const usagers = (section.fields.Type || "Usagers") !== "Enseignants-chercheurs";
      let poursuiviId = selPoursuivi.value === "__nouvelle" ? null : Number(selPoursuivi.value);
      if (poursuiviId === null) {
        if (!inpPrenom.value.trim() || !inpNOM.value.trim()) {
          throw new Error("Prénom et nom de la personne poursuivie sont requis.");
        }
        poursuiviId = await ctx.api.create("Personnes", {
          Type: usagers ? "Usager" : "Personnel",
          Civilite: selCivilite.value,
          Prenom: inpPrenom.value.trim(),
          NOM: inpNOM.value.trim().toUpperCase(),
          INE: usagers ? inpINE.value.trim() : "",
        });
      }
      const procedure = selProcedure.value;
      const etab = store.etablissement();
      const prefixe = (etab && etab.fields.Acronyme) || section.fields.Acronyme || "SD";
      const annee = new Date().getFullYear();
      // Numéro = plus grand suffixe de l'année + 1 (robuste aux trous de
      // numérotation : archives, reprises d'historique).
      const deja = store.affaires()
        .map((a) => parseInt(String(a.fields.Numero || "").split(prefixe + "-" + annee + "-")[1], 10))
        .filter((n) => Number.isFinite(n));
      const numero = prefixe + "-" + annee + "-" + String((deja.length ? Math.max(...deja) : 0) + 1).padStart(3, "0");
      const id = await ctx.api.create("Affaires", {
        Numero: numero,
        Section: section.id,
        Procedure: procedure,
        Poursuivi: poursuiviId,
        Auteur_poursuites: selAuteur.value,
        Categorie_faits: selMotif.value ? Number(selMotif.value) : null,
        Resume_faits: inpResume.value.trim(),
        Date_enregistrement: aujourdhui(),
        Annee: annee,
        Voie_procedure: (usagers ? "Usagers" : "Enseignants-chercheurs") + " — " + procedure,
        Archivee: false,
      });
      await ctx.api.create("Actes", {
        Affaire: id, Type: "Saisine", Date: aujourdhui(),
        Objet: "Saisine du président de section",
        Documents_attendus: "Lettre de saisine",
      });
      await ctx.recharge();
      annonce("Affaire " + numero + " enregistrée.");
      ctx.navigue("#/affaire/" + id);
    },
  }]);
}
