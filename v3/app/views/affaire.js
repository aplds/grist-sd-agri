// Fiche affaire v3 : chronologie des actes, prochaine action, documents
// attendus, décisions et pièces — selon le rôle (l'agent ne voit que
// l'état ; le président ne voit que les documents finalisés).

import { h, badgeEtat, badgeEcheance, fmtDate, fmtDateHeure, familleEtat, modal, alerte, aujourdhui } from "../ui.js";
import { roleActif } from "../roles.js";
import { TYPES_ACTE, STATUTS_DOCUMENT, NATURES_PIECE } from "../../schema.js";
import { rendDocument, balisesLibres, CHAMPS_LIBRES, telecharge } from "../generation.js";

export function renderAffaire(cont, ctx) {
  const { store } = ctx;
  const affaire = store.affaire(ctx.params.id);
  if (!affaire) {
    cont.append(h("p", { class: "vide" }, "Affaire introuvable."));
    return;
  }
  const f = affaire.fields;
  const role = roleActif();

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

  if (role.messages) colonneGauche.append(discussion(affaire, ctx));

  if (role.documents === true) {
    colonneDroite.append(h("h3", { class: "titre-bloc" }, "Pièces du dossier"));
    const pieces = store.pieces(affaire.id);
    if (!pieces.length) colonneDroite.append(h("p", { class: "vide" }, "Aucune pièce."));
    else colonneDroite.append(h("table", { class: "tableau" },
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
            class: "btn btn-petit btn-secondaire",
            title: "Mettre à la corbeille (récupérable)",
            onclick: async () => {
              try {
                await ctx.api.update("Pieces", p.id, { En_corbeille: true, Date_corbeille: aujourdhui() });
                await ctx.recharge();
              } catch (e) { alerte(document.body, String(e)); }
            },
          }, "Corbeille") : null))))));
  }

  if (role.documents) {
    colonneDroite.append(h("h3", { class: "titre-bloc" }, "Documents générés"));
    const docs = store.documents(affaire.id).filter((d) =>
      role.documents === "finalises" ? d.fields.Statut === "Signé" : true);
    if (!docs.length) colonneDroite.append(h("p", { class: "vide" }, "Aucun document" + (role.documents === "finalises" ? " signé" : "") + "."));
    else colonneDroite.append(h("table", { class: "tableau" },
      h("thead", {}, h("tr", {}, h("th", {}, "Trame"), h("th", {}, "Statut"), h("th", {}, "Date"), h("th", {}))),
      h("tbody", {}, ...docs.map((d) => h("tr", {},
        h("td", {}, d.fields.Trame ? store.champ("Trames", d.fields.Trame, "Nom") || "—" : "—"),
        h("td", {}, d.fields.Statut || "—"),
        h("td", {}, fmtDate(d.fields.Date)),
        h("td", { style: "white-space:nowrap" },
          h("button", { class: "btn btn-petit btn-secondaire", onclick: () => telechargeDocument(d, affaire, ctx) }, "Télécharger"),
          role.ecriture ? h("select", {
            class: "select-petit",
            onchange: async (ev) => {
              try { await ctx.api.update("Documents", d.id, { Statut: ev.target.value }); await ctx.recharge(); }
              catch (e) { alerte(document.body, String(e)); }
            },
          }, ...STATUTS_DOCUMENT.map((s) => h("option", { value: s, selected: s === d.fields.Statut }, s))) : null))))));
  }

  grille.append(colonneGauche, colonneDroite);
  cont.append(grille);

  if (role.ecriture) {
    cont.append(h("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-top:1rem" },
      h("button", { class: "btn", onclick: () => formeActe(affaire, ctx) }, "Enregistrer un acte"),
      h("button", { class: "btn btn-secondaire", onclick: () => formeDocument(affaire, ctx) }, "Générer un document"),
      h("button", { class: "btn btn-secondaire", onclick: () => formePiece(affaire, ctx) }, "Ajouter une pièce")));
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
      }, "Textes applicables")),
    h("p", { style: "margin-top:0.5rem" },
      "Poursuivi : ", h("strong", {}, ctx.store.nomPersonne(f.Poursuivi)),
      f.Categorie_faits ? h("span", {}, " — motif : " + ctx.store.libelleCatalogue(f.Categorie_faits)) : null),
    f.Resume_faits ? h("p", { class: "muted petit", style: "margin-top:0.3rem" }, f.Resume_faits) : null,
    h("hr", { class: "separateur" }),
    h("p", {},
      h("span", { class: "muted" }, "Prochaine action : "),
      h("strong", {}, f.Prochaine_action && f.Prochaine_action !== "—" ? f.Prochaine_action : "voie parcourue — affaire à clôturer")));
}

// ---- Discussion du dossier (messagerie interne) ----

// Fil de discussion réservé au secrétariat et à la présidence de section
// (rôles), dans le périmètre du dossier. L'auteur est inscrit par le
// document Grist à l'écriture (compte réel via formule déclenchée) ;
// en accès anonyme il reste vide et l'interface affiche « — ».
function discussion(affaire, ctx) {
  const bloc = h("div", {});
  bloc.append(h("h3", { class: "titre-bloc" }, "Discussion du dossier"));
  const messages = ctx.store.messages(affaire.id);
  if (!messages.length) {
    bloc.append(h("p", { class: "vide" }, "Aucun message pour l'instant."));
  } else {
    for (const m of messages) {
      bloc.append(h("div", { class: "message" },
        h("div", { class: "message-tete" },
          h("strong", {}, m.fields.Auteur || "—"),
          h("span", { class: "muted petit" }, fmtDateHeure(m.fields.Date))),
        h("div", { class: "message-texte" }, m.fields.Texte || "")));
    }
  }
  const zone = h("textarea", {
    rows: 2,
    placeholder: "Écrire au dossier…",
    style: "width:100%;font:inherit;padding:6px 10px;border:1px solid var(--border-strong);border-radius:4px;background:var(--bg);color:var(--ink);margin-top:0.6rem;resize:vertical",
  });
  const envoi = h("button", {
    class: "btn btn-petit", style: "margin-top:0.4rem",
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
  }, "Envoyer");
  bloc.append(zone, envoi,
    h("p", { class: "muted petit", style: "margin:0.5rem 0 0" },
      "Discussion visible par le secrétariat et la présidence de la section, dans le périmètre du dossier."));
  return bloc;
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

function formeDocument(affaire, ctx) {
  const store = ctx.store;
  const trames = store.table("Trames").filter((t) => t.fields.Active !== false && t.fields.Template_contenu);
  if (!trames.length) {
    alerte(document.body, "Aucune trame active n'a de contenu dans ce document.");
    return;
  }
  const sel = h("select", {},
    ...trames.map((t) => h("option", { value: String(t.id) }, t.fields.Nom)));
  const zoneLibres = h("div", {});
  const cadre = h("iframe", {
    title: "Aperçu du document",
    style: "width:100%;height:380px;border:1px solid var(--border);border-radius:4px;background:#fff",
  });
  const libres = {};

  const rendApercu = () => {
    const r = rendDocument(store, affaire.id, Number(sel.value), libres);
    if (r) cadre.srcdoc = r.html;
  };
  const majChampsLibres = () => {
    const trame = store.parId("Trames", Number(sel.value));
    zoneLibres.replaceChildren();
    for (const cle of balisesLibres(String((trame && trame.fields.Template_contenu) || ""))) {
      const spec = CHAMPS_LIBRES[cle];
      const inp = spec.type === "date"
        ? h("input", { type: "date", value: aujourdhui() })
        : h("textarea", { rows: 4, style: "width:100%;font:inherit;min-height:36px;padding:6px 10px;border:1px solid var(--border-strong);border-radius:4px;background:var(--bg);color:var(--ink)" });
      inp.addEventListener("input", () => { libres[cle] = inp.value; rendApercu(); });
      zoneLibres.append(h("div", { class: "champ" }, h("label", {}, spec.label), inp));
    }
  };
  sel.addEventListener("change", () => {
    for (const k of Object.keys(libres)) delete libres[k];
    majChampsLibres();
    rendApercu();
  });
  majChampsLibres();
  rendApercu();

  const corps = h("form", {},
    h("div", { class: "champ" }, h("label", {}, "Trame"), sel),
    zoneLibres,
    h("div", { class: "champ" }, h("label", {}, "Aperçu"), cadre));
  modal("Générer un document — " + (affaire.fields.Numero || ""), corps, [
    {
      libelle: "Télécharger",
      secondaire: true,
      ferme: false,
      fait: async () => {
        const r = rendDocument(store, affaire.id, Number(sel.value), libres);
        if (r) telecharge((affaire.fields.Numero || "document") + " — " + r.trame.fields.Nom, r.html);
      },
    },
    {
      libelle: "Enregistrer le brouillon",
      fait: async () => {
        const r = rendDocument(store, affaire.id, Number(sel.value), libres);
        if (!r) throw new Error("Trame introuvable.");
        await ctx.api.create("Documents", {
          Affaire: affaire.id, Trame: Number(sel.value), Statut: "Brouillon",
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

// Liens de téléchargement d'une pièce (un fichier par cellule en pratique ;
// la colonne Attachments peut en porter plusieurs).
function liensFichier(p, ctx) {
  const ids = ctx.store.idsFichier(p);
  if (!ids.length) return [h("span", { class: "muted petit" }, "—")];
  return ids.map((id) => h("a", {
    class: "btn btn-petit btn-secondaire",
    href: ctx.api.urlFichier(id), target: "_blank", rel: "noopener",
    style: "margin-right:4px;text-decoration:none",
  }, "Télécharger"));
}

// Dépôt d'une pièce : le fichier part dans le document Grist (table interne
// des pièces), puis la ligne Pieces référence son identifiant. Sans fichier,
// la ligne est simplement inscrite au bordereau.
function formePiece(affaire, ctx) {
  const inpDesignation = h("input", { type: "text", required: true, placeholder: "Ex. : PV d'audition" });
  const selNature = h("select", {},
    h("option", { value: "" }, "—"),
    ...NATURES_PIECE.map((n) => h("option", { value: n }, n)));
  const inpNumero = h("input", { type: "number", min: "1", placeholder: "Facultatif" });
  const inpDate = h("input", { type: "date", value: aujourdhui() });
  const inpFichier = h("input", { type: "file" });
  const zoneEtat = h("p", { class: "muted petit", style: "margin:0.4rem 0 0" },
    "Le fichier est déposé dans le document Grist : la sauvegarde du document l'embarque.");

  const corps = h("form", {},
    h("div", { class: "champ" }, h("label", {}, "Désignation"), inpDesignation),
    h("div", { class: "champ" }, h("label", {}, "Nature"), selNature),
    h("div", { class: "champ" }, h("label", {}, "N° au bordereau"), inpNumero),
    h("div", { class: "champ" }, h("label", {}, "Date de la pièce"), inpDate),
    h("div", { class: "champ" }, h("label", {}, "Fichier"), inpFichier),
    zoneEtat);
  modal("Ajouter une pièce — " + (affaire.fields.Numero || ""), corps, [{
    libelle: "Ajouter",
    fait: async () => {
      if (!inpDesignation.value.trim()) throw new Error("La désignation est obligatoire.");
      let fichier = null;
      const f = inpFichier.files && inpFichier.files[0];
      if (f) {
        zoneEtat.textContent = "Dépôt du fichier en cours…";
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
    h("div", { class: "champ" }, h("label", {}, "Type d'acte"), selType),
    h("div", { class: "champ" }, h("label", {}, "Date"), inpDate),
    h("div", { class: "champ" }, h("label", {}, "Objet"), inpObjet));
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
