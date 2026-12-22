// Test unitaire des fonctions de mandat (node v3/test/unit-mandats.mjs).
// Aucun Grist, aucun DOM : le module est pur par construction.
import assert from "node:assert/strict";
import {
  CLE_DUREE_PERSONNEL, CLE_DUREE_USAGER, DUREES_DEFAUT,
  categorieMembre, dureeMandat, finMandatCalculee, finMandatMembre,
} from "../app/mandats.js";

// Categorie : seul le college « Representant des usagers » est usager.
assert.equal(categorieMembre("Représentant des usagers"), "usager");
assert.equal(categorieMembre("Professeur"), "personnel");
assert.equal(categorieMembre("Personnel exerçant des fonctions d'enseignement"), "personnel");
assert.equal(categorieMembre("Maître de conférences ou chargé de recherche"), "personnel");
assert.equal(categorieMembre(null), "personnel");

// Durees : lues dans Parametres, defaut sinon, bornees sinon.
const P = (cle, valeur) => ({ fields: { Cle: cle, Valeur: valeur } });
assert.equal(dureeMandat("personnel", [P(CLE_DUREE_PERSONNEL, "4")]), 4);
assert.equal(dureeMandat("usager", [P(CLE_DUREE_USAGER, "1")]), 1);
assert.equal(dureeMandat("personnel", []), DUREES_DEFAUT.personnel);
assert.equal(dureeMandat("usager", []), DUREES_DEFAUT.usager);
assert.equal(dureeMandat("personnel", [P(CLE_DUREE_PERSONNEL, "abc")]), DUREES_DEFAUT.personnel);
assert.equal(dureeMandat("usager", [P(CLE_DUREE_USAGER, "50")]), DUREES_DEFAUT.usager);

// Fin de mandat : veille de l'anniversaire, annee bissextile en chemin.
assert.equal(finMandatCalculee("2024-09-01", 3), "2027-08-31");
assert.equal(finMandatCalculee("2024-02-29", 1), "2025-02-28");
assert.equal(finMandatCalculee("2024-02-29", 4), "2028-02-28");
assert.equal(finMandatCalculee("2024-01-01", 2), "2025-12-31");
assert.equal(finMandatCalculee("", 3), null);
assert.equal(finMandatCalculee("pas-une-date", 3), null);
assert.equal(finMandatCalculee("2024-09-01", 0), null);
assert.equal(finMandatCalculee("2024-09-01", "2"), "2026-08-31");

// Fin de mandat d'un membre : categorie + duree du document.
const membreUsager = { fields: { College: "Représentant des usagers", Mandat_debut: "2024-09-01" } };
const membrePerso = { fields: { College: "Professeur", Mandat_debut: "2024-09-01" } };
assert.equal(finMandatMembre(membreUsager, [P(CLE_DUREE_USAGER, "2")]), "2026-08-31");
assert.equal(finMandatMembre(membrePerso, [P(CLE_DUREE_PERSONNEL, "3")]), "2027-08-31");
assert.equal(finMandatMembre({ fields: {} }, []), null);

console.log("unit-mandats : OK");
