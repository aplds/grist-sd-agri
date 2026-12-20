// Export iCalendar (.ics) : séances et échéances du périmètre, à
// importer dans Outlook ou Google Agenda. Porté de la V1 (calendrier.js).

// Échappement des valeurs de texte (RFC 5545, §3.3.11).
function icsText(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

// Repli des lignes longues : une ligne de contenu iCalendar ne dépasse pas
// 75 octets, la continuation commence par une espace (RFC 5545, §3.1).
function plier(ligne) {
  const encoder = new TextEncoder();
  if (encoder.encode(ligne).length <= 75) return ligne;
  const morceaux = [];
  let courant = [];
  let taille = 0;
  for (const caractere of ligne) {
    const n = encoder.encode(caractere).length;
    const limite = morceaux.length ? 74 : 75;
    if (taille + n > limite) {
      morceaux.push(courant.join(""));
      courant = [];
      taille = 0;
    }
    courant.push(caractere);
    taille += n;
  }
  if (courant.length) morceaux.push(courant.join(""));
  return morceaux.join("\r\n ");
}

// Horodatage UTC du moment de la génération.
function dtstamp(date = new Date()) {
  return date.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

// Empreinte courte et stable d'un texte : identifiant d'événement.
function empreinte(texte) {
  let h = 5381;
  const s = String(texte ?? "");
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

// Contenu du fichier .ics pour une liste d'événements
// { date, heure?, titre, lieu?, resume?, categorie? }.
// Les événements datés occupent la journée ; une heure saisie en fait
// des rendez-vous flottants en heure locale (sans TZID) : chaque agenda
// les place dans son propre fuseau.
export function construitIcs(evenements, nom = "") {
  const stamp = dtstamp();
  const lignes = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Cerès — sections disciplinaires//Agenda//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:" + icsText(nom || "Sections disciplinaires"),
  ];
  for (const e of evenements) {
    const jour = String(e.date || "").replace(/-/g, "");
    if (!jour) continue;
    const aLHeure = /^(\d{1,2}):(\d{2})/.exec(e.heure || "");
    const debut = aLHeure
      ? "DTSTART:" + jour + "T" + aLHeure[1].padStart(2, "0") + aLHeure[2] + "00"
      : "DTSTART;VALUE=DATE:" + jour;
    lignes.push(
      "BEGIN:VEVENT",
      "UID:" + jour + "-" + empreinte(e.categorie + "|" + e.titre) + "@ceres-sections",
      "DTSTAMP:" + stamp,
      debut,
      "SEQUENCE:0",
      "SUMMARY:" + icsText(e.titre),
      e.lieu ? "LOCATION:" + icsText(e.lieu) : "",
      e.resume ? "DESCRIPTION:" + icsText(e.resume) : "",
      e.categorie ? "CATEGORIES:" + icsText(e.categorie) : "",
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  lignes.push("END:VCALENDAR");
  return lignes.filter((l) => l !== "").map(plier).join("\r\n") + "\r\n";
}
