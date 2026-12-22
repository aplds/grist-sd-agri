// Archive .zip minimale, sans dépendance : méthode STORE (pas de compression),
// noms de fichiers UTF-8 (drapeau bit 11), somme CRC-32. Sert à l'export du
// dossier d'une affaire (pièces, documents générés, bordereau) pour une
// sauvegarde complète utilisable hors Grist.

const TABLE_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(octets) {
  let c = 0xffffffff;
  for (let i = 0; i < octets.length; i++) c = TABLE_CRC[(c ^ octets[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// Date et heure au format DOS (plancher 1980) : l'archive est datée de l'export.
function dateDos(d = new Date()) {
  const annee = Math.max(1980, d.getFullYear());
  const date = ((annee - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const heure = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  return { date, heure };
}

// Construit l'archive à partir d'entrées [{ nom, bytes }] où bytes est un
// Uint8Array ou une chaîne (encodée en UTF-8). Retourne un Blob application/zip.
export function construitZip(entrees) {
  const enc = new TextEncoder();
  const { date, heure } = dateDos();
  const locales = [];
  const centrales = [];
  let offset = 0;
  for (const e of entrees) {
    const nom = enc.encode(e.nom);
    const donnees = e.bytes instanceof Uint8Array ? e.bytes : enc.encode(String(e.bytes));
    const crc = crc32(donnees);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);   // signature en-tête local
    local.setUint16(4, 20, true);           // version minimale
    local.setUint16(6, 0x0800, true);       // drapeaux : nom UTF-8
    local.setUint16(8, 0, true);            // méthode STORE
    local.setUint16(10, heure, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, donnees.length, true);
    local.setUint32(22, donnees.length, true);
    local.setUint16(26, nom.length, true);
    local.setUint16(28, 0, true);
    locales.push(new Uint8Array(local.buffer), nom, donnees);
    const centrale = new DataView(new ArrayBuffer(46));
    centrale.setUint32(0, 0x02014b50, true);
    centrale.setUint16(4, 20, true);
    centrale.setUint16(6, 20, true);
    centrale.setUint16(8, 0x0800, true);
    centrale.setUint16(10, 0, true);
    centrale.setUint16(12, heure, true);
    centrale.setUint16(14, date, true);
    centrale.setUint32(16, crc, true);
    centrale.setUint32(20, donnees.length, true);
    centrale.setUint32(24, donnees.length, true);
    centrale.setUint16(28, nom.length, true);
    centrale.setUint32(42, offset, true);
    centrales.push(new Uint8Array(centrale.buffer), nom);
    offset += 30 + nom.length + donnees.length;
  }
  const tailleCentrale = centrales.reduce((n, b) => n + b.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true);
  fin.setUint16(8, entrees.length, true);
  fin.setUint16(10, entrees.length, true);
  fin.setUint32(12, tailleCentrale, true);
  fin.setUint32(16, offset, true);
  return new Blob([...locales, ...centrales, new Uint8Array(fin.buffer)], { type: "application/zip" });
}
