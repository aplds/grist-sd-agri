// Trames et formats de départ (phase 1) : reprise des 37 trames v1
// (trames-defaut.js, éprouvées) et de leurs 5 formats, rebaptisés pour le
// modèle v3. Le moteur de génération (phase 4) branchera dessus tel quel.

import { TRAMES_PAR_DEFAUT, TYPES_TRAMES_PAR_DEFAUT } from "../trames-defaut.js";

export function seedFormats() {
  return TYPES_TRAMES_PAR_DEFAUT.map((t) => ({
    Nom: t.Nom,
    Categorie: t.Categorie || "",
    Organe: t.Organe || "",
    Feuille_de_style: t.Feuille_de_style || "",
  }));
}

export function seedTrames() {
  return Object.values(TRAMES_PAR_DEFAUT).map((t) => ({
    Nom: t.Nom,
    // Référence résolue par le bootstrap : le format est retrouvé par son nom.
    Format: { $ref: "Formats", $match: { Nom: formatNom(t.Type) } },
    Auteur: t.Auteur,
    Destinataire: t.Destinataire,
    Public: normalisePublic(t.Public),
    Objet: t.Objet,
    Template_contenu: t.Template_contenu,
    Decision_definitive: !!t.Decision_definitive,
    Active: true,
  }));
}

function formatNom(typeId) {
  const t = TYPES_TRAMES_PAR_DEFAUT.find((f) => f.id === typeId);
  return t ? t.Nom : "Courrier";
}

function normalisePublic(pub) {
  if (pub === "Usagers") return "Usagers";
  if (pub === "Enseignants-chercheurs") return "Enseignants-chercheurs";
  return "Les deux";
}
