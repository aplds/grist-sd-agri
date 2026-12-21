// Classeur Excel (.xlsx) minimal, sans dépendance : un classeur est une
// archive ZIP de fichiers XML (writer maison zip.js, méthode STORE). Une
// feuille par table, valeurs en chaînes inline ; les dates restent en ISO,
// lisibles partout sans gymnastique de sérialisation Excel.

import { construitZip } from "./zip.js";

const esc = (v) => String(v === null || v === undefined ? "" : v)
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&apos;");

// Numéro de colonne (1) vers sa référence (A, B, ... AA).
function colRef(n) {
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function feuilleXml(lignes) {
  let corps = "";
  lignes.forEach((ligne, i) => {
    corps += "<row r=\"" + (i + 1) + "\">";
    ligne.forEach((v, j) => {
      corps += "<c r=\"" + colRef(j + 1) + (i + 1) + "\" t=\"inlineStr\"><is><t xml:space=\"preserve\">" + esc(v) + "</t></is></c>";
    });
    corps += "</row>";
  });
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + corps + "</sheetData></worksheet>";
}

// Construit le classeur à partir de feuilles [{ nom, lignes }] où lignes
// est un tableau de tableaux de valeurs (la première ligne porte les
// entêtes). Retourne un Blob .xlsx.
export function construitClasseur(feuilles) {
  const entetesRel = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    "</Relationships>";
  const entetes = [];
  const feuillesXml = [];
  const relations = [];
  const overrides = [];
  const utilises = new Set();
  feuilles.forEach((f, i) => {
    let nom = String((f && f.nom) || "Feuille").replace(/[\\/?*\[\]:]/g, " ").trim().slice(0, 31) || "Feuille";
    let k = 2;
    while (utilises.has(nom)) nom = nom.slice(0, 28) + " " + (k++);
    utilises.add(nom);
    const id = i + 1;
    feuillesXml.push('<sheet name="' + esc(nom) + '" sheetId="' + id + '" r:id="rId' + id + '"/>');
    relations.push('<Relationship Id="rId' + id + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + id + '.xml"/>');
    overrides.push('<Override PartName="/xl/worksheets/sheet' + id + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>');
    entetes.push({ nom: "xl/worksheets/sheet" + id + ".xml", bytes: feuilleXml(f.lignes || []) });
  });
  const types = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    overrides.join("") +
    "</Types>";
  const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    "<sheets>" + feuillesXml.join("") + "</sheets></workbook>";
  const relsWorkbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    relations.join("") +
    "</Relationships>";
  return construitZip([
    { nom: "[Content_Types].xml", bytes: types },
    { nom: "_rels/.rels", bytes: entetesRel },
    { nom: "xl/workbook.xml", bytes: workbook },
    { nom: "xl/_rels/workbook.xml.rels", bytes: relsWorkbook },
    ...entetes,
  ]);
}
