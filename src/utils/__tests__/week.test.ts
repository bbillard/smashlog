// Test de fumée de l'outillage : vérifie que la chaîne tsc → node:test
// et la résolution de l'alias « @/ » fonctionnent.
import assert from "node:assert/strict";
import { test } from "node:test";

import { addDays } from "@/src/utils/week";

test("addDays ajoute des jours sans muter la date d'origine", () => {
  const start = new Date(2026, 0, 30);
  const next = addDays(start, 3);
  assert.equal(next.getDate(), 2);
  assert.equal(next.getMonth(), 1);
  assert.equal(start.getDate(), 30);
});
