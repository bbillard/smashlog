import { CueId } from "@/src/types/index";

/**
 * Référentiel des consignes de l'exercice (ticket « Saisie express —
 * consignes de l'exercice »), communes à tous les modes de la Saisie express.
 *
 * Liste fermée et seule définition : libellés et identifiants en sont
 * dérivés. L'ordre du tableau est l'ordre d'affichage des puces et du texte
 * généré : il ne doit jamais varier. Pas de consigne libre pour l'instant.
 */
export interface CueOption {
  id: CueId;
  label: string;
}

export const CUE_OPTIONS: readonly CueOption[] = [
  { id: "en_retard", label: "En retard" },
  { id: "replacement_centre", label: "Replacement au centre" },
  { id: "donner_du_temps", label: "Donner du temps" },
  { id: "incertitude", label: "Incertitude" },
];

/** Identifiants dans l'ordre du référentiel. */
export const CUE_IDS: readonly CueId[] = CUE_OPTIONS.map((option) => option.id);

export const CUE_LABELS: Record<CueId, string> = Object.fromEntries(
  CUE_OPTIONS.map((option) => [option.id, option.label]),
) as Record<CueId, string>;
