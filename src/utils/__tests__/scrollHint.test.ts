import assert from "node:assert/strict";
import { test } from "node:test";

import { shouldShowScrollHint } from "@/src/utils/scrollHint";

test("pas d'indicateur si tout tient à l'écran", () => {
  assert.equal(shouldShowScrollHint(500, 600, 0), false);
  assert.equal(shouldShowScrollHint(600, 600, 0), false);
});

test("indicateur tant qu'il reste du contenu en dessous", () => {
  assert.equal(shouldShowScrollHint(1200, 600, 0), true);
  assert.equal(shouldShowScrollHint(1200, 600, 500), true);
});

test("plus d'indicateur une fois en bas (avec une petite tolérance)", () => {
  assert.equal(shouldShowScrollHint(1200, 600, 600), false);
  assert.equal(shouldShowScrollHint(1200, 600, 590), false);
});

test("zone pas encore mesurée : pas d'indicateur", () => {
  assert.equal(shouldShowScrollHint(1200, 0, 0), false);
});
