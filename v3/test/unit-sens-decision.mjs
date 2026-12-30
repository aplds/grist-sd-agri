// Test unitaire du sens de la décision (carte 175) — node v3/test/unit-sens-decision.mjs.
// Aucun Grist, aucun DOM : mini store factice calé sur les helpers réels.
import assert from "node:assert/strict";
import { sensDecisionAuto, sensDecision } from "../app/views/affaire.js";

const makeStore = (tables) => ({
  table: (t) => tables[t] || [],
  parId: (t, id) => (tables[t] || []).find((r) => Number(r.id) === Number(id)) || null,
  decisions: (affaireId) => (tables.Decisions || [])
    .filter((d) => d.fields.Affaire === affaireId)
    .sort((a, b) => String(a.fields.Date_prononcement || a.fields.Date_notification || a.fields.Date_seance || "")
      .localeCompare(String(b.fields.Date_prononcement || b.fields.Date_notification || b.fields.Date_seance || "")) || a.id - b.id),
  libelleCatalogue: (id) => {
    const c = (tables.Catalogues || []).find((r) => Number(r.id) === Number(id));
    return c ? c.fields.Libelle : "";
  },
});

const affaire = (id, extra = {}) => ({ id, fields: { Numero: "T-" + id, ...extra } });
const decision = (id, fields) => ({ id, fields: { Affaire: 1, ...fields } });

// 1. Aucune décision : sens vide.
{
  const store = makeStore({ Decisions: [] });
  assert.equal(sensDecisionAuto(store, affaire(1)), "");
  assert.equal(sensDecision(store, affaire(1)), "");
}

// 2. Sanction simple : libellé du catalogue.
{
  const store = makeStore({
    Catalogues: [{ id: 2, fields: { Libelle: "Avertissement" } }],
    Decisions: [decision(1, { Nature: "Sanction", Sanction: 2, Date_prononcement: "2026-12-01" })],
  });
  assert.equal(sensDecisionAuto(store, affaire(1)), "Sanction : Avertissement");
}

// 3. Sanction avec durée et sursis.
{
  const store = makeStore({
    Catalogues: [{ id: 2, fields: { Libelle: "Avertissement" } }],
    Decisions: [decision(1, { Nature: "Sanction", Sanction: 2, Duree_sanction: "2 ans", Sursis: true, Date_prononcement: "2026-12-01" })],
  });
  assert.equal(sensDecisionAuto(store, affaire(1)), "Sanction : Avertissement (2 ans), avec sursis");
}

// 4. Issue de procédure : l'issue saisie.
{
  const store = makeStore({
    Decisions: [decision(1, { Nature: "Issue de procédure", Autre_issue: "Relaxe", Date_prononcement: "2026-12-01" })],
  });
  assert.equal(sensDecisionAuto(store, affaire(1)), "Relaxe");
}

// 5. La main du secrétaire prime sur le calcul.
{
  const store = makeStore({
    Catalogues: [{ id: 2, fields: { Libelle: "Avertissement" } }],
    Decisions: [decision(1, { Nature: "Sanction", Sanction: 2, Date_prononcement: "2026-12-01" })],
  });
  assert.equal(sensDecision(store, affaire(1, { Sens_decision: "Classement sans suite" })), "Classement sans suite");
  // Espaces seuls = vide = repli sur le calcul.
  assert.equal(sensDecision(store, affaire(1, { Sens_decision: "   " })), "Sanction : Avertissement");
}

// 6. Dernière décision qui juge le fond retenue (une interlocutoire
// postérieure ne change pas le sens).
{
  const store = makeStore({
    Catalogues: [{ id: 2, fields: { Libelle: "Avertissement" } }],
    Decisions: [
      decision(1, { Nature: "Sanction", Sanction: 2, Date_prononcement: "2026-11-01" }),
      decision(2, { Nature: "Décision interlocutoire", Date_prononcement: "2026-12-01" }),
    ],
  });
  assert.equal(sensDecisionAuto(store, affaire(1)), "Sanction : Avertissement");
}

// 7. Sans décision de fond, repli sur la dernière décision (libellé nature).
{
  const store = makeStore({
    Decisions: [decision(1, { Nature: "Décision interlocutoire", Date_prononcement: "2026-12-01" })],
  });
  assert.equal(sensDecisionAuto(store, affaire(1)), "Décision interlocutoire");
}

// 8. Affaire jointe : la décision de l'affaire de tête.
{
  const store = makeStore({
    Catalogues: [{ id: 2, fields: { Libelle: "Avertissement" } }],
    Affaires: [affaire(1), affaire(2)],
    Jonctions: [{ id: 1, fields: { Affaire_de_tete: 1, Affaires_jointes: ["L", 2] } }],
    Decisions: [decision(1, { Affaire: 1, Nature: "Sanction", Sanction: 2, Date_prononcement: "2026-12-01" })],
  });
  assert.equal(sensDecisionAuto(store, affaire(2)), "Sanction : Avertissement");
}

console.log("unit-sens-decision : 8 groupes, 0 échec");
