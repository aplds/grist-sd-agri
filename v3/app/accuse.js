// Accusés de lecture : la trace du geste du lecteur de l'espace public
// (ouverture de l'aperçu, téléchargement), écrite par le share publié
// sur la table Accuses, devient ici un accusé de lecture PDF — non
// signé, horodaté. Deux exemplaires d'une même trace : versé au dossier
// de l'affaire (rubrique « Accusés de lecture ») et publié dans l'espace
// de suivi de la personne concernée, qui conserve ainsi sa propre trace.
// La publication suit l'audience de la pièce : l'audience du lecteur
// (sa qualité), donc son accusé ne paraît jamais dans l'espace d'une
// autre qualité ; une trace de qualité inconnue reste au dossier seul.

import { aujourdhui } from "./ui.js";
import { roleActif } from "./roles.js";
import { resynchroniseSuivisActifs } from "./views/affaire.js";
import { AUDIENCES_PUB } from "../schema.js";

// Texte PDF : échappement des parenthèses, accents en octal WinAnsi —
// les polices Type1 standard n'acceptent pas l'UTF-8, et la chaîne reste
// en ASCII pur : sa longueur en caractères égale sa longueur en octets,
// les offsets du xref restent justes (même contrainte que la page
// publique, chainePdf de public/app.js).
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

// L'accusé de lecture : un PDF minimal, une page, texte seul. Non signé :
// il atteste d'un geste (ouverture, téléchargement) horodaté, pas d'une
// volonté formalisée ; c'est une trace d'exploitation versée au dossier,
// pas une pièce de procédure.
export function pdfAccuse({ numero, piece, qualite, geste, horodatage }) {
  const lignes = [
    ["Accusé de lecture", 16],
    ["Dossier : " + numero, 11],
    ["Document : " + piece, 11],
    ["Lu par : " + qualite, 11],
    ["Geste : " + geste, 11],
    ["Horodatage : " + horodatage, 11],
  ];
  let flux = "BT\n";
  let y = 780;
  for (const [texte, taille] of lignes) {
    flux += "/F1 " + taille + " Tf 50 " + y + " Td (" + chainePdf(texte) + ") Tj\n";
    y -= taille + 14;
  }
  flux += "/F1 9 Tf 50 " + (y - 10) + " Td (" + chainePdf(
    "Document consulté depuis l'espace de suivi en ligne. Trace automatique, non signée, versée au dossier de l'affaire et remise à la personne concernée dans son espace de suivi."
  ) + ") Tj\nET";
  const objets = {
    1: "<< /Type /Catalog /Pages 2 0 R >>",
    2: "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    3: "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    4: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    5: "<< /Length " + flux.length + " >>\nstream\n" + flux + "\nendstream",
  };
  let pdf = "%PDF-1.4\n";
  const offsets = {};
  for (const n of [1, 2, 3, 4, 5]) {
    offsets[n] = pdf.length;
    pdf += n + " 0 obj\n" + objets[n] + "\nendobj\n";
  }
  const xref = pdf.length;
  pdf += "xref\n0 6\n0000000000 65535 f \n";
  for (const n of [1, 2, 3, 4, 5]) pdf += String(offsets[n]).padStart(10, "0") + " 00000 n \n";
  pdf += "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF";
  return new TextEncoder().encode(pdf);
}

// Le traitement : chaque trace non traitée devient un accusé PDF versé
// au dossier de l'affaire correspondante. La trace orpheline (numéro
// inconnu : jeton forgé, affaire renommée) reste en attente — visible
// dans la table par le secrétariat, sans bloquer les autres. Le versement
// retente au cycle suivant en cas d'échec ; le compte rendu permet au
// cycle appelant de recharger les données avant le rendu.
export async function traiteAccuses(ctx) {
  const role = roleActif();
  if (!role || !role.ecriture) return 0;
  const { store, api } = ctx;
  const enAttente = store.table("Accuses").filter((a) => !a.fields.Traite);
  let verses = 0;
  const affairesTouchees = new Set();
  for (const a of enAttente) {
    const affaire = store.table("Affaires")
      .find((x) => String(x.fields.Numero || "") === String(a.fields.Numero || ""));
    if (!affaire) continue;
    try {
      const piece = String(a.fields.Nom_piece || "document");
      const octets = pdfAccuse({
        numero: String(a.fields.Numero || ""),
        piece,
        qualite: String(a.fields.Qualite || ""),
        geste: String(a.fields.Geste || ""),
        horodatage: String(a.fields.Date || ""),
      });
      const nom = "accuse-lecture-" + piece.replace(/[^\w.-]+/g, "-") + ".pdf";
      const idFichier = await api.envoieFichier(new File([octets], nom, { type: "application/pdf" }));
      const qualite = String(a.fields.Qualite || "");
      const audience = AUDIENCES_PUB.includes(qualite) ? qualite : "";
      await api.create("Pieces", {
        Affaire: affaire.id,
        Designation: "Accusé de lecture — " + piece,
        Dossier: "Accusés de lecture",
        Date_piece: aujourdhui(),
        Fichier: ["L", idFichier],
        // Audience du lecteur : l'accusé paraît dans SON espace de
        // suivi (et seulement le sien ; une qualité inconnue reste au
        // dossier seul, audience vide).
        Audience: audience ? ["L", audience] : ["L"],
      });
      await api.update("Accuses", a.id, { Traite: true });
      verses++;
      affairesTouchees.add(affaire.id);
    } catch (e) {
      // Silencieux : retenté au prochain cycle, la trace reste visible
      // dans la table pour le secrétariat.
    }
  }
  // Republication immédiate : la personne voit son accusé sans attendre
  // la prochaine ouverture de fiche par le secrétariat. La resync est
  // idempotente (elle ne republie qu'à l'écart), donc sans risque ici.
  for (const id of affairesTouchees) {
    const affaire = store.affaire(id);
    if (affaire) await resynchroniseSuivisActifs(affaire, ctx).catch(() => {});
  }
  return verses;
}
