// Tests des règles pures du mode « Poste fixe » (src/utils/fixedPost.ts).
import assert from "node:assert/strict";
import { test } from "node:test";

import { SHOTS_BY_ID } from "@/src/data/shots";
import { CourtSpot, FixedPostContinuous, FixedPostTarget, MultishuttleStrike, ShotId } from "@/src/types/index";
import { listLayout, sequenceListItems } from "@/src/utils/diagramLayout";
import { validateImportedSequence } from "@/src/utils/exerciseTransfer";
import { isExpressDraftValid, parseExerciseSequence } from "@/src/utils/expressEntry";
import {
  fixedPostSummary,
  FixedPostContinuousDraft,
  finalizeFixedPostContinuous,
  findInvalidReturnShots,
  generateFixedPostContinuousText,
  isReturnShotAvailable,
  moveStrike,
  parseFixedPostTarget,
  returnShotsErrors,
  setTargetReturnShots,
  toggleFixedPostTarget,
  toggleReturnShot,
} from "@/src/utils/fixedPost";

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

// ─── Coups attendus par zone d'envoi (ticket « Poste fixe (volant continu) —
// coups attendus du joueur qui travaille par zone d'envoi ») ────────────────

const spot = (depth: CourtSpot["depth"], side: CourtSpot["side"]): CourtSpot => ({ depth, side });
const FOND_G = spot("fond", "gauche");
const FOND_D = spot("fond", "droite");
const AVANT_G = spot("avant", "gauche");
const AVANT_D = spot("avant", "droite");
const NON_SERVICE = (Object.keys(SHOTS_BY_ID) as ShotId[]).filter((s) => !SHOTS_BY_ID[s].isService);
const available = (zone: CourtSpot) => (Object.keys(SHOTS_BY_ID) as ShotId[]).filter((s) => isReturnShotAvailable(s, zone)).sort();

/** Poste fixe du ticket : B à l'avant gauche, envois dans les 4 coins. */
function fourCorners(targets: FixedPostTarget[] = [{ zone: FOND_G }, { zone: FOND_D }, { zone: AVANT_G }, { zone: AVANT_D }]): FixedPostContinuous {
  return {
    schemaVersion: 1,
    kind: "poste_fixe",
    distribution: "volant_continu",
    fixedPosts: [{ player: "B", zone: AVANT_G, targets }],
    order: "aleatoire",
    ending: "boucle",
    generatedText: "",
  };
}

test("grisage par profondeur de la zone d'envoi (jamais selon l'arrivée)", () => {
  assert.deepEqual(available(AVANT_D), ["au_choix", "block", "contre_amorti", "drive", "lob", "rush"]);
  assert.deepEqual(available(FOND_G), ["amorti", "au_choix", "degagement", "drive", "slice", "smash"]);
  // Smash et Slice depuis le fond uniquement (choix produit du 29/11).
  assert.deepEqual(available(spot("milieu", "centre")), ["amorti", "au_choix", "block", "drive", "lob"]);
  for (const zone of [AVANT_G, spot("milieu", "droite"), FOND_D]) {
    assert.equal(isReturnShotAvailable("service_court", zone), false);
    assert.equal(isReturnShotAvailable("service_long", zone), false);
    assert.equal(isReturnShotAvailable("au_choix", zone), true);
  }
  assert.ok(NON_SERVICE.length === 10);
});

test("« Au choix » est exclusif, re-toucher un coup le retire, ordre de sélection conservé", () => {
  assert.deepEqual(toggleReturnShot(["smash", "degagement"], "au_choix"), ["au_choix"]);
  assert.deepEqual(toggleReturnShot(["au_choix"], "smash"), ["smash"]);
  assert.deepEqual(toggleReturnShot(["smash"], "degagement"), ["smash", "degagement"]);
  assert.deepEqual(toggleReturnShot(["smash", "degagement"], "smash"), ["degagement"]);
  assert.deepEqual(toggleReturnShot([], "au_choix"), ["au_choix"]);
});

test("texte généré : coups attendus entre parenthèses, pas de parenthèses sans coups", () => {
  const sequence = fourCorners([
    { zone: FOND_G, returnShots: ["smash", "degagement"] },
    { zone: FOND_D, returnShots: ["degagement"] },
    { zone: AVANT_G, returnShots: ["contre_amorti"] },
    { zone: AVANT_D },
  ]);
  assert.equal(
    generateFixedPostContinuousText(sequence, 2),
    "Poste fixe — B à l'avant gauche envoie vers : fond gauche (smash ou dégagement), fond droit (dégagement), avant gauche (contre-amorti), avant droit — envois aléatoires. A travaille et renvoie toujours vers B. ↻",
  );
  assert.equal(
    generateFixedPostContinuousText(fourCorners(), 2),
    "Poste fixe — B à l'avant gauche envoie vers : fond gauche, fond droit, avant gauche, avant droit — envois aléatoires. A travaille et renvoie toujours vers B. ↻",
  );
});

test("texte généré : trois coups, « Au choix » seul, dans l'ordre et plusieurs postes", () => {
  const three = fourCorners([{ zone: FOND_G, returnShots: ["smash", "degagement", "amorti"] }, { zone: FOND_D, returnShots: ["au_choix"] }]);
  assert.match(generateFixedPostContinuousText(three, 2), /fond gauche \(smash, dégagement ou amorti\), fond droit — envois/);

  const ordered: FixedPostContinuous = {
    ...fourCorners([{ zone: FOND_G, returnShots: ["smash"] }, { zone: AVANT_D }]),
    order: "ordre",
    orderedSends: [
      { player: "B", target: AVANT_D },
      { player: "B", target: FOND_G },
    ],
  };
  assert.equal(
    generateFixedPostContinuousText(ordered, 2),
    "Poste fixe — B à l'avant gauche envoie dans l'ordre : 1. avant droit, 2. fond gauche (smash). A travaille et renvoie toujours vers B. ↻",
  );

  const twoPosts: FixedPostContinuous = {
    ...fourCorners(),
    fixedPosts: [
      { player: "B", zone: AVANT_D, targets: [{ zone: FOND_G }] },
      { player: "A", zone: AVANT_G, targets: [{ zone: FOND_D, returnShots: ["smash"] }, { zone: spot("milieu", "droite") }] },
    ],
  };
  assert.equal(
    generateFixedPostContinuousText(twoPosts, 3),
    "Postes fixes — A à l'avant gauche : fond droit (smash), milieu droit ; B à l'avant droit : fond gauche — envois aléatoires. C travaille et renvoie vers le relanceur qui a envoyé le volant. ↻",
  );
});

test("ancien format `targets: zone[]` converti à la relecture en [{ zone }]", () => {
  const legacy = {
    schemaVersion: 1,
    kind: "poste_fixe",
    distribution: "volant_continu",
    fixedPosts: [{ player: "B", zone: AVANT_G, targets: [FOND_D, FOND_G] }],
    order: "aleatoire",
    ending: "boucle",
    generatedText: "",
  };
  const parsed = parseExerciseSequence(legacy);
  assert.ok(parsed && parsed.kind === "poste_fixe" && parsed.distribution === "volant_continu");
  assert.deepEqual(parsed.fixedPosts[0].targets, [{ zone: FOND_G }, { zone: FOND_D }]);
  // Un fichier importé à l'ancien format reste accepté (relecture commune).
  assert.ok(validateImportedSequence(legacy, 2));
});

test("relecture du nouveau format : coups connus gardés, inconnus et doublons ignorés", () => {
  assert.deepEqual(parseFixedPostTarget({ zone: FOND_G, returnShots: ["smash", "degagement"] }), {
    zone: FOND_G,
    returnShots: ["smash", "degagement"],
  });
  assert.deepEqual(parseFixedPostTarget({ zone: FOND_G, returnShots: ["smash", "tweener", 3, "smash"] }), {
    zone: FOND_G,
    returnShots: ["smash"],
  });
  assert.deepEqual(parseFixedPostTarget({ zone: FOND_G, returnShots: [] }), { zone: FOND_G });
  // Coup connu mais impossible depuis la zone : gardé, pour être signalé.
  assert.deepEqual(parseFixedPostTarget({ zone: AVANT_G, returnShots: ["smash"] }), { zone: AVANT_G, returnShots: ["smash"] });
  assert.equal(parseFixedPostTarget({ zone: { depth: "loin", side: "gauche" } }), undefined);
});

test("validation des coups attendus (modale et import)", () => {
  const withShots = (returnShots: ShotId[]) => fourCorners([{ zone: FOND_G, returnShots }, { zone: AVANT_D }]);
  assert.equal(isExpressDraftValid(withShots(["smash", "degagement"]), 2), true);
  assert.equal(isExpressDraftValid(withShots(["au_choix"]), 2), true);
  assert.equal(isExpressDraftValid(withShots([]), 2), true);

  const invalid: [ShotId[], string][] = [
    [["service_long"], "service"],
    [["contre_amorti"], "unreachable_depth"],
    [["au_choix", "smash"], "au_choix_combined"],
    [["smash", "smash"], "duplicate"],
  ];
  for (const [shots, code] of invalid) {
    const sequence = withShots(shots);
    assert.equal(isExpressDraftValid(sequence, 2), false, code);
    assert.ok(findInvalidReturnShots(sequence).some((e) => e.code === code && e.player === "B"), code);
    // Un doublon dans un fichier est simplement dédoublonné à la relecture.
    if (code !== "duplicate") assert.equal(validateImportedSequence(sequence, 2), undefined, code);
  }
  assert.deepEqual(returnShotsErrors(["tweener"], FOND_G), ["unknown_shot"]);
});

test("une zone retirée perd ses coups attendus ; « Au choix » normalisé à la validation", () => {
  let draft: FixedPostContinuousDraft = fourCorners();
  draft = setTargetReturnShots(draft, 0, FOND_G, ["smash", "degagement"]);
  assert.deepEqual(draft.fixedPosts[0].targets[0], { zone: FOND_G, returnShots: ["smash", "degagement"] });
  draft = toggleFixedPostTarget(draft, 0, FOND_G);
  draft = toggleFixedPostTarget(draft, 0, FOND_G);
  assert.deepEqual(draft.fixedPosts[0].targets[0], { zone: FOND_G });

  draft = setTargetReturnShots(draft, 0, FOND_D, ["au_choix"]);
  const finalized = finalizeFixedPostContinuous(draft, 2);
  assert.ok(finalized);
  assert.ok(finalized.fixedPosts[0].targets.every((t) => t.returnShots === undefined));
});

test("liste sous le schéma : coups attendus après la zone, une colonne s'il y en a", () => {
  const sequence = fourCorners([{ zone: FOND_G, returnShots: ["smash", "degagement"] }, { zone: AVANT_D }]);
  const items = sequenceListItems(sequence);
  assert.deepEqual(
    items.map((i) => (i.kind === "send" ? [i.label, i.detail] : [])),
    [["Fond gauche", "smash, dégagement"], ["Avant droit", undefined]],
  );
  assert.equal(listLayout(sequence), "single");
  assert.equal(listLayout(fourCorners()), "grid");
});

test("badge résumé : les zones communes à plusieurs relanceurs ne comptent qu'une fois", () => {
  const sequence = {
    schemaVersion: 1 as const,
    kind: "poste_fixe" as const,
    distribution: "volant_continu" as const,
    fixedPosts: [
      { player: "A" as const, zone: spot("avant", "gauche"), targets: [{ zone: FOND_G }, { zone: FOND_D }, { zone: spot("milieu", "centre") }] },
      { player: "B" as const, zone: spot("avant", "droite"), targets: [{ zone: FOND_G }, { zone: FOND_D }, { zone: spot("milieu", "centre") }] },
    ],
    order: "aleatoire" as const,
    ending: "boucle" as const,
    generatedText: "",
  };
  assert.equal(fixedPostSummary(sequence), "Poste fixe · 2 relanceurs · 3 zones");
});
