// Lignes du demi-terrain du sélecteur de zones (même tracé que le schéma).
import assert from "node:assert/strict";
import { test } from "node:test";

import { COURT, halfCourtLines } from "@/src/utils/courtDiagram";

const round = (n: number) => Math.round(n * 100) / 100;

test("demi-terrain : lignes de fond, de service et médiane, sans tracé côté filet", () => {
  const lines = halfCourtLines().map((s) => [s.from.x, round(s.from.y), s.to.x, round(s.to.y)]);
  const W = COURT.width;
  const horizontals = lines.filter(([, y1, , y2]) => y1 === y2).map(([, y]) => y).sort((a, b) => a - b);
  // Service court 1,98 m, service long de double 5,94 m, fond 6,70 m ; rien au filet.
  assert.deepEqual(horizontals, [1.98, 5.94, 6.7]);
  // Côtés de double et de simple sur toute la profondeur.
  for (const x of [0, W, COURT.singlesInset, W - COURT.singlesInset]) {
    assert.ok(lines.some(([x1, y1, x2, y2]) => x1 === x && x2 === x && y1 === 0 && y2 === 6.7), `côté x=${x}`);
  }
  // Ligne médiane : de la ligne de service court à la ligne de fond uniquement.
  assert.ok(lines.some(([x1, y1, x2, y2]) => x1 === W / 2 && x2 === W / 2 && y1 === 1.98 && y2 === 6.7));
  assert.ok(!lines.some(([x1, y1, x2]) => x1 === W / 2 && x2 === W / 2 && y1 < 1.98));
});
