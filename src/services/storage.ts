import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  syncExerciseDelete,
  syncExerciseUpsert,
  syncPlayerDelete,
  syncPlayerUpsert,
  syncSessionDelete,
  syncSessionUpsert,
} from "@/src/services/entitySync";
import { Session } from "@/src/types/session";
import { Exercise, Player } from "@/src/types/index";
import { parseExerciseSequence } from "@/src/utils/expressEntry";
import { createId } from "@/src/utils/id";

export const SESSIONS_KEY = "badminton_journal_sessions";

async function persistSessions(sessions: Session[]) {
  await AsyncStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
}

export async function getSessions(): Promise<Session[]> {
  const raw = await AsyncStorage.getItem(SESSIONS_KEY);
  if (!raw) {
    return [];
  }

  const sessions = (JSON.parse(raw) as Session[]).map((session) => ({
    ...session,
    matches: session.matches ?? [],
    nextIntention: session.nextIntention ?? "",
    freeNotes: session.freeNotes ?? "",
    exerciseIds: session.exerciseIds ?? [],
  }));
  return sessions.sort(
    (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
  );
}

export async function addSession(session: Session): Promise<void> {
  const sessions = await getSessions();
  const updated = [session, ...sessions].sort(
    (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
  );
  await persistSessions(updated);
  void syncSessionUpsert(session, undefined, "insert");
}

export async function updateSession(id: string, updates: Partial<Session>): Promise<void> {
  const sessions = await getSessions();
  const previous = sessions.find((session) => session.id === id);
  let next: Session | undefined;
  const updated = sessions.map((session) => {
    if (session.id !== id) return session;
    next = { ...session, ...updates };
    return next;
  });
  await persistSessions(updated);
  if (next) {
    void syncSessionUpsert(next, previous?.matches, "update");
  }
}

export async function deleteSession(id: string): Promise<void> {
  const sessions = await getSessions();
  const target = sessions.find((session) => session.id === id);
  await persistSessions(sessions.filter((session) => session.id !== id));
  if (target) {
    void syncSessionDelete(target);
  }
}

export async function getSessionById(id: string): Promise<Session | null> {
  const sessions = await getSessions();
  return sessions.find((session) => session.id === id) ?? null;
}

/**
 * Remplace intégralement les séances stockées (utilisé par l'import de sauvegarde).
 * Ne pousse PAS vers Supabase — hors périmètre de la synchro temps réel
 * (ticket "Synchronisation bidirectionnelle"), qui ne couvre que les écritures
 * unitaires (addSession/updateSession/deleteSession). Un import de sauvegarde
 * restant local-only jusqu'à la prochaine connexion, où runMigration()
 * (src/services/migration.ts) le remontera (il est rejoué à chaque login).
 */
export async function replaceSessions(sessions: Session[]): Promise<void> {
  await persistSessions(sessions);
}

// ─── Exercises ───────────────────────────────────────────────────────────────

export const EXERCISES_KEY = "smashlog_exercises";

function migrateExercise(raw: Partial<Exercise>): Exercise {
  return {
    id: raw.id ?? "",
    createdAt: raw.createdAt ?? new Date().toISOString(),
    name: raw.name ?? "",
    description: raw.description ?? "",
    playersCount: raw.playersCount ?? 2,
    labels: raw.labels ?? [],
    ...(raw.durationMinutes !== undefined && { durationMinutes: raw.durationMinutes }),
    ...(raw.level !== undefined && { level: raw.level }),
    ...(raw.orientation !== undefined && { orientation: raw.orientation }),
    ...(raw.attentionPoints !== undefined && { attentionPoints: raw.attentionPoints }),
    ...(raw.variantEasier !== undefined && { variantEasier: raw.variantEasier }),
    ...(raw.variantHarder !== undefined && { variantHarder: raw.variantHarder }),
    ...(raw.source !== undefined && { source: raw.source }),
    ...(raw.photos !== undefined && { photos: raw.photos }),
    ...withSequence(raw.sequence),
  };
}

/** Séquence relue défensivement : une séquence corrompue est ignorée, pas fatale. */
function withSequence(value: unknown): Pick<Exercise, "sequence"> {
  const sequence = parseExerciseSequence(value);
  return sequence ? { sequence } : {};
}

async function persistExercises(exercises: Exercise[]): Promise<void> {
  await AsyncStorage.setItem(EXERCISES_KEY, JSON.stringify(exercises));
}

export async function getExercises(): Promise<Exercise[]> {
  const raw = await AsyncStorage.getItem(EXERCISES_KEY);
  if (!raw) return [];
  return (JSON.parse(raw) as Partial<Exercise>[]).map(migrateExercise);
}

export async function addExercise(exercise: Exercise): Promise<void> {
  const exercises = await getExercises();
  await persistExercises([...exercises, exercise]);
  void syncExerciseUpsert(exercise, "insert");
}

/**
 * Ajoute plusieurs NOUVEAUX exercices en tête de bibliothèque (import d'un
 * fichier d'exercices, ticket v1.4.1 « Import/export d'exercices »). La liste
 * « Mes exercices » suit l'ordre de stockage : les exercices importés y
 * apparaissent donc en premier. Chaque exercice est poussé vers Supabase
 * comme une création classique. Aucun exercice existant n'est modifié.
 */
export async function addExercises(incoming: Exercise[]): Promise<void> {
  if (incoming.length === 0) return;
  const exercises = await getExercises();
  await persistExercises([...incoming, ...exercises]);
  incoming.forEach((exercise) => {
    void syncExerciseUpsert(exercise, "insert");
  });
}

export async function updateExercise(id: string, updates: Partial<Exercise>): Promise<void> {
  const exercises = await getExercises();
  let next: Exercise | undefined;
  const updated = exercises.map((ex) => {
    if (ex.id !== id) return ex;
    next = { ...ex, ...updates };
    return next;
  });
  await persistExercises(updated);
  if (next) {
    void syncExerciseUpsert(next, "update");
  }
}

export async function deleteExercise(id: string): Promise<void> {
  const exercises = await getExercises();
  await persistExercises(exercises.filter((ex) => ex.id !== id));
  void syncExerciseDelete(id);
}

/**
 * Remplace intégralement les exercices stockés (utilisé par l'import de sauvegarde).
 * Ne pousse pas vers Supabase — cf. commentaire de replaceSessions ci-dessus.
 */
export async function replaceExercises(exercises: Exercise[]): Promise<void> {
  await persistExercises(exercises);
}

export async function getExerciseById(id: string): Promise<Exercise | null> {
  const exercises = await getExercises();
  return exercises.find((ex) => ex.id === id) ?? null;
}

// ─── Custom Labels ────────────────────────────────────────────────────────────

export const CUSTOM_LABELS_KEY = "smashlog_custom_labels";

export async function getCustomLabels(): Promise<string[]> {
  const raw = await AsyncStorage.getItem(CUSTOM_LABELS_KEY);
  if (!raw) return [];
  return JSON.parse(raw) as string[];
}

export async function saveCustomLabels(labels: string[]): Promise<void> {
  await AsyncStorage.setItem(CUSTOM_LABELS_KEY, JSON.stringify(labels));
}

// ─── Sessions ────────────────────────────────────────────────────────────────

// Ne pousse pas vers Supabase — cf. commentaire de replaceSessions ci-dessus.
export async function importSessions(incoming: Session[]): Promise<{ imported: number; skipped: number }> {
  const existing = await getSessions();
  const existingIds = new Set(existing.map((s) => s.id));

  const toAdd = incoming.filter((s) => !existingIds.has(s.id));
  const skipped = incoming.length - toAdd.length;

  if (toAdd.length > 0) {
    const merged = [...existing, ...toAdd].sort(
      (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
    );
    await persistSessions(merged);
  }

  return { imported: toAdd.length, skipped };
}

// ─── Players ─────────────────────────────────────────────────────────────────

export const PLAYERS_KEY = "smashlog_players";
export const PLAYERS_MIGRATION_FLAG = "smashlog_players_migration_done";

async function persistPlayers(players: Player[]): Promise<void> {
  await AsyncStorage.setItem(PLAYERS_KEY, JSON.stringify(players));
}

export async function getPlayers(): Promise<Player[]> {
  const raw = await AsyncStorage.getItem(PLAYERS_KEY);
  if (!raw) return [];
  return JSON.parse(raw) as Player[];
}

export async function addPlayer(player: Player): Promise<void> {
  const players = await getPlayers();
  await persistPlayers([...players, player]);
  void syncPlayerUpsert(player, "insert");
}

export async function updatePlayer(id: string, updates: Partial<Player>): Promise<void> {
  const players = await getPlayers();
  let next: Player | undefined;
  const updated = players.map((p) => {
    if (p.id !== id) return p;
    next = { ...p, ...updates };
    return next;
  });
  await persistPlayers(updated);
  if (next) {
    void syncPlayerUpsert(next, "update");
  }
}

export async function deletePlayer(id: string): Promise<void> {
  const players = await getPlayers();
  await persistPlayers(players.filter((p) => p.id !== id));
  void syncPlayerDelete(id);
}

/**
 * Remplace intégralement les joueurs stockés (utilisé par l'import de sauvegarde).
 * Ne pousse pas vers Supabase — cf. commentaire de replaceSessions ci-dessus.
 */
export async function replacePlayers(players: Player[]): Promise<void> {
  await persistPlayers(players);
}

export async function getPlayerById(id: string): Promise<Player | null> {
  const players = await getPlayers();
  return players.find((p) => p.id === id) ?? null;
}

/**
 * Propage le nouveau nom d'un joueur dans toutes les sessions qui le référencent.
 * À appeler APRÈS updatePlayer(), afin que getPlayers() retourne déjà le nom à jour.
 */
export async function renamePlayerInSessions(playerId: string, newName: string): Promise<void> {
  const [sessions, allPlayers] = await Promise.all([getSessions(), getPlayers()]);

  // Carte id → nom (le nouveau nom est déjà présent car updatePlayer() a été appelé avant)
  const nameMap = new Map(allPlayers.map((p) => [p.id, p.name]));
  // Sécurité : on s'assure que le nouveau nom est bien présent même si le cache est légèrement en retard
  nameMap.set(playerId, newName);

  for (const session of sessions) {
    if (!session.matches?.length) continue;

    let sessionChanged = false;
    const updatedMatches = session.matches.map((match) => {
      let updated = { ...match };
      let changed = false;

      // Adversaire(s) ─ double/mixte : on reconstruit la chaîne à partir de tous les ids
      if (match.adversaireIds?.includes(playerId)) {
        const names = match.adversaireIds
          .map((id) => nameMap.get(id))
          .filter((n): n is string => Boolean(n));
        if (names.length > 0) {
          updated.adversaire = names.join(" / ");
          changed = true;
        }
      } else if (match.adversaireId === playerId) {
        // Simple : un seul adversaire
        updated.adversaire = newName;
        changed = true;
      }

      // Partenaire
      if (match.partenaireId === playerId) {
        updated.partenaire = newName;
        changed = true;
      }

      if (changed) sessionChanged = true;
      return updated;
    });

    if (sessionChanged) {
      await updateSession(session.id, { matches: updatedMatches });
    }
  }
}

export async function migratePlayersFromMatches(): Promise<void> {
  const alreadyDone = await AsyncStorage.getItem(PLAYERS_MIGRATION_FLAG);
  if (alreadyDone) return;

  const sessions = await getSessions();
  const players = await getPlayers();

  // Index des joueurs existants par nom normalisé
  const playersByNorm = new Map<string, Player>(
    players.map((p) => [p.name.trim().toLowerCase(), p]),
  );

  function findOrCreatePlayer(name: string): Player {
    const norm = name.trim().toLowerCase();
    if (playersByNorm.has(norm)) {
      return playersByNorm.get(norm)!;
    }
    const newPlayer: Player = {
      id: createId(),
      createdAt: new Date().toISOString(),
      name: name.trim(),
    };
    playersByNorm.set(norm, newPlayer);
    return newPlayer;
  }

  let sessionsChanged = false;

  const updatedSessions = sessions.map((session) => {
    if (!session.matches || session.matches.length === 0) return session;

    let matchesChanged = false;
    const updatedMatches = session.matches.map((match) => {
      let updated = { ...match };
      let changed = false;

      if (match.adversaire?.trim() && !match.adversaireId) {
        const player = findOrCreatePlayer(match.adversaire);
        updated.adversaireId = player.id;
        changed = true;
      }

      if (match.partenaire?.trim() && !match.partenaireId) {
        const player = findOrCreatePlayer(match.partenaire);
        updated.partenaireId = player.id;
        changed = true;
      }

      if (changed) matchesChanged = true;
      return updated;
    });

    if (matchesChanged) {
      sessionsChanged = true;
      return { ...session, matches: updatedMatches };
    }
    return session;
  });

  // Persiste les nouveaux joueurs créés pendant la migration
  const allPlayers = Array.from(playersByNorm.values());
  await persistPlayers(allPlayers);

  // Persiste les sessions mises à jour uniquement si nécessaire
  if (sessionsChanged) {
    for (const session of updatedSessions) {
      const original = sessions.find((s) => s.id === session.id);
      if (original !== session) {
        await updateSession(session.id, { matches: session.matches });
      }
    }
  }

  await AsyncStorage.setItem(PLAYERS_MIGRATION_FLAG, "true");
}
