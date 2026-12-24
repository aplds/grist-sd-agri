// Icônes v3 : jeu unique d'icônes SVG inline — monochrome (currentColor),
// taille normalisée, aria-hidden (décoratives). C'est la seule source
// d'icônes de l'interface : aucun emoji ni texte utilisé comme icône.
// Tout bouton composé d'une seule icône porte un aria-label explicite.

const CHEMINS = {
  accueil: "M2.5 8 8 2.8 13.5 8 M4 7.2V13.2h8V7.2",
  seances: "M3 5.5h10v7.5H3z M3 8h10 M5.5 3.5v3 M10.5 3.5v3",
  vote: "M2.5 6.5h11v7h-11z M5.6 6.5 8 3l2.4 3.5 M8 9.2v2.2",
  archives: "M2.5 3.5h11v2.8h-11z M4 6.3V13h8V6.3 M6.5 9.3h3",
  corbeille: "M3 4.5h10 M6.5 4.5v-1.6h3v1.6 M4.4 4.5l.6 8.2h6l.6-8.2 M6.5 7v4.2 M9.5 7v4.2",
  textes: "M3 3.5h4.2A1.8 1.8 0 0 1 9 5.3v7.9a1.4 1.4 0 0 0-1.4-1.4H3z M13 3.5H8.8A1.8 1.8 0 0 0 7 5.3v7.9a1.4 1.4 0 0 1 1.4-1.4H13z",
  plus: "M8 3v10 M3 8h10",
  telecharger: "M8 2.5v7.2 M5 7l3 3 3-3 M3 11.5v2h10v-2",
  bouclier: "M8 2.4l4.4 1.6v3.4c0 2.8-1.8 4.9-4.4 5.8-2.6-.9-4.4-3-4.4-5.8V4z M6.2 8l1.3 1.3 2.3-2.6",
  fermer: "M4 4l8 8 M12 4l-8 8",
  piece: "M9.8 3.2 12.4 5.8a2.2 2.2 0 0 1 0 3.1l-4.6 4.6a1.6 1.6 0 0 1-2.2-2.2l4.4-4.4",
  doc: "M4 2.5h4.6L12 5.9v7.6H4z M8.6 2.5v3.4H12 M6 8.2h4 M6 10.6h4",
  message: "M3 3.5h10v6.6H8.2L5.2 12.6v-2.5H3z",
  envoyer: "M14.3 1.7L2.3 7.3l4.6 1.8 1.8 4.6z M6.9 9.1l7.4-7.4",
  recherche: "M7 12.4a5.4 5.4 0 1 0 0-10.8 5.4 5.4 0 0 0 0 10.8z M10.9 10.9l2.6 2.6",
  soleil: "M8 5.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z M8 1.6v1.6 M8 12.8v1.6 M1.6 8h1.6 M12.8 8h1.6 M3.5 3.5l1.1 1.1 M11.4 11.4l1.1 1.1 M12.5 3.5l-1.1 1.1 M4.6 11.4l-1.1 1.1",
  lune: "M13.2 9.6A5.6 5.6 0 1 1 6.4 2.8a4.6 4.6 0 0 0 6.8 6.8z",
  rafraichir: "M13.2 8a5.2 5.2 0 1 1-1.5-3.7 M13.2 2.4v2.6h-2.6",
  restaurer: "M3 7.2h5.8a3 3 0 1 1 0 6H6 M3 7.2 5.4 4.8 M3 7.2l2.4 2.4",
  imprimer: "M5 2.5h6v2.5H5z M3 5.5h10v4H3z M4.5 8v5.5h7V8 M6 10.5h4",
  alerte: "M8 2.6 14.2 13H1.8z M8 6.4v3 M8 11.2v.4",
  depose: "M8 13.5V6.3 M5 9.2l3-3 3 3 M3 11.5v2h10v-2",
  variable: "M6.2 3.2C4.8 3.2 5 5.4 5 6.6c0 1-.4 1.4-1.5 1.4 1.1 0 1.5.4 1.5 1.4 0 1.2-.2 3.4 1.2 3.4 M9.8 3.2c1.4 0 1.2 2.2 1.2 3.4 0 1 .4 1.4 1.5 1.4-1.1 0-1.5.4-1.5 1.4 0 1.2.2 3.4-1.2 3.4",
  ia: "M8 2.4l1.5 3.9 3.9 1.5-3.9 1.5L8 13.2 6.5 9.3 2.6 7.8l3.9-1.5z M12.3 10.7l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z",
  parametres: "M2.5 5h11 M2.5 11h11 M7.7 5m-1.7 0a1.7 1.7 0 1 0 3.4 0 1.7 1.7 0 1 0-3.4 0 M8.9 11m-1.7 0a1.7 1.7 0 1 0 3.4 0 1.7 1.7 0 1 0-3.4 0",
  retour: "M9.8 3.5 5.3 8l4.5 4.5 M5.3 8H13",
  check: "M3 8.4l3.3 3.3L13 4.8",
  crayon: "M10.3 2.8l2.9 2.9-7.5 7.5-3.4.5.5-3.4z M9.6 3.5l2.9 2.9",
  gras: "M4.4 3.2h4.4a2.7 2.7 0 0 1 .5 5.4H4.4z M4.4 8.6h5a2.8 2.8 0 0 1 .5 5.6H4.4z",
  italique: "M10.3 3.2H6.2 M9.8 12.8H5.7 M9.1 3.2 6.9 12.8",
  souligne: "M5 3.2v4.8a3 3 0 0 0 6 0V3.2 M3.6 13.6h8.8",
  "liste-puces": "M2.6 3.8h1.2v1.2H2.6z M2.6 7.4h1.2v1.2H2.6z M2.6 11h1.2v1.2H2.6z M5.4 4.4h8 M5.4 8h8 M5.4 11.6h8",
  "liste-nombres": "M3 2.8v2.6 M2.3 3.3l.7-.5 M5.2 4.1h8.2 M3 7.6v2.6 M2.3 8.1l.7-.5 M5.2 8.9h8.2 M3 12.4v2.6 M2.3 12.9l.7-.5 M5.2 13.7h8.2",
  "aligner-gauche": "M3 4h10 M3 8h6.6 M3 12h8.4",
  "aligner-centre": "M3 4h10 M4.7 8h6.6 M3.8 12h8.4",
  "aligner-droite": "M3 4h10 M6.4 8h6.6 M4.6 12h8.4",
  "aligner-justifie": "M3 4h10 M3 8h10 M3 12h10",
  dossier: "M2.5 4.5h4l1.2 1.6h5.8v6.4h-11z",
  liste: "M3 4.6h14v1.6H3zM3 9.2h14v1.6H3zM3 13.8h14v1.6H3z",
  grille: "M3 3.6h5.6v5.6H3zM11.4 3.6H17v5.6h-5.6zM3 10.8h5.6v5.6H3zM11.4 10.8H17v5.6h-5.6z",
  chevron: "M6 3.5 10.5 8 6 12.5",
  oeil: "M1.6 8C2.7 5.3 5.1 3.4 8 3.4S13.3 5.3 14.4 8C13.3 10.7 10.9 12.6 8 12.6S2.7 10.7 1.6 8z M8 6.3a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4z",
  lien: "M6.2 9.8a2.9 2.9 0 0 0 4.1 0l2.2-2.2a2.9 2.9 0 0 0-4.1-4.1l-.9.9 M9.8 6.2a2.9 2.9 0 0 0-4.1 0l-2.2 2.2a2.9 2.9 0 0 0 4.1 4.1l.9-.9",
  copier: "M5.5 5.5h7v7h-7z M3 10.5V3h7.5",
  mail: "M2.5 4.5h11v7.5h-11z M2.5 5.2l5.5 4 5.5-4",
  zip: "M3 2.5h10v11H3z M8 2.5v2.6 M8 6.6v1.4 M8 9v1.4 M8 11.4V13",
};

export const NOMS_ICONES = Object.keys(CHEMINS);

const NS = "http://www.w3.org/2000/svg";

// Renvoie un élément <svg> inline décoratif (aria-hidden), à lisérer via
// currentColor ; la taille est normalisée (16 px par défaut).
export function icone(nom, taille = 16) {
  const d = CHEMINS[nom];
  if (!d) throw new Error("icône inconnue : " + nom);
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", String(taille));
  svg.setAttribute("height", String(taille));
  svg.setAttribute("class", "icone");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.5");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", d);
  svg.append(p);
  return svg;
}
