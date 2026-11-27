// Tests des règles pures du mode « Poste fixe » (src/utils/fixedPost.ts).
import assert from "node:assert/strict";
import { test } from "node:test";

import { MultishuttleStrike } from "@/src/types/index";
import { moveStrike } from "@/src/utils/fixedPost";

const strikes: MultishuttleStrike[] = ["s1", "s2", "s3"].map((id) => ({
  id,
  from: { depth: "fond", side: "gauche" },
  shot: "smash",
}));

test("moveStrike : réordonne les frappes du multivolant « Dans l'ordre »", () => {
  assert.deepEqual(moveStrike(strikes, 0, 1).map((s) => s.id), ["s2", "s1", "s3"]);
  assert.deepEqual(moveStrike(strikes, 2, -1).map((s) => s.id), ["s1", "s3", "s2"]);
});

test("moveStrike : sans effet aux bornes, sans muter la liste d'origine", () => {
  assert.deepEqual(moveStrike(strikes, 0, -1).map((s) => s.id), ["s1", "s2", "s3"]);
  assert.deepEqual(moveStrike(strikes, 2, 1).map((s) => s.id), ["s1", "s2", "s3"]);
  moveStrike(strikes, 0, 1);
  assert.deepEqual(strikes.map((s) => s.id), ["s1", "s2", "s3"]);
});
