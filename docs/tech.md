# Engine and visuals

*Companion to [design.md](design.md). Draft 1, 16 Dec 2026. Nothing here is based on Yap Trap: not its code, its look or its tech choices.*

---

## 1. Decision: TypeScript + Three.js (Ethan, 16 Dec; it began as "we can try TypeScript and PixiJS for now")

| Part | Choice |
|---|---|
| TV game | **TypeScript + Three.js** (WebGL 2 today, WebGPU when it's dependable): toon materials, real lamp light and shadows, and one full-screen ink pass |
| Phones | The same TypeScript codebase: a two-thumb controller (stick + one big button), held sideways, in the phone's browser |
| Game rules | One **pure TypeScript simulation**, deterministic and seeded, shared by the TV, the bots and the headless test runner |
| Desktop / Steam (later) | Wrap the same web build in a desktop shell (Tauri or Electron) |
| Godot | The fallback. See §2 for why it wasn't chosen and what would change that |

**Update (16 Dec):** Ethan picked the inked storybook look and asked to try it in **top-down 3D**. The 3D test uses **Three.js** (WebGL 2): cel-shaded materials, real lamp light and shadows, and one full-screen ink pass that draws outlines (with a slight hand-drawn wobble that holds still from frame to frame), hatches the shadows and adds paper grain. The host is assumed to be a PC or laptop driving the TV, not a Fire Stick-class device. Ethan then chose 3D ("3d looks better"), with one rule: **it must look clean.** So rooms carry only stations and a few cozy pieces, lines are steady (no wobbling "boil"), hatching is light and only in deep shadow, and the frame is rendered at twice the screen size so edges stay smooth. Three.js replaces PixiJS on the TV. **Phones (16 Dec, later the same day):** phones briefly drew their own small 3D scenes, but with controller play (§5) they're a light two-thumb controller with no 3D at all, which also keeps them cool and fast on old phones.

The visual gap is **not** caused by the browser. How a game looks comes from art direction, animation, light and juice. Balatro is built on LÖVE, a small 2D framework, and gets its look from a strong palette, a CRT shader and very careful motion. §3 turns "much better" into a checklist we can test against.

---

## 2. Godot: is it possible, and should we?

**It is possible.** Godot 4 exports to the web, and its WebRTC classes work in a web export with no plugin ([Godot docs: WebRTC](https://docs.godotengine.org/en/4.6/tutorials/networking/webrtc.html)). Since 4.3, web exports run single-threaded, so plain static hosting works.

**It isn't the best fit for this game:**

| Need | TypeScript + Three.js | Godot 4 |
|---|---|---|
| Phones as controllers | Same codebase and language | Phones still need a separate web app in another language |
| One simulation for game, bots and 10,000 headless test runs | The same code runs in the browser and in Node, and it's fast | GDScript is much slower for mass runs, and the rules couldn't be shared with the phone code |
| TV with nothing to install | Instant load | The engine alone is a multi-megabyte download (my estimate: roughly 8–10 MB compressed) before any game content |
| Rendering on the web | WebGL 2, WebGPU in modern browsers | Web uses only the reduced "Compatibility" renderer on WebGL 2. WebGPU exists only in an experimental fork ([godotwebgpu](https://github.com/dwalter/godotwebgpu)) |
| Language | TypeScript everywhere | GDScript only on the web. C# web export still wasn't supported in 4.6 ([Godot forum](https://forum.godotengine.org/t/is-there-an-update-on-exporting-c-projects-to-web/128821)) |
| Visual tools | No editor. We build our own tuning tools (§5) | A strong editor: scenes, animation, particles, 2D lights |
| Native, Steam, consoles | Desktop via a wrapper; consoles would need a port | Native exports, with console ports through partners |
| How fast Claude can iterate | Fastest: edit, reload, screenshot in a browser | Slower: export, serve, check |

**When to revisit Godot:**
- if we decide to go Steam/console-first and drop the browser TV, or
- if the 3D mockups in Three.js can't reach the bar in §3 for reasons that come from the technology rather than the art.

Using Godot "partly" (for example Godot on the TV and web on the phones) costs the most: two languages and two copies of the rules, and none of the benefits of either option.

---

## 3. The visual bar: what "much better" means

Every screen has to pass this checklist before it ships.

| # | Rule | How we check it |
|---|---|---|
| 1 | **Readable from the couch.** Every gameplay object can be recognized by its silhouette at 3 m on a 50" TV. | Blur-and-greyscale screenshot test |
| 2 | **One art direction.** Each sector biome has a palette of 5–7 colors plus 1 accent, applied by a color grade. | Palette lint in the gallery tool |
| 3 | **Light.** Each scene has a key light. Toon materials get outlines from the ink pass and soft shadows from real lamps. Engines, power and lamps glow. | Review in the gallery tool |
| 4 | **Motion.** Everything moves with anticipation, follow-through, and squash and stretch. Tails, antennae and cables follow on springs. Nothing just pops in. | Slow-motion review |
| 5 | **Juice budget.** Freeze frames of 80 ms at most on big moments. Screen shake is capped and can be turned off. Particle counts are budgeted. | Debug overlay |
| 6 | **The surge** is the one loud thing: it swells as it passes each part, the jump gauge leaps, and the pitch rises. No numbers on the TV. | Review |
| 7 | **Clean screens.** No subheadings, labels or explanatory text on the TV. During play the TV shows only the Devourer timer and the jump gauge (plus the room code and QR in a corner while people can join), and **no numbers**. Icons and the ship itself carry the rest, and gauges are part of the ship where possible. At most 2 fonts. No text smaller than 28 px at 1080p on the TV. | Lint, plus a "count the words" check per screen |
| 8 | **The phone** uses the same art direction, with big shapes, 60 fps, haptics and no scrolling. | Device test |
| 9 | **Performance:** 60 fps at 1080p on a 5-year-old laptop's built-in graphics. 4K supported. Lower-detail tiers kick in automatically. | Automated benchmark scene |
| 10 | **Sharp at any size.** 3D renders at 2× and is scaled down, with a final FXAA pass; icons and UI are vectors. | 4K screenshot test |
| 11 | **Generated content never looks generated.** Everything passes the no-jank rules (design §9.8). | Validators and contact sheets |
| 12 | **Nothing clips or floats.** Characters never pass through props, creatures swim through space or hold onto a surface, never stand on nothing, and HUD markers sit on what they point at. | The critic pass (below) |

**The critic pass (Ethan, 16 Dec).** Before any build is shown, a separate reviewer agent ([.claude/agents/critic.md](../.claude/agents/critic.md)) screenshots fixed moments on the TV and phones and goes through the checklist above. It also reviews the design against [design.md](design.md) and [benchmarks.md](benchmarks.md). It reports ranked problems with screenshots; it doesn't fix them. It looks at the build fresh, without the builder's reasoning, so it catches what the builder stopped seeing.

---

## 4. Art pipeline

**How the style is chosen.** It has to be really polished, fairly detailed and stylized, and above all it has to suit this game:
- **Survives recombination.** Any part next to any other part looks like it was drawn together. Line weight, texture and lighting come from shared rules, not from each picture.
- **Detail that comes for free.** Rivets, wear, rust, fabric and grime come from materials and shaders, so every generated shape gets the same richness without extra drawing.
- **Looks best in the dark.** Most of the game is lamp light against darkness, so the style has to come alive under real lamp light and shadow.
- **Readable at couch distance** even when detailed.


- **Parts, not pictures.** Ships, rooms, crew, aliens and boss bodies are built from simple low-poly 3D parts with flat toon colors; the ink pass draws every outline, so parts made separately still look drawn together. The generator assembles them (see design §9).
- **The ship is rebuilt from parts whenever it grows:** rooms, hull outline, trims and paint, so it always reads as one ship (design §9.6).
- **No jank:** every generated thing passes the validators and contact-sheet review in design §9.8.
- **Planets and space are shaders:** sphere lighting, atmosphere, clouds, rings, nebulae and parallax star layers. That gives endless variety with no extra drawing.
- **Characters** are one gumdrop body plus accessories, animated in code (walk bob, mitten swing, work bob, hop) with spring physics for secondary motion. Creatures are simple segmented bodies that swim (no spider legs: Ethan's rule). Animations are data curves we can tune.
- **Hand-animated moments** (boss intros, the wreck, title) can use a tool like Rive if code animation isn't enough.
- **Who draws the parts** is still open:

| Option | Good | Risk |
|---|---|---|
| **A. Claude authors 3D parts + shaders** | Fast, consistent, made for the generator | The ceiling depends on the chosen style; must be proven in mockups |
| **B. Commission an illustrator** for a style guide and key parts, drawn in our parts format | The highest ceiling | Cost and lead time |
| **C. AI-generated images** | Fast to try | Inconsistent, doesn't fit a parts system, licensing questions. Not for final art |

Recommendation: **A for the mockups.** Decide on B after Ethan sees them.

---

## 5. Code structure

```
packages/
  sim/       the game rules: no DOM, no clock, seeded random, fixed 60 Hz step
  content/   ship parts, alien parts, boss parts, events: typed data, validated on build
  bots/      bot crew, sends the same intents as a phone
  net/       transports: WebRTC (internet) and WebSocket (LAN), one channel API
  tv/        Three.js renderer, ink pass, audio, TV screens
  phone/     the two-thumb controller (no 3D)
tools/
  simrun/    headless runner: thousands of runs in parallel, balance reports
  gallery/   every generated part at many seeds, with screenshot tests
  tuner/     live sliders for juice and balance, usable from a phone during playtests
  replay/    seed + input log = an exact replay
```

**Principles:**
- **The TV is authoritative.** Phones send intents only.
- The simulation runs at a fixed 60 Hz (so input waits at most one 16 ms tick). The renderer interpolates at 60 fps or more and never changes game state.
- **A state hash every tick** for determinism tests across Chrome, Safari and Firefox.
- **Content is data:** adding a ship part or an alien part doesn't need code changes.
- **Tests:** unit tests for the rules, determinism tests, screenshot tests for the gallery, and the simulation targets in design §16.

**Networking:**
Local first (Ethan, 16 Dec: latency matters more with controller play):
- **The game runs on the PC at the TV.** There is no game server. Phones talk to that PC straight over the home Wi-Fi.
- **Desktop app as host.** A small desktop shell (Tauri or Electron) runs the game and also serves the controller page on the home network, so the QR code points phones at the PC itself and play works with the internet down. In a plain browser host, WebRTC data channels with a tiny signaling service do the same job; on one Wi-Fi they connect directly (no relay).
- **Inputs:** the stick at 60 Hz on an unordered, unreliable channel (a late packet is dropped, never queued), and button down/up on a reliable one. The steady stream also keeps the phone's Wi-Fi from napping, which is the main cause of lag spikes.
- **Input is applied on the very next tick** (60 Hz, so at most 16 ms), stamped with that tick so replays and the state hash stay exact. Characters accelerate a little so small jitter can't be seen.
- **Feedback on the phone is local and instant:** the button press and the buzz happen before the TV catches up.
- **Budget:** thumb to PC under 30 ms on home Wi-Fi; thumb to TV picture 50–100 ms in total, most of it the TV itself, so the lobby reminds people to turn on Game Mode. (Estimates until we measure.)
- **A lobby check** pings each phone and shows a warning on that player's icon if their connection is bad.
- Phones talk only to the host, never to each other, and rejoin their character with a secret token.

**Controllers today (prototype, 17 Dec):** three ways in, all sending the same intents to the
same `Host` (`mockups/src/game/net/`):
- **The controller app** (`controller/`, Expo Go on iPhone or Android): native multitouch and real
  haptics. It opens a plain WebSocket to `ws://<PC>:5173/hs-ws`, which the Vite dev server bridges
  to the TV page's relay events, so the app looks exactly like a phone page to the game. It finds
  the PC from where Expo Go loaded it, a scan of the TV's QR code, or a typed address.
- **pad.html** in the phone's browser, the no-install fallback, over Vite's HMR socket.
- **Game controllers** on the PC through the browser's Gamepad API (`net/gamepads.ts`), with rumble.
The dev server stands in for the desktop host app until there is one.

**Audio:**
- Web Audio for sound effects and the babble synth.
- **Adaptive music:** stems that layer in as the Devourer gets closer and drop out in calm moments.
- Opus files for the dispatcher's lines.

**Hosting:**
- The source repo stays private.
- The built site goes to the separate **public** repo `hearthship/hearthship.github.io`, served by GitHub Pages at hearthship.github.io. On a free org, Pages only works for public repos. That repo stays empty until the first mockup or build, so nothing is public before then.
- Never on ethanstirnemann.com.
