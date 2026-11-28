// Ordre d'affichage des grilles de coups (choix produit du 28/11), 3 coups par ligne.
import assert from "node:assert/strict";
import { test } from "node:test";

import { SHOTS } from "@/src/data/shots";

test("les grilles de coups suivent l'ordre d'affichage retenu", () => {
  assert.deepEqual(
    SHOTS.map((shot) => shot.id),
    [
      "service_court", "service_long", "au_choix",
      "contre_amorti", "drive", "lob",
      "amorti", "smash", "degagement",
      "slice", "block", "rush",
    ],
  );
});
