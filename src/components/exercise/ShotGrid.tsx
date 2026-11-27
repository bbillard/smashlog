import { Pressable, StyleSheet, Text, View } from "react-native";

import { SHOTS } from "@/src/data/shots";
import { useAppTheme } from "@/src/hooks/useAppTheme";
import { fonts } from "@/src/theme/typography";
import { ShotId } from "@/src/types/index";

interface ShotGridProps {
  /** Coups sélectionnés (un seul en sélection simple). */
  selected: readonly ShotId[];
  isAvailable: (shot: ShotId) => boolean;
  onPress: (shot: ShotId) => void;
  /** Sélection multiple : coche « ✓ » devant les coups choisis. */
  multiple?: boolean;
}

/**
 * Grille des 12 coups du référentiel, toujours à la même place (3 par
 * ligne) : coups indisponibles grisés, « Au choix » en pointillés tant qu'il
 * n'est pas choisi. Partagée par le panneau « Ajouter une frappe » du
 * multivolant (sélection simple) et le panneau « Coups attendus » du poste
 * fixe en volant continu (sélection multiple) ; les règles de grisage et de
 * sélection restent dans src/utils/fixedPost.ts.
 */
export function ShotGrid({ selected, isAvailable, onPress, multiple = false }: ShotGridProps) {
  const { theme } = useAppTheme();
  return (
    <View style={styles.grid}>
      {SHOTS.map((def) => {
        const available = isAvailable(def.id);
        const isSelected = selected.includes(def.id);
        return (
          <Pressable
            key={def.id}
            disabled={!available}
            onPress={() => onPress(def.id)}
            accessibilityRole={multiple ? "checkbox" : "button"}
            accessibilityState={multiple ? { checked: isSelected, disabled: !available } : { selected: isSelected, disabled: !available }}
            style={[
              styles.cell,
              {
                borderColor: isSelected ? theme.primary : theme.border,
                backgroundColor: isSelected ? "rgba(206,255,0,0.1)" : "transparent",
                borderStyle: def.id === "au_choix" && !isSelected ? "dashed" : "solid",
                opacity: available ? 1 : 0.3,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.cellText, { color: isSelected ? theme.primary : theme.text }]}
            >
              {multiple && isSelected ? `✓ ${def.label}` : def.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  cell: {
    width: "30%",
    flexGrow: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  cellText: {
    fontSize: 13,
    fontFamily: fonts.bodySemiBold,
  },
});
