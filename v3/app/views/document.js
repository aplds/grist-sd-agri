// Éditeur de documents v3 (lot 3B) : la vue « Générer un document ».
//
// Une vue entière, pas une modale : le document se rédige comme sur une
// feuille de papier. Le rédacteur ne voit jamais la mécanique (pas de
// balise, pas de code, pas d'aperçu séparé de ce qu'il édite) : il clique
// dans la page, écrit, met en forme avec la barre d'outils, puis télécharge
// en PDF ou en Word, ou enregistre le document dans l'affaire.
//
// Deux entrées :
//   #/document/<affaire>        génération depuis une trame ;
//   #/document/<affaire>/<doc>  reprise d'un document déjà enregistré.
//
// L'édition s'appuie sur contenteditable et les commandes natives du
// navigateur (comme la V1) : aucune dépendance externe. Les réglages de
// gauche (trame, champs libres) rechargent la page tant que le rédacteur
// n'a pas retouché le texte à la main ; ensuite ils s'appliquent seulement
// au prochain chargement, pour ne jamais effacer une retouche en silence.

import { h, modal, alerte, annonce, champLibelle, fmtDate, aujourdhui, echap } from "../ui.js";
import { roleActif } from "../roles.js";
import { icone } from "../icons.js";
import { rendDocument, balisesLibres, CHAMPS_LIBRES, telecharge, habille, corpsDe, paletteVariables, nomComplet } from "../generation.js";
import { BLOC_MARIANNE } from "../marianne.js";
import { telechargeOdt } from "../odt.js";
import { documentAnonymisable, anonymiserHtml } from "../anonymat.js";
import { litConfig, configUtilisable, appelIA, messagesIA } from "../ia.js";

// Barre d'outils : commandes natives du navigateur, zéro dépendance.
const OUTILS = [
  { icone: "gras", libelle: "Mettre en gras", cmd: "bold" },
  { icone: "italique", libelle: "Mettre en italique", cmd: "italic" },
  { icone: "souligne", libelle: "Souligner", cmd: "underline" },
  { icone: "liste-puces", libelle: "Liste à puces", cmd: "insertUnorderedList" },
  { icone: "liste-nombres", libelle: "Liste numérotée", cmd: "insertOrderedList" },
  { icone: "aligner-gauche", libelle: "Aligner à gauche", cmd: "justifyLeft" },
  { icone: "aligner-centre", libelle: "Centrer", cmd: "justifyCenter" },
  { icone: "aligner-droite", libelle: "Aligner à droite", cmd: "justifyRight" },
  { icone: "aligner-justifie", libelle: "Justifier", cmd: "justifyFull" },
];

// La barre de mise en forme, partagée avec l'éditeur de trames : les
// commandes natives du navigateur, zéro dépendance.
export function barreOutils(page, libelle) {
  return h("div", { class: "doc-barre", role: "toolbar", "aria-label": libelle || "Mise en forme du document" },
    ...OUTILS.map((o) => h("button", {
      class: "btn btn-petit btn-secondaire btn-icone",
      type: "button",
      title: o.libelle,
      "aria-label": o.libelle,
      onmousedown: (ev) => {
        ev.preventDefault();
        page.focus();
        document.execCommand(o.cmd, false, null);
      },
    }, icone(o.icone))));
}

// Public de l'affaire déduit de sa voie de procédure.
function publicAffaire(f) {
  return String(f.Voie_procedure || "").startsWith("Enseignants") ? "Enseignants-chercheurs" : "Usagers";
}

export function renderDocument(cont, ctx) {
  const { store } = ctx;
  const role = roleActif();
  const affaire = store.affaire(ctx.params.id);
  if (!affaire) {
    cont.append(h("p", { class: "vide" }, "Affaire introuvable."));
    return;
  }
  if (!role.documents) {
    cont.append(h("p", { class: "vide" }, "L'éditeur de documents est réservé au secrétariat et à la présidence de section."));
    return;
  }
  document.body.classList.add("vue-document");

  const f = affaire.fields;
  const docExistant = ctx.params.second ? store.parId("Documents", ctx.params.second) : null;
  const etab = (store.etablissement() || { fields: {} }).fields;

  // ---- Trames proposées (filtrées par voie et par public, comme la file) ----
  const publicA = publicAffaire(f);
  const trames = store.table("Trames").filter((t) =>
    t.fields.Active !== false && t.fields.Template_contenu &&
    (!t.fields.Public || t.fields.Public === "Les deux" || t.fields.Public === publicA) &&
    (!t.fields.Voie || t.fields.Voie === "Toutes" || t.fields.Voie === f.Voie_procedure));
  // Carte 169 : même sans trame correspondante, l'éditeur s'ouvre sur une
  // page blanche (option « sans trame » du sélecteur).

  // ---- Réglages (gauche) ----
  // Carte 169 : un document enregistré sans trame (page blanche) se
  // rouvre sur la page blanche, pas sur la première trame de la liste.
  const trameInitiale = docExistant
    ? (docExistant.fields.Trame || null)
    : ((trames[0] && trames[0].id) || null);
  // Les trames sont regroupées par format (courrier, décision...) : une
  // liste courte et lisible, pas un catalogue à défiler.
  const groupesTrames = [];
  for (const t of trames) {
    const nomFormat = store.champ("Formats", t.fields.Format, "Nom") || "Autres trames";
    let g = groupesTrames.find((x) => x.nom === nomFormat);
    if (!g) { g = { nom: nomFormat, trames: [] }; groupesTrames.push(g); }
    g.trames.push(t);
  }
  // Carte 169 : la page blanche rédige un courriel (ou tout document)
  // from scratch, sans trame ; les données de l'affaire restent
  // insertables depuis la palette.
  const sel = h("select", { "aria-label": "Trame du document" },
    h("option", { value: "", selected: !trameInitiale }, "— Page blanche (sans trame) —"),
    ...groupesTrames.map((g) => h("optgroup", { label: g.nom },
      ...g.trames.map((t) => h("option", { value: String(t.id), selected: t.id === trameInitiale }, t.fields.Nom)))));
  const actes = store.actes(affaire.id);
  const selActe = h("select", { "aria-label": "Acte appelant" },
    h("option", { value: "" }, "— aucun —"),
    ...actes.map((a) => h("option", { value: String(a.id) },
      (a.fields.Type || "Acte") + (a.fields.Date ? " du " + fmtDate(a.fields.Date) : ""))));
  // Absence brève du président : ce document seul sera signé par le
  // vice-président (l'empêchement durable de la section se règle dans
  // Paramètres, colonne VP de la section ; les deux se cumulent).
  // La case ne paraît que si la section a un vice-président désigné.
  const sectionDoc = store.parId("Sections", f.Section);
  const viceDoc = sectionDoc ? store.parId("Membres", sectionDoc.fields.Vice_president) : null;
  const caseVP = h("input", { type: "checkbox" });
  caseVP.checked = !!(docExistant && docExistant.fields.VP) || !!(sectionDoc && sectionDoc.fields.VP);
  caseVP.addEventListener("change", () => rendPage());
  const blocVP = viceDoc
    ? h("p", { class: "muted petit", style: "margin:0.6rem 0 0" },
        h("label", { style: "display:flex;gap:0.4rem;align-items:flex-start" }, caseVP,
          h("span", {}, "Le président est empêché : ", h("strong", {}, "ce document"),
            " sera signé par le vice-président (" + nomComplet(viceDoc.fields) + ").")))
    : null;
  const zoneLibres = h("div", { class: "doc-libres" });
  const noteRetouche = h("p", { class: "muted petit", style: "display:none;margin:0" },
    "Le texte a été retouché à la main : les réglages ne rechargent plus la page. " +
    "Changer de trame propose de repartir du modèle.");

  // ---- La feuille (droite) ----
  const page = h("div", {
    class: "doc-page",
    role: "textbox",
    "aria-multiline": "true",
    "aria-label": "Document, texte modifiable",
    spellcheck: "true",
  });
  page.contentEditable = "true";

  const libres = {};
  let retouche = false;
  let trameChoisie = trameInitiale;

  // En-tête d'établissement, réglé dans Paramètres (colonne
  // Entete_documents) : « Logo et nom de l'établissement » (défaut),
  // « Logo seul » ou « Texte seul ». La feuille de style de la trame
  // suffit sans réglage : rien ne s'ajoute alors.
  const appliquePage = (html) => {
    page.innerHTML = html;
    if (page.querySelector("img") || page.querySelector(".doc-entete")) return;
    const mode = String(etab.Entete_documents || "Logo et nom de létablissement");
    const entete = document.createElement("div");
    entete.className = "doc-entete";
    if (mode === "Logo et nom de létablissement") {
      entete.innerHTML = (etab.Logo ? '<img src="' + echap(etab.Logo) + '" alt="" />' : "") +
        (etab.Denomination ? '<div><strong>' + echap(etab.Denomination) + '</strong></div>' : "");
    } else if (mode === "Logo seul" && etab.Logo) {
      entete.innerHTML = '<img src="' + echap(etab.Logo) + '" alt="" />';
    } else if (mode === "Texte seul" && etab.Denomination) {
      entete.innerHTML = '<div><strong>' + echap(etab.Denomination) + '</strong></div>';
    } else if (mode === "Bloc marque Marianne + logo établissement") {
      // Charte : bloc-marque officiel empilé en haut à gauche (24 mm de
      // haut, 42,5 mm de large au plus), logo de l'établissement en haut
      // à droite, aucun filet. L'image standard complète, posée telle
      // quelle — jamais recomposée.
      entete.className = "doc-entete doc-entete-marianne";
      entete.innerHTML = '<img class="bloc-marque" src="' + BLOC_MARIANNE + '" alt="République Française" />' +
        (etab.Logo ? '<img class="logo-etab" src="' + echap(etab.Logo) + '" alt="" />' : "");
    }
    if (entete.innerHTML) page.prepend(entete);
  };

  const rendPage = () => {
    const idTrame = Number(sel.value);
    // Carte 169 : page blanche — la feuille ne porte que l'en-tête de
    // l'établissement, le texte s'écrit librement.
    if (!idTrame) { appliquePage(""); return; }
    const r = rendDocument(store, affaire.id, idTrame, libres, null, { vp: caseVP.checked });
    if (r) appliquePage(corpsDe(r.html));
  };

  const majChampsLibres = () => {
    zoneLibres.replaceChildren();
    const trame = store.parId("Trames", Number(sel.value));
    const clesLibres = balisesLibres(String((trame && trame.fields.Template_contenu) || ""));
    // Les trames à destinataire libre (justificatif d'absence...) écrivent
    // le nom désigné dans les variables du destinataire : le champ à saisir
    // doit apparaître même si la balise n'est pas dans le corps.
    if (trame && trame.fields.Destinataire === "Destinataire libre" && !clesLibres.includes("L_Destinataire")) {
      clesLibres.push("L_Destinataire");
    }
    for (const cle of clesLibres) {
      const spec = CHAMPS_LIBRES[cle];
      const inp = spec.type === "date"
        ? h("input", { type: "date", value: aujourdhui() })
        : h("textarea", { rows: 4 });
      inp.addEventListener("input", () => {
        libres[cle] = inp.value;
        // Le texte retouché prime : le réglage s'appliquera au prochain
        // chargement de la trame, jamais en écrasant une retouche.
        if (!retouche) rendPage();
      });
      zoneLibres.append(champLibelle(spec.label, inp));
    }
    if (!zoneLibres.childNodes.length)
      zoneLibres.append(h("p", { class: "muted petit", style: "margin:0" }, trame
        ? "Cette trame n'attend aucun champ libre."
        : "Page blanche : écrivez librement dans la page ; les données de l'affaire s'insèrent depuis la palette."));
  };

  // ---- Palette : les données de l'affaire, à déposer au curseur ----
  const inpPalette = h("input", {
    type: "search",
    class: "doc-palette-recherche",
    placeholder: "Chercher une donnée (nom, date, numéro)…",
    "aria-label": "Chercher une donnée à insérer",
  });
  const zonePalette = h("div", { class: "doc-palette-liste" });
  const insereAuCurseur = (texte) => {
    const selDom = window.getSelection();
    if (!selDom || !selDom.rangeCount || !page.contains(selDom.anchorNode)) {
      const r = document.createRange();
      r.selectNodeContents(page);
      r.collapse(false);
      selDom.removeAllRanges();
      selDom.addRange(r);
    }
    page.focus();
    document.execCommand("insertText", false, texte);
  };
  const majPalette = () => {
    const q = String(inpPalette.value || "").trim().toLowerCase();
    const tramePalette = Number(sel.value) || trameChoisie || (trames[0] && trames[0].id);
    const items = paletteVariables(store, affaire.id, tramePalette, libres)
      .filter((x) => !q || (x.label + " " + x.texte).toLowerCase().includes(q));
    zonePalette.replaceChildren(...items.map((x) => h("button", {
      class: "doc-palette-item",
      type: "button",
      title: "Insérer : " + x.texte,
      onmousedown: (ev) => { ev.preventDefault(); insereAuCurseur(x.texte); },
    },
      h("span", { class: "doc-palette-label" }, x.label),
      h("span", { class: "doc-palette-valeur" }, x.texte.length > 44 ? x.texte.slice(0, 44) + "…" : x.texte))));
    if (!items.length)
      zonePalette.append(h("p", { class: "muted petit", style: "margin:0" }, "Aucune donnée ne correspond."));
  };
  inpPalette.addEventListener("input", majPalette);

  page.addEventListener("input", () => {
    if (retouche) return;
    retouche = true;
    noteRetouche.style.display = "";
  });

  sel.addEventListener("change", () => {
    const cible = Number(sel.value);
    const applique = () => {
      for (const k of Object.keys(libres)) delete libres[k];
      retouche = false;
      noteRetouche.style.display = "none";
      trameChoisie = cible;
      majChampsLibres();
      rendPage();
      majPalette();
      majAnonyme();
    };
    if (!retouche) { applique(); return; }
    modal("Changer de trame ?",
      h("p", {}, "Le document a été retouché à la main. Changer de trame l'effacera et repartira du nouveau modèle."),
      [
        { libelle: "Changer de trame", fait: applique },
        { libelle: "Garder le document en cours", secondaire: true, fait: () => { sel.value = trameChoisie ? String(trameChoisie) : ""; } },
      ]);
  });

  // ---- Contenu initial ----
  if (docExistant && docExistant.fields.Contenu) {
    appliquePage(corpsDe(docExistant.fields.Contenu));
  } else {
    sel.value = trameInitiale ? String(trameInitiale) : "";
    majChampsLibres();
    rendPage();
  }
  majPalette();

  // ---- Barre d'outils ----
  const barre = barreOutils(page);

  // ---- Exports et enregistrement ----
  const trameId = () => docExistant && docExistant.fields.Trame ? docExistant.fields.Trame : Number(sel.value);
  const nomBase = () => (f.Numero || "document") + " — " +
    (store.champ("Trames", trameId(), "Nom") || "document");

  // ---- Export anonymisé (décisions) : les personnes du dossier ----
  // deviennent A. B., B. C.… dans l'ordre où elles paraissent ; les membres
  // de la formation et le secrétaire gardent leur nom. La case ne change que
  // la sortie : l'aperêtre montre toujours la version complète.
  let personnesAnonyme = documentAnonymisable(store, affaire, trameId());
  const caseAnonyme = h("input", { type: "checkbox", id: "case-anonyme", style: personnesAnonyme ? "" : "display:none" });
  const etiquetteAnonyme = h("label", { class: "doc-anonyme", for: "case-anonyme", title: "Remplace le nom des personnes du dossier par des initiales dans le fichier exporté. Les membres de la formation et le secrétaire gardent leur nom." }, caseAnonyme, "Anonymisé");
  etiquetteAnonyme.style.display = personnesAnonyme ? "" : "none";
  const majAnonyme = () => {
    personnesAnonyme = documentAnonymisable(store, affaire, trameId());
    const visible = !!personnesAnonyme;
    caseAnonyme.style.display = visible ? "" : "none";
    etiquetteAnonyme.style.display = visible ? "" : "none";
    if (!visible) caseAnonyme.checked = false;
  };
  const suffixeAnonyme = () => ((caseAnonyme && caseAnonyme.checked) ? " (anonymisé)" : "");
  const htmlExport = () => {
    const complet = habille(page.innerHTML, f.Numero || "Document");
    if (caseAnonyme && caseAnonyme.checked) {
      const { html, labels } = anonymiserHtml(complet, personnesAnonyme);
      annonce("Export anonymisé : " + labels.size + (labels.size > 1 ? " personnes" : " personne") + " du dossier remplacée(s) par des initiales.");
      return html;
    }
    return complet;
  };

  const exporteWord = () => telecharge(nomBase() + suffixeAnonyme(), htmlExport());
  const exporteOdt = () => telechargeOdt(nomBase() + suffixeAnonyme(), htmlExport(), { titre: f.Numero || "Document" });
  const exportePdf = () => {
    if (!(caseAnonyme && caseAnonyme.checked)) { window.print(); return; }
    const garde = page.innerHTML;
    const { html } = anonymiserHtml(habille(garde, f.Numero || "Document"), personnesAnonyme);
    page.innerHTML = corpsDe(html);
    window.print();
    page.innerHTML = garde;
  };

  const enregistre = async () => {
    const contenu = habille(page.innerHTML, f.Numero || "Document");
    try {
      if (docExistant) {
        await ctx.api.update("Documents", docExistant.id, { Contenu: contenu });
        await store.charge();
        annonce("Modifications enregistrées.");
      } else {
        const id = await ctx.api.create("Documents", {
          Affaire: affaire.id, Trame: trameId() || null,
          Acte: selActe.value ? Number(selActe.value) : null,
          Statut: "Brouillon", Date: aujourdhui(), Contenu: contenu,
          VP: !!caseVP.checked,
          Audience: (store.parId("Trames", trameId()) || { fields: {} }).fields.Audience_defaut || null,
        });
        await store.charge();
        annonce("Brouillon enregistré dans l'affaire.");
        ctx.navigue("#/document/" + affaire.id + "/" + id);
      }
    } catch (e) { alerte(document.body, String(e)); }
  };

  // ---- Assistant de rédaction : une pastille au coin de la feuille ----
  // Façon Clippy, mais discret : il relit le document ou répond à une
  // question sur l'affaire, et n'apparaît que s'il est configuré.
  const NL = String.fromCharCode(10);
  let configIA = null;
  const reponseIA = h("div", { class: "doc-clippy-reponse" });
  const questionIA = h("input", { type: "text", placeholder: "Une question sur l'affaire…", "aria-label": "Question à l'assistant de rédaction" });
  const occupe = (txt) => reponseIA.replaceChildren(h("p", { class: "muted petit", style: "margin:0" }, txt));
  const montreErreur = (e) => reponseIA.replaceChildren(h("p", { class: "muted", style: "margin:0" }, String((e && e.message) || e)));
  const relit = async () => {
    if (!configUtilisable(configIA)) { occupe("Assistant non configuré."); return; }
    occupe("Relecture en cours…");
    try {
      const texte = page.innerText.slice(0, 12000);
      const reponse = await appelIA(configIA, [
        { role: "system", content: "Tu relis des courriers et des décisions d'une section disciplinaire d'un établissement public d'enseignement supérieur agricole. Signale les fautes d'orthographe, de grammaire et de typographie, les phrases maladroites et les mentions manifestement manquantes. Réponds en français, de façon concise et concrète, en citant les passages concernés." },
        { role: "user", content: "Relis ce document et signale ce qui doit être corrigé :" + NL + NL + texte },
      ]);
      reponseIA.replaceChildren(h("p", { style: "margin:0;white-space:pre-wrap" }, reponse));
    } catch (e) { montreErreur(e); }
  };
  const demandeIA = async () => {
    const q = String(questionIA.value || "").trim();
    if (!q) return;
    occupe("Réflexion en cours…");
    try {
      const reponse = await appelIA(configIA, messagesIA(configIA, affaire, ctx, q));
      reponseIA.replaceChildren(h("p", { style: "margin:0;white-space:pre-wrap" }, reponse));
    } catch (e) { montreErreur(e); }
  };
  const carteIA = h("div", { class: "doc-clippy-carte", style: "display:none" },
    h("div", { class: "doc-clippy-tete" },
      h("strong", {}, "Assistant de rédaction"),
      h("button", { class: "btn btn-petit btn-icone", type: "button", "aria-label": "Fermer l'assistant", onclick: () => { carteIA.style.display = "none"; } }, icone("fermer"))),
    h("div", { class: "doc-clippy-actions" },
      h("button", { class: "btn btn-petit btn-secondaire", type: "button", onclick: relit }, icone("crayon"), "Relire le document")),
    h("div", { class: "doc-clippy-demander" },
      questionIA,
      h("button", { class: "btn btn-petit", type: "button", onclick: demandeIA }, "Demander")),
    reponseIA);
  const boutonIA = h("button", { class: "doc-clippy-bouton", type: "button", "aria-label": "Aide à la rédaction", title: "Aide à la rédaction", onclick: () => { carteIA.style.display = carteIA.style.display === "none" ? "" : "none"; } }, icone("ia"));
  const zoneIA = h("div", { class: "doc-clippy" });
  const majClippy = () => zoneIA.replaceChildren(...(configUtilisable(configIA) ? [boutonIA, carteIA] : []));
  litConfig(ctx.api).then((c) => { configIA = c; majClippy(); }).catch(() => {});

  // ---- Assemblage ----
  cont.append(
    h("div", { class: "page-head" },
      h("div", {},
        h("a", { class: "btn-retour", href: "#/affaire/" + affaire.id, "aria-label": "Revenir à la fiche de l'affaire" }, icone("retour")),
        h("h1", {}, (docExistant ? "Modifier un document" : "Générer un document") + " — " + (f.Numero || ""))),
      h("div", { class: "page-head-actions" },
        h("button", { class: "btn btn-secondaire", title: "Télécharger le document au format Word", onclick: exporteWord }, icone("doc"), "Word"),
        h("button", { class: "btn btn-secondaire", title: "Télécharger au format OpenDocument (.odt)", onclick: exporteOdt }, icone("telecharger"), "ODT"),
        h("button", { class: "btn btn-secondaire", title: "Imprimer ou enregistrer en PDF", onclick: exportePdf }, icone("imprimer"), "PDF"),
        etiquetteAnonyme,
        h("button", { class: "btn", title: "Enregistrer le document dans l'affaire", onclick: () => { enregistre(); } }, icone("check"),
          docExistant ? "Enregistrer les modifications" : "Enregistrer le brouillon"))),
    h("div", { class: "doc-editeur" },
      h("aside", { class: "doc-reglages" },
        h("div", { class: "carte" },
          h("h2", { class: "titre-bloc" }, "Réglages du document"),
          docExistant
            ? h("p", { class: "muted petit", style: "margin:0" },
                "Document " + (docExistant.fields.Statut ? docExistant.fields.Statut.toLowerCase() : "enregistré") +
                (docExistant.fields.Date ? " le " + fmtDate(docExistant.fields.Date) : "") +
                " — modifiez le texte directement dans la page.")
            : h("div", {}, champLibelle("Trame", sel), zoneLibres, champLibelle("Acte appelant (facultatif)", selActe), blocVP),
          noteRetouche),
        h("div", { class: "carte" },
          h("h2", { class: "titre-bloc" }, "Données de l'affaire"),
          h("p", { class: "muted petit", style: "margin:0" }, "Cherchez une donnée, cliquez : elle s'insère dans le texte à l'endroit du curseur."),
          inpPalette,
          zonePalette),
        h("p", { class: "muted petit", style: "margin:0" },
          "Le document se règle à gauche, se rédige à droite dans la page. " +
          "La barre d'outils met en forme, l'assistant au coin de la feuille relit ou conseille.")),
      h("div", { class: "doc-zone" },
        barre,
        h("div", { class: "doc-feuille" }, page),
        zoneIA)));
}
