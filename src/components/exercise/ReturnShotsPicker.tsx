import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScrollHintView } from "@/src/components/ScrollHintView";
import { SectionLabel } from "@/src/components/exercise/ExpressEntryParts";
import { ShotGrid } from "@/src/components/exercise/ShotGrid";
import { useAppTheme } from "@/src/hooks/useAppTheme";
import { fonts } from "@/src/theme/typography";
import { CourtSpot, ShotId } from "@/src/types/index";
import { zonesPhrase } from "@/src/utils/exerciseSequence";
import { isReturnShotAvailable, spotLabel, toggleReturnShot } from "@/src/utils/fixedPost";

interface ReturnShotsPickerProps {
  /** Zone d'envoi, du point de vue du joueur qui travaille. */
  zone: CourtSpot;
  /** « Joueur A », « Joueurs A et C » (sous-titre discret). */
  workersLabel: string;
  initial?: readonly ShotId[];
  onValidate: (shots: ShotId[]) => void;
  onClose: () => void;
}

/**
 * Panneau du bas « Coups attendus · Fond gauche » (écran P0 bis) du poste
 * fixe en volant continu, par-dessus la modale (overlay, comme StrikePicker) :
 * la grille des 12 coups en sélection multiple, grisée selon la profondeur de
 * la zone d'envoi uniquement (le retour vise toujours le poste fixe, on ne
 * grise pas selon l'arrivée) ; « Au choix » exclusif. Fermer sans valider
 * abandonne la saisie.
 */
export function ReturnShotsPicker({ zone, workersLabel, initial = [], onValidate, onClose }: ReturnShotsPickerProps) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  // Coups devenus impossibles (donnée importée ou ancienne) : désélectionnés,
  // ils seraient sinon grisés et impossibles à retirer.
  const [shots, setShots] = useState<ShotId[]>(() => initial.filter((s) => isReturnShotAvailable(s, zone)));
  const counted = shots.filter((s) => s !== "au_choix").length;
  const validateLabel = counted > 0 ? `Valider (${counted} coup${counted > 1 ? "s" : ""})` : "Valider (au choix)";

  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fermer" />
      <View
        style={[
          styles.sheet,
          { backgroundColor: theme.surface, borderColor: theme.border, paddingBottom: Math.max(insets.bottom, 16) },
        ]}
      >
        <View style={[styles.handle, { backgroundColor: theme.border }]} />
        <View style={styles.headerRow}>
          <View style={styles.flex}>
            <Text style={[styles.title, { color: theme.text }]} numberOfLines={1} adjustsFontSizeToFit>
              Coups attendus · {spotLabel(zone)}
            </Text>
            <Text style={[styles.subtitle, { color: theme.secondaryText }]}>{workersLabel}</Text>
          </View>
          <Pressable onPress={onClose} accessibilityLabel="Fermer" style={[styles.iconButton, { borderColor: theme.border }]}>
            <Ionicons name="close" size={18} color={theme.text} />
          </Pressable>
        </View>

        <ScrollHintView
          fadeColor={theme.surface}
          containerStyle={{ flexShrink: 1 }}
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.section}>
            <SectionLabel hint={`plusieurs choix possibles, jouables depuis ${zonesPhrase([zone.depth])}`}>Coups</SectionLabel>
            <ShotGrid
              multiple
              selected={shots}
              isAvailable={(id) => isReturnShotAvailable(id, zone)}
              onPress={(id) => setShots((current) => toggleReturnShot(current, id))}
            />
            <Text style={[styles.hint, { color: theme.secondaryText }]}>
              « Au choix » désélectionne les autres coups. Le retour vise toujours le poste fixe : pas de direction à saisir.
            </Text>
          </View>
        </ScrollHintView>

        <Pressable
          onPress={() => onValidate(shots)}
          accessibilityRole="button"
          style={[styles.button, { backgroundColor: theme.primary }]}
        >
          <Text style={[styles.buttonText, { color: theme.buttonTextOnPrimary }]}>{validateLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: "90%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: 20,
    paddingTop: 8,
    gap: 14,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  flex: {
    flex: 1,
  },
  // Syne Bold (pas ExtraBold) : titre long « Coups attendus · Fond droit »,
  // réduit pour tenir sur une ligne, illisible en ExtraBold (retour du 29/11).
  title: {
    fontSize: 20,
    fontFamily: fonts.displayBold,
  },
  subtitle: {
    fontSize: 13,
    fontFamily: fonts.bodyMedium,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: {
    gap: 14,
    paddingBottom: 4,
  },
  section: {
    gap: 6,
  },
  hint: {
    fontSize: 12,
    fontFamily: fonts.bodyRegular,
  },
  button: {
    minHeight: 52,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  // Même graisse que les boutons principaux de l'app (PrimaryButton).
  buttonText: {
    fontSize: 15,
    fontFamily: fonts.displayBold,
  },
});
