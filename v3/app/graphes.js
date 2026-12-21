// Graphiques du tableau de bord et du rapport d'activité : dessinés à la
// main en SVG, sans dépendance. Les couleurs vivent dans les variables
// CSS du document — les graphiques suivent le thème clair ou sombre.

import { h } from "./ui.js";

const NS = "http://www.w3.org/2000/svg";

// Palette sobre, ordre stable : la première part prend la couleur de la
// marque, les suivantes s'étagent.
const PALETTE = ["var(--brand)", "#c2564b", "#3f9d63", "#d1813c", "#7a6fd0", "#4f97b5", "#b35b8d", "#8a8f98"];

export function couleur(i) { return PALETTE[i % PALETTE.length]; }

function svg(tag, attrs, ...enfants) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, String(v));
  for (const e of enfants) if (e !== null && e !== undefined) el.append(e);
  return el;
}

function texte(x, y, contenu, attrs) {
  const t = svg("text", { x, y, "font-size": 11, fill: "var(--ink-2)", ...(attrs || {}) });
  t.append(document.createTextNode(String(contenu)));
  return t;
}

const arrondi = (n) => Math.round(n * 100) / 100;

// Anneau : les parts en secteurs d'anneau, le total au centre.
// parties : [{ valeur }], dans l'ordre de la légende.
export function anneauSVG(parties, taille = 150) {
  const total = parties.reduce((s, p) => s + (p.valeur || 0), 0);
  const cx = 75, cy = 75, r = 58, ep = 22;
  const g = svg("svg", { viewBox: "0 0 150 150", width: taille, role: "img", "aria-label": "Anneau des répartitions" });
  if (!total) {
    g.append(svg("circle", { cx, cy, r, fill: "none", stroke: "var(--border)", "stroke-width": ep }));
    g.append(texte(cx, cy + 5, "0", { "text-anchor": "middle", "font-size": 16, "font-weight": 700, fill: "var(--ink-2)" }));
    return g;
  }
  const C = 2 * Math.PI * r;
  let cumul = 0;
  parties.forEach((p, i) => {
    if (!p.valeur) return;
    const part = (p.valeur / total) * C;
    g.append(svg("circle", {
      cx, cy, r, fill: "none", stroke: couleur(i), "stroke-width": ep,
      "stroke-dasharray": arrondi(part) + " " + arrondi(C - part),
      "stroke-dashoffset": arrondi(-cumul),
      transform: "rotate(-90 " + cx + " " + cy + ")",
    }));
    cumul += part;
  });
  g.append(texte(cx, cy + 5, String(total), { "text-anchor": "middle", "font-size": 16, "font-weight": 700, fill: "var(--ink)" }));
  return g;
}

// Camembert : secteurs pleins, séparés par un trait du fond.
export function camembertSVG(parties, taille = 150) {
  const total = parties.reduce((s, p) => s + (p.valeur || 0), 0);
  const g = svg("svg", { viewBox: "0 0 150 150", width: taille, role: "img", "aria-label": "Camembert des répartitions" });
  const cx = 75, cy = 75, r = 70;
  if (!total) {
    g.append(svg("circle", { cx, cy, r, fill: "var(--bg-alt)" }));
    return g;
  }
  let a0 = -Math.PI / 2;
  parties.forEach((p, i) => {
    if (!p.valeur) return;
    const a1 = a0 + (p.valeur / total) * 2 * Math.PI;
    const x0 = arrondi(cx + r * Math.cos(a0)), y0 = arrondi(cy + r * Math.sin(a0));
    const x1 = arrondi(cx + r * Math.cos(a1)), y1 = arrondi(cy + r * Math.sin(a1));
    const large = (a1 - a0) > Math.PI ? 1 : 0;
    g.append(svg("path", {
      d: "M " + cx + " " + cy + " L " + x0 + " " + y0 +
        " A " + r + " " + r + " 0 " + large + " 1 " + x1 + " " + y1 + " Z",
      fill: couleur(i), stroke: "var(--bg)", "stroke-width": 1,
    }));
    a0 = a1;
  });
  return g;
}

// Colonnes : une barre par catégorie (les mois de l'année, par exemple).
export function colonnesSVG(categories, largeur = 320) {
  const W = largeur, H = 150, base = 118, haut = 96;
  const max = Math.max(1, ...categories.map((c) => c.valeur || 0));
  const pas = W / Math.max(1, categories.length);
  const g = svg("svg", { viewBox: "0 0 " + W + " " + H, width: "100%", role: "img", "aria-label": "Colonnes des répartitions", style: "max-width:" + W + "px" });
  g.append(svg("line", { x1: 0, y1: base, x2: W, y2: base, stroke: "var(--border)" }));
  categories.forEach((c, i) => {
    const ht = Math.round(((c.valeur || 0) / max) * haut);
    const x = arrondi(i * pas + pas * 0.2), w = arrondi(pas * 0.6);
    if (c.valeur) g.append(svg("rect", { x, y: base - ht, width: w, height: ht, fill: "var(--brand)", rx: 2 }));
    g.append(texte(arrondi(x + w / 2), base + 14, c.label, { "text-anchor": "middle" }));
    if (c.valeur) g.append(texte(arrondi(x + w / 2), base - ht - 4, String(c.valeur), { "text-anchor": "middle", "font-size": 10 }));
  });
  return g;
}

// Barres horizontales en HTML : le texte reste du texte (sélectionnable,
// lu par les lecteurs d'écran), la couleur suit la palette.
export function barresHTML(parties, id) {
  const max = Math.max(1, ...parties.map((p) => p.valeur || 0));
  return h("ul", { class: "barres", ...(id ? { id } : {}) },
    ...parties.map((p, i) => h("li", { class: "barre-ligne" },
      h("span", { class: "barre-libelle" }, p.label),
      h("span", { class: "barre-piste" },
        h("span", { class: "barre-valeur", style: "width:" + Math.round(((p.valeur || 0) / max) * 100) + "%;background:" + couleur(i) })),
      h("span", { class: "barre-nombre mono" }, String(p.valeur || 0)))));
}

// Légende des graphiques en secteurs : pastille, libellé, valeur.
export function legendeHTML(parties) {
  return h("ul", { class: "graphe-legende" },
    ...parties.map((p, i) => h("li", {},
      h("span", { class: "graphe-pastille", style: "background:" + couleur(i) }),
      p.label + " (" + (p.valeur || 0) + ")")));
}
