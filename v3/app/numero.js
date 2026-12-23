// Numérotation des affaires : le format vit dans le document (Catalogues,
// Paramètre « format_numero », réglé depuis Paramètres → Établissement) ;
// la séquence reste la règle de l'outil — le plus grand numéro de l'année
// en cours, plus un, robuste aux trous (archives, reprises d'historique).
//
// Les jetons du gabarit :
//   {PREFIXE} l'acronyme de l'établissement (repli : section, puis SD)
//   {AA} l'année sur deux chiffres, {AAAA} l'année complète
//   {N} la séquence sans zéro de tête, {NN} sur deux chiffres, {NNN} sur trois
// Exemples : {PREFIXE}-{AAAA}-{NNN} → IAV-2026-007 ; {AA}{PREFIXE}-{N} → 26RA-7.

export const FORMAT_NUMERO_DEFAUT = "{PREFIXE}-{AAAA}-{NNN}";

// L'alternation ordonne les jetons du plus long au plus court, sinon la
// regex s'arrêterait sur {AA} dans {AAAA} ou {N} dans {NNN}.
const JETONS = "(PREFIXE|AAAA|AA|NNN|NN|N)";
const JETONS_NC = "(?:PREFIXE|AAAA|AA|NNN|NN|N)";
const LARGEUR_SEQUENCE = { N: 0, NN: 2, NNN: 3 };

export function normaliseFormatNumero(format) {
  const f = String(format || "").trim();
  // Un gabarit sans séquence numéroterait toutes les affaires pareil :
  // on retombe sur le format par défaut plutôt que de créer des doublons.
  return new RegExp("[{](?:NNN|NN|N)[}]").test(f) ? f : FORMAT_NUMERO_DEFAUT;
}

/** Le format déclaré par le document (Catalogues, Paramètre), sinon le défaut. */
export function formatNumero(store) {
  const ligne = store.table("Catalogues").find((r) =>
    r.fields.Categorie === "Paramètre" && r.fields.Cle === "format_numero");
  return normaliseFormatNumero(ligne && ligne.fields.Valeur);
}

/** Rend le numéro pour une séquence donnée. */
export function rendNumero(format, prefixe, annee, sequence) {
  return normaliseFormatNumero(format).replace(new RegExp("[{]" + JETONS_NC + "[}]", "g"), (braces) => {
    const jeton = braces.slice(1, -1);
    return jeton === "PREFIXE" ? String(prefixe || "SD") :
      jeton === "AA" ? String(annee).slice(-2) :
      jeton === "AAAA" ? String(annee) :
      String(sequence).padStart(LARGEUR_SEQUENCE[jeton], "0");
  });
}

/**
 * La séquence d'un numéro existant s'il suit le format pour l'année et le
 * préfixe donnés, sinon null (numéro d'une autre année, d'un autre gabarit
 * ou d'une série importée) : c'est ce filtre qui rend la règle robuste aux
 * reprises d'historique.
 */
export function litSequence(format, prefixe, annee, numero) {
  const morceaux = normaliseFormatNumero(format).split(new RegExp("[{]" + JETONS + "[}]", "g"));
  let motif = "^";
  let rangSequence = -1;
  let rangAnnee = -1;
  let groupe = 0;
  for (let i = 0; i < morceaux.length; i++) {
    if (i % 2 === 0) { motif += morceaux[i].replace(/[.*+?^${}()|[\\]\\]/g, "\\$&"); continue; }
    groupe += 1;
    const jeton = morceaux[i];
    if (jeton === "PREFIXE") motif += "(" + String(prefixe || "SD").replace(/[.*+?^${}()|[\\]\\]/g, "\\$&") + ")";
    else if (jeton === "AA") { motif += "(\\d{2})"; rangAnnee = groupe; }
    else if (jeton === "AAAA") { motif += "(\\d{4})"; rangAnnee = groupe; }
    else { motif += "(\\d{1,9})"; rangSequence = groupe; }
  }
  const m = String(numero || "").match(motif + "$");
  if (!m) return null;
  if (rangAnnee >= 0 && m[rangAnnee] !== String(annee).slice(-m[rangAnnee].length)) return null;
  const sequence = rangSequence >= 0 ? parseInt(m[rangSequence], 10) : NaN;
  return Number.isFinite(sequence) && sequence > 0 ? sequence : null;
}

/** Le prochain numéro : la plus grande séquence de l'année, plus un. */
export function prochainNumero(affaires, format, prefixe, annee) {
  let max = 0;
  for (const a of affaires || []) {
    const s = litSequence(format, prefixe, annee, a.fields && a.fields.Numero);
    if (s !== null && s > max) max = s;
  }
  return rendNumero(format, prefixe, annee, max + 1);
}

