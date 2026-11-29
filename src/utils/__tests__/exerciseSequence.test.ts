// Tests de la validation unique d'une séquence de coups (ticket « Saisie
// express — cohérence de la séquence ») : un test par code d'erreur,
// suppression d'un coup au milieu et du coup n°1, alternance à 2 et 4 joueurs.
import assert from "node:assert/strict";
import { test } from "node:test";

import { SequenceStep, ShotSequence } from "@/src/types/index";
import {
  errorSummary,
  errorsByStep,
  isPlayerAllowed,
  isSequenceValid,
  nextPlayer,
  normalizeSteps,
  validateSequence,
} from "@/src/utils/exerciseSequence";
import { validateImportedSequence } from "@/src/utils/exerciseTransfer";
import { isExpressDraftValid, sequenceConflict } from "@/src/utils/expressEntry";

/** Séquence en boucle dont les coups reçoivent les ids s1, s2… */
function seq(steps: Omit<SequenceStep, "id">[]): ShotSequence {
  return {
    schemaVersion: 1,
    kind: "sequence",
    distribution: "volant_continu",
    ending: "boucle",
    steps: steps.map((step, i) => ({ id: `s${i + 1}`, ...step })),
    generatedText: "",
  };
}

/** Suppression d'un coup telle que la fait la modale (normalizeSteps). */
function without(sequence: ShotSequence, stepId: string): ShotSequence {
  return { ...sequence, steps: normalizeSteps(sequence.steps.filter((s) => s.id !== stepId)) };
}

const codes = (sequence: ShotSequence, playersCount: number) =>
  validateSequence(sequence, playersCount).map((e) => `${e.stepId}:${e.code}`);

const ROUTINE = seq([
  { player: "B", shot: "service_long", fromSide: "droite" },
  { player: "A", shot: "degagement" },
  { player: "B", shot: "amorti" },
  { player: "A", shot: "contre_amorti" },
  { player: "B", shot: "lob" },
]);

test("une séquence cohérente n'a aucune erreur (B en premier, boucle impaire)", () => {
  // La boucle B…B ↻ n'est pas validée de la fin vers le début (choix produit).
  assert.deepEqual(validateSequence(ROUTINE, 2), []);
  assert.equal(isSequenceValid(ROUTINE, 2), true);
});

test("une séquence vide n'a pas d'erreur mais n'est pas validable", () => {
  assert.deepEqual(validateSequence(seq([]), 2), []);
  assert.equal(isSequenceValid(seq([]), 2), false);
});

test("shot_unreachable : remplacer le dégagement par un amorti casse le coup 3", () => {
  const edited = { ...ROUTINE, steps: ROUTINE.steps.map((s) => (s.id === "s2" ? { ...s, shot: "amorti" as const } : s)) };
  const errors = validateSequence(edited, 2);
  assert.deepEqual(errors, [
    { stepId: "s3", code: "shot_unreachable", message: "Ce coup ne peut pas être joué depuis l'avant" },
  ]);
  assert.equal(isExpressDraftValid(edited, 2), false);
});

test("shot_unreachable : après un Block, le message cite les deux zones d'arrivée", () => {
  const sequence = seq([
    { player: "A", shot: "block", fromSide: "centre" },
    { player: "B", shot: "degagement" },
  ]);
  assert.equal(validateSequence(sequence, 2)[0].message, "Ce coup ne peut pas être joué depuis l'avant ou le milieu");
});

test("service_not_first : un service après le coup 1, sans erreur d'enchaînement en plus", () => {
  const sequence = seq([
    { player: "A", shot: "service_court", fromSide: "droite" },
    { player: "B", shot: "service_long" },
  ]);
  assert.deepEqual(validateSequence(sequence, 2), [
    { stepId: "s2", code: "service_not_first", message: "Le service n'est possible qu'en premier coup" },
  ]);
});

test("same_camp à 2 joueurs : le même joueur ne peut pas jouer deux fois de suite", () => {
  const sequence = seq([
    { player: "A", shot: "drive", fromSide: "centre" },
    { player: "A", shot: "drive" },
  ]);
  assert.deepEqual(validateSequence(sequence, 2), [
    { stepId: "s2", code: "same_camp", message: "Joueur A ne peut pas jouer deux fois de suite" },
  ]);
});

test("same_camp à 4 joueurs : un joueur ne change pas de camp", () => {
  const valid = seq([
    { player: "A", shot: "drive", fromSide: "centre" },
    { player: "B", shot: "drive" },
    { player: "C", shot: "drive" },
    { player: "D", shot: "drive" },
    { player: "A", shot: "drive" },
    { player: "B", shot: "drive" },
  ]);
  assert.deepEqual(validateSequence(valid, 4), []);

  const broken = seq([
    { player: "A", shot: "drive", fromSide: "centre" },
    { player: "B", shot: "drive" },
    { player: "C", shot: "drive" },
    { player: "A", shot: "drive" },
  ]);
  assert.deepEqual(validateSequence(broken, 4), [
    { stepId: "s4", code: "same_camp", message: "Deux coups de suite depuis le même camp" },
  ]);
});

test("missing_from_side : coup 1 sans côté de départ", () => {
  const sequence = seq([{ player: "A", shot: "drive" }]);
  assert.deepEqual(validateSequence(sequence, 2), [
    { stepId: "s1", code: "missing_from_side", message: "Indique d'où part ce coup" },
  ]);
});

test("missing_from_side : coup qui suit un « Au choix » sans côté de départ", () => {
  const sequence = seq([
    { player: "A", shot: "drive", fromSide: "centre" },
    { player: "B", shot: "au_choix" },
    { player: "A", shot: "drive" },
  ]);
  assert.deepEqual(codes(sequence, 2), ["s3:missing_from_side"]);
});

test("direction_context : direction de côté depuis le centre, et l'inverse", () => {
  const fromCenter = seq([{ player: "A", shot: "drive", fromSide: "centre", direction: "droit" }]);
  assert.deepEqual(validateSequence(fromCenter, 2), [
    { stepId: "s1", code: "direction_context", message: "La direction n'est plus valable depuis cette position" },
  ]);
  const fromSide = seq([{ player: "A", shot: "drive", fromSide: "droite", direction: "gauche" }]);
  assert.deepEqual(codes(fromSide, 2), ["s1:direction_context"]);
  const ok = seq([{ player: "A", shot: "drive", fromSide: "droite", direction: "croise" }]);
  assert.deepEqual(validateSequence(ok, 2), []);
});

test("unknown_player : nombre de joueurs réduit, alerte du formulaire inchangée", () => {
  const sequence = seq([
    { player: "A", shot: "drive", fromSide: "centre" },
    { player: "B", shot: "drive" },
    { player: "C", shot: "drive" },
  ]);
  assert.deepEqual(validateSequence(sequence, 3), []);
  assert.deepEqual(validateSequence(sequence, 2), [
    { stepId: "s3", code: "unknown_player", message: "Le joueur C n'existe pas dans cet exercice" },
  ]);
  assert.equal(sequenceConflict(sequence, 2)?.title, "La séquence utilise le joueur C");
  assert.equal(sequenceConflict(sequence, 3), null);
});

test("suppression d'un coup au milieu : les coups devenus impossibles sont signalés", () => {
  const sequence = seq([
    { player: "A", shot: "service_long", fromSide: "droite" },
    { player: "B", shot: "degagement" },
    { player: "A", shot: "amorti" },
    { player: "B", shot: "contre_amorti" },
    { player: "A", shot: "lob" },
  ]);
  assert.deepEqual(validateSequence(sequence, 2), []);
  const edited = without(sequence, "s3");
  assert.deepEqual(codes(edited, 2), ["s4:shot_unreachable", "s4:same_camp"]);
  assert.equal(errorsByStep(validateSequence(edited, 2)).get("s4")?.code, "shot_unreachable");
  assert.equal(errorSummary(validateSequence(edited, 2)), "1 coup à corriger");
});

test("suppression d'un coup qui suivait un « Au choix » : le suivant doit préciser son côté", () => {
  const sequence = seq([
    { player: "A", shot: "drive", fromSide: "centre" },
    { player: "B", shot: "au_choix" },
    { player: "A", shot: "drive", fromSide: "gauche" },
    { player: "B", shot: "drive" },
    { player: "A", shot: "amorti" },
  ]);
  assert.deepEqual(validateSequence(sequence, 2), []);
  const errors = validateSequence(without(sequence, "s3"), 2);
  assert.equal(errorsByStep(errors).get("s4")?.code, "missing_from_side");
  // Le coup 4 est aussi en same_camp (B deux fois de suite) ; l'amorti de A reste jouable.
  assert.equal(errorSummary(errors), "1 coup à corriger");
});

test("suppression du coup 1 : le nouveau coup 1 demande « Depuis »", () => {
  const edited = without(ROUTINE, "s1");
  assert.deepEqual(codes(edited, 2), ["s2:missing_from_side"]);
  const fixed = { ...edited, steps: edited.steps.map((s, i) => (i === 0 ? { ...s, fromSide: "centre" as const } : s)) };
  assert.deepEqual(validateSequence(fixed, 2), []);
});

test("suppression du coup 1 : un service devenu coup 1 n'est plus en erreur de service", () => {
  const sequence = seq([
    { player: "A", shot: "drive", fromSide: "centre" },
    { player: "B", shot: "service_court" },
  ]);
  assert.deepEqual(codes(sequence, 2), ["s2:service_not_first"]);
  assert.deepEqual(codes(without(sequence, "s1"), 2), ["s2:missing_from_side"]);
});

test("plusieurs coups en erreur : bandeau au pluriel", () => {
  const sequence = seq([
    { player: "A", shot: "drive" },
    { player: "A", shot: "drive" },
  ]);
  assert.equal(errorSummary(validateSequence(sequence, 2)), "2 coups à corriger");
  assert.equal(errorSummary([]), "");
});

test("correction d'un coup en erreur : l'erreur disparaît et la séquence redevient valide", () => {
  const broken = { ...ROUTINE, steps: ROUTINE.steps.map((s) => (s.id === "s2" ? { ...s, shot: "amorti" as const } : s)) };
  const fixed = { ...broken, steps: broken.steps.map((s) => (s.id === "s3" ? { ...s, shot: "contre_amorti" as const } : s)) };
  assert.deepEqual(validateSequence(fixed, 2), []);
  assert.equal(isExpressDraftValid(fixed, 2), true);
});

test("alternance à 2 joueurs : grisage de « Qui joue ? » et joueur proposé", () => {
  const steps = seq([{ player: "A", shot: "drive", fromSide: "centre" }]).steps;
  assert.equal(isPlayerAllowed(steps, 0, "A", 2), true);
  assert.equal(isPlayerAllowed(steps, 1, "A", 2), false);
  assert.equal(isPlayerAllowed(steps, 1, "B", 2), true);
  assert.equal(isPlayerAllowed(steps, 1, "C", 2), false);
  assert.equal(nextPlayer(steps, 2), "B");
});

test("alternance à 4 joueurs : chacun reste dans son camp", () => {
  const steps = seq([
    { player: "A", shot: "drive", fromSide: "centre" },
    { player: "B", shot: "drive" },
    { player: "C", shot: "drive" },
    { player: "D", shot: "drive" },
  ]).steps;
  assert.deepEqual(
    (["A", "B", "C", "D"] as const).map((p) => isPlayerAllowed(steps, 4, p, 4)),
    [true, false, true, false],
  );
  assert.equal(nextPlayer(steps, 4), "A");
  assert.equal(nextPlayer(steps.slice(0, 3), 4), "D");
});

test("alternance à 3 joueurs : un nouveau joueur peut rejoindre l'un ou l'autre camp", () => {
  const steps = seq([
    { player: "A", shot: "drive", fromSide: "centre" },
    { player: "B", shot: "drive" },
  ]).steps;
  assert.equal(isPlayerAllowed(steps, 2, "B", 3), false);
  assert.equal(isPlayerAllowed(steps, 2, "C", 3), true);
  assert.equal(nextPlayer(steps, 3), "C");
});

test("import : la même validation rejette une séquence qui ne respecte pas l'alternance", () => {
  const raw = (players: string[]) => ({
    schemaVersion: 1,
    kind: "sequence",
    distribution: "volant_continu",
    ending: "boucle",
    generatedText: "",
    steps: players.map((player, i) => ({
      id: `s${i + 1}`,
      player,
      shot: "drive",
      ...(i === 0 ? { fromSide: "centre" } : {}),
    })),
  });
  assert.equal(validateImportedSequence(raw(["A", "A"]), 2), undefined);
  assert.notEqual(validateImportedSequence(raw(["A", "B"]), 2), undefined);
});

test("smash et slice depuis le fond uniquement : pas de smash juste après un smash", () => {
  const sequence = seq([
    { player: "A", shot: "degagement", fromSide: "droite" },
    { player: "B", shot: "smash" },
    { player: "A", shot: "smash" },
  ]);
  assert.equal(errorsByStep(validateSequence(sequence, 2)).get("s3")?.code, "shot_unreachable");
  const afterSmash = seq([
    { player: "A", shot: "degagement", fromSide: "droite" },
    { player: "B", shot: "smash" },
    { player: "A", shot: "slice" },
  ]);
  assert.equal(errorsByStep(validateSequence(afterSmash, 2)).get("s3")?.code, "shot_unreachable");
});
