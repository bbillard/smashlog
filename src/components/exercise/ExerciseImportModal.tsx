import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAppTheme } from "@/src/hooks/useAppTheme";
import { fonts } from "@/src/theme/typography";
import { Exercise } from "@/src/types/index";
import { ImportCandidate } from "@/src/utils/exerciseTransfer";

interface ExerciseImportModalProps {
  /** Exercices trouvés dans le fichier ; null = modale fermée. */
  candidates: ImportCandidate[] | null;
  /** Exercices ignorés faute de nom. */
  skippedCount: number;
  isImporting: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

const LEVEL_LABELS: Record<NonNullable<Exercise["level"]>, string> = {
  debutant: "Débutant",
  intermediaire: "Intermédiaire",
  avance: "Avancé",
};

function playersText(count: number) {
  return count === 1 ? "Solo" : count === 2 ? "Duo" : `${count} joueurs`;
}

function CandidateRow({ candidate }: { candidate: ImportCandidate }) {
  const { theme } = useAppTheme();
  const { exercise, sequenceRejected } = candidate;
  const meta = [
    playersText(exercise.playersCount),
    exercise.level ? LEVEL_LABELS[exercise.level] : null,
    exercise.durationMinutes ? `${exercise.durationMinutes} min` : null,
  ].filter(Boolean);

  return (
    <View style={[styles.row, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Text style={[styles.rowName, { color: theme.text }]} numberOfLines={2}>
        {exercise.name}
      </Text>
      <Text style={[styles.rowMeta, { color: theme.secondaryText }]}>{meta.join(" · ")}</Text>
      {exercise.sequence ? (
        <View style={styles.rowBadge}>
          <Ionicons name="git-network-outline" size={13} color={theme.primary} />
          <Text style={[styles.rowBadgeText, { color: theme.primary }]}>Schéma inclus</Text>
        </View>
      ) : null}
      {sequenceRejected ? (
        <View style={styles.rowBadge}>
          <Ionicons name="alert-circle-outline" size={13} color={theme.accent2} />
          <Text style={[styles.rowBadgeText, { color: theme.accent2 }]}>
            La séquence de coups n'a pas pu être importée
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Écran de confirmation avant import (ticket v1.4.1 « Import/export
 * d'exercices ») : liste des exercices trouvés (nom, nombre de joueurs,
 * niveau, durée, présence d'un schéma), séquences refusées signalées,
 * bouton « Importer (N) ».
 */
export function ExerciseImportModal({ candidates, skippedCount, isImporting, onConfirm, onClose }: ExerciseImportModalProps) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const count = candidates?.length ?? 0;

  return (
    <Modal visible={candidates !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: theme.background, paddingBottom: 16 + insets.bottom }]}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: theme.text }]}>Importer des exercices</Text>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Fermer"
            style={[styles.close, { borderColor: theme.border }]}
          >
            <Ionicons name="close" size={18} color={theme.text} />
          </Pressable>
        </View>
        <Text style={[styles.subtitle, { color: theme.secondaryText }]}>
          {count} exercice{count > 1 ? "s" : ""} trouvé{count > 1 ? "s" : ""}. Ils seront ajoutés à ta bibliothèque, sans
          modifier tes exercices existants.
        </Text>
        {skippedCount > 0 ? (
          <Text style={[styles.subtitle, { color: theme.accent2 }]}>
            {skippedCount} exercice{skippedCount > 1 ? "s" : ""} sans nom ignoré{skippedCount > 1 ? "s" : ""}.
          </Text>
        ) : null}

        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {candidates?.map((candidate, i) => <CandidateRow key={`${candidate.exercise.name}-${i}`} candidate={candidate} />)}
        </ScrollView>

        <Pressable
          onPress={onConfirm}
          disabled={isImporting || count === 0}
          accessibilityRole="button"
          style={[styles.confirm, { backgroundColor: theme.primary, opacity: isImporting ? 0.6 : 1 }]}
        >
          {isImporting ? (
            <ActivityIndicator size="small" color="#000" />
          ) : (
            <Text style={styles.confirmText}>Importer ({count})</Text>
          )}
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 20,
    gap: 10,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  title: {
    flex: 1,
    fontSize: 20,
    fontFamily: fonts.displayExtraBold,
  },
  close: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  subtitle: {
    fontSize: 13,
    fontFamily: fonts.bodyRegular,
    lineHeight: 19,
  },
  list: {
    gap: 8,
    paddingVertical: 8,
  },
  row: {
    borderWidth: 1,
    borderRadius: 13,
    padding: 12,
    gap: 5,
  },
  rowName: {
    fontSize: 14,
    fontFamily: fonts.displayBold,
  },
  rowMeta: {
    fontSize: 12,
    fontFamily: fonts.bodyRegular,
  },
  rowBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  rowBadgeText: {
    flexShrink: 1,
    fontSize: 12,
    fontFamily: fonts.bodySemiBold,
  },
  confirm: {
    minHeight: 50,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmText: {
    fontSize: 15,
    fontFamily: fonts.displayBold,
    color: "#000",
  },
});
