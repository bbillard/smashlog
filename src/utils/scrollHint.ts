/**
 * Faut-il afficher l'indicateur « il reste du contenu en dessous » sur une
 * zone défilante ? Retour de test du 29/11 : sur les écrans de la Saisie
 * express qui dépassent de l'écran, rien n'indiquait qu'on pouvait faire
 * défiler, au risque de rater des champs.
 * - rien à faire défiler (contenu ≤ zone visible) → non ;
 * - déjà en bas (à `tolerance` px près) → non ;
 * - sinon → oui.
 */
export function shouldShowScrollHint(
  contentHeight: number,
  visibleHeight: number,
  offsetY: number,
  tolerance = 16,
): boolean {
  if (visibleHeight <= 0 || contentHeight <= visibleHeight + 1) return false;
  return offsetY + visibleHeight < contentHeight - tolerance;
}
