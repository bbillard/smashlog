// Ordre d'affichage des grilles de coups (3 par ligne) et des boutons de
// direction (choix produit du 28/11).
import assert from "node:assert/strict";
import { test } from "node:test";

import { DIRECTION_SLOTS, SHOTS } from "@/src/data/shots";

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

test("boutons de direction : Croisé/Gauche, Centre, Droit/Droite", () => {
  assert.deepEqual(DIRECTION_SLOTS, [
    { side: "croise", center: "gauche" },
    { side: "centre", center: "centre" },
    { side: "droit", center: "droite" },
  ]);
});
