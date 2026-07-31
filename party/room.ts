import { Server, type Connection, type WSMessage } from "partyserver";
import type {
  ServerMessage,
  Player,
  RoomSettings,
  GameState,
  Stroke,
  GamePhase,
  GeoLocation,
  GeoGuessResult,
  LatLng,
  LobbyView,
  TurnBonus,
  PlayerTitle,
} from "../src/lib/types";
import { DEFAULT_SETTINGS, REACTIONS } from "../src/lib/types";
import { WORDS_EN, WORD_CATEGORIES } from "../src/lib/words";
import { countryChoices, countryOf, generateRandomLocation, locationHints } from "../src/lib/locations";
import { geoPoints } from "../src/lib/regions";
import { judgeGuess } from "./guess";
import {
  LIMITS,
  RateLimiter,
  cleanText,
  parseMessage,
  sanitizeLatLng,
  sanitizeSettings,
  sanitizeStroke,
} from "./validate";

/** How long a disconnected player keeps their seat (and score) before being removed */
const RECONNECT_GRACE_MS = 30_000;
const PICK_TIME = 15;
/** How long a drawer who drops while picking has to come back before their turn is skipped */
const PICK_GRACE_MS = 8_000;
const ROUND_END_TIME = 5;

// Draw & Guess bonus points
const FIRST_GUESS_BONUS = 25;
const CLEAR_DRAWING_BONUS = 25;
/** From the 2nd word in a row: +10, +20, +30… up to the maximum */
const STREAK_STEP = 10;
const STREAK_MAX_BONUS = 50;
const GEO_RESULTS_TIME = 8;
/** Guess the country: points for a correct answer, from the first to the last second */
const COUNTRY_MAX_POINTS = 1000;
const COUNTRY_MIN_POINTS = 500;
/** Streak mode ends when everyone is out, or here */
const STREAK_MAX_ROUNDS = 30;

/** What a player did during a Draw & Guess game, for the end-of-game titles */
type PlayerStats = {
  /** Seconds of their fastest correct guess */
  fastest: number;
  bestStreak: number;
  nearMisses: number;
  /** Correct guesses made on their drawings */
  guessedDrawings: number;
};

/** One Durable Object per room: all game state lives in memory while players are connected */
export class RoomServer extends Server {
  readonly players = new Map<string, Player>();
  hostId: string | null = null;
  settings: RoomSettings = { ...DEFAULT_SETTINGS };

  // Moderation
  readonly banned = new Set<string>();
  readonly graceTimers = new Map<string, ReturnType<typeof setTimeout>>();
  readonly chatLimiter = new RateLimiter(6, 3000);
  readonly reactionLimiter = new RateLimiter(8, 3000);
  readonly actionLimiter = new RateLimiter(120, 1000);

  /** Lobby screen everyone sees; the host moves the whole room between hub and game lobbies */
  lobbyView: LobbyView = "hub";

  // Game state
  phase: GamePhase = "lobby";
  round = 0;
  turnIndex = 0;
  turnOrder: string[] = [];
  currentWord: string | null = null;
  offeredWords: string[] = [];
  strokes: Stroke[] = [];
  timeLeft = 0;
  timerInterval: ReturnType<typeof setInterval> | null = null;
  /** Every pending game timeout, so a reset can cancel all of them */
  readonly pendingTimeouts = new Set<ReturnType<typeof setTimeout>>();
  hintString: string | null = null;
  correctGuessers = new Set<string>();
  /** Words guessed in a row, per player (their own drawing turns don't break it) */
  readonly streaks = new Map<string, number>();
  /** Bonus points earned in the current turn, per player */
  turnBonuses: Record<string, TurnBonus[]> = {};
  readonly stats = new Map<string, PlayerStats>();
  titles: PlayerTitle[] = [];
  drawingStartedAt = 0;
  /** Who drew each finished drawing of this game; a drawing's id is its position + 1 */
  drawingArtists: string[] = [];
  /** Voter → drawing id: one vote each, which can be moved */
  readonly drawingVotes = new Map<string, number>();

  // GeoGuess state
  currentGeoLocation: GeoLocation | null = null;
  /** Locations already played in this game, so they don't come back */
  geoHistory: GeoLocation[] = [];
  geoGuesses = new Map<string, LatLng>();
  geoHint: string | null = null;
  geoChoices: string[] = [];
  /** Guess-the-country answers, with the points they are worth if correct */
  geoAnswers = new Map<string, { country: string; points: number }>();
  geoRoundResults: { results: GeoGuessResult[]; location: GeoLocation; isLast: boolean } | null = null;
  /** Streak mode: players who got one wrong */
  geoOut = new Set<string>();

  // ─── Connection lifecycle ────────────────────────────────────────────────

  onConnect(conn: Connection) {
    if (this.banned.has(conn.id)) {
      this.reject(conn, "kicked");
      return;
    }
    this.send(conn, {
      type: "sync",
      players: Array.from(this.players.values()),
      settings: this.settings,
      hostId: this.hostId ?? "",
      game: this.phase !== "lobby" ? this.getGameStateFor(conn.id) : null,
      lobbyView: this.lobbyView,
    });
  }

  onMessage(sender: Connection, message: WSMessage) {
    if (typeof message !== "string") return;
    if (!this.actionLimiter.allow(sender.id)) return;
    const data = parseMessage(message);
    if (!data) return;

    if (data.type === "join") {
      this.handleJoin(sender, data.name);
      return;
    }
    // Everything else requires an active seat in the room
    if (!this.players.get(sender.id)?.connected) return;

    switch (data.type) {
      case "update-settings":
        this.handleUpdateSettings(sender, data.settings);
        break;
      case "select-game":
        this.handleSelectGame(sender, data.view);
        break;
      case "start-game":
        this.handleStartGame(sender);
        break;
      case "pick-word":
        this.handlePickWord(sender, data.word);
        break;
      case "draw-stroke":
        this.handleDrawStroke(sender, data.stroke);
        break;
      case "clear-canvas":
        this.handleClearCanvas(sender);
        break;
      case "draw-live":
        this.handleDrawLive(sender, data.stroke, data.start);
        break;
      case "guess":
        this.handleGuess(sender, data.text);
        break;
      case "chat":
        this.handleChat(sender, data.text);
        break;
      case "geo-guess":
        this.handleGeoGuess(sender, data.position);
        break;
      case "geo-country":
        this.handleGeoCountry(sender, data.country);
        break;
      case "end-game":
        this.handleEndGameEarly(sender);
        break;
      case "rematch":
        this.handleRematch(sender);
        break;
      case "kick":
        this.handleKick(sender, data.playerId);
        break;
      case "react":
        this.handleReact(sender, data.emoji);
        break;
      case "vote-drawing":
        this.handleVoteDrawing(sender, data.drawingId);
        break;
      case "undo-stroke":
        this.handleUndoStroke(sender);
        break;
    }
  }

  onClose(conn: Connection) {
    const player = this.players.get(conn.id);
    if (!player || !player.connected) return;

    player.connected = false;
    console.log(`[${this.name}] Disconnected: ${player.name}`);
    this.sendAll({ type: "player-status", id: conn.id, connected: false });

    if (conn.id === this.hostId) this.transferHost();
    this.onPlayerInactive(conn.id);

    // Keep the seat for a while so a refresh or network blip doesn't cost the score
    this.clearGraceTimer(conn.id);
    this.graceTimers.set(
      conn.id,
      setTimeout(() => this.removePlayer(conn.id), RECONNECT_GRACE_MS)
    );
  }

  // ─── Players, host & moderation ──────────────────────────────────────────

  private handleJoin(conn: Connection, rawName: unknown) {
    if (this.banned.has(conn.id)) {
      this.reject(conn, "kicked");
      return;
    }
    const name = cleanText(rawName, LIMITS.nameLength) || "Player";

    const existing = this.players.get(conn.id);
    if (existing) {
      // Reconnect (or a repeated join): restore the seat, keep the score
      this.clearGraceTimer(conn.id);
      const wasConnected = existing.connected;
      existing.connected = true;
      existing.name = name;
      if (!this.hostId) this.hostId = conn.id;
      this.addToTurnOrder(conn.id);
      this.sendAll({ type: "player-joined", player: existing, hostId: this.hostId, rejoined: true });
      // A drawer who refreshed while picking lost their word choices: send them again
      if (this.phase === "picking" && conn.id === this.getCurrentDrawerId()) {
        this.send(conn, { type: "pick-words", words: this.offeredWords });
      }
      if (!wasConnected) console.log(`[${this.name}] Reconnected: ${name}`);
      return;
    }

    if (this.players.size >= this.settings.maxPlayers) {
      this.reject(conn, "full");
      return;
    }

    const player: Player = { id: conn.id, name, score: 0, hasGuessedCorrectly: false, connected: true };
    this.players.set(conn.id, player);
    // Too late for this streak: watch until the next game
    if (this.isStreakGame()) this.geoOut.add(conn.id);
    if (!this.hostId) this.hostId = conn.id;

    this.addToTurnOrder(conn.id);

    console.log(`[${this.name}] Joined: ${name} (${conn.id})`);
    this.sendAll({ type: "player-joined", player, hostId: this.hostId });
  }

  /** Joining a Draw & Guess game in progress: take a turn later in this round */
  private addToTurnOrder(id: string) {
    if (this.turnOrder.length > 0 && !this.turnOrder.includes(id)) this.turnOrder.push(id);
  }

  private handleKick(conn: Connection, targetId: unknown) {
    if (conn.id !== this.hostId) return;
    if (typeof targetId !== "string" || targetId === this.hostId) return;
    if (!this.players.has(targetId)) return;

    this.banned.add(targetId);
    const target = this.getConnection(targetId);
    if (target) this.reject(target, "kicked");

    const player = this.players.get(targetId);
    if (player) player.connected = false;
    this.onPlayerInactive(targetId, true);
    this.removePlayer(targetId);
  }

  private removePlayer(id: string) {
    this.clearGraceTimer(id);
    this.chatLimiter.forget(id);
    this.reactionLimiter.forget(id);
    this.streaks.delete(id);
    this.stats.delete(id);
    this.actionLimiter.forget(id);
    const player = this.players.get(id);
    if (!player) return;

    this.players.delete(id);
    console.log(`[${this.name}] Left: ${player.name}`);
    if (id === this.hostId) this.transferHost(false);
    this.sendAll({ type: "player-left", id, hostId: this.hostId ?? "" });

    if (this.players.size === 0) {
      this.hostId = null;
      this.lobbyView = "hub";
      this.resetRoom();
      return;
    }
    // A game needs at least two players
    if (this.isGameInProgress() && this.players.size < 2) {
      this.resetRoom();
      this.broadcastPhaseChange();
    }
  }

  /** Hand the crown to the next connected player (or anyone, if nobody is connected) */
  private transferHost(announce = true) {
    const others = Array.from(this.players.values()).filter((p) => p.id !== this.hostId);
    const next = others.find((p) => p.connected) ?? others[0];
    this.hostId = next?.id ?? null;
    if (announce && this.hostId) this.sendAll({ type: "host-changed", hostId: this.hostId });
  }

  /** Game consequences when a player stops playing (`gone` = kicked, so they can't come back) */
  private onPlayerInactive(id: string, gone = false) {
    const drawerId = this.getCurrentDrawerId();

    if (this.phase === "picking" && drawerId === id) {
      if (gone) this.skipPickingTurn();
      else this.skipPickingTurnUnlessBack(id);
    } else if (this.phase === "drawing") {
      if (drawerId === id) this.endTurn();
      else this.checkAllGuessed();
    } else if (this.phase === "geoGuessing") {
      // Their answer stays, so a refresh after guessing doesn't lose it
      this.checkAllGeoGuessed();
    }

    if (this.connectedPlayers().length === 0 && this.isGameInProgress()) {
      this.resetRoom();
    }
  }

  private skipPickingTurn() {
    this.clearGameTimers();
    this.advanceTurn();
  }

  /** A refresh takes a second or two: only skip the drawer if they are still away after a short wait */
  private skipPickingTurnUnlessBack(id: string) {
    const words = this.offeredWords; // a new array every turn, so it identifies this one
    this.later(() => {
      if (this.phase !== "picking" || this.offeredWords !== words) return;
      if (!this.players.get(id)?.connected) this.skipPickingTurn();
    }, PICK_GRACE_MS);
  }

  private reject(conn: Connection, reason: "kicked" | "full") {
    this.send(conn, { type: "rejected", reason });
    conn.close();
  }

  private clearGraceTimer(id: string) {
    const t = this.graceTimers.get(id);
    if (t) clearTimeout(t);
    this.graceTimers.delete(id);
  }

  // ─── Lobby ───────────────────────────────────────────────────────────────

  private handleUpdateSettings(conn: Connection, settings: unknown) {
    if (conn.id !== this.hostId) return;
    if (this.phase !== "lobby") return;

    this.settings = sanitizeSettings(settings, this.settings);
    this.sendAll({ type: "settings-updated", settings: this.settings });
  }

  private handleStartGame(conn: Connection) {
    if (conn.id !== this.hostId) return;
    if (this.phase !== "lobby") return;
    this.startGame();
  }

  private handleRematch(conn: Connection) {
    if (conn.id !== this.hostId) return;
    if (this.phase !== "gameEnd") return;
    this.startGame();
  }

  private handleEndGameEarly(conn: Connection) {
    if (conn.id !== this.hostId) return;
    if (this.phase === "lobby") return;
    this.resetRoom();
    this.broadcastPhaseChange();
  }

  private handleSelectGame(conn: Connection, view: unknown) {
    if (conn.id !== this.hostId) return;
    if (this.phase !== "lobby") return;
    if (view !== "hub" && view !== "draw" && view !== "geo") return;

    this.lobbyView = view;
    if (view !== "hub" && this.settings.gameMode !== view) {
      this.settings = { ...this.settings, gameMode: view };
      this.sendAll({ type: "settings-updated", settings: this.settings });
    }
    this.sendAll({ type: "lobby-view", view });
  }

  private startGame() {
    if (this.connectedPlayers().length < 2) return;

    this.resetRoom();
    this.round = 1;
    this.turnIndex = 0;

    if (this.settings.gameMode === "geo") {
      this.phase = "geoGuessing";
      this.sendAll({ type: "game-started", game: this.getGameStateFor(null) });
      this.startGeoRound();
    } else {
      this.turnOrder = this.connectedPlayers().map((p) => p.id);
      this.shuffleArray(this.turnOrder);
      this.phase = "picking";
      this.sendAll({ type: "game-started", game: this.getGameStateFor(null) });
      this.startPickingPhase();
    }
  }

  /** Cancel every timer and put the room back in the lobby with scores cleared */
  private resetRoom() {
    this.clearGameTimers();
    this.phase = "lobby";
    this.round = 0;
    this.turnIndex = 0;
    this.turnOrder = [];
    this.currentWord = null;
    this.offeredWords = [];
    this.strokes = [];
    this.hintString = null;
    this.correctGuessers.clear();
    this.streaks.clear();
    this.stats.clear();
    this.titles = [];
    this.turnBonuses = {};
    this.drawingArtists = [];
    this.drawingVotes.clear();
    this.currentGeoLocation = null;
    this.geoHistory = [];
    this.geoGuesses.clear();
    this.geoAnswers.clear();
    this.geoChoices = [];
    this.geoOut.clear();
    this.geoHint = null;
    this.geoRoundResults = null;
    for (const player of this.players.values()) {
      player.score = 0;
      player.hasGuessedCorrectly = false;
    }
  }

  // ─── Draw & Guess ────────────────────────────────────────────────────────

  private handlePickWord(conn: Connection, word: unknown) {
    if (this.phase !== "picking") return;
    if (conn.id !== this.getCurrentDrawerId()) return;
    if (typeof word !== "string" || !this.offeredWords.includes(word)) return;

    this.currentWord = word;
    this.hintString = this.generateHint(word);
    this.startDrawingPhase();
  }

  private handleDrawStroke(conn: Connection, raw: unknown) {
    if (this.phase !== "drawing") return;
    if (conn.id !== this.getCurrentDrawerId()) return;
    if (this.strokes.length >= LIMITS.strokesPerTurn) return;
    const stroke = sanitizeStroke(raw);
    if (!stroke) return;

    this.strokes.push(stroke);
    this.broadcastExcept(conn.id, { type: "draw-stroke", stroke });
  }

  /** Relay the drawer's stroke-in-progress so guessers watch it being drawn (not stored) */
  private handleDrawLive(conn: Connection, raw: unknown, start: unknown) {
    if (this.phase !== "drawing") return;
    if (conn.id !== this.getCurrentDrawerId()) return;
    const stroke = sanitizeStroke(raw);
    if (!stroke || stroke.fill) return;
    this.broadcastExcept(conn.id, { type: "draw-live", stroke, start: start === true });
  }

  private handleClearCanvas(conn: Connection) {
    if (this.phase !== "drawing") return;
    if (conn.id !== this.getCurrentDrawerId()) return;

    this.strokes = [];
    this.broadcastExcept(conn.id, { type: "clear-canvas" });
  }

  private handleUndoStroke(conn: Connection) {
    if (this.phase !== "drawing") return;
    if (conn.id !== this.getCurrentDrawerId()) return;
    if (this.strokes.length === 0) return;
    this.strokes.pop();
    this.broadcastExcept(conn.id, { type: "undo-stroke" });
  }

  private handleGuess(conn: Connection, rawText: unknown) {
    if (this.phase !== "drawing") return;
    const drawerId = this.getCurrentDrawerId();
    if (conn.id === drawerId) return;
    if (this.correctGuessers.has(conn.id)) return;

    const player = this.players.get(conn.id);
    if (!player) return;
    const text = cleanText(rawText, LIMITS.textLength);
    if (!text) return;
    if (!this.chatLimiter.allow(conn.id)) return;

    const verdict = judgeGuess(text, this.currentWord ?? "");

    if (verdict === "correct") {
      const isFirst = this.correctGuessers.size === 0;
      this.correctGuessers.add(conn.id);
      player.hasGuessedCorrectly = true;

      // Score: based on time remaining
      const timeBonus = Math.round((this.timeLeft / this.settings.drawTime) * 100);
      const bonuses = this.guessBonuses(conn.id, isFirst);
      const points = 50 + timeBonus + bonuses.reduce((sum, b) => sum + b.points, 0);
      player.score += points;
      if (bonuses.length > 0) this.turnBonuses[conn.id] = bonuses;

      // Drawer gets points too
      const drawer = drawerId ? this.players.get(drawerId) : undefined;
      if (drawer) {
        drawer.score += 25;
        this.statsOf(drawer.id).guessedDrawings++;
      }

      const stats = this.statsOf(conn.id);
      const seconds = Math.round((Date.now() - this.drawingStartedAt) / 100) / 10;
      stats.fastest = Math.min(stats.fastest, seconds);
      stats.bestStreak = Math.max(stats.bestStreak, this.streaks.get(conn.id) ?? 0);

      this.sendAll({ type: "correct-guess", playerId: conn.id, playerName: player.name, points, bonuses });
      this.checkAllGuessed();
    } else if (verdict === "close") {
      this.statsOf(conn.id).nearMisses++;
      // Near misses would leak the answer: only the guesser sees their own message
      this.send(conn, { type: "chat-message", playerId: conn.id, playerName: player.name, text, hidden: true });
      this.send(conn, { type: "so-close" });
    } else {
      this.sendAll({ type: "chat-message", playerId: conn.id, playerName: player.name, text });
    }
  }

  private statsOf(id: string): PlayerStats {
    let stats = this.stats.get(id);
    if (!stats) {
      stats = { fastest: Infinity, bestStreak: 0, nearMisses: 0, guessedDrawings: 0 };
      this.stats.set(id, stats);
    }
    return stats;
  }

  /** One winner per title; nobody gets a title they did nothing for */
  private awardTitles(): PlayerTitle[] {
    const titles: PlayerTitle[] = [];
    const award = (kind: PlayerTitle["kind"], min: number, valueOf: (s: PlayerStats) => number, lowest = false) => {
      let best: PlayerTitle | null = null;
      for (const [playerId, stats] of this.stats) {
        const value = valueOf(stats);
        if (!Number.isFinite(value) || value < min) continue;
        if (!best || (lowest ? value < best.value : value > best.value)) best = { playerId, kind, value };
      }
      if (best) titles.push(best);
    };
    award("fastest", 0, (s) => s.fastest, true);
    award("picasso", 1, (s) => s.guessedDrawings);
    award("streak", 3, (s) => s.bestStreak);
    award("close", 2, (s) => s.nearMisses);
    return titles;
  }

  private guessBonuses(id: string, isFirst: boolean): TurnBonus[] {
    const bonuses: TurnBonus[] = [];
    // Being first only means something when there is someone to beat
    const guessers = this.connectedPlayers().filter((p) => p.id !== this.getCurrentDrawerId());
    if (isFirst && guessers.length > 1) bonuses.push({ kind: "first", points: FIRST_GUESS_BONUS });

    const streak = (this.streaks.get(id) ?? 0) + 1;
    this.streaks.set(id, streak);
    if (streak >= 2) {
      bonuses.push({ kind: "streak", points: Math.min(STREAK_MAX_BONUS, (streak - 1) * STREAK_STEP), streak });
    }
    return bonuses;
  }

  private handleChat(conn: Connection, rawText: unknown) {
    const player = this.players.get(conn.id);
    if (!player) return;
    const text = cleanText(rawText, LIMITS.textLength);
    if (!text) return;
    if (!this.chatLimiter.allow(conn.id)) return;

    // During drawing, the drawer and correct guessers talk in a private channel
    // (only people who already know the word can read it)
    const drawerId = this.getCurrentDrawerId();
    if (this.phase === "drawing" && (conn.id === drawerId || this.correctGuessers.has(conn.id))) {
      const data = JSON.stringify({ type: "correct-guesser-chat", playerName: player.name, text } satisfies ServerMessage);
      for (const c of this.getConnections()) {
        if (c.id === drawerId || this.correctGuessers.has(c.id)) this.safeSend(c, data);
      }
      return;
    }

    this.sendAll({ type: "chat-message", playerId: conn.id, playerName: player.name, text });
  }

  /** Emoji reactions while a drawing is on screen, sent to everyone including the sender */
  private handleReact(conn: Connection, raw: unknown) {
    if (this.phase !== "drawing" && this.phase !== "roundEnd") return;
    const emoji = REACTIONS.find((r) => r === raw);
    const player = this.players.get(conn.id);
    if (!emoji || !player) return;
    if (!this.reactionLimiter.allow(conn.id)) return;
    this.sendAll({ type: "reaction", playerName: player.name, emoji });
  }

  /** "Best drawing" vote, open while the end-of-game gallery is on screen */
  private handleVoteDrawing(conn: Connection, drawingId: unknown) {
    if (this.phase !== "gameEnd" || typeof drawingId !== "number") return;
    const artist = this.drawingArtists[drawingId - 1];
    if (!artist || artist === conn.id) return;
    this.drawingVotes.set(conn.id, drawingId);
    this.sendAll({ type: "drawing-votes", votes: this.countDrawingVotes() });
  }

  private countDrawingVotes(): Record<number, number> {
    const counts: Record<number, number> = {};
    for (const id of this.drawingVotes.values()) counts[id] = (counts[id] ?? 0) + 1;
    return counts;
  }

  /** End the turn once every connected guesser has the word */
  private checkAllGuessed() {
    if (this.phase !== "drawing") return;
    const drawerId = this.getCurrentDrawerId();
    const guessers = this.connectedPlayers().filter((p) => p.id !== drawerId);
    if (!guessers.every((p) => this.correctGuessers.has(p.id))) return;

    // Everyone got it: the drawing was clear (again, only with more than one guesser)
    const drawer = drawerId ? this.players.get(drawerId) : undefined;
    if (drawer && this.correctGuessers.size > 1) {
      drawer.score += CLEAR_DRAWING_BONUS;
      this.turnBonuses[drawer.id] = [{ kind: "clear", points: CLEAR_DRAWING_BONUS }];
    }
    this.endTurn();
  }

  private startPickingPhase() {
    this.phase = "picking";
    this.strokes = [];
    this.currentWord = null;
    this.hintString = null;
    this.correctGuessers.clear();
    this.turnBonuses = {};
    for (const player of this.players.values()) player.hasGuessedCorrectly = false;

    const drawerId = this.getCurrentDrawerId();
    if (!drawerId) {
      this.endGame();
      return;
    }

    this.offeredWords = this.pickRandomWords(this.settings.wordCount);
    this.broadcastPhaseChange();

    const drawerConn = this.getConnection(drawerId);
    if (drawerConn) this.send(drawerConn, { type: "pick-words", words: this.offeredWords });

    // Auto-pick the first word if the drawer doesn't choose in time
    const words = this.offeredWords;
    this.startTimer(PICK_TIME, () => {
      if (this.phase !== "picking") return;
      // Nobody there to draw it
      if (!this.players.get(drawerId)?.connected) {
        this.skipPickingTurn();
        return;
      }
      this.currentWord = words[0];
      this.hintString = this.generateHint(words[0]);
      this.startDrawingPhase();
    });
  }

  private startDrawingPhase() {
    this.phase = "drawing";
    this.drawingStartedAt = Date.now();
    this.broadcastPhaseChange();
    this.startTimer(this.settings.drawTime, () => {
      // Time's up: whoever missed the word loses their streak (a drawer leaving early doesn't cost it)
      for (const id of this.players.keys()) {
        if (id !== this.getCurrentDrawerId() && !this.correctGuessers.has(id)) this.streaks.delete(id);
      }
      this.endTurn();
    });
    if (this.settings.hints > 0 && this.currentWord) this.scheduleHints();
  }

  private endTurn() {
    // Guard: endTurn can be triggered by the timer, the last guess and a drawer leaving
    if (this.phase !== "drawing" && this.phase !== "picking") return;
    this.clearGameTimers();
    this.phase = "roundEnd";

    const drawerId = this.getCurrentDrawerId();
    const hasDrawing = drawerId !== null && this.strokes.length > 0;
    if (hasDrawing) this.drawingArtists.push(drawerId);

    this.sendAll({
      type: "round-end",
      word: this.currentWord ?? "???",
      drawingId: hasDrawing ? this.drawingArtists.length : null,
      scores: this.scoreMap(),
      bonuses: this.turnBonuses,
    });

    // Ticking timer (not a silent timeout) so clients can show a live countdown
    this.startTimer(ROUND_END_TIME, () => this.advanceTurn());
  }

  private advanceTurn() {
    // Iterate (not recurse) past drawers who left or are disconnected
    const maxSteps = this.turnOrder.length * (this.settings.rounds + 1) + 1;
    for (let step = 0; step < maxSteps; step++) {
      this.turnIndex++;
      if (this.turnIndex >= this.turnOrder.length) {
        this.round++;
        this.turnIndex = 0;
        if (this.round > this.settings.rounds) {
          this.endGame();
          return;
        }
        this.shuffleArray(this.turnOrder);
      }
      const next = this.players.get(this.getCurrentDrawerId() ?? "");
      if (next?.connected) {
        this.startPickingPhase();
        return;
      }
    }
    this.endGame();
  }

  private endGame() {
    this.clearGameTimers();
    this.phase = "gameEnd";
    this.titles = this.awardTitles();
    this.sendAll({ type: "game-end", scores: this.scoreMap(), titles: this.titles });
  }

  // ─── GeoGuess ────────────────────────────────────────────────────────────

  private handleGeoGuess(conn: Connection, raw: unknown) {
    if (this.phase !== "geoGuessing" || this.settings.geoMode !== "pin") return;
    if (this.geoGuesses.has(conn.id)) return;
    const position = sanitizeLatLng(raw);
    if (!position) return;

    this.geoGuesses.set(conn.id, position);
    this.sendAll({ type: "player-guessed", playerId: conn.id });
    this.checkAllGeoGuessed();
  }

  private handleGeoCountry(conn: Connection, country: unknown) {
    if (this.phase !== "geoGuessing" || this.settings.geoMode === "pin") return;
    if (this.geoAnswers.has(conn.id) || this.geoOut.has(conn.id)) return;
    if (typeof country !== "string" || !this.geoChoices.includes(country)) return;

    const speed = this.timeLeft / this.settings.geoTime;
    const points = Math.round(COUNTRY_MIN_POINTS + (COUNTRY_MAX_POINTS - COUNTRY_MIN_POINTS) * speed);
    this.geoAnswers.set(conn.id, { country, points });
    this.sendAll({ type: "player-guessed", playerId: conn.id });
    this.checkAllGeoGuessed();
  }

  /** Players who already answered this round, whichever way the mode asks */
  private hasGeoAnswered(id: string): boolean {
    return this.geoGuesses.has(id) || this.geoAnswers.has(id);
  }

  private isStreakGame(): boolean {
    return this.settings.geoMode === "streak" && (this.phase === "geoGuessing" || this.phase === "geoResults");
  }

  private checkAllGeoGuessed() {
    if (this.phase !== "geoGuessing") return;
    const active = this.connectedPlayers().filter((p) => !this.geoOut.has(p.id));
    if (active.length > 0 && active.every((p) => this.hasGeoAnswered(p.id))) this.endGeoRound();
  }

  private startGeoRound() {
    this.phase = "geoGuessing";
    this.geoGuesses.clear();
    this.geoAnswers.clear();
    this.geoHint = null;
    const location = generateRandomLocation(this.geoHistory, this.settings.geoRegion);
    this.geoHistory.push(location);
    this.currentGeoLocation = location;
    this.geoChoices = this.settings.geoMode === "pin" ? [] : countryChoices(location, this.settings.geoRegion);

    this.broadcastPhaseChange();
    this.startTimer(this.settings.geoTime, () => this.endGeoRound());

    // Progressive hints at 33% and 66% of the time
    const geoTime = this.settings.geoTime;
    const [firstHint, secondHint] = locationHints(location, this.settings.geoRegion);
    const showHint = (hint: string) => {
      if (this.phase !== "geoGuessing" || this.currentGeoLocation !== location) return;
      this.geoHint = hint;
      this.sendAll({ type: "geo-hint", hint });
    };
    this.later(() => showHint(firstHint), geoTime * 0.33 * 1000);
    // The first letter would give it away next to a list of countries
    if (this.settings.geoMode === "pin") this.later(() => showHint(secondHint), geoTime * 0.66 * 1000);
  }

  private endGeoRound() {
    if (this.phase !== "geoGuessing" || !this.currentGeoLocation) return;
    this.clearGameTimers();

    const location = this.currentGeoLocation;
    const results: GeoGuessResult[] = [];

    const isStreak = this.settings.geoMode === "streak";

    for (const [id, player] of this.players) {
      if (this.geoOut.has(id)) continue;
      if (this.settings.geoMode !== "pin") {
        const answer = this.geoAnswers.get(id);
        const correct = answer?.country === countryOf(location.name);
        // In streak mode the score is the number of countries in a row
        const points = !answer || !correct ? 0 : isStreak ? 1 : answer.points;
        if (isStreak && !correct) this.geoOut.add(id);
        player.score += points;
        results.push({
          playerId: id, playerName: player.name, guess: { lat: 0, lng: 0 }, distance: 20000, points,
          country: answer?.country ?? null, correct,
        });
        continue;
      }
      const guess = this.geoGuesses.get(id);
      const distance = guess ? this.haversineDistance(guess, location.position) : 20000;
      const points = guess ? geoPoints(distance, this.settings.geoRegion) : 0;
      player.score += points;
      results.push({ playerId: id, playerName: player.name, guess: guess ?? { lat: 0, lng: 0 }, distance, points });
    }
    results.sort((a, b) => b.points - a.points);

    this.phase = "geoResults";
    const isLast = isStreak
      ? this.round >= STREAK_MAX_ROUNDS || this.geoOut.size >= this.players.size
      : this.round >= this.settings.rounds;
    this.geoRoundResults = { results, location, isLast };
    this.sendAll({
      type: "geo-round-results", results, location, isLast, scores: this.scoreMap(), out: [...this.geoOut],
    });

    this.startTimer(GEO_RESULTS_TIME, () => {
      this.round++;
      // Whoever was still in may have left during the results
      const nobodyLeft = isStreak && [...this.players.keys()].every((id) => this.geoOut.has(id));
      if (isLast || nobodyLeft) this.endGame();
      else this.startGeoRound();
    });
  }

  private haversineDistance(a: LatLng, b: LatLng): number {
    const R = 6371; // Earth radius in km
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const sinLat = Math.sin(toRad(b.lat - a.lat) / 2);
    const sinLng = Math.sin(toRad(b.lng - a.lng) / 2);
    const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
    return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────

  private connectedPlayers(): Player[] {
    return Array.from(this.players.values()).filter((p) => p.connected);
  }

  private isGameInProgress(): boolean {
    return this.phase !== "lobby" && this.phase !== "gameEnd";
  }

  private scoreMap(): Record<string, number> {
    return Object.fromEntries(Array.from(this.players, ([id, p]) => [id, p.score]));
  }

  private getCurrentDrawerId(): string | null {
    return this.turnOrder[this.turnIndex] ?? null;
  }

  private getGameStateFor(connectionId: string | null): GameState {
    const drawerId = this.getCurrentDrawerId();
    const isDrawer = connectionId !== null && connectionId === drawerId;

    return {
      phase: this.phase,
      currentDrawer: drawerId,
      currentWord: isDrawer ? this.currentWord : null,
      wordLength: this.currentWord?.length ?? null,
      hint: this.hintString,
      timeLeft: this.timeLeft,
      round: this.round,
      totalRounds: this.settings.rounds,
      scores: this.scoreMap(),
      strokes: this.strokes,
      drawingVotes: this.countDrawingVotes(),
      titles: this.titles,
      geoLocation: this.currentGeoLocation
        ? { ...this.currentGeoLocation.position, heading: this.currentGeoLocation.heading, pano: this.currentGeoLocation.pano }
        : null,
      geoGuesses: [],
      geoLocationName: null, // only revealed in results
      geoHint: this.geoHint,
      geoChoices: this.geoChoices,
      geoOut: [...this.geoOut],
      geoAnswered: [...this.geoGuesses.keys(), ...this.geoAnswers.keys()],
      revealedWord: this.phase === "roundEnd" ? this.currentWord : null,
      geoRoundResults: this.phase === "geoResults" ? this.geoRoundResults : null,
    };
  }

  private broadcastPhaseChange() {
    // Personalized state per player (only the drawer sees the word)
    for (const conn of this.getConnections()) {
      this.send(conn, { type: "phase-change", game: this.getGameStateFor(conn.id) });
    }
  }

  private startTimer(seconds: number, onEnd: () => void) {
    this.stopTimer();
    this.timeLeft = seconds;
    // Send the starting value right away so countdowns never show the previous phase's time
    this.sendAll({ type: "timer-tick", timeLeft: this.timeLeft });
    this.timerInterval = setInterval(() => {
      this.timeLeft--;
      this.sendAll({ type: "timer-tick", timeLeft: this.timeLeft });
      if (this.timeLeft <= 0) {
        this.stopTimer();
        onEnd();
      }
    }, 1000);
  }

  private stopTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  /** setTimeout that is cancelled by clearGameTimers() */
  private later(fn: () => void, ms: number) {
    const t = setTimeout(() => {
      this.pendingTimeouts.delete(t);
      fn();
    }, ms);
    this.pendingTimeouts.add(t);
  }

  private clearGameTimers() {
    this.stopTimer();
    for (const t of this.pendingTimeouts) clearTimeout(t);
    this.pendingTimeouts.clear();
  }

  private scheduleHints() {
    if (!this.currentWord || this.settings.hints === 0) return;

    const word = this.currentWord;
    // Only letters and digits get revealed; spaces and punctuation are always visible
    const letterIndices = word
      .split("")
      .map((ch, i) => (/[\p{L}\p{N}]/u.test(ch) ? i : -1))
      .filter((i) => i !== -1);
    // Shuffle once so every hint keeps the letters already shown and adds a new one
    this.shuffleArray(letterIndices);
    // Never give away the whole word
    const maxReveal = Math.max(0, letterIndices.length - 1);
    const hintInterval = Math.floor(this.settings.drawTime / (this.settings.hints + 1));

    for (let h = 1; h <= this.settings.hints; h++) {
      const count = Math.min(h, maxReveal);
      if (count === 0) break;
      this.later(() => {
        if (this.phase !== "drawing" || this.currentWord !== word) return;
        this.hintString = this.generateHint(word, letterIndices.slice(0, count));
        this.sendAll({ type: "hint-update", hint: this.hintString });
      }, hintInterval * h * 1000);
    }
  }

  private generateHint(word: string, revealedIndices: number[] = []): string {
    return word
      .split("")
      .map((ch, i) =>
        ch === " " ? "  " : !/[\p{L}\p{N}]/u.test(ch) || revealedIndices.includes(i) ? ch : "_"
      )
      .join(" ");
  }

  private pickRandomWords(count: number): string[] {
    let pool = WORDS_EN;

    if (this.settings.useCustomWords && this.settings.customWords.trim()) {
      const custom = this.settings.customWords
        .split(/[,\n]/)
        .map((w) => cleanText(w, 40))
        .filter((w) => w.length > 0);
      if (custom.length >= count) pool = custom;
    } else if (this.settings.selectedCategories.length > 0) {
      const filtered: string[] = [];
      for (const cat of this.settings.selectedCategories) {
        const words = WORD_CATEGORIES[cat as keyof typeof WORD_CATEGORIES];
        if (words) filtered.push(...words);
      }
      if (filtered.length >= count) pool = filtered;
    }

    const shuffled = [...new Set(pool)];
    this.shuffleArray(shuffled);
    return shuffled.slice(0, count);
  }

  private shuffleArray<T>(arr: T[]) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }

  /** Send that tolerates sockets which closed a moment ago (e.g. right after a kick) */
  private safeSend(conn: Connection, data: string) {
    try {
      conn.send(data);
    } catch {
      // socket already closed; onClose will clean up
    }
  }

  private send(conn: Connection, message: ServerMessage) {
    this.safeSend(conn, JSON.stringify(message));
  }

  private sendAll(message: ServerMessage) {
    const data = JSON.stringify(message);
    for (const conn of this.getConnections()) this.safeSend(conn, data);
  }

  private broadcastExcept(excludeId: string, message: ServerMessage) {
    const data = JSON.stringify(message);
    for (const conn of this.getConnections()) {
      if (conn.id !== excludeId) this.safeSend(conn, data);
    }
  }
}
