import { SHOTS_BY_ID } from "@/src/data/shots";
import { CourtSide, CourtZone, Exercise, ExerciseSequence, SequencePlayer, ShotDirection, ShotId } from "@/src/types/index";
import { slugify } from "@/src/utils/diagramLayout";
import { normalizeSearchText } from "@/src/utils/exerciseLibrary";
import { finalizeExpressDraft, parseExerciseSequence } from "@/src/utils/expressEntry";
import { MAX_SHUTTLES_PER_ROUND, MIN_SHUTTLES_PER_ROUND } from "@/src/utils/fixedPost";

/**
 * Règles pures de l'import/export d'exercices (ticket v1.4.1 « Import/export
 * d'exercices ») : format du fichier, sérialisation, validation stricte d'un
 * fichier reçu (dont la donnée de Saisie express) et préparation des
 * exercices à créer. Aucune dépendance UI ni Expo : l'écriture du fichier, le
 * sélecteur et la persistance sont dans src/services/exerciseTransfer.ts.
 *
 * Différence avec la relecture du stockage (parseExerciseSequence) : celle-ci
 * est tolérante (une donnée locale incohérente est gardée et signalée dans la
 * saisie). Un fichier reçu, lui, est validé strictement : la moindre
 * incohérence fait importer l'exercice SANS séquence, et l'utilisateur en
 * est informé.
 */

/** Type de fichier : distingue un fichier d'exercices d'un backup complet des Réglages. */
export const EXERCISE_FILE_TYPE = "exercises";
/** Version du format de fichier supportée par cette version de l'app. */
export const EXERCISE_FORMAT_VERSION = 1;
/** Source renseignée quand l'exercice importé n'en a pas. */
export const IMPORTED_SOURCE = "Importé";

export interface ExerciseFileMeta {
  appId: string;
  type: typeof EXERCISE_FILE_TYPE;
  formatVersion: number;
  appVersion: string;
  exportedAt: string;
}

/**
 * Exercice tel qu'il circule dans un fichier. Pas d'id, userId ni createdAt
 * (propres à l'appareil / au compte), pas de photos (URI locales non
 * portables).
 */
export type ExportedExercise = Omit<Exercise, "id" | "createdAt" | "photos">;

export interface ExerciseFile {
  meta: ExerciseFileMeta;
  /** Tableau : un fichier pourra contenir plusieurs exercices (futurs packs coach). */
  exercises: ExportedExercise[];
}

// ─── Export ──────────────────────────────────────────────────────────────────

/** Modèle local → objet exporté (liste blanche des champs). */
export function serializeExercise(exercise: Exercise): ExportedExercise {
  return {
    name: exercise.name,
    description: exercise.description,
    labels: [...exercise.labels],
    playersCount: exercise.playersCount,
    ...(exercise.durationMinutes !== undefined && { durationMinutes: exercise.durationMinutes }),
    ...(exercise.level !== undefined && { level: exercise.level }),
    ...(exercise.orientation !== undefined && { orientation: exercise.orientation }),
    ...(exercise.attentionPoints !== undefined && { attentionPoints: exercise.attentionPoints }),
    ...(exercise.variantEasier !== undefined && { variantEasier: exercise.variantEasier }),
    ...(exercise.variantHarder !== undefined && { variantHarder: exercise.variantHarder }),
    ...(exercise.source !== undefined && { source: exercise.source }),
    ...(exercise.sequence !== undefined && { sequence: exercise.sequence }),
  };
}

export function buildExerciseFile(
  exercises: readonly Exercise[],
  meta: { appId: string; appVersion: string; exportedAt: string },
): ExerciseFile {
  return {
    meta: {
      appId: meta.appId,
      type: EXERCISE_FILE_TYPE,
      formatVersion: EXERCISE_FORMAT_VERSION,
      appVersion: meta.appVersion,
      exportedAt: meta.exportedAt,
    },
    exercises: exercises.map(serializeExercise),
  };
}

/** Nom du fichier : smashlog-exercice-[nom-en-slug].json (même slug que le PNG du schéma). */
export function exerciseFileName(exerciseName: string): string {
  return `smashlog-exercice-${slugify(exerciseName)}.json`;
}

// ─── Validation du fichier ───────────────────────────────────────────────────

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

const LEVELS: readonly NonNullable<Exercise["level"]>[] = ["debutant", "intermediaire", "avance"];
const ORIENTATIONS: readonly NonNullable<Exercise["orientation"]>[] = ["simple", "double", "mixte"];
const PLAYERS_COUNTS: readonly Exercise["playersCount"][] = [1, 2, 3, 4];
const DIRECTIONS: readonly ShotDirection[] = ["droit", "croise", "centre", "gauche", "droite"];
const SIDES: readonly CourtSide[] = ["gauche", "centre", "droite"];
const DEPTHS: readonly CourtZone[] = ["avant", "milieu", "fond"];
const PLAYERS: readonly SequencePlayer[] = ["A", "B", "C", "D"];
const ENDINGS = ["boucle", "finir_point"];
const ORDERS = ["ordre", "aleatoire"];

/**
 * Identifiant présent dans le référentiel des coups. Clé PROPRE de
 * SHOTS_BY_ID : construit avec Object.fromEntries, il hérite des clés du
 * prototype, et `"constructor" in SHOTS_BY_ID` est vrai. Sans ce contrôle,
 * un fichier contenant `shot: "constructor"` passerait la relecture puis
 * ferait planter la validation (SHOTS_BY_ID["constructor"].startZones),
 * refusant tout le fichier au lieu d'importer l'exercice sans séquence.
 * Corrigé ici côté import uniquement : les relectures du stockage ne sont
 * pas modifiées.
 */
function isKnownShotId(value: unknown): value is ShotId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(SHOTS_BY_ID, value);
}

function isPlayer(value: unknown): boolean {
  return PLAYERS.includes(value as SequencePlayer);
}

function isSpot(value: unknown): boolean {
  return isRecord(value) && DEPTHS.includes(value.depth as CourtZone) && SIDES.includes(value.side as CourtSide);
}

function optionalIn(value: unknown, allowed: readonly unknown[]): boolean {
  return value === undefined || allowed.includes(value);
}

/** Ids textuels et uniques : un doublon fausserait les erreurs par coup et les clés de liste. */
function hasUniqueIds(items: readonly unknown[]): boolean {
  const ids = items.map((item) => (isRecord(item) ? item.id : undefined));
  return ids.every((id) => typeof id === "string") && new Set(ids).size === ids.length;
}

/**
 * Zone d'envoi d'un poste fixe, sous l'une des deux formes admises :
 * - ancien format (avant les coups attendus) : spot nu `{ depth, side }`,
 *   converti en `{ zone }` par la relecture (parseFixedPostTarget) ;
 * - nouveau format : `{ zone, returnShots? }`. Le ticket demande des coups
 *   connus du référentiel : un id inconnu, ou `returnShots` qui n'est pas un
 *   tableau, rend la séquence invalide (la relecture tolérante les
 *   retirerait en silence, transformant le poste en « Au choix »). Les
 *   doublons restent tolérés : ils sont dédoublonnés à la relecture.
 */
function isTargetShape(value: unknown): boolean {
  if (isSpot(value)) return true;
  if (!isRecord(value) || !isSpot(value.zone)) return false;
  if (value.returnShots === undefined) return true;
  return Array.isArray(value.returnShots) && value.returnShots.every(isKnownShotId);
}

/**
 * Contrôles stricts sur la forme brute, que la relecture tolérante
 * (parseExerciseSequence) corrigerait en silence : valeur de direction, de
 * côté ou de zone inconnue (ignorée), fin ou ordre inconnus (valeur par
 * défaut), volants par passage hors bornes (bornés), coup inconnu ou hérité
 * du prototype, coup attendu inconnu (retiré), ids en double.
 *
 * Les règles de cohérence (enchaînement, alternance des camps, postes,
 * frappes…) ne sont PAS ici : elles viennent de isExpressDraftValid, pour
 * rester identiques à la modale.
 *
 * Consignes (`cues`) non contrôlées ici, volontairement : un id inconnu
 * (version plus récente) est ignoré sans invalider la séquence (ticket
 * Consignes), et une valeur mal formée (pas un tableau) est traitée de même,
 * la clé étant retirée par parseCues. La ligne « Consignes : … » reste dans
 * la description, reprise telle quelle.
 */
function hasStrictRawShape(raw: Record<string, unknown>): boolean {
  const stepOk = (item: unknown) =>
    isRecord(item) &&
    typeof item.id === "string" &&
    isPlayer(item.player) &&
    isKnownShotId(item.shot) &&
    optionalIn(item.direction, DIRECTIONS) &&
    optionalIn(item.fromSide, SIDES);
  const strikeOk = (item: unknown) =>
    isRecord(item) &&
    typeof item.id === "string" &&
    isSpot(item.from) &&
    isKnownShotId(item.shot) &&
    optionalIn(item.direction, DIRECTIONS);
  const postOk = (item: unknown) =>
    isRecord(item) &&
    isPlayer(item.player) &&
    isSpot(item.zone) &&
    Array.isArray(item.targets) &&
    item.targets.length > 0 &&
    item.targets.every(isTargetShape);
  const sendOk = (item: unknown) => isRecord(item) && isPlayer(item.player) && isSpot(item.target);

  if (raw.kind === "sequence") {
    return (
      raw.distribution === "volant_continu" &&
      ENDINGS.includes(raw.ending as string) &&
      Array.isArray(raw.steps) &&
      raw.steps.length > 0 &&
      raw.steps.every(stepOk) &&
      hasUniqueIds(raw.steps)
    );
  }
  if (raw.kind === "poste_fixe" && raw.distribution === "volant_continu") {
    return (
      ENDINGS.includes(raw.ending as string) &&
      ORDERS.includes(raw.order as string) &&
      Array.isArray(raw.fixedPosts) &&
      raw.fixedPosts.length > 0 &&
      raw.fixedPosts.every(postOk) &&
      (raw.order !== "ordre" || (Array.isArray(raw.orderedSends) && raw.orderedSends.every(sendOk)))
    );
  }
  if (raw.kind === "poste_fixe" && raw.distribution === "multivolant") {
    const shuttles = raw.shuttlesPerRound;
    return (
      typeof shuttles === "number" &&
      Number.isInteger(shuttles) &&
      shuttles >= MIN_SHUTTLES_PER_ROUND &&
      shuttles <= MAX_SHUTTLES_PER_ROUND &&
      // Clé ajoutée le 23/11 : absente = « ordre » (fichiers antérieurs).
      optionalIn(raw.order, ORDERS) &&
      isPlayer(raw.worker) &&
      // Distributeurs sans doublon : la modale ne peut pas en produire.
      Array.isArray(raw.feeders) &&
      raw.feeders.length > 0 &&
      raw.feeders.every(isPlayer) &&
      new Set(raw.feeders).size === raw.feeders.length &&
      Array.isArray(raw.strikes) &&
      raw.strikes.length > 0 &&
      raw.strikes.every(strikeOk) &&
      hasUniqueIds(raw.strikes)
    );
  }
  return false;
}

/**
 * Donnée de Saisie express d'un fichier reçu, validée strictement : forme
 * brute (hasStrictRawShape), relecture commune (parseExerciseSequence, qui
 * convertit l'ancien format `targets: zone[]`), puis finalizeExpressDraft,
 * qui applique isExpressDraftValid — mêmes règles que la modale. Pour une
 * séquence de coups, celle-ci délègue à validateSequence
 * (src/utils/exerciseSequence.ts, seule source de vérité) : enchaînement des
 * zones, services en coup n°1, `fromSide` obligatoire, alternance des camps,
 * directions cohérentes, joueurs présents pour `playersCount`. Pour le poste
 * fixe : postes, envois, coups attendus (findInvalidReturnShots),
 * distributeurs, frappes.
 *
 * finalizeExpressDraft renvoie aussi la forme canonique, identique à celle
 * qu'aurait produite la modale : ancien format de zones d'envoi réécrit en
 * `{ zone }`, « Au choix » normalisé, postes triés, consignes rangées.
 *
 * Undefined si invalide, ou si `schemaVersion` / `kind` / `distribution`
 * viennent d'une version plus récente de l'app.
 */
export function validateImportedSequence(raw: unknown, playersCount: number): ExerciseSequence | undefined {
  if (!isRecord(raw) || !hasStrictRawShape(raw)) return undefined;
  const sequence = parseExerciseSequence(raw);
  if (!sequence) return undefined;
  return finalizeExpressDraft(sequence, playersCount) ?? undefined;
}

/** Exercice trouvé dans le fichier, prêt à être confirmé puis créé. */
export interface ImportCandidate {
  exercise: ExportedExercise;
  /** Le fichier contenait une séquence, refusée à la validation. */
  sequenceRejected: boolean;
}

export type ExerciseFileError =
  /** Pas un fichier Smashlog (JSON quelconque, autre app). */
  | "not_smashlog"
  /** Backup complet des Réglages : à importer depuis les Réglages. */
  | "backup_file"
  /** Format plus récent que celui supporté : mettre à jour l'app. */
  | "newer_format"
  /** Fichier Smashlog valide mais sans aucun exercice exploitable. */
  | "empty";

export type ExerciseFileParseResult =
  | { status: "ok"; candidates: ImportCandidate[]; skippedCount: number }
  | { status: "error"; error: ExerciseFileError };

function parseExportedExercise(raw: unknown): ImportCandidate | null {
  if (!isRecord(raw)) return null;
  const name = optionalString(raw.name)?.trim();
  if (!name) return null;

  const playersCount = PLAYERS_COUNTS.includes(raw.playersCount as Exercise["playersCount"])
    ? (raw.playersCount as Exercise["playersCount"])
    : 2;
  const labels = Array.isArray(raw.labels)
    ? Array.from(new Set(raw.labels.filter((l): l is string => typeof l === "string" && l.trim().length > 0).map((l) => l.trim())))
    : [];
  const duration = raw.durationMinutes;
  const hasSequence = raw.sequence !== undefined && raw.sequence !== null;
  const sequence = hasSequence ? validateImportedSequence(raw.sequence, playersCount) : undefined;

  const text = (key: string) => {
    const value = optionalString(raw[key]);
    return value !== undefined ? { [key]: value } : {};
  };

  const exercise: ExportedExercise = {
    name,
    description: optionalString(raw.description) ?? "",
    labels,
    playersCount,
    ...(typeof duration === "number" && Number.isFinite(duration) && duration > 0
      ? { durationMinutes: Math.round(duration) }
      : {}),
    ...(LEVELS.includes(raw.level as NonNullable<Exercise["level"]>) ? { level: raw.level as Exercise["level"] } : {}),
    ...(ORIENTATIONS.includes(raw.orientation as NonNullable<Exercise["orientation"]>)
      ? { orientation: raw.orientation as Exercise["orientation"] }
      : {}),
    ...text("attentionPoints"),
    ...text("variantEasier"),
    ...text("variantHarder"),
    ...text("source"),
    ...(sequence ? { sequence } : {}),
  };
  return { exercise, sequenceRejected: hasSequence && !sequence };
}

/**
 * Valide un fichier JSON déjà parsé. Les exercices sans nom sont ignorés
 * (comptés dans `skippedCount`), les autres sont importables. Les champs
 * optionnels invalides sont simplement retirés.
 */
export function parseExerciseFile(parsed: unknown, appId: string): ExerciseFileParseResult {
  if (!isRecord(parsed) || !isRecord(parsed.meta) || parsed.meta.appId !== appId) {
    return { status: "error", error: "not_smashlog" };
  }
  const { meta } = parsed;
  if (meta.type !== EXERCISE_FILE_TYPE) {
    // Le backup des Réglages porte le même appId mais pas de `type`.
    return { status: "error", error: meta.type === undefined ? "backup_file" : "not_smashlog" };
  }
  // Version entière à partir de 1 ; absente ou fantaisiste = fichier non reconnu.
  if (typeof meta.formatVersion !== "number" || !Number.isInteger(meta.formatVersion) || meta.formatVersion < 1) {
    return { status: "error", error: "not_smashlog" };
  }
  if (meta.formatVersion > EXERCISE_FORMAT_VERSION) {
    return { status: "error", error: "newer_format" };
  }
  if (!Array.isArray(parsed.exercises)) return { status: "error", error: "not_smashlog" };

  const candidates: ImportCandidate[] = [];
  let skippedCount = 0;
  for (const raw of parsed.exercises) {
    const candidate = parseExportedExercise(raw);
    if (candidate) candidates.push(candidate);
    else skippedCount += 1;
  }
  if (candidates.length === 0) return { status: "error", error: "empty" };
  return { status: "ok", candidates, skippedCount };
}

/** Message affiché pour chaque cause de refus du fichier. */
export function exerciseFileErrorMessage(error: ExerciseFileError): { title: string; body: string } {
  switch (error) {
    case "backup_file":
      return {
        title: "Sauvegarde complète",
        body: "Ce fichier est une sauvegarde complète de Smashlog. Pour la restaurer, passe par Réglages › Importer mes données.",
      };
    case "newer_format":
      return {
        title: "Mise à jour nécessaire",
        body: "Ce fichier vient d'une version plus récente de Smashlog. Mets à jour l'application pour l'importer.",
      };
    case "empty":
      return { title: "Aucun exercice", body: "Ce fichier ne contient aucun exercice importable." };
    default:
      return { title: "Fichier non reconnu", body: "Ce fichier n'est pas un exercice Smashlog." };
  }
}

// ─── Préparation de l'import ─────────────────────────────────────────────────

/**
 * Nom non conflictuel : suffixe « (importé) » si un exercice du même nom
 * existe déjà (comparaison sans casse, accents ni espaces superflus), puis
 * « (importé 2) », « (importé 3) »… si nécessaire. `takenNames` inclut les
 * noms déjà attribués aux exercices précédents du même fichier.
 */
export function resolveImportedName(name: string, takenNames: readonly string[]): string {
  const taken = new Set(takenNames.map(normalizeSearchText));
  if (!taken.has(normalizeSearchText(name))) return name;
  let candidate = `${name} (importé)`;
  for (let n = 2; taken.has(normalizeSearchText(candidate)); n += 1) {
    candidate = `${name} (importé ${n})`;
  }
  return candidate;
}

/** Labels des exercices importés inconnus de l'utilisateur (ni par défaut, ni personnalisés). */
export function missingCustomLabels(
  exercises: readonly Pick<ExportedExercise, "labels">[],
  defaultLabels: readonly string[],
  customLabels: readonly string[],
): string[] {
  const known = new Set([...defaultLabels, ...customLabels].map(normalizeSearchText));
  const missing: string[] = [];
  for (const label of exercises.flatMap((e) => e.labels)) {
    const key = normalizeSearchText(label);
    if (known.has(key)) continue;
    known.add(key);
    missing.push(label);
  }
  return missing;
}

/**
 * Orthographe des labels : un label du fichier qui ne diffère d'un label
 * connu (par défaut ou personnalisé) que par la casse, les accents ou les
 * espaces prend l'orthographe de l'utilisateur ; sinon les filtres de la
 * liste ne le retrouveraient pas. Entre exercices d'un même fichier, la
 * première orthographe rencontrée l'emporte. Doublons retirés.
 */
function canonicalLabels(labels: readonly string[], spellings: Map<string, string>): string[] {
  const result: string[] = [];
  for (const label of labels) {
    const key = normalizeSearchText(label);
    const spelling = spellings.get(key) ?? label;
    if (!spellings.has(key)) spellings.set(key, spelling);
    if (!result.includes(spelling)) result.push(spelling);
  }
  return result;
}

/**
 * Exercices à créer : nouvel id et date de création fournis par l'appelant,
 * nom dédoublonné, labels à l'orthographe de l'utilisateur, source
 * « Importé » si vide. La description est reprise telle quelle (pas de
 * nouveau pré-remplissage depuis la séquence).
 */
export function prepareImportedExercises(
  candidates: readonly ImportCandidate[],
  existingNames: readonly string[],
  knownLabels: readonly string[],
  makeIdentity: () => { id: string; createdAt: string },
): Exercise[] {
  const taken = [...existingNames];
  const spellings = new Map<string, string>();
  knownLabels.forEach((label) => {
    const key = normalizeSearchText(label);
    if (!spellings.has(key)) spellings.set(key, label);
  });
  return candidates.map(({ exercise }) => {
    const name = resolveImportedName(exercise.name, taken);
    taken.push(name);
    return {
      ...makeIdentity(),
      ...exercise,
      name,
      labels: canonicalLabels(exercise.labels, spellings),
      source: exercise.source?.trim() ? exercise.source : IMPORTED_SOURCE,
    };
  });
}
