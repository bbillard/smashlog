// Tests des règles pures de l'import/export d'exercices
// (src/utils/exerciseTransfer.ts) : format du fichier, refus, validation
// stricte de la Saisie express (modèle final), préparation de l'import.
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  CourtSpot,
  Exercise,
  ExerciseSequence,
  FixedPostContinuous,
  FixedPostMultishuttle,
  ShotSequence,
} from "@/src/types/index";
import {
  EXERCISE_FORMAT_VERSION,
  IMPORTED_SOURCE,
  ImportCandidate,
  buildExerciseFile,
  exerciseFileName,
  missingCustomLabels,
  parseExerciseFile,
  prepareImportedExercises,
  resolveImportedName,
  serializeExercise,
  validateImportedSequence,
} from "@/src/utils/exerciseTransfer";
import { finalizeExpressDraft } from "@/src/utils/expressEntry";

const APP_ID = "com.smashlog.app";
const META = { appId: APP_ID, appVersion: "1.4.1", exportedAt: "2026-11-27T10:00:00.000Z" };

const spot = (depth: CourtSpot["depth"], side: CourtSpot["side"]): CourtSpot => ({ depth, side });
const FOND_G = spot("fond", "gauche");
const FOND_D = spot("fond", "droite");
const AVANT_G = spot("avant", "gauche");

/** Copie « fichier » : ce qui a vraiment circulé en JSON. */
const asJson = <T>(value: T): unknown => JSON.parse(JSON.stringify(value));

const shotSequence: ShotSequence = {
  schemaVersion: 1,
  kind: "sequence",
  distribution: "volant_continu",
  ending: "boucle",
  steps: [
    { id: "s1", player: "A", shot: "service_long", fromSide: "droite" },
    { id: "s2", player: "B", shot: "degagement" },
  ],
  generatedText: "A sert long, B dégage.",
  cues: ["en_retard"],
};

const fixedPost: FixedPostContinuous = {
  schemaVersion: 1,
  kind: "poste_fixe",
  distribution: "volant_continu",
  fixedPosts: [{ player: "B", zone: AVANT_G, targets: [{ zone: FOND_G, returnShots: ["smash"] }, { zone: FOND_D }] }],
  order: "aleatoire",
  ending: "boucle",
  generatedText: "",
  cues: ["replacement_centre", "incertitude"],
};

const multishuttle: FixedPostMultishuttle = {
  schemaVersion: 1,
  kind: "poste_fixe",
  distribution: "multivolant",
  feeders: ["B"],
  worker: "A",
  strikes: [{ id: "f1", from: FOND_G, shot: "smash" }],
  shuttlesPerRound: 15,
  order: "ordre",
  generatedText: "",
};

function exercise(overrides: Partial<Exercise> = {}): Exercise {
  return {
    id: "local-1",
    createdAt: "2026-01-01T00:00:00.000Z",
    name: "Routine 4 coins",
    description: "Description d'origine",
    playersCount: 2,
    labels: ["Smash", "Déplacements"],
    durationMinutes: 15,
    level: "intermediaire",
    orientation: "simple",
    attentionPoints: "Replacement",
    variantEasier: "Plus lent",
    variantHarder: "Plus vite",
    source: "Club",
    photos: ["file:///photo.jpg"],
    ...overrides,
  };
}

function fileWith(exercises: unknown[]): unknown {
  return { meta: { ...META, type: "exercises", formatVersion: EXERCISE_FORMAT_VERSION }, exercises };
}

function candidatesOf(parsed: unknown): ImportCandidate[] {
  const result = parseExerciseFile(parsed, APP_ID);
  assert.equal(result.status, "ok");
  return result.status === "ok" ? result.candidates : [];
}

let idCounter = 0;
const identity = () => ({ id: `new-${++idCounter}`, createdAt: "2026-11-27T12:00:00.000Z" });

// ─── Format ──────────────────────────────────────────────────────────────────

test("format : meta, tableau d'exercices, champs propres à l'appareil exclus", () => {
  const file = buildExerciseFile([exercise({ sequence: shotSequence })], META);
  assert.deepEqual(file.meta, { ...META, type: "exercises", formatVersion: 1 });
  assert.equal(file.exercises.length, 1);
  const exported = file.exercises[0] as Record<string, unknown>;
  for (const key of ["id", "createdAt", "photos", "userId"]) assert.ok(!(key in exported), key);
  assert.deepEqual(exported.sequence, shotSequence);
  assert.equal(exerciseFileName("Routine 4 coins !"), "smashlog-exercice-routine-4-coins.json");
});

// ─── Refus du fichier ────────────────────────────────────────────────────────

test("refus : fichier qui n'est pas un exercice Smashlog", () => {
  const notSmashlog = [
    null,
    [],
    "texte",
    { foo: 1 },
    { meta: { appId: "com.autre.app", type: "exercises", formatVersion: 1 }, exercises: [] },
    { meta: { appId: APP_ID, type: "sessions", formatVersion: 1 }, exercises: [] },
    { meta: { appId: APP_ID, type: "exercises", formatVersion: 1 }, exercises: {} },
  ];
  for (const parsed of notSmashlog) {
    assert.deepEqual(parseExerciseFile(parsed, APP_ID), { status: "error", error: "not_smashlog" });
  }
  assert.deepEqual(parseExerciseFile(fileWith([]), APP_ID), { status: "error", error: "empty" });
  assert.deepEqual(parseExerciseFile(fileWith([{ name: "  " }, 3]), APP_ID), { status: "error", error: "empty" });
});

test("refus : un backup complet des Réglages redirige vers les Réglages", () => {
  const backup = {
    meta: { version: "1.4.0", exportedAt: META.exportedAt, appId: APP_ID },
    sessions: [],
    exercises: [serializeExercise(exercise())],
    players: [],
    profile: {},
    planning: [],
    customLabels: [],
  };
  assert.deepEqual(parseExerciseFile(asJson(backup), APP_ID), { status: "error", error: "backup_file" });
});

test("formatVersion : plus récent = mise à jour ; absent ou fantaisiste = non reconnu", () => {
  const withVersion = (formatVersion: unknown) => ({ meta: { ...META, type: "exercises", formatVersion }, exercises: [{ name: "X" }] });
  assert.deepEqual(parseExerciseFile(withVersion(2), APP_ID), { status: "error", error: "newer_format" });
  for (const version of [undefined, 0, 1.5, "1", Number.NaN]) {
    assert.deepEqual(parseExerciseFile(withVersion(version), APP_ID), { status: "error", error: "not_smashlog" }, String(version));
  }
  assert.equal(parseExerciseFile(withVersion(1), APP_ID).status, "ok");
});

test("exercice sans nom ignoré, les autres importés", () => {
  const result = parseExerciseFile(fileWith([{ name: "" }, { description: "sans nom" }, { name: "Gardé" }]), APP_ID);
  assert.equal(result.status, "ok");
  if (result.status !== "ok") return;
  assert.equal(result.skippedCount, 2);
  assert.deepEqual(result.candidates.map((c) => c.exercise.name), ["Gardé"]);
});

// ─── Préparation : doublons, labels, source ──────────────────────────────────

test("doublons : « (importé) », puis « (importé 2) », sans casse ni accents", () => {
  assert.equal(resolveImportedName("Routine", ["Autre"]), "Routine");
  assert.equal(resolveImportedName("Routine 4 coins", ["routine 4 COINS"]), "Routine 4 coins (importé)");
  assert.equal(resolveImportedName("Dégagé", ["degage", "Degagé (importe)"]), "Dégagé (importé 2)");

  const candidates = candidatesOf(fileWith([{ name: "Routine 4 coins" }, { name: "Routine 4 coins" }]));
  const prepared = prepareImportedExercises(candidates, ["Routine 4 coins"], [], identity);
  assert.deepEqual(prepared.map((e) => e.name), ["Routine 4 coins (importé)", "Routine 4 coins (importé 2)"]);
  // Nouvel exercice à chaque fois : nouvel id, date fournie par l'appelant.
  assert.notEqual(prepared[0].id, prepared[1].id);
  assert.equal(prepared[0].createdAt, "2026-11-27T12:00:00.000Z");
});

test("labels : orthographe de l'utilisateur reprise, nouveaux labels détectés", () => {
  const candidates = candidatesOf(
    fileWith([
      { name: "E1", labels: ["smash", "Dégagé", "Pliométrie", "SMASH"] },
      { name: "E2", labels: ["pliometrie", "Gainage"] },
    ]),
  );
  const known = ["Smash", "Degagé", "Renfo"];
  const prepared = prepareImportedExercises(candidates, [], known, identity);
  assert.deepEqual(prepared[0].labels, ["Smash", "Degagé", "Pliométrie"]);
  // Première orthographe rencontrée dans le fichier pour un label nouveau.
  assert.deepEqual(prepared[1].labels, ["Pliométrie", "Gainage"]);
  assert.deepEqual(missingCustomLabels(prepared, ["Smash", "Renfo"], ["Degagé"]), ["Pliométrie", "Gainage"]);
});

test("source : conservée, ou « Importé » si vide", () => {
  const candidates = candidatesOf(fileWith([{ name: "A", source: "Coach Paul" }, { name: "B", source: "  " }, { name: "C" }]));
  const prepared = prepareImportedExercises(candidates, [], [], identity);
  assert.deepEqual(prepared.map((e) => e.source), ["Coach Paul", IMPORTED_SOURCE, IMPORTED_SOURCE]);
});

test("séquence invalide : exercice importé sans séquence, refus signalé", () => {
  const invalid = { ...shotSequence, steps: [shotSequence.steps[0], { id: "s2", player: "A", shot: "degagement" }] };
  const [candidate] = candidatesOf(fileWith([{ ...serializeExercise(exercise()), sequence: invalid }]));
  assert.equal(candidate.sequenceRejected, true);
  assert.ok(!("sequence" in candidate.exercise));
  // Description reprise telle quelle.
  assert.equal(candidate.exercise.description, "Description d'origine");

  const [withoutSequence] = candidatesOf(fileWith([{ name: "Sans séquence" }]));
  assert.equal(withoutSequence.sequenceRejected, false);
});

// ─── Séquence : modèle final ─────────────────────────────────────────────────

test("validateSequence est appliquée à l'import (alternance, joueurs)", () => {
  assert.ok(validateImportedSequence(asJson(shotSequence), 2));
  const sameCamp = { ...shotSequence, steps: [shotSequence.steps[0], { id: "s2", player: "A", shot: "degagement" }] };
  assert.equal(validateImportedSequence(asJson(sameCamp), 2), undefined);
  const unknownPlayer = { ...shotSequence, steps: [shotSequence.steps[0], { id: "s2", player: "C", shot: "degagement" }] };
  assert.equal(validateImportedSequence(asJson(unknownPlayer), 2), undefined);
  const serviceNotFirst = { ...shotSequence, steps: [...shotSequence.steps, { id: "s3", player: "A", shot: "service_court" }] };
  assert.equal(validateImportedSequence(asJson(serviceNotFirst), 2), undefined);
});

test("coup hérité du prototype (« constructor ») : séquence rejetée sans exception", () => {
  for (const shot of ["constructor", "toString", "__proto__"]) {
    const second = { ...shotSequence, steps: [shotSequence.steps[0], { id: "s2", player: "B", shot }] };
    const first = { ...shotSequence, steps: [{ id: "s1", player: "A", shot, fromSide: "centre" }, shotSequence.steps[1]] };
    assert.doesNotThrow(() => validateImportedSequence(second, 2), shot);
    assert.equal(validateImportedSequence(second, 2), undefined, shot);
    assert.equal(validateImportedSequence(first, 2), undefined, shot);
    const strike = { ...multishuttle, strikes: [{ id: "f1", from: FOND_G, shot }] };
    assert.equal(validateImportedSequence(strike, 2), undefined, shot);
    const target = { ...fixedPost, fixedPosts: [{ player: "B", zone: AVANT_G, targets: [{ zone: FOND_G, returnShots: [shot] }] }] };
    assert.equal(validateImportedSequence(target, 2), undefined, shot);
  }
  // Au niveau du fichier : l'exercice reste importé, sans séquence.
  const raw = { ...shotSequence, steps: [shotSequence.steps[0], { id: "s2", player: "B", shot: "constructor" }] };
  const [candidate] = candidatesOf(fileWith([{ name: "Piégé", sequence: raw }]));
  assert.equal(candidate.sequenceRejected, true);
});

test("ids de coups ou de frappes en double : séquence rejetée", () => {
  const steps = { ...shotSequence, steps: [shotSequence.steps[0], { ...shotSequence.steps[1], id: "s1" }] };
  assert.equal(validateImportedSequence(asJson(steps), 2), undefined);
  const strikes = { ...multishuttle, strikes: [multishuttle.strikes[0], { ...multishuttle.strikes[0] }] };
  assert.equal(validateImportedSequence(asJson(strikes), 2), undefined);
});

test("ancien format `targets: zone[]` converti et stocké sous la forme canonique", () => {
  const legacy = {
    schemaVersion: 1,
    kind: "poste_fixe",
    distribution: "volant_continu",
    fixedPosts: [{ player: "B", zone: AVANT_G, targets: [FOND_D, FOND_G] }],
    order: "aleatoire",
    ending: "boucle",
    generatedText: "",
  };
  const imported = validateImportedSequence(legacy, 2);
  assert.ok(imported && imported.kind === "poste_fixe" && imported.distribution === "volant_continu");
  assert.deepEqual(imported.fixedPosts[0].targets, [{ zone: FOND_G }, { zone: FOND_D }]);
  // Mélange des deux formes dans un même poste : accepté.
  const mixed = { ...legacy, fixedPosts: [{ player: "B", zone: AVANT_G, targets: [FOND_D, { zone: FOND_G, returnShots: ["smash"] }] }] };
  const importedMixed = validateImportedSequence(mixed, 2);
  assert.ok(importedMixed && importedMixed.kind === "poste_fixe" && importedMixed.distribution === "volant_continu");
  assert.deepEqual(importedMixed.fixedPosts[0].targets, [{ zone: FOND_G, returnShots: ["smash"] }, { zone: FOND_D }]);
  // Zone d'envoi mal formée : séquence rejetée.
  const broken = { ...legacy, fixedPosts: [{ player: "B", zone: AVANT_G, targets: [{ depth: "loin", side: "gauche" }] }] };
  assert.equal(validateImportedSequence(broken, 2), undefined);
});

test("returnShots : coups connus exigés, « Au choix » normalisé, doublons dédoublonnés", () => {
  const withShots = (returnShots: unknown) => ({
    ...fixedPost,
    fixedPosts: [{ player: "B", zone: AVANT_G, targets: [{ zone: FOND_G, returnShots }] }],
  });
  const targetsOf = (sequence: ExerciseSequence | undefined) =>
    sequence && sequence.kind === "poste_fixe" && sequence.distribution === "volant_continu" ? sequence.fixedPosts[0].targets : undefined;

  assert.deepEqual(targetsOf(validateImportedSequence(withShots(["smash", "degagement"]), 2)), [
    { zone: FOND_G, returnShots: ["smash", "degagement"] },
  ]);
  assert.deepEqual(targetsOf(validateImportedSequence(withShots(["au_choix"]), 2)), [{ zone: FOND_G }]);
  assert.deepEqual(targetsOf(validateImportedSequence(withShots([]), 2)), [{ zone: FOND_G }]);
  assert.deepEqual(targetsOf(validateImportedSequence(withShots(["smash", "smash"]), 2)), [{ zone: FOND_G, returnShots: ["smash"] }]);

  // Id inconnu ou forme invalide : rejet (la relecture tolérante l'aurait retiré).
  for (const invalid of [["tweener"], ["smash", "tweener"], "smash", [3], null]) {
    assert.equal(validateImportedSequence(withShots(invalid), 2), undefined, JSON.stringify(invalid));
  }
  // Règles de la modale (findInvalidReturnShots) : service, profondeur, « Au choix » combiné.
  for (const invalid of [["service_long"], ["au_choix", "smash"]]) {
    assert.equal(validateImportedSequence(withShots(invalid), 2), undefined, JSON.stringify(invalid));
  }
});

test("consignes : ids inconnus et valeur mal formée ignorés sans invalider", () => {
  for (const sequence of [shotSequence, fixedPost, multishuttle] as ExerciseSequence[]) {
    const unknown = validateImportedSequence(asJson({ ...sequence, cues: ["incertitude", "consigne_future", "en_retard"] }), 2);
    assert.ok(unknown, sequence.kind);
    assert.deepEqual(unknown?.cues, ["en_retard", "incertitude"]);
    for (const malformed of ["en_retard", 3, { a: 1 }, ["consigne_future"]]) {
      const imported = validateImportedSequence(asJson({ ...sequence, cues: malformed }), 2);
      assert.ok(imported, JSON.stringify(malformed));
      assert.ok(!("cues" in imported), JSON.stringify(malformed));
    }
  }
});

test("multivolant : volants par passage, ordre, distributeurs", () => {
  for (const shuttlesPerRound of [0, 51, 1.5, "15"]) {
    assert.equal(validateImportedSequence({ ...multishuttle, shuttlesPerRound }, 2), undefined, String(shuttlesPerRound));
  }
  const { order: _order, ...withoutOrder } = multishuttle;
  assert.ok(validateImportedSequence(withoutOrder, 2));
  assert.equal(validateImportedSequence({ ...multishuttle, order: "hasard" }, 2), undefined);
  assert.equal(validateImportedSequence({ ...multishuttle, feeders: ["B", "B"] }, 2), undefined);
  assert.equal(validateImportedSequence({ ...multishuttle, feeders: ["A"] }, 2), undefined);
  assert.equal(validateImportedSequence({ ...multishuttle, strikes: [{ id: "f1", from: FOND_G, shot: "service_long" }] }, 2), undefined);
});

test("version plus récente du modèle : séquence rejetée", () => {
  assert.equal(validateImportedSequence({ ...shotSequence, schemaVersion: 2 }, 2), undefined);
  assert.equal(validateImportedSequence({ ...shotSequence, kind: "routine" }, 2), undefined);
  assert.equal(validateImportedSequence({ ...multishuttle, distribution: "panier" }, 2), undefined);
});

// ─── Aller-retour ────────────────────────────────────────────────────────────

test("aller-retour : export puis import restitue l'exercice dans les trois modes", () => {
  const sequences = [shotSequence, fixedPost, multishuttle].map((s) => finalizeExpressDraft(s, 2));
  sequences.forEach((s) => assert.ok(s));
  const originals = sequences.map((sequence, i) => exercise({ id: `local-${i}`, name: `Exercice ${i}`, sequence: sequence! }));

  const file = asJson(buildExerciseFile(originals, META));
  const candidates = candidatesOf(file);
  assert.ok(candidates.every((c) => !c.sequenceRejected));
  const imported = prepareImportedExercises(candidates, [], ["Smash", "Déplacements"], identity);

  imported.forEach((result, i) => {
    const { id: _id, createdAt: _createdAt, photos: _photos, ...expected } = originals[i];
    const { id: _newId, createdAt: _newCreatedAt, ...actual } = result;
    assert.deepEqual(actual, expected, `Exercice ${i}`);
  });
});
