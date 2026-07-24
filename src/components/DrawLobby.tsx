"use client";

import { useState } from "react";
import Link from "next/link";
import type { Player, RoomSettings } from "@/lib/types";
import { ALL_CATEGORIES } from "@/lib/words";
import { getAvatar } from "@/lib/avatars";
import ChatBox, { type ChatEntry } from "@/components/ChatBox";

type DrawLobbyProps = {
  code: string;
  players: Player[];
  settings: RoomSettings;
  isHost: boolean;
  hostId: string;
  myId: string;
  chatEntries: ChatEntry[];
  onChat: (text: string) => void;
  onUpdateSettings: (settings: RoomSettings) => void;
  onStartGame: () => void;
  onBack: () => void;
  onKick: (id: string) => void;
};

const DRAW_TIME_OPTIONS = [30, 45, 60, 90, 120];
const ROUNDS_OPTIONS = [1, 2, 3, 4, 5];
const MAX_PLAYERS_OPTIONS = [2, 3, 4, 5, 6, 7, 8, 10, 12];
const WORD_COUNT_OPTIONS = [2, 3, 4];
const HINTS_OPTIONS = [0, 1, 2, 3];

const RULES = [
  { icon: "✏️", text: "The drawer picks a secret word and draws it on the canvas." },
  { icon: "💬", text: "Everyone else types guesses — the faster you guess, the more points!" },
  { icon: "🎨", text: "The drawer earns points for each correct guess their team makes." },
  { icon: "💡", text: "Hints reveal letters over time if nobody has guessed yet." },
  { icon: "🏆", text: "After all rounds, the player with the most points wins!" },
];

export default function DrawLobby({
  code,
  players,
  settings,
  isHost,
  hostId,
  myId,
  chatEntries,
  onChat,
  onUpdateSettings,
  onStartGame,
  onBack,
  onKick,
}: DrawLobbyProps) {
  const [showRules, setShowRules] = useState(false);

  function updateSetting<K extends keyof RoomSettings>(
    key: K,
    value: RoomSettings[K]
  ) {
    onUpdateSettings({ ...settings, [key]: value });
  }

  function toggleCategory(cat: string) {
    const current = settings.selectedCategories ?? [];
    const next = current.includes(cat)
      ? current.filter((c) => c !== cat)
      : [...current, cat];
    updateSetting("selectedCategories", next);
  }

  function copyLink() {
    const url = window.location.origin + window.location.pathname;
    navigator.clipboard.writeText(url);
  }

  return (
    <div className="flex flex-1 min-h-0 flex-col items-center gap-4 sm:gap-6 p-3 sm:p-4 pt-4 sm:pt-6 bg-dots overflow-y-auto">
      {/* Header: [navigation] [title] [balance] — the title stays centred and never wraps under the buttons */}
      <div className="animate-slide-up flex w-full max-w-5xl shrink-0 flex-col items-center gap-2">
        <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="flex items-center gap-1.5 justify-self-start sm:gap-2">
            <Link
              href="/"
              aria-label="Home"
              className="rounded-xl bg-surface-lighter px-2.5 py-1.5 text-xs font-bold text-foreground/50 transition-all hover:bg-surface-light hover:text-foreground/80 active:scale-90 sm:px-3"
            >
              ←<span className="hidden sm:inline"> Home</span>
            </Link>
            {/* Only the host moves the room between lobbies */}
            {isHost && (
              <button
                onClick={onBack}
                aria-label="Back to games"
                className="rounded-xl bg-surface-lighter px-2.5 py-1.5 text-xs font-bold transition-all hover:bg-accent hover:text-white active:scale-90 sm:px-3"
              >
                ⇠<span className="hidden sm:inline"> Games</span>
              </button>
            )}
          </div>
          <h1 className="bg-gradient-to-r from-pink-400 to-amber-400 whitespace-nowrap bg-clip-text text-2xl font-black text-transparent sm:text-3xl">
            🎨 Draw & Guess
          </h1>
          <div />
        </div>
        <div className="flex items-center justify-center gap-3">
          <div className="glass flex items-center gap-2 rounded-2xl px-3 py-1.5 sm:gap-3 sm:px-5 sm:py-2">
            <span className="text-xs uppercase tracking-wider text-foreground/40">Room</span>
            <span className="font-mono text-lg font-black tracking-[0.2em] text-cyan sm:text-xl">
              {code}
            </span>
            <button
              onClick={copyLink}
              className="rounded-lg bg-surface-lighter px-2.5 py-1 text-xs transition-all hover:bg-accent hover:text-white active:scale-90"
              title="Copy invite link"
            >
              📋 Copy
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex w-full max-w-5xl flex-1 flex-col gap-4 lg:flex-row min-h-0">
        {/* Left: Settings */}
        <div className="animate-slide-up glass rounded-3xl p-4 sm:p-5 lg:w-72" style={{ animationDelay: "100ms" }}>
          <h2 className="mb-4 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-foreground/50">
            <span className="text-base">⚙️</span> Settings
            {!isHost && <span className="text-[10px] text-foreground/30 normal-case">(host only)</span>}
          </h2>
          <div className="flex flex-col gap-3">
            <SettingRow label="👥 Max Players">
              <Select
                options={MAX_PLAYERS_OPTIONS}
                value={settings.maxPlayers}
                onChange={(v) => updateSetting("maxPlayers", v)}
                disabled={!isHost}
              />
            </SettingRow>
            <SettingRow label="🌐 Language">
              <Chip>English</Chip>
            </SettingRow>
            <SettingRow label="⏱️ Draw Time">
              <Select
                options={DRAW_TIME_OPTIONS}
                value={settings.drawTime}
                onChange={(v) => updateSetting("drawTime", v)}
                disabled={!isHost}
                suffix="s"
              />
            </SettingRow>
            <SettingRow label="🔄 Rounds">
              <Select
                options={ROUNDS_OPTIONS}
                value={settings.rounds}
                onChange={(v) => updateSetting("rounds", v)}
                disabled={!isHost}
              />
            </SettingRow>
            <SettingRow label="📝 Words">
              <Select
                options={WORD_COUNT_OPTIONS}
                value={settings.wordCount}
                onChange={(v) => updateSetting("wordCount", v)}
                disabled={!isHost}
              />
            </SettingRow>
            <SettingRow label="💡 Hints">
              <Select
                options={HINTS_OPTIONS}
                value={settings.hints}
                onChange={(v) => updateSetting("hints", v)}
                disabled={!isHost}
              />
            </SettingRow>

            {/* Custom words toggle */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs font-semibold text-foreground/60">✏️ Custom Words</span>
              <button
                disabled={!isHost}
                onClick={() => updateSetting("useCustomWords", !settings.useCustomWords)}
                className={`relative h-6 w-11 rounded-full transition-colors disabled:opacity-30 ${
                  settings.useCustomWords ? "bg-accent" : "bg-surface-lighter"
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    settings.useCustomWords ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {/* Custom words textarea */}
            {settings.useCustomWords && (
              <div className="flex flex-col gap-1.5 pt-1">
                <textarea
                  disabled={!isHost}
                  value={settings.customWords}
                  onChange={(e) => updateSetting("customWords", e.target.value)}
                  placeholder={"cat, pizza, Eiffel Tower\none word per line or comma-separated\n(min 3 words required)"}
                  rows={5}
                  className="w-full resize-none rounded-xl border border-surface-lighter bg-surface px-3 py-2 text-xs text-foreground placeholder:text-foreground/20 focus:border-accent focus:outline-none disabled:opacity-30 transition-colors"
                />
                {(() => {
                  const count = settings.customWords
                    .split(/[,\n]/)
                    .map((w) => w.trim())
                    .filter((w) => w.length > 0).length;
                  return (
                    <p className={`text-[10px] ${count > 0 && count < 3 ? "text-danger" : "text-foreground/30"}`}>
                      {count} word{count !== 1 ? "s" : ""} — need at least {settings.wordCount} to start
                    </p>
                  );
                })()}
              </div>
            )}
          </div>

          {/* Word categories (only when not using custom words) */}
          {!settings.useCustomWords && (
            <div className="pt-2">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-foreground/60">📂 Categories</span>
                {(settings.selectedCategories?.length ?? 0) > 0 && (
                  <button
                    disabled={!isHost}
                    onClick={() => updateSetting("selectedCategories", [])}
                    className="text-[10px] text-foreground/30 hover:text-foreground/60 transition-colors disabled:pointer-events-none"
                  >
                    reset
                  </button>
                )}
              </div>
              <p className="text-[10px] text-foreground/30 mb-2">
                {(settings.selectedCategories?.length ?? 0) === 0 ? "All categories (tap to filter)" : `${settings.selectedCategories.length} selected`}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {ALL_CATEGORIES.map((cat) => {
                  const active = (settings.selectedCategories ?? []).includes(cat);
                  return (
                    <button
                      key={cat}
                      disabled={!isHost}
                      onClick={() => toggleCategory(cat)}
                      className={`rounded-lg px-2 py-1 text-[10px] font-bold transition-all disabled:opacity-40 ${
                        active
                          ? "bg-accent/80 text-white"
                          : "bg-surface-lighter text-foreground/50 hover:bg-surface-light"
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* How to play */}
          <div className="mt-4 pt-4 border-t border-surface-lighter/40">
            <button
              onClick={() => setShowRules(!showRules)}
              className="w-full flex items-center justify-between text-xs font-bold text-foreground/40 hover:text-foreground/70 transition-colors"
            >
              <span>ℹ️ How to play</span>
              <span>{showRules ? "▲" : "▼"}</span>
            </button>
            {showRules && (
              <ul className="mt-3 flex flex-col gap-2">
                {RULES.map((r, i) => (
                  <li key={i} className="flex items-start gap-2 text-[11px] text-foreground/50 leading-snug">
                    <span className="shrink-0">{r.icon}</span>
                    <span>{r.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Center: Players */}
        <div className="animate-slide-up flex-1 glass rounded-3xl p-4 sm:p-5 flex flex-col max-h-72 sm:max-h-80 lg:max-h-none" style={{ animationDelay: "200ms" }}>
          <h2 className="mb-4 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-foreground/50">
            <span className="text-base">🎭</span> Players
            <span className="ml-auto rounded-full bg-accent/20 px-2.5 py-0.5 text-xs font-bold text-accent-light">
              {players.length}/{settings.maxPlayers}
            </span>
          </h2>
          <div className="flex-1 min-h-0 overflow-y-auto">
            <ul className="flex flex-col gap-2 stagger">
              {players.map((p) => (
                <li
                  key={p.id}
                  className="animate-slide-up flex items-center gap-3 rounded-2xl bg-surface-light/50 px-4 py-3 transition-all hover:bg-surface-lighter/50"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface-lighter text-lg shrink-0">
                    {getAvatar(p.id)}
                  </div>
                  <span className="font-bold truncate">{p.name}</span>
                  {p.id === hostId ? (
                    <span className="ml-auto shrink-0 rounded-lg bg-warning/20 px-2 py-0.5 text-[10px] font-bold uppercase text-warning">
                      👑 Host
                    </span>
                  ) : isHost && p.id !== myId ? (
                    <button
                      onClick={() => onKick(p.id)}
                      className="ml-auto shrink-0 rounded-lg bg-danger/10 px-2 py-0.5 text-[10px] font-bold text-danger/60 hover:bg-danger/20 hover:text-danger transition-all"
                      title={`Kick ${p.name}`}
                    >
                      ✕
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>

          {/* Start / Wait */}
          <div className="mt-4 pt-4 border-t border-surface-lighter/50">
            {isHost ? (
              <button
                onClick={onStartGame}
                disabled={players.length < 2}
                className="w-full rounded-2xl bg-gradient-to-r from-pink-500 to-amber-500 py-4 text-lg font-black text-white transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-30 disabled:hover:scale-100 disabled:cursor-not-allowed animate-pulse-glow"
              >
                {players.length < 2 ? "⏳ Waiting for players..." : "🎨 START DRAWING"}
              </button>
            ) : (
              <div className="flex items-center justify-center gap-2 py-4 text-foreground/40">
                <div className="animate-wiggle text-xl">⏳</div>
                <span className="font-medium">Waiting for host...</span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Chat */}
        <div className="animate-slide-up glass rounded-3xl overflow-hidden lg:w-72 max-h-60 sm:max-h-80 lg:max-h-none lg:self-stretch flex flex-col" style={{ animationDelay: "300ms" }}>
          <div className="shrink-0 px-4 pt-4 pb-2">
            <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-foreground/50">
              <span className="text-base">💬</span> Chat
            </h2>
          </div>
          <div className="flex-1 min-h-0 overflow-hidden">
            <ChatBox
              entries={chatEntries}
              onGuess={onChat}
              disabled={false}
              placeholder="Say hi! 👋"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function SettingRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-9 items-center justify-between gap-3">
      <span className="text-xs font-semibold text-foreground/60">{label}</span>
      <div className="w-24 text-right">{children}</div>
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-block w-full rounded-xl bg-surface-lighter px-3 py-1.5 text-center text-xs font-bold text-foreground/50">
      {children}
    </span>
  );
}

function Select({
  options,
  value,
  onChange,
  disabled,
  suffix = "",
}: {
  options: number[];
  value: number;
  onChange: (value: number) => void;
  disabled: boolean;
  suffix?: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      disabled={disabled}
      className="w-full rounded-xl border border-surface-lighter bg-surface-light px-3 py-1.5 text-center text-xs font-bold text-foreground focus:border-accent focus:outline-none disabled:opacity-30 transition-colors cursor-pointer"
    >
      {options.map((opt) => (
        <option key={opt} value={opt}>
          {opt}{suffix}
        </option>
      ))}
    </select>
  );
}
