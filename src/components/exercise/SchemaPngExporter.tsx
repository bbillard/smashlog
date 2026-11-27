import * as FileSystem from "expo-file-system/legacy";
import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Alert, Platform, StyleSheet, View } from "react-native";
import { captureRef } from "react-native-view-shot";

import { SchemaExportView } from "@/src/components/exercise/SchemaExportView";
import { shareImageAsync } from "@/src/services/sharing";
import { ExerciseSequence } from "@/src/types/index";
import { exportCaptureSize, exportFileName } from "@/src/utils/diagramLayout";

export interface SchemaPngExporterHandle {
  /** Capture la vue d'export et ouvre la feuille de partage. */
  exportPng: () => Promise<void>;
}

interface SchemaPngExporterProps {
  exerciseName: string;
  sequence: ExerciseSequence;
  playersCount: number;
  onExportingChange?: (isExporting: boolean) => void;
}

function ensureFileUri(uri: string) {
  return uri.startsWith("file://") ? uri : `file://${uri}`;
}

/**
 * Export PNG du schéma (ticket « Schéma exercice — UI plein écran… ») : la
 * vue dédiée SchemaExportView est rendue hors écran, capturée à 1080 px de
 * large, renommée smashlog-schema-[slug].png puis proposée via la feuille de
 * partage native.
 *
 * Extrait de la vue plein écran pour être aussi déclenché depuis le bouton
 * « Partager » de la fiche exercice (entrée « Image du schéma », ticket
 * « Import/export d'exercices »). Le composant ne rend rien de visible : le
 * parent l'appelle via sa ref (exportPng).
 */
export const SchemaPngExporter = forwardRef<SchemaPngExporterHandle, SchemaPngExporterProps>(
  function SchemaPngExporter({ exerciseName, sequence, playersCount, onExportingChange }, ref) {
    const exportRef = useRef<View | null>(null);
    const [exportSize, setExportSize] = useState<{ width: number; height: number } | null>(null);
    const isExportingRef = useRef(false);

    useImperativeHandle(
      ref,
      () => ({
        async exportPng() {
          if (isExportingRef.current) return;
          if (Platform.OS === "web") {
            Alert.alert(
              "Export non disponible sur le web",
              "L'export PNG du schéma est réservé à l'application mobile pour l'instant.",
            );
            return;
          }
          isExportingRef.current = true;
          onExportingChange?.(true);
          try {
            if (!exportRef.current || !exportSize) throw new Error("export_view_not_ready");
            const captured = await captureRef(exportRef, {
              format: "png",
              quality: 1,
              result: "tmpfile",
              ...exportCaptureSize(exportSize),
            });
            let uri = ensureFileUri(captured);
            if (FileSystem.cacheDirectory) {
              // Nom de fichier lisible dans la feuille de partage.
              const target = `${FileSystem.cacheDirectory}${exportFileName(exerciseName)}`;
              await FileSystem.deleteAsync(target, { idempotent: true });
              await FileSystem.copyAsync({ from: uri, to: target });
              uri = target;
            }
            await shareImageAsync(uri, "Partager le schéma de l'exercice");
          } catch {
            Alert.alert("Export indisponible", "Impossible d'exporter le schéma pour le moment.");
          } finally {
            isExportingRef.current = false;
            onExportingChange?.(false);
          }
        },
      }),
      [exerciseName, exportSize, onExportingChange],
    );

    return (
      // Vue d'export hors écran : jamais visible ni lue par les lecteurs d'écran.
      <View
        style={styles.offscreen}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <SchemaExportView
          ref={exportRef}
          sequence={sequence}
          playersCount={playersCount}
          exerciseName={exerciseName}
          onLayout={setExportSize}
        />
      </View>
    );
  },
);

const styles = StyleSheet.create({
  offscreen: {
    position: "absolute",
    top: 0,
    left: -10000,
  },
});
