import { Exercise, ExerciseSequence } from "@/src/types/index";

/**
 * Valeurs du formulaire d'exercice telles que saisies (textes bruts), pour
 * savoir si l'utilisateur a commencé une saisie avant de quitter l'écran.
 */
export interface ExerciseFormValues {
  name: string;
  description: string;
  playersCount: number | null;
  labels: readonly string[];
  sequence: ExerciseSequence | undefined;
  durationMinutes: string;
  level: Exercise["level"];
  orientation: Exercise["orientation"];
  attentionPoints: string;
  variantEasier: string;
  variantHarder: string;
  source: string;
  photos: readonly string[];
}

/** Valeurs de départ du formulaire (création : vide ou pré-rempli ; édition : l'exercice). */
export function initialFormValues(initial: Partial<Exercise> | undefined): ExerciseFormValues {
  return {
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    playersCount: initial?.playersCount ?? null,
    labels: initial?.labels ?? [],
    sequence: initial?.sequence,
    durationMinutes: initial?.durationMinutes?.toString() ?? "",
    level: initial?.level,
    orientation: initial?.orientation,
    attentionPoints: initial?.attentionPoints ?? "",
    variantEasier: initial?.variantEasier ?? "",
    variantHarder: initial?.variantHarder ?? "",
    source: initial?.source ?? "",
    photos: initial?.photos ?? [],
  };
}

const sameText = (a: string, b: string) => a.trim() === b.trim();
const sameSet = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((x) => b.includes(x));
const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * L'utilisateur a-t-il modifié quelque chose depuis l'ouverture du formulaire ?
 * Sert à la confirmation « données perdues » quand on quitte sans enregistrer
 * (retour de test du 29/11, même logique que le wizard de séance). Les
 * valeurs pré-remplies (label « Renfo » depuis le wizard, exercice en
 * édition) ne comptent pas ; des espaces seuls non plus.
 */
export function hasUnsavedExerciseChanges(initial: ExerciseFormValues, current: ExerciseFormValues): boolean {
  return !(
    sameText(initial.name, current.name) &&
    sameText(initial.description, current.description) &&
    initial.playersCount === current.playersCount &&
    sameSet(initial.labels, current.labels) &&
    JSON.stringify(initial.sequence ?? null) === JSON.stringify(current.sequence ?? null) &&
    sameText(initial.durationMinutes, current.durationMinutes) &&
    initial.level === current.level &&
    initial.orientation === current.orientation &&
    sameText(initial.attentionPoints, current.attentionPoints) &&
    sameText(initial.variantEasier, current.variantEasier) &&
    sameText(initial.variantHarder, current.variantHarder) &&
    sameText(initial.source, current.source) &&
    sameList(initial.photos, current.photos)
  );
}
