// Fiche affaire v3 : chronologie des actes, prochaine action, documents
// attendus, décisions et pièces — selon le rôle (l'agent ne voit que
// l'état ; le président ne voit que les documents finalisés).

import { h, badgeEtat, badgeEcheance, fmtDate, fmtDateHeure, familleEtat, modal, alerte, annonce, aujourdhui, champLibelle } from "../ui.js";
import { roleActif, moiId } from "../roles.js";
import { icone } from "../icons.js";
import { TYPES_ACTE, STATUTS_DOCUMENT, NATURES_PIECE } from "../../schema.js";
import { rendDocument, telecharge } from "../generation.js";
import { litConfig, configUtilisable, appelIA, messagesIA } from "../ia.js";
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

  const grille = h("div", { class: "grille-fiche" + (role.documents ? "" : " simple") });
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


  // Dossier unifié : pièces et documents générés dans une seule arborescence ;
  // la présentation (liste ou grille) est un choix qui se garde d'une fois sur l'autre.
  if (role.documents) {
    colonneDroite.append(h("h3", { class: "titre-bloc" }, "Dossier de l'affaire"));
    const pieces = role.documents === true ? store.pieces(affaire.id) : [];
    const docs = store.documents(affaire.id).filter((d) =>
      role.documents === "finalises" ? d.fields.Statut === "Signé" : true);
    const deposable = role.ecriture && role.documents === true;
    const conteneur = deposable
      ? h("div", { class: "zone-depot", id: "zone-depot-pieces" })
      : h("div", { id: "zone-depot-pieces" });
    const rendVue = () => {
      const vue = localStorage.getItem("sd-dossier-vue") === "grille" ? "grille" : "liste";
      const arbre = arbreDossier(pieces, docs);
      const vide = !pieces.length && !docs.length && !arbre.enfants.size;
      conteneur.replaceChildren(...[
        h("div", { class: "dossier-barre" },
          h("span", { class: "dossier-bascule", role: "group", "aria-label": "Mode d'affichage du dossier" },
            h("button", {
              class: "btn btn-petit btn-secondaire btn-icone" + (vue === "liste" ? " actif" : ""),
              "aria-pressed": String(vue === "liste"),
              title: "Vue en liste", "aria-label": "Afficher le dossier en liste",
              onclick: () => { localStorage.setItem("sd-dossier-vue", "liste"); rendVue(); },
            }, icone("liste")),
            h("button", {
              class: "btn btn-petit btn-secondaire btn-icone" + (vue === "grille" ? " actif" : ""),
              "aria-pressed": String(vue === "grille"),
              title: "Vue en grille", "aria-label": "Afficher le dossier en grille",
              onclick: () => { localStorage.setItem("sd-dossier-vue", "grille"); rendVue(); },
            }, icone("grille")))),
        vide
          ? h("p", { class: "vide" }, "Dossier vide.")
          : (vue === "grille"
            ? grilleDossier(arbre, 0, affaire, ctx, role)
            : rangeeDossier(arbre, 0, affaire, ctx, role)),
        deposable ? h("p", { class: "zone-depot-hint" },
          "Déposez un fichier ici pour l'ajouter au dossier — ou « Ajouter une pièce ». Limite : " +
          LIMITE_PIECE_MO + " Mo par fichier.") : null,
      ].filter(Boolean));
    };
    rendVue();
    if (deposable) {
      // Zone de dépôt : le glisser-déposer d'un fichier sur le dossier ouvre le
      // formulaire de pièce pré-rempli (le bouton reste la voie clavier).
      conteneur.addEventListener("dragover", (e) => { e.preventDefault(); conteneur.classList.add("survol"); });
      conteneur.addEventListener("dragleave", () => conteneur.classList.remove("survol"));
      conteneur.addEventListener("drop", (e) => {
        e.preventDefault();
        conteneur.classList.remove("survol");
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) formePiece(affaire, ctx, f);
      });
    }
    colonneDroite.append(conteneur);
  }

  grille.append(colonneGauche);
  if (role.documents) grille.append(colonneDroite);
  const principal = h("div", { class: "fiche-principal" }, grille);
  if (role.ecriture) {
    principal.append(h("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin-top:1rem" },
      h("button", { class: "btn", onclick: () => formeActe(affaire, ctx) }, icone("doc"), "Enregistrer un acte"),
      h("button", { class: "btn btn-secondaire", onclick: () => ctx.navigue("#/document/" + affaire.id) }, icone("doc"), "Générer un document"),
      h("button", { class: "btn btn-secondaire", onclick: () => formePiece(affaire, ctx) }, icone("plus"), "Ajouter une pièce")));
  }

  // Panneau latéral unique : Assistant IA et Discussion du dossier en
  // onglets, à droite de la fiche, repliable. Réservé aux rôles qui y ont
  // accès ; l'assistant n'y paraît que s'il est activé aux réglages.
  if (role.messages) {
    cont.append(h("div", { class: "fiche-avec-panneau" },
      principal,
      panneauLateral(affaire, ctx)));
  } else {
    cont.append(principal);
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

// ---- Panneau latéral de la fiche : Assistant IA et Discussion en onglets ----

// Un seul panneau à droite de la fiche, repliable : la Discussion du
// dossier (secrétariat et présidence de section, dans le périmètre du
// dossier) et l'Assistant IA quand les réglages l'activent. Le fil du
// dossier s'y déroule en bulles, la saisie reste en bas. L'auteur est
// inscrit par le document Grist à l'écriture (compte réel via formule
// déclenchée) ; en accès anonyme il reste vide et l'interface affiche
// « — ». En démo, le rôle actif signe (api.js) et le profil déclaré
// dans Paramètres distingue « moi ».
const CLE_PANNEAU_OUVERT = "sd-panneau-ouvert";
const CLE_PANNEAU_ONGLET = "sd-panneau-onglet";

function nomMembre(m) {
  return ((m.fields.Civilite || "") + " " + (m.fields.Prenom || "") + " " + (m.fields.NOM || "")).trim();
}

function panneauLateral(affaire, ctx) {
  const role = roleActif();
  const ouvert = localStorage.getItem(CLE_PANNEAU_OUVERT) !== "0";
  const aside = h("aside", {
    class: "panneau-lateral" + (ouvert ? "" : " ferme"),
    id: "panneau-lateral",
    "aria-label": "Panneau de l'affaire : assistant et discussion",
  });

  const onglets = h("div", { class: "panneau-onglets", role: "tablist", "aria-label": "Panneau de l'affaire" });
  const corps = h("div", { class: "panneau-corps" });
  const pages = new Map();   // id d'onglet -> contenu
  const boutons = new Map(); // id d'onglet -> bouton

  function afficheOnglet(id, memorise = true) {
    if (!pages.has(id)) id = "discussion";
    if (memorise) localStorage.setItem(CLE_PANNEAU_ONGLET, id);
    for (const [tid, b] of boutons) {
      b.classList.toggle("actif", tid === id);
      b.setAttribute("aria-selected", tid === id ? "true" : "false");
    }
    corps.replaceChildren(pages.get(id));
  }

  function ajouteOnglet(id, libelle, icn, contenu) {
    pages.set(id, contenu);
    const b = h("button", {
      class: "panneau-onglet", role: "tab",
      id: "onglet-" + id, "aria-controls": "panneau-" + id,
      "aria-selected": "false",
      onclick: () => afficheOnglet(id),
    }, icone(icn), libelle);
    boutons.set(id, b);
    onglets.replaceChildren(...boutons.values());
  }

  function bascule(v) {
    aside.classList.toggle("ferme", !v);
    localStorage.setItem(CLE_PANNEAU_OUVERT, v ? "1" : "0");
    rail.setAttribute("aria-expanded", v ? "true" : "false");
    replier.setAttribute("aria-expanded", v ? "true" : "false");
  }

  const rail = h("button", {
    class: "panneau-rail",
    "aria-expanded": ouvert ? "true" : "false",
    "aria-controls": "panneau-barre",
    "aria-label": "Ouvrir le panneau de l'affaire",
    onclick: () => bascule(true),
  }, icone("retour"));

  const replier = h("button", {
    class: "panneau-replier",
    "aria-expanded": ouvert ? "true" : "false",
    "aria-controls": "panneau-barre",
    "aria-label": "Replier le panneau de l'affaire",
    onclick: () => bascule(false),
  }, icone("retour"));

  const barre = h("div", { class: "panneau-barre", id: "panneau-barre" }, onglets, replier);

  ajouteOnglet("discussion", "Discussion", "message", contenuDiscussion(affaire, ctx));

  // L'assistant n'est proposé que si les réglages l'activent ; l'onglet
  // apparaît alors, et le dernier onglet choisi rouvre s'il existe.
  litConfig(ctx.api).then((cfg) => {
    if (!configUtilisable(cfg)) return;
    ajouteOnglet("assistant", "Assistant IA", "ia", contenuAssistant(affaire, ctx, cfg));
    if (localStorage.getItem(CLE_PANNEAU_ONGLET) === "assistant") afficheOnglet("assistant");
  }).catch(() => { /* silencieux : l'assistant est un complément */ });

  aside.append(rail, barre, corps);
  afficheOnglet(localStorage.getItem(CLE_PANNEAU_ONGLET) === "assistant" ? "assistant" : "discussion", false);
  return aside;
}

function contenuDiscussion(affaire, ctx) {
  const role = roleActif();
  const messages = ctx.store.messages(affaire.id);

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

  requestAnimationFrame(() => { fil.scrollTop = fil.scrollHeight; });
  return h("div", { class: "panneau-page", role: "tabpanel", id: "panneau-discussion", "aria-labelledby": "onglet-discussion" },
    h("p", { class: "disc-note muted petit" }, "Secrétariat et présidence de section, dans le périmètre du dossier."),
    fil,
    h("div", { class: "disc-composeur" }, zone, envoi));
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

function rangeeDossier(noeud, profondeur, affaire, ctx, role) {
  const cont = h("div", { class: "dossier" });
  if (noeud.nom) cont.append(h("div", {
    class: "dossier-titre",
    style: "padding-left:" + (profondeur * 16) + "px",
  }, icone("dossier"), noeud.nom));
  const retrait = profondeur + (noeud.nom ? 1 : 0);
  for (const enfant of [...noeud.enfants.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr")))
    cont.append(rangeeDossier(enfant, retrait, affaire, ctx, role));
  for (const p of noeud.pieces) cont.append(rangeePiece(p, retrait, affaire, ctx, role));
  for (const d of noeud.docs || []) cont.append(rangeeDocument(d, retrait, affaire, ctx, role));
  return cont;
}

function rangeePiece(p, profondeur, affaire, ctx, role) {
  return h("div", { class: "piece-rangee", style: "padding-left:" + (profondeur * 16) + "px" },
    h("span", { class: "mono petit muted" }, String(p.fields.Numero_bordereau || "—")),
    h("span", { class: "piece-nom" }, p.fields.Designation || "—"),
    h("span", { class: "muted petit" },
      [p.fields.Nature, p.fields.Date_piece ? fmtDate(p.fields.Date_piece) : null].filter(Boolean).join(" · ") || "—"),
    h("span", { class: "piece-actions" },
      ...liensFichier(p, ctx),
      boutonCorbeillePiece(p, ctx, role)));
}

// Dossier unifié : les documents générés rejoignent l'arborescence des pièces
// dans un dossier racine dédié, ouvert comme les autres.
function arbreDossier(pieces, documents) {
  const racine = arbrePieces(pieces);
  if (documents.length) {
    if (!racine.enfants.has("Documents")) racine.enfants.set("Documents", { nom: "Documents", enfants: new Map(), pieces: [], docs: [] });
    racine.enfants.get("Documents").docs = documents;
  }
  return racine;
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
    h("button", {
      class: "btn btn-petit btn-secondaire btn-icone",
      title: "Télécharger le document",
      "aria-label": "Télécharger le document " + nom,
      onclick: () => telechargeDocument(d, affaire, ctx),
    }, icone("telecharger")),
    boutonVersionSignee(d, ctx, role),
    selectStatutDocument(d, ctx, role),
  ].filter(Boolean);
}

function rangeeDocument(d, profondeur, affaire, ctx, role) {
  const nom = nomDoc(d, ctx.store);
  return h("div", { class: "piece-rangee doc-rangee", style: "padding-left:" + (profondeur * 16) + "px" },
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

// Vue grille, vignettes façon explorateur de fichiers, groupées par dossier.
function grilleDossier(noeud, profondeur, affaire, ctx, role) {
  const cont = h("div", { class: "dossier" });
  if (noeud.nom) cont.append(h("div", {
    class: "dossier-titre",
    style: "padding-left:" + (profondeur * 16) + "px",
  }, icone("dossier"), noeud.nom));
  const retrait = profondeur + (noeud.nom ? 1 : 0);
  const vignettes = [
    ...noeud.pieces.map((p) => vignettePiece(p, affaire, ctx, role)),
    ...(noeud.docs || []).map((d) => vignetteDocument(d, affaire, ctx, role)),
  ];
  if (vignettes.length) cont.append(h("div", { class: "dossier-grille" }, ...vignettes));
  for (const enfant of [...noeud.enfants.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr")))
    cont.append(grilleDossier(enfant, retrait, affaire, ctx, role));
  return cont;
}

function vignettePiece(p, affaire, ctx, role) {
  const ids = ctx.store.idsFichier(p);
  return h("div", { class: "vignette vignette-piece" },
    h("button", {
      class: "vignette-corps",
      title: ids.length ? "Télécharger la pièce" : "Pièce sans fichier",
      "aria-label": (ids.length ? "Télécharger la pièce " : "Pièce ") + (p.fields.Designation || ""),
      onclick: () => { if (ids.length) window.open(ctx.api.urlFichier(ids[0]), "_blank", "noopener"); },
    },
      icone("piece"),
      h("span", { class: "vignette-nom" }, p.fields.Designation || "—"),
      h("span", { class: "vignette-info muted petit" },
        [p.fields.Nature, p.fields.Date_piece ? fmtDate(p.fields.Date_piece) : null].filter(Boolean).join(" · ") || "—")),
    h("div", { class: "vignette-actions" },
      h("span", { class: "mono petit muted" }, String(p.fields.Numero_bordereau || "—")),
      ...liensFichier(p, ctx),
      boutonCorbeillePiece(p, ctx, role)));
}

function vignetteDocument(d, affaire, ctx, role) {
  const nom = nomDoc(d, ctx.store);
  return h("div", { class: "vignette vignette-doc" },
    h("button", {
      class: "vignette-corps",
      title: "Ouvrir dans l'éditeur",
      "aria-label": "Ouvrir le document " + nom + " dans l'éditeur",
      onclick: () => ctx.navigue("#/document/" + affaire.id + "/" + d.id),
    },
      icone("doc"),
      h("span", { class: "vignette-nom" }, nom),
      h("span", { class: "vignette-info" }, badgeStatutDocument(d.fields.Statut))),
    h("div", { class: "vignette-actions" }, ...actionsDocument(d, affaire, ctx, role)));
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

// Assistant IA contextuel (onglet du panneau latéral) : fil de
// conversation en session, le contexte est celui de l'affaire ouverte.
// La configuration (clé comprise) reste dans les réglages.
function contenuAssistant(affaire, ctx, cfg) {
  const fil = h("div", { class: "ia-fil", role: "log", "aria-label": "Conversation avec l'assistant" });
  const zone = h("textarea", {
    rows: 2, placeholder: "Poser une question sur cette affaire…",
    "aria-label": "Question à l'assistant IA",
  });
  const btn = h("button", { class: "btn btn-petit", onclick: async () => {
    const question = zone.value.trim();
    if (!question) { zone.focus(); return; }
    btn.disabled = true;
    zone.value = "";
    fil.append(h("div", { class: "ia-bulle ia-question" }, question));
    const attente = h("div", { class: "ia-bulle muted" }, "L'assistant prépare sa réponse…");
    fil.append(attente);
    fil.scrollTop = fil.scrollHeight;
    try {
      const texte = await appelIA(cfg, messagesIA(cfg, affaire, ctx, question));
      attente.replaceChildren(texte);
      attente.classList.remove("muted");
    } catch (e) {
      attente.replaceChildren(String(e.message || e));
    } finally {
      btn.disabled = false;
      fil.scrollTop = fil.scrollHeight;
    }
  } }, icone("ia"), "Demander");
  return h("div", { class: "panneau-page", role: "tabpanel", id: "panneau-assistant", "aria-labelledby": "onglet-assistant" },
    h("p", { class: "muted petit" },
      "Question libre sur cette affaire ; réponse à relire et vérifier, " +
      "elle ne remplace pas l'analyse juridique."),
    fil,
    h("div", { class: "disc-composeur" }, zone, btn));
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


