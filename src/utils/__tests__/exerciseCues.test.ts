// Tests des règles pures des consignes de l'exercice (src/utils/exerciseCues.ts).
import assert from "node:assert/strict";
import { test } from "node:test";

import { CUE_IDS, CUE_LABELS, CUE_OPTIONS } from "@/src/data/cues";
import {
  areCuesValid,
  cueErrors,
  cueLabels,
  cuesSentence,
  normalizeCues,
  parseCues,
  toggleCue,
} from "@/src/utils/exerciseCues";

test("référentiel : 4 consignes, dans l'ordre du ticket, libellés dérivés", () => {
  assert.deepEqual(
    CUE_OPTIONS.map((o) => [o.id, o.label]),
    [
      ["en_retard", "En retard"],
      ["replacement_centre", "Replacement au centre"],
      ["donner_du_temps", "Donner du temps"],
      ["incertitude", "Incertitude"],
    ],
  );
  assert.deepEqual(CUE_IDS, ["en_retard", "replacement_centre", "donner_du_temps", "incertitude"]);
  assert.equal(CUE_LABELS.incertitude, "Incertitude");
});

test("toggleCue : coche / décoche, toujours dans l'ordre du référentiel", () => {
  assert.deepEqual(toggleCue(undefined, "incertitude"), ["incertitude"]);
  assert.deepEqual(toggleCue(["incertitude"], "en_retard"), ["en_retard", "incertitude"]);
  assert.deepEqual(toggleCue(["en_retard", "incertitude"], "en_retard"), ["incertitude"]);
  assert.deepEqual(toggleCue(["incertitude"], "incertitude"), []);
});

test("normalizeCues : ordre du référentiel, sans doublon, undefined si vide", () => {
  assert.deepEqual(normalizeCues(["incertitude", "en_retard", "incertitude"]), ["en_retard", "incertitude"]);
  assert.equal(normalizeCues([]), undefined);
  assert.equal(normalizeCues(undefined), undefined);
});

test("cuesSentence : ligne « Consignes » en minuscules, dans l'ordre du référentiel", () => {
  assert.equal(cuesSentence(undefined), "");
  assert.equal(cuesSentence([]), "");
  assert.equal(cuesSentence(["replacement_centre", "en_retard"]), "Consignes : en retard, replacement au centre.");
  assert.equal(cuesSentence(["incertitude"]), "Consignes : incertitude.");
  assert.deepEqual(cueLabels(["incertitude", "donner_du_temps"]), ["Donner du temps", "Incertitude"]);
});

test("validation stricte : identifiants connus, sans doublon", () => {
  assert.deepEqual(cueErrors(undefined), []);
  assert.deepEqual(cueErrors([]), []);
  assert.equal(areCuesValid(["en_retard", "incertitude"]), true);
  assert.deepEqual(cueErrors(["en_retard", "consigne_future"]), ["unknown_cue"]);
  assert.deepEqual(cueErrors(["en_retard", "en_retard"]), ["duplicate"]);
  assert.deepEqual(cueErrors("en_retard"), ["not_array"]);
  assert.equal(areCuesValid([3]), false);
});

test("relecture tolérante : inconnus ignorés, doublons retirés, forme invalide = absente", () => {
  assert.deepEqual(parseCues(["incertitude", "consigne_future", 3, "en_retard", "incertitude"]), ["en_retard", "incertitude"]);
  assert.equal(parseCues(["consigne_future"]), undefined);
  assert.equal(parseCues([]), undefined);
  assert.equal(parseCues("en_retard"), undefined);
  assert.equal(parseCues(undefined), undefined);
});
