// Tests des consignes dans le point d'entrée commun de la Saisie express
// (src/utils/expressEntry.ts) : texte généré, changement de mode,
// finalisation, validation et relecture dans les trois modes.
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  CueId,
  ExerciseSequence,
  FixedPostContinuous,
  FixedPostMultishuttle,
  ShotSequence,
} from "@/src/types/index";
import { diagramContextCues, diagramContextLine } from "@/src/utils/diagramLayout";
import { applyGeneratedText } from "@/src/utils/exerciseSequence";
import { validateImportedSequence } from "@/src/utils/exerciseTransfer";
import {
  ExpressDraft,
  finalizeExpressDraft,
  generateExpressText,
  isExpressDraftValid,
  parseExerciseSequence,
  switchDraft,
} from "@/src/utils/expressEntry";

const shotSequence: ShotSequence = {
  schemaVersion: 1,
  kind: "sequence",
  distribution: "volant_continu",
  ending: "boucle",
  steps: [
    { id: "s1", player: "A", shot: "service_long", fromSide: "droite" },
    { id: "s2", player: "B", shot: "degagement" },
  ],
  generatedText: "",
};

const fixedPost: FixedPostContinuous = {
  schemaVersion: 1,
  kind: "poste_fixe",
  distribution: "volant_continu",
  fixedPosts: [{ player: "B", zone: { depth: "avant", side: "gauche" }, targets: [{ zone: { depth: "fond", side: "gauche" } }] }],
  order: "aleatoire",
  ending: "boucle",
  generatedText: "",
};

const multishuttle: FixedPostMultishuttle = {
  schemaVersion: 1,
  kind: "poste_fixe",
  distribution: "multivolant",
  feeders: ["B"],
  worker: "A",
  strikes: [{ id: "f1", from: { depth: "fond", side: "gauche" }, shot: "smash" }],
  shuttlesPerRound: 15,
  order: "ordre",
  generatedText: "",
};

const MODES: [string, ExpressDraft][] = [
  ["séquence", shotSequence],
  ["poste fixe", fixedPost],
  ["multivolant", multishuttle],
];

const withCues = <T extends ExpressDraft>(draft: T, cues: unknown): T => ({ ...draft, cues: cues as CueId[] });

test("texte généré : ligne « Consignes » à la fin, dans les trois modes", () => {
  for (const [mode, draft] of MODES) {
    const body = generateExpressText(draft, 2);
    assert.ok(body.length > 0, mode);
    assert.equal(
      generateExpressText(withCues(draft, ["replacement_centre", "en_retard"]), 2),
      `${body}\nConsignes : en retard, replacement au centre.`,
      mode,
    );
    // Aucune consigne : pas de ligne « Consignes ».
    assert.ok(!generateExpressText(withCues(draft, []), 2).includes("Consignes"), mode);
  }
});

test("texte généré : pas de ligne de consignes seule quand rien n'est saisi", () => {
  assert.equal(generateExpressText(withCues({ ...shotSequence, steps: [] }, ["en_retard"]), 2), "");
});

test("la ligne « Consignes » suit les règles de remplacement de la description", () => {
  const before = generateExpressText(shotSequence, 2);
  const after = generateExpressText(withCues(shotSequence, ["incertitude"]), 2);
  const result = applyGeneratedText(`Échauffement.\n\n${before}`, before, after);
  assert.equal(result.description, `Échauffement.\n\n${before}\nConsignes : incertitude.`);
  assert.equal(result.staleCopyLeft, false);
});

test("changement de mode : les consignes sont conservées", () => {
  const draft = withCues(fixedPost, ["donner_du_temps"]);
  const multi = switchDraft(draft, "multivolant", "poste_fixe", 2);
  assert.equal(multi.distribution, "multivolant");
  assert.deepEqual(multi.cues, ["donner_du_temps"]);
  const seq = switchDraft(multi, "volant_continu", "sequence", 2);
  assert.equal(seq.kind, "sequence");
  assert.deepEqual(seq.cues, ["donner_du_temps"]);
  // Sans consigne, pas de clé ajoutée.
  assert.equal("cues" in switchDraft(fixedPost, "multivolant", "poste_fixe", 2), false);
});

test("finalisation : consignes normalisées, clé omise si vide", () => {
  for (const [mode, draft] of MODES) {
    const finalized = finalizeExpressDraft(withCues(draft, ["incertitude", "en_retard"]), 2);
    assert.deepEqual(finalized?.cues, ["en_retard", "incertitude"], mode);
    const empty = finalizeExpressDraft(withCues(draft, []), 2);
    assert.ok(empty && !("cues" in empty), mode);
  }
});

test("validation stricte des consignes dans les trois modes (isExpressDraftValid)", () => {
  for (const [mode, draft] of MODES) {
    assert.equal(isExpressDraftValid(draft, 2), true, mode);
    assert.equal(isExpressDraftValid(withCues(draft, ["en_retard", "incertitude"]), 2), true, mode);
    assert.equal(isExpressDraftValid(withCues(draft, ["consigne_future"]), 2), false, mode);
    assert.equal(isExpressDraftValid(withCues(draft, ["en_retard", "en_retard"]), 2), false, mode);
  }
});

test("relecture : consignes conservées, identifiants inconnus ignorés sans invalider", () => {
  for (const [mode, draft] of MODES) {
    const stored = JSON.parse(JSON.stringify(withCues(draft, ["incertitude", "consigne_future", "en_retard"])));
    const parsed = parseExerciseSequence(stored) as ExerciseSequence;
    assert.ok(parsed, mode);
    assert.deepEqual(parsed.cues, ["en_retard", "incertitude"], mode);
    const none = parseExerciseSequence(JSON.parse(JSON.stringify(withCues(draft, ["consigne_future"])))) as ExerciseSequence;
    assert.ok(none && !("cues" in none), mode);
  }
});

test("import : une consigne inconnue est ignorée, la séquence est gardée", () => {
  for (const [mode, draft] of MODES) {
    const raw = JSON.parse(JSON.stringify(withCues(draft, ["incertitude", "consigne_future"])));
    const imported = validateImportedSequence(raw, 2);
    assert.ok(imported, mode);
    assert.deepEqual(imported?.cues, ["incertitude"], mode);
  }
});

test("en-tête du schéma : consignes à part, ligne de contexte inchangée", () => {
  const sequence = withCues(fixedPost, ["incertitude", "en_retard"]);
  assert.equal(diagramContextLine(sequence), "Volant continu · Poste fixe · ↻ En boucle");
  assert.deepEqual(diagramContextCues(sequence), ["En retard", "Incertitude"]);
  assert.deepEqual(diagramContextCues(fixedPost), []);
});
