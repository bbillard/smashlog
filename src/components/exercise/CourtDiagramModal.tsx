import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { courtDiagramAspect } from "@/src/components/exercise/CourtDiagram";
import { SchemaPngExporter, SchemaPngExporterHandle } from "@/src/components/exercise/SchemaPngExporter";
import {
  CARD_HORIZONTAL_RESERVE,
  CARD_GAP,
  CARD_VERTICAL_RESERVE,
  SchemaCourtCard,
  SchemaHeader,
} from "@/src/components/exercise/SchemaParts";
import { LIST_SIDE_PADDING, SequenceShotList } from "@/src/components/exercise/SequenceShotList";
import { SCHEMA_SCREEN_COLORS } from "@/src/constants/sequenceColors";
import { fonts } from "@/src/theme/typography";
import { ExerciseSequence } from "@/src/types/index";
import { fitCourtWidth, sequenceListTitle } from "@/src/utils/diagramLayout";

interface CourtDiagramModalProps {
  visible: boolean;
  exerciseName: string;
  sequence: ExerciseSequence;
  playersCount: number;
  onClose: () => void;
}

/**
 * Vue plein écran du schéma (écran 5 bis) : en-tête, carte du terrain qui
 * absorbe la hauteur restante (terrain dimensionné par la hauteur, dans ses
 * proportions réglementaires, légendes réservées), puis la liste des coups
 * sur 3 lignes.
 *
 * Export PNG : délégué à SchemaPngExporter (vue dédiée rendue hors écran,
 * capturée à 1080 px puis partagée), aussi utilisé par le bouton « Partager »
 * de la fiche exercice.
 */
export function CourtDiagramModal({ visible, exerciseName, sequence, playersCount, onClose }: CourtDiagramModalProps) {
  const { width: windowWidth } = useWindowDimensions();
  // Marges de sécurité lues dans l'écran parent (hors de la Modal) : un
  // SafeAreaView placé dans la Modal mesure ses marges pendant l'animation
  // d'ouverture (vue encore sous l'écran) et obtient parfois 0 en haut, ce
  // qui faisait passer l'en-tête sous l'encoche / la caméra frontale.
  const insets = useSafeAreaInsets();
  const [cardSize, setCardSize] = useState<{ width: number; height: number } | null>(null);
  // Hauteur de la rangée des consignes dans la carte : le terrain se réduit
  // d'autant (retour de test du 02/12, consignes déplacées au-dessus du terrain).
  const [cuesHeight, setCuesHeight] = useState(0);
  const hasCues = (sequence.cues?.length ?? 0) > 0;
  const exporterRef = useRef<SchemaPngExporterHandle | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const courtWidth = cardSize
    ? fitCourtWidth({
        availableWidth: cardSize.width - CARD_HORIZONTAL_RESERVE,
        availableHeight: cardSize.height - CARD_VERTICAL_RESERVE - (hasCues ? cuesHeight + CARD_GAP : 0),
        aspect: courtDiagramAspect("portrait"),
      })
    : 0;

  async function handleExport() {
    await exporterRef.current?.exportPng();
  }

  const actions = (
    <>
      <Pressable
        onPress={handleExport}
        disabled={isExporting}
        accessibilityRole="button"
        accessibilityLabel="Télécharger le schéma en PNG"
        style={styles.pngButton}
      >
        {isExporting ? (
          <ActivityIndicator size="small" color={SCHEMA_SCREEN_COLORS.accent} />
        ) : (
          <Ionicons name="download-outline" size={16} color={SCHEMA_SCREEN_COLORS.accent} />
        )}
        <Text style={styles.pngText}>PNG</Text>
      </Pressable>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Fermer le schéma" style={styles.closeButton}>
        <Ionicons name="close" size={18} color={SCHEMA_SCREEN_COLORS.title} />
      </Pressable>
    </>
  );

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <StatusBar style="light" />
      <View style={styles.root}>
        <SchemaPngExporter
          ref={exporterRef}
          sequence={sequence}
          playersCount={playersCount}
          exerciseName={exerciseName}
          onExportingChange={setIsExporting}
        />

        <View style={[styles.safe, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <View style={styles.headerWrap}>
            <SchemaHeader sequence={sequence} exerciseName={exerciseName} actions={actions} />
          </View>

          <SchemaCourtCard
            sequence={sequence}
            playersCount={playersCount}
            courtWidth={courtWidth}
            style={styles.card}
            onCuesHeight={(h) => setCuesHeight((prev) => (Math.abs(prev - h) < 0.5 ? prev : h))}
            onLayout={(size) =>
              setCardSize((prev) =>
                prev && prev.width === size.width && prev.height === size.height ? prev : size,
              )
            }
          />

          <Text style={styles.listTitle}>{sequenceListTitle(sequence)}</Text>
          <View style={styles.list}>
            <SequenceShotList sequence={sequence} mode="screen" width={windowWidth} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: SCHEMA_SCREEN_COLORS.background,
  },
  safe: {
    flex: 1,
  },
  headerWrap: {
    paddingTop: 8,
  },
  pngButton: {
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: SCHEMA_SCREEN_COLORS.accentBorder,
    backgroundColor: SCHEMA_SCREEN_COLORS.accentBg,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pngText: {
    fontSize: 13,
    fontFamily: fonts.bodySemiBold,
    color: SCHEMA_SCREEN_COLORS.accent,
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: SCHEMA_SCREEN_COLORS.buttonBorder,
    backgroundColor: SCHEMA_SCREEN_COLORS.buttonBg,
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    flex: 1,
    marginTop: 14,
    marginHorizontal: 12,
  },
  listTitle: {
    marginTop: 14,
    marginBottom: 8,
    paddingHorizontal: LIST_SIDE_PADDING,
    fontSize: 11,
    fontFamily: fonts.bodySemiBold,
    letterSpacing: 0.88,
    textTransform: "uppercase",
    color: SCHEMA_SCREEN_COLORS.listTitle,
  },
  list: {
    paddingBottom: 12,
  },
});
