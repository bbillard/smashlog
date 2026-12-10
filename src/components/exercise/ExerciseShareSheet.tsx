import { Ionicons } from "@expo/vector-icons";
import { ComponentProps } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAppTheme } from "@/src/hooks/useAppTheme";
import { fonts } from "@/src/theme/typography";

interface ExerciseShareSheetProps {
  visible: boolean;
  /** Entrée « Image du schéma » : seulement si l'exercice a une Saisie express. */
  canShareSchema: boolean;
  onShareFile: () => void;
  onShareSchema: () => void;
  onClose: () => void;
}

interface ShareOptionProps {
  icon: ComponentProps<typeof Ionicons>["name"];
  title: string;
  hint: string;
  onPress: () => void;
}

function ShareOption({ icon, title, hint, onPress }: ShareOptionProps) {
  const { theme } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
      style={({ pressed }) => [
        styles.option,
        { backgroundColor: pressed ? theme.surfaceAlt : theme.surface, borderColor: theme.border },
      ]}
    >
      <View style={[styles.optionIcon, { backgroundColor: theme.primaryMuted }]}>
        <Ionicons name={icon} size={18} color={theme.primary} />
      </View>
      <View style={styles.optionText}>
        <Text style={[styles.optionTitle, { color: theme.text }]}>{title}</Text>
        <Text style={[styles.optionHint, { color: theme.secondaryText }]}>{hint}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={theme.secondaryText} />
    </Pressable>
  );
}

/**
 * Choix du bouton « Partager » de la fiche exercice (ticket v1.4.1
 * « Import/export d'exercices ») : fichier exercice à importer dans
 * Smashlog, ou image PNG du schéma quand l'exercice en a un.
 */
export function ExerciseShareSheet({ visible, canShareSchema, onShareFile, onShareSchema, onClose }: ExerciseShareSheetProps) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose} accessibilityLabel="Fermer">
        <Pressable
          style={[
            styles.sheet,
            { backgroundColor: theme.background, borderColor: theme.border, paddingBottom: 16 + insets.bottom },
          ]}
          // Un tap dans la feuille ne la ferme pas.
          onPress={() => undefined}
        >
          <View style={[styles.grabber, { backgroundColor: theme.border }]} />
          <Text style={[styles.title, { color: theme.text }]}>Partager l'exercice</Text>
          <ShareOption icon="document-text-outline" title="Fichier exercice" hint="À importer dans Smashlog" onPress={onShareFile} />
          {canShareSchema ? (
            <ShareOption icon="image-outline" title="Image du schéma" hint="PNG du terrain et des coups" onPress={onShareSchema} />
          ) : null}
          <Pressable onPress={onClose} accessibilityRole="button" style={styles.cancel}>
            <Text style={[styles.cancelText, { color: theme.secondaryText }]}>Annuler</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 10,
  },
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: 6,
  },
  title: {
    fontSize: 17,
    fontFamily: fonts.displayExtraBold,
    marginBottom: 4,
  },
  option: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  optionIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  optionText: {
    flex: 1,
    gap: 2,
  },
  optionTitle: {
    fontSize: 14,
    fontFamily: fonts.displayBold,
  },
  optionHint: {
    fontSize: 12,
    fontFamily: fonts.bodyRegular,
  },
  cancel: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: {
    fontSize: 14,
    fontFamily: fonts.bodySemiBold,
  },
});
