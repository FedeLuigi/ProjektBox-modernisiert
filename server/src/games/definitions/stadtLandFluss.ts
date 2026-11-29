import crypto from 'node:crypto';
import type {
  EvaluatedAnswer,
  StadtLandFlussMove,
  StadtLandFlussPreset,
  StadtLandFlussState,
  StadtLandFlussTheme,
} from '@projektbox/shared/types';
import {
  CHOOSE_CATEGORIES_DURATION_SEC,
  getPresetCategories,
  isValidSlfAnswerDraft,
  normalizeSlfAnswerText,
  normalizeSlfCategories,
  normalizeSlfComparisonKey,
  PLAYABLE_SLF_LETTERS,
  REVIEW_DURATION_SEC,
  SLF_MIN_CUSTOM_CATEGORIES,
  STADT_LAND_FLUSS_PRESETS,
  startsWithLetter,
} from '@projektbox/shared/utils';
import { MultiplayerGameDefinition, Player } from '../../types/multiplayer.js';

export {
  STADT_LAND_FLUSS_PRESETS,
  type StadtLandFlussPreset,
  type EvaluatedAnswer,
  type StadtLandFlussState,
  type StadtLandFlussMove,
};

const CLOCK_SKEW_GRACE_MS = 1_500;
const ROUND_OVER_DURATION_MS = 4_000;
const POINTS_SOLO = 20;
const POINTS_UNIQUE = 10;
const POINTS_DUPLICATE = 5;

const VALID_THEMES = new Set<StadtLandFlussTheme>([
  'studio-open',
  'klassik-papier',
  'neon-quizshow',
  'minimal-editorial',
]);

type MoveResult = {
  valid: boolean;
  error?: string;
  state: StadtLandFlussState;
};

/** Liefert alle aktiven, nicht-ausgeschiedenen Spieler ohne TV-Bildschirm. */
function getActiveHumanPlayers(players: Player[]): Player[] {
  return players.filter(
    (p) => !p.isTvScreen && !p.eliminated && p.connectionState !== 'offline'
  );
}

/** Erstellt eine Map pro Spieler-ID mit einem frisch erzeugten Startwert. */
function createPlayerMap<T>(players: Player[], buildValue: () => T): Record<string, T> {
  return Object.fromEntries(players.map((p) => [p.id, buildValue()]));
}

/** Erzeugt die zurückgesetzten Runden-Felder für Wahl- und Schreibphase. */
function createRoundResetFields(players: Player[]) {
  return {
    answers: createPlayerMap<Record<string, string>>(players, () => ({})),
    filledCounts: createPlayerMap(players, () => 0),
    submittedPlayerIds: [] as string[],
    stoppedByPlayerName: undefined as string | undefined,
    rejectVotes: {} as Record<string, Record<string, string[]>>,
    evaluated: {} as Record<string, Record<string, EvaluatedAnswer>>,
    roundScores: createPlayerMap(players, () => 0),
    reviewReadyIds: [] as string[],
  };
}

function resolveTheme(rawTheme: unknown): StadtLandFlussTheme {
  if (typeof rawTheme === 'string' && VALID_THEMES.has(rawTheme as StadtLandFlussTheme)) {
    return rawTheme as StadtLandFlussTheme;
  }
  return 'studio-open';
}

function pickNextLetter(usedLetters: string[]): string {
  const usedSet = new Set(usedLetters);
  const available = PLAYABLE_SLF_LETTERS.filter((letter) => !usedSet.has(letter));
  const pool = available.length > 0 ? available : PLAYABLE_SLF_LETTERS;
  return pool[crypto.randomInt(pool.length)];
}

/** Bestimmt reihum den Spieler, der in dieser Runde die Kategorien wählen darf. */
function resolveCategoryChooser(
  players: Player[],
  round: number,
  starterId?: string,
  previousChooserId?: string | null
): Player | null {
  const active = getActiveHumanPlayers(players);
  const eligible = active.length > 0 ? active : players.filter((p) => !p.isTvScreen);
  if (eligible.length === 0) return null;

  if (previousChooserId) {
    const prevIdx = eligible.findIndex((p) => p.id === previousChooserId);
    if (prevIdx >= 0) {
      return eligible[(prevIdx + 1) % eligible.length];
    }
  }

  const offset = Math.max(0, round - 1);
  if (starterId) {
    const startIdx = eligible.findIndex((p) => p.id === starterId);
    if (startIdx >= 0) {
      return eligible[(startIdx + offset) % eligible.length];
    }
  }

  return eligible[offset % eligible.length];
}

function startChoosingCategoriesPhase(
  state: StadtLandFlussState,
  players: Player[],
  round: number,
  chooser: Player | null,
  now = Date.now()
): StadtLandFlussState {
  const chooserId = chooser?.id || state.categoryChooserId || state.currentTurn;
  const chooserName = chooser?.name || state.categoryChooserName || players[0]?.name;

  return {
    ...state,
    round,
    currentTurn: chooserId,
    categoryChooserId: chooserId,
    categoryChooserName: chooserName,
    letter: '',
    phase: 'choosing_categories',
    phaseEndsAt: now + CHOOSE_CATEGORIES_DURATION_SEC * 1000,
    ...createRoundResetFields(players),
  };
}

function startWritingPhase(
  state: StadtLandFlussState,
  players: Player[],
  categories: string[],
  now = Date.now()
): StadtLandFlussState {
  const nextLetter = pickNextLetter(state.usedLetters);
  return {
    ...state,
    categories,
    letter: nextLetter,
    usedLetters: [...state.usedLetters, nextLetter],
    phase: 'writing',
    phaseEndsAt: now + state.roundDuration * 1000,
    ...createRoundResetFields(players),
  };
}

function sanitizeAnswersForPlayer(
  rawAnswers: unknown,
  categories: string[]
): Record<string, string> {
  const source =
    rawAnswers && typeof rawAnswers === 'object' ? (rawAnswers as Record<string, unknown>) : {};
  const sanitized: Record<string, string> = {};
  for (const cat of categories) {
    sanitized[cat] = normalizeSlfAnswerText(source[cat]);
  }
  return sanitized;
}

/**
 * Zählt ausgefüllte Kategorien anhand bereinigter alphanumerischer Zeichen (>= 2).
 * Verhindert, dass einzelne Buchstaben mit Satzzeichen (z. B. "B!") für STOPP zählen.
 */
function countFilledAnswers(answers: Record<string, string>, categories: string[]): number {
  let count = 0;
  for (const cat of categories) {
    const text = normalizeSlfAnswerText(answers[cat]);
    if (normalizeSlfComparisonKey(text).length >= 2) {
      count += 1;
    }
  }
  return count;
}

/**
 * Bewertet alle Antworten pro Kategorie:
 * - 20 Punkte: Einzige gültige Antwort in dieser Kategorie
 * - 10 Punkte: Gültig und einzigartig (mindestens ein weiterer gültiger Begriff)
 * - 5 Punkte: Mehrfachnennung (identischer Vergleichsschlüssel bei >= 2 Spielern)
 * - 0 Punkte: Leer, < 2 alphanumerische Zeichen, falscher Anfangsbuchstabe oder Veto
 */
function evaluateRoundAnswers(params: {
  players: Player[];
  categories: string[];
  letter: string;
  answers: Record<string, Record<string, string>>;
  rejectVotes: Record<string, Record<string, string[]>>;
}): {
  evaluated: Record<string, Record<string, EvaluatedAnswer>>;
  roundScores: Record<string, number>;
} {
  const { players, categories, letter, answers, rejectVotes } = params;
  const evaluated: Record<string, Record<string, EvaluatedAnswer>> = {};
  const roundScores = createPlayerMap(players, () => 0);

  const otherPlayerCount = Math.max(1, players.length - 1);
  const rejectThreshold = Math.max(1, Math.ceil(otherPlayerCount / 2));

  for (const cat of categories) {
    evaluated[cat] = {};
    const catVotes = rejectVotes[cat] || {};
    const validCandidates: Array<{ playerId: string; text: string; key: string }> = [];

    for (const player of players) {
      const text = normalizeSlfAnswerText(answers[player.id]?.[cat]);
      const votes = catVotes[player.id] || [];
      const rejectedByVote = votes.length >= rejectThreshold;

      if (!text) {
        evaluated[cat][player.id] = {
          text: '',
          valid: false,
          rejected: false,
          points: 0,
          reason: 'Leer',
        };
        continue;
      }

      if (normalizeSlfComparisonKey(text).length < 2) {
        evaluated[cat][player.id] = {
          text,
          valid: false,
          rejected: false,
          points: 0,
          reason: 'Zu kurz',
        };
        continue;
      }

      if (!startsWithLetter(text, letter) || !isValidSlfAnswerDraft(text, letter)) {
        evaluated[cat][player.id] = {
          text,
          valid: false,
          rejected: false,
          points: 0,
          reason: `Nicht mit ${letter}`,
        };
        continue;
      }

      if (rejectedByVote) {
        evaluated[cat][player.id] = {
          text,
          valid: false,
          rejected: true,
          points: 0,
          reason: 'Abgelehnt',
        };
        continue;
      }

      validCandidates.push({
        playerId: player.id,
        text,
        key: normalizeSlfComparisonKey(text),
      });
    }

    const keyCounts = new Map<string, number>();
    for (const candidate of validCandidates) {
      keyCounts.set(candidate.key, (keyCounts.get(candidate.key) || 0) + 1);
    }

    for (const candidate of validCandidates) {
      const occurrences = keyCounts.get(candidate.key) || 1;
      const isDuplicate = occurrences > 1;
      const isSolo = !isDuplicate && validCandidates.length === 1;
      const points = isDuplicate ? POINTS_DUPLICATE : isSolo ? POINTS_SOLO : POINTS_UNIQUE;
      const reason = isDuplicate ? 'Doppelt' : isSolo ? 'Solo-Wort' : 'Einzigartig';

      evaluated[cat][candidate.playerId] = {
        text: candidate.text,
        valid: true,
        rejected: false,
        points,
        reason,
      };
      roundScores[candidate.playerId] = (roundScores[candidate.playerId] || 0) + points;
    }
  }

  return { evaluated, roundScores };
}

function transitionToReview(
  state: StadtLandFlussState,
  players: Player[],
  stoppedByPlayerName?: string
): StadtLandFlussState {
  const { evaluated, roundScores } = evaluateRoundAnswers({
    players,
    categories: state.categories,
    letter: state.letter,
    answers: state.answers,
    rejectVotes: state.rejectVotes,
  });

  return {
    ...state,
    phase: 'review',
    phaseEndsAt: Date.now() + REVIEW_DURATION_SEC * 1000,
    stoppedByPlayerName: stoppedByPlayerName ?? state.stoppedByPlayerName,
    evaluated,
    roundScores,
    reviewReadyIds: [],
  };
}

function finalizeReviewToRoundOver(state: StadtLandFlussState): StadtLandFlussState {
  const updatedScores = { ...state.scores };
  for (const [pid, pts] of Object.entries(state.roundScores)) {
    updatedScores[pid] = (updatedScores[pid] || 0) + pts;
  }

  return {
    ...state,
    scores: updatedScores,
    phase: 'round_over',
    phaseEndsAt: Date.now() + ROUND_OVER_DURATION_MS,
  };
}

function finalizeOverallGame(state: StadtLandFlussState): StadtLandFlussState {
  let topScore = -1;
  let winnerId: string | null = null;
  let isTie = false;

  for (const [pid, score] of Object.entries(state.scores)) {
    if (score > topScore) {
      topScore = score;
      winnerId = pid;
      isTie = false;
    } else if (score === topScore && score > 0) {
      isTie = true;
    }
  }

  const isDraw = isTie || topScore <= 0;

  return {
    ...state,
    status: isDraw ? 'draw' : 'won',
    winnerId: isDraw ? null : winnerId,
    phase: 'game_over',
  };
}

function applySetCategories(
  state: StadtLandFlussState,
  players: Player[],
  playerId: string,
  categories: string[]
): MoveResult {
  if (state.phase !== 'choosing_categories') {
    return { valid: true, state };
  }
  if (state.categoryChooserId && state.categoryChooserId !== playerId) {
    return { valid: false, error: 'Gerade wählt ein anderer Spieler die Kategorien.', state };
  }

  const cleaned = normalizeSlfCategories(categories);
  if (cleaned.length < SLF_MIN_CUSTOM_CATEGORIES) {
    return {
      valid: false,
      error: `Bitte mindestens ${SLF_MIN_CUSTOM_CATEGORIES} eindeutige Kategorien (je 2–28 Zeichen) eingeben.`,
      state,
    };
  }

  return {
    valid: true,
    state: startWritingPhase(state, players, cleaned),
  };
}

function applySaveDraft(
  state: StadtLandFlussState,
  playerId: string,
  rawAnswers: Record<string, string>
): MoveResult {
  if (state.phase !== 'writing' || state.submittedPlayerIds.includes(playerId)) {
    return { valid: true, state };
  }

  const cleaned = sanitizeAnswersForPlayer(rawAnswers, state.categories);
  const filled = countFilledAnswers(cleaned, state.categories);

  return {
    valid: true,
    state: {
      ...state,
      answers: {
        ...state.answers,
        [playerId]: cleaned,
      },
      filledCounts: {
        ...state.filledCounts,
        [playerId]: filled,
      },
    },
  };
}

function applySubmitRound(
  state: StadtLandFlussState,
  players: Player[],
  player: Player,
  rawAnswers: Record<string, string>,
  triggerStop?: boolean
): MoveResult {
  if (state.phase !== 'writing' || state.submittedPlayerIds.includes(player.id)) {
    return { valid: true, state };
  }

  if (triggerStop && !state.stopButtonEnabled) {
    return { valid: false, error: 'Der Stopp-Knopf ist in den Optionen deaktiviert.', state };
  }

  const cleaned = sanitizeAnswersForPlayer(rawAnswers, state.categories);
  const filled = countFilledAnswers(cleaned, state.categories);

  if (triggerStop && filled < state.categories.length) {
    return {
      valid: false,
      error: 'Für STOPP müssen zuerst alle Kategorien (mind. 2 Zeichen) ausgefüllt sein.',
      state,
    };
  }

  const nextSubmitted = state.submittedPlayerIds.includes(player.id)
    ? state.submittedPlayerIds
    : [...state.submittedPlayerIds, player.id];

  const updated: StadtLandFlussState = {
    ...state,
    answers: {
      ...state.answers,
      [player.id]: cleaned,
    },
    filledCounts: {
      ...state.filledCounts,
      [player.id]: filled,
    },
    submittedPlayerIds: nextSubmitted,
  };

  const activeHumans = getActiveHumanPlayers(players);
  const participants = activeHumans.length > 0 ? activeHumans : players;
  const allSubmitted = participants.every((p) => nextSubmitted.includes(p.id));

  if (triggerStop || allSubmitted) {
    return {
      valid: true,
      state: transitionToReview(updated, players, triggerStop ? player.name : undefined),
    };
  }

  return { valid: true, state: updated };
}

function applyTimeUp(state: StadtLandFlussState, players: Player[]): MoveResult {
  if (Date.now() < state.phaseEndsAt - CLOCK_SKEW_GRACE_MS) {
    return { valid: true, state };
  }

  if (state.phase === 'choosing_categories') {
    const fallbackCategories = getPresetCategories(state.categoryPreset).categories;
    return {
      valid: true,
      state: startWritingPhase(state, players, fallbackCategories),
    };
  }

  if (state.phase === 'writing') {
    return {
      valid: true,
      state: transitionToReview(state, players),
    };
  }

  if (state.phase === 'review') {
    return {
      valid: true,
      state: finalizeReviewToRoundOver(state),
    };
  }

  return { valid: true, state };
}

function applyToggleVote(
  state: StadtLandFlussState,
  players: Player[],
  playerId: string,
  category: string,
  targetPlayerId: string
): MoveResult {
  if (state.phase !== 'review') {
    return { valid: false, error: 'Abstimmen ist nur in der Auswertungsphase möglich.', state };
  }
  if (!state.categories.includes(category)) {
    return { valid: false, error: 'Unbekannte Kategorie.', state };
  }
  if (targetPlayerId === playerId) {
    return { valid: false, error: 'Du kannst nicht gegen deine eigene Antwort stimmen.', state };
  }
  if (!players.some((p) => p.id === targetPlayerId)) {
    return { valid: false, error: 'Zielspieler nicht gefunden.', state };
  }

  const targetText = normalizeSlfAnswerText(state.answers[targetPlayerId]?.[category]);
  if (!isValidSlfAnswerDraft(targetText, state.letter)) {
    return { valid: true, state };
  }

  const catVotes = { ...state.rejectVotes[category] };
  const currentVoters = catVotes[targetPlayerId] || [];
  catVotes[targetPlayerId] = currentVoters.includes(playerId)
    ? currentVoters.filter((id) => id !== playerId)
    : [...currentVoters, playerId];

  const nextRejectVotes = {
    ...state.rejectVotes,
    [category]: catVotes,
  };

  const { evaluated, roundScores } = evaluateRoundAnswers({
    players,
    categories: state.categories,
    letter: state.letter,
    answers: state.answers,
    rejectVotes: nextRejectVotes,
  });

  return {
    valid: true,
    state: {
      ...state,
      rejectVotes: nextRejectVotes,
      evaluated,
      roundScores,
      // Bei geänderter Abstimmung Bestätigungen zurücksetzen, damit alle das Ergebnis sehen
      reviewReadyIds: [],
    },
  };
}

function applyReviewReady(
  state: StadtLandFlussState,
  players: Player[],
  playerId: string
): MoveResult {
  if (state.phase !== 'review') {
    return { valid: true, state };
  }

  const nextReady = state.reviewReadyIds.includes(playerId)
    ? state.reviewReadyIds
    : [...state.reviewReadyIds, playerId];

  const updated: StadtLandFlussState = {
    ...state,
    reviewReadyIds: nextReady,
  };

  const activeHumans = getActiveHumanPlayers(players);
  const participants = activeHumans.length > 0 ? activeHumans : players;
  if (participants.every((p) => nextReady.includes(p.id))) {
    return {
      valid: true,
      state: finalizeReviewToRoundOver(updated),
    };
  }

  return { valid: true, state: updated };
}

function applyNextRound(state: StadtLandFlussState, players: Player[]): MoveResult {
  if (state.phase !== 'round_over') {
    return { valid: true, state };
  }

  const nextRound = state.round + 1;
  if (nextRound > state.maxRounds) {
    return {
      valid: true,
      state: finalizeOverallGame(state),
    };
  }

  if (state.customWordsEnabled) {
    const nextChooser = resolveCategoryChooser(
      players,
      nextRound,
      undefined,
      state.categoryChooserId
    );
    return {
      valid: true,
      state: startChoosingCategoriesPhase(state, players, nextRound, nextChooser),
    };
  }

  return {
    valid: true,
    state: startWritingPhase({ ...state, round: nextRound }, players, state.categories),
  };
}

export const stadtLandFlussGame: MultiplayerGameDefinition<
  StadtLandFlussState,
  StadtLandFlussMove
> = {
  id: 'stadt-land-fluss',
  title: 'Stadt, Land, Fluss',
  minPlayers: 2,
  maxPlayers: 8,

  initGameState(
    players: Player[],
    starterId?: string,
    settings?: Record<string, any>
  ): StadtLandFlussState {
    if (players.length < 2) {
      throw new Error('Stadt, Land, Fluss benötigt mindestens 2 Spieler.');
    }

    const rounds =
      typeof settings?.rounds === 'number' && Number.isFinite(settings.rounds) && settings.rounds >= 1
        ? settings.rounds
        : 3;
    const roundDuration =
      typeof settings?.roundDuration === 'number' &&
      Number.isFinite(settings.roundDuration) &&
      settings.roundDuration > 0
        ? settings.roundDuration
        : 60;
    const stopButtonEnabled = settings?.stopButtonEnabled !== false;
    const customWordsEnabled = settings?.customWordsEnabled === true;
    const { presetKey, categories } = getPresetCategories(settings?.categoryPreset);
    const theme = resolveTheme(settings?.theme);
    const now = Date.now();
    const firstTurn =
      starterId && players.some((p) => p.id === starterId) ? starterId : players[0].id;

    const baseState: StadtLandFlussState = {
      gameId: 'stadt-land-fluss',
      currentTurn: firstTurn,
      status: 'playing',
      winnerId: null,
      startedAt: now,
      round: 1,
      maxRounds: rounds,
      roundDuration,
      stopButtonEnabled,
      customWordsEnabled,
      categoryPreset: presetKey,
      theme,
      categories,
      letter: '',
      usedLetters: [],
      phase: 'writing',
      phaseEndsAt: now,
      ...createRoundResetFields(players),
      scores: createPlayerMap(players, () => 0),
    };

    if (customWordsEnabled) {
      const chooser = resolveCategoryChooser(players, 1, firstTurn);
      return startChoosingCategoriesPhase(baseState, players, 1, chooser, now);
    }

    return startWritingPhase(baseState, players, categories, now);
  },

  validateAndApplyMove({ state, players, playerId, move }) {
    if (state.status !== 'playing') {
      return { valid: false, error: 'Das Spiel ist bereits beendet.', state };
    }

    const player = players.find((p) => p.id === playerId);
    if (!player) {
      return { valid: false, error: 'Spieler ist nicht aktiv.', state };
    }

    switch (move.type) {
      case 'set_categories':
        return applySetCategories(state, players, playerId, move.categories);
      case 'save_draft':
        return applySaveDraft(state, playerId, move.answers);
      case 'submit_round':
        return applySubmitRound(state, players, player, move.answers, move.triggerStop);
      case 'time_up':
        return applyTimeUp(state, players);
      case 'toggle_vote':
        return applyToggleVote(state, players, playerId, move.category, move.targetPlayerId);
      case 'review_ready':
        return applyReviewReady(state, players, playerId);
      case 'next_round':
        return applyNextRound(state, players);
      default:
        return { valid: false, error: 'Unbekannter Spielzug.', state };
    }
  },

  onPlayerLeave(state, leavingPlayerId, remainingPlayers) {
    const activePlayers = getActiveHumanPlayers(remainingPlayers);

    if (activePlayers.length < 2) {
      let winnerId = activePlayers[0]?.id || null;
      if (!winnerId && state.scores) {
        const sorted = Object.entries(state.scores).sort((a, b) => b[1] - a[1]);
        winnerId = sorted[0]?.[0] || null;
      }
      return {
        ...state,
        status: 'won',
        winnerId,
        phase: 'game_over',
      };
    }

    if (state.phase === 'choosing_categories') {
      if (!state.categoryChooserId || state.categoryChooserId === leavingPlayerId) {
        const nextChooser = resolveCategoryChooser(activePlayers, state.round);
        if (nextChooser) {
          return {
            ...state,
            currentTurn: nextChooser.id,
            categoryChooserId: nextChooser.id,
            categoryChooserName: nextChooser.name,
            phaseEndsAt: Date.now() + CHOOSE_CATEGORIES_DURATION_SEC * 1000,
          };
        }
      }
      return state;
    }

    if (state.phase === 'writing') {
      if (activePlayers.every((p) => state.submittedPlayerIds.includes(p.id))) {
        return transitionToReview(state, activePlayers);
      }
      return state;
    }

    if (state.phase === 'review') {
      const { evaluated, roundScores } = evaluateRoundAnswers({
        players: activePlayers,
        categories: state.categories,
        letter: state.letter,
        answers: state.answers,
        rejectVotes: state.rejectVotes,
      });
      const updated = { ...state, evaluated, roundScores };
      if (activePlayers.every((p) => updated.reviewReadyIds.includes(p.id))) {
        return finalizeReviewToRoundOver(updated);
      }
      return updated;
    }

    return state;
  },
};
