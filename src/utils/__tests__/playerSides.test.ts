// Répartition des joueurs autour du trait de séparation des camps dans
// « Qui joue ? » (camps déduits de la séquence).
import assert from "node:assert/strict";
import { test } from "node:test";

import { SequencePlayer, SequenceStep, ShotId } from "@/src/types/index";
import { playerSides } from "@/src/utils/exerciseSequence";

function steps(players: SequencePlayer[]): SequenceStep[] {
  return players.map((player, i) => ({ id: `s${i + 1}`, player, shot: "au_choix" as ShotId }));
}

test("coup n°1 : pas encore de camp, donc pas de trait", () => {
  assert.equal(playerSides([], 0, 4), null);
});

test("2 joueurs : A à gauche et B à droite dès que A a joué", () => {
  assert.deepEqual(playerSides(steps(["A"]), 1, 2), { left: ["A"], right: ["B"] });
  assert.deepEqual(playerSides(steps(["A", "B", "A"]), 3, 2), { left: ["A"], right: ["B"] });
});

test("2 joueurs : si B sert, B est à gauche", () => {
  assert.deepEqual(playerSides(steps(["B"]), 1, 2), { left: ["B"], right: ["A"] });
});

test("4 joueurs : les nouveaux joueurs sont du côté du coup en cours", () => {
  // Coup 2 : seul A est placé (gauche), les autres rejoindraient le camp du bas.
  assert.deepEqual(playerSides(steps(["A"]), 1, 4), { left: ["A"], right: ["B", "C", "D"] });
  // Coup 3 : A à gauche, B à droite, C et D rejoindraient le camp de A.
  assert.deepEqual(playerSides(steps(["A", "B"]), 2, 4), { left: ["A", "C", "D"], right: ["B"] });
});

test("4 joueurs : camps fixés par la séquence A, B, D, C", () => {
  assert.deepEqual(playerSides(steps(["A", "B", "D", "C"]), 4, 4), { left: ["A", "D"], right: ["B", "C"] });
});

test("3 joueurs : A, B, A, C met C avec B", () => {
  assert.deepEqual(playerSides(steps(["A", "B", "A", "C"]), 4, 3), { left: ["A"], right: ["B", "C"] });
});

test("modification d'un coup au milieu : seuls les coups précédents comptent", () => {
  assert.deepEqual(playerSides(steps(["A", "B", "C", "D"]), 1, 4), { left: ["A"], right: ["B", "C", "D"] });
});
