# Feature check: PlateUp, Balatro, Jackbox

*Companion to [design.md](design.md). Draft 1, 16 Dec 2026.*

The goal: don't miss anything that makes these three games work, while keeping Hearthship one game rather than three stuck together. We borrow *why* a feature works, never its content or look.

## The cohesion rule

A feature gets in only if it feeds at least one of the four pillars:

1. **Power**: power from every job, surges, the parts on the power line
2. **Scrap**: the one currency
3. **The Devourer**: time pressure
4. **The crew**: rooms, running, talking

If it doesn't, we leave it out, however good it is in its own game.

**Verdicts:** ✅ already in the design · ➕ adopt (now added to design.md) · 🔁 adapt into our own form (added) · ⏭ skip, with a reason.

---

## Balatro: what makes the run addictive

| Feature | Why it works there | Ours | Verdict |
|---|---|---|---|
| Jokers that change scoring, in an order that matters | Endless combinations and "aha" moments | Parts on the power line, which a surge passes in order | ✅ |
| Chips × Mult, with big numbers rolling up | Clear, loud, satisfying | A surge that visibly swells as it passes each part, and a jump gauge that leaps | 🔁 Same math underneath, **no numbers on screen** (Ethan: the points didn't make sense) |
| Rising blinds with a boss each ante | Pressure that builds | Targets that rise, a boss each sector | ✅ |
| Boss shown ahead with a rule twist | You plan around it | Twist shown one stop ahead | ✅ |
| Choosing which hand to play | The player's skill each turn | Mixing kinds of power, and the Core timing surges | ✅ |
| **Planet cards level up a hand type** | A long-term plan for the run ("I'm a flush build") | Nothing: kinds of power never got stronger | ➕ **Tune-ups**: each one levels a kind of power |
| **Tarot / one-shot consumables** | Small tactical tools and surprises | Nothing | 🔁 **Gadgets**: 2 shared slots, anyone can use one |
| **Booster packs** (pick 1 of several) | A burst of choice and discovery | Nothing | 🔁 **Crates** in the shop |
| **Vouchers** (a permanent upgrade per ante) | A bigger decision every so often | Only an extra part socket | 🔁 **Refits**: one per port |
| **Skipping a blind for a tag** | Risk against reward | Nothing | 🔁 **Shortcut lanes** on the map |
| Editions (foil, holographic, etc.) | Rare, exciting versions of jokers | Golden parts | ✅ (kept to one finish, for clarity) |
| Money with interest, and selling | Economic tension | Scrap with interest, sell for half | ✅ |
| Starting decks and stakes | Replay with variety and challenge | Ships and stakes | ✅ |
| Collection with locked silhouettes | Discovery and completion | Field Guide | ✅ (now covers parts too) |
| **Challenges** (fixed rule runs) | Hand-made puzzles | Only the daily galaxy | ➕ **Challenges** |
| Run info always readable | Trust in the numbers | Nothing | ➕ **Ship log** from any phone in a pause |
| Instant restart | "One more run" | Nothing | ➕ **Same crew, new run** with one tap |
| Seeded runs | Sharing and comparing | Daily galaxy | ✅ |
| Changing the cards in your deck (enhancing, removing) | Deep long-term building | — | ⏭ We have no cards. Tune-ups and the parts already cover building. |

## PlateUp: what makes the co-op work

| Feature | Why it works there | Ours | Verdict |
|---|---|---|---|
| Few must-do jobs at once, switch freely | Fun with only 2 players | The heat rule and switching | ✅ |
| **No seats: anyone does anything, and things get carried between stations** | Work splits up by itself; nobody is stuck in one role | Seats with their own phone screens | 🔁 **Shared jobs** (Ethan, 16 Dec): shells to the guns, power cells to sockets, patches to breaches, snacks to passengers (design §3.5) |
| **Move + one interact button, the same for everyone** | Anyone can pick it up in seconds | Tap-a-room plus a different gesture per station | 🔁 **Two-thumb phone controller held sideways**: a floating stick and one big button whose icon shows what it will do (design §4) |
| Automation as progression | Lets a small crew scale up | Automation parts | ✅ |
| **Untimed prep phase** between rushes | Calm planning; families can talk | The shop was on a 25 s timer | ➕ **Ready-up shops**: ports are untimed, hyperspace waits for players |
| **Building the restaurant layout** | Spatial puzzle, ownership | Part order only | 🔁 **Bolt-on rooms** placed on sockets as the ship grows, plus **room swap** at ports |
| A blueprint choice each day | Steady new options | Shop shelf | ✅ |
| **Cards that add difficulty for reward** | The crew picks its challenge | Nothing | 🔁 **Contracts** at sector start, picked with the tug-of-war |
| **A walk-around HQ as the lobby** | You learn the controls while choosing settings | A plain lobby | ➕ **Junkyard lobby** |
| A practice area | Learn the controls without pressure | Nothing | ➕ **Practice heap** in the Junkyard |
| **XP and cosmetic unlocks** | Steady progress even after losing | Achievement unlocks only | ➕ **Crew XP track** and **cosmetics** |
| Scaling with player count | Fair at any size | Director plus targets | ✅ |
| Continuing past the win | Long-tail play | Endless mode | ✅ |
| Carrying something into the next run (franchise) | Long-term goal | — | 🔁 **Junkyard blueprints**: kept forever, mostly new options, plus a capped set of upgrades to the starting wreck. That's what makes the early runs hard and the first win earned. |
| Hundreds of appliances to place | Depth for its players | — | ⏭ Too much building for families on a couch. Room swap is enough. |

## Jackbox: what makes the party work

| Feature | Why it works there | Ours | Verdict |
|---|---|---|---|
| Room code + QR, nothing to install | Zero friction | Same | ✅ |
| Room code always on screen | Late joiners | Not stated | ➕ Small code in a corner of the TV at all times (unless hidden) |
| **VIP: the first phone controls the game** | No one needs a controller or remote | Nothing | ➕ **Captain phone** |
| **Audience mode** beyond the player cap | Everyone in the room can take part | Nothing | 🔁 **Mission Control** for watchers |
| **Family-friendly filter** | Safe for kids | Nothing for names | ➕ **Family mode** (on by default) |
| **Extended timers** | Slower players keep up | Per-player Cadet assist | ➕ **Cozy** setting: more Devourer time for everyone |
| **Hide the room code** (streaming) | No uninvited guests | Nothing | ➕ Setting |
| Reconnecting to your character | Phones sleep | Rejoin token | ✅ |
| **End-of-game awards** | Everyone gets a moment | Logbook card | ➕ **Crew awards** on the logbook card |
| Short sessions | Fits an evening | Short trip mode, parking | ✅ |
| Players drawing their own avatar | Personality, laughs | Generated faces | ⏭ For now. Maybe later: a 10-second doodle as a suit patch. |
| **Writing prompts and jokes** | The core of most Jackbox games | — | ⏭ On purpose. The comedy comes from systems, not from prompts (Yap Trap's main weakness). |

---

## What changed in design.md

- **Engine:** Tune-ups, Gadgets, Crates, Refits (§6.7)
- **Shopping:** Ready-up shops (§6.6)
- **Run:** Shortcut lanes, Contracts (§7.2); a ship that grows with bolt-on rooms (§3.4); Room swap at ports (§7.3)
- **Meta:** the Junkyard and its blueprints, the Logbook, Challenges, crew XP and cosmetics, crew awards, ship log, one-tap restart (§13)
- **Hosting a game night:** Junkyard lobby, practice heap, Captain phone, Mission Control audience, Family mode, Cozy setting, hide room code (§15)
