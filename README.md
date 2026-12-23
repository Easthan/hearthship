# Hearthship

*Formerly the placeholder "Hullabaloo".*

A couch co-op roguelite for 2–8 players. The TV shows your little spaceship from above with its roof off; phones (or game controllers) are the controllers. You found an old ship and you're flying it across a procedurally generated galaxy to the safe planet from your dreams, one step ahead of the Devourer. You fly it, build it up as you go, and keep its jump drive charged.

**Status:** playable prototype, being redesigned after the first family playtest (see [the redesign](docs/redesign.md) and [the game overview](docs/game-overview.html)).

## Play it (Windows or Mac)

1. Install **Node.js** (the LTS version) from <https://nodejs.org>, once.
2. Get this folder (clone it, or Code > Download ZIP on GitHub and unzip it).
3. Double-click **Start Hearthship (Windows).bat** or **Start Hearthship (Mac).command**.
   - The first start installs what it needs (a minute or two).
   - On a Mac, if it says the file can't be opened, right-click it > Open > Open (once). If it says it isn't allowed to run, open Terminal in this folder and run `chmod +x "Start Hearthship (Mac).command"`.
   - Allow Node.js on the network when Windows or macOS asks.
4. The TV picture opens in your browser. Put that screen on the TV and go full screen (F11 on Windows, Ctrl+Cmd+F on Mac).
5. Join with any mix of:
   - **The phone app** (best: two thumbs, real haptics). Install **Expo Go** from the App Store or Play Store, then point the phone's Camera at the code in the launcher window and tap *Open in Expo Go*. Tap the pink check to join.
   - **Any phone's browser**: scan the code on the TV.
   - **Game controllers** plugged into the computer: press any button.

Phones must be on the same Wi-Fi as the computer (or on the same Tailscale network: start with `node launch.mjs --host 100.x.x.x`). Keep the launcher window open while you play; close it to stop.

More detail on the phone app: [controller/README.md](controller/README.md).

## How a run works

1. **Pick your character.** Left and right change who you are, up and down change your color, and the button says you're ready. Shout adds a robot.
2. **Each stretch (about 2 minutes) has three steps:** feed the Hearth, reach the gate, pull the lever. Good work feeds the Hearth: shooting, dodging, fixing, catching scrap, delivering crates. The Hearth is the ship's engine, so a low fire means a slow ship, and the dark is right behind you.
3. **Choose the way.** Each route shows what's out there, a job, and what the job earns. Job rewards are free; everything else at a break costs scrap.
4. **Grow the ship.** You start with a cockpit and one shabby room behind it. At every stop a few loose rooms drift by and you can keep one: carry them about while you argue, and the first one bolted on is yours. Guns and hatches go on outside walls. While you carry something, green squares show where it fits. A helper arm works whatever is beside it by itself: a gun, a hatch, the crank, the snacks or a room's machine.
   Every room has one big machine: hold the button beside it to wind it up, and it works by itself until its ring of light runs out.
5. **Defend the fire.** Little moths come for the Hearth in waves, and a red mark shows which side. Get on the guns. Put a gun on another gun to make it stronger; in a break, a badge shows each side the next moths will come from, and its ring is full when that side is safe.
6. **Pick a twist.** A few times a run, choose one of two cards: something gets harder from then on, and you get something good for it.
7. **Beat Mother Moth** at the end of eight stretches: a fed Hearth burns her with its beam.

If the ship breaks up, the screen says what did it, and you save something for the next one.

**Between runs:** every run, won or lost, gets you closer to finding something new: four more ships, two kinds of gun and rare parts. Once there's a choice, you pick your ship before setting off. Getting home opens a harder trip, up to trip 5. It's all remembered by the browser on the computer that runs the game.

Hold the button to skip the title or any story scene.

## Docs

- [Game overview](docs/game-overview.html): one game night, start to finish
- [The story, and what each room is for](docs/story.md)
- [Redesign after the first playtest](docs/redesign.md)
- [Game design document](docs/design.md)
- [Engine and visuals](docs/tech.md): why TypeScript + Three.js over Godot, and the visual bar
- [Feature check](docs/benchmarks.md): PlateUp, Balatro and Jackbox, feature by feature
- [Prototype plan and log](docs/prototype-plan.md), [balance report](docs/sim-report.md)

Separate from Yap Trap.
