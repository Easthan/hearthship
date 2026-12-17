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

## Docs

- [Game overview](docs/game-overview.html): one game night, start to finish
- [Redesign after the first playtest](docs/redesign.md)
- [Game design document](docs/design.md)
- [Engine and visuals](docs/tech.md): why TypeScript + Three.js over Godot, and the visual bar
- [Feature check](docs/benchmarks.md): PlateUp, Balatro and Jackbox, feature by feature
- [Prototype plan and log](docs/prototype-plan.md), [balance report](docs/sim-report.md)

Separate from Yap Trap.
