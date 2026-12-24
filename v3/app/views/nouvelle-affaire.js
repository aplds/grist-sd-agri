// Vue « Nouvelle affaire » v3 (lot 3B) : enregistrer une saisine en page
// entière — personne poursuivie (existante ou nouvelle), catégorie de
// faits, résumé, dépôt facultatif du fichier de saisine. Le numéro suit le
// format réglé pour l'établissement ; l'acte de saisine et la pièce
// éventuelle sont créés dans la foulée, puis la fiche s'ouvre.

import { h, alerte, annonce, aujourdhui, champLibelle } from "../ui.js";
import { icone } from "../icons.js";
import { AUTEURS_POURSUITES, PROCEDURES, ROLES_PARTICIPATION } from "../../schema.js";
import { collegeDuCorps } from "../procedure.js";
import { formatNumero, prochainNumero } from "../numero.js";
import { verifieTaille, fmtTaille, LIMITE_PIECE_MO } from "../api.js";

export function renderNouvelleAffaire(cont, ctx) {
  const { store } = ctx;
  const sections = ctx.sectionsVisibles.length ? ctx.sectionsVisibles : store.sections();
  if (!sections.length) {
    cont.append(h("p", { class: "vide" }, "Aucune section dans le périmètre de ce rôle."));
    return;
  }

  const selSection = h("select", { id: "na-section" },
    ...sections.map((s) => h("option", { value: String(s.id) }, s.fields.Structure || "Section")));
  const selPoursuivi = h("select", { id: "na-poursuivi" },
    h("option", { value: "__nouvelle" }, "Nouvelle personne"),
    ...store.table("Personnes").map((p) =>
      h("option", { value: String(p.id) }, (p.fields.Prenom || "") + " " + (p.fields.NOM || ""))));
  // Victime éventuelle, choisie dans l'annuaire des personnes : rattachée
  // d'office à l'affaire (qualité Victime), elle figurera dans la carte
  // Suivi en ligne sans geste supplémentaire.
  const selVictime = h("select", { id: "na-victime" },
    h("option", { value: "" }, "— aucune —"),
    h("option", { value: "__nouvelle" }, "Nouvelle personne"),
    ...store.table("Personnes").map((p) =>
      h("option", { value: String(p.id) }, (p.fields.Prenom || "") + " " + (p.fields.NOM || ""))));
  const selCivilite = h("select", { id: "na-civilite" },
    h("option", { value: "M." }, "M."), h("option", { value: "Mme" }, "Mme"));
  const inpPrenom = h("input", { type: "text", id: "na-prenom", autocomplete: "off" });
  const inpNOM = h("input", { type: "text", id: "na-nom", autocomplete: "off" });
  const inpINE = h("input", { type: "text", id: "na-ine", autocomplete: "off" });
  const inpNaissance = h("input", { type: "date", id: "na-naissance" });
  const selAuteur = h("select", { id: "na-auteur" },
    ...AUTEURS_POURSUITES.map((a) => h("option", { value: a }, a)));
  const selProcedure = h("select", { id: "na-procedure" },
    ...PROCEDURES.map((p) => h("option", { value: p }, p)));
  // Commission de jugement (facultatif) : une commission pré-enregistrée
  // de la section, ou une composition libre (ad hoc). Côté enseignants-
  // chercheurs, les formations suivent le collège du poursuivi.
  const selCommission = h("select", { id: "na-commission" });
  const zoneAdhoc = h("div", { id: "na-adhoc", hidden: true, style: "display:grid;gap:0.4rem;margin-top:0.4rem" });
  const lignesAdhoc = [];
  const contAdhoc = h("div", { style: "display:grid;gap:0.4rem" });
  const sectionCourante = () => sections.find((s) => s.id === Number(selSection.value)) || sections[0];
  const commissionsDisponibles = () => {
    const section = sectionCourante();
    const usagers = (section.fields.Type || "Usagers") !== "Enseignants-chercheurs";
    let college = null;
    if (!usagers) {
      college = selPoursuivi.value !== "__nouvelle"
        ? collegeDuCorps((store.personne(Number(selPoursuivi.value)) || { fields: {} }).fields.Corps)
        : collegeDuCorps(inpCorps.value);
    }
    return store.table("Commissions").filter((c) =>
      c.fields.Nom && c.fields.Section === section.id && c.fields.Actif !== false &&
      (!college || !c.fields.College_cible || c.fields.College_cible === college));
  };
  const majCommissions = () => {
    selCommission.replaceChildren(
      h("option", { value: "" }, "— Plus tard —"),
      h("option", { value: "__adhoc" }, "Composer ad hoc…"),
      ...commissionsDisponibles().map((c) => h("option", { value: String(c.id) }, c.fields.Nom)));
    zoneAdhoc.hidden = selCommission.value !== "__adhoc";
  };
  selCommission.addEventListener("change", () => {
    zoneAdhoc.hidden = selCommission.value !== "__adhoc";
  });
  const ajouteLigneAdhoc = () => {
    const membresSection = store.membres(sectionCourante().id);
    const selM = h("select", { "aria-label": "Membre de la commission" },
      h("option", { value: "" }, "— choisir —"),
      ...membresSection.map((m) => h("option", { value: String(m.id) },
        (m.fields.Civilite || "") + " " + (m.fields.Prenom || "") + " " + (m.fields.NOM || ""))));
    const selR = h("select", { "aria-label": "Rôle" },
      ...ROLES_PARTICIPATION.map((r) => h("option", { value: r }, r)));
    selR.value = "Membre";
    const entree = { selM, selR };
    lignesAdhoc.push(entree);
    const div = h("div", { style: "display:grid;grid-template-columns:2fr 1fr auto;gap:0.4rem;align-items:center" },
      selM, selR,
      h("button", {
        type: "button", class: "btn btn-secondaire btn-petit btn-icone",
        title: "Retirer cette ligne", "aria-label": "Retirer cette ligne",
        onclick: () => {
          div.remove();
          const i = lignesAdhoc.indexOf(entree);
          if (i >= 0) lignesAdhoc.splice(i, 1);
        },
      }, icone("corbeille")));
    contAdhoc.append(div);
  };
  zoneAdhoc.append(
    h("p", { class: "muted petit", style: "margin:0" },
      "Composition libre : la commission se compose ici, membre par membre."),
    contAdhoc,
    h("button", {
      type: "button", class: "btn btn-secondaire btn-petit", style: "margin-top:0.3rem",
      onclick: ajouteLigneAdhoc,
    }, icone("plus"), "Ajouter un membre"));
  const motifs = store.table("Catalogues").filter((c) => c.fields.Categorie === "Motif");
  const selMotif = h("select", { id: "na-motif" },
    h("option", { value: "" }, "À déterminer"),
    ...motifs.map((m) => h("option", { value: String(m.id) }, m.fields.Libelle || "Motif")));
  const inpResume = h("textarea", { id: "na-resume", rows: "4", style: "width:100%" });
  const inpFichier = h("input", { type: "file", id: "na-fichier" });
  const zoneEtat = h("p", { class: "muted petit", role: "status", style: "margin:0.4rem 0 0" },
    "Facultatif : le fichier est déposé dans le document Grist et rangé " +
    "dans le dossier Saisine du dossier de l'affaire. " +
    "Limite : " + LIMITE_PIECE_MO + " Mo par fichier.");
  inpFichier.addEventListener("change", () => {
    const f = inpFichier.files && inpFichier.files[0];
    if (!f) return;
    try {
      verifieTaille(f);
      zoneEtat.textContent = f.name + " — " + fmtTaille(f.size) + ", prêt à être déposé avec l'affaire.";
    } catch (e) {
      zoneEtat.textContent = String(e);
    }
  });

  // Victime inconnue de l'annuaire : saisie d'une nouvelle personne (cas
  // le plus fréquent à la saisine), enregistrée dans Personnes à la volée.
  const selVCivilite = h("select", { id: "na-v-civilite" },
    h("option", { value: "M." }, "M."), h("option", { value: "Mme" }, "Mme"));
  const inpVPrenom = h("input", { type: "text", id: "na-v-prenom", autocomplete: "off" });
  const inpVNOM = h("input", { type: "text", id: "na-v-nom", autocomplete: "off" });
  const zoneVictime = h("div", { id: "na-victime-nouvelle", hidden: true, style: "display:grid;gap:0.4rem" },
    h("div", { style: "display:grid;grid-template-columns:6rem 1fr 1fr;gap:0.4rem" },
      champLibelle("Civilité", selVCivilite), champLibelle("Prénom", inpVPrenom), champLibelle("Nom", inpVNOM)));
  selVictime.addEventListener("change", () => {
    zoneVictime.hidden = selVictime.value !== "__nouvelle";
  });
  const inpCorps = h("input", { type: "text", id: "na-corps", autocomplete: "off", placeholder: "ex. Professeur des universités" });
  const champCorps = champLibelle("Corps (enseignants-chercheurs)", inpCorps);
  champCorps.hidden = true;
  const zonePersonne = h("div", { id: "na-personne", hidden: true },
    champLibelle("Civilité", selCivilite),
    champLibelle("Prénom", inpPrenom),
    champLibelle("Nom", inpNOM),
    champLibelle("Date de naissance", inpNaissance),
    champLibelle("INE (usagers)", inpINE),
    champCorps);
  selPoursuivi.addEventListener("change", () => {
    zonePersonne.hidden = selPoursuivi.value !== "__nouvelle";
    majCommissions();
  });
  selSection.addEventListener("change", () => {
    champCorps.hidden = (sectionCourante().fields.Type || "Usagers") !== "Enseignants-chercheurs";
    majCommissions();
  });
  champCorps.hidden = (sectionCourante().fields.Type || "Usagers") !== "Enseignants-chercheurs";
  majCommissions();

  const btnEnregistrer = h("button", { class: "btn", id: "btn-enregistrer-affaire" },
    icone("plus"), "Enregistrer l'affaire");
  const erreur = h("p", { class: "erreur", role: "alert", style: "display:none;margin:0" });

  btnEnregistrer.addEventListener("click", async () => {
    try {
      btnEnregistrer.disabled = true;
      erreur.style.display = "none";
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
          Corps: usagers ? "" : inpCorps.value.trim(),
          Date_naissance: inpNaissance.value || null,
        });
      }
      const procedure = selProcedure.value;
      const etab = store.etablissement();
      const prefixe = (etab && etab.fields.Acronyme) || section.fields.Acronyme || "SD";
      const annee = new Date().getFullYear();
      // Numéro : le format vit dans le document (Paramètres → Établissement),
      // la séquence reste le plus grand numéro de l'année en cours, robuste aux
      // trous de numérotation (archives, reprises d'historique).
      const numero = prochainNumero(store.affaires(), formatNumero(store), prefixe, annee);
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
      // Commission de jugement : composition prévue dès l'enregistrement,
      // depuis une commission pré-enregistrée ou une composition ad hoc.
      if (selCommission.value === "__adhoc") {
        for (const l of lignesAdhoc) {
          if (!l.selM.value) continue;
          await ctx.api.create("Compositions", {
            Affaire: id, Membre: Number(l.selM.value), Role: l.selR.value, Source: "Ad hoc",
          });
        }
      } else if (selCommission.value) {
        const commission = store.parId("Commissions", Number(selCommission.value));
        if (commission) {
          for (const m of store.table("Commission_Membres").filter((x) => x.fields.Commission === commission.id)) {
            if (!m.fields.Membre) continue;
            await ctx.api.create("Compositions", {
              Affaire: id, Membre: m.fields.Membre, Role: m.fields.Role || "Membre",
              Source: commission.fields.Nom || "Commission",
            });
          }
        }
      }
      // La victime désignée à la saisine est rattachée d'office (qualité
      // Victime). Donnée aberrante : la victime serait la personne poursuivie
      // — on ignore alors le rattachement, le mis en cause figure déjà.
      let victimeId = selVictime.value && selVictime.value !== "__nouvelle" ? Number(selVictime.value) : null;
      if (selVictime.value === "__nouvelle") {
        if (!inpVPrenom.value.trim() || !inpVNOM.value.trim()) {
          throw new Error("Prénom et nom de la victime sont requis pour une nouvelle personne.");
        }
        victimeId = await ctx.api.create("Personnes", {
          Type: usagers ? "Usager" : "Personnel",
          Civilite: selVCivilite.value,
          Prenom: inpVPrenom.value.trim(),
          NOM: inpVNOM.value.trim().toUpperCase(),
        });
      }
      if (victimeId && victimeId !== poursuiviId) {
        await ctx.api.create("Affaire_Personnes", {
          Affaire: id, Personne: victimeId, Qualite: "Victime",
        });
      }
      const f = inpFichier.files && inpFichier.files[0];
      if (f) {
        zoneEtat.textContent = "Dépôt du fichier de saisine en cours…";
        const fichier = await ctx.api.envoieFichier(f);
        await ctx.api.create("Pieces", {
          Affaire: id,
          Designation: f.name,
          Nature: "Courrier",
          Dossier: "Saisine",
          Date_piece: aujourdhui(),
          Fichier: ["L", fichier],
          Fournie_par: "Dirigeant",
        });
      }
      await ctx.recharge();
      annonce("Affaire " + numero + " enregistrée.");
      ctx.navigue("#/affaire/" + id);
    } catch (e) {
      erreur.textContent = String(e && e.message ? e.message : e);
      erreur.style.display = "";
      btnEnregistrer.disabled = false;
      alerte(document.body, String(e && e.message ? e.message : e));
    }
  });

  cont.append(h("div", { class: "page-head" },
    h("div", {},
      h("h1", {}, "Enregistrer une nouvelle affaire"),
      h("p", { class: "muted" },
        "La saisine ouvre le dossier : l'acte est créé, la pièce éventuelle " +
        "est rangée, et la fiche de l'affaire s'ouvre."))));
  cont.append(h("form", { class: "carte", style: "max-width:42rem", onsubmit: (ev) => { ev.preventDefault(); btnEnregistrer.click(); } },
    h("div", { style: "display:grid;gap:0.7rem" },
      champLibelle("Section compétente", selSection),
      champLibelle("Personne poursuivie", selPoursuivi),
      zonePersonne,
      champLibelle("Victime (facultatif)", selVictime),
      zoneVictime,
      h("p", { class: "muted petit", style: "margin:0" },
        "Si elle est connue à la saisine, la victime figure d'office dans la carte « Suivi en ligne » de l'affaire."),
      champLibelle("Auteur des poursuites", selAuteur),
      champLibelle("Procédure", selProcedure),
      champLibelle("Commission de jugement (facultatif)", selCommission),
      zoneAdhoc,
      champLibelle("Catégorie de faits", selMotif),
      champLibelle("Résumé des faits", inpResume),
      champLibelle("Fichier de saisine (facultatif)", inpFichier),
      zoneEtat,
      erreur,
      h("div", { style: "display:flex;gap:var(--es-2);margin-top:0.6rem" },
        btnEnregistrer,
        h("a", { class: "btn btn-secondaire", href: "#/accueil" }, "Annuler")))));
}
