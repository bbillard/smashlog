import { CUE_IDS, CUE_LABELS } from "@/src/data/cues";
import { CueId } from "@/src/types/index";

/**
 * Règles pures des consignes de l'exercice (ticket « Saisie express —
 * consignes de l'exercice »). Aucune dépendance UI : sélection, texte
 * généré, validation stricte et relecture tolérante.
 *
 * Deux lectures cohabitent :
 * - parseCues (tolérante) nettoie toute donnée venue de l'extérieur
 *   (stockage, Supabase, fichier importé) : un identifiant inconnu, venu
 *   d'une version plus récente de l'app, est ignoré sans invalider la
 *   séquence ;
 * - areCuesValid (stricte) est appelée par les validations de chaque mode,
 *   donc par isExpressDraftValid. Appliquée après la relecture, elle ne
 *   rejette jamais une donnée relue : elle protège les brouillons en mémoire.
 */

function isCueId(value: unknown): value is CueId {
  return typeof value === "string" && (CUE_IDS as readonly string[]).includes(value);
}

/** Consignes rangées dans l'ordre du référentiel, sans doublon. */
function sortCues(cues: readonly CueId[]): CueId[] {
  const set = new Set(cues);
  return CUE_IDS.filter((id) => set.has(id));
}

/** Coche ou décoche une consigne ; la liste reste dans l'ordre du référentiel. */
export function toggleCue(cues: readonly CueId[] | undefined, id: CueId): CueId[] {
  const current = cues ?? [];
  return current.includes(id) ? sortCues(current.filter((c) => c !== id)) : sortCues([...current, id]);
}

/** Forme persistée : ordre du référentiel, sans doublon, undefined si aucune consigne. */
export function normalizeCues(cues: readonly CueId[] | undefined): CueId[] | undefined {
  const sorted = sortCues(cues ?? []);
  return sorted.length > 0 ? sorted : undefined;
}

/** La consigne est-elle cochée ? */
export function hasCue(cues: readonly CueId[] | undefined, id: CueId): boolean {
  return !!cues?.includes(id);
}

// ─── Validation stricte ──────────────────────────────────────────────────────

export type CueErrorCode = "not_array" | "unknown_cue" | "duplicate";

/**
 * Erreurs d'une liste de consignes : tableau d'identifiants connus, sans
 * doublon. Absent ou vide = valide (aucune consigne).
 */
export function cueErrors(value: unknown): CueErrorCode[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return ["not_array"];
  const errors: CueErrorCode[] = [];
  if (value.some((v) => !isCueId(v))) errors.push("unknown_cue");
  if (new Set(value).size !== value.length) errors.push("duplicate");
  return errors;
}

export function areCuesValid(value: unknown): boolean {
  return cueErrors(value).length === 0;
}

// ─── Relecture tolérante ─────────────────────────────────────────────────────

/**
 * Relit les consignes d'une donnée venue de l'extérieur : valeur qui n'est
 * pas un tableau traitée comme absente, identifiants inconnus ignorés,
 * doublons retirés, ordre du référentiel. Undefined si rien ne reste, pour
 * que la clé soit omise.
 */
export function parseCues(value: unknown): CueId[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return normalizeCues(value.filter(isCueId));
}

// ─── Libellés et texte généré ────────────────────────────────────────────────

/** Libellés dans l'ordre du référentiel (fiche, en-tête du schéma). */
export function cueLabels(cues: readonly CueId[] | undefined): string[] {
  return sortCues(cues ?? []).map((id) => CUE_LABELS[id]);
}

/**
 * Ligne ajoutée à la fin du texte généré, ex. « Consignes : en retard,
 * replacement au centre. » (minuscules, ordre du référentiel). Vide sans
 * consigne : la description ne contient alors pas de ligne « Consignes ».
 */
export function cuesSentence(cues: readonly CueId[] | undefined): string {
  const labels = cueLabels(cues);
  if (labels.length === 0) return "";
  return `Consignes : ${labels.map((l) => l.toLowerCase()).join(", ")}.`;
}
