import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

import { DEFAULT_LABELS } from "@/src/data/exerciseData";
import { BACKUP_APP_ID, getAppVersion } from "@/src/services/backup";
import { addExercises, getCustomLabels, getExercises, saveCustomLabels } from "@/src/services/storage";
import { Exercise } from "@/src/types/index";
import {
  ExerciseFileParseResult,
  ImportCandidate,
  buildExerciseFile,
  exerciseFileName,
  missingCustomLabels,
  parseExerciseFile,
  prepareImportedExercises,
} from "@/src/utils/exerciseTransfer";
import { createId } from "@/src/utils/id";

/**
 * Import/export d'exercices (ticket v1.4.1 « Import/export d'exercices ») :
 * écriture du fichier et feuille de partage, sélecteur de fichier, création
 * des exercices importés. Les règles (format, validation, dédoublonnage)
 * sont des fonctions pures dans src/utils/exerciseTransfer.ts.
 *
 * Réutilise les briques du backup des Réglages (appId, version de l'app)
 * sans le modifier : un fichier d'exercices se distingue d'un backup par
 * `meta.type = "exercises"`.
 */

export type ExerciseTransferResult = { status: "success" } | { status: "unavailable" } | { status: "error"; error: unknown };

/**
 * Génère smashlog-exercice-[slug].json dans le cache et ouvre la feuille de
 * partage native (WhatsApp, mail, AirDrop…).
 */
export async function shareExerciseFileAsync(exercise: Exercise): Promise<ExerciseTransferResult> {
  try {
    if (!(await Sharing.isAvailableAsync()) || !FileSystem.cacheDirectory) return { status: "unavailable" };
    const file = buildExerciseFile([exercise], {
      appId: BACKUP_APP_ID,
      appVersion: getAppVersion(),
      exportedAt: new Date().toISOString(),
    });
    const fileUri = `${FileSystem.cacheDirectory}${exerciseFileName(exercise.name)}`;
    await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(file, null, 2), {
      encoding: FileSystem.EncodingType.UTF8,
    });
    await Sharing.shareAsync(fileUri, {
      dialogTitle: "Partager l'exercice",
      mimeType: "application/json",
      UTI: "public.json",
    });
    return { status: "success" };
  } catch (error) {
    console.warn("[exerciseTransfer] export impossible", error);
    return { status: "error", error };
  }
}

export type PickExerciseFileResult =
  | { status: "canceled" }
  | { status: "invalid_json" }
  | { status: "parsed"; result: ExerciseFileParseResult };

/**
 * Ouvre le sélecteur de fichiers et valide le fichier choisi. Types JSON,
 * avec repli large : un fichier reçu par WhatsApp ou mail perd souvent son
 * type JSON (iOS : public.data ; Android : octet-stream / texte).
 */
export async function pickExerciseFileAsync(): Promise<PickExerciseFileResult> {
  const result = await DocumentPicker.getDocumentAsync({
    type:
      Platform.OS === "ios"
        ? ["public.json", "application/json", "public.data"]
        : ["application/json", "text/json", "text/plain", "application/octet-stream"],
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets || result.assets.length === 0) return { status: "canceled" };

  const raw = await FileSystem.readAsStringAsync(result.assets[0].uri, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: "invalid_json" };
  }
  return { status: "parsed", result: parseExerciseFile(parsed, BACKUP_APP_ID) };
}

/**
 * Crée les exercices confirmés comme NOUVEAUX exercices (nouvel id, date de
 * création = maintenant), en tête de bibliothèque, avec la synchro Supabase
 * habituelle. Ajoute aux labels personnalisés ceux que l'utilisateur ne
 * connaît pas encore. Ne modifie aucun exercice existant.
 */
export async function importExercisesAsync(candidates: readonly ImportCandidate[]): Promise<Exercise[]> {
  const [existing, customLabels] = await Promise.all([getExercises(), getCustomLabels()]);
  const createdAt = new Date().toISOString();
  const exercises = prepareImportedExercises(
    candidates,
    existing.map((e) => e.name),
    [...DEFAULT_LABELS, ...customLabels],
    () => ({ id: createId(), createdAt }),
  );

  const newLabels = missingCustomLabels(exercises, DEFAULT_LABELS, customLabels);
  if (newLabels.length > 0) await saveCustomLabels([...customLabels, ...newLabels]);
  await addExercises(exercises);
  return exercises;
}
