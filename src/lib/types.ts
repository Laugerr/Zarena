import type { GeoRegion } from "./regions";

/** Represents a player in a room */
export type Player = {
  id: string;
  name: string;
  score: number;
  hasGuessedCorrectly: boolean;
  /** false while the player is disconnected but still inside the reconnect grace period */
  connected: boolean;
};

/** GeoGuess: place a pin, name the country, or keep naming countries until you get one wrong */
export type GeoMode = "pin" | "country" | "streak";

/** Room settings configured by the host */
export type RoomSettings = {
  maxPlayers: number;
  language: "en";
  drawTime: number;
  rounds: number;
  gameMode: "draw" | "geo";
  wordCount: number;
  hints: number;
  geoTime: number;
  geoRegion: GeoRegion;
  geoMode: GeoMode;
  useCustomWords: boolean;
  customWords: string; // comma or newline separated
  selectedCategories: string[]; // empty = all categories
};

export const DEFAULT_SETTINGS: RoomSettings = {
  maxPlayers: 8,
  language: "en",
  drawTime: 60,
  rounds: 3,
  gameMode: "draw",
  wordCount: 3,
  hints: 2,
  geoTime: 60,
  geoRegion: "world",
  geoMode: "pin",
  useCustomWords: false,
  customWords: "",
  selectedCategories: [],
};

/** Game phase */
export type GamePhase = "lobby" | "picking" | "drawing" | "roundEnd" | "gameEnd" | "geoGuessing" | "geoResults";

/** A single drawing stroke */
export type Stroke = {
  points: { x: number; y: number }[];
  color: string;
  size: number;
  fill?: boolean; // if true, flood-fill at points[0]
};

/** Emojis players can send while watching a drawing */
export const REACTIONS = ["😂", "🔥", "👏", "😍", "🤔", "😱"] as const;
export type Reaction = (typeof REACTIONS)[number];

/** Extra points earned in one Draw & Guess turn */
export type TurnBonus = {
  kind: "first" | "streak" | "clear";
  points: number;
  /** "streak" only: how many words in a row */
  streak?: number;
};

/** Fun end-of-game award; `value` is what earned it (seconds, words, near misses…) */
export type PlayerTitle = {
  playerId: string;
  kind: "fastest" | "picasso" | "streak" | "close";
  value: number;
};

/** A lat/lng coordinate */
export type LatLng = { lat: number; lng: number };

/** A GeoGuess location */
export type GeoLocation = {
  id: string;
  /** Street View panorama id */
  pano: string;
  position: LatLng;
  heading: number;
  name: string;     // revealed after round — "City, Country"
  continent: string; // used for progressive hints
};

/** A player's geo guess */
export type GeoGuessResult = {
  playerId: string;
  playerName: string;
  guess: LatLng;
  distance: number; // km
  points: number;
  /** Guess-the-country modes only: the answer given (null = none) */
  country?: string | null;
  correct?: boolean;
};

/** Game state sent to clients */
export type GameState = {
  phase: GamePhase;
  // Draw & Guess
  currentDrawer: string | null;
  currentWord: string | null;
  wordLength: number | null;
  hint: string | null;
  strokes: Stroke[];
  /** "Best drawing" votes at the end of the game: drawing id → number of votes */
  drawingVotes: Record<number, number>;
  /** End-of-game awards */
  titles: PlayerTitle[];
  // GeoGuess
  geoLocation: { lat: number; lng: number; heading: number; pano: string } | null;
  geoGuesses: GeoGuessResult[];
  geoLocationName: string | null;
  geoHint: string | null;
  /** Guess-the-country modes: the answers to choose from */
  geoChoices: string[];
  /** Players who already answered this round */
  geoAnswered: string[];
  /** Streak mode: players who got one wrong and are now watching */
  geoOut: string[];
  /** Results screens, so players who arrive mid-results see them too */
  revealedWord: string | null;
  geoRoundResults: { results: GeoGuessResult[]; location: GeoLocation; isLast: boolean } | null;
  // Shared
  timeLeft: number;
  round: number;
  totalRounds: number;
  scores: Record<string, number>;
};

/** Messages sent from client to PartyKit server */
export type ClientMessage =
  | { type: "join"; name: string }
  | { type: "update-settings"; settings: RoomSettings }
  | { type: "start-game" }
  | { type: "rematch" }
  | { type: "pick-word"; word: string }
  | { type: "draw-stroke"; stroke: Stroke }
  | { type: "clear-canvas" }
  | { type: "guess"; text: string }
  | { type: "chat"; text: string }
  | { type: "geo-guess"; position: LatLng }
  | { type: "geo-country"; country: string }
  | { type: "end-game" }
  | { type: "kick"; playerId: string }
  | { type: "undo-stroke" }
  | { type: "select-game"; view: LobbyView }
  /** Stroke in progress: `start` begins a new one, otherwise the points are appended */
  | { type: "draw-live"; stroke: Stroke; start: boolean }
  | { type: "react"; emoji: Reaction }
  | { type: "vote-drawing"; drawingId: number };

/** Which lobby screen the room is on: the game hub or one game's lobby (chosen by the host) */
export type LobbyView = "hub" | "draw" | "geo";

/** Messages sent from PartyKit server to clients */
export type ServerMessage =
  | { type: "sync"; players: Player[]; settings: RoomSettings; hostId: string; game: GameState | null; lobbyView: LobbyView }
  | { type: "lobby-view"; view: LobbyView }
  | { type: "player-joined"; player: Player; hostId: string; rejoined?: boolean }
  | { type: "player-left"; id: string; hostId: string }
  | { type: "player-status"; id: string; connected: boolean }
  | { type: "host-changed"; hostId: string }
  | { type: "rejected"; reason: "kicked" | "full" }
  | { type: "settings-updated"; settings: RoomSettings }
  | { type: "game-started"; game: GameState }
  | { type: "pick-words"; words: string[] }
  | { type: "phase-change"; game: GameState }
  | { type: "timer-tick"; timeLeft: number }
  | { type: "draw-stroke"; stroke: Stroke }
  | { type: "clear-canvas" }
  | { type: "correct-guess"; playerId: string; playerName: string; points: number; bonuses: TurnBonus[] }
  | { type: "chat-message"; playerId: string; playerName: string; text: string; hidden?: boolean }
  | { type: "hint-update"; hint: string }
  /** `drawingId` is null when nothing was drawn */
  | { type: "round-end"; word: string; drawingId: number | null; scores: Record<string, number>; bonuses: Record<string, TurnBonus[]> }
  | { type: "game-end"; scores: Record<string, number>; titles: PlayerTitle[] }
  | { type: "geo-round-results"; results: GeoGuessResult[]; location: GeoLocation; isLast: boolean; scores: Record<string, number>; out: string[] }
  | { type: "player-guessed"; playerId: string }
  | { type: "geo-hint"; hint: string }
  | { type: "correct-guesser-chat"; playerName: string; text: string }
  | { type: "undo-stroke" }
  | { type: "so-close" }
  | { type: "draw-live"; stroke: Stroke; start: boolean }
  | { type: "reaction"; playerName: string; emoji: Reaction }
  | { type: "drawing-votes"; votes: Record<number, number> };
