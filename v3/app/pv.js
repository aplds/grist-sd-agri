// PV de vote : générateur PDF sobre, sans dépendance (même mécanique
// que le PDF de démonstration de la vue publique : texte ASCII pur,
// accents en octal WinAnsi, polices Type1 standard, offsets xref
// calculés sur la longueur en caractères). Le document rendu est un
// procès-verbal de scrutin secret : aucune donnée nominative n'y figure
// (les bulletins sont anonymes), il n'est pas signé (R. 811-38 : la
// décision est signée, pas le PV du vote) et sa diffusion reste
// restreinte aux membres de la formation et au secrétariat.

// Chaîne PDF : texte échappé, accents convertis en octal WinAnsi (les
// polices Type1 standard n'acceptent pas l'UTF-8). La chaîne reste en
// ASCII pur : sa longueur en caractères égale sa longueur en octets et
// les offsets du xref restent justes.
function chainePdf(s) {
  let out = "";
  for (const ch of String(s || "")) {
    const c = ch.codePointAt(0);
    if (ch === "(" || ch === ")") out += "\\" + ch;
    else if (ch === "\\") out += "\\\\";
    else if (c >= 0x20 && c <= 0x7e) out += ch;
    else if (c >= 0xa0 && c <= 0xff) out += "\\" + c.toString(8).padStart(3, "0");
    else out += " ";
  }
  return out;
}

// Une ligne du PV : texte, taille de police, gras, retrait (points),
// écart vertical avant la ligne (points).
export function lignePv(texte, opts = {}) {
  return {
    texte: String(texte || ""),
    taille: opts.taille || 10,
    gras: !!opts.gras,
    retrait: opts.retrait || 0,
    ecart: opts.ecart || 0,
  };
}

// A4 portrait, marges 50 pt, haut de page 790, bas de page 60. Les lignes
// passent à la page suivante quand la place manque ; les lignes trop
// longues sont ramenées à la ligne (le PV reste lisible, jamais déborde).
export function pvPdf(lignes) {
  const MARGE = 50;
  const HAUT = 790;
  const BAS = 60;
  const LARGEUR = 595 - 2 * MARGE;
  // Retour à la ligne : largeur moyenne d'un caractère Helvetica ≈ 0,52
  // fois la taille ; les lignes suivantes d'un même paragraphe sont
  // indentées de 12 pt.
  const etendues = [];
  for (const l of lignes) {
    const taille = l.taille || 10;
    const retrait = l.retrait || 0;
    const maxCar = Math.max(20, Math.floor((LARGEUR - retrait - 12) / (taille * 0.52)));
    const mots = String(l.texte || "").split(/\s+/).filter(Boolean);
    const morceaux = [];
    let courante = "";
    for (const m of mots) {
      if (!courante) { courante = m; continue; }
      if ((courante + " " + m).length <= maxCar) courante += " " + m;
      else { morceaux.push(courante); courante = m; }
    }
    if (courante) morceaux.push(courante);
    if (!morceaux.length) morceaux.push("");
    morceaux.forEach((txt, i) => etendues.push({
      ...l, texte: txt,
      ecart: i === 0 ? (l.ecart || 0) : 3,
      retrait: retrait + (i === 0 ? 0 : 12),
    }));
  }
  const pages = [];
  let cour = [];
  let y = HAUT;
  for (const l of etendues) {
    const h = (l.ecart || 0) + (l.taille || 10) * 1.35;
    if (y - h < BAS && cour.length) {
      pages.push(cour);
      cour = [];
      y = HAUT;
    }
    y -= h;
    cour.push({ ...l, y });
  }
  if (cour.length) pages.push(cour);

  // Positionnement ABSOLU de chaque ligne par Tm (matrice texte) : Td
  // serait RELATIF à la ligne précédente et empilerait les ordonnées,
  // envoyant tout le texte hors page sauf la première ligne.
  const fluxParPage = pages.map((pg) => {
    let flux = "BT";
    for (const l of pg) {
      flux += " /F" + (l.gras ? 2 : 1) + " " + (l.taille || 10) + " Tf " +
        "1 0 0 1 " + (MARGE + (l.retrait || 0)) + " " + l.y + " Tm (" + chainePdf(l.texte) + ") Tj";
    }
    return flux + " ET";
  });

  // Objets : 1 catalogue, 2 pages, puis par page (page + contenu), puis
  // les deux polices. Les numéros d'objet se calculent d'un seul trait.
  const objets = [];
  const nPages = pages.length;
  const numFont1 = 3 + nPages * 2;
  const numFont2 = numFont1 + 1;
  objets[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  const kids = [];
  for (let i = 0; i < nPages; i++) kids.push((3 + i * 2) + " 0 R");
  objets[2] = "<< /Type /Pages /Kids [" + kids.join(" ") + "] /Count " + nPages + " >>";
  for (let i = 0; i < nPages; i++) {
    const numPage = 3 + i * 2;
    const numContenu = numPage + 1;
    objets[numPage] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] " +
      "/Resources << /Font << /F1 " + numFont1 + " 0 R /F2 " + numFont2 + " 0 R >> >> " +
      "/Contents " + numContenu + " 0 R >>";
    const flux = fluxParPage[i];
    objets[numContenu] = "<< /Length " + flux.length + " >>\nstream\n" + flux + "\nendstream";
  }
  // WinAnsiEncoding indispensable : sans elle, les polices de base 14
  // utilisent StandardEncoding et les accents octalés (ex. \310 = È)
  // rendent faux (PROC¨S-VERBAL).
  objets[numFont1] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objets[numFont2] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";

  const max = numFont2;
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  for (let n = 1; n <= max; n++) {
    offsets[n] = pdf.length;
    pdf += n + " 0 obj\n" + (objets[n] || "<< >>") + "\nendobj\n";
  }
  const xref = pdf.length;
  pdf += "xref\n0 " + (max + 1) + "\n0000000000 65535 f \n";
  for (let n = 1; n <= max; n++) pdf += String(offsets[n]).padStart(10, "0") + " 00000 n \n";
  pdf += "trailer\n<< /Size " + (max + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF";
  return new TextEncoder().encode(pdf);
}
