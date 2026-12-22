// Atelier de rédaction de décision : les champs de la décision, les
// formules de visas, les considérants de principe (répertoire cherchable
// de Catalogues, catégorie Considérant), le dispositif numéroté — et les
// contrôles de régularité sous les yeux. Le brouillon part tout fait
// vers l'éditeur de document ; la décision s'enregistre sans rien
// générer pour les saisies rapides (décisions interlocutoires, issues de
// procédure).

import { h, modal, annonce, champLibelle, aujourdhui } from "./ui.js";
import { icone } from "./icons.js";
import { NATURES_DECISION, MESURES_AVANT_DIRE_DROIT } from "../schema.js";
import { rendDocument, echap, dateLongue } from "./generation.js";
import { controlesRegularite, LIBELLE_STATUT_CONTROLE, CLASSE_STATUT_CONTROLE } from "./controles.js";

// Formules de visas : les plus utiles d'abord, {saisine} prend la date
// de l'acte de saisine de l'affaire.
const VISAS_FORMULES = [
  { court: "Saisine", texte: "Vu la saisine de l'autorité ayant engagé les poursuites, enregistrée le {saisine} ;" },
  { court: "Rapport du rapporteur", texte: "Vu le rapport du rapporteur ;" },
  { court: "Observations écrites", texte: "Vu les observations écrites présentées par la personne mise en cause ;" },
  { court: "Convocation", texte: "Le président de la section disciplinaire ayant convoqué la personne mise en cause par courrier recommandé avec accusé de réception ;" },
  { court: "Code rural et de la pêche maritime", texte: "Vu les dispositions des articles R. 812-24-1 et suivants du code rural et de la pêche maritime ;" },
  { court: "Code de l'éducation", texte: "Vu les dispositions des articles R. 811-25 et suivants du code de l'éducation ;" },
];

const sansAccents = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/**
 * Ouvre l'atelier pour une affaire. Sans décision passée, l'atelier en
 * crée une ; avec (le crayon d'une ligne de la carte Décisions), il la
 * reprend. Deux gestes : enregistrer la décision seule, ou enregistrer
 * et générer le brouillon du document.
 */
export function ouvreAtelier(affaire, ctx, decision = null) {
  const { store } = ctx;
  const f = affaire.fields;
  const partie = String(f.Voie_procedure || "").startsWith("Usagers") ? "usagers" : "ec";
  const catSanctions = partie === "usagers" ? "Sanction usagers" : "Sanction enseignants-chercheurs";
  const sanctions = store.table("Catalogues").filter((c) => c.fields.Categorie === catSanctions);

  // État de l'atelier : champs de la décision, visas, considérants,
  // articles du dispositif — tout vit le temps du modal.
  const etat = {
    nature: decision ? (decision.fields.Nature || "Sanction") : "Sanction",
    sanction: decision ? decision.fields.Sanction : null,
    sursis: decision ? !!decision.fields.Sursis : false,
    duree: decision ? (decision.fields.Duree_sanction || "") : "",
    issue: decision ? (decision.fields.Autre_issue || "") : "",
    dateSeance: decision ? (decision.fields.Date_seance || "") : "",
    datePrononce: decision ? (decision.fields.Date_prononcement || "") : "",
    dateNotification: decision ? (decision.fields.Date_notification || "") : "",
    visas: [],
    considerants: [],
    articles: [],
  };

  // ---- Champs de la décision ----
  const selNature = h("select", { id: "atelier-nature", "aria-label": "Nature de la décision" },
    ...NATURES_DECISION.map((n) => h("option", { value: n }, n)));
  selNature.value = etat.nature;
  const selSanction = h("select", { id: "atelier-sanction", "aria-label": "Sanction prononcée" },
    h("option", { value: "" }, "— choisir —"),
    ...sanctions.map((s) => h("option", { value: String(s.id) }, s.fields.Libelle || "Sanction")));
  if (etat.sanction) selSanction.value = String(etat.sanction);
  const caseSursis = h("input", { type: "checkbox", id: "atelier-sursis" });
  caseSursis.checked = etat.sursis;
  const inpDuree = h("input", { type: "text", placeholder: "ex. : un semestre" });
  inpDuree.value = etat.duree;
  const selMesure = h("select", { id: "atelier-mesure", "aria-label": "Mesure avant dire droit" },
    ...MESURES_AVANT_DIRE_DROIT.map((m) => h("option", { value: m }, m)),
    h("option", { value: "Autre" }, "Autre mesure"));
  if (decision && decision.fields.Nature === "Décision interlocutoire" && etat.issue) {
    selMesure.value = MESURES_AVANT_DIRE_DROIT.includes(etat.issue) ? etat.issue : "Autre";
  }
  const inpAutreMesure = h("input", { type: "text", placeholder: "Mesure ordonnée (description)" });
  if (selMesure.value === "Autre") inpAutreMesure.value = etat.issue;
  const inpIssue = h("input", { type: "text", placeholder: "Issue (relaxe, abandon des poursuites…)" });
  inpIssue.value = etat.issue;
  const inpDateSeance = h("input", { type: "date" });
  inpDateSeance.value = etat.dateSeance;
  const inpPrononce = h("input", { type: "date", required: true });
  inpPrononce.value = etat.datePrononce;
  const inpNotification = h("input", { type: "date" });
  inpNotification.value = etat.dateNotification;

  const blocSanction = h("div", {},
    champLibelle("Sanction", selSanction),
    champLibelle("Sursis", caseSursis),
    champLibelle("Durée prononcée (facultatif)", inpDuree));
  const blocMesure = h("div", {},
    champLibelle("Mesure avant dire droit", selMesure),
    champLibelle("Autre mesure", inpAutreMesure));
  const blocIssue = h("div", {}, champLibelle("Issue de procédure", inpIssue));
  const majNature = () => {
    blocSanction.style.display = selNature.value === "Sanction" ? "" : "none";
    blocMesure.style.display = selNature.value === "Décision interlocutoire" ? "" : "none";
    blocIssue.style.display = selNature.value === "Issue de procédure" ||
      selNature.value === "Récusation (R. 811-22)" || selNature.value === "Homologation (R. 811-40)" ? "" : "none";
    inpAutreMesure.style.display = selMesure.value === "Autre" ? "" : "none";
  };
  selNature.addEventListener("change", majNature);
  selMesure.addEventListener("change", majNature);
  majNature();

  // ---- Visas ----
  const listeVisas = h("ul", { class: "liste-nue", id: "atelier-visas" });
  const selVisa = h("select", { "aria-label": "Formule de visa" },
    h("option", { value: "" }, "— choisir une formule —"),
    ...VISAS_FORMULES.map((v, i) => h("option", { value: String(i) }, v.court)));
  const ajouteVisa = () => {
    if (!selVisa.value) return;
    etat.visas.push(VISAS_FORMULES[Number(selVisa.value)].texte);
    selVisa.value = "";
    dessineVisas();
    majApercu();
  };
  selVisa.addEventListener("change", ajouteVisa);
  const dessineVisas = () => {
    listeVisas.replaceChildren(...etat.visas.map((v, i) => h("li", {},
      h("span", {}, v.length > 90 ? v.slice(0, 90) + "…" : v),
      " ",
      h("button", {
        class: "btn btn-secondaire btn-petit", "aria-label": "Retirer ce visa",
        onclick: () => { etat.visas.splice(i, 1); dessineVisas(); majApercu(); },
      }, icone("fermer")))));
  };

  // ---- Considérants : répertoire cherchable + saisie ad hoc ----
  const inpRecherche = h("input", { type: "search", placeholder: "Chercher dans le répertoire…", "aria-label": "Rechercher un considérant de principe" });
  inpRecherche.addEventListener("input", () => dessineCatalogue());
  const listeCatalogue = h("ul", { class: "atelier-catalogue", id: "atelier-catalogue" });
  const listeChoisis = h("ul", { class: "liste-nue", id: "atelier-considerants" });
  const inpNouveau = h("input", { type: "text", placeholder: "Considérant ad hoc — saisi, il entre au répertoire" });
  const btnNouveau = h("button", {
    class: "btn btn-secondaire btn-petit",
    onclick: async () => {
      const texte = inpNouveau.value.trim();
      if (!texte) return;
      await ctx.api.create("Catalogues", { Categorie: "Considérant", Libelle: texte });
      await ctx.recharge();
      inpNouveau.value = "";
      etat.considerants.push(texte);
      dessineCatalogue();
      dessineChoisis();
      majApercu();
      annonce("Considérant ajouté au répertoire.");
    },
  }, icone("plus"), "Ajouter");
  const dessineCatalogue = () => {
    const q = sansAccents(inpRecherche.value.trim());
    const items = store.table("Catalogues")
      .filter((c) => c.fields.Categorie === "Considérant" && c.fields.Libelle &&
        (!q || sansAccents(c.fields.Libelle).includes(q)))
      .slice(0, 12);
    listeCatalogue.replaceChildren(...items.map((c) => h("li", {},
      h("button", {
        class: "btn btn-secondaire btn-petit",
        title: "Glisser ce considérant dans la décision",
        onclick: () => { etat.considerants.push(c.fields.Libelle); dessineChoisis(); majApercu(); },
      }, c.fields.Libelle))));
    if (!items.length) listeCatalogue.append(h("li", { class: "muted petit" }, "Aucun considérant ne correspond."));
  };
  const dessineChoisis = () => {
    listeChoisis.replaceChildren(...etat.considerants.map((c, i) => h("li", {},
      h("span", {}, c.length > 90 ? c.slice(0, 90) + "…" : c),
      " ",
      h("button", {
        class: "btn btn-secondaire btn-petit", "aria-label": "Retirer ce considérant",
        onclick: () => { etat.considerants.splice(i, 1); dessineChoisis(); majApercu(); },
      }, icone("fermer")))));
  };

  // ---- Dispositif : les articles, numérotés à l'aperçu ----
  const listeArticles = h("div", { id: "atelier-articles" });
  const dessineArticles = () => {
    listeArticles.replaceChildren(...etat.articles.map((a, i) => {
      const inp = h("input", { type: "text", "aria-label": "Article " + (i + 1), placeholder: "Article " + (i + 1) });
      inp.value = a;
      inp.addEventListener("input", () => { etat.articles[i] = inp.value; majApercu(); });
      return h("div", { class: "atelier-article" },
        h("span", { class: "mono petit", style: "align-self:center" }, i === 0 ? "1er" : String(i + 1)),
        inp,
        h("button", {
          class: "btn btn-secondaire btn-petit btn-icone", "aria-label": "Retirer cet article",
          onclick: () => { etat.articles.splice(i, 1); dessineArticles(); majApercu(); },
        }, icone("fermer")));
    }));
  };

  // ---- Aperçu : le corps de la décision, numéroté ----
  const apercu = h("div", { class: "atelier-apercu", id: "atelier-apercu" });
  const corpsDecision = () => {
    const saisine = store.actes(affaire.id).find((a) => a.fields.Type === "Saisine" && a.fields.Date);
    const remplace = (t) => t.split("{saisine}").join(saisine ? dateLongue(saisine.fields.Date) : "[date de saisine]");
    const parties = [];
    if (etat.visas.length) {
      parties.push("<p><strong>VU</strong></p>");
      for (const v of etat.visas) parties.push('<p style="text-align:justify;">' + echap(remplace(v)) + "</p>");
    }
    if (etat.considerants.length) {
      parties.push("<p><strong>CONSIDÉRANT</strong></p>");
      etat.considerants.forEach((c, i) => {
        parties.push('<p style="text-align:justify;"><strong>' + (i + 1) + ". </strong>" + echap(c) + "</p>");
      });
    }
    parties.push('<p style="text-align:justify;"><strong>DÉCIDE</strong></p>');
    etat.articles.forEach((a, i) => {
      parties.push('<p style="text-align:justify;"><strong>Article ' + (i === 0 ? "1er" : String(i + 1)) + "</strong> — " + echap(a) + "</p>");
    });
    return parties.join("\n");
  };
  const majApercu = () => { apercu.innerHTML = corpsDecision(); };

  // ---- Contrôles de régularité : ce qui manque avant de juger ----
  const controles = controlesRegularite(store, affaire);
  const defauts = controles.filter((c) => c.statut === "alerte" || c.statut === "manquant");
  const blocControles = defauts.length
    ? h("div", { class: "atelier-controles", id: "atelier-controles" },
        h("h4", {}, "Contrôles de régularité"),
        ...defauts.map((c) => h("div", { class: "controle " + CLASSE_STATUT_CONTROLE[c.statut] },
          h("span", { class: "controle-pastille", "aria-hidden": "true" }),
          h("div", {},
            h("p", { class: "controle-titre" }, c.libelle,
              " ", h("span", { class: "controle-statut" }, LIBELLE_STATUT_CONTROLE[c.statut])),
            h("p", { class: "controle-detail" }, c.detail)))))
    : h("p", { class: "muted petit" }, "Contrôles de régularité : rien à signaler.");

  // ---- Reprise d'une décision existante ----
  if (decision) {
    const lib = decision.fields.Sanction ? (store.libelleCatalogue(decision.fields.Sanction) || "") : "";
    if (decision.fields.Nature === "Sanction" && lib) {
      etat.articles.push("La sanction de « " + lib + " »" +
        (decision.fields.Sursis ? ", avec sursis" : "") +
        " est prononcée à l'égard de " + (store.nomPersonne(f.Poursuivi) || "la personne mise en cause") + ".");
    } else if (decision.fields.Autre_issue) {
      etat.articles.push(decision.fields.Autre_issue + " ;");
    }
  } else {
    const saisine = store.actes(affaire.id).find((a) => a.fields.Type === "Saisine");
    if (saisine) etat.visas.push(VISAS_FORMULES[0].texte);
  }
  if (!etat.articles.length) etat.articles.push("");

  // ---- Enregistrement et génération ----
  const verifie = () => {
    if (!inpPrononce.value) throw new Error("La date du prononcé est requise.");
    if (selNature.value === "Sanction" && !selSanction.value) throw new Error("Choisir la sanction prononcée.");
    if (selNature.value === "Décision interlocutoire" && selMesure.value === "Autre" && !inpAutreMesure.value.trim()) {
      throw new Error("Décrire la mesure ordonnée avant dire droit.");
    }
    if (selNature.value === "Issue de procédure" && !inpIssue.value.trim()) {
      throw new Error("Décrire l'issue de procédure.");
    }
  };
  const champsDecision = () => {
    const champs = { Affaire: affaire.id, Nature: selNature.value, Date_prononcement: inpPrononce.value };
    if (inpDateSeance.value) champs.Date_seance = inpDateSeance.value;
    if (inpNotification.value) champs.Date_notification = inpNotification.value;
    if (selNature.value === "Sanction") {
      champs.Sanction = Number(selSanction.value) || null;
      champs.Sursis = caseSursis.checked;
      if (inpDuree.value) champs.Duree_sanction = inpDuree.value;
    } else if (selNature.value === "Décision interlocutoire") {
      champs.Autre_issue = selMesure.value === "Autre" ? inpAutreMesure.value.trim() : selMesure.value;
    } else {
      champs.Autre_issue = inpIssue.value.trim();
    }
    return champs;
  };
  // Carte 119 : toute décision jugée s'accompagne de son acte « Décision »
  // (le déclencheur que le pipeline attend), mis à jour à l'édition. Les
  // décisions interlocutoires et les récusions ne l'entraînent pas : elles
  // n'éteignent pas les poursuites.
  const jugement = () => selNature.value === "Sanction" ||
    selNature.value === "Issue de procédure" ||
    selNature.value === "Homologation (R. 811-40)";
  const libelleCourt = () => {
    if (selNature.value === "Sanction") return "Sanction : " + (store.libelleCatalogue(Number(selSanction.value)) || "");
    if (selNature.value === "Homologation (R. 811-40)") return "Homologation : " + (inpIssue.value.trim() || "—");
    return inpIssue.value.trim() || selNature.value;
  };
  const synchroniseActeDecision = async (champs) => {
    if (!jugement()) return;
    const existant = store.actes(affaire.id).filter((a) => a.fields.Type === "Décision").pop();
    const valeurs = { Date: champs.Date_prononcement, Objet: libelleCourt() };
    if (existant) await ctx.api.update("Actes", existant.id, valeurs);
    else await ctx.api.create("Actes", { Affaire: affaire.id, Type: "Décision", ...valeurs });
  };
  // Carte 122 : refus, rejet ou silence sur l'homologation (R. 811-40) :
  // l'affaire retombe d'elle-même dans la procédure ordinaire, sans
  // changer de dossier.
  const retombeOrdinaire = async () => {
    if (selNature.value !== "Homologation (R. 811-40)") return false;
    if (!/refus|rejet|silence/i.test(inpIssue.value)) return false;
    await ctx.api.update("Affaires", affaire.id, { Procedure: "Ordinaire", Voie_procedure: "Usagers — Ordinaire" });
    return true;
  };
  const enregistreDecision = async () => {
    verifie();
    const champs = champsDecision();
    let id = decision ? decision.id : null;
    if (decision) await ctx.api.update("Decisions", decision.id, champs);
    else id = await ctx.api.create("Decisions", champs);
    await synchroniseActeDecision(champs);
    const basculee = await retombeOrdinaire();
    await ctx.recharge();
    if (basculee) annonce("Homologation refusée : l'affaire retombe dans la voie ordinaire.");
    return id;
  };
  const trameDecision = () => store.table("Trames").find((t) => t.fields.Decision_definitive) ||
    store.table("Trames").find((t) => (t.fields.Nom || "").toLowerCase().includes("décision"));

  const corps = h("div", { class: "atelier" },
    h("div", { class: "atelier-saisie" },
      blocControles,
      h("h4", {}, "La décision"),
      champLibelle("Nature", selNature),
      blocSanction, blocMesure, blocIssue,
      h("div", { style: "display:grid;grid-template-columns:1fr 1fr 1fr;gap:0.5rem" },
        champLibelle("Séance", inpDateSeance),
        champLibelle("Prononcé", inpPrononce),
        champLibelle("Notifiée le", inpNotification)),
      h("h4", {}, "Visas"),
      selVisa, listeVisas,
      h("h4", {}, "Considérants"),
      inpRecherche, listeCatalogue,
      h("div", { style: "display:flex;gap:0.4rem" }, inpNouveau, btnNouveau),
      listeChoisis,
      h("h4", {}, "Dispositif"),
      listeArticles,
      h("button", {
        class: "btn btn-secondaire btn-petit",
        onclick: () => { etat.articles.push(""); dessineArticles(); majApercu(); },
      }, icone("plus"), "Ajouter un article")),
    h("div", { class: "atelier-colonne" },
      h("h4", {}, "Aperçu"),
      apercu));

  dessineVisas();
  dessineCatalogue();
  dessineChoisis();
  dessineArticles();
  majApercu();

  modal("Atelier de décision — " + (f.Numero || "affaire"), corps, [
    {
      libelle: "Enregistrer la décision", secondaire: true,
      fait: async () => { await enregistreDecision(); annonce("Décision enregistrée."); },
    },
    {
      libelle: "Enregistrer et générer le brouillon",
      fait: async () => {
        const id = await enregistreDecision();
        const trame = trameDecision();
        if (!trame) {
          annonce("Aucune trame de décision dans le document : la décision est enregistrée, le brouillon attend une trame.");
          return;
        }
        const rendu = rendDocument(store, affaire.id, trame.id, {}, corpsDecision());
        if (!rendu) { annonce("La trame n'a pas pu être rendue pour cette affaire."); return; }
        const docId = await ctx.api.create("Documents", {
          Affaire: affaire.id, Trame: trame.id, Statut: "Brouillon",
          Date: aujourdhui(), Contenu: rendu.html,
          Audience: trame.fields.Audience_defaut || null,
        });
        await ctx.recharge();
        annonce("Brouillon généré : la décision part vers l'éditeur.");
        ctx.navigue("#/document/" + affaire.id + "/" + docId);
      },
    },
  ], { large: true });
}
