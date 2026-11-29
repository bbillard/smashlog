import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Line, Rect, Svg } from "react-native-svg";

import {
  COURT_DIAGRAM_COLORS,
  SEQUENCE_PLAYER_COLORS,
  SEQUENCE_PLAYER_ON_COLOR,
  playerTint,
} from "@/src/constants/sequenceColors";
import { useAppTheme } from "@/src/hooks/useAppTheme";
import { fonts } from "@/src/theme/typography";
import { CourtSpot, SequencePlayer } from "@/src/types/index";
import { COURT, halfCourtLines } from "@/src/utils/courtDiagram";
import { SPOT_DEPTHS, SPOT_SIDES, spotKey, spotLabel } from "@/src/utils/fixedPost";

export interface ZoneCellState {
  selected?: boolean;
  /** Joueur dont la couleur surligne la case sélectionnée. */
  player?: SequencePlayer;
  /** Numéro d'envoi affiché dans la case (« Dans l'ordre »). */
  number?: number;
  disabled?: boolean;
  /** Mention pour les lecteurs d'écran (ex. « occupée par A »). */
  note?: string;
}

interface CourtZonePickerProps {
  /** État de chaque case, par spotKey. Case absente : libre, non sélectionnée. */
  cells: Record<string, ZoneCellState>;
  onPress: (spot: CourtSpot) => void;
  /** Préfixe des libellés d'accessibilité (ex. « Position de B »). */
  accessibilityPrefix: string;
  /** Largeur maximale du demi-terrain (px). */
  maxWidth?: number;
  /**
   * Version compacte pour un panneau du bas (saisie d'une frappe) : toute la
   * largeur, lignes de 44 px, sans les proportions réelles, pour que le
   * panneau tienne sur un écran sans défiler (maquette M2). Les lignes du
   * terrain suivent quand même leurs zones (projection par zone, voir yOf).
   */
  compact?: boolean;
}

/**
 * Bornes des zones en distance au filet (m) : Avant jusqu'à la ligne de
 * service court, Milieu jusqu'à 4,20 m, Fond jusqu'à la ligne de fond —
 * identiques aux zones du schéma (src/utils/diagramScene.ts).
 */
const ZONE_BOUNDS = [0, COURT.shortServiceFromNet, 4.2, COURT.halfLength];
const HALF_ASPECT = COURT.halfLength / COURT.width;
/** Bande au-dessus du terrain où est dessiné le filet. */
const NET_ZONE = 10;
/** Marge autour du terrain (les lignes de côté et de fond restent visibles). */
const MARGIN = 6;

/**
 * « Mini demi-terrain » de la Saisie express (position et envois du poste
 * fixe, « Depuis » d'une frappe multivolant) : un vrai demi-terrain (lignes
 * réglementaires et filet, même tracé que le schéma généré) sur lequel est
 * posée la grille de choix 3 profondeurs × 3 couloirs, en pointillés pour
 * rester lisible (retour de test du 28/11 : « Avant G » n'était pas parlant).
 * Libellés en toutes lettres, côtés du point de vue du joueur qui occupe ce
 * demi-terrain, face au filet. Cases d'au moins 44 px. Sélection simple ou
 * multiple selon l'usage du parent (il décide de l'état de chaque case).
 */
export function CourtZonePicker({ cells, onPress, accessibilityPrefix, maxWidth = 252, compact = false }: CourtZonePickerProps) {
  const { theme } = useAppTheme();
  const [available, setAvailable] = useState(0);
  const width = compact ? available : Math.min(available, maxWidth);
  const courtWidth = Math.max(0, width - 2 * MARGIN);
  const courtHeight = courtWidth * HALF_ASPECT;

  // Hauteur de chaque rangée de cases : proportions réelles (au moins 44 px),
  // ou 44 px en version compacte.
  const rowHeights = SPOT_DEPTHS.map((_, row) =>
    compact
      ? 44
      : Math.max(44, (courtHeight * (ZONE_BOUNDS[row + 1] - ZONE_BOUNDS[row])) / COURT.halfLength),
  );
  const rowTops = rowHeights.map((_, row) => rowHeights.slice(0, row).reduce((a, b) => a + b, 0));
  const gridHeight = rowHeights.reduce((a, b) => a + b, 0);

  /**
   * Distance au filet (m) → ordonnée (px) dans le terrain, zone par zone :
   * chaque ligne du terrain reste dans la bonne case même quand les rangées
   * ne sont pas à l'échelle (minimum 44 px, version compacte).
   */
  function yOf(meters: number): number {
    const row = meters >= ZONE_BOUNDS[2] ? 2 : meters >= ZONE_BOUNDS[1] ? 1 : 0;
    const span = ZONE_BOUNDS[row + 1] - ZONE_BOUNDS[row];
    return rowTops[row] + ((meters - ZONE_BOUNDS[row]) / span) * rowHeights[row];
  }
  const xOf = (meters: number) => (meters / COURT.width) * courtWidth;

  const totalHeight = NET_ZONE + gridHeight + MARGIN;

  return (
    <View style={styles.wrap} onLayout={(e) => setAvailable(Math.floor(e.nativeEvent.layout.width))}>
      {width > 0 ? (
        <View
          style={[
            styles.frame,
            { width, height: totalHeight, backgroundColor: COURT_DIAGRAM_COLORS.background, borderColor: theme.border },
          ]}
        >
          <Svg width={width} height={totalHeight} style={StyleSheet.absoluteFill} pointerEvents="none">
            {/* Surface du demi-terrain */}
            <Rect x={MARGIN} y={NET_ZONE} width={courtWidth} height={gridHeight} fill={COURT_DIAGRAM_COLORS.surface} />
            {/* Lignes réglementaires (même tracé que le schéma) */}
            {halfCourtLines().map((seg, i) => (
              <Line
                key={`l${i}`}
                x1={MARGIN + xOf(seg.from.x)}
                y1={NET_ZONE + yOf(seg.from.y)}
                x2={MARGIN + xOf(seg.to.x)}
                y2={NET_ZONE + yOf(seg.to.y)}
                stroke={COURT_DIAGRAM_COLORS.lines}
                strokeWidth={1.25}
              />
            ))}
            {/* Grille de choix en pointillés : couloirs et limite milieu / fond
                (la limite avant / milieu est la ligne de service court). */}
            {[1, 2].map((k) => (
              <Line
                key={`v${k}`}
                x1={MARGIN + (courtWidth * k) / 3}
                y1={NET_ZONE}
                x2={MARGIN + (courtWidth * k) / 3}
                y2={NET_ZONE + gridHeight}
                stroke={DASH_COLOR}
                strokeWidth={1}
                strokeDasharray="4 4"
              />
            ))}
            <Line
              x1={MARGIN}
              y1={NET_ZONE + rowTops[2]}
              x2={MARGIN + courtWidth}
              y2={NET_ZONE + rowTops[2]}
              stroke={DASH_COLOR}
              strokeWidth={1}
              strokeDasharray="4 4"
            />
            {/* Filet, légèrement débordant comme sur le schéma */}
            <Line
              x1={MARGIN - 4}
              y1={NET_ZONE}
              x2={MARGIN + courtWidth + 4}
              y2={NET_ZONE}
              stroke={COURT_DIAGRAM_COLORS.net}
              strokeWidth={3}
              strokeLinecap="round"
            />
          </Svg>

          {/* Cases touchables, posées sur le terrain */}
          <View style={[styles.grid, { left: MARGIN, top: NET_ZONE, width: courtWidth }]}>
            {SPOT_DEPTHS.map((depth, row) => (
              <View key={depth} style={[styles.row, { height: rowHeights[row] }]}>
                {SPOT_SIDES.map((side) => {
                  const spot = { depth, side };
                  const cell = cells[spotKey(spot)] ?? {};
                  const color = cell.player ? SEQUENCE_PLAYER_COLORS[cell.player] : theme.primary;
                  return (
                    <Pressable
                      key={side}
                      onPress={() => onPress(spot)}
                      disabled={cell.disabled}
                      accessibilityRole="button"
                      accessibilityState={{ selected: !!cell.selected, disabled: !!cell.disabled }}
                      accessibilityLabel={`${accessibilityPrefix} : ${spotLabel(spot)}${cell.number !== undefined ? `, envoi ${cell.number}` : ""}${cell.note ? `, ${cell.note}` : ""}`}
                      style={[
                        styles.cell,
                        {
                          backgroundColor: cell.selected && cell.player ? playerTint(cell.player, 0.28) : "transparent",
                          borderColor: cell.selected ? color : "transparent",
                          opacity: cell.disabled ? 0.35 : 1,
                        },
                      ]}
                    >
                      <Text
                        numberOfLines={2}
                        adjustsFontSizeToFit
                        style={[styles.cellText, { color: cell.selected ? color : LABEL_COLOR }]}
                      >
                        {/* « Avant droit » sur deux lignes : même libellé que les listes. */}
                        {spotLabel(spot).replace(" ", "\n")}
                      </Text>
                      {cell.number !== undefined ? (
                        <View style={[styles.number, { backgroundColor: color }]}>
                          <Text style={styles.numberText}>{cell.number}</Text>
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** Pointillés de la grille : discrets, pour ne pas se confondre avec les lignes du terrain. */
const DASH_COLOR = "rgba(255,255,255,0.35)";
/** Libellés des cases sur le terrain (fond fixe #0A1628, contraste ≥ 4.5:1). */
const LABEL_COLOR = "rgba(255,255,255,0.78)";

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    alignSelf: "stretch",
  },
  frame: {
    borderRadius: 10,
    borderWidth: 1,
    overflow: "hidden",
  },
  grid: {
    position: "absolute",
  },
  row: {
    flexDirection: "row",
  },
  cell: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderRadius: 6,
    paddingHorizontal: 2,
  },
  cellText: {
    fontSize: 11,
    lineHeight: 14,
    textAlign: "center",
    fontFamily: fonts.bodySemiBold,
  },
  number: {
    position: "absolute",
    top: 3,
    right: 3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  numberText: {
    fontSize: 11,
    fontFamily: fonts.displayBold,
    color: SEQUENCE_PLAYER_ON_COLOR,
  },
});
