// Export OpenDocument (.odt) des documents générés : le troisième format
// documentaire, avec le PDF (impression) et le Word. Un fichier OpenDocument
// est une archive de XML : le HTML de la page A4 devient des paragraphes,
// listes, tableaux et images ODF, assemblés par le writer zip maison
// (zip.js, méthode STORE — valide : mimetype en première entrée, non
// compressé). Zéro dépendance, comme le reste de la v3.

import { construitZip } from "./zip.js";

const ODF_NS = [
  'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"',
  'xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"',
  'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"',
  'xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"',
  'xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0"',
  'xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"',
  'xmlns:xlink="http://www.w3.org/1999/xlink"',
  'xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"',
  'xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0"',
  'xmlns:dc="http://purl.org/dc/elements/1.1/"',
].join("\n    ");

const FONT = "Arial";
const PAGE_W_MM = 210;
const PAGE_H_MM = 297;
const MARGIN_MM = 20;
const BULLETS = ["•", "◦", "▪"];

function escXml(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

// Alignement, taille et marges verticales lus d'un style en ligne
// ("text-align: center; font-size: 14pt; margin: 18px 0 12px") : la feuille
// des trames écrit ses réglages ainsi. Les marges deviennent des centimètres
// ODF (fo:margin-top / fo:margin-bottom) : l'espacement entre paragraphes de
// types différents — titre, corps, signature — survit à l'export.
function pxEnCm(px) {
  const v = Number(px);
  if (!isFinite(v) || v <= 0) return "";
  return (Math.round(v * 2.54 / 96 * 1000) / 1000).toFixed(3).replace(/0+$/, "").replace(/\.$/, "") + "cm";
}
function styleInline(el) {
  const s = String((el && el.getAttribute && el.getAttribute("style")) || "");
  const align = (s.match(/text-align\s*:\s*(center|right|justify)/) || [])[1] || "";
  const taille = (s.match(/font-size\s*:\s*([\d.]+)pt/) || [])[1] || "";
  let margeHaut = (s.match(/margin-top\s*:\s*([\d.]+)px/) || [])[1] || "";
  let margeBas = (s.match(/margin-bottom\s*:\s*([\d.]+)px/) || [])[1] || "";
  const court = s.match(/margin\s*:\s*([^;\"']+)/);
  if (court) {
    const parts = court[1].trim().split(/\s+/);
    if (!margeHaut) margeHaut = parts[0].replace("px", "");
    if (!margeBas) margeBas = (parts.length > 2 ? parts[2] : parts[0]).replace("px", "");
  }
  return { align, taille, margeHaut: pxEnCm(margeHaut), margeBas: pxEnCm(margeBas) };
}

// ------------------------------------------------------------------
// Registre de styles automatiques : une définition par signature
// rencontrée, pour ne pas recopier la même mise en forme partout.
// ------------------------------------------------------------------
function registreStyles() {
  const defs = [];
  const vus = new Map();
  let n = 0;
  const enregistre = (cle, fabrique) => {
    if (vus.has(cle)) return vus.get(cle);
    n += 1;
    const nom = fabrique(n);
    vus.set(cle, nom);
    return nom;
  };
  return {
    rendu: () => defs.join("\n      "),
    texte(run) {
      if (!run.gras && !run.italique && !run.souligne && !run.taille) return "";
      return enregistre(["T", run.gras, run.italique, run.souligne, run.taille].join("|"), (i) => {
        const nom = "T" + i;
        const props = [];
        if (run.gras) props.push('fo:font-weight="bold"');
        if (run.italique) props.push('fo:font-style="italic"');
        if (run.souligne) props.push('style:text-underline-type="single" style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"');
        if (run.taille) props.push('fo:font-size="' + run.taille + 'pt"');
        defs.push('<style:style style:name="' + nom + '" style:family="text"><style:text-properties ' + props.join(" ") + "/></style:style>");
        return nom;
      });
    },
    paragraphe(align, margeHaut, margeBas) {
      if (!align && !margeHaut && !margeBas) return "";
      return enregistre(["P", align, margeHaut, margeBas].join("|"), (i) => {
        const nom = "P" + i;
        const props = [];
        if (align) props.push('fo:text-align="' + align + '"');
        if (margeHaut) props.push('fo:margin-top="' + margeHaut + '"');
        if (margeBas) props.push('fo:margin-bottom="' + margeBas + '"');
        defs.push('<style:style style:name="' + nom + '" style:family="paragraph"><style:paragraph-properties ' + props.join(" ") + '/></style:style>');
        return nom;
      });
    },
    liste(num) {
      return enregistre("L|" + num, (i) => {
        const nom = "L" + i;
        const niveaux = [0, 1, 2].map((niv) => {
          const espace = 'text:space-before="' + (0.6 + niv * 0.6) + 'cm" text:min-label-width="0.6cm"';
          if (num) return '<text:list-level-style-number text:level="' + (niv + 1) + '" style:num-format="1" style:num-suffix="."><style:list-level-properties ' + espace + "/></text:list-level-style-number>";
          return '<text:list-level-style-bullet text:level="' + (niv + 1) + '" text:bullet-char="' + BULLETS[niv] + '"><style:list-level-properties ' + espace + "/></text:list-level-style-bullet>";
        }).join("");
        defs.push('<text:list-style style:name="' + nom + '">' + niveaux + "</text:list-style>");
        return nom;
      });
    },
    graphique(align) {
      return enregistre("G|" + align, (i) => {
        const nom = "fr" + i;
        const horizontal = align === "right" ? "right" : align === "center" ? "center" : "left";
        defs.push('<style:style style:name="' + nom + '" style:family="graphic"><style:graphic-properties style:vertical-pos="top" style:vertical-rel="baseline" style:horizontal-pos="' + horizontal + '" style:horizontal-rel="paragraph" fo:border="none"/></style:style>');
        return nom;
      });
    },
  };
}

// ------------------------------------------------------------------
// Images : les data URI de la page (bloc Marianne, logo) deviennent des
// fichiers Pictures/, référencés par un cadre ancré au caractère.
// ------------------------------------------------------------------
function imageDe(img, ctx) {
  const src = String(img.getAttribute("src") || "");
  const m = src.match(/^data:image\/(png|jpeg|jpg|gif);base64,(.*)$/);
  if (!m) return null;
  const binaire = atob(m[2]);
  const bytes = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) bytes[i] = binaire.charCodeAt(i);
  const nom = "image" + (ctx.images.length + 1);
  const ext = m[1] === "jpeg" || m[1] === "jpg" ? "jpg" : m[1];
  ctx.images.push({ nom: nom + "." + ext, bytes });
  const largeur = Number(img.getAttribute("width")) || 0;
  const hauteur = Number(img.getAttribute("height")) || 0;
  return { nom, ext, largeur, hauteur };
}

function cadreImage(image, styles, align) {
  const nomStyle = styles.graphique(align);
  const dims = image.largeur && image.hauteur
    ? ' svg:width="' + image.largeur + 'px" svg:height="' + image.hauteur + 'px"'
    : "";
  return '<draw:frame draw:style-name="' + nomStyle + '" draw:name="' + image.nom + '" text:anchor-type="as-char"' + dims + ">"
    + '<draw:image xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad" xlink:href="Pictures/' + image.nom + "." + image.ext + '"/>'
    + "</draw:frame>";
}

// ------------------------------------------------------------------
// Parcours du HTML : inline en segments, blocs en XML ODF.
// ------------------------------------------------------------------
const TAGS_BLOC = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "table", "div", "section", "article", "blockquote", "hr", "address"]);

function parseInline(node, run, segments, ctx) {
  for (const enfant of node.childNodes) {
    if (enfant.nodeType === 3) {
      const texte = enfant.nodeValue || "";
      if (texte) segments.push({ texte, ...run });
      continue;
    }
    if (enfant.nodeType !== 1) continue;
    const tag = enfant.tagName.toLowerCase();
    if (tag === "br") { segments.push({ saut: true }); continue; }
    if (tag === "img") {
      const image = imageDe(enfant, ctx);
      if (image) segments.push({ image });
      continue;
    }
    if (tag === "script" || tag === "style") continue;
    if (tag === "strong" || tag === "b") { parseInline(enfant, { ...run, gras: true }, segments, ctx); continue; }
    if (tag === "em" || tag === "i") { parseInline(enfant, { ...run, italique: true }, segments, ctx); continue; }
    if (tag === "u") { parseInline(enfant, { ...run, souligne: true }, segments, ctx); continue; }
    if (tag === "sub" || tag === "sup") { parseInline(enfant, run, segments, ctx); continue; }
    parseInline(enfant, run, segments, ctx);
  }
}

function rendSegments(segments, styles, align) {
  let out = "";
  for (const seg of segments) {
    if (seg.saut) { out += "<text:line-break/>"; continue; }
    if (seg.image) { out += cadreImage(seg.image, styles, align); continue; }
    if (!seg.texte) continue;
    const nom = styles.texte(seg);
    const corps = escXml(seg.texte);
    out += nom ? '<text:span text:style-name="' + nom + '">' + corps + "</text:span>" : corps;
  }
  return out;
}

function paragrapheDe(el, styles, ctx, runInitial) {
  const { align, taille, margeHaut, margeBas } = styleInline(el);
  const run = { ...(runInitial || {}) };
  if (taille) run.taille = taille;
  const segments = [];
  parseInline(el, run, segments, ctx);
  if (!segments.length) return "";
  const nomP = styles.paragraphe(align, margeHaut, margeBas);
  const attribut = nomP ? ' text:style-name="' + nomP + '"' : "";
  return "<text:p" + attribut + ' xml:space="preserve">' + rendSegments(segments, styles, align) + "</text:p>";
}

function listeDe(el, styles, ctx) {
  const num = el.tagName.toLowerCase() === "ol";
  const nom = styles.liste(num);
  let out = '<text:list text:style-name="' + nom + '">';
  for (const li of [...el.children]) {
    if (li.tagName.toLowerCase() !== "li") continue;
    out += "<text:list-item>";
    out += contenuDe(li, styles, ctx);
    out += "</text:list-item>";
  }
  out += "</text:list>";
  return out;
}

// Contenu d'un conteneur (li, cellule, div inline-only) : les inline
// deviennent un paragraphe, les blocs sont traités un à un.
function contenuDe(el, styles, ctx) {
  let out = "";
  let inline = [];
  const flush = () => {
    if (inline.length) {
      const { align } = styleInline(el);
      const nomP = styles.paragraphe(align);
      const attribut = nomP ? ' text:style-name="' + nomP + '"' : "";
      out += "<text:p" + attribut + ' xml:space="preserve">' + rendSegments(inline, styles, align) + "</text:p>";
      inline = [];
    }
  };
  for (const enfant of el.childNodes) {
    if (enfant.nodeType === 3) {
      const texte = enfant.nodeValue || "";
      if (texte.trim()) inline.push({ texte });
      continue;
    }
    if (enfant.nodeType !== 1) continue;
    const tag = enfant.tagName.toLowerCase();
    if (tag === "br") { inline.push({ saut: true }); continue; }
    if (tag === "img") { const image = imageDe(enfant, ctx); if (image) inline.push({ image }); continue; }
    if (TAGS_BLOC.has(tag)) { flush(); out += blocDe(enfant, styles, ctx); continue; }
    parseInline(enfant, {}, inline, ctx);
  }
  flush();
  return out;
}

function tableDe(el, styles, ctx) {
  const lignes = [...el.querySelectorAll("tr")];
  if (!lignes.length) return "";
  const nbColonnes = Math.max(...lignes.map((l) => [...l.children].filter((c) => ["td", "th"].includes(c.tagName.toLowerCase())).length), 1);
  ctx.tables += 1;
  let out = '<table:table table:name="Tableau' + ctx.tables + '">';
  out += '<table:table-column table:number-columns-repeated="' + nbColonnes + '"/>';
  for (const tr of lignes) {
    out += "<table:table-row>";
    const cellules = [...tr.children].filter((c) => ["td", "th"].includes(c.tagName.toLowerCase()));
    for (const td of cellules) {
      out += '<table:table-cell office:value-type="string">';
      out += contenuDe(td, styles, ctx) || "<text:p/>";
      out += "</table:table-cell>";
    }
    out += "</table:table-row>";
  }
  out += "</table:table>";
  return out;
}

function blocDe(el, styles, ctx) {
  const tag = el.tagName.toLowerCase();
  if (tag === "p" || tag === "blockquote" || tag === "address") return paragrapheDe(el, styles, ctx);
  if (tag === "h1" || tag === "h2" || tag === "h3" || tag === "h4" || tag === "h5" || tag === "h6") {
    const rang = Number(tag.slice(1));
    const taille = String([19, 16, 14, 12.5, 12, 12][rang - 1] || 12);
    return paragrapheDe(el, styles, ctx, { gras: true, taille });
  }
  if (tag === "ul" || tag === "ol") return listeDe(el, styles, ctx);
  if (tag === "table") return tableDe(el, styles, ctx);
  if (tag === "hr") return '<text:p text:style-name="Filet"/>';
  if (tag === "img") {
    const image = imageDe(el, ctx);
    if (!image) return "";
    return "<text:p>" + cadreImage(image, styles, "left") + "</text:p>";
  }
  // div, section, article : transparent, ses blocs se suivent.
  let out = "";
  let inline = [];
  const flush = (alignRef) => {
    if (inline.length) {
      const nomP = styles.paragraphe(alignRef);
      const attribut = nomP ? ' text:style-name="' + nomP + '"' : "";
      out += "<text:p" + attribut + ' xml:space="preserve">' + rendSegments(inline, styles, alignRef) + "</text:p>";
      inline = [];
    }
  };
  const alignConteneur = styleInline(el).align;
  for (const enfant of el.childNodes) {
    if (enfant.nodeType === 3) {
      const texte = enfant.nodeValue || "";
      if (texte.trim()) inline.push({ texte });
      continue;
    }
    if (enfant.nodeType !== 1) continue;
    const t = enfant.tagName.toLowerCase();
    if (t === "br") { inline.push({ saut: true }); continue; }
    if (t === "img") { const image = imageDe(enfant, ctx); if (image) inline.push({ image }); continue; }
    if (TAGS_BLOC.has(t)) { flush(alignConteneur); out += blocDe(enfant, styles, ctx); continue; }
    parseInline(enfant, {}, inline, ctx);
  }
  flush(alignConteneur);
  return out;
}

// ------------------------------------------------------------------
// Assemblage de l'archive.
// ------------------------------------------------------------------
function octets(s) { return new TextEncoder().encode(s); }

export function exporteOdt(html, meta = {}) {
  const parsed = new DOMParser().parseFromString(String(html || ""), "text/html");
  const styles = registreStyles();
  const ctx = { images: [], tables: 0 };

  // Le pied de page (imprimé fixe en bas de page) devient le footer du
  // gabarit ODF ; il quitte le corps.
  const piedEl = parsed.querySelector(".print-footer");
  let piedXml = "";
  let piedStyles = null;
  if (piedEl) {
    piedStyles = registreStyles();
    piedXml = blocsVersOdf(piedEl, piedStyles, ctx);
    piedEl.remove();
  }
  const corpsXml = blocsVersOdf(parsed.body, styles, ctx);

  const content = '<?xml version="1.0" encoding="UTF-8"?>\n<office:document-content\n    ' + ODF_NS + '\n    office:version="1.3">\n'
    + '  <office:font-face-decls>\n    <style:font-face style:name="' + FONT + '" svg:font-family="' + FONT + '" style:font-family-generic="swiss" style:font-pitch="variable"/>\n  </office:font-face-decls>\n'
    + "  <office:automatic-styles>\n      " + styles.rendu() + "\n  </office:automatic-styles>\n"
    + "  <office:body>\n    <office:text>" + corpsXml + "</office:text>\n  </office:body>\n</office:document-content>";

  const stylesPied = piedStyles ? piedStyles.rendu() : "";
  const stylesXml = '<?xml version="1.0" encoding="UTF-8"?>\n<office:document-styles\n    ' + ODF_NS + '\n    office:version="1.3">\n'
    + '  <office:font-face-decls>\n    <style:font-face style:name="' + FONT + '" svg:font-family="' + FONT + '" style:font-family-generic="swiss" style:font-pitch="variable"/>\n  </office:font-face-decls>\n'
    + '  <office:styles>\n'
    + '    <style:default-style style:family="paragraph"><style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0.35cm" fo:line-height="150%"/><style:text-properties style:font-name="' + FONT + '" fo:font-size="11.5pt" fo:language="fr" fo:country="FR"/></style:default-style>\n'
    + '    <style:style style:name="Standard" style:family="paragraph" style:class="text" style:master-page-name="Standard"><style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0.35cm" fo:line-height="150%"/><style:text-properties style:font-name="' + FONT + '" fo:font-size="11.5pt"/></style:style>\n'
    + '    <style:style style:name="Filet" style:family="paragraph"><style:paragraph-properties fo:margin-top="0.2cm" fo:margin-bottom="0.2cm" fo:border-bottom="0.06pt solid #929292" fo:padding="0cm"/></style:style>\n'
    + "  </office:styles>\n"
    + '  <office:automatic-styles>\n    ' + stylesPied + '\n    <style:page-layout style:name="pm1"><style:page-layout-properties fo:page-width="' + PAGE_W_MM + 'mm" fo:page-height="' + PAGE_H_MM + 'mm" style:print-orientation="portrait" fo:margin-top="' + MARGIN_MM + 'mm" fo:margin-bottom="' + MARGIN_MM + 'mm" fo:margin-left="' + MARGIN_MM + 'mm" fo:margin-right="' + MARGIN_MM + 'mm"/><style:footer-style><style:footer-properties fo:margin-top="0cm"/></style:footer-style></style:page-layout>\n  </office:automatic-styles>\n'
    + '  <office:master-styles>\n    <style:master-page style:name="Standard" style:page-layout-name="pm1">' + (piedXml ? "<style:footer>" + piedXml + "</style:footer>" : "") + "</style:master-page>\n  </office:master-styles>\n</office:document-styles>";

  const metaXml = '<?xml version="1.0" encoding="UTF-8"?>\n<office:document-meta\n    ' + ODF_NS + '\n    office:version="1.3">\n'
    + "  <office:meta>\n    <dc:title>" + escXml(meta.titre || "Document") + "</dc:title>\n    <dc:creator>Cèrès</dc:creator>\n    <meta:generator>Cèrès</meta:generator>\n  </office:meta>\n</office:document-meta>";

  const manifest = '<?xml version="1.0" encoding="UTF-8"?>\n<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">\n'
    + '  <manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="application/vnd.oasis.opendocument.text"/>\n'
    + '  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>\n'
    + '  <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>\n'
    + '  <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>\n'
    + ctx.images.map((p) => '  <manifest:file-entry manifest:full-path="Pictures/' + p.nom + '" manifest:media-type="image/' + (p.nom.endsWith(".jpg") ? "jpeg" : "png") + '"/>').join("\n")
    + "\n</manifest:manifest>";

  const blob = construitZip([
    { nom: "mimetype", bytes: octets("application/vnd.oasis.opendocument.text") },
    { nom: "content.xml", bytes: octets(content) },
    { nom: "styles.xml", bytes: octets(stylesXml) },
    { nom: "meta.xml", bytes: octets(metaXml) },
    { nom: "META-INF/manifest.xml", bytes: octets(manifest) },
    ...ctx.images.map((p) => ({ nom: "Pictures/" + p.nom, bytes: p.bytes })),
  ]);
  return { blob, images: ctx.images.length };
}

// Le corps ODF d'un élément : ses descendants de bloc, dans l'ordre.
function blocsVersOdf(el, styles, ctx) {
  let out = "";
  for (const enfant of el.childNodes) {
    if (enfant.nodeType === 3) {
      const texte = (enfant.nodeValue || "").trim();
      if (texte) out += "<text:p>" + escXml(texte) + "</text:p>";
      continue;
    }
    if (enfant.nodeType !== 1) continue;
    if (enfant.tagName.toLowerCase() === "script" || enfant.tagName.toLowerCase() === "style") continue;
    out += blocDe(enfant, styles, ctx);
  }
  return out;
}

// Télécharge le document en .odt ; le nom reprend celui de l'export Word.
export function telechargeOdt(nomFichier, html, meta = {}) {
  const { blob } = exporteOdt(html, { ...meta, titre: meta.titre || nomFichier });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = String(nomFichier).replace(/[\\/:*?"<>|]/g, "-") + ".odt";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
