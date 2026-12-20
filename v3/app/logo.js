// Logo Cérès inline : épi de blé du dépôt (assets/logo-ceres.svg),
// reproduit en SVG dans le DOM pour que currentColor suive l'encre du
// thème — un <img> figerait le trait en noir, invisible en thème sombre.
// Le logo de l'établissement (colonne Logo de la table Etablissement)
// reste servi en <img> : c'est un fichier externe choisi par l'établissement.

const NS = "http://www.w3.org/2000/svg";
const CHEMINS_CERES = ["M16 29V14", "M9.8 17 16 11.4 22.2 17", "M9.8 11.6 16 6 22.2 11.6", "M16 2.6V5.4"];

export function logoCeres(taille = 34) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 32 32");
  svg.setAttribute("width", String(taille));
  svg.setAttribute("height", String(taille));
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2.2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  for (const d of CHEMINS_CERES) {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    svg.append(p);
  }
  return svg;
}
