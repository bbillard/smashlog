// Tests du schéma « volant continu + poste fixe » (ticket « Saisie express —
// mode « Poste fixe » », mise à jour du 27/11) : on dessine les retours du
// joueur qui travaille, depuis une petite pastille dans chaque zone d'envoi
// vers le relanceur, sans flèche pour les envois du relanceur.
import assert from "node:assert/strict";
import { test } from "node:test";

import { CourtSpot, FixedPostContinuous } from "@/src/types/index";
import { distance } from "@/src/utils/courtDiagram";
import { convergingCurvatures, fixedPostContinuousScene, spotCenter } from "@/src/utils/diagramScene";

const spot = (depth: CourtSpot["depth"], side: CourtSpot["side"]): CourtSpot => ({ depth, side });
const CORNERS = [spot("fond", "gauche"), spot("fond", "droite"), spot("avant", "gauche"), spot("avant", "droite")];
const targets = (...spots: CourtSpot[]) => spots.map((zone) => ({ zone }));

function continuous(overrides: Partial<FixedPostContinuous> = {}): FixedPostContinuous {
  return {
    schemaVersion: 1,
    kind: "poste_fixe",
    distribution: "volant_continu",
    fixedPosts: [{ player: "B", zone: spot("avant", "gauche"), targets: targets(...CORNERS) }],
    order: "aleatoire",
    ending: "boucle",
    generatedText: "",
    ...overrides,
  };
}

test("une flèche de retour par zone d'envoi, de la petite pastille vers le relanceur", () => {
  // Coups attendus : une seule flèche par zone, même avec plusieurs coups.
  const withShots = continuous();
  withShots.fixedPosts[0].targets[0] = { zone: CORNERS[0], returnShots: ["smash", "degagement"] };
  const scene = fixedPostContinuousScene(withShots, 2);
  const post = spotCenter(spot("avant", "gauche"), 1);
  assert.equal(scene.arrows.length, 4);
  for (const arrow of scene.arrows) {
    assert.equal(arrow.player, "A");
    assert.deepEqual(arrow.to, post);
    assert.equal(arrow.endsAtBadge, true, "la pointe s'arrête avant la pastille du relanceur");
    assert.equal(arrow.startsAtSmallBadge, true);
    assert.equal(arrow.number, undefined);
  }
  // Aucune flèche d'envoi : aucune ne part du relanceur.
  assert.ok(scene.arrows.every((a) => distance(a.from, post) > 1));
});

test("petites pastilles du joueur qui travaille : vides en aléatoire, sans pastille au centre", () => {
  const scene = fixedPostContinuousScene(continuous(), 2);
  const small = scene.badges.filter((b) => b.size === "small");
  assert.equal(small.length, 4);
  assert.ok(small.every((b) => b.player === "A" && b.label === ""));
  // Seule autre pastille : le relanceur, avec sa lettre.
  assert.deepEqual(
    scene.badges.filter((b) => b.size !== "small").map((b) => b.label),
    ["B"],
  );
  CORNERS.forEach((c, i) => assert.deepEqual(small[i].at, spotCenter(c, 0)));
});

test("« Dans l'ordre » : les pastilles portent le numéro d'envoi", () => {
  const sequence = continuous({
    order: "ordre",
    orderedSends: [
      { player: "B", target: spot("avant", "droite") },
      { player: "B", target: spot("fond", "gauche") },
      { player: "B", target: spot("fond", "droite") },
      { player: "B", target: spot("avant", "gauche") },
    ],
  });
  const small = fixedPostContinuousScene(sequence, 2).badges.filter((b) => b.size === "small");
  assert.deepEqual(small.map((b) => b.label), ["1", "2", "3", "4"]);
  assert.deepEqual(small[0].at, spotCenter(spot("avant", "droite"), 0));
});

test("plusieurs postes : chaque retour va vers le relanceur qui a envoyé dans la zone", () => {
  const sequence = continuous({
    fixedPosts: [
      { player: "A", zone: spot("avant", "gauche"), targets: targets(spot("fond", "droite")) },
      { player: "B", zone: spot("avant", "droite"), targets: targets(spot("fond", "gauche"), spot("fond", "droite")) },
    ],
  });
  const scene = fixedPostContinuousScene(sequence, 3);
  assert.equal(scene.arrows.length, 3);
  const toA = scene.arrows.filter((a) => a.key.startsWith("rA"));
  const toB = scene.arrows.filter((a) => a.key.startsWith("rB"));
  assert.ok(toA.every((a) => distance(a.to, spotCenter(spot("avant", "gauche"), 1)) < 1e-9));
  assert.ok(toB.every((a) => distance(a.to, spotCenter(spot("avant", "droite"), 1)) < 1e-9));
  // C travaille : les petites pastilles et les flèches sont à sa couleur.
  assert.ok(scene.arrows.every((a) => a.player === "C"));
  // Même zone (fond droit) envoyée par A et B, en aléatoire : une seule
  // pastille, d'où partent les deux flèches.
  const small = scene.badges.filter((b) => b.size === "small");
  assert.equal(small.length, 2);
  const fondDroit = spotCenter(spot("fond", "droite"), 0);
  const fromFondDroit = scene.arrows.filter((a) => distance(a.from, fondDroit) < 1e-9);
  assert.equal(fromFondDroit.length, 2);
});

test("« Dans l'ordre » : même zone envoyée par deux postes → deux pastilles numérotées, écartées", () => {
  const sequence = continuous({
    fixedPosts: [
      { player: "A", zone: spot("avant", "gauche"), targets: targets(spot("fond", "droite")) },
      { player: "B", zone: spot("avant", "droite"), targets: targets(spot("fond", "droite")) },
    ],
    order: "ordre",
    orderedSends: [
      { player: "B", target: spot("fond", "droite") },
      { player: "A", target: spot("fond", "droite") },
    ],
  });
  const small = fixedPostContinuousScene(sequence, 3).badges.filter((b) => b.size === "small");
  assert.equal(small.length, 2);
  assert.deepEqual(small.map((b) => b.label).sort(), ["1", "2"]);
  assert.ok(distance(small[0].at, small[1].at) > 0.1);
});

test("les flèches qui convergent ont des courbures différentes quand elles sont alignées", () => {
  const post = spotCenter(spot("avant", "centre"), 1);
  const froms = [spot("milieu", "centre"), spot("fond", "centre"), spot("avant", "centre")].map((s) => spotCenter(s, 0));
  const curvatures = convergingCurvatures(froms, post);
  assert.equal(new Set(curvatures).size, 3);
  // Déterministe.
  assert.deepEqual(convergingCurvatures(froms, post), curvatures);
});

test("4 coins : aucune paire de flèches presque superposées n'a la même courbure", () => {
  const scene = fixedPostContinuousScene(
    continuous({ fixedPosts: [{ player: "B", zone: spot("avant", "droite"), targets: targets(...CORNERS, spot("milieu", "droite")) }] }),
    2,
  );
  const angle = (a: (typeof scene.arrows)[number]) => Math.atan2(a.from.y - a.to.y, a.from.x - a.to.x);
  scene.arrows.forEach((a, i) =>
    scene.arrows.slice(i + 1).forEach((b) => {
      if (Math.abs(angle(a) - angle(b)) < 0.2) assert.notEqual(a.curvature, b.curvature, `${a.key} / ${b.key}`);
    }),
  );
});
