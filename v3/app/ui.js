// Outils de rendu v3 : éléments, badges d'état, dates, modales.
// Aucun HTML brut de saisie utilisateur : tout passe par h() ou echap().

import { icone } from "./icons.js";

export function h(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") e.className = v;
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : String(v));
  }
  for (const f of enfants.flat(9)) {
    if (f === null || f === undefined || f === false) continue;
    e.append(f && f.nodeType ? f : document.createTextNode(String(f)));
  }
  return e;
}

export function echap(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

// Couleurs sobres par famille d'état (machine à états, table Etapes).
const FAMILLES_ETAT = {
  "Pré-saisine": "badge-neutre",
  "Poursuite décidée": "badge-neutre",
  "Enregistrée": "badge-neutre",
  "Saisine": "badge-bleu",
  "Communication": "badge-bleu",
  "Instruction": "badge-bleu",
  "Rapport reçu": "badge-bleu",
  "Proposition": "badge-bleu",
  "Entretien": "badge-bleu",
  "Réponse": "badge-bleu",
  "Examen": "badge-orange",
  "Audience": "badge-orange",
  "Délibéré": "badge-orange",
  "Décision rendue": "badge-orange",
  "Homologation": "badge-orange",
  "Notifiée": "badge-vert",
  "Appel": "badge-vert",
  "Terminée": "badge-neutre",
};

export function badgeEtat(etat) {
  return h("span", { class: "badge " + (FAMILLES_ETAT[etat] || "badge-neutre") }, etat || "—");
}

// Famille de couleurs d'un état, sans le préfixe « badge- » (liserés, entêtes).
export function familleEtat(etat) {
  return (FAMILLES_ETAT[etat] || "badge-neutre").replace("badge-", "");
}

export function fmtDate(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[3] + "/" + m[2] + "/" + m[1] : (iso ? String(iso) : "—");
}

// Date et heure « JJ/MM/AAAA à HH:MM » (messages du dossier).
export function fmtDateHeure(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  return m ? m[3] + "/" + m[2] + "/" + m[1] + " à " + m[4] + ":" + m[5] : fmtDate(iso);
}

// Horodatage local « AAAA-MM-JJTHH:MM » : Grist stocke des instants
// absolus (epoch) ; les discussions s'affichent à l'heure du lecteur.
export function isoLocale(d) {
  const p = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
}

export function aujourdhui() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

export function joursRestes(iso) {
  if (!iso) return null;
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const cible = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const cejour = new Date(); 
  const ref = Date.UTC(cejour.getFullYear(), cejour.getMonth(), cejour.getDate());
  return Math.round((cible - ref) / 86400000);
}

export function badgeEcheance(iso) {
  if (!iso) return h("span", { class: "muted petit" }, "pas d'échéance");
  const j = joursRestes(iso);
  const cls = j < 0 ? "badge-rouge" : j <= 7 ? "badge-rouge" : j <= 15 ? "badge-orange" : "badge-neutre";
  const suffixe = j < 0 ? " (échéue)" : j <= 30 ? " (J–" + j + ")" : "";
  return h("span", { class: "badge " + cls + " mono" }, fmtDate(iso) + suffixe);
}

// Modale accessible : role="dialog" + aria-modal, focus piégé au clavier
// (Tab circule dans la modale), Échap ferme, et le focus revient à l'élément
// focalisé avant l'ouverture. Retourne une fonction de fermeture.
let nModal = 0;
export function modal(titre, corps, actions = [], opts = {}) {
  const precedent = document.activeElement;
  const idTitre = "modal-titre-" + (++nModal);
  const ferme = () => {
    if (!fond.isConnected) return;
    fond.remove();
    document.removeEventListener("keydown", auClavier, true);
    if (precedent && typeof precedent.focus === "function") precedent.focus();
  };
  const btnFerme = h("button", { class: "btn btn-secondaire btn-petit", onclick: ferme }, icone("fermer"), "Fermer");
  const btnX = h("button", {
    class: "btn btn-secondaire btn-petit btn-icone",
    "aria-label": "Fermer la boîte de dialogue",
    title: "Fermer (Échap)",
    onclick: ferme,
  }, icone("fermer"));
  const barre = actions.length
    ? h("div", { style: "display:flex;gap:0.5rem;margin-top:1rem;flex-wrap:wrap" },
        ...actions.map((a) => h("button", {
          class: "btn btn-petit " + (a.secondaire ? "btn-secondaire" : ""),
          onclick: async () => {
            try {
              await a.fait();
              if (a.ferme !== false) ferme();
            } catch (e) {
              alerte(corps.parentElement || document.body, String(e));
            }
          },
        }, a.libelle)), btnFerme)
    : h("div", { style: "margin-top:1rem;text-align:right" }, btnFerme);
  const fond = h("div", { class: "modal-fond" + (opts.large ? " modal-large" : ""), onclick: (ev) => { if (ev.target === fond) ferme(); } },
    h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-labelledby": idTitre },
      h("div", { class: "modal-titre" }, h("h3", { id: idTitre }, titre), btnX),
      corps,
      barre));
  function auClavier(ev) {
    if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); ferme(); return; }
    if (ev.key !== "Tab") return;
    const focusables = [...fond.querySelectorAll("button, [href], input, select, textarea, summary, [tabindex]")]
      .filter((e) => !e.disabled && e.tabIndex !== -1 && e.offsetParent !== null);
    if (!focusables.length) return;
    const premier = focusables[0];
    const dernier = focusables[focusables.length - 1];
    if (ev.shiftKey && (document.activeElement === premier || !fond.contains(document.activeElement))) {
      ev.preventDefault(); dernier.focus();
    } else if (!ev.shiftKey && (document.activeElement === dernier || !fond.contains(document.activeElement))) {
      ev.preventDefault(); premier.focus();
    }
  }
  document.addEventListener("keydown", auClavier, true);
  document.body.append(fond);
  const premier = fond.querySelector("input, select, textarea, summary, button:not(.btn-icone)");
  (premier || btnX).focus();
  return ferme;
}

// Région aria-live (role="status") : annonces non visuelles des changements
// d'état (navigation entre vues, rechargement des données, dépôt en cours).
let zoneLive = null;
export function annonce(message) {
  if (!zoneLive || !zoneLive.isConnected) {
    zoneLive = document.getElementById("sr-live") ||
      h("div", { id: "sr-live", class: "sr-only", role: "status", "aria-live": "polite" });
    if (!zoneLive.isConnected) document.body.append(zoneLive);
  }
  zoneLive.textContent = "";
  zoneLive.textContent = String(message);
}

// Champ de formulaire dont le label est explicitement associé au contrôle
// (for/id) : requis pour les lecteurs d'écran.
let nChamp = 0;
export function champLibelle(libelle, controle) {
  const id = controle.id || ("champ-" + (++nChamp));
  controle.setAttribute("id", id);
  return h("div", { class: "champ" }, h("label", { for: id }, libelle), controle);
}

export function alerte(conteneur, message) {
  const a = h("div", { class: "alerte", role: "alert" }, message);
  conteneur.prepend(a);
  setTimeout(() => a.remove(), 6000);
}
