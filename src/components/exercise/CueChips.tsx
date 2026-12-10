import { StyleSheet, Text, View } from "react-native";

import { useAppTheme } from "@/src/hooks/useAppTheme";
import { fonts } from "@/src/theme/typography";
import { CueId } from "@/src/types/index";
import { cueLabels } from "@/src/utils/exerciseCues";

interface CueChipsProps {
  cues: readonly CueId[] | undefined;
}

/**
 * Consignes de l'exercice sur la fiche, sous les badges de distribution et de
 * fin (SequenceTimeline, FixedPostDetails). Puces neutres, comme le badge de
 * distribution : ce sont des informations, pas des choix. Rien sans consigne.
 * Purement présentationnel.
 */
export function CueChips({ cues }: CueChipsProps) {
  const { theme } = useAppTheme();
  const labels = cueLabels(cues);
  if (labels.length === 0) return null;
  return (
    <View style={styles.row} accessibilityLabel={`Consignes : ${labels.join(", ")}`}>
      {labels.map((label) => (
        <View key={label} style={[styles.chip, { backgroundColor: "rgba(255,255,255,0.07)" }]}>
          <Text style={[styles.chipText, { color: theme.tertiaryText }]}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  chipText: {
    fontSize: 12,
    fontFamily: fonts.bodySemiBold,
  },
});
