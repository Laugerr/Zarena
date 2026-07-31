# 🗺️ Zarena — Release Notes & Roadmap

🌐 **Live:** [zarena.vercel.app](https://zarena.vercel.app/)

---

## 🚀 v1.0 — Playable Party Games Baseline ✅

> First public release. The foundation is live and playable.

### 🧱 Platform

- [x] ⚡ Next.js 15 App Router + TypeScript + Tailwind CSS v4
- [x] 🎈 PartyKit realtime WebSocket room server
- [x] 🏠 Create-room and join-room flow
- [x] 🔑 Shareable 6-character room codes
- [x] 🦊 Random fun player names + editable before joining
- [x] 🛰️ Realtime player join/leave tracking
- [x] 👑 Host detection and host-only controls
- [x] ⚙️ Room settings synced through PartyKit
- [x] 🕹️ Game-mode selection hub (Draw & Guess / GeoGuess)
- [x] 🚢 Deployable on Vercel + PartyKit
- [x] 🌐 Live deployment at zarena.vercel.app

### 🎨 Draw & Guess

- [x] 🎬 Game phases: lobby → word pick → drawing → round end → game end
- [x] 🖌️ Canvas drawing with realtime stroke sync
- [x] 🧽 Clear canvas
- [x] 💬 Chat and guess input
- [x] ✅ Correct-guess detection
- [x] ⏱️ Round timer
- [x] 💡 Progressive letter hints
- [x] 🧮 Time-based scoring with drawer bonus
- [x] 🏆 Scoreboard and end-of-game leaderboard
- [x] 🛑 Host can end an active game early

### 🌍 GeoGuess

- [x] 🌐 GeoGuess lobby and settings
- [x] 🎲 Random world location generation
- [x] 🛣️ Google Street View display
- [x] 📍 Interactive Leaflet map guessing
- [x] 📏 Haversine distance scoring (max 5,000 pts)
- [x] 🧭 Round results with location reveal
- [x] 🏆 Shared cumulative scoreboard

---

## ✨ v1.1 — Polish & Release Readiness ✅

> Stability, UX, and multiplayer resilience improvements.

### 🔧 Resilience

- [x] 🔌 Connection lost UI with animated reconnect indicator
- [x] 🔄 Disconnect handling — host migration, drawer disconnect auto-advances turn
- [x] 🧩 Late-join sync — new players receive full game state on connect
- [x] 🔀 Picking phase disconnect — auto-skips if drawer leaves during word selection

### 🎨 Draw & Guess Polish

- [x] 🖊️ Smooth bezier drawing (quadraticCurveTo through midpoints)
- [x] 📚 500+ curated drawable words in 10 categories
- [x] 📂 Word category filter — host picks which categories to use
- [x] ✏️ Custom words — host can paste their own list
- [x] 🔒 Correct-guesser private chat (whisper) — visible only to drawer + other correct guessers
- [x] 🖼️ Canvas preview on round end screen alongside score deltas
- [x] 🏅 Rank movement arrows (↑↓) in round results
- [x] 🔄 Rematch button — host restarts without leaving

### 🌍 GeoGuess Polish

- [x] 📍 120+ curated city-centre locations across all continents
- [x] 🛣️ `source=outdoor` + `radius=1500m` ensures navigable street-level views
- [x] 💡 Progressive geo hints — continent (33% elapsed) → country (66% elapsed)
- [x] 📊 Results map shows every player's pin + dashed line to real location
- [x] ⛶ Expand-map button on mobile for full-screen pin placement

### 🔊 Sound Effects

- [x] 🎉 Correct guess — ascending happy chord
- [x] ⏰ Round end — descending resolve
- [x] 🏆 Game end — victory fanfare
- [x] 🎮 Game start — upward sweep
- [x] ⏱️ Urgent timer tick (last 10 seconds)
- [x] 💡 Hint revealed — two-note chime

### 👑 Host Tools

- [x] 🦵 Kick player — host can remove AFK players from lobby or game
- [x] ✕ End game early button
- [x] 🔄 Rematch from game end screen

### 🎊 Celebration

- [x] 🎊 Canvas confetti burst on game end (180 pieces, 5 seconds, gravity + fade)
- [x] 🎉 "You got it!" personal flash when you guess correctly
- [x] 🔥 "So close!" private toast when your guess is 1–2 letters off (Levenshtein)
- [x] ✅ "Everyone got it!" chat message when all non-drawers guess correctly

---

## 🎨 v1.2 — Drawing Tools Deep Dive ✅

> Professional-grade drawing tools that make the game feel great.

- [x] ✏️ **Pen tool** — smooth bezier strokes with pressure feel
- [x] 🧹 **Eraser tool** — white brush with eraser cursor
- [x] 🪣 **Flood fill tool** — BFS flood fill with 30-unit tolerance for anti-aliased edges; replicated to all clients and stored in stroke history
- [x] 📏 **Line tool** — click + drag with live preview on overlay canvas; commits straight 2-point stroke on release
- [x] 👁️ **Cursor preview** — circle follows mouse, sized and colored to match current brush
- [x] ↩️ **Undo** — removes last stroke (button + Ctrl+Z / Cmd+Z); synced to all clients
- [x] 🎨 18-color palette (expanded from 15)
- [x] 🃏 **Word picker polish** — each word shows blank pattern (`_ _ _ _ _`) + category badge
- [x] 💡 **Hint letter animation** — revealed letters pop in with spring bounce (`animate-pop`)
- [x] 👀 **Drawer guess counter** — top bar shows `X/Y guessed` live for the drawer

---

## 🛡️ v1.3 — Stability & Security ✅

> A full bug hunt with scripted multiplayer tests: rooms no longer break, and the server stops trusting clients.

### 🔌 Rooms That Don't Break

- [x] 🪪 **Stable player ID** — refreshing or losing Wi-Fi no longer turns you into a "ghost"
- [x] ⏳ **30s reconnect grace** — come back within 30 seconds and keep your seat and score
- [x] 👑 **Host handover announced** — the new host gets the crown and the controls (rooms used to soft-lock)
- [x] 🏷️ Host badge follows the real host, not whoever is first in the list
- [x] ⏱️ **One room reset** cancels every pending timer — ending a game no longer restarts it 5–8s later
- [x] 🦵 **Real kick** — kicked players see "You were kicked" and can't rejoin
- [x] 🚪 **Room full** screen when the player limit is reached
- [x] 🚦 Game returns to the lobby when fewer than 2 players are left
- [x] ↩️ **Undo fixed** — no longer wipes the drawer's whole canvas; drawer and guessers stay in sync
- [x] 🗺️ Maps load only in the browser — room links no longer return HTTP 500
- [x] 🔕 Timer tick sound only plays while drawing or guessing

### 🔒 Server Safety

- [x] 🧹 Malformed messages are ignored instead of throwing errors
- [x] 📏 Names (20 chars) and chat (100 chars) are trimmed and capped
- [x] ⚙️ Settings clamped to sane ranges (rounds, timers, player count, categories)
- [x] 🖌️ Strokes validated (points, colors, sizes) and capped per turn
- [x] 🐢 Rate limits on chat, guesses and actions
- [x] 🎯 The drawer can only pick one of the offered words

---

## 🎯 v1.4 — Gameplay Fixes ✅

> Making every round fair, readable and bug-free.

### 🎨 Draw & Guess

- [x] 💡 **Hints add letters** — each hint keeps the letters already shown and reveals a new one; the last letter is never given away
- [x] 🔤 **Forgiving guesses** — case, accents, spaces and punctuation are ignored ("spiderman" = "Spider-Man")
- [x] 🙈 **Near misses stay private** — typos and messages containing the answer are only shown to the guesser
- [x] 🔒 **Private chat** — correct guessers and the drawer can talk again, and the drawer finally has a chat box
- [x] 🆕 Mid-game joiners are added to the turn order and get to draw
- [x] ⏳ Live countdown on the round-end and Geo results screens, and late joiners land on the right results screen

### 🏠 Lobby

- [x] 👀 **Shared lobby** — guests follow the host into the same game lobby and see the same settings

### 🧹 Cleanup

- [x] ✅ Fixed the remaining lint errors
- [x] 📚 Removed duplicate words from the word list
- [x] 🗑️ Stopped tracking `.partykit/` state and the old favicon in git

---

## ☁️ v1.4.1 — New Game Server ✅

> The realtime server moved from hosted PartyKit to Cloudflare Workers — same game, new home.

- [x] ☁️ **Cloudflare Workers + Durable Objects** — every room runs in its own Durable Object via PartyServer
- [x] 🔌 Same `/parties/main/<room>` URLs, so the client and `partysocket` work unchanged
- [x] 🛠️ `npm run dev:party` now runs `wrangler dev` on port 1999, and `npm run deploy:party` deploys the server
- [x] 🧹 PartyKit config and package removed

---

## ✨ v1.5 — Feel & Fun ✅

> Making every round feel alive.

### 🎨 Draw & Guess

- [x] ⚡ **Live drawing** — guessers see strokes as they're drawn
- [x] 🎞️ **Timelapse replay** of the drawing at round end
- [x] 🖼️ **End-of-game gallery** of every drawing, saveable as an image
- [x] 😂 **Emoji reactions** — tap an emoji and it floats over the drawing for everyone
- [x] 🏆 **"Best drawing" votes** — one vote each in the end-of-game gallery, and never for your own
- [x] 🔥 **Bonus points** — first guess, guessing streaks, and drawings everyone gets
- [x] 🏅 **End-of-game titles** — "Fastest guesser", "Picasso", "On fire", "So close ×5"
- [x] 🔄 A drawer who refreshes while picking a word keeps their turn

### 📱 Every Screen

- [x] 📐 **Responsive layout** — every game screen fits phones, tablets and desktops, upright or sideways
- [x] 🔇 **Mute toggle** for sounds, remembered on your device
- [x] 🪶 **Lighter homepage** — images served as WebP at the size each screen needs

### 🌍 GeoGuess

- [x] 🗺️ Guess and results maps moved to Esri dark tiles, after the old ones started asking for an API key

---

## 🌍 v1.6 — GeoGuess Upgrade ✅

> Better locations, fairer hints, more ways to play.

- [x] 📸 **Checked locations** — about 760 real Street View spots in 155 cities, so no more blank screens
- [x] 🧭 **Softer hints** — which side they drive on, then the continent and the country's first letter
- [x] ⚖️ **Balanced regions** — every continent comes up equally often, with more cities in Africa, Oceania and South America
- [x] 🔁 No repeated cities within a game, and Amman is back in Jordan
- [x] 🗺️ **Region packs** — World, Europe, Asia, Africa, Americas or Oceania, with the map and the scoring adjusted to match
- [x] 🏳️ **Guess-the-country mode** — pick the right country out of four, faster answers score more
- [x] 🔥 **Streak mode** — how many countries in a row? One wrong answer and you're out

---

## 🚀 v2.0 — Party Edition 🚧

> More modes, more players, more party.

- [ ] 🎲 **Party mode** — rotate games automatically
- [ ] 👀 **Spectator mode** — watch without playing
- [ ] ⚡ **Speed round** — 20-second turns
- [ ] 🤝 **Team mode**
- [ ] 🧪 Automated test suite (`npm test`) for the server and browser
- [ ] 📖 README refresh (Next.js 16) + v2.0 release notes

---

## 🔮 Roadmap — Future Ideas

> Things that would make Zarena even better. No timeline, just ideas.

### 🎮 Gameplay

- [ ] 📜 Round history — see previous words in the session
- [ ] 🌡️ Difficulty presets — Easy / Normal / Hard (word pools + time)
- [ ] ⚡ Sudden death mode — one guess limit per player

### 🎨 Draw & Guess

- [ ] 📝 Text tool — add text labels to drawings
- [ ] 🖼️ Image stamp tool — basic shapes (circle, square, arrow)
- [ ] 📜 Canvas layers — separate background and foreground
- [ ] 🔁 Rotate / flip canvas

### 🌍 GeoGuess

- [ ] 🏙️ City-only mode vs. countryside mode
- [ ] 🗺️ Show heading/bearing hint after 80% of time
- [ ] 📡 Multiplayer Street View navigation — everyone explores together

### 🏘️ Social

- [ ] 🏘️ Public room browser — browse open rooms without a code
- [ ] 🧩 Additional games beyond Draw & Guess and GeoGuess
- [ ] 🏆 Persistent leaderboard across sessions
- [ ] 🌓 Dark / light mode toggle
- [ ] 🧑‍🎨 Player avatar customization

---

*Last updated: December 2026 🗓️*
