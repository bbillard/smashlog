import { Pressable, StyleSheet, Text, View } from "react-native";

import { SectionLabel, expressStyles } from "@/src/components/exercise/ExpressEntryParts";
import { CUE_OPTIONS } from "@/src/data/cues";
import { useAppTheme } from "@/src/hooks/useAppTheme";
import { fonts } from "@/src/theme/typography";
import { CueId } from "@/src/types/index";
import { hasCue, toggleCue } from "@/src/utils/exerciseCues";

interface CuePickerProps {
  value: readonly CueId[] | undefined;
  onChange: (cues: CueId[]) => void;
}

/**
 * Section « Consignes » de la Saisie express, identique dans tous les modes
 * (rendue par ExpressLayout juste avant l'aperçu « Ajouté à la
 * description »). Puces à sélection multiple, toujours dans l'ordre du
 * référentiel (CUE_OPTIONS) pour que l'utilisateur garde ses repères ;
 * sélection lime comme les autres choix de la modale.
 */
export function CuePicker({ value, onChange }: CuePickerProps) {
  const { theme } = useAppTheme();
  return (
    <View style={expressStyles.section}>
      <SectionLabel hint="optionnel">Consignes</SectionLabel>
      <View style={styles.chips}>
        {CUE_OPTIONS.map((option) => {
          const selected = hasCue(value, option.id);
          return (
            <Pressable
              key={option.id}
              onPress={() => onChange(toggleCue(value, option.id))}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={option.label}
              style={[
                styles.chip,
                {
                  borderColor: selected ? theme.primary : theme.border,
                  backgroundColor: selected ? "rgba(206,255,0,0.1)" : "transparent",
                },
              ]}
            >
              <Text style={[styles.chipText, { color: selected ? theme.primary : theme.text }]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  // Cible tactile d'au moins 44 px dans les deux sens.
  chip: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: {
    fontSize: 13,
    fontFamily: fonts.bodySemiBold,
  },
});
