// Export anonymisé d'une décision (portage v1, adapté au modèle v3).
//
// Une décision disciplinaire se publie : la loi impose parfois la publicité
// de la sanction, et une décision est communiquée, citée, annexée à un
// rapport. Mais elle nomme des personnes — le mis en cause, les victimes,
// les témoins —, et leur nom n'a pas à suivre la décision partout.
// L'usage est donc d'en établir une version anonymisée : les personnes du
// dossier y deviennent « A. B. », « B. C. », dans l'ordre où elles
// apparaissent.
//
// Ce que l'anonymisation ne touche pas compte autant que ce qu'elle touche :
// les membres de la formation et le secrétaire gardent leur nom. Ce sont eux
// qui rendent la décision — ils la signent, ils y sont nommés par leur
// qualité —, et une décision anonymisée ne se lit pas sans eux.
//
// Le travail se fait sur le document rendu, à l'export, et non dans le
// texte : c'est le seul endroit où l'on voit tout ce qui sera écrit. La
// suite des pseudonymes suit l'ordre du document ; un nom qui reparaît
// retrouve le sien.

// Les affaires du groupe de jonction : la tête d'abord, puis les jointes.
// Sans jonction (table absente ou vide), l'affaire seule.
export function affairesDuGroupe(store, affaire) {
  const out = [];
  if (!affaire) return out;
  const vues = new Set();
  const ajouter = (a) => {
    if (a && !vues.has(Number(a.id))) { vues.add(Number(a.id)); out.push(a); }
  };
  ajouter(affaire);
  for (const j of store.table("Jonctions")) {
    const tete = Number(j.fields.Affaire_de_tete);
    const brutes = j.fields.Affaires_jointes || [];
    // RefList Grist : ["L", id, id...] ; un tableau nu est accepté aussi.
    const liste = Array.isArray(brutes) ? (brutes[0] === "L" ? brutes.slice(1) : brutes) : [];
    const ids = liste.map(Number);
    const groupe = [tete, ...ids];
    if (groupe.includes(Number(affaire.id))) {
      for (const id of groupe) ajouter(store.parId("Affaires", id));
    }
  }
  return out;
}

// Les personnes dont le nom s'efface : celles du dossier, affaires jointes
// comprises — la personne poursuivie et toutes les personnes rattachées
// à l'affaire (victimes, témoins, défenseurs, représentants). Les
// membres de la formation et le secrétaire n'en sont pas : ils instruisent
// ou jugent, ils ne sont pas partie. Renvoie les lignes du store.
export function personnesAnonymisables(store, affaire) {
  const vues = new Set();
  const out = [];
  const ajouter = (id) => {
    const p = id ? store.parId("Personnes", Number(id)) : null;
    if (p && !vues.has(p.id)) { vues.add(p.id); out.push(p); }
  };
  for (const a of affairesDuGroupe(store, affaire)) {
    ajouter(a.fields.Poursuivi);
    for (const lien of store.table("Affaire_Personnes")) {
      if (Number(lien.fields.Affaire) === Number(a.id)) ajouter(lien.fields.Personne);
    }
  }
  return out;
}

// Le document anonymise-t-il quelque chose ? Il faut qu'il rédige une
// décision — trame marquée décision définitive, ou trame de format
// Décision — et que le dossier compte des personnes. Renvoie la liste
// des personnes à effacer, ou null.
export function documentAnonymisable(store, affaire, trameId) {
  if (!affaire) return null;
  const trame = trameId ? store.parId("Trames", Number(trameId)) : null;
  if (!trame) return null;
  let decision = trame.fields.Decision_definitive;
  if (!decision) {
    const format = store.parId("Formats", trame.fields.Format);
    decision = format && String(format.fields.Nom || "").toLowerCase().includes("décision");
  }
  if (!decision) return null;
  const personnes = personnesAnonymisables(store, affaire);
  return personnes.length ? personnes : null;
}

/* Les écritures d'un nom */

const LONGUEUR_MINIMALE = 3;

// Les écritures sous lesquelles un nom peut paraître : « Prénom NOM »,
// « NOM Prénom », le nom seul, le prénom seul. Les deux ordres sont
// utiles — une décision écrit « Karim BENSAID » dans ses visas et
// « M. BENSAID » dans son dispositif —, et le prénom seul l'est aussi :
// une phrase qui dit « Karim a reconnu les faits » nommerait autrement la
// même personne.
export function variantesDe(ligne) {
  const prenom = String(ligne?.fields?.Prenom ?? "").trim().replace(/\s+/g, " ");
  const nom = String(ligne?.fields?.NOM ?? "").trim().replace(/\s+/g, " ");
  const out = [];
  const ajouter = (texte) => {
    const t = String(texte || "").trim().replace(/\s+/g, " ");
    if (t.length >= LONGUEUR_MINIMALE && !out.includes(t)) out.push(t);
  };
  if (prenom && nom) {
    ajouter(prenom + " " + nom);
    ajouter(nom + " " + prenom);
    ajouter(nom + ", " + prenom);
  }
  ajouter(nom);
  ajouter(prenom);
  return out;
}

const normaliser = (texte) => String(texte ?? "").toLocaleLowerCase("fr").replace(/\s+/g, " ").trim();

// Échappe une écriture pour en faire un motif, sans figer ses espaces.
// (La classe de caractères est construite en chaîne : le dollar y est
// échappé, jamais interprété.)
function motifDe(texte) {
  return String(texte)
    .replace(new RegExp("[.*+?^" + String.fromCharCode(36) + "{}()|[\\]\\\\]", "g"), "\\$&")
    .replace(/\s+/g, "[\\s\ ]+");
}

// Règle de remplacement : une seule expression régulière réunit toutes les
// écritures, de la plus longue à la plus courte — c'est ce qui fait
// gagner « Karim BENSAID » sur « BENSAID » —, et une table associe
// l'écriture reconnue à sa personne. Les limites de mot sont posées à la
// main : « ANDRÉ » ne se cache pas dans « ANDRÉE », ni « Hugo » dans
// « Hugolin ».
function regleDe(personnes) {
  const index = new Map();
  const ecritures = [];
  for (const personne of personnes) {
    for (const texte of variantesDe(personne)) {
      const cle = normaliser(texte);
      if (!index.has(cle)) index.set(cle, personne);
      if (!ecritures.includes(cle)) ecritures.push(cle);
    }
  }
  if (!ecritures.length) return null;
  const parLongueur = [...ecritures].sort((a, b) => b.length - a.length);
  const alternance = parLongueur.map(motifDe).join("|");
  return {
    index,
    regex: new RegExp("(^|[^\\p{L}\\p{N}])(" + alternance + ")(?=[^\\p{L}\\p{N}]|$)", "giu"),
  };
}

/* Pseudonymes : A, B, … Z, puis AA, AB… */

function lettre(rang) {
  let reste = rang + 1;
  let texte = "";
  while (reste > 0) {
    const r = (reste - 1) % 26;
    texte = String.fromCharCode(65 + r) + texte;
    reste = Math.floor((reste - 1) / 26);
  }
  return texte;
}

const pseudonyme = (rang) => lettre(rang) + ". " + lettre(rang + 1) + ".";

function anonymiserTexte(texte, regle, etat) {
  return String(texte).replace(regle.regex, (entier, avant, trouve) => {
    const personne = regle.index.get(normaliser(trouve));
    if (!personne) return entier;
    let etiquette = etat.labels.get(personne.id);
    if (!etiquette) {
      etiquette = pseudonyme(etat.labels.size);
      etat.labels.set(personne.id, etiquette);
    }
    return avant + etiquette;
  });
}

// Le document rendu, ses personnes effacées. Le HTML est écrit puis
// relu : les noms sont remplacés dans les nœuds de texte, dans l'ordre du
// document — c'est là que « la première personne nommée » a un sens.
// Renvoie { html, labels } : labels associe chaque personne à son
// pseudonyme, pour ce qui doit le rappeler à l'auteur.
export function anonymiserHtml(html, personnes) {
  const regle = regleDe(personnes || []);
  if (!regle) return { html: String(html || ""), labels: new Map() };
  const parsed = new DOMParser().parseFromString(String(html || ""), "text/html");
  const etat = { labels: new Map() };
  const racine = parsed.body || parsed.documentElement;
  if (racine) {
    const parcours = parsed.createTreeWalker(racine, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => {
        const parent = node.parentElement;
        if (parent && parent.closest("script, style")) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    while (parcours.nextNode()) {
      const node = parcours.currentNode;
      const remplace = anonymiserTexte(node.nodeValue, regle, etat);
      if (remplace !== node.nodeValue) node.nodeValue = remplace;
    }
  }
  return { html: "<!DOCTYPE html>\n" + parsed.documentElement.outerHTML, labels: etat.labels };
}
