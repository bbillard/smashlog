import {
  CourtSpot,
  CourtZone,
  ExerciseSequence,
  FixedPostContinuous,
  FixedPostMultishuttle,
  SequencePlayer,
} from "@/src/types/index";
import {
  CENTER_X,
  COURT,
  DiagramOptions,
  DiagramPoint,
  DiagramScene,
  LANE_X,
  SceneArrow,
  SceneBadge,
  SceneLabel,
  SceneZone,
  ZONE_DEPTH,
  diagramLegend,
  distance,
  pathCurvatures,
  pointAt,
  shotArrivalDepth,
  shotSequenceScene,
  spreadPoints,
} from "@/src/utils/courtDiagram";
import { Lane, arrivalLane, sideToLane } from "@/src/utils/exerciseSequence";
import { continuousSends, continuousWorkers, isMultishuttleOrdered, sendNumber, spotKey } from "@/src/utils/fixedPost";

/**
 * Calcul pur des schémas du mode « Poste fixe » (ticket v1.4.1 « Saisie
 * express — mode « Poste fixe » ») et point d'entrée commun à tous les modes
 * (computeDiagramScene). Réutilise le moteur du schéma de séquence
 * (src/utils/courtDiagram.ts) : terrain, repère en mètres portrait,
 * anti-superposition des pastilles, courbures.
 *
 * Repère : le relanceur / distributeur occupe le camp du HAUT (half 1), le
 * joueur qui travaille le camp du BAS (half 0). Les zones sont exprimées du
 * point de vue du joueur qui occupe le demi-terrain (sideToLane fait la
 * conversion en couloir absolu).
 */

// ─── Zones en mètres ─────────────────────────────────────────────────────────

/**
 * Limites de profondeur des zones (distance au filet) : Avant jusqu'à la
 * ligne de service court, Milieu jusqu'à 4,20 m, Fond jusqu'à la ligne de
 * fond. Les couloirs sont les trois tiers de la largeur du terrain.
 */
const DEPTH_BOUNDS: Record<CourtZone, [number, number]> = {
  avant: [0, COURT.shortServiceFromNet],
  milieu: [COURT.shortServiceFromNet, 4.2],
  fond: [4.2, COURT.halfLength],
};
const LANE_WIDTH = COURT.width / 3;
const LANE_BOUNDS: Record<Lane, [number, number]> = {
  left: [0, LANE_WIDTH],
  center: [LANE_WIDTH, LANE_WIDTH * 2],
  right: [LANE_WIDTH * 2, COURT.width],
};
/** Retrait de chaque zone surlignée, pour que deux zones voisines restent distinctes. */
const ZONE_INSET = 0.07;
/** Profondeur des pastilles des distributeurs « au centre du demi-terrain ». */
const FEEDER_DEPTH = 2.9;
/** Écart horizontal entre plusieurs pastilles posées côte à côte. */
const SIDE_BY_SIDE_GAP = 0.95;
/** En deçà de cet écart d'angle (rad), deux flèches vers un même relanceur sont jugées superposées. */
const SIMILAR_ANGLE = 0.2;
/** Écart de courbure entre deux flèches presque alignées (une de chaque côté). */
const STRAIGHT_SPLIT = 1;
/** Rayon des petites pastilles du joueur qui travaille, relatif aux pastilles normales. */
export const SMALL_BADGE_RATIO = 0.8;
const DEFAULT_MIN_DISTANCE = 0.6;

export function spotLane(spot: CourtSpot, half: 0 | 1): Lane {
  return sideToLane(spot.side, half);
}

/** Rectangle (mètres, portrait) d'une zone d'un demi-terrain, légèrement rentré. */
export function spotRect(spot: CourtSpot, half: 0 | 1): { x: number; y: number; width: number; height: number } {
  const [d1, d2] = DEPTH_BOUNDS[spot.depth];
  const [x1, x2] = LANE_BOUNDS[spotLane(spot, half)];
  const yNear = pointAt(half, d1, 0).y;
  const yFar = pointAt(half, d2, 0).y;
  const top = Math.min(yNear, yFar);
  return {
    x: x1 + ZONE_INSET,
    y: top + ZONE_INSET,
    width: x2 - x1 - ZONE_INSET * 2,
    height: Math.abs(yFar - yNear) - ZONE_INSET * 2,
  };
}

/** Centre d'une zone d'un demi-terrain. */
export function spotCenter(spot: CourtSpot, half: 0 | 1): DiagramPoint {
  const [d1, d2] = DEPTH_BOUNDS[spot.depth];
  const [x1, x2] = LANE_BOUNDS[spotLane(spot, half)];
  return pointAt(half, (d1 + d2) / 2, (x1 + x2) / 2);
}

/** Pastilles côte à côte, centrées sur l'axe du terrain. */
function sideBySide(count: number, half: 0 | 1, depth: number): DiagramPoint[] {
  return Array.from({ length: count }, (_, i) =>
    pointAt(half, depth, CENTER_X + (i - (count - 1) / 2) * SIDE_BY_SIDE_GAP),
  );
}

/**
 * Courbures des flèches de retour qui convergent toutes vers le même point
 * `to` (pastille d'un relanceur). Chaque flèche est bombée vers l'extérieur
 * (du côté d'où elle arrive), droite si elle arrive dans l'axe du relanceur.
 * Des départs presque alignés vus du relanceur (ex. milieu droit et fond
 * droit juste en face) donneraient des flèches superposées : dans un tel
 * groupe, la plus proche garde la courbure de base, les suivantes sont
 * courbées alternativement d'un côté puis de l'autre, de plus en plus
 * marqué. Résultat déterministe (même entrée → même rendu).
 */
export function convergingCurvatures(froms: readonly DiagramPoint[], to: DiagramPoint): number[] {
  const angle = (p: DiagramPoint) => Math.atan2(p.y - to.y, p.x - to.x);
  const base = (p: DiagramPoint) => {
    const dx = to.x - p.x;
    const dy = to.y - p.y;
    if (Math.abs(dx) < 0.3) return 0;
    // Flèche dans le sens retour (zone → relanceur) : même bombé que l'éventail.
    return Math.sign(dx) * Math.sign(dy || 1) * 0.7;
  };
  const order = froms.map((_, i) => i).sort((a, b) => angle(froms[a]) - angle(froms[b]) || a - b);
  // Groupes de départs consécutifs (par angle) presque alignés.
  const groups: number[][] = [];
  order.forEach((i) => {
    const last = groups[groups.length - 1];
    if (last && Math.abs(angle(froms[i]) - angle(froms[last[last.length - 1]])) < SIMILAR_ANGLE) last.push(i);
    else groups.push([i]);
  });
  const curvatures = froms.map(() => 0);
  groups.forEach((group) => {
    const byDistance = [...group].sort((a, b) => distance(froms[a], to) - distance(froms[b], to) || a - b);
    const groupBase = base(froms[byDistance[0]]);
    byDistance.forEach((i, rank) => {
      // rang 0 : base ; 1 : base − 1 ; 2 : base + 1 ; 3 : base − 2…
      const step = Math.ceil(rank / 2) * STRAIGHT_SPLIT;
      curvatures[i] = rank === 0 ? groupBase : groupBase + (rank % 2 === 1 ? -step : step);
    });
  });
  return curvatures;
}

// ─── Volant continu + poste fixe (écran P1) ──────────────────────────────────

/**
 * On dessine les coups de celui dont le placement varie : le joueur qui
 * travaille.
 * - Zone fixe de chaque relanceur surlignée à sa couleur (contour pointillé)
 *   avec sa pastille ; zones d'envoi surlignées plus légèrement.
 * - Dans chaque zone d'envoi, une petite pastille du joueur qui travaille
 *   (vide en aléatoire, numéro d'envoi en « Dans l'ordre ») et une flèche de
 *   retour de cette pastille vers le relanceur qui a envoyé dans la zone ; la
 *   pointe s'arrête avant la pastille du relanceur.
 * - Pas de flèche pour les envois du relanceur : ils sont implicites (il
 *   envoie dans chaque zone surlignée).
 * - Plusieurs relanceurs qui envoient dans la même zone : en aléatoire, UNE
 *   pastille dans la zone, d'où partent les flèches vers chaque relanceur
 *   (retour de test du 29/11) ; en « Dans l'ordre », une pastille par envoi
 *   (chacune porte son numéro), écartées.
 * Plusieurs joueurs qui travaillent : les pastilles prennent la couleur du
 * premier (ordre A–D) ; la légende du bas les liste tous.
 */
export function fixedPostContinuousScene(
  sequence: FixedPostContinuous,
  playersCount: number,
  options: DiagramOptions = {},
): DiagramScene {
  const minDistance = options.minDistance ?? DEFAULT_MIN_DISTANCE;
  const zones: SceneZone[] = [];
  const badges: SceneBadge[] = [];

  sequence.fixedPosts.forEach((post) => {
    post.targets.forEach((target) => {
      zones.push({ key: `t${post.player}-${spotKey(target.zone)}`, player: post.player, emphasis: "target", ...spotRect(target.zone, 0) });
    });
  });
  sequence.fixedPosts.forEach((post) => {
    zones.push({ key: `p${post.player}`, player: post.player, emphasis: "post", ...spotRect(post.zone, 1) });
  });

  const postCenter = new Map(sequence.fixedPosts.map((p) => [p.player, spotCenter(p.zone, 1)]));
  const sends = continuousSends(sequence).filter((s) => postCenter.has(s.player));
  const worker = continuousWorkers(sequence.fixedPosts, playersCount)[0] ?? "A";
  // Point de départ de chaque retour. En aléatoire, une pastille par zone
  // (partagée par les relanceurs qui y envoient) ; en « Dans l'ordre », une
  // par envoi, car chacune porte son numéro. Pastilles qui se chevauchent
  // (même zone en « Dans l'ordre ») : écartées.
  const ordered = sequence.order === "ordre";
  const startKeys = sends.map((s) => (ordered ? `${s.player}-${spotKey(s.target)}` : spotKey(s.target)));
  const uniqueKeys = [...new Set(startKeys)];
  const uniqueSends = uniqueKeys.map((k) => sends[startKeys.indexOf(k)]);
  const uniqueFrom = spreadPoints(
    uniqueSends.map((s) => spotCenter(s.target, 0)),
    minDistance * SMALL_BADGE_RATIO,
  );
  const from = startKeys.map((k) => uniqueFrom[uniqueKeys.indexOf(k)]);

  const curvatures = sends.map(() => 0);
  postCenter.forEach((to, player) => {
    const indexes = sends.map((s, i) => (s.player === player ? i : -1)).filter((i) => i !== -1);
    convergingCurvatures(indexes.map((i) => from[i]), to).forEach((c, k) => {
      curvatures[indexes[k]] = c;
    });
  });

  const arrows: SceneArrow[] = sends.map((send, i) => ({
    key: `r${send.player}-${spotKey(send.target)}`,
    player: worker,
    from: from[i],
    to: postCenter.get(send.player) as DiagramPoint,
    curvature: curvatures[i],
    approximate: false,
    endsAtBadge: true,
    startsAtSmallBadge: true,
  }));

  uniqueSends.forEach((send, i) => {
    const number = ordered ? sendNumber(sequence, send.player, send.target) : undefined;
    badges.push({
      key: `bw${uniqueKeys[i]}`,
      player: worker,
      at: uniqueFrom[i],
      label: number !== undefined ? String(number) : "",
      size: "small",
    });
  });
  sequence.fixedPosts.forEach((post) => {
    badges.push({ key: `bp${post.player}`, player: post.player, at: spotCenter(post.zone, 1), label: post.player });
  });
  return { zones, arrows, badges, labels: [] };
}

// ─── Multivolant (écran M3) ──────────────────────────────────────────────────

/**
 * Frappes du joueur qui travaille, numérotées, au centre de leur zone
 * « Depuis » (écartées si plusieurs frappes partent de la même zone) ;
 * flèche vers le point d'arrivée (profondeur du référentiel, côté selon la
 * direction, Droit sans direction). Distributeurs au centre du demi-terrain
 * opposé, côte à côte, avec la mention « distribue » ; aucune flèche de
 * distribution ni ligne de déplacement.
 */
export function multishuttleScene(sequence: FixedPostMultishuttle, options: DiagramOptions = {}): DiagramScene {
  const minDistance = options.minDistance ?? DEFAULT_MIN_DISTANCE;
  const rawFrom = sequence.strikes.map((s) => spotCenter(s.from, 0));
  const rawTo = sequence.strikes.map((s) =>
    s.shot === "au_choix"
      ? pointAt(1, ZONE_DEPTH.milieu, CENTER_X)
      : pointAt(1, shotArrivalDepth(s.shot), LANE_X[arrivalLane(spotLane(s.from, 0), 0, s.direction)]),
  );
  const from = spreadPoints(rawFrom, minDistance);
  const curvatures = pathCurvatures(rawFrom, rawTo);

  const arrows: SceneArrow[] = sequence.strikes.map((strike, i) => ({
    key: `a${strike.id}`,
    player: sequence.worker,
    from: from[i],
    to: rawTo[i],
    curvature: curvatures[i],
    approximate: strike.shot === "au_choix",
    endsAtBadge: false,
  }));
  // Ordre aléatoire : pastilles sans numéro (le distributeur choisit l'ordre).
  const ordered = isMultishuttleOrdered(sequence);
  const badges: SceneBadge[] = sequence.strikes.map((strike, i) => ({
    key: `b${strike.id}`,
    player: sequence.worker,
    at: from[i],
    label: ordered ? String(i + 1) : "",
  }));
  sideBySide(sequence.feeders.length, 1, FEEDER_DEPTH).forEach((at, i) => {
    const feeder = sequence.feeders[i];
    badges.push({ key: `bf${feeder}`, player: feeder, at, label: feeder });
  });
  // Une seule mention sous le groupe de distributeurs (pas de chevauchement).
  const labels: SceneLabel[] =
    sequence.feeders.length > 0
      ? [
          {
            key: "feeders",
            at: pointAt(1, FEEDER_DEPTH, CENTER_X),
            text: sequence.feeders.length > 1 ? "distribuent" : "distribue",
          },
        ]
      : [];
  return { zones: [], arrows, badges, labels };
}

// ─── Point d'entrée commun ───────────────────────────────────────────────────

/** Scène du schéma, quel que soit le mode de la saisie express. */
export function computeDiagramScene(
  sequence: ExerciseSequence,
  playersCount: number,
  options: DiagramOptions = {},
): DiagramScene {
  if (sequence.kind === "sequence") return shotSequenceScene(sequence, options);
  if (sequence.distribution === "multivolant") return multishuttleScene(sequence, options);
  return fixedPostContinuousScene(sequence, playersCount, options);
}

export interface SchemaLegend {
  top: SequencePlayer[];
  bottom: SequencePlayer[];
  /** Rôle affiché après le nom (« Joueur B · poste fixe »), absent en mode séquence. */
  topRole?: string;
  bottomRole?: string;
}

/**
 * Légende des camps : en mode séquence, joueurs des coups impairs (haut) et
 * pairs (bas) ; en poste fixe, « poste fixe » ou « distribue » en haut,
 * « travaille » en bas.
 */
export function schemaLegend(sequence: ExerciseSequence, playersCount: number): SchemaLegend {
  if (sequence.kind === "sequence") return diagramLegend(sequence);
  if (sequence.distribution === "multivolant") {
    return { top: sequence.feeders, bottom: [sequence.worker], topRole: "distribue", bottomRole: "travaille" };
  }
  return {
    top: sequence.fixedPosts.map((p) => p.player).sort(),
    bottom: continuousWorkers(sequence.fixedPosts, playersCount),
    topRole: "poste fixe",
    bottomRole: "travaille",
  };
}
