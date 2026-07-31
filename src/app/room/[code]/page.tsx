"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import usePartySocket from "partysocket/react";
import { generateName } from "@/lib/names";
import { DEFAULT_SETTINGS } from "@/lib/types";
import type {
  ClientMessage,
  GameState,
  GeoGuessResult,
  GeoLocation,
  LobbyView,
  Player,
  Reaction,
  RoomSettings,
  ServerMessage,
  Stroke,
  TurnBonus,
} from "@/lib/types";
import { playCorrect, playRoundEnd, playGameEnd, playStart, playTick, playHint } from "@/lib/sounds";
import Confetti from "@/components/Confetti";
import Lobby from "@/components/Lobby";
import DrawLobby from "@/components/DrawLobby";
import GeoLobby from "@/components/GeoLobby";
import Canvas from "@/components/Canvas";
import ChatBox, { type ChatEntry } from "@/components/ChatBox";
import MuteButton from "@/components/MuteButton";
import WordPicker from "@/components/WordPicker";
import Scoreboard, { ScoreStrip } from "@/components/Scoreboard";
import GeoCountryPicker from "@/components/GeoCountryPicker";
import GeoStreetView from "@/components/GeoStreetView";
// Leaflet touches `window` at import time, so the map components must only load in the browser
const MapLoading = () => (
  <div className="flex h-full w-full items-center justify-center rounded-2xl bg-surface-light">
    <span className="text-sm text-foreground/30">Loading map...</span>
  </div>
);
const GeoGuessMap = dynamic(() => import("@/components/GeoGuessMap"), { ssr: false, loading: MapLoading });
const GeoResults = dynamic(() => import("@/components/GeoResults"), { ssr: false, loading: MapLoading });
import { FloatingReactions, ReactionBar, type FloatingReaction } from "@/components/Reactions";
import DrawRoundEnd from "@/components/DrawRoundEnd";
import DrawingGallery, { type GalleryItem } from "@/components/DrawingGallery";
import { REGIONS } from "@/lib/regions";
import { titleLabel } from "@/lib/titles";
import { renderStrokesToImage } from "@/lib/canvas";

function formatTimer(seconds: number): string {
  if (seconds < 60) return String(seconds);
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

const noopSubscribe = () => () => {};

export default function RoomPage() {
  const { code } = useParams<{ code: string }>();
  const searchParams = useSearchParams();
  const nameKey = `zarena-name-${code}`;
  const fromUrl = searchParams.get("name")?.trim() || null;
  // sessionStorage only exists in the browser: the server snapshot is null, the client reads the saved name
  const storedName = useSyncExternalStore(
    noopSubscribe,
    () => sessionStorage.getItem(nameKey),
    () => null
  );
  const isBrowser = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [chosenName, setChosenName] = useState<string | null>(null);
  // Never pick a name on the server: the room session needs sessionStorage, which only exists in the browser
  const name = isBrowser ? (chosenName ?? fromUrl ?? storedName) : null;

  // A name passed in the URL is saved for this room, then removed from the address bar
  useEffect(() => {
    if (!fromUrl) return;
    sessionStorage.setItem(nameKey, fromUrl);
    window.history.replaceState({}, "", `/room/${code}`);
  }, [fromUrl, nameKey, code]);

  function handleChooseName(chosenName: string) {
    const trimmed = chosenName.trim();
    if (!trimmed) return;
    sessionStorage.setItem(nameKey, trimmed);
    setChosenName(trimmed);
  }

  if (!name) {
    return <NameGate code={code} onChooseName={handleChooseName} />;
  }

  return <RoomSession code={code} name={name} />;
}

function NameGate({
  code,
  onChooseName,
}: {
  code: string;
  onChooseName: (name: string) => void;
}) {
  const [draftName, setDraftName] = useState(() => generateName());
  const [error, setError] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) {
      setError("Choose a name to join the room!");
      return;
    }
    onChooseName(trimmed);
  }

  return (
    <main className="relative flex flex-1 min-h-0 flex-col items-center justify-center-safe overflow-y-auto bg-dots p-4 *:shrink-0">
      <div className="animate-slide-up w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="bg-gradient-to-r from-purple-400 via-pink-400 to-amber-400 bg-clip-text text-5xl font-black tracking-tighter text-transparent">
            Zarena
          </h1>
          <div className="mt-4 inline-flex items-center gap-2 rounded-2xl border border-surface-lighter bg-surface/70 px-4 py-2">
            <span className="text-xs font-bold uppercase tracking-widest text-foreground/35">
              Room
            </span>
            <span className="font-mono text-lg font-black tracking-[0.25em] text-cyan">
              {code}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="glass rounded-3xl p-6">
          <label className="block text-xs font-bold uppercase tracking-widest text-foreground/40">
            Choose your name
          </label>
          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={draftName}
              onChange={(e) => {
                setDraftName(e.target.value);
                setError("");
              }}
              maxLength={16}
              className="min-w-0 flex-1 rounded-2xl border-2 border-surface-lighter bg-surface px-4 py-3.5 text-center text-lg font-bold text-foreground placeholder:text-foreground/20 transition-colors focus:border-accent focus:outline-none"
              placeholder="Enter name..."
              autoFocus
            />
            <button
              type="button"
              onClick={() => {
                setDraftName(generateName());
                setError("");
              }}
              className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-2xl border-2 border-surface-lighter bg-surface text-xl transition-all hover:scale-110 hover:border-accent active:scale-95"
              title="Random name"
            >
              🎲
            </button>
          </div>
          {error && (
            <p className="mt-3 text-center text-sm font-semibold text-danger">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="mt-5 w-full rounded-2xl bg-gradient-main px-6 py-4 text-lg font-black text-white transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            Join Room
          </button>
        </form>
      </div>
    </main>
  );
}

/** Stable per-tab player id: survives refreshes and reconnects, so the server can restore the seat */
function getPlayerId(): string {
  const KEY = "zarena-player-id";
  let id = sessionStorage.getItem(KEY);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(KEY, id);
  }
  return id;
}

function RoomSession({ code, name }: { code: string; name: string }) {
  const [playerId] = useState(getPlayerId);
  const [rejected, setRejected] = useState<"kicked" | "full" | null>(null);
  const socketRef = useRef<{ send: (data: string) => void } | null>(null);

  const [lobbyView, setLobbyView] = useState<LobbyView>("hub");
  const [players, setPlayers] = useState<Player[]>([]);
  const [settings, setSettings] = useState<RoomSettings>(DEFAULT_SETTINGS);
  const [hostId, setHostId] = useState("");
  const [game, setGame] = useState<GameState | null>(null);
  const [wordChoices, setWordChoices] = useState<string[]>([]);
  const [chatEntries, setChatEntries] = useState<ChatEntry[]>([]);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  /** The drawer's stroke in progress (guessers only) */
  const [liveStroke, setLiveStroke] = useState<Stroke | null>(null);
  /** Every finished drawing of this game, shown at the end */
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  /** The drawing I voted for as the best one */
  const [myVote, setMyVote] = useState<number | null>(null);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const reactionIdCounter = useRef(0);
  const strokesRef = useRef<Stroke[]>([]);
  const [revealedWord, setRevealedWord] = useState<string | null>(null);
  const [hasGeoGuessed, setHasGeoGuessed] = useState(false);
  const [geoResults, setGeoResults] = useState<GeoGuessResult[] | null>(null);
  const [geoResultLocation, setGeoResultLocation] = useState<GeoLocation | null>(null);
  const [geoIsLast, setGeoIsLast] = useState(false);
  const [geoPlayerGuessed, setGeoPlayerGuessed] = useState<Set<string>>(new Set());

  const [prevScores, setPrevScores] = useState<Record<string, number>>({});
  const [isConnected, setIsConnected] = useState(true);
  const [showConfetti, setShowConfetti] = useState(false);
  /** Points of my correct guess, while its banner is showing */
  const [correctFlash, setCorrectFlash] = useState<number | null>(null);
  const [turnBonuses, setTurnBonuses] = useState<Record<string, TurnBonus[]>>({});
  const [soCloseFlash, setSoCloseFlash] = useState(false);
  const [newlyRevealedHint, setNewlyRevealedHint] = useState<Set<number>>(new Set());
  const prevHintRef = useRef<string | null>(null);
  const gameRef = useRef<GameState | null>(null);
  const playersRef = useRef<Player[]>([]);
  useEffect(() => { playersRef.current = players; }, [players]);
  useEffect(() => { gameRef.current = game; }, [game]);
  useEffect(() => { strokesRef.current = strokes; }, [strokes]);

  const chatIdCounter = useRef(0);

  const addChatEntry = useCallback(
    (entry: Omit<ChatEntry, "id">) => {
      // Take the id now: reading the counter inside the updater gave two quick messages the same key
      const id = String(++chatIdCounter.current);
      setChatEntries((prev) => [...prev, { ...entry, id }]);
    },
    []
  );

  const socket = usePartySocket({
    host: process.env.NEXT_PUBLIC_PARTYKIT_HOST ?? "localhost:1999",
    room: code,
    id: playerId,
    onOpen() {
      setIsConnected(true);
      // (Re)join on every open: the server restores our seat and score after a reconnect
      const joinMsg: ClientMessage = { type: "join", name };
      socketRef.current?.send(JSON.stringify(joinMsg));
    },
    onClose() { setIsConnected(false); },
    onMessage(event) {
      const msg = JSON.parse(event.data) as ServerMessage;

      switch (msg.type) {
        case "sync":
          setPlayers(msg.players);
          setSettings(msg.settings);
          setHostId(msg.hostId);
          setLobbyView(msg.lobbyView);
          if (msg.game) {
            setGame(msg.game);
            setStrokes(msg.game.strokes);
            // Arriving during a results screen: show it instead of the round underneath
            if (msg.game.revealedWord) setRevealedWord(msg.game.revealedWord);
            // Refreshed after answering: stay locked in
            setGeoPlayerGuessed(new Set(msg.game.geoAnswered));
            setHasGeoGuessed(msg.game.geoAnswered?.includes(playerId) ?? false);
            if (msg.game.geoRoundResults) {
              setGeoResults(msg.game.geoRoundResults.results);
              setGeoResultLocation(msg.game.geoRoundResults.location);
              setGeoIsLast(msg.game.geoRoundResults.isLast);
            }
          }
          break;

        case "player-joined":
          setPlayers((prev) =>
            prev.some((p) => p.id === msg.player.id)
              ? prev.map((p) => (p.id === msg.player.id ? msg.player : p))
              : [...prev, msg.player]
          );
          setHostId(msg.hostId);
          addChatEntry({
            type: "system",
            text: msg.rejoined ? `${msg.player.name} is back` : `${msg.player.name} joined the room`,
          });
          break;

        case "lobby-view":
          setLobbyView(msg.view);
          break;

        case "player-status":
          setPlayers((prev) => prev.map((p) => (p.id === msg.id ? { ...p, connected: msg.connected } : p)));
          if (!msg.connected) {
            const who = playersRef.current.find((p) => p.id === msg.id);
            if (who) addChatEntry({ type: "system", text: `${who.name} disconnected…` });
          }
          break;

        case "host-changed": {
          setHostId(msg.hostId);
          const newHost = playersRef.current.find((p) => p.id === msg.hostId);
          if (newHost) addChatEntry({ type: "system", text: `👑 ${newHost.name} is now the host` });
          break;
        }

        case "rejected":
          setRejected(msg.reason);
          // Stop partysocket from reconnecting us
          socket.close();
          break;

        case "player-left":
          setHostId(msg.hostId);
          setPlayers((prev) => {
            const leaving = prev.find((p) => p.id === msg.id);
            if (leaving) {
              addChatEntry({
                type: "system",
                text: `${leaving.name} left the room`,
              });
            }
            return prev.filter((p) => p.id !== msg.id);
          });
          break;

        case "settings-updated":
          setSettings(msg.settings);
          break;

        case "game-started":
          setGame(msg.game);
          setStrokes([]);
          setGallery([]);
          setMyVote(null);
          setChatEntries([]);
          setRevealedWord(null);
          setHasGeoGuessed(false);
          setGeoResults(null);
          setGeoResultLocation(null);
          setGeoPlayerGuessed(new Set());
          addChatEntry({ type: "system", text: "🎮 Game started!" });
          playStart();
          break;

        case "pick-words":
          setWordChoices(msg.words);
          break;

        case "phase-change":
          setGame(msg.game);
          setStrokes(msg.game.strokes);
          setLiveStroke(null);
          setReactions([]);
          setRevealedWord(null);
          // Clear word choices when we move to drawing (drawer already picked)
          if (msg.game.phase === "drawing" || msg.game.phase === "lobby") {
            setWordChoices([]);
          }
          if (msg.game.phase === "picking") {
            prevHintRef.current = null;
            setNewlyRevealedHint(new Set());
          }
          if (msg.game.phase === "lobby") {
            addChatEntry({ type: "system", text: "🏠 Back to lobby" });
          }
          // Reset geo guess state for new round
          if (msg.game.phase === "geoGuessing") {
            setHasGeoGuessed(false);
            setGeoResults(null);
            setGeoResultLocation(null);
            setGeoPlayerGuessed(new Set());
          }
          break;

        case "timer-tick":
          setGame((prev) => (prev ? { ...prev, timeLeft: msg.timeLeft } : null));
          if (
            msg.timeLeft <= 10 &&
            msg.timeLeft > 0 &&
            (gameRef.current?.phase === "drawing" || gameRef.current?.phase === "geoGuessing")
          ) {
            playTick();
          }
          break;

        case "draw-stroke":
          // The finished stroke replaces the live preview
          setLiveStroke(null);
          setStrokes((prev) => [...prev, msg.stroke]);
          break;

        case "draw-live": {
          const { stroke, start } = msg;
          setLiveStroke((prev) =>
            start || !prev ? stroke : { ...prev, points: [...prev.points, ...stroke.points] }
          );
          break;
        }

        case "clear-canvas":
          setLiveStroke(null);
          setStrokes([]);
          break;

        case "correct-guess":
          setPlayers((prev) => {
            const updated = prev.map((p) =>
              p.id === msg.playerId ? { ...p, hasGuessedCorrectly: true } : p
            );
            const drawerId = gameRef.current?.currentDrawer;
            const nonDrawers = updated.filter((p) => p.id !== drawerId && p.connected);
            if (nonDrawers.length > 0 && nonDrawers.every((p) => p.hasGuessedCorrectly)) {
              setTimeout(() => addChatEntry({ type: "system", text: "🎉 Everyone got it!" }), 0);
            }
            return updated;
          });
          addChatEntry({ type: "correct", playerName: msg.playerName, text: "", bonuses: msg.bonuses });
          playCorrect();
          if (msg.playerId === socket.id) {
            setCorrectFlash(msg.points);
            setTimeout(() => setCorrectFlash(null), 2500);
          }
          break;

        case "chat-message":
          addChatEntry({
            type: msg.hidden ? "hidden" : "guess",
            playerName: msg.playerName,
            text: msg.text,
          });
          break;

        case "hint-update": {
          const prevChars = (prevHintRef.current ?? "").split(" ");
          const newChars = msg.hint.split(" ");
          const revealed = new Set<number>();
          newChars.forEach((ch, i) => {
            if (ch !== "_" && ch !== " " && (prevChars[i] === "_" || prevChars[i] === undefined)) {
              revealed.add(i);
            }
          });
          prevHintRef.current = msg.hint;
          setNewlyRevealedHint(revealed);
          setTimeout(() => setNewlyRevealedHint(new Set()), 700);
          setGame((prev) => (prev ? { ...prev, hint: msg.hint } : null));
          playHint();
          break;
        }

        case "round-end": {
          // Keep the drawing for the end-of-game gallery
          if (strokesRef.current.length > 0) {
            const drawerId = gameRef.current?.currentDrawer;
            const drawerName = playersRef.current.find((p) => p.id === drawerId)?.name ?? "Someone";
            const image = renderStrokesToImage(strokesRef.current);
            if (image) setGallery((prev) => [...prev, { id: msg.drawingId, word: msg.word, drawerName, isMine: drawerId === playerId, image }]);
          }
          // Snapshot scores before updating so DrawRoundEnd can show gained points
          setPrevScores(Object.fromEntries(playersRef.current.map((p) => [p.id, p.score])));
          setTurnBonuses(msg.bonuses);
          setRevealedWord(msg.word);
          setGame((prev) => (prev ? { ...prev, phase: "roundEnd" } : null));
          setPlayers((prev) =>
            prev.map((p) => ({
              ...p,
              score: msg.scores[p.id] ?? p.score,
              hasGuessedCorrectly: false,
            }))
          );
          addChatEntry({
            type: "system",
            text: `⏰ The word was: ${msg.word}`,
          });
          playRoundEnd();
          break;
        }

        case "game-end":
          setGame((prev) => (prev ? { ...prev, phase: "gameEnd", titles: msg.titles } : null));
          setPlayers((prev) =>
            prev.map((p) => ({
              ...p,
              score: msg.scores[p.id] ?? p.score,
            }))
          );
          addChatEntry({ type: "system", text: "🏁 Game over!" });
          playGameEnd();
          setShowConfetti(true);
          break;

        case "geo-hint":
          setGame((prev) => (prev ? { ...prev, geoHint: msg.hint } : null));
          playHint();
          break;

        case "undo-stroke":
          setLiveStroke(null);
          setStrokes((prev) => prev.slice(0, -1));
          break;

        case "reaction": {
          const id = ++reactionIdCounter.current;
          const x = 12 + ((id * 47) % 76); // scattered, and never twice in the same spot in a row
          // Keep the newest ones only, so a busy room doesn't pile them up
          setReactions((prev) => [...prev.slice(-19), { id, emoji: msg.emoji, name: msg.playerName, x }]);
          break;
        }

        case "drawing-votes":
          setGame((prev) => (prev ? { ...prev, drawingVotes: msg.votes } : null));
          break;

        case "so-close":
          setSoCloseFlash(true);
          setTimeout(() => setSoCloseFlash(false), 2000);
          break;

        case "correct-guesser-chat":
          addChatEntry({
            type: "whisper",
            text: `${msg.playerName}: ${msg.text}`,
          });
          break;

        case "geo-round-results":
          setGeoResults(msg.results);
          setGeoResultLocation(msg.location);
          setGeoIsLast(msg.isLast);
          setGame((prev) => (prev ? { ...prev, phase: "geoResults", geoOut: msg.out } : null));
          setPlayers((prev) =>
            prev.map((p) => ({
              ...p,
              score: msg.scores[p.id] ?? p.score,
            }))
          );
          break;

        case "player-guessed":
          setGeoPlayerGuessed((prev) => new Set(prev).add(msg.playerId));
          break;
      }
    },
  });

  useEffect(() => {
    socketRef.current = socket;
  }, [socket]);

  const myId = playerId;

  function send(msg: ClientMessage) {
    socket.send(JSON.stringify(msg));
  }

  const react = (emoji: Reaction) => send({ type: "react", emoji });
  const removeReaction = (id: number) => setReactions((prev) => prev.filter((r) => r.id !== id));

  /** Host only: move the whole room to the hub or a game lobby */
  function selectLobby(view: LobbyView) {
    setLobbyView(view);
    send({ type: "select-game", view });
  }

  const isHost = myId === hostId;
  const phase = game?.phase ?? "lobby";
  const isDrawer = game?.currentDrawer === myId;
  const iGuessedIt = players.some((p) => p.id === myId && p.hasGuessedCorrectly);
  // While drawing, guessers send guesses; the drawer and correct guessers chat privately.
  // Outside the drawing phase everyone chats normally.
  const isGuessing = phase === "drawing" && !isDrawer && !iGuessedIt;
  const chatLabel = isGuessing ? "Guess here ↓" : phase === "drawing" ? "🔒 Private chat" : "Chat";
  const chatPlaceholder = isGuessing
    ? "Type your guess..."
    : phase === "drawing"
      ? "Only players who got it can read this"
      : "Say something...";
  function sendChat(text: string) {
    send({ type: isGuessing ? "guess" : "chat", text });
  }

  // --- KICKED / ROOM FULL ---
  if (rejected) {
    return (
      <main className="relative flex flex-1 min-h-0 flex-col items-center justify-center gap-6 bg-dots p-6">
        <div className="animate-float text-6xl">{rejected === "kicked" ? "🥾" : "🚪"}</div>
        <div className="text-center animate-slide-up">
          <h2 className="text-2xl font-black text-danger">
            {rejected === "kicked" ? "You were kicked" : "Room is full"}
          </h2>
          <p className="mt-2 text-foreground/40">
            {rejected === "kicked"
              ? "The host removed you from this room."
              : "This room has reached its player limit."}
          </p>
        </div>
        <Link
          href="/"
          className="rounded-2xl bg-gradient-main px-6 py-3 text-sm font-black text-white transition-all hover:scale-[1.03] active:scale-[0.97]"
        >
          🏠 Back to Home
        </Link>
      </main>
    );
  }

  // --- CONNECTION LOST ---
  if (!isConnected) {
    return (
      <main className="relative flex flex-1 min-h-0 flex-col items-center justify-center gap-6 bg-dots p-6">
        <div className="animate-float text-6xl">🔌</div>
        <div className="text-center animate-slide-up">
          <h2 className="text-2xl font-black text-danger">Connection Lost</h2>
          <p className="mt-2 text-foreground/40">Trying to reconnect...</p>
        </div>
        <div className="flex gap-1.5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-2 w-2 rounded-full bg-accent animate-pulse"
              style={{ animationDelay: `${i * 0.2}s` }}
            />
          ))}
        </div>
      </main>
    );
  }

  // --- LOBBY ---
  if (phase === "lobby" || !game) {
    if (lobbyView === "draw") {
      return (
        <DrawLobby
          code={code}
          players={players}
          settings={settings}
          isHost={isHost}
          hostId={hostId}
          myId={myId}
          chatEntries={chatEntries}
          onChat={(text) => send({ type: "chat", text })}
          onUpdateSettings={(s) => send({ type: "update-settings", settings: { ...s, gameMode: "draw" } })}
          onStartGame={() => {
            send({ type: "update-settings", settings: { ...settings, gameMode: "draw" } });
            send({ type: "start-game" });
          }}
          onBack={() => selectLobby("hub")}
          onKick={(id) => send({ type: "kick", playerId: id })}
        />
      );
    }

    if (lobbyView === "geo") {
      return (
        <GeoLobby
          code={code}
          players={players}
          settings={settings}
          isHost={isHost}
          hostId={hostId}
          myId={myId}
          chatEntries={chatEntries}
          onChat={(text) => send({ type: "chat", text })}
          onUpdateSettings={(s) => send({ type: "update-settings", settings: { ...s, gameMode: "geo" } })}
          onStartGame={() => {
            send({ type: "update-settings", settings: { ...settings, gameMode: "geo" } });
            send({ type: "start-game" });
          }}
          onBack={() => selectLobby("hub")}
          onKick={(id) => send({ type: "kick", playerId: id })}
        />
      );
    }

    return (
      <Lobby
        code={code}
        players={players}
        settings={settings}
        isHost={isHost}
        hostId={hostId}
        myId={myId}
        chatEntries={chatEntries}
        onChat={(text) => send({ type: "chat", text })}
        onSelectGame={selectLobby}
      />
    );
  }

  // --- PICKING PHASE (drawer picks a word) ---
  if (phase === "picking" && isDrawer && wordChoices.length > 0) {
    return (
      <main className="relative flex flex-1 min-h-0 flex-col items-center justify-center-safe overflow-y-auto px-4 pt-12 pb-6 *:shrink-0">
        <Link href="/" className="absolute top-3 left-3 rounded-xl bg-surface-light/70 border border-surface-lighter/40 px-3 py-1.5 text-xs font-bold text-foreground/40 hover:text-foreground/70 hover:bg-surface-lighter transition-all">
          ← Home
        </Link>
        <MuteButton className="absolute top-3 right-3 z-10" />
        <WordPicker
          words={wordChoices}
          onPick={(word) => send({ type: "pick-word", word })}
          timeLeft={game.timeLeft}
        />
      </main>
    );
  }

  // --- PICKING PHASE (waiting for drawer) ---
  if (phase === "picking") {
    const drawerName = players.find((p) => p.id === game.currentDrawer)?.name;
    return (
      <main className="relative flex flex-1 min-h-0 flex-col items-center justify-center-safe gap-6 sm:gap-8 bg-dots overflow-y-auto px-4 pt-12 pb-6 *:shrink-0">
        <Link href="/" className="absolute top-3 left-3 rounded-xl bg-surface-light/70 border border-surface-lighter/40 px-3 py-1.5 text-xs font-bold text-foreground/40 hover:text-foreground/70 hover:bg-surface-lighter transition-all">
          ← Home
        </Link>
        <MuteButton className="absolute top-3 right-3 z-10" />
        <div className="relative">
          <div className="animate-float text-5xl sm:text-7xl">🎨</div>
          <div className="absolute -top-2 -right-2 animate-spin-slow text-2xl">✨</div>
        </div>
        <div className="text-center animate-slide-up">
          <p className="text-2xl font-black text-pink">
            {drawerName}
          </p>
          <p className="mt-2 text-foreground/40">is choosing a word...</p>
        </div>
        <div className="glass rounded-2xl px-6 py-3 flex items-center gap-3">
          <div className="h-2 w-2 rounded-full bg-warning animate-pulse" />
          <span className="text-2xl font-black text-warning">{game.timeLeft}</span>
          <span className="text-xs text-foreground/30">sec</span>
        </div>
      </main>
    );
  }

  // --- GAME END ---
  if (phase === "gameEnd") {
    const sorted = [...players].sort((a, b) => b.score - a.score);
    return (
      <>
      {showConfetti && <Confetti onDone={() => setShowConfetti(false)} />}
      <main className="relative flex flex-1 min-h-0 flex-col items-center justify-center-safe gap-6 sm:gap-10 bg-dots overflow-y-auto px-4 pt-12 pb-6 *:shrink-0">
        <Link href="/" className="absolute top-3 left-3 rounded-xl bg-surface-light/70 border border-surface-lighter/40 px-3 py-1.5 text-xs font-bold text-foreground/40 hover:text-foreground/70 hover:bg-surface-lighter transition-all">
          ← Home
        </Link>
        <MuteButton className="absolute top-3 right-3 z-10" />
        {/* Trophy animation */}
        <div className="relative animate-slide-up">
          <div className="text-5xl sm:text-7xl animate-float">🏆</div>
          <div className="absolute -top-3 -left-3 text-2xl animate-spin-slow">⭐</div>
          <div className="absolute -bottom-2 -right-3 text-xl animate-float-slow">✨</div>
        </div>

        <h1 className="animate-slide-up bg-gradient-to-r from-pink-400 to-amber-400 bg-clip-text text-3xl font-black text-transparent sm:text-4xl md:text-5xl">
          Game Over!
        </h1>

        <div className="flex flex-col items-center gap-3 w-full max-w-sm stagger">
          {sorted.map((p, i) => (
            <div
              key={p.id}
              className={`animate-slide-up flex w-full items-center justify-between rounded-2xl px-5 py-4 transition-all ${
                i === 0
                  ? "glow-purple glass border-2 border-accent scale-105"
                  : i === 1
                  ? "glass border border-pink/20"
                  : i === 2
                  ? "glass border border-cyan/20"
                  : "glass"
              }`}
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="text-2xl">{i === 0 ? "👑" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`}</span>
                <span className="min-w-0">
                  <span className={`block truncate font-bold ${i === 0 ? "text-lg" : ""}`}>{p.name}</span>
                  {game.titles?.filter((t) => t.playerId === p.id).map((t) => (
                    <span key={t.kind} className="block truncate text-[11px] font-bold text-warning">
                      {titleLabel(t)}
                    </span>
                  ))}
                </span>
              </span>
              <span className={`font-mono font-black ${
                i === 0 ? "text-xl text-accent-light" : "text-foreground/60"
              }`}>
                {p.score}
              </span>
            </div>
          ))}
        </div>

        <div className="animate-slide-up flex flex-col sm:flex-row items-center gap-3">
          {isHost && (
            <button
              onClick={() => send({ type: "rematch" })}
              className="rounded-2xl bg-gradient-to-r from-pink-500 to-amber-500 px-8 py-4 text-lg font-black text-white transition-all hover:scale-[1.03] active:scale-[0.97] animate-pulse-glow"
            >
              🔄 Rematch!
            </button>
          )}
          <Link
            href="/"
            className="rounded-2xl border border-surface-lighter bg-surface-light/50 px-6 py-3 text-sm font-bold text-foreground/50 transition-all hover:bg-surface-lighter hover:text-foreground/80"
          >
            🏠 Back to Home
          </Link>
        </div>
        {!isHost && (
          <div className="animate-float flex items-center gap-2 text-foreground/30">
            <div className="h-1.5 w-1.5 rounded-full bg-accent animate-pulse" />
            <span className="text-sm">Waiting for host to rematch...</span>
          </div>
        )}

        <DrawingGallery
          items={gallery}
          votes={game.drawingVotes}
          myVote={myVote}
          onVote={(drawingId) => {
            setMyVote(drawingId);
            send({ type: "vote-drawing", drawingId });
          }}
        />
      </main>
      </>
    );
  }

  // --- GEO RESULTS ---
  if (phase === "geoResults" && geoResults && geoResultLocation) {
    return (
      <GeoResults
        results={geoResults}
        location={geoResultLocation}
        scores={Object.fromEntries(players.map((p) => [p.id, p.score]))}
        myId={myId}
        countdown={game.timeLeft}
        isLastRound={geoIsLast}
        isStreak={settings.geoMode === "streak"}
      />
    );
  }

  // --- GEO GUESSING ---
  if (phase === "geoGuessing" && game.geoLocation) {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ?? "";
    const guessedCount = geoPlayerGuessed.size;
    const isStreak = settings.geoMode === "streak";
    const totalPlayers = players.filter((p) => p.connected && !game.geoOut?.includes(p.id)).length;
    const myStreak = players.find((p) => p.id === myId)?.score ?? 0;

    return (
      <main className="flex flex-1 min-h-0 flex-col gap-2 sm:gap-3 p-2 sm:p-3 short-land:gap-1.5 short-land:p-1.5 bg-gradient-game overflow-hidden">
        {/* Top bar */}
        <div className="glass rounded-2xl px-3 sm:px-5 py-2 sm:py-3 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 sm:gap-3">
              <Link href="/" className="rounded-lg bg-surface-lighter/60 px-2 py-1 text-[10px] sm:text-xs font-bold text-foreground/40 hover:text-foreground/70 hover:bg-surface-lighter transition-all">
                ← Home
              </Link>
              {isHost && (
                <button
                  onClick={() => { if (confirm("End game and return to lobby?")) send({ type: "end-game" }); }}
                  className="rounded-lg bg-danger/20 px-2 py-1 text-[10px] sm:text-xs font-bold text-danger transition-all hover:bg-danger/30 active:scale-90"
                >
                  ✕
                </button>
              )}
              <MuteButton />
              <span className="rounded-xl bg-accent/20 px-2 sm:px-3 py-1 text-xs font-black text-accent-light">
                {isStreak ? `🔥 ${myStreak}` : `${game.round}/${game.totalRounds}`}
              </span>
              <span className="text-xs text-foreground/30 hidden sm:inline">
                {REGIONS[settings.geoRegion]?.emoji ?? "🌍"} Where is this?
              </span>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <span className="text-[10px] sm:text-xs text-foreground/40">
                {guessedCount}/{totalPlayers} guessed
              </span>
              <div className={`flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-xl ${
                game.timeLeft <= 10
                  ? "bg-danger/20 animate-pulse-urgent"
                  : game.timeLeft <= 30
                  ? "bg-warning/20"
                  : "bg-surface-lighter"
              }`}>
                <span className={`text-sm sm:text-base font-black ${
                  game.timeLeft <= 10
                    ? "text-danger"
                    : game.timeLeft <= 30
                    ? "text-warning"
                    : "text-foreground"
                }`}>
                  {formatTimer(game.timeLeft)}
                </span>
              </div>
            </div>
          </div>
          {/* Hint — own row so it never overflows on mobile */}
          {game.geoHint && (
            <div className="mt-1.5 flex justify-center animate-slide-up">
              <span className="rounded-xl bg-accent/15 border border-accent/20 px-3 py-1 text-xs font-bold text-accent-light">
                💡 {game.geoHint}
              </span>
            </div>
          )}
        </div>

        {/* Street View + Map */}
        <div className="flex flex-1 gap-2 sm:gap-3 min-h-0 flex-col lg:flex-row short-land:flex-row short-land:gap-1.5 overflow-hidden">
          {/* Street View */}
          <div className="flex-[2] min-h-[180px] sm:min-h-[250px] short-land:min-h-0">
            <GeoStreetView
              lat={game.geoLocation.lat}
              lng={game.geoLocation.lng}
              heading={game.geoLocation.heading}
              pano={game.geoLocation.pano}
              apiKey={apiKey}
            />
          </div>

          {/* Guess Map */}
          {settings.geoMode !== "pin" && game.geoChoices?.length > 0 ? (
          <div className="shrink-0 lg:w-80 short-land:w-56">
            <GeoCountryPicker
              key={game.round}
              choices={game.geoChoices}
              onPick={(country) => {
                setHasGeoGuessed(true);
                send({ type: "geo-country", country });
              }}
              hasGuessed={hasGeoGuessed}
              finalStreak={isStreak && game.geoOut?.includes(myId) ? myStreak : null}
            />
          </div>
          ) : (
          <div className="flex-1 min-h-[180px] lg:max-w-80 lg:min-h-0 short-land:min-h-0 short-land:max-w-[42%]">
            <GeoGuessMap
              region={settings.geoRegion}
              onGuess={(position) => {
                setHasGeoGuessed(true);
                send({ type: "geo-guess", position });
              }}
              hasGuessed={hasGeoGuessed}
              disabled={false}
            />
          </div>
          )}
        </div>
      </main>
    );
  }

  // --- ROUND END (draw game) ---
  if (phase === "roundEnd" && revealedWord && settings.gameMode === "draw") {
    return (
      <DrawRoundEnd
        word={revealedWord}
        players={players}
        prevScores={prevScores}
        bonuses={turnBonuses}
        myId={myId}
        countdown={game.timeLeft}
        round={game.round}
        totalRounds={game.totalRounds}
        strokes={strokes}
        reactions={reactions}
        onReact={react}
        onReactionDone={removeReaction}
      />
    );
  }

  // --- DRAWING ---
  const drawerName = players.find((p) => p.id === game.currentDrawer)?.name;
  const guessedCount = players.filter((p) => p.hasGuessedCorrectly).length;
  const guesserCount = players.filter((p) => p.connected && p.id !== game.currentDrawer).length;

  const chatPanel = (
    <>
      <div className="flex shrink-0 items-center gap-2 px-4 pt-2.5 pb-0.5">
        <span className="text-[10px] font-bold uppercase tracking-widest text-foreground/30">
          {chatLabel}
        </span>
        {isGuessing && <span className="ml-auto h-2 w-2 animate-pulse rounded-full bg-success" />}
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        <ChatBox entries={chatEntries} onGuess={sendChat} disabled={false} placeholder={chatPlaceholder} />
      </div>
    </>
  );

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden bg-gradient-game p-2 sm:gap-3 sm:p-3 short-land:gap-1.5 short-land:p-1.5">
      {/* Top bar: [home · round · status] [word or hint] [timer] */}
      <div className="glass grid shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-2xl px-2 py-1.5 sm:gap-3 sm:px-4 sm:py-2.5">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <Link
            href="/"
            aria-label="Home"
            className="rounded-lg bg-surface-lighter/60 px-2 py-1 text-xs font-bold text-foreground/40 transition-all hover:bg-surface-lighter hover:text-foreground/70"
          >
            ←<span className="hidden sm:inline"> Home</span>
          </Link>
          {isHost && (
            <button
              onClick={() => { if (confirm("End game and return to lobby?")) send({ type: "end-game" }); }}
              aria-label="End game"
              title="End game"
              className="rounded-lg bg-danger/20 px-2 py-1 text-xs font-bold text-danger transition-all hover:bg-danger/30 active:scale-90"
            >
              ✕
            </button>
          )}
          <MuteButton />
          <span className="whitespace-nowrap rounded-xl bg-accent/20 px-2 py-1 text-xs font-black text-accent-light">
            {game.round}/{game.totalRounds}
          </span>
          {phase === "drawing" && (
            <span className="hidden truncate text-xs text-foreground/40 md:inline">
              {isDrawer ? (
                <span className="font-bold">{guessedCount}/{guesserCount} guessed</span>
              ) : (
                <>🎨 <span className="text-pink">{drawerName}</span></>
              )}
            </span>
          )}
        </div>

        {/* Word / hint */}
        <div className="flex min-w-0 justify-center">
          {phase === "roundEnd" && revealedWord ? (
            <span className="truncate rounded-xl border border-warning/20 bg-warning/20 px-3 py-1 text-base font-black text-warning sm:text-lg">
              {revealedWord}
            </span>
          ) : isDrawer ? (
            <div className="flex min-w-0 items-center gap-2">
              <span className="hidden text-sm text-foreground/40 sm:inline">Draw:</span>
              <span className="truncate rounded-xl bg-success/20 px-3 py-1 text-base font-black text-success sm:px-4 sm:text-lg">
                {game.currentWord}
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-0.5 sm:gap-1">
              {(game.hint ?? "_ ".repeat(game.wordLength ?? 5).trim())
                .split(" ")
                .map((ch, i) => (
                  <span
                    key={i}
                    className={`flex h-6 w-4 items-center justify-center rounded text-xs font-black sm:h-8 sm:w-6 sm:text-base ${
                      ch === "_"
                        ? "bg-surface-lighter text-foreground/20"
                        : `bg-accent/20 text-accent-light${newlyRevealedHint.has(i) ? " animate-pop" : ""}`
                    }`}
                  >
                    {ch === "_" ? "" : ch}
                  </span>
                ))}
            </div>
          )}
        </div>

        {/* Timer */}
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:h-11 sm:w-11 ${
          game.timeLeft <= 10
            ? "animate-pulse-urgent bg-danger/20"
            : game.timeLeft <= 20
            ? "bg-warning/20"
            : "bg-surface-lighter"
        }`}>
          <span className={`text-base font-black sm:text-lg ${
            game.timeLeft <= 10 ? "text-danger" : game.timeLeft <= 20 ? "text-warning" : "text-foreground"
          }`}>
            {game.timeLeft}
          </span>
        </div>
      </div>

      {/* Below desktop width: scores in one line (🎨 marks the drawer, ✅ who got it) */}
      <div className="-mt-0.5 shrink-0 xl:hidden short-land:hidden">
        <ScoreStrip players={players} currentDrawer={game.currentDrawer} myId={myId} />
      </div>

      {/* Main area: [scoreboard] [canvas] [chat] — chat moves below the canvas on portrait phones and tablets */}
      <div className="flex min-h-0 flex-1 gap-2 overflow-hidden sm:gap-3 short-land:gap-1.5">
        <div className="hidden w-56 shrink-0 xl:block">
          <Scoreboard players={players} currentDrawer={game.currentDrawer} myId={myId} />
        </div>

        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-hidden short-land:flex-row short-land:gap-1.5">
          {correctFlash !== null && (
            <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex animate-slide-up justify-center">
              <div className="rounded-2xl border border-success bg-success/90 px-5 py-3 shadow-lg backdrop-blur-sm">
                <p className="text-sm font-black text-white">🎉 You got it! +{correctFlash}</p>
              </div>
            </div>
          )}
          {soCloseFlash && (
            <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex animate-slide-up justify-center">
              <div className="rounded-2xl border border-warning bg-warning/90 px-5 py-3 shadow-lg backdrop-blur-sm">
                <p className="text-sm font-black text-white">🔥 So close!</p>
              </div>
            </div>
          )}
          <Canvas
            isDrawer={isDrawer && phase === "drawing"}
            strokes={strokes}
            onStroke={(stroke) => {
              setStrokes((prev) => [...prev, stroke]);
              send({ type: "draw-stroke", stroke });
            }}
            onClear={() => { setStrokes([]); send({ type: "clear-canvas" }); }}
            onUndo={() => { setStrokes((prev) => prev.slice(0, -1)); send({ type: "undo-stroke" }); }}
            onLiveStroke={(stroke, start) => send({ type: "draw-live", stroke, start })}
            liveStroke={liveStroke}
          />
          {!isDrawer && <ReactionBar onReact={react} className="self-center short-land:flex-col short-land:px-1" />}
          <FloatingReactions items={reactions} onDone={removeReaction} />
        </div>

        {/* Chat beside the canvas: desktops, and phones held sideways */}
        <div className="glass hidden w-64 shrink-0 flex-col overflow-hidden rounded-3xl lg:flex short-land:flex short-land:w-56 short-land:rounded-2xl">
          {chatPanel}
        </div>
      </div>

      {/* Chat under the canvas: portrait phones and tablets */}
      <div className="glass flex h-40 shrink-0 flex-col overflow-hidden rounded-3xl sm:h-48 lg:hidden short-land:hidden">
        {chatPanel}
      </div>
    </main>
  );
}
