// Confirmation « données perdues » du formulaire d'exercice : la saisie
// a-t-elle changé depuis l'ouverture ?
import assert from "node:assert/strict";
import { test } from "node:test";

import { Exercise } from "@/src/types/index";
import { hasUnsavedExerciseChanges, initialFormValues } from "@/src/utils/exerciseFormChanges";

test("création : formulaire vide ou seulement des espaces → rien à perdre", () => {
  const initial = initialFormValues(undefined);
  assert.equal(hasUnsavedExerciseChanges(initial, initial), false);
  assert.equal(hasUnsavedExerciseChanges(initial, { ...initial, name: "   " }), false);
});

test("création : un champ rempli → confirmation", () => {
  const initial = initialFormValues(undefined);
  assert.equal(hasUnsavedExerciseChanges(initial, { ...initial, name: "Routine 4 coins" }), true);
  assert.equal(hasUnsavedExerciseChanges(initial, { ...initial, playersCount: 2 }), true);
  assert.equal(hasUnsavedExerciseChanges(initial, { ...initial, labels: ["Smash"] }), true);
  assert.equal(hasUnsavedExerciseChanges(initial, { ...initial, level: "debutant" as Exercise["level"] }), true);
  assert.equal(hasUnsavedExerciseChanges(initial, { ...initial, photos: ["file://a.jpg"] }), true);
});

test("création depuis le wizard renfo : le label pré-sélectionné ne compte pas", () => {
  const initial = initialFormValues({ labels: ["Renfo"] });
  assert.equal(hasUnsavedExerciseChanges(initial, initial), false);
  assert.equal(hasUnsavedExerciseChanges(initial, { ...initial, labels: [] }), true);
});

test("édition : sans modification → pas de confirmation ; ordre des labels indifférent", () => {
  const initial = initialFormValues({ name: "Drive", description: "x", playersCount: 2, labels: ["A", "B"], durationMinutes: 10 });
  assert.equal(hasUnsavedExerciseChanges(initial, { ...initial, labels: ["B", "A"] }), false);
  assert.equal(hasUnsavedExerciseChanges(initial, { ...initial, durationMinutes: "15" }), true);
  assert.equal(hasUnsavedExerciseChanges(initial, { ...initial, description: "y" }), true);
});
