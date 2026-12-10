import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useAppTheme } from "@/src/hooks/useAppTheme";
import { fonts } from "@/src/theme/typography";

export interface ActionBarItem {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  /** primary : action principale (lime) ; danger : action destructrice (rouge). */
  tone?: "primary" | "neutral" | "danger";
  disabled?: boolean;
  accessibilityLabel?: string;
}

interface ActionBarProps {
  actions: ActionBarItem[];
}

/**
 * Rangée de boutons d'action identiques (icône + libellé), à placer sous la
 * carte de titre d'une fiche. Remplace le mélange liens texte + gros boutons
 * de pied de page (retour de test du 04/12, variante A) : une seule place
 * pour toutes les actions, hiérarchie par la couleur (principale en lime,
 * destructrice en rouge). Pensée pour être réutilisée (fiche séance…).
 */
export function ActionBar({ actions }: ActionBarProps) {
  const { theme } = useAppTheme();
  return (
    <View style={styles.row}>
      {actions.map((action) => {
        const tone = action.tone ?? "neutral";
        const color = tone === "primary" ? theme.primary : tone === "danger" ? theme.danger : theme.text;
        const borderColor = tone === "danger" ? "rgba(255,77,109,0.35)" : theme.border;
        return (
          <Pressable
            key={action.key}
            onPress={action.onPress}
            disabled={action.disabled}
            accessibilityRole="button"
            accessibilityLabel={action.accessibilityLabel ?? action.label}
            accessibilityState={{ disabled: !!action.disabled }}
            style={({ pressed }) => [
              styles.button,
              {
                backgroundColor: theme.surface,
                borderColor,
                opacity: action.disabled ? 0.5 : pressed ? 0.7 : 1,
              },
            ]}
          >
            <Ionicons name={action.icon} size={20} color={color} />
            <Text style={[styles.label, { color }]} numberOfLines={1}>
              {action.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 8,
  },
  button: {
    flex: 1,
    minHeight: 60,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
  label: {
    fontSize: 13,
    fontFamily: fonts.bodySemiBold,
  },
});
