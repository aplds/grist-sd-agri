import { h } from "./ui.js";

// Recherche dans les menus déroulants (portage v1, adapté v3).
//
// Les listes de l'outil — personnes, membres, trames, sanctions —
// comptent des dizaines de valeurs. Un <select> natif les présente en
// vrac : pour trouver « Durand », il faut dérouler cent lignes
// à l'œil. Ce module ajoute une recherche au menu : on tape
// quelques lettres, la liste se réduit, on choisit.
//
// Le <select> d'origine n'est ni remplacé ni retiré : il reste la
// source de la valeur. Choisir une entrée lui donne sa valeur puis lui
// envoie un événement change, exactement comme un choix natif.
// Rien de ce qui lit un menu de l'outil n'a à connaître ce module :
// le branchement est global (voir brancheSelectsRecherche), par
// délégation — tout select de plus de SEUIL valeurs s'ouvre
// avec la recherche, où qu'il vive, y compris dans les fenêtres
// modales. Les accents et la casse sont ignorés.

/** Nombre de valeurs au-delà duquel la recherche s'ajoute d'elle-même. */
export const SEUIL_RECHERCHE = 12;

/** Propositions peintes au plus : au-delà, préciser la recherche. */
const MAX_PROPOSITIONS = 200;

/** Plie un texte pour la comparaison : minuscules, sans accent. */
export function plier(texte) {
  return String(texte ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

let panneau = null;
let selectOuvert = null;

function ferme() {
  if (panneau) { panneau.remove(); panneau = null; }
  selectOuvert = null;
  document.removeEventListener("pointerdown", auClicDehors, true);
  document.removeEventListener("keydown", auClavierGlobal, true);
  window.removeEventListener("resize", ferme);
  window.removeEventListener("scroll", auScroll, true);
}

// Un défilement DANS le panneau (la liste des valeurs, au trackpad comme
// à la molette) ne ferme PAS le menu : seul un défilement de la page
// elle-même le ferme (le select d'origine a bougé, le panneau fixe
// ne le surplombe plus).
function auScroll(ev) {
  // ev.target peut être window (événement synthétique ou défilement de la
  // fenêtre elle-même) : contains() exige un Node.
  if (panneau && ev.target instanceof Node && panneau.contains(ev.target)) return;
  ferme();
}

function auClicDehors(ev) {
  if (panneau && !panneau.contains(ev.target) && ev.target !== selectOuvert) ferme();
}

function auClavierGlobal(ev) {
  if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); ferme(); }
}

// Choisit une option : valeur au select, événement change, fermeture.
function choisit(select, option) {
  select.value = option.value;
  option.selected = true;
  ferme();
  select.dispatchEvent(new Event("change", { bubbles: true }));
  select.focus();
}

function peint(select, conteneur, requete) {
  const q = plier(requete);
  const items = [];
  for (const opt of select.options) {
    if (opt.disabled && !opt.value) continue;
    const texte = opt.textContent || "";
    if (q && !plier(texte).includes(q)) continue;
    items.push(opt);
    if (items.length > MAX_PROPOSITIONS) break;
  }
  const liste = conteneur.querySelector(".select-recherche-liste");
  liste.replaceChildren();
  if (!items.length) {
    liste.append(h("p", { class: "muted petit select-recherche-vide" }, "Aucune valeur ne correspond."));
    return;
  }
  for (const opt of items) {
    const actif = String(opt.value) === String(select.value);
    liste.append(h("button", {
      type: "button",
      class: "select-recherche-item" + (actif ? " select-recherche-actif" : ""),
      onclick: () => choisit(select, opt),
    }, opt.textContent || ""));
  }
  const nb = conteneur.querySelector(".select-recherche-compte");
  if (nb) nb.textContent = items.length > MAX_PROPOSITIONS
    ? MAX_PROPOSITIONS + " premières valeurs — précisez la recherche"
    : items.length + (items.length > 1 ? " valeurs" : " valeur");
}

// Ouvre la recherche sur un select : panneau fixe sous le champ, la
// recherche en tête, la liste dessous.
function ouvre(select) {
  ferme();
  selectOuvert = select;
  const rect = select.getBoundingClientRect();
  const recherche = h("input", {
    type: "search",
    class: "select-recherche-champ",
    placeholder: "Taper quelques lettres…",
    "aria-label": "Rechercher dans la liste",
    oninput: () => peint(select, panneau, recherche.value),
    onkeydown: (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        const premier = panneau.querySelector(".select-recherche-item");
        if (premier) premier.click();
      }
      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        const premier = panneau.querySelector(".select-recherche-item");
        if (premier) premier.focus();
      }
    },
  });
  const liste = h("div", { class: "select-recherche-liste", role: "listbox" });
  const compte = h("p", { class: "muted petit select-recherche-compte", style: "margin:4px 10px 6px" });
  panneau = h("div", { class: "select-recherche" },
    recherche, liste, compte);
  document.body.append(panneau);
  const largeur = Math.max(rect.width, 260);
  const gauche = Math.min(Math.max(8, rect.left), window.innerWidth - largeur - 8);
  let haut = rect.bottom + 4;
  const hauteurMax = Math.min(460, window.innerHeight - 16);
  if (haut + Math.min(panneau.offsetHeight || 300, hauteurMax) > window.innerHeight - 8) {
    haut = Math.max(8, rect.top - Math.min(panneau.offsetHeight || 300, hauteurMax) - 4);
  }
  panneau.style.left = gauche + "px";
  panneau.style.top = haut + "px";
  panneau.style.width = largeur + "px";
  peint(select, panneau, "");
  recherche.focus();
  document.addEventListener("pointerdown", auClicDehors, true);
  document.addEventListener("keydown", auClavierGlobal, true);
  window.addEventListener("resize", ferme);
  window.addEventListener("scroll", auScroll, true);
  // La navigation au clavier dans la liste.
  liste.addEventListener("keydown", (ev) => {
    const items = [...liste.querySelectorAll(".select-recherche-item")];
    const i = items.indexOf(document.activeElement);
    if (ev.key === "ArrowDown" && i < items.length - 1) { ev.preventDefault(); items[i + 1].focus(); }
    if (ev.key === "ArrowUp" && i > 0) { ev.preventDefault(); items[i - 1].focus(); }
    if (ev.key === "ArrowUp" && i === 0) { ev.preventDefault(); recherche.focus(); }
  });
}

// Branchement global par délégation : un seul couple de listeners
// pour toute l'application. La décision se prend à l'ouverture —
// un select qui grandit plus tard que son affichage s'ouvre quand même
// avec la recherche.
export function brancheSelectsRecherche() {
  document.addEventListener("mousedown", (ev) => {
    const select = ev.target;
    if (!select || select.tagName !== "SELECT") return;
    if (select.options.length <= SEUIL_RECHERCHE) return;
    ev.preventDefault();
    ouvre(select);
  }, true);
  document.addEventListener("keydown", (ev) => {
    const select = ev.target;
    if (!select || select.tagName !== "SELECT") return;
    if (!["Enter", "ArrowDown", " "].includes(ev.key)) return;
    if (select.options.length <= SEUIL_RECHERCHE) return;
    ev.preventDefault();
    ouvre(select);
  }, true);
}
