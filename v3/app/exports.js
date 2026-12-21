// Exports de listes : « ce qui s'affiche est ce qui part ». Chaque
// écran de liste (pipeline des affaires, séances, archives, corbeille,
// registre des actes) offre les mêmes cinq formats, sur les lignes
// réellement affichées, filtres compris : CSV pour le tableur, Excel
// (.xlsx), PDF par impression, Word (.doc) et OpenDocument (.odt).
// Le HTML porteur est unique : c'est lui que Word ouvre, que
// l'impression sort et que l'export ODT convertit.

import { h, modal, annonce } from "./ui.js";
import { icone } from "./icons.js";
import { construitClasseur } from "./xlsx.js";
import { telecharge } from "./generation.js";
import { telechargeOdt } from "./odt.js";

function echappeTexte(v) {
  return String(v === null || v === undefined ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Date du jour en toutes lettres, pour le sous-titre et le pied.
function dateLongue() {
  return new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

// Le HTML d'une liste : titre, sous-titre, tableau, pied de page. Le
// pied (.print-footer) devient celui du gabarit ODF à l'export ODT.
export function htmlListe(titre, sousTitre, colonnes, lignes) {
  const tete = colonnes.map((c) => "<th>" + echappeTexte(c) + "</th>").join("");
  const corps = lignes
    .map((l) => "<tr>" + l.map((c) => "<td>" + echappeTexte(c) + "</td>").join("") + "</tr>")
    .join("");
  return "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><style>" +
    "body{font-family:Arial,Helvetica,sans-serif;color:#161616;margin:24px 28px}" +
    "h1{font-size:19px;margin:0 0 2px}" +
    "p.sous{margin:0 0 20px;color:#3a3a3a;font-size:13px}" +
    "table{border-collapse:collapse;width:100%}" +
    "th,td{border-bottom:1px solid #d0d3d6;padding:6px 8px;text-align:left;font-size:12.5px;vertical-align:top}" +
    "th{background:#f0f0f0;font-weight:700}" +
    ".print-footer{position:fixed;bottom:0;left:0;right:0;font-size:10px;color:#666}" +
    "</style></head><body>" +
    "<h1>" + echappeTexte(titre) + "</h1>" +
    "<p class=\"sous\">" + echappeTexte(sousTitre || "") + (sousTitre ? " — " : "") +
    "exporté le " + dateLongue() + " : " + lignes.length + " ligne(s).</p>" +
    "<table><thead><tr>" + tete + "</tr></thead><tbody>" + corps + "</tbody></table>" +
    "<div class=\"print-footer\">Cérès — " + echappeTexte(titre) + " — " + dateLongue() + "</div>" +
    "</body></html>";
}

// CSV : BOM UTF-8 (sinon Excel lit les accents en latin-1), séparateur
// point-virgule (usage français), guillemets doublés.
export function telechargeCsv(nom, colonnes, lignes) {
  const csv = (ligne) => ligne
    .map((c) => "\"" + String(c === null || c === undefined ? "" : c).replace(/"/g, "\"\"") + "\"")
    .join(";");
  const contenu = "\ufeff" + [colonnes, ...lignes].map(csv).join("\r\n");
  const blob = new Blob([contenu], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = String(nom).replace(/[\\/:*?"<>|]/g, "-") + ".csv";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// Excel : le writer maison (xlsx.js), une feuille, en-têtes en tête.
export function telechargeExcel(nom, feuille, colonnes, lignes) {
  const blob = construitClasseur([{ nom: feuille || "Liste", lignes: [colonnes, ...lignes] }]);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = String(nom).replace(/[\\/:*?"<>|]/g, "-") + ".xlsx";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// PDF : le HTML dans une iframe hors champ, imprimée puis retirée.
// L'impression du navigateur fait le PDF (Destination : Enregistrer en
// PDF) ; la page de l'application, elle, n'est jamais imprimée.
export function imprimeListe(html) {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.title = "Impression de la liste";
  iframe.style.position = "fixed";
  iframe.style.right = "100%";
  iframe.style.bottom = "100%";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.onload = () => {
    setTimeout(() => {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
      setTimeout(() => iframe.remove(), 60000);
    }, 60);
  };
  iframe.srcdoc = html;
  document.body.append(iframe);
}

// Le bouton d'export des listes : ouvre la boîte des cinq formats.
// donnees() est rappelée à l'ouverture, pas au rendu : la liste
// exportée est celle affichée à l'instant du clic, filtres compris.
export function boutonExportListe(opts) {
  return h("button", {
    class: "btn btn-secondaire btn-petit",
    id: opts.id || "btn-export-liste",
    title: "Exporter la liste (CSV, Excel, PDF, Word, OpenDocument)",
    onclick: () => ouvreExport(opts),
  }, icone("telecharger"), opts.libelle || "Exporter");
}

function ouvreExport(opts) {
  const d = opts.donnees();
  const nom = opts.nomFichier;
  const html = () => htmlListe(opts.titre, opts.sousTitre, d.colonnes, d.lignes);
  modal("Exporter : " + opts.titre,
    h("div", {},
      h("p", {}, d.lignes.length + " ligne(s). Colonnes : " + d.colonnes.join(", ") + "."),
      h("p", { class: "muted" }, "La liste exportée est celle affichée, filtres compris.")),
    [
      { libelle: "CSV", fait: () => { telechargeCsv(nom, d.colonnes, d.lignes); annonce(opts.titre + " exporté (CSV)."); } },
      { libelle: "Excel", fait: () => { telechargeExcel(nom, opts.titre, d.colonnes, d.lignes); annonce(opts.titre + " exporté (Excel)."); } },
      { libelle: "PDF (imprimer)", fait: () => { imprimeListe(html()); annonce("Impression de " + opts.titre + " : choisissez « Enregistrer en PDF »."); } },
      { libelle: "Word", fait: () => { telecharge(nom, html()); annonce(opts.titre + " exporté (Word)."); } },
      { libelle: "OpenDocument", fait: () => { telechargeOdt(nom, html(), { titre: opts.titre }); annonce(opts.titre + " exporté (OpenDocument)."); } },
    ]);
}
