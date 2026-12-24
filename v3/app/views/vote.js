// Délibéré de l'affaire : préparation et conduite du scrutin secret
// (R. 811-38 du code de l'éducation, applicable par renvoi du R. 812-24-1
// du code rural). Le secrétaire n'a que deux gestes : ouvrir le scrutin,
// le clôturer ; l'avancement (question courante) est une formule du
// document, jamais du code de la page (leçon de l'audit : le client ne
// décide de rien). Les membres votent depuis la page dédiée public/vote.html
// ouverte par leur lien personnel ; le bulletin part par le share publié
// sur la table Votes (création seule), l'empreinte SHA-256(jeton + sel)
// fait la cohérence à la clôture. Le PV de vote, non signé, est généré
// à la clôture : visible des seuls membres (leur lien) et du secrétariat,
// jamais publié dans la zone publique.

import { h, annonce, modal, alerte, fmtDate, aujourdhui } from "../ui.js";
import { icone } from "../icons.js";
import { roleActif } from "../roles.js";
import { pvPdf, lignePv } from "../pv.js";

// Jeton opaque du lien de vote : 18 octets aléatoires en base64url
// (144 bits, non devinable), comme les liens de suivi.
function genereJeton() {
  const octets = new Uint8Array(18);
  crypto.getRandomValues(octets);
  let binaire = "";
  for (let i = 0; i < octets.length; i++) binaire += String.fromCharCode(octets[i]);
  let jeton = btoa(binaire);
  while (jeton.endsWith("=")) jeton = jeton.slice(0, -1);
  return jeton.split("+").join("-").split("/").join("_");
}

// Échéance de purge par défaut d'un scrutin : six mois après le délibéré
// (carte rétention). Le jour déborde sans casse (31 décembre + six mois
// tombe un 30 juin).
function plusSixMois(iso) {
  const [a, m, j] = String(iso || "").split("-").map(Number);
  if (!a || !m || !j) return "";
  const d = new Date(a, m - 1 + 6, j);
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}

// Empreinte du bulletin : SHA-256(jeton + sel de séance), en hexa minuscule.
// Le membre la calcule dans sa page (WebCrypto) ; le secrétariat la
// précalcule ici à la génération du lien, la formule A_vote du document
// s'en sert pour marquer le vote one-shot, et la clôture vérifie que
// chaque bulletin déposé porte bien une empreinte attendue.
async function empreinteHex(jeton, sel) {
  const donnees = new TextEncoder().encode(String(jeton) + String(sel || ""));
  const condense = await crypto.subtle.digest("SHA-256", donnees);
  return [...new Uint8Array(condense)].map((o) => o.toString(16).padStart(2, "0")).join("");
}

// Lien de vote du membre : page Grist qui porte le widget du scrutin
// (numéro dans Pub_Parametres, clé « page_vote »), jeton en LinkKey.
// Null si le numéro de page n'est pas réglé.
function lienVote(ctx, jeton) {
  const p = ctx.store.table("Pub_Parametres").find((r) => r.fields.Cle === "page_vote");
  const numPage = p && p.fields.Valeur ? String(p.fields.Valeur).replace(/[^0-9]/g, "") : "";
  if (!numPage || !jeton) return null;
  try {
    const u = new URL(ctx.api.base);
    const parties = u.pathname.replace(/\/+$/, "").split("/");
    const docId = parties.pop();
    const org = parties.length > 2 && parties[1] === "o" ? parties[2] : "docs";
    return u.origin + "/o/" + org + "/doc/" + docId + "/p/" + numPage + "?jeton_=" + encodeURIComponent(jeton) + "&embed=true";
  } catch (e) { return null; }
}

// Geste asynchrone d'un bouton inline : l'erreur s'affiche en alerte
// en haut de la vue (même comportement que les actions de modale),
// jamais d'exception perdue dans la console.
function geste(fn) {
  return async (...args) => {
    try { await fn(...args); }
    catch (e) { alerte(document.getElementById("contenu") || document.body, String(e && e.message || e)); }
  };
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

// ---- Délibéré : carte de la fiche de l'affaire ----

// État du scrutin : le même badge sur la carte de la fiche et la
// page du délibéré.
function etatScrutin(s) {
  if (s.fields.Ouvert) return { libelle: "Délibéré", classe: "badge-orange" };
  if (s.fields.PV_Genere) return { libelle: "Clôturé", classe: "badge-vert" };
  return { libelle: "En préparation", classe: "badge-neutre" };
}

// Carte Délibéré de la fiche de l'affaire : le scrutin secret vit dans
// le dossier qu'il conclut, sans onglet dédié de la navigation. Un
// résumé par scrutin (état, sanction retenue, votants prévus, PV), la
// page du délibéré s'ouvre au clic ; le secrétariat peut ouvrir un
// nouveau délibéré (second scrutin, par exemple après un appel).
export function carteDelibere(affaire, ctx) {
  const { store } = ctx;
  const scrutins = [...store.table("Vote_Seances")]
    .filter((s) => s.fields.Dossier === affaire.id)
    .sort((a, b) => String(b.fields.Date_Seance || "").localeCompare(String(a.fields.Date_Seance || "")));
  const carte = h("section", { class: "carte", id: "carte-delibere" },
    h("h3", { class: "titre-bloc" }, "Délibéré"),
    h("p", { class: "muted petit", style: "margin:0.2rem 0 0.6rem" },
      "Scrutin secret : la plus forte sanction qui réunit la majorité des présents est prononcée."));
  if (!scrutins.length) carte.append(h("p", { class: "vide" },
    "Aucun délibéré : la création met les sanctions au vote et génère un lien de vote par membre présent."));
  else carte.append(...scrutins.map((s) => rangeeDelibere(s, ctx)));
  if (roleActif().ecriture) carte.append(h("button", {
    class: "btn btn-petit", id: "btn-nouveau-delibere",
    onclick: () => modaleNouveauDelibere(affaire, ctx),
  }, icone("plus"), "Nouveau délibéré"));
  return carte;
}

// Résumé d'un scrutin dans la carte : même gabarit que l'ancienne
// liste, cliquable vers la page du délibéré.
function rangeeDelibere(s, ctx) {
  const etat = etatScrutin(s);
  return h("article", { class: "carte carte-cliquable", onclick: () => ctx.navigue("#/vote/" + s.id) },
    h("div", { style: "display:flex;justify-content:space-between;gap:var(--es-2);align-items:flex-start" },
      h("div", {},
        h("p", { style: "margin:0;font-weight:600" }, "Délibéré du " + fmtDate(s.fields.Date_Seance)),
        h("p", { class: "muted petit", style: "margin:0" },
          s.fields.Sanction_retenue
            ? "Sanction retenue : " + s.fields.Sanction_retenue
            : s.fields.Resultat ? s.fields.Resultat.split("\n")[0] : "résultat non établi")),
      h("span", { class: "badge " + etat.classe }, etat.libelle)),
    h("p", { class: "muted petit", style: "margin:var(--es-2) 0 0" },
      (s.fields.Presents || 0) + " votant" + ((s.fields.Presents || 0) > 1 ? "s" : "") + " prévu" + ((s.fields.Presents || 0) > 1 ? "s" : "") +
      (s.fields.PV_Genere ? " — PV généré" : "")));
}

// Création du scrutin depuis la fiche : l'affaire est connue, il ne
// reste que la date du délibéré à régler.
function modaleNouveauDelibere(affaire, ctx) {
  const inpDate = h("input", { type: "date", value: aujourdhui(), id: "champ-date-delibere" });
  // Carte 142 : l'échéance de purge se règle dès la création du scrutin
  // (six mois après le délibéré par défaut, recalculée si la date change).
  // À l'échéance, la passe d'échéancier vide les bulletins et ferme les
  // liens ; le filet ACL (not rec.Expire) coupe l'accès dès le lendemain.
  const inpPurge = h("input", { type: "date", value: plusSixMois(aujourdhui()), id: "champ-purge-delibere" });
  inpDate.addEventListener("input", () => {
    if (inpDate.value) inpPurge.value = plusSixMois(inpDate.value);
  });
  modal("Nouveau délibéré",
    h("div", {},
      h("p", { style: "margin-top:0" },
        "Scrutin secret de l'affaire n° " + (affaire.fields.Numero || affaire.id) +
        " : les sanctions mises au vote se règlent ensuite, de la plus forte (sévérité 1) à la plus légère."),
      h("div", { style: "margin:var(--es-3) 0" },
        h("label", { for: "champ-date-delibere" }, "Date du délibéré"), inpDate),
      h("div", { style: "margin:var(--es-3) 0" },
        h("label", { for: "champ-purge-delibere" }, "Purge des bulletins au plus tard le"), inpPurge)),
    [{
      libelle: "Créer le délibéré",
      fait: async () => {
        if (!inpDate.value) throw new Error("Régler la date du délibéré.");
        const champs = {
          Dossier: affaire.id, Date_Seance: inpDate.value,
          Ouvert: false, Sel_Seance: genereJeton(),
        };
        if (inpPurge.value) champs.Purge_Le = inpPurge.value;
        const id = await ctx.api.create("Vote_Seances", champs);
        await ctx.recharge();
        ctx.navigue("#/vote/" + id);
      },
    }]);
}

// ---- Détail d'un scrutin ----

export function renderVote(cont, ctx) {
  const { store } = ctx;
  const scrutin = store.parId("Vote_Seances", ctx.params.id);
  if (!scrutin) {
    cont.append(h("section", { class: "carte" },
      h("p", { style: "margin:0" }, "Scrutin introuvable."),
      h("button", { class: "btn btn-secondaire", onclick: () => ctx.navigue("#/accueil") }, icone("retour"), "Retour aux affaires")));
    return;
  }
  const affaire = store.parId("Affaires", scrutin.fields.Dossier);
  const etat = etatScrutin(scrutin);
  const questions = questionsScrutin(store, scrutin.id);
  const membres = store.table("Vote_Membres").filter((m) => m.fields.Seance === scrutin.id);
  const liens = store.table("Vote_Liens").filter((l) => l.fields.Seance === scrutin.id);

  cont.append(
    h("div", { class: "page-head" },
      h("div", {},
        h("p", { class: "muted petit", style: "margin:0" },
          h("button", {
            class: "btn btn-secondaire btn-petit",
            onclick: () => ctx.navigue("#/affaire/" + scrutin.fields.Dossier),
          }, icone("retour"), "Fiche de l'affaire"),
          " " + (affaire ? affaire.fields.Numero : "affaire inconnue")),
        h("h1", {}, "Délibéré du " + fmtDate(scrutin.fields.Date_Seance)),
        h("p", { class: "muted" },
          "Scrutin secret : la plus forte sanction qui réunit la majorité des présents est prononcée ; l'abstention défavorise ; sans majorité, la question suivante est mise au vote.")),
      h("div", { style: "display:flex;gap:var(--es-2);flex-wrap:wrap;align-items:center" },
        h("span", { class: "badge " + etat.classe }, etat.libelle),
        scrutin.fields.Ouvert
          ? h("button", { class: "btn", id: "btn-cloturer", onclick: () => modaleCloture(scrutin, ctx) }, icone("check"), "Clôturer et établir le PV")
          : (!scrutin.fields.PV_Genere
              ? h("button", { class: "btn", id: "btn-ouvrir", onclick: geste(() => ouvreScrutin(scrutin, ctx)) }, icone("vote"), "Ouvrir le scrutin")
              : null))));

  cont.append(carteQuestions(scrutin, questions, ctx));
  cont.append(carteMembres(scrutin, membres, liens, ctx));
  cont.append(carteLiens(scrutin, liens, ctx));
  if (scrutin.fields.Ouvert) cont.append(carteParticipation(scrutin, questions, liens, ctx));
  if (!scrutin.fields.Ouvert && scrutin.fields.PV_Genere) cont.append(cartePV(scrutin, affaire, ctx));
}

function questionsScrutin(store, idSeance) {
  return store.table("Vote_Questions")
    .filter((q) => q.fields.Seance === idSeance)
    .sort((a, b) => (a.fields.Severite || 99) - (b.fields.Severite || 99) || a.id - b.id);
}

// Questions mises au vote : libellé, sévérité, type ; l'ordre se règle par
// la sévérité (1 = la plus forte), figé dès que le scrutin est ouvert.
function carteQuestions(scrutin, questions, ctx) {
  const corps = h("div", {});
  if (!questions.length) {
    corps.append(h("p", { class: "muted petit", style: "margin:0" },
      "Aucune question pour l'instant. Les sanctions se mettent au vote de la plus forte à la plus légère ; les questions annexes (révocation du sursis, confusion…) se rangent après."));
  } else {
    corps.append(h("ul", { class: "liste-reglage" },
      ...questions.map((q, i) => h("li", { class: "liste-reglage-ligne" },
        h("span", { class: "liste-reglage-principal" },
          (q.fields.Severite || i + 1) + ". " + (q.fields.Libelle || "question sans libellé"),
          " ",
          h("span", { class: "muted petit" }, "(" + (q.fields.Type || "Sanction") + ")")),
        h("span", { class: "liste-reglage-actions" },
          h("span", { class: "muted petit" }, (q.fields.Bulletins || 0) + " bulletin" + ((q.fields.Bulletins || 0) > 1 ? "s" : "")),
          !scrutin.fields.Ouvert && !scrutin.fields.PV_Genere
            ? h("button", {
                class: "btn btn-secondaire btn-petit btn-icone",
                "aria-label": "Retirer la question " + (q.fields.Libelle || ""),
                onclick: geste(async () => { await ctx.api.supprime("Vote_Questions", q.id); await ctx.recharge(); }),
              }, icone("fermer"))
            : null)))));
  }
  if (!scrutin.fields.Ouvert && !scrutin.fields.PV_Genere) {
    const inpLibelle = h("input", { type: "text", placeholder: "Exclusion de l'établissement pour deux ans", style: "flex:1" });
    const selType = h("select", {},
      h("option", { value: "Sanction" }, "Sanction"),
      h("option", { value: "Question annexe" }, "Question annexe"));
    // Préremplissage depuis le catalogue des sanctions de l'établissement
    // (catégorie selon le public de la section de l'affaire) : le secrétaire
    // choisit la sanction, le libellé se remplit, le type passe à « Sanction ».
    const affaire = ctx.store.parId("Affaires", scrutin.fields.Dossier);
    const section = affaire ? ctx.store.parId("Sections", affaire.fields.Section) : null;
    const categorieSanction = section && (section.fields.Type || "Usagers") === "Enseignants-chercheurs"
      ? "Sanction enseignants-chercheurs" : "Sanction usagers";
    const sanctions = ctx.store.table("Catalogues")
      .filter((c) => c.fields.Categorie === categorieSanction)
      .sort((a, b) => ((a.fields.Ordre || 99) - (b.fields.Ordre || 99)) ||
        String(a.fields.Libelle || "").localeCompare(String(b.fields.Libelle || "")));
    const selSanction = h("select", { style: "max-width:22rem" },
      h("option", { value: "" }, "Préremplir une sanction du catalogue…"),
      ...sanctions.map((s) => h("option", { value: String(s.id) }, s.fields.Libelle || "sanction")));
    selSanction.addEventListener("change", () => {
      const s = sanctions.find((x) => String(x.id) === selSanction.value);
      if (s && s.fields.Libelle) {
        inpLibelle.value = s.fields.Libelle;
        selType.value = "Sanction";
      }
      selSanction.value = "";
    });
    corps.append(h("div", { style: "display:flex;gap:var(--es-2);margin-top:var(--es-3);flex-wrap:wrap;align-items:center" },
      selSanction));
    corps.append(h("div", { style: "display:flex;gap:var(--es-2);margin-top:var(--es-3);flex-wrap:wrap" },
      inpLibelle, selType,
      h("button", {
        class: "btn btn-petit",
        onclick: geste(async () => {
          const libelle = inpLibelle.value.trim();
          if (!libelle) throw new Error("Écrire la sanction ou la question mise au vote.");
          const severite = (questions.reduce((m, q) => Math.max(m, q.fields.Severite || 0), 0) || 0) + 1;
          await ctx.api.create("Vote_Questions", {
            Seance: scrutin.id, Libelle: libelle, Severite: severite, Type: selType.value,
          });
          inpLibelle.value = "";
          await ctx.recharge();
        }),
      }, icone("plus"), "Ajouter")));
  }
  return h("section", { class: "carte" },
    h("h2", {}, "Sanctions et questions mises au vote"),
    corps);
}

// Composition cochée présente : reprise de la formation de jugement de
// l'affaire (Compositions) ou saisie membre à membre. Les présences se
// figent à la génération des liens (R. 811-33 : votent les membres présents).
function carteMembres(scrutin, membres, liens, ctx) {
  const { store } = ctx;
  const fige = liens.length > 0;
  const corps = h("div", {});
  if (!membres.length) {
    corps.append(h("p", { class: "muted petit", style: "margin:0" },
      "Aucun membre pour l'instant : reprendre la composition de la formation de jugement (si elle a été réglée sur l'affaire) ou ajouter les membres un à un, puis cocher les présents."));
  } else {
    corps.append(h("ul", { class: "liste-reglage" },
      ...membres.map((m) => {
        const membre = store.parId("Membres", m.fields.Membre);
        const nom = membre ? ((membre.fields.Civilite || "") + " " + (membre.fields.Prenom || "") + " " + (membre.fields.NOM || "")).trim() : "membre inconnu";
        const casePresent = h("input", { type: "checkbox" });
        casePresent.checked = m.fields.Present === true;
        casePresent.disabled = fige;
        casePresent.addEventListener("change", geste(async () => {
          await ctx.api.update("Vote_Membres", m.id, { Present: casePresent.checked });
          await ctx.recharge();
        }));
        return h("li", { class: "liste-reglage-ligne" },
          h("label", { style: "display:flex;gap:var(--es-2);align-items:center;flex:1" },
            casePresent,
            h("span", {}, nom),
            m.fields.Role ? h("span", { class: "muted petit" }, "(" + m.fields.Role + ")") : null),
          !fige
            ? h("span", { class: "liste-reglage-actions" },
                h("button", {
                  class: "btn btn-secondaire btn-petit btn-icone",
                  "aria-label": "Retirer " + nom,
                  onclick: geste(async () => { await ctx.api.supprime("Vote_Membres", m.id); await ctx.recharge(); }),
                }, icone("fermer")))
            : null);
      })));
  }
  const optionsMembres = store.table("Membres")
    .filter((m) => !membres.some((x) => x.fields.Membre === m.id))
    .map((m) => h("option", { value: String(m.id) },
      ((m.fields.Civilite || "") + " " + (m.fields.Prenom || "") + " " + (m.fields.NOM || "")).trim()));
  const actions = [];
  if (!fige) {
    const composition = store.table("Compositions").filter((c) => c.fields.Affaire === scrutin.fields.Dossier);
    if (composition.length) {
      actions.push(h("button", {
        class: "btn btn-secondaire btn-petit",
        onclick: geste(async () => {
          for (const c of composition) {
            if (membres.some((m) => m.fields.Membre === c.fields.Membre)) continue;
            await ctx.api.create("Vote_Membres", {
              Seance: scrutin.id, Membre: c.fields.Membre, Role: c.fields.Role, Present: false,
            });
          }
          await ctx.recharge();
        }),
      }, icone("restaurer"), "Reprendre la composition de la formation"));
    }
    if (optionsMembres.length) {
      const selMembre = h("select", {}, h("option", { value: "" }, "Ajouter un membre…"), ...optionsMembres);
      actions.push(selMembre);
      actions.push(h("button", {
        class: "btn btn-petit",
        onclick: geste(async () => {
          const id = Number(selMembre.value);
          if (!id) throw new Error("Choisir le membre à ajouter.");
          await ctx.api.create("Vote_Membres", { Seance: scrutin.id, Membre: id, Present: false });
          await ctx.recharge();
        }),
      }, icone("plus"), "Ajouter"));
    }
  } else {
    actions.push(h("span", { class: "muted petit" },
      "Présences figées : les liens de vote sont générés (R. 811-33, seuls les membres présents à toute la séance votent)."));
  }
  corps.append(h("div", { style: "display:flex;gap:var(--es-2);margin-top:var(--es-3);flex-wrap:wrap;align-items:center" }, ...actions));
  return h("section", { class: "carte" },
    h("h2", {}, "Formation de jugement"),
    corps);
}

// Liens de vote : un par membre présent, jeton opaque + empreinte du
// bulletin. La révocation (Actif) rend le lien inert ; le lien est
// régénérable tant qu'aucun bulletin n'est déposé.
function carteLiens(scrutin, liens, ctx) {
  const { store } = ctx;
  const presents = store.table("Vote_Membres").filter((m) => m.fields.Seance === scrutin.id && m.fields.Present);
  const aGenerer = presents.filter((m) => !liens.some((l) => l.fields.Membre === m.fields.Membre));
  const bulletins = store.table("Votes").length; // indicateur global, jamais nominatif ici
  const corps = h("div", {});
  if (!liens.length) {
    corps.append(h("p", { class: "muted petit", style: "margin:0" },
      "Aucun lien pour l'instant. Générer les liens des membres cochés présents : chacun recevra son lien personnel (mailto ci-dessous), qui n'ouvre que son bulletin."));
  } else {
    corps.append(h("ul", { class: "liste-reglage" },
      ...liens.map((l) => {
        const membre = store.parId("Membres", l.fields.Membre);
        const nom = membre ? ((membre.fields.Civilite || "") + " " + (membre.fields.Prenom || "") + " " + (membre.fields.NOM || "")).trim() : "membre inconnu";
        const lien = l.fields.Jeton ? lienVote(ctx, l.fields.Jeton) : null;
        return h("li", { class: "liste-reglage-ligne" },
          h("span", { class: "liste-reglage-principal" },
            nom,
            " ",
            l.fields.Actif === false
              ? h("span", { class: "badge badge-neutre" }, "lien révoqué")
              : ((l.fields.A_vote_tout != null ? l.fields.A_vote_tout : l.fields.A_vote)
                  ? h("span", { class: "badge badge-vert" }, "a voté")
                  : h("span", { class: "badge badge-orange" }, "pas encore voté"))),
          h("span", { class: "liste-reglage-actions" },
            lien ? h("button", {
              class: "btn btn-secondaire btn-petit",
              onclick: () => { if (lien) copieTexte(lien); },
            }, icone("copier"), "Copier le lien") : null,
            (membre && membre.fields.Email && lien) ? h("button", {
              class: "btn btn-secondaire btn-petit",
              onclick: () => {
                const sujet = "Scrutin du délibéré — vote";
                const texte = "Le scrutin du délibéré est ouvert. Voter depuis votre lien personnel, valable tant que le scrutin est ouvert :" +
                  "\n\n" + lien + "\n\nCe lien n'ouvre que votre bulletin : ne le transmettez à personne. Le vote est secret, aucune trace nominative n'est conservée.";
                window.location.href = "mailto:" + encodeURIComponent(membre.fields.Email) +
                  "?subject=" + encodeURIComponent(sujet) + "&body=" + encodeURIComponent(texte);
              },
            }, icone("message"), "Préparer le mail") : null,
            h("button", {
              class: "btn btn-secondaire btn-petit",
              onclick: geste(async () => {
                if (l.fields.Actif !== false && bulletins > 0) {
                  alerte(document.getElementById("contenu"), "Des bulletins sont déjà déposés : révoquer un lien en cours de scrutin est déconseillé (le décompte des présents change).");
                }
                await ctx.api.update("Vote_Liens", l.id, { Actif: l.fields.Actif === false });
                await ctx.recharge();
              }),
            }, l.fields.Actif === false ? "Réactiver" : "Révoquer")));
      })));
  }
  if (aGenerer.length && !scrutin.fields.Ouvert && !scrutin.fields.PV_Genere) {
    corps.append(h("div", { style: "margin-top:var(--es-3)" },
      h("button", {
        class: "btn",
        onclick: geste(() => genereLiens(scrutin, aGenerer, ctx)),
      }, icone("vote"), "Générer les liens de vote (" + aGenerer.length + ")"),
      h("p", { class: "muted petit" },
        "Un jeton opaque (144 bits) par membre présent ; l'empreinte du bulletin (SHA-256 jeton + sel du scrutin) est précalculée pour la clôture. Les présences se figent à ce geste.")));
  }
  return h("section", { class: "carte" },
    h("h2", {}, "Liens de vote"),
    corps);
}

async function genereLiens(scrutin, aGenerer, ctx) {
  const sel = String(scrutin.fields.Sel_Seance || "");
  if (!sel) throw new Error("Le scrutin n'a pas de sel : le recréer.");
  for (const m of aGenerer) {
    const jeton = genereJeton();
    await ctx.api.create("Vote_Liens", {
      Seance: scrutin.id, Membre: m.fields.Membre,
      Jeton: jeton, Empreinte: await empreinteHex(jeton, sel),
      Present: true, Actif: true,
    });
  }
  await ctx.recharge();
  annonce(aGenerer.length + " lien" + (aGenerer.length > 1 ? "s" : "") + " de vote généré" + (aGenerer.length > 1 ? "s" : "") + ".");
}

// Participation en direct : la question courante et, côté secrétariat
// seulement, qui n'a pas encore voté (jamais comment : le contenu des
// bulletins reste illisible jusqu'à la clôture).
function carteParticipation(scrutin, questions, liens, ctx) {
  const { store } = ctx;
  const actifs = liens.filter((l) => l.fields.Actif !== false);
  const courante = questions.find((q) => q.id === (scrutin.fields.Question_Courante || null));
  const pasVote = actifs.filter((l) => !l.fields.A_vote);
  const corps = h("div", {});
  if (courante) {
    corps.append(h("p", { style: "margin:0 0 var(--es-2)" },
      h("span", { class: "badge badge-orange" }, "Question courante"),
      " " + courante.fields.Libelle));
    corps.append(h("p", { style: "margin:0 0 var(--es-2)" },
      (actifs.length - pasVote.length) + " / " + actifs.length + " bulletins déposés."));
    if (pasVote.length) {
      corps.append(h("p", { class: "muted petit", style: "margin:0" },
        "En attente de : " + pasVote.map((l) => {
          const m = ctx.store.parId("Membres", l.fields.Membre);
          return m ? (m.fields.NOM || "?") : "?";
        }).join(", ") + "."));
    } else {
      corps.append(h("p", { class: "muted petit", style: "margin:0" },
        "Tous les présents ont voté : la question est réglée, la suivante (s'il y en a une) devient courante automatiquement."));
    }
  } else if (questions.length) {
    corps.append(h("p", { style: "margin:0" },
      scrutin.fields.Sanction_retenue
        ? "Une sanction a réuni la majorité des présents : le scrutin est réglé (" + scrutin.fields.Sanction_retenue + "), il reste à le clôturer."
        : "Toutes les questions sont réglées sans majorité : le scrutin est réglé (aucune sanction), il reste à le clôturer."));
  } else {
    corps.append(h("p", { class: "muted", style: "margin:0" }, "Aucune question mise au vote."));
  }
  return h("section", { class: "carte" },
    h("h2", {}, "Participation"),
    corps);
}

// Ouverture : deux garde-fous seulement (au moins une question, au moins
// un lien actif) ; les avertissements de réglage (share, page publique)
// n'empêchent pas d'ouvrir, le secrétataire en juge.
async function ouvreScrutin(scrutin, ctx) {
  const questions = ctx.store.table("Vote_Questions").filter((q) => q.fields.Seance === scrutin.id);
  const actifs = ctx.store.table("Vote_Liens").filter((l) => l.fields.Seance === scrutin.id && l.fields.Actif !== false);
  if (!questions.length) throw new Error("Mettre au moins une sanction ou question au vote avant d'ouvrir.");
  if (!actifs.length) throw new Error("Générer les liens de vote des membres présents avant d'ouvrir.");
  await ctx.api.update("Vote_Seances", scrutin.id, { Ouvert: true });
  await ctx.recharge();
  annonce("Scrutin ouvert.");
}

// Clôture : cohérence des bulletins (empreintes attendues, doublons),
// décompte par question, PV non signé, copie pour chaque lien actif et
// pièce du dossier (audience « Membre de la section » seulement).
function modaleCloture(scrutin, ctx) {
  const { store } = ctx;
  const questions = questionsScrutin(store, scrutin.id);
  const liens = store.table("Vote_Liens").filter((l) => l.fields.Seance === scrutin.id && l.fields.Actif !== false);
  const qIds = new Set(questions.map((q) => q.id));
  const bulletins = store.table("Votes").filter((v) => qIds.has(v.fields.Question));
  const attendues = new Set(liens.map((l) => String(l.fields.Empreinte || "")));
  const inconnus = bulletins.filter((v) => !attendues.has(String(v.fields.Empreinte || "")));
  const vus = new Map();
  const doublons = [];
  for (const v of bulletins) {
    const cle = v.fields.Question + "|" + String(v.fields.Empreinte || "");
    if (vus.has(cle)) doublons.push(v); else vus.set(cle, v);
  }
  const n = liens.length;
  let retenue = "";
  const lignesResultat = [];
  for (const q of questions) {
    const bs = bulletins.filter((v) => v.fields.Question === q.id);
    const pour = bs.filter((v) => v.fields.Choix === "Pour").length;
    const contre = bs.filter((v) => v.fields.Choix === "Contre").length;
    const abst = bs.filter((v) => v.fields.Choix === "Abstention").length;
    const adoptee = n > 0 && pour * 2 > n;
    if (adoptee && !retenue) retenue = q.fields.Libelle || "";
    lignesResultat.push({
      libelle: q.fields.Libelle || "question sans libellé",
      pour, contre, abst, bulletins: bs.length, adoptee,
    });
  }
  const corps = h("div", {},
    h("p", { style: "margin-top:0" },
      "La clôture fige le scrutin, calcule les décomptes, établit le PV (non signé, diffusion restreinte aux membres et au secrétariat), le joint aux liens de vote actifs et le classe au dossier (audience « Membre de la section »)."),
    h("ul", { style: "margin:0;padding-left:1.2rem" },
      ...lignesResultat.map((r) => h("li", {},
        r.libelle + " : ",
        r.pour + " pour, " + r.contre + " contre, " + r.abst + " abstention" + (r.abst > 1 ? "s" : "") +
        " (" + r.bulletins + " bulletin" + (r.bulletins > 1 ? "s" : "") + " / " + n + " présents)",
        r.adoptee ? " — adoptée" : ""))),
    h("p", { style: "margin:var(--es-3) 0 0" },
      retenue
        ? "Sanction retenue : " + retenue + "."
        : "Aucune sanction n'a réuni la majorité des présents."),
    inconnus.length || doublons.length
      ? h("div", { class: "alerte", role: "alert" },
          inconnus.length
            ? inconnus.length + " bulletin(s) portent une empreinte inconnue (lien révoqué ou bulletin forgé). "
            : "",
          doublons.length
            ? doublons.length + " bulletin(s) doublent une empreinte (double vote). "
            : "",
          "Le PV ne peut pas être établi tant que la cohérence n'est pas rétablie : écarter les bulletins litigieux (table Votes du document) puis relancer la clôture.")
      : h("p", { class: "muted petit" },
          "Cohérence vérifiée : chaque bulletin porte l'empreinte d'un lien actif, aucun doublon."));
  modal("Clôturer le scrutin — délibéré du " + fmtDate(scrutin.fields.Date_Seance), corps,
    inconnus.length || doublons.length ? [] : [{
      libelle: "Clôturer et établir le PV",
      fait: () => clotureScrutin(scrutin, lignesResultat, retenue, n, ctx),
    }]);
}

async function clotureScrutin(scrutin, lignesResultat, retenue, presents, ctx) {
  const { store } = ctx;
  const etab = store.etablissement();
  // Texte du résultat (colonne Resultat, reprise dans le PV).
  const resultat = retenue
    ? "Sanction retenue : " + retenue
    : "Aucune sanction retenue (aucune majorité des présents)";
  // PV : lignes sobres, aucune donnée nominative (scrutin secret).
  const lignes = [
    lignePv("PROCÈS-VERBAL DE VOTE", { taille: 15, gras: true }),
    lignePv("Scrutin secret du délibéré", { taille: 11, ecart: 4 }),
    lignePv((etab && etab.fields.Denomination) || "", { ecart: 12 }),
  ];
  const affaire = store.parId("Affaires", scrutin.fields.Dossier);
  lignes.push(lignePv("Affaire : " + (affaire && affaire.fields.Numero || ""), { ecart: 12 }));
  lignes.push(lignePv("Délibéré du " + fmtDate(scrutin.fields.Date_Seance), { ecart: 4 }));
  lignes.push(lignePv("Votants prévus (membres présents) : " + presents, { ecart: 4 }));
  lignes.push(lignePv("Le scrutin a été conduit à bulletin secret : les questions ont été mises au vote par sévérité décroissante ; la première ayant réuni la majorité des voix des membres présents a été retenue, l'abstention comptant contre l'adoption.", { ecart: 14 }));
  lignes.push(lignePv("DÉCOMPTES PAR QUESTION", { taille: 11, gras: true, ecart: 14 }));
  for (const r of lignesResultat) {
    lignes.push(lignePv(r.libelle, { gras: true, ecart: 10 }));
    lignes.push(lignePv("Pour : " + r.pour + " — Contre : " + r.contre + " — Abstentions : " + r.abst + " — Bulletins : " + r.bulletins + " / " + presents, { retrait: 12, ecart: 3 }));
    lignes.push(lignePv(r.adoptee ? "Adoptée (majorité des présents)" : "Non adoptée", { retrait: 12, ecart: 2 }));
  }
  lignes.push(lignePv("RÉSULTAT", { taille: 11, gras: true, ecart: 14 }));
  lignes.push(lignePv(resultat, { gras: true, ecart: 6 }));
  lignes.push(lignePv("Le présent procès-verbal, établi automatiquement, n'est pas signé ; la décision signée par le président et le secrétaire est établie séparément. Secret des délibérations : diffusion restreinte aux membres de la formation de jugement et au secrétariat.", { ecart: 14 }));
  lignes.push(lignePv("Clôturé le " + new Date().toLocaleDateString("fr-FR") + ".", { ecart: 8 }));
  const octets = pvPdf(lignes);
  const fichier = new File([octets], "pv-vote-" + ((affaire && affaire.fields.Numero) || "scrutin").replace(/[^A-Za-z0-9-]/g, "") + ".pdf", { type: "application/pdf" });
  const attId = await ctx.api.envoieFichier(fichier);
  await ctx.api.update("Vote_Seances", scrutin.id, {
    Ouvert: false, Resultat: resultat, PV: ["L", attId], PV_Genere: true,
  });
  // Copie de la même pièce dans chaque lien actif (référence partagée) :
  // chaque membre télécharge le PV depuis SA cellule publiée, par son jeton.
  const liens = store.table("Vote_Liens").filter((l) => l.fields.Seance === scrutin.id && l.fields.Actif !== false);
  for (const l of liens) {
    await ctx.api.update("Vote_Liens", l.id, { PV: ["L", attId] });
  }
  // Pièce du dossier : copie distincte (la pièce du scrutin peut être
  // purgée à l'échéance RGPD sans toucher au dossier), audience membres.
  const copie = await ctx.api.copieFichier(attId);
  await ctx.api.create("Pieces", {
    Affaire: scrutin.fields.Dossier,
    Nature: "PV",
    Designation: "Procès-verbal de vote (délibéré du " + fmtDate(scrutin.fields.Date_Seance) + ")",
    Date_piece: aujourdhui(),
    Fichier: ["L", copie],
    Fournie_par: "Secrétariat",
    Audience: ["L", "Membre de la section"],
  });
  await ctx.recharge();
  annonce("Scrutin clôturé : PV établi et classé au dossier.");
}

// PV établi : résultat, téléchargement, purge RGPD (carte rétention :
// l'échéance se règle dès la création du scrutin, la passe d'échéancier
// — echeancier.js — vide les bulletins et ferme les liens à l'échéance ;
// le secrétaire archive la décision signée hors outil).
function cartePV(scrutin, affaire, ctx) {
  const { store } = ctx;
  const pieces = store.table("Pieces").filter((p) => p.fields.Affaire === scrutin.fields.Dossier &&
    String(p.fields.Designation || "").indexOf("Procès-verbal de vote") === 0);
  return h("section", { class: "carte" },
    h("h2", {}, "Procès-verbal"),
    h("p", { style: "margin:0 0 var(--es-2)" },
      scrutin.fields.Resultat || "Résultat non établi."),
    h("p", { class: "muted petit", style: "margin:0 0 var(--es-2)" },
      "Le PV est joint à chaque lien de vote actif (téléchargeable par les membres) et classé au dossier de l'affaire" +
      (pieces.length ? " (pièce n° " + (pieces[0].fields.Numero_bordereau || "") + ", audience « Membre de la section »)." : ".")),
    h("p", { class: "muted petit", style: "margin:0" },
      scrutin.fields.Purge_Le
        ? "Purge RGPD réglée : les bulletins seront vidés et les liens de vote fermés au " +
          fmtDate(scrutin.fields.Purge_Le) +
          " par la passe d'échéancier (geste journalisé) ; l'accès du membre est déjà coupé par les règles dès le lendemain. La décision signée, elle, s'archive hors outil."
        : "Purge RGPD suggérée : régler « Purge des bulletins au plus tard le » (six mois après le délibéré) ; à l'échéance, la passe d'échéancier vide les bulletins et ferme les liens de vote. La décision signée, elle, s'archive hors outil."));
}
