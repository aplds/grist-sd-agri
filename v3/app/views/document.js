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
import { rendDocument, balisesLibres, CHAMPS_LIBRES, telecharge, habille, corpsDe } from "../generation.js";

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
  if (!docExistant && !trames.length) {
    cont.append(h("p", { class: "vide" }, "Aucune trame active ne correspond à la voie et au public de cette affaire."));
    return;
  }

  // ---- Réglages (gauche) ----
  const trameInitiale = docExistant && docExistant.fields.Trame ? docExistant.fields.Trame
    : (trames[0] && trames[0].id) || null;
  const sel = h("select", { "aria-label": "Trame du document" },
    ...trames.map((t) => h("option", { value: String(t.id), selected: t.id === trameInitiale }, t.fields.Nom)));
  const actes = store.actes(affaire.id);
  const selActe = h("select", { "aria-label": "Acte appelant" },
    h("option", { value: "" }, "— aucun —"),
    ...actes.map((a) => h("option", { value: String(a.id) },
      (a.fields.Type || "Acte") + (a.fields.Date ? " du " + fmtDate(a.fields.Date) : ""))));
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
  // Entete_documents) : « Marianne et logo » (défaut), « Logo seul » ou
  // « Texte seul ». La feuille de style de la trame suffit sans réglage.
  const appliquePage = (html) => {
    page.innerHTML = html;
    if (page.querySelector("img") || page.querySelector(".doc-entete")) return;
    const mode = String(etab.Entete_documents || "Marianne et logo");
    const entete = document.createElement("div");
    entete.className = "doc-entete";
    if (mode === "Marianne et logo") {
      entete.innerHTML = '<div class="doc-marianne">République française</div>' +
        (etab.Logo ? '<img src="' + echap(etab.Logo) + '" alt="" />' : "") +
        (etab.Denomination ? '<div><strong>' + echap(etab.Denomination) + '</strong></div>' : "");
    } else if (mode === "Logo seul" && etab.Logo) {
      entete.innerHTML = '<img src="' + echap(etab.Logo) + '" alt="" />';
    } else if (mode === "Texte seul" && etab.Denomination) {
      entete.innerHTML = '<div><strong>' + echap(etab.Denomination) + '</strong></div>';
    }
    if (entete.innerHTML) page.prepend(entete);
  };

  const rendPage = () => {
    const r = rendDocument(store, affaire.id, Number(sel.value), libres);
    if (r) appliquePage(corpsDe(r.html));
  };

  const majChampsLibres = () => {
    zoneLibres.replaceChildren();
    const trame = store.parId("Trames", Number(sel.value));
    for (const cle of balisesLibres(String((trame && trame.fields.Template_contenu) || ""))) {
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
      zoneLibres.append(h("p", { class: "muted petit", style: "margin:0" }, "Cette trame n'attend aucun champ libre."));
  };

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
    };
    if (!retouche) { applique(); return; }
    modal("Changer de trame ?",
      h("p", {}, "Le document a été retouché à la main. Changer de trame l'effacera et repartira du nouveau modèle."),
      [
        { libelle: "Changer de trame", fait: applique },
        { libelle: "Garder le document en cours", secondaire: true, fait: () => { sel.value = String(trameChoisie); } },
      ]);
  });

  // ---- Contenu initial ----
  if (docExistant && docExistant.fields.Contenu) {
    appliquePage(corpsDe(docExistant.fields.Contenu));
  } else {
    sel.value = String(trameInitiale);
    majChampsLibres();
    rendPage();
  }

  // ---- Barre d'outils ----
  const barre = h("div", { class: "doc-barre", role: "toolbar", "aria-label": "Mise en forme du document" },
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

  // ---- Exports et enregistrement ----
  const trameId = () => docExistant && docExistant.fields.Trame ? docExistant.fields.Trame : Number(sel.value);
  const nomBase = () => (f.Numero || "document") + " — " +
    (store.champ("Trames", trameId(), "Nom") || "document");

  const exporteWord = () => telecharge(nomBase(), habille(page.innerHTML, f.Numero || "Document"));
  const exportePdf = () => window.print();

  const enregistre = async () => {
    const contenu = habille(page.innerHTML, f.Numero || "Document");
    try {
      if (docExistant) {
        await ctx.api.update("Documents", docExistant.id, { Contenu: contenu });
        await store.charge();
        annonce("Modifications enregistrées.");
      } else {
        const id = await ctx.api.create("Documents", {
          Affaire: affaire.id, Trame: trameId(),
          Acte: selActe.value ? Number(selActe.value) : null,
          Statut: "Brouillon", Date: aujourdhui(), Contenu: contenu,
        });
        await store.charge();
        annonce("Brouillon enregistré dans l'affaire.");
        ctx.navigue("#/document/" + affaire.id + "/" + id);
      }
    } catch (e) { alerte(document.body, String(e)); }
  };

  // ---- Assemblage ----
  cont.append(
    h("div", { class: "page-head" },
      h("div", {},
        h("a", { class: "btn-retour", href: "#/affaire/" + affaire.id, "aria-label": "Revenir à la fiche de l'affaire" }, icone("retour")),
        h("h1", {}, (docExistant ? "Modifier un document" : "Générer un document") + " — " + (f.Numero || ""))),
      h("div", { class: "page-head-actions" },
        h("button", { class: "btn btn-secondaire", title: "Télécharger le document au format Word", onclick: exporteWord }, icone("doc"), "Word"),
        h("button", { class: "btn btn-secondaire", title: "Imprimer ou enregistrer en PDF", onclick: exportePdf }, icone("imprimer"), "PDF"),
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
            : h("div", {}, champLibelle("Trame", sel), zoneLibres, champLibelle("Acte appelant (facultatif)", selActe)),
          noteRetouche),
        h("p", { class: "muted petit", style: "margin:0" },
          "Le document se règle à gauche et se rédige à droite, directement dans la page : " +
          "cliquez dans le texte pour le modifier, la barre d'outils met en forme " +
          "(gras, italique, listes, alignement), les raccourcis du clavier fonctionnent.")),
      h("div", { class: "doc-zone" },
        barre,
        h("div", { class: "doc-feuille" }, page))));
}
